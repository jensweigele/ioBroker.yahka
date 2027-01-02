// The camera as an accessory: on or off, names and labels, how it is published.
import type React from "react";
import { t } from "../../i18n";
import { HomeKitName, PublishFields } from "./common";
import { IdentityFields } from "./IdentityFields";

type Node = Record<string, any>;

export function CameraIdentity(props: {
    camera: Node;
    cameraKey: string;
    onPatch: (patch: Record<string, unknown>) => void;
    otherNames: readonly string[];
    editable: boolean;
    folderNames?: boolean;
}): React.JSX.Element {
    const { camera, onPatch, editable } = props;
    return (
        <>
            <IdentityFields
                node={camera}
                enabled={Boolean(camera.enabled)}
                nameLabel={t("Device name")}
                nameInfo={props.folderNames ? <HomeKitName text={t("yahka.tree.homeKitNameCamera")} /> : null}
                otherNames={props.otherNames}
                onPatch={onPatch}
                editable={editable}
            />
            <PublishFields
                node={camera}
                onPatch={onPatch}
                disabled={!editable}
                idPrefix={`camera-${props.cameraKey}`}
            />
        </>
    );
}
