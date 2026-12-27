import { cleanup, fireEvent, render, screen } from "@testing-library/react";
import { afterEach, describe, expect, it } from "vitest";
import { BridgePincode } from "../components/BridgeFields";
import { issuesFor } from "../lib/validation";
import { makeHost } from "../../test/harness";
import { clone, fixture } from "../../test/helpers";

afterEach(cleanup);

describe("PinField in the editors", () => {
    it("bridge: typing 12345678 stores 123-45-678; a malformed stored value is shown unchanged, nothing is written on mount", () => {
        const native = fixture("b-typical-bridge.v1.expected");
        native.bridge!.pincode = "12-3";
        const { Host, handle } = makeHost(BridgePincode, "bridge.pincode", native);
        render(<Host />);
        const input = screen.getByTestId<HTMLInputElement>("yahka-bridge-pincode");
        expect(input.value).toBe("12-3");
        expect(handle.onChange).not.toHaveBeenCalled();
        // the field shows the format error
        expect(screen.getByText("Format: 123-45-678")).toBeTruthy();
        fireEvent.change(input, { target: { value: "12345678" } });
        expect(handle.current().bridge.pincode).toBe("123-45-678");
        expect(screen.getByTestId<HTMLInputElement>("yahka-bridge-pincode").value).toBe("123-45-678");
    });

    it("a typed, malformed bridge pincode blocks even on a fresh install; an empty one does not", () => {
        const fresh = fixture("a-fresh.v1.expected");
        expect(issuesFor(fresh, "bridge").some(i => i.path === "bridge.pincode")).toBe(false);
        const typed = clone(fresh);
        typed.bridge!.pincode = "123-";
        expect(issuesFor(typed, "bridge").some(i => i.path === "bridge.pincode" && i.severity === "error")).toBe(true);
    });
});
