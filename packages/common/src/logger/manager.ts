import { type IManagedLoggerSource, ManagedLogger, type ManagedLoggerRole } from './managed.js';
import { BaseLoggersManager } from './manager.base.js';
import type { ILogger, LoggerModes } from './types.js';

const FOLLOWING: ManagedLoggerRole = { kind: 'following' };

/**
 * Hands out loggers without referencing them.
 *
 * Guarantees:
 * - A logger the app drops can be garbage-collected.
 * - Every live logger from {@link create} receives later destination changes.
 * - Every live logger from {@link create} created without a mode, and every logger from {@link attach}, receives later mode changes.
 */
export class LoggersManager extends BaseLoggersManager<ManagedLogger> {
    private readonly _source: { revision: number } & Pick<IManagedLoggerSource, 'resolve'> = {
        revision: 0,
        resolve: role => this._resolve(role),
    };

    public create(name: string | undefined, mode?: LoggerModes): ManagedLogger {
        const role: ManagedLoggerRole = mode === undefined
            ? FOLLOWING
            : { kind: 'own', implementation: this.resolveMode(mode) };

        return new ManagedLogger(this._source, name, role);
    }

    public attach(instance: ILogger, name?: string): ManagedLogger {
        return new ManagedLogger(this._source, name, { kind: 'attached', instance });
    }

    public recognize(instance: ILogger): ManagedLogger | null {
        return instance instanceof ManagedLogger && instance.isManagedBy(this._source)
            ? instance
            : null;
    }

    public detach(instance: ILogger, terminate = false) {
        const recognized = this.recognize(instance);
        if (!recognized) {
            return false;
        }

        recognized.detach(terminate);
        return true;
    }

    protected onChanged() {
        ++this._source.revision;
    }

    private _resolve(role: ManagedLoggerRole): ILogger | null {
        if (role.kind === 'following') {
            return this.implementation;
        }

        if (role.kind === 'own') {
            return this.batchWithDestinations(role.implementation);
        }

        return this.modeImplementation ? role.instance : null;
    }
}
