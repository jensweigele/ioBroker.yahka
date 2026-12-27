// What the detection found for the picked object: its progress, why nothing fits, the choice between several
// proposals, the preview of the chosen one and the way to an empty device instead.
import type React from "react";
import {
    Alert,
    Box,
    Button,
    CircularProgress,
    FormControl,
    FormControlLabel,
    FormLabel,
    Radio,
    RadioGroup,
    Stack,
    Typography,
} from "@mui/material";
import type { IProposal } from "@yahka/autoconfig";
import { t } from "../../i18n";
import type { IDetection } from "../../lib/detect";
import { serviceLabel } from "../../lib/hapLabels";
import { nothingReason, problemText } from "./detectionTexts";
import { ProposalPreview } from "./ProposalPreview";

function ProposalChoice(props: {
    proposals: IProposal[];
    selected: number;
    onSelect: (index: number) => void;
}): React.JSX.Element {
    return (
        <FormControl>
            <FormLabel id="yahka-newdevice-found-label">{t("yahka.newdevice.found")}</FormLabel>
            <RadioGroup
                aria-labelledby="yahka-newdevice-found-label"
                value={String(props.selected)}
                onChange={event => props.onSelect(Number(event.target.value))}
            >
                {props.proposals.map((p, index) =>
                    p.services.length === 0 ? null : (
                        <FormControlLabel
                            key={p.key}
                            value={String(index)}
                            control={<Radio size="small" />}
                            label={`${p.name}: ${[...new Set(p.services.map(s => serviceLabel(s.type)))].join(
                                ", ",
                            )} (${t(`yahka.newdevice.status.${p.status}`)}${
                                p.defaultChecked ? "" : `, ${t("yahka.newdevice.optional")}`
                            })`}
                        />
                    ),
                )}
            </RadioGroup>
        </FormControl>
    );
}

export interface DetectionResultProps {
    detecting: boolean;

    /** set once the detection of the picked object is done */
    detection: IDetection | undefined;
    proposals: IProposal[];
    selected: number;
    onSelect: (index: number) => void;

    /** the chosen proposal, when it has services */
    shown: IProposal | undefined;
    onChangeProposal: (next: IProposal) => void;

    /** offered when the detection gives nothing complete */
    offerEmpty: boolean;
    canCreateEmpty: boolean;
    onCreateEmpty: () => void;
}

function Findings(props: DetectionResultProps & { detection: IDetection }): React.JSX.Element {
    const { detection, proposals, shown, offerEmpty } = props;
    const usable = proposals.filter(p => p.services.length > 0);
    return (
        <Stack spacing={1.5}>
            {detection.problem ? <Alert severity="error">{problemText(detection.problem)}</Alert> : null}
            {!detection.problem && usable.length === 0 ? (
                <Alert
                    severity="info"
                    data-testid="yahka-newdevice-nothing"
                >
                    {t("yahka.newdevice.nothing")} {nothingReason(proposals, detection)}
                </Alert>
            ) : null}
            {usable.length > 1 ? (
                <ProposalChoice
                    proposals={proposals}
                    selected={props.selected}
                    onSelect={props.onSelect}
                />
            ) : null}
            {shown ? (
                <ProposalPreview
                    proposal={shown}
                    onChange={props.onChangeProposal}
                />
            ) : null}
            {detection.unsupportedTypes.length > 0 && usable.length > 0 ? (
                <Alert
                    severity="info"
                    data-testid="yahka-newdevice-unsupported"
                >
                    {t("yahka.newdevice.unsupported", {
                        types: detection.unsupportedTypes.join(", "),
                    })}
                </Alert>
            ) : null}
            {offerEmpty ? (
                <Box>
                    <Button
                        variant="outlined"
                        disabled={!props.canCreateEmpty}
                        onClick={props.onCreateEmpty}
                        data-testid="yahka-newdevice-create-empty"
                    >
                        {t("yahka.newdevice.createEmpty")}
                    </Button>
                </Box>
            ) : null}
        </Stack>
    );
}

export function DetectionResult(props: DetectionResultProps): React.JSX.Element {
    const { detecting, detection } = props;
    return (
        <Box data-testid="yahka-newdevice-result">
            {detecting ? (
                <Stack
                    direction="row"
                    spacing={1}
                    sx={{ alignItems: "center" }}
                    aria-hidden
                >
                    <CircularProgress size={18} />
                    <Typography variant="body2">{t("yahka.newdevice.detecting")}</Typography>
                </Stack>
            ) : null}
            {detection ? (
                <Findings
                    {...props}
                    detection={detection}
                />
            ) : null}
        </Box>
    );
}
