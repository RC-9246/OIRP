# OIRP validation record

This record covers the initial local development build. See the [requirement matrix](official-matrix.md), [visual sources](reference.md), [upstream evaluation](upstream.md) and [calibration data](../calibration/README.md). GitHub Actions reports are separate from these local results.

| Area | Evidence collected | Limits |
|---|---|---|
| Shared core | 124 Node checks passed without skips using locally generated WAV tracks. Includes scoring, all 80 answer positions, imports, notes, timelines, browser and native bridges. | Tests with silent media or a different OS can skip platform-specific cases. |
| macOS | The isolated AppKit/WebKit build launched from its entry document, decoded four 450-second tracks, passed 22 screen captures, strict Listening → Reading → Writing, automatic submission and a paused practice test. | The test advanced the clock, muted media and simulated speaking devices. No uninterrupted 152-minute human sitting or real microphone assessment. |
| Windows | Self-contained .NET 10 Windows x64 build cross-compiled to a PE32+ GUI application. 65 .NET checks passed locally, plus the shared JS bridge checks. | A hosted smoke run, when green, still leaves physical Windows microphone, speakers, monitor scaling, DPAPI and WebView2 setup to verify manually. |
| Web | A real headless Chromium session opened the built site, captured synthetic audio with AudioWorklet, observed a refused CORS preflight with no POST, reloaded offline with the original deadline and typed answer, then expired the attempt. Cache contents matched static assets before and after. | Synthetic input and simulated expiry. Local speech depends on installed voices. Background throttling, quota, cross-origin policy and permission prompts vary. See [Web limits](web.md). |
| Questions | Independent solves of the original Reading text and Listening transcript each matched the final 40 keys after ambiguous items were revised. Four M4A and four WAV import tracks round-tripped byte for byte. | Transcript solve cannot establish voice intelligibility. Only one original Academic paper. GT is an import extension. |
| Speaking | Simulated short and long answers, missing devices and delayed capture. Sixty virtual interviews took 12:04–13:02. | Scripted examiner and turn rules. No unconstrained human discussion or tested real-speaker grading. |
| AI | Two loopback services received synthetic requests through the actual macOS HTTP client. Checks include malformed replies, redirects, errors, conflicting scores, missing evidence and three synthetic WAV payloads. A third independent model reviewed three original essays blind. | No private provider key was available in this build session. No production provider or human-labelled pronunciation accuracy has been validated. The three writing reviews agree on 9/12 criterion ratings. |
| Distribution | Five archive/site checks passed. Local ZIPs were reopened and their checksums verified. No pre-generated system voices ship in the public kits. | No Apple notarisation or Windows Authenticode certificate. See current [Actions](https://github.com/RC-9246/OIRP/actions) and [Releases](https://github.com/RC-9246/OIRP/releases) for hosted status. |

## Hosted and production checks

The [three-platform run](https://github.com/RC-9246/OIRP/actions/runs/52053051184) on [922e9b4](https://github.com/RC-9246/OIRP/commit/922e9b48a51e733d432b1a82b431a2689327cde7) passed on macOS arm64, Windows x64 and Linux with Chrome. Its Windows job launched the published executable and exercised English voice preparation, four 450-second track loads, DPAPI key isolation with a synthetic value, writing edits, pause and a saved practice attempt. Platform-specific suites differ. The Mac job passed 123 Node checks and skipped one. Windows and Web each passed 117 and skipped three.

The local production Mac app opened at the exam desk. Start remained disabled until its headphone sample completed. The public [Pages deployment](https://github.com/RC-9246/OIRP/actions/runs/52053256084) served the client. A seven-word synthetic answer survived a real reload while the deadline continued. That check also uncovered a delayed dialog close event swallowing confirmation of a discard. A repeatable Chrome regression failed before the fix. The local Chrome and WebKit checks now exercise both cancelling and confirming after the Options menu closes.

## Layout measurements

We measured the public browser demo at 1280 × 800 CSS pixels, default zoom, and the local WebKit build at the same CSS size, 2× device scale. [The comparison script](../tools/layout.py) contains the reference coordinates. It compares rounded viewport rectangles at 29 selected anchors. 102 of 105 measured x, y, width or height values matched. The footer and check tile were one pixel shorter, and the Play button began one pixel farther left. This narrow regression measure is sensitive to viewport size. It is not a whole-image similarity percentage or a claim about a live centre.

| Element | Public demo x, y, width, height | Local WebKit |
|---|---|---|
| Reading instruction | 16, 72, 1247, 73 | 16, 72, 1247, 73 |
| Reading splitter handle | 623, 429, 36, 36 | 623, 429, 36, 36 |
| Reading first question heading | 659, 193, 548, 19 | 659, 193, 548, 19 |
| First navigation number | 101, 761, 21, 27 | 101, 761, 21, 27 |
| Listening instruction | 16, 88, 1230, 73 | 16, 88, 1230, 73 |
| Writing initial editor | 659, 217, 548, 193 | 659, 217, 548, 193 |
| Notes panel | 980, 0, 300, 800 | 980, 0, 300, 800 |

The brand, ID confirmation, headphone check, local status, flag control, answer overview and results use independent designs. The untimed demo cannot validate a centre timer or invigilator controls. Text, illustrations, glyphs and clock digits are excluded. Notes, native scrollbars, text wrapping, word counting, IME, clipboard and keyboard focus can differ. Strict mode restricts OIRP controls and paste operations inside the exam. It does not lock the computer or prevent OS exit.

## Reproduce

Use a clean checkout. Run `npm ci --prefix .github/ci --ignore-scripts --no-audit --no-fund`, then `node .github/scripts/test.cjs`, `python3 .github/scripts/checks.py` and `node calibration/bench.cjs`. The [CI workflow](../.github/workflows/desktop.yml) gives native commands. To repeat the WebKit capture on macOS with a unique output directory, run the following from the source root.

```sh
export OIRP_AUDIO_DIR="$(mktemp -d)"
export OIRP_TEST_DIR="$(mktemp -d)"
python3 tools/listening.py "$OIRP_AUDIO_DIR" --wav
bash tools/smoke-mac.sh
python3 tools/layout.py "$OIRP_TEST_DIR/results.txt"
```

## 中文验收摘要

本地 124 项共享回归、65 项 .NET 检查和 5 项打包检查通过。Mac 测试使用真实 WebKit 和四段本机合成音轨，计时加速，口试设备模拟。Windows 已交叉编译，仍需实机验收。浏览器实测断网刷新恢复、原截止时间、自动交卷、合成麦克风和跨域拒绝。29 个界面锚点共比对 105 个数值，其中 102 个一致，其余相差 1 像素。该结果只覆盖所列公开练习界面与指定尺寸。考场版本、真人口语、真实云服务、连续全时长及评分准确度尚未验证。
