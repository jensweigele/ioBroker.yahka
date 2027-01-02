import type React from "react";
import { useEffect, useState } from "react";
import { Box, Button, FormHelperText, Stack, TextField } from "@mui/material";
import { t } from "../../i18n";
import { FFMPEG_TEMPLATES, type FfmpegKey, type FfmpegTemplateName } from "../../lib/defaults";
import { SubTitle } from "../Fields";
import { FieldTip, type FieldTipId } from "../help/FieldTip";
import { fieldAttr } from "../show";
import { CODE_TEXT } from "../params/codeText";

const FFMPEG_TIPS: Record<FfmpegKey, FieldTipId> = {
    snapshot: "ffmpegSnapshot",
    stream: "ffmpegStream",
    streamAudio: "ffmpegStreamAudio",
};

/** Edits one of the ffmpeg commands of a camera. Invalid input blocks saving. */
export function FfmpegEditor(props: {
    id: string;
    label: string;
    value: unknown;
    onChange: (value: string[]) => void;
    onReport: (id: string, error?: string) => void;
    disabled?: boolean;
}): React.JSX.Element {
    const { id, value, onChange, onReport } = props;
    const [text, setText] = useState<string>(() => JSON.stringify(Array.isArray(value) ? value : [], null, 2));
    const [error, setError] = useState<string | undefined>(undefined);

    useEffect(() => () => onReport(id), [id, onReport]);

    const apply = (next: string): void => {
        setText(next);
        try {
            const parsed: unknown = JSON.parse(next);
            if (!Array.isArray(parsed)) {
                throw new Error(t("Expected a JSON array"));
            }
            if (!parsed.every(x => typeof x === "string")) {
                throw new Error(t("Expected an array of strings"));
            }
            setError(undefined);
            onReport(id);
            onChange(parsed);
        } catch (e) {
            const message = e instanceof Error ? e.message : String(e);
            setError(message);
            onReport(id, `${props.label}: ${message}`);
        }
    };

    return (
        <Box sx={{ mb: 3 }}>
            <Box sx={{ display: "flex", alignItems: "center", gap: 0.5, mb: 1 }}>
                <Box sx={{ "& > h3": { mb: 0 } }}>
                    <SubTitle>{props.label}</SubTitle>
                </Box>
                <FieldTip
                    id={FFMPEG_TIPS[id.split(":").pop() as FfmpegKey]}
                    label={props.label}
                />
            </Box>
            <TextField
                variant="standard"
                value={text}
                onChange={event => apply(event.target.value)}
                disabled={props.disabled}
                multiline
                minRows={6}
                fullWidth
                error={error !== undefined}
                slotProps={{
                    input: { sx: { fontFamily: CODE_TEXT.fontFamily, fontSize: CODE_TEXT.fontSize } },
                    htmlInput: {
                        spellCheck: false,
                        "data-testid": `yahka-ffmpeg-${id}`,
                        ...fieldAttr(`ffmpegCommandLine.${id.split(":").pop()}`),
                    },
                }}
            />
            {error !== undefined ? <FormHelperText error>{error}</FormHelperText> : null}
            <Stack
                direction="row"
                spacing={1}
                sx={{ mt: 1 }}
            >
                {(Object.keys(FFMPEG_TEMPLATES) as FfmpegTemplateName[]).map(template => (
                    <Button
                        key={template}
                        variant="outlined"
                        size="small"
                        disabled={props.disabled}
                        onClick={() => {
                            const fieldKey = id.split(":").pop() as FfmpegKey;
                            apply(JSON.stringify(FFMPEG_TEMPLATES[template][fieldKey], null, 2));
                        }}
                    >
                        {template === "default" ? t("Reset to default") : t("Use webcam template")}
                    </Button>
                ))}
            </Stack>
        </Box>
    );
}
