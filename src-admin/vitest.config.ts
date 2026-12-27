import { fileURLToPath } from "node:url";
import react from "@vitejs/plugin-react";
import { defineConfig } from "vitest/config";

const here = (p: string): string => fileURLToPath(new URL(p, import.meta.url));

export default defineConfig({
    plugins: [react()],
    resolve: {
        alias: {
            "@yahka/shared-config": here("../src/shared/config/index.ts"),
            "@yahka/autoconfig": here("../src/shared/autoconfig/index.ts"),
            "@yahka/hap-meta": here("./test/fixtures/hap-meta.stub.json"),
        },
    },
    test: {
        environment: "jsdom",
        // the round-trip tests render every device of a fixture: slow on a loaded machine
        testTimeout: 20000,
        include: ["src/**/*.test.{ts,tsx}"],
        server: { deps: { inline: [/@iobroker\/gui-components/] } },
    },
});
