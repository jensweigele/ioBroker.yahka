/**
 * The software that announces the bridge in the network, so that the Home app can find it. Version 1.1.x only has two
 * switches for this. They are still written, so that a downgrade works.
 */
export type AdvertiserKind = "ciao" | "bonjour" | "avahi" | "resolved";

export const ADVERTISER_KINDS: readonly AdvertiserKind[] = ["ciao", "bonjour", "avahi", "resolved"];

export interface IAdvertiserNode {
    advertiser?: unknown;
    useLegacyAdvertiser?: boolean;
    useCiaoAdvertiser?: boolean;
}

export interface ILegacyAdvertiserFlags {
    useCiaoAdvertiser: boolean;
    useLegacyAdvertiser: boolean;
}

/** True for an advertiser yahka knows. */
export function isAdvertiserKind(value: unknown): value is AdvertiserKind {
    return typeof value === "string" && (ADVERTISER_KINDS as readonly string[]).includes(value);
}

/** Finds the advertiser yahka 1.1.6 would use, so that nothing changes after the update. */
export function deriveLegacyAdvertiser(node: IAdvertiserNode | undefined | null): AdvertiserKind {
    if (node?.useCiaoAdvertiser) {
        return "ciao";
    }
    return node?.useLegacyAdvertiser ? "bonjour" : "avahi";
}

/**
 * Translates the advertiser to the two switches of 1.1.x, so that the choice survives a downgrade. 1.1.x does not know
 * "resolved" and uses avahi instead.
 */
export function toLegacyFlags(kind: AdvertiserKind): ILegacyAdvertiserFlags {
    return {
        useCiaoAdvertiser: kind === "ciao",
        useLegacyAdvertiser: kind === "bonjour",
    };
}

export interface IResolvedAdvertiser {
    kind: AdvertiserKind;

    /** true when `advertiser` is set but the legacy flags disagree (downgrade, edit in 1.1.6, re-upgrade): the flags won */
    flagsOverrideAdvertiser: boolean;
}

/**
 * Decides which advertiser is used. If the old switches disagree, they win, because then a 1.1.x version has changed
 * them.
 */
export function resolveAdvertiser(node: IAdvertiserNode | undefined | null): IResolvedAdvertiser {
    const advertiser = node?.advertiser;
    if (!isAdvertiserKind(advertiser)) {
        return { kind: deriveLegacyAdvertiser(node), flagsOverrideAdvertiser: false };
    }
    const flags = toLegacyFlags(advertiser);
    const matches =
        !!node?.useCiaoAdvertiser === flags.useCiaoAdvertiser &&
        !!node?.useLegacyAdvertiser === flags.useLegacyAdvertiser;
    if (matches) {
        return { kind: advertiser, flagsOverrideAdvertiser: false };
    }
    return { kind: deriveLegacyAdvertiser(node), flagsOverrideAdvertiser: true };
}
