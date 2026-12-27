import debug from "debug";
import * as util from "node:util";
import { HAPStorage } from "@homebridge/hap-nodejs";

// HAP's process-wide state: the storage path and where its log output goes

let restoreDebugLog: (() => void) | undefined;
let restoreConsole: (() => void) | undefined;
let hapWarningSink: ((message: string) => void) | undefined;

/**
 * Brings the two kinds of HAP messages that matter to the user into the adapter log: storage problems and an advertiser
 * that does not work here.
 */
function routeHapConsole(sink: (message: string) => void): void {
    hapWarningSink = sink;
    if (restoreConsole) {
        return;
    }
    const undo = [
        routeConsoleMethod("warn", /^HAP-NodeJS WARNING/),
        routeConsoleMethod("error", /The selected advertiser, ".*", isn't available on this platform/),
    ];
    restoreConsole = () => undo.forEach(restore => restore());
}

function routeConsoleMethod(method: "warn" | "error", forTheUser: RegExp): () => void {
    const original = console[method];
    const routed = (...args: unknown[]): void => {
        if (hapWarningSink && typeof args[0] === "string" && forTheUser.test(args[0])) {
            hapWarningSink(util.format(...args));
        } else {
            original.apply(console, args);
        }
    };
    console[method] = routed;
    return () => {
        // someone else may have replaced it since
        if (console[method] === routed) {
            console[method] = original;
        }
    };
}

const HAP_DEBUG_NAMESPACES = "HAP-NodeJS:*,ciao:*";

/**
 * Prepares the HomeKit library before anything is published: where it stores pairings and where its messages go. Throws
 * when another folder is already in use; then nothing may be published.
 */
export function initHAP(
    storagePath: string,
    HAPdebugLogMethod: (message: string) => void,
    warnSink?: (message: string) => void,
    verbose = false,
): void {
    if (warnSink) {
        routeHapConsole(warnSink);
    }
    // throws when HAP's process-wide storage is already initialized with another path: the caller must not publish then
    HAPStorage.setCustomStoragePath(storagePath);
    if (!restoreDebugLog) {
        const original = debug.log;
        restoreDebugLog = () => (debug.log = original);
    }
    debug.log = function (this: unknown, ...args: Parameters<typeof util.format>) {
        HAPdebugLogMethod(util.format.apply(this, args));
    };
    if (verbose) {
        debug.enable(HAP_DEBUG_NAMESPACES);
    }
}

/** Gives the console and HAP's debug output back when the adapter stops. */
export function deinitHAP(): void {
    restoreConsole?.();
    restoreConsole = undefined;
    hapWarningSink = undefined;
    if (restoreDebugLog) {
        debug.disable();
        restoreDebugLog();
        restoreDebugLog = undefined;
    }
}
