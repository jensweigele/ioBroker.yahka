import * as fs from "node:fs";
import { join } from "node:path";
import type { ILogger } from "./interfaces";

/** Name of the file in which HAP stores the pairing of an accessory. */
export function accessoryInfoFileName(username: string): string {
    return `AccessoryInfo.${username.replace(/:/g, "").toUpperCase()}.json`;
}

/** Name of the file in which HAP stores the ids of an accessory's services. */
export function identifierCacheFileName(username: string): string {
    return `IdentifierCache.${username.replace(/:/g, "").toUpperCase()}.json`;
}

export interface IPreflightResult {
    /** usernames that must not be published, because their pairing files cannot be read or written */
    blocked: Set<string>;
}

/**
 * Checks the pairing files before publishing, because HAP silently replaces a file it cannot use. An accessory whose
 * files cannot be read or written is blocked. A damaged file is only backed up, so that accessory may have to be paired
 * again.
 */
export function runPersistFilePreflight(
    hapDataDir: string,
    usernames: string[],
    backupDir: string,
    logger: ILogger,
): IPreflightResult {
    const blocked = new Set<string>();
    // HAP 2.3 saves through a temp file + rename, so the directory itself must be writable and searchable
    if (fs.existsSync(hapDataDir)) {
        try {
            fs.accessSync(hapDataDir, fs.constants.W_OK | fs.constants.X_OK);
        } catch {
            logger.error(
                `HAP persist directory ${hapDataDir} is not writable/searchable by this process; no accessory will be published ` +
                    `(saving the pairing state would fail). Fix the ownership, e.g. "sudo chown -R iobroker:iobroker ${hapDataDir}" or "iob fix", then restart.`,
            );
            for (const username of usernames) {
                if (typeof username === "string" && username !== "") {
                    blocked.add(username);
                }
            }
            return { blocked };
        }
    }
    for (const username of usernames) {
        if (typeof username !== "string" || username === "") {
            continue;
        }
        for (const name of [accessoryInfoFileName(username), identifierCacheFileName(username)]) {
            const file = join(hapDataDir, name);
            if (!fs.existsSync(file)) {
                continue;
            }
            try {
                fs.accessSync(file, fs.constants.R_OK | fs.constants.W_OK);
            } catch {
                logger.error(
                    `HAP persist file ${file} is not readable/writable by this process; the accessory ${username} will NOT be published ` +
                        `(HomeKit would otherwise see a new identity). Fix the ownership, e.g. "sudo chown -R iobroker:iobroker ${hapDataDir}" or "iob fix", then restart.`,
                );
                blocked.add(username);
                continue;
            }
            try {
                JSON.parse(fs.readFileSync(file, "utf8"));
            } catch (e) {
                let target = "";
                try {
                    fs.mkdirSync(backupDir, { recursive: true });
                    target = join(backupDir, `${name}.corrupt-${new Date().toISOString().replace(/[:.]/g, "-")}`);
                    fs.copyFileSync(file, target);
                } catch (copyError) {
                    logger.error(`could not back up the corrupt HAP persist file ${file}: ${String(copyError)}`);
                }
                logger.error(
                    `HAP persist file ${file} is not valid JSON (${String(e)}); a copy was saved to ${target || "(failed)"}. HAP may create a new identity for ${username}.`,
                );
            }
        }
    }
    return { blocked };
}
