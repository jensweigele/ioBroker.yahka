import type React from "react";
import { deviceIconFor } from "./deviceIcon";
import type { IRowFacts } from "./rowFacts";
import { IconFolder } from "@iobroker/gui-components";
import { CameraIcon, OwnDeviceIcon } from "../icons";

/** like in the object browser: a folder icon is 28 px wide, the other ones are 20 px with 6 px in front */
const FOLDER_SIZE = 28;
const ITEM = { fontSize: 20, ml: "6px" };

/** The icon of a row, also used while it is dragged. */
export function rowIcon(row: IRowFacts, kind: "device" | "camera"): React.JSX.Element {
    if (row.folder) {
        return (
            <IconFolder
                open={row.open}
                style={{ width: FOLDER_SIZE, height: FOLDER_SIZE }}
            />
        );
    }
    if (kind === "camera") {
        return <CameraIcon sx={ITEM} />;
    }
    if (row.own) {
        return <OwnDeviceIcon sx={ITEM} />;
    }
    const TypeIcon = deviceIconFor(row.serviceType);
    return <TypeIcon sx={ITEM} />;
}
