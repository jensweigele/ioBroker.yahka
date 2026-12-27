// The text of a menu entry: label, stored id and the community chip. The closed field shows it too.
import type React from "react";
import { Box } from "@mui/material";
import { TypeMarks } from "../TypeMarks";
import type { GroupedMenuItem } from "./GroupedMenu";

export function EntryText(props: { item: GroupedMenuItem; testIdPrefix: string }): React.JSX.Element {
    const { item, testIdPrefix } = props;
    return (
        <Box
            component="span"
            sx={{ minWidth: 0, whiteSpace: "normal" }}
        >
            <Box component="span">{item.label}</Box>
            <TypeMarks
                label={item.label}
                id={item.idText}
                community={item.community}
                testId={`${testIdPrefix}-id`}
            />
        </Box>
    );
}
