#!/bin/sh
# Build the development app ("dopotluck (dev)", com.dopotluck.potluck.dev) and install it on a
# phone plugged into this Mac. It sits next to the store app instead of replacing it.
#   scripts/device.sh <ios|android> [local|staging]
set -e
cd "$(dirname "$0")/.."
platform=$1
target=${2:-local}
case "$platform" in
  ios | android) ;;
  *)
    echo "usage: scripts/device.sh <ios|android> [local|staging]" >&2
    exit 1
    ;;
esac
export APP_VARIANT=development
# The native project is regenerated because the development app has its own ID and name.
sh scripts/expo.sh "$target" prebuild --platform "$platform" --clean
exec sh scripts/expo.sh "$target" "run:$platform" --device
