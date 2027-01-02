import { t } from "../../i18n";
import type { PickerTable } from "../../lib/pickerGroups";
import type { GroupedMenuItem, GroupedMenuNode } from "./GroupedMenu";

/**
 * Builds the entries of a nested menu from a table. Unknown stored values are listed too, so that they are not lost.
 */
export function tableNodes(
    table: PickerTable,
    itemOf: (id: string) => GroupedMenuItem,
    extras: readonly GroupedMenuItem[],
    sort = false,
): GroupedMenuNode[] {
    const byLabel = (a: GroupedMenuItem, b: GroupedMenuItem): number => a.label.localeCompare(b.label);
    return [
        ...table.direct.map((id): GroupedMenuNode => ({ kind: "item", item: itemOf(id) })),
        ...table.groups.map((group): GroupedMenuNode => {
            const items = group.ids.map(itemOf);
            return {
                kind: "group",
                group: { id: group.id, label: t(group.labelKey), items: sort ? items.sort(byLabel) : items },
            };
        }),
        ...extras.map((item): GroupedMenuNode => ({ kind: "item", item })),
    ];
}
