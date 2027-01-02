// Stable in-memory selection keys. A WeakMap from config object to id, never an array index.
// The keys live in memory only and are never written to native.

const isObject = (value: unknown): value is object => typeof value === "object" && value !== null;

/**
 * Gives list entries a stable key, because their position changes and names are not unique. The keys are never stored.
 */
export class KeyRegistry {
    private readonly map = new WeakMap<object, string>();
    private counter = 0;

    constructor(private readonly prefix = "k") {}

    /** The key of an entry; creates one the first time. */
    keyOf(item: object): string {
        let key = this.map.get(item);
        if (key === undefined) {
            this.counter += 1;
            key = `${this.prefix}${this.counter}`;
            this.map.set(item, key);
        }
        return key;
    }

    /** Gives the edited copy of an entry the key of the original. */
    transfer(from: unknown, to: unknown): void {
        if (isObject(from) && isObject(to)) {
            this.map.set(to, this.keyOf(from));
        }
    }

    /** The keys of all entries, in order. */
    sync(items: readonly unknown[]): string[] {
        return items.map((item, index) => (isObject(item) ? this.keyOf(item) : `p${index}`));
    }
}
