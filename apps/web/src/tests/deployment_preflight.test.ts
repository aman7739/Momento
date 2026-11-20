import { describe, it, expect } from 'vitest'
import {
  STORAGE_BUCKETS,
  MAX_SIGNED_DOWNLOAD_EXPIRY_SECONDS,
  MAX_SIGNED_UPLOAD_EXPIRY_SECONDS
} from '../lib/storage'
import fs from 'fs'
import path from 'path'

describe('Day 49: Cloud Infrastructure Provisioning & Deployment Pre-flight', () => {
  const rootDir = path.resolve(__dirname, '../../../../')

  describe('C-SEC-01: Production Environment Template Safety', () => {
    it('verifies apps/web/.env.production.example contains only public client variables', () => {
      const webEnvPath = path.join(rootDir, 'apps/web/.env.production.example')
      expect(fs.existsSync(webEnvPath)).toBe(true)

      const content = fs.readFileSync(webEnvPath, 'utf-8')
      expect(content).toContain('VITE_SUPABASE_URL=')
      expect(content).toContain('VITE_SUPABASE_ANON_KEY=')
      expect(content).toContain('VITE_APP_URL=')

      // STRICT C-SEC-01: Service key must NEVER be in frontend template
      expect(content).not.toContain('SUPABASE_SERVICE_KEY=')
      expect(content).not.toContain('SERVICE_ROLE_KEY=')
      expect(content).toContain('NEVER ADD SUPABASE_SERVICE_KEY')
    })

    it('verifies apps/worker/.env.production.example contains necessary server-side configuration', () => {
      const workerEnvPath = path.join(rootDir, 'apps/worker/.env.production.example')
      expect(fs.existsSync(workerEnvPath)).toBe(true)

      const content = fs.readFileSync(workerEnvPath, 'utf-8')
      expect(content).toContain('SUPABASE_URL=')
      expect(content).toContain('SUPABASE_SERVICE_KEY=')
      expect(content).toContain('DATABASE_URL=')
      expect(content).toContain('sslmode=require')
      expect(content).toContain('MATCH_AUTO_ACCEPT_THRESHOLD=0.44')
      expect(content).toContain('MATCH_REVIEW_THRESHOLD=0.35')
      expect(content).toContain('MODEL_NAME=buffalo_l')
      expect(content).toContain('MODEL_VERSION=insightface-buffalo_l-v1')
    })
  })

  describe('Storage Bucket & Expiration Contracts', () => {
    it('verifies all 3 private storage buckets are defined', () => {
      expect(STORAGE_BUCKETS.ORIGINALS).toBe('originals')
      expect(STORAGE_BUCKETS.THUMBS).toBe('thumbs')
      expect(STORAGE_BUCKETS.SELFIES).toBe('selfies')
    })

    it('validates production signed URL duration bounds adhere to C-SEC-04', () => {
      expect(MAX_SIGNED_DOWNLOAD_EXPIRY_SECONDS).toBe(900) // 15 mins
      expect(MAX_SIGNED_UPLOAD_EXPIRY_SECONDS).toBe(600)   // 10 mins
    })
  })

  describe('Production Schema Artifacts Verification', () => {
    it('verifies docs/production_schema.sql exists and contains core tables & RLS', () => {
      const schemaPath = path.join(rootDir, 'docs/production_schema.sql')
      expect(fs.existsSync(schemaPath)).toBe(true)

      const ddl = fs.readFileSync(schemaPath, 'utf-8')
      expect(ddl.length).toBeGreaterThan(10000)

      // pgvector extension
      expect(ddl).toMatch(/CREATE\s+EXTENSION\s+(?:IF\s+NOT\s+EXISTS\s+)?vector/i)

      // Core tables
      const coreTables = ['events', 'event_members', 'consents', 'photos', 'faces', 'matches', 'enrollments', 'jobs', 'audit_log']
      for (const t of coreTables) {
        const tableRegex = new RegExp(`CREATE\\s+TABLE\\s+(?:IF\\s+NOT\\s+EXISTS\\s+)?public\\.${t}\\b`, 'i')
        expect(tableRegex.test(ddl)).toBe(true)
        expect(ddl).toContain(`ALTER TABLE public.${t} ENABLE ROW LEVEL SECURITY`)
      }

      // Check constraints & triggers
      expect(ddl).toContain('chk_audit_log_no_biometrics')
      expect(ddl).toContain('trg_audit_log_immutable')
      expect(ddl).toContain('chk_consent_notice_version_nonempty')
      expect(ddl).toContain('trg_consent_immutability')
    })
  })
})
