# How to Push Automatic Updates to Deniz Users in the Future

Now that **Deniz v1.0.0** is equipped with the cryptographic auto-updater engine, releasing an update (e.g. `v1.0.1`) takes just 3 simple steps:

---

## 1. Bump Version in Code
When you make new features or fixes, bump the version in:
- `app/package.json` (e.g., `"version": "1.0.1"`)
- `app/src-tauri/Cargo.toml` (e.g., `version = "1.0.1"`)
- `app/src-tauri/tauri.conf.json` (e.g., `"version": "1.0.1"`)
- `app/src/App.tsx` (e.g., `const currentVersion = '1.0.1'`)

---

## 2. Compile & Sign the Release
Run the build script from `app/`:
```powershell
powershell -ExecutionPolicy Bypass -File build_signed.ps1
```
And generate the digital signature for the new installer:
```powershell
npx tauri signer sign -f "C:\Users\Behrudin\Desktop\Deniz\updater_keys\deniz_key" -p "deniz2026" "C:\Users\Behrudin\Desktop\Deniz\app\src-tauri\target\release\bundle\nsis\Deniz_1.0.1_x64-setup.exe"
```

---

## 3. Upload to GitHub Releases
On your GitHub repository (`deniz-app/deniz`), create release tag `v1.0.1`:
1. Upload `Deniz_1.0.1_x64-setup.exe`
2. Upload `Deniz_1.0.1_x64-setup.exe.sig`
3. Upload `latest.json` (with version `"1.0.1"`, the new `.sig` string, and download URL)

---

## 🚀 That's it!
All existing users running Deniz will automatically detect the new release within 5 seconds of opening the app, or whenever they click **"Check for Updates"** in Settings or About, and Deniz will update itself with one click!
