import type React from "react";
import { CURRENT_CONFIG_VERSION, folderNamesEnabled, getConfigVersion, homeKitDeviceName } from "@yahka/shared-config";
import { writeAttr } from "../lib/native";
import { collect } from "../lib/identity";
import { getByPath, type CustomItemProps } from "../types";
import { EntityTree } from "../ui/EntityTree";
import { DeviceEditor } from "../ui/devices/DeviceEditor";
import { UiProvider } from "../ui/UiContext";

const asList = (value: unknown): any[] => (Array.isArray(value) ? value : []);

/** The devices tab: the tree on the left and the editor of the selected device next to it. */
export default function DeviceTree(props: CustomItemProps): React.JSX.Element {
    const { data, attr, onChange, onError } = props;
    const devices = asList(getByPath(data, attr));
    const cameras = asList(data?.cameras);
    const editable = getConfigVersion(data) === CURRENT_CONFIG_VERSION;
    const bridge = (data?.bridge ?? {}) as Record<string, any>;
    const foreignUsernames = [
        ...(typeof bridge.username === "string" ? [bridge.username] : []),
        ...collect("username", cameras),
    ];

    return (
        <UiProvider item={props}>
            <EntityTree
                testId="yahka-device-tree"
                data={data}
                loaded={props.originalData}
                attr={attr}
                items={devices}
                writeItems={next => onChange(writeAttr(data, attr, next))}
                onError={onError}
                scope="bridge"
                editable={editable}
                kind="device"
                foreignUsernames={foreignUsernames}
                renderEditor={editor => (
                    <DeviceEditor
                        device={editor.item}
                        onChange={editor.onChange}
                        otherNames={editor.otherNames}
                        usernames={editor.usernames}
                        editable={editor.editable}
                        hapIdError={editor.hapIdError}
                        homeKitName={
                            folderNamesEnabled(bridge)
                                ? (homeKitDeviceName(devices, editor.item, bridge.ident) ?? "")
                                : undefined
                        }
                    />
                )}
            />
        </UiProvider>
    );
}
