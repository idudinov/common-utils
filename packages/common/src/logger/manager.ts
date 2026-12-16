import { EMPTY_FUNCTION, EMPTY_LOGGER } from './empty.js';
import { BaseLoggersManager } from './manager.base.js';
import { ProxyLogger } from './proxy.js';
import type { ILogger, LoggerModes } from './types.js';

const MIN_PRUNE_SIZE = 64;

/**
 * Tracks its loggers without keeping them alive.
 *
 * Guarantees:
 * - A logger the app drops can be garbage-collected.
 * - Every live logger receives later mode and destination changes.
 */
export class LoggersManager extends BaseLoggersManager {
    private readonly _registry = new Set<WeakRef<ProxyLogger>>();

    /** Maps each tracked logger to its entry in the registry. */
    private readonly _members = new WeakMap<ProxyLogger, WeakRef<ProxyLogger>>();

    /** Tracked loggers that came from {@link create}. */
    private readonly _managed = new WeakSet<ProxyLogger>();

    /** Registry size that triggers removing dead entries when a logger is added. */
    private _pruneAt = MIN_PRUNE_SIZE;

    public create(name: string | undefined, mode?: LoggerModes): ILogger {
        const impl = this.createImplementation(mode) ?? EMPTY_LOGGER;

        const proxy = new ProxyLogger(impl, name);
        this._track(proxy, true);
        return proxy;
    }

    public attach(instance: ILogger, name?: string): ProxyLogger {
        const proxy = new ProxyLogger(instance, name);
        this._track(proxy, false);
        this.onChanged();
        return proxy;
    }

    public recognize(instance: ILogger) {
        return instance instanceof ProxyLogger && this._members.has(instance)
            ? instance
            : null;
    }

    public detach(instance: ILogger, terminate = false) {
        const recognized = this.recognize(instance);
        if (!recognized) {
            return false;
        }

        this._registry.delete(this._members.get(recognized)!);
        this._members.delete(recognized);
        this._managed.delete(recognized);

        if (terminate) {
            recognized.disable();
        }

        return true;
    }

    protected onChanged() {
        // one implementation is shared by all managed loggers
        const impl = this.mode ? this.createImplementation() : null;
        if (!impl) {
            this._forEachLive(l => l.disable());
            return;
        }

        this._forEachLive(l => {
            if (this._managed.has(l)) {
                l.setLogger(impl);
            } else {
                l.enable();
            }
        });
    }

    private _track(proxy: ProxyLogger, managed: boolean) {
        if (this._registry.size >= this._pruneAt) {
            this._prune();
        }

        const ref = new WeakRef(proxy);
        this._registry.add(ref);
        this._members.set(proxy, ref);
        if (managed) {
            this._managed.add(proxy);
        }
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
