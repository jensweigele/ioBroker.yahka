/**
 * The detected Homematic IP thermostat mode end to end: proposal -> HAP characteristic -> ioBroker reads and writes.
 */
import { afterEach, beforeEach, describe, it } from "mocha";
import { expect } from "chai";
import sinon from "sinon";
import { Accessory, AccessoryEventTypes, Characteristic, Service, uuid } from "@homebridge/hap-nodejs";
import "../../functions/register";
import { YahkaServiceInitializer } from "../../homekit/service";
import { propose } from ".";
import { detectAll, loadObjects } from "../../../test/helpers/autoconfig.detect";
import { TIOBrokerAdapter, createAdapterMock, createFakeLogger, makeTempDir } from "../../../test/helpers/helpers";

const CHANNEL = "hm-rpc.2.INT0000001.1";
const READ = `${CHANNEL}.SET_POINT_MODE`;
const WRITE = `${CHANNEL}.CONTROL_MODE`;

const tick = async (): Promise<void> => {
    await new Promise(r => setImmediate(r));
    await new Promise(r => setImmediate(r));
};

describe("detected Homematic IP thermostat mode", () => {
    let writes: Array<[string, unknown, boolean]>;
    let states: Record<string, any>;
    let reads: string[];
    let subscriptions: string[];

    beforeEach(() => {
        writes = [];
        reads = [];
        subscriptions = [];
        states = { [READ]: { val: 1, ack: true } };
    });
    afterEach(() => sinon.restore());

    function setup() {
        const objects = loadObjects("hmip-heating-group");
        const [proposal] = propose(
            detectAll(objects).flatMap(d => d.controls),
            objects,
        );
        const { adapter } = createAdapterMock({});
        const a = adapter as any;
        const copy = (id: string): any => (states[id] ? { ...states[id] } : null);
        a.subscribeForeignStatesAsync = (id: string) => {
            subscriptions.push(id);
            return Promise.resolve();
        };
        a.getForeignStateAsync = (id: string) => {
            reads.push(id);
            return Promise.resolve(copy(id));
        };
        a.getForeignState = (id: string, cb: any) => {
            reads.push(id);
            setImmediate(() => cb(null, copy(id)));
        };
        a.setForeignState = (id: string, val: unknown, ack: boolean, cb: any) => {
            writes.push([id, val, ack]);
            cb(null);
        };
        const logger = createFakeLogger();
        const accessory = new Accessory("Test", uuid.generate("thermostat-mode"));
        const warnings: string[] = [];
        accessory.on(AccessoryEventTypes.CHARACTERISTIC_WARNING, w => warnings.push(w.message));
        const factory = new TIOBrokerAdapter(a, makeTempDir());
        new YahkaServiceInitializer(factory, logger).initServices(accessory, structuredClone(proposal.services));
        const mode = accessory
            .getService(Service.Thermostat)!
            .getCharacteristic(Characteristic.TargetHeatingCoolingState);
        const change = async (val: number): Promise<void> => {
            states[READ] = { val, ack: true };
            a.stateChangeHandler(READ, copy(READ));
            await tick();
        };
        return { adapter: a, mode, logger, warnings, change };
    }

    it(`never reads or subscribes to CONTROL_MODE; a missing CONTROL_MODE causes no warning`, async () => {
        const { adapter, mode, logger, warnings } = setup();
        await tick();
        await mode.handleGetRequest();
        await mode.handleSetRequest(3);
        expect(subscriptions).to.include(READ).and.not.include(WRITE);
        expect(reads).to.include(READ).and.not.include(WRITE);
        expect(warnings).to.deep.equal([]);
        expect(logger.messages.warn).to.deep.equal([]);
        expect(adapter.log.warn.args).to.deep.equal([]);
        expect(adapter.log.error.args).to.deep.equal([]);
    });

    it("a mode that is not known yet is not sent to HomeKit as Off", async () => {
        states = {};
        const { mode, logger, warnings, change } = setup();
        await tick();
        // Off is not offered: HAP would warn about it
        expect(await mode.handleGetRequest()).to.equal(1);
        expect(warnings).to.deep.equal([]);
        expect(logger.messages.warn).to.deep.equal([]);
        await change(0);
        expect(mode.value).to.equal(3);
    });

    it("until SET_POINT_MODE reports the new mode a read shows the old one; the report then stays", async () => {
        const { mode, change } = setup();
        await tick();
        await mode.handleSetRequest(3);
        expect(mode.value).to.equal(3);
        // nothing reported (yet, or ever): the read shows what the thermostat really does
        expect(await mode.handleGetRequest()).to.equal(1);
        expect(mode.value).to.equal(1);
        await change(0);
        expect(mode.value).to.equal(3);
        expect(await mode.handleGetRequest()).to.equal(3);
    });

    it("a repeated old value after a rejected change is not pushed; the next read corrects HomeKit", async () => {
        const { mode, change } = setup();
        await tick();
        await mode.handleSetRequest(3);
        await change(1);
        // ioBroker.MultiState drops an unchanged value, so HomeKit still shows the requested mode
        expect(mode.value).to.equal(3);
        expect(await mode.handleGetRequest()).to.equal(1);
        expect(mode.value).to.equal(1);
    });

    it("HomeKit writes go to CONTROL_MODE only (Auto = 0, Heat = 1)", async () => {
        const { mode } = setup();
        await tick();
        await mode.handleSetRequest(3);
        await mode.handleSetRequest(1);
        expect(writes).to.deep.equal([
            [WRITE, 0, false],
            [WRITE, 1, false],
        ]);
    });

    it("writes even when SET_POINT_MODE already shows that mode (no value comparison, unlike ioBroker.State)", async () => {
        const { mode } = setup();
        await tick();
        await mode.handleSetRequest(1);
        expect(writes).to.deep.equal([[WRITE, 1, false]]);
    });

    it("changes of SET_POINT_MODE reach HomeKit", async () => {
        const { mode, change, warnings } = setup();
        await tick();
        expect(mode.value).to.equal(1);
        await change(0);
        expect(mode.value).to.equal(3);
        expect(await mode.handleGetRequest()).to.equal(3);
        await change(1);
        expect(mode.value).to.equal(1);
        expect(writes).to.deep.equal([]);
        expect(warnings).to.deep.equal([]);
    });
});
