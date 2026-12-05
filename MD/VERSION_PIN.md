# VERSION_PIN.md — FaceFind Environment Reproducibility

> **Version:** 1.0.0 | **Date:** 2026-12-05
> Exact pinned package versions for zero build divergence. Do not upgrade packages without updating this file and running the full test suite.

---

## Rule
All versions listed here are **locked**. Use `npm ci` (not `npm install`) and `pip install -r requirements.txt` (generated with `pip freeze`) to reproduce the environment exactly.

---

## Frontend — `apps/web/package.json`

```json
{
  "name": "facefind-web",
  "version": "1.0.0",
  "private": true,
  "type": "module",
  "scripts": {
    "dev": "vite",
    "build": "tsc -b && vite build",
    "preview": "vite preview",
    "lint": "eslint . --report-unused-disable-directives --max-warnings 0",
    "test": "vitest run",
    "typecheck": "tsc --noEmit"
  },
  "dependencies": {
    "@supabase/supabase-js": "2.47.2",
    "clsx": "2.1.1",
    "lucide-react": "0.469.0",
    "qrcode.react": "^4.2.0",
    "react": "19.0.0",
    "react-dom": "19.0.0",
    "react-router-dom": "7.1.1",
    "zustand": "5.0.2"
  },
  "devDependencies": {
    "@testing-library/react": "16.1.0",
    "@testing-library/user-event": "14.5.2",
    "@types/react": "19.0.2",
    "@types/react-dom": "19.0.2",
    "@typescript-eslint/eslint-plugin": "8.19.1",
    "@typescript-eslint/parser": "8.19.1",
    "@vitejs/plugin-react": "4.3.4",
    "autoprefixer": "10.4.20",
    "eslint": "9.17.0",
    "eslint-plugin-react-hooks": "5.1.0",
    "eslint-plugin-react-refresh": "0.4.16",
    "jsdom": "25.0.1",
    "postcss": "8.4.49",
    "tailwindcss": "3.4.17",
    "typescript": "5.7.2",
    "vite": "6.1.0",
    "vitest": "2.1.8"
  }
}
```

---

## Frontend — Lock File Strategy
```bash
# Always install from lockfile
npm ci

# Only update if intentionally upgrading (then update this file too)
npm install <package>@<exact-version>
```

---

## Vite Config Checklist
```typescript
// vite.config.ts
import { defineConfig } from 'vite'
import react from '@vitejs/plugin-react'

export default defineConfig({
  plugins: [react()],
  resolve: {
    alias: {
      '@': '/src'
    }
  },
  build: {
    target: 'es2020',
    sourcemap: false   // true for development builds only
  }
})
```

---

## TypeScript Config
```json
// apps/web/tsconfig.json
{
  "compilerOptions": {
    "target": "ES2020",
    "useDefineForClassFields": true,
    "lib": ["ES2020", "DOM", "DOM.Iterable"],
    "module": "ESNext",
    "skipLibCheck": true,
    "moduleResolution": "bundler",
    "isolatedModules": true,
    "moduleDetection": "force",
    "noEmit": true,
    "jsx": "react-jsx",
    "strict": true,
    "noUnusedLocals": true,
    "noUnusedParameters": true,
    "noFallthroughCasesInSwitch": true,
    "noUncheckedIndexedAccess": true,
    "baseUrl": ".",
    "paths": {
      "@/*": ["src/*"]
    }
  },
  "include": ["src"],
  "references": [{ "path": "./tsconfig.node.json" }]
}
```

---

## Tailwind Config
```javascript
// apps/web/tailwind.config.js
/** @type {import('tailwindcss').Config} */
export default {
  darkMode: ['class', '[data-theme="dark"]'],
  content: ['./index.html', './src/**/*.{ts,tsx}'],
  theme: {
    extend: {
      colors: {
        deep: 'rgb(var(--rgb-deep) / <alpha-value>)',
        bg: 'rgb(var(--rgb-bg) / <alpha-value>)',
        surface: 'rgb(var(--rgb-surface) / <alpha-value>)',
        'surface-2': 'rgb(var(--rgb-surface-2) / <alpha-value>)',
        accent: 'rgb(var(--rgb-accent) / <alpha-value>)',
        'accent-hover': 'rgb(var(--rgb-accent-hover) / <alpha-value>)',
        'accent-ink': 'rgb(var(--rgb-accent-ink) / <alpha-value>)',
        amber: {
          400: 'rgb(var(--rgb-accent) / <alpha-value>)',
          500: 'rgb(var(--rgb-accent-hover) / <alpha-value>)',
          600: 'rgb(var(--rgb-accent-hover) / <alpha-value>)'
        },
        success: 'rgb(var(--rgb-success) / <alpha-value>)',
        'success-ink': 'rgb(var(--rgb-success-ink) / <alpha-value>)',
        warning: 'rgb(var(--rgb-warning) / <alpha-value>)',
        danger: 'rgb(var(--rgb-danger) / <alpha-value>)',
        'text-primary': 'rgb(var(--rgb-text-primary) / <alpha-value>)',
        'text-secondary': 'rgb(var(--rgb-text-secondary) / <alpha-value>)',
        'text-muted': 'rgb(var(--rgb-text-muted) / <alpha-value>)',
        border: 'rgb(var(--rgb-border) / <alpha-value>)'
      },
      fontFamily: {
        sans: ['"Instrument Sans"', 'system-ui', '-apple-system', 'sans-serif'],
        serif: ['Newsreader', 'Georgia', 'serif'],
        mono: ['"JetBrains Mono"', 'ui-monospace', 'SFMono-Regular', 'monospace']
      },
      transitionTimingFunction: {
        out: 'cubic-bezier(0.22, 1, 0.36, 1)'
      }
    }
  },
  plugins: []
}
```

---

## Node & Tooling Versions

| Tool | Version | Pinned Via |
|---|---|---|
| Node.js | 20.18.0 LTS | `.nvmrc` or `.node-version` |
| npm | 10.9.0 | Comes with Node 20 |
| TypeScript | 5.7.2 | `package.json` devDep |
| Vite | 6.1.0 | `package.json` devDep |

### `.nvmrc`
```
20.18.0
```

---

## Worker — Python & Dependencies

### Python version
```
3.11.9
```
(Pin in `Dockerfile` and `pyproject.toml`)

### `apps/worker/requirements.txt`
```
fastapi==0.115.6
uvicorn[standard]==0.32.1
insightface==0.7.3
onnxruntime==1.20.1
opencv-python-headless==4.10.0.84
numpy==1.26.4
Pillow==11.0.0
httpx==0.27.2
supabase==2.34.1
pydantic==2.14.4
pydantic-settings==2.6.1
python-dotenv==1.0.1
structlog==24.4.0
tenacity==9.0.0
albumentations==1.4.18
scikit-image==0.24.0
scipy==1.13.1
scikit-learn==1.5.2
matplotlib==3.9.2
onnx==1.17.0
```

### Dockerfile (worker)
```dockerfile
FROM python:3.11.9-slim

WORKDIR /app

# System dependencies for OpenCV
RUN apt-get update && apt-get install -y \
    libglib2.0-0 libsm6 libxext6 libxrender-dev libgl1-mesa-glx \
    && rm -rf /var/lib/apt/lists/*

COPY requirements.txt .
RUN pip install --no-cache-dir -r requirements.txt

COPY app/ ./app/

EXPOSE 8000
CMD ["uvicorn", "app.main:app", "--host", "0.0.0.0", "--port", "8000"]
```

---

## Supabase CLI & Database

| Tool | Version |
|---|---|
| Supabase CLI | 1.222.0 |
| PostgreSQL (local) | 15.6 |
| pgvector extension | 0.7.0 |
| pgTAP extension | 1.3.3 |

### Supabase CLI pin (install command)
```bash
npm install -g supabase@1.222.0
```

---

## CI Environment (GitHub Actions)

```yaml
# .github/workflows/ci.yml — environment matrix
runs-on: ubuntu-22.04
node-version: 20.18.0
python-version: 3.11.9
```

---

## Upgrade Checklist
When upgrading any pinned version:
1. Update this file with the new version.
2. Run `npm ci` / `pip install -r requirements.txt` from scratch.
3. Run `npx tsc -b` — must exit 0.
4. Run all pgTAP RLS tests — must pass.
5. Run worker unit tests — must pass.
6. Run full CI pipeline.
7. Update `SESSION_HANDOFF.md` with the upgrade note.

---

*Last updated: 2026-12-05 | Maintained by: AK*
