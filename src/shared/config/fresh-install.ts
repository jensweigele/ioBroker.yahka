import type { INativeConfig } from "./types";
import { generateUsername, type Rng } from "./username";

/**
 * PINs that are too simple and that Apple does not allow ("HomeKit Accessory Protocol Specification", section 5.6). The
 * list is from https://metacpan.org/pod/Protocol::HAP::SetupCode, because HAP-NodeJS does not check it.
 */
const DISALLOWED_PINS = new Set<string>([
    "000-00-000",
    "111-11-111",
    "222-22-222",
    "333-33-333",
    "444-44-444",
    "555-55-555",
    "666-66-666",
    "777-77-777",
    "888-88-888",
    "999-99-999",
    "123-45-678",
    "876-54-321",
]);

export const PIN_PATTERN = /^\d{3}-\d{2}-\d{3}$/;

/** True for PINs that are too simple and that Apple does not allow, for example 123-45-678. */
export function isDisallowedPin(pin: string): boolean {
    return DISALLOWED_PINS.has(pin);
}

/** Creates a random PIN for pairing. */
export function generatePincode(rng: Rng): string {
    // bounded retry; the fallback is a fixed valid PIN so that a degenerate RNG cannot hang startup
    for (let attempt = 0; attempt < 100; attempt++) {
        let digits = "";
        for (let i = 0; i < 8; i++) {
            digits += Math.floor(rng() * 10).toString();
        }
        const pin = `${digits.slice(0, 3)}-${digits.slice(3, 5)}-${digits.slice(5)}`;
        if (!DISALLOWED_PINS.has(pin)) {
            return pin;
        }
    }
    return "031-45-154";
}

/** Creates the identifier of a new bridge. All device identities start with it. */
export const generateIdent = (instance: number): string => `Yahka-${instance}`;

const isEmpty = (value: unknown): boolean => value === undefined || value === null || value === "";

/**
 * Fills in what a new installation needs to be paired, such as address and PIN. Never changes existing values, because
 * that would break the pairing. True when something was filled in.
 */
export function initializeFreshInstall(native: INativeConfig, instance: number, rng: Rng): boolean {
    let changed = false;
    const set = (target: any, key: string, value: unknown): void => {
        target[key] = value;
        changed = true;
    };
    if (!native.bridge || typeof native.bridge !== "object") {
        set(native, "bridge", { devices: [] });
    }
    const bridge: any = native.bridge;
    if (isEmpty(bridge.ident)) {
        set(bridge, "ident", generateIdent(instance));
    }
    if (isEmpty(bridge.name)) {
        set(bridge, "name", bridge.ident);
    }
    if (isEmpty(bridge.serial)) {
        set(bridge, "serial", bridge.ident);
    }
    if (isEmpty(bridge.username)) {
        set(bridge, "username", generateUsername(rng));
    }
    if (isEmpty(bridge.pincode)) {
        set(bridge, "pincode", generatePincode(rng));
    }
    if (bridge.port === undefined || bridge.port === null) {
        set(bridge, "port", 0);
    }
    if (bridge.verboseLogging === undefined) {
        set(bridge, "verboseLogging", false);
    }
    if (native.firstTimeInitialized !== true) {
        set(native, "firstTimeInitialized", true);
    }
    return changed;
}
