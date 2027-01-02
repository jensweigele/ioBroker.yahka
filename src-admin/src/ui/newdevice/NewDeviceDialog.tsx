// The "New device" modal: creates exactly ONE device (or camera), either empty or detected from one
// picked ioBroker state, channel or device. One `onCreate` with the full new list; nothing else is touched.
// Devices: `createEmptyDevice` / `applyProposals` (append-only, unique name, random `hapUuidSeed`).
// Cameras: only "Empty" (the camera editor needs a stream source anyway).
import type React from "react";
import { useEffect, useMemo, useRef, useState } from "react";
import { Alert, Dialog, DialogContent, DialogTitle, Stack, Typography } from "@mui/material";
import { formatFolderPath, isValidFolderName } from "@yahka/shared-config";
import { isComplete, isNameTaken, uniqueDeviceName, type IProposal } from "@yahka/autoconfig";
import { t } from "../../i18n";
import { detectFromPick, preselect, type IDetectSocket, type IDetection } from "../../lib/detect";
import { serviceLabel } from "../../lib/hapLabels";
import { DialogButtons } from "../DialogButtons";
import { ObjectIdField } from "../ObjectIdField";
import { useUi } from "../UiContext";
import { newCamera, newDevice } from "./createItem";
import { DetectionResult } from "./DetectionResult";
import { parsePathKey, pathKey } from "./FolderSelect";
import { defaultDeviceName, folderChoices, foldersOf } from "./newDeviceValues";
import { FolderFields, NameField, SourceField, type NewDeviceSource } from "./NewDeviceFields";

type Node = Record<string, any>;

export interface NewDeviceDialogProps {
    kind: "device" | "camera";

    /** the full native (admin's data) */
    data: Record<string, any>;

    /** the current list (devices or cameras) */
    items: Node[];

    /** where the new item should land (the selected folder), [] = top level */
    folder: string[];

    /** a blank camera (the camera path only) */
    makeNewCamera: () => Node;
    onCancel: () => void;

    /** the complete next list and the created item (the same object as in the list) */
    onCreate: (items: Node[], created: Node) => void;
}

const DEBOUNCE_MS = 300;

interface IDetectionState {
    detecting: boolean;
    detection: IDetection | undefined;
    proposals: IProposal[];
    setProposals: React.Dispatch<React.SetStateAction<IProposal[]>>;
    selected: number;
    setSelected: (index: number) => void;
}

/** Runs the detection when the user has picked an object. */
function useDetection(picked: string | undefined, socket: unknown): IDetectionState {
    const [detecting, setDetecting] = useState(false);
    const [detection, setDetection] = useState<IDetection | undefined>(undefined);
    const [proposals, setProposals] = useState<IProposal[]>([]);
    const [selected, setSelected] = useState(0);
    const run = useRef(0);

    // a late answer of an older pick is dropped
    useEffect(() => {
        if (!picked || !socket) {
            run.current += 1;
            setDetecting(false);
            setDetection(undefined);
            setProposals([]);
            return undefined;
        }
        const id = ++run.current;
        setDetecting(true);
        setDetection(undefined);
        const timer = setTimeout(() => {
            void detectFromPick(socket as IDetectSocket, picked).then(result => {
                if (run.current !== id) {
                    return;
                }
                setDetection(result);
                setProposals(result.proposals);
                setSelected(preselect(result.proposals, picked));
                setDetecting(false);
            });
        }, DEBOUNCE_MS);
        return () => clearTimeout(timer);
    }, [picked, socket]);

    return { detecting, detection, proposals, setProposals, selected, setSelected };
}

export function NewDeviceDialog(props: NewDeviceDialogProps): React.JSX.Element {
    const { kind, data, items } = props;
    const { socket } = useUi();
    const isCamera = kind === "camera";
    const [source, setSource] = useState<NewDeviceSource>("empty");
    const [typedName, setTypedName] = useState<string | undefined>(undefined);
    const [folderKey, setFolderKey] = useState(pathKey(props.folder));
    const [sub, setSub] = useState("");
    const [picked, setPicked] = useState<string | undefined>(undefined);
    const { detecting, detection, proposals, setProposals, selected, setSelected } = useDetection(
        source === "detect" ? picked : undefined,
        socket,
    );

    const folders = useMemo(() => foldersOf(items), [items]);
    const choices = useMemo(() => folderChoices(folders, folderKey), [folders, folderKey]);
    const folderPath = parsePathKey(folderKey);
    const subValid = sub.trim() === "" || isValidFolderName(sub);
    const room = formatFolderPath(sub.trim() === "" ? folderPath : [...folderPath, sub.trim()]);

    const proposal: IProposal | undefined = proposals[selected];
    const showProposal = proposal && proposal.services.length > 0 ? proposal : undefined;

    // names the user did not type follow the detection
    const fromDetect = source === "detect";
    const name =
        typedName ??
        defaultDeviceName(isCamera, fromDetect ? detection : undefined, fromDetect ? showProposal : undefined);
    const trimmed = name.trim();

    const ident = typeof data?.bridge?.ident === "string" ? data.bridge.ident : "";
    const identMissing = !isCamera && ident === "";
    const nativeForNames = isCamera ? ({ bridge: { devices: items } } as never) : (data as never);
    const taken = trimmed !== "" && isNameTaken(nativeForNames, trimmed, room);
    const finalName = taken ? uniqueDeviceName(nativeForNames, trimmed, room) : trimmed;

    const detectDone = fromDetect && !!detection && !detecting;
    const liveStatus =
        fromDetect && detecting
            ? t("yahka.newdevice.detecting")
            : detectDone && showProposal
              ? `${t("yahka.newdevice.detectedAs")} ${[...new Set(showProposal.services.map(sv => serviceLabel(sv.type)))].join(", ")}, ${t(`yahka.newdevice.status.${showProposal.status}`)}`
              : "";
    const detectedReady = detectDone && !!showProposal && isComplete(showProposal);
    const fallbackReady = detectDone && !detectedReady;
    const common = trimmed !== "" && subValid && !identMissing;
    const canCreate = common && (source === "empty" || detectedReady);

    const create = (empty: boolean): void => {
        if (!common) {
            return;
        }
        const result = isCamera
            ? newCamera(items, props.makeNewCamera(), finalName, room)
            : newDevice(data, trimmed, room, empty ? undefined : showProposal, fromDetect ? detection : undefined);
        if (result) {
            props.onCreate(result.items, result.created);
        }
    };

    const onEnter = (event: React.KeyboardEvent): void => {
        if (event.key === "Enter" && canCreate) {
            event.preventDefault();
            create(false);
        }
    };

    const titleId = "yahka-newdevice-title";
    return (
        <Dialog
            open
            onClose={(_event, reason) => {
                if (reason !== "backdropClick") {
                    props.onCancel();
                }
            }}
            fullWidth
            maxWidth="md"
            scroll="paper"
            aria-labelledby={titleId}
            data-testid="yahka-newdevice"
        >
            <DialogTitle id={titleId}>{isCamera ? t("yahka.tree.newCamera") : t("yahka.tree.newDevice")}</DialogTitle>
            <DialogContent dividers>
                {/* always mounted, only its text changes: a status region that appears together with its text is often not announced */}
                <Typography
                    role="status"
                    data-testid="yahka-newdevice-live"
                    sx={{
                        position: "absolute",
                        width: "1px",
                        height: "1px",
                        overflow: "hidden",
                        clip: "rect(0 0 0 0)",
                        whiteSpace: "nowrap",
                    }}
                >
                    {liveStatus}
                </Typography>
                <Stack spacing={2}>
                    {identMissing ? (
                        <Alert
                            severity="error"
                            data-testid="yahka-newdevice-ident-missing"
                        >
                            {t("yahka.newdevice.identMissing")}
                        </Alert>
                    ) : null}
                    <NameField
                        value={name}
                        onChange={setTypedName}
                        onKeyDown={onEnter}
                        taken={taken}
                        finalName={finalName}
                    />
                    <FolderFields
                        folderKey={folderKey}
                        choices={choices}
                        onFolder={setFolderKey}
                        sub={sub}
                        onSub={setSub}
                        subValid={subValid}
                        onKeyDown={onEnter}
                    />
                    {!isCamera ? (
                        <SourceField
                            value={source}
                            onChange={setSource}
                            canDetect={!!socket}
                        />
                    ) : null}
                    {source === "detect" ? (
                        <Stack spacing={1.5}>
                            <ObjectIdField
                                label={t("yahka.newdevice.pick")}
                                value={picked}
                                onChange={setPicked}
                                types={["device", "channel", "state"]}
                            />
                            <DetectionResult
                                detecting={detecting}
                                detection={detectDone ? detection : undefined}
                                proposals={proposals}
                                selected={selected}
                                onSelect={setSelected}
                                shown={showProposal}
                                onChangeProposal={next =>
                                    setProposals(list => list.map((p, i) => (i === selected ? next : p)))
                                }
                                offerEmpty={fallbackReady}
                                canCreateEmpty={common}
                                onCreateEmpty={() => create(true)}
                            />
                        </Stack>
                    ) : null}
                </Stack>
            </DialogContent>
            <DialogButtons
                label={t("yahka.tree.create")}
                disabled={!canCreate}
                onConfirm={() => create(false)}
                onCancel={props.onCancel}
                testId="yahka-newdevice-create"
            />
        </Dialog>
    );
}
