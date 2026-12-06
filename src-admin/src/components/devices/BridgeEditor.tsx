import React from 'react';
import { Box, FormControl, InputLabel, MenuItem, Select, TextField } from '@mui/material';
import { I18n } from '@iobroker/gui-components';
import type { IBridgeConfig } from '../../types/config';
import { useSettings } from '../../context/SettingsContext';
import { FieldGrid, Hint, LabeledCheckbox, SectionTitle } from '../common/Fields';
import { EditorCard } from '../common/EditorCard';
import { AdvertiserSelect } from '../common/AdvertiserSelect';
import { parseInputValue, toInputString } from '../../utils/value';

interface TextInputProps {
    label: string;
    value: string;
    onChange: (value: string) => void;
    hint?: React.ReactNode;
    error?: boolean;
    helperText?: React.ReactNode;
    type?: React.InputHTMLAttributes<unknown>['type'];
    inputProps?: React.InputHTMLAttributes<HTMLInputElement>;
    placeholder?: string;
}

function TextInput(props: TextInputProps): React.JSX.Element {
    const { label, value, onChange, hint, error, helperText, type, inputProps, placeholder } = props;
    return (
        <Box>
            <TextField
                label={label}
                value={value}
                onChange={event => onChange(event.target.value)}
                error={error}
                helperText={helperText}
                type={type}
                placeholder={placeholder}
                slotProps={{ htmlInput: inputProps }}
                fullWidth
                size="small"
            />
            {hint ? <Hint>{hint}</Hint> : null}
        </Box>
    );
}

export function BridgeEditor({ config }: { config: IBridgeConfig }): React.JSX.Element {
    const { mutateBridge, ipAddresses, deviceIsUnique } = useSettings();

    const update = (mutator: (draft: IBridgeConfig) => void): void => {
        mutateBridge(mutator);
    };

    const duplicateName = !deviceIsUnique({ kind: 'bridge' });

    const interfaceOptions = ipAddresses
        .filter(entry => entry.family === 'ipv4')
        .map(entry => ({ value: entry.address, label: entry.name }));
    if (config.interface && !interfaceOptions.some(option => option.value === config.interface)) {
        interfaceOptions.push({ value: config.interface, label: config.interface });
    }

    return (
        <EditorCard>
            <SectionTitle>{I18n.t('Bridge Properties')}</SectionTitle>
            <FieldGrid>
                <TextInput
                    label={I18n.t('Name')}
                    value={toInputString(config.name)}
                    onChange={value =>
                        update(draft => {
                            draft.name = value;
                        })
                    }
                    error={duplicateName}
                    helperText={
                        duplicateName
                            ? I18n.t('A device with this name already exists. Please change the name!')
                            : undefined
                    }
                    hint={I18n.t(
                        'descriptive only - displayed in homekit apps. Changes are only recognized after readding the bridge in the app.',
                    )}
                />
                <TextInput
                    label={I18n.t('Group')}
                    value={toInputString(config.groupString)}
                    onChange={value =>
                        update(draft => {
                            draft.groupString = value;
                        })
                    }
                    hint={I18n.t('String to be used to group devices within Yahka. Has no effect to HomeKit!')}
                />
                <TextInput
                    label={I18n.t('Manufacturer')}
                    value={toInputString(config.manufacturer)}
                    onChange={value =>
                        update(draft => {
                            draft.manufacturer = value;
                        })
                    }
                    hint={I18n.t('descriptive only - displayed in some homekit apps')}
                />
                <TextInput
                    label={I18n.t('Model')}
                    value={toInputString(config.model)}
                    onChange={value =>
                        update(draft => {
                            draft.model = value;
                        })
                    }
                    hint={I18n.t('descriptive only - displayed in some homekit apps')}
                />
                <TextInput
                    label={I18n.t('Serial')}
                    value={toInputString(config.serial)}
                    onChange={value =>
                        update(draft => {
                            draft.serial = value;
                        })
                    }
                    hint={I18n.t('descriptive only - displayed in some homekit apps')}
                />
                <TextInput
                    label={I18n.t('Firmware')}
                    value={toInputString(config.firmware)}
                    onChange={value =>
                        update(draft => {
                            draft.firmware = value;
                        })
                    }
                    hint={I18n.t('leave empty to use Yahka Version')}
                />
                <TextInput
                    label={I18n.t('Username')}
                    value={toInputString(config.username)}
                    onChange={value =>
                        update(draft => {
                            draft.username = value;
                        })
                    }
                    hint={
                        <span
                            dangerouslySetInnerHTML={{
                                __html: I18n.t(
                                    'change this if you have trouble with your bridge. needs to be in form of a mac address, e.g: d8:be:54:e7:06:f8. <b>After changing this field, the bridge needs to be reconfigured in the HomeKit database</b>',
                                ),
                            }}
                        />
                    }
                />
                <TextInput
                    label={I18n.t('Pincode')}
                    value={toInputString(config.pincode)}
                    onChange={value =>
                        update(draft => {
                            draft.pincode = value;
                        })
                    }
                    hint={I18n.t('needs to be in the form of 123-45-678')}
                />
                <FormControl
                    fullWidth
                    size="small"
                >
                    <InputLabel id="bridge-interface-label">{I18n.t('Interface')}</InputLabel>
                    <Select
                        labelId="bridge-interface-label"
                        label={I18n.t('Interface')}
                        value={config.interface ?? ''}
                        onChange={event =>
                            update(draft => {
                                draft.interface = event.target.value || undefined;
                            })
                        }
                    >
                        <MenuItem value="">
                            <em>—</em>
                        </MenuItem>
                        {interfaceOptions.map(option => (
                            <MenuItem
                                key={option.value}
                                value={option.value}
                            >
                                {option.label}
                            </MenuItem>
                        ))}
                    </Select>
                </FormControl>
                <TextInput
                    label={I18n.t('Port')}
                    value={toInputString(config.port)}
                    onChange={value =>
                        update(draft => {
                            draft.port = parseInputValue(value) as number;
                        })
                    }
                    type="number"
                    inputProps={{ min: 0, max: 65535 }}
                    hint={I18n.t('0 = random free port assigned by the operation system (default)')}
                />
            </FieldGrid>
            <Box sx={{ mt: 2 }}>
                <AdvertiserSelect
                    useLegacyAdvertiser={config.useLegacyAdvertiser}
                    useCiaoAdvertiser={config.useCiaoAdvertiser}
                    onChange={(useLegacyAdvertiser, useCiaoAdvertiser) =>
                        update(draft => {
                            draft.useLegacyAdvertiser = useLegacyAdvertiser;
                            draft.useCiaoAdvertiser = useCiaoAdvertiser;
                        })
                    }
                />
                <LabeledCheckbox
                    label={I18n.t('Verbose Logging')}
                    checked={Boolean(config.verboseLogging)}
                    onChange={checked =>
                        update(draft => {
                            draft.verboseLogging = checked;
                        })
                    }
                    hint={I18n.t('true = redirect hap-node logging to adapter logging')}
                />
            </Box>
        </EditorCard>
    );
}
