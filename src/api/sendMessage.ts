import type { REST } from '@discordjs/rest';
import type { RESTPostAPIChannelMessageJSONBody } from 'discord-api-types/v10';

import { normalizeWhitespace, truncateForDiscord } from '../utils/text.js';

export interface SendMessageOptions {
  rest: REST;
  token: string;
  channelId: string;
  content: string;
  replyToMessageId?: string;
}

export async function sendMessage(options: SendMessageOptions): Promise<void> {
  const content = truncateForDiscord(
    normalizeWhitespace(options.content) || '...',
  );

  const body: RESTPostAPIChannelMessageJSONBody = {
    content,
    allowed_mentions: {
      parse: [],
      replied_user: false,
    },
  };

  if (options.replyToMessageId) {
    body.message_reference = {
      message_id: options.replyToMessageId,
    };
  }

  await options.rest.post(`/channels/${options.channelId}/messages`, {
    auth: false,
    headers: {
      Authorization: options.token,
    },
    body,
  });
}
