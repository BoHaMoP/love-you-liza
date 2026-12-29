#!/bin/sh
set -u

# The Telegram bot must remain available even when the optional private
# Tailscale connection is not configured or temporarily unavailable.
start_bot() {
  echo "Starting Telegram bot."
  exec node server.js
}

if [ -z "${TAILSCALE_AUTHKEY:-}" ]; then
  echo "WARNING: TAILSCALE_AUTHKEY is not set; starting bot without Tailscale."
  start_bot
fi

mkdir -p /var/run/tailscale

tailscaled \
  --state=mem: \
  --socket=/var/run/tailscale/tailscaled.sock \
  --tun=userspace-networking \
  --outbound-http-proxy-listen=127.0.0.1:1055 &

TAILSCALED_PID=$!

cleanup_tailscale() {
  kill "$TAILSCALED_PID" 2>/dev/null || true
}

# Wait briefly for the local tailscaled control socket.
TAILSCALE_READY=0
for i in $(seq 1 30); do
  if tailscale --socket=/var/run/tailscale/tailscaled.sock status >/dev/null 2>&1; then
    TAILSCALE_READY=1
    break
  fi
  sleep 1
done

if [ "$TAILSCALE_READY" -ne 1 ]; then
  echo "WARNING: Tailscale daemon did not become ready; continuing without Tailscale."
  cleanup_tailscale
  start_bot
fi

if ! tailscale --socket=/var/run/tailscale/tailscaled.sock up \
  --auth-key="$TAILSCALE_AUTHKEY" \
  --hostname="love-you-liza-render" \
  --accept-dns=false; then
  echo "WARNING: Tailscale connection failed; continuing without private task API access."
  cleanup_tailscale
  start_bot
fi

# Node 24 uses these settings for outbound requests through the userspace proxy.
export HTTP_PROXY="http://127.0.0.1:1055"
export HTTPS_PROXY="http://127.0.0.1:1055"
export NO_PROXY="localhost,127.0.0.1"
export NODE_USE_ENV_PROXY=1

echo "Tailscale connected. Starting Telegram bot."
exec node server.js
