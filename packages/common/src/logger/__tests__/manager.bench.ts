import type { BenchRegistration, TestContext } from 'vitest';
import { LoggersManager } from '../manager.js';
import type { ILogger } from '../types.js';

type ManagerEntry = {
    name: string;
    create: () => LoggersManager;
};

const MANAGERS: ManagerEntry[] = [
    { name: 'LoggersManager', create: () => new LoggersManager() },
];

const LIVE_LOGGERS = 1000;

let _sink = 0;

const SINK_LOGGER: ILogger = {
    log: (...args: unknown[]) => { _sink += args.length; },
    warn: (...args: unknown[]) => { _sink += args.length; },
    error: (...args: unknown[]) => { _sink += args.length; },
};

const OTHER_SINK_LOGGER: ILogger = { ...SINK_LOGGER };

describe('LoggersManager costs', () => {

    test('log call, named, enabled', async ({ bench }) => {
        await measure(bench, [
            bench('direct call', () => SINK_LOGGER.log('[bench]', 'message', 42)),
            ...MANAGERS.map(entry => {
                const logger = createLogger(entry, '[bench]', SINK_LOGGER);
                return bench(entry.name, () => logger.log('message', 42));
            }),
        ]);
    });

    test('log call, unnamed, enabled', async ({ bench }) => {
        await measure(bench, [
            bench('direct call', () => SINK_LOGGER.log('message', 42)),
            ...MANAGERS.map(entry => {
                const logger = createLogger(entry, undefined, SINK_LOGGER);
                return bench(entry.name, () => logger.log('message', 42));
            }),
        ]);
    });

    test('log call, disabled', async ({ bench }) => {
        await measure(bench, MANAGERS.map(entry => {
            const logger = createLogger(entry, '[bench]', false);
            return bench(entry.name, () => logger.log('message', 42));
        }));
    });

    test('create and use a one-off logger', async ({ bench }) => {
        await measure(bench, MANAGERS.map(entry => {
            const manager = entry.create();
            manager.setMode(SINK_LOGGER);
            return bench(entry.name, () => manager.create('[one-off]').log('message', 42));
        }));
    });

    test(`setMode with ${LIVE_LOGGERS} live loggers`, async ({ bench }) => {
        await measure(bench, MANAGERS.map(entry => {
            const manager = entry.create();
            const loggers = Array.from({ length: LIVE_LOGGERS }, (_, i) => manager.create(`[live-${i}]`));
            let flip = false;
            return bench(entry.name, () => {
                flip = !flip;
                manager.setMode(flip ? SINK_LOGGER : OTHER_SINK_LOGGER);
                loggers[0].log('message', 42);
            });
        }));
    });
});

function createLogger(entry: ManagerEntry, name: string | undefined, mode: ILogger | false) {
    const manager = entry.create();
    manager.setMode(mode);
    return manager.create(name);
}

/** `bench.compare` requires at least two registrations. */
function measure(bench: TestContext['bench'], registrations: BenchRegistration<string>[]) {
    return registrations.length > 1
        ? bench.compare(...registrations)
        : registrations[0].run();
}
