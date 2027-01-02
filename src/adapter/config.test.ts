import assert from "node:assert/strict";
import { publishedUsernames } from "./config";

describe("published usernames", () => {
    it("lists the bridge, enabled own devices and enabled cameras", () => {
        const config = {
            bridge: {
                username: "b",
                devices: [
                    { publishAsOwnDevice: true, username: "own" },
                    { publishAsOwnDevice: true, enabled: false, username: "off" },
                    { username: "bridged" },
                ],
            },
            cameras: [
                { enabled: true, username: "cam" },
                { enabled: false, username: "camoff" },
            ],
        } as never;
        assert.deepEqual(publishedUsernames(config), ["b", "own", "cam"]);
    });
});
