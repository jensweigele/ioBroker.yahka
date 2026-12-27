import type React from "react";
import { t } from "../../i18n";
import { parseInputValue } from "../../lib/value";
import type { FieldTipId } from "../help/FieldTip";
import { TextInput } from "../TextInput";

export interface EditorProps {
    value: any;
    onChange: (value: any) => void;
}

export function ConstEditor({
    value,
    onChange,
    tip = "constValue",
}: EditorProps & { tip?: FieldTipId }): React.JSX.Element {
    return (
        <TextInput
            label={t("Value")}
            tip={tip}
            value={value}
            onChange={text => onChange(parseInputValue(text))}
        />
    );
}
