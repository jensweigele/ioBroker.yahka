import type React from "react";
import { t } from "../../i18n";
import {
    FUNCTION_GROUP_KEYS,
    displayConversion,
    functionMenuEntries,
    type FunctionEntry,
    type FunctionGroup,
} from "../../lib/conversion";
import { GroupedMenu, type GroupedMenuItem, type GroupedMenuNode } from "../menus/GroupedMenu";

export interface FunctionMenuProps {
    label: string;

    /** the stored function id (any value, including unknown or legacy ones) */
    stored: unknown;
    catalog: readonly FunctionEntry[];

    /** called with the picked id ('' = none); never with the already shown id */
    onChange: (id: string) => void;

    /** `data-testid` of the select input */
    testId?: string;
    disabled?: boolean;
}

const toItem = (entry: FunctionEntry): GroupedMenuItem => ({
    id: entry.id,
    label: t(entry.labelKey),
    idText: entry.id,
    help: t(entry.helpKey),
});

/**
 * Builds the first level of the menu. "None", constants and unknown functions stand there directly, all others in
 * groups.
 */
function buildTopLevel(entries: readonly FunctionEntry[]): GroupedMenuNode[] {
    const result: GroupedMenuNode[] = [];
    const seen = new Set<FunctionGroup>();
    for (const e of entries) {
        if (seen.has(e.group)) {
            continue;
        }
        seen.add(e.group);
        const inGroup = entries.filter(x => x.group === e.group);
        if (e.group === "none" || e.group === "constant" || e.group === "other") {
            result.push(...inGroup.map((entry): GroupedMenuNode => ({ kind: "item", item: toItem(entry) })));
        } else {
            result.push({
                kind: "group",
                group: { id: e.group, label: t(FUNCTION_GROUP_KEYS[e.group]), items: inGroup.map(toItem) },
            });
        }
    }
    return result;
}

/** Menu to choose an InOut or conversion function. */
export function FunctionMenu(props: FunctionMenuProps): React.JSX.Element {
    const { label, stored, catalog, onChange, testId, disabled } = props;
    const entries = functionMenuEntries(catalog, stored);
    return (
        <GroupedMenu
            label={label}
            shown={displayConversion(stored)}
            nodes={buildTopLevel(entries)}
            onChange={onChange}
            testId={testId}
            testIdPrefix="yahka-function"
            disabled={disabled}
        />
    );
}
