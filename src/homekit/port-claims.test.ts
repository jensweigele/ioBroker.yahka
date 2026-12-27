import { describe, it, afterEach } from "mocha";
import assert from "node:assert/strict";
import { createServer, type AddressInfo } from "node:net";
import sinon from "sinon";
import {
    createAdapterMock,
    createFakeLogger,
    deinitHAP,
    makeTempDir,
    stubHap,
    TIOBrokerAdapter,
} from "../../test/helpers/helpers";
import { createPortClaims, portProbe, publishOnFreePort } from "./port-claims";

/** A server on a port the system picks, as another process would hold it. */
function occupy(): Promise<{ port: number; close: () => Promise<void> }> {
    return new Promise(resolve => {
        const server = createServer();
        server.listen(0, "0.0.0.0", () =>
            resolve({
                port: (server.address() as AddressInfo).port,
                close: () => new Promise(done => server.close(() => done())),
            }),
        );
    });
}

describe("port claims", () => {
    const sandbox = sinon.createSandbox();
    afterEach(() => sandbox.restore());

    it("refuses a port another process listens on and takes it once it is free", async () => {
        const other = await occupy();
        const claim = createPortClaims();

        assert.match(
            (await claim(other.port, "127.0.0.1", "device A"))!.reason,
            new RegExp(`^port ${other.port} cannot be used .*EADDRINUSE`),
        );
        await other.close();
        assert.equal(await claim(other.port, "127.0.0.1", "device A"), undefined);
    });

    it("refuses the second claim of a port, also for another interface and as text", async () => {
        sandbox.stub(portProbe, "tryListen").resolves(undefined);
        const claim = createPortClaims();
        const [first, second] = await Promise.all([
            claim(47001, "192.0.2.1", "bridge B"),
            claim("47001", "192.0.2.2", "camera C"),
        ]);

        assert.equal(first, undefined);
        assert.deepEqual(second, { reason: "port 47001 is already used by bridge B", wrongSetting: true });
    });

    it("leaves port 0 and no port to HAP", async () => {
        const probe = sandbox.stub(portProbe, "tryListen");
        const claim = createPortClaims();

        for (const port of [0, "0", undefined, ""]) {
            assert.equal(await claim(port, undefined, "A"), undefined);
        }
        assert.equal(probe.called, false);
    });

    it("refuses what is no port", async () => {
        const probe = sandbox.stub(portProbe, "tryListen");
        const claim = createPortClaims();

        for (const port of ["518266", 70000]) {
            assert.deepEqual(await claim(port, undefined, "A"), {
                reason: `the port ${JSON.stringify(port)} is not a number from 0 to 65535`,
                wrongSetting: true,
            });
        }
        assert.equal(probe.called, false);
    });

    it("hands HAP port 0 for a blank port and a port given as text as it is", async () => {
        sandbox.stub(portProbe, "tryListen").resolves(undefined);
        const claim = createPortClaims();
        const handed: unknown[] = [];

        for (const port of ["", undefined, "51826", 47003]) {
            await publishOnFreePort(
                { claimPort: claim },
                { port, bind: undefined, label: "A" },
                createFakeLogger(),
                p => {
                    handed.push(p);
                    return Promise.resolve();
                },
            );
        }
        assert.deepEqual(handed, [0, undefined, "51826", 47003]);
    });

    it("tries a busy port and a failed publish again and logs each once", async () => {
        const probe = sandbox.stub(portProbe, "tryListen").resolves(undefined);
        probe.onFirstCall().resolves("in use").onSecondCall().resolves("in use");
        const logger = createFakeLogger();
        let attempts = 0;
        const result = await publishOnFreePort(
            { claimPort: createPortClaims(), waitForRetry: () => Promise.resolve() },
            { port: 47001, bind: undefined, label: "bridge B" },
            logger,
            () => (++attempts < 3 ? Promise.reject(new Error("no such interface")) : Promise.resolve()),
        );

        assert.equal(result, true);
        assert.equal(attempts, 3);
        assert.equal(probe.callCount, 3);
        assert.deepEqual(logger.messages.error, [
            "not publishing bridge B: port 47001 cannot be used (in use). Free the port or choose another one (yahka keeps trying).",
            "publishing bridge B failed: no such interface (yahka keeps trying)",
        ]);
        assert.deepEqual(logger.messages.info, ["bridge B is published now"]);
    });

    it("the adapter is connected once the bridge could be published, and gives up after the unload", async () => {
        const clock = sandbox.useFakeTimers({ toFake: ["setTimeout", "clearTimeout"] });
        const { published } = stubHap(sandbox);
        const probe = portProbe.tryListen as sinon.SinonStub;
        probe.resolves("in use");
        const start = (): { mock: ReturnType<typeof createAdapterMock>; ready: Promise<void> } => {
            const mock = createAdapterMock({
                configVersion: 1,
                firstTimeInitialized: true,
                bridge: { ident: "I", name: "Bridge", username: "AA:BB:CC:DD:EE:00", port: 47001, devices: [] },
                cameras: [],
            });
            new TIOBrokerAdapter(mock.adapter as any, makeTempDir());
            return { mock, ready: (mock.adapter as any).readyHandler() };
        };
        try {
            const first = start();
            await clock.tickAsync(29_000);
            assert.equal(published.length, 0);
            assert.equal(first.mock.adapter.setStateAsync.lastCall.args[1].val, false);
            probe.resolves(undefined);
            await clock.tickAsync(2_000);
            await first.ready;
            assert.equal(published.length, 1);
            assert.equal(first.mock.adapter.setStateAsync.lastCall.args[1].val, true);

            probe.resolves("in use");
            const second = start();
            await clock.tickAsync(1_000);
            await new Promise<void>(done => (second.mock.adapter as any).unloadHandler(done));
            probe.resolves(undefined);
            await clock.tickAsync(60_000);
            assert.equal(published.length, 1);
        } finally {
            deinitHAP();
        }
    });

    it("the adapter publishes the others, names the device and the port and stays not connected", async () => {
        const { published } = stubHap(sandbox);
        const own = (name: string, username: string, port: number): any => ({
            name,
            enabled: true,
            publishAsOwnDevice: true,
            username,
            pincode: "111-11-111",
            port,
            services: [],
        });
        const camera = {
            ident: "I",
            name: "Cam",
            enabled: true,
            username: "AA:BB:CC:DD:EE:03",
            pincode: "111-11-111",
            port: 47002,
            source: "x",
            ffmpegCommandLine: { snapshot: [], stream: [], streamAudio: [] },
            services: [],
        };
        const mock = createAdapterMock({
            configVersion: 1,
            firstTimeInitialized: true,
            bridge: {
                ident: "I",
                name: "Bridge",
                username: "AA:BB:CC:DD:EE:00",
                pincode: "123-45-678",
                port: 47001,
                devices: [own("A", "AA:BB:CC:DD:EE:01", 47002), own("B", "AA:BB:CC:DD:EE:02", 47002)],
            },
            cameras: [camera],
        });
        const errors: string[] = [];
        (mock.adapter.log as any).error = (m: string) => void errors.push(m);
        new TIOBrokerAdapter(mock.adapter as any, makeTempDir());
        try {
            await (mock.adapter as any).readyHandler();

            assert.deepEqual(
                published.map(p => p.accessory.displayName),
                ["Bridge", "A"],
            );
            assert.deepEqual(errors, [
                "not publishing device B: port 47002 is already used by device A. Choose another port, then restart the instance.",
                "not publishing camera Cam: port 47002 is already used by device A. Choose another port, then restart the instance.",
            ]);
            assert.equal(mock.adapter.setStateAsync.lastCall.args[1].val, false);
        } finally {
            deinitHAP();
        }
    });
});
