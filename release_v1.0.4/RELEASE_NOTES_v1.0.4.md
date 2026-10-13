# Deniz v1.0.4 — Official Release Notes

Welcome to **Deniz v1.0.4** — introducing academic-grade study notebook typesetting, instant local document discovery, model selector in chat, and a seamless flicker-free PDF reader.

---

## 🚀 What's New in v1.0.4

### 📚 Academic-Grade Study Notebook Typesetting
- **Zero-Orphan Multi-Page Pagination**: Elimination of browser slicing artifacts and stranded single lines. Takeaway banners, topic sections, and recall sets stay unified.
- **Differentiated Cognitive Pedagogical Callouts**: Visual weights tailored to cognitive purpose:
  - *Conceptual Intuition & Mental Models*: Warm ivory background (`#FDFBF7`) with amber border (`#D97706`).
  - *Pitfalls & Misconceptions*: Soft alert tint (`#FEF2F2`) with crisp crimson border (`#EF4444`).
  - *Active Recall & Self-Assessment*: Neutral container (`#F8FAFC`) with interactive checkbox styling.
  - *High-Yield Takeaways*: Bold dark contrast anchor card (`#0F172A`).
- **Typography & Baseline Hierarchy**: Standardized 1.45–1.5 line height, micro-padded badges, and dark modern monospaced code blocks.
- **Centered Emerald Cover Tags**: Fixed cover metadata box typography so text stays vertically and horizontally centered with balanced geometry.
- **Smart Active Book Selection**: Notebooks generator defaults automatically to the book currently open in the reader.

### 🔍 Instant Local Document Discovery
- **Automatic PDF Detection**: Detects all documents located on your computer, making them immediately searchable in Deniz without needing to upload one by one.
- **Lightweight Deferred Extraction**: Scans filenames and metadata instantly without freezing; heavy RAG vectorization and deep text extraction take place seamlessly on demand when you select the book.
- **Manual Upload Preserved**: The manual "Add Document" button remains accessible as a reliable fallback.

### 📖 Flicker-Free PDF Reader
- **Eliminated Reader Text Flash**: When opening a book for the first time or clicking "Continue Reading", Deniz immediately displays the native PDF canvas rather than flashing preliminary extracted plain text.

### 💬 Modern Chat Assistant & Model Selector
- **Interactive Model Selector**: Switch AI models directly from the chat box without navigating away to Settings.
- **Broad Model & Provider Support**: Toggle between Google Gemini, Groq (Llama 3.3 70B, etc.), Cerebras, DeepSeek, OpenRouter, and local Ollama.
- **Action Toolbar**: Standardized action buttons beneath AI responses including one-click markdown copy, audio voice playback, and retry.

---

## 📦 Downloads & Verification

| File | Type | Size | SHA-256 Checksum |
| :--- | :--- | :--- | :--- |
| `Deniz_1.0.4_x64-setup.exe` | NSIS Setup Installer | 7.6 MB | `99d836170e3c29c43ed92daf933c51d8edad64c964cfa6175d0f5dc43047fb5f` |
| `Deniz-1.0.4-Setup.zip` | Compressed Installer | 7.6 MB | `8d8fd40d55a641d633ebba7641d821a69d9a6be06cdbfd1699edd2f6e1ab6e54` |
| `Deniz_1.0.4_x64-portable.exe` | Standalone Portable | 24.0 MB | `dfb2de807dc1b5bebe12752811c3dd78eb6b115eee7b46b68374d71b2e9d284d` |
| `Deniz-1.0.4-Portable.zip` | Compressed Portable | 9.6 MB | `e93b3b8229b5afeb039d6a11d9ede6268628a52d80e7cba9e02bfac22f193e78` |
| `Deniz_1.0.4_x64_en-US.msi` | Windows MSI Package | 11.1 MB | `fa9dfb12770f2aa5ff8cfe05fb60a8b619b11833102e07f8668b80f75d8694e4` |
| `latest.json` | Tauri Updater Manifest | 688 B | `ed0be1545d34e64fd6af456a94ce5b2145c20309f35df4f5d4694b412ac54176` |
| `Deniz_1.0.4_x64-setup.exe.sig` | Minisign Digital Signature | 416 B | `a4cb9052433f24c3738513298c53bef877752b3422c54cb3e4ff329fc2418e95` |

---

### 💡 Windows SmartScreen Notice
When launching the new installer for the first time:
1. Click **"More info"**
2. Click **"Run anyway"**
All updates are cryptographically signed and verify against Deniz's public minisign key.
