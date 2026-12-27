// The hit test of the nav's drag and drop. Pure: the caller hands in the LIVE rects of the rows (read from the DOM
// on every dragover, so scrolling, expanding and resizing can never leave stale numbers behind).

export interface IHitRow {
    id: string;
    kind: "folder" | "item";

    /** viewport coordinates, as getBoundingClientRect() reports them */
    top: number;
    bottom: number;
}

export type HitZone = "before" | "inside" | "after";

export interface IHit {
    id: string;
    kind: "folder" | "item";
    zone: HitZone;
}

/** Finds out whether the pointer is before, after or inside a row, to know where to drop. */
export function targetAt(rows: readonly IHitRow[], clientY: number): IHit | undefined {
    for (const row of rows) {
        if (clientY >= row.top && clientY < row.bottom) {
            if (row.kind === "folder") {
                return { id: row.id, kind: row.kind, zone: "inside" };
            }
            return {
                id: row.id,
                kind: row.kind,
                zone: clientY < row.top + (row.bottom - row.top) / 2 ? "before" : "after",
            };
        }
    }
    return undefined;
}
