import 'dotenv/config';

import { startApplication } from './main.js';

void startApplication().catch((error) => {
  const payload =
    error instanceof Error
      ? { message: error.message, stack: error.stack }
      : { error: String(error) };

  console.error(
    JSON.stringify({
      ts: new Date().toISOString(),
      level: 'error',
      msg: 'Startup failed.',
      ...payload,
    }),
  );

  process.exit(1);
});
