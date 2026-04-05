import { mkdir, readFile, writeFile } from 'node:fs/promises';
import { dirname } from 'node:path';

import type { Logger } from '../logging.js';

export class ChannelStateStore {
  private readonly states = new Map<string, boolean>();
  private dirty = false;

  public constructor(
    private readonly filePath: string,
    private readonly logger: Logger,
    private readonly defaultEnabled = true,
  ) {}

  public async load(): Promise<void> {
    try {
      const raw = await readFile(this.filePath, 'utf8');
      const parsed = JSON.parse(raw) as Record<string, boolean>;

      for (const [channelId, enabled] of Object.entries(parsed)) {
        if (typeof enabled === 'boolean') {
          this.states.set(channelId, enabled);
        }
      }
    } catch (error) {
      const code = getErrorCode(error);
      if (code !== 'ENOENT') {
        this.logger.warn('Failed to load persisted channel state. Starting with defaults.', {
          filePath: this.filePath,
          error,
        });
      }
    }
  }

  public isEnabled(channelId: string): boolean {
    return this.states.get(channelId) ?? this.defaultEnabled;
  }

  public hasOverride(channelId: string): boolean {
    return this.states.has(channelId);
  }

  public async setEnabled(channelId: string, enabled: boolean): Promise<void> {
    this.states.set(channelId, enabled);
    this.dirty = true;
    await this.flush();
  }

  public async flush(): Promise<void> {
    if (!this.dirty) {
      return;
    }

    const payload = Object.fromEntries(
      [...this.states.entries()].sort(([left], [right]) => left.localeCompare(right)),
    );

    await mkdir(dirname(this.filePath), { recursive: true });
    await writeFile(this.filePath, `${JSON.stringify(payload, null, 2)}\n`, 'utf8');
    this.dirty = false;
  }
}

function getErrorCode(error: unknown): string | undefined {
  if (typeof error === 'object' && error && 'code' in error && typeof error.code === 'string') {
    return error.code;
  }

  return undefined;
}
