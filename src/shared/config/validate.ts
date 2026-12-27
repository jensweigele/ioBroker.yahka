import { checkDeviceNames } from "./validate-names";
import { checkDeviceCount } from "./validate-device-count";
import { checkPublishers } from "./validate-publishers";
import { checkServices } from "./validate-services";
import type { INativeConfig } from "./types";
import { createIssue, displayName, isObject, type IValidationIssue } from "./validation-issue";

export { MAX_BRIDGED_DEVICES } from "./validate-device-count";
export {
    REMOVED_SERVICE_TYPES,
    SERVICE_TYPE_ALIASES,
    subTypeRules,
    subTypeText,
    type ISubTypeRule,
} from "./subtype-rules";
export { VALIDATION_CODES } from "./validation-issue";
export type {
    IValidationIssue,
    IValidationTarget,
    ValidationCode,
    ValidationParams,
    ValidationSeverity,
} from "./validation-issue";

function usesScript(services: unknown): boolean {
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

/** Checks the whole config. The adapter logs the result, and the settings page shows it and blocks saving on errors. */
export function validateNative(native: INativeConfig | undefined | null): IValidationIssue[] {
    const issues: IValidationIssue[] = [];
    if (!isObject(native)) {
        return issues;
    }
    const bridge = native.bridge;
    const devices: any[] = isObject(bridge) && Array.isArray(bridge.devices) ? bridge.devices : [];
    const cameras: any[] = Array.isArray(native.cameras) ? native.cameras : [];

    if (isObject(bridge) && typeof bridge.ident !== "string") {
        issues.push(
            createIssue(
                "bridge-ident-missing",
                "error",
                "bridge.ident",
                "bridge.ident is missing: the bridge cannot be created (it is never generated for an existing config)",
                { device: displayName(bridge) },
                { list: "bridge", field: "ident" },
            ),
        );
    }
    issues.push(...checkPublishers(bridge, devices, cameras));
    issues.push(...checkDeviceNames(devices));
    issues.push(...checkDeviceCount(devices));

    devices.forEach((d, i) => {
        if (isObject(d) && d.enabled !== false) {
            issues.push(...checkServices(d, `bridge.devices[${i}]`, "devices", i));
        }
    });
    cameras.forEach((c, i) => {
        if (isObject(c) && c.enabled) {
            issues.push(...checkServices(c, `cameras[${i}]`, "cameras", i));
        }
    });

    if (
        devices.some(d => isObject(d) && (d.availableStateConversionFunction === "script" || usesScript(d.services))) ||
        cameras.some(c => isObject(c) && usesScript(c.services))
    ) {
        issues.push(createIssue("script-conversion", "info", "bridge", "a script conversion is configured"));
    }
    return issues;
}
