# FaceFind Production Web Client Deployment Runbook (Day 51 / Week 8)

> **Document Version:** 1.0.0  
> **Last Updated:** Day 51 (Week 8)  
> **Classification:** Production Operations Runbook  
> **Target Platforms:** Vercel / Netlify Edge Network  
> **Relevant Constraints:** `C-SEC-01`, `C-SEC-02`, `C-PERF-01`, `C-ENG-01`, `ADR-001`

---

## 1. Executive Summary & Frontend Architecture

FaceFind's client web application is authored in React 19, TypeScript (strict mode, zero `any`), Tailwind CSS, and Vite. As a Single-Page Application (SPA), all client-side navigation (e.g. `/events/:id`, `/join/:code`, `/my-photos/:id`) relies on `react-router-dom` HTML5 pushState history.

Edge platforms (Vercel and Netlify) must be configured to rewrite non-file request URIs to `/index.html` with an HTTP 200 status code, while serving hashed assets (`/assets/*`) with aggressive immutable caching.

---

## 2. Security Boundaries & Zero-Secret Isolation

Per `C-SEC-01` and `C-SEC-02`:
1. **No Service Role Keys in Client:** The frontend **must never** receive, configure, or bundle `SUPABASE_SERVICE_ROLE_KEY` or `DATABASE_URL`.
2. **Public Anon Key Only:** The client consumes only `VITE_SUPABASE_ANON_KEY`, which is bound to the restricted `anon` role and enforced via PostgreSQL Row-Level Security (RLS).
3. **Environment Isolation Matrix:**

| Variable | Environment | Security Classification | Required In Client |
| :--- | :--- | :--- | :--- |
| `VITE_SUPABASE_URL` | Production | Public HTTPS URL | Yes |
| `VITE_SUPABASE_ANON_KEY` | Production | Public JWT Token | Yes |
| `VITE_APP_URL` | Production | Public Canonical Origin | Yes |
| `VITE_ENV` | Production | `production` | Yes |
| `SUPABASE_SERVICE_ROLE_KEY` | Production | **Banned from Client (Fatal Breach)** | **STRICTLY NO** |
| `DATABASE_URL` | Production | **Banned from Client (Fatal Breach)** | **STRICTLY NO** |

---

## 3. Platform Configuration Manifests

### 3.1 Vercel Manifest (`vercel.json`)
The root and `apps/web/vercel.json` manifests define SPA routing rewrites and edge security response headers:
```json
{
  "$schema": "https://openapi.vercel.sh/vercel.json",
  "framework": "vite",
  "cleanUrls": true,
  "rewrites": [
    { "source": "/(.*)", "destination": "/index.html" }
  ],
  "headers": [
    {
      "source": "/(.*)",
      "headers": [
        { "key": "X-Content-Type-Options", "value": "nosniff" },
        { "key": "X-Frame-Options", "value": "DENY" },
        { "key": "X-XSS-Protection", "value": "1; mode=block" },
        { "key": "Referrer-Policy", "value": "strict-origin-when-cross-origin" },
        { "key": "Permissions-Policy", "value": "camera=(self), microphone=(), geolocation=()" },
        { "key": "Strict-Transport-Security", "value": "max-age=63072000; includeSubDomains; preload" }
      ]
    },
    {
      "source": "/assets/(.*)",
      "headers": [
        { "key": "Cache-Control", "value": "public, max-age=31536000, immutable" }
      ]
    }
  ]
}
```

### 3.2 Netlify Manifest (`netlify.toml`)
Defines the edge build context, Node runtime pinning, SPA redirects, and headers:
```toml
[build]
  base = "apps/web"
  publish = "dist"
  command = "npm run build"

[build.environment]
  NODE_VERSION = "20.18.0"

[[redirects]]
  from = "/*"
  to = "/index.html"
  status = 200

[[headers]]
  for = "/*"
  [headers.values]
    X-Frame-Options = "DENY"
    X-Content-Type-Options = "nosniff"
    X-XSS-Protection = "1; mode=block"
    Referrer-Policy = "strict-origin-when-cross-origin"
    Permissions-Policy = "camera=(self), microphone=(), geolocation=()"
    Strict-Transport-Security = "max-age=63072000; includeSubDomains; preload"

[[headers]]
  for = "/assets/*"
  [headers.values]
    Cache-Control = "public, max-age=31536000, immutable"
```

---

## 4. Deployment Procedures

### 4.1 Deployment Option A: Vercel (Recommended)
1. **Connect Repository:** Link the GitHub repository in the Vercel dashboard.
2. **Project Settings:**
   - **Framework Preset:** Vite
   - **Root Directory:** `apps/web` (or root with `apps/web` monorepo configuration)
   - **Build Command:** `npm run build`
   - **Output Directory:** `dist`
3. **Environment Variables:**
   Add `VITE_SUPABASE_URL` and `VITE_SUPABASE_ANON_KEY` to Vercel Environment Variables (Target: Production & Preview).
4. **Deploy via CLI:**
   ```bash
   cd apps/web
   vercel deploy --prod
   ```

### 4.2 Deployment Option B: Netlify
1. **Import Existing Project:** Connect repository to Netlify dashboard.
2. **Build Settings:**
   - Base directory: `apps/web`
   - Build command: `npm run build`
   - Publish directory: `apps/web/dist`
3. **Environment Variables:**
   Set `VITE_SUPABASE_URL` and `VITE_SUPABASE_ANON_KEY` under Site configuration > Environment variables.
4. **Deploy via CLI:**
   ```bash
   npm --prefix apps/web run build
   netlify deploy --prod --dir=apps/web/dist
   ```

---

## 5. Build Optimization & Bundle Chunking Budget

Production builds are optimized via `apps/web/vite.config.ts` with explicit vendor chunking to prevent browser execution latency and optimize CDN caching:
- `vendor-react`: `react`, `react-dom`, `react-router-dom` (~45 KB gzip: 16 KB)
- `vendor-supabase`: `@supabase/supabase-js` (~104 KB gzip: 28 KB)
- `vendor-icons`: `lucide-react` (~21 KB gzip: 4 KB)
- `vendor-state`: `zustand` (~0.6 KB gzip: 0.4 KB)
- `index.js`: Main application business logic (~363 KB gzip: 99 KB)

**Performance Budget:** Every JavaScript chunk is strictly under 500 KB, well within standard Core Web Vitals thresholds.

---

## 6. Pre-Flight Verification & Automated Quality Gate

Before deploying to production, run the automated web deployment pre-flight verification script:
```bash
python scripts/deploy_web_preflight.py
```
This script audits:
1. `PRE-WEB-01`: Build output directory `apps/web/dist` and entrypoint mounting div.
2. `PRE-WEB-02`: Asset chunking sizes against the 500KB budget ceiling.
3. `PRE-WEB-03`: Strict zero-secret leakage in client bundles (`C-SEC-01`, `C-SEC-02`).
4. `PRE-WEB-04`: SPA fallback rules in `vercel.json` and `netlify.toml`.
5. `PRE-WEB-05`: Universal HTTP security headers (HSTS, X-Frame-Options, CSP, etc.).
6. `PRE-WEB-06`: Static asset 1-year immutable caching headers.
7. `PRE-WEB-07`: Safe client environment template (`apps/web/.env.production.example`).

---

## 7. Post-Deployment Verification & Smoke Testing Matrix

Following deployment, execute direct HTTP probes against the production edge domain:

| Test Case | Direct Request URL | Expected Response Code | Expected Behavior |
| :--- | :--- | :--- | :--- |
| **Landing Page** | `https://[DOMAIN]/` | `200 OK` | Loads Landing Hero & Role CTAs |
| **Direct Route Deep Link** | `https://[DOMAIN]/login` | `200 OK` | SPA fallback renders Login form |
| **Event Deep Link** | `https://[DOMAIN]/events/uuid` | `200 OK` | Auth guard redirects or renders event |
| **Guest Join Deep Link** | `https://[DOMAIN]/join/CODE12` | `200 OK` | Join modal / form pre-fills code |
| **Guest Gallery Deep Link** | `https://[DOMAIN]/my-photos` | `200 OK` | Prompts login or loads user photos |
| **Security Header Probe** | `curl -I https://[DOMAIN]/` | Headers match | `X-Frame-Options: DENY`, `nosniff`, HSTS present |
| **Asset Cache Probe** | `curl -I https://[DOMAIN]/assets/index.js` | Headers match | `Cache-Control: public, max-age=31536000, immutable` |
| **Index Cache Probe** | `curl -I https://[DOMAIN]/index.html` | Headers match | Does **not** cache immutably (must revalidate) |
