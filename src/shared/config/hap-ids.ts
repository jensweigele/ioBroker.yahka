/**
 * Finds devices with the same HomeKit-ID. It is an error only when the user has just caused it, so that an old config
 * can always be saved; everything else is a warning.
 */
import { isObject } from "./is-object";
import { CURRENT_CONFIG_VERSION } from "./migrate";
import type { INativeConfig } from "./types";
import type { IValidationIssue } from "./validate";

type TNode = Record<string, unknown>;

interface IClaim {
    device: TNode;
    index: number;

    /** the ID is stored, not derived from the name */
    explicit: boolean;
}

const nameOf = (device: TNode): string => (typeof device.name === "string" ? device.name : "");
const eligible = (device: TNode): boolean => device.enabled !== false && !device.publishAsOwnDevice;

function devicesOf(native: unknown): unknown[] {
    const bridge = isObject(native) ? native.bridge : undefined;
    return isObject(bridge) && Array.isArray(bridge.devices) ? bridge.devices : [];
}

const label = (claim: IClaim): string => nameOf(claim.device);

/** Lists every ID and the devices that have it. */
function claimsOf(native: INativeConfig): Map<string, IClaim[]> {
    const ident: unknown = isObject(native.bridge) ? native.bridge.ident : undefined;
    const claims = new Map<string, IClaim[]>();
    devicesOf(native).forEach((device, index) => {
        if (!isObject(device)) {
            return;
        }
        const seed = typeof device.hapUuidSeed === "string" ? device.hapUuidSeed : "";
        let id = seed;
        // a device published on its own is known by its username: its name claims nothing
        if (seed === "" && typeof ident === "string" && !device.publishAsOwnDevice) {
            // the backend puts `device.name` into the string as it is, also when it is missing or a number
            id = `${ident}:${device.name as string}`;
        }
        if (id === "") {
            return;
        }
        const holders = claims.get(id);
        const claim = { device, index, explicit: seed !== "" };
        if (holders) {
            holders.push(claim);
        } else {
            claims.set(id, [claim]);
        }
    });
    return claims;
}

const usernameOf = (native: unknown): unknown =>
    isObject(native) && isObject(native.bridge) ? native.bridge.username : undefined;

/** True when the config was replaced by one of another bridge. Its IDs must not be compared with the old ones. */
function isAnotherBridge(native: INativeConfig, loaded: TNode): boolean {
    if (usernameOf(native) === usernameOf(loaded)) {
        return false;
    }
    const before = new Set(devicesOf(loaded).map(device => JSON.stringify(device)));
    return !devicesOf(native).some(device => before.has(JSON.stringify(device)));
}

/** The IDs of the last saved config, to tell new conflicts from old ones. Undefined when they cannot be compared. */
function baselineOf(
    native: INativeConfig,
    loaded: INativeConfig | undefined | null,
): Map<string, IClaim[]> | undefined {
    if (!isObject(loaded) || (loaded.configVersion !== CURRENT_CONFIG_VERSION && devicesOf(loaded).length > 0)) {
        return undefined;
    }
    return isAnotherBridge(native, loaded) ? undefined : claimsOf(loaded);
}

/** Counts the devices that have the ID stored. */
const storedCount = (claims: readonly IClaim[]): number => claims.filter(claim => claim.explicit).length;

/**
 * Finds devices with the same HomeKit-ID, which would take each other's place in the Home app. `loaded` is the last
 * saved config; it tells new conflicts from old ones.
 */
export function hapIdIssues(
    native: INativeConfig | undefined | null,
    loaded?: INativeConfig | null,
): IValidationIssue[] {
    if (!isObject(native)) {
        return [];
    }
    const issues: IValidationIssue[] = [];
    let baseline: Map<string, IClaim[]> | undefined;
    let baselineRead = false;
    for (const [id, holders] of claimsOf(native)) {
        if (holders.length < 2) {
            continue;
        }
        if (!baselineRead) {
            baseline = baselineOf(native, loaded);
            baselineRead = true;
        }
        const isNew = baseline !== undefined && storedCount(holders) > storedCount(baseline.get(id) ?? []);
        const first = holders.find(claim => claim.explicit);
        // devices that only share a name are the identity warning's case
        if (!first) {
            continue;
        }
        const others = holders.filter(claim => claim !== first);
        const second = others.find(claim => claim.explicit) ?? others[0];
        // an old clash with enabled devices that get the ID from their name is what `sharedIdentityIssues` reports
        if (!isNew && eligible(first.device) && others.every(claim => !claim.explicit && eligible(claim.device))) {
            continue;
        }
        const related = [first, second, ...others.filter(claim => claim !== second)].map(claim => claim.index);
        issues.push({
            code: "duplicate-hap-id",
            severity: isNew ? "error" : "warn",
            path: `bridge.devices[${first.index}].hapUuidSeed`,
            message: `"${label(first)}" and "${label(second)}" have the same HomeKit-ID`,
            params: { device: label(first), other: label(second), derived: second.explicit ? 0 : 1 },
            target: { list: "devices", index: first.index, field: "hapId", related },
        });
    }
    return issues;
}
