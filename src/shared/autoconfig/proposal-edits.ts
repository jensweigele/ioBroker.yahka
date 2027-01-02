// What the wizard may change on a proposal. Every function returns a new object.
import { SOCKET_KINDS } from "./rules";
import { boundChar, stateOf, upsert } from "./helpers";
import { finalize } from "./proposal-build";
import type { IProposal, TSocketKind } from "./types";

/** True when the suggestion can be added as it is. */
export function isComplete(p: IProposal): boolean {
    return p.services.length > 0 && p.missing.length === 0 && p.status !== "unsupported";
}

const clone = <T>(v: T): T => JSON.parse(JSON.stringify(v));

/** Lets the user choose how a relay appears in the Home app: as a switch, an outlet or a lamp. */
export function setSocketKind(p: IProposal, kind: TSocketKind): IProposal {
    if (!p.socketKind) {
        return p;
    }
    const next = clone(p);
    const from = SOCKET_KINDS[p.socketKind].service;
    const to = SOCKET_KINDS[kind];
    next.services = next.services.map(s => {
        if (s.type !== from) {
            return s;
        }
        const chars = s.characteristics.filter(c => c.name !== "OutletInUse");
        if (kind === "Outlet" && next.outletInUse) {
            upsert(chars, next.outletInUse);
        }
        return { ...s, type: to.service, characteristics: chars };
    });
    next.socketKind = kind;
    if (next.services[0]?.type === to.service) {
        next.category = to.category;
    }
    return finalize(next);
}

/** Uses the state the user picked for something the detection did not find. */
export function pickState(p: IProposal, serviceIndex: number, characteristic: string, stateId: string): IProposal {
    const next = clone(p);
    const service = next.services[serviceIndex];
    if (!service) {
        return p;
    }
    upsert(service.characteristics, boundChar(characteristic, stateOf(stateId)));
    next.missing = next.missing.filter(m => !(m.serviceIndex === serviceIndex && m.characteristic === characteristic));
    return finalize(next);
}

/** Removes a service the user does not want or cannot complete. */
export function removeService(p: IProposal, serviceIndex: number): IProposal {
    const next = clone(p);
    next.services.splice(serviceIndex, 1);
    next.missing = next.missing
        .filter(m => m.serviceIndex !== serviceIndex)
        .map(m => (m.serviceIndex > serviceIndex ? { ...m, serviceIndex: m.serviceIndex - 1 } : m));
    return finalize(next);
}
