import { describe, it, expect } from 'vitest';
import * as fs from 'fs';
import * as path from 'path';

describe('Production Web Client Deployment & Edge Manifests (Day 51)', () => {
  const rootDir = path.resolve(__dirname, '../../../../');
  const vercelPath = path.join(rootDir, 'vercel.json');
  const netlifyPath = path.join(rootDir, 'netlify.toml');
  const viteConfigPath = path.join(rootDir, 'apps/web/vite.config.ts');
  const runbookPath = path.join(rootDir, 'docs/web_deployment_runbook.md');
  const distDir = path.join(rootDir, 'apps/web/dist');

  it('validates vercel.json declares SPA rewrites, security headers, and asset caching', () => {
    expect(fs.existsSync(vercelPath)).toBe(true);
    const content = fs.readFileSync(vercelPath, 'utf-8');
    const config = JSON.parse(content);

    // SPA rewrites
    expect(config.rewrites).toBeDefined();
    const spaRewrite = config.rewrites.find(
      (r: { source: string; destination: string }) =>
        r.source === '/(.*)' && r.destination === '/index.html'
    );
    expect(spaRewrite).toBeDefined();

    // Universal HTTP security headers
    expect(config.headers).toBeDefined();
    const rootHeaders = config.headers.find(
      (h: { source: string }) => h.source === '/(.*)'
    );
    expect(rootHeaders).toBeDefined();
    const headerKeys = rootHeaders.headers.map((h: { key: string }) => h.key);
    expect(headerKeys).toContain('X-Content-Type-Options');
    expect(headerKeys).toContain('X-Frame-Options');
    expect(headerKeys).toContain('Strict-Transport-Security');
    expect(headerKeys).toContain('Referrer-Policy');

    // Immutable asset cache
    const assetHeaders = config.headers.find(
      (h: { source: string }) => h.source === '/assets/(.*)'
    );
    expect(assetHeaders).toBeDefined();
    const cacheControl = assetHeaders.headers.find(
      (h: { key: string }) => h.key === 'Cache-Control'
    );
    expect(cacheControl.value).toMatch(/max-age=31536000.*immutable/);
  });

  it('validates netlify.toml declares SPA redirects, build context, and security headers', () => {
    expect(fs.existsSync(netlifyPath)).toBe(true);
    const content = fs.readFileSync(netlifyPath, 'utf-8');

    // SPA redirect
    expect(content).toContain('from = "/*"');
    expect(content).toContain('to = "/index.html"');
    expect(content).toContain('status = 200');

    // Security headers
    expect(content).toContain('X-Frame-Options = "DENY"');
    expect(content).toContain('X-Content-Type-Options = "nosniff"');
    expect(content).toContain('Strict-Transport-Security');
    expect(content).toContain('Referrer-Policy = "strict-origin-when-cross-origin"');

    // Asset caching
    expect(content).toContain('Cache-Control = "public, max-age=31536000, immutable"');
  });

  it('validates vite.config.ts manual chunks configuration and performance budgeting', () => {
    expect(fs.existsSync(viteConfigPath)).toBe(true);
    const content = fs.readFileSync(viteConfigPath, 'utf-8');

    expect(content).toContain('manualChunks');
    expect(content).toContain('vendor-react');
    expect(content).toContain('vendor-supabase');
    expect(content).toContain('vendor-icons');
  });

  it('validates docs/web_deployment_runbook.md operational guide completeness', () => {
    expect(fs.existsSync(runbookPath)).toBe(true);
    const content = fs.readFileSync(runbookPath, 'utf-8');

    expect(content).toContain('Single-Page Application (SPA)');
    expect(content).toContain('Zero-Secret Isolation');
    expect(content).toContain('Vercel');
    expect(content).toContain('Netlify');
    expect(content).toContain('Performance Budget');
    expect(content).toContain('Smoke Testing Matrix');
    expect(content).toContain('VITE_SUPABASE_ANON_KEY');
    expect(content).toContain('SUPABASE_SERVICE_ROLE_KEY');
  });

  it('audits built client bundle in dist/ for absolute zero backend secrets (C-SEC-01)', () => {
    expect(fs.existsSync(distDir)).toBe(true);
    const assetsDir = path.join(distDir, 'assets');
    expect(fs.existsSync(assetsDir)).toBe(true);

    const assetFiles = fs.readdirSync(assetsDir);
    const jsFiles = assetFiles.filter((f) => f.endsWith('.js'));
    expect(jsFiles.length).toBeGreaterThan(0);

    for (const jsFile of jsFiles) {
      const code = fs.readFileSync(path.join(assetsDir, jsFile), 'utf-8');
      expect(code).not.toContain('SUPABASE_SERVICE_ROLE_KEY');
      expect(code).not.toContain('SUPABASE_SERVICE_KEY');
      expect(code).not.toContain('service_role');
      expect(code).not.toMatch(/postgres:\/\/[a-zA-Z0-9_]+:[a-zA-Z0-9_]+@/);
    }
  });
});
