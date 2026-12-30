#!/bin/sh
# Finder opens this launcher in Terminal.
DIR=$(CDPATH='' cd -- "$(dirname -- "$0")" && pwd) || exit 1
exec /bin/sh "$DIR/Start Multiplayer.sh" "$@"
