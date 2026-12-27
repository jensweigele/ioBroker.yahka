import {
    CURRENT_CONFIG_VERSION,
    detectFreshInstall,
    getConfigVersion,
    isFutureConfig,
    migrateNative,
    type INativeConfig,
} from "@yahka/shared-config";

// Pure logic of the MigrationGate. No React, no DOM: unit-tested directly.

export type GateState =
    /** configVersion equals CURRENT: editors are enabled, nothing to show */
    | { kind: "ready" }

    /** nothing was ever configured: migrated silently in memory, no banner */
    | { kind: "fresh" }

    /** created by a newer yahka: read-only banner */
    | { kind: "future"; version: number }

    /** older config: editors disabled, banner offers "restart once" or "download backup and migrate now" */
    | { kind: "outdated"; from: number };

/** What the migration writes. All three belong together and are saved at once. */
export interface IMigrationPatch {
    bridge: INativeConfig["bridge"];
    cameras: INativeConfig["cameras"];
    configVersion: number;
}

/** Decides whether the config can be edited, or has to be migrated first. */
export function evaluateGate(native: INativeConfig | undefined | null): GateState {
    if (isFutureConfig(native)) {
        return { kind: "future", version: getConfigVersion(native) };
    }
    const version = getConfigVersion(native);
    if (version >= CURRENT_CONFIG_VERSION) {
        return { kind: "ready" };
    }
    if (detectFreshInstall(native)) {
        return { kind: "fresh" };
    }
    return { kind: "outdated", from: version };
}

/** Works out what the migration would change, so that the page can write it after the user agreed. */
export function computeMigrationPatch(native: INativeConfig, fresh: boolean): IMigrationPatch {
    const outcome = migrateNative(native, { isFreshInstall: fresh });
    return {
        bridge: outcome.native.bridge,
        cameras: outcome.native.cameras,
        configVersion: outcome.native.configVersion ?? outcome.to,
    };
}

/** File name for the backup the user downloads, with version and date. */
export function backupFileName(instance: number | string | undefined, from: number, now: Date = new Date()): string {
    const stamp = now
        .toISOString()
        .replace(/\.\d+Z$/, "")
        .replace(/:/g, "-");
    const inst = instance === undefined || instance === null || instance === "" ? "" : `.${instance}`;
    return `yahka${inst}.native.v${from}.${stamp}.json`;
}

/** The content of the backup: the config exactly as it was before the migration. */
export function serializeBackup(native: INativeConfig): string {
    return JSON.stringify(native, null, 2);
}
