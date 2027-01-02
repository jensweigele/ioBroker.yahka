/**
 * Old devices get their HomeKit identity from their name. If two have the same one and the first is removed, the second
 * takes over its identity. This only warns about that.
 */
import { formatFolderPath, parseFolderPath } from "./folders";
import { assignSeeds } from "./seed-assignment";
import type { INativeConfig } from "./types";
import { isObject, type IValidationIssue } from "./validation-issue";

type TNode = Record<string, unknown>;

const seedOf = (device: TNode): string => (typeof device.hapUuidSeed === "string" ? device.hapUuidSeed : "");
const nameOf = (device: TNode): string => (typeof device.name === "string" ? device.name : "");
const folderOf = (device: TNode): string => formatFolderPath(parseFolderPath(device.groupString));
const where = (folder: string): string => (folder ? `folder "${folder}"` : "top level");

/**
 * Warns about devices whose HomeKit identity depends on another one with the same name: removing one would mix up their
 * rooms and automations.
 */
export function sharedIdentityIssues(native: INativeConfig | undefined | null): IValidationIssue[] {
    const bridge: unknown = isObject(native) ? native.bridge : undefined;
    if (!isObject(bridge) || typeof bridge.ident !== "string" || !Array.isArray(bridge.devices)) {
        return [];
    }
    const ident = bridge.ident;
    const devices: unknown[] = bridge.devices;
    const eligible = devices.flatMap((device, index) =>
        isObject(device) && device.enabled !== false && !device.publishAsOwnDevice ? [{ device, index }] : [],
    );

    const seeds = assignSeeds(
        ident,
        eligible.map(({ device }) => device),
    );

    const issues: IValidationIssue[] = [];
    eligible.forEach(({ device, index }, position) => {
        const { seed, pinned } = seeds[position];
        const derived = `${ident}:${String(device.name)}`;
        // a copied seed is its own case (the bridge warns about it)
        if (pinned || seed === derived || seedOf(device) !== "") {
            return;
        }
        const holder = seeds.findIndex(other => other.seed === derived);
        const first = eligible[holder];
        const name = nameOf(device);
        const otherName = nameOf(first.device);
        const folder = folderOf(device);
        const otherFolder = folderOf(first.device);
        const otherPinned = seeds[holder].pinned ? 1 : 0;
        issues.push({
            code: "shared-name-identity",
            severity: "warn",
            path: `bridge.devices[${index}]`,
            message: `"${name}" (${where(folder)}) gets its HomeKit identity from the same name as "${otherName}" (${where(otherFolder)}): if "${otherName}" is deleted, disabled${otherPinned ? "" : ", renamed"} or published on its own, "${name}" takes over its identity`,
            params: { device: name, folder, other: otherName, otherFolder, otherPinned },
            target: { list: "devices", index, field: "name", related: [first.index, index] },
        });
    });
    return issues;
}
