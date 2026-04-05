import { escapeRegExp } from '../utils/text.js';

export class ContentFilter {
  private readonly pattern: RegExp | null;

  public constructor(words: string[]) {
    const sanitized = [...new Set(words.map((word) => word.trim()).filter(Boolean))];
    this.pattern =
      sanitized.length > 0 ? new RegExp(`\\b(?:${sanitized.map(escapeRegExp).join('|')})\\b`, 'iu') : null;
  }

  public matches(content: string): boolean {
    if (!this.pattern) {
      return false;
    }

    return this.pattern.test(content);
  }
}
