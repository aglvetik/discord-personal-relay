export class RecentMessageGuard {
  private readonly seen = new Map<string, number>();

  public constructor(
    private readonly ttlMs: number,
    private readonly now: () => number = Date.now,
  ) {}

  public markIfNew(key: string): boolean {
    this.sweep();

    const expiresAt = this.seen.get(key);
    if (expiresAt && expiresAt > this.now()) {
      return false;
    }

    this.seen.set(key, this.now() + this.ttlMs);
    return true;
  }

  public size(): number {
    this.sweep();
    return this.seen.size;
  }

  private sweep(): void {
    const current = this.now();
    for (const [key, expiresAt] of this.seen) {
      if (expiresAt <= current) {
        this.seen.delete(key);
      }
    }
  }
}
