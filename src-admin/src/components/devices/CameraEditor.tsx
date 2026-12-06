import React, { useState } from 'react';
import { Box, Button, FormHelperText, MenuItem, TextField } from '@mui/material';
import { I18n } from '@iobroker/gui-components';
import { useSettings } from '../../context/SettingsContext';
import { FFMPEG_DEFAULT_COMMAND_LINE, type ICameraConfig, type ICameraFfmpegCommandLine } from '../../types/config';
import { FieldGrid, LabeledCheckbox, SectionTitle } from '../common/Fields';
import { EditorCard } from '../common/EditorCard';
import { AdvertiserSelect } from '../common/AdvertiserSelect';
import { parseInputValue } from '../../utils/value';
import { ServicesEditor } from '../services/ServicesEditor';

type FfmpegKey = keyof ICameraFfmpegCommandLine;

function parseNumber(value: string): number | undefined {
    const parsed = parseInputValue(value);
    return typeof parsed === 'number' ? parsed : undefined;
}

interface FfmpegEditorProps {
    label: string;
    value: string[] | undefined;
    defaultValue: string[];
    onChange: (value: string[]) => void;
    onReset: () => void;
}

function FfmpegEditor(props: FfmpegEditorProps): React.JSX.Element {
    const { label, value, defaultValue, onChange, onReset } = props;
    const [text, setText] = useState<string>(() => JSON.stringify(value ?? [], null, 2));
    const [error, setError] = useState<string | undefined>(undefined);

    const handleChange = (event: React.ChangeEvent<HTMLTextAreaElement>): void => {
        const next = event.target.value;
        setText(next);
        try {
            const parsed: unknown = JSON.parse(next);
            if (!Array.isArray(parsed)) {
                throw new Error('Expected a JSON array');
            }
            setError(undefined);
            onChange(parsed as string[]);
        } catch (e) {
            setError(e instanceof Error ? e.message : String(e));
        }
    };

    return (
        <Box sx={{ mb: 3 }}>
            <SectionTitle>{label}</SectionTitle>
            <TextField
                className="code-editor"
                value={text}
                onChange={handleChange}
                multiline
                minRows={6}
                fullWidth
                error={error !== undefined}
                sx={{
                    '& textarea': {
                        fontFamily:
                            'ui-monospace, SFMono-Regular, Menlo, Monaco, Consolas, "Liberation Mono", "Courier New", monospace',
                        fontSize: '0.85rem',
                        lineHeight: 1.35,
                    },
                }}
                slotProps={{ htmlInput: { spellCheck: false } }}
            />
            {error !== undefined ? <FormHelperText error>{error}</FormHelperText> : null}
            <Button
                variant="outlined"
                size="small"
                sx={{ mt: 1 }}
                onClick={() => {
                    setText(JSON.stringify(defaultValue, null, 2));
                    setError(undefined);
                    onReset();
                }}
            >
                {I18n.t('Reset to default')}
            </Button>
        </Box>
    );
}

export function CameraEditor({ config, index }: { config: ICameraConfig; index: number }): React.JSX.Element {
    const { mutateCameras, ipAddresses, deviceIsUnique } = useSettings();

    const nameIsDuplicate = !deviceIsUnique({ kind: 'camera', index });

    const interfaceOptions = ipAddresses
        .filter(address => address.family === 'ipv4')
        .map(address => ({ value: address.address, label: address.name }));

    const currentInterface = config.interface ?? '';
    if (currentInterface !== '' && !interfaceOptions.some(option => option.value === currentInterface)) {
        interfaceOptions.push({ value: currentInterface, label: currentInterface });
    }

    const updateFfmpeg = (key: FfmpegKey, value: string[]): void => {
        mutateCameras(draft => {
            const target = draft[index];
            target.ffmpegCommandLine = target.ffmpegCommandLine ?? structuredClone(FFMPEG_DEFAULT_COMMAND_LINE);
            target.ffmpegCommandLine[key] = value;
        });
    };

    const resetFfmpeg = (key: FfmpegKey): void => {
        mutateCameras(draft => {
            const target = draft[index];
            target.ffmpegCommandLine = target.ffmpegCommandLine ?? structuredClone(FFMPEG_DEFAULT_COMMAND_LINE);
            target.ffmpegCommandLine[key] = structuredClone(FFMPEG_DEFAULT_COMMAND_LINE[key]);
        });
    };

    return (
        <EditorCard>
            <SectionTitle>{I18n.t('Camera Properties')}</SectionTitle>
            <LabeledCheckbox
                label={I18n.t('Enabled')}
                checked={config.enabled !== false}
                onChange={checked =>
                    mutateCameras(draft => {
                        draft[index].enabled = checked;
                    })
                }
            />
            <FieldGrid>
                <TextField
                    label={I18n.t('Device name')}
                    value={config.name ?? ''}
                    onChange={event =>
                        mutateCameras(draft => {
                            draft[index].name = event.target.value;
                        })
                    }
                    error={nameIsDuplicate}
                    helperText={
                        nameIsDuplicate
                            ? I18n.t('A device with this name already exists. Please change the name!')
                            : undefined
                    }
                    fullWidth
                    size="small"
                />
                <TextField
                    label={I18n.t('Group')}
                    value={config.groupString ?? ''}
                    onChange={event =>
                        mutateCameras(draft => {
                            draft[index].groupString = event.target.value;
                        })
                    }
                    helperText={I18n.t('String to be used to group devices within Yahka. Has no effect to HomeKit!')}
                    fullWidth
                    size="small"
                />
                <TextField
                    label={I18n.t('Manufacturer')}
                    value={config.manufacturer ?? ''}
                    onChange={event =>
                        mutateCameras(draft => {
                            draft[index].manufacturer = event.target.value;
                        })
                    }
                    fullWidth
                    size="small"
                />
                <TextField
                    label={I18n.t('Model')}
                    value={config.model ?? ''}
                    onChange={event =>
                        mutateCameras(draft => {
                            draft[index].model = event.target.value;
                        })
                    }
                    fullWidth
                    size="small"
                />
                <TextField
                    label={I18n.t('Serial')}
                    value={config.serial ?? ''}
                    onChange={event =>
                        mutateCameras(draft => {
                            draft[index].serial = event.target.value;
                        })
                    }
                    fullWidth
                    size="small"
                />
                <TextField
                    label={I18n.t('Firmware')}
                    value={config.firmware ?? ''}
                    onChange={event =>
                        mutateCameras(draft => {
                            draft[index].firmware = event.target.value;
                        })
                    }
                    fullWidth
                    size="small"
                />
                <TextField
                    label={I18n.t('Username')}
                    value={config.username ?? ''}
                    onChange={event =>
                        mutateCameras(draft => {
                            draft[index].username = event.target.value;
                        })
                    }
                    fullWidth
                    size="small"
                />
                <TextField
                    label={I18n.t('Pincode')}
                    value={config.pincode ?? ''}
                    onChange={event =>
                        mutateCameras(draft => {
                            draft[index].pincode = event.target.value;
                        })
                    }
                    helperText={I18n.t('needs to be in the form of 123-45-678')}
                    fullWidth
                    size="small"
                />
                <TextField
                    select
                    label={I18n.t('Interface')}
                    value={currentInterface}
                    onChange={event =>
                        mutateCameras(draft => {
                            draft[index].interface = event.target.value === '' ? undefined : event.target.value;
                        })
                    }
                    fullWidth
                    size="small"
                >
                    <MenuItem value="">
                        <em>&nbsp;</em>
                    </MenuItem>
                    {interfaceOptions.map(option => (
                        <MenuItem
                            key={option.value}
                            value={option.value}
                        >
                            {option.label}
                        </MenuItem>
                    ))}
                </TextField>
                <TextField
                    label={I18n.t('Port')}
                    type="number"
                    value={config.port ?? ''}
                    onChange={event =>
                        mutateCameras(draft => {
                            draft[index].port = parseNumber(event.target.value) ?? 0;
                        })
                    }
                    helperText={I18n.t('0 = random free port assigned by the operation system (default)')}
                    fullWidth
                    size="small"
                />
            </FieldGrid>
            <Box sx={{ mt: 2 }}>
                <AdvertiserSelect
                    useLegacyAdvertiser={config.useLegacyAdvertiser}
                    useCiaoAdvertiser={config.useCiaoAdvertiser}
                    onChange={(useLegacyAdvertiser, useCiaoAdvertiser) =>
                        mutateCameras(draft => {
                            draft[index].useLegacyAdvertiser = useLegacyAdvertiser;
                            draft[index].useCiaoAdvertiser = useCiaoAdvertiser;
                        })
                    }
                />
            </Box>

            <SectionTitle topSpacing>{I18n.t('Stream Properties')}</SectionTitle>
            <FieldGrid>
                <TextField
                    label={I18n.t('Source')}
                    value={config.source ?? ''}
                    onChange={event =>
                        mutateCameras(draft => {
                            draft[index].source = event.target.value;
                        })
                    }
                    fullWidth
                    size="small"
                />
                <TextField
                    label={I18n.t('Codec')}
                    value={config.codec ?? ''}
                    onChange={event =>
                        mutateCameras(draft => {
                            draft[index].codec = event.target.value;
                        })
                    }
                    fullWidth
                    size="small"
                />
                <TextField
                    label={I18n.t('Number of Streams')}
                    type="number"
                    value={config.numberOfStreams ?? ''}
                    onChange={event =>
                        mutateCameras(draft => {
                            draft[index].numberOfStreams = parseNumber(event.target.value);
                        })
                    }
                    fullWidth
                    size="small"
                />
                <TextField
                    label={I18n.t('maxWidth')}
                    type="number"
                    value={config.maxWidth ?? ''}
                    onChange={event =>
                        mutateCameras(draft => {
                            draft[index].maxWidth = parseNumber(event.target.value) ?? 0;
                        })
                    }
                    fullWidth
                    size="small"
                />
                <TextField
                    label={I18n.t('maxHeight')}
                    type="number"
                    value={config.maxHeight ?? ''}
                    onChange={event =>
                        mutateCameras(draft => {
                            draft[index].maxHeight = parseNumber(event.target.value) ?? 0;
                        })
                    }
                    fullWidth
                    size="small"
                />
                <TextField
                    label={I18n.t('maxFPS')}
                    type="number"
                    value={config.maxFPS ?? ''}
                    onChange={event =>
                        mutateCameras(draft => {
                            draft[index].maxFPS = parseNumber(event.target.value) ?? 0;
                        })
                    }
                    fullWidth
                    size="small"
                />
            </FieldGrid>
            <LabeledCheckbox
                label={I18n.t('Enable Audio')}
                checked={Boolean(config.enableAudio)}
                onChange={checked =>
                    mutateCameras(draft => {
                        draft[index].enableAudio = checked;
                    })
                }
            />

            <SectionTitle topSpacing>{I18n.t('Advanced Settings')}</SectionTitle>
            <Box sx={{ mt: 2 }}>
                <FfmpegEditor
                    key={`snapshot-${index}`}
                    label={I18n.t('FFMPEG Command Line - Snapshot')}
                    value={config.ffmpegCommandLine?.snapshot}
                    defaultValue={FFMPEG_DEFAULT_COMMAND_LINE.snapshot}
                    onChange={value => updateFfmpeg('snapshot', value)}
                    onReset={() => resetFfmpeg('snapshot')}
                />
                <FfmpegEditor
                    key={`stream-${index}`}
                    label={I18n.t('FFMPEG Command Line - Stream')}
                    value={config.ffmpegCommandLine?.stream}
                    defaultValue={FFMPEG_DEFAULT_COMMAND_LINE.stream}
                    onChange={value => updateFfmpeg('stream', value)}
                    onReset={() => resetFfmpeg('stream')}
                />
                <FfmpegEditor
                    key={`streamAudio-${index}`}
                    label="FFMPEG Command Line - Stream Audio"
                    value={config.ffmpegCommandLine?.streamAudio}
                    defaultValue={FFMPEG_DEFAULT_COMMAND_LINE.streamAudio}
                    onChange={value => updateFfmpeg('streamAudio', value)}
                    onReset={() => resetFfmpeg('streamAudio')}
                />
            </Box>

            <ServicesEditor
                services={config.services || []}
                onChange={services =>
                    mutateCameras(draft => {
                        draft[index].services = services;
                    })
                }
            />
        </EditorCard>
    );
}
