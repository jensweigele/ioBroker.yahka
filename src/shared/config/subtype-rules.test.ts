import { describe, it } from "mocha";
import { expect } from "chai";
import { subTypeRules, validateNative } from ".";

const services = (...subTypes: Array<string | number>) =>
    subTypes.map((subType, i) => ({ name: `S${i}`, type: "Lightbulb", subType, characteristics: [] }));
const reasons = (list: unknown) => [...subTypeRules(list)].map(([i, r]) => [i, r.reason, r.required]);

describe("subTypeRules (shared with the admin UI)", () => {
    it("''/'' : only the second is missing", () => {
        expect(reasons(services("", ""))).to.deep.equal([
            [0, undefined, false],
            [1, "missing", true],
        ]);
    });
    it("''/x : fine, HomeKit accepts the first one without a subtype", () => {
        expect(reasons(services("", "x"))).to.deep.equal([
            [0, undefined, false],
            [1, undefined, true],
        ]);
    });
    it("x/'' : only the second is missing", () => {
        expect(reasons(services("x", ""))).to.deep.equal([
            [0, undefined, false],
            [1, "missing", true],
        ]);
    });
    it("a/b/b : the duplicates", () => {
        expect(reasons(services("a", "b", "b"))).to.deep.equal([
            [0, undefined, false],
            [1, "duplicate", true],
            [2, "duplicate", true],
        ]);
    });
    it("a disabled service is ignored: the next one is the first", () => {
        expect(reasons(services(""))).to.deep.equal([[0, undefined, false]]);
        const list = services("", "");
        (list[0] as any).enabled = false;
        expect(reasons(list)).to.deep.equal([[1, undefined, false]]);
    });
    it("1.1.6 stored the subtype 1 as a number: it counts like the text", () => {
        expect(reasons(services(1, 2))).to.deep.equal([
            [0, undefined, false],
            [1, undefined, true],
        ]);
        expect(reasons(services(1, "1")).map(r => r[1])).to.deep.equal(["duplicate", "duplicate"]);
    });
    it("0 as a number is missing, HomeKit does not accept it as a subtype", () => {
        expect(reasons(services(1, 0)).map(r => r[1])).to.deep.equal([undefined, "missing"]);
    });
    it("the validator reports exactly the rules with a reason", () => {
        const native: any = { bridge: { devices: [{ name: "D", services: services("a", "b", "b") }] }, cameras: [] };
        const flagged = validateNative(native)
            .filter(i => i.code === "service-subtype-missing")
            .map(i => i.target?.service);
        expect(flagged).to.deep.equal([1, 2]);
    });
});
