import type React from "react";
import { useEffect, useRef } from "react";
import { Alert, AlertTitle, Button, Stack, Typography } from "@mui/material";
import { CURRENT_CONFIG_VERSION, type INativeConfig } from "@yahka/shared-config";
import { backupFileName, computeMigrationPatch, evaluateGate, serializeBackup } from "../gate/gate-logic";
import { t } from "../i18n";
import { alertSx } from "../ui/contrast";
import { allIssues, errorSummary } from "../lib/validation";
import type { CustomItemProps } from "../types";

export interface MigrationGateProps extends CustomItemProps {
    /** test seam: the browser download of the backup */
    download?: (fileName: string, content: string) => void;
}

function browserDownload(fileName: string, content: string): void {
    const url = URL.createObjectURL(new Blob([content], { type: "application/json" }));
    const a = document.createElement("a");
    a.href = url;
    a.download = fileName;
    document.body.appendChild(a);
    a.click();
    a.remove();
    URL.revokeObjectURL(url);
}

/**
 * Watches over the whole config on every tab: offers to migrate an old one with a backup, prepares a fresh install, and
 * blocks saving while there are errors.
 */
export default function MigrationGate(props: MigrationGateProps): React.JSX.Element | null {
    const { onChange, instance } = props;
    const data = (props.data !== null && typeof props.data === "object" ? props.data : {}) as INativeConfig;
    const download = props.download ?? browserDownload;
    // after "Migrate now" the written configVersion arrives in `data` and the banner disappears by itself
    // The page is shown only after native has loaded, so an empty `data` here means a real fresh install. Do not
    // guard on `bridge` being an object: a bridge-less fresh native would never be migrated.
    const state = evaluateGate(data);
    const freshDone = useRef(false);
    // only a config that was already fresh on the first render is migrated silently: a config that was "ready" (or
    // that turns "fresh" because its data was replaced) must never be auto-migrated
    const freshAtMount = useRef(state.kind === "fresh");
    const lastError = useRef<string | undefined | null>(null);
    // an outdated config must not be saved either: an imported one would be stored as the current version
    const errorText =
        state.kind === "ready"
            ? errorSummary(allIssues(data, props.originalData as INativeConfig | undefined))
            : state.kind === "outdated"
              ? t("yahka_gate_outdated_title")
              : undefined;
    useEffect(() => {
        if (lastError.current !== errorText) {
            lastError.current = errorText;
            props.onError?.(props.attr, errorText);
        }
    }, [errorText, props]);

    // fresh install: migrate silently in memory (the backend fills the username on its first run)
    useEffect(() => {
        if (state.kind === "fresh" && freshAtMount.current && !freshDone.current) {
            freshDone.current = true;
            const patch = computeMigrationPatch(data, true);
            onChange({ ...data, ...patch });
        }
    }, [state.kind, data, onChange]);

    if (state.kind === "future") {
        return (
            <Alert
                severity="warning"
                sx={{ width: "100%", boxSizing: "border-box", ...alertSx("warning") }}
            >
                <AlertTitle>{t("yahka_gate_future_title")}</AlertTitle>
                {t("yahka_gate_future_text", state.version, CURRENT_CONFIG_VERSION)}
            </Alert>
        );
    }
    if (state.kind === "outdated") {
        const from = state.from;
        const migrateNow = (): void => {
            download(backupFileName(instance, from), serializeBackup(data));
            const patch = computeMigrationPatch(data, false);
            onChange({ ...data, ...patch });
        };
        return (
            <Alert
                severity="warning"
                sx={{ width: "100%", boxSizing: "border-box", ...alertSx("warning") }}
            >
                <AlertTitle>{t("yahka_gate_outdated_title")}</AlertTitle>
                <Stack spacing={1}>
                    <Typography variant="body2">
                        {t("yahka_gate_outdated_text", from, CURRENT_CONFIG_VERSION)}
                    </Typography>
                    <Typography variant="body2">{t("yahka_gate_option_restart")}</Typography>
                    <Typography variant="body2">{t("yahka_gate_option_now")}</Typography>
                    <div>
                        <Button
                            variant="contained"
                            size="small"
                            onClick={migrateNow}
                        >
                            {t("yahka_gate_migrate_now")}
                        </Button>
                    </div>
                </Stack>
            </Alert>
        );
    }
    return null;
}
