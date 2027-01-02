---
name: erlangshen-design-engineering-guardrails
description: >-
  Project-specific design, Three.js/GLSL, cinema imagery, i18n, and Windows build
  guardrails distilled from real fixes in the Erlang Shen repository. Read this skill
  before modifying branding/logos, landing page visuals, Three.js/WebGL shaders,
  cinema assets, or running local builds/scripts in d:\repos\erlangshen.
---

# Erlang Shen — Design & Engineering Guardrails

This skill records every visual, architectural, and operational bug encountered and fixed during development of `erlangshen` so future sessions do not repeat them.

---

## 1. Logo, Brand Identity & Three.js / GLSL Shaders

### Hard Rules
- **Artwork-first before touching logo code:** Never invent a new logo directly in `ErlangLogoMark.tsx` or `PrismLogo3D.tsx`. Generate multiple visual concept boards first (via `/design-atlas` `brandkit` + `design`) and wait for explicit user approval.
- **No silver/chrome 3D plastic extrusions:** Never build `ExtrudeGeometry` slabs with brushed silver/metallic materials or generic 3-stroke tridents — they read as cheap plastic or generic AI slop.
- **Strict monochrome palette cohesion:** The site is pure B&W cinema (`#000000` void black, `#EAE6DC` archival ivory, `#f2f2ee` warm paper). Do **not** introduce saturated gold/yellow (`#C49A45`) or neon accents onto the emblem — keep the mark `#EAE6DC` on dark backgrounds and `#000000` ink on light paper.
- **Desktop app artwork is the one exception:** the user approved a full-colour icon made only for the desktop app (the spear of Erlang Shen in flames, held by a dragon head, before the moon and clouds) in `apps/desktop/src-tauri/icons/`, and six pixel-art drawings of the spear (`apps/desktop/src/assets/marks/`) that the user can pick from to stand before the greeting. Do not replace them with the monochrome emblem, and do not use them on the website.
- **Approved Brand Intro logo treatment — Option 8C (Eclipse Light Blade) + Optical Blueprint Coordinate System (`PrismLogo3D.tsx`):**
  - **Zero concentric circles / watch dials:** Never wrap the emblem in concentric Euclidean circles or 12/72-tick circular dials (they read as dated AI slop). Only strictly localized open tangent arcs (~44°) hugging the crescent Bezier curves and iris are allowed.
  - **Authentic mathematical coordinate blueprint:** Build 3-tier CAD/optical geometry locked 1:1 to real Concept 3 SVG vertices (`y = ±1.00`, `x = ±0.69`, horns `±0.35, ±0.66`, inner notch `±0.23, ±0.13`, eye `±0.205, ±0.41`, iris `Ø 27`), complete with right/bottom Vernier coordinate scales, architectural `200.0 U × 138.0 U` dimensions, structural diamond chords, vertex `+` crosshairs, and 45° leader callouts with real coordinates (`P1 (0.35, 0.66)`, `IRIS Ø 27`, `BEZIER R69`, `EYE 41×82`, `AXIS · 26.5°`).
  - **Synchronized 8C Chiaroscuro illumination:** Compute bevel normals from a multi-radius blurred heightmap, slice a diagonal eclipse slit-beam (`26.5°`) through the Third Eye with a subtle Roger Deakins iris catchlight (`(0.092, 0.092)`), and drive all 3 line tiers + 2048px coordinate annotation texture from the exact same `uSlitShift` light field with smooth `radialFade`.
  - Align the page's horizontal crosshair (`top-1/2` in `apps/web/src/app/page.tsx`) dead-center with the emblem's axis, and keep pointer tilt restrained (`±0.085 rad` max, dead-level at rest).
- **Zero visual clutter on the emblem stage:**
  - Do **not** add 72-tick watch dials, concentric rings, large intersection bullet dots, diagonal zebra-stripe hatching (`sin((u+v)*260)`), cheesy center glow orbs, or fake mystical labels (`Φ 1.618`, `AXIS · I / II`). Only authentic geometric coordinates of the logo are permitted, with ultra-fine 35mm grain (`<= 0.035`).
- **Three.js API pitfall:** `THREE.ShapeGeometry` requires `THREE.Shape`, never `THREE.Path`. Always dispose textures, geometries, materials, and `WebGLRenderer` on unmount, and respect `prefers-reduced-motion`.

---

## 2. Cinema Imagery, Exposure & Hero Collage Layout

### Hard Rules
- **Zero duplicate films or images across the entire landing page:** Every slot across Hero Collage (7), 35mm Contact Strip (3), Capabilities (8), Workflow Steps (5), and Product Showcase (4) must reference a unique classic film still in `apps/web/public/cinema/` (27 distinct films, 0 duplicates).
- **Hero Centerpiece hierarchy (A + B):** Do NOT overlay a small clashing portrait box on top of Oppenheimer's left shoulder. Keep the 6 surrounding hero stills pure B&W and crown the central *Oppenheimer* frame (`mask.jpg`, `693×337`) with `focalCenterpiece` (muted 65mm theatrical color grade + subtle IMAX eye-line focus reticle).
- **Do not crush shadow detail on dark-key portraits:**
  - Never stack aggressive `contrast-[1.38] brightness-[0.88]` with heavy `rgba(0,0,0,0.82)` radial vignettes on dark portraits (this crushed one eye of *Oppenheimer* `mask.jpg` into pure black).
  - Keep `CinemaFrame.tsx` balanced (`contrast-[1.15] brightness-[1.02]`, edge vignette max `0.58`), and apply targeted shadow recovery (`!brightness-[1.22] !contrast-[1.06]`) on deeply shadowed close-ups.
- **Monochrome default + subtle color on hover:** All cinema frames render in B&W by default and reveal restrained color on hover (`group-hover:grayscale-[35%] group-hover:saturate-[0.85]`).
- **Curate tasteful 100% REAL film stills only:** NEVER use AI-generated images for movie stills on the site. Only use authentic HD frames cut from real classic/auteur films (e.g., FilmGrab), avoiding unsettling/horror frames and generic stock photography.

---

## 3. Vintage Transitions, Grain & Editorial Sections

- **No coarse stepped polka-dot halftone bands:** Never stack 30px dot bands between dark and light sections (looks like rough horizontal stripes). Use smooth archival film-dissolve gradients (`HalftoneTransition.tsx`) with fine paper grain.
- **Eliminate empty whitespace in light archival bands:** Keep the `#eae6dc` archival section tight and grounded with real editorial elements (registration bar + headline + 3-frame 35mm sprocket contact strip) rather than oversized blank margins.

---

## 4. Bilingual i18n Consistency (EN / VI)

- Route every visible label, heading, button, and description across `Navbar.tsx`, `Footer.tsx`, `page.tsx`, and all subpages through `useLang()` (`t(vi, en)`). Never leave mixed Vietnamese/English strings on the same screen.

---

## 5. Windows PowerShell Scripts, Next.js Builds & Testing

- **No hardcoded developer paths:** Always resolve repo root dynamically with `Split-Path -Parent $PSScriptRoot` in `scripts/start-backend.ps1` and `scripts/verify-e2e.ps1`. Explicitly pass `PORT` and `LICENSE_SERVICE_URL` when starting local microservices.
- **Clean Next.js rebuilds on Windows (prevents `EADDRINUSE` & `ENOENT pages-manifest.json`):**
  1. Never run two `next build` commands concurrently.
  2. Stop any existing process listening on port `3000` **before** deleting `apps\web\.next` and running `npm run build:web`:
     ```powershell
     Get-NetTCPConnection -LocalPort 3000 -State Listen -ErrorAction SilentlyContinue | ForEach-Object { Stop-Process -Id $_.OwningProcess -Force -ErrorAction SilentlyContinue }
     Remove-Item -Recurse -Force apps\web\.next -ErrorAction SilentlyContinue
     npm run build:web
     ```
  3. Restart `npm run start --workspace=@erlangshen/web -- -p 3000` only **after** the build exits with code `0`, then verify `http://127.0.0.1:3000/` returns HTTP `200`.
- **Python pytest prerequisite:** Ensure `httpx` is installed (`python -m pip install httpx`) before running `services/ai-gateway-service` tests.
- **Avoid `next/font/google` build-time loader crashes:** Load `Space Grotesk`, `Exo 2`, `Michroma`, and `Geist Mono` via `<link rel="stylesheet" href="https://fonts.googleapis.com/css2?..." />` in `apps/web/src/app/layout.tsx` and map `--font-*` tokens in `globals.css` (avoids Next 15's regex crash `Cannot read properties of null (reading '1')` when Google Fonts serves extensionless URLs).

---

## Pre-Delivery Checklist

Before claiming any UI or build task done in `erlangshen`:
1. Confirm `ErlangLogoMark`, `PrismLogo3D`, `Navbar`, `Footer`, `/brand`, and `icon.svg` are 100% monochrome (`#EAE6DC` / `#000000`) and mathematically aligned.
2. Confirm `0` duplicate image paths in `apps/web/src/app/page.tsx` and shadow detail is preserved on dark portraits.
3. Confirm `npm run build:web` succeeds cleanly (`27/27` routes, exit code `0`) and `http://127.0.0.1:3000/` responds `200`.
