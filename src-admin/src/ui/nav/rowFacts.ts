// What a row of the tree shows, as plain values.
import { t } from "../../i18n";
import type { NavRow } from "../../lib/grouping";

export type DropHint = { id: string; position: "before" | "after" | "into" } | undefined;

/** Unique id of a row, for a folder or an entry. */
export const rowId = (row: NavRow): string => (row.kind === "folder" ? `f:${row.id}` : `i:${row.key}`);

/**
 * What a row shows of its folder or item: plain values only, so that a row is redrawn exactly when one of them
 * changes.
 */
export interface IRowFacts {
    folder: boolean;
    depth: number;

    /** the name shown (a placeholder for an item without one) */
    name: string;

    /** how the row is named in the labels of its buttons: with the folder where the name alone is not unique */
    label: string;
    unnamed: boolean;

    /** folders: expanded */
    open: boolean;

    /** folders: items in it and below */
    count: number;
    duplicate: boolean;
    enabled: boolean;
    own: boolean;

    /** items: the type of the primary service when one is marked, else of the first */
    serviceType: string | undefined;
}

/** What a row shows, the same for folders and entries, so that row and drag picture look alike. */
export function rowFacts(row: NavRow): IRowFacts {
    if (row.kind === "folder") {
        const { depth, label, open, count } = row;
        return {
            folder: true,
            depth,
            name: label,
            label,
            unnamed: false,
            open,
            count,
            duplicate: false,
            enabled: true,
            own: false,
            serviceType: undefined,
        };
    }
    const { entry, depth } = row;
    const name = entry.name ?? t("yahka_unnamed");
    const services: any[] = Array.isArray(entry.item.services) ? entry.item.services : [];
    const first = services.find(service => service?.isPrimary === true) ?? services[0];
    return {
        folder: false,
        depth,
        name,
        label: entry.label ?? name,
        unnamed: entry.name === undefined,
        open: false,
        count: 0,
        duplicate: entry.duplicate,
        enabled: entry.enabled,
        own: entry.item.publishAsOwnDevice === true,
        serviceType: typeof first?.type === "string" ? first.type : undefined,
    };
}
