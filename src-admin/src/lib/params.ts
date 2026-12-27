// Pure serialization of the parameter editors. The produced shapes are the ones of the legacy admin
// (src/admin/parameterEditor/*, since removed)
// so that the backend and 1.1.6 read them unchanged.
import { isPlainObject, parseInputValue, toInputString, type StoredInputValue } from "./value";

// ---- ioBroker.MultiState: array of rows. Unknown row keys (for example onlyAcknowledged, true or false) are kept as they are.
export interface IMultiStateRow {
    readState?: string;
    writeState?: string;
    onlyAcknowledged?: boolean;
    [key: string]: unknown;
}

/** Reads the stored states of a function as rows for the editor. */
export function parseMultiState(value: unknown): IMultiStateRow[] {
    if (Array.isArray(value)) {
        return value.filter((v): v is IMultiStateRow => isPlainObject(v));
    }
    if (typeof value === "string") {
        return [{ readState: value }];
    }
    return [];
}

/** Turns the rows of the editor back into what is stored. */
export function buildMultiState(rows: readonly IMultiStateRow[]): IMultiStateRow[] {
    return rows.map(row => {
        const next: IMultiStateRow = { ...row };
        next.readState = row.readState === "" ? undefined : row.readState;
        next.writeState = row.writeState === "" ? undefined : row.writeState;
        return next;
    });
}

// ---- ioBroker.homematic.WindowCovering.TargetPosition: [level] or [level, working]
export interface ICoveringValue {
    level?: string;
    working?: string;
}

/** Reads the states of a Homematic blind for the editor. */
export function parseCovering(value: unknown): ICoveringValue {
    if (typeof value === "string") {
        return { level: value };
    }
    if (Array.isArray(value)) {
        return {
            level:
                value.length >= 1 && value[0] !== undefined && value[0] !== null ? toInputString(value[0]) : undefined,
            working:
                value.length >= 2 && value[1] !== undefined && value[1] !== null ? toInputString(value[1]) : undefined,
        };
    }
    return {};
}

/** Turns the states of a Homematic blind back into what is stored. */
export function buildCovering(level: string | undefined, working: string | undefined): string[] {
    const result: string[] = [level ?? ""];
    if (working) {
        result.push(working);
    }
    return result;
}

// ---- ioBroker.homematic.Dimmer.On / .Brightness
export interface IDimmerValue {
    levelState?: string;
    restoreToPreviousLevel?: boolean;
    defaultSwitchOnLevel?: number;
    [key: string]: unknown;
}

/** Reads the settings of a Homematic dimmer; undefined when there are none. */
export function parseDimmer(value: unknown): IDimmerValue | undefined {
    return isPlainObject(value) && "levelState" in value ? (value as IDimmerValue) : undefined;
}

/** Changes the settings of a Homematic dimmer. Settings the editor does not show are kept. */
export function buildDimmer(
    current: IDimmerValue | undefined,
    patch: Partial<IDimmerValue>,
    showExtended: boolean,
): IDimmerValue {
    // start from the stored object: unknown keys and the extended keys survive editors that do not show them
    const result: IDimmerValue = { ...current };
    if (showExtended) {
        result.restoreToPreviousLevel = current?.restoreToPreviousLevel ?? false;
    }
    return { ...result, ...patch };
}

// ---- scaleInt / scaleFloat: four bounds
export type ScaleKey = "homekit.min" | "homekit.max" | "iobroker.min" | "iobroker.max";

/** English label keys (translated with t()) of the four scale fields */
export const SCALE_LABELS: Record<ScaleKey, string> = {
    "homekit.min": "HomeKit Minimum",
    "homekit.max": "HomeKit Maximum",
    "iobroker.min": "ioBroker Minimum",
    "iobroker.max": "ioBroker Maximum",
};
export const SCALE_KEYS: readonly ScaleKey[] = ["homekit.min", "homekit.max", "iobroker.min", "iobroker.max"];

/** Reads stored parameters, which older versions may have saved as text. */
export function parseScale(value: unknown): Record<string, any> {
    if (typeof value === "string") {
        try {
            const parsed: unknown = JSON.parse(value);
            return isPlainObject(parsed) ? parsed : {};
        } catch {
            return {};
        }
    }
    return isPlainObject(value) ? value : {};
}

/** Changes one limit of a scale conversion. */
export function buildScale(
    current: Record<string, any>,
    key: ScaleKey,
    text: string,
): Record<ScaleKey, StoredInputValue> {
    const result = {} as Record<ScaleKey, StoredInputValue>;
    for (const k of SCALE_KEYS) {
        result[k] = k === key ? parseInputValue(text) : parseInputValue(toInputString(current[k]));
    }
    return result;
}

// ---- script: code of both directions
export type ScriptKey = "toHomeKit" | "toIOBroker";

/** Changes the script of one direction. */
export function buildScript(
    current: Record<string, any>,
    key: ScriptKey,
    text: string,
): { toHomeKit: StoredInputValue; toIOBroker: StoredInputValue } {
    const texts = { toHomeKit: toInputString(current.toHomeKit), toIOBroker: toInputString(current.toIOBroker) };
    texts[key] = text;
    // the legacy editor stored `Utils.getInputValue` of the text areas: numeric text becomes a number
    return { toHomeKit: parseInputValue(texts.toHomeKit), toIOBroker: parseInputValue(texts.toIOBroker) };
}

// ---- availability state conversion: the parameters to store when the user picks a function

/** Gives a newly chosen conversion parameters that work. The user's own are kept when they fit. */
export function availabilityParameters(functionName: string, current: unknown): unknown {
    const stored = parseScale(current);
    if (functionName === "script") {
        return completeScript(stored, "return value");
    }
    if (functionName === "map") {
        return Array.isArray(stored.mappings) ? current : { mappings: [] };
    }
    return undefined;
}

/** Fills in the missing half of a script, because the adapter needs both directions. */
export function completeScript(value: unknown, toHomeKit = ""): Record<string, unknown> {
    const stored = parseScale(value);
    return { ...stored, toHomeKit: stored.toHomeKit ?? toHomeKit, toIOBroker: stored.toIOBroker ?? "return value" };
}

// ---- map: { mappings: [{ left, right }] }
export interface IMapRow {
    leftText: string;
    rightText: string;

    /** simple value: `left` is a string. Otherwise `left` is the parsed JSON text. */
    isSimpleValue: boolean;

    /** the stored entry as loaded; used as long as the row was not edited (keeps boolean/number `left` untouched) */
    original?: { left: unknown; right: unknown };
}

/** Reads the value table of a map conversion as rows for the editor. */
export function parseMapRows(value: unknown): IMapRow[] {
    const mappings: unknown[] = isPlainObject(value) && Array.isArray(value.mappings) ? value.mappings : [];
    return mappings.map((entry): IMapRow => {
        const e = isPlainObject(entry) ? entry : {};
        const leftIsObject = e.left !== null && typeof e.left === "object";
        return {
            leftText: leftIsObject ? JSON.stringify(e.left) : toInputString(e.left),
            rightText: toInputString(e.right),
            isSimpleValue: !leftIsObject,
            original: { left: e.left, right: e.right },
        };
    });
}

function safeJsonParse(text: string): unknown {
    try {
        return JSON.parse(text);
    } catch {
        return text;
    }
}

/** Turns the rows of the editor back into the stored value table. */
export function buildMap(rows: readonly IMapRow[]): { mappings: Array<{ left: unknown; right: unknown }> } {
    return {
        mappings: rows.map(row => {
            if (row.original) {
                return { left: row.original.left, right: row.original.right };
            }
            return {
                left: row.isSimpleValue
                    ? row.leftText === ""
                        ? undefined
                        : row.leftText
                    : safeJsonParse(row.leftText),
                right: parseInputValue(row.rightText),
            };
        }),
    };
}

/** Changes a row of the value table. From then on the typed text counts, not the originally stored value. */
export function editMapRow(row: IMapRow, patch: Partial<IMapRow>): IMapRow {
    const { original: _original, ...rest } = row;
    return { ...rest, ...patch };
}
