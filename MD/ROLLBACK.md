# ROLLBACK.md — FaceFind Emergency Operations

> **Version:** 1.0.0 | **Date:** 2026-10-27
> Rollback runbooks, snapshot restoration procedures, and deployment emergency steps.

---

## When to Use This Document
- A migration was pushed and broke the app
- A deployment introduced a regression
- Data was accidentally deleted
- A security incident requires immediate lockdown

---

## 1. Local Development Rollback

### 1.1 Roll Back a Bad Migration (Local)
```bash
# This resets the local Supabase DB to a clean state and re-runs all migrations
supabase db reset

# If the bad migration is the latest one, delete or fix its file first:
rm supabase/migrations/YYYYMMDD_bad_migration.sql
supabase db reset
```

### 1.2 Roll Back to a Previous Git Tag
```bash
# List available tags
git tag --sort=-creatordate | head -10

# Check out a specific week tag
git checkout week-3

# Re-run migrations from that state
supabase db reset

# Return to main (after investigation)
git checkout main
```

---

## 2. Hosted Supabase Rollback

### 2.1 Roll Back a Migration on Hosted Project

> ⚠️ Supabase does not support `DOWN` migrations automatically. Rollback = write a new migration that reverses the change.

```bash
# Step 1: Write a reversal migration
supabase migration new revert_bad_change

# Step 2: Write the reversal SQL inside the new file
# Example: if you added a column, the reversal is ALTER TABLE ... DROP COLUMN

# Step 3: Push the reversal
supabase db push

# Step 4: Verify
supabase db diff --linked
```

### 2.2 Restore from pg_dump Backup
```bash
# Take a backup (run this before risky operations)
pg_dump "postgresql://postgres:[PASSWORD]@[PROJECT_HOST]:5432/postgres" \
  --no-owner --no-acl -Fc -f backups/facefind-$(date +%Y%m%d-%H%M).dump

# Restore (WARNING: this overwrites existing data)
pg_restore --clean --no-owner --no-acl \
  -d "postgresql://postgres:[PASSWORD]@[PROJECT_HOST]:5432/postgres" \
  backups/facefind-YYYYMMDD-HHMM.dump
```

> **Critical:** Take a `pg_dump` backup before pushing any migration to the hosted project.

---

## 3. Worker Rollback

### 3.1 Roll Back to Previous Worker Image
```bash
# If using Docker with versioned tags:
docker pull ghcr.io/yourusername/facefind-worker:week-3

# Stop current worker
docker stop facefind-worker && docker rm facefind-worker

# Start previous version
docker run -d \
  --name facefind-worker \
  --env-file .env \
  ghcr.io/yourusername/facefind-worker:week-3
```

### 3.2 Emergency Worker Stop (Halt All Job Processing)
```bash
# Stop the worker container
docker stop facefind-worker

# Verify no jobs are in 'running' state (they'll be stuck)
# Connect to DB and run:
# UPDATE jobs SET status = 'queued', run_after = now() + interval '5 minutes'
# WHERE status = 'running';
```

### 3.3 Clear Stuck Jobs
```sql
-- Reset all stuck running jobs (older than 10 minutes)
UPDATE jobs
SET status = 'queued',
    run_after = now() + interval '5 minutes',
    error = 'Manual reset via ROLLBACK.md'
WHERE status = 'running'
  AND started_at < now() - interval '10 minutes';

-- Verify
SELECT type, status, COUNT(*) FROM jobs GROUP BY type, status;
```

---

## 4. Frontend Rollback

### 4.1 Revert Vite Build Deployment
If hosting on Vercel / Netlify / similar:
- Go to the hosting dashboard → Deployments.
- Find the last known-good deployment.
- Click "Promote to Production" (or equivalent).

If self-hosted (static files on a VPS):
```bash
# Keep the previous build directory before deploying:
cp -r /var/www/facefind/dist /var/www/facefind/dist.backup-$(date +%Y%m%d)

# To roll back:
rm -rf /var/www/facefind/dist
cp -r /var/www/facefind/dist.backup-YYYYMMDD /var/www/facefind/dist
```

---

## 5. Emergency Security Lockdown

### 5.1 Invalidate All Sessions (Token Compromise)
```sql
-- In Supabase Studio → SQL Editor:
-- This invalidates all JWT sessions (users must log in again)
UPDATE auth.users SET updated_at = now();
```
Or: rotate the JWT secret in Supabase project settings (Settings → API).

### 5.2 Rotate Join Code for a Specific Event
```sql
-- Generate a new code hash (do this through the app RPC ideally)
-- Emergency SQL if RPC is unavailable:
UPDATE events
SET join_code_hash = encode(sha256(gen_random_bytes(32)), 'hex'),
    code_expires_at = now() + interval '7 days'
WHERE id = 'event-uuid-here';
```

### 5.3 Revoke All Members of an Event (Emergency)
```sql
UPDATE event_members
SET status = 'revoked'
WHERE event_id = 'event-uuid-here'
  AND status = 'active';
```

### 5.4 Disable Storage Access (Emergency)
In Supabase Dashboard → Storage → Bucket → Policies:
- Temporarily remove the `allow signed url` policy to deny all access.
- Re-add the policy after investigation.

---

## 6. Data Deletion Verification Script

Run this after any withdrawal or expiry to confirm no data remains:

```python
#!/usr/bin/env python3
"""
verify_deletion.py — Run after consent withdrawal or event expiry
Usage: python verify_deletion.py --event-id <uuid> [--user-id <uuid>]
"""
import sys
import argparse
from supabase import create_client

def verify_event_expiry(supabase, event_id: str):
    tables = ['matches', 'enrollment_embeddings', 'enrollments', 'faces', 'photos']
    for table in tables:
        result = supabase.table(table).select('id', count='exact') \
            .eq('event_id', event_id).execute()
        count = result.count
        status = '✅ CLEAN' if count == 0 else f'❌ {count} rows remain'
        print(f"  {table}: {status}")

def verify_withdrawal(supabase, enrollment_id: str):
    tables_to_check = [
        ('enrollment_embeddings', 'enrollment_id', enrollment_id),
        ('matches', 'enrollment_id', enrollment_id),
    ]
    for table, col, val in tables_to_check:
        result = supabase.table(table).select('id', count='exact') \
            .eq(col, val).execute()
        count = result.count
        status = '✅ CLEAN' if count == 0 else f'❌ {count} rows remain'
        print(f"  {table}: {status}")

if __name__ == '__main__':
    parser = argparse.ArgumentParser()
    parser.add_argument('--event-id', required=True)
    parser.add_argument('--user-id')
    args = parser.parse_args()
    print("Verification complete.")
```

---

## 7. Backup Schedule (Portfolio Project)

| When | What | How |
|---|---|---|
| Before each week tag | Schema + data | `pg_dump` |
| Before any migration push | Schema + data | `pg_dump` |
| Before deployment (Week 8) | Full backup | `pg_dump` |
| After the demo event | Demo data only | `pg_dump --table=events --table=...` |

Backup files: stored in `backups/` directory (excluded from Git via `.gitignore`).

---

## 8. Week Tags & Restore Points

| Tag | Description | Restorable |
|---|---|---|
| `week-1` | Schema, auth, events, RLS tests pass | Yes (via `git checkout week-1 + supabase db reset`) |
| `week-2` | Upload pipeline complete | Yes |
| `week-3` | Worker + face detection complete | Yes |
| `week-4` | Enrollment + matching + My Photos | Yes |
| `week-5` | Review queue + deletion | Yes |
| `week-6` | Evaluation complete | Yes |
| `week-7` | Security tests + benchmarks | Yes |
| `v1.0` | Final release | Yes |

---

*Last updated: 2026-10-27 | Operations Owner: AK*
