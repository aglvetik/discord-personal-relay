import type { GatewayDispatchPayload, GatewayMessageCreateDispatchData } from 'discord-api-types/v10';

export enum ChannelType {
  GUILD_TEXT = 0,
  DM = 1,
  GROUP_DM = 3,
}

export type ConversationRole = 'user' | 'assistant';

export interface ConversationMessage {
  role: ConversationRole;
  content: string;
}

export type { GatewayDispatchPayload, GatewayMessageCreateDispatchData };
