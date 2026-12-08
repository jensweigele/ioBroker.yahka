import React from "react";
import { Box, Button } from "@mui/material";
import AddIcon from "@mui/icons-material/Add";
import { I18n } from "@iobroker/gui-components";
import type { IServiceConfig } from "../../types/config";
import { SectionTitle } from "../common/Fields";
import { ServicePanel } from "./ServicePanel";

export function ServicesEditor({ services, onChange }: {
    services: IServiceConfig[];
    onChange: (services: IServiceConfig[]) => void;
}): React.JSX.Element {
    const handleServiceChange = (index: number, service: IServiceConfig): void => {
        const next = services.slice();
        next[index] = service;
        onChange(next);
    };

    const handleServiceDelete = (index: number): void => {
        onChange(services.filter((_, entryIndex) => entryIndex !== index));
    };

    const addService = (): void => {
        onChange([
            ...services,
            {
                name: "",
                subType: "",
                type: "",
                characteristics: [],
            },
        ]);
    };

    return (
        <Box>
            <SectionTitle>{I18n.t("Services")}</SectionTitle>
            {services.map((service, index) => (
                <ServicePanel
                    key={index}
                    service={service}
                    services={services}
                    index={index}
                    onChange={next => handleServiceChange(index, next)}
                    onDelete={() => handleServiceDelete(index)}
                />
            ))}
            <Button
                variant="outlined"
                startIcon={<AddIcon />}
                onClick={addService}
                sx={{ mt: 1 }}
            >
                {I18n.t("Add Service")}
            </Button>
        </Box>
    );
}
