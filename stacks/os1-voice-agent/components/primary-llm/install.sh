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
AUTH_PROFILE="/opt/os1/.openclaw/agents/main/agent/auth-profiles.json"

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
  mode: 'api_key',
  apiKey: process.env.PRIMARY_LLM_API_KEY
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
  'provider': 'anthropic', 'mode': 'api_key', 'apiKey': os.environ['PRIMARY_LLM_API_KEY']
}
with open('${CONFIG}', 'w') as f:
    json.dump(cfg, f, indent=2)
os.chmod('${CONFIG}', 0o600)
print('[primary-llm] Done — primary model: anthropic/claude-sonnet-4-6')
"

chmod 600 "${CONFIG}"

# Keep the already-protected auth profile in sync with the supplied key.
mkdir -p "$(dirname "${AUTH_PROFILE}")"
cat > "${AUTH_PROFILE}" <<JSON
{
  "version": 1,
  "profiles": {
    "anthropic:default": {
      "type": "api_key",
      "provider": "anthropic",
      "key": "${PRIMARY_LLM_API_KEY}"
    }
  }
}
JSON
chmod 600 "${AUTH_PROFILE}"
