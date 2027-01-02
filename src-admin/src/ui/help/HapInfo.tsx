// Info dialog contents generated from the HAP metadata; only the field labels are translated.
import type React from "react";
import { Box, Typography } from "@mui/material";
import { t, hasTranslation } from "../../i18n";
import { characteristicLabel, serviceLabel } from "../../lib/hapLabels";
import { hapMeta, type IHapCharacteristic } from "../../lib/hap";
import { InfoTip } from "./InfoTip";
import { toInputString } from "../../lib/value";

export const HAP_FORMATS = [
    "bool",
    "int",
    "uint8",
    "uint16",
    "uint32",
    "uint64",
    "float",
    "string",
    "data",
    "tlv8",
] as const;
export const HAP_PERMS = ["pr", "pw", "ev", "aa", "tw", "hd", "wr"] as const;

export const formatDescription = (format: string): string =>
    hasTranslation(`yahka.help.format.${format}`) ? t(`yahka.help.format.${format}`) : t("yahka.help.otherFormat");
export const permissionDescription = (perm: string): string =>
    hasTranslation(`yahka.help.perm.${perm}`) ? t(`yahka.help.perm.${perm}`) : t("yahka.help.perm.unknown");

/** Makes a technical value name readable: "HEAT_COOL" becomes "Heat cool". */
export const humanizeValueName = (name: string): string => {
    const words = name.toLowerCase().replace(/_/g, " ").trim();
    return words.charAt(0).toUpperCase() + words.slice(1);
};

/** Shows a value with its meaning, for example "1 – Heat". */
export function validValueLabel(value: unknown, names?: Record<string, string>): string {
    const text = toInputString(value);
    const name = names && typeof value === "number" ? names[text] : undefined;
    return name ? `${text} – ${humanizeValueName(name)}` : text;
}

const mono = { fontFamily: "monospace", fontSize: "0.85em", wordBreak: "break-all" } as const;

function Row(props: { label: string; children: React.ReactNode }): React.JSX.Element {
    return (
        <Box sx={{ display: "flex", gap: 2, py: 0.5 }}>
            <Typography
                variant="body2"
                color="text.secondary"
                sx={{ minWidth: 150, flexShrink: 0 }}
            >
                {props.label}
            </Typography>
            <Typography
                variant="body2"
                component="div"
                sx={{ minWidth: 0, wordBreak: "break-word" }}
            >
                {props.children}
            </Typography>
        </Box>
    );
}

/** Explains a characteristic in words: format, limits and permissions. */
export function CharacteristicInfoBody(props: { name: string; charDef?: IHapCharacteristic }): React.JSX.Element {
    const { name } = props;
    const def = props.charDef ?? hapMeta.characteristics[name];
    const p = def?.properties ?? {};
    const perms = Array.isArray(p.perms) ? (p.perms as unknown[]).map(String) : [];
    const valid = Array.isArray(p.validValues) ? (p.validValues as unknown[]) : [];
    const range =
        p.minValue !== undefined || p.maxValue !== undefined
            ? `${toInputString(p.minValue) || "…"} … ${toInputString(p.maxValue) || "…"}`
            : "";
    return (
        <Box>
            <Typography
                variant="body2"
                sx={{ mb: 1.5 }}
            >
                {t("yahka.help.characteristic.text")}
            </Typography>
            <Row label={t("yahka.help.id")}>
                <span style={mono}>{name}</span>
            </Row>
            {def ? (
                <>
                    <Row label={t("yahka.help.uuid")}>
                        <span style={mono}>{def.uuid}</span>
                    </Row>
                    {typeof p.format === "string" ? (
                        <Row label={t("yahka.help.format")}>
                            <span style={mono}>{p.format}</span> {formatDescription(p.format)}
                        </Row>
                    ) : null}
                    {perms.length > 0 ? (
                        <Row label={t("yahka.help.perms")}>
                            {perms.map(perm => (
                                <div key={perm}>
                                    <span style={mono}>{perm}</span> {permissionDescription(perm)}
                                </div>
                            ))}
                        </Row>
                    ) : null}
                    {typeof p.unit === "string" ? (
                        <Row label={t("yahka.help.unit")}>
                            <span style={mono}>{p.unit}</span>
                        </Row>
                    ) : null}
                    {range ? <Row label={t("yahka.help.range")}>{range}</Row> : null}
                    {p.minStep !== undefined ? (
                        <Row label={t("yahka.help.minStep")}>{toInputString(p.minStep)}</Row>
                    ) : null}
                    {p.maxLen !== undefined ? (
                        <Row label={t("yahka.help.maxLen")}>{toInputString(p.maxLen)}</Row>
                    ) : null}
                    {valid.length > 0 ? (
                        <Row label={t("yahka.help.validValues")}>
                            {valid.map(value => validValueLabel(value, def?.validValueNames)).join(", ")}
                        </Row>
                    ) : null}
                    {p.adminOnlyAccess !== undefined ? (
                        <Row label={t("yahka.help.adminOnly")}>{toInputString(p.adminOnlyAccess)}</Row>
                    ) : null}
                </>
            ) : (
                <Typography
                    variant="body2"
                    color="text.secondary"
                >
                    {t("yahka.help.characteristic.unknown")}
                </Typography>
            )}
        </Box>
    );
}

export function CharacteristicInfoTip(props: { name: string; charDef?: IHapCharacteristic }): React.JSX.Element {
    const label = characteristicLabel(props.name, props.charDef);
    return (
        <InfoTip
            text={t("yahka.help.characteristic.title", { label })}
            title={t("yahka.help.characteristic.title", { label })}
            details={
                <CharacteristicInfoBody
                    name={props.name}
                    charDef={props.charDef}
                />
            }
            testId={`yahka-info-char-${props.name}`}
        />
    );
}

/** Explains what a service is and which characteristics it has. */
export function ServiceInfoTip(props: { type: string }): React.JSX.Element | null {
    const { type } = props;
    const def = hapMeta.services[type];
    if (!type) {
        return null;
    }
    const label = serviceLabel(type);
    const list = (optional: boolean): string[] =>
        Object.entries(def?.characteristics ?? {})
            .filter(([, c]) => c.optional === optional)
            .map(([name, c]) => characteristicLabel(name, c))
            .sort((a, b) => a.localeCompare(b));
    const required = list(false);
    const optional = list(true);
    return (
        <InfoTip
            text={t("yahka.help.service.title", { label })}
            title={t("yahka.help.service.title", { label })}
            testId="yahka-info-service"
            details={
                <Box>
                    <Typography
                        variant="body2"
                        sx={{ mb: 1.5 }}
                    >
                        {t("yahka.help.service.text")}
                    </Typography>
                    <Row label={t("yahka.help.id")}>
                        <span style={mono}>{type}</span>
                    </Row>
                    <Row label={t("yahka.help.requiredList")}>
                        {required.length ? required.join(", ") : t("yahka.help.none")}
                    </Row>
                    <Row label={t("yahka.help.optionalList")}>
                        {optional.length ? optional.join(", ") : t("yahka.help.none")}
                    </Row>
                </Box>
            }
        />
    );
}
