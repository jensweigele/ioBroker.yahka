import { cleanup, fireEvent, render, screen, within } from "@testing-library/react";
import { afterEach, describe, expect, it } from "vitest";
import DeviceTree from "../../components/DeviceTree";
import { chooseFunction, functionMenuByLabel, makeHost, selectEntry, mountCards } from "../../../test/harness";
import { clone, fixture } from "../../../test/helpers";

afterEach(cleanup);

const char = (name: string): HTMLElement => screen.getByTestId(`yahka-char-${name}`);

const IGNORED = ["HomematicDirectionToHomekitPositionState", "HomematicControlModeToHomekitHeatingCoolingState"];

function native(conversionFunction: string, conversionParameters: unknown): Record<string, any> {
    const config = fixture("b-typical-bridge.v1.expected") as Record<string, any>;
    config.bridge.devices = [
        {
            configType: "customdevice",
            name: "Test",
            enabled: true,
            services: [
                {
                    name: "Test",
                    type: "Thermostat",
                    subType: "",
                    characteristics: [
                        {
                            name: "TargetHeatingCoolingState",
                            enabled: true,
                            inOutFunction: "const",
                            inOutParameters: "1",
                            conversionFunction,
                            conversionParameters,
                        },
                    ],
                },
            ],
        },
    ];
    return config;
}

describe.each(IGNORED)("ignored conversion parameter: %s", conversionFunction => {
    it("shows no parameter editor and keeps a stored parameter through edits of other fields", () => {
        const { Host, handle } = makeHost(
            DeviceTree,
            "bridge.devices",
            native(conversionFunction, "hm-rpc.0.A.1.MODE"),
        );
        render(<Host />);
        selectEntry("Test");
        mountCards();
        // the conversion select is shown, but no state field belongs to it (the inOut `const` editor has a `Value` field)
        expect(within(char("TargetHeatingCoolingState")).queryAllByLabelText("State")).toHaveLength(0);
        expect(handle.onChange).not.toHaveBeenCalled();
        // edit another field of the same characteristic (the inOut constant)
        const value = within(char("TargetHeatingCoolingState")).getByLabelText("Value", { selector: "input" });
        fireEvent.change(value, { target: { value: "3" } });
        const saved = handle.save().bridge.devices[0].services[0].characteristics[0];
        expect(saved.inOutParameters).toBe(3);
        expect(saved.conversionFunction).toBe(conversionFunction);
        expect(saved.conversionParameters).toBe("hm-rpc.0.A.1.MODE");
    });

    it("switching the conversion away and back keeps the parameter (only the function key changes)", () => {
        const { Host, handle } = makeHost(
            DeviceTree,
            "bridge.devices",
            native(conversionFunction, "hm-rpc.0.A.1.MODE"),
        );
        render(<Host />);
        selectEntry("Test");
        mountCards();
        const characteristic = (): Record<string, any> =>
            handle.current().bridge.devices[0].services[0].characteristics[0];
        chooseFunction(functionMenuByLabel(char("TargetHeatingCoolingState"), "Conversion"), /Pass through/);
        expect(characteristic().conversionFunction).toBe("passthrough");
        expect(characteristic().conversionParameters).toBe("hm-rpc.0.A.1.MODE");
        chooseFunction(
            functionMenuByLabel(char("TargetHeatingCoolingState"), "Conversion"),
            /HomematicControlModeToHomekitHeatingCoolingState/,
        );
        expect(characteristic().conversionFunction).toBe("HomematicControlModeToHomekitHeatingCoolingState");
        expect(characteristic().conversionParameters).toBe("hm-rpc.0.A.1.MODE");
    });
});

describe("MultiState onlyAcknowledged", () => {
    const rows = (): unknown[] => [
        { readState: "a.b.c", writeState: "a.b.d", onlyAcknowledged: true },
        { readState: "e.f.g", onlyAcknowledged: false },
        { readState: "h.i.j", futureKey: 1 },
        { writeState: "k.l.m" },
    ];
    const open = (): ReturnType<typeof makeHost>["handle"] => {
        const config = native("passthrough", undefined);
        const c = config.bridge.devices[0].services[0].characteristics[0];
        c.inOutFunction = "ioBroker.MultiState";
        c.inOutParameters = rows();
        const { Host, handle } = makeHost(DeviceTree, "bridge.devices", config);
        render(<Host />);
        selectEntry("Test");
        mountCards();
        return handle;
    };

    it("flags a row without a read state and keeps it", () => {
        open();
        expect(screen.getAllByText("Read state required; this row is ignored by the adapter")).toHaveLength(1);
    });

    it("keeps the flag and unknown keys when rows are moved or deleted", () => {
        const handle = open();
        const scope = within(char("TargetHeatingCoolingState"));
        fireEvent.click(scope.getAllByLabelText("Move down")[0]);
        const moved = clone<unknown[]>(rows());
        [moved[0], moved[1]] = [moved[1], moved[0]];
        expect(handle.save().bridge.devices[0].services[0].characteristics[0].inOutParameters).toEqual(moved);
        fireEvent.click(scope.getAllByLabelText("Delete")[0]);
        expect(handle.save().bridge.devices[0].services[0].characteristics[0].inOutParameters).toEqual(moved.slice(1));
    });

    it("keeps the flag (true, false) and unknown keys of every row when another field is edited", () => {
        const handle = open();
        const read = within(char("TargetHeatingCoolingState")).getAllByLabelText("Read", { selector: "input" })[0];
        fireEvent.change(read, { target: { value: "a.b.changed" } });
        const expected = clone(rows()) as Array<Record<string, unknown>>;
        expected[0].readState = "a.b.changed";
        expect(handle.save().bridge.devices[0].services[0].characteristics[0].inOutParameters).toEqual(expected);
    });
});
