import { MDNSAdvertiser } from "@homebridge/hap-nodejs";
import { resolveAdvertiser, type IAdvertiserNode } from "../shared/config/advertiser";
import type { ILogger } from "../lib/interfaces";

/** Picks how HomeKit finds the bridge, own device or camera in the network, as set by the user. */
export function selectHapAdvertiser(node: IAdvertiserNode, logger: ILogger, label: string): MDNSAdvertiser {
    const { kind, flagsOverrideAdvertiser } = resolveAdvertiser(node);
    if (flagsOverrideAdvertiser) {
        logger.warn(`${label}: advertiser flags were changed by an older yahka version; using flags (${kind})`);
    }
    switch (kind) {
        case "ciao":
            return MDNSAdvertiser.CIAO;
        case "bonjour":
            return MDNSAdvertiser.BONJOUR;
        case "resolved":
            return MDNSAdvertiser.RESOLVED;
        default:
            return MDNSAdvertiser.AVAHI;
    }
}
