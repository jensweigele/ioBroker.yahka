import { displayName, isObject } from "./validation-issue";

/** Service types with a new name. Old configs still have the old one. */
export const SERVICE_TYPE_ALIASES: ReadonlyMap<string, string> = new Map([
    ["BatteryType", "Battery"],
    ["BatteryService", "Battery"],
    ["CameraEventRecordingManagement", "CameraRecordingManagement"],
    ["Relay", "CloudRelay"],
    ["Slat", "Slats"],
    ["TunneledBTLEAccessoryService", "Tunnel"],
]);

/** Service types HomeKit no longer has. They are skipped with a warning. */
export const REMOVED_SERVICE_TYPES: readonly string[] = [
    "BridgeConfiguration",
    "BridgingState",
    "CameraControl",
    "TimeInformation",
];

/** Service types that are the same for HomeKit, although they have two names. */
const SERVICE_TYPE_SAME_UUID = new Map<string, string>([["TelevisionSpeaker", "Speaker"]]);

/** What the user has to know about the subtype of a service. */
export interface ISubTypeRule {
    /** the normalised HAP type the service is grouped under */
    type: string;

    /** display name of the service (its name, else its type) */
    service: string;

    /** the trimmed subtype */
    subType: string;

    /** a later service of its type among the enabled ones: it needs a unique subtype */
    required: boolean;

    /** why the subtype is not acceptable (absent when it is fine or the rule does not apply) */
    reason?: "missing" | "duplicate";
}

/**
 * The subtype as text. 1.1.6 stored "1" as a number; both are the same service for HomeKit. 0 is none: HomeKit does not
 * accept it as a subtype.
 */
export function subTypeText(subType: unknown): string {
    return typeof subType === "string" ? subType : typeof subType === "number" && subType !== 0 ? String(subType) : "";
}

/**
 * Tells which services need a subtype because their type exists more than once. The first one works without, so that
 * services of old configs keep their room and automations.
 */
export function subTypeRules(services: unknown): Map<number, ISubTypeRule> {
    const rules = new Map<number, ISubTypeRule>();
    if (!Array.isArray(services)) {
        return rules;
    }
    const groups = new Map<string, Array<{ si: number; service: string; subType: string }>>();
    services.forEach((svc: unknown, si: number) => {
        if (
            !isObject(svc) ||
            svc.enabled === false ||
            typeof svc.type !== "string" ||
            svc.type === "" ||
            REMOVED_SERVICE_TYPES.includes(svc.type)
        ) {
            return;
        }
        const aliased = SERVICE_TYPE_ALIASES.get(svc.type) ?? svc.type;
        const type = SERVICE_TYPE_SAME_UUID.get(aliased) ?? aliased;
        const members = groups.get(type) ?? [];
        members.push({
            si,
            service: displayName(svc) || svc.type,
            subType: subTypeText(svc.subType).trim(),
        });
        groups.set(type, members);
    });
    for (const [type, members] of groups) {
        const counts = new Map<string, number>();
        members.forEach(m => counts.set(m.subType, (counts.get(m.subType) ?? 0) + 1));
        members.forEach((m, position) => {
            const required = position > 0;
            const reason =
                m.subType === ""
                    ? required
                        ? "missing"
                        : undefined
                    : (counts.get(m.subType) ?? 0) > 1
                      ? "duplicate"
                      : undefined;
            const rule: ISubTypeRule = {
                type,
                service: m.service,
                subType: m.subType,
                required,
            };
            if (reason) {
                rule.reason = reason;
            }
            rules.set(m.si, rule);
        });
    }
    return rules;
}
