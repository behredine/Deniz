# Deniz v1.0.5 — Official Release Notes

Welcome to **Deniz v1.0.5** — featuring Previous-Page Active Recall Quizzes with witty remarks, the Capstone Project Studio for engineers and developers, and precision note-saving in the AI Tutor with zero text loss.

---

## 🚀 What's New in v1.0.5

### 🎯 Previous-Page Active Recall & Humorous Page Teasers
- **Confidence-Boosting Active Recall**: When lingering on a difficult page, Deniz now generates quick comprehension checks from the *preceding* pages the reader has already covered, reinforcing prerequisites and providing an immediate psychological win.
- **Dynamic Humorous Remarks**: Replaced generic static alerts with page-relevant, humorous AI teasers that playfully acknowledge deep focus and staring contests before inviting the learner to score quick confidence points.

### 🛠️ Engineer Mode & Capstone Project Studio
- **Curriculum-to-Project Synthesis**: Analyzes what the reader has read, questions asked, and quiz mastery to synthesize a comprehensive real-world capstone project that solidifies theoretical concepts through building.
- **Interactive Scoping Interview**: Deniz conducts an interactive scoping interview to align on the user's tech stack, experience level, and timeline before generating the project.
- **Publication-Grade Project Roadmap**: Produces system architecture diagrams, prioritized milestones, starter file trees, code patterns, and concrete acceptance tests.
- **Dedicated Project Navigation**: Accessible from the sidebar, command palette (`Projects`), Study view completion banners, and Settings.

### 📝 AI Tutor Direct Note-Saving & Long-Text Precision
- **Natural Language Note Saving**: Ask Deniz questions naturally and instruct it to save (*"explain Raft consensus and save it to my notebook"*, *"note this down"*, *"save to notebook"*) — Deniz automatically cleans conversational filler, extracts clean titles, and records the note directly to the local database.
- **Expanded Token & Character Budgets**: Increased text selection allowance to 32,000 characters and note token budget to 4,000 tokens, eliminating truncation on complex technical passages and multi-step code snippets.
- **Resilient JSON Parser & Auto-Recovery**: Automatic healing for truncated model outputs closes unclosed quotes and braces, guaranteeing that long technical notes and diagrams are never discarded.

---

## 📦 Downloads & Verification

| File | Type | Description |
| :--- | :--- | :--- |
| `Deniz_1.0.5_x64-setup.exe` | NSIS Setup Installer | One-click installer with automatic desktop shortcut and background updater |
| `Deniz-1.0.5-Setup.zip` | Compressed Installer | Zip archive of installer to prevent browser false-positives |
| `Deniz_1.0.5_x64-portable.exe` | Standalone Portable | Run Deniz directly without installation |
| `Deniz-1.0.5-Portable.zip` | Compressed Portable | Zip archive of standalone portable executable |
| `Deniz_1.0.5_x64_en-US.msi` | Windows MSI Package | Enterprise-ready Windows Installer package |
| `latest.json` | Tauri Updater Manifest | Manifest polled by in-app auto-updater |
| `Deniz_1.0.5_x64-setup.exe.sig` | Minisign Digital Signature | Cryptographic verification signature |
| `SHA256SUMS.txt` | Checksum Manifest | Official cryptographic SHA-256 hash list |

---

### 💡 Windows SmartScreen Notice
When launching the new installer for the first time:
1. Click **"More info"**
2. Click **"Run anyway"**
All updates are cryptographically signed and verify against Deniz's public minisign key.
