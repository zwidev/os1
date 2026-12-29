'use strict';

const { describe, it } = require('node:test');
const assert = require('node:assert/strict');
const { spawnSync } = require('node:child_process');
const path = require('node:path');
const { SECRET_NAME } = require('./register-agent');

describe('ElevenLabs registration', () => {
  it('uses a stable secret name for the voice proxy token', () => {
    assert.equal(SECRET_NAME, 'os1-voice-proxy-token');
  });

  it('refuses to register without VOICE_PROXY_TOKEN', () => {
    const result = spawnSync('bash', [path.join(__dirname, 'register-agent.sh')], {
      env: {
        ...process.env,
        ELEVENLABS_API_KEY: 'test-key',
        ELEVENLABS_AGENT_ID: 'agent_test',
        TENANT_PUBLIC_URL: 'https://example.test',
        VOICE_PROXY_TOKEN: '',
      },
      encoding: 'utf8',
    });
    assert.notEqual(result.status, 0);
  });
});
