import type { ChildProcess } from "node:child_process";
import { spawn } from "node:child_process";
import type {
    SnapshotRequest,
    PrepareStreamRequest,
    CameraStreamingDelegate,
    SnapshotRequestCallback,
    PrepareStreamCallback,
    StreamingRequest,
    StreamRequestCallback,
} from "@homebridge/hap-nodejs";
import { uuid, Accessory, CameraController, StreamRequestTypes, Categories } from "@homebridge/hap-nodejs";
import type { IHomeKitBridgeBindingFactory, ILogger } from "../lib/interfaces";
import { cameraStreams } from "../shared/config";
import type { Configuration } from "../shared/config/types";
import { setAccessoryInformation } from "./accessory-information";
import { publishUnlessBlocked, type IPublishOptions } from "./publish";
import { nameText } from "../shared/config/name-text";
import {
    fillPlaceholders,
    FFMPEG_COMMAND,
    spawnErrorMessage,
    terminateProcess,
    type SpawnError,
    hidePasswords,
} from "./camera/ffmpeg";
import { prepareSession, type SessionInfo } from "./camera/session";
import { collectSnapshot } from "./camera/snapshot";
import { streamArguments } from "./camera/stream-command";
import { watchStream } from "./camera/stream-process";
import { createStreamingOptions } from "./camera/streaming-options";
import { YahkaServiceInitializer } from "./service";

type OngoingSession = {
    localVideoPort: number;
    process: ChildProcess;
};

const FALLBACK_CAMERA_NAME = "Camera";
const SNAPSHOT_TIMEOUT_MS = 20000; // HAP warns at 8 s and rejects at 25 s

/**
 * A camera with still picture and live video, which ffmpeg delivers. Creating it also publishes it if it is enabled.
 */
export class THomeKitIPCamera implements CameraStreamingDelegate {
    // both are only set for an enabled camera
    private cameraController!: CameraController;
    private camera!: Accessory;
    private pendingSessions: Record<string, Partial<SessionInfo>> = {};
    private ongoingSessions: Record<string, OngoingSession> = {};
    private serviceInitializer: YahkaServiceInitializer;
    private snapshotProcesses = new Set<ChildProcess>();
    private shuttingDown = false;
    private lastStartError: string | undefined;

    /** Starts ffmpeg; tests replace it. */
    public spawnFn: typeof spawn = spawn;
    public snapshotTimeoutMs = SNAPSHOT_TIMEOUT_MS;

    /** True when the camera is published or switched off. */
    public publishResult: Promise<boolean> = Promise.resolve(true);
    constructor(
        private camConfig: Configuration.ICameraConfig,
        FBridgeFactory: IHomeKitBridgeBindingFactory,
        private FLogger: ILogger,
        private publishOptions: IPublishOptions = {},
        private logName: string = camConfig.name,
    ) {
        this.serviceInitializer = new YahkaServiceInitializer(FBridgeFactory, FLogger);
        this.init();
    }

    init(): void {
        if (!this.camConfig.enabled) {
            return;
        }
        this.createCameraDevice();
        this.createCameraController();
        this.createAdditionalServices();
        this.publishCamera();
    }

    private createCameraDevice(): void {
        // without a seed: a camera that was added with 1.1.x after a downgrade
        const seed = this.camConfig.hapUuidSeed || `${this.camConfig.ident}:${this.camConfig.name}`;
        const deviceID = uuid.generate(seed);
        const name = nameText(this.camConfig.name);
        if (name === undefined) {
            this.FLogger.warn(
                `camera ${this.logName} has no name; HomeKit is told "${FALLBACK_CAMERA_NAME}". Please give it a name.`,
            );
        }
        const hapDevice = new Accessory(name ?? FALLBACK_CAMERA_NAME, deviceID);
        setAccessoryInformation(hapDevice, this.camConfig);

        hapDevice.on("identify", (paired, callback) => {
            this.FLogger.debug("camera identify");
            callback(); // success
        });

        this.camera = hapDevice;
    }

    public streamCount(): number {
        return cameraStreams(this.camConfig.numberOfStreams);
    }

    public createCameraController(): void {
        this.cameraController = new CameraController({
            cameraStreamCount: this.streamCount(),
            delegate: this,
            streamingOptions: createStreamingOptions(this.camConfig),
        });

        this.camera.configureController(this.cameraController);
    }

    public createAdditionalServices(): void {
        this.serviceInitializer.initServices(this.camera, this.camConfig.services);
    }

    private publishCamera(): void {
        const { username, port, pincode, interface: networkInterface } = this.camConfig;
        const bind = networkInterface !== "" ? networkInterface : undefined;
        this.publishResult = publishUnlessBlocked(
            this.publishOptions,
            `camera ${this.logName}`,
            this.camConfig,
            { username, port, pincode, category: Categories.CAMERA, bind },
            this.FLogger,
            info => this.camera.publish(info, false),
        );
    }

    /**
     * Takes the camera offline and makes sure no ffmpeg process stays behind. Uses plain timers, because adapter timers
     * may not work while stopping.
     */
    public async shutdown(graceMs = 2000): Promise<void> {
        this.shuttingDown = true;
        const processes = [...Object.values(this.ongoingSessions).map(s => s.process), ...this.snapshotProcesses];
        this.ongoingSessions = {};
        this.pendingSessions = {};
        this.snapshotProcesses.clear();
        await Promise.all(processes.map(p => terminateProcess(p, graceMs, this.FLogger)));
        try {
            await this.camera?.unpublish();
        } catch (e) {
            this.FLogger.warn(
                `unpublishing camera ${this.logName} failed: ${e instanceof Error ? e.message : String(e)}`,
            );
        }
    }

    /** Logs why ffmpeg did not start, but only once: the Home app tries again many times a second. */
    private reportStartError(error: SpawnError): void {
        const message = spawnErrorMessage(error);
        if (message !== this.lastStartError) {
            this.lastStartError = message;
            this.FLogger.error(`camera ${this.logName}: ${message}`);
        }
    }

    private startFfmpeg(args: string[]): ChildProcess {
        try {
            const ffmpeg = this.spawnFn(FFMPEG_COMMAND, args);
            ffmpeg.on("spawn", () => (this.lastStartError = undefined));
            ffmpeg.on("error", (error: SpawnError) => this.reportStartError(error));
            return ffmpeg;
        } catch (e) {
            this.reportStartError(e as SpawnError);
            throw e;
        }
    }

    /** Called by HAP for the still picture. */
    public handleSnapshotRequest(request: SnapshotRequest, callback: SnapshotRequestCallback): void {
        const params = {
            source: this.camConfig.source,
            width: request.width,
            height: request.height,
        };
        const ffmpegCommand = fillPlaceholders(this.camConfig.ffmpegCommandLine.snapshot, params);

        this.FLogger.debug(`Snapshot run: ${FFMPEG_COMMAND} ${hidePasswords(ffmpegCommand.join(" "))}`);
        let ffmpeg: ChildProcess;
        try {
            ffmpeg = this.startFfmpeg(ffmpegCommand);
        } catch (e) {
            callback(new Error(spawnErrorMessage(e as SpawnError)));
            return;
        }
        this.snapshotProcesses.add(ffmpeg);
        collectSnapshot(
            ffmpeg,
            this.snapshotProcesses,
            this.snapshotTimeoutMs,
            () => this.shuttingDown,
            this.FLogger,
            callback,
        );
    }

    /** Called by HAP before a stream starts: agrees on the ports and keys. */
    public prepareStream(request: PrepareStreamRequest, callback: PrepareStreamCallback): void {
        const { sessionInfo, response } = prepareSession(request);
        this.pendingSessions[request.sessionID] = sessionInfo;
        callback(undefined, response);
    }

    /** Called by HAP to start, change or stop a prepared stream. */
    public handleStreamRequest(request: StreamingRequest, callback: StreamRequestCallback): void {
        const sessionId = request.sessionID;
        switch (request.type) {
            case StreamRequestTypes.START: {
                this.startStreaming(request, callback);
                break;
            }

            case StreamRequestTypes.RECONFIGURE:
                callback();
                break;

            case StreamRequestTypes.STOP:
                this.stopStreaming(sessionId);
                callback();
                break;
        }
    }

    private startStreaming(
        request: StreamingRequest & { type: StreamRequestTypes.START },
        callback: StreamRequestCallback,
    ): void {
        const sessionId = request.sessionID;
        const sessionInfo = this.pendingSessions[sessionId];
        this.FLogger.debug(`Session Request: ${JSON.stringify(request, undefined, 2)}`);
        if (!sessionInfo) {
            this.FLogger.warn(`stream start for unknown session ${sessionId}: no prepared session`);
            callback(new Error(`no pending stream session ${sessionId}`));
            return;
        }

        const ffmpegCommand = streamArguments(this.camConfig, request, sessionInfo);

        this.FLogger.debug(`Stream run: ${FFMPEG_COMMAND} ${hidePasswords(ffmpegCommand.join(" "))}`);
        let called = false;
        const callbackOnce = (error?: Error): void => {
            if (called) {
                return;
            }
            called = true;
            callback(error);
        };
        let ffmpeg: ChildProcess;
        try {
            ffmpeg = this.startFfmpeg(ffmpegCommand);
        } catch (e) {
            const message = spawnErrorMessage(e as SpawnError);
            delete this.pendingSessions[sessionId];
            callbackOnce(new Error(message));
            return;
        }

        watchStream(
            ffmpeg,
            {
                answer: callbackOnce,
                drop: () => {
                    if (this.ongoingSessions[sessionId]?.process === ffmpeg) {
                        delete this.ongoingSessions[sessionId];
                    }
                },
                forceStop: () => this.cameraController?.forceStopStreamingSession(sessionId),
            },
            this.FLogger,
        );

        this.ongoingSessions[sessionId] = {
            localVideoPort: 0,
            process: ffmpeg,
        };
        delete this.pendingSessions[sessionId];
    }

    private stopStreaming(sessionId: string): void {
        const ongoingSession = this.ongoingSessions[sessionId];
        delete this.pendingSessions[sessionId];
        if (!ongoingSession) {
            this.FLogger.debug(`stop for session ${sessionId} without a running stream`);
            return;
        }
        try {
            ongoingSession.process.kill("SIGKILL");
        } catch (e) {
            this.FLogger.error("Error occurred terminating the video process!");
            this.FLogger.error(e as string); // the error itself goes to the adapter log, as before
        }

        delete this.ongoingSessions[sessionId];

        this.FLogger.debug("Stopped streaming session!");
    }
}
