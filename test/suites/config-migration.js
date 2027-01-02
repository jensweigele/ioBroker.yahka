const path = require("node:path");
const fs = require("node:fs");
const { expect } = require("chai");
const { fixture, instanceDataDir, sleep } = require("./helpers");

module.exports = suite => {
    suite("config migration (fixture d, v0 -> v1)", getHarness => {
        const instanceId = "system.adapter.yahka.0";
        let backupFile;
        let firstTs;

        const setNative = async (h, native) => {
            const obj = await h.dbConnection.getObject(instanceId);
            obj.native = JSON.parse(JSON.stringify(native));
            await h.dbConnection.setObject(instanceId, obj);
        };
        const readObject = async harness => harness.dbConnection.getObject(instanceId);
        const backups = () =>
            fs.existsSync(path.join(instanceDataDir, "backups"))
                ? fs.readdirSync(path.join(instanceDataDir, "backups"))
                : [];

        it("starts, migrates to v1 and writes the backup", async function () {
            this.timeout(60000);
            const harness = getHarness();
            // earlier runs leave their backups in the (persistent) test dir
            fs.rmSync(path.join(instanceDataDir, "backups"), { recursive: true, force: true });
            const d = fixture("d-legacy-edge.v0");
            // changeAdapterConfig deep-merges (and turns arrays into index-keyed objects), so replace native wholesale
            await setNative(harness, d);
            const before = await readObject(harness);
            expect(before.native).to.deep.equal(d);
            expect(before.native.configVersion).to.equal(undefined);

            await harness.startAdapterAndWait();
            await sleep(3000);

            const after = await readObject(harness);
            expect(after.native.configVersion).to.equal(1);
            expect(after.native).to.deep.equal(fixture("d-legacy-edge.v1.expected"));

            const nativeBackups = backups().filter(n => /^native\.v0\..*\.json$/.test(n));
            expect(nativeBackups).to.have.length(1);
            backupFile = path.join(instanceDataDir, "backups", nativeBackups[0]);
            expect(JSON.parse(fs.readFileSync(backupFile, "utf8"))).to.deep.equal(d);
            expect(harness.hasLog(/migrated config v0 -> v1/)).to.equal(true);
            expect(after.ts, "object ts proves a write happened").to.be.a("number");
            firstTs = after.ts;

            const connection = await harness.dbConnection.getState("yahka.0.info.connection");
            expect(connection && connection.val, "info.connection after all accessories are published").to.equal(true);
        });

        it("a second start writes no new backup and does not write native again", async function () {
            this.timeout(60000);
            const harness = getHarness();
            const backupsBefore = backups();
            await harness.stopAdapter(); // resolves only when the adapter process exits: a clean stop within the timeout
            const stopped = await harness.dbConnection.getState("yahka.0.info.connection");
            expect(stopped && stopped.val, "info.connection after unload").to.equal(false);
            // the harness refuses to restart a stopped adapter: reset its bookkeeping
            harness._adapterExit = undefined;
            harness._adapterProcess = undefined;
            harness.clearLogs();
            await harness.dbConnection.setState("system.adapter.yahka.0.alive", { val: false, ack: true });
            await sleep(2000);
            await harness.startAdapterAndWait();
            await sleep(3000);

            const after = await readObject(harness);
            expect(after.native.configVersion).to.equal(1);
            expect(after.ts, "instance object was written again").to.equal(firstTs);
            expect(backups()).to.deep.equal(backupsBefore);
            expect(harness.hasLog(/migrated config/)).to.equal(false);
            expect(harness.hasLog(/backup written/)).to.equal(false);
        });
    });
};
