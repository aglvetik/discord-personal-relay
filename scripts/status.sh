#!/usr/bin/env bash
set -euo pipefail

SERVICE_NAME="${SERVICE_NAME:-discord-personal.service}"

sudo systemctl status "${SERVICE_NAME}" --no-pager
