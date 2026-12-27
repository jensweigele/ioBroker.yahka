// Human labels of HAP services and characteristics. Display only: the stored ids never change.
//
// The labels of all known types are texts of the page (src/i18n/<lang>.json).
// Anything else falls back to English: a service type split into words, a characteristic's `displayName`.
import { hasTranslation, t } from "../i18n";
import { hapMeta, type IHapCharacteristic } from "./hap";

const COMMUNITY_PREFIX = "Community: ";

export function deriveServiceLabel(type: string): string {
    return type
        .replace(/^Community: /, "")
        .replace(/([a-z0-9])([A-Z])/g, "$1 $2")
        .replace(/([A-Z]+)([A-Z][a-z])/g, "$1 $2")
        .replace(/\bWi Fi\b/g, "Wi-Fi")
        .replace(/\bFanv2\b/, "Fan v2")
        .replace(/\bFan v 2\b/, "Fan v2");
}

export function serviceLabel(type: string): string {
    if (type === "") {
        return "";
    }
    const key = `yahka.hap.svc.${type}`;
    return hasTranslation(key) ? t(key) : deriveServiceLabel(type);
}

export function characteristicLabel(name: string, charDef?: IHapCharacteristic): string {
    const key = `yahka.hap.chr.${name}`;
    if (hasTranslation(key)) {
        return t(key);
    }
    const def = charDef ?? hapMeta.characteristics[name];
    return def?.displayName || (name.startsWith(COMMUNITY_PREFIX) ? name.slice(COMMUNITY_PREFIX.length) : name);
}

export const isCommunityName = (id: string): boolean => id.startsWith(COMMUNITY_PREFIX);
