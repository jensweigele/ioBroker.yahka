import type React from "react";
import { Autocomplete, TextField, createFilterOptions } from "@mui/material";
import { t } from "../../i18n";
import { isCommunityName, characteristicLabel } from "../../lib/hapLabels";
import { CHARACTERISTIC_GROUP_KEYS } from "../../lib/pickerGroups";
import { TypeMarks } from "../TypeMarks";

export interface CustomCharacteristicSelectProps {
    label: string;

    /** the characteristic names that can be added (HAP and community) */
    ids: readonly string[];

    /** the picked name ('' = none) */
    value: string;
    onChange: (name: string) => void;
}

interface Option {
    id: string;
    label: string;
    community: boolean;
}

const filter = createFilterOptions<Option>({ stringify: o => `${o.label} ${o.id}` });

/** Lets the user search for any characteristic. The list is too long (about 300) for a menu. */
export function CustomCharacteristicSelect(props: CustomCharacteristicSelectProps): React.JSX.Element {
    const { label, ids, value, onChange } = props;
    const options: Option[] = ids
        .map(id => ({ id, label: characteristicLabel(id), community: isCommunityName(id) }))
        .sort((a, b) => Number(a.community) - Number(b.community) || a.label.localeCompare(b.label));
    const selected = options.find(o => o.id === value) ?? null;
    return (
        <Autocomplete<Option>
            fullWidth
            options={options}
            value={selected}
            onChange={(_, option) => onChange(option?.id ?? "")}
            getOptionLabel={o => o.label}
            isOptionEqualToValue={(a, b) => a.id === b.id}
            filterOptions={filter}
            groupBy={o => t(o.community ? CHARACTERISTIC_GROUP_KEYS.community : CHARACTERISTIC_GROUP_KEYS.hap)}
            renderInput={params => (
                <TextField
                    {...params}
                    variant="standard"
                    label={label}
                />
            )}
            renderOption={(optionProps, option) => {
                const { key, ...rest } = optionProps as React.HTMLAttributes<HTMLLIElement> & { key: string };
                return (
                    <li
                        key={key}
                        {...rest}
                    >
                        {option.label}
                        <TypeMarks {...option} />
                    </li>
                );
            }}
        />
    );
}
