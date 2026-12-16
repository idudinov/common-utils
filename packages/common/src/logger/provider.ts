import { Loggable } from './loggable.js';
import type { ILogger, ILoggerFactory } from './types.js';


/** A {@link Loggable} that exposes its logger and keeps its factory to create more loggers. */
export class LoggerProvider extends Loggable {

    private _factory: ILoggerFactory | null = null;

    /**
     * @param nameFormatter - Formats logger names in place of {@link Loggable.getLoggerName}.
     * @param logger - The initial logger.
     */
    constructor(nameFormatter?: (name: string | undefined) => string, logger?: ILogger) {
        super(logger);
        if (nameFormatter) {
            this.getLoggerName = nameFormatter;
        }
    }

    // changing visibility to public
    public get logger(): ILogger {
        return super.logger;
    }

    /** The factory from the last {@link setLoggerFactory} call, or `null`. */
    public get factory(): ILoggerFactory | null {
        return this._factory;
    }

    /** Sets the logger to one that `factory` creates, and keeps `factory` for {@link createLogger}. */
    public setLoggerFactory(factory: ILoggerFactory | null, ...args: Parameters<ILoggerFactory>): this {
        this._factory = factory;
        return super.setLoggerFactory(factory, ...args);
    }

    /** Creates another logger with the kept factory, formatting the name the same way; `null` without a factory. */
    public createLogger(...args: Parameters<ILoggerFactory>) {
        if (!this._factory) {
            return null;
        }
        return this._createLogger(this._factory, ...args);
    }
}
