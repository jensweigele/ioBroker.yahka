import type React from "react";
import { memo, useEffect, useState } from "react";
import { Accordion, AccordionDetails, AccordionSummary } from "@mui/material";
import type { ISubTypeRule } from "@yahka/shared-config";
import { addCustomCharacteristic, effectiveServiceType } from "../../lib/hap";
import { setField } from "../../lib/tree";
import { ExpandMoreIcon } from "../icons";
import { useOpenedOnce } from "../useOpenedOnce";
import { useShowRequest } from "../show";
import { AddCharacteristic } from "./AddCharacteristic";
import { CharacteristicList } from "./CharacteristicList";
import { ServiceSettings } from "./ServiceSettings";
import { ServiceSummary } from "./ServiceSummary";
import { useCharacteristicHandlers } from "./useCharacteristicHandlers";
import { summarySx } from "./summarySx";

type Node = Record<string, any>;

/** How a panel changes its service. */
export interface IServiceHandlers {
    /** `updater` returns the new service, or undefined to write nothing */
    update: (key: string, updater: (service: Node) => Node | undefined) => void;
    remove: (key: string) => void;
}

export interface ServicePanelProps {
    serviceKey: string;
    service: Node;

    /** the other services with a name, as JSON `[{ name, type }]` (for "Link to") */
    links: string;

    /** what the subtype rule of the validator says about this service (only while the owner is enabled) */
    subtypeRequired: boolean;
    subtypeReason: ISubTypeRule["reason"];
    index: number;
    handlers: IServiceHandlers;
}

function ServicePanelCard(props: ServicePanelProps): React.JSX.Element {
    const { serviceKey, service, links, index, handlers } = props;
    const { subtypeRequired, subtypeReason } = props;
    const [expanded, setExpanded] = useState<Set<string>>(() => new Set());
    const [panelOpen, setPanelOpen] = useState(() => !effectiveServiceType(service.type));
    const drawn = useOpenedOnce(panelOpen);
    // "Show" of a validation issue opens this service and the characteristic row that holds the field
    const showRequest = useShowRequest();
    useEffect(() => {
        const target = showRequest?.target;
        if (target?.service !== index) {
            return;
        }
        setPanelOpen(true);
        const characteristic = target.characteristic;
        if (characteristic !== undefined) {
            setExpanded(previous => new Set(previous).add(characteristic));
        }
    }, [showRequest, index]);

    const storedType = typeof service.type === "string" ? service.type : "";
    // a legacy type name (BatteryService) is shown as the type the runtime serves (Battery); it is not rewritten
    const shownType = effectiveServiceType(storedType);

    const enabled = service.enabled ?? true;
    const name = typeof service.name === "string" ? service.name : "";

    const change = (updater: (current: Node) => Node | undefined): void => handlers.update(serviceKey, updater);
    const set = (field: string, value: unknown): void => change(current => setField(current, field, value));

    const rowHandlers = useCharacteristicHandlers(serviceKey, handlers, setExpanded);

    return (
        <Accordion
            variant="outlined"
            disableGutters
            expanded={panelOpen}
            onChange={(_, next) => setPanelOpen(next)}
            sx={{ mb: 2 }}
            data-testid="yahka-service"
        >
            <AccordionSummary
                component="div"
                expandIcon={<ExpandMoreIcon />}
                sx={summarySx}
            >
                <ServiceSummary
                    name={name}
                    type={shownType}
                    enabled={enabled}
                    onDelete={() => handlers.remove(serviceKey)}
                />
            </AccordionSummary>
            <AccordionDetails>
                {drawn ? (
                    <>
                        <ServiceSettings
                            service={service}
                            links={links}
                            index={index}
                            subtypeRequired={subtypeRequired}
                            subtypeReason={subtypeReason}
                            onSet={set}
                        />

                        <CharacteristicList
                            service={service}
                            serviceIndex={index}
                            expanded={expanded}
                            handlers={rowHandlers}
                        />
                        <AddCharacteristic
                            onAdd={id => {
                                rowHandlers.expand(id, true);
                                change(current => addCustomCharacteristic(current, id));
                            }}
                        />
                    </>
                ) : null}
            </AccordionDetails>
        </Accordion>
    );
}

export const ServicePanel = memo(ServicePanelCard);
