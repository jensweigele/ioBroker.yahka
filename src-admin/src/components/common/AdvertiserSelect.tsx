import React from 'react';
import { FormControl, InputLabel, MenuItem, Select } from '@mui/material';
import { I18n } from '@iobroker/gui-components';

type Advertiser = 'avahi' | 'bonjour' | 'ciao';

export function AdvertiserSelect({
    useLegacyAdvertiser,
    useCiaoAdvertiser,
    onChange,
}: {
    useLegacyAdvertiser?: boolean;
    useCiaoAdvertiser?: boolean;
    onChange: (useLegacyAdvertiser: boolean, useCiaoAdvertiser: boolean) => void;
}): React.JSX.Element {
    const advertiser: Advertiser = useCiaoAdvertiser ? 'ciao' : useLegacyAdvertiser ? 'bonjour' : 'avahi';

    return (
        <FormControl
            fullWidth
            size="small"
        >
            <InputLabel id="mdns-advertiser-label">{I18n.t('mDNS Advertiser')}</InputLabel>
            <Select
                labelId="mdns-advertiser-label"
                label={I18n.t('mDNS Advertiser')}
                value={advertiser}
                onChange={event => {
                    const selected = event.target.value as Advertiser;
                    onChange(selected === 'bonjour', selected === 'ciao');
                }}
            >
                <MenuItem value="avahi">{I18n.t('Avahi (default)')}</MenuItem>
                <MenuItem value="bonjour">{I18n.t('Bonjour-HAP (legacy)')}</MenuItem>
                <MenuItem value="ciao">{I18n.t('CIAO')}</MenuItem>
            </Select>
        </FormControl>
    );
}
