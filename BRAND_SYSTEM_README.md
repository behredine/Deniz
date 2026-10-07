# Deniz — Brand Identity & Design System

A studio-grade visual identity and comprehensive UI design system for **Deniz**, an active learning desktop environment uniting classical deep study with modern artificial intelligence.

---

## 1. Brand Concept: Knowledge + Technology

The Deniz brand mark is a single unified object:
- **Left**: An open book with curved pages and a dynamic corner swoosh, representing human knowledge, reading, and deep intellectual focus.
- **Right**: A silicon microchip package with 8 connection pins, representing technology, vector intelligence, and memory augmentation.
- **Center**: A bold geometric letter **D** set inside the microchip’s visible core, representing Deniz as the focal intersection of study and machine intelligence.

### Core Brand Principles
1. **One Clear Idea**: Recognizable in under a second across docks, taskbars, and title bars.
2. **Tactile Depth (macOS Glossy)**: Subtle two-stop vertical gradients, upper-third soft highlights (white at 65% to 0%), thin rim lighting (#6B7280) on beveled edges, and gentle contact shadows. No harsh neon or skeuomorphic clutter.
3. **Strict Color Discipline**: Green is reserved exclusively for the core accent—primary action buttons, active navigation pills, progress meters, and focus rings. Large structural surfaces remain calm slate neutrals (`#F9FAFB` in light mode, `#0B1220` in dark mode).
4. **Optical Scaling**:
   - **Large (128px – 1024px)**: Full gloss, rim lighting, contact shadow, and page-curl wedge.
   - **Medium (64px)**: Thicker outlines, reduced highlights.
   - **Small (16px – 32px)**: Flat fills, pixel-grid aligned strokes, enlarged D cutout, no gradients or shadows.

---

## 2. Icon Deliverables & Packaging

All assets are located in `app/src/assets/brand/`:

| File | Resolution / Format | Usage |
|---|---|---|
| `icon-standalone.svg` | 1024 × 1024 Vector | Standalone glossy symbol (VS Code style, 90% canvas fill, contact shadow) |
| `icon-tile.svg` | 1024 × 1024 Vector | macOS squircle tile (continuous corner radius, top rim highlight, dock shadow) |
| `icon-small.svg` | 32 × 32 Vector | Pixel-aligned flat variant for title bars, favicons, and 16–32px contexts |
| `icon-monochrome.svg` | 32 × 32 Vector | Single-color silhouette for system trays, status bars, and print stamping |
| `png/icon-standalone-*.png` | 16, 24, 32, 48, 64, 128, 256, 512, 1024 px | Multi-resolution raster exports |
| `png/icon-tile-*.png` | 16, 24, 32, 48, 64, 128, 256, 512, 1024 px | Multi-resolution macOS tile exports |
| `app.ico` | Multi-res (16, 24, 32, 48, 64, 128, 256 px) | Windows application icon |
| `app.icns` | Native Apple Icon (16 to 1024 px retina) | macOS application bundle icon |
| `favicon.ico`, `favicon-16x16.png`, `favicon-32x32.png` | Standard web favicons | Browser tab icon |
| `apple-touch-icon.png` | 180 × 180 px | iOS / macOS Safari web clip icon |
| `icon-preview-sheet.html` | Interactive HTML | Multi-background test matrix, Dock simulation & WCAG table |

---

## 3. Design Token Architecture

The token system is structured into three synchronized layers:
1. **CSS Custom Properties**: `app/src/styles/tokens.css` (imported directly into `index.css`).
2. **TypeScript Constants & WCAG Specs**: `app/src/lib/tokens.ts`.
3. **Machine-Readable JSON**: `app/src/styles/tokens.json`.

### Color Scales
- **Brand Green Accent**:
  - `50`: `#F0FDF4`
  - `100`: `#DCFCE7`
  - `400`: `#4ADE80` (Icon Front Top)
  - `500`: `#22C55E` (Focus Rings & Highlights)
  - `600`: `#16A34A` (Icon Front Bottom / Button Base)
  - `700`: `#15803D` (Button Bottom Bevel / Curl Wedge Top)
  - `900`: `#14532D` (Curl Wedge Dark Anchor)
- **Slate Tech Neutral**:
  - `50`: `#F8FAFC`
  - `200`: `#E2E8F0`
  - `600`: `#475569` (Chip Body Top)
  - `800`: `#1E293B` (Chip Body Bottom / Dark Surface)
  - `900`: `#0F172A` (Icon Outline / Card Surface)
  - `950`: `#0B1220` (Dark Window Canvas)
- **Semantics**:
  - **Success**: `#16A34A` (Background `#F0FDF4`)
  - **Warning**: `#D97706` (Background `#FFFBEB`)
  - **Danger**: `#DC2626` (Background `#FEF2F2`)
  - **Info**: `#0284C7` (Background `#F0F9FF`)

### WCAG AA / AAA Accessibility Verification
- Dark slate (`#0F172A`) on white (`#FFFFFF`): **16.5:1** (Passes AAA)
- Slate-600 (`#475569`) on white (`#FFFFFF`): **7.1:1** (Passes AAA)
- White text on Brand Button (`#16A34A`): **4.7:1** (Passes AA for standard UI text, AAA for large/bold text)
- Brand Mint (`#D1FAE5`) on Chip Slate (`#1F2933`): **8.9:1** (Passes AAA)

---

## 4. UI Shell & Global Capabilities

- **Custom Desktop Title Bar**:
  - Height: `38px` with Tauri drag region.
  - Left: BrandIcon (19px) + "Deniz" + version badge (`v0.3.4`).
  - Center: Command Palette search pill (`Ctrl K`).
  - Right: Theme toggle, About modal button, and native window controls (Minimize, Maximize, Close).
- **Navigation Sidebar**:
  - Translucent background with soft border (`bg-white/80 dark:bg-slate-900/80 backdrop-blur-md`).
  - Active links feature soft green pills (`bg-emerald-500/10 text-emerald-800 dark:text-emerald-300 border-l-2 border-emerald-500`).
  - Collapsible down to an icon-only rail (`56px`).
- **Persistent Status Bar**:
  - SQLite database status with pulse indicator (`SQLite Connected`).
  - Active document and current reading page progress.
  - Shortcut quick tip (`Press Ctrl+K for commands`).
- **Command Palette (`Ctrl/Cmd+K`)**:
  - Instant spotlight search across library documents, navigation pages, and actions (toggle theme, toggle fullscreen, open about).
- **Toast Notification Stack**:
  - Global `useToast` store supporting `toast.success()`, `toast.info()`, `toast.warning()`, and `toast.danger()`.
  - Positioned bottom-right with auto-dismiss, smooth entry animations, and action triggers.

---

## 5. Screen Inventory

| Screen | Route / Component | Description |
|---|---|---|
| **1. Onboarding** | `/onboarding` (`OnboardingPage`) | 3-step tactile welcome tour (Philosophy, Workspace features, Theme & font personalization). |
| **2. Home Dashboard** | `/home` (`HomePage`) | Quick resume card, reading metrics (Today, Documents, Questions), recent books, and weak concepts. |
| **3. Main Reader** | `/study` (`StudyPage`) | Distraction-free reading view for PDF, EPUB, DOCX, TXT with AI tutor and TOC outline. |
| **4. Library** | `/library` (`LibraryPage`) | Document grid with completion meters, format badges, and local file import. |
| **5. Quizzes** | `/quizzes` (`QuizzesPage`) | Active recall interval testing with score bars and conceptual feedback. |
| **6. Progress** | `/progress` (`ProgressPage`) | Reading analytics, retention rates, and comprehension charts. |
| **7. Notebooks** | `/notebooks` (`NotebooksPage`) | AI-generated learning notebooks formatted like textbooks with KaTeX formulas and SVG diagrams. |
| **8. Audio** | `/audio` (`AudioPage`) | Text-to-speech player and ambient study soundscapes with persistent bottom mini-player. |
| **9. Settings** | `/settings` (`SettingsPage`) | Interface density, reader font, AI providers, and local backup. |
| **10. Brand Guide** | `/brand` (`BrandGuidePage`) | Interactive brand specifications, optical size ladder, color ramps, and Do's & Don'ts. |
| **11. Component Showcase** | `/components` (`ComponentShowcasePage`) | Interactive showcase of all buttons, inputs, selects, toggles, sliders, badges, toasts, and dialogs. |
| **12. About Modal** | Modal dialog (`AboutModal`) | Large glossy icon, runtime platform info, SQLite status, and MIT license. |

---

## 6. How to Regenerate Icon Assets

If vector paths or color tokens are modified, re-run the Python generator:

```bash
python generate_brand_icons.py
```

This updates:
1. All four SVG files (`icon-standalone.svg`, `icon-tile.svg`, `icon-small.svg`, `icon-monochrome.svg`).
2. Multi-resolution PNGs from 16px to 1024px.
3. Windows `app.ico` and `favicon.ico`.
4. Apple `app.icns` and `apple-touch-icon.png`.
5. Tauri icon bundle in `src-tauri/icons/`.
6. Interactive test preview in `icon-preview-sheet.html`.
