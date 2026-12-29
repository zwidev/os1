#!/usr/bin/env bash
# wiki-refresh.sh - refresh the OS1 memory wiki vault.
# index memory -> import bridge artifacts -> recompile the Obsidian vault.
# Invoked on a 15-min systemd timer (os1-wiki-refresh.timer).
set -uo pipefail
umask 077
export OPENCLAW_STATE_DIR="${OPENCLAW_STATE_DIR:-/opt/os1/.openclaw}"

# Current OpenClaw memory index is offline-only and cannot run while the
# gateway holds the state directory. Stop it briefly, then bring it back.
restart_gateway=0
if command -v systemctl >/dev/null 2>&1 && systemctl is-active --quiet agent-gateway.service 2>/dev/null; then
  systemctl stop agent-gateway.service || true
  restart_gateway=1
fi

openclaw memory index            >/dev/null 2>&1 || true
openclaw wiki bridge import      >/dev/null 2>&1 || true
openclaw wiki compile            >/dev/null 2>&1 || true

if [ "${restart_gateway}" -eq 1 ]; then
  systemctl start agent-gateway.service || true
fi

# wiki compile recreates files; keep memory private to the service owner.
chmod -R go-rwx "${OPENCLAW_STATE_DIR}/workspace" "${OPENCLAW_STATE_DIR}/wiki" 2>/dev/null || true
chmod 700 "${OPENCLAW_STATE_DIR}" "${OPENCLAW_STATE_DIR}/workspace" "${OPENCLAW_STATE_DIR}/wiki" 2>/dev/null || true
[ -d "${OPENCLAW_STATE_DIR}/credentials" ] && chmod 700 "${OPENCLAW_STATE_DIR}/credentials"
