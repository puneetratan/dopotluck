#!/bin/sh
# Run the Expo CLI against a backend: scripts/expo.sh <local|staging> <expo args…>
#   local:   .env.local (Supabase in Docker on this Mac)
#   staging: env/staging.env (the dopotluck-staging cloud project)
set -e
cd "$(dirname "$0")/.."
target=$1
shift
case "$target" in
  "local") ;;
  "staging")
    if [ ! -f env/staging.env ]; then
      echo "Missing apps/mobile/env/staging.env: copy env/staging.env.example" >&2
      exit 1
    fi
    # Exported variables win over .env.local, which Expo still loads.
    set -a
    # shellcheck source=/dev/null
    . ./env/staging.env
    set +a
    ;;
  *)
    echo "usage: scripts/expo.sh <local|staging> <expo args…>" >&2
    exit 1
    ;;
esac
exec npx expo "$@"
