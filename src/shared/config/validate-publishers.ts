import { USERNAME_PATTERN } from "./username";
import { PIN_PATTERN } from "./fresh-install";
import { createIssue, displayName, isObject, type IValidationIssue, type IValidationTarget } from "./validation-issue";

interface IPublisher {
    path: string;
    node: Record<string, any>;
    target: IValidationTarget;
}

// everything that is published with its own username
function publishersOf(bridge: unknown, devices: any[], cameras: any[]): IPublisher[] {
    const publishers: IPublisher[] = [];
    if (isObject(bridge)) {
        publishers.push({ path: "bridge", node: bridge, target: { list: "bridge" } });
    }
    devices.forEach((d, i) => {
        if (isObject(d) && d.enabled !== false && d.publishAsOwnDevice) {
            publishers.push({ path: `bridge.devices[${i}]`, node: d, target: { list: "devices", index: i } });
        }
    });
    cameras.forEach((c, i) => {
        if (isObject(c) && c.enabled) {
            publishers.push({ path: `cameras[${i}]`, node: c, target: { list: "cameras", index: i } });
        }
    });
    return publishers;
}

/**
 * Checks address, PIN and port of the bridge, own devices and cameras; two of them must not share an address or a port.
 */
export function checkPublishers(bridge: unknown, devices: any[], cameras: any[]): IValidationIssue[] {
    const issues: IValidationIssue[] = [];
    const seenUsernames = new Map<string, { path: string; name: string }>();
    const seenPorts = new Map<number, { path: string; name: string }>();
    for (const { path, node, target } of publishersOf(bridge, devices, cameras)) {
        const device = displayName(node);
        const port = Number(node.port);
        if (port > 0) {
            const first = seenPorts.get(port);
            if (first !== undefined) {
                issues.push(
                    createIssue(
                        "duplicate-port",
                        "warn",
                        `${path}.port`,
                        `port ${port} is already used by ${first.path}; only one of the two can be published`,
                        { device, port, other: first.name },
                        { ...target, field: "port" },
                    ),
                );
            } else {
                seenPorts.set(port, { path, name: device });
            }
        }
        if (typeof node.username !== "string" || !USERNAME_PATTERN.test(node.username)) {
            issues.push(
                createIssue(
                    "username-invalid",
                    "error",
                    `${path}.username`,
                    `username "${node.username}" is not a MAC address (aa:bb:cc:dd:ee:ff)`,
                    { device, username: typeof node.username === "string" ? node.username : "" },
                    { ...target, field: "username" },
                ),
            );
        } else {
            const key = node.username.toLowerCase();
            const first = seenUsernames.get(key);
            if (first !== undefined) {
                issues.push(
                    createIssue(
                        "duplicate-username",
                        "error",
                        `${path}.username`,
                        `username ${node.username} is already used by ${first.path}`,
                        { device, username: node.username, other: first.name },
                        { ...target, field: "username" },
                    ),
                );
            } else {
                seenUsernames.set(key, { path, name: device });
            }
        }
        if (typeof node.pincode !== "string" || !PIN_PATTERN.test(node.pincode)) {
            issues.push(
                createIssue(
                    "pincode-invalid",
                    "error",
                    `${path}.pincode`,
                    "pincode must have the form XXX-XX-XXX",
                    { device },
                    { ...target, field: "pincode" },
                ),
            );
        }
    }
    return issues;
}
