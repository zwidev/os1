#!/usr/bin/env bash
# register-agent.sh - Point the tenant's ElevenLabs agent at this server's voice proxy.
# Secrets arrive as env vars (never committed):
#   ELEVENLABS_API_KEY, ELEVENLABS_AGENT_ID, TENANT_PUBLIC_URL, VOICE_PROXY_TOKEN
set -euo pipefail

: "${ELEVENLABS_API_KEY:?missing}"
: "${ELEVENLABS_AGENT_ID:?missing}"
: "${TENANT_PUBLIC_URL:?missing}"
: "${VOICE_PROXY_TOKEN:?missing}"

COMP_DIR="$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)"
exec node "${COMP_DIR}/register-agent.js"
