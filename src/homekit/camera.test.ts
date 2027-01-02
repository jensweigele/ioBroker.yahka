import { expect } from "chai";
import { afterEach, describe, it } from "mocha";
import sinon from "sinon";
import { EventEmitter } from "node:events";
import { Service, StreamRequestTypes, uuid } from "@homebridge/hap-nodejs";
import { THomeKitIPCamera, createFakeLogger } from "../../test/helpers/helpers";

class FakeChild extends EventEmitter {
    stdout = new EventEmitter();
    stderr = new EventEmitter();
    killed: string[] = [];
    pid: number | undefined = 1234;
    exitCode: number | null = null;
    signalCode: string | null = null;
    kill(signal: string) {
        this.killed.push(signal);
        return true;
    }
}

const camConfig = (extra: Record<string, unknown> = {}): never =>
    ({
        enabled: false,
        source: "-i rtsp://x",
        codec: "libx264",
        ffmpegCommandLine: {
            stream: ["-i", "${source}", "-pt", "${payloadtype}", "-w", "${width}"],
            streamAudio: ["-a"],
            snapshot: ["-i", "${source}", "${width}x${height}"],
        },
        ...extra,
    }) as never;

function setup(extra: any = {}) {
    const logger = createFakeLogger();
    const camera = new THomeKitIPCamera(camConfig(extra), { CreateBinding: () => null }, logger, {});
    const children: FakeChild[] = [];
    const spawned: { cmd: string; args: string[] }[] = [];
    camera.spawnFn = ((cmd: string, args: string[]) => {
        const c = new FakeChild();
        children.push(c);
        spawned.push({ cmd, args });
        return c;
    }) as any;
    return { camera, logger, children, spawned };
}

/** The HAP accessory of a camera, built but not published. */
function accessory(extra: any): any {
    const camera = setup(extra).camera as any;
    camera.createCameraDevice();
    camera.createCameraController();
    return camera.camera;
}

const snapshot = (camera: any) => {
    const calls: any[][] = [];
    camera.handleSnapshotRequest({ width: 640, height: 480 }, (...a: any[]) => calls.push(a));
    return calls;
};

/** a request to start the stream, with what HAP always fills in */
const START = {
    type: StreamRequestTypes.START,
    sessionID: "s1",
    video: { pt: 96, width: 640, height: 360, fps: 15, max_bit_rate: 100, mtu: 1378 },
} as any;

describe("camera fixes", () => {
    let clock: sinon.SinonFakeTimers | undefined;
    afterEach(() => {
        clock?.restore();
        clock = undefined;
    });

    describe("stream START", () => {
        it("uses request.video.pt when present", () => {
            const { camera, spawned } = setup();
            (camera as any).pendingSessions.s1 = { address: "1.2.3.4" };
            camera.handleStreamRequest(START, () => {});
            expect(spawned[0].args).to.include.members(["96", "640"]);
        });

        it("STOP for an unknown session does not throw", () => {
            const { camera } = setup();
            const calls: any[][] = [];
            camera.handleStreamRequest({ type: StreamRequestTypes.STOP, sessionID: "x" } as any, (...a: any[]) =>
                calls.push(a),
            );
            expect(calls).to.deep.equal([[]]);
        });

        it("ENOENT cleans up the session, calls back once with a clear error and does not throw", () => {
            const { camera, children, logger } = setup();
            (camera as any).pendingSessions.s1 = { address: "1.2.3.4" };
            const calls: any[][] = [];
            camera.handleStreamRequest(START, (...a: any[]) => calls.push(a));
            const err: any = new Error("spawn ffmpeg ENOENT");
            err.code = "ENOENT";
            children[0].pid = undefined;
            children[0].emit("error", err);
            children[0].emit("close", -2, null);
            expect(calls).to.have.length(1);
            expect(calls[0][0].message).to.contain("'ffmpeg'").and.contain("ENOENT");
            expect((camera as any).ongoingSessions).to.deep.equal({});
            expect(logger.messages.error.join("\n")).to.contain("ENOENT");
        });

        it("exit before first output: error diagnostics come from close with the stderr tail", () => {
            const { camera, children, logger } = setup();
            (camera as any).pendingSessions.s1 = { address: "1.2.3.4" };
            const calls: any[][] = [];
            camera.handleStreamRequest(START, (...a: any[]) => calls.push(a));
            children[0].emit("exit", 1, null);
            children[0].emit("close", 1, null);
            expect(calls).to.have.length(1);
            expect(calls[0][0]).to.be.instanceOf(Error);
            expect(logger.messages.error.join("\n")).to.contain("code: 1");
        });

        it("late stderr before close is part of the reported tail", () => {
            const { camera, children, logger } = setup();
            (camera as any).pendingSessions.s1 = { address: "1.2.3.4" };
            const calls: any[][] = [];
            camera.handleStreamRequest(START, (...a: any[]) => calls.push(a));
            // simulate a started stream whose callback already happened, then a failure with late stderr
            children[0].stderr.emit("data", Buffer.from("frame=1\n"));
            expect(calls).to.have.length(1);
            children[0].emit("exit", 1, null);
            children[0].stderr.emit("data", Buffer.from("Server returned 404\n"));
            children[0].emit("close", 1, null);
            expect(logger.messages.error.join("\n")).to.contain("Server returned 404");
            expect(calls).to.have.length(1);
        });

        it("exit (null, SIGKILL) before first output gives one error callback", () => {
            const { camera, children } = setup();
            (camera as any).pendingSessions.s1 = { address: "1.2.3.4" };
            const calls: any[][] = [];
            camera.handleStreamRequest(START, (...a: any[]) => calls.push(a));
            children[0].emit("exit", null, "SIGKILL");
            children[0].emit("close", null, "SIGKILL");
            expect(calls).to.have.length(1);
            expect(calls[0][0]).to.be.instanceOf(Error);
        });

        it("STOP of a running session kills and clears it", () => {
            const { camera, children } = setup();
            (camera as any).pendingSessions.s1 = { address: "1.2.3.4" };
            camera.handleStreamRequest(START, () => {});
            expect((camera as any).ongoingSessions.s1).to.not.equal(undefined);
            const calls: any[][] = [];
            camera.handleStreamRequest({ type: StreamRequestTypes.STOP, sessionID: "s1" } as any, (...a: any[]) =>
                calls.push(a),
            );
            expect(children[0].killed).to.deep.equal(["SIGKILL"]);
            expect((camera as any).ongoingSessions).to.deep.equal({});
            expect(calls).to.deep.equal([[]]);
        });
    });

    describe("snapshot", () => {
        it("timeout kills the child and calls back once with an error", () => {
            clock = sinon.useFakeTimers();
            const { camera, children } = setup();
            const calls = snapshot(camera);
            clock.tick(19999);
            expect(calls).to.have.length(0);
            clock.tick(2);
            expect(children[0].killed).to.deep.equal(["SIGKILL"]);
            expect((camera as any).snapshotProcesses.has(children[0])).to.equal(true); // removed on close
            children[0].emit("close", null, "SIGKILL"); // late close must not call again
            expect((camera as any).snapshotProcesses.size).to.equal(0);
            expect(calls).to.have.length(1);
            expect(calls[0][0]).to.be.instanceOf(Error);
            expect(calls[0][0].message).to.contain("did not finish");
        });

        it("exit 0 with an empty image gives an error", () => {
            const { camera, children } = setup();
            const calls = snapshot(camera);
            children[0].emit("close", 0, null);
            expect(calls).to.have.length(1);
            expect(calls[0][0]).to.be.instanceOf(Error);
        });

        it("non-zero exit gives an error including the stderr tail", () => {
            const { camera, children, logger } = setup();
            const calls = snapshot(camera);
            children[0].stderr.emit("data", Buffer.from("line one\nConnection refused\n"));
            children[0].emit("close", 1, null);
            expect(calls).to.have.length(1);
            expect(calls[0][0]).to.be.instanceOf(Error);
            expect(calls[0][0].message).to.contain("Connection refused").and.contain("code 1");
            expect(logger.messages.debug.join("\n")).to.contain("Connection refused");
            expect(logger.messages.warn.join("\n")).to.contain("Connection refused");
        });

        it("ENOENT is reported clearly, once", () => {
            const { camera, children, logger } = setup();
            const calls = snapshot(camera);
            const err: any = new Error("spawn ffmpeg ENOENT");
            err.code = "ENOENT";
            children[0].pid = undefined;
            children[0].emit("error", err);
            children[0].emit("close", -2, null);
            expect(calls).to.have.length(1);
            expect(calls[0][0].message).to.contain("'ffmpeg'").and.contain("ENOENT");
            expect(logger.messages.error.filter(m => m.includes("ENOENT"))).to.have.length(1);
            expect(logger.messages.warn.filter(m => m.includes("exited with code"))).to.have.length(0);
        });

        it("a complete JPEG counts although ffmpeg failed at a second image; a cut one does not", () => {
            const { camera, children, logger } = setup();
            const jpeg = Buffer.from([0xff, 0xd8, 0xff, 1, 2, 0xff, 0xd9]);
            const good = snapshot(camera);
            children[0].stdout.emit("data", jpeg);
            children[0].emit("close", 234, null);
            expect(good).to.deep.equal([[undefined, jpeg]]);
            expect(logger.messages.warn).to.have.length(0);
            const cut = snapshot(camera);
            children[1].stdout.emit("data", jpeg.subarray(0, 5));
            children[1].emit("close", 234, null);
            expect(cut[0][0]).to.be.instanceOf(Error);
        });

        it("the same start error is logged once until ffmpeg starts again", () => {
            const { camera, children, logger } = setup();
            const fail = (): void => {
                snapshot(camera);
                const child = children[children.length - 1];
                child.pid = undefined;
                child.emit("error", Object.assign(new Error("spawn ffmpeg ENOENT"), { code: "ENOENT" }));
            };
            fail();
            fail();
            expect(logger.messages.error).to.have.length(1);
            snapshot(camera);
            children[2].emit("spawn");
            fail();
            expect(logger.messages.error).to.have.length(2);
        });

        it("exit 0 returns the image", () => {
            const { camera, children } = setup();
            const calls = snapshot(camera);
            children[0].stdout.emit("data", Buffer.from("ab"));
            children[0].stdout.emit("data", Buffer.from("cd"));
            children[0].emit("close", 0, null);
            expect(calls).to.have.length(1);
            expect(calls[0][0]).to.equal(undefined);
            expect(calls[0][1].toString()).to.equal("abcd");
        });
    });

    describe("numberOfStreams", () => {
        const services = (extra: any): number =>
            accessory(extra).services.filter((s: any) => s.UUID === Service.CameraRTPStreamManagement.UUID).length;

        it("HomeKit gets as many streams as configured, two without a number", () => {
            expect(services({})).to.equal(2);
            expect(services({ numberOfStreams: undefined })).to.equal(2);
            expect(services({ numberOfStreams: 1 })).to.equal(1);
            expect(services({ numberOfStreams: 4 })).to.equal(4);
        });
    });

    describe("identity", () => {
        const id = (extra: any): string => accessory(extra).UUID;

        it("comes from the pinned seed and survives a new name", () => {
            const seed = { hapUuidSeed: ":Old name" };
            expect(id({ ...seed, name: "New name" })).to.equal(uuid.generate(":Old name"));
        });
    });
});
