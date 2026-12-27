import assert from "node:assert/strict";
import { uuid } from "@homebridge/hap-nodejs";
import { createFakeLogger } from "../../../test/helpers/helpers";
import { collectPinnedIdentities } from "./identities";

const device = (name: string, hapUuidSeed?: string): never => ({ name, enabled: true, hapUuidSeed }) as never;

describe("bridge identities", () => {
    it("keeps a pinned suffix, follows a rename and refuses a copied seed", () => {
        const logger = createFakeLogger();
        const suffixed = device("Lamp", "i:Lamp_1");
        const renamed = device("New", "i:Old_1");
        const copy = device("Copy", "i:Lamp_1");
        const { pinned, reserved } = collectPinnedIdentities("i", [suffixed, renamed, copy], logger, () => "x");
        assert.equal(pinned.get(suffixed)?.displayName, "Lamp_1");
        assert.equal(pinned.get(renamed)?.displayName, "New");
        assert.equal(pinned.has(copy), false);
        assert.deepEqual([...reserved], [uuid.generate("i:Lamp_1"), uuid.generate("i:Old_1")]);
        assert.match(logger.messages.warn[0], /already in use/);
    });
});
