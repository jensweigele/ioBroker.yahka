// The writes of the characteristic rows of one service.
import type React from "react";
import { useState } from "react";
import { removeCharacteristic, updateCharacteristic } from "../../lib/hap";
import type { ICharacteristicHandlers } from "./CharacteristicRow";
import type { IServiceHandlers } from "./ServicePanel";

type Node = Record<string, any>;

/** Changes the characteristics of a service. The functions never change, so that unchanged rows are not drawn again. */
export function useCharacteristicHandlers(
    serviceKey: string,
    handlers: IServiceHandlers,
    setExpanded: React.Dispatch<React.SetStateAction<Set<string>>>,
): ICharacteristicHandlers {
    // one set for good: a row that was not redrawn keeps working on the current service
    const [rowHandlers] = useState<ICharacteristicHandlers>(() => ({
        update: (charName, updater) =>
            handlers.update(serviceKey, current => {
                const list: Node[] = Array.isArray(current.characteristics) ? current.characteristics : [];
                const config = list.find(entry => entry && entry.name === charName);
                const next = updater(config ?? { name: charName, enabled: false });
                return next === undefined ? undefined : updateCharacteristic(current, charName, () => next);
            }),
        remove: charName => handlers.update(serviceKey, current => removeCharacteristic(current, charName)),
        expand: (charName, open) =>
            setExpanded(previous => {
                const result = new Set(previous);
                if (open) {
                    result.add(charName);
                } else {
                    result.delete(charName);
                }
                return result;
            }),
    }));

    return rowHandlers;
}
