#!/usr/bin/env bash
# =============================================================================
# Momento EC2 Auto-Stop Watchdog (Phase 4)
# Installed at /usr/local/bin/idle-shutdown.sh and invoked every 5m by cron.
# Shuts down (stops) the EC2 instance only when:
#   1. System uptime >= MIN_UPTIME_MINUTES (default: 20)
#   2. No active interactive SSH users (`who` is empty)
#   3. /var/lib/momento/in_flight is absent OR older than IN_FLIGHT_MAX_AGE_MINUTES (default: 10)
#   4. /var/lib/momento/last_activity is present AND older than IDLE_MINUTES (default: 30)
# Optional overrides can be placed in /etc/default/momento-idle-shutdown.
# =============================================================================
set -euo pipefail

DATA_DIR="/var/lib/momento"
MIN_UPTIME_MINUTES=20
IDLE_MINUTES=30
IN_FLIGHT_MAX_AGE_MINUTES=10
LOG_FILE="/var/log/momento-idle-shutdown.log"

if [ -f /etc/default/momento-idle-shutdown ]; then
    # shellcheck disable=SC1091
    source /etc/default/momento-idle-shutdown
fi

DRY_RUN=false
if [ "${1:-}" = "--dry-run" ]; then
    DRY_RUN=true
fi

log() {
    local msg
    msg="$(date -u '+%Y-%m-%dT%H:%M:%SZ') [idle-shutdown] $1"
    echo "$msg" >> "$LOG_FILE" 2>/dev/null || true
    logger -t momento-idle-shutdown "$1" 2>/dev/null || true
    if [ "$DRY_RUN" = true ]; then
        echo "$msg"
    fi
}

now_epoch="$(date +%s)"

# 1. Boot grace window (prevents shutdown loop before worker finishes startup)
uptime_sec="$(awk '{print int($1)}' /proc/uptime)"
min_uptime_sec=$((MIN_UPTIME_MINUTES * 60))
if [ "$uptime_sec" -lt "$min_uptime_sec" ]; then
    log "skip: uptime ${uptime_sec}s < min ${min_uptime_sec}s (${MIN_UPTIME_MINUTES}m)"
    exit 0
fi

# 2. Active SSH login session check
active_ssh="$(who)"
if [ -n "$active_ssh" ]; then
    log "skip: active SSH session detected"
    exit 0
fi

# 3. Active job batch check (/data/in_flight refreshed every ~60s by worker)
in_flight_file="${DATA_DIR}/in_flight"
if [ -f "$in_flight_file" ]; then
    in_flight_mtime="$(stat -c %Y "$in_flight_file")"
    in_flight_age=$((now_epoch - in_flight_mtime))
    in_flight_limit_sec=$((IN_FLIGHT_MAX_AGE_MINUTES * 60))
    if [ "$in_flight_age" -lt "$in_flight_limit_sec" ]; then
        log "skip: job batch in_flight (age ${in_flight_age}s < ${in_flight_limit_sec}s)"
        exit 0
    fi
    log "warn: stale in_flight marker ignored (age ${in_flight_age}s >= ${in_flight_limit_sec}s)"
fi

# 4. Last activity window check (/data/last_activity touched on startup & claimed jobs)
last_activity_file="${DATA_DIR}/last_activity"
if [ ! -f "$last_activity_file" ]; then
    log "skip: ${last_activity_file} missing (waiting for worker initialization)"
    exit 0
fi

last_activity_mtime="$(stat -c %Y "$last_activity_file")"
idle_sec=$((now_epoch - last_activity_mtime))
idle_limit_sec=$((IDLE_MINUTES * 60))

if [ "$idle_sec" -lt "$idle_limit_sec" ]; then
    log "skip: active recently (idle ${idle_sec}s < ${idle_limit_sec}s)"
    exit 0
fi

if [ "$DRY_RUN" = true ]; then
    log "DRY-RUN: idle ${idle_sec}s >= ${idle_limit_sec}s — would execute /sbin/shutdown -h now"
    exit 0
fi

log "triggering shutdown: idle ${idle_sec}s >= ${idle_limit_sec}s, uptime ${uptime_sec}s, no SSH, no active in_flight"
/sbin/shutdown -h now
