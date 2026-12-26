// The contract is available in ioBroker's typings from js-controller 8.0.1.
// Local types keep the adapter compatible with its supported older controllers.
type Access = 'read' | 'write';

export interface StateUsagesRequest {
    ids?: string[];
    lang?: string;
}

export interface StateUsage {
    id: string;
    access: Access[];
    where: string[];
    objectId: string;
    link: string;
    active: boolean;
}

export interface StateUsagesAnswer {
    version: 1;
    usages: StateUsage[];
    error?: string;
}

type ConfigRecord = Record<string, unknown>;

function record(value: unknown): value is ConfigRecord {
    return value !== null && typeof value === 'object' && !Array.isArray(value);
}

function name(value: ConfigRecord, fallback: string): string {
    return typeof value.name === 'string' && value.name.trim() ? value.name : fallback;
}

function isId(value: unknown): value is string {
    return typeof value === 'string' && value.trim().length > 0;
}

/** Collect the configured bindings without starting HomeKit, accessing states or executing conversions. */
export function collectStateUsages(instance: string, config: unknown, request: StateUsagesRequest = {}): StateUsagesAnswer {
    const usages: StateUsage[] = [];
    let incomplete = false;
    const ids = request?.ids;
    if (ids !== undefined && (!Array.isArray(ids) || ids.some(id => typeof id !== 'string'))) {
        return { version: 1, usages, error: 'Invalid state ID filter' };
    }
    const wanted = ids === undefined ? null : new Set(ids);
    const objectId = `system.adapter.${instance}`;
    const link = `#tab-instances/config/${objectId}`;
    const de = request?.lang === 'de';
    const labels = de
        ? { device: 'Gerät', camera: 'Kamera', service: 'Dienst', characteristic: 'Merkmal', availability: 'Verfügbarkeit' }
        : { device: 'Device', camera: 'Camera', service: 'Service', characteristic: 'Characteristic', availability: 'Availability' };

    function inspectDevices(devices: unknown, camera: boolean): void {
        if (devices === undefined) return;
        if (!Array.isArray(devices)) {
            incomplete = true;
            return;
        }
        devices.forEach((device, deviceIndex) => {
            if (!record(device)) {
                incomplete = true;
                return;
            }
            // Match Yahka's runtime: a bridge device is enabled unless explicitly false;
            // a camera and a characteristic need an enabled value.
            const deviceActive = camera ? Boolean(device.enabled) : device.enabled !== false;
            const deviceName = name(device, `${camera ? labels.camera : labels.device} ${deviceIndex + 1}`);
            if (!camera && Array.isArray(device.services) && isId(device.availableState)) {
                add(device.availableState, ['read'], [deviceName, labels.availability], deviceActive);
            }
            if (device.services == null) return;
            if (!Array.isArray(device.services)) {
                incomplete = true;
                return;
            }
            device.services.forEach((service, serviceIndex) => {
                if (!record(service)) {
                    incomplete = true;
                    return;
                }
                const serviceActive = deviceActive && service.enabled !== false;
                const serviceName = name(service, `${labels.service} ${serviceIndex + 1}`);
                if (!Array.isArray(service.characteristics)) {
                    if (serviceActive) incomplete = true;
                    return;
                }
                service.characteristics.forEach((characteristic, characteristicIndex) => {
                    if (!record(characteristic)) {
                        incomplete = true;
                        return;
                    }
                    const active = serviceActive && Boolean(characteristic.enabled);
                    const where = [deviceName, serviceName, name(characteristic, `${labels.characteristic} ${characteristicIndex + 1}`)];
                    // Combine read/write access for a single ID within the same binding.
                    const references = new Map<string, Set<Access>>();
                    function use(id: unknown, ...access: Access[]): void {
                        if (!isId(id)) return;
                        let entry = references.get(id);
                        if (!entry) references.set(id, entry = new Set());
                        access.forEach(value => entry.add(value));
                    }
                    const parameters = characteristic.inOutParameters;
                    switch (characteristic.inOutFunction) {
                        case 'ioBroker.State':
                        case 'ioBroker.State.Defered':
                        case 'ioBroker.State.OnlyACK':
                            use(parameters, 'read', 'write');
                            if (active && parameters != null && typeof parameters !== 'string') incomplete = true;
                            break;
                        case 'ioBroker.MultiState':
                            if (typeof parameters === 'string') {
                                use(parameters, 'read', 'write');
                            } else if (Array.isArray(parameters)) {
                                for (const entry of parameters) {
                                    if (!record(entry) || !('readState' in entry)) {
                                        if (active) incomplete = true;
                                        continue;
                                    }
                                    if (active && !isId(entry.readState)) incomplete = true;
                                    use(entry.readState, 'read');
                                    use(entry.writeState || entry.readState, 'write');
                                    if (active && entry.writeState && !isId(entry.writeState)) incomplete = true;
                                }
                            } else if (active && parameters != null) {
                                incomplete = true;
                            }
                            break;
                        case 'ioBroker.homematic.WindowCovering.TargetPosition': {
                            const position = Array.isArray(parameters) ? parameters[0] : parameters;
                            if (isId(position)) {
                                use(position, 'read', 'write');
                                const working = Array.isArray(parameters) && parameters.length >= 2
                                    ? parameters[1]
                                    : [...position.split('.').slice(0, -1), 'WORKING'].join('.');
                                use(working, 'read');
                                if (active && !isId(working)) incomplete = true;
                            } else if (active && parameters != null && parameters !== '') {
                                incomplete = true;
                            }
                            break;
                        }
                        case 'ioBroker.homematic.Dimmer.On':
                        case 'ioBroker.homematic.Dimmer.Brightness':
                            if (record(parameters)) use(parameters.levelState, 'read', 'write');
                            else if (active && parameters != null) incomplete = true;
                            break;
                        case 'const':
                        case undefined:
                        case '':
                            break;
                        default:
                            if (active) incomplete = true;
                    }
                    for (const [id, access] of references) add(id, [...access], where, active);
                });
            });
        });
    }

    function add(id: string, access: Access[], where: string[], active: boolean): void {
        if (!wanted || wanted.has(id)) usages.push({ id, access, where, objectId, link, active });
    }

    if (!record(config)) {
        incomplete = true;
    } else {
        if (record(config.bridge)) inspectDevices(config.bridge.devices, false);
        else if (config.bridge !== undefined) incomplete = true;
        inspectDevices(config.cameras, true);
    }
    return incomplete
        ? { version: 1, usages, error: 'Some Yahka bindings could not be read' }
        : { version: 1, usages };
}

/** Answer only StateUsages messages, leaving unrelated messages to the adapter. */
export function handleStateUsagesMessage(adapter: ioBroker.Adapter, obj: ioBroker.Message): boolean {
    if (obj?.command !== 'getStateUsages') return false;
    if (obj.callback) {
        adapter.sendTo(obj.from, obj.command,
            collectStateUsages(adapter.namespace, adapter.config, (obj.message || {}) as StateUsagesRequest), obj.callback);
    }
    return true;
}
