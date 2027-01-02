// This file extends the AdapterConfig type from "@iobroker/types"

import type { INativeConfig } from "../shared/config/types";

// Augment the globally declared type ioBroker.AdapterConfig
declare global {
    namespace ioBroker {
        // the shape of `native` is described once, in src/shared/config/types.ts
        interface AdapterConfig extends INativeConfig {}
    }
}

// this is required so the above AdapterConfig is found by TypeScript / type checking
export {};
