import { batchLoggers, type ILogger, type ILoggerFactory, type LoggerFunction, type LoggerModes, LoggersManager } from '../index.js';
import { faker } from '@faker-js/faker';
import fc from 'fast-check';
import type { MockInstance } from 'vitest';
import { toArbitrary } from '../../../utils/tests/main.js';
import { CONSOLE, ConsoleLogger } from '../console.js';
import { EMPTY_FUNCTION, EMPTY_LOGGER } from '../empty.js';
import type { BaseLoggersManager } from '../manager.base.js';
import { ProxyLogger } from '../proxy.js';

type TestLogger = ILogger & { readonly isEnabled: boolean };
type TestManager = BaseLoggersManager<TestLogger>;

type ManagerEntry = {
  name: string;
  create: () => TestManager;
};

const MANAGERS: ManagerEntry[] = [
  { name: 'LoggersManager', create: () => new LoggersManager() },
];

const NO_IMPLEMENTATION_MODES: { name: string; mode: LoggerModes }[] = [
  { name: 'false', mode: false },
  { name: 'a getter returning null', mode: () => null! },
];

describe('#logger-tests', () => {

  const createCustomLogger = () => ({
    log: vi.fn(),
    warn: vi.fn(),
    error: vi.fn(),
  } satisfies ILogger);

  const createConsoleMocks = () => ({
    log: vi.spyOn(CONSOLE, 'log').mockImplementation(EMPTY_FUNCTION),
    warn: vi.spyOn(CONSOLE, 'warn').mockImplementation(EMPTY_FUNCTION),
    error: vi.spyOn(CONSOLE, 'error').mockImplementation(EMPTY_FUNCTION),
  } satisfies Record<keyof ILogger, MockInstance<LoggerFunction>>);

  const loggerMethods = Object.keys(createCustomLogger()) as (keyof ILogger)[];
  const clearMocks = (mocks: ReturnType<typeof createConsoleMocks>) => loggerMethods.forEach(m => mocks[m].mockClear());

  test('console / base', () => {
    const consoleMocks = createConsoleMocks();

    const base = new ConsoleLogger('test');
    base.enable();

    base.log('log');
    expect(consoleMocks.log).toHaveBeenCalledWith('test', 'log');

    base.warn('warn');
    expect(consoleMocks.warn).toHaveBeenCalledWith('test', 'warn');

    base.error('error');
    expect(consoleMocks.error).toHaveBeenCalledWith('test', 'error');

    clearMocks(consoleMocks);
  });

  describe.each(MANAGERS)('$name', ({ create }) => {
    let manager: TestManager;
    let logger: ILogger;
    let getMode: () => LoggerModes;
    let setMode: TestManager['setMode'];
    let createLogger: ILoggerFactory;

    beforeEach(() => {
      manager = create();
      ({ logger, getMode, setMode, createLogger } = manager.expose());
    });

    it('use logger without mode (default logger)', () => {
      const _textToLog = toArbitrary(() => faker.internet.url());
      let iteration = 0;

      const consoleMocks = createConsoleMocks();

      fc.assert(
        fc.property(_textToLog, (textToLog) => {
          const methodName = loggerMethods[iteration];
          logger[methodName](textToLog);

          expect(getMode()).toBe(false);
          expect(consoleMocks[methodName]).not.toHaveBeenCalled();

          ++iteration;
        }), {
        numRuns: loggerMethods.length,
      });

      clearMocks(consoleMocks);
    });

    it('use logger with runtime mode disabling', () => {
      const _textToLog: fc.Arbitrary<string> = toArbitrary(() => faker.lorem.word());
      const consoleMocks = createConsoleMocks();

      let iteration = 0;
      fc.assert(
        fc.property(_textToLog, (textToLog) => {
          // set mode before or after creating a new logger

          if (iteration % 2 === 0) {
            setMode('console');
            setMode(() => createCustomLogger());
            setMode(false);
          }
          const logger = createLogger(faker.lorem.word());
          if (iteration % 2 === 1) {
            setMode('console');
            setMode(() => createCustomLogger());
            setMode(false);
          }

          const methodName = loggerMethods[iteration % 3];
          logger[methodName](textToLog);

          expect(getMode()).toBe(false);
          expect(consoleMocks[methodName]).not.toHaveBeenCalled();
          ++iteration;
        }), {
        numRuns: loggerMethods.length * 2,
      });

      clearMocks(consoleMocks);
    });

    it('use logger with \'null\' mode', () => {
      const _textToLog: fc.Arbitrary<string> = toArbitrary(() => faker.internet.url());

      let iteration = 0;
      fc.assert(
        fc.property(_textToLog, (textToLog) => {
          if (iteration % 2 === 0) setMode(undefined);
          const logger = createLogger(faker.lorem.word());
          if (iteration % 2 === 1) setMode(null);

          const methodName = loggerMethods[iteration % 3];
          logger[methodName](textToLog);

          const spyLogger = vi.spyOn(CONSOLE, methodName);

          expect(getMode()).toBeFalsy();
          expect(spyLogger).not.toHaveBeenCalled();
          ++iteration;
        }), {
        numRuns: loggerMethods.length * 2,
      });
    });

    it('use logger with \'console\' mode', () => {
      const loggerName = `[${faker.lorem.word()}]`;
      const _textToLog: fc.Arbitrary<string> = toArbitrary(() => faker.lorem.word());
      const consoleMocks = createConsoleMocks();

      let iteration = 0;
      fc.assert(
        fc.property(_textToLog, (textToLog) => {

          if (iteration % 2 === 0) setMode('console');
          const logger = createLogger(loggerName);
          if (iteration % 2 === 1) setMode('console');
          const methodName = loggerMethods[iteration % 3];
          logger[methodName](textToLog);

          expect(getMode()).toBe('console');
          expect(consoleMocks[methodName]).toHaveBeenCalledWith(loggerName, textToLog);
          consoleMocks[methodName].mockClear();

          ++iteration;
        }), {
        numRuns: loggerMethods.length * 2,
      });

      clearMocks(consoleMocks);
    });

    it('use logger with custom mode', () => {
      const loggerName = `[${faker.lorem.word()}]`;
      const _textToLog: fc.Arbitrary<string> = toArbitrary(() => faker.lorem.word());

      const customLogger = createCustomLogger();
      const customLoggerGetter = () => customLogger;

      let iteration = 0;
      fc.assert(
        fc.property(_textToLog, (textToLog) => {
          if (iteration % 2 === 0) {
            setMode(customLoggerGetter);
          }
          const logger = createLogger(loggerName);
          if (iteration % 2 === 1) {
            setMode(customLoggerGetter);
          }

          const methodName = loggerMethods[iteration % 3];
          logger[methodName](textToLog);

          const impl = customLogger[methodName];

          expect(getMode()).toBe(customLoggerGetter);
          expect(impl).toHaveBeenCalledWith(loggerName, textToLog);
          impl.mockClear();
          ++iteration;
        }), {
        numRuns: loggerMethods.length * 2,
      });
    });

    it('use logger with override mode #override', () => {

      const loggerName = `[${faker.lorem.word()}]`;
      const _textToLog: fc.Arbitrary<string> = toArbitrary(() => faker.lorem.word());
      const consoleMocks = createConsoleMocks();

      const customLogger = createCustomLogger();
      const customLoggerGetter = () => customLogger;

      setMode('console');

      let iteration = 0;
      fc.assert(
        fc.property(_textToLog, (textToLog) => {
          const loggerDisabled = createLogger(loggerName, false);
          const loggerCustom = createLogger(loggerName, customLoggerGetter);

          const methodName = loggerMethods[iteration % 3];
          loggerDisabled[methodName](textToLog);
          expect(consoleMocks[methodName]).not.toHaveBeenCalled();

          loggerCustom[methodName](textToLog);

          expect(consoleMocks[methodName]).not.toHaveBeenCalled();

          const impl = customLogger[methodName];
          expect(impl).toHaveBeenCalledWith(loggerName, textToLog);
          impl.mockClear();

          ++iteration;
        }), {
        numRuns: loggerMethods.length,
      });

      expect(getMode()).toBe('console');
      clearMocks(consoleMocks);

    });

    it('batches loggers', () => {

      const loggerName = `[${faker.lorem.word()}]`;
      const _textToLog: fc.Arbitrary<string> = toArbitrary(() => faker.lorem.word());
      const consoleMocks = createConsoleMocks();
      const customLogger = createCustomLogger();
      const customLoggerGetter = () => customLogger;

      setMode(false);

      let iteration = 0;
      fc.assert(
        fc.property(_textToLog, (textToLog) => {
          const logger = batchLoggers(
            createLogger(loggerName, 'console'),
            createLogger(loggerName, customLoggerGetter),
          );

          const methodName = loggerMethods[iteration % 3];
          logger[methodName](textToLog);

          expect(consoleMocks[methodName]).toHaveBeenCalledWith(loggerName, textToLog);
          const impl = customLogger[methodName];
          expect(impl).toHaveBeenCalledWith(loggerName, textToLog);
          impl.mockClear();

          ++iteration;
        }), {
        numRuns: loggerMethods.length,
      });

      expect(getMode()).toBe(false);
      clearMocks(consoleMocks);

      expect(batchLoggers(null, undefined)).toStrictEqual(EMPTY_LOGGER);
    });

    it('correctly initializes if created with empty name after mode is set #after', () => {

      const customLogger = createCustomLogger();
      const customLoggerGetter = () => customLogger;

      setMode(customLoggerGetter);

      const logger = createLogger('');
      logger.log('test');

      expect(customLogger.log).toHaveBeenCalledWith('test');
      clearMocks(customLogger);
    });

    test('manager / attach + detach', () => {
      const mock = createCustomLogger();

      const logger = manager.attach(mock);
      expect(manager.recognize(mock)).toBeNull();
      expect(manager.recognize(logger)).toBe(logger);
      expect(manager.mode).toBe(false);

      manager.setMode('console');
      expect(manager.mode).toBe('console');
      expect(logger.isEnabled).toBe(true);
      logger.log('enabled');
      expect(mock.log).toHaveBeenCalledWith('enabled');

      manager.setMode(false);
      expect(manager.mode).toBe(false);
      expect(logger.isEnabled).toBe(false);
      logger.log('disabled');
      expect(mock.log).toHaveBeenCalledTimes(1);

      expect(manager.detach(mock)).toBe(false);

      expect(manager.detach(logger)).toBe(true);
      expect(manager.recognize(logger)).toBeNull();
      expect(logger.isEnabled).toBe(false);

      manager.setMode('console');
      expect(logger.isEnabled).toBe(false);

      const logger2 = manager.attach(mock);
      expect(logger2.isEnabled).toBe(true);
      expect(manager.detach(logger2, true)).toBe(true);
      expect(logger2.isEnabled).toBe(false);
    });

    test('manager / destinations', () => {
      const mockMode = createCustomLogger();
      const mockDest = createCustomLogger();

      manager.setMode(mockMode);
      expect(manager.mode).toBe(mockMode);

      const removeDest = manager.addDestination(mockDest, 'dest');
      expect((manager as any)._destinations).toHaveLength(1);

      const logger = manager.create('test');
      logger.log('log');

      expect(mockMode.log).toHaveBeenCalledWith('test', 'log');
      expect(mockDest.log).toHaveBeenCalledWith('dest', 'test', 'log');

      mockMode.log.mockClear();
      mockDest.log.mockClear();

      removeDest();
      expect((manager as any)._destinations).toHaveLength(0);
      expect(manager.mode).toBe(mockMode);

      logger.log('log2');
      expect(mockMode.log).toHaveBeenCalledWith('test', 'log2');
      expect(mockDest.log).not.toHaveBeenCalled();

      mockMode.log.mockClear();
      mockDest.log.mockClear();

      manager.setMode(() => null!);
      logger.log('log3');

      expect(mockMode.log).not.toHaveBeenCalled();
      expect(mockDest.log).not.toHaveBeenCalled();
    });

    test('manager / mode change keeps loggers created with their own mode', () => {
      const own = createCustomLogger();
      const next = createCustomLogger();

      const logger = manager.create('test', own);
      logger.log('before');
      expect(own.log).toHaveBeenCalledWith('test', 'before');

      manager.setMode(next);
      logger.log('after');

      expect(own.log).toHaveBeenCalledWith('test', 'after');
      expect(next.log).not.toHaveBeenCalled();
    });

    test('manager / own mode false stays disabled for the main output after a mode change', () => {
      const next = createCustomLogger();

      const logger = manager.create('test', false);
      manager.setMode(next);
      logger.log('log');

      expect(next.log).not.toHaveBeenCalled();
    });

    test('manager / setting the current mode does not call the mode again', () => {
      const mode = vi.fn(createCustomLogger);

      manager.setMode(mode);
      manager.setMode(mode);

      expect(mode).toHaveBeenCalledTimes(1);
    });

    test('manager / mode function runs once per mode change', () => {
      const first = vi.fn(createCustomLogger);
      const second = vi.fn(createCustomLogger);

      manager.setMode(first);
      manager.create('created');
      manager.create('own', createCustomLogger());
      manager.attach(createCustomLogger(), 'attached');
      const removeDest = manager.addDestination(createCustomLogger(), 'dest');
      manager.create('after destination');
      removeDest();
      manager.create('after removal');

      expect(first).toHaveBeenCalledTimes(1);

      manager.setMode(second);
      manager.create('created');
      manager.attach(createCustomLogger(), 'attached');

      expect(first).toHaveBeenCalledTimes(1);
      expect(second).toHaveBeenCalledTimes(1);
    });

    test('manager / mode function of a logger created with its own mode runs once', () => {
      const own = createCustomLogger();
      const ownMode = vi.fn(() => own);
      const dest = createCustomLogger();

      manager.addDestination(dest, 'dest');
      const logger = manager.create('test', ownMode);
      manager.setMode(createCustomLogger());
      const removeOther = manager.addDestination(createCustomLogger(), 'other');
      removeOther();
      logger.log('1');
      logger.log('2');

      expect(ownMode).toHaveBeenCalledTimes(1);
      expect(own.log).toHaveBeenCalledTimes(2);
      expect(dest.log).toHaveBeenCalledTimes(2);
    });

    test('manager / destinations reach loggers created with their own mode', () => {
      const own = createCustomLogger();
      const early = createCustomLogger();
      const late = createCustomLogger();

      const removeEarly = manager.addDestination(early, 'early');
      const logger = manager.create('test', own);
      const removeLate = manager.addDestination(late, 'late');
      logger.log('1');

      expect(own.log).toHaveBeenCalledWith('test', '1');
      expect(early.log).toHaveBeenCalledWith('early', 'test', '1');
      expect(late.log).toHaveBeenCalledWith('late', 'test', '1');

      removeEarly();
      removeLate();
      logger.log('2');

      expect(own.log).toHaveBeenCalledTimes(2);
      expect(early.log).toHaveBeenCalledTimes(1);
      expect(late.log).toHaveBeenCalledTimes(1);
    });

    test.each(NO_IMPLEMENTATION_MODES)('manager / destinations reach a logger created with the own mode $name', ({ mode }) => {
      const main = createCustomLogger();
      const dest = createCustomLogger();

      manager.setMode(main);
      const logger = manager.create('test', mode);
      manager.addDestination(dest, 'dest');
      logger.log('log');

      expect(dest.log).toHaveBeenCalledWith('dest', 'test', 'log');
      expect(main.log).not.toHaveBeenCalled();
    });

    test('manager / attaching a logger keeps loggers created with their own mode', () => {
      const own = createCustomLogger();
      const current = createCustomLogger();

      manager.setMode(current);
      const logger = manager.create('test', own);
      manager.attach(createCustomLogger(), 'attached');
      logger.log('log');

      expect(own.log).toHaveBeenCalledWith('test', 'log');
      expect(current.log).not.toHaveBeenCalled();
    });

    test('manager / destination changes reach loggers created before them', () => {
      const mode = createCustomLogger();
      const dest = createCustomLogger();

      manager.setMode(mode);
      const logger = manager.create('test');

      const removeDest = manager.addDestination(dest, 'dest');
      logger.log('added');
      expect(dest.log).toHaveBeenCalledWith('dest', 'test', 'added');

      removeDest();
      logger.log('removed');
      expect(dest.log).toHaveBeenCalledTimes(1);
      expect(mode.log).toHaveBeenCalledWith('test', 'removed');
    });

    test('manager / detached logger is not updated', () => {
      const first = createCustomLogger();
      const second = createCustomLogger();
      const dest = createCustomLogger();

      manager.setMode(first);
      const logger = manager.create('test');
      expect(manager.detach(logger)).toBe(true);

      manager.setMode(second);
      manager.addDestination(dest);
      logger.log('log');

      expect(first.log).toHaveBeenCalledWith('test', 'log');
      expect(second.log).not.toHaveBeenCalled();
      expect(dest.log).not.toHaveBeenCalled();
    });

    test('manager / detach takes the current implementation of a logger not read since the last change', () => {
      const first = createCustomLogger();
      const second = createCustomLogger();
      const third = createCustomLogger();

      manager.setMode(first);
      const logger = manager.create('test');
      manager.setMode(second);

      expect(manager.detach(logger)).toBe(true);
      manager.setMode(third);
      logger.log('log');

      expect(second.log).toHaveBeenCalledWith('test', 'log');
      expect(first.log).not.toHaveBeenCalled();
      expect(third.log).not.toHaveBeenCalled();
    });

    test.each(NO_IMPLEMENTATION_MODES)('manager / destinations receive logs of created loggers when the mode is $name', ({ mode }) => {
      const main = createCustomLogger();
      const dest = createCustomLogger();
      const instance = createCustomLogger();

      manager.setMode(main);
      const before = manager.create('before');
      const attached = manager.attach(instance, 'attached');

      manager.setMode(mode);
      const removeDest = manager.addDestination(dest, 'dest');
      const after = manager.create('after');

      before.log('1');
      after.log('2');
      attached.log('3');

      expect(dest.log).toHaveBeenCalledTimes(2);
      expect(dest.log).toHaveBeenCalledWith('dest', 'before', '1');
      expect(dest.log).toHaveBeenCalledWith('dest', 'after', '2');
      expect(main.log).not.toHaveBeenCalled();
      expect(instance.log).not.toHaveBeenCalled();

      removeDest();
      before.log('4');
      after.log('5');

      expect(dest.log).toHaveBeenCalledTimes(2);
    });

    test('manager / default logger reaches a destination added later when the mode is false', () => {
      const dest = createCustomLogger();

      manager.addDestination(dest, 'dest');
      logger.log('log');

      expect(dest.log).toHaveBeenCalledWith('dest', 'log');
    });

    test('manager / default logger follows the mode', () => {
      const mode = createCustomLogger();

      setMode(mode);
      logger.log('log');

      expect(mode.log).toHaveBeenCalledWith('log');
    });

    test('manager / attached logger keeps its instance on mode change', () => {
      const instance = createCustomLogger();
      const mode = createCustomLogger();

      const logger = manager.attach(instance, 'attached');
      manager.setMode(mode);
      logger.log('log');

      expect(instance.log).toHaveBeenCalledWith('attached', 'log');
      expect(mode.log).not.toHaveBeenCalled();
    });

    test.each(loggerMethods)('manager / a logger follows %s of a console logger used as the mode', method => {
      const consoleMocks = createConsoleMocks();
      const consoleLogger = new ConsoleLogger().enable();

      manager.setMode(consoleLogger);
      const logger = manager.create(undefined);

      logger[method]('enabled');
      consoleLogger.disable();
      logger[method]('disabled');
      consoleLogger.enable();
      logger[method]('enabled again');

      expect(consoleMocks[method]).toHaveBeenCalledWith('enabled');
      expect(consoleMocks[method]).not.toHaveBeenCalledWith('disabled');
      expect(consoleMocks[method]).toHaveBeenCalledWith('enabled again');

      clearMocks(consoleMocks);
    });

    test('manager / a logger follows the mode change of another manager used as the mode', () => {
      const other = create();
      const first = createCustomLogger();
      const second = createCustomLogger();

      other.setMode(first);
      manager.setMode(other.create(undefined));
      const logger = manager.create(undefined);

      logger.log('before');
      other.setMode(second);
      logger.log('after');

      expect(first.log).toHaveBeenCalledWith('before');
      expect(first.log).not.toHaveBeenCalledWith('after');
      expect(second.log).toHaveBeenCalledWith('after');
    });

    test('manager / does not keep a created logger alive', async () => {
      manager.setMode(createCustomLogger());
      const ref = weakRefTo(() => manager.create('test'));

      await collectGarbage();

      expect(ref.deref()).toBeUndefined();
    });

    test('manager / does not keep a logger created with its own mode alive', async () => {
      const ref = weakRefTo(() => manager.create('test', createCustomLogger));

      await collectGarbage();

      expect(ref.deref()).toBeUndefined();
    });

    test('manager / does not keep an attached logger alive', async () => {
      const instance = createCustomLogger();
      manager.setMode(createCustomLogger());
      const ref = weakRefTo(() => manager.attach(instance, 'test'));

      await collectGarbage();

      expect(ref.deref()).toBeUndefined();
    });

    test('manager / live logger still follows changes after garbage collection', async () => {
      const first = createCustomLogger();
      const second = createCustomLogger();
      manager.setMode(first);

      const created = manager.create('created');
      const attached = manager.attach(createCustomLogger(), 'attached');

      await collectGarbage();

      manager.setMode(second);
      created.log('log');

      expect(second.log).toHaveBeenCalledWith('created', 'log');
      expect(attached.isEnabled).toBe(true);
    });
  });

  describe('call site', () => {

    const createStackRecorder = () => {
      const recorder = {
        stack: '',
        logger: {
          log: () => { recorder.stack = new Error().stack ?? ''; },
          warn: EMPTY_FUNCTION,
          error: EMPTY_FUNCTION,
        } satisfies ILogger,
      };
      return recorder;
    };

    test('a named logger calls the implementation straight from the caller', () => {
      const manager = new LoggersManager();
      const recorder = createStackRecorder();
      manager.setMode(recorder.logger);

      manager.create('test').log('message');

      const callerFrame = recorder.stack.split('\n')[2];
      expect(callerFrame).toContain(import.meta.filename);
    });

    test('a named proxy logger calls the implementation straight from the caller', () => {
      const recorder = createStackRecorder();

      new ProxyLogger(recorder.logger, 'test').log('message');

      const callerFrame = recorder.stack.split('\n')[2];
      expect(callerFrame).toContain(import.meta.filename);
    });

    test('a named console logger calls the console straight from the caller', () => {
      const recorder = createStackRecorder();
      const consoleMocks = createConsoleMocks();
      consoleMocks.log.mockImplementation(recorder.logger.log);

      new ConsoleLogger('test').enable().log('message');

      const callerFrames = recorder.stack.split('\n').slice(2);
      const callerIndex = callerFrames.findIndex(frame => frame.includes(import.meta.filename));
      expect(callerFrames.slice(0, callerIndex).every(frame => frame.includes('node_modules'))).toBe(true);

      clearMocks(consoleMocks);
    });
  });

  describe('log functions follow their implementation', () => {

    const NAMES = [undefined, '[proxy]'];

    test.each(loggerMethods)('proxy loggers, named and unnamed, follow %s of a console logger they wrap', method => {
      const consoleMocks = createConsoleMocks();
      const consoleLogger = new ConsoleLogger().enable();
      const proxies = NAMES.map(name => new ProxyLogger(consoleLogger, name));

      proxies.forEach(proxy => proxy[method]('enabled'));
      consoleLogger.disable();
      proxies.forEach(proxy => proxy[method]('disabled'));
      consoleLogger.enable();
      proxies.forEach(proxy => proxy[method]('enabled again'));

      NAMES.forEach(name => {
        const prefix = name ? [name] : [];
        expect(consoleMocks[method]).toHaveBeenCalledWith(...prefix, 'enabled');
        expect(consoleMocks[method]).not.toHaveBeenCalledWith(...prefix, 'disabled');
        expect(consoleMocks[method]).toHaveBeenCalledWith(...prefix, 'enabled again');
      });

      clearMocks(consoleMocks);
    });

    test('proxy loggers, named and unnamed, follow the mode change of a manager that created their logger', () => {
      const manager = new LoggersManager();
      const first = createCustomLogger();
      const second = createCustomLogger();
      manager.setMode(first);

      const proxies = NAMES.map(name => new ProxyLogger(manager.create(undefined), name));
      proxies.forEach(proxy => proxy.log('before'));
      manager.setMode(second);
      proxies.forEach(proxy => proxy.log('after'));

      NAMES.forEach(name => {
        const prefix = name ? [name] : [];
        expect(first.log).toHaveBeenCalledWith(...prefix, 'before');
        expect(first.log).not.toHaveBeenCalledWith(...prefix, 'after');
        expect(second.log).toHaveBeenCalledWith(...prefix, 'after');
      });
    });

    test.each(loggerMethods)('the %s functions stay the same until the implementation replaces its own', method => {
      const implementation = createCustomLogger();
      const manager = new LoggersManager();
      manager.setMode(implementation);
      const loggers = [
        new ProxyLogger(implementation, '[proxy]'),
        new ProxyLogger(implementation),
        manager.create('[managed]'),
        manager.create(undefined),
      ];

      const before = loggers.map(logger => logger[method]);
      loggers.forEach((logger, i) => expect(logger[method]).toBe(before[i]));

      implementation[method] = vi.fn();
      loggers.forEach((logger, i) => expect(logger[method]).not.toBe(before[i]));
    });

    test('a logger uses the replaced name after enable', () => {
      const consoleMocks = createConsoleMocks();
      const logger = new ConsoleLogger('first').enable();

      logger.log('before');
      logger.enable('second');
      logger.log('after');

      expect(consoleMocks.log).toHaveBeenCalledWith('first', 'before');
      expect(consoleMocks.log).toHaveBeenCalledWith('second', 'after');

      clearMocks(consoleMocks);
    });
  });

});

/** Runs in a later macrotask: a `WeakRef` target stays alive until the microtask queue drains. */
function collectGarbage() {
  const collect = globalThis.gc;
  if (!collect) {
    throw new Error('gc is unavailable: run Node with --expose-gc');
  }

  return new Promise<void>(resolve => setTimeout(() => {
    collect();
    resolve();
  }, 0));
}

/** Creates the logger in its own frame, so no caller variable keeps it alive. */
function weakRefTo<T extends object>(factory: () => T) {
  return new WeakRef(factory());
}
