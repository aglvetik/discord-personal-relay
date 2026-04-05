import type { APIMessage } from 'discord-api-types/v10';

export function escapeRegExp(value: string): string {
  return value.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
}

export function normalizeWhitespace(value: string): string {
  return value.replace(/\s+/g, ' ').trim();
}

export function caseInsensitiveIncludes(haystack: string, needle: string): boolean {
  if (!needle) {
    return false;
  }

  return haystack.toLocaleLowerCase().includes(needle.toLocaleLowerCase());
}

export function truncateForDiscord(value: string, limit = 2_000): string {
  if (value.length <= limit) {
    return value;
  }

  return `${value.slice(0, Math.max(0, limit - 3)).trimEnd()}...`;
}

export function buildMessageInputContent(
  message: Pick<APIMessage, 'attachments' | 'content' | 'embeds'>,
): string {
  const sections: string[] = [];
  const content = normalizeWhitespace(message.content);

  if (content) {
    sections.push(content);
  }

  if (message.attachments.length > 0) {
    const attachments = message.attachments.map((attachment) => attachment.filename).join(', ');
    sections.push(`[Attachments: ${attachments}]`);
  }

  if (message.embeds.length > 0) {
    const embeds = message.embeds
      .map((embed) => embed.title ?? embed.description ?? embed.type)
      .filter((value): value is string => Boolean(value))
      .slice(0, 3)
      .join(' | ');

    if (embeds) {
      sections.push(`[Embeds: ${embeds}]`);
    }
  }

  if (sections.length === 0) {
    return '[No text content]';
  }

  return sections.join('\n');
}
