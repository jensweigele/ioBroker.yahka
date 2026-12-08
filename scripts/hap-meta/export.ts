import * as fs from "node:fs";
import * as path from "node:path";
import { generateMetaDataDictionary } from "./yahka.meta-generator";

const result = generateMetaDataDictionary();
const target = path.resolve(__dirname, "../../src-admin/src/generated/hap-meta.json");
fs.mkdirSync(path.dirname(target), { recursive: true });
fs.writeFileSync(target, `${JSON.stringify(result, null, 4)}\n`, "utf8");
console.log(
    `HAP metadata written to ${target} (${Object.keys(result.services).length} services, ${
        Object.keys(result.characteristics).length
    } characteristics)`,
);
