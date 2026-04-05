import { authenticateDiscord, createDiscordRestClient } from './auth.js';
import { loadConfig } from './config.js';
import { DiscordGatewayConnection } from './gateway/connection.js';
import { GatewayEventHandler } from './gateway/eventHandler.js';
import { createLogger } from './logging.js';
import { ChannelStateStore } from './services/channelStateStore.js';
import { ContentFilter } from './services/contentFilter.js';
import { HistoryStore } from './services/historyStore.js';
import { LlmService } from './services/llm.js';
import { RecentMessageGuard } from './services/recentMessageGuard.js';
import { registerShutdownHandlers } from './utils/shutdown.js';

export async function startApplication(): Promise<void> {
  const config = loadConfig();
  const logger = createLogger(config.logging.level);

  const rest = createDiscordRestClient(config, logger.child({ component: 'rest' }));
  const session = await authenticateDiscord(config, rest, logger.child({ component: 'auth' }));

  const channelStateStore = new ChannelStateStore(
    config.storage.channelStateFilePath,
    logger.child({ component: 'channel-state' }),
  );
  await channelStateStore.load();

  const historyStore = new HistoryStore(config.memory.ttlMs, config.memory.messageLimit);
  const recentMessageGuard = new RecentMessageGuard(config.guards.recentMessageTtlMs);
  const contentFilter = new ContentFilter(config.filters.dangerousWords);
  const llmService = new LlmService(
    config,
    logger.child({ component: 'llm' }),
  );

  const eventHandler = new GatewayEventHandler({
    config,
    logger: logger.child({ component: 'events' }),
    rest,
    token: session.token,
    myUserId: session.user.id,
    llmService,
    historyStore,
    channelStateStore,
    contentFilter,
    recentMessageGuard,
  });

  const gateway = new DiscordGatewayConnection({
    config,
    token: session.token,
    logger: logger.child({ component: 'gateway' }),
    onDispatch: async (payload) => eventHandler.handleDispatch(payload),
  });

  registerShutdownHandlers(logger, async (signal) => {
    logger.info('Stopping Discord personal relay.', { signal });
    await gateway.destroy();
    await channelStateStore.flush();
  });

  await gateway.connect();

  logger.info('Discord personal relay started.', {
    userId: session.user.id,
    username: session.user.username,
  });
}
