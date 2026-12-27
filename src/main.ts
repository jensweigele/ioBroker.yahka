// you have to require the utils module and call adapter function
import { Adapter, getAbsoluteDefaultDataDir } from "@iobroker/adapter-core";
import { TIOBrokerAdapter } from "./adapter";
// eslint-disable-next-line @typescript-eslint/no-require-imports -- registers the functions as a side effect, before the adapter starts
require("./functions/register");

function startAdapter(options: any = {}): ioBroker.Adapter {
    const ioAdapter = Adapter({ ...options, name: "yahka", systemConfig: true });

    new TIOBrokerAdapter(ioAdapter, getAbsoluteDefaultDataDir());

    return ioAdapter;
}

if (require.main !== module) {
    // Export startAdapter in compact mode
    module.exports = startAdapter;
} else {
    // Otherwise start the adapter immediately
    startAdapter();
}
