import type React from "react";
import { Box } from "@mui/material";
import { t } from "../../i18n";
import { AVAILABILITY_CATALOG, displayConversion } from "../../lib/conversion";
import { availabilityParameters, completeScript } from "../../lib/params";
import { FunctionMenu } from "../functions/FunctionMenu";
import { WithTip } from "../help/FieldTip";
import { ConversionScriptEditor } from "../params/ConversionScriptEditor";
import { MapEditor } from "../params/MapEditor";

type Node = Record<string, any>;

/** Lets the user say which state tells whether the device can be reached, and convert its value. */
export function AvailabilityConversion(props: {
    device: Node;

    /** a patch of the device; `undefined` removes a key */
    onPatch: (patch: Record<string, unknown>) => void;
    editable: boolean;
    children: React.ReactNode;
}): React.JSX.Element {
    const { device, onPatch } = props;
    const hasState = typeof device.availableState === "string" && device.availableState.trim() !== "";
    const stored = device.availableStateConversionFunction;
    const parameters = device.availableStateConversionParameters;
    const shown = displayConversion(stored);
    return (
        <Box
            sx={{ mt: 2 }}
            data-testid="yahka-availability"
        >
            {/* wraps by the width of the container, not of the window */}
            <Box
                sx={{ display: "flex", flexWrap: "wrap", alignItems: "flex-start", columnGap: 2, rowGap: 2 }}
                data-testid="yahka-availability-row"
            >
                <Box sx={{ flex: "1 1 320px", minWidth: 0 }}>{props.children}</Box>
                <Box sx={{ flex: "0 1 260px", minWidth: 0 }}>
                    <WithTip
                        tip="availableStateConversion"
                        label={t("Conversion")}
                    >
                        <FunctionMenu
                            label={t("Conversion")}
                            stored={stored}
                            catalog={AVAILABILITY_CATALOG}
                            testId="yahka-availability-conversion"
                            disabled={!props.editable || !hasState}
                            onChange={value =>
                                onPatch({
                                    availableStateConversionFunction: value === "" ? undefined : value,
                                    availableStateConversionParameters: availabilityParameters(value, parameters),
                                })
                            }
                        />
                    </WithTip>
                </Box>
            </Box>
            {hasState && shown === "map" ? (
                <Box sx={{ mt: 1 }}>
                    <MapEditor
                        value={parameters}
                        onChange={value => onPatch({ availableStateConversionParameters: value })}
                    />
                </Box>
            ) : null}
            {hasState && shown === "script" ? (
                <Box sx={{ mt: 1 }}>
                    <ConversionScriptEditor
                        availability
                        value={parameters}
                        onChange={value => onPatch({ availableStateConversionParameters: completeScript(value) })}
                    />
                </Box>
            ) : null}
        </Box>
    );
}
