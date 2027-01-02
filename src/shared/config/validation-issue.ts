// The issues of the config validation and what its checks share.

import { nameText } from "./name-text";

export { isObject } from "./is-object";

export type ValidationSeverity = "info" | "warn" | "error";

export const VALIDATION_CODES = [
    "bridge-ident-missing",
    "duplicate-device-name",
    "shared-name-identity",
    "duplicate-hap-id",
    "duplicate-username",
    "duplicate-port",
    "too-many-devices",
    "username-invalid",
    "pincode-invalid",
    "script-conversion",
    "device-name-missing",
    "characteristic-state-missing",
    "multistate-read-missing",
    "scale-bounds-invalid",
    "service-subtype-missing",
] as const;
export type ValidationCode = (typeof VALIDATION_CODES)[number];

/** The names and values to fill into the translated message. */
export type ValidationParams = Record<string, string | number>;

/** Where the problem is, so that "Show" can jump to the field. */
export interface IValidationTarget {
    list: "bridge" | "devices" | "cameras";

    /** index into `bridge.devices` / `cameras` (absent for the bridge itself) */
    index?: number;

    /** name of the field, e.g. `username`, `pincode`, `name`, `inOutParameters`, `conversionParameters` */
    field?: string;

    /** index into the entity's `services` */
    service?: number;

    /** name of the characteristic inside the service */
    characteristic?: string;

    /** further entities involved (indices into the same list), e.g. all devices sharing a name */
    related?: number[];
}

export interface IValidationIssue {
    code: ValidationCode;
    severity: ValidationSeverity;

    /** config path, e.g. `bridge.devices[2]` */
    path: string;

    /** English text, used by the backend log (unchanged) */
    message: string;

    /** values for the translated message (`device` = display name of the entity) */
    params?: ValidationParams;
    target?: IValidationTarget;
}

/** Describes a problem in the config, so that the log and the settings page can both show it. */
export function createIssue(
    code: ValidationCode,
    severity: ValidationSeverity,
    path: string,
    message: string,
    params?: ValidationParams,
    target?: IValidationTarget,
): IValidationIssue {
    const issue: IValidationIssue = { code, severity, path, message };
    if (params) {
        issue.params = params;
    }
    if (target) {
        issue.target = target;
    }
    return issue;
}

/** The name to show for a device or service in a message; empty when it has none. */
export function displayName(node: Record<string, any>): string {
    return nameText(node.name) ?? "";
}
