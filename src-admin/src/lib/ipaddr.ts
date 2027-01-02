import type { Connection } from "@iobroker/gui-components";

export interface IIpAddress {
    name: string;
    address: string;
    family: string;
}

/**
 * Loads the network addresses of the ioBroker host for the interface select. Never throws; without a connection the
 * list is empty.
 */
export async function loadIpAddresses(
    socket: Connection | undefined,
    adapterName: string | undefined,
    instance: number | undefined,
): Promise<IIpAddress[]> {
    try {
        if (!socket) {
            return [];
        }
        const s = socket as unknown as {
            getObject?: (id: string) => Promise<{ common?: { host?: string } } | null | undefined>;
            getHostByIp?: (host: string) => Promise<IIpAddress[]>;
        };
        if (typeof s.getHostByIp !== "function" || typeof s.getObject !== "function") {
            return [];
        }
        const obj = await s.getObject(`system.adapter.${adapterName ?? "yahka"}.${instance ?? 0}`);
        const list = await s.getHostByIp(obj?.common?.host ?? "");
        return (Array.isArray(list) ? list : []).filter(entry => entry && entry.family === "ipv4");
    } catch {
        return [];
    }
}
