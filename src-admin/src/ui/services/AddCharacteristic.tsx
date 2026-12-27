// The picker below the characteristics that adds a custom one.
import type React from "react";
import { useState } from "react";
import { Box, Button } from "@mui/material";
import { t } from "../../i18n";
import { hapMeta } from "../../lib/hap";
import { AddIcon } from "../icons";
import { CustomCharacteristicSelect } from "./CustomCharacteristicSelect";

const CUSTOM_CHARACTERISTIC_IDS = Object.keys(hapMeta.characteristics);

export function AddCharacteristic(props: { onAdd: (id: string) => void }): React.JSX.Element {
    const [newCustom, setNewCustom] = useState("");
    return (
        <Box
            sx={{
                mt: 2,
                display: "flex",
                flexDirection: { xs: "column", sm: "row" },
                alignItems: { xs: "stretch", sm: "center" },
                gap: 1,
            }}
        >
            <CustomCharacteristicSelect
                label={t("Custom Characteristic")}
                ids={CUSTOM_CHARACTERISTIC_IDS}
                value={newCustom}
                onChange={setNewCustom}
            />
            <Button
                variant="outlined"
                startIcon={<AddIcon />}
                disabled={!newCustom}
                sx={{ whiteSpace: "nowrap" }}
                onClick={() => {
                    setNewCustom("");
                    props.onAdd(newCustom);
                }}
            >
                {t("Add")}
            </Button>
        </Box>
    );
}
