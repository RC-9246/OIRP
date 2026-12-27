# OIRP for Windows x64

Open IELTS Replica Project is an independent, unofficial practice simulator. It has no affiliation with the IELTS owners.

Extract the entire archive to a local folder. Start **OIRP.exe**. Keep the web, tools and runtime files beside it. The first launch prepares four private WAV files from the original script using installed English Windows desktop voices. This can take a few minutes. Further launches reuse the cache.

Use a supported 64-bit Windows desktop with the [Microsoft Edge WebView2 Evergreen Runtime](https://learn.microsoft.com/en-us/microsoft-edge/webview2/concepts/distribution) and an installed English SAPI desktop voice. Additional installed English voices improve dialogue variety. If Windows has none, install English speech in Windows language settings and reopen OIRP. Reading and writing remain usable without a voice. For spoken interviews select a default input and output device. Allow microphone access for desktop applications under Windows Settings → Privacy & security → Microphone.

## Storage and network

The host serves packaged assets in memory at a private WebView2 origin. It opens no local TCP port. The local Windows account stores state, imported material, generated tracks and the WebView2 user data folder under **%LOCALAPPDATA%\OIRP**. Session and paper JSON are ordinary local files. Credentials use Windows DPAPI scoped to this user and the exact reviewer address. No account secret can be read back through the bridge. Microphone PCM is held in memory until exported or explicitly sent for review. Only enable AI for an endpoint you trust. The OS and the separately serviced WebView2 Runtime may perform their own updates.

If cached speech becomes damaged, close OIRP and remove only the audio-v1-* folder inside that profile. The app generates it again on launch. Do not distribute synthesized voice files.

## Build and verify

From the source root with the .NET 10 SDK, Windows x64 runtime packs and NuGet access for the initial restore, run

```powershell
dotnet run --project windows/Checks/Checks.csproj -c Release
dotnet publish windows/OIRP.csproj -c Release -r win-x64 --self-contained true -o dist/windows
pwsh -NoProfile -File windows/smoke.ps1 -PublishRoot dist/windows
```

Repeat the last command with `-WindowStyle Hidden` and `-WindowStyle Minimized` to check background startup. Keep the normal run for foreground focus and previews. WebView2 can keep the answer as the active element while the document lacks keyboard focus. The check requires the corresponding CSS transition, an aligned answer and actual growth of each track's played ranges. Exit 7 reports a browser shutdown or temporary profile cleanup failure when the checks otherwise passed.

The first two commands also work on macOS with .NET 10. The final command requires an interactive Windows desktop, WebView2 and an English SAPI voice. It exercises a real entry point with an isolated temporary profile, a synthetic key, local speech generation, HTML audio metadata, strict mode, a large JSON round trip and a writing practice attempt through the results screen. It never requests microphone access, calls AI or reads the regular user profile. Run an additional manual microphone, playback and full exam check on each target Windows configuration.

## Distribution

OIRP uses GPL-3.0-only. For the corresponding source and build scripts, download **Source code** from the [same release tag](https://github.com/RC-9246/OIRP/releases) as the Windows ZIP. The [GPLv3 section 7 permission](https://github.com/RC-9246/OIRP/blob/main/licenses/WebView2-exception.txt) applies only to the specified unmodified Microsoft WebView2 components. The bundled Windows build includes .NET runtime components, System.Speech and System.Security.Cryptography.ProtectedData under MIT, © Microsoft Corporation and .NET Foundation and Contributors. The .NET licence text and package notices accompany the build. The WebView2 SDK uses Microsoft’s three-clause BSD terms. Retain the third-party folder and upstream licences with every binary. The separately installed WebView2 Runtime and system voices are not included.
