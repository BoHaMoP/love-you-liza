#!/bin/sh
set -eu

if [ -z "${TAILSCALE_AUTHKEY:-}" ]; then
  echo "TAILSCALE_AUTHKEY is required."
  exit 1
fi

mkdir -p /var/run/tailscale

tailscaled \
  --state=mem: \
  --socket=/var/run/tailscale/tailscaled.sock \
  --tun=userspace-networking \
  --socks5-server=127.0.0.1:1055 \
  --outbound-http-proxy-listen=127.0.0.1:1055 &

TAILSCALED_PID=$!

cleanup() {
  kill "$TAILSCALED_PID" 2>/dev/null || true
}
trap cleanup EXIT INT TERM

for i in $(seq 1 30); do
  if tailscale --socket=/var/run/tailscale/tailscaled.sock status >/dev/null 2>&1; then
    break
  fi
  sleep 1
done

tailscale --socket=/var/run/tailscale/tailscaled.sock up \
  --auth-key="$TAILSCALE_AUTHKEY" \
  --hostname="love-you-liza-render" \
  --accept-dns=false

echo "Tailscale connected. Starting Telegram bot."
exec node server.js
