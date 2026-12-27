import type React from "react";
import { SERVICE_TABLE } from "../../lib/pickerGroups";
import { isCommunityService } from "../../lib/hap";
import { serviceLabel } from "../../lib/hapLabels";
import { GroupedMenu, type GroupedMenuItem } from "../menus/GroupedMenu";
import { tableNodes } from "../menus/tableNodes";

export interface ServiceTypeSelectProps {
    label: string;

    /** the shown service type id ('' = none); an id outside the table stays visible and selectable */
    value: string;
    onChange: (type: string) => void;
    error?: boolean;
    helperText?: React.ReactNode;
}

const itemOf = (type: string): GroupedMenuItem => {
    const label = serviceLabel(type);
    return {
        id: type,
        label,
        idText: label === type ? undefined : type,
        community: isCommunityService(type),
    };
};

/** Lets the user choose what a service is, for example a lamp or a blind. */
export function ServiceTypeSelect(props: ServiceTypeSelectProps): React.JSX.Element {
    const { label, value, onChange, error, helperText } = props;
    const known = SERVICE_TABLE.direct.includes(value) || SERVICE_TABLE.groups.some(g => g.ids.includes(value));
    const extras: GroupedMenuItem[] = [];
    if (value === "") {
        extras.push({ id: "", label: " " });
    } else if (!known) {
        extras.push(itemOf(value));
    }
    return (
        <GroupedMenu
            label={label}
            shown={value}
            nodes={tableNodes(SERVICE_TABLE, itemOf, extras, true)}
            onChange={onChange}
            testId="yahka-service-type"
            testIdPrefix="yahka-service-type"
            error={error}
            helperText={helperText}
        />
    );
}
