import { join } from "node:path";
import { randomInt } from "node:crypto";
import { createBinding } from "./adapter/binding";
import { logConfigIssues, persistNative, prepareConfig, publishedUsernames } from "./adapter/config";
import { convertStateValueToNumber } from "./adapter/state-value";
import { THomeKitBridge } from "./homekit/bridge";
import { THomeKitIPCamera } from "./homekit/camera";
import { createPortClaims } from "./homekit/port-claims";
import type { IPublishOptions } from "./homekit/publish";
import { initHAP, deinitHAP } from "./homekit/hap-runtime";
import type { IHomeKitBridgeBinding, IHomeKitBridgeBindingFactory, IInOutChangeNotify } from "./lib/interfaces";
import { runPersistFilePreflight } from "./lib/preflight";
import { CURRENT_CONFIG_VERSION, isFutureConfig, labelInFolder, type INativeConfig, type Rng } from "./shared/config";
import { formatFolderPath, parseFolderPath } from "./shared/config/folders";
import type { Configuration } from "./shared/config/types";

export interface ISubscriptionRequest {
    subscriptionIdentifier: string;
    subscriptionEvent: (ioValue: any, callback: IInOutChangeNotify) => void;
}
export interface ISubscriptionRequester {
    subscriptionRequests: ISubscriptionRequest[];
}

/**
 * Random numbers for the PIN and the bridge address, from the system's secure generator so that nobody can guess them.
 */
export const secureRng: Rng = () => randomInt(0, 2 ** 32) / 2 ** 32;

/** How long stopping may take. Must be shorter than `common.stopTimeout`, or js-controller kills the adapter. */
const UNLOAD_TIMEOUT_MS = 4000;

/** How long to wait before a failed publish is tried again. */
const PUBLISH_RETRY_MS = 30_000;

/**
 * Starts and stops everything: builds the bridge, own devices and cameras when the instance starts, passes state
 * changes on to them and takes them offline on unload.
 */
export class TIOBrokerAdapter implements IHomeKitBridgeBindingFactory {
    stateToEventMap: Map<string, IInOutChangeNotify[]> = new Map<string, IInOutChangeNotify[]>();
    devices: Array<THomeKitBridge | THomeKitIPCamera> = [];
    verboseHAPLogging: boolean = false;
    private publishOptions: IPublishOptions = {};
    private unloading = false;

    constructor(
        private adapter: ioBroker.Adapter,
        private dataDir: string,
        private rng: Rng = secureRng,
    ) {
        adapter.on("ready", this.adapterReady.bind(this));
        adapter.on("stateChange", this.handleState.bind(this));
        adapter.on("unload", this.handleUnload.bind(this));
    }

    private async adapterReady(): Promise<void> {
        try {
            await this.setConnected(false);
            const allPublished = await this.startup();
            if (this.unloading) {
                return;
            }
            await this.setConnected(allPublished);
        } catch (e) {
            this.adapter.log.error(`startup failed: ${(e as Error)?.stack ?? String(e)}`);
        }
    }

    /** Shows in ioBroker whether everything is published: bridge, own devices and cameras. */
    private async setConnected(connected: boolean): Promise<void> {
        try {
            await this.adapter.setStateAsync("info.connection", { val: connected, ack: true });
        } catch (e) {
            this.adapter.log.debug(`could not set info.connection: ${String(e)}`);
        }
    }

    /**
     * Starts yahka: first the config with its migration, then the check of the pairing files, then the devices. This
     * order protects the pairings.
     */
    private async startup(): Promise<boolean> {
        const log = this.adapter.log;
        log.info("adapter ready, checking config");
        const instanceId = `system.adapter.${this.adapter.name}.${this.adapter.instance}`;
        const hapDataDir = join(this.dataDir, `${this.adapter.name}.${this.adapter.instance}.hapdata`);
        const backupDir = join(this.dataDir, `${this.adapter.name}.${this.adapter.instance}`, "backups");

        const original: INativeConfig = this.adapter.config;
        if (isFutureConfig(original)) {
            log.error(
                `the configuration has configVersion ${original.configVersion}, but this yahka version only understands up to ${CURRENT_CONFIG_VERSION}. ` +
                    "It was created by a newer yahka version: nothing is published. Install the newer version again or restore a backup.",
            );
            return false;
        }

        const { config, persist } = prepareConfig(this.adapter, original, { hapDataDir, backupDir }, this.rng);
        if (persist) {
            await persistNative(this.adapter, instanceId, config, original);
        }
        logConfigIssues(log, config);

        const { blocked } = runPersistFilePreflight(hapDataDir, publishedUsernames(config), backupDir, log);
        this.publishOptions = {
            isPublishBlocked: username => blocked.has(username),
            claimPort: createPortClaims(),
            waitForRetry: () => this.waitForRetry(),
        };

        if (!this.setupHAP(config, hapDataDir)) {
            return false;
        }

        if (this.unloading) {
            return false;
        }
        let bridgeCreated = false;
        if (typeof config.bridge?.ident !== "string") {
            log.error(
                "bridge.ident is missing: the bridge is not created (an existing ident is never generated or changed)",
            );
        } else {
            this.createHomeKitBridges(config);
            bridgeCreated = true;
        }
        const camerasCreated = this.createCameraDevices(config);

        const results = await Promise.all(this.devices.map(d => d.publishResult));
        return bridgeCreated && camerasCreated && results.every(Boolean);
    }

    /** Waits before the next attempt. Never ends after a stop, so that nothing is published any more. */
    private waitForRetry(): Promise<void> {
        return new Promise(resolve => {
            this.adapter.setTimeout(() => {
                if (!this.unloading) {
                    resolve();
                }
            }, PUBLISH_RETRY_MS);
        });
    }

    private setupHAP(config: INativeConfig, hapDataDir: string): boolean {
        this.verboseHAPLogging = config.bridge?.verboseLogging == true;
        try {
            initHAP(
                hapDataDir,
                this.handleHAPLogEvent.bind(this),
                m => this.adapter.log.warn(m),
                this.verboseHAPLogging,
            );
        } catch (e) {
            // HAP storage is process-wide: publishing now would use another instance's hapdata and lose the pairing
            this.adapter.log.error(
                `cannot set the HAP storage path ${hapDataDir} (${e instanceof Error ? e.message : String(e)}); nothing is published. Yahka instances must not share a compact-mode process.`,
            );
            return false;
        }
        return true;
    }

    private createHomeKitBridges(config: INativeConfig): void {
        this.adapter.log.debug("creating bridge");
        // the caller has checked bridge.ident
        this.devices.push(
            new THomeKitBridge(
                config.bridge as Configuration.IBridgeConfig,
                this,
                this.adapter.log,
                this.publishOptions,
            ),
        );
    }

    /** Creates the cameras. One that fails does not stop the others; returns false then. */
    private createCameraDevices(config: INativeConfig): boolean {
        const cameraArray: Array<Configuration.ICameraConfig> | undefined = config.cameras;
        if (!Array.isArray(cameraArray)) {
            return true;
        }

        let allCreated = true;
        for (const [index, cameraConfig] of cameraArray.entries()) {
            if (typeof cameraConfig !== "object" || cameraConfig === null || Array.isArray(cameraConfig)) {
                this.adapter.log.warn(
                    `camera number ${index + 1} is not a camera entry and is skipped. Please remove it.`,
                );
                continue;
            }
            this.adapter.log.debug("creating camera");
            // the folder is added to the name in log messages where another camera has the same one
            const logName =
                labelInFolder(cameraArray, cameraConfig, "top level") ||
                `number ${index + 1} (${formatFolderPath(parseFolderPath(cameraConfig.groupString)) || "top level"})`;
            try {
                this.devices.push(
                    new THomeKitIPCamera(cameraConfig, this, this.adapter.log, this.publishOptions, logName),
                );
            } catch (e) {
                allCreated = false;
                this.adapter.log.error(
                    `camera ${logName} could not be created and is not published (${e instanceof Error ? e.message : String(e)}). Please check its settings.`,
                );
            }
        }
        return allCreated;
    }

    private handleHAPLogEvent(message: string): void {
        if (this.verboseHAPLogging) {
            this.adapter.log.debug(`HAP debug message: ${message}`);
        }
    }

    private handleState(id: string, state: ioBroker.State | null | undefined): void {
        // Warning, the state can be null if it was deleted
        const notifyArray = this.stateToEventMap.get(id);
        if (!notifyArray) {
            //this.adapter.log.debug('nobody subscribed for this state');
            return;
        }
        this.adapter.log.debug(`got a stateChange for [${id}]`);

        const converted = convertStateValueToNumber(state);

        for (const method of notifyArray) {
            try {
                method(converted);
            } catch (e) {
                this.adapter.log.error(
                    `state change of [${id}] could not be forwarded to one binding: ${e instanceof Error ? e.message : String(e)}`,
                );
            }
        }
    }

    private handleUnload(callback: () => void): void {
        this.unload().then(callback, callback);
    }

    /** Takes everything offline and stops ffmpeg when the instance stops. */
    private async unload(): Promise<void> {
        this.unloading = true;
        try {
            this.adapter.log.info("cleaning up ...");
            await this.setConnected(false);
            const devices = this.devices;
            this.devices = [];
            const shutdowns = Promise.all(
                devices.map(d =>
                    d
                        .shutdown()
                        .catch((e: unknown) =>
                            this.adapter.log.warn(`shutdown failed: ${e instanceof Error ? e.message : String(e)}`),
                        ),
                ),
            );
            await this.withTimeout(shutdowns, UNLOAD_TIMEOUT_MS);
            this.adapter.log.info("cleaned up ...");
        } catch (e) {
            this.adapter.log.warn(`cleanup failed: ${e instanceof Error ? e.message : String(e)}`);
        } finally {
            try {
                deinitHAP();
            } catch {
                // nothing left to do
            }
        }
    }

    /**
     * Stops waiting after `ms`, so that the adapter always ends in time. Uses a plain timer, because adapter timers may
     * not work while stopping.
     */
    private withTimeout(promise: Promise<unknown>, ms: number): Promise<void> {
        return new Promise<void>(resolve => {
            const timer = setTimeout(() => {
                this.adapter.log.warn(`cleanup did not finish within ${ms} ms`);
                resolve();
            }, ms);
            timer.unref();
            const done = (): void => {
                clearTimeout(timer);
                resolve();
            };
            promise.then(done, done);
        });
    }

    /** Connects a characteristic with its states; see `createBinding`. */
    public CreateBinding(
        characteristicConfig: Configuration.ICharacteristicConfig,
        changeNotify: IInOutChangeNotify,
    ): IHomeKitBridgeBinding | null | undefined {
        return createBinding(this.adapter, this.stateToEventMap, characteristicConfig, changeNotify);
    }
}
