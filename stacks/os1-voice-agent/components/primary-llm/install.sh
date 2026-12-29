#!/usr/bin/env bash
# primary-llm install — patches gateway config to use Claude Sonnet if API key is provided.
# Skipped by the provisioner if primary_llm_api_key was not supplied at setup.
set -euo pipefail
umask 077

if [ -z "${PRIMARY_LLM_API_KEY:-}" ]; then
  echo "[primary-llm] No Anthropic key supplied — Qwen2.5-14B remains primary. Nothing to do."
  exit 0
fi

CONFIG="/opt/os1/.openclaw/openclaw.json"
ENV_FILE="/opt/os1/agent-gateway/voice-proxy.env"
STATE_DIR="/opt/os1/.openclaw"

if [ ! -f "${CONFIG}" ]; then
  echo "[primary-llm] Config not found at ${CONFIG} — run agent-gateway install first"
  exit 1
fi

echo "[primary-llm] Anthropic key provided — switching primary model to Claude Sonnet"

node -e "
const fs = require('fs');
const cfg = JSON.parse(fs.readFileSync('${CONFIG}', 'utf8'));
cfg.agents.defaults.model.primary = 'anthropic/claude-sonnet-4-6';
cfg.plugins = cfg.plugins || {};
cfg.plugins.entries = cfg.plugins.entries || {};
cfg.plugins.entries.anthropic = { enabled: true };
cfg.auth = cfg.auth || {};
cfg.auth.profiles = cfg.auth.profiles || {};
cfg.auth.profiles['anthropic:default'] = {
  provider: 'anthropic',
  mode: 'api_key'
};
fs.writeFileSync('${CONFIG}', JSON.stringify(cfg, null, 2), { mode: 0o600 });
fs.chmodSync('${CONFIG}', 0o600);
console.log('[primary-llm] Done — primary model: anthropic/claude-sonnet-4-6');
" 2>/dev/null || python3 -c "
import json, os
cfg = json.load(open('${CONFIG}'))
cfg['agents']['defaults']['model']['primary'] = 'anthropic/claude-sonnet-4-6'
cfg.setdefault('plugins', {}).setdefault('entries', {})['anthropic'] = {'enabled': True}
cfg.setdefault('auth', {}).setdefault('profiles', {})['anthropic:default'] = {
  'provider': 'anthropic', 'mode': 'api_key'
}
with open('${CONFIG}', 'w') as f:
    json.dump(cfg, f, indent=2)
os.chmod('${CONFIG}', 0o600)
print('[primary-llm] Done — primary model: anthropic/claude-sonnet-4-6')
"

chmod 600 "${CONFIG}"

if [ -f "${ENV_FILE}" ]; then
  tmp="$(mktemp)"
  awk -v key="${PRIMARY_LLM_API_KEY}" '
    BEGIN { found=0 }
    $0 ~ /^ANTHROPIC_API_KEY=/ { print "ANTHROPIC_API_KEY=" key; found=1; next }
    { print }
    END { if (!found) print "ANTHROPIC_API_KEY=" key }
  ' "${ENV_FILE}" > "${tmp}"
  cat "${tmp}" > "${ENV_FILE}"
  rm -f "${tmp}"
  chmod 600 "${ENV_FILE}"
fi

if command -v openclaw >/dev/null 2>&1; then
  printf '%s\n' "${PRIMARY_LLM_API_KEY}" | OPENCLAW_STATE_DIR="${STATE_DIR}" \
    openclaw models auth paste-api-key --provider anthropic --profile-id anthropic:default \
    >/dev/null 2>&1 || echo "[primary-llm] WARN: OpenClaw auth store was not updated"
  chmod 600 "${CONFIG}" || true
fi
