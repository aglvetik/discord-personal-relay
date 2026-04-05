import test from 'node:test';
import assert from 'node:assert/strict';

import { ChannelType } from '../src/gateway/types.js';
import { shouldReply } from '../src/services/replyPolicy.js';

test('shouldReply allows enabled one-on-one DMs', () => {
  assert.equal(
    shouldReply({
      channelType: ChannelType.DM,
      isMentioned: false,
      isCommand: false,
      isChannelEnabled: true,
      isFromSelf: false,
    }),
    true,
  );
});

test('shouldReply requires the channel to be enabled', () => {
  assert.equal(
    shouldReply({
      channelType: ChannelType.DM,
      isMentioned: false,
      isCommand: false,
      isChannelEnabled: false,
      isFromSelf: false,
    }),
    false,
  );
});

test('shouldReply rejects command messages from normal reply flow', () => {
  assert.equal(
    shouldReply({
      channelType: ChannelType.DM,
      isMentioned: false,
      isCommand: true,
      isChannelEnabled: true,
      isFromSelf: false,
    }),
    false,
  );
});

test('shouldReply ignores messages from self', () => {
  assert.equal(
    shouldReply({
      channelType: ChannelType.DM,
      isMentioned: false,
      isCommand: false,
      isChannelEnabled: true,
      isFromSelf: true,
    }),
    false,
  );
});

test('shouldReply only replies to group DMs when explicitly mentioned', () => {
  assert.equal(
    shouldReply({
      channelType: ChannelType.GROUP_DM,
      isMentioned: true,
      isCommand: false,
      isChannelEnabled: true,
      isFromSelf: false,
    }),
    true,
  );

  assert.equal(
    shouldReply({
      channelType: ChannelType.GROUP_DM,
      isMentioned: false,
      isCommand: false,
      isChannelEnabled: true,
      isFromSelf: false,
    }),
    false,
  );
});

test('shouldReply only replies to guild text channels when explicitly mentioned', () => {
  assert.equal(
    shouldReply({
      channelType: ChannelType.GUILD_TEXT,
      isMentioned: true,
      isCommand: false,
      isChannelEnabled: true,
      isFromSelf: false,
    }),
    true,
  );

  assert.equal(
    shouldReply({
      channelType: ChannelType.GUILD_TEXT,
      isMentioned: false,
      isCommand: false,
      isChannelEnabled: true,
      isFromSelf: false,
    }),
    false,
  );
});
