import assert from "node:assert/strict";
import { fillPlaceholders, hidePasswords, spawnErrorMessage, StderrTail } from "./ffmpeg";

describe("ffmpeg helpers", () => {
    it("hides the login data of a camera address", () => {
        assert.equal(
            hidePasswords("[in] rtsp://admin:p@ss:1@cam.example:554/s: failed"),
            "[in] rtsp://***@cam.example:554/s: failed",
        );
        assert.equal(
            hidePasswords("-i http://cam.example/flv?user=admin&password=secret&x=1 -f mjpeg"),
            "-i http://cam.example/flv?user=admin&password=***&x=1 -f mjpeg",
        );
        const tail = new StderrTail();
        assert.deepEqual(tail.push("rtsp://u:secret@cam/1\nrtsp://u:sec"), ["rtsp://***@cam/1"]);
        tail.push("ret@cam/2");
        assert.equal(tail.toString(), "rtsp://***@cam/1\nrtsp://***@cam/2");
    });

    it('fills the placeholders; an unknown one reads "undefined"', () => {
        assert.deepEqual(
            fillPlaceholders(["-i", "${source}", "${width}x${height}", "${nope}"], {
                source: "in",
                width: 1,
                height: 2,
            }),
            ["-i", "in", "1x2", "undefined"],
        );
    });

    it("keeps the last lines of stderr, also over split chunks", () => {
        const tail = new StderrTail();
        assert.deepEqual(tail.push("one\ntw"), ["one"]);
        assert.deepEqual(tail.push("o\r\n\nthr"), ["two"]);
        assert.equal(tail.toString(), "one\ntwo\nthr");
        tail.push(`\n${Array.from({ length: 30 }, (_, i) => `l${i}`).join("\n")}\n`);
        assert.deepEqual(
            tail.toString().split("\n"),
            Array.from({ length: 20 }, (_, i) => `l${i + 10}`),
        );
    });

    it("explains a missing ffmpeg", () => {
        assert.match(spawnErrorMessage(Object.assign(new Error("x"), { code: "ENOENT" })), /install ffmpeg/);
        assert.equal(spawnErrorMessage(new Error("no")), "could not start ffmpeg binary 'ffmpeg': no");
    });
});
