// The checks of the services and characteristics of one device or camera.
import { subTypeRules } from "./subtype-rules";
import {
    createIssue,
    displayName,
    isObject,
    type IValidationIssue,
    type IValidationTarget,
    type ValidationParams,
} from "./validation-issue";

const STATE_FUNCTIONS = new Set(["ioBroker.State", "ioBroker.State.Defered", "ioBroker.State.OnlyACK"]);
const SCALE_KEYS = ["homekit.min", "homekit.max", "iobroker.min", "iobroker.max"] as const;

/** Explains why the limits of a scale conversion cannot work. */
function scaleProblem(
    params: unknown,
): { reason: "incomplete" | "not-numeric" | "zero-range" | "stored-as-text"; key?: string } | undefined {
    if (typeof params === "string") {
        return { reason: "stored-as-text" };
    }
    if (!isObject(params)) {
        return { reason: "incomplete" };
    }
    for (const key of SCALE_KEYS) {
        if (params[key] === undefined || params[key] === null) {
            return { reason: "incomplete", key };
        }
    }
    const bounds: Partial<Record<(typeof SCALE_KEYS)[number], number>> = {};
    for (const key of SCALE_KEYS) {
        const number: unknown = params[key];
        if (typeof number !== "number" || !Number.isFinite(number)) {
            return { reason: "not-numeric", key };
        }
        bounds[key] = number;
    }
    if (bounds["homekit.min"] === bounds["homekit.max"]) {
        return { reason: "zero-range", key: "homekit" };
    }
    if (bounds["iobroker.min"] === bounds["iobroker.max"]) {
        return { reason: "zero-range", key: "iobroker" };
    }
    return undefined;
}

/** Where a characteristic is, for messages. */
interface ICharacteristicLocation {
    path: string;
    params: ValidationParams;
    target: IValidationTarget;
}

// service subtypes: services of a repeated type need a unique subType, only the first may have none (an error, blocks saving);
// the other checks of services and characteristics only warn
function checkSubTypes(
    node: Record<string, any>,
    basePath: string,
    list: "devices" | "cameras",
    index: number,
): IValidationIssue[] {
    const device = displayName(node);
    const issues: IValidationIssue[] = [];
    for (const [si, rule] of subTypeRules(node.services)) {
        if (rule.reason === undefined) {
            continue;
        }
        const params: ValidationParams = {
            device,
            service: rule.service,
            type: rule.type,
            reason: rule.reason,
            subType: rule.subType,
        };
        issues.push(
            createIssue(
                "service-subtype-missing",
                "error",
                `${basePath}.services[${si}].subType`,
                `${device ? `device "${device}": ` : ""}HomeKit can only tell two services of the same type on one device apart by their subtype. Give '${rule.service}' a unique subtype.`,
                params,
                { list, index, service: si, field: "subType" },
            ),
        );
    }
    return issues;
}

function checkStateIds(ch: Record<string, any>, { path, params, target }: ICharacteristicLocation): IValidationIssue[] {
    const issues: IValidationIssue[] = [];
    const service = params.service;
    const fn = ch.inOutFunction;
    if (
        typeof fn === "string" &&
        STATE_FUNCTIONS.has(fn) &&
        (typeof ch.inOutParameters !== "string" || ch.inOutParameters.trim() === "")
    ) {
        issues.push(
            createIssue(
                "characteristic-state-missing",
                "warn",
                `${path}.inOutParameters`,
                `characteristic "${ch.name}" of service "${service}" uses ${fn} without a state id`,
                { ...params, function: fn },
                { ...target, field: "inOutParameters" },
            ),
        );
    }
    if (fn === "ioBroker.MultiState") {
        const rows = Array.isArray(ch.inOutParameters)
            ? ch.inOutParameters
            : typeof ch.inOutParameters === "string"
              ? [{ readState: ch.inOutParameters }]
              : [];
        const blank = rows.filter(
            (r: unknown) =>
                isObject(r) && "readState" in r && (typeof r.readState !== "string" || r.readState.trim() === ""),
        ).length;
        const usable = rows.filter(
            (r: unknown) => isObject(r) && typeof r.readState === "string" && r.readState.trim() !== "",
        ).length;
        if (usable === 0 || blank > 0) {
            issues.push(
                createIssue(
                    "multistate-read-missing",
                    "warn",
                    `${path}.inOutParameters`,
                    `characteristic "${ch.name}" of service "${service}": ${usable === 0 ? "no MultiState row has a read state" : `${blank} MultiState row(s) without a read state`}`,
                    { ...params, blank, usable },
                    { ...target, field: "inOutParameters" },
                ),
            );
        }
    }
    return issues;
}

function checkScaleBounds(
    ch: Record<string, any>,
    { path, params, target }: ICharacteristicLocation,
): IValidationIssue[] {
    if (ch.conversionFunction !== "scaleInt" && ch.conversionFunction !== "scaleFloat") {
        return [];
    }
    const problem = scaleProblem(ch.conversionParameters);
    if (!problem) {
        return [];
    }
    return [
        createIssue(
            "scale-bounds-invalid",
            "warn",
            `${path}.conversionParameters`,
            `characteristic "${ch.name}" of service "${params.service}": scale bounds are invalid (${problem.reason}${problem.key ? `: ${problem.key}` : ""})`,
            { ...params, reason: problem.reason, key: problem.key ?? "" },
            { ...target, field: "conversionParameters" },
        ),
    ];
}

/** Checks the services and characteristics of a device or camera for mistakes. */
export function checkServices(
    node: Record<string, any>,
    basePath: string,
    list: "devices" | "cameras",
    index: number,
): IValidationIssue[] {
    if (!Array.isArray(node.services)) {
        return [];
    }
    const issues = checkSubTypes(node, basePath, list, index);
    const device = displayName(node);
    node.services.forEach((svc: unknown, si: number) => {
        if (!isObject(svc) || svc.enabled === false) {
            return;
        }
        const service = displayName(svc) || (typeof svc.type === "string" ? svc.type : "");
        const svcPath = `${basePath}.services[${si}]`;
        if (!Array.isArray(svc.characteristics)) {
            return;
        }
        svc.characteristics.forEach((ch: unknown, ci: number) => {
            if (!isObject(ch) || !ch.enabled || typeof ch.name !== "string") {
                return;
            }
            const location: ICharacteristicLocation = {
                path: `${svcPath}.characteristics[${ci}]`,
                params: { device, service, characteristic: ch.name },
                target: { list, index, service: si, characteristic: ch.name },
            };
            issues.push(...checkStateIds(ch, location), ...checkScaleBounds(ch, location));
        });
    });
    return issues;
}
