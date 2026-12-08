import fs from "node:fs";
import path from "node:path";
import { spawnSync } from "node:child_process";
import { createRequire } from "node:module";

const root = path.resolve(import.meta.dirname, "..");
const sourceDir = path.join(root, "src");
const require = createRequire(import.meta.url);
const mochaPath = require.resolve("mocha/bin/mocha.js");
const testFiles = [];

function collectTests(dir) {
    for (const entry of fs.readdirSync(dir, { withFileTypes: true })) {
        const entryPath = path.join(dir, entry.name);
        if (entry.isDirectory()) {
            collectTests(entryPath);
        } else if (entry.isFile() && (entry.name.endsWith(".test.ts") || entry.name.endsWith(".test.cjs"))) {
            testFiles.push(entryPath);
        }
    }
}

collectTests(sourceDir);
testFiles.sort();

if (testFiles.length === 0) {
    console.log("No TypeScript tests found under src; skipping.");
} else {
    const result = spawnSync(
        process.execPath,
        [mochaPath, "--config", path.join(root, "test/mocharc.custom.json"), ...testFiles],
        { cwd: root, stdio: "inherit" },
    );
    if (result.error) {
        throw result.error;
    }
    process.exitCode = result.status ?? 1;
}