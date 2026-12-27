# Contributing to OIRP

OIRP is an independent, unofficial desktop practice simulator. Contributions can improve either desktop client, shared exam behaviour, original exercises, accessibility or documentation. English and Chinese reports are welcome.

## Before changing behaviour

1. Check [existing issues](https://github.com/RC-9246/OIRP/issues) and the [public reference matrix](docs/official-matrix.md). For a layout change identify the tutorial edition, action and expected state. Public URLs and timestamps are sufficient.
2. Reproduce the problem with the bundled paper and invented answers. Add a focused test that fails for the original problem. Keep common behaviour in `web/` and operating-system integration in `mac/` or `windows/`.
3. Verify both strict and practice behaviour, with AI disabled. Use a deterministic local stub to test provider handling. Do not put keys, network-dependent scoring or live microphones into automated tests.
4. Run the checks below. Include exact commands, results and untested conditions in the pull request. Keep separate work in separate requests.

## Shared regression suite

From the source root, use Node.js 24 and npm. The test-only DOM dependency has a lockfile. The client itself does not load npm modules.

```sh
npm ci --prefix .github/ci --ignore-scripts --no-audit --no-fund
node .github/scripts/test.cjs
node calibration/bench.cjs
```

On macOS, use Bash and Apple Command Line Tools. The following local fixture contains silence. It checks the timeline and interfaces without generating or distributing voice output.

```sh
temp_root="$(mktemp -d)"
export OIRP_AUDIO_DIR="$temp_root/audio"
export OIRP_FIXTURE_AUDIO=1
python3 .github/scripts/fixture.py "$OIRP_AUDIO_DIR"
bash mac/test.sh
bash mac/build.sh "$temp_root/OIRP.app" "$OIRP_AUDIO_DIR"
bash tools/smoke-mac.sh
```

For a separate listening check, create a fresh audio directory with `python3 tools/listening.py "$temp_root/voices" --wav` and run `OIRP_AUDIO_DIR="$temp_root/voices" OIRP_FIXTURE_AUDIO=0 node --test tests/listening.test.cjs`. Keep all rendered audio local.

On Windows x64, use PowerShell, .NET 10, WebView2 and an English system voice.

```powershell
dotnet run --project windows/Checks/Checks.csproj -c Release
dotnet publish windows/OIRP.csproj -c Release -r win-x64 --self-contained true -o dist/windows
pwsh -NoProfile -File windows/smoke.ps1 -PublishRoot dist/windows
```

See the [desktop setup guide](README.md) and [maintainer guide](docs/github.md). A hosted build cannot validate microphone acoustics, physical keyboard operation, or a live model's marking accuracy.

## Material and data

- Only submit original or appropriately licensed code, prompts and examples. By submitting your original contributions, you agree to distribute them under [GPL-3.0-only](LICENSE). For original code included in the Windows combination, also grant the [WebView2 permission](licenses/WebView2-exception.txt) to the extent you are authorised to do so. Identify third-party sources, check licence compatibility and preserve their [copyright and licence notices](NOTICE.md).
- Keep official recordings, exam questions, protected logos, unlicensed screenshots and extracted test content out of the repository. To discuss official material, link to the public source.
- Use [the paper tool](docs/papers.md) outside the checkout. Exclude recordings, OS voice output, account names, real responses, API keys, model logs, personal files and generated installers from commits and review attachments.
- Separate raw marks, approximate band mappings, model consistency and measured accuracy. Read the [calibration notes](calibration/README.md) before suggesting score changes.
- Report sensitive issues through [the private process](SECURITY.md).
