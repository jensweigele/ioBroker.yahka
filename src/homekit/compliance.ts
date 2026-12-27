/**
 * Checks a finished accessory for values, names and limits that HomeKit may reject, and reports them in the log. It
 * never changes anything.
 */
import type { Accessory, Characteristic, Service } from "@homebridge/hap-nodejs";
import { Bridge, Characteristic as HapCharacteristic, Formats, Perms } from "@homebridge/hap-nodejs";
import type { ILogger } from "../lib/interfaces";
import { isValidHapName } from "../shared/config/hap-name";
import { FIRMWARE_PATTERN, MAX_BRIDGED_DEVICES } from "../shared/config";

export { HAP_NAME_PATTERN, isValidHapName, sanitizeHapName } from "../shared/config/hap-name";

export type ComplianceSeverity = "error" | "warn";

export interface IComplianceIssue {
    severity: ComplianceSeverity;

    /** Stable code, for tests and for searching the docs. */
    code: string;

    /** accessory@service@characteristic */
    path: string;
    message: string;
}

export interface IComplianceReport {
    accessory: string;
    errors: number;
    warnings: number;
    issues: IComplianceIssue[];
}

/** HAP limit of bridged accessories per bridge (hap-nodejs MAX_ACCESSORIES). */
export const MAX_BRIDGED_ACCESSORIES = MAX_BRIDGED_DEVICES;

const NUMERIC_BOUNDS: Record<string, [number | undefined, number | undefined]> = {
    [Formats.INT]: [-2147483648, 2147483647],
    [Formats.UINT8]: [0, 255],
    [Formats.UINT16]: [0, 65535],
    [Formats.UINT32]: [0, 4294967295],
    [Formats.UINT64]: [0, Number.MAX_SAFE_INTEGER],
    [Formats.FLOAT]: [undefined, undefined],
};

function isNumericFormat(format: string): boolean {
    return format in NUMERIC_BOUNDS;
}

/** Explains what is wrong with a name; undefined when HomeKit accepts it. */
export function nameProblem(name: unknown): string | undefined {
    if (typeof name !== "string" || name.trim() === "") {
        return "is empty";
    }
    if (isValidHapName(name)) {
        return name.length > 64 ? "is longer than 64 characters" : undefined;
    }
    return "is not a valid HomeKit name (it must start and end with a letter or digit and may only contain letters, digits, spaces and ' & ! . _ : ; ( ) / , -)";
}

const isAppleDefined = (c: Characteristic): boolean => c.UUID.endsWith("-0000-1000-8000-0026BB765291");

function describeValue(value: unknown): string {
    if (typeof value === "number" && !Number.isFinite(value)) {
        return String(value);
    }
    return JSON.stringify(value) ?? "undefined";
}

function addIssue(
    issues: IComplianceIssue[],
    severity: ComplianceSeverity,
    code: string,
    path: string,
    message: string,
): void {
    issues.push({ severity, code, path, message });
}

function checkProps(c: Characteristic, path: string, issues: IComplianceIssue[]): void {
    const p = c.props;
    if (p.minStep !== undefined && (!(typeof p.minStep === "number") || !(p.minStep > 0))) {
        addIssue(
            issues,
            "error",
            "props.minstep",
            path,
            `minStep ${describeValue(p.minStep)} must be a number above 0`,
        );
    } else if (
        p.minStep !== undefined &&
        p.format !== Formats.FLOAT &&
        isNumericFormat(p.format) &&
        !Number.isInteger(p.minStep)
    ) {
        addIssue(
            issues,
            "warn",
            "props.minstep-int",
            path,
            `minStep ${p.minStep} is not a whole number for format ${p.format}`,
        );
    }
    if (p.validValues && p.minValue !== undefined && p.maxValue !== undefined) {
        const outside = p.validValues.filter(v => v < (p.minValue as number) || v > (p.maxValue as number));
        if (outside.length > 0) {
            addIssue(
                issues,
                "warn",
                "props.validvalues-range",
                path,
                `validValues ${JSON.stringify(outside)} are outside minValue/maxValue`,
            );
        }
    }
}

function checkValue(c: Characteristic, path: string, issues: IComplianceIssue[]): void {
    const p = c.props;
    const value = c.value;
    // write-only characteristics are never read, a value is irrelevant
    if (Array.isArray(p.perms) && !p.perms.includes(Perms.PAIRED_READ)) {
        return;
    }
    if (value === undefined) {
        addIssue(issues, "error", "value.undefined", path, "value is undefined");
        return;
    }
    if (value === null) {
        if (
            p.format === Formats.DATA ||
            p.format === Formats.TLV8 ||
            c.UUID === HapCharacteristic.ProgrammableSwitchEvent.UUID
        ) {
            return;
        }
        if (isAppleDefined(c)) {
            addIssue(
                issues,
                "error",
                "value.null",
                path,
                "value is null (the Home app rejects null for Apple defined characteristics)",
            );
        }
        return;
    }
    switch (p.format) {
        case Formats.BOOL:
            if (typeof value !== "boolean") {
                addIssue(issues, "error", "value.format", path, `expected boolean, value is ${describeValue(value)}`);
            }
            return;
        case Formats.STRING: {
            if (typeof value !== "string") {
                addIssue(issues, "error", "value.format", path, `expected string, value is ${describeValue(value)}`);
                return;
            }
            const max = p.maxLen ?? 64;
            if (value.length > max) {
                addIssue(
                    issues,
                    "error",
                    "value.maxlen",
                    path,
                    `string is ${value.length} characters, maxLen is ${max}`,
                );
            }
            return;
        }
        default:
    }
    if (!isNumericFormat(p.format)) {
        return;
    }
    if (typeof value !== "number" || !Number.isFinite(value)) {
        addIssue(issues, "error", "value.format", path, `expected a finite number, value is ${describeValue(value)}`);
        return;
    }
    const [lowerBound, upperBound] = NUMERIC_BOUNDS[p.format];
    const min = Math.max(p.minValue ?? -Infinity, lowerBound ?? -Infinity);
    const max = Math.min(p.maxValue ?? Infinity, upperBound ?? Infinity);
    if (value < min) {
        addIssue(issues, "error", "value.min", path, `value ${value} is below the minimum ${min}`);
    } else if (value > max) {
        addIssue(issues, "error", "value.max", path, `value ${value} is above the maximum ${max}`);
    }
    if (p.format !== Formats.FLOAT && !Number.isInteger(value)) {
        addIssue(issues, "error", "value.integer", path, `value ${value} is not a whole number for format ${p.format}`);
    }
    if (p.validValues && !p.validValues.includes(value)) {
        addIssue(
            issues,
            "error",
            "value.validvalues",
            path,
            `value ${value} is not in validValues ${JSON.stringify(p.validValues)}`,
        );
    }
    if (
        p.validValueRanges &&
        p.validValueRanges.length === 2 &&
        (value < p.validValueRanges[0] || value > p.validValueRanges[1])
    ) {
        addIssue(
            issues,
            "error",
            "value.validvalueranges",
            path,
            `value ${value} is not in the valid value range ${JSON.stringify(p.validValueRanges)}`,
        );
    }
}

function serviceLabel(s: Service): string {
    return `${s.displayName || "<unnamed>"}${s.subtype ? `[${s.subtype}]` : ""}`;
}

function validate(accessory: Accessory, issues: IComplianceIssue[]): void {
    const root = accessory.displayName;

    if (typeof accessory.displayName !== "string" || accessory.displayName.trim() === "") {
        addIssue(issues, "error", "name.accessory", root, "the accessory has no name");
    }

    if (accessory instanceof Bridge) {
        const count = accessory.bridgedAccessories.length;
        if (count === MAX_BRIDGED_ACCESSORIES) {
            addIssue(
                issues,
                "warn",
                "bridge.count",
                root,
                `${count} bridged accessories is the HAP maximum (${MAX_BRIDGED_ACCESSORIES}); further devices are not added`,
            );
        }
    }

    // several services of one type without distinguishing names
    const byType = new Map<string, Service[]>();
    for (const service of accessory.services) {
        const list = byType.get(service.UUID) ?? [];
        list.push(service);
        byType.set(service.UUID, list);
    }
    for (const list of byType.values()) {
        if (list.length < 2) {
            continue;
        }
        const names = new Set<string>();
        for (const service of list) {
            const name = service.displayName;
            if (!name) {
                addIssue(
                    issues,
                    "warn",
                    "service.no-name",
                    `${root}@${serviceLabel(service)}`,
                    `${list.length} services of type ${service.constructor.name} and this one has no Name`,
                );
            } else if (names.has(name)) {
                addIssue(
                    issues,
                    "warn",
                    "service.same-name",
                    `${root}@${serviceLabel(service)}`,
                    `${list.length} services of type ${service.constructor.name} share the Name ${JSON.stringify(name)}`,
                );
            }
            names.add(name);
        }
    }

    for (const service of accessory.services) {
        const servicePath = `${root}@${serviceLabel(service)}`;
        for (const characteristic of service.characteristics) {
            const path = `${servicePath}@${characteristic.displayName}`;
            checkProps(characteristic, path, issues);
            checkValue(characteristic, path, issues);
            const uuid = characteristic.UUID;
            if (uuid === HapCharacteristic.Name.UUID || uuid === HapCharacteristic.ConfiguredName.UUID) {
                const problem = nameProblem(characteristic.value);
                if (problem) {
                    addIssue(
                        issues,
                        "warn",
                        "name.characteristic",
                        path,
                        `${characteristic.displayName} ${describeValue(characteristic.value)} ${problem}`,
                    );
                }
            } else if (uuid === HapCharacteristic.FirmwareRevision.UUID) {
                if (typeof characteristic.value !== "string" || !FIRMWARE_PATTERN.test(characteristic.value)) {
                    addIssue(
                        issues,
                        "warn",
                        "firmware.format",
                        path,
                        `FirmwareRevision ${describeValue(characteristic.value)} does not match <major>[.<minor>[.<revision>]]`,
                    );
                }
            } else if (uuid === HapCharacteristic.Model.UUID || uuid === HapCharacteristic.SerialNumber.UUID) {
                if (typeof characteristic.value !== "string" || characteristic.value.length <= 1) {
                    addIssue(
                        issues,
                        "error",
                        "info.too-short",
                        path,
                        `${characteristic.displayName} must be a string of more than 1 character`,
                    );
                }
            }
        }
    }
}

/**
 * Checks a finished accessory for things that make the Home app refuse it or show "No Response". Does not check the
 * devices behind a bridge.
 */
export function validateHapCompliance(accessory: Accessory): IComplianceReport {
    const issues: IComplianceIssue[] = [];
    const name = String(accessory?.displayName ?? "<unknown>");
    try {
        validate(accessory, issues);
    } catch (e) {
        issues.push({
            severity: "error",
            code: "validator.failed",
            path: name,
            message: `the validator itself failed: ${e instanceof Error ? e.message : String(e)}`,
        });
    }
    return {
        accessory: name,
        errors: issues.filter(i => i.severity === "error").length,
        warnings: issues.filter(i => i.severity === "warn").length,
        issues,
    };
}

const MAX_LISTED_ISSUES = 10;

/** The result of the check as one line for the log. */
export function formatComplianceSummary(report: IComplianceReport): string {
    const head = `[${report.accessory}] HAP compliance: ${report.errors} error(s), ${report.warnings} warning(s)`;
    if (report.issues.length === 0) {
        return head;
    }
    const listed = report.issues
        .slice(0, MAX_LISTED_ISSUES)
        .map(i => `${i.severity} ${i.code} ${i.path}: ${i.message}`);
    const more =
        report.issues.length > MAX_LISTED_ISSUES ? `; ... and ${report.issues.length - MAX_LISTED_ISSUES} more` : "";
    return `${head}: ${listed.join("; ")}${more}`;
}

/** Checks all accessories and logs one line for each, so that problems show up before the user pairs. */
export function logComplianceSummaries(accessories: Accessory[], logger: ILogger): IComplianceReport[] {
    const reports: IComplianceReport[] = [];
    for (const accessory of accessories) {
        try {
            const report = validateHapCompliance(accessory);
            reports.push(report);
            const text = formatComplianceSummary(report);
            if (report.errors > 0) {
                logger.error(text);
            } else if (report.warnings > 0) {
                logger.warn(text);
            } else {
                logger.info(text);
            }
        } catch {
            // diagnostics must never get in the way of publishing
        }
    }
    return reports;
}
