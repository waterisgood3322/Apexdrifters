#!/bin/sh
# Start the LAN server and open the default browser once it is ready.
PATH="$PATH:/usr/local/bin:/opt/homebrew/bin"
export PATH
DIR=$(CDPATH='' cd -- "$(dirname -- "$0")" && pwd) || exit 1
if ! command -v node >/dev/null 2>&1 || ! node -e 'process.exit(Number(process.versions.node.split(".")[0]) < 20 ? 1 : 0)'; then
  printf '%s\n' 'The host needs Node.js 20 or newer.' 'Download it from: https://nodejs.org/en/download' >&2
  exit 1
fi
exec node "$DIR/launch.mjs" "$@"
