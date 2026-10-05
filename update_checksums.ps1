$releaseDir = "c:\Users\Behrudin\Desktop\Deniz\release_v1.0.0"
$files = Get-ChildItem -Path $releaseDir -File | Where-Object { $_.Name -ne "SHA256SUMS.txt" }

$lines = foreach ($f in $files) {
    $h = (Get-FileHash -Path $f.FullName -Algorithm SHA256).Hash.ToLower()
    "$h *$($f.Name)"
}

Set-Content -Path "$releaseDir\SHA256SUMS.txt" -Value $lines -Encoding UTF8
Get-Content -Path "$releaseDir\SHA256SUMS.txt"
