/**
 * How many viewers a camera can have at the same time when the user sets nothing. HAP asks for at least two, but one
 * works as well.
 */
export const DEFAULT_CAMERA_STREAMS = 2;
export const MIN_CAMERA_STREAMS = 1;

/** Upper limit, because every viewer needs an own ffmpeg process. */
export const MAX_CAMERA_STREAMS = 10;

/** Turns the setting into a number of streams HomeKit accepts. */
export function cameraStreams(value: unknown): number {
    if (typeof value !== "number" || !Number.isFinite(value)) {
        return DEFAULT_CAMERA_STREAMS;
    }
    return Math.min(MAX_CAMERA_STREAMS, Math.max(MIN_CAMERA_STREAMS, Math.round(value)));
}
