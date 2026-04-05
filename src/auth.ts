import { REST } from '@discordjs/rest';
import type { APIUser } from 'discord-api-types/v10';

import type { AppConfig } from './config.js';
import type { Logger } from './logging.js';

export interface DiscordAuthSession {
  token: string;
  user: APIUser;
  rest: REST;
}

export function createDiscordRestClient(
  config: AppConfig,
  logger: Logger,
): REST {
  const rest = new REST({
    api: 'https://discord.com/api',
    version: '10',
    timeout: config.llm.timeoutMs,
    retries: config.llm.maxRetries,
    invalidRequestWarningInterval: 25,
  });

  rest.on('rateLimited', (info: unknown) => {
    logger.warn('Discord REST rate limit encountered.', {
      info,
    });
  });

  return rest;
}

export async function authenticateDiscord(
  config: AppConfig,
  rest: REST,
  logger: Logger,
): Promise<DiscordAuthSession> {
  const token =
    config.discord.credentialMode === 'token'
      ? config.discord.token!
      : await loginWithEmailPassword(config);

  const user = await validateToken(rest, token);
  if (user.id !== config.discord.userId) {
    throw new Error(
      `DISCORD_USER_ID (${config.discord.userId}) does not match the authenticated user (${user.id}).`,
    );
  }

  logger.info('Discord session validated.', {
    userId: user.id,
    username: user.username,
  });

  return {
    token,
    user,
    rest,
  };
}

async function validateToken(rest: REST, token: string): Promise<APIUser> {
  return (await rest.get('/users/@me', {
    auth: false,
    headers: {
      Authorization: token,
    },
  })) as APIUser;
}

async function loginWithEmailPassword(_config: AppConfig): Promise<string> {
  throw new Error(
    'Email/password login is intentionally disabled in this build because Discord does not publish a stable public developer API for that flow. Use DISCORD_TOKEN instead.',
  );
}
