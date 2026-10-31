$baseDir = Split-Path -Parent $MyInvocation.MyCommand.Definition
$releaseDir = Join-Path $baseDir "release_v1.0.5"
if (!(Test-Path $releaseDir)) {
    New-Item -ItemType Directory -Path $releaseDir -Force | Out-Null
}

$setupSrc = Join-Path $baseDir "app\src-tauri\target\release\bundle\nsis\Deniz_1.0.5_x64-setup.exe"
$sigSrc = Join-Path $baseDir "app\src-tauri\target\release\bundle\nsis\Deniz_1.0.5_x64-setup.exe.sig"
$msiSrc = Join-Path $baseDir "app\src-tauri\target\release\bundle\msi\Deniz_1.0.5_x64_en-US.msi"
$portableSrc = Join-Path $baseDir "app\src-tauri\target\release\deniz.exe"

if (Test-Path $setupSrc) {
    Copy-Item $setupSrc -Destination "$releaseDir\Deniz_1.0.5_x64-setup.exe" -Force
}
if (Test-Path $sigSrc) {
    Copy-Item $sigSrc -Destination "$releaseDir\Deniz_1.0.5_x64-setup.exe.sig" -Force
}
if (Test-Path $msiSrc) {
    Copy-Item $msiSrc -Destination "$releaseDir\Deniz_1.0.5_x64_en-US.msi" -Force
}
if (Test-Path $portableSrc) {
    Copy-Item $portableSrc -Destination "$releaseDir\Deniz_1.0.5_x64-portable.exe" -Force
}

# Create Zips if binaries are present
if (Test-Path "$releaseDir\Deniz_1.0.5_x64-setup.exe") {
    Compress-Archive -Path "$releaseDir\Deniz_1.0.5_x64-setup.exe" -DestinationPath "$releaseDir\Deniz-1.0.5-Setup.zip" -Force
}
if (Test-Path "$releaseDir\Deniz_1.0.5_x64-portable.exe") {
    Compress-Archive -Path "$releaseDir\Deniz_1.0.5_x64-portable.exe" -DestinationPath "$releaseDir\Deniz-1.0.5-Portable.zip" -Force
}

$sigContent = ""
if (Test-Path "$releaseDir\Deniz_1.0.5_x64-setup.exe.sig") {
    $sigContent = (Get-Content "$releaseDir\Deniz_1.0.5_x64-setup.exe.sig" -Raw).Trim()
}

$jsonObj = [ordered]@{
    version = "1.0.5"
    notes = "Deniz v1.0.5: Previous-page active recall with humorous teasers, Engineer Mode / Capstone Project Studio, and AI Tutor precision note-saving with zero text loss."
    pub_date = (Get-Date).ToUniversalTime().ToString("yyyy-MM-ddTHH:mm:ssZ")
    platforms = [ordered]@{
        "windows-x86_64" = [ordered]@{
            signature = $sigContent
            url = "https://github.com/behredine/deniz-release/releases/download/v1.0.5/Deniz_1.0.5_x64-setup.exe"
        }
    }
}

$jsonText = $jsonObj | ConvertTo-Json -Depth 5
Set-Content -Path "$releaseDir\latest.json" -Value $jsonText -Encoding UTF8

# Generate SHA256SUMS.txt
$files = Get-ChildItem -Path $releaseDir -File | Where-Object { $_.Name -ne "SHA256SUMS.txt" }
$hashLines = foreach ($f in $files) {
    $h = (Get-FileHash -Path $f.FullName -Algorithm SHA256).Hash.ToLower()
    "$h *$($f.Name)"
}
Set-Content -Path "$releaseDir\SHA256SUMS.txt" -Value $hashLines -Encoding UTF8

Write-Host "Release v1.0.5 packaged successfully in $releaseDir"
Get-ChildItem -Path $releaseDir
