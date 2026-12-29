'use strict';

const { describe, it } = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');

describe('OpenClaw least-privilege template', () => {
  const cfg = JSON.parse(fs.readFileSync(path.join(__dirname, 'config.template.json'), 'utf8'));

  it('keeps the gateway on loopback with token auth', () => {
    assert.equal(cfg.gateway.bind, 'loopback');
    assert.equal(cfg.gateway.auth.mode, 'token');
  });

  it('restricts filesystem tools to the workspace and denies shell/runtime tools', () => {
    assert.equal(cfg.tools.fs.workspaceOnly, true);
    assert.equal(cfg.tools.elevated.enabled, false);
    assert.equal(cfg.tools.exec.security, 'deny');
    for (const name of ['group:runtime', 'exec', 'secrets', 'group:automation']) {
      assert.ok(cfg.tools.deny.includes(name), `expected deny list to include ${name}`);
    }
  });

  it('uses current OpenClaw keys so the gateway can start', () => {
    assert.equal(cfg._comment, undefined);
    assert.equal(cfg.memory, undefined);
    assert.equal(cfg.gateway.controlUi, undefined);
    assert.equal(cfg.gateway.nodes.denyCommands, undefined);
    assert.ok(Array.isArray(cfg.gateway.nodes.commands.deny));
    assert.equal(cfg.plugins.entries.ollama.config, undefined);
  });
});
