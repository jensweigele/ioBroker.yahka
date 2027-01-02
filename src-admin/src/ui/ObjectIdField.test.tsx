import { cleanup, fireEvent, render, screen } from "@testing-library/react";
import { afterEach, describe, expect, it, vi } from "vitest";
import DeviceTree from "../components/DeviceTree";
import { makeHost, selectEntry } from "../../test/harness";
import { fixture } from "../../test/helpers";

const dialogProps: any[] = [];
vi.mock("@iobroker/gui-components", async importOriginal => {
    const actual = await importOriginal<Record<string, unknown>>();
    return {
        ...actual,
        DialogSelectID: (p: any) => {
            dialogProps.push(p);
            return <button onClick={() => p.onOk("hm-rpc.0.picked")}>pick</button>;
        },
    };
});

afterEach(cleanup);

describe("object picker", () => {
    it("opens DialogSelectID with socket and theme from the item props, never loads all objects, and writes the pick", () => {
        const socket = {
            getObjects: vi.fn(),
            getObject: vi.fn().mockResolvedValue({ common: { host: "h" } }),
            getHostByIp: vi.fn().mockResolvedValue([{ name: "eth0", address: "10.0.0.2", family: "ipv4" }]),
        };
        const theme = { palette: {} };
        const h = makeHost(DeviceTree, "bridge.devices", fixture("b-typical-bridge.v1.expected"), {
            extra: {
                socket: socket as never,
                theme: theme as never,
                themeType: "dark",
                adapterName: "yahka",
                instance: 0,
            },
        });
        render(<h.Host />);
        selectEntry("Garagentor");
        fireEvent.click(screen.getAllByRole("button", { name: "Select ID" })[0]);
        expect(dialogProps[0].socket).toBe(socket);
        expect(dialogProps[0].theme).toBe(theme);
        expect(dialogProps[0].themeType).toBe("dark");
        expect(dialogProps[0].types).toEqual(["state"]);
        fireEvent.click(screen.getByText("pick"));
        expect(h.handle.current().bridge.devices[4].availableState).toBe("hm-rpc.0.picked");
        expect(socket.getObjects).not.toHaveBeenCalled();
    });

    it("lists the host interfaces for own devices", async () => {
        const socket = {
            getObject: vi.fn().mockResolvedValue({ common: { host: "h" } }),
            getHostByIp: vi.fn().mockResolvedValue([
                { name: "eth0", address: "10.0.0.2", family: "ipv4" },
                { name: "eth0", address: "fe80::1", family: "ipv6" },
            ]),
        };
        const h = makeHost(DeviceTree, "bridge.devices", fixture("b-typical-bridge.v1.expected"), {
            extra: { socket: socket as never, adapterName: "yahka", instance: 3 },
        });
        render(<h.Host />);
        selectEntry("Garagentor");
        await screen.findByText("Garagentor", { selector: "h2, p, span" }).catch(() => undefined);
        await vi.waitFor(() => expect(socket.getHostByIp).toHaveBeenCalledWith("h"));
        expect(socket.getObject).toHaveBeenCalledWith("system.adapter.yahka.3");
    });
});
