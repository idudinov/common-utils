import { Getter } from '../types/getter.js';
import type { Nullable } from '../types/misc.js';
import { EMPTY_LOGGER } from './empty.js';
import type { ILogger, ILoggerFactory } from './types.js';

/** Holds the logger of a class that logs, set directly or created from a factory. */
export class Loggable {

    private _logger: ILogger = EMPTY_LOGGER;

    constructor(logger?: ILogger) {
        if (logger) {
            this._logger = logger;
        }
    }

    /** The current logger, or one that drops every message when none is set. */
    protected get logger(): ILogger { return this._logger; }

    /** Whether a logger is set. */
    protected get hasLogger(): boolean { return !!this._logger && this._logger !== EMPTY_LOGGER; }

    /** Sets the logger; `null`, or a getter that returns `null`, clears it. */
    public setLogger(logger: Getter<Nullable<ILogger>>) {
        const res = Getter.toValue(logger);
        this._logger = res ?? EMPTY_LOGGER;

        return this;
    }

    /** Sets the logger to one that `factory` creates, with the name formatted by {@link getLoggerName}; `null` clears it. */
    public setLoggerFactory(factory: ILoggerFactory | null, ...args: Parameters<ILoggerFactory>) {
        if (!factory) {
            return this.setLogger(null);
        }

        const res = this._createLogger(factory, ...args);
        return this.setLogger(res);
    }

    /** Formats the name passed to the factory: `[name]`, or an empty string without a name. */
    protected getLoggerName(name: string | undefined) {
        return name ? `[${name}]` : '';
    }

    /** Creates a logger with `factory`, formatting the name with {@link getLoggerName}. */
    protected _createLogger(factory: ILoggerFactory, ...args: Parameters<ILoggerFactory>) {
        const [originalName, ...rest] = args;
        return factory(
            this.getLoggerName(originalName),
            ...rest,
        );
    }
}
