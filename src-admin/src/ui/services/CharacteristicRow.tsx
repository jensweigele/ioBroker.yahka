import type React from "react";
import { memo } from "react";
import { Accordion, AccordionDetails, AccordionSummary, Checkbox, FormControlLabel } from "@mui/material";
import { t } from "../../i18n";
import { CONVERSION_CATALOG, IN_OUT_CATALOG } from "../../lib/conversion";
import type { IHapCharacteristic } from "../../lib/hap";
import { characteristicLabel } from "../../lib/hapLabels";
import { ExpandMoreIcon } from "../icons";
import { useOpenedOnce } from "../useOpenedOnce";
import { CharacteristicProperties } from "./CharacteristicProperties";
import { CharacteristicSummary } from "./CharacteristicSummary";
import { FunctionSetting } from "./FunctionSetting";
import { summarySx } from "./summarySx";

type Node = Record<string, any>;

/** How a row changes its characteristic. */
export interface ICharacteristicHandlers {
    /** `updater` returns the new config of the characteristic, or undefined to write nothing */
    update: (name: string, updater: (config: Node) => Node | undefined) => void;
    remove: (name: string) => void;
    expand: (name: string, expanded: boolean) => void;
}

export interface CharacteristicRowProps {
    /** index of the service in its owner (part of the validation "Show" anchors) */
    serviceIndex: number;
    name: string;
    charDef?: IHapCharacteristic;
    charConfig?: Node;
    required: boolean;
    expanded: boolean;
    handlers: ICharacteristicHandlers;
}

function CharacteristicCard(props: CharacteristicRowProps): React.JSX.Element {
    const { serviceIndex, name, charDef, charConfig, required, expanded, handlers } = props;
    const label = characteristicLabel(name, charDef);
    const drawn = useOpenedOnce(expanded);
    const enabled = Boolean(charConfig?.enabled);
    const custom = Boolean(charConfig?.customCharacteristic);
    const update = (updater: (config: Node) => Node | undefined): void => handlers.update(name, updater);

    return (
        <Accordion
            expanded={expanded}
            onChange={(_, next) => handlers.expand(name, next)}
            disableGutters
            square
            sx={{ mb: 1 }}
            data-testid={`yahka-char-${name}`}
        >
            <AccordionSummary
                component="div"
                expandIcon={<ExpandMoreIcon />}
                sx={summarySx}
            >
                <CharacteristicSummary
                    name={name}
                    label={label}
                    charDef={charDef}
                    enabled={enabled}
                    required={required}
                    custom={custom}
                    onDelete={() => handlers.remove(name)}
                />
            </AccordionSummary>
            <AccordionDetails>
                {drawn ? (
                    <>
                        <FormControlLabel
                            control={
                                <Checkbox
                                    checked={enabled}
                                    onChange={event => update(config => ({ ...config, enabled: event.target.checked }))}
                                />
                            }
                            label={t("Enabled")}
                        />
                        <CharacteristicProperties
                            name={name}
                            charDef={charDef}
                            charConfig={charConfig}
                            onUpdate={update}
                        />
                        <FunctionSetting
                            field="inOutFunction"
                            parameterField="inOutParameters"
                            catalog={IN_OUT_CATALOG}
                            label={t("In-Out Data")}
                            serviceIndex={serviceIndex}
                            name={name}
                            charConfig={charConfig}
                            onUpdate={update}
                        />
                        <FunctionSetting
                            field="conversionFunction"
                            parameterField="conversionParameters"
                            catalog={CONVERSION_CATALOG}
                            label={t("Conversion")}
                            serviceIndex={serviceIndex}
                            name={name}
                            charConfig={charConfig}
                            onUpdate={update}
                        />
                    </>
                ) : null}
            </AccordionDetails>
        </Accordion>
    );
}

export const CharacteristicRow = memo(CharacteristicCard);
