"use strict";
// Standalone entry: mocha test/soak/soak.js (normally started through run.js)
const path = require("node:path");
const { tests } = require("@iobroker/testing");
const { defineSoak } = require("./suite");

tests.integration(path.join(__dirname, "..", ".."), {
    loglevel: "info",
    defineAdditionalTests({ suite }) {
        defineSoak(suite);
    },
});
