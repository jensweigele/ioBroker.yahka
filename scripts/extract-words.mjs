import fs from "node:fs";
import path from "node:path";
import vm from "node:vm";

const root = path.resolve(import.meta.dirname, "..");
const wordsFile = path.join(root, "scripts/words.js");
const source = fs.readFileSync(wordsFile, "utf8");

const sandbox = { systemDictionary: {} };
vm.createContext(sandbox);
vm.runInContext(source, sandbox, { filename: wordsFile });

const dictionary = sandbox.systemDictionary;
const languages = new Set();
for (const entry of Object.values(dictionary)) {
    if (entry && typeof entry === "object") {
        Object.keys(entry).forEach(lang => languages.add(lang));
    }
}

const outDir = path.join(root, "src-admin/src/i18n");
fs.mkdirSync(outDir, { recursive: true });

function writeLanguage(lang, fileName) {
    const result = {};
    for (const [key, entry] of Object.entries(dictionary)) {
        if (entry && typeof entry === "object" && typeof entry[lang] === "string" && entry[lang].trim() !== "") {
            result[key] = entry[lang];
        }
    }
    fs.writeFileSync(path.join(outDir, fileName), `${JSON.stringify(result, null, 4)}\n`, "utf8");
    console.log(`${fileName}: ${Object.keys(result).length} entries`);
}

writeLanguage("en", "en.json");
writeLanguage("de", "de.json");

for (const lang of [...languages].sort()) {
    if (lang !== "en" && lang !== "de") {
        const safe = lang.replace(/[^a-z0-9-]/gi, "");
        writeLanguage(lang, `${safe}.json`);
    }
}
