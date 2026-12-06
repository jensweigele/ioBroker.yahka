import fs from "node:fs";
import path from "node:path";

const root = path.resolve(import.meta.dirname, "..");
const dir = path.join(root, "src-admin/src/i18n");

const extra = {
    "Select a device to edit it.": "Wähle ein Gerät zum Bearbeiten aus.",
    Device: "Gerät",
    Camera: "Kamera",
    Bridge: "Bridge",
    General: "Allgemein",
    Network: "Netzwerk",
    Advanced: "Erweitert",
    Properties: "Eigenschaften",
    Services: "Dienste",
    "Add Characteristic": "Merkmal hinzufügen",
    Delete: "Löschen",
    "Object ID": "Objekt-ID",
    Read: "Lesen",
    Write: "Schreiben",
    "leave empty to use read-state": "Leer lassen, um den Lese-State zu verwenden",
    "is simple value": "ist einfacher Wert",
    "ioBroker Value": "ioBroker-Wert",
    "HomeKit Value": "HomeKit-Wert",
    "Add new state": "Neuen State hinzufügen",
    "Level Datapoint": "Level-Datenpunkt",
    "Working Datapoint": "Working-Datenpunkt",
    "Default level on switch on": "Standardlevel beim Einschalten",
    "Restore level on switch on": "Level beim Einschalten wiederherstellen",
    "HomeKit Minimum": "HomeKit-Minimum",
    "HomeKit Maximum": "HomeKit-Maximum",
    "ioBroker Minimum": "ioBroker-Minimum",
    "ioBroker Maximum": "ioBroker-Maximum",
    Interface: "Schnittstelle",
    Firmware: "Firmware",
    "Primary Service": "Primärer Dienst",
    "Hidden Service": "Versteckter Dienst",
    "Link to": "Verknüpft mit",
};

for (const [lang, file] of [
    ["en", "en.json"],
    ["de", "de.json"],
]) {
    const full = path.join(dir, file);
    const data = JSON.parse(fs.readFileSync(full, "utf8"));
    for (const [key, de] of Object.entries(extra)) {
        data[key] = lang === "en" ? key : de;
    }
    fs.writeFileSync(full, `${JSON.stringify(data, null, 4)}\n`, "utf8");
    console.log(`${file}: ${Object.keys(data).length} entries`);
}
