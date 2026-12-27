![Logo](admin/yahka.png)
# iobroker.yahka

![Number of Installations](http://iobroker.live/badges/yahka-installed.svg) ![Number of Installations](http://iobroker.live/badges/yahka-stable.svg) [![NPM version](http://img.shields.io/npm/v/iobroker.yahka.svg)](https://www.npmjs.com/package/iobroker.yahka)
[![Downloads](https://img.shields.io/npm/dm/iobroker.yahka.svg)](https://www.npmjs.com/package/iobroker.yahka)
[![Donate](https://img.shields.io/badge/Donate-PayPal-green.svg)](https://www.paypal.com/cgi-bin/webscr?cmd=_s-xclick&hosted_button_id=SJYXDK96G2NCN)

## Installation and Usage
For details on how to install and configure this adapter, please see the [Wiki](https://github.com/jensweigele/ioBroker.yahka/wiki)

## Requirements
- Node.js 24 or newer.
- js-controller 6.0.11 or newer.
- ioBroker admin 8.0.1 or newer (the new editor does not load in admin 7.x).
- No native build packages are needed any more.
- Linux: if you use the Avahi advertiser, `avahi-daemon` must be running. If it is not available, HAP-NodeJS falls back to its built-in ciao advertiser.
- Compact mode is not supported: the HomeKit library keeps the pairing data once per process, so every instance runs in its own one.

## Upgrading to 2.0
Good news first: your pairings stay. The HomeKit pairing data lives in `yahka.X.hapdata` and is not touched by the upgrade, so you do not need to pair again.

One thing to check before you upgrade: yahka now needs Node.js 24 or newer. If your host still runs an older version, update Node.js first.

### What happens to your configuration
- When the adapter starts, your configuration is migrated to config version 1 automatically. Before anything is changed, yahka writes a backup of your old configuration (`native.v0.<ISO time, ":" and "." replaced by "-">.json`) and of the HomeKit pairing data (`hapdata.v0.<ISO time, ":" and "." replaced by "-">/`) to the instance data folder `backups/` (for example `/opt/iobroker/iobroker-data/yahka.0/backups/`).
- Prefer to do it by hand? Use "Download backup and migrate now" in the editor. Your browser downloads the old configuration, and the adapter only writes the pairing data snapshot to `backups/`.
- The new editor stores a few extra keys (`configVersion`, `advertiser`, `hapUuidSeed`, `treeOrder`). They are there to keep your device identities stable and to remember your folder order. You do not need to touch them.
- Which mDNS advertiser to use is now a single setting on the Bridge tab (`ciao`, `avahi`, `bonjour` or `resolved`). Your existing choice is kept.
- File ownership: yahka now refuses to publish an accessory whose pairing files in `yahka.X.hapdata` cannot be read or written by the adapter user (for example because they were created by `root`). Otherwise HomeKit would see a new, unpaired accessory. The log tells you which one. Fix it with `iob fix`, or with `chown` on the `yahka.X.hapdata` folder.

### Device names and identities
A device name only has to be unique within its folder, so every folder can have its own "Heizung". A device you create or copy gets its own random HomeKit identity that doesn't depend on its name. That also means: if you delete a device and create it again, it's a new device for HomeKit, even with the same name. Devices you already have keep the identity they had.

### Folder names in the device name
Want HomeKit to get "EG / Bad / Heizung" instead of just "Heizung"? Switch on **Use folder names in the device name** on the Bridge tab and save (the adapter restarts). The editor then shows the resulting "Name in HomeKit" below the device name. It's on for new installations. After an update from 1.1.x it stays off until you switch it on, so your names don't change.

- **Heads-up:** devices that are already in the Home app may keep their old name there. This has not been verified.
- Only the names change. HomeKit identities, pairing, rooms and links between services are not touched, and you can switch it off again.
- All folder levels go in front, separated by spaces. A name with folders has at most 63 bytes (an umlaut counts as two): if it gets longer, folders are left out, starting with the outermost one. Your device name itself is not shortened by this.
- If the folder is already part of the device name, it appears twice (folder "Wohnzimmer" and device "Wohnzimmer Licht" give "Wohnzimmer Wohnzimmer Licht").
- Services get the folders too, if they are named like the device or continue its name ("Licht" and "Licht 2" for the device "Licht"). Other names stay, and so does a name that comes from a state.
- **Not included:** devices published as their own device, and cameras.
- 1.1.x ignores the switch: after a downgrade HomeKit gets the plain names again.

### Swapping a device
Replaced a piece of hardware and want the new device to take the old one's place in HomeKit? Give it the old HomeKit-ID:

1. Set up the new device, and copy the **HomeKit-ID** of the old one.
2. Delete the old device.
3. On the new device, unlock the HomeKit-ID field (the pencil) and paste the ID.
4. Save **once**, at the end.

The order of steps 2 and 3 doesn't matter, but don't save in between: if the adapter starts without the old device, HomeKit forgets it, and the ID no longer brings back what you had. Disabling the old device and saving does the same, not only deleting it. If the new device has a different kind of service (say an outlet instead of a light) or a different subtype, it gets new service numbers, and you may have to set up automations again.

The old device has no HomeKit-ID and says "Comes from the name" instead? Then there's nothing to copy. Devices published on their own have no HomeKit-ID either: their username is their identity.

### Repeated service types need unique subtypes
If a device has the same service type more than once among its enabled services (say, two Switch services), HomeKit can only tell them apart by their subtype. The first one may stay without a subtype, every further one needs its own. HomeKit never showed a service that breaks this rule. The editor now shows it as an error with a "Show" link, and **Save stays blocked until it is fixed**. Your old configuration still loads and opens.

Heads-up: don't change the subtype of a service that already works. HomeKit would see a new service, and its room, scenes and automations in the Home app are reset.

### The bridge identifier
On the Bridge tab, the read-only "Bridge identifier" seeds the HomeKit identities of your devices. Never change it by hand. If it is missing (for example after a hand-edited or damaged configuration), Save is blocked and a "Generate new identifier" button appears. Using it does not create a new bridge: the pairing is keyed by the username, PIN and setup id, which stay as they are. But devices without a fixed identity may show up as new accessories if the old identifier was different. So if you have a backup of the instance settings, restore the old identifier first; that keeps everything, as long as the adapter has not run with the new one yet. And **never remove the bridge from the Home app**, because that is what wipes rooms, scenes and automations.

### Thermostats: new built-in conversion
There is a new conversion `HomematicValveLevelToHomekitHeatingCoolingState`. The device detection uses it for `CurrentHeatingCoolingState` of Homematic thermostats instead of a custom script. Any valve level above 0 is "Heat", everything else is "Off", for both 0..1 and 0..100. Configurations that already contain the script keep working exactly as before.

On Homematic IP thermostats, a newly detected device reads the mode from `SET_POINT_MODE` and writes it to `CONTROL_MODE`. Devices you already have are not changed automatically: if the mode of one uses `SET_POINT_MODE` for both directions, set "In-Out Data" of its `TargetHeatingCoolingState` to "Multiple states", with `SET_POINT_MODE` in "Read" and `CONTROL_MODE` in "Write".

The Homematic mode mapping is lossy: on an HM-CC-RT-DN, Party and Boost show up as Heat in HomeKit, and the classic `CONTROL_MODE` cannot be written. Change the mode on the device or through `AUTO_MODE`/`MANU_MODE`. If you tap a mode in the Home app, you get a read-only warning in the log, and the next device update sets the displayed mode back.

### Downgrading to 1.1.x
You can go back, but please read this first:
- Version 1.1.x brings the old admin page back. It ignores the new keys (`configVersion`, `advertiser`, `hapUuidSeed`, `treeOrder`) but keeps them when you save, so you can upgrade again later. Folders show up as flat group names (like `EG/Küche`).
- 1.1.x picks the advertiser from its old settings. It doesn't know `resolved` and uses avahi instead.
- 1.1.x works out a device's HomeKit identity from its name. If you renamed a device in 2.0, it shows up as a new accessory after the downgrade, and you need to set up its room, scenes and automations again. Rename it back before you downgrade to avoid this.
- The same goes for devices you created or copied in 2.0: they have their own random identity, which 1.1.x doesn't use. After a downgrade they show up as new accessories. The same happens to a device that took over another one's HomeKit-ID, unless it has the old device's name.
- Cameras lose their old, hidden "Ident" in the migration, and 2.0 stores their HomeKit identity in `hapUuidSeed` instead. 1.1.x works it out differently then, so a camera may show up as a new accessory. Restore the backup from the upgrade before you downgrade to avoid this.
- The migration renames the conversion `HomematicControlModeToHomekitHeathingCoolingState` to `HomematicControlModeToHomekitHeatingCoolingState`. Version 1.1.x does not know the new name and silently uses passthrough instead. Either restore the old configuration from the backup before you downgrade (this also undoes everything you changed in 2.0), or pick the Homematic control mode conversion again in the old page after the downgrade.
- Version 1.1.x does not know `HomematicValveLevelToHomekitHeatingCoolingState` either and uses passthrough, so an open valve is shown as "Cooling". Before you downgrade, switch every such conversion back to `script` with `return value > 0 ? 1 : 0;` (to HomeKit) and `return value;` (to ioBroker). This applies to devices created by the detection and to ones where you picked it by hand. The backup from the upgrade doesn't contain these changes, so restoring it won't fix them.
- Version 1.1.x doesn't know the conversion of the availability state. A Homematic device with `UNREACH` in the availability field shows "No Response" there although it's fine. Clear the field before you downgrade.

## Install the latest **Release**
Just hit the "+" button behind "Homekit yahka adapter" in the ioBroker Admin Panel on the "Adapter" page.

## Install the latest **Beta**
If you want to be on the edge and test the latest beta, you could install the adapter via the ioBroker beta repository.

(Sometimes an additional upload (e.g. `iobroker upload yahka`) and adapter restart is necessary)

## Backup & Restore
Attention: To be able to restore `ioBroker.yahka` on another system, in addition to the usual `iobroker backup` and `iobroker restore`, the `yahka.X.hapdata` folder under `/opt/iobroker/iobroker-data` must also be backuped and, if necessary, restored. [Wiki](https://github.com/jensweigele/ioBroker.yahka/wiki/ioBroker.yahka-auf-ein-anderes-System-umziehen) / [Issue](https://github.com/jensweigele/ioBroker.yahka/issues/176)

Another option for a backup and restore is the [Backitup](https://github.com/simatec/ioBroker.backitup/blob/master/README.md) adapter. This automatically backs up the `yahka.X.hapdata` folder.
A restore is also possible via the BackItUp GUI.

You can find a detailed description [here](https://github.com/simatec/ioBroker.backitup/wiki/ioBroker.backitup-Wiki-Deutsch#yahka-backup).

The settings page can save your configuration as a file and load it again. Loading a file also takes over the HomeKit identity (identifier, username and PIN) of the instance it comes from: if that is another instance, your current pairing is lost when you save, and the two instances must not run at the same time.

## Troubleshooting

### The bridge is not working or a device is not responding
Try to change the MAC/Username of the bridge or activate the ciao advertiser

Also check the adapter log:
- If a bridged device cannot be created, the whole bridge stays offline, so that the Home app doesn't forget the device. The log names it: fix or disable it. Own devices and cameras start anyway.
- If another program uses the port, the log names the device and the port, and yahka keeps trying until the port is free. If two yahka devices have the same port, the second one stays offline until you give it another port.
- HomeKit allows at most 149 devices on a bridge and leaves out the rest. Publish some of them as own devices.

### "No Response" or "out of compliance" in the Home app
These were reported in #610 and #613. What yahka learned from them: HomeKit does not like values it cannot use, so yahka no longer forwards `undefined`/`NaN` values to HomeKit (it keeps the last good value instead) and it corrects names that HomeKit would reject. If it still happens to you, these steps help find the cause:

- **Enable verbose logging** (bridge setting "verbose logging", then restart the adapter). On start, yahka logs one line per accessory: `[name] HAP compliance: N error(s), M warning(s)` followed by the findings (invalid properties, names, firmware format, duplicate services). It checks the configuration and properties as built at startup (default values), not live ioBroker values. It is informational only and never blocks publishing.
- **Check the adapter log for "HAP:" warnings.** They name the accessory, service and characteristic (`[Bridge@Device@Service@Characteristic]`) whose value or property HomeKit would reject. Typical causes: a state that does not exist or has no value yet, a conversion that returns nothing, `minValue` larger than `maxValue`, a value outside the configured range.
- **Names** must start and end with a letter or digit and may only contain letters, digits, spaces and `' & ! . _ : ; ( ) / , -`. Other names (emoji, `#`, a trailing `)`) are shown to HomeKit in a corrected form; the device itself and its pairing are not changed.
- **Choose the advertiser** (bridge settings): `ciao` is the recommended default on current systems. `avahi` needs a running Avahi daemon and can cause "No Response" after network changes. Restart the adapter after switching.
- **Use a fixed port** per bridge or device (for example 51826 and up, one port each) instead of 0 (random on every start), and allow it in the firewall. A random port changes on every restart and iOS may keep using the old one for a while.
- If a device is offline, set its "available state": while it is false HomeKit gets "no response" for that device, and its values are refreshed from ioBroker when it becomes true again.

### A camera shows a picture but the video stream does not start
If "Enable Audio" is on, check the log for `Unknown encoder 'libfdk_aac'` (shown with the ffmpeg error when you start the stream). The default audio arguments need the `libfdk_aac` encoder, and many common ffmpeg builds don't include it. To check yours, run this on your ioBroker host; no output means it's missing:

```bash
ffmpeg -hide_banner -encoders | grep libfdk_aac
```

You have two options:

- **Turn off "Enable Audio"** in the camera settings. The video then works without sound.
- **Use an ffmpeg that includes `libfdk_aac`**, built yourself or from a source you trust. yahka runs the `ffmpeg` found in the `PATH`, and the default arguments can stay as they are.

Just swapping the encoder name doesn't help: HomeKit gets offered AAC-ELD audio only, ffmpeg's built-in `aac` encoder can't produce it ("Profile not supported"), and Opus is not offered. We haven't tested these steps with a real camera.

### Availability state the other way round
Some states say the opposite of what yahka needs. Homematic's `UNREACH`, for example, is true when the device is **not** reachable. You can give the availability state a conversion (below the field in the device editor). Its result `true` means reachable:

- **Invert** turns the state around. This is what you want for `UNREACH`. A missing value counts as reachable.
- **Map table** translates values, for example `offline` to `false`.
- **Script** lets you write it yourself, for example `return value === 'ok';`.

A text result of `false` or `0` or an empty text counts as false, and "Invert" reads these texts as false, too. If a conversion can't give an answer (a script error, or a value your table doesn't know), the device counts as reachable and you get a warning in the log.

Newly detected Homematic devices get `UNREACH` with "Invert", and Shelly devices get their `online` state. Battery-powered devices are left out: they sleep to save power and would show up as not reachable although they're fine. You can still set the field yourself. Devices you already have stay as they are.

### An uncalibrated Shelly 2.5 shows as open
If a Shelly 2.5 in roller mode doesn't know its position yet, HomeKit shows the shutter as open. Calibrate it (in the Shelly app or web page) and the right position shows up.

### Not all new features are available:
If not all new features are available after a yahka update, try an upload (e.g. `iob upload yahka`) and restart the adapter. 

### Missing Avahi daemon (linux)
If you are having the following error in the log:

```
Error:	2016-07-26 18:57:17.989	error	at Error (native)
Error:	2016-07-26 18:57:17.989	error	dns service error: unknown
uncaught	2016-07-26 18:57:17.985	error	exception: dns service error: unknown
```

You have to do some additional steps:
* install avahi daemon:
`sudo apt-get install avahi-daemon -y`

* Edit avahi-daemon.conf
`sudo nano avahi-daemon.conf `

change the following variables:
```
host-name=\<put in your hostname\>
domain-name=local
use-ipv4=yes
use-ipv6=yes
enable-dbus=yes
```

### Missing bonjour (windows) 
- Download: `https://www.samuelattard.com/files/bonjourcore2.msi`
- Execute: `msiexec /i bonjourcore2.msi /qn`
- remove: `del bonjourcore2.msi`
- Download: `https://www.samuelattard.com/files/bonjoursdksetup.exe`
- Execute: `bonjoursdksetup.exe /quiet`
- Remove: `del bonjoursdksetup.exe`
- Set: `set BONJOUR_SDK_HOME=C:\Program Files\Bonjour SDK`

And after that, install yahka adapter.

## Some words about HomeKit
The architecture of HomeKit is as follows:

There are **devices** as logical entities. Each device can have multiple **services** and each service has multiple **characteristics**.

At the end, a characteristic is an endpoint where values could be read from or write to.

Which characteristics a service could have, is defined by Apple/HomeKit and determined by the service type. The service types are also defined by Apple/HomeKit.

Example:

A Garage Door opener is a device that could have two services:

1. Garage Door Opener 
2. Light

The Garage Door Opener Service itself could have different characteristics like: CurrentDoorState, TargetDoorState and many more.

Also, the Light Service could have different characteristics, like: On (and many others for changing the light color etc.)

## What Yahka does
With Yahka it is possible to map an ioBroker Datapoint to a HomeKit Characteristic.

Since sometimes mappings are necessary (e.g., the "State" values of a garage door are different between HomeKit and other systems), there is also the possibility to specify Functions to convert the values. This is described below.

To avoid too much administration work, all Devices you create in Yahka are behind a so-called "Bridge". With this bridge, you only need to pair the Bridge with your iOS device to get access to all devices. Otherwise, you would need to pair every Yahka device with Homekit.

## Set up the Bridge and create devices
Open the instance settings of yahka in the ioBroker admin. The editor has three tabs: **Bridge**, **Devices** ("Geräte" in German) and **Cameras** ("Kameras").

### Bridge
Name, PIN, port, advertiser and the other bridge settings live here. Yahka generates a random username (it looks like a MAC address) for you.

**Important: if you change the username after pairing Yahka with HomeKit, you need to reconfigure all devices in iOS (room assignment, position etc.). Changing the username means to iOS that it is a completely new device!**

The "Bridge identifier" is read-only on purpose, see the upgrade notes above. If it is missing, restore it from a backup if you can; otherwise use the "Generate new identifier" button next to it.

### Devices
- **The tree on the left** lists your devices in folders. Use the buttons above it to create folders, to expand or collapse everything, and to search. You can drag the splitter between the tree and the editor to change its width.
- **Moving things around:** grab the grip handle at the right end of a row and drag it onto a folder (or onto the "move to top level" zone). On a touch screen, or if you prefer menus, use "Move to folder…" on the row instead. Folders are a way to organise the tree. HomeKit only sees them if you switch on [folder names in the device name](#folder-names-in-the-device-name).
- **New device:** the "New device" button opens a dialog. Pick an ioBroker object (for example a channel of `hm-rpc.0` or `shelly.0`) and yahka detects what HomeKit can do with it and proposes ready-made devices with their services and states. Choose the ones you want and a target folder. Or skip the detection and create an empty device to configure by hand. For most Shelly switches, plugs, shutters and sensors you get one proposal per relay or shutter, matching the mode the device is set to.
- **Services:** each device has service panels that you can expand. Pick a service type (the list is grouped), give it a name and, if you use the same type more than once, a unique subtype. Tick a characteristic to enable it. Characteristics HomeKit requires are marked with a *.
- **Functions:** each characteristic has an In/Out function (where the value comes from and goes to) and a conversion. Both are two-level menus: pick a group, then the function. The small info button next to each entry explains it in plain words. There is a list of all functions further down.
- **Info buttons:** the "i" buttons next to fields and menu entries show what a setting does and what the allowed values are. They are the quickest way to find out what a field means.
- **Validation:** problems show up in the validation panel with a "Show" link that jumps to the field. Errors block Save, warnings do not.

### Cameras
Cameras are configured on their own tab (ffmpeg parameters and so on, as before). They need `ffmpeg` on the machine where ioBroker runs, for example `sudo apt install ffmpeg`. In ioBroker's Docker container, add `ffmpeg` to the `PACKAGES` variable.

"Number of Streams" sets how many people can watch a camera at the same time (1 to 10, empty means 2).

## Characteristic settings
For each characteristic you can set:
- InOut function and its parameter: where the value is read from and written to.
- Conversion function and its parameter: how a value is converted on its way between HomeKit and ioBroker.

## Overview of InOut-Functions

| Function                                             | Expected Parameter                                                                                                                   | Description                                                                                                                                                                                                                                                                                                                                                     |
|------------------------------------------------------|--------------------------------------------------------------------------------------------------------------------------------------|-----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------|
| const                                                | Value                                                                                                                                | The const function always passes the value specified in "InOutParameter" to Conversion Function if HomeKit reads the value. If HomeKit wants to write the value, this action is denied                                                                                                                                                                          |       
| ioBroker.State                                       | name of a ioBroker datapoint                                                                                                         | With this function, the adapter uses the specified ioBroker datapoint for read and write operations. All operations are done immediatelly without buffering or filtering (values are passed to the specified Conversion functions)                                                                                                                              |
| ioBroker.State.Deferred                              | name of a ioBroker datapoint                                                                                                         | With this function, the adapter uses the specified ioBroker datapoint for read and write operations. Write operations from HomeKit are directly passed to the conversion function. Changes from ioBroker are debounced for 150ms - which means that the value is only transmitted to HomeKit if no other change occured within 150ms.                           |
| ioBroker.State.OnlyACK                               | name of a ioBroker datapoint                                                                                                         | With this function, the adapter uses the specified ioBroker datapoint for read and write operations. Write operations from HomeKit are directly passed to the conversion function. Changes from ioBroker are only forwarded to HomeKit if the "Acknowledged"-Flag of the value is set. Otherwise, the last acknowledged value is getting transmitted to HomeKit |
| ioBroker.homematic.<br>WindowCovering.TargetPosition | Id of the HomeMatic Level Datapoint <br> or <br> String-Array with the Id of the Level Datapoint and the Id of the Working Datapoint | This function is especially for controlling the HomeMatic Window Covering. This function defferes the transmission of values to HomeKit while the Window Covering is moving. This is necessary to avoid flickering of the window covering slider in iOS                                                                                                         |

## Overview of Conversion-Functions

| Function                                             | Expected Parameter                                                                                         | Description                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                  |
|------------------------------------------------------|------------------------------------------------------------------------------------------------------------|------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------|
| passthrough                                          | \<none\>                                                                                                   | The value from ioBroker is passed to HomeKit without conversion (and vice versa)                                                                                                                                                                                                                                                                                                                                                                                                                                             |                                                                                                                                                                                                                                                                                                                                                                                                                                        
| HomematicDirectionTo<br>HomekitPositionState         | \<none\>                                                                                                   | This function maps the direction enum of Homematic window covering to the PositionState enum of HomeKit (and back)                                                                                                                                                                                                                                                                                                                                                                                                           |
| HomematicControlModeTo<br>HomekitHeatingCoolingState | \<none\>                                                                                                   | This function maps the ControlMode enum of Homematic to the HeathingCoolingState enum of HomeKit (and back)                                                                                                                                                                                                                                                                                                                                                                                                                  |
| HomematicValveLevelTo<br>HomekitHeatingCoolingState | \<none\> | This function maps the valve level of a Homematic thermostat (`LEVEL` or `VALVE_STATE`, 0..100 or 0..1) to the CurrentHeatingCoolingState of HomeKit: any value above 0 is Heat, everything else is Off. HomeKit only reads this characteristic. |
| level255                                             | \<none\>                                                                                                   | This function scales an ioBroker value with a value range from 0 to 255 to a HomeKit value with a value range from 0 to 100 (and back). <br>**Example:** 255 in ioBroker is transformed to 100 for HomeKit.                                                                                                                                                                                                                                                                                                                  |
| scaleInt<br>scaleFloat                               | `{ "homekit.min": <number>, "homekit.max": <number>, "iobroker.min": <number>, "iobroker.max": <number> }` | This function is similiar to "level255" but it's more generic. It transforms an ioBroker value with a range from "iobroker.min" to "iobroker.max" to a HomeKit value with a range from "homekit.min" to "homekit.max" (and back). All four values are needed: if any of them is missing, the adapter ignores the others, converts from 0..1 to 0..1 (values pass through unchanged) and warns in the log.<br> **Example:** If the parameter field is: `{ "homekit.min": 0, "homekit.max": 500, "iobroker.min": 0, "iobroker.max": 250 }` <br> the value of ioBroker is in fact multiplied by 2 before sending it to HomeKit.<br>**The min-Parameters are only available in version 0.8.0 and higher** |
| inverse                                              | number                                                                                                     | This function is used to "inverse" a value from ioBroker. The parameter specified the maximum of the value in ioBroker. The formula is: `Parameter - value`<br>**Example:** If the parameter field is `100`, the value 100 from ioBroker is send as 0 to HomeKit, the value 80 is send as 20 to HomeKit etc.                                                                                                                                                                                                                 |
| hue                                                  | \<none\>                                                                                                   | This function is specialized version of scaleInt with the parameters `iobroker.max=65535` and `homekit.max=360`.                                                                                                                                                                                                                                                                                                                                                                                                             |

### A note on the `script` conversion
The `script` conversion lets you write a little JavaScript snippet that converts values. It is run with `new Function`, so it has the same rights as the adapter itself: it can read files, use the network and so on. Only enter scripts you wrote or fully understand, and be careful with configurations you got from someone else. A script has to return its result directly: promises are not supported, and if it starts something asynchronous such as `fetch(...)`, it has to catch the errors itself, because an uncaught one can stop the adapter.

## Homematic Blind Actuator \ Window Covering
To integrate the Homematic Blind Actuators (like HM-LC-Bl1PBU-FM), the following settings are necessary:

* Add a service to a device
* Set Service Name to some name and service type to "WindowCovering". Service subtype could be left blank
* Enable and fill in the following characteristics:

| Characteristic Name | 1: InOut Function <br> 2: Conversion Function                             | 1: InOut Parameters <br> 2: Conversion Parameters              |
|---------------------|---------------------------------------------------------------------------|----------------------------------------------------------------|
| CurrentPosition     | 1: ioBroker.State.OnlyACK<br>2: passthrough                               | 1: _\<path to homematic object\>_.1.LEVEL<br> 2: \<empty\>     |
| PositionState       | 1: ioBroker.State.OnlyACK<br>2: HomematicDirectionToHomekitPositionState  | 1: _\<path to homematic object\>_.1.DIRECTION<br> 2: \<empty\> |
| TargetPosition      | 1: ioBroker.homematic.WindowCovering.TargetPosition<br>2: passthrough     | 1: _\<path to homematic object\>_.1.LEVEL<br> 2: \<empty\>     |

The value _\<path to Homematic object\>_ needs to be replaced with the actual path to the device (e.g., hm-rpc.0.NEQ0012345)

For more information about the Configuration, the InOut Functions and Conversion Functions, see: [Wiki](https://github.com/jensweigele/ioBroker.yahka/wiki/Configuration,-InOut-Functions-and-Conversion-Functions)

## Credits
The HAP community service and characteristic types are credited in the [NOTICE](NOTICE) file.

Want to build or change the adapter yourself? See [DEVELOPMENT.md](DEVELOPMENT.md).

<!--
	Placeholder for the next version (at the beginning of the line):
	### **WORK IN PROGRESS**
-->
## Changelog

### **WORK IN PROGRESS**
* (Tarvion) BREAKING: Requires Node.js 24, js-controller 6.0.11 and admin 8.0.1 or newer.
* (Tarvion) BREAKING: The old admin page is gone, there is a new editor for the bridge, devices and cameras.
* (Tarvion) BREAKING: Repeated services of the same type in a device need a unique subtype. Save is blocked until this is fixed.
* (Tarvion) BREAKING: Compact mode is switched off (#625).
* (Tarvion) BREAKING: Installing from a GitHub URL no longer works, please install released versions through ioBroker.
* (Tarvion) Your configuration is migrated automatically, with a backup. Pairings stay.
* (Tarvion) New editor with folders, drag and drop, device detection and validation.
* (Tarvion) Buttons to load and save the configuration as a file.
* (Tarvion) The editor offers the characteristics of the community services.
* (Tarvion) Device detection for Homematic and Shelly, including manufacturer, model and serial number.
* (Tarvion) Device names only need to be unique within their folder.
* (Tarvion) New bridge setting: put the folder names in front of the device names in HomeKit.
* (Tarvion) New "HomeKit-ID" field: a new device can take over the identity of an old one.
* (Tarvion) The availability state of a device can be converted, for example to invert `UNREACH`.
* (Tarvion) New conversion for the valve level of Homematic thermostats.
* (Tarvion) Updated HAP-NodeJS to 2.4.0.
* (Tarvion) The adapter stops cleanly and reports its connection state.
* (Tarvion) Fewer "No Response" and "out of compliance" problems: invalid values and names are no longer sent to HomeKit.
* (Tarvion) Pairing files are checked before publishing.
* (Tarvion) A port in use or a missing network at startup no longer crashes the adapter, it keeps trying.
* (Tarvion) The bridge stays offline if a bridged device cannot be created, so that the Home app doesn't forget it.
* (Tarvion) A broken camera, own device, service or characteristic no longer stops the whole start.
* (Tarvion) A broken conversion or script no longer stops the whole bridge.
* (Tarvion) Conversions with missing or wrong settings no longer write invalid numbers to ioBroker.
* (Tarvion) Changes of `true`/`false` states with a value table (`map`) now reach HomeKit, for example from door and smoke sensors.
* (Tarvion) A Homematic thermostat with an unknown mode is no longer reported as "Off".
* (Tarvion) Cameras keep their HomeKit identity when you rename them.
* (Tarvion) The "Number of Streams" of a camera now works.
* (Tarvion) The still picture of a camera works again with newer ffmpeg versions.
* (Tarvion) A missing ffmpeg no longer stops the adapter, and hanging snapshots time out.
* (Tarvion) Camera passwords no longer appear in the log.

### 1.1.6 (2025-11-11)
* (mcm1957) Standard test environment has been added.
* (tarikweiss) Re-Added ability to have 2-column layout in yahka admin.
* (tarikweiss) Dropped support for Node v18.x
* (tarikweiss) Upgraded hap-nodejs to version 2.0.2

### 1.1.5 (2025-07-09)
* (tarikweiss) Updated version of hap-nodejs library to be compatible with Node 22.

### 1.1.4 (2025-05-07)
* (tarikweiss) Improved design and order of elements, depending on screen size
* Added search bar for a device list
* Added expand/collapse buttons for a device list
* Improved distinguishing of device and group in a device list

### 1.1.3 (2025-05-03)
* (tarikweiss) Fixed various translation issues
* Fixed value saving for conversion of type "map"
* Fixed error message, when a device has a duplicate name

### 1.1.2 (2025-04-29)
* (tarikweiss) Modalized views for adding/editing devices
* Fixed issues with collapsible when closing modal
* Fixed various adapter checker issues. Thanks to @mcm1957

### 1.1.1 (2025-04-16)
* (tarikweiss) Updated GitHub build file. Try testing a build-process with GitHub.
* Updated design to be more responsive
* Restructured code a bit
* (@GermanBluefox) Updated packages

### 1.0.9 (2024-09-08)
* Corrected Admin GUI

Older changelog entries: see [CHANGELOG_OLD.md](CHANGELOG_OLD.md).

## License
The MIT License (MIT)

Copyright (c) 2016-2026 Jens Weigele (iobroker.yahka@gmail.com)

Permission is hereby granted, free of charge, to any person obtaining a copy
of this software and associated documentation files (the "Software"), to deal
in the Software without restriction, including without limitation the rights
to use, copy, modify, merge, publish, distribute, sublicense, and/or sell
copies of the Software, and to permit persons to whom the Software is
furnished to do so, subject to the following conditions:

The above copyright notice and this permission notice shall be included in
all copies or substantial portions of the Software.

THE SOFTWARE IS PROVIDED "AS IS", WITHOUT WARRANTY OF ANY KIND, EXPRESS OR
IMPLIED, INCLUDING BUT NOT LIMITED TO THE WARRANTIES OF MERCHANTABILITY,
FITNESS FOR A PARTICULAR PURPOSE AND NONINFRINGEMENT. IN NO EVENT SHALL THE
AUTHORS OR COPYRIGHT HOLDERS BE LIABLE FOR ANY CLAIM, DAMAGES OR OTHER
LIABILITY, WHETHER IN AN ACTION OF CONTRACT, TORT OR OTHERWISE, ARISING FROM,
OUT OF OR IN CONNECTION WITH THE SOFTWARE OR THE USE OR OTHER DEALINGS IN
THE SOFTWARE.
