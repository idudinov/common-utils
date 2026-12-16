import { Getter } from '../types/getter.js';
import { batchLoggers } from './batch.js';
import { CONSOLE } from './console.js';
import { ProxyLogger } from './proxy.js';
import type { ILogger, ILoggerFactory, LoggerModes } from './types.js';

export abstract class BaseLoggersManager<TLogger extends ILogger = ILogger> {
    private _mode: LoggerModes = false;
    private _modeImplementation: ILogger | null = null;
    private _implementation: ILogger | null = null;

    private readonly _destinations: ProxyLogger[] = [];

    public get mode() { return this._mode; }

    /** The logger the current mode resolves to, or `null` when it resolves to none. */
    protected get modeImplementation() { return this._modeImplementation; }

    /** The logger for the current mode batched with the destinations, or `null` when the mode resolves to none and there are no destinations. */
    protected get implementation() { return this._implementation; }

    /**
     * Creates a logger that receives the destinations and follows {@link setMode} unless `mode` is given.
     * A function `mode` is called once, at creation.
     *
     * @param mode - The logger keeps this mode for its whole life: {@link setMode} never changes it, and changing it at runtime means creating another logger.
     */
    public abstract create(name: string | undefined, mode?: LoggerModes): TLogger;

    /**
     * Attaches an existing instance without affecting other loggers, optionally adding a name prefix to it.
     *
     * @returns - A logger that forwards to the instance while the current mode resolves to an implementation.
     */
    public abstract attach(instance: ILogger, name?: string): TLogger;

    /**
     * Detaches the instance so a later change does not affect it, optionally disabling it.
     *
     * @returns - `true` when the instance was recognized and detached.
     */
    public abstract detach(instance: ILogger, terminate?: boolean): boolean;

    /** Returns the instance when it was created or attached by this manager and not detached since, otherwise `null`. */
    public abstract recognize(instance: ILogger): TLogger | null;

    /**
     * Adds a destination that receives the logs of every logger from {@link create}, whatever the mode.
     *
     * @param target - Logger instance that receives the logs.
     * @param name - An optional name for the destination, prepended to every log message.
     * @returns - A function to remove the destination.
     */
    public addDestination(target: ILogger, name?: string): () => void {
        const proxy = new ProxyLogger(target, name);
        this._destinations.push(proxy);
        this._updateImplementation();
        this.onChanged();

        return () => {
            const index = this._destinations.findIndex((d) => d === proxy);
            if (index !== -1) {
                this._destinations.splice(index, 1);
                this._updateImplementation();
                this.onChanged();
            }
        };
    }

    /**
     * Sets the current mode, which every logger created without its own mode follows.
     *
     * Intended to be called once, at app entry.
     * A call with the current mode does nothing.
     *
     * A call with a different mode:
     * - Calls the mode once when it is a function.
     * - Gives every logger created without its own mode the new mode, together with the destinations.
     * - Leaves loggers created with their own mode as they are.
     * - Enables attached loggers when the new mode resolves to a logger, otherwise disables them.
     */
    public setMode(mode: LoggerModes | null | undefined) {
        const next = mode || false;
        if (this._mode === next) {
            return;
        }

        this._mode = next;
        this._modeImplementation = this.resolveMode(this._mode);
        this._updateImplementation();
        this.onChanged();
    }

    /** Returns the operations of this manager as standalone functions, plus a default logger. */
    public expose() {
        const createLogger: ILoggerFactory = this.create.bind(this);
        const detachLogger = this.detach.bind(this);
        const setMode = this.setMode.bind(this);
        const getMode = () => this.mode;

        const logger: ILogger = createLogger(undefined);

        return {
            /** An {@link ILoggerFactory}: creates a logger that follows the current mode, unless created with its own. */
            createLogger,
            /** Detaches a logger, so later mode and destination changes skip it, optionally disabling it. */
            detachLogger,
            /** Sets the current mode, which every logger created without its own mode follows. */
            setMode,
            /** Returns the current mode. */
            getMode,
            /** An unnamed logger that follows the current mode. */
            logger,
        };
    }

    /**
     * Called after the mode or the destinations change.
     *
     * Every implementation makes each live logger follow the change:
     * - A logger from {@link create} created without a mode gets {@link implementation}, and is disabled when that is `null`.
     * - A logger from {@link create} created with a mode gets the logger its mode resolved to at creation, batched through {@link batchWithDestinations}, and is disabled when that is `null`.
     * - A logger from {@link attach} is enabled when {@link modeImplementation} is not `null`, otherwise disabled.
     */
    protected abstract onChanged(): void;

    /** Returns the logger the mode resolves to, calling the mode when it is a function, or `null` when it resolves to none. */
    protected resolveMode(mode: LoggerModes): ILogger | null {
        switch (mode) {
            case 'console': {
                return CONSOLE;
            }

            case false: {
                return null;
            }

            default: {
                return Getter.toValue(mode);
            }
        }
    }

    /** Returns a logger that forwards to `logger` and to the destinations as they are at the call, or `null` when there is neither. */
    protected batchWithDestinations(logger: ILogger | null): ILogger | null {
        if (!logger && this._destinations.length === 0) {
            return null;
        }

        return batchLoggers(logger, ...this._destinations);
    }

    private _updateImplementation() {
        this._implementation = this.batchWithDestinations(this._modeImplementation);
    }
}
