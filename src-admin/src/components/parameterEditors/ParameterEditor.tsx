import React from "react";
import { Box } from "@mui/material";
import { ConstEditor } from "./ConstEditor";
import { SingleStateEditor } from "./SingleStateEditor";
import { MultiStateEditor } from "./MultiStateEditor";
import { ScaleConversionEditor } from "./ScaleConversionEditor";
import { ConversionScriptEditor } from "./ConversionScriptEditor";
import { MapEditor } from "./MapEditor";
import { HomematicDimmerEditor } from "./HomematicDimmerEditor";
import { HomematicWindowCoveringEditor } from "./HomematicWindowCoveringEditor";

export const IN_OUT_FUNCTIONS: string[] = [
    "",
    "const",
    "ioBroker.State",
    "ioBroker.MultiState",
    "ioBroker.State.Defered",
    "ioBroker.State.OnlyACK",
    "ioBroker.homematic.WindowCovering.TargetPosition",
    "ioBroker.homematic.Dimmer.On",
    "ioBroker.homematic.Dimmer.Brightness",
];

export const CONVERSION_FUNCTIONS: string[] = [
    "",
    "map",
    "hue",
    "level255",
    "passthrough",
    "inverse",
    "scaleInt",
    "scaleFloat",
    "round",
    "invert",
    "rgbHexToHomeKitHue",
    "rgbHexToHomeKitSaturation",
    "rgbHexToHomeKitBrightness",
    "HomematicDirectionToHomekitPositionState",
    "HomematicControlModeToHomekitHeatingCoolingState",
    "script",
];

export interface ParameterEditorProps {
    functionName: string;
    value: any;
    onChange: (value: any) => void;
}

export function ParameterEditor(props: ParameterEditorProps): React.JSX.Element {
    const { functionName, value, onChange } = props;

    switch (functionName) {
        case "const":
        case "inverse":
            return <ConstEditor value={value} onChange={onChange} />;
        case "ioBroker.State":
        case "ioBroker.State.Defered":
        case "ioBroker.State.OnlyACK":
        case "HomematicDirectionToHomekitPositionState":
        case "HomematicControlModeToHomekitHeatingCoolingState":
        case "HomematicControlModeToHomekitHeathingCoolingState":
            return <SingleStateEditor value={value} onChange={onChange} />;
        case "ioBroker.MultiState":
            return <MultiStateEditor value={value} onChange={onChange} />;
        case "scaleInt":
        case "scaleFloat":
            return <ScaleConversionEditor value={value} onChange={onChange} />;
        case "script":
            return <ConversionScriptEditor value={value} onChange={onChange} />;
        case "map":
            return <MapEditor value={value} onChange={onChange} />;
        case "ioBroker.homematic.Dimmer.On":
            return <HomematicDimmerEditor value={value} onChange={onChange} showExtended />;
        case "ioBroker.homematic.Dimmer.Brightness":
            return <HomematicDimmerEditor value={value} onChange={onChange} showExtended={false} />;
        case "ioBroker.homematic.WindowCovering.TargetPosition":
            return <HomematicWindowCoveringEditor value={value} onChange={onChange} />;
        default:
            return <Box />;
    }
}
