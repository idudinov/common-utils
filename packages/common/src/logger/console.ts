import { ProxyLogger } from './proxy.js';
import type { ILogger } from './types.js';

export const CONSOLE: ILogger = console;

/** A {@link ProxyLogger} over {@link CONSOLE} that starts disabled. */
export class ConsoleLogger extends ProxyLogger {
    constructor(name?: string) {
        super(CONSOLE, name);
        this.disable();
    }
}
