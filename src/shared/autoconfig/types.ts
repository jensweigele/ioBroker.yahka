// Types of the pure detection-to-HomeKit mapping module.
//
// The @iobroker/type-detector types are mirrored structurally (no import, so this module stays free of ioBroker
// dependencies and can run in the admin browser bundle and in plain mocha tests).
import type { Configuration } from "../config/types";

/** A state the detector found. Only the fields yahka needs. */
export interface IDetectedState {
    /** detector state name, e.g. SET, ACTUAL, MODE, STOP */
    name: string;

    /** object id; empty or missing when the detector found no state for this name */
    id?: string;
    role?: unknown;
    type?: string;
    write?: boolean;
    required?: boolean;
    indicator?: boolean;
    [key: string]: unknown;
}

/** A detected state that really exists. */
export type IFoundState = IDetectedState & { id: string };

/** A function the detector found, for example a lamp. */
export interface IDetectedControl {
    /** result type (`blind`, not the pattern key `blinds`) */
    type: string;
    states: IDetectedState[];
}

export interface IObjectCommon {
    name?: string | Record<string, string>;
    role?: string;
    type?: string;
    read?: boolean;
    write?: boolean;
    min?: number;
    max?: number;
    step?: number;
    unit?: string;
    states?: Record<string, unknown> | string[];
    [key: string]: unknown;
}

/** The parts of an ioBroker object yahka needs for its suggestions. */
export interface IObjectInfo {
    _id?: string;
    type?: string;
    common?: IObjectCommon;
    native?: Record<string, unknown>;
    [key: string]: unknown;
}

export type TObjectMap = Record<string, IObjectInfo>;

export type TSocketKind = "Switch" | "Outlet" | "Lightbulb";

export interface IProposeOptions {
    /** object id (state, channel or device) -> room name; used for `groupString` */
    rooms?: Record<string, string>;

    /** HomeKit service for relays (detector type `socket`), default `Switch` */
    socketKind?: TSocketKind;

    /** current values of the states `shellyValueIds` and `identityValueIds` name (id -> value); a missing entry means unknown */
    values?: Record<string, unknown>;
}

export type TProposalStatus = "ok" | "partial" | "unsupported";

/** Notes that mark a suggestion as incomplete. All others are only information. */
export const PARTIAL_NOTES: readonly string[] = ["mode-not-switchable", "non-boolean-state"];

/** Notes for which a suggestion is not preselected. */
export const UNCHECKED_NOTES: readonly string[] = [
    "relay-in-cover-device",
    "internal-sensor",
    "addon-sensor",
    "cover-in-relay-mode",
    "mode-unknown",
    "position-unknown",
];

export interface IMissingCharacteristic {
    /** index into `IProposal.services` */
    serviceIndex: number;
    serviceType: string;
    characteristic: string;

    /** detector state names that would have provided it, for the manual pick hint */
    hint: string[];
}

export type ICharacteristic = Configuration.ICharacteristicConfig;
export type IService = Configuration.IServiceConfig;

/** The state that tells whether the device can be reached, with its conversion. */
export interface IProposalAvailability {
    state: string;
    conversion?: "invert";
}

/** What is known about the hardware of a new device. */
export interface IDeviceIdentity {
    manufacturer: string;
    model: string;
    serial: string;

    /** `x.y.z` or empty */
    firmware: string;
}

/**
 * A suggestion for a new device, made from what the detector found. The user can check and change it before it is added.
 */
export interface IProposal extends IDeviceIdentity {
    /**
     * stable key for the UI: `<deviceId>|main` for the device itself, `<channel id>|<service type>` for its other
     * parts, `<deviceId>|unsupported` when nothing fits
     */
    key: string;
    deviceId: string;

    /** editable; `applyProposals` makes it unique */
    name: string;

    /** room for `groupString`, editable */
    room: string;
    category: number;
    status: TProposalStatus;

    /** informational and partial notes, e.g. `lossy-mode`, `mode-not-switchable`, `relay-in-cover-device` */
    notes: string[];
    missing: IMissingCharacteristic[];
    services: IService[];

    /** detector types this proposal came from */
    detectedTypes: string[];

    /** set when the device has a state that tells whether it is reachable (never for battery-powered devices) */
    availability?: IProposalAvailability;

    /** every state id the proposal reads or writes (for the "already configured" badge) */
    stateIds: string[];

    /** ok and not flagged unchecked: the wizard's default checkbox */
    defaultChecked: boolean;

    /** relay proposals only */
    socketKind?: TSocketKind;

    /** relay proposals only: OutletInUse, added by `setSocketKind(p, 'Outlet')` */
    outletInUse?: ICharacteristic;
}

export interface IBuildResult {
    characteristics: ICharacteristic[];

    /** additional services (e.g. the HumiditySensor of a temperature sensor with a SECOND state) */
    extraServices?: Array<{
        type: string;
        characteristics: ICharacteristic[];
    }>;
    notes: string[];

    /** relays only: OutletInUse, kept aside so the service kind can be switched to Outlet later */
    outletInUse?: ICharacteristic;
}
