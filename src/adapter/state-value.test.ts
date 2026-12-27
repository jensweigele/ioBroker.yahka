import assert from "node:assert/strict";
import { convertStateValueToNumber } from "./state-value";

describe("state values for bindings", () => {
    it("copies a numeric value as a number and keeps the original one", () => {
        const state = { val: "12.5", ack: true } as ioBroker.State;
        assert.deepEqual(convertStateValueToNumber(state), { val: 12.5, ack: true, unconvertedVal: "12.5" });
        assert.equal(state.val, "12.5");
        assert.equal(convertStateValueToNumber({ val: true } as ioBroker.State)?.val, 1);
    });

    it("returns the state itself when there is nothing to convert", () => {
        for (const state of [null, undefined, { val: null } as ioBroker.State, { val: "abc" } as ioBroker.State]) {
            assert.equal(convertStateValueToNumber(state), state);
        }
    });
});
