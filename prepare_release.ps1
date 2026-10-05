$releaseDir = "c:\Users\Behrudin\Desktop\Deniz\release_v1.0.0"
$setupSrc = "c:\Users\Behrudin\Desktop\Deniz\app\src-tauri\target\release\bundle\nsis\Deniz_1.0.0_x64-setup.exe"
$sigSrc = "c:\Users\Behrudin\Desktop\Deniz\app\src-tauri\target\release\bundle\nsis\Deniz_1.0.0_x64-setup.exe.sig"
$msiSrc = "c:\Users\Behrudin\Desktop\Deniz\app\src-tauri\target\release\bundle\msi\Deniz_1.0.0_x64_en-US.msi"
$portableSrc = "c:\Users\Behrudin\Desktop\Deniz\app\src-tauri\target\release\deniz.exe"

Copy-Item $setupSrc -Destination "$releaseDir\Deniz_1.0.0_x64-setup.exe" -Force
Copy-Item $sigSrc -Destination "$releaseDir\Deniz_1.0.0_x64-setup.exe.sig" -Force
Copy-Item $msiSrc -Destination "$releaseDir\Deniz_1.0.0_x64_en-US.msi" -Force
Copy-Item $portableSrc -Destination "$releaseDir\Deniz_1.0.0_x64-portable.exe" -Force

$sigContent = (Get-Content $sigSrc -Raw).Trim()

$jsonObj = [ordered]@{
    version = "1.0.0"
    notes = "Deniz v1.0.0 Official Launch Release with built-in auto-updater."
    pub_date = (Get-Date).ToUniversalTime().ToString("yyyy-MM-ddTHH:mm:ssZ")
    platforms = [ordered]@{
        "windows-x86_64" = [ordered]@{
            signature = $sigContent
            url = "https://github.com/deniz-app/deniz/releases/download/v1.0.0/Deniz_1.0.0_x64-setup.exe"
        }
    }
}

$jsonText = $jsonObj | ConvertTo-Json -Depth 5
Set-Content -Path "$releaseDir\latest.json" -Value $jsonText -Encoding UTF8
