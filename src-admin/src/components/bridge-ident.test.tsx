import { cleanup, fireEvent, render, screen, within } from "@testing-library/react";
import { afterEach, describe, expect, it } from "vitest";
import { BridgeIdentAction } from "./BridgeFields";
import { issuesFor } from "../lib/validation";
import { makeHost } from "../../test/harness";
import { clone, fixture } from "../../test/helpers";

afterEach(cleanup);

const withoutIdent = (firstTimeInitialized = true) => {
    const native = clone(fixture("b-typical-bridge.v1.expected"));
    delete (native.bridge as { ident?: string }).ident;
    native.firstTimeInitialized = firstTimeInitialized;
    return native;
};
const open = (native: Record<string, any>) => {
    const host = makeHost(BridgeIdentAction, "bridge.identAction", native, { extra: { instance: 3 } });
    render(<host.Host />);
    return host.handle;
};

describe("Generate new identifier", () => {
    it("is hidden before the first start", () => {
        open(withoutIdent(false));
        expect(screen.queryByTestId("yahka-ident-generate")).toBeNull();
    });

    it("Confirm writes one full native with the fresh-install ident and clears the error", () => {
        const native = withoutIdent();
        expect(issuesFor(native, "bridge").some(i => i.code === "bridge-ident-missing")).toBe(true);
        const handle = open(native);
        fireEvent.click(screen.getByTestId("yahka-ident-generate"));
        fireEvent.click(within(screen.getByTestId("yahka-confirm")).getByText("Generate"));
        expect(handle.onChange).toHaveBeenCalledTimes(1);
        const written = handle.onChange.mock.calls[0][0] as Record<string, any>;
        expect(written.bridge.ident).toBe("Yahka-3");
        expect(written.bridge.devices).toEqual(native.bridge!.devices);
        expect(written.configVersion).toBe(native.configVersion);
        expect(issuesFor(written as never, "bridge").some(i => i.code === "bridge-ident-missing")).toBe(false);
        expect(screen.queryByTestId("yahka-ident-generate")).toBeNull();
    });
});
