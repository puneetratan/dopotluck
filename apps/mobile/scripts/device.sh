#!/bin/sh
# Build the development app ("dopotluck (dev)", com.dopotluck.potluck.dev) and install it on a
# phone plugged into this Mac. It sits next to the store app instead of replacing it.
#   scripts/device.sh <ios|android> [local|staging] [device name or ID]
# Without a device it asks which one, when more than one is connected.
set -e
cd "$(dirname "$0")/.."
platform=$1
target=${2:-local}
device=$3
case "$platform" in
  ios | android) ;;
  *)
    echo "usage: scripts/device.sh <ios|android> [local|staging] [device]" >&2
    exit 1
    ;;
esac
export APP_VARIANT=development
# The native project is regenerated because the development app has its own ID and name.
sh scripts/expo.sh "$target" prebuild --platform "$platform" --clean
if [ -n "$device" ]; then
  exec sh scripts/expo.sh "$target" "run:$platform" --device "$device"
fi
exec sh scripts/expo.sh "$target" "run:$platform" --device
