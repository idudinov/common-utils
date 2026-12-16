import type { ILogger, ILoggerFactory, LoggerFunction, LoggerModes } from './types.js';
import { ConsoleLogger } from './console.js';
import { batchLoggers } from './batch.js';
import { BoundLogger } from './bound.js';
import { type IManagedLoggerSource, ManagedLogger, type ManagedLoggerRole } from './managed.js';
import { BaseLoggersManager } from './manager.base.js';
import { LoggersManager } from './manager.js';
import { Loggable } from './loggable.js';
import { LoggerProvider } from './provider.js';
import { ProxyLogger } from './proxy.js';

export type { ILogger, ILoggerFactory, IManagedLoggerSource, LoggerFunction, LoggerModes, ManagedLoggerRole };
export {
    ConsoleLogger,
    batchLoggers,
    BaseLoggersManager,
    BoundLogger,
    LoggersManager,
    ManagedLogger,
    ProxyLogger,
    Loggable,
    LoggerProvider,
};
