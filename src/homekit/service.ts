import type { Configuration } from "../shared/config/types";
import type { Accessory } from "@homebridge/hap-nodejs";
import { Characteristic } from "@homebridge/hap-nodejs";
import type { IHomeKitBridgeBindingFactory, ILogger } from "../lib/interfaces";
import { watchAvailability, type IAvailabilityConversion, type IAvailabilityWatch } from "./availability";
import { initCharacteristic } from "./characteristic/setup";
import { asText, getOrCreateService, ServiceConfigError } from "./service-creation";
import { addFolderNames, sanitizeServiceName, type IFolderNaming } from "./service-names";

/** Builds the configured services of a device or camera, for example a lamp with "On" and "Brightness". */
export class YahkaServiceInitializer {
    constructor(
        private FBridgeFactory: IHomeKitBridgeBindingFactory,
        private FLogger: ILogger,
    ) {}

    /**
     * Adds all configured services to the device. Wrong entries are skipped with an error in the log; `logName` is the
     * name used there.
     */
    public initServices(
        hapDevice: Accessory,
        serviceConfigs: Configuration.IServiceConfig[] | undefined,
        availabilityIobState?: string,
        availabilityConversion?: IAvailabilityConversion,
        logName: string = hapDevice.displayName,
        naming?: IFolderNaming,
    ): void {
        if (serviceConfigs == null) {
            return;
        }

        const availability = watchAvailability(
            this.FBridgeFactory,
            this.FLogger,
            logName,
            availabilityIobState,
            availabilityConversion,
        );

        // '' has always counted as an empty list; a longer text would be read letter by letter
        if (!Array.isArray(serviceConfigs) && (serviceConfigs as unknown) !== "") {
            throw new Error("the service list is not a list");
        }

        // Only what HomeKit has never been shown is left out (a ServiceConfigError). Anything else fails the whole
        // accessory, so that a service HomeKit knows does not disappear silently.
        const skipped = new Set<Configuration.IServiceConfig>();
        for (const service of serviceConfigs) {
            try {
                this.initService(hapDevice, service, availability, logName, naming);
            } catch (e) {
                if (!(e instanceof ServiceConfigError)) {
                    throw e;
                }
                skipped.add(service);
                this.FLogger.error(e.message);
            }
        }

        for (const service of serviceConfigs) {
            if (!skipped.has(service)) {
                this.establishServiceLinks(hapDevice, service);
            }
        }
    }

    private initService(
        hapDevice: Accessory,
        serviceConfig: Configuration.IServiceConfig,
        availability: IAvailabilityWatch,
        logName: string,
        naming?: IFolderNaming,
    ): void {
        if (serviceConfig.enabled === false) {
            this.FLogger.debug(`[${logName}] service ${serviceConfig.name} is disabled`);
            return;
        }

        const { hapService, isNew } = getOrCreateService(hapDevice, serviceConfig, this.FLogger, logName);

        if (serviceConfig.isHidden != null) {
            hapService.setHiddenService(serviceConfig.isHidden);
        }

        if (serviceConfig.isPrimary != null) {
            hapService.setPrimaryService(serviceConfig.isPrimary);
        }

        // a stored service may lack the array, then it has no characteristics
        const characteristics = Array.isArray(serviceConfig.characteristics) ? serviceConfig.characteristics : [];
        for (const charactConfig of characteristics) {
            initCharacteristic(
                this.FBridgeFactory,
                this.FLogger,
                hapService,
                charactConfig,
                availability,
                logName,
                naming,
            );
        }

        // the name still is the service's own one: no Name characteristic of the configuration has set another
        const ownName =
            hapService.testCharacteristic(Characteristic.Name) &&
            hapService.getCharacteristic(Characteristic.Name).value === hapService.displayName;

        sanitizeServiceName(hapService, logName, this.FLogger);

        if (naming && ownName) {
            addFolderNames(hapService, serviceConfig, naming);
        }

        if (isNew) {
            hapDevice.addService(hapService);
        }
    }

    private establishServiceLinks(hapDevice: Accessory, serviceConfig: Configuration.IServiceConfig): void {
        if (serviceConfig.enabled == false) {
            return;
        }
        const linkTo = asText(serviceConfig.linkTo);
        if (linkTo == null) {
            return;
        }
        if (linkTo === "") {
            return;
        }

        const existingService = hapDevice.getService(asText(serviceConfig.name));
        const linkToService = hapDevice.getService(linkTo);
        if (existingService == null || linkToService == null) {
            this.FLogger.error(
                `[${serviceConfig.name}] unable to establish link between ${serviceConfig.linkTo} and ${serviceConfig.name} - one of the services was not found or is disabled`,
            );
            return;
        }
        linkToService.addLinkedService(existingService);
        this.FLogger.debug(
            `[${serviceConfig.name}] established link from ${existingService.displayName} to ${linkToService.displayName}`,
        );
    }
}
