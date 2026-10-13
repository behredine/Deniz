$releaseDir = "c:\Users\Behrudin\Desktop\Deniz\release_v1.0.4"
if (!(Test-Path $releaseDir)) {
    New-Item -ItemType Directory -Path $releaseDir -Force | Out-Null
}

$setupSrc = "c:\Users\Behrudin\Desktop\Deniz\app\src-tauri\target\release\bundle\nsis\Deniz_1.0.4_x64-setup.exe"
$sigSrc = "c:\Users\Behrudin\Desktop\Deniz\app\src-tauri\target\release\bundle\nsis\Deniz_1.0.4_x64-setup.exe.sig"
$msiSrc = "c:\Users\Behrudin\Desktop\Deniz\app\src-tauri\target\release\bundle\msi\Deniz_1.0.4_x64_en-US.msi"
$portableSrc = "c:\Users\Behrudin\Desktop\Deniz\app\src-tauri\target\release\deniz.exe"

Copy-Item $setupSrc -Destination "$releaseDir\Deniz_1.0.4_x64-setup.exe" -Force
Copy-Item $sigSrc -Destination "$releaseDir\Deniz_1.0.4_x64-setup.exe.sig" -Force
Copy-Item $msiSrc -Destination "$releaseDir\Deniz_1.0.4_x64_en-US.msi" -Force
Copy-Item $portableSrc -Destination "$releaseDir\Deniz_1.0.4_x64-portable.exe" -Force

# Create Zips to help users bypass browser .exe download false-positives
Compress-Archive -Path "$releaseDir\Deniz_1.0.4_x64-setup.exe" -DestinationPath "$releaseDir\Deniz-1.0.4-Setup.zip" -Force
Compress-Archive -Path "$releaseDir\Deniz_1.0.4_x64-portable.exe" -DestinationPath "$releaseDir\Deniz-1.0.4-Portable.zip" -Force

$sigContent = (Get-Content $sigSrc -Raw).Trim()

$jsonObj = [ordered]@{
    version = "1.0.4"
    notes = "Deniz v1.0.4: Academic-grade study notebook typesetting with zero-orphan pagination, Refactoring UI visual hierarchy, differentiated cognitive pedagogical callouts, automated local document discovery, model selector in chat, and flicker-free PDF loading."
    pub_date = (Get-Date).ToUniversalTime().ToString("yyyy-MM-ddTHH:mm:ssZ")
    platforms = [ordered]@{
        "windows-x86_64" = [ordered]@{
            signature = $sigContent
            url = "https://github.com/behredine/Deniz/releases/download/v1.0.4/Deniz_1.0.4_x64-setup.exe"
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

Write-Host "Release v1.0.4 packaged successfully in $releaseDir"
Get-ChildItem -Path $releaseDir
