#!/usr/bin/env node
// Point the tenant ElevenLabs agent at this server and attach the voice-proxy
// shared secret so only ElevenLabs (holding that secret) can call /v1.
'use strict';

const SECRET_NAME = 'os1-voice-proxy-token';

function requireEnv(name) {
  const v = (process.env[name] || '').trim();
  if (!v) {
    console.error(`[voice-channel] missing ${name}`);
    process.exit(1);
  }
  return v;
}

async function elevenLabs(pathname, { method = 'GET', apiKey, body } = {}) {
  const res = await fetch(`https://api.elevenlabs.io${pathname}`, {
    method,
    headers: {
      'xi-api-key': apiKey,
      'Content-Type': 'application/json',
    },
    body: body ? JSON.stringify(body) : undefined,
  });
  const text = await res.text();
  let json = null;
  try { json = text ? JSON.parse(text) : null; } catch { json = { raw: text }; }
  if (!res.ok) {
    const err = new Error(`ElevenLabs ${method} ${pathname} failed: ${res.status}`);
    err.status = res.status;
    err.body = json;
    throw err;
  }
  return json;
}

async function upsertSecret(apiKey, value) {
  const listed = await elevenLabs(`/v1/convai/secrets?search=${encodeURIComponent(SECRET_NAME)}&include_dependencies=false&page_size=100`, { apiKey });
  const existing = (listed.secrets || []).find((s) => s && s.name === SECRET_NAME);
  if (existing && existing.secret_id) {
    await elevenLabs(`/v1/convai/secrets/${encodeURIComponent(existing.secret_id)}`, {
      method: 'PATCH',
      apiKey,
      body: { type: 'update', name: SECRET_NAME, value },
    });
    return existing.secret_id;
  }
  const created = await elevenLabs('/v1/convai/secrets', {
    method: 'POST',
    apiKey,
    body: { type: 'new', name: SECRET_NAME, value },
  });
  if (!created || !created.secret_id) {
    throw new Error('ElevenLabs did not return a secret_id');
  }
  return created.secret_id;
}

async function main() {
  const apiKey = requireEnv('ELEVENLABS_API_KEY');
  const agentId = requireEnv('ELEVENLABS_AGENT_ID');
  const publicUrl = requireEnv('TENANT_PUBLIC_URL').replace(/\/$/, '');
  const token = requireEnv('VOICE_PROXY_TOKEN');
  const serverUrl = `${publicUrl}/v1`;

  console.log(`[voice-channel] storing custom-LLM secret and pointing agent ${agentId} at ${serverUrl}`);
  const secretId = await upsertSecret(apiKey, token);
  await elevenLabs(`/v1/convai/agents/${encodeURIComponent(agentId)}`, {
    method: 'PATCH',
    apiKey,
    body: {
      conversation_config: {
        agent: {
          prompt: {
            llm: 'custom-llm',
            custom_llm: {
              url: serverUrl,
              api_key: { secret_id: secretId },
            },
          },
        },
      },
    },
  });
  console.log('[voice-channel] agent registered with authenticated custom LLM.');
}

if (require.main === module) {
  main().catch((err) => {
    console.error('[voice-channel] registration failed:', err.message);
    process.exit(1);
  });
}

module.exports = { SECRET_NAME, upsertSecret, requireEnv };
