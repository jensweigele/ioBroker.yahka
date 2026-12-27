/** The correct name of a conversion that 1.1.6 stored with a typo. The adapter knows both. */
export const HEATING_CANONICAL = "HomematicControlModeToHomekitHeatingCoolingState";
export const HEATING_LEGACY = "HomematicControlModeToHomekitHeathingCoolingState";

export type FunctionGroup =
    "none" | "constant" | "state" | "numbers" | "logic" | "map" | "homematic" | "script" | "other";

export interface FunctionEntry {
    /** the stored id: never changes */
    id: string;
    group: FunctionGroup;
    labelKey: string;
    helpKey: string;
}

const entry = (id: string, group: FunctionGroup, name: string): FunctionEntry => ({
    id,
    group,
    labelKey: `yahka.functions.${name}.label`,
    helpKey: `yahka.functions.${name}.help`,
});

/** The InOut functions the user can choose, in menu order. */
export const IN_OUT_CATALOG: readonly FunctionEntry[] = [
    entry("", "none", "in.none"),
    entry("const", "constant", "in.const"),
    entry("ioBroker.State", "state", "in.state"),
    entry("ioBroker.State.Defered", "state", "in.stateDeferred"),
    entry("ioBroker.State.OnlyACK", "state", "in.stateAckOnly"),
    entry("ioBroker.MultiState", "state", "in.multiState"),
    entry("ioBroker.homematic.WindowCovering.TargetPosition", "homematic", "in.hmWindowCovering"),
    entry("ioBroker.homematic.Dimmer.On", "homematic", "in.hmDimmerOn"),
    entry("ioBroker.homematic.Dimmer.Brightness", "homematic", "in.hmDimmerBrightness"),
];

/** The conversions the user can choose. The old, misspelled name is not offered. */
export const CONVERSION_CATALOG: readonly FunctionEntry[] = [
    entry("", "none", "conv.none"),
    entry("passthrough", "none", "conv.passthrough"),
    entry("scaleInt", "numbers", "conv.scaleInt"),
    entry("scaleFloat", "numbers", "conv.scaleFloat"),
    entry("round", "numbers", "conv.round"),
    entry("level255", "numbers", "conv.level255"),
    entry("hue", "numbers", "conv.hue"),
    entry("inverse", "numbers", "conv.inverse"),
    entry("invert", "logic", "conv.invert"),
    entry("map", "map", "conv.map"),
    entry("HomematicDirectionToHomekitPositionState", "homematic", "conv.hmDirection"),
    entry(HEATING_CANONICAL, "homematic", "conv.hmControlMode"),
    entry("HomematicValveLevelToHomekitHeatingCoolingState", "homematic", "conv.hmValveLevel"),
    entry("script", "script", "conv.script"),
];

/** The conversions that make sense for the availability of a device. */
export const AVAILABILITY_CATALOG: readonly FunctionEntry[] = CONVERSION_CATALOG.filter(e =>
    ["", "invert", "map", "script"].includes(e.id),
);

/** Label for a stored function yahka does not know, for example from a newer version. */
export const UNKNOWN_FUNCTION_LABEL_KEY = "yahka.functions.unknown.label";
export const UNKNOWN_FUNCTION_HELP_KEY = "yahka.functions.unknown.help";

export const FUNCTION_GROUP_KEYS: Record<FunctionGroup, string> = {
    none: "yahka.functions.group.none",
    constant: "yahka.functions.group.constant",
    state: "yahka.functions.group.state",
    numbers: "yahka.functions.group.numbers",
    logic: "yahka.functions.group.logic",
    map: "yahka.functions.group.map",
    homematic: "yahka.functions.group.homematic",
    script: "yahka.functions.group.script",
    other: "yahka.functions.group.other",
};

/** All texts of the function menu, so that a test can check their translations. */
export function functionCatalogKeys(): string[] {
    return [
        ...[...IN_OUT_CATALOG, ...CONVERSION_CATALOG].flatMap(e => [e.labelKey, e.helpKey]),
        UNKNOWN_FUNCTION_LABEL_KEY,
        UNKNOWN_FUNCTION_HELP_KEY,
        ...Object.values(FUNCTION_GROUP_KEYS),
    ];
}

export const IN_OUT_FUNCTIONS: readonly string[] = IN_OUT_CATALOG.map(e => e.id);
export const CONVERSION_FUNCTIONS: readonly string[] = CONVERSION_CATALOG.map(e => e.id);

/**
 * Shows an old, misspelled conversion name as the current one. The stored name only changes when the user picks
 * another.
 */
export function displayConversion(stored: unknown): string {
    if (typeof stored !== "string") {
        return "";
    }
    return stored === HEATING_LEGACY ? HEATING_CANONICAL : stored;
}

/** The functions to choose from. A stored function yahka does not know is listed too, so that it is not lost. */
export function functionMenuEntries(catalog: readonly FunctionEntry[], stored: unknown): FunctionEntry[] {
    const shown = displayConversion(stored);
    if (shown === "" || catalog.some(e => e.id === shown)) {
        return [...catalog];
    }
    return [
        ...catalog,
        { id: shown, group: "other", labelKey: UNKNOWN_FUNCTION_LABEL_KEY, helpKey: UNKNOWN_FUNCTION_HELP_KEY },
    ];
}
