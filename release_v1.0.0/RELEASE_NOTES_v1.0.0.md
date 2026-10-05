# Deniz v1.0.0 — Official Launch Release Notes

Welcome to the official launch release of **Deniz v1.0.0** — an active learning desktop workspace engineered for deep reading, spaced retention, and AI-assisted synthesis.

---

## 🚀 What's New in v1.0.0

### 🔄 Built-In Automatic Updates
- **Cryptographically Signed In-App Updates**: Deniz now features seamless automatic update detection powered by `tauri-plugin-updater`.
- **Silent Background Checks**: Checks for new official releases quietly on startup and alerts you with a notification when a new version is ready.
- **On-Demand Updates**: Access **"Check for Updates"** at any time in both the **About** modal and **Settings → Application Updates**.
- **One-Click Download & Restart**: Downloads verified binaries and restarts directly into the latest version without needing to visit the web browser.

### 📖 Active Learning & Reader Suite
- **Distraction-Free Deep Study**: Clean reading canvas with customizable typography, margins, reading progress, and dual reading modes.
- **Multiformat Support**: Read PDF, EPUB, DOCX, and TXT documents locally.
- **Unified Knowledge Database**: All highlights, notes, and study sessions are stored in an embedded SQLite database (`deniz_library.db`) on your computer.

### 🤖 Intelligent AI Tutor & Resilient Model Switching
- **Multi-Provider BYOK & Local AI**: Connect seamlessly to Google Gemini, OpenAI, Anthropic Claude, or 100% offline via Ollama (`http://localhost:11434`).
- **Zero-Stall Fallback Chain**: Automatic fallback routing when provider quota or rate limits are reached, ensuring your study flow is never interrupted.
- **Study Notebook Generation**: Generate structured chapters and review textbooks with mathematical typesetting and emerald cover page designs.

### 📐 LaTeX & Scientific Equation Engine
- Complete KaTeX formatting supporting inline formulas, display math, spaced operators, matrix notation, and Unicode symbols.

### 📊 High-Fidelity Study Slides & PDF Export
- **Pixel-Perfect 2-Column Synthesis Deck**: Symmetrical slide architecture ensuring concepts, definitions, and theorems balance smoothly on the left while vector system diagrams, math cards, and worked examples render cleanly on the right with zero overflow or clipping.

### 🛡️ Privacy & Licensing
- **Free for Personal Use & Academic Study**: Full core active learning features without monthly subscriptions or paywalls.
- **Local-First Privacy**: Your documents and notes never leave your computer unless you explicitly prompt an external AI provider with selected text.

---

## 📦 Downloads & Verification

| File | Type | Size | SHA-256 Checksum |
| :--- | :--- | :--- | :--- |
| `Deniz_1.0.0_x64-setup.exe` | NSIS Setup Installer | 7.6 MB | `eb31c7266636cb750ecc9a01869aaa9eb06be9102c2922f6b81d3dcaa58f552c` |
| `Deniz_1.0.0_x64-portable.exe` | Standalone Portable | 24.0 MB | `8ec4561f51e6789d197ff84765e70295c34d93d9a31c993fb985fc37b49ae312` |
| `Deniz_1.0.0_x64_en-US.msi` | Windows MSI Package | 11.1 MB | `be0ff48cae7a586f0b94d76d4a2b7b9f91a3e989d52be47edfe45f3517a26644` |
| `latest.json` | Tauri Updater Manifest | 912 B | `bba5915e03a99007d9ea492219cdd469bea8a729fef8ae429b8073d495541673` |
| `Deniz_1.0.0_x64-setup.exe.sig` | Minisign Digital Signature | 416 B | `9b0b41d707945c10d77c2c5c0d3804cca3816cc93018390ed715e328e0114740` |

### 💡 Windows SmartScreen Notice
As an independent desktop release, Windows SmartScreen may show *"Windows protected your PC"* when launching the installer for the first time:
1. Click **"More info"**
2. Click **"Run anyway"**
Deniz runs locally on your computer and requires no administrative privileges.
