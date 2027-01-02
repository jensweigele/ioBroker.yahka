import type { INativeConfig } from "../types";

export interface IMigrationContext {
    /** true for a first install (nothing to preserve): new nodes default to the CIAO advertiser */
    isFreshInstall: boolean;
}

export interface IMigrationResult {
    native: INativeConfig;
    notes: IMigrationNote[];
}

export interface IMigrationNote {
    severity: "info" | "warn";
    message: string;
}

export interface IMigrationStep {
    from: number;
    to: number;
    id: string;

    /** Converts the config. Must work on a copy and must not read or write files. */
    migrate(native: INativeConfig, ctx: IMigrationContext): IMigrationResult;
}
