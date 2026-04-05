import type { AppConfig } from '../config.js';
import type { ConversationMessage } from '../gateway/types.js';
import type { Logger } from '../logging.js';
import { normalizeWhitespace, truncateForDiscord } from '../utils/text.js';

interface DeepSeekMessage {
  role: 'system' | 'user' | 'assistant';
  content: string;
}

interface DeepSeekResponse {
  choices?: Array<{
    message?: {
      content?:
        | string
        | Array<{
            text?: string;
            type?: string;
          }>;
    };
  }>;
  error?: {
    message?: string;
  };
}

export interface LlmReply {
  content: string;
  usedFallback: boolean;
}

export class LlmService {
  public constructor(
    private readonly config: AppConfig,
    private readonly logger: Logger,
  ) {}

  public async createReply(history: ConversationMessage[], userMessage: string): Promise<LlmReply> {
    const messages: DeepSeekMessage[] = [
      { role: 'system', content: this.config.messages.systemPrompt },
      ...history,
      { role: 'user', content: userMessage },
    ];

    for (let attempt = 0; attempt <= this.config.llm.maxRetries; attempt += 1) {
      try {
        const response = await fetch(this.config.llm.apiUrl, {
          method: 'POST',
          headers: {
            Authorization: `Bearer ${this.config.llm.apiKey}`,
            'Content-Type': 'application/json',
          },
          body: JSON.stringify({
            model: this.config.llm.model,
            messages,
            temperature: this.config.llm.temperature,
            max_tokens: this.config.llm.maxTokens,
          }),
          signal: AbortSignal.timeout(this.config.llm.timeoutMs),
        });

        if (response.status === 429 && attempt < this.config.llm.maxRetries) {
          const delayMs = getRetryAfterMs(response) ?? getBackoffDelay(attempt);
          this.logger.warn('LLM API rate limited. Retrying.', {
            attempt: attempt + 1,
            delayMs,
          });
          await sleep(delayMs);
          continue;
        }

        if (response.status >= 500 && attempt < this.config.llm.maxRetries) {
          const delayMs = getBackoffDelay(attempt);
          this.logger.warn('LLM API server error. Retrying.', {
            attempt: attempt + 1,
            status: response.status,
            delayMs,
          });
          await sleep(delayMs);
          continue;
        }

        if (!response.ok) {
          const body = await response.text();
          throw new Error(`LLM request failed with status ${response.status}: ${body}`);
        }

        const payload = (await response.json()) as DeepSeekResponse;
        const content = extractContent(payload);
        if (!content) {
          throw new Error(payload.error?.message ?? 'LLM response did not contain assistant content.');
        }

        return {
          content: truncateForDiscord(content, this.config.messages.maxDiscordLength),
          usedFallback: false,
        };
      } catch (error) {
        const isRetriable = shouldRetry(error);
        if (attempt < this.config.llm.maxRetries && isRetriable) {
          const delayMs = getBackoffDelay(attempt);
          this.logger.warn('LLM request failed. Retrying.', {
            attempt: attempt + 1,
            delayMs,
            error,
          });
          await sleep(delayMs);
          continue;
        }

        this.logger.error('LLM request failed. Falling back to static reply.', {
          error,
        });

        return {
          content: this.config.messages.fallbackReply,
          usedFallback: true,
        };
      }
    }

    return {
      content: this.config.messages.fallbackReply,
      usedFallback: true,
    };
  }
}

function extractContent(payload: DeepSeekResponse): string | null {
  const content = payload.choices?.[0]?.message?.content;

  if (typeof content === 'string') {
    const normalized = normalizeWhitespace(content);
    return normalized.length > 0 ? normalized : null;
  }

  if (Array.isArray(content)) {
    const joined = normalizeWhitespace(
      content
        .map((part) => part.text)
        .filter((text): text is string => typeof text === 'string')
        .join(' '),
    );

    return joined.length > 0 ? joined : null;
  }

  return null;
}

function shouldRetry(error: unknown): boolean {
  if (error instanceof Error) {
    return (
      error.name === 'AbortError' ||
      error.name === 'TimeoutError' ||
      error instanceof TypeError
    );
  }

  return false;
}

function getBackoffDelay(attempt: number): number {
  const jitter = Math.floor(Math.random() * 250);
  return Math.min(5_000, 500 * 2 ** attempt) + jitter;
}

function getRetryAfterMs(response: Response): number | null {
  const raw = response.headers.get('retry-after');
  if (!raw) {
    return null;
  }

  const seconds = Number(raw);
  if (!Number.isFinite(seconds)) {
    return null;
  }

  return Math.max(0, Math.ceil(seconds * 1_000));
}

async function sleep(ms: number): Promise<void> {
  await new Promise((resolve) => setTimeout(resolve, ms));
}
