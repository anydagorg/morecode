#!/bin/sh
# Stands in the AppImage where AppRun expects the Electron binary, which is beside it as
# morecode-desktop.bin. Run by the name `morecode` (a symlink to the AppImage), it is the CLI and the
# MCP server; by any other name, the app. The AppImage's runtime leaves that name in $ARGV0.
here=${0%/*}
if [ "${ARGV0##*/}" = morecode ]; then
  # AppRun puts this first where Chromium's sandbox cannot start.
  [ "${1:-}" = --no-sandbox ] && shift
  exec "$here/resources/morecode" "$@"
fi
exec "$here/morecode-desktop.bin" "$@"
