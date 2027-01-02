// What the devices and cameras tabs ask about an item of their list. Pure.
import { folderId, type IValidationIssue } from "@yahka/shared-config";
import { issueMessage } from "../../lib/validation";

type Node = Record<string, any>;

/** The other entries of the same folder, whose names must be different. */
export const folderSiblings = (items: Node[], item: Node): Node[] =>
    items.filter(other => other !== item && folderId(other?.groupString) === folderId(item.groupString));

/** True when the camera is published. Unlike devices, a camera without the setting is off. */
export const cameraEnabled = (item: Node): boolean => Boolean(item.enabled);

/** Tells the user which other device already has this HomeKit-ID, and links to it. */
export function hapIdErrorOf(
    issues: readonly IValidationIssue[],
    data: Node,
    index: number,
    onShow: (issue: IValidationIssue) => void,
): { message: string; onShow: () => void } | undefined {
    const issue = issues.find(
        i => i.code === "duplicate-hap-id" && i.severity === "error" && i.target?.related?.includes(index),
    );
    const other = issue?.target?.related?.find(i => i !== index);
    if (issue?.target === undefined || other === undefined) {
        return undefined;
    }
    const target = issue.target;
    return {
        message: issueMessage(issue, data),
        onShow: () => onShow({ ...issue, target: { ...target, index: other } }),
    };
}
