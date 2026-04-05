import type { REST } from '@discordjs/rest';
import type { APIChannel } from 'discord-api-types/v10';

export async function getChannel(rest: REST, token: string, channelId: string): Promise<APIChannel> {
  return (await rest.get(`/channels/${channelId}`, {
    auth: false,
    headers: {
      Authorization: token,
    },
  })) as APIChannel;
}
