/*
 * HAP reports a port it cannot listen on only from the server's `error` event, which it rethrows: publish() does not
 * reject, and the adapter process ends. So every port is tried before it is handed to HAP.
 */
import { createServer } from "node:net";
import { Accessory } from "@homebridge/hap-nodejs";
import type { ILogger } from "../lib/interfaces";

/** Why a port cannot be used. With `wrongSetting`, waiting does not help. */
export interface IPortRefusal {
    reason: string;
    wrongSetting: boolean;
}

/** Reserves a port, or returns why it cannot be used. */
export type TPortClaim = (port: unknown, bind: unknown, label: string) => Promise<IPortRefusal | undefined>;

/** The address on which HAP will really listen. */
function listenAddress(bind: unknown): string | undefined {
    const hap = Accessory as unknown as { parseBindOption(info: { bind: unknown }): { serverAddress?: string } };
    return hap.parseBindOption({ bind }).serverAddress;
}

/** Tests whether a port is free. An object, so that tests can replace it. */
export const portProbe = {
    /** The error when the port is not free; undefined when it is. */
    tryListen(port: number, host: string | undefined): Promise<string | undefined> {
        return new Promise(resolve => {
            const server = createServer();
            server.once("error", e => resolve(e.message));
            server.listen(port, host, () => server.close(() => resolve(undefined)));
        });
    },
};

const isBlank = (port: unknown): boolean => port === null || (typeof port === "string" && port.trim() === "");

/** Reads the port setting: 0 for none, undefined for one that HAP would crash on. */
function portNumber(port: unknown): number | undefined {
    if (port === undefined || isBlank(port)) {
        return 0;
    }
    const number = typeof port === "number" || typeof port === "string" ? Number(port) : NaN;
    return Number.isInteger(number) && number >= 0 && number <= 65535 ? number : undefined;
}

/**
 * Checks that a port is free before HAP uses it, because HAP would stop the whole adapter otherwise. Also remembers the
 * ports of this run, so that none is used twice.
 */
export function createPortClaims(): TPortClaim {
    const owners = new Map<number, string>();
    const claim: TPortClaim = async (port, bind, label) => {
        const number = portNumber(port);
        if (number === undefined) {
            return {
                reason: `the port ${JSON.stringify(port)} is not a number from 0 to 65535`,
                wrongSetting: true,
            };
        }
        if (number === 0) {
            return undefined;
        }
        const owner = owners.get(number);
        if (owner !== undefined) {
            return { reason: `port ${number} is already used by ${owner}`, wrongSetting: true };
        }
        const problem = await portProbe.tryListen(number, listenAddress(bind));
        if (problem !== undefined) {
            return { reason: `port ${number} cannot be used (${problem})`, wrongSetting: false };
        }
        owners.set(number, label);
        return undefined;
    };
    // one after another: HAP gets the publishers in the order they ask, with or without a port to try
    let previous: Promise<unknown> = Promise.resolve();
    return (port, bind, label) => {
        const result = previous.then(() => claim(port, bind, label));
        previous = result.catch(() => undefined);
        return result;
    };
}

/** Logs repeated messages at debug level, so that retries do not fill the log. */
function logOnce(logger: ILogger): ILogger {
    const shown = new Set<string>();
    const once =
        (level: "info" | "warn" | "error") =>
        (message: string): void => {
            logger[shown.has(message) ? "debug" : level](message);
            shown.add(message);
        };
    return { debug: m => logger.debug(m), info: once("info"), warn: once("warn"), error: once("error") };
}

/**
 * Publishes as soon as the port is free, and keeps trying while the network is not up yet, for example after a reboot.
 * Gives up at once when the port setting is wrong.
 */
export async function publishOnFreePort<T>(
    { claimPort, waitForRetry }: { claimPort?: TPortClaim; waitForRetry?: () => Promise<void> },
    { port, bind, label }: { port: T; bind: unknown; label: string },
    logger: ILogger,
    publish: (port: T | number, logger: ILogger) => Promise<void>,
): Promise<boolean> {
    const again = waitForRetry ? " (yahka keeps trying)" : "";
    const log = logOnce(logger);
    let claimed = claimPort === undefined;
    for (let attempt = 1; ; attempt++) {
        const refusal = claimed ? undefined : await claimPort?.(port, bind, label);
        if (refusal?.wrongSetting) {
            log.error(`not publishing ${label}: ${refusal.reason}. Choose another port, then restart the instance.`);
            return false;
        }
        if (refusal) {
            log.error(`not publishing ${label}: ${refusal.reason}. Free the port or choose another one${again}.`);
        } else {
            claimed = true; // it stays ours when HAP fails for another reason
            try {
                await publish(claimPort && isBlank(port) ? 0 : port, log);
                if (attempt > 1) {
                    log.info(`${label} is published now`);
                }
                return true;
            } catch (e) {
                log.error(`publishing ${label} failed: ${e instanceof Error ? e.message : String(e)}${again}`);
            }
        }
        if (!waitForRetry) {
            return false;
        }
        await waitForRetry();
    }
}
