import {
    hapIdIssues,
    labelInFolder,
    sharedIdentityIssues,
    validateNative,
    type INativeConfig,
    type IValidationIssue,
    type IValidationTarget,
} from "@yahka/shared-config";
import { t } from "../i18n";
import { SCALE_LABELS, type ScaleKey } from "./params";

export type ValidationScope = "bridge" | "cameras";

/**
 * The problems of the bridge with its devices, or of the cameras. `loaded` is the last saved config; it tells new
 * conflicts from old ones.
 */
export function issuesFor(
    native: INativeConfig | undefined | null,
    scope: ValidationScope,
    loaded?: INativeConfig | null,
): IValidationIssue[] {
    // A fresh install has no bridge username, pincode or ident until the backend's first start fills them in.
    // That must not block the very first save.
    const bridgeNotInitialized = native?.firstTimeInitialized !== true;
    return [...validateNative(native), ...sharedIdentityIssues(native), ...hapIdIssues(native, loaded)]
        .filter(
            issue => issue.path === scope || issue.path.startsWith(`${scope}.`) || issue.path.startsWith(`${scope}[`),
        )
        .filter(issue => {
            if (!bridgeNotInitialized) {
                return true;
            }
            const match = /^bridge\.(username|pincode|ident)$/.exec(issue.path);
            // only a MISSING value is tolerated before the first start; a typed, malformed one still blocks
            const value = match ? (native?.bridge as Record<string, unknown> | undefined)?.[match[1]] : undefined;
            return !(match && (value === undefined || value === null || value === ""));
        });
}

/** All problems of the config, without those the first start fixes itself. */
export function allIssues(native: INativeConfig | undefined | null, loaded?: INativeConfig | null): IValidationIssue[] {
    return [...issuesFor(native, "bridge", loaded), ...issuesFor(native, "cameras", loaded)];
}

/** The problems that prevent saving. */
export function blockingIssues(issues: readonly IValidationIssue[]): IValidationIssue[] {
    return issues.filter(issue => issue.severity === "error");
}

/** All texts of the messages, so that a test can check their translations. */
export const VALIDATION_MESSAGE_KEYS: readonly string[] = [
    "yahka.validation.bridge-ident-missing",
    "yahka.validation.disabledDevice",
    "yahka.validation.duplicate-hap-id",
    "yahka.validation.duplicate-hap-id.name",
    "yahka.validation.duplicate-hap-id.old",
    "yahka.validation.duplicate-device-name",
    "yahka.validation.duplicate-device-name.top",
    "yahka.validation.duplicate-username",
    "yahka.validation.duplicate-port",
    "yahka.validation.too-many-devices",
    "yahka.validation.shared-name-identity",
    "yahka.validation.shared-name-identity.pinned",
    "yahka.validation.username-invalid",
    "yahka.validation.username-invalid.empty",
    "yahka.validation.pincode-invalid",
    "yahka.validation.script-conversion",
    "yahka.validation.device-name-missing",
    "yahka.validation.where",
    "yahka.validation.whereService",
    "yahka.validation.characteristic-state-missing",
    "yahka.validation.multistate-read-missing.none",
    "yahka.validation.multistate-read-missing.some",
    "yahka.validation.scale-bounds-invalid.incomplete",
    "yahka.validation.scale-bounds-invalid.not-numeric",
    "yahka.validation.scale-bounds-invalid.zero-range",
    "yahka.validation.scale-bounds-invalid.stored-as-text",
    "yahka.validation.service-subtype-missing.missing",
    "yahka.validation.service-subtype-missing.duplicate",
];

export function issueTitle(issue: IValidationIssue): string {
    return t(`yahka.validation.title.${issue.code}`);
}

/** Adds the folder to device names in a message when the name alone is not unique. */
function namesWithFolder(issue: IValidationIssue, native: Record<string, any>): Record<string, string> {
    const devices: any[] = Array.isArray(native.bridge?.devices) ? native.bridge.devices : [];
    const cameras: any[] = Array.isArray(native.cameras) ? native.cameras : [];
    const label = (list: any[], item: unknown): string => labelInFolder(list, item, t("yahka.tree.topLevel"));
    const result: Record<string, string> = {};
    const target = issue.target;
    if (target?.index !== undefined && target.list !== "bridge") {
        const list = target.list === "devices" ? devices : cameras;
        const item = list[target.index];
        if (item?.name === issue.params?.device && label(list, item) !== "") {
            result.device = label(list, item);
        }
    }
    const otherIndex = target?.related?.[1];
    if (issue.code === "duplicate-hap-id" && otherIndex !== undefined) {
        const item = devices[target?.index ?? -1];
        const other = devices[otherIndex];
        if (label(devices, other) !== "") {
            result.other = label(devices, other);
        }
        // same name and folder: only the switch tells the two apart
        if (result.device !== undefined && result.device === result.other) {
            for (const [param, device] of [
                ["device", item],
                ["other", other],
            ] as const) {
                if (device?.enabled === false) {
                    result[param] = t("yahka.validation.disabledDevice", { name: result[param] });
                }
            }
        }
    }
    if (issue.code === "duplicate-username") {
        // the first one with the username is the other side
        const username = String(issue.params?.username).toLowerCase();
        for (const list of [devices, cameras]) {
            const item = list.find(d => String(d?.username).toLowerCase() === username);
            if (item?.name === issue.params?.other && label(list, item) !== "") {
                result.other = label(list, item);
                break;
            }
        }
    }
    return result;
}

/** Explains a problem to the user in their language. */
export function issueMessage(issue: IValidationIssue, native?: Record<string, any>): string {
    const raw = issue.params ?? {};
    // these two messages name the folder themselves
    const ownFolders = issue.code === "duplicate-device-name" || issue.code === "shared-name-identity";
    const params: Record<string, string | number> = {
        ...raw,
        ...(native && !ownFolders ? namesWithFolder(issue, native) : {}),
    };
    // an entity without a name is shown with the same placeholder as in the tree
    if (typeof params.device !== "string" || params.device === "") {
        params.device = t("yahka_unnamed");
    }
    if (typeof params.other === "string" && params.other === "") {
        params.other = t("yahka_unnamed");
    }
    const base = `yahka.validation.${issue.code}`;
    switch (issue.code) {
        case "duplicate-device-name":
            return t(raw.folder ? base : `${base}.top`, params);
        case "duplicate-hap-id":
            return t(raw.derived ? `${base}.name` : issue.severity === "error" ? base : `${base}.old`, params);
        case "shared-name-identity": {
            // equal names are the normal case here: the folder tells the two apart
            const label = (name: unknown, folder: unknown): string =>
                raw.device === raw.other
                    ? `${String(name)} (${String(folder) || t("yahka.tree.topLevel")})`
                    : String(name);
            return t(raw.otherPinned ? `${base}.pinned` : base, {
                device: label(params.device, raw.folder),
                other: label(params.other, raw.otherFolder),
            });
        }
        case "username-invalid":
            return t(raw.username === "" ? `${base}.empty` : base, params);
        case "characteristic-state-missing":
            return t(base, { ...params, where: t("yahka.validation.where", params) });
        case "multistate-read-missing":
            return t(`${base}.${Number(raw.usable) === 0 ? "none" : "some"}`, {
                ...params,
                where: t("yahka.validation.where", params),
            });
        case "scale-bounds-invalid": {
            const reason = String(raw.reason ?? "incomplete");
            const key =
                raw.reason === "zero-range"
                    ? raw.key === "homekit"
                        ? "HomeKit"
                        : "ioBroker"
                    : t(SCALE_LABELS[raw.key as ScaleKey] ?? String(raw.key ?? ""));
            return t(`${base}.${reason}`, { ...params, key, where: t("yahka.validation.where", params) });
        }
        case "service-subtype-missing": {
            const where = t("yahka.validation.whereService", params);
            return t(`${base}.${raw.reason === "duplicate" ? "duplicate" : "missing"}`, { ...params, where });
        }
        default:
            return t(base, params);
    }
}

/** The message that blocks saving; undefined when everything is fine. */
export function errorSummary(issues: readonly IValidationIssue[]): string | undefined {
    const errors = blockingIssues(issues);
    return errors.length === 0 ? undefined : errors.map(issue => `${issue.path}: ${issueMessage(issue)}`).join("\n");
}

/** Finds the field that belongs to a problem, so that "Show" can jump to it. */
export function fieldAnchor(target: IValidationTarget | undefined): string | undefined {
    if (!target?.field) {
        return undefined;
    }
    if (target.service === undefined) {
        return target.field;
    }
    return target.characteristic === undefined
        ? `service.${target.service}.${target.field}`
        : `service.${target.service}.char.${target.characteristic}.${target.field}`;
}
