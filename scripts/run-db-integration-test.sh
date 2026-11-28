#!/usr/bin/env bash
# Orb-OS-01 database integration test runner (self-bootstrapping).
#
# `npm run test:db` must work with one command in a fresh checkout/VM,
# where the system python3 has no pgserver/pglast. Behaviour:
#   1. If the invoked python3 can already import pgserver + pglast, run
#      the job directly with it (no slowdown to the working path).
#   2. Else if a venv at $ORB_TEST_DB_VENV (default /tmp/pgvenv) already
#      has them, run the job with that venv's python directly.
#   3. Else create the venv there and pip-install pgserver + pglast, then
#      run the job with the venv python.
# If bootstrapping fails (e.g. no network), exit with the same clear
# prerequisite message the job itself used to print (exit 2) — the
# failure is never hidden. The job's checks themselves are unchanged.
set -u
cd "$(dirname "$0")/.." || exit 2

VENV_DIR="${ORB_TEST_DB_VENV:-/tmp/pgvenv}"
JOB="scripts/db-integration-test.py"

can_import() {
  "$1" -c "import pgserver, pglast" 2>/dev/null
}

if can_import python3; then
  echo "test:db: system python3 already has pgserver + pglast — running the job directly."
  exec python3 "$JOB"
fi

if [ -x "$VENV_DIR/bin/python" ] && can_import "$VENV_DIR/bin/python"; then
  echo "test:db: using already-bootstrapped venv at $VENV_DIR."
  exec "$VENV_DIR/bin/python" "$JOB"
fi

echo "test:db: system python3 lacks pgserver/pglast — bootstrapping venv at $VENV_DIR ..."
if ! python3 -m venv "$VENV_DIR" 2>/dev/null && [ ! -x "$VENV_DIR/bin/python" ]; then
  echo "test:db: could not create venv at $VENV_DIR." >&2
  bootstrap_failed=1
elif ! "$VENV_DIR/bin/pip" install pgserver pglast; then
  bootstrap_failed=1
fi

if [ "${bootstrap_failed:-0}" = 1 ] || ! can_import "$VENV_DIR/bin/python"; then
  cat >&2 <<'EOF'
db-integration-test: missing Python prerequisites (pgserver and/or pglast),
and automatic bootstrap failed.
Create a venv and install them:
  python3 -m venv /tmp/pgvenv && /tmp/pgvenv/bin/pip install pgserver pglast
Then re-run with the venv active (or /tmp/pgvenv/bin/python
scripts/db-integration-test.py).
EOF
  exit 2
fi

echo "test:db: venv ready — running the job with $VENV_DIR/bin/python."
exec "$VENV_DIR/bin/python" "$JOB"
