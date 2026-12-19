#!/bin/sh
set -eu
cd "$(dirname "$0")/.."
binary="macOS/node-$(uname -m)"
if [ -f "$binary" ]; then
 chmod +x "$binary"
 exec "./$binary" src/server.mjs
fi
exec node src/server.mjs
