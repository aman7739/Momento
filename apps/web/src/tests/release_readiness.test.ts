import { describe, it, expect } from 'vitest'
import fs from 'fs'
import path from 'path'

describe('Day 56: Production Release Readiness & v1.0.0 Certification Suite', () => {
  const rootDir = path.resolve(__dirname, '../../../../')
  const webDir = path.resolve(__dirname, '../../')

  it('verifies apps/web/package.json is bumped to version 1.0.0', () => {
    const pkgPath = path.join(webDir, 'package.json')
    expect(fs.existsSync(pkgPath)).toBe(true)
    const pkg = JSON.parse(fs.readFileSync(pkgPath, 'utf-8'))
    expect(pkg.version).toBe('1.0.0')
    expect(pkg.name).toBe('facefind-web')
  })

  it('verifies strict dependency pins match VERSION_PIN.md contracts', () => {
    const pkgPath = path.join(webDir, 'package.json')
    const pkg = JSON.parse(fs.readFileSync(pkgPath, 'utf-8'))

    expect(pkg.dependencies['react']).toBe('19.0.0')
    expect(pkg.dependencies['react-dom']).toBe('19.0.0')
    expect(pkg.dependencies['react-router-dom']).toBe('7.1.1')
    expect(pkg.dependencies['@supabase/supabase-js']).toBe('2.47.2')
    expect(pkg.dependencies['zustand']).toBe('5.0.2')
    expect(pkg.dependencies['lucide-react']).toBe('0.469.0')
    expect(pkg.dependencies['clsx']).toBe('2.1.1')

    expect(pkg.devDependencies['vite']).toBe('6.1.0')
    expect(pkg.devDependencies['typescript']).toBe('5.7.2')
    expect(pkg.devDependencies['tailwindcss']).toBe('3.4.17')
  })

  it('verifies root README.md exists and contains all required production sections and badges', () => {
    const readmePath = path.join(rootDir, 'README.md')
    expect(fs.existsSync(readmePath)).toBe(true)
    const readme = fs.readFileSync(readmePath, 'utf-8')

    // Badge grid
    expect(readme).toContain('CI / Build Passing')
    expect(readme).toContain('Strict TypeScript')
    expect(readme).toContain('Vitest')
    expect(readme).toContain('Worker Tests')
    expect(readme).toContain('pgTAP')
    expect(readme).toContain('DPDP Act 2023 Compliant')
    expect(readme).toContain('Non-Commercial Research')

    // Core sections
    expect(readme).toContain('Executive Summary & Core Value Proposition')
    expect(readme).toContain('Architecture Overview & System Topology')
    expect(readme).toContain('Dual User Journeys')
    expect(readme).toContain('Photographer Journey')
    expect(readme).toContain('Guest Experience')
    expect(readme).toContain('Machine Learning & Empirical Calibration')
    expect(readme).toContain('Biometric Privacy & DPDP Compliance')
    expect(readme).toContain('Quick Start & Local Development')
    expect(readme).toContain('Testing & Quality Gates')
    expect(readme).toContain('Production Cloud Deployment')
    expect(readme).toContain('Engineering Documentation Matrix')
    expect(readme).toContain('Licensing & Academic Attribution')

    // Key metrics & thresholds
    expect(readme).toContain('0.44')
    expect(readme).toContain('0.35')
    expect(readme).toContain('512-dimensional')
    expect(readme).toContain('FIND55')
  })

  it('verifies all 8 production runbooks and specifications exist in docs/', () => {
    const expectedDocs = [
      'system_architecture_and_api.md',
      'web_deployment_runbook.md',
      'vps_worker_runbook.md',
      'disaster_recovery_runbook.md',
      'demo_walkthrough_guide.md',
      'demo_storyboard.json',
      'security_report.md',
      'evaluation.md',
    ]

    for (const doc of expectedDocs) {
      const docPath = path.join(rootDir, 'docs', doc)
      expect(fs.existsSync(docPath), `Missing docs/${doc}`).toBe(true)
      const stats = fs.statSync(docPath)
      expect(stats.size).toBeGreaterThan(100)
    }
  })

  it('verifies all production deployment and edge manifests exist', () => {
    const manifests = [
      'vercel.json',
      'netlify.toml',
      'docker-compose.prod.yml',
      'apps/worker/Dockerfile.production',
    ]

    for (const m of manifests) {
      const mPath = path.join(rootDir, m)
      expect(fs.existsSync(mPath), `Missing manifest ${m}`).toBe(true)
    }
  })

  it('verifies all 7 automated verification and preflight scripts exist and are non-empty', () => {
    const scripts = [
      'scripts/verify_release_readiness.py',
      'scripts/generate_demo_assets.py',
      'scripts/verify_system_docs.py',
      'scripts/test_failover_recovery.py',
      'scripts/e2e_production_smoke.py',
      'scripts/deploy_web_preflight.py',
      'scripts/db_preflight.py',
      'scripts/run_security_audit.py',
    ]

    for (const s of scripts) {
      const sPath = path.join(rootDir, s)
      expect(fs.existsSync(sPath), `Missing script ${s}`).toBe(true)
      const stats = fs.statSync(sPath)
      expect(stats.size).toBeGreaterThan(500)
    }
  })

  it('verifies client gallery API contracts strictly obey C-SEC-06 (no biometric vectors exposed)', () => {
    const galleryPath = path.join(webDir, 'src', 'lib', 'gallery.ts')
    expect(fs.existsSync(galleryPath)).toBe(true)
    const galleryContent = fs.readFileSync(galleryPath, 'utf-8')

    // Ensure raw embedding or vector fields are never requested or exposed
    expect(galleryContent.toLowerCase()).not.toContain('embedding_vector')
    expect(galleryContent.toLowerCase()).not.toContain('face_embedding')
    expect(galleryContent.toLowerCase()).not.toContain('raw_vector')
  })
})
