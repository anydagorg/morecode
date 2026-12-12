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

# The starter pack's Python runs under the bundled Python, never the host's.
python=runtime/python/bin/python3
[ -x "$python" ] || {
  echo 'checks: no bundled Python; run scripts/fetch-runtime.sh' >&2
  exit 1
}
step "$python" -I -B scripts/test_starter_tools.py
step "$python" -I -B scripts/content/test_content_tools.py
step "$python" -I -B scripts/content/test_visuals.py
step "$python" -I -B scripts/content/build_visuals.py --check
step "$python" -I -B scripts/test_release.py

cd ui
[ -d node_modules ] || step npm ci
step npm run lint
step npm run typecheck
step npm run test

# The shell's tests start the debug binary that `cargo test` built. Installing does not download
# Electron: that happens the first time the app is run.
cd ../desktop
[ -d node_modules ] || step npm ci
step npm run lint
step npm run typecheck
step npm run test

printf '\nAll checks passed.\n'
