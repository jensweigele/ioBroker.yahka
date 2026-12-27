import type { ILogger } from "./interfaces";

/** Writes to the adapter log and puts the source in front of each message. */
export class YahkaLogger implements ILogger {
    constructor(
        protected adapter: ioBroker.Adapter,
        private logIdentifier: string,
    ) {}

    public debug(message: string): void {
        return this.adapter.log.debug(`[${this.logIdentifier}] ${message}`);
    }
    public info(message: string): void {
        return this.adapter.log.info(`[${this.logIdentifier}] ${message}`);
    }
    public warn(message: string): void {
        return this.adapter.log.warn(`[${this.logIdentifier}] ${message}`);
    }
    public error(message: string): void {
        return this.adapter.log.error(`[${this.logIdentifier}] ${message}`);
    }
}
