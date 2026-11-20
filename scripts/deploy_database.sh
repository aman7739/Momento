#!/usr/bin/env bash
# =============================================================================
# deploy_database.sh — FaceFind Production Database Deployment Runner (Day 49)
# =============================================================================
set -euo pipefail

SCRIPT_DIR="$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)"
ROOT_DIR="$(cd "${SCRIPT_DIR}/.." && pwd)"

echo "======================================================================"
echo "  FACEFIND HOSTED DATABASE DEPLOYMENT & MIGRATION RUNNER"
echo "======================================================================"

# 1. Consolidate migrations
echo "[1/3] Consolidating 23 chronological migrations..."
python3 "${SCRIPT_DIR}/apply_migrations.py" --output "${ROOT_DIR}/docs/production_schema.sql"

# 2. Run Database Pre-flight Diagnostic
echo "[2/3] Running Database Pre-flight Diagnostics..."
if [[ -n "${DATABASE_URL:-}" ]]; then
  echo "Target Database: ${DATABASE_URL%%@*}@***"
  python3 "${SCRIPT_DIR}/db_preflight.py" --database-url "${DATABASE_URL}" --schema-file "${ROOT_DIR}/docs/production_schema.sql"
else
  echo "No live DATABASE_URL provided. Running offline DDL validation..."
  python3 "${SCRIPT_DIR}/db_preflight.py" --schema-file "${ROOT_DIR}/docs/production_schema.sql"
fi

# 3. Security Audit Verification
echo "[3/3] Running Automated Security Audit Verification..."
python3 "${SCRIPT_DIR}/run_security_audit.py"

echo "======================================================================"
echo "  DATABASE DEPLOYMENT & MIGRATION VERIFICATION COMPLETE (PASS)"
echo "======================================================================"
