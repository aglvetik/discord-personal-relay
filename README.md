# Discord Personal Relay

A personal automation service that replies to messages using your own Discord account.

## What is this?

Discord Personal Relay is a service that:

* listens to incoming messages
* generates responses using an LLM (AI)
* sends replies from your own Discord account

## Why it exists

This project explores:

* real-time message processing
* automation with LLMs
* personal assistant workflows inside Discord

## Features

* Replies to all messages in DMs
* Replies in servers only when mentioned
* Per-channel enable/disable (`!start`, `!stop`)
* Conversation memory with TTL
* Duplicate message protection
* Retry and fallback logic for API calls
* Configurable system prompt

## How it works

1. Connects to Discord Gateway
2. Receives `MESSAGE_CREATE` events
3. Decides whether to reply
4. Sends response via HTTP API

## ⚠️ Important Notice

This project uses a **user account token**.

* This may violate Discord Terms of Service
* Use only on your own account
* Do not automate accounts you do not own

This project is intended for **personal experimentation and learning**.

## Requirements

* Node.js 22+
* Discord account token
* LLM API (DeepSeek-compatible)

## Environment

```
DISCORD_TOKEN=
DISCORD_USER_ID=
LLM_API_URL=
LLM_API_KEY=
LLM_MODEL=
```

## Run

```
npm ci
npm run build
npm run start
```

## Commands

* `!start` — enable replies in channel
* `!stop` — disable replies
* `!status` — show current state

## Behavior

* DMs → always reply (if enabled)
* Servers → reply only on mention
* Dangerous content → filtered with fallback response
* LLM failures → safe fallback reply

## Architecture

* Gateway layer for events
* Service layer for logic
* API layer for sending messages
* In-memory stores for short-term state

## Limitations

* Uses user token (not bot API)
* Memory is not persistent
* Single-account design (no scaling)

## Use cases

* Personal assistant in Discord
* Automation experiments
* LLM integration testing

---

This project focuses on reliability, clean architecture, and controlled automation behavior.
