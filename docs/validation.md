# OIRP validation record

Use the [platform matrix](release-gate.md) for the current release decision. It distinguishes automated checks, native observations and missing evidence.

## Speaking preflight and interview timing

The [British Council practice guide](https://takeielts.britishcouncil.org/take-ielts/prepare/free-ielts-english-practice-tests/speaking) gives the 11–14 minute range and three part durations of 4–5, 3–4 and 4–5 minutes. [IDP](https://ielts.idp.com/prepare/article-free-speaking-practice-questions) describes the cue card, one minute of preparation, up to two minutes of speech and brief follow-up questions. [IELTS](https://ielts.org/take-a-test/test-types/ielts-academic-test/ielts-academic-format-speaking) describes a recorded interview with an examiner. OIRP uses scripted prompts and a local voice. The microphone check and its eight-second window are OIRP setup choices. They precede the exam clock.

- Run `node --test tests/speaking.test.cjs tests/browser-host.test.cjs` for synthetic timing, a race between cancelling and starting, permission and playback failures, stale callbacks and sample limits. No device is needed.
- The Chromium suite opens Speaking through its start card. A local audio graph drives a synthetic stream while the page interval is disabled and the recording acknowledgement is delayed. A single completed WAV contains 128,000 mono frames at 16 kHz. The track must be released and the sample must play before Start becomes available. The graph cannot demonstrate how quickly a physical microphone releases if the entire browser process is suspended.
- For an optional natural-duration Mac check, run `bash tools/smoke-mac.sh --speaking-wall` on a logged-in Mac with the build dependencies. Allow about 14 minutes. The isolated test uses a fresh profile, silent data, synthetic device replies, real section clocks and normal local result storage. It creates partial observations in `timing-progress.json` and records a verdict only in `results.txt`. The same scenario in `tests/speaking-wall.js` accepts an observation callback and a screenshot callback in an isolated, local Web test page. It never belongs in a public client.
- Verify the actual input device, human audibility and full response recordings separately with consent. The native Mac recorder has its own eight-second sample limit. Web limits the frames in the audio processor and closes the stream on the main thread. Windows still relies on the shared UI for the short check. Verify its behaviour independently before release. If a browser or system permission prompt stays open during cancellation, dismiss it to finish closing the session.

## Shared Web entry

The earlier public client failed offline reload from a shared URL with a query string. On the revised site, a clean Safari private window opened the same parameterised address after the local server stopped. A strict Writing answer, its three-word count and flag returned after a second offline reload. The clock continued. In separate clean Chrome for Testing and Edge profiles on Apple silicon, both browsers retained two answers and the original deadline on offline restart. The 48 cached public files matched the build. These were the complete browsers in headless mode. Screens at 320, 390, 810 and 1366 CSS pixels had no page-level horizontal overflow in either language.

On Mac Safari, system output captured the English headphone sample and the opening of the first section from both the public practice player and the revised strict player. The revised player kept Start disabled while the sample played. The microphone was not used. This checks the start of playback only. There was no physical headphone check, full-length browser speech verification or test inside a messaging app.

Local failure tests covered a missing script, an interrupted cache installation, a stale response from an earlier build and a late local voice. The previous worker stayed available during failed updates. A missing initial download offers a retry. A loaded app can retry caching without discarding the form. See the [browser guide](web.md).

## PDF conversion and offline feedback

Two independent runs used the [English and Chinese conversion prompts](authoring.md) with an original three-page PDF. Each run received only the prompt, the document and the requested scope. A General Training writing draft retained the two prompts, word minimums and page references. The Academic reading excerpt used two columns, a table, a local diagram and a scanned key page with a separate blank answer sheet. The reviewer used local OCR on the key. All five question numbers and four supplied answers matched. Question 3 had no supplied key and remained empty. The image slot and missing answer were explicitly listed. Item descriptions and punctuation can vary.

Both unedited replies passed draft v1 schema checks. Offline Chromium imported them, reopened Writing in practice, paired the local diagram and retained both entries after reload. The incomplete Reading excerpt could not start a test. The local PDF viewer reported zero text characters for the scan. These are two synthetic examples. The validation cannot detect every plausible invented key, certify OCR quality or establish provider privacy.

An immediate reload after selecting a practice paper exposed a race. Three of four reloads in one isolated browser restored the built-in paper while the imported record remained in the library. All four selected papers survived the same sequence after the change. The [browser test](../.github/scripts/web-library.cjs) reloads immediately after returning to the desk. [Entry tests](../tests/desktop.test.cjs) delay and reject saves and change screens before an acknowledgement.

A separate [manual feedback](manual-grades.md) trial used two original Academic responses, 167 and 260 words, in the deployed Web client with the API disabled. The exported prompt was given to an external DeepSeek reviewer via DSH. A second AI reviewer read the tasks and responses independently. Both caught an incorrect comparison of two increases, 17 and 19 percentage points. All eight returned quotations were present. Changing the binding prevented import. The original JSON passed and the saved estimate reopened at 7.5. The independent rating translated to 7.0. Three of eight criteria matched exactly and seven differed by at most half a band. The mean absolute difference between reviewers was 0.375. This measures agreement on one synthetic pair. It cannot establish accuracy against an examiner or validate a live API connection.

## Local checks on the independent development branch

These are development builds. Public releases, Windows hardware and human listening require separate checks.

- In Chromium an original paper with a silent second WAV or identical second and third files could previously enter exam mode. The [library regression](../.github/scripts/web-library.cjs) now checks both blocks, a completed Reading practice attempt, correction of Part 2, all eleven confirmations and the strict entry page. Two isolated upgrades from the earlier local build preserved the stored paper and blocked Listening and exam mode while leaving the three other sections available. The local Edge check confirmed that all four returned after repair. Activation of the new offline copy must complete first.
- In Chromium and Edge, synthetic Writing answers of 166 and 265 words produced an imported 6.5 from fixed task ratings of 6 and 7. An unchanged template and a cancelled partial replacement left the exported results byte-for-byte identical after offline reload. Explicitly accepting the partial report removed the estimate while retaining both answers.
- Chrome for Testing and an isolated Mac test client exercised the local HTTP adapter with deterministic replies. Cancelling sent no requests. After one injected storage failure the retry saved the result without a second request. A second test switched to Results while the local save was pending. Its failure notice stayed with the correct row and disappeared on retry. In Chrome the English and Chinese notices and score fit at 320, 390 and 810 CSS pixels. The secondary responder then returned HTTP 503. Reopening retained the original estimate and both essays. The [storage tests](../tests/review-storage.test.cjs) also cover an overlapping language change, export, second skill and history navigation. These checks measure client behaviour only. They do not measure model accuracy.
- Chromium received an offline update during strict Writing and in a separate unsaved paper editor. The answer, focus, deadline and pending draft survived. The notice appeared only at the desk, including in both languages at 320 CSS pixels. Closing all app tabs let the new worker activate. Offline reopening loaded the changed script. The test requested an update explicitly. A client that predates the notice cannot show it for its first upgrade.

## Listening continuity

A muted, real-time run on [Windows alpha.4](https://github.com/RC-9246/OIRP/pull/12) reached 450 seconds on the fourth track with only 448.1 seconds of accumulated media playback and a recorded resynchronisation. A separate Mac run of the alpha.5 source recorded a forward resynchronisation during the fourth track. Both fail the uninterrupted playback check. Neither result identifies a device cause or tells us which words, if any, a listener missed.

The strict player saves the first same-track correction promptly. It also checks the outgoing player at transitions. A part skipped entirely, a late cue outside the 1.75-second scheduling tolerance or a recording stopped more than 5 ms short leaves a gap in the attempt record. The deadline and single-play policy do not change. A healthy final media element can finish within a total lag budget of 1.5 seconds. Its last samples can overlap the scheduled check period. The clock continues, and the displayed check message uses the actual time remaining. Practice pauses, part replay and the first cue after a resume are handled separately.

For the four 450-second diagnostic tracks, the [real-time observer](../tests/realtime-evidence.cjs) requires one continuous range starting within 10 ms of zero and ending no more than 10 ms short of 450 seconds per track, with no logged interruption, missed phase or observation gap over five seconds. The five seconds apply to observing the UI. Sampled position peaks and browser-reported played ranges have separate checks. This cannot certify gap-free sound or replace a listening test with headphones. Earlier position-only traces cannot pass this check.

### Stalled playback and missing samples

If a recording falls more than 1.75 seconds behind, the player can move it forward. It must then advance more than 100 ms beyond that target before another correction is allowed. A decoder that stays there for over 3.5 seconds prompts for **Enable audio**. A real pause can still recover during that interval. At a strict part change the player also checks available played ranges for gaps over 10 ms since the last join. A recovery never moves the deadline.

[Boundary tests](../tests/exam-boundary.test.cjs) cover a frozen decoder, rounded seeks, pauses, early endings, skipped samples and legitimate mid-part joins. The [offline browser check](../.github/scripts/web-listening.cjs) queues a synthetic voice for 160 ms and then sends start and end together. Pressing Enter on **Enable audio** must save the first completed cue at the original deadline. When the engine supplies a start event, the 50 ms minimum excludes queue time. Without that event the player falls back to elapsed time since enqueue. Neither callbacks nor played ranges establish that a person heard the recording.

### Full-duration development observations

- Offline Chromium on local revision `79ea401` finished in 9,120.221 seconds. Its 32, 60 and 60 minute section deadlines, four warnings, answers, flag and submitted marks matched the fixture. There were no recorded interruptions. The opening positions of Parts 2–4 were 99, 94 and 94.5 ms late. This passed the old timing check and fails the new playback-range requirement.
- An isolated Mac build at `c6380cc` reached results at 9,120.783 seconds. It recorded two interruptions, six play requests, late starts and a 6.337-second observation gap. Uninterrupted playback failed. Neither muted run establishes audibility.
- A subsequent 32-minute Mac diagnostic with digital silence reached the result at 1,920.093 seconds and retained the answer and flag. It started all four parts at zero, but the fourth stopped at 448.748 of 450 seconds. This failed the new range check. After the fix, a separate synthetic saved session in WKWebView resumed at 441.548 seconds, played to 450 and emitted a natural end event. Reopening expired single and full tests retained the original deadlines, saved answers and one strict interruption. These are recovery checks. Repeat the uninterrupted run on the release candidate.
- After the playback fixes, offline Chromium at `5b5d994` finished in 9,120.547 seconds and isolated Mac WebKit at `881c5ad` in 9,120.218 seconds. Each had four ordered continuous ranges from 0 to 450 seconds at normal speed, no logged interruptions, both Reading and Writing reminders, preserved answers and timed results. The longest observer intervals were 618 and 450 ms respectively. Web used muted original WAVs with its local server stopped. Mac played digital silence. Headphone confirmation was simulated. These runs did not test actual listening quality, the browser voice engine or later candidates.

### Check a local listening build

On macOS, run `python3 tools/listening.py --audit /path/to/a/new/local/folder`. This generates four private WAV files and four JSON reports. Keep these voice files on the device. The report gives each line's speaker, first sample, length and following silence in sample frames. It includes the WAV hash and signal measurements, without the transcript or file paths. Different voice installations may generate different waveforms.

The local mixer checks the output of every spoken line before adding the intended silence. It removes the mean in each 20 ms window and counts windows with RMS at least 100 PCM16 units. Fewer than three active windows or less than 10% activity fails the line. This catches silence, a constant offset and isolated clicks. Noise can still pass. Listen to names, numbers, sentence endings and voice changes through the intended headphones.

The Web edition speaks original text with installed English voices. New attempts use phrase boundaries chosen for the whole line. Older saved attempts use their original boundaries because their progress records count completed utterances. Reloading midway through an utterance estimates the remaining word position. These calculations do not change the deadline. Imported recordings follow their own media timeline.

### Reproduce an early Mac track change

Run `bash tools/smoke-mac.sh --handoff` in an interactive macOS session. The optional test creates four private, digitally silent PCM files with a 30-minute total. It observes about 20 seconds of the real clock. The isolated test window hides and returns while the first three recordings end. The last track only starts. The test simulates the headphone prompt and never opens the microphone. Avoid muting the HTML media element for this diagnostic. In a paired check, hiding the test window paused the muted element while an unmuted element playing the same digital zeros continued.

Before the fix, a hidden player could start the next part 0.65 seconds into the file and a retired part could start again after the window returned. The revised diagnostic observed a single start at zero per part and full first three ranges of 5.45, 5.50 and 5.75 seconds. Short decoder delays can consume the existing drift allowance. Large interruptions still require forward recovery. The original section deadline remains fixed. This diagnostic cannot validate the end of the fourth recording, physical sound or a full sitting.

## Mac installer follow-up

The [alpha.4 release](https://github.com/RC-9246/OIRP/releases/tag/v0.1.0-alpha.4) and [main build](https://github.com/RC-9246/OIRP/actions/runs/52086330602) produced matching SHA-256 digests for all three ZIPs. Each archive and its sidecar was retrieved publicly and checked. All 51 deployed files matched the Web kit. After switching offline from the public site, an isolated browser downloaded and imported a single-section draft, rejected strict mode, saved both responses, opened the two manual prompt options and recovered the library on reload.

Two attempts from the downloaded Mac installer stalled. On the first run two concurrent Samantha requests were idle for 231 seconds during Part 2. Individually those same lines rendered in 1.0 and 1.2 seconds. On retry, Parts 1–3 completed and four Daniel requests stalled for over a minute during Part 4. This identifies an observed failure pattern. It does not identify a specific fault in macOS. The installer now serialises voice calls and bounds each attempt. Hosted Mac jobs accept silent input and cannot verify real system synthesis.

## Reading pane and Windows follow-up

[Physical Windows QA](https://github.com/RC-9246/OIRP/pull/10) reported a launch difference on build 26300 at 168 DPI. Alpha.4 passed the foreground smoke run and exited 6 in the two background styles. A reading response, flag and deadline survived a restart but the panes reopened at the top. The fix kept both offsets at the next ordinary save. The branch build passed two smoke attempts per requested style with an isolated profile. The style request alone does not establish window visibility. The checks consider actual document focus, require the active control and observe growth in played media ranges. They do not establish uninterrupted audible playback or physical microphone quality.

A separate offline browser run compared the original and revised Web entry at 1152 × 688. After two non-bubbling scroll events and a blur checkpoint, the earlier page restored offsets (0, 0) and the revised page restored (128, 570). The stored answer, active question and deadline remained unchanged. No scroll-specific writes were added. Last-saved positions are pixel offsets and can move relative to the text after reflow.

## Alpha.4 candidate

The [same-size comparison](visual-variants.md) covers separate public interface families, scrollbar variants and compact views. It records region-specific pixel differences and remaining deviations. See [motion](motion.md) for the jump alignment regression.

- A local Apple silicon test build completed 14 isolated native phases at 1280 × 800 and two compact phases at 810 × 501. It exercised source review, a four-track paper, a practice section, accelerated strict sections, interruption and reopening, revision isolation, legacy migration and manual feedback. The test injected synthetic files through the UI. Export interception, simulated device acknowledgement and scripted time do not establish system dialog, real audio or elapsed exam performance. A compiled universal binary was inspected. Intel execution remains unverified.
- Offline Chromium exercised the library, authoring and grading downloads, two-attempt isolation, failed imports, opening a previous revision, reload and strict expiry. A four-track legacy paper of 8,841,793 bytes exposed a WebKit Blob write failure. A targeted retry as text passed on both local file and loopback origins. Storage limits and data eviction remain browser dependent.
- Synthetic review tests reject mismatched attempts, inadequate citations and unsupported audio claims. Text-only speaking results withhold fluency, pronunciation and overall bands. One-character quotations and very short audio triggered revisions to the checks. A signal test cannot identify spoken words. The browser's microphone test uses synthetic input. No fresh live-provider or human-recording result is claimed.
- New native icons were rendered twice and compared locally. Windows executable icon inspection and application smoke checks have different scopes. The Windows bridge tests on macOS included the 160 MiB limit and rejection one byte over it.

### Physical Windows follow-up for alpha.3

A Windows 10.0.26300 AMD64 check of the released alpha.3 ZIP reported matching SHA-256 `49abab4c6af3fc632062f1a419d93da672263310ee40a460e515ddd87cc9195a` and product version `0.1.0+0c7036bd0d0df988367a88732f816c09910fb8e6`. A hidden-window smoke run exited 6 without a stage label. A visible isolated retry exited 0 at 1427 × 904 CSS px, header 56, footer 53, reading panes 714 and 712, initial writing height 193. The cause of the hidden result remains open. New smoke diagnostics record fixed stage names, focus and visibility. Neither run is evidence of a full real-time sitting on a later build.

## Alpha.3 release and real-time follow-up

The [public alpha.3 release](https://github.com/RC-9246/OIRP/releases/tag/v0.1.0-alpha.3) targets [0c7036b](https://github.com/RC-9246/OIRP/commit/0c7036bd0d0df988367a88732f816c09910fb8e6). ZIP digests from the [main build](https://github.com/RC-9246/OIRP/actions/runs/52073222878) and [release jobs](https://github.com/RC-9246/OIRP/actions/runs/52073647325) matched the three public downloads and their checksums. All 34 deployed files matched the Web ZIP. The downloaded Mac kit built locally on Apple silicon. An ordinary alpha.2 to alpha.3 upgrade retained two synthetic writing responses, their separate word counts, the flag and the running clock. Separate isolated WebKit test builds recovered a saved attempt after forced termination, rollback and re-upgrade. These results cover committed data only.

An **earlier Mac development build** ran the 152-minute strict test in real time, with muted playback and a simulated headphone prompt. The final screen appeared at 9,121.327 seconds. The deadlines, four warning observations and scripted scores were correct. The longest observation gap was 1,614.646 seconds. The test missed the two-minute check screen, first observed Reading at 3,053.135 seconds instead of around 1,920 seconds and recorded a forward audio resynchronisation. Continuous playback **failed**. The observation gap does not establish how long the audio was missing.

The old script printed PASS because it checked the final time and peak media positions without checking interruptions or every phase. The [revised observer](../tests/realtime-evidence.cjs) now fails on interruptions, observations more than five seconds apart, missing or late phases and warnings, incomplete tracks or unexpected play calls and rates. Five seconds is a test sampling tolerance, never an extension of the exam. The [regression](../tests/realtime-evidence.test.cjs) replays the measured timing anomaly and checks the reporting path with a simulated clock. A new unaccelerated device run is still required. The alpha.3 tag predates this test change.

## Compact layout and review follow-up

At 810 × 501 CSS pixels with extra large text, the old navigation covered part of the writing counter. At smaller heights it could cover the editor. In narrow or short windows the arrows now share the bottom strip. At 360 px high or less, scroll to the footer while the timer stays visible. These are OIRP accommodations for small displays.

In Chromium, two sets of 280 layout checks passed with overlay and space-reserving scrollbars, plus 24 scripted flows using a simulated host. A separate Apple silicon WebKit test typed 396 synthetic words at five window sizes from 446 × 265 through 972 × 633, changed tasks and retained the response and unobstructed count. At 1280 × 800 the sampled 29 rectangles and eight sets of motion properties in Chromium remained unchanged from alpha.2. Physical display tests remain open.

The result page once kept showing the previous AI setting after a change in the top bar. The [browser regression](../.github/scripts/web-recovery.cjs) now changes it twice, checks the button text and verifies that no request is sent on cancellation. [Result tests](../tests/review.test.cjs) also change language and reopen a result during an in-flight synthetic review. The transcript draft stays in the live session and the pending action stays disabled until completion. A full restart cannot determine whether an earlier provider finished. Check the provider before resubmitting. See also the [General Training and transcript comparison](../calibration/README.md#general-training-and-transcript-follow-up).

## Alpha.2 evidence

The [public alpha.2 release](https://github.com/RC-9246/OIRP/releases/tag/v0.1.0-alpha.2) targets [3fbf82e](https://github.com/RC-9246/OIRP/commit/3fbf82e3b71222cdea179a6e132f744167e69a30). The three [main builds](https://github.com/RC-9246/OIRP/actions/runs/52068013241) and [release rebuilds](https://github.com/RC-9246/OIRP/actions/runs/52068800421) produced matching ZIP digests. A public download check verified all three kits, the three checksum files, archive integrity, licences and the authored web assets. All 34 deployed site files matched the Web kit. The Mac kit built on Apple silicon. No commercial signing certificate was used.

One 32-minute Listening run in a deliberately hidden Mac test window finished in 1,920.986 seconds, reached review at 1,800.969 seconds and marked the submitted sample correctly. The longest observed gap was 9.980 seconds. The muted media clock needed forward resynchronisation. This run **failed the uninterrupted playback condition** even though all four files reached the end. Keep the test visible. A separate offline Chromium interview ran for 775 seconds with a synthetic microphone and a local test voice bridge. All three parts replayed, one WAV export matched the expected size and no recording returned after reload. Neither test establishes hardware sound quality.

On the Mac development machine, 154 shared checks passed with real local WAV fixtures, including a Swift transport fixture that sends only synthetic material to two test responders. The new [deadline suite](../tests/exam-boundary.test.cjs) covers stale drops and dialogs, atomic swaps, track changes, keyboard focus, warnings and reduced motion. Isolated WebKit and Chrome confirmed a stationary passage while scrolling the answer pane. [Motion measurements](motion.md) describe the reference and remaining differences.

A two-tab test exposed silent loss of an earlier answer. With Web Locks, only one browser tab can write. In desktop Chromium, a second tab recovered both answers offline after closing the owner. A separate disposable-renderer crash test recovered the last committed answer. A fresh browser profile saw no previous session. Enabling AI, then cancelling by button or Escape, did not send any request. Unsupported older browsers still need a single tab.

The earlier [alpha.1 release](https://github.com/RC-9246/OIRP/releases/tag/v0.1.0-alpha.1) used [beda35f](https://github.com/RC-9246/OIRP/commit/beda35ffebaafb157149a4f89c17c4962286f1cb). [All three checks](https://github.com/RC-9246/OIRP/actions/runs/52055322208) and the [release rebuild](https://github.com/RC-9246/OIRP/actions/runs/52055545642) succeeded. The three kits and three checksum files were downloaded and compared against GitHub's recorded digests. The Windows job ran the published x64 entry point on a hosted Windows runner. On Apple silicon the installed Mac app launched via Finder and retained both synthetic essays, the review flag and the running deadline through a quit and relaunch.

A separate Chromium import exposed a storage error for a 105,883,484-byte Unicode paper with four locally prepared WAV tracks. After switching large paper records to UTF-8 blobs, the same import, offline reload, byte-for-byte check and playback passed. Older string records remain readable. See [Web recovery](web.md).

### Clock and General Training

During a real-time run of the earlier Mac candidate the background web view stopped reporting progress during Listening. After returning it retained the correct Reading deadline. That attempt cannot demonstrate uninterrupted audio. A native timer now asks the same deadline logic to recheck the time once a second in strict mode. A WebKit check suppresses the exam's JavaScript interval, then verifies expiry and answer retention using an accelerated clock. OS suspension can still interrupt sound. Keep the device awake and the window in view for an uninterrupted test.

The [Bellhaven pilot](../web/bellhaven.js) uses the same Listening and Speaking materials as Harbour. Its original Reading text has 2,194 words excluding labels and titles. A blind solve matched all 40 reading keys. A separate Chromium session imported the paper with four silent 450-second WAVs, reloaded offline, answered all 80 objective items correctly through their controls and switched between the letter and essay. The initial 14-item footer clipped its last number by 20 px at 1280 × 800. After the change, five initial viewport checks from 810 × 501 to 1440 × 900 showed no clipping or dropdown overlap. Difficulty, live audio and timing still need human checks.

### Physical Windows baseline

A separate operator tested the public alpha.1 x64 download on a physical Windows PC. Its SHA-256 was `33a5169ebb48286d0b57217c42b1c7a2849c992c64668ebb80b25e7c7a5d6694`. The isolated smoke command returned 0. In an ordinary new profile the operator reviewed and submitted one marked Reading answer (1/40), switched between two sample essays (10 and 12 words), completed a headphone check and paused, resumed and submitted a practice Listening section. The Speaking test stopped at the microphone prompt. No environmental sound was recorded.

At 810 × 501 CSS pixels, the section buttons extended below the window. A local Chromium reproduction placed the English buttons' bottom edge at y = 598. Alpha.2 scales the initial outer window to monitor DPI and adapts the launcher at short desktop heights. The [browser check](../.github/scripts/browser.cjs) exercises 16 combinations of size, language and mode. [Window tests](../windows/Checks/Program.cs) include 100%, 125%, 150%, 175% and 200% scaling. This change still needs a repeat launch on the same PC. The first run supplies no evidence of a full timed sitting, microphone quality, AI scoring or the next version's installation.

## Initial baseline

This record covers the initial local development build. See the [requirement matrix](official-matrix.md), [visual sources](reference.md), [upstream evaluation](upstream.md) and [calibration data](../calibration/README.md). GitHub Actions reports are separate from these local results.

| Area | Evidence collected | Limits |
|---|---|---|
| Shared core | 124 Node checks passed without skips using locally generated WAV tracks. Includes scoring, all 80 answer positions, imports, notes, timelines, browser and native bridges. | Tests with silent media or a different OS can skip platform-specific cases. |
| macOS | The isolated AppKit/WebKit build launched from its entry document, decoded four 450-second tracks, passed 22 screen captures, strict Listening → Reading → Writing, automatic submission and a paused practice test. | The test advanced the clock, muted media and simulated speaking devices. No uninterrupted 152-minute human sitting or real microphone assessment. |
| Windows | Self-contained .NET 10 Windows x64 build cross-compiled to a PE32+ GUI application. 65 .NET checks passed locally, plus the shared JS bridge checks. | A hosted smoke run, when green, still leaves physical Windows microphone, speakers, monitor scaling, DPAPI and WebView2 setup to verify manually. |
| Web | A real headless Chromium session opened the built site, captured synthetic audio with AudioWorklet, observed a refused CORS preflight with no POST, reloaded offline with the original deadline and typed answer, then expired the attempt. Cache contents matched static assets before and after. | Synthetic input and simulated expiry. Local speech depends on installed voices. Background throttling, quota, cross-origin policy and permission prompts vary. See [Web limits](web.md). |
| Questions | Independent solves of the original Reading text and Listening transcript each matched the final 40 keys after ambiguous items were revised. Four M4A and four WAV import tracks round-tripped byte for byte. | Transcript solve cannot establish voice intelligibility. The initial release had one original Academic paper. Bellhaven was added later. |
| Speaking | Simulated short and long answers, missing devices and delayed capture. Sixty virtual interviews took 12:04–13:02. | Scripted examiner and turn rules. No unconstrained human discussion or tested real-speaker grading. |
| AI | Two loopback services received synthetic requests through the actual macOS HTTP client. Checks include malformed replies, redirects, errors, conflicting scores, missing evidence and three synthetic WAV payloads. A third independent model reviewed three original essays blind. | No private provider key was available in this build session. No production provider or human-labelled pronunciation accuracy has been validated. The three writing reviews agree on 9/12 criterion ratings. |
| Distribution | Five archive/site checks passed. Local ZIPs were reopened and their checksums verified. No pre-generated system voices ship in the public kits. | No Apple notarisation or Windows Authenticode certificate. See current [Actions](https://github.com/RC-9246/OIRP/actions) and [Releases](https://github.com/RC-9246/OIRP/releases) for hosted status. |

## Hosted and production checks

The [three-platform run](https://github.com/RC-9246/OIRP/actions/runs/52053051184) on [922e9b4](https://github.com/RC-9246/OIRP/commit/922e9b48a51e733d432b1a82b431a2689327cde7) passed on macOS arm64, Windows x64 and Linux with Chrome. Its Windows job launched the published executable and exercised English voice preparation, four 450-second track loads, DPAPI key isolation with a synthetic value, writing edits, pause and a saved practice attempt. Platform-specific suites differ. The Mac job passed 123 Node checks and skipped one. Windows and Web each passed 117 and skipped three.

The local production Mac app opened at the exam desk. Start remained disabled until its headphone sample completed. The public [Pages deployment](https://github.com/RC-9246/OIRP/actions/runs/52053256084) served the client. A seven-word synthetic answer survived a real reload while the deadline continued. That check also uncovered a delayed dialog close event swallowing confirmation of a discard. A repeatable Chrome regression failed before the fix. The local Chrome and WebKit checks now exercise both cancelling and confirming after the Options menu closes.

## Earlier layout measurements

The table records the earlier Mac build. See the [newer comparison](visual-variants.md#writing-grouped-answers-and-review) for the current desktop editor, grouped controls and review. The foreground Mac regression exercised 22 screens with accelerated time and simulated audio input. A separate background check failed the focused Reading field transition assertion. Keep this as a limitation when checking a window that lacks operating system focus.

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

本地开发分支已复测静音和重复音轨拦截、保留其他科目的练习入口、成绩保存失败后的本地重试，以及离线更新期间的作答和草稿保留。评分接口使用固定的合成回复，未验证模型准确度。早期 Chromium 和 Mac 均按时完成 152 分钟听读写。Chromium 第 2–4 段各漏掉不足 0.1 秒的开头，Mac 出现两次中断，均不满足收紧后的连续播放条件。另一次 32 分钟 Mac 测试发现约 1.25 秒尾音未播。修复后在独立的临近结束存档中实测第四段从 441.548 秒播放至 450 秒。该结果只验证这一段的恢复。修复后的两次独立开发版复测均正常收卷，四段播放记录完整且没有中断。Web 使用静音播放，Mac 使用数字静音文件，仍需在最终版本上实听。

Alpha.3 的三端公开下载包与主分支构建、独立发布任务及校验文件一致。Mac 正常升级保留两篇合成答卷、标记和原截止时间。较早开发版的 152 分钟联考虽按时收卷，但出现一次音频向前同步，漏掉检查时间的画面。旧脚本误报通过，现已增加中断、各阶段时点、采样间隔和提示的失败判定。仍需在目标设备上按自然时间重跑。

Alpha.2 在本地通过 154 项共享回归、65 项 .NET 原有检查、58 项窗口布局检查及 14 项打包与证据检查。Mac 测试使用真实 WebKit 和四段本机合成音轨，计时加速，口试设备模拟。Windows 实机 Alpha.1 已验证新配置启动、单题阅读标记与提交、双题写作计数及听力练习暂停恢复。口语仅进入授权页。新窗口尺寸还要在相同设备复测。浏览器实测断网刷新恢复、原截止时间、自动交卷、合成麦克风和跨域拒绝。29 个界面锚点共比对 105 个数值，其中 102 个一致，其余相差 1 像素。该结果只覆盖所列公开练习界面与指定尺寸。考场版本、真人口语、真实云服务、连续全时长及评分准确度尚未验证。
