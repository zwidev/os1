'use strict';

const { describe, it, before, after } = require('node:test');
const assert = require('node:assert/strict');
const { spawn } = require('node:child_process');
const http = require('node:http');
const path = require('node:path');

function request(port, { method = 'GET', url = '/', headers = {}, body } = {}) {
  return new Promise((resolve, reject) => {
    const req = http.request({ hostname: '127.0.0.1', port, method, path: url, headers }, (res) => {
      let data = '';
      res.on('data', (c) => { data += c; });
      res.on('end', () => resolve({ status: res.statusCode, body: data, headers: res.headers }));
    });
    req.on('error', reject);
    if (body) req.write(body);
    req.end();
  });
}

function waitForHealth(port, timeoutMs = 5000) {
  const start = Date.now();
  return new Promise((resolve, reject) => {
    const tick = async () => {
      try {
        const res = await request(port, { url: '/health' });
        if (res.status === 200) return resolve();
      } catch {}
      if (Date.now() - start > timeoutMs) return reject(new Error('proxy did not become healthy'));
      setTimeout(tick, 50);
    };
    tick();
  });
}

function startProxy(env) {
  const child = spawn(process.execPath, [path.join(__dirname, 'proxy.js')], {
    env: { ...process.env, ...env },
    stdio: ['ignore', 'pipe', 'pipe'],
  });
  return child;
}

describe('voice proxy HTTP auth', () => {
  const token = 'test-voice-proxy-token-value';
  const port = 18791;
  let child;

  before(async () => {
    child = startProxy({
      PROXY_PORT: String(port),
      VOICE_PROXY_TOKEN: token,
      OPENCLAW_TOKEN: 'gateway-token',
      ANTHROPIC_API_KEY: 'sk-test-not-used-for-auth',
    });
    await waitForHealth(port);
  });

  after(() => {
    if (child) child.kill('SIGTERM');
  });

  it('leaves /health unauthenticated for local checks', async () => {
    const res = await request(port, { url: '/health' });
    assert.equal(res.status, 200);
    assert.match(res.body, /"authConfigured":true/);
  });

  it('rejects unauthenticated /v1/models and /v1/chat/completions', async () => {
    const models = await request(port, { url: '/v1/models' });
    assert.equal(models.status, 401);
    const chat = await request(port, {
      method: 'POST',
      url: '/v1/chat/completions',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ messages: [{ role: 'user', content: 'hi' }] }),
    });
    assert.equal(chat.status, 401);
  });

  it('accepts a valid bearer token on /v1/models', async () => {
    const res = await request(port, {
      url: '/v1/models',
      headers: { Authorization: `Bearer ${token}` },
    });
    assert.equal(res.status, 200);
  });
});

describe('voice proxy fail closed', () => {
  const port = 18792;
  let child;

  before(async () => {
    child = startProxy({
      PROXY_PORT: String(port),
      VOICE_PROXY_TOKEN: '',
      OPENCLAW_TOKEN: 'gateway-token',
    });
    await waitForHealth(port);
  });

  after(() => {
    if (child) child.kill('SIGTERM');
  });

  it('returns 503 on /v1 when the token is not configured', async () => {
    const health = await request(port, { url: '/health' });
    assert.equal(health.status, 200);
    assert.match(health.body, /"authConfigured":false/);
    const models = await request(port, {
      url: '/v1/models',
      headers: { Authorization: 'Bearer anything' },
    });
    assert.equal(models.status, 503);
  });
});
