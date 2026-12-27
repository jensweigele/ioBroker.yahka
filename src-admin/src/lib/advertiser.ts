import { ADVERTISER_KINDS, resolveAdvertiser, toLegacyFlags, type AdvertiserKind } from "@yahka/shared-config";

export { ADVERTISER_KINDS, type AdvertiserKind };

/**
 * What to store when the user picks an advertiser: the new setting and the old switches together. Otherwise the old
 * switches would win.
 */
export function advertiserPatch(kind: AdvertiserKind, prefix = ""): Record<string, unknown> {
    const flags = toLegacyFlags(kind);
    return {
        [`${prefix}advertiser`]: kind,
        [`${prefix}useCiaoAdvertiser`]: flags.useCiaoAdvertiser,
        [`${prefix}useLegacyAdvertiser`]: flags.useLegacyAdvertiser,
    };
}

/** The advertiser that is really used, to show the right one in the select. */
export function currentAdvertiser(node: object | undefined | null): AdvertiserKind {
    return resolveAdvertiser(node).kind;
}
