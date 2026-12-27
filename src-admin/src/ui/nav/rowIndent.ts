/** indent of one level, in theme spacing (16 px, like the object browser) */
const INDENT = 2;

/** How far a row is indented, depending on its folder level. */
export const rowIndent = (depth: number): number => 1 + depth * INDENT;
