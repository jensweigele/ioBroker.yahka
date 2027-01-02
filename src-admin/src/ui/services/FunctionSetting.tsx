// One function of a characteristic (In-Out data or conversion): the choice and its parameters.
import type React from "react";
import { Box } from "@mui/material";
import { displayConversion, type FunctionEntry } from "../../lib/conversion";
import { FunctionMenu } from "../functions/FunctionMenu";
import { ParameterEditor } from "../params/ParameterEditor";
import { fieldAttr } from "../show";

type Node = Record<string, any>;

export function FunctionSetting(props: {
    field: "inOutFunction" | "conversionFunction";
    parameterField: "inOutParameters" | "conversionParameters";
    catalog: readonly FunctionEntry[];
    label: string;
    serviceIndex: number;
    name: string;
    charConfig?: Node;
    onUpdate: (updater: (config: Node) => Node | undefined) => void;
}): React.JSX.Element {
    const { field, parameterField, catalog, label, serviceIndex, name, charConfig, onUpdate: update } = props;
    const stored = charConfig?.[field];
    const shown = displayConversion(stored);
    return (
        <Box sx={{ mt: 2 }}>
            <FunctionMenu
                label={label}
                stored={stored}
                catalog={catalog}
                testId={`yahka-${field}-${name}`}
                onChange={value => {
                    // an empty selection removes the key, like the legacy select (undefined)
                    update(config => {
                        const { [field]: _old, ...rest } = config;
                        return value === "" ? rest : { ...rest, [field]: value };
                    });
                }}
            />
            {shown !== "" ? (
                <Box
                    sx={{ mt: 2 }}
                    {...fieldAttr(`service.${serviceIndex}.char.${name}.${parameterField}`)}
                >
                    <ParameterEditor
                        functionName={typeof stored === "string" ? stored : shown}
                        value={charConfig?.[parameterField]}
                        onChange={value => update(config => ({ ...config, [parameterField]: value }))}
                    />
                </Box>
            ) : null}
        </Box>
    );
}
