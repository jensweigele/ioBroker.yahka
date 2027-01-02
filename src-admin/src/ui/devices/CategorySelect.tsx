import type React from "react";
import { t } from "../../i18n";
import { ACCESSORY_CATEGORIES } from "../../lib/categories";
import { CATEGORY_TABLE } from "../../lib/pickerGroups";
import { GroupedMenu, type GroupedMenuItem } from "../menus/GroupedMenu";
import { tableNodes } from "../menus/tableNodes";

export interface CategorySelectProps {
    label: string;

    /** the stored category as text ('' = none); unknown numbers are kept and shown */
    value: string;

    /** called with the category number */
    onChange: (category: number) => void;
    disabled?: boolean;
}

/** Lets the user choose the category, which decides the icon in the Home app. */
export function CategorySelect(props: CategorySelectProps): React.JSX.Element {
    const { label, value, onChange, disabled } = props;
    const itemOf = (id: string): GroupedMenuItem => ({ id, label: t(ACCESSORY_CATEGORIES[id]) });
    const extras: GroupedMenuItem[] = [];
    if (value === "") {
        extras.push({ id: "", label: " " });
    } else if (!(value in ACCESSORY_CATEGORIES)) {
        extras.push({ id: value, label: value });
    }
    return (
        <GroupedMenu
            label={label}
            shown={value}
            nodes={tableNodes(CATEGORY_TABLE, itemOf, extras)}
            onChange={id => onChange(Number(id))}
            testId="yahka-category"
            testIdPrefix="yahka-category"
            disabled={disabled}
        />
    );
}
