import type { Accessory } from "@homebridge/hap-nodejs";
import { Service } from "@homebridge/hap-nodejs";
import type { ILogger, THapServiceRegistry } from "../lib/interfaces";
import { SERVICE_TYPE_ALIASES } from "../shared/config/subtype-rules";
import type { Configuration } from "../shared/config/types";

/** Users can name a service "12", which is stored as a number; this makes it text again. */
export function asText<T>(name: T): T | string {
    return typeof name === "number" ? String(name) : name;
}

/** A mistake in the settings the user can fix. It is logged as a plain message without a stack. */
export class ServiceConfigError extends Error {}

/**
 * Finds the service on the accessory or creates it, so that no service is added twice. Throws a ServiceConfigError for a
 * service that has to be left out.
 */
export function getOrCreateService(
    hapDevice: Accessory,
    serviceConfig: Configuration.IServiceConfig,
    logger: ILogger,
    logName: string,
): { hapService: Service; isNew: boolean } {
    // old configs have old names
    serviceConfig.type = SERVICE_TYPE_ALIASES.get(serviceConfig.type) ?? serviceConfig.type;

    if (!(serviceConfig.type in Service)) {
        throw new ServiceConfigError(
            `device "${logName}": service "${serviceConfig.name}" has no valid service type ("${String(serviceConfig.type ?? "")}") and is skipped. Choose a service type for it or remove it.`,
        );
    }

    logger.debug(`[${logName}] adding Service ${serviceConfig.name}`);

    let isNew = false;
    let hapService = hapDevice.getService((Service as unknown as THapServiceRegistry)[serviceConfig.type]);
    if (hapService !== undefined) {
        const existingSubType = hapService.subtype ? hapService.subtype : "";
        if (existingSubType != serviceConfig.subType) {
            hapService = undefined;
        }
    }

    if (hapService === undefined) {
        hapService = new (Service as unknown as THapServiceRegistry)[serviceConfig.type](
            asText(serviceConfig.name),
            serviceConfig.subType,
        );
        isNew = true;
    }

    // the check of HAP's addService, made before anything is bound to the characteristics of a service that is left out
    const clash =
        isNew &&
        hapDevice.services.some(
            s => s.UUID === hapService.UUID && (!hapService.subtype || s.subtype === hapService.subtype),
        );
    if (clash) {
        const type = String(serviceConfig.type);
        throw new ServiceConfigError(
            `device "${logName}": service "${serviceConfig.name}" (${type}) needs a unique subtype and is skipped; HomeKit cannot tell two ${type} services apart. Give it a unique subtype or remove it.`,
        );
    }
    return { hapService, isNew };
}
