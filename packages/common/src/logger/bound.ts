import { EMPTY_FUNCTION } from './empty.js';
import type { ILogger, LoggerFunction } from './types.js';

/**
 * A logger whose log functions are bound to the implementation that {@link currentImplementation} returns.
 *
 * Guarantees:
 * - A log function calls the implementation's current function for that level, with the name as the first argument when there is one.
 * - A log function does nothing while there is no implementation.
 * - A log function read again with nothing changed in between is the same function.
 * - A log function that was read keeps calling the function it was bound to after anything changes.
 * - A log function calls the implementation with no frame of this class in between.
 */
export abstract class BoundLogger implements ILogger {
    private _name: string | null;

    private _boundTo: ILogger | null = null;
    // Per level: the bound function, and the function of `_boundTo` it was bound from.
    private _log: LoggerFunction = EMPTY_FUNCTION;
    private _logMethod: LoggerFunction | null = null;
    private _warn: LoggerFunction = EMPTY_FUNCTION;
    private _warnMethod: LoggerFunction | null = null;
    private _error: LoggerFunction = EMPTY_FUNCTION;
    private _errorMethod: LoggerFunction | null = null;

    constructor(name: string | null | undefined) {
        this._name = name || null;
    }

    /** Prepended to every message, or `null` when the logger has none. */
    public get name() { return this._name; }

    public get log() {
        const implementation = this._resolve();
        if (!implementation) {
            return EMPTY_FUNCTION;
        }

        const method = implementation.log;
        if (method !== this._logMethod) {
            this._log = this._bind(implementation, method);
            this._logMethod = method;
        }

        return this._log;
    }

    public get warn() {
        const implementation = this._resolve();
        if (!implementation) {
            return EMPTY_FUNCTION;
        }

        const method = implementation.warn;
        if (method !== this._warnMethod) {
            this._warn = this._bind(implementation, method);
            this._warnMethod = method;
        }

        return this._warn;
    }

    public get error() {
        const implementation = this._resolve();
        if (!implementation) {
            return EMPTY_FUNCTION;
        }

        const method = implementation.error;
        if (method !== this._errorMethod) {
            this._error = this._bind(implementation, method);
            this._errorMethod = method;
        }

        return this._error;
    }

    /** Returns the implementation the log functions forward to, or `null` when they do nothing; runs on every read of a log function. */
    protected abstract currentImplementation(): ILogger | null;

    /** Replaces the name prepended to every message. */
    protected setName(name: string | null) {
        if (name !== this._name) {
            this._name = name;
            this._unbind();
        }
    }

    private _resolve() {
        const implementation = this.currentImplementation();
        if (implementation !== this._boundTo) {
            this._boundTo = implementation;
            this._unbind();
        }

        return implementation;
    }

    private _bind(implementation: ILogger, method: LoggerFunction): LoggerFunction {
        // A bound function adds no stack frame between the caller and the implementation.
        return this._name
            ? method.bind(implementation, this._name)
            : method.bind(implementation);
    }

    private _unbind() {
        this._log = this._warn = this._error = EMPTY_FUNCTION;
        this._logMethod = this._warnMethod = this._errorMethod = null;
    }
}
