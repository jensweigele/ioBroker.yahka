import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { buildReact, copyFolderRecursiveSync, deleteFoldersRecursive, npmInstall } from "@iobroker/build-tools";

const SRC = "src-admin";
const root = path.dirname(fileURLToPath(import.meta.url));
const adminDir = `${root}/admin`;

const SOCKET_IO_LOADER =
    /<script>\s*(?:var|const|let)\s+script\s*=\s*document\.createElement\(["']script["']\)[\s\S]*?<\/script>/;

// Keep icons and translation files that are not produced by the Vite build
const PRESERVE_IN_ADMIN = [".png", ".ico", ".json", "i18n"];

function copyAllFiles() {
    deleteFoldersRecursive(adminDir, PRESERVE_IN_ADMIN);
    copyFolderRecursiveSync(`${root}/${SRC}/build`, adminDir, [".map"]);
}

function clean() {
    deleteFoldersRecursive(adminDir, PRESERVE_IN_ADMIN);
    deleteFoldersRecursive(`${root}/${SRC}/build`);
}

function patchFiles() {
    for (const file of [`${adminDir}/index_m.html`, `${root}/${SRC}/build/index_m.html`]) {
        if (fs.existsSync(file)) {
            const code = fs.readFileSync(file, "utf8");
            fs.writeFileSync(
                file,
                code.replace(
                    SOCKET_IO_LOADER,
                    '<script type="text/javascript" src="./../../lib/js/socket.io.js"></script>',
                ),
            );
        }
    }
}

async function main() {
    if (process.argv.includes("--0-clean")) {
        clean();
    } else if (process.argv.includes("--1-npm")) {
        await npmInstall(`${root.replace(/\\/g, "/")}/${SRC}/`);
    } else if (process.argv.includes("--2-build")) {
        await buildReact(`${root}/${SRC}`, { rootDir: root, vite: true });
    } else if (process.argv.includes("--3-copy")) {
        copyAllFiles();
    } else if (process.argv.includes("--4-patch")) {
        patchFiles();
    } else {
        clean();
        if (!fs.existsSync(`${root}/${SRC}/node_modules`)) {
            await npmInstall(`${root.replace(/\\/g, "/")}/${SRC}/`);
        }
        await buildReact(`${root}/${SRC}`, { rootDir: root, vite: true });
        copyAllFiles();
        patchFiles();
    }
}

main().catch(error => {
    console.error(error);
    process.exitCode = 1;
});
