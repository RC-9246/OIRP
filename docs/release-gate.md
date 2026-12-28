# Release readiness

**Alpha only.** The supported test targets are macOS on Apple silicon, Windows x64 and a recent desktop browser. Intel Mac builds are outside this release. A green automation run alone cannot qualify a stable build.

[Official rules and observed demo](official-matrix.md) · [Evidence](validation.md) · [Motion](motion.md) · [Windows procedure](windows-acceptance.md) · [Install and remove](distribution.md) · [Notices](dependencies.md)

The table lists the strongest evidence for each platform and the next check needed. `AUTO` means only automated, simulated or shared-core coverage. `PART` means a subset was exercised through the platform entry point. `OPEN` means the requested result lacks evidence. `FAIL` is a known failing check. `PASS` is reserved for the stated scope with evidence. Only a complete PASS matrix is eligible for a stable review. Windows PART observations apply to the [physical alpha.1 baseline](validation.md#physical-windows-baseline) unless stated otherwise. Repeat them against the exact candidate before upgrading a status.

| ID | Scope | macOS arm64 | Windows x64 | Web | Evidence and remaining work |
|---|---|---|---|---|---|
| E01 | Instructions and continuous LRW | PART | AUTO | AUTO | Native launch and timed sequence in [WebKit](../tests/mac-flow.js) and [WebView2](../windows/WindowsSmoke.cs). Complete one uninterrupted real-time human sitting per target. |
| E02 | Sound and volume | PART | PART | PART | The headphone check completed on Mac and on one Windows PC with alpha.1. Hosted playback is muted. Test actual output and route changes. |
| L01 | Four parts, single pass | FAIL | FAIL | PART | [Muted Mac and Windows checks](validation.md#listening-continuity) recorded forward resynchronisation. Verify an uninterrupted run, intelligibility and device changes by ear. |
| L02 | Listening review and expiry | PART | AUTO | AUTO | Four timed parts plus 120 seconds. [Check the last track](../.github/scripts/web-library.cjs) for duplicate review time, including manual checks on compressed audio. Compare elapsed time with an independent clock on each installed build. |
| R01 | Three passages, 40 answers | AUTO | PART | AUTO | Whole paper and individual omissions in [paper tests](../tests/core.paper.test.cjs). Test uninterrupted 60 minutes with editing. |
| W01 | Two tasks in one hour | PART | PART | PART | Two separate counts, answers retained and shared deadline. Check a complete hour with large responses and IME input. |
| E03 | Warnings and automatic submission | AUTO | AUTO | AUTO | [Boundary tests](../tests/exam-boundary.test.cjs) cover stale dialogs and drops. Check both warnings in real time. |
| G01 | General Training extension | PART | AUTO | PART | [Bellhaven pilot](papers.md). Web import and 80 answer controls, built-in GT letter in WebKit. Complete the device and timing checks on each target. |
| Q01 | Single and multiple choice | AUTO | AUTO | AUTO | [Question controls](../tests/questions.test.cjs) and selection transitions. Verify native keyboard combinations. |
| Q02 | Matching and map drops | AUTO | AUTO | PART | Map selection, move, clear, atomic swap and stale release. Check actual mouse and trackpad drag affordances. |
| Q03 | Listening completion families | AUTO | AUTO | AUTO | All 40 positions exercised. No single original paper represents every possible layout. |
| Q04 | Facts and writer views | AUTO | AUTO | AUTO | Answer normalization and choice controls. Repeat the full route with a keyboard. |
| Q05 | Heading, item and ending matches | AUTO | AUTO | AUTO | [Single-use and reusable lists](../tests/word-banks.test.cjs) and [compact jumps](../.github/scripts/web-banks.cjs). Check touch devices, a physical trackpad and screen readers. |
| Q06 | Reading completion and diagram | AUTO | AUTO | AUTO | Check figure labels, long tables, short answers and narrow layouts with real devices. |
| Q07 | Exact keys and word limits | PASS | PASS | PASS | [Core cases](../tests/core.test.cjs), [paper checks](../tests/core.paper.test.cjs) and all forty single omissions in each skill. Scope is the shared deterministic answer engine. |
| U01 | Header and instruction | PART | PART | PART | Selected coordinates only. Compare additional DPI, text size and display settings. |
| U02 | Split pane and drag | PART | AUTO | AUTO | Independent right-pane motion observed. Retest pointer capture, two screens and less common resolutions. |
| U03 | Footer navigation | AUTO | AUTO | PART | [Grouped jumps and flags](../tests/group-navigation.test.cjs). Test narrow tabs and large fonts on devices. |
| U04 | Forward and reverse focus | AUTO | AUTO | AUTO | Tab, Space and reverse navigation tested on multiple-answer groups in Chromium. Verify the complete native keyboard route. |
| U05 | Contrast and text size | AUTO | AUTO | AUTO | WebKit and WebView2 checks sample settings. Test forced colours and real assistive technology. |
| U06 | Highlights, notes and undo | AUTO | AUTO | AUTO | [Annotation tests](../tests/annotations.test.cjs), pane rebuilds and selection. Check [focus in overlay and pinned notes](../.github/scripts/web-reading-edges.cjs) with keyboard and mouse at 850 and 851 px. Centre differences remain unknown. |
| U07 | Editor, count and review | PART | PART | PART | [Editor dimensions and task switching](visual-variants.md#writing-grouped-answers-and-review) checked in Chromium and on Mac. Test long typing sessions, undo and automatic submission on each platform. |
| U08 | Play gate | PART | PART | PART | The recording starts with explicit activation. Test fixed tracks and local voice recovery on battery and mains. |
| U09 | Keyboard and clipboard | AUTO | AUTO | AUTO | [Section-local paste](../tests/exam-boundary.test.cjs) accepts equivalent LF and CRLF only. Verify the native clipboard and physical keyboard on each OS. Operating system shortcuts remain available. |
| U10 | Mark and review | PART | PART | AUTO | [Review and jumps](../.github/scripts/web-exam-review.cjs) with time still running. Retest relaunch after a multi-part selection. |
| S01 | Speaking interview and device check | AUTO | AUTO | AUTO | Synthetic input only. Check that [instant examiner completion](../tests/browser-host.test.cjs) cannot start answer recording. Record an authorised human response after permission and verify refusal handling. |
| S02 | Preparation and long turn | AUTO | AUTO | PART | [Interview tests](../tests/speaking.test.cjs) exercise start delays, preparation and maximum duration. Real microphone pending. |
| S03 | Follow-up discussion | AUTO | AUTO | PART | Three scripted stages with synthetic capture, replay and WAV export in Chromium. Verify duration, audibility, independent playback and WAV export with consent. |
| M01 | Raw score and indicative band | PASS | PASS | PASS | [Conversion fixtures](../tests/core.test.cjs) verify public average anchors and monotonic half-bands for 0–40. Individual papers may differ. |
| M02 | Writing assessment | AUTO | AUTO | AUTO | Both task weights and evidence withholding checked. [Calibration](../calibration/README.md) has no matched provider predictions for the 12 public writing labels. |
| M03 | Speaking assessment | AUTO | AUTO | AUTO | [Evidence checks](../tests/grading-evidence.test.cjs) reject silence and invalid time ranges. No real provider or human pronunciation accuracy measurement. |
| P01 | Install, update, rollback and remove | PART | PART | PART | [Instructions](distribution.md) include backups. Verify an actual upgrade with synthetic saved work, then clean removal. |
| P02 | Permissions and local credentials | AUTO | AUTO | AUTO | Test-only Keychain substitute, isolated DPAPI and ephemeral browser key. Complete OS permission and credential deletion checks with a disposable test profile. |
| P03 | Multiple windows, crash and offline | PART | AUTO | PART | Mac file lease, Windows mutex and [Web Locks](../.github/scripts/web-recovery.cjs). Tests cover last committed browser state. Verify abrupt exit on the desktop builds. |
| P04 | Empty, malformed and large papers | AUTO | AUTO | PART | [Packing](../tests/pack.test.cjs), size limits and input validation. Repeat via each file chooser with licensed media. |
| P05 | Privacy and cancelled review | AUTO | AUTO | PART | Browser cancellation, Esc and unchecking a recipient made zero provider requests. Verify actual service consent and transport without recording secrets. |
| P06 | Full natural-time test | PART | OPEN | PART | [Earlier 152-minute development runs](validation.md#full-duration-development-observations) first failed playback checks. Later muted Web and silent Mac runs passed timing and range checks. Verify actual sound, warnings, final locks and marks on the final builds. |
| P07 | Independent scoring calibration | OPEN | OPEN | OPEN | No real scoring credentials were used. Require a consented blind benchmark, independent reviewer and reported errors for both productive skills. |
| P08 | Distribution integrity | PART | PART | PART | Verify downloaded ZIP and checksum against the exact hosted release, required notices and clean entry point. Repeated packing alone cannot prove identical rebuilds. |
| P09 | Assistive technology and motion | PART | AUTO | PART | [Frame comparison](motion.md), scripted reduced motion and keyboard tests. Real VoiceOver and Narrator sessions remain open. |
| P10 | Local library, migration and versioned history | PART | AUTO | PART | [Library checks](../tests/shelf.test.cjs) and [offline UI](../.github/scripts/web-library.cjs). Repeat a real upgrade, interrupted import and removable backup on each target. |
| P11 | Visual editor, source pages and media | PART | AUTO | PART | [Original PDF fixtures](../tests/paper-pdf-flow.js), [source review](../tests/source-desk.test.cjs) and [media](../tests/paper-media.test.cjs). Check file dialogs and keyboard controls in installed packages. |
| P12 | Manual review and automatic review parity | PART | AUTO | PART | [Bound grading](../tests/manual-grades.test.cjs) and [UI](../tests/manual-review.test.cjs). One [manual writing round trip](validation.md#pdf-conversion-and-offline-feedback) passed with synthetic answers. Verify the chosen service, real audio and each desktop entry. |
| P13 | Application icons and shortcuts | PART | AUTO | PART | [Artwork and checks](library.md#original-icons). Verify an installed Finder, Dock, Windows shortcut and fresh browser icon at normal and high scaling. |

## How the gate works

1. Run `python3 .github/scripts/readiness.py`. A missing official ID, incomplete row, invalid status or missing linked evidence fails CI. The workflow records outstanding checks in its summary.
2. For a release decision use `python3 .github/scripts/readiness.py --require-stable`. A nonzero exit blocks a stable recommendation. The publisher accepts only new alpha tags and keeps existing tags unchanged. This check does not prevent a repository administrator publishing manually.
3. Before moving a device-dependent cell to PASS, record the exact commit, platform version, browser/engine, display scale, artifact SHA-256, steps, result and a sanitised evidence reference. Keep recordings, raw attempts, private endpoints, usernames and keys out of the repository. Have another person review the record. Recheck after any change that affects that behaviour.

For a dedicated local Mac run, set `OIRP_AUDIO_DIR` to four local 450-second WAV files and run `bash tools/smoke-mac.sh --realtime` with an empty `OIRP_TEST_DIR`. It uses the real section clock and muted playback. The synthetic headphone prompt and input script do not qualify as human device checks. For an isolated clock check without audible output, run `bash tools/smoke-mac.sh --realtime-silent` in an interactive Mac session. It creates its own 450-second PCM tracks of digital zeros. WebKit runs the media elements without muting them. The test writes partial observations to `timing-progress.json`. Only `results.txt` records the final outcome. Use the [Windows run sheet](windows-run-template.csv) on a separate machine.

## 中文说明

当前仅适合 Alpha 预览。上表对应 31 个功能条目和 13 项发布专项检查。AUTO 表示自动化覆盖，PART 表示部分平台实测，OPEN 表示待验证，FAIL 表示已确认失败。只有 PASS 代表在该行定义的范围内通过。自动化通过、静音播放、合成输入和托管机运行均不能替代真人设备或真实模型验收。安装、数据清理、回滚和隐私说明见[分发指南](distribution.md)。
