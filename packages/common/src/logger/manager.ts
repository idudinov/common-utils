import { EMPTY_FUNCTION, EMPTY_LOGGER } from './empty.js';
import { BaseLoggersManager } from './manager.base.js';
import { ProxyLogger } from './proxy.js';
import type { ILogger, LoggerModes } from './types.js';

/**
 * How a tracked logger gets its implementation.
 *
 * Kinds:
 * - `following`: from `create` without a mode.
 * - `own`: from `create` with a mode, holding the logger the mode resolved to at creation.
 * - `attached`: from `attach`.
 */
type Role =
    | { readonly kind: 'attached' | 'following' }
    | { readonly kind: 'own'; readonly implementation: ILogger | null };

type Member = Role & { readonly ref: WeakRef<ProxyLogger> };

const MIN_PRUNE_SIZE = 64;

/**
 * Tracks its loggers without keeping them alive.
 *
 * Guarantees:
 * - A logger the app drops can be garbage-collected.
 * - Every live logger from {@link create} receives later destination changes.
 * - Every live logger from {@link create} created without a mode, and every logger from {@link attach}, receives later mode changes.
 */
export class LoggersManager extends BaseLoggersManager<ProxyLogger> {
    private readonly _registry = new Set<WeakRef<ProxyLogger>>();

    /** Maps each tracked logger to its registry data. */
    private readonly _members = new WeakMap<ProxyLogger, Member>();

    /** Registry size that triggers removing dead entries when a logger is added. */
    private _pruneAt = MIN_PRUNE_SIZE;

    public create(name: string | undefined, mode?: LoggerModes): ProxyLogger {
        const role: Role = mode === undefined
            ? { kind: 'following' }
            : { kind: 'own', implementation: this.resolveMode(mode) };

        const proxy = new ProxyLogger(this._implementationOf(role) ?? EMPTY_LOGGER, name);
        this._track(proxy, role);
        return proxy;
    }

    public attach(instance: ILogger, name?: string): ProxyLogger {
        const proxy = new ProxyLogger(instance, name);
        this._track(proxy, { kind: 'attached' });
        if (!this.modeImplementation) {
            proxy.disable();
        }

        return proxy;
    }

    public recognize(instance: ILogger): ProxyLogger | null {
        return instance instanceof ProxyLogger && this._members.has(instance)
            ? instance
            : null;
    }

    public detach(instance: ILogger, terminate = false) {
        const recognized = this.recognize(instance);
        if (!recognized) {
            return false;
        }

        this._registry.delete(this._members.get(recognized)!.ref);
        this._members.delete(recognized);

        if (terminate) {
            recognized.disable();
        }

        return true;
    }

    protected onChanged() {
        const attachedEnabled = !!this.modeImplementation;

        this._forEachLive(logger => {
            const member = this._members.get(logger)!;
            if (member.kind !== 'attached') {
                logger.setLogger(this._implementationOf(member));
            } else if (attachedEnabled) {
                logger.enable();
            } else {
                logger.disable();
            }
        });
    }

    private _implementationOf(role: Role) {
        return role.kind === 'own'
            ? this.batchWithDestinations(role.implementation)
            : this.implementation;
    }

    private _track(proxy: ProxyLogger, role: Role) {
        if (this._registry.size >= this._pruneAt) {
            this._prune();
        }

        const ref = new WeakRef(proxy);
        this._registry.add(ref);
        this._members.set(proxy, { ...role, ref });
    }

    private _prune() {
        this._forEachLive(EMPTY_FUNCTION);
    }

    /** Removes the entries of collected loggers while visiting the live ones. */
    private _forEachLive(action: (logger: ProxyLogger) => void) {
        for (const ref of this._registry) {
            const logger = ref.deref();
            if (logger) {
                action(logger);
            } else {
                this._registry.delete(ref);
            }
        }

        this._pruneAt = Math.max(MIN_PRUNE_SIZE, this._registry.size * 2);
    }
}
