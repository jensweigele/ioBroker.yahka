// What the New device modal derives from its input: the folders to offer and the name to start with. Pure.
import { buildFolderTree } from "@yahka/shared-config";
import { nameOf, sanitizeDeviceName, type IProposal } from "@yahka/autoconfig";
import { t } from "../../i18n";
import type { IDetection } from "../../lib/detect";
import { listFolders } from "../../lib/grouping";
import { parsePathKey, pathKey, type IFolderChoice } from "./FolderSelect";

type Node = Record<string, any>;

/** Finds the folders the existing devices are in, so that the user can choose one for the new device. */
export const foldersOf = (items: readonly Node[]): IFolderChoice[] =>
    listFolders(buildFolderTree<Node>(items.map((item, index) => ({ key: String(index), item }))));

/** The folders to choose from, including a new one that is still empty. */
export function folderChoices(folders: IFolderChoice[], folderKey: string): IFolderChoice[] {
    const path = parsePathKey(folderKey);
    return folders.some(f => pathKey(f.path) === folderKey) || path.length === 0
        ? folders
        : [...folders, { path, depth: 0, label: path.join(" › ") }];
}

/** True when the picked object was found, so that its name and data can be used. */
export const hasObject = (detection: IDetection | undefined): detection is IDetection =>
    !!detection && detection.problem !== "no-object" && detection.problem !== "detector-failed";

/** Suggests a name from the picked object, until the user types one. */
export function defaultDeviceName(
    camera: boolean,
    detection: IDetection | undefined,
    shown: IProposal | undefined,
): string {
    if (shown) {
        return shown.name;
    }
    const objectName = hasObject(detection) ? sanitizeDeviceName(nameOf(detection.objects, detection.scopeId)) : "";
    if (objectName !== "") {
        return objectName;
    }
    return camera ? t("yahka.newdevice.defaultCamera") : t("yahka.newdevice.defaultDevice");
}
