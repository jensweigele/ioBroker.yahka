import assert from "node:assert/strict";
import { isUsableHapValue, refusePromise } from "./hap-values";

describe("values for HAP", () => {
    it("refuses undefined, null and non-finite numbers", () => {
        for (const value of [undefined, null, NaN, Infinity, -Infinity]) {
            assert.equal(isUsableHapValue(value), false, String(value));
        }
        for (const value of [0, false, "", "text", {}]) {
            assert.equal(isUsableHapValue(value), true);
        }
    });

    it("throws for a promise and handles its rejection", () => {
        assert.throws(() => refusePromise(Promise.reject(new Error("lost"))), /returns a Promise/);
        assert.doesNotThrow(() => refusePromise({ then: 1 }));
        assert.doesNotThrow(() => refusePromise(5));
    });
});
