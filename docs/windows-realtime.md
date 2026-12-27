# Windows full-duration timing check

Run this optional test on an interactive Windows x64 desktop with WebView2, English SAPI voices, PowerShell 7.2+, Git, tar and the .NET 10 SDK. Restore needs the locked packages and Windows runtime packs. Leave the machine awake. Allow about 152 minutes after Play, plus setup and shutdown. Run one trial at a time when comparing machines.

From the repository root, run

```powershell
pwsh -NoProfile -File windows/realtime.ps1
```

Add `-BuildOnly` to check staging and compilation without starting an exam. The script prints the selected **committed HEAD**. It exports tracked sources into an independent temporary directory and substitutes the test driver only there. Uncommitted edits and the installed application are outside this run. The release smoke test and normal build are unchanged.

The isolated Windows host uses its existing `--smoke-test` profile. The test runs [the shared LRW exercise](../tests/realtime-mac.js) in WebView2 with local synthetic audio, muted playback, simulated headphone confirmation and short test answers. There is no clock acceleration. It uses no microphone, remote grading or screenshots. The script requests hidden startup. Each PHASE line reports actual page visibility and document focus at that transition. Progress times start before the exercise, while the REPORT timeline starts at Play.

Use the exit status together with the final report. Success requires exactly one complete report, no [evidence failures](../tests/realtime-evidence.cjs), a zero host exit and successful cleanup. The shared five-second tolerance applies to measurement only. It does not add time to any section.

- `interrupted` means the saved attempt recorded an interruption. A resynchronisation can advance the playback position past material without another play call.
- `played ranges` means at least one track lacks a single qualifying interval. Check each pair of start and end seconds. A high peak position alone cannot prove continuous playback.
- A fixed FAILED label, missing REPORT, nonzero exit or leftover profile needs investigation. Keep any previous failed run when a later attempt passes. Only share anonymised measurements. Raw terminal errors may include local paths.

This scripted run supplements the [physical PC acceptance checklist](windows-acceptance.md). It cannot establish what was audible through a particular device, measure typing latency or replace a supervised sitting with a downloaded release.
