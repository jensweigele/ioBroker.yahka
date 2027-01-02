import { afterEach, beforeEach, describe, it } from "mocha";
import { expect } from "chai";
import * as fs from "node:fs";
import { join } from "node:path";
import { accessoryInfoFileName, runPersistFilePreflight } from "./preflight";
import { ensureHapDataSnapshot } from "./backup";
import { createFakeLogger, makeTempDir } from "../../test/helpers/helpers";

const isRoot = typeof process.getuid === "function" && process.getuid() === 0;

describe("persist-file preflight", () => {
    const username = "aa:bb:cc:dd:ee:01";
    let dir: string;
    let backups: string;
    beforeEach(() => {
        dir = makeTempDir("yahka-hap-");
        backups = join(dir, "backups");
    });
    afterEach(() => {
        for (const f of fs.readdirSync(dir)) {
            if (fs.statSync(join(dir, f), { throwIfNoEntry: false })?.isFile() === false) {
                continue;
            }
            fs.chmodSync(join(dir, f), 0o600);
        }
        fs.rmSync(dir, { recursive: true, force: true });
    });

    it("file name format matches HAP-NodeJS AccessoryInfo.filename (colons removed, upper case)", () => {
        expect(accessoryInfoFileName(username)).to.equal("AccessoryInfo.AABBCCDDEE01.json");
        // proven against the library itself
        // eslint-disable-next-line @typescript-eslint/no-require-imports -- internal HAP module, loaded on demand
        const { AccessoryInfo } = require("@homebridge/hap-nodejs/dist/lib/model/AccessoryInfo");
        expect(AccessoryInfo.persistKey(username)).to.equal(accessoryInfoFileName(username));
    });

    it("missing file is a fresh accessory: no error, not blocked", () => {
        const logger = createFakeLogger();
        const result = runPersistFilePreflight(dir, [username], backups, logger);
        expect(result.blocked.size).to.equal(0);
        expect(logger.messages.error).to.deep.equal([]);
    });

    it("a valid, accessible file passes", () => {
        fs.writeFileSync(join(dir, accessoryInfoFileName(username)), '{"displayName":"x"}');
        const logger = createFakeLogger();
        expect(runPersistFilePreflight(dir, [username], backups, logger).blocked.size).to.equal(0);
        expect(logger.messages.error).to.deep.equal([]);
    });

    // Windows ignores the write permission of a directory
    (isRoot || process.platform === "win32" ? it.skip : it)(
        "read-only directory: blocks every accessory and logs a chown hint",
        () => {
            fs.writeFileSync(join(dir, accessoryInfoFileName(username)), '{"displayName":"x"}');
            fs.chmodSync(dir, 0o500);
            try {
                const logger = createFakeLogger();
                const result = runPersistFilePreflight(dir, [username, "aa:bb:cc:dd:ee:02"], backups, logger);
                expect([...result.blocked].sort()).to.deep.equal([username, "aa:bb:cc:dd:ee:02"]);
                expect(logger.messages.error.join("\n")).to.contain("chown");
            } finally {
                fs.chmodSync(dir, 0o700);
            }
        },
    );

    (isRoot ? it.skip : it)("chmod 000: blocks the accessory, logs a chown hint and leaves the file alone", () => {
        const file = join(dir, accessoryInfoFileName(username));
        fs.writeFileSync(file, '{"displayName":"x"}');
        fs.chmodSync(file, 0o000);
        const logger = createFakeLogger();
        const result = runPersistFilePreflight(dir, [username, "aa:bb:cc:dd:ee:02"], backups, logger);
        expect([...result.blocked]).to.deep.equal([username]);
        expect(logger.messages.error).to.have.length(1);
        expect(logger.messages.error[0]).to.match(/chown/);
        fs.chmodSync(file, 0o600);
        expect(fs.readFileSync(file, "utf8")).to.equal('{"displayName":"x"}');
    });

    it("corrupt JSON: copied to the backup folder, error logged, original untouched, not blocked", () => {
        const file = join(dir, accessoryInfoFileName(username));
        fs.writeFileSync(file, "{not json");
        const logger = createFakeLogger();
        const result = runPersistFilePreflight(dir, [username], backups, logger);
        expect(result.blocked.size).to.equal(0);
        expect(logger.messages.error).to.have.length(1);
        const copies = fs.readdirSync(backups);
        expect(copies).to.have.length(1);
        expect(copies[0]).to.match(/^AccessoryInfo\.AABBCCDDEE01\.json\.corrupt-/);
        expect(fs.readFileSync(join(backups, copies[0]), "utf8")).to.equal("{not json");
        expect(fs.readFileSync(file, "utf8")).to.equal("{not json");
    });
});

describe("hapdata snapshot safety net", () => {
    const hapFile = "AccessoryInfo.AABBCCDDEE01.json";
    let dir: string;
    let hapData: string;
    let backups: string;
    beforeEach(() => {
        dir = makeTempDir("yahka-snap-");
        hapData = join(dir, "yahka.0.hapdata");
        backups = join(dir, "yahka.0", "backups");
    });
    afterEach(() => fs.rmSync(dir, { recursive: true, force: true }));
    const fill = () => {
        fs.mkdirSync(hapData, { recursive: true });
        fs.writeFileSync(join(hapData, hapFile), '{"keep":true}');
    };
    const snapshots = () =>
        fs.existsSync(backups) ? fs.readdirSync(backups).filter(n => n.startsWith("hapdata.v")) : [];

    it("takes a snapshot named after the given version when none exists", () => {
        fill();
        const logger = createFakeLogger();
        const target = ensureHapDataSnapshot(hapData, backups, 1, logger);
        expect(target).to.be.a("string");
        expect(snapshots()).to.have.length(1);
        expect(snapshots()[0]).to.match(/^hapdata\.v1\./);
        expect(fs.readFileSync(join(backups, snapshots()[0], hapFile), "utf8")).to.equal('{"keep":true}');
        expect(logger.messages.warn).to.deep.equal([]);
    });

    it("takes nothing when a snapshot of any version already exists", () => {
        fill();
        fs.mkdirSync(join(backups, "hapdata.v0.2020-01-01T00-00-00-000Z"), { recursive: true });
        expect(ensureHapDataSnapshot(hapData, backups, 1, createFakeLogger())).to.equal(undefined);
        expect(snapshots()).to.have.length(1);
    });

    it("takes nothing, without error, when the hapdata dir is missing or empty", () => {
        const logger = createFakeLogger();
        expect(ensureHapDataSnapshot(hapData, backups, 1, logger)).to.equal(undefined);
        fs.mkdirSync(hapData, { recursive: true });
        expect(ensureHapDataSnapshot(hapData, backups, 1, logger)).to.equal(undefined);
        expect(snapshots()).to.have.length(0);
        expect(logger.messages.warn).to.deep.equal([]);
        expect(logger.messages.error).to.deep.equal([]);
    });

    it("a partial copy leaves no hapdata.v* entry and a retry takes the snapshot", function () {
        if (isRoot || process.platform === "win32") {
            this.skip();
        }
        fill();
        const locked = join(hapData, "locked.json");
        fs.writeFileSync(locked, "x");
        fs.chmodSync(locked, 0o000);
        const logger = createFakeLogger();
        try {
            expect(ensureHapDataSnapshot(hapData, backups, 1, logger)).to.equal(undefined);
            expect(logger.messages.warn).to.have.length(1);
            expect(logger.messages.warn[0]).to.match(/^could not snapshot the HAP data directory/);
            expect(snapshots()).to.deep.equal([]);
        } finally {
            fs.chmodSync(locked, 0o600);
        }
        expect(ensureHapDataSnapshot(hapData, backups, 1, logger)).to.be.a("string");
        expect(snapshots()).to.have.length(1);
        expect(logger.messages.warn).to.have.length(1);
    });
});
