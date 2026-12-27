/*!
 * Builds the React projects of the adapter with vite:
 * - src-admin: the settings page, copied to admin/
 * "tsx tasks.ts --react" builds it, see the scripts in package.json
 */
import { execSync } from "node:child_process";
import { existsSync, rmSync } from "node:fs";
import { buildReact, copyFiles, deleteFoldersRecursive, patchHtmlFile } from "@iobroker/build-tools";

/** Folder of the settings page, relative to this file */
const adminSrcDir = "src-admin/";

/** What a build writes into admin/ (custom/ is the output of earlier versions). The other files there are kept. */
const adminOutput = ["assets", "index_m.html", "custom"];

async function buildAdmin(): Promise<void> {
    const src = `${__dirname}/${adminSrcDir}`;

    deleteFoldersRecursive(`${src}build`);
    // the file names contain hashes: without this, the files of earlier builds would stay in the package
    for (const file of adminOutput) {
        rmSync(`${__dirname}/admin/${file}`, { recursive: true, force: true });
    }

    if (!existsSync(`${src}node_modules`)) {
        execSync("npm ci --ignore-scripts --no-audit --no-fund", { cwd: src, stdio: "inherit" });
    }
    // tsc checks the types first, then vite builds the bundle
    await buildReact(src, { vite: true, tsc: true });
    copyFiles([`${adminSrcDir}build/**/*`], "admin");
    // in admin, socket.io is loaded directly from the admin instance
    await patchHtmlFile(`${__dirname}/admin/index_m.html`, "../..");
}

buildAdmin().catch((e: unknown) => {
    console.error(`Cannot build the settings page: ${e instanceof Error ? e.message : String(e)}`);
    process.exit(1);
});
