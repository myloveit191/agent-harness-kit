#!/usr/bin/env bash
# Thin wrapper: finds or downloads the source, then runs installer/install.mjs.
set -euo pipefail

REPO_URL="${AGENT_HARNESS_REPO:-https://github.com/myloveit191/agent-harness-kit}"
# A release tag by default; set AGENT_HARNESS_REF to install a branch or another tag.
REF="${AGENT_HARNESS_REF:-v0.2.0}"

if ! command -v node >/dev/null 2>&1 ||
  ! node -e 'process.exit(Number(process.versions.node.split(".")[0]) >= 22 ? 0 : 1)'; then
  echo "agent-harness-kit requires Node.js 22 or newer." >&2
  exit 127
fi

SCRIPT_PATH="${BASH_SOURCE[0]:-}"
if [ -n "$SCRIPT_PATH" ] && [ -f "$SCRIPT_PATH" ]; then
  SOURCE_DIR="$(cd "$(dirname "$SCRIPT_PATH")" && pwd)"
  if [ -f "$SOURCE_DIR/installer/install.mjs" ]; then
    exec node "$SOURCE_DIR/installer/install.mjs" "$@"
  fi
fi

TEMP_DIR="$(mktemp -d)"
trap 'rm -rf "$TEMP_DIR"' EXIT
echo "Downloading $REPO_URL ($REF)..." >&2
curl -fsSL "$REPO_URL/archive/$REF.tar.gz" -o "$TEMP_DIR/source.tar.gz"
mkdir "$TEMP_DIR/source"
tar -xzf "$TEMP_DIR/source.tar.gz" -C "$TEMP_DIR/source" --strip-components=1
if [ ! -f "$TEMP_DIR/source/installer/install.mjs" ]; then
  echo "The downloaded version ($REF) has no installer/install.mjs." >&2
  exit 1
fi

# With `curl | bash`, stdin is this script; read the confirmation from the terminal.
if [ ! -t 0 ] && { : </dev/tty; } 2>/dev/null; then
  node "$TEMP_DIR/source/installer/install.mjs" "$@" </dev/tty
else
  node "$TEMP_DIR/source/installer/install.mjs" "$@"
fi
