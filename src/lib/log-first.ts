import type { ILogger } from "./interfaces";

/** Keeps the log readable: only the first problem is logged at `level`, repeated ones at debug level. */
export function logFirst(
    logger: ILogger,
    level: "info" | "warn" | "error",
    hint = " (further occurrences are logged at debug level)",
): (text: string) => void {
    let logged = false;
    return text => {
        if (logged) {
            logger.debug(text);
            return;
        }
        logged = true;
        logger[level](`${text}${hint}`);
    };
}
