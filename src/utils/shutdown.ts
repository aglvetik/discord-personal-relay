import type { Logger } from '../logging.js';

export function registerShutdownHandlers(
  logger: Logger,
  shutdown: (signal: NodeJS.Signals) => Promise<void>,
): void {
  let shuttingDown = false;

  const handleSignal = (signal: NodeJS.Signals) => {
    if (shuttingDown) {
      return;
    }

    shuttingDown = true;
    logger.info('Shutdown signal received.', { signal });

    void shutdown(signal)
      .then(() => {
        logger.info('Shutdown completed.', { signal });
        process.exit(0);
      })
      .catch((error) => {
        logger.error('Shutdown failed.', { signal, error });
        process.exit(1);
      });
  };

  process.once('SIGINT', handleSignal);
  process.once('SIGTERM', handleSignal);
}
