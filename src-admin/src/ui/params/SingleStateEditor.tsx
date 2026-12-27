import type React from "react";
import { t } from "../../i18n";
import { ObjectIdField } from "../ObjectIdField";
import type { EditorProps } from "./ConstEditor";

export function SingleStateEditor({ value, onChange }: EditorProps): React.JSX.Element {
    return (
        <ObjectIdField
            label={t("State")}
            tip="state"
            value={value === undefined || value === null ? undefined : String(value)}
            onChange={id => onChange(id || undefined)}
        />
    );
}
