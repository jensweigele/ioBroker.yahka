import type React from "react";
import { ConstEditor, type EditorProps } from "./ConstEditor";
import { ConversionScriptEditor } from "./ConversionScriptEditor";
import { HomematicDimmerEditor } from "./HomematicDimmerEditor";
import { HomematicWindowCoveringEditor } from "./HomematicWindowCoveringEditor";
import { MapEditor } from "./MapEditor";
import { MultiStateEditor } from "./MultiStateEditor";
import { ScaleConversionEditor } from "./ScaleConversionEditor";
import { SingleStateEditor } from "./SingleStateEditor";

const InverseEditor = (props: EditorProps): React.JSX.Element => (
    <ConstEditor
        {...props}
        tip="inverseMax"
    />
);
const DimmerOnEditor = (props: EditorProps): React.JSX.Element => (
    <HomematicDimmerEditor
        {...props}
        showExtended
    />
);
const DimmerBrightnessEditor = (props: EditorProps): React.JSX.Element => (
    <HomematicDimmerEditor
        {...props}
        showExtended={false}
    />
);

const EDITORS: Record<string, React.ComponentType<EditorProps> | undefined> = {
    const: ConstEditor,
    inverse: InverseEditor,
    "ioBroker.State": SingleStateEditor,
    "ioBroker.State.Defered": SingleStateEditor,
    "ioBroker.State.OnlyACK": SingleStateEditor,
    "ioBroker.MultiState": MultiStateEditor,
    scaleInt: ScaleConversionEditor,
    scaleFloat: ScaleConversionEditor,
    script: ConversionScriptEditor,
    map: MapEditor,
    "ioBroker.homematic.Dimmer.On": DimmerOnEditor,
    "ioBroker.homematic.Dimmer.Brightness": DimmerBrightnessEditor,
    "ioBroker.homematic.WindowCovering.TargetPosition": HomematicWindowCoveringEditor,
};

/** Shows the settings that fit the chosen function. Functions without settings show nothing. */
export function ParameterEditor(props: EditorProps & { functionName: string }): React.JSX.Element | null {
    const Editor = EDITORS[props.functionName];
    return Editor ? (
        <Editor
            value={props.value}
            onChange={props.onChange}
        />
    ) : null;
}
