const path = require("node:path");
const fs = require("node:fs");
const os = require("node:os");

const fixture = name =>
    JSON.parse(fs.readFileSync(path.join(__dirname, "..", "fixtures", "configs", `${name}.json`), "utf8"));
const sleep = ms => new Promise(resolve => setTimeout(resolve, ms));
// @iobroker/testing runs the adapter against <tmpdir>/test-iobroker.yahka
const instanceDataDir = path.join(os.tmpdir(), "test-iobroker.yahka", "iobroker-data", "yahka.0");

module.exports = { fixture, sleep, instanceDataDir };
