import type { INativeConfig } from "./types";
import { migration0001 } from "./migrations/0001-config-v0-to-v1";
import type { IMigrationContext, IMigrationNote, IMigrationStep } from "./migrations/types";

export type { IMigrationContext, IMigrationNote, IMigrationStep } from "./migrations/types";

export const CURRENT_CONFIG_VERSION = 1;

export const MIGRATION_STEPS: readonly IMigrationStep[] = [migration0001];

export interface IMigrationOutcome {
    native: INativeConfig;
    from: number;
    to: number;
    changed: boolean;
    notes: IMigrationNote[];
}

/** The format version of a config. Configs from 1.1.x have none and count as 0. */
export function getConfigVersion(native: INativeConfig | undefined | null): number {
    const version = native?.configVersion;
    return typeof version === "number" && Number.isInteger(version) && version >= 0 ? version : 0;
}

/** True when a newer yahka wrote the config, for example after a downgrade. It must not be changed then. */
export function isFutureConfig(native: INativeConfig | undefined | null): boolean {
    return getConfigVersion(native) > CURRENT_CONFIG_VERSION;
}

/** True when nothing was ever configured, so there is nothing to migrate. */
export function detectFreshInstall(native: INativeConfig | undefined | null): boolean {
    return native?.firstTimeInitialized !== true && !native?.bridge?.username;
}

/** Converts an old config step by step to the current format. The original stays unchanged. */
export function migrateNative(native: INativeConfig, ctx: IMigrationContext): IMigrationOutcome {
    const from = getConfigVersion(native);
    if (from >= CURRENT_CONFIG_VERSION) {
        return { native, from, to: from, changed: false, notes: [] };
    }
    let current = native;
    let version = from;
    const notes: IMigrationNote[] = [];
    while (version < CURRENT_CONFIG_VERSION) {
        const step = MIGRATION_STEPS.find(s => s.from === version);
        if (!step) {
            throw new Error(`no migration step from config version ${version}`);
        }
        const result = step.migrate(current, ctx);
        current = result.native;
        notes.push(...result.notes);
        version = step.to;
    }
    return { native: current, from, to: version, changed: true, notes };
}
