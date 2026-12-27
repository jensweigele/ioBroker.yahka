// What the preview says about where a characteristic comes from. Pure.
import { t } from "../../i18n";
import type { IN_OUT_CATALOG } from "../../lib/conversion";
import { parseMultiState } from "../../lib/params";
import type { ICharacteristic } from "@yahka/autoconfig";

export function functionLabel(catalog: typeof IN_OUT_CATALOG, id: unknown): string {
    const stored = typeof id === "string" ? id : "";
    const found = catalog.find(e => e.id === stored);
    if (found) {
        return t(found.labelKey);
    }
    return stored;
}

/** One line of the state cell: a state id (or, with `constant`, a value), with its label when it has one. */
export interface IStateLine {
    label?: string;
    value: string;
    constant?: boolean;
}

/** Shows the user which states a suggested characteristic would use. */
export function stateLines(c: ICharacteristic): IStateLine[] {
    const p: unknown = c.inOutParameters;
    if (c.inOutFunction === "const") {
        return [{ value: String(p), constant: true }];
    }
    if (typeof p === "string") {
        return [{ value: p }];
    }
    const given = (v: unknown): v is string => typeof v === "string" && v !== "";
    // other lists are plain state ids, e.g. level and process state of a window covering
    if (Array.isArray(p) && c.inOutFunction !== "ioBroker.MultiState") {
        return p.filter(given).map(value => ({ value }));
    }
    // MultiState: a read and a write state per row
    if (Array.isArray(p)) {
        return parseMultiState(p).flatMap(row => [
            ...(row.readState ? [{ label: t("Read"), value: row.readState }] : []),
            ...(row.writeState ? [{ label: t("Write"), value: row.writeState }] : []),
        ]);
    }
    if (p !== null && typeof p === "object") {
        return Object.entries(p as Record<string, unknown>).flatMap(([label, value]) =>
            given(value) ? [{ label, value }] : [],
        );
    }
    return [];
}
