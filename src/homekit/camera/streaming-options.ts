import type { CameraStreamingOptions, Resolution } from "@homebridge/hap-nodejs";
import {
    AudioStreamingCodecType,
    AudioStreamingSamplerate,
    H264Level,
    H264Profile,
    SRTPCryptoSuites,
} from "@homebridge/hap-nodejs";
import type { Configuration } from "../../shared/config/types";

// offered in this order
const SIZES: ReadonlyArray<readonly [number, number]> = [
    [320, 240],
    [320, 180],
    [480, 360],
    [480, 270],
    [640, 480],
    [640, 360],
    [1280, 960],
    [1280, 720],
    [1920, 1080],
];

/** Picks the video sizes HomeKit may ask for, within the maximum the user set. */
export function videoResolutions({
    maxWidth,
    maxHeight,
    maxFPS,
}: Pick<Configuration.ICameraConfig, "maxWidth" | "maxHeight" | "maxFPS">): Resolution[] {
    const fps = maxFPS > 30 ? 30 : maxFPS;
    const resolutions: Resolution[] = [];
    for (const [width, height] of SIZES) {
        if (maxWidth >= width && maxHeight >= height) {
            resolutions.push([width, height, fps]);
            if (width === 320 && fps > 15) {
                resolutions.push([width, height, 15]);
            }
        }
    }
    return resolutions;
}

/** Tells HomeKit what the camera can do: resolutions, codecs and encryption. */
export function createStreamingOptions(config: Configuration.ICameraConfig): CameraStreamingOptions {
    return {
        proxy: false, // Requires RTP/RTCP MUX Proxy
        disable_audio_proxy: false, // If proxy = true, you can opt out audio proxy via this
        srtp: true, // Supports SRTP AES_CM_128_HMAC_SHA1_80 encryption
        supportedCryptoSuites: [SRTPCryptoSuites.AES_CM_128_HMAC_SHA1_80],
        video: {
            resolutions: videoResolutions(config),
            codec: {
                profiles: [H264Profile.BASELINE, H264Profile.MAIN, H264Profile.HIGH],
                levels: [H264Level.LEVEL3_1, H264Level.LEVEL3_2, H264Level.LEVEL4_0],
            },
        },
        audio: {
            comfort_noise: false,
            codecs: [
                {
                    type: AudioStreamingCodecType.AAC_ELD,
                    samplerate: AudioStreamingSamplerate.KHZ_16,
                },
            ],
        },
    };
}
