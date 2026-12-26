const assert: typeof import('node:assert').strict = require('node:assert').strict;
const { collectStateUsages, handleStateUsagesMessage } = require('./stateUsages') as typeof import('./stateUsages');

function binding(inOutFunction: string, inOutParameters: unknown, enabled = true, name = 'On') {
    return { name, enabled, inOutFunction, inOutParameters };
}

function device(characteristics: unknown[], enabled: boolean | undefined = true, serviceEnabled?: boolean) {
    return { name: 'Lamp', enabled, availableState: 'test.0.available',
        services: [{ name: 'Switch', enabled: serviceEnabled, characteristics }] };
}

function config(...devices: unknown[]) {
    return { bridge: { devices } };
}

describe('Yahka state usages', () => {
    it('reports basic bindings and availability with exact instance locations', () => {
        const data = config(device([
            binding('ioBroker.State', 'test.0.on'),
            binding('ioBroker.State.Defered', 'test.0.deferred', true, 'Deferred'),
            binding('ioBroker.State.OnlyACK', 'test.0.ack', true, 'Ack'),
        ]));
        const answer = collectStateUsages('yahka.3', data, { lang: 'de' });
        assert.equal(answer.version, 1);
        assert.equal(answer.error, undefined);
        assert.deepEqual(answer.usages.map(u => u.id), ['test.0.available', 'test.0.on', 'test.0.deferred', 'test.0.ack']);
        assert.deepEqual(answer.usages[0].where, ['Lamp', 'Verfügbarkeit']);
        assert.deepEqual(answer.usages[0].access, ['read']);
        assert.deepEqual(answer.usages[1], {
            id: 'test.0.on', access: ['read', 'write'], where: ['Lamp', 'Switch', 'On'],
            objectId: 'system.adapter.yahka.3', link: '#tab-instances/config/system.adapter.yahka.3', active: true,
        });
    });

    it('reports multistate read/write, defaults, and merges same-ID accesses per place', () => {
        const answer = collectStateUsages('yahka.0', config(device([
            binding('ioBroker.MultiState', [
                { readState: 'test.0.level', writeState: 'test.0.command' },
                { readState: 'test.0.default' }, { readState: 'test.0.level' },
            ]),
            binding('ioBroker.MultiState', 'test.0.single', true, 'Brightness'),
        ])));
        assert.deepEqual(answer.usages.slice(1).map(u => [u.id, u.access]), [
            ['test.0.level', ['read', 'write']], ['test.0.command', ['write']],
            ['test.0.default', ['read', 'write']], ['test.0.single', ['read', 'write']],
        ]);
    });

    it('covers explicit and derived Homematic working states and dimmer level states', () => {
        const answer = collectStateUsages('yahka.0', config(device([
            binding('ioBroker.homematic.WindowCovering.TargetPosition', 'hm-rpc.0.ABC.LEVEL'),
            binding('ioBroker.homematic.WindowCovering.TargetPosition', ['hm-rpc.0.DEF.LEVEL', 'hm-rpc.0.DEF.MOVING']),
            binding('ioBroker.homematic.Dimmer.On', { levelState: 'hm-rpc.0.GHI.LEVEL' }),
            binding('ioBroker.homematic.Dimmer.Brightness', { levelState: 'hm-rpc.0.GHI.LEVEL' }, true, 'Brightness'),
        ])));
        assert.deepEqual(answer.usages.slice(1).map(u => [u.id, u.access]), [
            ['hm-rpc.0.ABC.LEVEL', ['read', 'write']], ['hm-rpc.0.ABC.WORKING', ['read']],
            ['hm-rpc.0.DEF.LEVEL', ['read', 'write']], ['hm-rpc.0.DEF.MOVING', ['read']],
            ['hm-rpc.0.GHI.LEVEL', ['read', 'write']], ['hm-rpc.0.GHI.LEVEL', ['read', 'write']],
        ]);
    });

    it('reports inactive device, service and characteristic references without false active findings', () => {
        const answer = collectStateUsages('yahka.0', config(
            device([binding('ioBroker.State', 'test.0.device')], false),
            device([binding('ioBroker.State', 'test.0.service')], true, false),
            device([binding('ioBroker.State', 'test.0.char', false)]),
            { ...device([binding('ioBroker.State', 'test.0.legacy')]), enabled: undefined },
        ), { ids: ['test.0.device', 'test.0.service', 'test.0.char', 'test.0.legacy'] });
        assert.deepEqual(answer.usages.map(u => [u.id, u.active]), [
            ['test.0.device', false], ['test.0.service', false], ['test.0.char', false], ['test.0.legacy', true],
        ]);
    });

    it('covers camera bindings and camera disabled state without scanning credentials or links', () => {
        const cameras = [
            { ...device([binding('ioBroker.State', 'test.0.motion')]), name: 'Camera', source: 'rtsp://secret' },
            { ...device([binding('ioBroker.State', 'test.0.disabled')]), enabled: false },
            { name: 'No services', enabled: true },
        ];
        const answer = collectStateUsages('yahka.1', { cameras, bridge: { devices: [] } });
        assert.deepEqual(answer.usages.map(u => [u.id, u.active]), [['test.0.motion', true], ['test.0.disabled', false]]);
        assert.equal(answer.error, undefined);
        assert.ok(!JSON.stringify(answer).includes('secret'));
    });

    it('does not interpret constant strings, conversion source, or service links as references', () => {
        const data = config({
            ...device([binding('const', 'test.0.constant'), {
                ...binding('ioBroker.State', 'test.0.real'), conversionParameters: 'test.0.script',
            }, binding('ioBroker.State', '')]),
            availableState: '',
        });
        (data.bridge.devices[0] as any).services[0].linkTo = 'test.0.serviceLink';
        assert.deepEqual(collectStateUsages('yahka.0', data).usages.map(u => u.id), ['test.0.real']);
        assert.deepEqual(collectStateUsages('yahka.0', data, { ids: [] }).usages, []);
        assert.deepEqual(collectStateUsages('yahka.0', data, { ids: ['test.0.re'] }).usages, []);
    });

    it('returns partial results and a generic error for malformed or unknown bindings', () => {
        const answer = collectStateUsages('yahka.0', config(null, device([
            binding('unknown.secret', 'test.0.secret'),
            binding('ioBroker.State', { bad: 'secret' }),
            binding('ioBroker.State', 'test.0.good'),
        ])));
        assert.ok(answer.error);
        assert.deepEqual(answer.usages.map(u => u.id), ['test.0.available', 'test.0.good']);
        assert.ok(!JSON.stringify(answer).includes('secret'));
        assert.ok(collectStateUsages('yahka.0', undefined).error);
        assert.ok(collectStateUsages('yahka.0', config(), { ids: 42 as any }).error);
    });

    it('returns a single callback using the real runtime message handler without starting HomeKit', () => {
        const data = config(device([binding('ioBroker.State', 'test.0.missing')]));
        const sent: any[][] = [];
        const adapter = {
            namespace: 'yahka.2', config: data, sendTo: (...args: any[]) => sent.push(args),
        } as unknown as ioBroker.Adapter;
        assert.equal(handleStateUsagesMessage(adapter, { command: 'getStateUsages', from: 'system.adapter.admin.0',
            message: { ids: ['test.0.missing'] }, callback: { id: 1 } } as ioBroker.Message), true);
        assert.equal(sent.length, 1);
        assert.deepEqual(sent[0], ['system.adapter.admin.0', 'getStateUsages',
            collectStateUsages('yahka.2', data, { ids: ['test.0.missing'] }), { id: 1 }]);
        handleStateUsagesMessage(adapter, { command: 'getStateUsages' } as ioBroker.Message);
        assert.equal(handleStateUsagesMessage(adapter, { command: 'send' } as ioBroker.Message), false);
        assert.equal(sent.length, 1);
    });
});
