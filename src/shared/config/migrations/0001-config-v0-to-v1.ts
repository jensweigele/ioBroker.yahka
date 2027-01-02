import { deriveLegacyAdvertiser, toLegacyFlags, type AdvertiserKind } from "../advertiser";
import type { INativeConfig } from "../types";
import type { IMigrationContext, IMigrationNote, IMigrationResult, IMigrationStep } from "./types";

const isObject = (value: unknown): value is Record<string, any> =>
    typeof value === "object" && value !== null && !Array.isArray(value);

function setAdvertiser(node: Record<string, any>, ctx: IMigrationContext): void {
    const kind: AdvertiserKind = ctx.isFreshInstall ? "ciao" : deriveLegacyAdvertiser(node);
    const flags = toLegacyFlags(kind);
    node.useLegacyAdvertiser = flags.useLegacyAdvertiser;
    node.useCiaoAdvertiser = flags.useCiaoAdvertiser;
    node.advertiser = kind;
}

function hasScriptConversion(services: unknown): boolean {
    return (
        Array.isArray(services) &&
        services.some(
            s =>
                isObject(s) &&
                Array.isArray(s.characteristics) &&
                s.characteristics.some((c: any) => isObject(c) && c.conversionFunction === "script"),
        )
    );
}

const OLD_CONVERSION = "HomematicControlModeToHomekitHeathingCoolingState";
const NEW_CONVERSION = "HomematicControlModeToHomekitHeatingCoolingState";

/** Corrects a conversion name that 1.1.6 stored with a typo. */
function renameConversions(nodes: unknown[]): void {
    for (const node of nodes) {
        if (!isObject(node) || !Array.isArray(node.services)) {
            continue;
        }
        for (const service of node.services) {
            if (!isObject(service) || !Array.isArray(service.characteristics)) {
                continue;
            }
            for (const characteristic of service.characteristics) {
                if (isObject(characteristic) && characteristic.conversionFunction === OLD_CONVERSION) {
                    characteristic.conversionFunction = NEW_CONVERSION;
                }
            }
        }
    }
}

function migrate(input: INativeConfig, ctx: IMigrationContext): IMigrationResult {
    const native: Record<string, any> = structuredClone(input);
    const notes: IMigrationNote[] = [];

    // 1. containers
    if (!isObject(native.bridge)) {
        native.bridge = { devices: [] };
    }
    const bridge = native.bridge;
    if (!Array.isArray(bridge.devices)) {
        bridge.devices = [];
    }
    if (!Array.isArray(native.cameras)) {
        native.cameras = [];
    }

    // 2. configType
    if (bridge.configType === undefined) {
        bridge.configType = "bridge";
    }
    // Not a default in io-package.json: js-controller adds new defaults to existing instances on an update, and that
    // would change the names of their devices in HomeKit.
    if (ctx.isFreshInstall && bridge.folderNamesInHomeKit === undefined) {
        bridge.folderNamesInHomeKit = true;
    }
    for (const device of bridge.devices) {
        if (isObject(device) && device.configType === undefined) {
            device.configType = "customdevice";
        }
    }
    for (const camera of native.cameras) {
        if (isObject(camera) && camera.configType === undefined) {
            camera.configType = "ipcamera";
        }
    }

    // 3. advertiser enum, dual-written legacy flags
    setAdvertiser(bridge, ctx);
    for (const device of bridge.devices) {
        if (isObject(device) && device.publishAsOwnDevice === true) {
            setAdvertiser(device, ctx);
        }
    }
    for (const camera of native.cameras) {
        if (isObject(camera)) {
            setAdvertiser(camera, ctx);
        }
    }

    // 4. conversion rename: fix the historic spelling. The backend keeps both names registered, so configs that
    //    were migrated by pre-release builds with the old spelling keep working.
    renameConversions(bridge.devices);
    renameConversions(native.cameras);

    // pin the currently effective HAP UUID seed (`ident:devName` incl. the `_n` collision suffix)
    // on every enabled bridged device. Mirrors THomeKitBridge.createDevice: only enabled, bridged devices
    // that were already added count for the collision check.
    if (typeof bridge.ident === "string") {
        const eligible = bridge.devices.filter((d: any) => isObject(d) && d.enabled !== false && !d.publishAsOwnDevice);
        // an existing seed is kept (idempotency) and reserved before anything is derived
        const used = new Set<string>();
        for (const device of eligible) {
            if (typeof device.hapUuidSeed === "string" && device.hapUuidSeed !== "") {
                used.add(device.hapUuidSeed);
            }
        }
        const claimed = new Set<string>();
        for (const device of eligible) {
            if (typeof device.hapUuidSeed === "string" && device.hapUuidSeed !== "") {
                continue;
            }
            let devName = device.name;
            let seed = `${bridge.ident}:${devName}`;
            let i = 0;
            while (used.has(seed) || claimed.has(seed)) {
                devName = `${device.name}_${++i}`;
                seed = `${bridge.ident}:${devName}`;
            }
            claimed.add(seed);
            device.hapUuidSeed = seed;
        }
    } else if (bridge.devices.length > 0) {
        notes.push({ severity: "warn", message: "bridge.ident is missing: hapUuidSeed not pinned" });
    }

    // The same for the cameras: their UUID came from `ident:name`, in exactly this spelling, also when one of them is
    // missing. The seed replaces the ident, which nothing else ever used.
    for (const camera of native.cameras) {
        if (isObject(camera)) {
            if (typeof camera.hapUuidSeed !== "string" || camera.hapUuidSeed === "") {
                camera.hapUuidSeed = `${camera.ident}:${camera.name}`;
            }
            delete camera.ident;
            // ignored up to 1.1.x (always two streams): a forgotten value must not take effect now
            delete camera.numberOfStreams;
        }
    }

    // informational notes
    const scriptUsed =
        bridge.devices.some((d: any) => isObject(d) && hasScriptConversion(d.services)) ||
        native.cameras.some((c: any) => isObject(c) && hasScriptConversion(c.services));
    if (scriptUsed) {
        notes.push({ severity: "info", message: "script conversion used" });
    }

    // 5. version
    native.configVersion = 1;
    return { native: native as INativeConfig, notes };
}

export const migration0001: IMigrationStep = { from: 0, to: 1, id: "0001-config-v0-to-v1", migrate };
