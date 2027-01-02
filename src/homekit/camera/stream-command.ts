import type { StartStreamRequest } from "@homebridge/hap-nodejs";
import type { Configuration } from "../../shared/config/types";
import { fillPlaceholders } from "./ffmpeg";
import type { SessionInfo } from "./session";

/** Builds the ffmpeg command for a live stream, with sound when it is enabled and requested. */
export function streamArguments(
    config: Configuration.ICameraConfig,
    request: StartStreamRequest,
    sessionInfo: Partial<SessionInfo>,
): string[] {
    const video = fillPlaceholders(config.ffmpegCommandLine.stream, videoParams(config, request, sessionInfo));

    const audioInfo = request.audio;
    if (!config.enableAudio) {
        return video;
    }
    const audioParams = {
        source: config.source,
        bitrate: audioInfo.max_bit_rate,
        samplerate: audioInfo.sample_rate,
        channel: audioInfo.channel,
        payloadtype: audioInfo.pt,
        targetAddress: sessionInfo.address,
        targetAudioPort: sessionInfo.audioPort,
        targetAudioSsrc: sessionInfo.audioSSRC,
        audiokey: sessionInfo.audioSRTP?.toString("base64"),
    };
    return video.concat(fillPlaceholders(config.ffmpegCommandLine.streamAudio, audioParams));
}

// the frame rate is never raised above 30
function videoParams(
    config: Configuration.ICameraConfig,
    request: StartStreamRequest,
    sessionInfo: Partial<SessionInfo>,
): object {
    const { width, height, fps, max_bit_rate: bitrate, pt: payloadtype, mtu } = request.video;

    return {
        source: config.source,
        codec: config.codec ?? "libx264",
        fps: Math.min(fps, 30),
        width,
        height,
        bitrate,
        payloadtype,
        videokey: sessionInfo.videoSRTP?.toString("base64"),
        targetAddress: sessionInfo.address,
        targetVideoPort: sessionInfo.videoPort,
        targetVideoSsrc: sessionInfo.videoSSRC,
        mtu,
    };
}
