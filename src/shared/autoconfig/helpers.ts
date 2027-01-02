// Shared helpers of the rule table and the vendor overrides: state lookup (`findState`), the read/write
// binding and the value scaling. Emits the legacy parameter shapes.
import type {
    IBuildResult,
    ICharacteristic,
    IDetectedControl,
    IFoundState,
    IObjectCommon,
    IProposeOptions,
    TObjectMap,
} from "./types";

export interface IBuildContext {
    control: IDetectedControl;
    objects: TObjectMap;
    options: IProposeOptions;
    notes: string[];
}

/** Rules for one vendor. They can change what the general rule suggests. */
export interface IVendorRules {
    name: string;

    /** chosen by id prefix (`hm-rpc.`, `shelly.`) and channel layout */
    matches(stateIds: string[]): boolean;
    override(type: string, ctx: IBuildContext, base: IBuildResult): IBuildResult | undefined;
}

export const commonOf = (objects: TObjectMap, id: string): IObjectCommon | undefined => objects[id]?.common;

export const parentId = (id: string): string => {
    const i = id.lastIndexOf(".");
    return i < 0 ? "" : id.slice(0, i);
};

export const lastSegment = (id: string): string => id.slice(id.lastIndexOf(".") + 1);

/** True for settings such as a temperature offset, which must not be mistaken for a target temperature. */
export const isSettingState = (id: string): boolean =>
    /offset|threshold/i.test(lastSegment(id).replace(/(heating|cooling)[^a-z0-9]*threshold/gi, ""));

/**
 * Shortens an ioBroker name for the suggestion: removes a remark in brackets at the end and symbols around the name.
 * "Shelly 2.5 (roller mode)" becomes "Shelly 2.5".
 */
export function sanitizeDeviceName(name: string): string {
    const cut = name.replace(/\s*\([^)]*\)\s*$/u, "").replace(/^[^\p{L}\p{N}]+|[^\p{L}\p{N}]+$/gu, "");
    return cut !== "" ? cut : name.trim();
}

/** The name of an ioBroker object to suggest to the user. */
export function nameOf(objects: TObjectMap, id: string): string {
    const n = objects[id]?.common?.name;
    const text =
        typeof n === "string" ? n : n && typeof n === "object" ? (n.en ?? n.de ?? Object.values(n)[0]) : undefined;
    return typeof text === "string" && text.trim() !== "" ? text.trim() : lastSegment(id);
}

/**
 * Picks one of the states the detector found by its name there, for example "SET". Undefined when the device does not
 * have it.
 */
export function stateByName(control: IDetectedControl, name: string): IFoundState | undefined {
    return control.states.find((s): s is IFoundState => s.name === name && typeof s.id === "string" && s.id !== "");
}

/** True when the state can be read. */
export function canRead(objects: TObjectMap, state: IFoundState): boolean {
    return commonOf(objects, state.id)?.read !== false;
}

/** True when the state can be written. */
export function canWrite(objects: TObjectMap, state: IFoundState): boolean {
    const common = commonOf(objects, state.id);
    return common?.write === undefined ? state.write === true : common.write === true;
}

/** Finds the first of several possible states that can be read or written as needed. */
export function findState(
    ctx: IBuildContext,
    names: string[],
    access: "read" | "write" = "read",
): IFoundState | undefined {
    for (const name of names) {
        const state = stateByName(ctx.control, name);
        if (state && (access === "read" ? canRead(ctx.objects, state) : canWrite(ctx.objects, state))) {
            return state;
        }
    }
    return undefined;
}

/** Finds another state of the same channel, for example "WORKING" next to "LEVEL". */
export function siblingId(ctx: IBuildContext, channelId: string, name: string): string | undefined {
    const id = `${channelId}.${name}`;
    return ctx.objects[id] ? id : undefined;
}

/** Adds a hint for the user to the suggestion, once. */
export const note = (ctx: IBuildContext, text: string): void => {
    if (!ctx.notes.includes(text)) {
        ctx.notes.push(text);
    }
};

// ---------------------------------------------------------------------------------------------------------------------
// characteristic builders (legacy shapes)

const PASSTHROUGH = { conversionFunction: "passthrough" } as const;

/** Builds a characteristic for a suggestion. Without a `conversion`, values are passed on unchanged. */
export function boundChar(
    name: string,
    binding: IBinding,
    conversion: Partial<ICharacteristic> = PASSTHROUGH,
): ICharacteristic {
    return { name, enabled: true, ...binding, ...conversion };
}

/** Builds a characteristic with a fixed value, for something the device has no state for. */
export function constChar(name: string, value: string | number | boolean): ICharacteristic {
    return boundChar(name, { inOutFunction: "const", inOutParameters: String(value) });
}

/** Builds a conversion with a value table from pairs of ioBroker and HomeKit value. */
export function mapConversion(
    pairs: Array<[unknown, unknown]>,
): Pick<ICharacteristic, "conversionFunction" | "conversionParameters"> {
    return {
        conversionFunction: "map",
        conversionParameters: { mappings: pairs.map(([left, right]) => ({ left, right })) },
    };
}

/** Builds a conversion with a script. Without `toIOBroker`, written values are passed on unchanged. */
export function scriptConversion(
    toHomeKit: string,
    toIOBroker = "return value;",
): Pick<ICharacteristic, "conversionFunction" | "conversionParameters"> {
    return { conversionFunction: "script", conversionParameters: { toHomeKit, toIOBroker } };
}

type TConversion = { conversionFunction: string; conversionParameters?: ICharacteristic["conversionParameters"] };

/** Picks the conversion that brings a level to the 0-100 of HomeKit, depending on the range of the state. */
export function levelConversion(objects: TObjectMap, id: string): TConversion {
    const c = commonOf(objects, id);
    if (typeof c?.min !== "number" || typeof c?.max !== "number" || c.max <= c.min) {
        return { conversionFunction: "passthrough" };
    }
    if (c.min === 0 && c.max === 100) {
        return { conversionFunction: "passthrough" };
    }
    if (c.min === 0 && c.max === 255) {
        return { conversionFunction: "level255" };
    }
    const integer =
        Number.isInteger(c.min) &&
        Number.isInteger(c.max) &&
        c.max - c.min > 1 &&
        (c.step === undefined || Number.isInteger(c.step));
    return {
        conversionFunction: integer ? "scaleInt" : "scaleFloat",
        conversionParameters: { "homekit.min": 0, "homekit.max": 100, "iobroker.min": c.min, "iobroker.max": c.max },
    };
}

/** Takes over the limits of a state, so that the Home app only offers values the device accepts. */
export function rangeProperties(objects: TObjectMap, id: string): Record<string, number> | undefined {
    const c = commonOf(objects, id);
    const props: Record<string, number> = {};
    if (typeof c?.min === "number") {
        props.minValue = c.min;
    }
    if (typeof c?.max === "number") {
        props.maxValue = c.max;
    }
    if (typeof c?.step === "number" && c.step > 0) {
        props.minStep = c.step;
    }
    return Object.keys(props).length ? props : undefined;
}

export interface IBinding {
    inOutFunction: string;
    inOutParameters: unknown;
}

/** Connects a characteristic with the state to read and the one to write, using the InOut function that fits. */
export function bind(
    readId: string | undefined,
    writeId: string | undefined,
    opts: {
        deferred?: boolean;
    } = {},
): IBinding | undefined {
    if (readId && writeId && readId !== writeId) {
        return { inOutFunction: "ioBroker.MultiState", inOutParameters: [{ readState: readId, writeState: writeId }] };
    }
    const id = writeId ?? readId;
    if (!id) {
        return undefined;
    }
    return {
        inOutFunction: writeId && opts.deferred ? "ioBroker.State.Defered" : "ioBroker.State",
        inOutParameters: id,
    };
}

/** Connects a characteristic directly with one state. */
export function stateOf(id: string): IBinding {
    return { inOutFunction: "ioBroker.State", inOutParameters: id };
}

/** Connects a characteristic with a state it only reads, and only takes values the device has confirmed. */
export function onlyAck(id: string): IBinding {
    return { inOutFunction: "ioBroker.State.OnlyACK", inOutParameters: id };
}

/**
 * Builds a characteristic from the states the detector found for reading and writing. The range of the written state
 * counts, or of the read one if nothing is written.
 */
export function rwChar(
    ctx: IBuildContext,
    name: string,
    readNames: string[],
    writeNames: string[],
    opts: {
        deferred?: boolean;
        conversion?: "level" | "passthrough";
        properties?: boolean;
    } = {},
): ICharacteristic | undefined {
    const read = findState(ctx, readNames, "read");
    const write = writeNames.length ? findState(ctx, writeNames, "write") : undefined;
    const binding = bind(read?.id, write?.id, { deferred: opts.deferred });
    if (!binding) {
        return undefined;
    }
    const scaleId = (write ?? read)?.id ?? "";
    const conv: TConversion =
        opts.conversion === "level" ? levelConversion(ctx.objects, scaleId) : { conversionFunction: "passthrough" };
    const char: ICharacteristic = { name, enabled: true, ...binding, ...conv };
    if (opts.properties) {
        const props = rangeProperties(ctx.objects, scaleId);
        if (props) {
            char.properties = props;
        }
    }
    return char;
}

/** Adds a characteristic, or replaces the one with the same name. */
export function upsert(list: ICharacteristic[], char: ICharacteristic | undefined): void {
    if (!char) {
        return;
    }
    const i = list.findIndex(c => c.name === char.name);
    if (i >= 0) {
        list[i] = char;
    } else {
        list.push(char);
    }
}

/** All states a characteristic uses. */
export function idsOf(char: ICharacteristic): string[] {
    const out: string[] = [];
    const walk = (v: unknown): void => {
        if (typeof v === "string") {
            out.push(v);
        } else if (Array.isArray(v)) {
            v.forEach(walk);
        } else if (v && typeof v === "object") {
            Object.values(v).forEach(walk);
        }
    };
    if (char.inOutFunction && char.inOutFunction !== "const") {
        walk(char.inOutParameters);
    }
    return out;
}

export const uniq = <T>(list: T[]): T[] => [...new Set(list)];

/** Finds a name that is not taken yet: "Lamp", then "Lamp 2". */
export function freeName(wanted: string, taken: ReadonlySet<string>): string {
    let name = wanted;
    for (let n = 2; taken.has(name); n++) {
        name = `${wanted} ${n}`;
    }
    return name;
}
