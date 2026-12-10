#!/usr/bin/env bash
# The fast tier: what CI runs as `CI passed` and what the pre-push hook runs.
set -euo pipefail

cd "$(dirname "$0")/.."

# rustup's default directory, for shells and git hooks that do not have it on PATH.
command -v cargo >/dev/null || PATH="${CARGO_HOME:-$HOME/.cargo}/bin:$PATH"

step() {
  printf '\n==> %s\n' "$*"
  "$@"
}

step cargo fmt --all --check
step cargo clippy --workspace --all-targets --locked -- -D warnings
step cargo test --workspace --locked
step scripts/test-fetch-runtime.sh

cd ui
[ -d node_modules ] || step npm ci
step npm run lint
step npm run typecheck
step npm run test

printf '\nAll checks passed.\n'
