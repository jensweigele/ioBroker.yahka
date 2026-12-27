import { describe, it } from "mocha";
import { expect } from "chai";
import { Accessory, Characteristic, Service, uuid } from "@homebridge/hap-nodejs";
import { importHAPCommunityTypesAndFixes } from "./community-types";
import type { THapCharacteristicRegistry, THapServiceRegistry } from "../lib/interfaces";
import { YahkaServiceInitializer } from "./service";
import { createFakeFactory, createFakeLogger } from "../../test/helpers/helpers";

importHAPCommunityTypesAndFixes();

function setup() {
    const factory = createFakeFactory();
    const logger = createFakeLogger();
    const init = new YahkaServiceInitializer(factory, logger);
    const acc = new Accessory("Test", uuid.generate("test"));
    return { factory, logger, init, acc };
}

const svc = (type: string, extra: any = {}): any => ({ name: type, type, subType: "", characteristics: [], ...extra });
const nonInfoServices = (acc: Accessory) => acc.services.filter(s => s.UUID !== Service.AccessoryInformation.UUID);

describe("a conversion without a result", () => {
    it("ends an on/off value as in 1.1.x and leaves a number alone", async () => {
        const { factory, init, acc } = setup();
        const notify: Array<(value: unknown) => void> = [];
        factory.CreateBinding = (_config: unknown, onChange: (value: unknown) => void) => {
            notify.push(onChange);
            return {
                conversion: { toHomeKit: (v: unknown) => (v === "off" ? undefined : v), toIOBroker: (v: unknown) => v },
                inOut: {
                    fromIOBroker: (cb: (error: unknown, value: unknown) => void) => cb(null, "off"),
                    toIOBroker: (_v: unknown, cb: () => void) => cb(),
                },
            };
        };
        const characteristics = ["On", "Brightness"].map(name => ({ name, enabled: true }));
        init.initServices(acc, [svc("Lightbulb", { characteristics })]);
        const light = acc.getService(Service.Lightbulb)!;
        const on = light.getCharacteristic(Characteristic.On);
        const brightness = light.getCharacteristic(Characteristic.Brightness);

        notify[0](true);
        notify[1](40);
        expect([on.value, brightness.value]).to.deep.equal([true, 40]);
        expect(await on.handleGetRequest()).to.equal(false);
        notify[0](true);
        notify[0]("off");
        notify[1]("off");
        expect([on.value, brightness.value]).to.deep.equal([false, 40]);
    });
});

describe("YahkaServiceInitializer", () => {
    describe("legacy service type renames (config object is mutated in place)", () => {
        const renames: Array<[string, string]> = [
            ["BatteryType", "Battery"],
            ["BatteryService", "Battery"],
            ["Slat", "Slats"],
        ];
        for (const [oldName, newName] of renames) {
            it(`${oldName} -> ${newName}`, () => {
                const { init, acc } = setup();
                const cfg = svc(oldName);
                init.initServices(acc, [cfg]);
                expect(cfg.type).to.equal(newName);
                expect(nonInfoServices(acc).map(s => s.UUID)).to.deep.equal([
                    (Service as unknown as THapServiceRegistry)[newName].UUID,
                ]);
            });
        }
    });

    for (const type of ["", undefined]) {
        it(`a service with the type ${JSON.stringify(type)} is skipped with one message; the others are added`, () => {
            const { init, acc, logger, factory } = setup();
            const on = { name: "On", enabled: true, inOutFunction: "const", inOutParameters: "x" };
            const bad = svc("Switch", { type, name: "Bad", subType: "b", characteristics: [on] });
            init.initServices(acc, [svc("Lightbulb"), bad, svc("Outlet")]);
            expect(nonInfoServices(acc).map(s => s.UUID)).to.deep.equal([Service.Lightbulb.UUID, Service.Outlet.UUID]);
            expect(logger.messages.error).to.deep.equal([
                `device "Test": service "Bad" has no valid service type ("${type ?? ""}") and is skipped. Choose a service type for it or remove it.`,
            ]);
            expect(factory.calls).to.have.length(0);
        });
    }

    const probe = (subTypes: string[]) => {
        const { init, acc, logger } = setup();
        const on = { name: "On", enabled: true, inOutFunction: "const", inOutParameters: "x" };
        init.initServices(
            acc,
            subTypes.map((st, i) => svc("Lightbulb", { name: `L${i}`, subType: st, characteristics: [on] })),
        );
        return { errors: logger.messages.error, count: nonInfoServices(acc).length, services: nonInfoServices(acc) };
    };

    it("a repeated type that HAP rejects is skipped with a plain message naming device, service and type", () => {
        for (const c of [
            ["x", ""],
            ["a", "b", "b"],
            ["a", "b", ""],
        ]) {
            const { errors, count, services } = probe(c);
            expect(errors, JSON.stringify(c)).to.have.length(1);
            expect(errors[0]).to.equal(
                `device "Test": service "L${c.length - 1}" (Lightbulb) needs a unique subtype and is skipped; HomeKit cannot tell two Lightbulb services apart. Give it a unique subtype or remove it.`,
            );
            expect(count).to.equal(c.length - 1);
            expect(services.map(s => s.subtype)).to.deep.equal(c.slice(0, -1));
        }
    });

    it("the first of two services with a clashing subtype stays exactly as it is alone", () => {
        const snapshot = (subTypes: string[]) =>
            probe(subTypes).services.map(s => ({
                name: s.displayName,
                subtype: s.subtype,
                characteristics: s.characteristics.map(c => [c.UUID, c.value]),
            }));
        expect(snapshot(["a", ""])).to.deep.equal(snapshot(["a"]));
    });

    it("a repeated type without a clash is accepted (the empty or same subType is merged into the first service)", () => {
        for (const [subTypes, count] of [
            [["", "x"], 2],
            [["", ""], 1],
            [["x", "x"], 1],
        ] as Array<[string[], number]>) {
            const result = probe(subTypes);
            expect([result.errors, result.count]).to.deep.equal([[], count]);
        }
    });

    it("disabled services are skipped", () => {
        const { init, acc, logger } = setup();
        init.initServices(acc, [svc("Switch", { enabled: false })]);
        expect(nonInfoServices(acc)).to.have.length(0);
        expect(logger.messages.debug.some(m => m.includes("is disabled"))).to.equal(true);
    });

    it('community characteristics are found under "Community: <Name>"', () => {
        const { init, acc, factory } = setup();
        const watts = {
            name: "Community: Watts",
            enabled: true,
            customCharacteristic: true,
            inOutFunction: "ioBroker.State",
            inOutParameters: "a.b",
            conversionFunction: "round",
        };
        init.initServices(acc, [
            svc("Outlet", {
                characteristics: [
                    { name: "On", enabled: true, inOutFunction: "const", inOutParameters: "true" },
                    watts,
                ],
            }),
        ]);
        const outlet = acc.getService(Service.Outlet);
        expect((Characteristic as unknown as THapCharacteristicRegistry)["Community: Watts"]).to.not.equal(undefined);
        expect(
            outlet!.characteristics.some(
                c =>
                    c.UUID === new (Characteristic as unknown as THapCharacteristicRegistry)["Community: Watts"]().UUID,
            ),
        ).to.equal(true);
        expect(factory.calls.map(c => c.name)).to.deep.equal(["On", "Community: Watts"]);
    });

    it("disabled characteristics are skipped; enabled ones get a binding from the factory", () => {
        const { init, acc, factory } = setup();
        init.initServices(acc, [
            svc("Lightbulb", {
                characteristics: [
                    { name: "On", enabled: true, inOutFunction: "const", inOutParameters: "x" },
                    { name: "Saturation", enabled: false },
                ],
            }),
        ]);
        expect(factory.calls.map(c => c.name)).to.deep.equal(["On"]);
        const bulb = acc.getService(Service.Lightbulb);
        expect(bulb!.testCharacteristic(Characteristic.Saturation)).to.equal(false);
    });

    it("characteristic properties are applied with setProps", () => {
        const { init, acc } = setup();
        init.initServices(acc, [
            svc("Thermostat", {
                characteristics: [
                    {
                        name: "TargetTemperature",
                        enabled: true,
                        inOutFunction: "const",
                        inOutParameters: "20",
                        properties: { minValue: 5, maxValue: 30, minStep: 0.5 },
                    },
                ],
            }),
        ]);
        const props = acc.getService(Service.Thermostat)!.getCharacteristic(Characteristic.TargetTemperature).props;
        expect([props.minValue, props.maxValue, props.minStep]).to.deep.equal([5, 30, 0.5]);
    });

    it("same service type with different subtypes creates separate services; isPrimary/isHidden are applied", () => {
        const { init, acc } = setup();
        init.initServices(acc, [
            svc("Switch", { name: "S1", subType: "one", isPrimary: true }),
            svc("Switch", { name: "S2", subType: "two", isHidden: true }),
        ]);
        const switches = acc.services.filter(s => s.UUID === Service.Switch.UUID);
        expect(switches.map(s => s.subtype)).to.deep.equal(["one", "two"]);
        expect(switches[0].isPrimaryService).to.equal(true);
        expect(switches[1].isHiddenService).to.equal(true);
    });

    describe("linkTo", () => {
        it("is resolved by service name: the target gets the configured service as linked service", () => {
            const { init, acc } = setup();
            init.initServices(acc, [
                svc("Lightbulb", { name: "Light", subType: "l" }),
                svc("Switch", { name: "Sw", subType: "s", linkTo: "Light" }),
            ]);
            const light = acc.getService(Service.Lightbulb);
            expect(light!.linkedServices.map(s => s.UUID)).to.deep.equal([Service.Switch.UUID]);
        });

        it("missing target logs an error and does not throw", () => {
            const { init, acc, logger } = setup();
            init.initServices(acc, [svc("Switch", { name: "Sw", subType: "s", linkTo: "Nope" })]);
            expect(logger.messages.error).to.have.length(1);
            expect(logger.messages.error[0]).to.contain("unable to establish link between Nope and Sw");
        });

        it("empty or null linkTo is ignored", () => {
            const { init, acc, logger } = setup();
            init.initServices(acc, [svc("Switch", { linkTo: "" }), svc("Outlet", { linkTo: null })]);
            expect(logger.messages.error).to.have.length(0);
        });
    });

    describe("availableState", () => {
        it("creates a dummy ioBroker.State binding for a non-blank availableState", () => {
            const { init, acc, factory } = setup();
            init.initServices(acc, [svc("Switch")], "shelly.0.x.online");
            expect(factory.calls).to.have.length(1);
            expect(factory.calls[0]).to.deep.equal({
                name: "Dummy",
                enabled: true,
                customCharacteristic: true,
                properties: [],
                inOutFunction: "ioBroker.State",
                inOutParameters: "shelly.0.x.online",
            });
        });

        it("blank / null / undefined availableState creates nothing", () => {
            for (const value of ["", "   ", null, undefined]) {
                const { init, acc, factory } = setup();
                init.initServices(acc, [svc("Switch")], value as any);
                expect(factory.calls).to.have.length(0);
            }
        });
    });
});
