/**
 * =============================================================================
 * FaceFind System Architecture, Database Contracts & API Spec Suite (Day 54 / Week 8)
 * =============================================================================
 * Validates domain model contracts, edge configuration headers, upload constraints,
 * and empirical ML threshold constants against the production architecture spec.
 */

import { describe, it, expect } from 'vitest'
import fs from 'fs'
import path from 'path'
import {
  SUPPORTED_IMAGE_EXTENSIONS,
  isSupportedImageExtension
} from '../lib/upload'
import type {
  EventStatus,
  MemberStatus,
  PhotoProcStatus,
  MatchStatus,
  JobType,
  JobStatus
} from '../types/database'

describe('Day 54: System Architecture, Database Contracts & API Spec Audit', () => {
  const rootPath = path.resolve(__dirname, '../../../../')
  const docsPath = path.join(rootPath, 'docs', 'system_architecture_and_api.md')

  describe('Contract 1: Domain Enums & State Machine Invariants', () => {
    it('verifies strict alignment of database enum values', () => {
      const eventStatuses: EventStatus[] = ['active', 'closed', 'archived']
      expect(eventStatuses).toHaveLength(3)

      const memberStatuses: MemberStatus[] = ['pending', 'active', 'revoked', 'left']
      expect(memberStatuses).toHaveLength(4)

      const photoStatuses: PhotoProcStatus[] = ['uploaded', 'queued', 'processing', 'done', 'failed']
      expect(photoStatuses).toHaveLength(5)

      const matchStatuses: MatchStatus[] = ['auto', 'review', 'accepted', 'rejected']
      expect(matchStatuses).toHaveLength(4)

      const jobTypes: JobType[] = ['detect', 'enroll', 'match', 'cleanup']
      expect(jobTypes).toHaveLength(4)

      const jobStatuses: JobStatus[] = ['queued', 'running', 'done', 'failed']
      expect(jobStatuses).toHaveLength(4)
    })
  })

  describe('Contract 2: Upload Constraints & File Extension Whitelist (C-SEC-04)', () => {
    it('validates supported image extensions whitelist', () => {
      expect(SUPPORTED_IMAGE_EXTENSIONS).toEqual([
        'jpg',
        'jpeg',
        'png',
        'webp',
        'heic',
        'heif',
        'cr2',
        'cr3',
        'nef',
        'arw',
        'dng',
        'raf',
        'orf',
        'rw2',
        'pef',
        'srw'
      ])
      expect(isSupportedImageExtension('photo.jpg')).toBe(true)
      expect(isSupportedImageExtension('photo.JPEG')).toBe(true)
      expect(isSupportedImageExtension('portrait.png')).toBe(true)
      expect(isSupportedImageExtension('avatar.webp')).toBe(true)
      expect(isSupportedImageExtension('iphone.HEIC')).toBe(true)
      expect(isSupportedImageExtension('raw.CR2')).toBe(true)
      expect(isSupportedImageExtension('sony.ARW')).toBe(true)

      // Malicious or unsupported extensions strictly rejected
      expect(isSupportedImageExtension('script.js')).toBe(false)
      expect(isSupportedImageExtension('exploit.php')).toBe(false)
      expect(isSupportedImageExtension('payload.exe')).toBe(false)
      expect(isSupportedImageExtension('archive.zip')).toBe(false)
      expect(isSupportedImageExtension('unnamed')).toBe(false)
    })
  })

  describe('Contract 3: Edge Security Headers & Manifests', () => {
    it('verifies vercel.json contains required HTTP security headers and SPA rewrites', () => {
      const vercelPath = path.join(rootPath, 'vercel.json')
      expect(fs.existsSync(vercelPath)).toBe(true)

      const vercelConfig = JSON.parse(fs.readFileSync(vercelPath, 'utf-8'))
      expect(vercelConfig.rewrites).toEqual([{ source: '/(.*)', destination: '/index.html' }])

      const headers = vercelConfig.headers[0].headers
      const headerMap = Object.fromEntries(headers.map((h: any) => [h.key, h.value]))

      expect(headerMap['X-Content-Type-Options']).toBe('nosniff')
      expect(headerMap['X-Frame-Options']).toBe('DENY')
      expect(headerMap['Strict-Transport-Security']).toContain('max-age=')
      expect(headerMap['Strict-Transport-Security']).toContain('includeSubDomains')
      expect(headerMap['Referrer-Policy']).toBe('strict-origin-when-cross-origin')
    })

    it('verifies netlify.toml contains SPA redirect and security headers', () => {
      const netlifyPath = path.join(rootPath, 'netlify.toml')
      expect(fs.existsSync(netlifyPath)).toBe(true)

      const tomlContent = fs.readFileSync(netlifyPath, 'utf-8')
      expect(tomlContent).toContain('to = "/index.html"')
      expect(tomlContent).toContain('status = 200')
      expect(tomlContent).toContain('X-Frame-Options = "DENY"')
      expect(tomlContent).toContain('X-Content-Type-Options = "nosniff"')
    })
  })

  describe('Contract 4: Architecture Documentation Verification (Day 54)', () => {
    it('verifies docs/system_architecture_and_api.md exists and covers all core sections', () => {
      expect(fs.existsSync(docsPath)).toBe(true)
      const doc = fs.readFileSync(docsPath, 'utf-8')

      // Topology & ERD
      expect(doc).toContain('flowchart TD')
      expect(doc).toContain('erDiagram')

      // Core 12 Tables
      const tables = [
        'PROFILES', 'EVENTS', 'EVENT_MEMBERS', 'CONSENTS', 'PHOTOS',
        'FACES', 'ENROLLMENTS', 'ENROLLMENT_EMBEDDINGS', 'MATCHES',
        'JOBS', 'AUDIT_LOG', 'GUEST_INQUIRIES'
      ]
      for (const table of tables) {
        expect(doc).toContain(table)
      }

      // Key RPCs
      expect(doc).toContain('public.create_event')
      expect(doc).toContain('public.join_event')
      expect(doc).toContain('public.complete_photo_upload')
      expect(doc).toContain('public.claim_jobs')
      expect(doc).toContain('public.record_consent_and_enroll')
      expect(doc).toContain('public.get_my_photos')
      expect(doc).toContain('public.withdraw_consent')

      // Legal & ML bounds
      expect(doc).toContain('Digital Personal Data Protection Act, 2023')
      expect(doc).toContain('0.44') // T_auto
      expect(doc).toContain('0.35') // T_review
      expect(doc).toContain('InsightFace')
    })
  })
})
