import type { PrepareStreamRequest, PrepareStreamResponse, SRTPCryptoSuites } from "@homebridge/hap-nodejs";
import { CameraController } from "@homebridge/hap-nodejs";

/** What a prepared stream session remembers until it is started. */
export type SessionInfo = {
    address: string; // address of the HAP controller

    videoPort: number; // port of the controller
    localVideoPort: number;
    videoCryptoSuite: SRTPCryptoSuites; // should be saved if multiple suites are supported
    videoSRTP: Buffer; // key and salt concatenated
    videoSSRC: number; // rtp synchronisation source

    audioPort: number;
    audioCryptoSuite: SRTPCryptoSuites;
    audioSRTP: Buffer;
    audioSSRC: number;
};

type MediaRequest = PrepareStreamRequest["video"];

/** Answers HomeKit for video or sound, with a new stream id. */
function prepareMedia(media: MediaRequest): { port: number; ssrc: number; srtp_key: Buffer; srtp_salt: Buffer } {
    return {
        port: media.port,
        ssrc: CameraController.generateSynchronisationSource(),
        srtp_key: media.srtp_key,
        srtp_salt: media.srtp_salt,
    };
}

/** Agrees with HomeKit on ports and keys before a stream starts, and returns what the start needs later. */
export function prepareSession(request: PrepareStreamRequest): {
    sessionInfo: Partial<SessionInfo>;
    response: PrepareStreamResponse;
} {
    const sessionInfo: Partial<SessionInfo> = { address: request.targetAddress };
    const response: Partial<PrepareStreamResponse> = {};

    const videoInfo = request.video;
    if (videoInfo) {
        const video = prepareMedia(videoInfo);
        response.video = video;
        sessionInfo.videoPort = video.port;
        sessionInfo.videoSRTP = Buffer.concat([video.srtp_key, video.srtp_salt]);
        sessionInfo.videoSSRC = video.ssrc;
        // could be used to support multiple crypto suite (or support no suite for debugging)
        sessionInfo.videoCryptoSuite = videoInfo.srtpCryptoSuite;
    }

    const audioInfo = request.audio;
    if (audioInfo) {
        const audio = prepareMedia(audioInfo);
        response.audio = audio;
        sessionInfo.audioPort = audio.port;
        sessionInfo.audioSRTP = Buffer.concat([audio.srtp_key, audio.srtp_salt]);
        sessionInfo.audioSSRC = audio.ssrc;
        sessionInfo.audioCryptoSuite = audioInfo.srtpCryptoSuite;
    }
    return { sessionInfo, response: response as PrepareStreamResponse };
}
