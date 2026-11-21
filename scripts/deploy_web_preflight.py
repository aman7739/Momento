#!/usr/bin/env python3
"""
=============================================================================
FaceFind Web Deployment Pre-Flight Diagnostic Runner (Day 51 / Week 8)
=============================================================================
Validates production frontend assets, client secret leakage prevention (C-SEC-01),
SPA fallback routing rules, HTTP security headers, and CDN cache headers.
"""

import os
import sys
import json
import re
from typing import Dict, Any, List

class WebPreflightChecker:
    def __init__(self, root_dir: str):
        self.root_dir = root_dir
        self.web_dir = os.path.join(root_dir, "apps", "web")
        self.dist_dir = os.path.join(self.web_dir, "dist")
        self.checks: List[Dict[str, Any]] = []

    def log_check(self, code: str, title: str, passed: bool, message: str):
        self.checks.append({
            "code": code,
            "title": title,
            "passed": passed,
            "message": message
        })

    def check_dist_directory(self):
        """PRE-WEB-01: Verify production dist output and entrypoint."""
        if not os.path.exists(self.dist_dir):
            self.log_check("PRE-WEB-01", "Production Build Output", False, "apps/web/dist does not exist. Run npm run build first.")
            return

        index_path = os.path.join(self.dist_dir, "index.html")
        if not os.path.exists(index_path):
            self.log_check("PRE-WEB-01", "Production Build Output", False, "index.html missing from apps/web/dist.")
            return

        with open(index_path, "r", encoding="utf-8") as f:
            content = f.read()

        if "<div id=\"root\">" not in content and "id=\"root\"" not in content:
            self.log_check("PRE-WEB-01", "Production Build Output", False, "Root mounting div missing from dist/index.html.")
            return

        self.log_check("PRE-WEB-01", "Production Build Output", True, "apps/web/dist exists with valid index.html mounting point.")

    def check_asset_chunks(self):
        """PRE-WEB-02: Verify asset chunking and bundle size budgets."""
        assets_dir = os.path.join(self.dist_dir, "assets")
        if not os.path.exists(assets_dir):
            self.log_check("PRE-WEB-02", "Asset Chunking & Budgets", False, "dist/assets directory missing.")
            return

        files = os.listdir(assets_dir)
        js_files = [f for f in files if f.endswith(".js")]
        css_files = [f for f in files if f.endswith(".css")]

        if not js_files or not css_files:
            self.log_check("PRE-WEB-02", "Asset Chunking & Budgets", False, "Missing JS or CSS assets in dist/assets.")
            return

        # Check chunk sizes (budget: max 500KB per chunk)
        oversized_chunks = []
        for jf in js_files:
            size_kb = os.path.getsize(os.path.join(assets_dir, jf)) / 1024.0
            if size_kb > 500.0:
                oversized_chunks.append(f"{jf} ({size_kb:.1f} KB)")

        if oversized_chunks:
            self.log_check("PRE-WEB-02", "Asset Chunking & Budgets", False, f"Oversized chunks exceeding 500KB: {', '.join(oversized_chunks)}")
            return

        self.log_check("PRE-WEB-02", "Asset Chunking & Budgets", True, f"Found {len(js_files)} JS chunks and {len(css_files)} CSS files, all within 500KB budget.")

    def check_secret_leakage(self):
        """PRE-WEB-03: Strict zero-secret leakage in client bundles (C-SEC-01, C-SEC-02)."""
        forbidden_patterns = [
            (re.compile(r"SUPABASE_SERVICE_ROLE_KEY", re.IGNORECASE), "Service role key variable reference"),
            (re.compile(r"SUPABASE_SERVICE_KEY", re.IGNORECASE), "Service key variable reference"),
            (re.compile(r"service_role", re.IGNORECASE), "service_role keyword reference"),
            (re.compile(r"postgres://[a-zA-Z0-9_]+:[a-zA-Z0-9_]+@"), "Direct postgres connection URL with credentials")
        ]

        leaks = []
        if os.path.exists(self.dist_dir):
            for root, _, files in os.walk(self.dist_dir):
                for f in files:
                    if f.endswith((".js", ".html", ".css", ".map")):
                        fpath = os.path.join(root, f)
                        try:
                            with open(fpath, "r", encoding="utf-8", errors="ignore") as fh:
                                content = fh.read()
                                for pat, desc in forbidden_patterns:
                                    if pat.search(content):
                                        leaks.append(f"{f}: {desc}")
                        except Exception:
                            pass

        if leaks:
            self.log_check("PRE-WEB-03", "Zero-Secret Client Bundles (C-SEC-01)", False, f"Potential secret leak detected in dist/: {', '.join(leaks[:3])}")
            return

        self.log_check("PRE-WEB-03", "Zero-Secret Client Bundles (C-SEC-01)", True, "Zero service role keys or backend credentials found in dist bundles.")

    def check_spa_routing_manifests(self):
        """PRE-WEB-04: SPA fallback rewrites in Vercel & Netlify configs."""
        vercel_path = os.path.join(self.root_dir, "vercel.json")
        netlify_path = os.path.join(self.root_dir, "netlify.toml")

        if not os.path.exists(vercel_path):
            self.log_check("PRE-WEB-04", "SPA Routing Fallbacks", False, "vercel.json missing from root.")
            return

        if not os.path.exists(netlify_path):
            self.log_check("PRE-WEB-04", "SPA Routing Fallbacks", False, "netlify.toml missing from root.")
            return

        with open(vercel_path, "r", encoding="utf-8") as f:
            v_data = json.load(f)
        rewrites = v_data.get("rewrites", [])
        has_v_spa = any(r.get("source") == "/(.*)" and r.get("destination") == "/index.html" for r in rewrites)

        with open(netlify_path, "r", encoding="utf-8") as f:
            n_txt = f.read()
        has_n_spa = 'from = "/*"' in n_txt and 'to = "/index.html"' in n_txt and 'status = 200' in n_txt

        if not has_v_spa or not has_n_spa:
            self.log_check("PRE-WEB-04", "SPA Routing Fallbacks", False, f"SPA rewrite rules missing: vercel={has_v_spa}, netlify={has_n_spa}")
            return

        self.log_check("PRE-WEB-04", "SPA Routing Fallbacks", True, "SPA route rewrites correctly configured in vercel.json and netlify.toml.")

    def check_security_headers(self):
        """PRE-WEB-05: HTTP security headers in edge manifests."""
        vercel_path = os.path.join(self.root_dir, "vercel.json")
        netlify_path = os.path.join(self.root_dir, "netlify.toml")

        with open(vercel_path, "r", encoding="utf-8") as f:
            v_txt = f.read()
        with open(netlify_path, "r", encoding="utf-8") as f:
            n_txt = f.read()

        required_headers = [
            "X-Content-Type-Options",
            "X-Frame-Options",
            "Referrer-Policy",
            "Strict-Transport-Security"
        ]

        missing_vercel = [h for h in required_headers if h not in v_txt]
        missing_netlify = [h for h in required_headers if h not in n_txt]

        if missing_vercel or missing_netlify:
            self.log_check("PRE-WEB-05", "HTTP Security Headers", False, f"Missing headers: vercel={missing_vercel}, netlify={missing_netlify}")
            return

        self.log_check("PRE-WEB-05", "HTTP Security Headers", True, "X-Content-Type-Options, X-Frame-Options, HSTS, and Referrer-Policy verified.")

    def check_asset_caching(self):
        """PRE-WEB-06: Long-lived immutable caching for hashed static assets."""
        vercel_path = os.path.join(self.root_dir, "vercel.json")
        netlify_path = os.path.join(self.root_dir, "netlify.toml")

        with open(vercel_path, "r", encoding="utf-8") as f:
            v_txt = f.read()
        with open(netlify_path, "r", encoding="utf-8") as f:
            n_txt = f.read()

        cache_regex = r"max-age=31536000.*immutable"
        has_v_cache = bool(re.search(cache_regex, v_txt))
        has_n_cache = bool(re.search(cache_regex, n_txt))

        if not has_v_cache or not has_n_cache:
            self.log_check("PRE-WEB-06", "Static Asset Caching", False, f"Immutable 1-year cache headers missing: vercel={has_v_cache}, netlify={has_n_cache}")
            return

        self.log_check("PRE-WEB-06", "Static Asset Caching", True, "1-year immutable caching configured for /assets/* in edge configs.")

    def check_client_env_example(self):
        """PRE-WEB-07: Public-safe environment template in apps/web."""
        env_example_path = os.path.join(self.web_dir, ".env.production.example")
        if not os.path.exists(env_example_path):
            self.log_check("PRE-WEB-07", "Client Env Template", False, "apps/web/.env.production.example missing.")
            return

        with open(env_example_path, "r", encoding="utf-8") as f:
            lines = f.readlines()

        for line in lines:
            stripped = line.strip()
            if not stripped or stripped.startswith("#"):
                continue
            if "SERVICE" in stripped or "SECRET" in stripped:
                self.log_check("PRE-WEB-07", "Client Env Template", False, f"apps/web/.env.production.example contains forbidden key: {stripped}")
                return

        content = "".join(lines)
        if "VITE_SUPABASE_URL" not in content or "VITE_SUPABASE_ANON_KEY" not in content:
            self.log_check("PRE-WEB-07", "Client Env Template", False, "apps/web/.env.production.example missing required VITE keys.")
            return

        self.log_check("PRE-WEB-07", "Client Env Template", True, "Public-safe client environment configuration template verified.")

    def run_all_checks(self) -> bool:
        self.check_dist_directory()
        self.check_asset_chunks()
        self.check_secret_leakage()
        self.check_spa_routing_manifests()
        self.check_security_headers()
        self.check_asset_caching()
        self.check_client_env_example()

        total = len(self.checks)
        passed = sum(1 for c in self.checks if c["passed"])
        score = (passed / total) * 100.0 if total > 0 else 0.0

        print("=" * 70)
        print("  FACEFIND WEB DEPLOYMENT PRE-FLIGHT DIAGNOSTIC REPORT")
        print("=" * 70)
        print(f"  Target:       Vercel / Netlify Production Deployment")
        print(f"  Total Checks: {total}")
        print(f"  Passed:       {passed}")
        print(f"  Failed:       {total - passed}")
        print(f"  Score:        {score:.1f}%")
        print(f"  Status:       {'PASS' if passed == total else 'FAIL'}")
        print("=" * 70)

        for c in self.checks:
            status_str = "[PASS]" if c["passed"] else "[FAIL]"
            print(f"  {status_str} {c['code']}: {c['title']}")
            print(f"         {c['message']}")

        print("=" * 70)
        return passed == total


def main():
    root = os.path.abspath(os.path.join(os.path.dirname(__file__), ".."))
    checker = WebPreflightChecker(root)
    success = checker.run_all_checks()
    sys.exit(0 if success else 1)


if __name__ == "__main__":
    main()
