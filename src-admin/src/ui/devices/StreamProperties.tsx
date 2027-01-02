// The video (and audio) stream of a camera.
import type React from "react";
import { Box } from "@mui/material";
import { DEFAULT_CAMERA_STREAMS, MAX_CAMERA_STREAMS, MIN_CAMERA_STREAMS } from "@yahka/shared-config";
import { t } from "../../i18n";
import { FieldGrid, LabeledCheckbox, SectionTitle } from "../Fields";
import { TextInput } from "../TextInput";

type Node = Record<string, any>;

const LIMITS = [
    ["maxWidth", "yahka.fields.maxWidth"],
    ["maxHeight", "yahka.fields.maxHeight"],
    ["maxFPS", "yahka.fields.maxFPS"],
] as const;

const numberOrUndefined = (text: string): number | undefined => {
    if (text.trim() === "") {
        return undefined;
    }
    const n = Number(text);
    return Number.isFinite(n) ? n : undefined;
};

export function StreamProperties(props: {
    camera: Node;
    onPatch: (patch: Record<string, unknown>) => void;
    editable: boolean;
}): React.JSX.Element {
    const { camera, onPatch: patch, editable } = props;
    return (
        <>
            <SectionTitle topSpacing>{t("Stream Properties")}</SectionTitle>
            <FieldGrid>
                {(["source", "codec"] as const).map(field => (
                    <TextInput
                        key={field}
                        label={t(field === "source" ? "Source" : "Codec")}
                        value={camera[field]}
                        onChange={value => patch({ [field]: value })}
                        disabled={!editable}
                        tip={field}
                    />
                ))}
                <TextInput
                    label={t("Number of Streams")}
                    value={camera.numberOfStreams}
                    type="number"
                    placeholder={String(DEFAULT_CAMERA_STREAMS)}
                    inputProps={{ min: MIN_CAMERA_STREAMS, max: MAX_CAMERA_STREAMS }}
                    onChange={value => patch({ numberOfStreams: numberOrUndefined(value) })}
                    disabled={!editable}
                    tip="numberOfStreams"
                    testId="yahka-streams"
                />
                {LIMITS.map(([field, label]) => (
                    <TextInput
                        key={field}
                        label={t(label)}
                        value={camera[field]}
                        type="number"
                        onChange={value => patch({ [field]: numberOrUndefined(value) })}
                        disabled={!editable}
                        tip={field}
                    />
                ))}
            </FieldGrid>
            <Box sx={{ mt: 2 }}>
                <LabeledCheckbox
                    label={t("Enable Audio")}
                    tip="enableAudio"
                    checked={Boolean(camera.enableAudio)}
                    onChange={checked => patch({ enableAudio: checked })}
                    disabled={!editable}
                />
                <LabeledCheckbox
                    label={t("Verbose Logging")}
                    tip="verboseLogging"
                    checked={Boolean(camera.verboseLogging)}
                    onChange={checked => patch({ verboseLogging: checked })}
                    disabled={!editable}
                />
            </Box>
        </>
    );
}
