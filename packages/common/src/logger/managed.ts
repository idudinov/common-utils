import { BoundLogger } from './bound.js';
import type { ILogger } from './types.js';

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
    /** Changes after every change that may alter what {@link resolve} returns. */
    readonly revision: number;

    /** Returns the logger `role` currently resolves to, or `null` when it resolves to none. */
    resolve(role: ManagedLoggerRole): ILogger | null;
}

/**
 * A {@link BoundLogger} that follows its {@link IManagedLoggerSource}.
 *
 * Guarantees:
 * - A log function read after the source changed calls the changed implementation.
 */
export class ManagedLogger extends BoundLogger {
    private _source: IManagedLoggerSource | null;
    private readonly _role: ManagedLoggerRole;

    private _revision = 0;
    private _implementation: ILogger | null = null;

    /**
     * @param source - What the logger follows.
     * @param name - Prepended to every message; none when empty.
     * @param role - Handed to {@link IManagedLoggerSource.resolve}.
     */
    constructor(source: IManagedLoggerSource, name: string | undefined, role: ManagedLoggerRole) {
        super(name);
        this._source = source;
        this._role = role;
        this._refresh(source);
    }

    /** Whether the logger currently has an implementation to forward to. */
    public get isEnabled() {
        this._sync();
        return this._implementation !== null;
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
            this._implementation = null;
        }
    }

    protected currentImplementation() {
        this._sync();
        return this._implementation;
    }

    private _sync() {
        const source = this._source;
        if (source && source.revision !== this._revision) {
            this._refresh(source);
        }
    }

    private _refresh(source: IManagedLoggerSource) {
        this._revision = source.revision;
        this._implementation = source.resolve(this._role);
    }
}
