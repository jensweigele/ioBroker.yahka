// The rows of the tree, or the note that there are none. A row is memoised and gets plain values and stable handlers
// only, so that it is redrawn exactly when what it shows changes.
import type React from "react";
import { Box, Typography } from "@mui/material";
import { t } from "../../i18n";
import type { NavRow } from "../../lib/grouping";
import { serviceLabel } from "../../lib/hapLabels";
import { dragValueOf, inHintedFolder } from "./dndRules";
import { NavRowView } from "./NavRowView";
import { rowFacts, rowId, type DropHint } from "./rowFacts";
import type { IRowHandlers } from "./useRowHandlers";

export interface NavRowsProps {
    rows: readonly NavRow[];
    kind: "device" | "camera";
    selected: string | undefined;
    tabStopId: string | undefined;
    hint: DropHint;
    dragKey: string | undefined;
    draggable: boolean;
    editable: boolean;
    handlers: IRowHandlers;
    setRef: (id: string, element: HTMLDivElement | null) => void;
}

export function NavRows(props: NavRowsProps): React.JSX.Element {
    const { rows, kind, selected, tabStopId, hint, dragKey, draggable, editable, handlers, setRef } = props;
    if (rows.length === 0) {
        return (
            <Typography
                variant="body2"
                sx={{ p: 2 }}
                color="text.secondary"
            >
                {t("NO_DEVICES_FOUND")}
            </Typography>
        );
    }
    return (
        <Box
            role="tree"
            aria-label={kind === "camera" ? t("yahka.tree.navCameras") : t("yahka.tree.navDevices")}
        >
            {rows.map(row => {
                const id = rowId(row);
                const facts = rowFacts(row);
                // (not next to the "Disabled" / "own device" marks: the narrow nav has room for one small text)
                const secondary =
                    kind === "device" && facts.enabled && !facts.own && facts.serviceType !== undefined
                        ? serviceLabel(facts.serviceType)
                        : undefined;
                return (
                    <NavRowView
                        key={id}
                        {...facts}
                        {...handlers}
                        id={id}
                        target={row.kind === "item" ? row.key : row.id}
                        kind={kind}
                        secondary={secondary}
                        selected={row.kind === "item" && row.key === selected}
                        tabStop={id === tabStopId}
                        hinted={hint?.id === id ? hint.position : undefined}
                        inHintedFolder={inHintedFolder(hint, row)}
                        draggable={draggable}
                        dragging={dragValueOf(row) === dragKey}
                        setRef={setRef}
                        actionsDisabled={!editable}
                    />
                );
            })}
        </Box>
    );
}
