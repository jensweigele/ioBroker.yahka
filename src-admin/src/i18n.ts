// All texts of the settings page: one file per language, src/i18n/<lang>.json, all bundled. App hands them to GenericApp
// (I18n.t); t() looks them up itself and also fills placeholders.
import { I18n } from "@iobroker/gui-components";
import de from "./i18n/de.json";
import en from "./i18n/en.json";
import es from "./i18n/es.json";
import fr from "./i18n/fr.json";
import it from "./i18n/it.json";
import nl from "./i18n/nl.json";
import pl from "./i18n/pl.json";
import pt from "./i18n/pt.json";
import ru from "./i18n/ru.json";
import uk from "./i18n/uk.json";
import zhCn from "./i18n/zh-cn.json";

export const translations: Record<string, Record<string, string>> = {
    en,
    de,
    ru,
    pt,
    nl,
    fr,
    it,
    es,
    pl,
    uk,
    "zh-cn": zhCn,
};

function lookup(key: string): string | undefined {
    const lang = String(I18n.getLanguage?.() ?? "en").toLowerCase();
    return translations[lang]?.[key] ?? translations.en[key];
}

type Params = Record<string, string | number>;

const warned = new Set<string>();

/** Translates a text for the page. Falls back to English, and fills in `%s` or `{name}` placeholders. */
export function t(key: string, ...args: (string | number | Params)[]): string {
    let text = lookup(key);
    if (text === undefined) {
        if (!warned.has(key)) {
            warned.add(key);
            console.warn(`[yahka] missing translation: ${key}`);
        }
        text = key;
    }
    const last = args[args.length - 1];
    const named = typeof last === "object" && last !== null ? last : undefined;
    const positional = (named ? args.slice(0, -1) : args) as (string | number)[];
    let i = 0;
    return text.replace(/\{(\w+)\}|%s/g, (m, name: string | undefined) =>
        name !== undefined
            ? named && Object.hasOwn(named, name)
                ? String(named[name])
                : m
            : i < positional.length
              ? String(positional[i++])
              : m,
    );
}

/** True when there is a translation for the key, to fall back to the technical name otherwise. */
export function hasTranslation(key: string): boolean {
    return Object.hasOwn(translations.en, key);
}
