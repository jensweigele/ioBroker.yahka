// The frame of the settings page and the fields of the Bridge tab: which fields there are, when they are disabled,
// what blocks saving, the texts, import/export and the help link.
import type React from "react";
import { useState } from "react";
import { readdirSync, readFileSync } from "node:fs";
import { resolve } from "node:path";
import { cleanup, fireEvent, render, screen, waitFor } from "@testing-library/react";
import { Utils } from "@iobroker/gui-components";
import { afterEach, describe, expect, it, vi } from "vitest";
import { translations } from "../i18n";
import Settings from "./Settings";
import { portError, usernameError } from "../lib/fieldRules";
import type { CustomItemProps } from "../types";
import { makeHost } from "../../test/harness";
import { fixture } from "../../test/helpers";

afterEach(() => {
    cleanup();
    vi.restoreAllMocks();
});

function Page(props: CustomItemProps): React.JSX.Element | null {
    const [tab, setTab] = useState("bridge");
    return (
        <Settings
            {...props}
            tab={tab}
            onTab={setTab}
        />
    );
}

const typical = (): Record<string, any> => fixture("b-typical-bridge.v1.expected") as Record<string, any>;
const open = (native = typical()) => {
    const { Host, handle } = makeHost(Page, "", native);
    render(<Host />);
    return handle;
};
const field = (name: string): HTMLInputElement => screen.getByTestId<HTMLInputElement>(`yahka-bridge-${name}`);
const type = (name: string, value: string): void => {
    fireEvent.change(field(name), { target: { value } });
};

const TEXT_FIELDS = ["name", "manufacturer", "model", "serial", "firmware", "groupString", "username", "port"];

describe("Bridge tab", () => {
    it("has the fields in their order, under their headings", () => {
        open();
        const headings = [...document.querySelectorAll("h4")].map(h => h.textContent);
        expect(headings).toEqual(["Identity", "Pairing", "Network", "Logging"]);
        const ids = [...document.querySelectorAll('[data-testid^="yahka-bridge-"]')].map(e =>
            e.getAttribute("data-testid")!.slice("yahka-bridge-".length),
        );
        expect(ids).toEqual([...TEXT_FIELDS.slice(0, 7), "pincode", "port", "ident"]);
        expect(screen.getByRole("checkbox", { name: "Use folder names in the device name" })).toBeTruthy();
        expect(screen.getByRole("checkbox", { name: "Verbose logging" })).toBeTruthy();
        expect(screen.getByRole("combobox", { name: "Interface" })).toBeTruthy();
        expect(screen.getByRole("combobox", { name: "mDNS Advertiser" })).toBeTruthy();
        expect(field("firmware").placeholder).toBe("Leave empty to use the yahka version");
        expect(screen.getByText("0 = choose a free port automatically")).toBeTruthy();
    });

    it("a migrated config is editable, only the identifier is read-only", () => {
        open();
        for (const name of [...TEXT_FIELDS, "pincode"]) {
            expect([name, field(name).disabled, field(name).readOnly]).toEqual([name, false, false]);
        }
        expect([field("ident").disabled, field("ident").readOnly]).toEqual([false, true]);
    });

    it.each([0, 999])("configVersion %s: everything is disabled, the identifier stays readable", configVersion => {
        open({ ...typical(), configVersion });
        for (const name of [...TEXT_FIELDS, "pincode"]) {
            expect([name, field(name).disabled]).toEqual([name, true]);
        }
        expect(field("ident").disabled).toBe(false);
        for (const box of screen.getAllByRole<HTMLInputElement>("checkbox")) {
            expect(box.disabled).toBe(true);
        }
        for (const combo of screen.getAllByRole("combobox")) {
            expect(combo.getAttribute("aria-disabled")).toBe("true");
        }
    });

    it("writes texts as typed, the port as a number, and clears a text", () => {
        const handle = open();
        type("name", "Neue Bridge ");
        type("port", "51826");
        expect(handle.current().bridge).toMatchObject({ name: "Neue Bridge ", port: 51826 });
        type("port", "");
        expect(handle.current().bridge.port).toBe("");
        fireEvent.click(field("name").parentElement!.querySelector("button")!);
        expect(handle.current().bridge.name).toBe("");
    });
});

describe("what blocks saving", () => {
    it("the rules", () => {
        expect([undefined, "", "aa:BB:cc:00:11:22"].map(usernameError)).toEqual([undefined, undefined, undefined]);
        expect(["aa-bb-cc-00-11-22", "aa:bb:cc:00:11"].map(u => usernameError(u) !== undefined)).toEqual([true, true]);
        expect([undefined, "", 0, 65535, "51826"].map(portError).filter(Boolean)).toEqual([]);
        expect([-1, 65536, "abc"].map(p => portError(p) !== undefined)).toEqual([true, true, true]);
    });
});

/** Picks `content` in the file dialog that "Load configuration from file" opens. */
function choose(content: string): void {
    const create = document.createElement.bind(document);
    vi.spyOn(document, "createElement").mockImplementation((tag: string, options?: ElementCreationOptions) => {
        const element = create(tag, options);
        if (element instanceof HTMLInputElement && tag === "input") {
            element.click = () => {
                if (element.type !== "file") {
                    return;
                }
                Object.defineProperty(element, "files", { value: [{ text: () => Promise.resolve(content) }] });
                element.onchange?.(new Event("change"));
            };
        }
        return element;
    });
    fireEvent.click(screen.getByRole("button", { name: "ra_Load configuration from file" }));
}

describe("import, export and help", () => {
    it("exports the plain native under the name of the instance", () => {
        const generate = vi.spyOn(Utils, "generateFile").mockImplementation(() => undefined);
        const native = typical();
        const { Host } = makeHost(Page, "", native, { extra: { instance: 2 } });
        render(<Host />);
        fireEvent.click(screen.getByRole("button", { name: "ra_Save configuration to file" }));
        expect(generate).toHaveBeenCalledWith("yahka.2.json", native);
    });

    it.each(["devices", "cameras"])("a current file after an old one removes the migration banner (%s)", async tab => {
        const { Host, handle } = makeHost(
            props => (
                <Settings
                    {...props}
                    tab={tab}
                    onTab={() => undefined}
                />
            ),
            "",
            typical(),
        );
        render(<Host />);
        const old = typical();
        old.configVersion = 0;
        choose(JSON.stringify(old));
        await screen.findByText("Download backup and migrate now");
        vi.restoreAllMocks();
        const current = typical();
        current.bridge.name = "Aktuell";
        choose(JSON.stringify(current));
        await waitFor(() => expect(handle.current()).toEqual(current));
        expect(screen.queryByText("Download backup and migrate now")).toBeNull();
    });

    it.each(["{ nope", '{"devices":[]}', '{"common":{},"native":{"bridge":{}}}'])(
        "rejects a file with %s",
        async content => {
            const alert = vi.spyOn(window, "alert").mockImplementation(() => undefined);
            const handle = open();
            choose(content);
            await waitFor(() => expect(alert).toHaveBeenCalledWith("ra_invalidConfig"));
            expect(handle.onChange).not.toHaveBeenCalled();
        },
    );
});

describe("texts of the page", () => {
    const root = resolve(import.meta.dirname, "../..");
    const sources = (readdirSync(resolve(root, "src"), { recursive: true }) as string[])
        .filter(file => /\.tsx?$/.test(file) && !/\.test\.tsx?$/.test(file))
        .map(file => readFileSync(resolve(root, "src", file), "utf8"))
        .join("\n");

    it("every I18n.t text is one of the page or of the library", () => {
        const library = JSON.parse(
            readFileSync(resolve(root, "node_modules/@iobroker/gui-components/i18n/en.json"), "utf8"),
        ) as Record<string, string>;
        const known = { ...library, ...translations.en };
        const keys = [...sources.matchAll(/I18n\.t\(\s*(['"])((?:(?!\1).)+)\1/g)].map(match => match[2]);
        expect(keys).toContain("Help");
        expect(keys.filter(key => !(key in known))).toEqual([]);
    });
});
