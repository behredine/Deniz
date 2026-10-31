# Deniz Background Update Notifier for Windows
# Runs silently via Windows Task Scheduler to alert users of new updates even when Deniz is closed.

$ErrorActionPreference = 'SilentlyContinue'

$localAppData = [System.Environment]::GetFolderPath([System.Environment+SpecialFolder]::LocalApplicationData)
$denizDataDir = Join-Path $localAppData "Deniz"
if (!(Test-Path $denizDataDir)) {
    New-Item -ItemType Directory -Path $denizDataDir -Force | Out-Null
}

$versionFile = Join-Path $denizDataDir "installed_version.txt"
$lastNotifiedFile = Join-Path $denizDataDir "last_notified_version.txt"

$installedVersion = "1.0.5"
if (Test-Path $versionFile) {
    $v = (Get-Content $versionFile -Raw).Trim()
    if ($v) { $installedVersion = $v }
} else {
    Set-Content -Path $versionFile -Value $installedVersion -Force
}

$lastNotifiedVersion = "0.0.0"
if (Test-Path $lastNotifiedFile) {
    $v = (Get-Content $lastNotifiedFile -Raw).Trim()
    if ($v) { $lastNotifiedVersion = $v }
}

$manifestUrls = @(
    "https://deniz-launch-website.vercel.app/releases/latest.json",
    "https://github.com/behredine/deniz-release/releases/latest/download/latest.json"
)

$latestManifest = $null
foreach ($url in $manifestUrls) {
    try {
        $res = Invoke-RestMethod -Uri $url -Method Get -TimeoutSec 10 -Headers @{ "User-Agent" = "Deniz-Background-Notifier" }
        if ($res.version) {
            $latestManifest = $res
            break
        }
    } catch {}
}

if (!$latestManifest -or !$latestManifest.version) {
    exit 0
}

$remoteVerStr = [string]$latestManifest.version
try {
    $remoteVer = [version]$remoteVerStr
    $localVer = [version]$installedVersion
    $notifiedVer = [version]$lastNotifiedVersion
} catch {
    exit 0
}

if ($remoteVer -gt $localVer -and $remoteVer -gt $notifiedVer) {
    try {
        [Windows.UI.Notifications.ToastNotificationManager, Windows.UI.Notifications, ContentType = WindowsRuntime] | Out-Null
        [Windows.Data.Xml.Dom.XmlDocument, Windows.Data.Xml.Dom.XmlDocument, ContentType = WindowsRuntime] | Out-Null

        $notes = if ($latestManifest.notes) { $latestManifest.notes } else { "A new update is available with powerful learning features. Click to update now." }
        if ($notes.Length -gt 150) { $notes = $notes.Substring(0, 147) + "..." }

        $xmlString = @"
<toast activationType="protocol" launch="https://deniz-launch-website.vercel.app/#download">
    <visual>
        <binding template="ToastGeneric">
            <text>🚀 Deniz Update v$remoteVerStr Available!</text>
            <text>$notes</text>
        </binding>
    </visual>
    <actions>
        <action content="Update Now" arguments="https://deniz-launch-website.vercel.app/#download" activationType="protocol"/>
        <action content="Dismiss" arguments="dismiss" activationType="system"/>
    </actions>
</toast>
"@

        $xmlDoc = [Windows.Data.Xml.Dom.XmlDocument]::new()
        $xmlDoc.LoadXml($xmlString)
        $toast = [Windows.UI.Notifications.ToastNotification]::new($xmlDoc)
        $notifier = [Windows.UI.Notifications.ToastNotificationManager]::CreateToastNotifier('Deniz')
        $notifier.Show($toast)

        Set-Content -Path $lastNotifiedFile -Value $remoteVerStr -Force
    } catch {}
}
