import React from 'react';
import { Box, FormControl, InputLabel, MenuItem, Select, TextField } from '@mui/material';
import { I18n } from '@iobroker/gui-components';
import type { IDeviceConfig } from '../../types/config';
import { useSettings } from '../../context/SettingsContext';
import { FieldGrid, Hint, LabeledCheckbox, SectionTitle } from '../common/Fields';
import { EditorCard } from '../common/EditorCard';
import { AdvertiserSelect } from '../common/AdvertiserSelect';
import { ObjectIdField } from '../common/ObjectIdField';
import { ServicesEditor } from '../services/ServicesEditor';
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

export function CustomDeviceEditor({ config, index }: { config: IDeviceConfig; index: number }): React.JSX.Element {
    const { mutateBridge, ipAddresses, deviceIsUnique, accessoryCategories } = useSettings();

    const update = (mutator: (device: IDeviceConfig) => void): void => {
        mutateBridge(draft => {
            mutator(draft.devices[index]);
        });
    };

    const duplicateName = !deviceIsUnique({ kind: 'device', index });

    const interfaceOptions = ipAddresses
        .filter(entry => entry.family === 'ipv4')
        .map(entry => ({ value: entry.address, label: entry.name }));
    if (config.interface && !interfaceOptions.some(option => option.value === config.interface)) {
        interfaceOptions.push({ value: config.interface, label: config.interface });
    }

    const categoryOptions = Object.entries(accessoryCategories).map(([value, item]) => ({
        value,
        label: item.text,
    }));

    return (
        <Box>
            <EditorCard>
                <SectionTitle>{I18n.t('Device Properties')}</SectionTitle>
                <Box sx={{ mb: 2 }}>
                    <LabeledCheckbox
                        label={I18n.t('Enabled')}
                        checked={config.enabled !== false}
                        onChange={checked =>
                            update(device => {
                                device.enabled = checked;
                            })
                        }
                    />
                </Box>
                <FieldGrid>
                    <TextInput
                        label={I18n.t('Name')}
                        value={toInputString(config.name)}
                        onChange={value =>
                            update(device => {
                                device.name = value;
                            })
                        }
                        error={duplicateName}
                        helperText={
                            duplicateName
                                ? I18n.t('A device with this name already exists. Please change the name!')
                                : undefined
                        }
                    />
                    <TextInput
                        label={I18n.t('Group')}
                        value={toInputString(config.groupString)}
                        onChange={value =>
                            update(device => {
                                device.groupString = value;
                            })
                        }
                        hint={I18n.t('String to be used to group devices within Yahka. Has no effect to HomeKit!')}
                    />
                    <TextInput
                        label={I18n.t('Manufacturer')}
                        value={toInputString(config.manufacturer)}
                        onChange={value =>
                            update(device => {
                                device.manufacturer = value;
                            })
                        }
                    />
                    <TextInput
                        label={I18n.t('Model')}
                        value={toInputString(config.model)}
                        onChange={value =>
                            update(device => {
                                device.model = value;
                            })
                        }
                    />
                    <TextInput
                        label={I18n.t('Serial')}
                        value={toInputString(config.serial)}
                        onChange={value =>
                            update(device => {
                                device.serial = value;
                            })
                        }
                    />
                    <TextInput
                        label={I18n.t('Firmware')}
                        value={toInputString(config.firmware)}
                        onChange={value =>
                            update(device => {
                                device.firmware = value;
                            })
                        }
                    />
                    <FormControl
                        fullWidth
                        size="small"
                    >
                        <InputLabel id="device-category-label">{I18n.t('Category')}</InputLabel>
                        <Select
                            labelId="device-category-label"
                            label={I18n.t('Category')}
                            value={toInputString(config.category)}
                            onChange={event =>
                                update(device => {
                                    device.category = Number(event.target.value);
                                })
                            }
                        >
                            {categoryOptions.map(option => (
                                <MenuItem
                                    key={option.value}
                                    value={option.value}
                                >
                                    {option.label}
                                </MenuItem>
                            ))}
                        </Select>
                    </FormControl>
                </FieldGrid>
                <Box sx={{ mt: 2 }}>
                    <LabeledCheckbox
                        label={I18n.t('Publish as own device')}
                        checked={Boolean(config.publishAsOwnDevice)}
                        onChange={checked =>
                            update(device => {
                                device.publishAsOwnDevice = checked;
                            })
                        }
                    />
                    {config.publishAsOwnDevice ? (
                        <Box sx={{ mt: 2 }}>
                            <FieldGrid>
                                <TextInput
                                    label={I18n.t('Username')}
                                    value={toInputString(config.username)}
                                    onChange={value =>
                                        update(device => {
                                            device.username = value;
                                        })
                                    }
                                    hint={
                                        <span
                                            dangerouslySetInnerHTML={{
                                                __html: I18n.t(
                                                    'needs to be in form of a mac address, e.g: d8:be:54:e7:06:f8. <b>After changing this field, the device needs to be reconfigured in the HomeKit database</b>',
                                                ),
                                            }}
                                        />
                                    }
                                />
                                <TextInput
                                    label={I18n.t('Pincode')}
                                    value={toInputString(config.pincode)}
                                    onChange={value =>
                                        update(device => {
                                            device.pincode = value;
                                        })
                                    }
                                    hint={I18n.t('needs to be in the form of 123-45-678')}
                                />
                                <FormControl
                                    fullWidth
                                    size="small"
                                >
                                    <InputLabel id="device-interface-label">{I18n.t('Interface')}</InputLabel>
                                    <Select
                                        labelId="device-interface-label"
                                        label={I18n.t('Interface')}
                                        value={config.interface ?? ''}
                                        onChange={event =>
                                            update(device => {
                                                device.interface = event.target.value || undefined;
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
                                        update(device => {
                                            device.port = parseInputValue(value) as number | undefined;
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
                                        update(device => {
                                            device.useLegacyAdvertiser = useLegacyAdvertiser;
                                            device.useCiaoAdvertiser = useCiaoAdvertiser;
                                        })
                                    }
                                />
                            </Box>
                        </Box>
                    ) : null}
                </Box>
                <Box sx={{ mt: 2 }}>
                    <ObjectIdField
                        label={I18n.t('Availability state')}
                        value={config.availableState}
                        onChange={value =>
                            update(device => {
                                device.availableState = value ?? '';
                            })
                        }
                        helperText={I18n.t('Empty = always available, otherwise iobroker state.')}
                    />
                </Box>
            </EditorCard>
            <EditorCard>
                <ServicesEditor
                    services={config.services || []}
                    onChange={services =>
                        mutateBridge(draft => {
                            draft.devices[index].services = services;
                        })
                    }
                />
            </EditorCard>
        </Box>
    );
}
