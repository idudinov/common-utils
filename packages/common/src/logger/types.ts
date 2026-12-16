import type { Getter } from '../types/getter.js';

export type LoggerFunction = (...args: any[]) => void;

export interface ILogger {
    readonly log: LoggerFunction;
    readonly warn: LoggerFunction;
    readonly error: LoggerFunction;
}

export interface ILoggerSwitchable {
    enable(): void;
    disable(): void;
}

export type LogLevelTypes = keyof ILogger;

export const LogLevels = {
    log: 1,
    warn: 2,
    error: 3,
} as const satisfies Record<LogLevelTypes, number>;
export type LogLevelValues = typeof LogLevels[LogLevelTypes];

// TBD Introduce more logger types ?
export type LoggerTypes = 'console';

export type LoggerModes = LoggerTypes // default JS logger types
    | false // disabled
    | Getter<ILogger>; // custom instance or factory

export interface ILoggerFactory {
    /**
     * Creates a logger that follows the current mode.
     *
     * @param name - Prepended to every message of the logger; none when empty.
     */
    (name: string | undefined): ILogger;

    /**
     * Creates a logger that keeps `mode` for its whole life; changing it at runtime means creating another logger.
     *
     * @param name - Prepended to every message of the logger; none when empty.
     * @param mode - The mode the logger keeps; without it, the logger follows the current mode.
     */
    (name: string | undefined, mode?: LoggerModes): ILogger;
}
