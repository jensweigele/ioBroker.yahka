import type React from "react";
import { useLayoutEffect, useRef, useState } from "react";
import { Box, Button } from "@mui/material";
import { subTypeRules } from "@yahka/shared-config";
import { t } from "../../i18n";
import { KeyRegistry } from "../../lib/keys";
import { effectiveServiceType } from "../../lib/hap";
import { addItem, indexOfKey, removeByKey, updateByKey } from "../../lib/tree";
import { AddIcon } from "../icons";
import { SectionTitle } from "../Fields";
import { ServicePanel, type IServiceHandlers } from "./ServicePanel";

type Node = Record<string, any>;

/** Lets the user add, change and remove the services of a device or camera. */
export function ServicesEditor(props: {
    services: Node[];

    /** the device or camera is enabled (the strict subtype rule only applies to enabled owners) */
    ownerEnabled: boolean;
    onChange: (services: Node[]) => void;
}): React.JSX.Element {
    const { services, onChange } = props;
    const registry = useRef(new KeyRegistry("s")).current;
    const keys = registry.sync(services);
    // The panels are memoised: they get one set of handlers for good, which find the service by its key in the list as
    // it is at that moment
    const latest = useRef({ services, onChange });
    useLayoutEffect(() => {
        latest.current = { services, onChange };
    });
    const [handlers] = useState<IServiceHandlers & { add: (service: Node) => void }>(() => {
        const write = (next: Node[]): void => {
            // a second write before the next render starts from this one
            latest.current = { ...latest.current, services: next };
            latest.current.onChange(next);
        };
        return {
            update: (key, updater) => {
                const list = latest.current.services;
                const index = indexOfKey(registry, list, key);
                const next = index < 0 ? undefined : updater(list[index]);
                if (next !== undefined) {
                    write(updateByKey(registry, list, key, () => next));
                }
            },
            remove: key => write(removeByKey(registry, latest.current.services, key)),
            add: service => write(addItem(latest.current.services, service)),
        };
    });
    // the strict subtype rule of the validator (shared): required whenever the type is repeated
    const subTypes = props.ownerEnabled ? subTypeRules(services) : undefined;
    // what a panel offers as "Link to": name and type of the other services
    const targets = services.map(entry => ({
        name: typeof entry?.name === "string" ? entry.name : "",
        type: effectiveServiceType(entry?.type),
    }));

    return (
        <Box>
            <SectionTitle topSpacing>{t("Services")}</SectionTitle>
            {services.map((service, index) => {
                if (typeof service !== "object" || service === null) {
                    return null;
                }
                const rule = subTypes?.get(index);
                return (
                    <ServicePanel
                        key={keys[index]}
                        serviceKey={keys[index]}
                        service={service}
                        links={JSON.stringify(targets.filter((entry, i) => i !== index && entry.name !== ""))}
                        subtypeRequired={rule?.required === true}
                        subtypeReason={rule?.reason}
                        index={index}
                        handlers={handlers}
                    />
                );
            })}
            <Button
                variant="outlined"
                startIcon={<AddIcon />}
                onClick={() => handlers.add({ name: "", subType: "", type: "", characteristics: [] })}
                sx={{ mt: 1 }}
            >
                {t("Add Service")}
            </Button>
        </Box>
    );
}
