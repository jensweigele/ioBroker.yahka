import type { ChildProcess } from "node:child_process";
import type { ILogger } from "../../lib/interfaces";
import { spawnErrorMessage, StderrTail, type SpawnError } from "./ffmpeg";

/** What a stream process has to tell its camera. */
export interface IStreamEvents {
    /** answers the START request; only the first call counts */
    answer(error?: Error): void;

    /** forgets the session of this process */
    drop(): void;

    /** ends a session that HomeKit already considers running */
    forceStop(): void;
}

/** Tells HomeKit when the stream runs or has failed, and logs why ffmpeg ended. */
export function watchStream(ffmpeg: ChildProcess, { answer, drop, forceStop }: IStreamEvents, logger: ILogger): void {
    const stderrTail = new StderrTail();
    let started = false;
    ffmpeg.stderr?.on("data", (data: Buffer) => {
        if (!started) {
            started = true;
            logger.debug("FFMPEG: received first frame");
            answer(); // do not forget to execute callback once set up
        }
        for (const line of stderrTail.push(data)) {
            logger.debug(`FFMPEG: ${line}`);
        }
    });
    let spawnFailed = false;
    ffmpeg.on("error", (error: SpawnError) => {
        const message = spawnErrorMessage(error);
        if (ffmpeg.pid === undefined) {
            spawnFailed = true;
            drop();
        }
        if (!started) {
            answer(new Error(message));
        } else if (spawnFailed) {
            forceStop();
        }
    });
    // session cleanup on 'exit'; diagnostics on 'close' so that stderr is fully drained
    ffmpeg.on("exit", () => drop());
    ffmpeg.on("close", (code: number | null, signal: NodeJS.Signals | null) => {
        drop();
        if (spawnFailed) {
            return;
        }
        const message = `[Video] ffmpeg exited with code: ${code} and signal: ${signal}`;
        if (code == null || code === 255) {
            logger.debug(`${message} (Video stream stopped!)`);
            if (!started) {
                answer(new Error(`${message} before the stream started`));
            }
            return;
        }
        const tail = stderrTail.toString();
        logger.error(`${message} (error)${tail ? `\nlast ffmpeg output:\n${tail}` : ""}`);
        if (!started) {
            answer(new Error(`${message}${tail ? `\n${tail}` : ""}`));
        } else {
            forceStop();
        }
    });
}
