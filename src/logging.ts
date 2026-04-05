import type { LogLevel } from './config.js';

const LEVEL_PRIORITY: Record<LogLevel, number> = {
  debug: 10,
  info: 20,
  warn: 30,
  error: 40,
};

export interface Logger {
  debug(message: string, context?: Record<string, unknown>): void;
  info(message: string, context?: Record<string, unknown>): void;
  warn(message: string, context?: Record<string, unknown>): void;
  error(message: string, context?: Record<string, unknown>): void;
  child(bindings: Record<string, unknown>): Logger;
}

export function createLogger(level: LogLevel, bindings: Record<string, unknown> = {}): Logger {
  const threshold = LEVEL_PRIORITY[level];

  const log = (entryLevel: LogLevel, message: string, context?: Record<string, unknown>) => {
    if (LEVEL_PRIORITY[entryLevel] < threshold) {
      return;
    }

    const payload = {
      ts: new Date().toISOString(),
      level: entryLevel,
      msg: message,
      ...bindings,
      ...(context ? serializeContext(context) : {}),
    };

    const output = JSON.stringify(payload);
    if (entryLevel === 'error') {
      console.error(output);
      return;
    }

    console.log(output);
  };

  return {
    debug: (message, context) => log('debug', message, context),
    info: (message, context) => log('info', message, context),
    warn: (message, context) => log('warn', message, context),
    error: (message, context) => log('error', message, context),
    child: (childBindings) => createLogger(level, { ...bindings, ...childBindings }),
  };
}

function serializeContext(context: Record<string, unknown>): Record<string, unknown> {
  return Object.fromEntries(
    Object.entries(context).map(([key, value]) => {
      if (value instanceof Error) {
        return [
          key,
          {
            name: value.name,
            message: value.message,
            stack: value.stack,
          },
        ];
      }

      return [key, value];
    }),
  );
}
