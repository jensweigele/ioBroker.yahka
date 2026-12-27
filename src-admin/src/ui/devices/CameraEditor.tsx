import type React from "react";
import { useEffect, useState } from "react";
import { Box, Collapse } from "@mui/material";
import { t } from "../../i18n";
import type { FfmpegKey } from "../../lib/defaults";
import { setFields } from "../../lib/tree";
import { SectionTitle } from "../Fields";
import { useShowRequest } from "../show";
import { ServicesEditor } from "../services/ServicesEditor";
import { CameraIdentity } from "./CameraIdentity";
import { FfmpegEditor } from "./FfmpegEditor";
import { StreamProperties } from "./StreamProperties";

type Node = Record<string, any>;

export const FFMPEG_FIELDS: Array<[FfmpegKey, string]> = [
    ["snapshot", "FFMPEG Command Line - Snapshot"],
    ["stream", "FFMPEG Command Line - Stream"],
    ["streamAudio", "FFMPEG Command Line - Stream Audio"],
];

export interface CameraEditorProps {
    camera: Node;
    cameraKey: string;
    onChange: (next: Node) => void;
    otherNames: readonly string[];
    editable: boolean;
    onReport: (id: string, error?: string) => void;

    /** the bridge puts folder names in front of device names (not of cameras) */
    folderNames?: boolean;
}

export function CameraEditor(props: CameraEditorProps): React.JSX.Element {
    const { camera, cameraKey, onChange, otherNames, editable, onReport } = props;
    const [advancedOpen, setAdvancedOpen] = useState(false);
    // "Show" of a field in the collapsed Advanced Settings opens the section first
    const showRequest = useShowRequest();
    useEffect(() => {
        if (showRequest?.target.field?.startsWith("ffmpegCommandLine")) {
            setAdvancedOpen(true);
        }
    }, [showRequest]);
    const patch = (p: Record<string, unknown>): void => onChange(setFields(camera, p));
    const ffmpeg =
        camera.ffmpegCommandLine && typeof camera.ffmpegCommandLine === "object" ? camera.ffmpegCommandLine : {};

    return (
        <Box>
            <CameraIdentity
                camera={camera}
                cameraKey={cameraKey}
                onPatch={patch}
                otherNames={otherNames}
                editable={editable}
                folderNames={props.folderNames}
            />
            <StreamProperties
                camera={camera}
                onPatch={patch}
                editable={editable}
            />

            <SectionTitle
                topSpacing
                open={advancedOpen}
                onToggle={() => setAdvancedOpen(open => !open)}
            >
                {t("Advanced Settings")}
            </SectionTitle>
            {/* kept mounted while collapsed, so an invalid command line keeps reporting its error */}
            <Collapse in={advancedOpen}>
                {FFMPEG_FIELDS.map(([field, label]) => (
                    <FfmpegEditor
                        key={`${cameraKey}:${field}`}
                        id={`${cameraKey}:${field}`}
                        label={t(label)}
                        value={ffmpeg[field]}
                        disabled={!editable}
                        onReport={onReport}
                        onChange={value => patch({ ffmpegCommandLine: { ...ffmpeg, [field]: value } })}
                    />
                ))}
            </Collapse>

            <Box>
                <ServicesEditor
                    services={Array.isArray(camera.services) ? camera.services : []}
                    ownerEnabled={Boolean(camera.enabled)}
                    onChange={services => patch({ services })}
                />
            </Box>
        </Box>
    );
}
