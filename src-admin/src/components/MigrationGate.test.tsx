import { readFileSync } from "node:fs";
import { resolve } from "node:path";
import { cleanup, fireEvent, render, screen } from "@testing-library/react";
import { afterEach, describe, expect, it, vi } from "vitest";
import { migrateNative, type INativeConfig } from "@yahka/shared-config";
import MigrationGate from "./MigrationGate";

const fixture = (name: string): INativeConfig =>
    JSON.parse(readFileSync(resolve(import.meta.dirname, "../../../test/fixtures/configs", `${name}.json`), "utf8"));

afterEach(cleanup);

describe("MigrationGate (fixture d)", () => {
    it('shows the banner for the legacy config and migrates on "Migrate now"', () => {
        const d = fixture("d-legacy-edge.v0");
        const onChange = vi.fn();
        const download = vi.fn();
        render(
            <MigrationGate
                data={d}
                attr="_gate"
                onChange={onChange}
                instance={0}
                download={download}
            />,
        );

        expect(screen.getByText(/must be migrated first|muss zuerst migriert/i)).toBeTruthy();
        fireEvent.click(screen.getByRole("button"));

        // backup is the untouched native, downloaded before anything is written
        expect(download).toHaveBeenCalledTimes(1);
        expect(JSON.parse(download.mock.calls[0][1])).toEqual(d);
        expect(download.mock.calls[0][0]).toMatch(/^yahka\.0\.native\.v0\..+\.json$/);

        expect(download.mock.invocationCallOrder[0]).toBeLessThan(onChange.mock.invocationCallOrder[0]);

        // one multi-attribute write: bridge, cameras, configVersion
        expect(onChange).toHaveBeenCalledTimes(1);
        const arg = onChange.mock.calls[0][0] as Record<string, unknown>;
        // the FULL native goes out (admin replaces its data with the payload)
        expect(Object.keys(arg)).toEqual(expect.arrayContaining(["bridge", "cameras", "configVersion"]));
        // native deep-equals migrate(fixture d)
        expect(arg).toEqual(migrateNative(fixture("d-legacy-edge.v0"), { isFreshInstall: false }).native);
    });

    describe("config with a repeated service type and no subType (validation error)", () => {
        const withProblem = (name: string): INativeConfig => {
            const c = fixture(name);
            const svc = (n: string): any => ({ name: n, type: "Lightbulb", subType: "", characteristics: [] });
            (c.bridge!.devices[0] as any).services = [svc("One"), svc("Two")];
            return c;
        };

        it("an outdated config shows the banner, migrates with backup, and reports only that it must be migrated", () => {
            const d = withProblem("d-legacy-edge.v0");
            const onChange = vi.fn();
            const onError = vi.fn();
            const download = vi.fn();
            render(
                <MigrationGate
                    data={d}
                    attr="_gate"
                    onChange={onChange}
                    onError={onError}
                    instance={0}
                    download={download}
                />,
            );
            expect(onError.mock.calls).toEqual([["_gate", "This configuration must be migrated first"]]);
            fireEvent.click(screen.getByRole("button"));
            expect(download).toHaveBeenCalledTimes(1);
            expect(onChange).toHaveBeenCalledTimes(1);
            expect((onChange.mock.calls[0][0] as INativeConfig).configVersion).toBe(1);
        });
    });

    it("shows nothing for a current config", () => {
        const { container } = render(
            <MigrationGate
                data={fixture("d-legacy-edge.v1.expected")}
                attr="_gate"
                onChange={vi.fn()}
            />,
        );
        expect(container.textContent).toBe("");
    });

    it("shows a read-only banner (no button) for a future config", () => {
        render(
            <MigrationGate
                data={{ configVersion: 99, bridge: { devices: [] } }}
                attr="_gate"
                onChange={vi.fn()}
            />,
        );
        expect(screen.getByText(/newer version of yahka|neueren yahka/i)).toBeTruthy();
        expect(screen.queryByRole("button")).toBeNull();
    });

    it("migrates a fresh install silently, once", () => {
        const a = fixture("a-fresh.v0");
        const onChange = vi.fn();
        const { container, rerender } = render(
            <MigrationGate
                data={a}
                attr="_gate"
                onChange={onChange}
            />,
        );
        expect(container.textContent).toBe("");
        expect(onChange).toHaveBeenCalledTimes(1);
        rerender(
            <MigrationGate
                data={a}
                attr="_gate"
                onChange={onChange}
            />,
        );
        expect(onChange).toHaveBeenCalledTimes(1);
        expect({ ...a, ...onChange.mock.calls[0][0] }).toEqual(migrateNative(a, { isFreshInstall: true }).native);
    });
});
