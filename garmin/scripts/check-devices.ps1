# Compile each manifest target in release mode without modifying the manifest.
# Requires Garmin SDK Manager's selected SDK, downloaded devices and Java.
param(
    [string]$DeveloperKey = "$env:USERPROFILE\Code\Garmin\developer_key",
    [string]$SdkPath,
    [string[]]$Device
)
$ErrorActionPreference = 'Stop'
$root = Split-Path -Parent $PSScriptRoot
$ciq = Join-Path $env:APPDATA 'Garmin\ConnectIQ'
if (-not $SdkPath) {
    $cfg = Join-Path $ciq 'current-sdk.cfg'
    if (-not (Test-Path -LiteralPath $cfg)) { throw "No selected SDK. Open Garmin SDK Manager or pass -SdkPath." }
    $SdkPath = (Get-Content -LiteralPath $cfg -Raw).Trim().Trim('"')
}
$compiler = Join-Path $SdkPath 'bin\monkeyc.bat'
if (-not (Test-Path -LiteralPath $compiler)) { throw "Compiler not found: $compiler. Pass the SDK root via -SdkPath." }
if (-not (Test-Path -LiteralPath $DeveloperKey -PathType Leaf)) { throw "Developer key not found. Pass -DeveloperKey with your existing signing key path." }
$DeveloperKey = (Resolve-Path -LiteralPath $DeveloperKey).Path
# Java is required by the compiler. Respect the user's existing JAVA_HOME.
if ($env:JAVA_HOME -and (Test-Path (Join-Path $env:JAVA_HOME 'bin\java.exe'))) {
    $env:Path = (Join-Path $env:JAVA_HOME 'bin') + ';' + $env:Path
}
if (-not (Get-Command java.exe -ErrorAction SilentlyContinue)) {
    throw "Java not found. Set JAVA_HOME to your JDK root and rerun."
}
[xml]$manifest = Get-Content -LiteralPath (Join-Path $root 'manifest.xml') -Raw
$targets = @($manifest.SelectNodes("//*[local-name()='products']/*[local-name()='product']") | ForEach-Object { $_.GetAttribute('id') })
if ($Device) {
    foreach ($id in $Device) {
        if ($targets -notcontains $id) { throw "Not in manifest: $id" }
    }
    $targets = @($targets | Where-Object { $Device -contains $_ })
}
if ($targets.Count -eq 0) { throw "No device targets found." }
$out = Join-Path $root 'build\compatibility'
New-Item -ItemType Directory -Force -Path $out | Out-Null
$results = @()
Push-Location $root
try {
    foreach ($id in $targets) {
        Write-Host "`n=== $id ==="
        $status = 'MISSING DEVICE'
        $log = Join-Path $out "$id.log"
        $prg = Join-Path $out "$id.prg"
        if (Test-Path -LiteralPath $prg) { Remove-Item -LiteralPath $prg -Force }
        if (Test-Path -LiteralPath (Join-Path $ciq "Devices\$id\compiler.json")) {
            # Native stderr can be wrapped as a PowerShell error in Windows PS.
            $old = $ErrorActionPreference
            try {
                $ErrorActionPreference = 'Continue'
                & $compiler -f monkey.jungle -d $id -r -y $DeveloperKey -o $prg 2>&1 | Tee-Object -FilePath $log
                $exit = $LASTEXITCODE
            } finally { $ErrorActionPreference = $old }
            $status = if ($exit -eq 0 -and (Test-Path -LiteralPath $prg)) { 'PASS' } else { 'FAIL' }
        } else {
            'Download this device in Garmin SDK Manager.' | Set-Content -LiteralPath $log
        }
        $results += [pscustomobject]@{ Device = $id; Status = $status }
    }
} finally { Pop-Location }
$results | Export-Csv -NoTypeInformation -Path (Join-Path $out 'results.csv')
$results | Format-Table -AutoSize
Write-Host "Results and logs: $out"
if (@($results | Where-Object Status -ne 'PASS').Count -gt 0) { exit 1 }
