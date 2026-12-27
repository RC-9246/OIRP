#requires -Version 7.2
# Optional, unaccelerated Windows LRW run. Test committed HEAD, never a user's profile.
[CmdletBinding()]
param([switch]$BuildOnly)
$ErrorActionPreference='Stop'
if (!$IsWindows) { throw 'Run on a Windows x64 desktop with WebView2 and English SAPI voices.' }
$repo=(Resolve-Path -LiteralPath (Join-Path $PSScriptRoot '..')).Path
$commit=git -C $repo rev-parse --verify 'HEAD^{commit}'
if ($LASTEXITCODE -or $commit -cnotmatch '^[0-9a-f]{40}$') { throw 'Expected a local OIRP Git checkout.' }
$parent=[IO.Path]::TrimEndingDirectorySeparator((Resolve-Path -LiteralPath ([IO.Path]::GetTempPath())).Path)
$name='OIRP-wall-'+[guid]::NewGuid().ToString('N')
$root=(New-Item -ItemType Directory -Path (Join-Path $parent $name)).FullName
$old=@{}
$envs=@{TEMP=$root;TMP=$root;DOTNET_CLI_HOME=$root;DOTNET_CLI_TELEMETRY_OPTOUT='1';DOTNET_GENERATE_ASPNET_CERTIFICATE='false';DOTNET_ADD_GLOBAL_TOOLS_TO_PATH='false'}
Push-Location -LiteralPath $root
try {
    foreach($k in $envs.Keys){
        $old[$k]=[Environment]::GetEnvironmentVariable($k,'Process')
        [Environment]::SetEnvironmentVariable($k,$envs[$k],'Process')
    }
    Write-Output "Testing committed OIRP $commit"
    git -C $repo archive --format=tar ("--output="+(Join-Path $root 'test.tar')) $commit windows web tools tests licenses LICENSE NOTICE.md
    if($LASTEXITCODE){throw 'Could not export source.'}
    tar.exe -xf test.tar
    if($LASTEXITCODE){throw 'Could not stage the test host.'}
    Copy-Item -LiteralPath tests\WindowsRealtime.cs -Destination windows\WindowsSmoke.cs -Force
    # A persistent compiler can retain analyzer DLLs under this temporary directory.
    dotnet.exe publish windows\OIRP.csproj --disable-build-servers -p:UseSharedCompilation=false -c Release -r win-x64 --self-contained true -p:RestoreLockedMode=true -o app *> build.log
    if($LASTEXITCODE){
        $codes=@(Select-String -Path build.log -Pattern '\b(?:NETSDK|NU|CS|MSB)\d{4}\b' -AllMatches |
            ForEach-Object { $_.Matches.Value } | Sort-Object -Unique)
        throw ("Could not publish the isolated Windows test host. "+($codes -join ' '))
    }
    Copy-Item -LiteralPath tests\realtime-evidence.cjs,tests\realtime-mac.js -Destination app
    if($BuildOnly){Write-Output 'Built only. No timing or playback result.';return}

    $app=Join-Path $root 'app'
    $log=Join-Path $root 'timing.log'
    $argsForRun=@{
        FilePath=(Join-Path $app 'OIRP.exe'); ArgumentList='--smoke-test'; WorkingDirectory=$app
        WindowStyle='Hidden'; PassThru=$true; RedirectStandardOutput=$log
        RedirectStandardError=(Join-Path $root 'stderr.log')
    }
    $watch=[Diagnostics.Stopwatch]::StartNew()
    $hostProcess=Start-Process @argsForRun
    try {
        $shown=0
        while(!$hostProcess.WaitForExit(5000)){
            if($watch.Elapsed.TotalMinutes -gt 165){throw 'Timed out waiting for the test host.'}
            $phases=@(Get-Content -LiteralPath $log | Where-Object {$_ -cmatch '^PHASE [a-z0-9-]+ \d+ ms hidden=(True|False) focused=(True|False)$'})
            if($phases.Count -gt $shown){$phases | Select-Object -Skip $shown; $shown=$phases.Count}
        }
        $hostProcess.WaitForExit()
        $code=$hostProcess.ExitCode
    } finally {
        if(!$hostProcess.HasExited){$hostProcess.Kill();$hostProcess.WaitForExit()}
        $hostProcess.Dispose()
    }
    Get-Content -LiteralPath $log | Where-Object {$_ -cmatch '^FAILED [A-Za-z ]+$'}
    $reports=@(Get-Content -LiteralPath $log | Where-Object {$_.StartsWith('REPORT ')})
    if($reports.Count -ne 1){throw "Expected a single complete report. Exit $code."}
    Write-Output $reports[0]
    $result=$reports[0].Substring(7) | ConvertFrom-Json
    if($code -ne 0 -or $watch.Elapsed.TotalSeconds -lt 9115 -or
       $null -eq $result.trace -or $null -eq $result.failures -or $result.failures.Count -ne 0){
        throw "Strict Windows run did not pass. Exit $code."
    }
    if(Get-ChildItem -LiteralPath $root -Directory -Filter 'oirp-smoke-*'){
        throw 'The isolated application left its test profile behind.'
    }
} finally {
    Pop-Location
    foreach($k in $old.Keys){[Environment]::SetEnvironmentVariable($k,$old[$k],'Process')}
    $target=(Resolve-Path -LiteralPath $root).Path
    if($target -ne (Join-Path $parent $name) -or (Split-Path -Parent $target) -ne $parent -or
       (Get-Item -LiteralPath $target -Force).Attributes -band [IO.FileAttributes]::ReparsePoint -or
       @(Get-ChildItem -LiteralPath $target -Recurse -Force -Attributes ReparsePoint).Count){
        throw 'Unexpected scratch path. Refusing automatic cleanup.'
    }
    for($attempt=1;$attempt -le 30;$attempt++){
        try{Remove-Item -LiteralPath $target -Force -Recurse -ErrorAction Stop;break}
        catch{if($attempt -eq 30){throw};Start-Sleep -Milliseconds 500}
    }
}
Write-Output 'Passed strict Windows LRW timing with muted media and a simulated headphone check.'
