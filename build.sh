#!/bin/sh
set -eu
cd "$(dirname "$0")"
sha256sum -c runtime.sha256
if [ "$#" -eq 1 ]; then
  set -- --connect-report "$1"
elif [ "$#" -ne 0 ]; then
  echo "Usage: sh build.sh [connect-report.json]" >&2
  exit 1
fi
"${ORQELLA:-orqella}" shell pack . "$@" --output dist
