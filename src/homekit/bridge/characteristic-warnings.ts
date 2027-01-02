import type { CharacteristicWarning } from "@homebridge/hap-nodejs";
import { CharacteristicWarningType } from "@homebridge/hap-nodejs";
import type { ILogger } from "../../lib/interfaces";

/**
 * Brings HAP's warnings about bad values into the adapter log, where the user can see them. Each kind is logged once
 * per characteristic.
 */
export function createCharacteristicWarningHandler(logger: ILogger): (warning: CharacteristicWarning) => void {
    // one adapter-log line per characteristic and kind of message
    const reportedWarnings = new Set<string>();
    // a bridged accessory's warning is also forwarded to the bridge (the same object): log it once
    const handledWarnings = new WeakSet<object>();
    return warning => {
        try {
            if (handledWarnings.has(warning)) {
                return;
            }
            handledWarnings.add(warning);
            const where = warning.originatorChain.join("@");
            const key = `${where}|${warning.type}|${warning.message.replace(/'[^']*'|"[^"]*"/g, "'…'").replace(/-?\d+(\.\d+)?/g, "#")}`;
            const text = `[${where}] HAP: ${warning.message}`;
            if (warning.type === CharacteristicWarningType.DEBUG_MESSAGE) {
                logger.debug(text);
                return;
            }
            if (reportedWarnings.has(key)) {
                logger.debug(text);
                return;
            }
            if (reportedWarnings.size >= 1000) {
                logger.debug(text);
                return;
            }
            reportedWarnings.add(key);
            if (warning.type === CharacteristicWarningType.WARN_MESSAGE) {
                logger.warn(`${text} (repeated warnings of this kind are logged at debug level)`);
            } else {
                logger.error(`${text} (repeated warnings of this kind are logged at debug level)`);
            }
            logger.debug(`${text} - thrown at: ${warning.stack ?? "unknown"}`);
        } catch {
            // never let logging break HAP
        }
    };
}
