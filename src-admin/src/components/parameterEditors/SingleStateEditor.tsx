import React from "react";
import { I18n } from "@iobroker/gui-components";
import { ObjectIdField } from "../common/ObjectIdField";

export interface SingleStateEditorProps {
    value: any;
    onChange: (value: any) => void;
}

export function SingleStateEditor(props: SingleStateEditorProps): React.JSX.Element {
    const { value, onChange } = props;

    return (
        <ObjectIdField
            label={I18n.t("State")}
            value={value === undefined || value === null ? undefined : String(value)}
            onChange={onChange}
        />
    );
}
