/** Moves an element to another place in a list. */
export function moveInArray<T>(array: readonly T[], from: number, to: number): T[] {
    if (from < 0 || to < 0 || from >= array.length || to >= array.length || from === to) {
        return [...array];
    }
    const result = [...array];
    const [item] = result.splice(from, 1);
    result.splice(to, 0, item);
    return result;
}
