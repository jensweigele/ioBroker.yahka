import { join } from "node:path";
import { formatFolderPath, labelInFolder, parseFolderPath } from "../shared/config/folders";
import { folderNamesEnabled, withFolderNames } from "../shared/config/homekit-name";
import { nameText } from "../shared/config/name-text";
import type { Configuration } from "../shared/config/types";
import { importHAPCommunityTypesAndFixes } from "./community-types";
import { Accessory, AccessoryEventTypes, Bridge, uuid, Characteristic, Service } from "@homebridge/hap-nodejs";
import type { CharacteristicWarning } from "@homebridge/hap-nodejs";
import { sanitizeAccessoryName, setAccessoryInformation } from "./accessory-information";
import { createCharacteristicWarningHandler } from "./bridge/characteristic-warnings";
import { collectPinnedIdentities, deviceIdentity, type IPinnedIdentities } from "./bridge/identities";
import { publishUnlessBlocked, type IPublishOptions } from "./publish";
import { logComplianceSummaries } from "./compliance";
import { YahkaServiceInitializer } from "./service";
import type { IFolderNaming } from "./service-names";
import type { IHomeKitBridgeBindingFactory, ILogger } from "../lib/interfaces";
import { readAdapterVersion } from "../lib/adapter-version";

const adapterVersion = readAdapterVersion(join(__dirname, ".."));

importHAPCommunityTypesAndFixes();

type IPublishingMethod = () => Promise<boolean>;

const FALLBACK_BRIDGE_NAME = "Yahka";

/**
 * The bridge the user adds in the Home app, with all its devices and the ones published on their own. Creating it also
 * publishes it; `publishResult` tells whether that worked.
 */
export class THomeKitBridge {
    private bridgeObject!: Bridge; // set by init(), which the constructor calls
    private serviceInitializer: YahkaServiceInitializer;
    private identities: IPinnedIdentities = { pinned: new Map(), reserved: new Set() };

    /** Everything that was published and has to go offline when the adapter stops. */
    private publishedAccessories: Accessory[] = [];

    /** True when the bridge and all own devices are published. */
    public publishResult: Promise<boolean> = Promise.resolve(true);

    /** The identity of each device as text, for log messages. */
    private uuidSeeds = new Map<Accessory, string>();
    private readonly handleCharacteristicWarning: (warning: CharacteristicWarning) => void;

    /** Identities of devices that could not be built, so that no other device takes them. */
    private failedIds = new Set<string>();

    /** Accessories published as their own device. */
    private ownDevices: Accessory[] = [];
    constructor(
        private config: Configuration.IBridgeConfig,
        FBridgeFactory: IHomeKitBridgeBindingFactory,
        private FLogger: ILogger,
        private publishOptions: IPublishOptions = {},
    ) {
        this.serviceInitializer = new YahkaServiceInitializer(FBridgeFactory, FLogger);
        this.handleCharacteristicWarning = createCharacteristicWarningHandler(FLogger);
        this.init();
    }

    public init(): void {
        this.bridgeObject = this.setupBridge();
        const devicesToPublish: IPublishingMethod[] = [];
        // bridged devices HomeKit would miss: it forgets what it knows about a device a paired bridge comes up without
        const missing: string[] = [];

        const devices = this.config.devices;
        if (devices) {
            if (!Array.isArray(devices)) {
                throw new Error("the device list is not a list");
            }
            this.identities = collectPinnedIdentities(this.config.ident, devices, this.FLogger, device =>
                this.label(device),
            );
            for (const device of devices) {
                if (device.enabled === false) {
                    continue;
                }
                try {
                    const hapDevice = this.createDevice(device);
                    if (device.publishAsOwnDevice) {
                        this.ownDevices.push(hapDevice);
                        const label = this.label(device);
                        devicesToPublish.push(() => this.publishOwnDevice(device, hapDevice, label));
                    } else {
                        this.addBridgedDevice(device, hapDevice);
                    }
                } catch (e) {
                    const reason = e instanceof Error ? e.message : String(e);
                    if (device.publishAsOwnDevice) {
                        this.FLogger.error(
                            `device ${this.label(device)} could not be created and is not published (${reason}). Please check its settings.`,
                        );
                        devicesToPublish.push(() => Promise.resolve(false)); // the adapter is not fully connected
                    } else {
                        missing.push(`${this.label(device)} (${reason})`);
                    }
                }
            }
        }

        this.runComplianceCheck();

        if (missing.length > 0) {
            this.FLogger.error(
                `bridge ${this.bridgeObject.displayName} is not published, because these devices could not be created: ${missing.join(", ")}. ` +
                    "Please fix or disable them. Until then all devices of this bridge stay offline, so that the Home app does not forget them.",
            );
            devicesToPublish.unshift(() => Promise.resolve(false));
        } else {
            devicesToPublish.unshift(() => this.publishBridge());
        }

        this.publishResult = Promise.all(devicesToPublish.map(m => m())).then(results => results.every(Boolean));
    }

    private publishBridge(): Promise<boolean> {
        return this.publish(this.bridgeObject, `bridge ${this.bridgeObject.displayName}`, this.config, {
            username: this.config.username,
            port: this.config.port,
            pincode: this.config.pincode,
            category: 2,
            bind: this.config.interface != "" ? this.config.interface : undefined,
        });
    }

    private publishOwnDevice(
        device: Configuration.IDeviceConfig,
        hapDevice: Accessory,
        label: string,
    ): Promise<boolean> {
        return this.publish(hapDevice, `device ${label}`, device, {
            // an unset username or pincode makes HAP reject the publish, which is logged
            username: device.username as string,
            port: device.port,
            pincode: device.pincode as string,
            category: device.category,
            bind: device.interface,
        });
    }

    /** Adds a device to the bridge. If HAP refuses it, only this one is left out, because HomeKit never knew it. */
    private addBridgedDevice(device: Configuration.IDeviceConfig, hapDevice: Accessory): void {
        try {
            this.bridgeObject.addBridgedAccessory(hapDevice);
        } catch (e) {
            this.FLogger.warn(
                `could not add device ${this.label(device)} (uuid ${hapDevice.UUID}, seed ${this.uuidSeeds.get(hapDevice)}): ${e instanceof Error ? e.message : String(e)}`,
            );
            this.FLogger.warn(`Error by adding: ${JSON.stringify(device)}`);
        }
    }

    /** Logs problems that could cause "No Response", if verbose logging is on. Never stops the start. */
    private runComplianceCheck(): void {
        if (this.config.verboseLogging !== true) {
            return;
        }
        try {
            logComplianceSummaries(
                [this.bridgeObject, ...this.bridgeObject.bridgedAccessories, ...this.ownDevices],
                this.FLogger,
            );
        } catch {
            // diagnostics must not get in the way of publishing
        }
    }

    private publish(
        accessory: Accessory,
        label: string,
        config: Configuration.IBridgeConfig | Configuration.IDeviceConfig,
        info: Parameters<typeof publishUnlessBlocked>[3],
    ): Promise<boolean> {
        return publishUnlessBlocked(this.publishOptions, label, config, info, this.FLogger, publishInfo => {
            if (!this.publishedAccessories.includes(accessory)) {
                this.publishedAccessories.push(accessory);
            }
            return accessory.publish(publishInfo);
        });
    }

    /** Takes the bridge and all own devices offline. */
    public async shutdown(): Promise<void> {
        const accessories = this.publishedAccessories;
        this.publishedAccessories = [];
        await Promise.all(
            accessories.map(async accessory => {
                try {
                    await accessory.unpublish();
                } catch (e) {
                    this.FLogger.warn(
                        `unpublishing ${accessory.displayName} failed: ${e instanceof Error ? e.message : String(e)}`,
                    );
                }
            }),
        );
    }

    private setupBridge(): Bridge {
        const name = nameText(this.config.name);
        if (name === undefined) {
            this.FLogger.warn(
                `the bridge has no name; HomeKit is told "${FALLBACK_BRIDGE_NAME}". Please give it a name.`,
            );
        }
        const hapBridge = new Bridge(name ?? FALLBACK_BRIDGE_NAME, uuid.generate(this.config.ident));
        sanitizeAccessoryName(hapBridge, this.FLogger);
        setAccessoryInformation(hapBridge, this.config, adapterVersion);

        hapBridge.on(AccessoryEventTypes.CHARACTERISTIC_WARNING, this.handleCharacteristicWarning);

        // Listen for bridge identification event
        hapBridge.on("identify", (paired, callback) => {
            this.FLogger.debug(`Node Bridge identify:${paired}`);
            callback(); // success
        });
        return hapBridge;
    }

    /** Names a device in the log so that the user can find it: with its folder, or its position when it has no name. */
    private label(device: Configuration.IDeviceConfig): string {
        const devices = this.config.devices ?? [];
        return (
            labelInFolder(devices, device, "top level") ||
            `number ${devices.indexOf(device) + 1} (${formatFolderPath(parseFolderPath(device.groupString)) || "top level"})`
        );
    }

    /** Builds a device with all its services. Throws when that is not possible. */
    private createDevice(device: Configuration.IDeviceConfig): Accessory {
        const identity = deviceIdentity(
            this.config.ident,
            device,
            this.identities.pinned.get(device),
            id =>
                // an own device never made way for a bridged one that comes after it
                (!device.publishAsOwnDevice && this.identities.reserved.has(id)) ||
                this.failedIds.has(id) ||
                this.bridgeObject.bridgedAccessories.some(a => a.UUID == id),
        );
        try {
            return this.buildAccessory(device, identity);
        } catch (e) {
            if (!device.publishAsOwnDevice) {
                this.failedIds.add(identity.deviceID);
            }
            throw e;
        }
    }

    private buildAccessory(
        device: Configuration.IDeviceConfig,
        { devName, deviceID, seed }: ReturnType<typeof deviceIdentity>,
    ): Accessory {
        const name = nameText(device.name);
        const label = this.label(device);
        // the accessory's name (with a `_n` suffix, if any), plus the folder when the configured name is not unique
        const logName = name === undefined ? `${devName} (${label})` : `${devName}${label.slice(name.length)}`;
        if (name === undefined) {
            this.FLogger.warn(`device ${label} has no name; HomeKit is told "${devName}". Please give it a name.`);
        }
        this.FLogger.info(`adding ${logName} with UUID: ${deviceID}`);
        const hapDevice = new Accessory(devName, deviceID);
        this.uuidSeeds.set(hapDevice, seed);
        sanitizeAccessoryName(hapDevice, this.FLogger);
        const naming = this.folderNaming(device);
        if (naming) {
            // only the value HomeKit is told: displayName, seed and UUID stay
            (hapDevice.getService(Service.AccessoryInformation) as Service)
                .getCharacteristic(Characteristic.Name)
                .updateValue(withFolderNames(naming.groupString, devName));
        }

        setAccessoryInformation(hapDevice, device);

        // before the first values are pushed (they may arrive before the device is added to the bridge)
        hapDevice.on(AccessoryEventTypes.CHARACTERISTIC_WARNING, this.handleCharacteristicWarning);

        hapDevice.on("identify", (paired, callback) => {
            this.FLogger.debug(`[${this.label(device)}] device identify`);
            callback(); // success
        });

        this.serviceInitializer.initServices(
            hapDevice,
            device.services,
            device.availableState,
            {
                function: device.availableStateConversionFunction,
                parameters: device.availableStateConversionParameters,
            },
            logName,
            naming,
        );
        return hapDevice;
    }

    /**
     * The folder to put in front of the names of this device; undefined when there is none or the user did not switch
     * that on.
     */
    private folderNaming(device: Configuration.IDeviceConfig): IFolderNaming | undefined {
        if (
            !folderNamesEnabled(this.config) ||
            device.publishAsOwnDevice ||
            parseFolderPath(device.groupString).length === 0
        ) {
            return undefined;
        }
        return { groupString: device.groupString, deviceName: nameText(device.name) ?? "" };
    }
}
