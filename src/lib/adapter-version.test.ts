import * as fs from "node:fs";
import * as os from "node:os";
import * as path from "node:path";
import { expect } from "chai";
import { readAdapterVersion } from "./adapter-version";

describe("readAdapterVersion", () => {
    let root: string;
    beforeEach(() => {
        root = fs.mkdtempSync(path.join(os.tmpdir(), "yahka-ver-"));
        fs.mkdirSync(path.join(root, "build"));
    });
    afterEach(() => fs.rmSync(root, { recursive: true, force: true }));

    it("reads package.json from the parent directory of build/", () => {
        fs.writeFileSync(path.join(root, "package.json"), '{"version":"1.2.3"}');
        expect(readAdapterVersion(path.join(root, "build"))).to.equal("1.2.3");
    });

    it("resolves the real package.json from the src/ (ts-node) layout", () => {
        const real = JSON.parse(
            fs.readFileSync(path.resolve(__dirname, "..", "..", "package.json")).toString(),
        ).version;
        expect(readAdapterVersion(path.resolve(__dirname, ".."))).to.equal(real);
    });
});
