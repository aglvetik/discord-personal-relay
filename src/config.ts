import 'dotenv/config';

import { resolve } from 'node:path';

export type LogLevel = 'debug' | 'info' | 'warn' | 'error';
export type DiscordCredentialMode = 'token' | 'email-password';

const GUILD_MESSAGES_INTENT = 1 << 9;
const DIRECT_MESSAGES_INTENT = 1 << 12;
const MESSAGE_CONTENT_INTENT = 1 << 15;

export interface AppConfig {
  discord: {
    apiBaseUrl: string;
    gatewayUrl: string;
    credentialMode: DiscordCredentialMode;
    token: string | undefined;
    email: string | undefined;
    password: string | undefined;
    userId: string;
    intents: number;
    identifyProperties: {
      os: string;
      browser: string;
      device: string;
    };
  };
  commands: {
    prefix: string;
  };
  filters: {
    dangerousWords: string[];
  };
  memory: {
    messageLimit: number;
    ttlMs: number;
  };
  guards: {
    recentMessageTtlMs: number;
  };
  llm: {
    apiUrl: string;
    apiKey: string;
    model: string;
    temperature: number;
    maxTokens: number;
    timeoutMs: number;
    maxRetries: number;
  };
  messages: {
    dangerousReply: string;
    fallbackReply: string;
    systemPrompt: string;
    maxDiscordLength: number;
  };
  logging: {
    level: LogLevel;
  };
  storage: {
    channelStateFilePath: string;
  };
}

export const config = {
  discordToken: getOptionalString(process.env, 'DISCORD_TOKEN'),
  discordUserId: getOptionalString(process.env, 'DISCORD_USER_ID'),
  commandPrefix: getOptionalString(process.env, 'COMMAND_PREFIX') ?? '!',
  messageLimit: parseInt(getOptionalString(process.env, 'MESSAGE_LIMIT') ?? '10', 10),
  memoryTtlSeconds: parseInt(
    getOptionalString(process.env, 'MEMORY_TTL_SECONDS') ?? '300',
    10,
  ),
  dangerousWords: splitCommaSeparated(getOptionalString(process.env, 'DANGEROUS_WORDS')),
  dangerousReply: getOptionalString(process.env, 'DANGEROUS_REPLY') ?? 'I cannot respond to that.',
  apiFallbackReply:
    getOptionalString(process.env, 'API_FALLBACK_REPLY') ??
    'Sorry, I am having trouble right now.',
  llmApiUrl: getOptionalString(process.env, 'LLM_API_URL'),
  llmApiKey: getOptionalString(process.env, 'LLM_API_KEY'),
  llmModel: getOptionalString(process.env, 'LLM_MODEL') ?? 'deepseek-chat',
  httpTimeoutSeconds: parseInt(
    getOptionalString(process.env, 'HTTP_TIMEOUT_SECONDS') ?? '30',
    10,
  ),
  httpMaxRetries: parseInt(getOptionalString(process.env, 'HTTP_MAX_RETRIES') ?? '3', 10),
  logLevel: getOptionalString(process.env, 'LOG_LEVEL') ?? 'info',
  llmTemperature: parseFloat(getOptionalString(process.env, 'LLM_TEMPERATURE') ?? '0.7'),
  llmMaxTokens: parseInt(getOptionalString(process.env, 'LLM_MAX_TOKENS') ?? '1000', 10),
  recentMessageTtlSeconds: parseInt(
    getOptionalString(process.env, 'RECENT_MESSAGE_TTL_SECONDS') ?? '10',
    10,
  ),
  systemPrompt:
    getOptionalString(process.env, 'SYSTEM_PROMPT') ?? 'You are a helpful assistant.',
  gatewayIntents: GUILD_MESSAGES_INTENT | DIRECT_MESSAGES_INTENT | MESSAGE_CONTENT_INTENT,
};

export function loadConfig(env: NodeJS.ProcessEnv = process.env): AppConfig {
  const token = getOptionalString(env, 'DISCORD_TOKEN');
  const email = getOptionalString(env, 'DISCORD_EMAIL');
  const password = getOptionalString(env, 'DISCORD_PASSWORD');

  let credentialMode: DiscordCredentialMode;
  if (token) {
    credentialMode = 'token';
  } else if (email && password) {
    credentialMode = 'email-password';
  } else {
    throw new Error(
      'Provide either DISCORD_TOKEN or both DISCORD_EMAIL and DISCORD_PASSWORD.',
    );
  }

  const logLevel = (getOptionalString(env, 'LOG_LEVEL') ?? 'info').toLowerCase() as LogLevel;
  if (!['debug', 'info', 'warn', 'error'].includes(logLevel)) {
    throw new Error('LOG_LEVEL must be one of: debug, info, warn, error.');
  }

  const commandPrefix = getOptionalString(env, 'COMMAND_PREFIX') ?? '!';
  if (commandPrefix.length === 0) {
    throw new Error('COMMAND_PREFIX cannot be empty.');
  }

  return {
    discord: {
      apiBaseUrl: 'https://discord.com/api/v10',
      gatewayUrl: 'wss://gateway.discord.gg/?v=10&encoding=json',
      credentialMode,
      token,
      email,
      password,
      userId: getRequiredString(env, 'DISCORD_USER_ID'),
      intents: GUILD_MESSAGES_INTENT | DIRECT_MESSAGES_INTENT | MESSAGE_CONTENT_INTENT,
      identifyProperties: {
        os: 'Linux',
        browser: 'Chrome',
        device: 'Chrome',
      },
    },
    commands: {
      prefix: commandPrefix,
    },
    filters: {
      dangerousWords: splitCommaSeparated(getOptionalString(env, 'DANGEROUS_WORDS')),
    },
    memory: {
      messageLimit: getNumber(env, 'MESSAGE_LIMIT', 10, { integer: true, min: 1 }),
      ttlMs: getNumber(env, 'MEMORY_TTL_SECONDS', 300, { integer: true, min: 1 }) * 1_000,
    },
    guards: {
      recentMessageTtlMs:
        getNumber(env, 'RECENT_MESSAGE_TTL_SECONDS', 10, { integer: true, min: 1 }) * 1_000,
    },
    llm: {
      apiUrl: getRequiredString(env, 'LLM_API_URL'),
      apiKey: getRequiredString(env, 'LLM_API_KEY'),
      model: getRequiredString(env, 'LLM_MODEL'),
      temperature: getNumber(env, 'LLM_TEMPERATURE', 0.7, { min: 0, max: 2 }),
      maxTokens: getNumber(env, 'LLM_MAX_TOKENS', 1_000, { integer: true, min: 1 }),
      timeoutMs: getNumber(env, 'HTTP_TIMEOUT_SECONDS', 30, { integer: true, min: 1 }) * 1_000,
      maxRetries: getNumber(env, 'HTTP_MAX_RETRIES', 3, { integer: true, min: 0 }),
    },
    messages: {
      dangerousReply:
        getOptionalString(env, 'DANGEROUS_REPLY') ??
        'I cannot help with that. Please handle it manually.',
      fallbackReply:
        getOptionalString(env, 'API_FALLBACK_REPLY') ??
        'I am having trouble replying right now. Please try again shortly.',
      systemPrompt:
        getOptionalString(env, 'SYSTEM_PROMPT') ??
        'You are a concise, helpful personal Discord assistant.',
      maxDiscordLength: 2_000,
    },
    logging: {
      level: logLevel,
    },
    storage: {
      channelStateFilePath: resolve(process.cwd(), 'data', 'channel-state.json'),
    },
  };
}

function getRequiredString(env: NodeJS.ProcessEnv, key: string): string {
  const value = getOptionalString(env, key);
  if (!value) {
    throw new Error(`Missing required environment variable: ${key}`);
  }

  return value;
}

function getOptionalString(env: NodeJS.ProcessEnv, key: string): string | undefined {
  const value = env[key]?.trim();
  return value ? value : undefined;
}

function getNumber(
  env: NodeJS.ProcessEnv,
  key: string,
  fallback: number,
  options: {
    integer?: boolean;
    min?: number;
    max?: number;
  } = {},
): number {
  const raw = getOptionalString(env, key);
  const parsed = raw ? Number(raw) : fallback;

  if (!Number.isFinite(parsed)) {
    throw new Error(`${key} must be a valid number.`);
  }

  if (options.integer && !Number.isInteger(parsed)) {
    throw new Error(`${key} must be an integer.`);
  }

  if (options.min !== undefined && parsed < options.min) {
    throw new Error(`${key} must be >= ${options.min}.`);
  }

  if (options.max !== undefined && parsed > options.max) {
    throw new Error(`${key} must be <= ${options.max}.`);
  }

  return parsed;
}

function splitCommaSeparated(raw: string | undefined): string[] {
  if (!raw) {
    return [];
  }

  return raw
    .split(',')
    .map((value) => value.trim())
    .filter((value) => value.length > 0);
}
