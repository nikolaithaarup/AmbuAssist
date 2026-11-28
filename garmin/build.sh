#!/usr/bin/env bash
set -euo pipefail
cd "$(dirname "$0")"
: "${GARMIN_DEVELOPER_KEY:?Set GARMIN_DEVELOPER_KEY to the local developer key .der path}"
if [[ ! -f "$GARMIN_DEVELOPER_KEY" ]]; then echo "Developer key not found" >&2; exit 1; fi
if ! command -v monkeyc >/dev/null; then echo "Install the Connect IQ SDK and add its bin directory to PATH." >&2; exit 1; fi
mkdir -p build
monkeyc -f monkey.jungle -d "${GARMIN_DEVICE:-fenix7x}" -o build/AmbuAssist.prg -y "$GARMIN_DEVELOPER_KEY" "$@"
echo "Build output: garmin/build/AmbuAssist.prg"
