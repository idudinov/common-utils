# Logger

Loggers that a whole app switches with one call, and that cost nothing once the app drops them.
An app creates one `LoggersManager`, hands its `createLogger` to every module, and sets the mode once, at its entry.

## Concept

The parts:
- a mode decides where logs go: `'console'`, `false` for nowhere, or a logger, or a function that returns one
- a manager, `LoggersManager`, holds the current mode and the destinations, and creates loggers
- a destination is a logger that receives the logs of every created logger, whatever the mode
- a logger, `ManagedLogger`, asks its manager for its implementation when one of its log functions is read

The manager keeps no list of its loggers: each logger reads the manager, so a change costs the same however many loggers exist.

```mermaid
flowchart LR
    Entry["app entry: setMode, addDestination"] --> Manager["LoggersManager"]
    Following["logger without a mode"] -->|reads mode and destinations| Manager
    Own["logger with its own mode"] -->|reads destinations| Manager
    Attached["attached logger"] -->|reads on or off| Manager
```

## Usage

An app exposes the manager once and sets the mode at its entry.

```ts
// logger.ts of an app
const { createLogger, setMode } = new LoggersManager().expose();
export { createLogger, setMode as setLoggerMode };

// any module
const logger = createLogger('[Checkout]');
logger.log('started');

// the app entry
setLoggerMode(config.debug ? 'console' : false);
```

A class that logs extends `Loggable` and takes the factory: `this.setLoggerFactory(createLogger, 'Checkout')`.

## Rules

The mode:
- `setMode` is meant to run once, at the app entry.
  A later call with another mode switches every logger created without a mode, such as to turn tracing on from remote config.
- A mode given as a function is called once per `setMode`, and every logger created without a mode shares its result.
- `setMode` with the current mode does nothing; `null` and `undefined` count as `false`.

A logger's own mode:
- `createLogger(name, mode)` keeps that mode for the logger's whole life, and `setMode` never changes it.
- Changing it at runtime means creating another logger, so most loggers are created without a mode.
- Modules create loggers when they are imported, usually before the app entry calls `setMode`, so an own mode that `setMode` could drop would depend on import order.

Destinations:
- `addDestination` adds a logger that receives the logs of every created logger in every mode, including `false`, and returns a function that removes it.
  Example: breadcrumbs for error tracking in production, where the mode is off.
- A destination reaches loggers created before it was added, with or without their own mode.
- An attached logger, from `attach`, follows the mode only; destinations never reach it.

Memory:
- The manager holds no reference to its loggers, so a logger the app drops is garbage-collected.
  A logger per request or per object is safe, and needs no `detach`.

Log functions, for every logger in this package, `ConsoleLogger` and `ProxyLogger` included:
- A log function is bound straight to the current function of its implementation, with the logger's name as its first argument, so devtools show the line that called it.
- A logger picks up a function that its implementation replaced, such as a `ConsoleLogger` being disabled, on the next read.
- `log`, `warn` and `error` are getters, so assigning them fails and spreading a logger copies none of them.
  To change what a logger does, give it another implementation, through `setMode`, a destination or `ProxyLogger.setLogger`.
  To watch its calls in a test, spy on the implementation; `vi.spyOn(logger, 'log')` needs the `'get'` access type.
- A function taken from a logger, such as `const { log } = logger`, keeps the function it was bound to when it was read and does not follow later changes.
  Code that keeps a logger, such as `BufferedLogger`, reads its log functions at each call.
- With destinations, a log call goes through a function that forwards it to every target, so devtools show that function's line instead of the caller's.
  Chrome DevTools show the caller's line when the package's files are on their ignore list; Vite puts `node_modules` there by default through source maps.

## Custom managers

- `BaseLoggersManager<TLogger>` holds the mode, the destinations and `expose()`; a subclass creates its loggers and decides, in `onChanged`, how they learn about a change.
- A subclass can reuse `ManagedLogger`: the logger follows any `IManagedLoggerSource`, which tells it when something changed and what its `ManagedLoggerRole` resolves to.
- A logger of its own extends `BoundLogger` and returns its implementation from `currentImplementation()`, which runs on every read of a log function; the binding rules under "Log functions" then hold for it.
- `ILoggerFactory` is the contract of `createLogger`, so code that takes a factory, such as `Loggable`, works with any manager.

## Where to start in the code

- `manager.base.ts`: the mode, the destinations and `expose()`.
- `manager.ts`: `LoggersManager`.
- `managed.ts`: `ManagedLogger` and the source it follows.
- `bound.ts`: `BoundLogger`, the base of every logger here, which binds the log functions.
- `proxy.ts`, `console.ts`: `ProxyLogger`, a switchable logger over a replaceable one, and `ConsoleLogger`, one over the console.
- `loggable.ts`, `provider.ts`: classes that hold a logger created from a factory.
- `types.ts`: `ILogger`, `ILoggerFactory` and the modes.
