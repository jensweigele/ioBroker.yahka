// How the properties of a characteristic are named and explained.
import { t, hasTranslation } from "../../i18n";

function toTitleCase(value: string): string {
    return value
        .replace(/([a-z0-9])([A-Z])/g, "$1 $2")
        .replace(/[_-]+/g, " ")
        .trim()
        .replace(/\b\w/g, char => char.toUpperCase());
}

export function propertyLabel(propertyName: string): string {
    const key = `CHAR_PROP_${propertyName.toUpperCase()}`;
    return hasTranslation(key) ? t(key) : toTitleCase(propertyName);
}

export const propertyTip = (propertyName: string): string =>
    hasTranslation(`yahka.help.prop.${propertyName}`)
        ? t(`yahka.help.prop.${propertyName}`)
        : t("yahka.help.prop.other");
