import { Getter } from '../types/getter.js';
import { batchLoggers } from './batch.js';
import { CONSOLE } from './console.js';
import { ProxyLogger } from './proxy.js';
import type { ILogger, LoggerModes } from './types.js';

export abstract class BaseLoggersManager {
    private _mode: LoggerModes = false;

    private readonly _destinations: ProxyLogger[] = [];

    public get mode() { return this._mode; }

    /**
     * Creates a logger that follows the current mode and destinations.
     *
     * @param mode - Replaces the current mode for this logger until the next mode change.
     */
    public abstract create(name: string | undefined, mode?: LoggerModes): ILogger;

    /**
     * Attaches an existing instance, optionally adding a name prefix to it.
     *
     * @returns - The attached instance wrapped in a {@link ProxyLogger}.
     */
    public abstract attach(instance: ILogger, name?: string): ProxyLogger;

    /**
     * Detaches the instance so a later change does not affect it, optionally disabling it.
     *
     * @returns - `true` when the instance was recognized and detached.
     */
    public abstract detach(instance: ILogger, terminate?: boolean): boolean;

    /** Returns the instance when it was created or attached by this manager and not detached since, otherwise `null`. */
    public abstract recognize(instance: ILogger): ProxyLogger | null;

    /**
     * Adds a destination to the manager, so it receives the logs of its loggers.
     *
     * @param target - Logger instance that receives the logs.
     * @param name - An optional name for the destination, prepended to every log message.
     * @returns - A function to remove the destination.
     */
    public addDestination(target: ILogger, name?: string): () => void {
        const proxy = new ProxyLogger(target, name);
        this._destinations.push(proxy);
        this.onChanged();

        return () => {
            const index = this._destinations.findIndex((d) => d === proxy);
            if (index !== -1) {
                this._destinations.splice(index, 1);
                this.onChanged();
            }
        };
    }

    /**
     * Sets the mode for every live logger.
     *
     * Intended to be called once, at app entry.
     * A call with the current mode does nothing.
     *
     * A call with a different mode:
     * - Re-applies to every live logger, including loggers created with their own mode.
     * - Gives loggers from {@link create} an implementation for the new mode.
     * - Enables or disables loggers from {@link attach}.
     */
    public setMode(mode: LoggerModes | null | undefined) {
        if (this._mode === mode) {
            return;
        }

        this._mode = mode || false;
        this.onChanged();
    }

    public expose() {
        const createLogger = this.create.bind(this);
        const detachLogger = this.detach.bind(this);
        const setMode = this.setMode.bind(this);
        const getMode = () => this.mode;

        const logger: ILogger = createLogger(undefined, false);

        return {
            createLogger,
            detachLogger,
            setMode,
            getMode,
            logger,
        };
    }

    /** Makes every live logger follow the current mode and destinations. */
    protected abstract onChanged(): void;

    /**
     * Builds the implementation of the current mode batched with the destinations.
     *
     * @param overrideMode - Replaces the current mode.
     * @returns - `null` when no logger would receive anything.
     */
    protected createImplementation(overrideMode?: LoggerModes): ILogger | null {
        const impl = this._resolveMode(overrideMode !== undefined ? overrideMode : this._mode);
        if (!impl && this._destinations.length === 0) {
            return null;
        }

        return batchLoggers(impl, ...this._destinations);
    }

    private _resolveMode(mode: LoggerModes): ILogger | null {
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
}
