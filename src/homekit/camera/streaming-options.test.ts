import assert from "node:assert/strict";
import { videoResolutions } from "./streaming-options";

describe("camera resolutions", () => {
    it("offers everything within the maximum, 15 fps only for the smallest width", () => {
        assert.deepEqual(videoResolutions({ maxWidth: 480, maxHeight: 270, maxFPS: 60 }), [
            [320, 240, 30],
            [320, 240, 15],
            [320, 180, 30],
            [320, 180, 15],
            [480, 270, 30],
        ]);
    });
});
