import * as fs from "node:fs";
import { join } from "node:path";
import type { ILogger } from "./interfaces";

export const BACKUPS_TO_KEEP = 5;

const timestamp = (): string => new Date().toISOString().replace(/[:.]/g, "-");

/** Deletes the oldest backups, so that at most `keep` remain. */
function prune(dir: string, prefix: string, keep: number): void {
    const entries = fs
        .readdirSync(dir)
        .filter(n => n.startsWith(prefix))
        .sort();
    for (const stale of entries.slice(0, Math.max(0, entries.length - keep))) {
        fs.rmSync(join(dir, stale), { recursive: true, force: true });
    }
}

/** Saves the old config to a file before the migration, so that the user can go back. Keeps the last 5 files. */
export function writeNativeBackup(backupDir: string, fromVersion: number, native: unknown): string {
    fs.mkdirSync(backupDir, { recursive: true });
    const file = join(backupDir, `native.v${fromVersion}.${timestamp()}.json`);
    fs.writeFileSync(file, `${JSON.stringify(native, null, 2)}\n`, { encoding: "utf8", mode: 0o600 });
    prune(backupDir, "native.v", BACKUPS_TO_KEEP);
    return file;
}

/**
 * Copies the pairing data to the backup folder, so that a downgrade does not need new pairings. Only the newest copies
 * are kept.
 */
export function snapshotHapData(
    hapDataDir: string,
    backupDir: string,
    fromVersion: number,
    logger: ILogger,
): string | undefined {
    if (!fs.existsSync(hapDataDir)) {
        return undefined;
    }
    const target = join(backupDir, `hapdata.v${fromVersion}.${timestamp()}`);
    try {
        fs.mkdirSync(backupDir, { recursive: true });
        fs.cpSync(hapDataDir, target, { recursive: true, dereference: true });
        prune(backupDir, "hapdata.v", BACKUPS_TO_KEEP);
        return target;
    } catch (e) {
        try {
            // a partial copy must not stay behind: it would suppress later retries of the snapshot safety net
            fs.rmSync(target, { recursive: true, force: true });
        } catch {
            // best effort
        }
        logger.warn(`could not snapshot the HAP data directory: ${String(e)}`);
        return undefined;
    }
}

/**
 * Makes sure the pairing data is also saved when the config was migrated in the settings page. A failed copy is logged
 * and does not stop the start.
 */
export function ensureHapDataSnapshot(
    hapDataDir: string,
    backupDir: string,
    version: number,
    logger: ILogger,
): string | undefined {
    try {
        if (!fs.existsSync(hapDataDir) || fs.readdirSync(hapDataDir).length === 0) {
            return undefined;
        }
        if (fs.existsSync(backupDir) && fs.readdirSync(backupDir).some(n => n.startsWith("hapdata.v"))) {
            return undefined;
        }
    } catch (e) {
        logger.warn(`could not check for a HAP data snapshot: ${String(e)}`);
        return undefined;
    }
    return snapshotHapData(hapDataDir, backupDir, version, logger);
}
