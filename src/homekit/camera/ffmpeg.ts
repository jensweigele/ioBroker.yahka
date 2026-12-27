import type { ChildProcess } from "node:child_process";
import type { ILogger } from "../../lib/interfaces";

export type SpawnError = Error & { code?: string };

export const FFMPEG_COMMAND = "ffmpeg";
const FFMPEG_STDERR_LINES = 20;
const STDERR_PARTIAL_MAX = 4096;

/** Hides passwords in camera addresses before they are logged, because users post their logs. */
export function hidePasswords(text: string): string {
    return text
        .replace(/(\w:\/\/)[^\s/]*@/g, "$1***@")
        .replace(/([?&](?:password|passwd|pass|pwd|token)=)[^&\s'"]*/gi, "$1***");
}

/** Remembers the last lines ffmpeg printed, so that the log can show why it failed. */
export class StderrTail {
    private lines: string[] = [];
    private partial = "";
    private readonly max = FFMPEG_STDERR_LINES;

    /** Adds a chunk and returns the lines it completed, without passwords. */
    push(chunk: Buffer | string): string[] {
        const parts = (this.partial + chunk.toString()).split(/\r?\n|\r/);
        this.partial = (parts.pop() ?? "").slice(-STDERR_PARTIAL_MAX);
        const complete = parts.filter(l => l.trim() !== "").map(hidePasswords);
        this.lines.push(...complete);
        if (this.lines.length > this.max) {
            this.lines.splice(0, this.lines.length - this.max);
        }
        return complete;
    }
    toString(): string {
        const all = this.partial.trim() !== "" ? [...this.lines, this.partial] : this.lines;
        return hidePasswords(all.slice(-this.max).join("\n"));
    }
}

/** Tells the user why ffmpeg did not start, and what to do when it is not installed. */
export function spawnErrorMessage(error: SpawnError): string {
    if (error.code === "ENOENT") {
        return `ffmpeg binary '${FFMPEG_COMMAND}' not found (ENOENT): install ffmpeg and make sure it is in the PATH of the adapter`;
    }
    return `could not start ffmpeg binary '${FFMPEG_COMMAND}': ${error.message}`;
}

/** Puts the real values into the user's ffmpeg command, for example the camera address for `${source}`. */
export function fillPlaceholders(template: string[], params: object): string[] {
    return template.map(s =>
        s.replace(/\$\{(.*?)}/g, (_, word: string) => String((params as Record<string, unknown>)[word])),
    );
}

/** Makes sure no ffmpeg process is left behind: asks it to stop, and kills it after `graceMs`. */
export function terminateProcess(child: ChildProcess, graceMs: number, logger: ILogger): Promise<void> {
    return new Promise<void>(resolve => {
        if (child.exitCode !== null || child.signalCode !== null) {
            resolve();
            return;
        }
        // plain (unref'ed) timer: js-controller may stop honouring adapter timers while the adapter is stopping
        // eslint-disable-next-line prefer-const -- the exit handler above the assignment already refers to it
        let timer: ReturnType<typeof setTimeout> | undefined;
        child.once("exit", () => {
            clearTimeout(timer);
            resolve();
        });
        try {
            child.kill("SIGTERM");
        } catch (e) {
            logger.warn(`could not send SIGTERM to ffmpeg: ${String(e)}`);
        }
        timer = setTimeout(() => {
            try {
                child.kill("SIGKILL");
            } catch (e) {
                logger.warn(`could not send SIGKILL to ffmpeg: ${String(e)}`);
            }
        }, graceMs);
        timer.unref();
    });
}
