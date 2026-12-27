// The icon of a device row: by the type of the device's first (primary) service, so that a glance at the tree tells
// a light from a thermostat. Unknown and community services get a neutral icon.
import type { SvgIcon } from "@mui/material";
import {
    AirIcon,
    BellIcon,
    BlindsIcon,
    BrightnessIcon,
    CameraIcon,
    DeviceIcon,
    DoorIcon,
    LockIcon,
    OutletIcon,
    RouterIcon,
    SensorsIcon,
    ShieldIcon,
    SpeakerIcon,
    SwitchIcon,
    ThermostatIcon,
    TvIcon,
    WarningIcon,
    WaterDropIcon,
    WidgetsIcon,
    WindowIcon,
} from "../icons";

type IconComponent = typeof SvgIcon;

const ICONS: Record<string, IconComponent> = {
    Lightbulb: DeviceIcon,
    Outlet: OutletIcon,
    Switch: SwitchIcon,
    StatelessProgrammableSwitch: SwitchIcon,
    StatefulProgrammableSwitch: SwitchIcon,
    Thermostat: ThermostatIcon,
    HeaterCooler: ThermostatIcon,
    TemperatureSensor: ThermostatIcon,
    HumiditySensor: WaterDropIcon,
    HumidifierDehumidifier: WaterDropIcon,
    Valve: WaterDropIcon,
    Faucet: WaterDropIcon,
    IrrigationSystem: WaterDropIcon,
    LeakSensor: WaterDropIcon,
    MotionSensor: SensorsIcon,
    OccupancySensor: SensorsIcon,
    ContactSensor: SensorsIcon,
    LightSensor: BrightnessIcon,
    AirQualitySensor: WarningIcon,
    CarbonMonoxideSensor: WarningIcon,
    CarbonDioxideSensor: WarningIcon,
    SmokeSensor: WarningIcon,
    WindowCovering: BlindsIcon,
    Window: WindowIcon,
    Door: DoorIcon,
    GarageDoorOpener: DoorIcon,
    LockMechanism: LockIcon,
    LockManagement: LockIcon,
    Fan: AirIcon,
    Fanv2: AirIcon,
    AirPurifier: AirIcon,
    SecuritySystem: ShieldIcon,
    Doorbell: BellIcon,
    CameraRTPStreamManagement: CameraIcon,
    Television: TvIcon,
    TelevisionSpeaker: SpeakerIcon,
    Speaker: SpeakerIcon,
    SmartSpeaker: SpeakerIcon,
    WiFiRouter: RouterIcon,
    WiFiSatellite: RouterIcon,
};

/** Picks an icon for the tree that fits the service, for example a lamp. */
export function deviceIconFor(type: unknown): IconComponent {
    if (typeof type !== "string") {
        return WidgetsIcon;
    }
    return ICONS[type.replace(/^Community: /, "")] ?? WidgetsIcon;
}
