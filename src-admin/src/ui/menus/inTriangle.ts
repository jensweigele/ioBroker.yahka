export interface Point {
    x: number;
    y: number;
}

const sign = (p: Point, a: Point, b: Point): number => (p.x - b.x) * (a.y - b.y) - (a.x - b.x) * (p.y - b.y);

/** Tells whether the pointer is on its way to an open submenu, so that the submenu does not close too early. */
export function inTriangle(p: Point, a: Point, b: Point, c: Point): boolean {
    const d1 = sign(p, a, b);
    const d2 = sign(p, b, c);
    const d3 = sign(p, c, a);
    const negative = d1 < 0 || d2 < 0 || d3 < 0;
    const positive = d1 > 0 || d2 > 0 || d3 > 0;
    return !(negative && positive);
}
