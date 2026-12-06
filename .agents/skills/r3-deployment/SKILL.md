---
name: r3-deployment
description: Guide for deploying the Rule of Three (R3) strategy, messaging, and survey platform into BuyFacts. Covers Vite build configuration with sub-path base, Next.js rewrite configuration, Redux and React Router DOM integration, iframe viewer embedding, and deployment verification.
license: MIT
metadata:
  author: buyfacts
  version: "1.0.0"
---

# Rule of Three (R3) Deployment Guide

This skill documents how to build and deploy the embedded version of the **Rule of Three (R3)** platform (`G:\Robert Johnson\Rule of Three (R3) concept\r3`) into the **BuyFacts** Next.js platform (`public/rule-of-three-app/` and `/rule-of-three`).

---

## 1. Architecture Overview

- **Source Repository**: `G:\Robert Johnson\Rule of Three (R3) concept\r3` (Vite + React + Redux + React-Router-DOM v7). Override with the `R3_SOURCE_DIR` env var; `..\R3` is the fallback.
- **Deployment Target**: `G:\Robert Johnson\buyfacts\public\rule-of-three-app\` (Embedded via Next.js `<iframe>` at `/rule-of-three` or `/r3`, and direct static route `/rule-of-three-app/index.html`)
- **Embedded Route**: `G:\Robert Johnson\buyfacts\app\rule-of-three\page.tsx` using `RuleOfThreeViewer` component (`components/r3/RuleOfThreeViewer.tsx`)
- **Sub-Route Pathways**:
  - `/welcome`: Welcome orientation and framework introduction
  - `/activemode`: Active respondent surveying mode
  - `/push-marketing`: Push marketing outbound message evaluation
  - `/social-media`: Multi-channel social media feedback testing
  - `/top-level`: Executive synthesis and decision rule summary

---

## 2. Configuration Requirements

### A. Sub-Path Base Configuration (`vite.config.js`)
- **Setting**: `base: process.env.VITE_BASE || '/'` in `G:\Robert Johnson\Rule of Three (R3) concept\r3\vite.config.js` (standalone stays at `/`). The bundler builds with `npx vite build --base=/rule-of-three-app/`.
- **Reason**: R3 is served from the `/rule-of-three-app/` sub-path. The base rewrites `index.html` and CSS `url()` paths to `/rule-of-three-app/assets/...`.
- **Caveat**: hard-coded `"/assets/..."` strings in JSX are not rewritten by Vite. They still resolve through the Referer-based `/assets/:path*` rewrites in `next.config.ts`, so keep those rewrites.

### B. React Router DOM Routing Architecture (`src/main.jsx`)
- **Setting**: R3 uses `BrowserRouter` with `basename` set dynamically:
  ```js
  const ROUTER_BASENAME = import.meta.env.BASE_URL.replace(/\/+$/, "") || undefined;
  ```
- **Next.js Rewrite Requirement**: Because R3 uses HTML5 history routing (`BrowserRouter`) rather than hash routing, Next.js must rewrite all sub-paths under `/rule-of-three-app/` back to `/rule-of-three-app/index.html`:
  ```ts
  {
    source: "/rule-of-three-app/:path*",
    destination: "/rule-of-three-app/index.html",
  }
  ```

### C. Zero-Emoji Compliance
- Ensure all source code, variable names, comments, docstrings, and documentation contain zero emojis.

---

## 3. Build & Deployment Procedure

### Automated Bundling Command
From the BuyFacts root directory:
```bash
npm run embed-r3
```

This runs `scripts/bundle-r3.js`, which:
1. Resolves the source repository: `$R3_SOURCE_DIR`, then `G:\Robert Johnson\Rule of Three (R3) concept\r3`, then `G:\Robert Johnson\R3`.
2. Runs `npx vite build --base=/rule-of-three-app/` in that directory.
3. Verifies `dist/index.html` references `/rule-of-three-app/assets/`.
4. Deletes files in `public/rule-of-three-app/assets/` that are not in the new `dist/assets/` (always keeps `Arrow Up.svg`), then copies `dist/` into `G:\Robert Johnson\buyfacts\public\rule-of-three-app\`.
5. Verifies the preserved assets exist. The integration test then checks that every `/assets/*` and `/fonts/*` path in the bundle exists on disk.

Any image the app uses must live in the R3 repo's `public/assets/`, or the stale-file sweep deletes it from BuyFacts.

### Unified All-Tools Build
To build all four embedded tools in sequence:
```bash
npm run embed-tools
```
(Runs `embed-cubicon`, `embed-research-lib`, `embed-triad`, and `embed-r3`).

---

## 4. Verification Checklist

1. **Verify Asset Presence**:
   - `public/rule-of-three-app/index.html` exists and references `/rule-of-three-app/assets/`.
   - `public/rule-of-three-app/assets/` contains bundle JS, CSS, and SVG logos.

2. **Verify Next.js Rewrites**:
   - Direct requests to `/rule-of-three-app` or `/rule-of-three-app/activemode` resolve to `index.html`.
   - Aliases `/r3-app` and `/r3` resolve to `/rule-of-three-app/index.html` and `/rule-of-three`.

3. **Verify Component & Page**:
   - `components/r3/RuleOfThreeViewer.tsx` provides route tabs, reload, fullscreen, and iframe loading preloader.
   - `app/rule-of-three/page.tsx` renders Navbar, RuleOfThreeViewer, value pillars, CTA, and Footer.

4. **Verify Automated Tests**:
   ```bash
   npx tsx --test tests/rule-of-three-embed-integration.test.ts
   ```
