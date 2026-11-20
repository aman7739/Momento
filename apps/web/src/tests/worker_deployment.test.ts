import { describe, it, expect } from 'vitest';
import * as fs from 'fs';
import * as path from 'path';

describe('Production Worker Deployment & Containerization (Day 50)', () => {
  const rootDir = path.resolve(__dirname, '../../../../');
  const dockerfilePath = path.join(rootDir, 'apps/worker/Dockerfile.production');
  const dockerComposePath = path.join(rootDir, 'docker-compose.prod.yml');
  const systemdPath = path.join(rootDir, 'deploy/systemd/facefind-worker.service');
  const runbookPath = path.join(rootDir, 'docs/vps_worker_runbook.md');

  it('validates apps/worker/Dockerfile.production conforms to security & signal contracts', () => {
    expect(fs.existsSync(dockerfilePath)).toBe(true);
    const content = fs.readFileSync(dockerfilePath, 'utf-8');

    // Base image
    expect(content).toMatch(/FROM\s+python:3\.11(?:\.\d+)?-slim/);

    // Unprivileged user setup (UID 1000)
    expect(content).toMatch(/useradd\s+-u\s+1000\s+-m\s+-s\s+\/bin\/bash\s+facefind/);
    expect(content).toMatch(/USER\s+facefind/);

    // Tini signal forwarding
    expect(content).toMatch(/tini/);
    expect(content).toMatch(/ENTRYPOINT\s+\[.*tini.*/);

    // Healthcheck probe for FM-003
    expect(content).toMatch(/HEALTHCHECK/);
    expect(content).toMatch(/http:\/\/localhost:8000\/health/);

    // InsightFace model directory permissions
    expect(content).toMatch(/\/home\/facefind\/\.insightface\/models/);
    expect(content).toMatch(/chown\s+-R\s+facefind:facefind/);
  });

  it('validates docker-compose.prod.yml declares resource limits, log rotation, and security options', () => {
    expect(fs.existsSync(dockerComposePath)).toBe(true);
    const content = fs.readFileSync(dockerComposePath, 'utf-8');

    // Container and build context
    expect(content).toContain('container_name: facefind-worker-prod');
    expect(content).toContain('dockerfile: Dockerfile.production');

    // Resource limits per C-PERF-01 and C-PERF-05
    expect(content).toMatch(/cpus:\s*['"]?2\.0['"]?/);
    expect(content).toMatch(/memory:\s*['"]?4096M['"]?/);

    // Log rotation
    expect(content).toContain('driver: "json-file"');
    expect(content).toMatch(/max-size:\s*['"]?10m['"]?/);
    expect(content).toMatch(/max-file:\s*['"]?3['"]?/);

    // Security options
    expect(content).toContain('no-new-privileges:true');

    // Loopback binding
    expect(content).toMatch(/127\.0\.0\.1:8000:8000/);

    // Persistent volume
    expect(content).toContain('facefind-models:');
  });

  it('validates deploy/systemd/facefind-worker.service isolates execution and sets quotas', () => {
    expect(fs.existsSync(systemdPath)).toBe(true);
    const content = fs.readFileSync(systemdPath, 'utf-8');

    // User & Group isolation
    expect(content).toContain('User=facefind');
    expect(content).toContain('Group=facefind');

    // Resource quotas
    expect(content).toContain('CPUQuota=200%');
    expect(content).toContain('MemoryMax=4G');
    expect(content).toContain('TasksMax=64');

    // Lifecycle & graceful shutdown
    expect(content).toContain('Restart=always');
    expect(content).toContain('RestartSec=5s');
    expect(content).toContain('KillMode=mixed');
    expect(content).toContain('TimeoutStopSec=30s');

    // Security sandboxing
    expect(content).toContain('NoNewPrivileges=true');
    expect(content).toContain('ProtectSystem=full');
    expect(content).toContain('PrivateTmp=true');
  });

  it('validates docs/vps_worker_runbook.md operational guide completeness', () => {
    expect(fs.existsSync(runbookPath)).toBe(true);
    const content = fs.readFileSync(runbookPath, 'utf-8');

    // Required sections
    expect(content).toContain('Host Sizing');
    expect(content).toContain('Deployment Option A: Docker Compose');
    expect(content).toContain('Deployment Option B: Bare-Metal / Systemd Unit');
    expect(content).toContain('Health Monitoring & Observability');
    expect(content).toContain('Incident Response & Troubleshooting Procedures');

    // Key technical details
    expect(content.toLowerCase()).toContain('buffalo_l');
    expect(content).toContain('/health');
    expect(content).toContain('AUTO_ACCEPT_THRESHOLD=0.44');
    expect(content).toContain('REVIEW_BAND_LOWER=0.35');
    expect(content).toContain('OOM Killed');
  });
});
