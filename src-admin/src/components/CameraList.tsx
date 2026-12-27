import type React from "react";
import { CURRENT_CONFIG_VERSION, folderNamesEnabled, getConfigVersion } from "@yahka/shared-config";
import { writeAttr } from "../lib/native";
import { collect, newCamera } from "../lib/identity";
import { getByPath, type CustomItemProps } from "../types";
import { EntityTree } from "../ui/EntityTree";
import { CameraEditor } from "../ui/devices/CameraEditor";
import { UiProvider } from "../ui/UiContext";

const asList = (value: unknown): any[] => (Array.isArray(value) ? value : []);

/** The cameras tab. Works like the devices tab, with the camera editor. */
export default function CameraList(props: CustomItemProps): React.JSX.Element {
    const { data, attr, onChange, onError } = props;
    const cameras = asList(getByPath(data, attr));
    const bridge = (data?.bridge ?? {}) as Record<string, any>;
    const devices = asList(bridge.devices);
    const editable = getConfigVersion(data) === CURRENT_CONFIG_VERSION;
    const foreignUsernames = [
        ...(typeof bridge.username === "string" ? [bridge.username] : []),
        ...collect(
            "username",
            devices.filter(device => device && device.publishAsOwnDevice === true),
        ),
    ];

    return (
        <UiProvider item={props}>
            <EntityTree
                testId="yahka-camera-list"
                data={data}
                attr={attr}
                items={cameras}
                writeItems={next => onChange(writeAttr(data, attr, next))}
                onError={onError}
                scope="cameras"
                editable={editable}
                kind="camera"
                foreignUsernames={foreignUsernames}
                makeNew={(count, usernames) => newCamera(count, usernames)}
                renderEditor={editor => (
                    <CameraEditor
                        camera={editor.item}
                        cameraKey={editor.itemKey}
                        onChange={editor.onChange}
                        otherNames={editor.otherNames}
                        editable={editor.editable}
                        onReport={editor.report}
                        folderNames={folderNamesEnabled(bridge)}
                    />
                )}
            />
        </UiProvider>
    );
}
