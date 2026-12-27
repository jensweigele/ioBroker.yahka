import type { Accessory } from "@homebridge/hap-nodejs";
import type { ILogger } from "../lib/interfaces";
import type { Configuration } from "../shared/config/types";
import { selectHapAdvertiser } from "./advertiser";
import { publishOnFreePort, type TPortClaim } from "./port-claims";

export interface IPublishOptions {
    /** True when the pairing files cannot be read or written, because publishing would then risk the pairing. */
    isPublishBlocked?: (username: string) => boolean;

    /** Tests a port before HAP gets it. */
    claimPort?: TPortClaim;

    /** Resolves when a failed publish may be tried again; without it there is one attempt. */
    waitForRetry?: () => Promise<void>;
}

type TPublishInfo = Parameters<Accessory["publish"]>[0];

/**
 * Makes a bridge, own device or camera visible to HomeKit, unless that would risk its pairing. False when it is not
 * published.
 */
export function publishUnlessBlocked(
    options: IPublishOptions,
    label: string,
    config: Configuration.IBridgeConfig | Configuration.IDeviceConfig | Configuration.ICameraConfig,
    info: Omit<TPublishInfo, "advertiser">,
    logger: ILogger,
    publish: (info: TPublishInfo) => Promise<void>,
): Promise<boolean> {
    if (options.isPublishBlocked?.(info.username)) {
        logger.error(`not publishing ${label}: its HAP persist file is not usable`);
        return Promise.resolve(false);
    }
    return publishOnFreePort(options, { port: info.port, bind: info.bind, label }, logger, (port, log) => {
        const advertiser = selectHapAdvertiser(config, log, label);
        log.info(`publishing ${label} on ${config.interface ?? "0.0.0.0"} using ${advertiser}`);
        return publish({ ...info, port, advertiser });
    });
}
