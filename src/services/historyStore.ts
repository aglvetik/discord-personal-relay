import type { ConversationMessage, ConversationRole } from '../gateway/types.js';

interface HistoryBucket {
  updatedAt: number;
  messages: ConversationMessage[];
}

export class HistoryStore {
  private readonly buckets = new Map<string, HistoryBucket>();

  public constructor(
    private readonly ttlMs: number,
    private readonly messageLimit: number,
    private readonly now: () => number = Date.now,
  ) {}

  public get(key: string): ConversationMessage[] {
    this.sweep();
    const bucket = this.buckets.get(key);
    if (!bucket) {
      return [];
    }

    if (this.isExpired(bucket.updatedAt)) {
      this.buckets.delete(key);
      return [];
    }

    return bucket.messages.map((message) => ({ ...message }));
  }

  public append(key: string, role: ConversationRole, content: string): void {
    this.sweep();

    const bucket = this.buckets.get(key) ?? {
      updatedAt: this.now(),
      messages: [],
    };

    bucket.updatedAt = this.now();
    bucket.messages.push({ role, content });
    bucket.messages = bucket.messages.slice(-this.messageLimit);
    this.buckets.set(key, bucket);
  }

  public delete(key: string): void {
    this.buckets.delete(key);
  }

  public size(): number {
    this.sweep();
    return this.buckets.size;
  }

  public sweep(): void {
    const current = this.now();
    for (const [key, bucket] of this.buckets) {
      if (current - bucket.updatedAt >= this.ttlMs) {
        this.buckets.delete(key);
      }
    }
  }

  private isExpired(updatedAt: number): boolean {
    return this.now() - updatedAt >= this.ttlMs;
  }
}
