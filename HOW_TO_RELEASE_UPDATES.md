# How Deniz Releases & Automatic Updates Work

Deniz is equipped with a seamless end-to-end release and automatic update pipeline connecting three components:
1. **The In-App Auto-Updater**: Built directly into the Deniz desktop app (`src/lib/updater.ts` using `@tauri-apps/plugin-updater`). On startup and whenever the user visits Settings, it automatically polls for new versions.
2. **The Release Repository (`deniz-release`)**: `https://github.com/behredine/deniz-release` — hosts the signed installer executables, zips, checksums, and `latest.json` updater manifest under GitHub Releases.
3. **The Launch & Download Website**: `https://deniz-launch-website.vercel.app` — provides the public landing page with download buttons pointing to the latest releases.

---

## 🔄 How the In-App Updater Works

In `tauri.conf.json`, Deniz configures the updater endpoints:
```json
"endpoints": [
  "https://deniz-launch-website.vercel.app/releases/latest.json",
  "https://github.com/behredine/deniz-release/releases/latest/download/latest.json",
  "https://github.com/behredine/Deniz/releases/latest/download/latest.json"
]
```

1. **Auto-Detection**: Within 5 seconds of launch (or when clicking "Check for Updates" in Settings), the app fetches `latest.json`.
2. **Comparison**: If the `version` in `latest.json` is greater than the running version, a toast appears:
   `"Deniz v1.0.5 Available — A new update is ready for download."`
3. **One-Click Installation**: The user clicks **"Download & Install Update"**. Deniz streams the update with a real-time progress bar, verifies the cryptographic signature against its public key, and automatically applies the update.

---

## 🚀 Releasing a New Version (e.g. v1.0.5)

### Step 1: Bump Version in Code
Ensure the version is bumped to `1.0.5` in:
- `app/package.json` (`"version": "1.0.5"`)
- `app/src-tauri/Cargo.toml` (`version = "1.0.5"`)
- `app/src-tauri/tauri.conf.json` (`"version": "1.0.5"`)

### Step 2: Build & Package
1. Build the production bundle:
   ```bash
   cd app
   npm run build
   ```
2. Package the release:
   ```powershell
   powershell -ExecutionPolicy Bypass -File package_v1.0.5.ps1
   ```
   This generates the `release_v1.0.5/` directory containing:
   - `latest.json` (updater manifest with version and download URL)
   - `RELEASE_NOTES_v1.0.5.md` (markdown release summary)
   - `SHA256SUMS.txt` (verification checksums)
   - Installers and compressed zips

### Step 3: Publish to GitHub Releases (`deniz-release`)
1. Go to your release repository: **`https://github.com/behredine/deniz-release/releases/new`**
2. Set **Tag version**: `v1.0.5`
3. Set **Release title**: `Deniz v1.0.5`
4. Copy the release notes from `release_v1.0.5/RELEASE_NOTES_v1.0.5.md` into the release description.
5. Drag and drop all assets from `release_v1.0.5/` into the binaries section:
   - `latest.json` *(Crucial: must be uploaded so the auto-updater detects it)*
   - `Deniz_1.0.5_x64-setup.exe`
   - `Deniz_1.0.5_x64-setup.exe.sig`
   - `Deniz-1.0.5-Setup.zip`
   - `Deniz_1.0.5_x64-portable.exe`
   - `Deniz-1.0.5-Portable.zip`
   - `Deniz_1.0.5_x64_en-US.msi`
   - `SHA256SUMS.txt`
6. Click **"Publish release"**.

---

## 🌐 Launch Website Update
The launch website at `https://deniz-launch-website.vercel.app` serves the latest release manifest at `/releases/latest.json` and links directly to GitHub Releases.

---

## 🔔 How Users Are Notified of New Updates (Even When App is Closed)

Deniz provides a multi-layer notification system to ensure users never miss an update, even if they have not opened the desktop app in days or weeks:

### 1. 🪟 Windows Background Scheduled Task (`DenizUpdateNotifier`)
- **Location**: `scripts/DenizUpdateNotifier.ps1` (installed to `%LOCALAPPDATA%\Deniz\notifier\`)
- **How it works**: Runs silently via Windows Task Scheduler every 4 hours (`schtasks.exe /query /tn DenizUpdateNotifier`) with `-WindowStyle Hidden` (zero window popup, zero RAM overhead when idle).
- **Behavior**:
  - Fetches `https://deniz-launch-website.vercel.app/releases/latest.json`.
  - Checks installed version against the latest release version.
  - If a new version is released (e.g. `1.0.6` > `1.0.5`), it triggers a native **Windows Action Center Toast Notification** with:
    - Title: `"🚀 Deniz Update v1.0.6 Available!"`
    - Description with latest release notes.
    - Clickable **"Update Now"** button (opens download hub or desktop updater).
  - Records `last_notified_version.txt` so users are not spammed repeatedly.
- **Installer**: `scripts/register_notifier.bat` registers the task automatically.

### 2. 🌐 Browser Web Push Notifications
- Visitors to `https://deniz-launch-website.vercel.app` can click **"Release Alerts"** or **"Notify Me of Updates"** in the Navbar / Hero / Download section.
- Uses the standard Web Notification API (`Notification.requestPermission()`) to send instant browser notifications on desktop and mobile.

### 3. ⭐ GitHub Release Watcher
- Users can subscribe directly to releases on `https://github.com/behredine/deniz-release/releases` by clicking **Watch -> Custom -> Releases**.
- GitHub sends an instant email and mobile notification the exact second a release is tagged.

### 4. 🔄 In-App Auto-Updater (`src/lib/updater.ts`)
- Whenever the user opens Deniz or navigates to Settings, the in-app updater polls the endpoints within 5 seconds and provides a 1-click in-app update experience.
