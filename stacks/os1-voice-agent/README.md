# OS1 Voice Agent — ZenCore Stack

Real-time voice AI. ElevenLabs voice talks to **Claude** for fast, natural conversation; an **OpenClaw** agent performs workspace file, memory, and lookup tasks in the background; **Obsidian-backed memory** recalls context across sessions.

## Architecture

```text
                 ┌─────────────────────────── tenant VPS (Ubuntu) ───────────────────────────┐
  Caller speaks  │                                                                            │
  ──► ElevenLabs ├─ HTTPS /v1 ─► voice-proxy (18790) ──► Anthropic Claude   [talking layer]   │
      agent      │                    │                                                       │
                 │                    └─ <<TASK>> ─► OpenClaw gateway (18789) ─► tools, files  │
                 │                                        │           [doing layer, async]     │
                 │                                        ├─ memory: builtin + memory-wiki      │
                 │                                        │          (Obsidian vault)           │
                 │                                        └─ embeddings ─► Ollama (11434)        │
  Browser UI ◄───┤  os1-dashboard (static, tenant root "/")                                    │
                 └────────────────────────────────────────────────────────────────────────────┘
```

**Why the split:** ElevenLabs caps the LLM response at ~15s. Conversation via Claude is fast and always replies in time. Real tasks (which can take 20–60s+) are handed to OpenClaw's worker in the background and reported back on the next voice turn.

The public `/v1` route is authenticated. ElevenLabs stores `VOICE_PROXY_TOKEN` as a workspace secret and sends `Authorization: Bearer <token>` on every custom-LLM call. The proxy fails closed if that token is missing. The background worker can edit files in the workspace, use memory, and look things up; shell/runtime tools and paths outside the workspace are denied.

## Components (installOrder)

| Order | ID | Type | Role |
|------:|----|------|------|
| 10 | `agent-gateway` | runtime | OpenClaw gateway + voice proxy (systemd) |
| 20 | `primary-llm` | inference-provider | Claude via Anthropic API |
| 30 | `local-inference` | inference | Ollama embeddings (semantic memory) + optional fallback |
| 40 | `memory-vault` | data | builtin memory backend + memory-wiki Obsidian vault + Dreaming |
| 50 | `voice-channel` | integration | registers ElevenLabs agent → tenant `/v1` |
| 60 | `os1-dashboard` | dashboard | OS1 React UI |

## Required credentials

| ID | Used for |
|----|----------|
| `primary_llm_api_key` | Anthropic (Claude) |
| `elevenlabs_api_key` | ElevenLabs synthesis + agent config |
| `elevenlabs_agent_id` | the tenant's ElevenLabs agent |

## Ports

`18789` OpenClaw gateway (loopback) · `18790` voice proxy (loopback) · `11434` Ollama (loopback). The base reverse proxy exposes the dashboard at `/` and the proxy at `/v1`.

## Deploy

The installer needs Node.js 24+ and a pinned OpenClaw release. Node 20 cannot install current OpenClaw.

Provisioner reads `stack.json` and runs each component's `install.sh` in `installOrder`. Manual/dev-tenant equivalent:

```bash
sudo PRIMARY_LLM_API_KEY=... ELEVENLABS_API_KEY=... ELEVENLABS_AGENT_ID=... \
     TENANT_PUBLIC_URL=https://<username>.zencore.solutions \
     bash stacks/os1-voice-agent/install.sh
```

If `VOICE_PROXY_TOKEN` is unset, install generates one and stores it in `/opt/os1/agent-gateway/voice-proxy.env` (mode 0600). Re-running install reuses that token and updates the ElevenLabs secret.

Health: `curl -s http://127.0.0.1:18790/health` → `{"status":"ok","authConfigured":true}`.

Authenticated model list (local):
`curl -s -H "Authorization: Bearer $VOICE_PROXY_TOKEN" http://127.0.0.1:18790/v1/models`

## Security / export policy

- **No secrets in this repo.** All keys are placeholders filled at provision time.
- `exportPolicy`: `excludeSecrets`, `excludePrivateMemory`, `excludeCustomerData`.
- Private memory (`MEMORY.md`, daily notes, the Obsidian vault) is tenant data and is never exported.
- Browser bundle contains only the public ElevenLabs Agent ID; the ElevenLabs API key never reaches the client.
- `/v1` requires `VOICE_PROXY_TOKEN`. Gateway tokens and API keys are written to root-only files (`0600` / `0700`), not world-readable unit files.
- Recalled memory is treated as untrusted reference data; `<<TASK>>` markers are stripped before it is shown to the model.
