"use strict";
// npm run test:soak -- --duration 5m [--restarts N] [--work DIR] [--hap-port P] [--objects-port P] [--states-port P]
const cp = require("node:child_process");
const fs = require("node:fs");
const os = require("node:os");
const path = require("node:path");

function parseDuration(text) {
    const m = /^(\d+(?:\.\d+)?)\s*(ms|s|m|h|d)?$/.exec(String(text).trim());
    if (!m) {
        throw new Error(`bad --duration "${text}" (examples: 90s, 5m, 24h)`);
    }
    return Math.round(Number(m[1]) * { ms: 1, s: 1000, m: 60000, h: 3600000, d: 86400000 }[m[2] || "m"]);
}

const args = {};
const argv = process.argv.slice(2);
for (let i = 0; i < argv.length; i++) {
    if (argv[i].startsWith("--")) {
        args[argv[i].slice(2)] = argv[i + 1] !== undefined && !argv[i + 1].startsWith("--") ? argv[++i] : "true";
    }
}
const durationMs = parseDuration(args.duration || "5m");
const ownWork = !args.work;
const work = path.resolve(args.work || fs.mkdtempSync(path.join(os.tmpdir(), "yahka-soak-")));
fs.mkdirSync(path.join(work, "tmp"), { recursive: true });

const env = {
    ...process.env,
    TMPDIR: path.join(work, "tmp"),
    TEMP: path.join(work, "tmp"),
    TMP: path.join(work, "tmp"),
    SOAK_DURATION_MS: String(durationMs),
    SOAK_HAP_PORT: args["hap-port"] || process.env.SOAK_HAP_PORT || "51781",
    IOBROKER_TESTING_OBJECTS_PORT: args["objects-port"] || process.env.IOBROKER_TESTING_OBJECTS_PORT || "19782",
    IOBROKER_TESTING_STATES_PORT: args["states-port"] || process.env.IOBROKER_TESTING_STATES_PORT || "19781",
    SOAK_RESTARTS: args.restarts ?? process.env.SOAK_RESTARTS,
    SOAK_SUMMARY_FILE: path.join(work, "summary.txt"),
};
console.log(
    `[soak] duration ${durationMs} ms, work dir ${work}, HAP port ${env.SOAK_HAP_PORT}, DB ports ${env.IOBROKER_TESTING_STATES_PORT}/${env.IOBROKER_TESTING_OBJECTS_PORT}`,
);
const mocha = require.resolve("mocha/bin/mocha.js");
// own process group, so a stop reaches mocha, the adapter and everything else the run started
const child = cp.spawn(process.execPath, [mocha, path.join(__dirname, "soak.js"), "--exit", "--timeout", "600000"], {
    stdio: "inherit",
    env,
    detached: true,
});
const killGroup = sig => {
    if (child.pid === undefined) {
        return; // never started
    }
    try {
        process.kill(-child.pid, sig);
    } catch {
        /* group is gone */
    }
};
for (const sig of ["SIGINT", "SIGTERM"]) {
    process.on(sig, () => {
        killGroup(sig);
        setTimeout(() => killGroup("SIGKILL"), 15000).unref();
    });
}
child.on("exit", code => {
    killGroup("SIGKILL"); // stragglers (an adapter that outlived mocha)
    if (ownWork && code === 0) {
        fs.rmSync(work, { recursive: true, force: true });
    } else {
        console.log(`[soak] work dir kept: ${work}`);
    }
    process.exit(code ?? 1);
});
