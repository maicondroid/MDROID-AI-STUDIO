#!/bin/sh
set -eu
cd "$(dirname "$0")/.."
if [ -f Linux/node ]; then
 chmod +x Linux/node
 exec ./Linux/node src/server.mjs
fi
exec node src/server.mjs
