param(
    [string]$PublishRoot = "dist/windows",
    [ValidateSet('Normal','Hidden','Minimized')]
    [string]$WindowStyle = 'Normal'
)
$ErrorActionPreference = "Stop"
$root = (Resolve-Path -LiteralPath $PublishRoot).Path
$exe = Join-Path $root "OIRP.exe"
$previews = $env:OIRP_WINDOWS_PREVIEWS -ceq '1'
if ($previews) {
    if ($env:GITHUB_ACTIONS -cne 'true' -or $env:RUNNER_OS -cne 'Windows' -or !$env:GITHUB_WORKSPACE) {
        throw "Windows previews require the isolated GitHub Actions workflow."
    }
    $dist = Join-Path $env:GITHUB_WORKSPACE "dist"
    $folder = Join-Path $dist "verification"
    if ($root -ine (Join-Path $dist "windows")) { throw "Unexpected Windows preview build location." }
    foreach ($path in @($env:GITHUB_WORKSPACE, $dist, $root, $folder)) {
        if ((Test-Path -LiteralPath $path) -and ((Get-Item -LiteralPath $path -Force).Attributes -band [System.IO.FileAttributes]::ReparsePoint)) {
            throw "The preview location must not be a link."
        }
    }
    foreach ($file in @("windows-map.png","windows-reading.png","windows-writing.png","windows-layout.json")) {
        if (Test-Path -LiteralPath (Join-Path $folder $file)) { throw "Refusing to replace $file." }
    }
}
foreach ($file in @("OIRP.exe","web\index.html","web\app.js","tools\listening.json","third-party\WebView2\LICENSE.txt","third-party\WebView2\NOTICE.txt")) {
    if (!(Test-Path -LiteralPath (Join-Path $root $file) -PathType Leaf)) {
        throw "Required desktop asset missing: $file"
    }
}
$start = [System.Diagnostics.ProcessStartInfo]::new()
$start.FileName = $exe
$start.WorkingDirectory = $root
$start.Arguments = "--smoke-test"
$start.WindowStyle = $WindowStyle
$start.UseShellExecute = $false
$start.RedirectStandardOutput = $true
$process = [System.Diagnostics.Process]::Start($start)
$output = $process.StandardOutput.ReadToEndAsync()
if (!$process.WaitForExit(480000)) {
    $process.Kill()
    throw "Windows entry check timed out"
}
if ($output.Wait(2000)) {
    foreach ($line in ($output.Result -split '\r?\n')) {
        if ($line -cmatch '^OIRP (layout|stage) [a-zA-Z0-9 ,\[\]-]+$') { Write-Output $line }
    }
}
if ($process.ExitCode -ne 0) {
    $stages = @{
        1 = "initialization"; 2 = "unexpected application exit"; 3 = "WebView2 environment";
        4 = "English SAPI synthesis"; 5 = "local navigation"; 6 = "DPAPI, desktop bridge or WebView2 exam flow"
        7 = "browser exit or temporary profile cleanup"
    }
    throw "OIRP smoke check failed with code $($process.ExitCode) at $($stages[$process.ExitCode])."
}
Write-Output "Verified the published Windows entry, local voices, four 450-second tracks, DPAPI binding, offline bridge, strict-mode gate and a saved writing practice attempt."
Write-Output "Verified the strict WebView2 test with a simulated headphone prompt, muted playback of all four WAV files, map navigation, flags, display options, answer focus and motion, split reading, both essays and automatic submission using accelerated deadlines."
if ($previews) {
    $layout = Get-Content -LiteralPath (Join-Path $folder "windows-layout.json") -Raw | ConvertFrom-Json -AsHashtable
    foreach ($view in @("map","reading","writing")) {
        $image = Get-Item -LiteralPath (Join-Path $folder "windows-$view.png")
        if ($image.Length -lt 4096 -or $layout[$view].imagePixels.Count -ne 2 -or $layout[$view].viewportCss.Count -ne 2) {
            throw "Missing Windows preview or dimensions for $view."
        }
    }
    Write-Output "Verified three WebView2 PNG previews and numeric measurements in dist/verification."
}
