import { REST } from '@discordjs/rest';
import {
  WebSocketManager,
  WebSocketShardEvents,
  type CreateWebSocketManagerOptions,
  type SessionInfo,
} from '@discordjs/ws';
import type {
  GatewayDispatchPayload,
  GatewayReadyDispatchData,
  RESTGetAPIGatewayBotResult,
} from 'discord-api-types/v10';

import type { AppConfig } from '../config.js';
import type { Logger } from '../logging.js';

interface DiscordGatewayConnectionOptions {
  config: AppConfig;
  token: string;
  logger: Logger;
  onDispatch: (payload: GatewayDispatchPayload) => Promise<void>;
}

class UserSessionWebSocketManager extends WebSocketManager {
  public constructor(
    options: CreateWebSocketManagerOptions,
    private readonly gatewayRest: REST,
  ) {
    super(options);
  }

  public override async fetchGatewayInformation(
    _force = false,
  ): Promise<RESTGetAPIGatewayBotResult> {
    const gateway = (await this.gatewayRest.get('/gateway', {
      auth: false,
    })) as { url: string };

    return {
      url: gateway.url,
      shards: 1,
      session_start_limit: {
        total: 1_000,
        remaining: 1_000,
        reset_after: 60_000,
        max_concurrency: 1,
      },
    };
  }
}

export class DiscordGatewayConnection {
  private readonly rest: REST;
  private readonly manager: WebSocketManager;
  private readonly sessionInfoByShard = new Map<number, SessionInfo | null>();

  public constructor(private readonly options: DiscordGatewayConnectionOptions) {
    if (!options.token) {
      throw new Error('DISCORD_TOKEN is required but was not provided.');
    }

    this.rest = new REST({
      version: '10',
      authPrefix: 'Bearer',
    }).setToken(options.token);

    const managerOptions = {
      token: options.token,
      intents: options.config.discord.intents,
      rest: this.rest,
      identifyProperties: options.config.discord.identifyProperties,
      retrieveSessionInfo: async (shardId: number): Promise<SessionInfo | null> =>
        this.sessionInfoByShard.get(shardId) ?? null,
      updateSessionInfo: async (
        shardId: number,
        sessionInfo: SessionInfo | null,
      ): Promise<void> => {
        if (sessionInfo) {
          this.sessionInfoByShard.set(shardId, sessionInfo);
        } else {
          this.sessionInfoByShard.delete(shardId);
        }
      },
    };

    this.manager = new UserSessionWebSocketManager(managerOptions, this.rest);

    this.bindEvents();
  }

  public async connect(): Promise<void> {
    await this.manager.connect();
    this.options.logger.info('Gateway connection started.');
  }

  public async destroy(): Promise<void> {
    await this.manager.destroy();
  }

  private bindEvents(): void {
    this.manager.on(WebSocketShardEvents.Hello, () => {
      this.options.logger.info('Gateway hello received.', {
        transport: 'discord-gateway',
      });
    });

    this.manager.on(WebSocketShardEvents.HeartbeatComplete, (stats) => {
      this.options.logger.debug('Gateway heartbeat acknowledged.', stats);
    });

    this.manager.on(WebSocketShardEvents.Ready, (payload) => {
      const ready = payload as GatewayReadyDispatchData;
      this.options.logger.info('Gateway ready.', {
        sessionId: ready.session_id,
        userId: ready.user.id,
      });
    });

    this.manager.on(WebSocketShardEvents.Resumed, () => {
      this.options.logger.info('Gateway session resumed.');
    });

    this.manager.on(WebSocketShardEvents.Dispatch, (payload) => {
      void this.options.onDispatch(payload).catch((error) => {
        this.options.logger.error('Gateway dispatch handler failed.', {
          eventType: payload.t,
          error,
        });
      });
    });

    this.manager.on(WebSocketShardEvents.Debug, (message) => {
      this.options.logger.debug('Gateway debug event.', {
        message,
      });
    });

    this.manager.on(WebSocketShardEvents.Closed, (code) => {
      this.options.logger.warn('Gateway shard closed.', {
        code,
      });
    });

    this.manager.on(WebSocketShardEvents.Error, (error) => {
      this.options.logger.error('Gateway shard error.', {
        error,
      });
    });

    this.manager.on(WebSocketShardEvents.SocketError, (error) => {
      this.options.logger.error('Gateway socket error.', {
        error,
      });
    });
  }

}
