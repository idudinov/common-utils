import type { ILogger, ILoggerFactory, LoggerFunction, LoggerModes } from './types.js';
import { ConsoleLogger } from './console.js';
import { batchLoggers } from './batch.js';
import { type IManagedLoggerSource, ManagedLogger, type ManagedLoggerRole } from './managed.js';
import { BaseLoggersManager } from './manager.base.js';
import { LoggersManager } from './manager.js';
import { Loggable } from './loggable.js';
import { LoggerProvider } from './provider.js';
import { ProxyLogger } from './proxy.js';

export type { ILogger, ILoggerFactory, IManagedLoggerSource, LoggerFunction, LoggerModes, ManagedLoggerRole };
export { NamedLogger } from './named.js';
export {
    ConsoleLogger,
    batchLoggers,
    BaseLoggersManager,
    LoggersManager,
    ManagedLogger,
    ProxyLogger,
    Loggable,
    LoggerProvider,
};
