"use strict";

/**
 * HAP soak test. Runs inside the `@iobroker/testing` integration harness:
 * starts the adapter with the b-typical-bridge fixture, pairs over a direct IP and port with hap-controller
 * and then reads, subscribes, writes, cycles availability and restarts the adapter for a configurable time.
 * See README.md in this folder.
 */
const assert = require("node:assert");
const cp = require("node:child_process");
const fs = require("node:fs");
const os = require("node:os");
const path = require("node:path");
const { createRequire } = require("node:module");

const HAP_CONTROLLER_VERSION = "0.10.2";
// npm resolves hap-controller's own dependencies as of this date, so the CI run does not drift with new releases
const HAP_CONTROLLER_BEFORE = "2026-12-01";
const PIN = "031-45-154";
const HAP_HOST = "127.0.0.1";
const HAP_PORT = Number(process.env.SOAK_HAP_PORT || 51781);
const INSTANCE = "system.adapter.yahka.0";
const AVAILABILITY_ID = "shelly.0.shellyplus1#a8032ab1c2d3#1.online";
const AVAILABILITY_ACCESSORY = "Garagentor";
const EVENT_PROBE_ID = "hue.0.Wohnzimmer_Licht.on";
const EVENT_PROBE_ACCESSORY = "Wohnzimmer Licht";
const GRACE_MS = 5000; // availability changes need a moment to reach every characteristic
const sleep = ms => new Promise(resolve => setTimeout(resolve, ms));

const errorText = e => (e instanceof Error ? e.message : String(e));

/** Installs the pinned hap-controller into a temp folder on first use. It is deliberately not a repo dependency. */
function loadHapController() {
    const dir = path.join(os.tmpdir(), "yahka-soak-hapctl");
    const installed = path.join(dir, "node_modules", "hap-controller", "package.json");
    const stampFile = path.join(dir, ".soak-stamp");
    const stamp = `${HAP_CONTROLLER_VERSION}@${HAP_CONTROLLER_BEFORE}`;
    const stampOk = fs.existsSync(stampFile) && fs.readFileSync(stampFile, "utf8") === stamp;
    if (
        !stampOk ||
        !fs.existsSync(installed) ||
        JSON.parse(fs.readFileSync(installed, "utf8")).version !== HAP_CONTROLLER_VERSION
    ) {
        fs.mkdirSync(dir, { recursive: true });
        console.log(`[soak] installing hap-controller@${HAP_CONTROLLER_VERSION} into ${dir}`);
        const r = cp.spawnSync(
            process.platform === "win32" ? "npm.cmd" : "npm",
            [
                "install",
                "--prefix",
                dir,
                "--no-save",
                "--no-package-lock",
                "--no-audit",
                "--no-fund",
                "--ignore-scripts",
                `--before=${HAP_CONTROLLER_BEFORE}`,
                `hap-controller@${HAP_CONTROLLER_VERSION}`,
            ],
            { stdio: "inherit", shell: process.platform === "win32", timeout: 5 * 60000, killSignal: "SIGKILL" },
        );
        if (r.status !== 0) {
            throw new Error(
                r.error ? `could not install hap-controller (${r.error.message})` : "could not install hap-controller",
            );
        }
        fs.writeFileSync(stampFile, stamp);
    }
    return createRequire(path.join(dir, "x.js"))("hap-controller");
}

function loadConfig() {
    const file = path.join(__dirname, "..", "fixtures", "configs", "b-typical-bridge.v1.expected.json");
    const native = JSON.parse(fs.readFileSync(file, "utf8"));
    native.bridge.pincode = PIN;
    native.bridge.port = HAP_PORT;
    native.bridge.verboseLogging = false;
    // ciao works everywhere (no avahi/dbus needed); every device goes through the one bridge so a single pairing covers all
    native.bridge.advertiser = "ciao";
    native.bridge.useCiaoAdvertiser = true;
    for (const d of native.bridge.devices) {
        if (d.publishAsOwnDevice) {
            d.publishAsOwnDevice = false;
        }
    }
    return native;
}

/** Collects the foreign ioBroker state ids the fixture refers to */
function referencedStates(native) {
    const ids = new Set();
    const idLike = /^[A-Za-z0-9_-]+\.\d+\.\S+$/;
    const walk = (v, key) => {
        if (typeof v === "string") {
            if (idLike.test(v) && (key === undefined || /state$/i.test(key) || key === "param")) {
                ids.add(v);
            }
        } else if (Array.isArray(v)) {
            v.forEach(x => walk(x, key === undefined ? "param" : key));
        } else if (v && typeof v === "object") {
            Object.entries(v).forEach(([k, x]) => walk(x, k));
        }
    };
    for (const d of native.bridge.devices) {
        if (d.availableState) {
            ids.add(d.availableState);
        }
        for (const s of d.services) {
            for (const c of s.characteristics) {
                if (c.enabled && c.inOutFunction !== "const") {
                    walk(c.inOutParameters);
                }
            }
        }
    }
    return [...ids];
}

function initialValue(id) {
    if (id === AVAILABILITY_ID) {
        return true;
    }
    if (/\.on$|WORKING$/i.test(id)) {
        return false;
    }
    return /SET_POINT_TEMPERATURE$/.test(id) ? 20 : 0;
}

class Soak {
    constructor(harness, hap, options) {
        this.harness = harness;
        this.hap = hap;
        this.o = options;
        this.stats = { read: {}, write: {}, event: {} }; // kind -> "accessory/char" -> status -> count
        this.unexpected = [];
        this.expected = 0;
        this.restarts = 0;
        this.reconnects = 0;
        this.logSeen = 0;
        this.adapterWarn = 0;
        this.adapterError = 0;
        this.available = true;
        this.availChangedAt = 0;
        this.pairingData = undefined;
        this.client = undefined;
        this.chars = new Map(); // "aid.iid" -> { name, accessory, perms, meta }
        this.eventWaiters = new Map();
        this.eventCount = 0;
        this.eventLatencies = [];
    }

    log(msg) {
        console.log(`[soak ${new Date().toISOString()}] ${msg}`);
    }

    count(kind, key, status) {
        const k = (this.stats[kind][key] ||= {});
        k[status] = (k[status] || 0) + 1;
    }

    flag(what) {
        this.unexpected.push(`${new Date().toISOString()} ${what}`);
        this.log(`UNEXPECTED ${what}`);
    }

    /** Is a HAP error status expected for this characteristic right now? */
    statusExpected(ch, status) {
        return (
            status === -70402 &&
            ch.accessory === AVAILABILITY_ACCESSORY &&
            (!this.available || Date.now() - this.availChangedAt < GRACE_MS)
        );
    }

    drainLogs() {
        const logs = this.harness.getLogs();
        for (const l of logs.slice(this.logSeen)) {
            if (l.level === "warn" || l.level === "error") {
                this.log(`ADAPTER ${l.level.toUpperCase()}: ${l.raw}`);
                if (l.level === "warn") {
                    this.adapterWarn++;
                } else {
                    this.adapterError++;
                }
                this.flag(`adapter ${l.level}: ${l.message}`);
            }
        }
        this.logSeen = logs.length;
    }

    async connect(pair) {
        const { HttpClient } = this.hap;
        const username = this.o.username;
        if (this.client) {
            try {
                this.client.removeAllListeners();
                await this.client.close();
            } catch {
                /* ignore */
            }
        }
        this.client = new HttpClient(username, HAP_HOST, HAP_PORT, pair ? undefined : this.pairingData, {
            usePersistentConnections: true,
        });
        this.client.on("event", ev => this.onEvent(ev));
        this.client.on("event-disconnect", () => this.log("event connection closed"));
        if (pair) {
            await this.client.pairSetup(PIN);
            this.pairingData = this.client.getLongTermData();
        }
        const acc = await this.client.getAccessories();
        this.chars.clear();
        for (const a of acc.accessories) {
            const info = a.services.find(s => s.characteristics.some(c => c.description === "Serial Number"));
            const nameChar = info && info.characteristics.find(c => c.description === "Name");
            const name = nameChar && nameChar.value ? nameChar.value : `aid${a.aid}`;
            const seen = {};
            for (const s of a.services) {
                for (const c of s.characteristics) {
                    // the service's own Name characteristic shares its description with the accessory information one
                    seen[c.description] = (seen[c.description] || 0) + 1;
                    const label = seen[c.description] > 1 ? `${c.description} (service ${s.iid})` : c.description;
                    this.chars.set(`${a.aid}.${c.iid}`, {
                        name: `${name}/${label}`,
                        accessory: name,
                        perms: c.perms || [],
                        meta: c,
                        aid: a.aid,
                        iid: c.iid,
                    });
                }
            }
        }
        const ev = [...this.chars].filter(([, c]) => c.perms.includes("ev")).map(([k]) => k);
        await this.client.subscribeCharacteristics(ev);
        return acc;
    }

    onEvent(ev) {
        for (const c of ev.characteristics || []) {
            const key = `${c.aid}.${c.iid}`;
            const ch = this.chars.get(key);
            this.eventCount++;
            this.count("event", ch ? ch.name : key, "received");
            const w = this.eventWaiters.get(key);
            if (w) {
                this.eventWaiters.delete(key);
                w(Date.now());
            }
        }
    }

    async reconnect(reason) {
        this.reconnects++;
        this.log(`reconnecting (${reason})`);
        const until = Date.now() + 120000;
        let lastErr;
        while (Date.now() < until) {
            try {
                await this.connect(false);
                this.log("reconnected without re-pairing");
                return true;
            } catch (e) {
                lastErr = e;
                await sleep(3000);
            }
        }
        this.flag(`could not reconnect (no re-pair attempted): ${errorText(lastErr)}`);
        return false;
    }

    async readAll() {
        const ids = [...this.chars].filter(([, c]) => c.perms.includes("pr")).map(([k]) => k);
        const res = await this.client.getCharacteristics(ids, {});
        for (const c of res.characteristics) {
            const ch = this.chars.get(`${c.aid}.${c.iid}`);
            const status = c.status === undefined ? 0 : c.status;
            this.count("read", ch.name, status);
            if (status !== 0) {
                if (this.statusExpected(ch, status)) {
                    this.expected++;
                } else {
                    this.flag(`read ${ch.name} returned HAP status ${status}`);
                }
            }
        }
    }

    pickValue(ch) {
        const m = ch.meta;
        if (m.format === "bool") {
            return Math.random() < 0.5;
        }
        const valid = m["valid-values"];
        if (Array.isArray(valid) && valid.length) {
            return valid[Math.floor(Math.random() * valid.length)];
        }
        if (
            ["uint8", "uint16", "uint32", "int", "float"].includes(m.format) &&
            m.minValue !== undefined &&
            m.maxValue !== undefined
        ) {
            const step = m.minStep || (m.format === "float" ? 0.5 : 1);
            const n = Math.floor((m.maxValue - m.minValue) / step);
            return m.minValue + step * Math.floor(Math.random() * (n + 1));
        }
        return undefined;
    }

    async writeSome() {
        // Hue goes through the lossy hue scale conversion and Saturation is not bound in fixture b
        const skip = /^(Identify|Name|Hue|Saturation)$/;
        for (const [key, ch] of this.chars) {
            if (!ch.perms.includes("pw") || ch.perms.includes("tw") || skip.test(ch.meta.description)) {
                continue;
            }
            const value = this.pickValue(ch);
            if (value === undefined) {
                continue;
            }
            const res = await this.client.setCharacteristics({ [key]: value });
            const r =
                res && res.characteristics ? res.characteristics.find(x => `${x.aid}.${x.iid}` === key) : undefined;
            const status = r && r.status !== undefined ? r.status : 0;
            this.count("write", ch.name, status);
            if (status !== 0) {
                if (this.statusExpected(ch, status)) {
                    this.expected++;
                } else {
                    this.flag(`write ${ch.name}=${value} returned HAP status ${status}`);
                }
            }
        }
    }

    async probeEvent() {
        const entry = [...this.chars].find(
            ([, c]) => c.accessory === EVENT_PROBE_ACCESSORY && c.meta.description === "On",
        );
        if (!entry) {
            throw new Error(
                `probe characteristic not found (accessories: ${[...new Set([...this.chars.values()].map(c => c.accessory))].join(", ")})`,
            );
        }
        const [key, ch] = entry;
        const cur = await this.harness.dbConnection.getState(EVENT_PROBE_ID);
        const sent = Date.now();
        const arrived = new Promise(resolve => this.eventWaiters.set(key, resolve));
        await this.harness.dbConnection.setState(EVENT_PROBE_ID, { val: !(cur && cur.val), ack: true });
        const t = await Promise.race([arrived, sleep(10000).then(() => undefined)]);
        if (t === undefined) {
            this.eventWaiters.delete(key);
            this.count("event", `${ch.name} (probe)`, "missed");
            this.flag(`no HAP event for ${ch.name} within 10 s after an ioBroker state change`);
        } else {
            this.eventLatencies.push(t - sent);
            this.count("event", `${ch.name} (probe)`, "delivered");
        }
    }

    async cycleAvailability() {
        const next = !this.available;
        this.available = next;
        this.availChangedAt = Date.now();
        await this.harness.dbConnection.setState(AVAILABILITY_ID, { val: next, ack: true });
        this.log(`availability ${AVAILABILITY_ID} -> ${next}`);
    }

    async restartAdapter() {
        const h = this.harness;
        this.log("restarting the adapter instance");
        const stopped = await Promise.race([h.stopAdapter(), sleep(60000).then(() => "timeout")]);
        if (stopped === "timeout") {
            this.flag("adapter did not stop within 60 s, killing it");
            if (h._adapterProcess) {
                h._adapterProcess.kill("SIGKILL");
            }
            await sleep(2000);
        }
        this.drainLogs();
        // the harness refuses to restart a stopped adapter: reset its bookkeeping (same as test/integration.js)
        h._adapterExit = undefined;
        h._adapterProcess = undefined;
        await h.dbConnection.setState("system.adapter.yahka.0.alive", { val: false, ack: true });
        await sleep(2000);
        await h.startAdapterAndWait();
        this.restarts++;
        await sleep(3000);
        // availability may have been toggled off; keep our bookkeeping, the state itself persists in the DB
        return this.reconnect("adapter restart");
    }

    async guarded(name, fn) {
        try {
            await fn();
        } catch (e) {
            this.flag(`${name} failed: ${errorText(e)}`);
            await this.reconnect(`after ${name} error`);
        }
    }

    async run() {
        const o = this.o;
        const start = Date.now();
        const end = start + o.durationMs;
        const due = {
            read: start + 5000,
            write: start + 10000,
            event: start + 15000,
            avail: start + o.availabilityMs,
            progress: start + 60000,
        };
        const restartAt = [];
        for (let i = 1; i <= o.restarts; i++) {
            restartAt.push(start + Math.floor((o.durationMs * i) / (o.restarts + 1)));
        }
        while (Date.now() < end) {
            const now = Date.now();
            this.drainLogs();
            if (this.harness.didAdapterStop()) {
                this.flag(`adapter process exited unexpectedly (${this.harness.adapterExit})`);
                break;
            }
            if (restartAt.length && now >= restartAt[0]) {
                restartAt.shift();
                await this.restartAdapter();
                continue;
            }
            if (now >= due.read) {
                due.read = now + o.readMs;
                await this.guarded("read", () => this.readAll());
            }
            if (now >= due.write) {
                due.write = now + o.writeMs;
                await this.guarded("write", () => this.writeSome());
            }
            if (now >= due.event) {
                due.event = now + o.eventMs;
                await this.guarded("event probe", () => this.probeEvent());
            }
            if (now >= due.avail) {
                due.avail = now + o.availabilityMs;
                await this.cycleAvailability();
            }
            if (now >= due.progress) {
                due.progress = now + 60000;
                const left = Math.max(0, Math.round((end - now) / 60000));
                this.log(
                    `progress: ${left} min left, restarts ${this.restarts}, reconnects ${this.reconnects}, events ${this.eventCount}, unexpected ${this.unexpected.length}`,
                );
            }
            await sleep(500);
        }
        this.drainLogs();
    }

    summary(elapsedMs) {
        const lines = [];
        lines.push(
            "",
            "=== HAP soak summary ===",
            `duration: ${(elapsedMs / 60000).toFixed(1)} min, adapter restarts: ${this.restarts}, reconnects: ${this.reconnects}, re-pairing: never attempted`,
        );
        for (const kind of ["read", "write", "event"]) {
            lines.push("", `-- ${kind}: counts per characteristic and status (0 = OK)`);
            for (const [name, st] of Object.entries(this.stats[kind]).sort()) {
                lines.push(
                    `  ${name}: ${Object.entries(st)
                        .map(([s, n]) => `${s} x${n}`)
                        .join(", ")}`,
                );
            }
        }
        const lat = this.eventLatencies;
        lines.push(
            "",
            `events received: ${this.eventCount}${lat.length ? `, probe latency avg ${Math.round(lat.reduce((a, b) => a + b, 0) / lat.length)} ms, max ${Math.max(...lat)} ms` : ""}`,
        );
        lines.push(`adapter warnings: ${this.adapterWarn}, adapter errors: ${this.adapterError}`);
        lines.push(`expected error statuses (-70402 on ${AVAILABILITY_ACCESSORY} while unavailable): ${this.expected}`);
        lines.push(`UNEXPECTED: ${this.unexpected.length}`);
        this.unexpected.slice(0, 50).forEach(u => lines.push(`  ${u}`));
        if (this.unexpected.length > 50) {
            lines.push(`  ... ${this.unexpected.length - 50} more`);
        }
        lines.push(this.unexpected.length ? "RESULT: FAIL" : "RESULT: PASS", "");
        return lines.join("\n");
    }
}

/**
 * Registers the soak suite.
 *
 * @param suite the suite function from `@iobroker/testing` defineAdditionalTests
 */
function defineSoak(suite) {
    const durationMs = Number(process.env.SOAK_DURATION_MS) || 180000;
    const options = {
        durationMs,
        restarts:
            process.env.SOAK_RESTARTS !== undefined
                ? Number(process.env.SOAK_RESTARTS)
                : Math.min(6, Math.max(1, Math.floor(durationMs / 600000))),
        readMs: 10000,
        writeMs: 20000,
        eventMs: 30000,
        availabilityMs: durationMs < 600000 ? 25000 : 120000,
    };
    suite("HAP soak", getHarness => {
        it(`runs for ${Math.round(durationMs / 1000)} s without unexpected HAP statuses`, async function () {
            this.timeout(durationMs + 30 * 60000);
            const hap = loadHapController();
            const harness = getHarness();
            const native = loadConfig();
            const obj = await harness.dbConnection.getObject(INSTANCE);
            obj.native = native;
            await harness.dbConnection.setObject(INSTANCE, obj);
            for (const id of referencedStates(native)) {
                await harness.dbConnection.setObject(id, {
                    type: "state",
                    common: {
                        name: id,
                        type: typeof initialValue(id) === "boolean" ? "boolean" : "number",
                        role: "state",
                        read: true,
                        write: true,
                    },
                    native: {},
                });
                await harness.dbConnection.setState(id, { val: initialValue(id), ack: true });
                const back = await harness.dbConnection.getState(id);
                assert.ok(back && back.val === initialValue(id), `fixture state ${id} was not stored`);
            }
            // a previous run leaves the bridge paired in the persistent test dir, and HAP refuses pair-setup then
            const hapData = path.join(harness.testDir, "iobroker-data", "yahka.0.hapdata");
            const hapId = native.bridge.username.replace(/:/g, "").toUpperCase();
            for (const f of [`AccessoryInfo.${hapId}.json`, `IdentifierCache.${hapId}.json`]) {
                fs.rmSync(path.join(hapData, f), { force: true });
            }
            await harness.startAdapterAndWait(true);
            await sleep(3000);
            const soak = new Soak(harness, hap, { ...options, username: native.bridge.username });
            const t0 = Date.now();
            soak.log(
                `starting: ${Math.round(durationMs / 1000)} s, ${options.restarts} restart(s), HAP ${HAP_HOST}:${HAP_PORT}`,
            );
            const acc = await soak.connect(true);
            soak.log(
                `paired with PIN ${PIN}: ${acc.accessories.length} accessories, ${soak.chars.size} characteristics`,
            );
            try {
                await soak.run();
            } finally {
                const text = soak.summary(Date.now() - t0);
                console.log(text);
                const out = process.env.SOAK_SUMMARY_FILE;
                if (out) {
                    fs.writeFileSync(out, text);
                }
                try {
                    soak.client.removeAllListeners();
                    await soak.client.close();
                } catch {
                    /* ignore */
                }
            }
            assert.strictEqual(
                soak.unexpected.length,
                0,
                `${soak.unexpected.length} unexpected error status(es), see the summary`,
            );
        });
    });
}

module.exports = { defineSoak };
