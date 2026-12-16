import { BoundLogger } from './bound.js';
import type { ILogger, ILoggerSwitchable } from './types.js';

/**
 * A {@link BoundLogger} that forwards to a logger it can replace, while enabled.
 *
 * Guarantees:
 * - A log function read while disabled, or while it has no logger, does nothing.
 * - A log function read after {@link setLogger} calls the new logger.
 */
export class ProxyLogger extends BoundLogger implements ILoggerSwitchable {
    private _logger: ILogger | null = null;
    private _enabled = false;

    /**
     * @param logger - The logger to forward to; with none, the proxy starts disabled.
     * @param name - Prepended to every message; none when empty.
     */
    constructor(logger: ILogger | undefined | null, name: string | undefined = undefined) {
        super(name);
        this.setLogger(logger);
    }

    public get isEnabled() { return this._enabled; }

    /** Replaces the logger, enabling the proxy with one and disabling it without. */
    public setLogger(logger: ILogger | undefined | null) {
        this._logger = logger || null;
        if (this._logger) {
            this.enable();
        } else {
            this.disable();
        }
    }

    /** Enables the logger, replacing its name with `overrideName` when one is given. */
    public enable(overrideName: string | null = null) {
        if (overrideName) {
            this.setName(overrideName);
        }

        this._enabled = true;

        return this;
    }

    public disable() {
        this._enabled = false;

        return this;
    }

    protected currentImplementation() {
        return this._enabled ? this._logger : null;
    }
}
