import assert from "node:assert/strict";
import { streamArguments } from "./stream-command";

const config = (enableAudio: boolean): never =>
    ({
        source: "in",
        enableAudio,
        ffmpegCommandLine: {
            stream: [
                "${source}",
                "${codec}",
                "${width}x${height}@${fps}",
                "${bitrate}",
                "${payloadtype}",
                "${mtu}",
                "${videokey}",
            ],
            streamAudio: ["${bitrate}", "${samplerate}", "${channel}", "${payloadtype}"],
        },
    }) as never;

describe("stream arguments", () => {
    it("takes the request, caps the frame rate and adds audio only when enabled", () => {
        const request = {
            video: { width: 640, height: 360, fps: 60, max_bit_rate: 100, pt: 96, mtu: 1000 },
            audio: { max_bit_rate: 24, sample_rate: 16, channel: 1, pt: 110 },
        } as never;
        const video = ["in", "libx264", "640x360@30", "100", "96", "1000", "a2V5"];
        assert.deepEqual(streamArguments(config(false), request, { videoSRTP: Buffer.from("key") }), video);
        assert.deepEqual(streamArguments(config(true), request, { videoSRTP: Buffer.from("key") }), [
            ...video,
            "24",
            "16",
            "1",
            "110",
        ]);
    });
});
