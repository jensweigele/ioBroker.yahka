import type React from "react";
import { Box } from "@mui/material";
import { I18n } from "@iobroker/gui-components";
import { portError, usernameError } from "../lib/fieldRules";
import type { CustomItemProps } from "../types";
import { BridgeAdvertiser, BridgeIdentAction, BridgeInterface, BridgePincode } from "./BridgeFields";
import { CheckItem, Header, TextItem } from "./BridgeItems";

function IdentitySection({ item }: { item: CustomItemProps }): React.JSX.Element {
    return (
        <>
            <Header text="Identity" />
            <TextItem
                item={item}
                name="name"
                label="Name"
                tooltip="The name of the bridge as shown in the Home app."
            />
            <TextItem
                item={item}
                name="manufacturer"
                label="Manufacturer"
                tooltip="Manufacturer shown in the accessory information of the bridge in HomeKit."
            />
            <TextItem
                item={item}
                name="model"
                label="Model"
                tooltip="Model shown in the accessory information of the bridge in HomeKit."
            />
            <TextItem
                item={item}
                name="serial"
                label="Serial number"
                tooltip="Serial number shown in the accessory information of the bridge in HomeKit."
            />
            <TextItem
                item={item}
                name="firmware"
                label="Firmware"
                tooltip="Firmware version shown in the accessory information of the bridge in HomeKit. Empty uses the yahka version."
                placeholder="Leave empty to use the yahka version"
            />
            <TextItem
                item={item}
                name="groupString"
                label="Group"
                help="String to group devices within yahka. Has no effect on HomeKit."
            />
            <CheckItem
                item={item}
                name="folderNamesInHomeKit"
                label="Use folder names in the device name"
                help={
                    'Puts your folder names in front of the device name sent to HomeKit, for example "EG / Bad / Heizung". Own devices and cameras stay as they are. Takes effect after saving (the adapter restarts). Devices that are already in the Home app may keep their old name there; this hasn\'t been verified.'
                }
            />
        </>
    );
}

function PairingSection({ item }: { item: CustomItemProps }): React.JSX.Element {
    const wrongUsername = usernameError(item.data?.bridge?.username);
    return (
        <>
            <Header text="Pairing" />
            <TextItem
                item={item}
                name="username"
                label="Username (MAC address)"
                tooltip="MAC-address-style identifier of the bridge, for example d8:be:54:e7:06:f8. It must be unique."
                help="Changing the username changes the HomeKit identity: the bridge must be paired again."
                error={wrongUsername && I18n.t(wrongUsername)}
            />
            <BridgePincode {...item} />
            <TextItem
                item={item}
                name="port"
                label="Port"
                help="0 = choose a free port automatically"
                number
                error={portError(item.data?.bridge?.port)}
            />
            <TextItem
                item={item}
                name="ident"
                label="Bridge identifier"
                help="Read-only. The HomeKit identities of the devices on the bridge are derived from it, so it is never changed."
                readOnly
            />
            <BridgeIdentAction {...item} />
        </>
    );
}

/** The bridge tab with all settings of the bridge. */
export default function BridgeTab(item: CustomItemProps): React.JSX.Element {
    return (
        <Box sx={{ display: "flex", flexWrap: "wrap", columnGap: 2 }}>
            <IdentitySection item={item} />
            <PairingSection item={item} />
            <Header text="Network" />
            <BridgeInterface {...item} />
            <BridgeAdvertiser {...item} />
            <Header text="Logging" />
            <CheckItem
                item={item}
                name="verboseLogging"
                label="Verbose logging"
                tooltip="Write detailed HomeKit messages for all accessories of this instance, cameras included, to the log (mostly at log level debug). Useful for troubleshooting."
            />
        </Box>
    );
}
