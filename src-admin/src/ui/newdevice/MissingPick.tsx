// The manual pick of a state for a required characteristic the detection did not find.
import type React from "react";
import { useState } from "react";
import { Box, Button, Stack } from "@mui/material";
import { t } from "../../i18n";
import { characteristicLabel } from "../../lib/hapLabels";
import { ObjectIdField } from "../ObjectIdField";

/** Lets the user pick a state the detection did not find. */
export function MissingPick(props: { characteristic: string; onPick: (stateId: string) => void }): React.JSX.Element {
    const [draft, setDraft] = useState<string | undefined>(undefined);
    const label = t("yahka.newdevice.pickFor", { characteristic: characteristicLabel(props.characteristic) });
    return (
        <Stack
            direction="row"
            spacing={1}
            sx={{ alignItems: "flex-start" }}
        >
            <Box sx={{ flex: 1 }}>
                <ObjectIdField
                    label={label}
                    value={draft}
                    onChange={setDraft}
                    types={["state"]}
                />
            </Box>
            <Button
                size="small"
                variant="outlined"
                sx={{ mt: 2 }}
                disabled={!draft}
                onClick={() => draft && props.onPick(draft)}
                data-testid={`yahka-newdevice-use-${props.characteristic}`}
            >
                {t("yahka.newdevice.usePick")}
            </Button>
        </Stack>
    );
}
