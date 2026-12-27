param([string]$PublishRoot = "dist/windows")
$ErrorActionPreference = "Stop"
$root = (Resolve-Path -LiteralPath $PublishRoot).Path
$exe = Join-Path $root "OIRP.exe"
foreach ($file in @("OIRP.exe","web\index.html","web\app.js","tools\listening.json","third-party\WebView2\LICENSE.txt","third-party\WebView2\NOTICE.txt")) {
    if (!(Test-Path -LiteralPath (Join-Path $root $file) -PathType Leaf)) {
        throw "Required desktop asset missing: $file"
    }
}
$process = Start-Process -FilePath $exe -ArgumentList "--smoke-test" -WorkingDirectory $root -PassThru
if (!$process.WaitForExit(480000)) {
    $process.Kill()
    throw "Windows entry check timed out"
}
if ($process.ExitCode -ne 0) {
    $stages = @{
        1 = "initialization"; 2 = "unexpected application exit"; 3 = "WebView2 environment";
        4 = "English SAPI synthesis"; 5 = "local navigation"; 6 = "DPAPI, desktop bridge or browser audio check"
    }
    throw "OIRP smoke check failed with code $($process.ExitCode) at $($stages[$process.ExitCode])."
}
Write-Output "Verified the published Windows entry, local voices, four 450-second tracks, DPAPI binding, offline bridge, strict-mode gate and a saved writing practice attempt."
