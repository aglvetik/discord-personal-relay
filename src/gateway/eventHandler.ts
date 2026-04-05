import type { REST } from '@discordjs/rest';

import type { AppConfig } from '../config.js';
import { getChannel } from '../api/getChannel.js';
import { sendMessage } from '../api/sendMessage.js';
import {
  ChannelType,
  type GatewayDispatchPayload,
  type GatewayMessageCreateDispatchData,
} from './types.js';
import type { Logger } from '../logging.js';
import type { ChannelStateStore } from '../services/channelStateStore.js';
import type { ContentFilter } from '../services/contentFilter.js';
import type { HistoryStore } from '../services/historyStore.js';
import type { LlmService } from '../services/llm.js';
import type { RecentMessageGuard } from '../services/recentMessageGuard.js';
import { shouldReply } from '../services/replyPolicy.js';
import { buildMessageInputContent, escapeRegExp, normalizeWhitespace, truncateForDiscord } from '../utils/text.js';

interface GatewayEventHandlerDependencies {
  config: AppConfig;
  logger: Logger;
  rest: REST;
  token: string;
  myUserId: string;
  llmService: LlmService;
  historyStore: HistoryStore;
  channelStateStore: ChannelStateStore;
  contentFilter: ContentFilter;
  recentMessageGuard: RecentMessageGuard;
}

type ControlCommand = 'start' | 'stop' | 'status';

export class GatewayEventHandler {
  private readonly config: AppConfig;
  private readonly logger: Logger;
  private readonly rest: REST;
  private readonly token: string;
  private readonly myUserId: string;
  private readonly llmService: LlmService;
  private readonly historyStore: HistoryStore;
  private readonly channelStateStore: ChannelStateStore;
  private readonly contentFilter: ContentFilter;
  private readonly recentMessageGuard: RecentMessageGuard;
  private readonly channelTypeCache = new Map<string, ChannelType>();

  public constructor(dependencies: GatewayEventHandlerDependencies) {
    this.config = dependencies.config;
    this.logger = dependencies.logger;
    this.rest = dependencies.rest;
    this.token = dependencies.token;
    this.myUserId = dependencies.myUserId;
    this.llmService = dependencies.llmService;
    this.historyStore = dependencies.historyStore;
    this.channelStateStore = dependencies.channelStateStore;
    this.contentFilter = dependencies.contentFilter;
    this.recentMessageGuard = dependencies.recentMessageGuard;
  }

  public async handleDispatch(payload: GatewayDispatchPayload): Promise<void> {
    if (payload.t !== 'MESSAGE_CREATE') {
      return;
    }

    await this.handleMessageCreate(payload.d as GatewayMessageCreateDispatchData);
  }

  private async handleMessageCreate(message: GatewayMessageCreateDispatchData): Promise<void> {
    const dedupeKey = `${message.channel_id}:${message.id}`;
    if (!this.recentMessageGuard.markIfNew(dedupeKey)) {
      this.logger.debug('Duplicate gateway event ignored.', {
        channelId: message.channel_id,
        messageId: message.id,
      });
      return;
    }

    const authorId = message.author?.id;
    if (!authorId) {
      return;
    }

    const command = parseControlCommand(message.content, this.config.commands.prefix);
    if (command) {
      if (authorId === this.myUserId) {
        await this.handleControlCommand(message, command);
      }
      return;
    }

    if (authorId === this.myUserId) {
      return;
    }

    const channelEnabled = this.channelStateStore.isEnabled(message.channel_id);
    const channelType = await this.resolveChannelType(message);
    const isMentioned = isUserMentioned(message.content, message.mentions, this.myUserId);

    if (
      !shouldReply({
        channelType,
        isMentioned,
        isCommand: false,
        isChannelEnabled: channelEnabled,
        isFromSelf: false,
      })
    ) {
      return;
    }

    const inboundContent = buildMessageInputContent(message);
    const dangerousMatch = this.contentFilter.matches(inboundContent);
    const conversationKey = `${message.channel_id}:${authorId}`;

    let replyText: string;
    let usedFallback = false;

    if (dangerousMatch) {
      replyText = this.config.messages.dangerousReply;
    } else {
      const history = this.historyStore.get(conversationKey);
      const llmReply = await this.llmService.createReply(history, inboundContent);
      replyText = llmReply.content;
      usedFallback = llmReply.usedFallback;
    }

    replyText = truncateForDiscord(replyText, this.config.messages.maxDiscordLength);

    await sendMessage({
      rest: this.rest,
      token: this.token,
      channelId: message.channel_id,
      content: replyText,
      replyToMessageId: message.id,
    });

    if (!dangerousMatch) {
      this.historyStore.append(conversationKey, 'user', inboundContent);
      this.historyStore.append(conversationKey, 'assistant', replyText);
    }

    this.logger.info('Replied to Discord message.', {
      channelId: message.channel_id,
      messageId: message.id,
      authorId,
      channelType,
      isMentioned,
      usedFallback,
    });
  }

  private async handleControlCommand(
    message: GatewayMessageCreateDispatchData,
    command: ControlCommand,
  ): Promise<void> {
    let response: string;

    switch (command) {
      case 'start': {
        await this.channelStateStore.setEnabled(message.channel_id, true);
        response = 'Automation is enabled for this channel.';
        break;
      }
      case 'stop': {
        await this.channelStateStore.setEnabled(message.channel_id, false);
        response = 'Automation is disabled for this channel.';
        break;
      }
      case 'status': {
        response = await this.buildStatusResponse(message);
        break;
      }
    }

    await sendMessage({
      rest: this.rest,
      token: this.token,
      channelId: message.channel_id,
      content: response,
      replyToMessageId: message.id,
    });
  }

  private async buildStatusResponse(message: GatewayMessageCreateDispatchData): Promise<string> {
    const enabled = this.channelStateStore.isEnabled(message.channel_id);
    const override = this.channelStateStore.hasOverride(message.channel_id);
    const channelType = await this.resolveChannelType(message);

    return [
      `Automation: ${enabled ? 'enabled' : 'disabled'}.`,
      `Channel type: ${formatChannelType(channelType)}.`,
      `Reply mode: ${
        channelType === ChannelType.DM ? 'reply to all messages' : 'reply on explicit mention only'
      }.`,
      `State source: ${override ? 'override' : 'default-enabled'}.`,
      `Memory buckets: ${this.historyStore.size()}.`,
    ].join(' ');
  }

  private async resolveChannelType(
    message: Pick<GatewayMessageCreateDispatchData, 'channel_id' | 'guild_id'>,
  ): Promise<ChannelType> {
    if (message.guild_id) {
      return ChannelType.GUILD_TEXT;
    }

    const cached = this.channelTypeCache.get(message.channel_id);
    if (cached) {
      return cached;
    }

    try {
      const channel = await getChannel(this.rest, this.token, message.channel_id);
      const resolved = mapDiscordChannelType(channel.type);
      this.channelTypeCache.set(message.channel_id, resolved);
      return resolved;
    } catch (error) {
      this.logger.warn('Failed to resolve DM channel type. Falling back to mention-only mode.', {
        channelId: message.channel_id,
        error,
      });
      return ChannelType.GROUP_DM;
    }
  }
}

function parseControlCommand(content: string, commandPrefix: string): ControlCommand | null {
  const normalized = normalizeWhitespace(content);
  if (!normalized.startsWith(commandPrefix)) {
    return null;
  }

  const command = normalized.slice(commandPrefix.length).split(' ', 1)[0]?.toLowerCase();
  if (command === 'start' || command === 'stop' || command === 'status') {
    return command;
  }

  return null;
}

function isUserMentioned(
  content: string,
  mentions: Array<{ id: string }>,
  myUserId: string,
): boolean {
  if (mentions.some((mention) => mention.id === myUserId)) {
    return true;
  }

  const mentionPattern = new RegExp(`<@!?${escapeRegExp(myUserId)}>`);
  return mentionPattern.test(content);
}

function mapDiscordChannelType(channelType: number): ChannelType {
  if (channelType === ChannelType.DM) {
    return ChannelType.DM;
  }

  if (channelType === ChannelType.GROUP_DM) {
    return ChannelType.GROUP_DM;
  }

  return ChannelType.GROUP_DM;
}

function formatChannelType(channelType: ChannelType): string {
  switch (channelType) {
    case ChannelType.DM:
      return 'dm';
    case ChannelType.GROUP_DM:
      return 'group_dm';
    case ChannelType.GUILD_TEXT:
      return 'guild_text';
    default:
      return String(channelType);
  }
}
