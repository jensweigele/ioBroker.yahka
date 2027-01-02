import { folderId, formatFolderPath, parseFolderPath } from "./folders";
import { nameText } from "./name-text";
import { createIssue, isObject, type IValidationIssue } from "./validation-issue";

/** Finds devices without a name and names that exist twice in a folder. */
export function checkDeviceNames(devices: any[]): IValidationIssue[] {
    const issues: IValidationIssue[] = [];
    const names = new Map<string, number[]>();
    devices.forEach((d, i) => {
        if (!isObject(d)) {
            return;
        }
        const name = nameText(d.name);
        if (d.enabled !== false && name === undefined) {
            issues.push(
                createIssue(
                    "device-name-missing",
                    "warn",
                    `bridge.devices[${i}].name`,
                    "device without a name",
                    { number: i + 1 },
                    { list: "devices", index: i, field: "name" },
                ),
            );
        }
        if (name !== undefined) {
            const key = JSON.stringify([folderId(d.groupString), name]);
            const indices = names.get(key) ?? [];
            indices.push(i);
            names.set(key, indices);
        }
    });
    // names only need to be unique within a folder; this is about telling devices apart, not about identities
    for (const all of names.values()) {
        // the enabled devices; a disabled namesake only counts when there are not already two enabled ones
        const enabled = all.filter(i => devices[i].enabled !== false);
        const indices = enabled.length > 1 ? enabled : all;
        if (indices.length > 1) {
            issues.push(duplicateName(devices, indices));
        }
    }
    return issues;
}

function duplicateName(devices: any[], indices: number[]): IValidationIssue {
    const name = String(devices[indices[0]].name);
    const folder = formatFolderPath(parseFolderPath(devices[indices[0]].groupString));
    const kind = indices.some(i => devices[i].publishAsOwnDevice) ? "device" : "bridged device";
    return createIssue(
        "duplicate-device-name",
        "warn",
        "bridge.devices",
        `${kind} name "${name}" is used ${indices.length} times${folder ? ` in folder "${folder}"` : ""} (the pinned UUID seeds keep the identities stable)`,
        { device: name, count: indices.length, folder },
        { list: "devices", index: indices[0], field: "name", related: indices },
    );
}
