import os
import shutil
import subprocess
import time
import ctypes

# 1. Kill any running deniz processes
print("Stopping any running deniz processes...")
try:
    subprocess.run(["taskkill", "/F", "/IM", "deniz.exe"], capture_output=True)
except Exception as e:
    print("taskkill:", e)
time.sleep(1)

# 2. Paths
release_exe = os.path.abspath(r"app\src-tauri\target\release\deniz.exe")
install_dir = os.path.expandvars(r"%LOCALAPPDATA%\Deniz")
brand_ico = os.path.abspath(r"app\src-tauri\icons\icon.ico")

print("Checking paths:")
print("  release_exe:", release_exe, os.path.exists(release_exe))
print("  install_dir:", install_dir, os.path.exists(install_dir))
print("  brand_ico:  ", brand_ico, os.path.exists(brand_ico))

# 3. Copy files to install_dir
if os.path.exists(install_dir) and os.path.exists(release_exe):
    dest_exe = os.path.join(install_dir, "deniz.exe")
    shutil.copy2(release_exe, dest_exe)
    print(f"Copied fresh binary to {dest_exe} ({os.path.getsize(dest_exe)} bytes)")

    for ico_name in ["deniz_brand.ico", "icon.ico", "app.ico"]:
        dest_ico = os.path.join(install_dir, ico_name)
        shutil.copy2(brand_ico, dest_ico)
        print(f"Copied brand icon to {dest_ico}")

# 4. Update Desktop and Start Menu Shortcuts via PowerShell script file
shortcut_script = f"""
$wscript = New-Object -ComObject WScript.Shell

$destIco = "{os.path.join(install_dir, 'deniz_brand.ico').replace('\\', '\\\\')}"
$targetExe = "{os.path.join(install_dir, 'deniz.exe').replace('\\', '\\\\')}"
$workDir = "{install_dir.replace('\\', '\\\\')}"

$desktopLnk = [System.IO.Path]::Combine([Environment]::GetFolderPath('Desktop'), 'Deniz.lnk')
$sc = $wscript.CreateShortcut($desktopLnk)
$sc.TargetPath = $targetExe
$sc.WorkingDirectory = $workDir
$sc.IconLocation = "$destIco,0"
$sc.Save()
Write-Host "Updated Desktop shortcut: $desktopLnk icon to $destIco,0"

$startDir = [Environment]::GetFolderPath('Programs')
$startLnk = [System.IO.Path]::Combine($startDir, 'Deniz.lnk')
if (Test-Path (Split-Path $startLnk)) {{
    $sc2 = $wscript.CreateShortcut($startLnk)
    $sc2.TargetPath = $targetExe
    $sc2.WorkingDirectory = $workDir
    $sc2.IconLocation = "$destIco,0"
    $sc2.Save()
    Write-Host "Updated Start Menu shortcut: $startLnk icon to $destIco,0"
}}
"""
with open("update_shortcuts.ps1", "w", encoding="utf-8") as f:
    f.write(shortcut_script)

subprocess.run(["powershell", "-ExecutionPolicy", "Bypass", "-File", "update_shortcuts.ps1"], check=True)
if os.path.exists("update_shortcuts.ps1"):
    os.remove("update_shortcuts.ps1")

# 5. Flush Windows icon cache and broadcast shell change
print("Refreshing Windows Shell Icon Cache...")
try:
    subprocess.run(["ie4uinit.exe", "-ClearIconCache"], capture_output=True)
    subprocess.run(["ie4uinit.exe", "-show"], capture_output=True)
    # SHChangeNotify(SHCNE_ASSOCCHANGED = 0x08000000, SHCNF_FLUSH = 0x1000, 0, 0)
    ctypes.windll.shell32.SHChangeNotify(0x08000000, 0x1000, None, None)
    print("SHChangeNotify triggered.")
except Exception as ex:
    print("Shell notify error:", ex)

# 6. Launch installed deniz.exe
print("Launching installed application...")
installed_exe = os.path.join(install_dir, "deniz.exe")
subprocess.Popen([installed_exe])
time.sleep(2)

print("Deployment and refresh complete!")
