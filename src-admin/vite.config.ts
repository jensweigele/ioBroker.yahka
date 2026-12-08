import { resolve } from "node:path";
import react from "@vitejs/plugin-react";
import { defineConfig } from "vite";

export default defineConfig({
    plugins: [react()],
    base: "./",
    build: {
        outDir: "build",
        emptyOutDir: true,
        rollupOptions: {
            input: {
                index_m: resolve(import.meta.dirname, "index_m.html"),
            },
        },
    },
    server: {
        port: 3000,
    },
});
