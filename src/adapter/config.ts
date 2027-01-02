import { writeNativeBackup, snapshotHapData, ensureHapDataSnapshot } from "../lib/backup";
import {
    detectFreshInstall,
    initializeFreshInstall,
    migrateNative,
    sharedIdentityIssues,
    validateNative,
    type INativeConfig,
    type Rng,
} from "../shared/config";

/** Where the HAP data of this instance lives and where backups of it and of the config go. */
export interface IDataDirs {
    hapDataDir: string;
    backupDir: string;
}

export interface IPreparedConfig {
    config: INativeConfig;

    /** the config has to be written back to the instance object */
    persist: boolean;
}

/**
 * Brings the stored config into the current format before anything is built, and fills in a new installation. A
 * migrated config without a backup is used, but never saved.
 */
export function prepareConfig(
    adapter: ioBroker.Adapter,
    original: INativeConfig,
    dirs: IDataDirs,
    rng: Rng,
): IPreparedConfig {
    const fresh = detectFreshInstall(original);
    const {
        config: migrated,
        persist: persistMigration,
        backupFailed,
    } = migrateConfig(adapter.log, original, fresh, dirs);
    let config = migrated;
    let persist = persistMigration;

    if (config.firstTimeInitialized !== true) {
        adapter.log.info("first time initialization");
        adapter.log.debug(`system config: ${JSON.stringify(adapter.systemConfig)}`);
        if (config === original) {
            config = structuredClone(original);
        }
        // the instance number is set once the adapter is ready
        if (initializeFreshInstall(config, adapter.instance as number, rng) && !backupFailed) {
            persist = true;
        }
    }
    return { config, persist };
}

function migrateConfig(
    log: ioBroker.Logger,
    original: INativeConfig,
    fresh: boolean,
    { hapDataDir, backupDir }: IDataDirs,
): IPreparedConfig & { backupFailed: boolean } {
    const outcome = migrateNative(original, { isFreshInstall: fresh });
    let persist = false;
    let backupFailed = false;
    if (outcome.changed) {
        persist = true;
        if (!fresh) {
            try {
                const file = writeNativeBackup(backupDir, outcome.from, original);
                log.info(`config backup written: ${file}`);
                const snapshot = snapshotHapData(hapDataDir, backupDir, outcome.from, log);
                if (snapshot) {
                    log.info(`HAP data snapshot written: ${snapshot}`);
                }
            } catch (e) {
                persist = false;
                backupFailed = true;
                log.error(
                    `could not write the config backup (${String(e)}); the migrated config is used in memory only and not saved`,
                );
            }
        }
        log.info(`migrated config v${outcome.from} -> v${outcome.to}`);
        for (const note of outcome.notes) {
            if (note.severity === "warn") {
                log.warn(`migration: ${note.message}`);
            } else {
                log.info(`migration: ${note.message}`);
            }
        }
    }

    if (!fresh) {
        // also covers a config migrated in the admin UI (backend starts on v1, no migration snapshot)
        const snapshot = ensureHapDataSnapshot(hapDataDir, backupDir, outcome.to, log);
        if (snapshot) {
            log.info(`HAP data snapshot written: ${snapshot}`);
        }
    }
    return { config: outcome.native, persist, backupFailed };
}

/**
 * Saves the migrated config. Writes the whole object, because `extendForeignObject` would mix the old and new lists.
 */
export async function persistNative(
    adapter: ioBroker.Adapter,
    instanceId: string,
    config: INativeConfig,
    startupNative: INativeConfig,
): Promise<void> {
    try {
        const obj = await adapter.getForeignObjectAsync(instanceId);
        if (!obj) {
            adapter.log.error(`could not persist the config: ${instanceId} not found`);
            return;
        }
        // re-read just before writing: skip when someone else changed the config since startup
        const current: INativeConfig = obj.native;
        if (
            current?.configVersion !== startupNative.configVersion ||
            current?.firstTimeInitialized !== startupNative.firstTimeInitialized
        ) {
            adapter.log.warn(
                "the configuration was changed while yahka was starting; the migrated config is not saved (it is applied again on the next start)",
            );
            return;
        }
        obj.native = config;
        await adapter.setForeignObjectAsync(instanceId, obj);
    } catch (e) {
        adapter.log.error(`could not persist the migrated config: ${String(e)}`);
    }
}

/** Tells the user in the log what is wrong with the config. The adapter starts anyway. */
export function logConfigIssues(log: ioBroker.Logger, config: INativeConfig): void {
    const issues = [...validateNative(config), ...sharedIdentityIssues(config)];
    for (const issue of issues) {
        const text = `config ${issue.path}: ${issue.message}`;
        if (issue.severity === "error") {
            log.error(text);
        } else if (issue.severity === "warn") {
            log.warn(text);
        } else {
            log.info(text);
        }
    }
}

/** Lists the accessories that will be published, so that their pairing files can be checked first. */
export function publishedUsernames(config: INativeConfig): string[] {
    const usernames: string[] = [];
    if (config.bridge?.username) {
        usernames.push(config.bridge.username);
    }
    for (const device of config.bridge?.devices ?? []) {
        if (device?.enabled !== false && device?.publishAsOwnDevice && device.username) {
            usernames.push(device.username);
        }
    }
    for (const camera of config.cameras ?? []) {
        if (camera?.enabled && camera.username) {
            usernames.push(camera.username);
        }
    }
    return usernames;
}
