import type { ChildProcess } from "node:child_process";
import type { SnapshotRequestCallback } from "@homebridge/hap-nodejs";
import type { ILogger } from "../../lib/interfaces";
import { spawnErrorMessage, StderrTail, type SpawnError } from "./ffmpeg";

const isCompleteJpeg = (image: Buffer): boolean =>
    image.length > 4 && image.readUInt16BE(0) === 0xffd8 && image.readUInt16BE(image.length - 2) === 0xffd9;

/** Collects the still picture from ffmpeg and hands it to HomeKit, or an error when it fails or takes too long. */
export function collectSnapshot(
    ffmpeg: ChildProcess,
    running: Set<ChildProcess>,
    timeoutMs: number,
    isShuttingDown: () => boolean,
    logger: ILogger,
    callback: SnapshotRequestCallback,
): void {
    const chunks: Buffer[] = [];
    const stderrTail = new StderrTail();
    let finished = false;
    const finish = (error?: Error, image?: Buffer): void => {
        if (finished) {
            return;
        }
        finished = true;
        // eslint-disable-next-line @typescript-eslint/no-use-before-define -- only called after the timer is set
        clearTimeout(timer);
        if (error) {
            callback(error);
        } else {
            callback(undefined, image);
        }
    };

    const timer = setTimeout(() => {
        const message = `snapshot: ffmpeg did not finish within ${timeoutMs} ms, killing it`;
        logger.warn(`${message}${stderrTail.toString() ? `\n${stderrTail.toString()}` : ""}`);
        try {
            ffmpeg.kill("SIGKILL");
        } catch (e) {
            logger.warn(`could not kill ffmpeg: ${String(e)}`);
        }
        finish(new Error(message));
    }, timeoutMs);
    timer.unref();

    ffmpeg.stdout?.on("data", (data: Buffer) => chunks.push(Buffer.from(data)));
    ffmpeg.stderr?.on("data", (data: Buffer) => {
        for (const line of stderrTail.push(data)) {
            logger.debug(`FFMPEG snapshot: ${line}`);
        }
    });
    ffmpeg.on("error", (error: SpawnError) => {
        const message = spawnErrorMessage(error);
        if (ffmpeg.pid === undefined) {
            running.delete(ffmpeg);
        }
        finish(new Error(message));
    });
    ffmpeg.on("close", (code: number | null, signal: NodeJS.Signals | null) => {
        running.delete(ffmpeg);
        if (finished) {
            return; // already reported (spawn error or timeout)
        }
        if (isShuttingDown()) {
            finish(new Error("camera is shutting down"));
            return;
        }
        const image = Buffer.concat(chunks);
        // Newer ffmpeg versions write the first image and then fail at the second one, when the command (like the
        // default one up to 1.1.x) neither asks for a single image nor has `-update`.
        if (code !== 0 && !isCompleteJpeg(image)) {
            const tail = stderrTail.toString();
            const message = `snapshot: ffmpeg exited with code ${code} and signal ${signal}`;
            logger.warn(`${message}${tail ? `\n${tail}` : ""}`);
            finish(new Error(`${message}${tail ? `\n${tail}` : ""}`));
            return;
        }
        if (image.length === 0) {
            finish(new Error("snapshot: ffmpeg produced no image"));
            return;
        }
        finish(undefined, image);
    });
}
