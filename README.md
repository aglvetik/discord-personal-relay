# Discord Personal Relay

This is a personal automation tool for a single Discord user account. Use responsibly and within Discord's rate limits.

`discord-personal-relay` is a production-oriented TypeScript service that listens to Discord gateway `MESSAGE_CREATE` events and sends replies through Discord's HTTP API using the same authenticated user identity.

## What it does

- Connects to Discord through `@discordjs/ws`
- Receives `MESSAGE_CREATE` events in DMs, group DMs, and guild text channels
- Bot replies to ALL direct messages when the channel is enabled
- Bot replies in servers and group DMs ONLY when pinged/@mentioned
- Use `!start`/`!stop` to enable or disable replies per channel
- Supports Discord-side control commands from your own account:
  - `!start`
  - `!stop`
  - `!status`
- Keeps short-term per-user conversation memory with TTL and message trimming
- Skips LLM calls for dangerous keywords and sends a fixed configured reply
- Uses a DeepSeek-compatible chat completions endpoint with retries, backoff, jitter, and a safe fallback
- Deduplicates recent message events to avoid double-processing

## Important note about authentication

This build fully supports `DISCORD_TOKEN`.

The email/password branch is intentionally left unsupported in code. Discord's public developer documentation does not publish a stable user-session login API for user sessions, and this project avoids inventing undocumented authentication calls.

If you want to run the service today, use `DISCORD_TOKEN`.

## Requirements

- Node.js `22.12.0` or newer
- npm
- A Discord user token for the account you own and want to automate
- A DeepSeek-compatible chat completions endpoint
- Linux or Ubuntu VPS for production deployment

## Installation

1. Clone or copy this project onto your server.
2. Install dependencies:

```bash
npm ci
```

3. Copy the environment template:

```bash
cp .env.example .env
```

4. Edit `.env` with your Discord user ID, token, and LLM settings.
5. Build the project:

```bash
npm run build
```

6. Start it locally:

```bash
npm run start
```

## Environment variables

The main values are:

- `DISCORD_TOKEN`: preferred auth method
- `DISCORD_USER_ID`: your account user ID
- `COMMAND_PREFIX`: Discord control command prefix, default `!`
- `MESSAGE_LIMIT`: max history entries per conversation bucket
- `MEMORY_TTL_SECONDS`: memory bucket lifetime
- `RECENT_MESSAGE_TTL_SECONDS`: duplicate-event guard window
- `DANGEROUS_WORDS`: comma-separated blocklist
- `DANGEROUS_REPLY`: fixed reply when the blocklist matches
- `API_FALLBACK_REPLY`: reply used when the LLM request fails
- `LLM_API_URL`: DeepSeek-compatible chat completions URL
- `LLM_API_KEY`: bearer token for the LLM provider
- `LLM_MODEL`: model name
- `HTTP_TIMEOUT_SECONDS`: timeout used for Discord REST and the LLM API
- `HTTP_MAX_RETRIES`: retry count for the LLM API
- `LOG_LEVEL`: `debug`, `info`, `warn`, or `error`
- `SYSTEM_PROMPT`: base system instruction for the assistant

## How to get your Discord token

Only inspect your own Discord session. Never share this token with anyone.

You can manually retrieve it from your own logged-in Discord session in one of these ways:

1. Open Discord in the desktop app or browser while logged into your own account.
2. Open Developer Tools.
3. Either:
   - inspect your own authenticated requests in the Network tab and copy the `Authorization` header value
   - or inspect your own local storage entries for the session token
4. Paste the raw token value into `DISCORD_TOKEN` in `.env`

No Discord Developer Portal application is required for this project.

## How to get your user ID

1. Open Discord Settings.
2. Enable Developer Mode.
3. Right-click your own profile or a message you sent.
4. Copy User ID and place it into `DISCORD_USER_ID`.

## Runtime behavior

- The gateway connect flow uses `@discordjs/ws`
- The gateway intent mask is `37376`
  - `GuildMessages` = `512`
  - `DirectMessages` = `4096`
  - `MessageContent` = `32768`
- Replies are sent through `@discordjs/rest`
- The service never sends messages through the gateway
- Channel enabled/disabled state is persisted to `data/channel-state.json`
- Duplicate events are blocked with a short TTL store
- Commands are processed before normal reply logic
- One-on-one DMs reply to all inbound messages when the channel is enabled
- Group DMs and guild channels reply only when the authenticated user is explicitly mentioned with `<@userID>` or `<@!userID>`

## Control commands

Send these commands from the same authenticated Discord account:

- `!start`: enable automation for the current channel
- `!stop`: disable automation for the current channel
- `!status`: show current channel state and reply mode

Commands are processed even if the channel is currently disabled. After a command runs, the service does not enter the LLM reply flow for that message.

## Deployment on Ubuntu VPS

1. Copy the project to a directory such as `/opt/discord-personal-relay`
2. Install dependencies and build:

```bash
npm ci
npm run build
```

3. Copy `deploy/discord-personal.service` to `/etc/systemd/system/discord-personal.service`
4. Edit the service file so `User`, `Group`, `WorkingDirectory`, and `EnvironmentFile` match your server
5. Reload systemd and enable the service:

```bash
sudo systemctl daemon-reload
sudo systemctl enable --now discord-personal.service
```

6. Use the helper scripts in `scripts/` for start, stop, status, restart, and logs

## Troubleshooting

### The service exits on startup

- Make sure `.env` exists and contains `DISCORD_TOKEN`, `DISCORD_USER_ID`, `LLM_API_URL`, `LLM_API_KEY`, and `LLM_MODEL`
- Make sure `DISCORD_USER_ID` matches the account behind `DISCORD_TOKEN`
- Confirm you are running Node `22.12.0` or newer

### The service replies in DMs but not in guilds or group DMs

- Check whether the channel has been disabled with `!stop`
- Confirm the message explicitly mentions your account with `<@userID>` or `<@!userID>`
- Confirm the mention uses your actual `DISCORD_USER_ID`
- Set `LOG_LEVEL=debug` to inspect gateway events and reply decisions

### The service does not reply in one-on-one DMs

- Check whether that DM channel has been disabled with `!stop`
- Make sure the inbound message is not from your own account
- Verify the gateway session is receiving DM events for that channel

### The LLM provider fails

- Verify `LLM_API_URL`, `LLM_API_KEY`, and `LLM_MODEL`
- Check network egress on the VPS
- The service will fall back to `API_FALLBACK_REPLY` after retries are exhausted

### State does not persist across restarts

- Ensure the service user can write to `data/channel-state.json`
- When using systemd hardening, keep `ReadWritePaths` aligned with your deployment path

## Project layout

```text
.
|-- package.json
|-- tsconfig.json
|-- .env.example
|-- .gitignore
|-- README.md
|-- deploy/
|   `-- discord-personal.service
|-- scripts/
|   |-- start.sh
|   |-- stop.sh
|   |-- restart.sh
|   |-- status.sh
|   `-- logs.sh
|-- src/
|   |-- index.ts
|   |-- main.ts
|   |-- config.ts
|   |-- logging.ts
|   |-- auth.ts
|   |-- gateway/
|   |   |-- connection.ts
|   |   |-- eventHandler.ts
|   |   `-- types.ts
|   |-- services/
|   |   |-- llm.ts
|   |   |-- historyStore.ts
|   |   |-- channelStateStore.ts
|   |   |-- contentFilter.ts
|   |   |-- recentMessageGuard.ts
|   |   `-- replyPolicy.ts
|   |-- api/
|   |   |-- sendMessage.ts
|   |   `-- getChannel.ts
|   `-- utils/
|       |-- shutdown.ts
|       `-- text.ts
`-- tests/
    |-- contentFilter.test.ts
    |-- historyStore.test.ts
    |-- recentMessageGuard.test.ts
    `-- replyPolicy.test.ts
```

## Why this is VPS-ready

- Single-process Node service with a clean async entrypoint
- Graceful shutdown for `SIGINT` and `SIGTERM`
- REST traffic goes through `@discordjs/rest`, which already respects Discord rate-limit buckets
- LLM requests use bounded retries, backoff, jitter, and timeout controls
- Persistent channel state survives restarts
- Structured JSON logging works well with `journalctl`
- Includes a systemd unit and shell helpers for operational control
- Uses only broadly deployable Node dependencies and no browser runtime assumptions

## Remaining limitations

- Email/password login is not implemented because Discord does not publicly document a stable user-session login API for external clients
- This project assumes a raw user token in the `Authorization` header for REST calls
- Reply memory is in-memory only and is not persisted across process restarts
- Attachments and embeds are summarized into text instead of being sent to a multimodal model
- The service is designed for one account and one process, not horizontal scaling
