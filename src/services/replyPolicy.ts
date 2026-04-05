import { ChannelType } from '../gateway/types.js';

export interface ReplyPolicyParams {
  channelType: ChannelType;
  isMentioned: boolean;
  isCommand: boolean;
  isChannelEnabled: boolean;
  isFromSelf: boolean;
}

export function shouldReply(params: ReplyPolicyParams): boolean {
  const { channelType, isMentioned, isCommand, isChannelEnabled, isFromSelf } = params;
  
  // Never reply to own messages
  if (isFromSelf) return false;
  
  // Commands are handled separately - no LLM reply
  if (isCommand) return false;
  
  // Channel must be enabled via !start command
  if (!isChannelEnabled) return false;
  
  // Direct Messages: always reply
  if (channelType === ChannelType.DM) {
    return true;
  }
  
  // Group DMs and Guild text channels: ONLY reply if explicitly pinged/mentioned
  if (channelType === ChannelType.GROUP_DM || channelType === ChannelType.GUILD_TEXT) {
    return isMentioned === true;
  }
  
  // Unknown channel type - be safe and don't reply
  return false;
}
