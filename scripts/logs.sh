#!/usr/bin/env bash
set -euo pipefail

SERVICE_NAME="${SERVICE_NAME:-discord-personal.service}"

sudo journalctl -u "${SERVICE_NAME}" -f
