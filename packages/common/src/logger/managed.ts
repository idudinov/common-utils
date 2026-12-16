import { EMPTY_FUNCTION } from './empty.js';
import type { ILogger, LoggerFunction, LogLevelTypes } from './types.js';

/**
 * Tells an {@link IManagedLoggerSource} which implementation a {@link ManagedLogger} needs.
 *
 * Kinds:
 * - `following`: the logger takes whatever the source currently provides.
 * - `own`: the logger keeps its own `implementation`, `null` for none.
 * - `attached`: the logger wraps `instance`.
 */
export type ManagedLoggerRole =
    | { readonly kind: 'following' }
    | { readonly kind: 'own'; readonly implementation: ILogger | null }
    | { readonly kind: 'attached'; readonly instance: ILogger };

/** What a {@link ManagedLogger} follows. */
export interface IManagedLoggerSource {
    /** Returns a value that differs from the one returned before any change that may alter what {@link resolve} returns. */
    revision(): number;

    /** Returns the logger `role` currently resolves to, or `null` when it resolves to none. */
    resolve(role: ManagedLoggerRole): ILogger | null;
}

/**
 * A logger that follows its {@link IManagedLoggerSource}.
 *
 * Guarantees:
 * - A log function read after the source changed uses the changed implementation.
 * - A log function that was read keeps its implementation when the source changes.
 * - A log function it returns calls the implementation with no frame of this class in between.
 */
export class ManagedLogger implements ILogger {
    private _source: IManagedLoggerSource | null;
    private readonly _role: ManagedLoggerRole;
    private readonly _name: string | null;

    private _revision = 0;
    private _implementation: ILogger | null = null;
    private _log: LoggerFunction | null = null;
    private _warn: LoggerFunction | null = null;
    private _error: LoggerFunction | null = null;

    /**
     * @param source - What the logger follows.
     * @param name - Prepended to every message; none when empty.
     * @param role - Handed to {@link IManagedLoggerSource.resolve}.
     */
    constructor(source: IManagedLoggerSource, name: string | undefined, role: ManagedLoggerRole) {
        this._source = source;
        this._name = name || null;
        this._role = role;
        this._refresh(source);
    }

    /** Prepended to every message, or `null` when the logger has none. */
    public get name() { return this._name; }

    /** Whether the logger currently has an implementation to forward to. */
    public get isEnabled() {
        this._sync();
        return this._implementation !== null;
    }

    public get log() {
        this._sync();
        return this._log ??= this._bind('log');
    }

    public get warn() {
        this._sync();
        return this._warn ??= this._bind('warn');
    }

    public get error() {
        this._sync();
        return this._error ??= this._bind('error');
    }

    /** Whether the logger was created with `source` and has not been detached. */
    public isManagedBy(source: IManagedLoggerSource) {
        return this._source === source;
    }

    /**
     * Stops following the source, keeping the implementation it resolves to at the call.
     *
     * @param terminate - Disables the logger instead of keeping the implementation.
     */
    public detach(terminate: boolean) {
        this._sync();
        this._source = null;

        if (terminate) {
            this._setImplementation(null);
        }
    }

    private _sync() {
        const source = this._source;
        if (source && source.revision() !== this._revision) {
            this._refresh(source);
        }
    }

    private _refresh(source: IManagedLoggerSource) {
        this._revision = source.revision();
        this._setImplementation(source.resolve(this._role));
    }

    private _setImplementation(implementation: ILogger | null) {
        this._implementation = implementation;
        this._log = null;
        this._warn = null;
        this._error = null;
    }

    private _bind(method: LogLevelTypes): LoggerFunction {
        const implementation = this._implementation;
        if (!implementation) {
            return EMPTY_FUNCTION;
        }

        // A bound function adds no stack frame between the caller and the implementation.
        return this._name
            ? implementation[method].bind(implementation, this._name)
            : implementation[method].bind(implementation);
    }
}
