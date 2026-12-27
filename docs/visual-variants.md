# Which screens did we measure?

[Official sources and test cases](official-matrix.md) · [Motion traces](motion.md) · [Historical interfaces](reference.md) · [Release decision](release-gate.md)

OIRP is independent and unofficial. The library, language switch, score reports and launcher are OIRP screens. Start a section and enter the test to compare its controls. We cannot verify a 1:1 match to software at a test centre.

## Public reference set

On 27 December 2026 we opened the [IELTS Academic](https://ielts.org/take-a-test/preparation-resources/sample-test-questions/academic-test) and [General Training samples](https://ielts.org/take-a-test/preparation-resources/sample-test-questions/general-training-test) and the [IDP familiarisation](https://ielts.idp.com/about/ielts-familiarisation-tests) players. We used public screens without registration or submission. Demo timing, highlighting and note functions differ from the real test. No official screen image, code, audio or task is redistributed here.

| Screen and source | What we could observe | OIRP and remaining differences |
|---|---|---|
| Identity, instructions and headphones · [mainland test day](https://www.chinaielts.org/book-ielts/test-day/process-ielts) | Instructions describe separate credentials by subject, identity check, settings, a sound check, start, hide and resume. | Local identity, instructions and a sound check. No real credential, proctor unlock, identity service or remote invigilation. A continuous strict exam advances without permitting a timed break. |
| [Listening](https://demo-ielts.inspera.com/player/?assessmentRunId=131012334&context=exam) | Wide panel, volume and navigation, single-word answer boxes about 104 × 22.39 CSS px at default size. | Original material and local playback. Practice exposes separate controls. Strict mode has a deadline, one-way playback and automatic submission. Hardware, OS suspension and background continuity remain separate checks. |
| [Reading](https://demo-ielts.inspera.com/player/?assessmentRunId=131013388&context=exam) · [notes](https://ielts.inspera.com/player/?assessmentRunId=189731313&context=exam) | Independent scrolling, near-equal split, 36 px grip, 13 px radio buttons, text blanks 144 × 22.39 px. | Updated grip, text fields and footer. Text depends on the paper. Small windows dock arrows to avoid covering responses. |
| [Matching features](https://ielts.inspera.com/player/?assessmentRunId=189732026&context=exam) · [GT](https://ielts.inspera.com/player/?assessmentRunId=189733329&context=exam) · [map](https://ielts.inspera.com/player/?assessmentRunId=189695339&context=exam) | 4 × 5, 4 × 3 and 3 × 8 radio grids. Cells allow the same column in different rows. Tab moved focus. ArrowRight changed the selected cell. | Short shared feature lists without blanks use a grid. Other banks, including map exercises, retain alternatives. A synthetic 4 × 5 grid at the same panel width matched the rounded rectangles of 20 radio controls. OIRP also allows Delete or Backspace to clear. |
| [Summary](https://ielts.inspera.com/player/?assessmentRunId=189699146&context=exam) · [endings](https://ielts.inspera.com/player/?assessmentRunId=189730855&context=exam) · [tables](https://ielts.inspera.com/player/?assessmentRunId=189698337&context=exam) · [multiple answers](https://ielts.inspera.com/player/?assessmentRunId=189731586&context=exam) | Public examples include inline drop slots, ArrowRight moving a selected chip between slots, two blanks per row and grouped footer numbers. | Drag, keyboard and select controls are available. Chip movement, grouping and field positions vary by question renderer. Screen reader shortcuts and exact grouped navigation need further checks. |
| [Writing](https://demo-ielts.inspera.com/player/?assessmentRunId=131013741&context=exam) · [single task](https://ielts.inspera.com/player/?assessmentRunId=205993150&context=exam) | Left-aligned tabs, an inactive blank count, green tick and upper rule for answered work. Review changes when both tasks have text. | Progress follows input immediately. The counter follows whitespace in ten synthetic trials, including slash, dash and punctuation cases. This describes the display. Answer limits and assessment evidence still count lexical tokens. No inference about examiner policy. |
| Header, options and notes | Full player had a notes control. Individual exercises varied. Menu, focus, size, contrast and notes reflow were observed. | Independent symbols and identity. Notice, connection, modal focus and note editing may differ. Escape was inconclusive in two single-exercise observations. |
| Timing, flagging and submission · [BC Hong Kong](https://www.britishcouncil.hk/en/exam/ielts/prepare/ielts-computer-familiarisation-test) | The early-finish control belongs to familiarisation. Timed regional instructions describe warnings at 10 and 5 minutes in Reading and Writing. | Retain warnings, review flags and automatic expiry. Early submission is limited to practice. Public untimed examples cannot prove the exact timer, warning animation or lock screen. |

## Same-size checks

Chromium 159.0.8154.6 on Apple silicon, DPR 1, 100% zoom. We compared settled screens from the same renderer at 1280 × 800 and 1427 × 904. We repeated the measurements with visible and hidden scrollbars. The 972 × 633 and 810 × 501 checks cover space constraints. Matching a Windows window size in Chromium gives no evidence about WebView2 scaling. A second reviewer separately inspected the two full players and the per-task examples.

At 1427 × 904 with hidden scrollbars the Reading instruction box measured (16, 72, 1394, 72). The split handle was (696.5, 489.5, 36, 36) vs a previous local y of 480.5. Next measured (1339.11, 760.81, 55.89, 55.19) vs the local (1339, 761, 56, 55). The new writing field starts at (732.5, 216) with width 638.5 or 621.5 depending on scrollbar space. The native Mac layout retains a fixed lower gutter to account for WebKit scrollbar differences. The starting height is 193 px, compared with 188 on a fresh public load and 186 after resizing. OIRP limits growth to keep the count and navigation visible. The sample expanded much further on a 600-word answer. At 810 × 501 the compact layout starts the field at y=96 while the sample kept y=216.

The table compares fixed, unscaled areas of the original and revised local builds to the same public screen. For each rectangle we averaged the absolute difference of each red, green and blue channel over all its pixels. Units run from 0 to 255, lower is closer. The footer uses the entire bottom 53 rows. The grip region is 36 × 58 at (floor(width / 2) − 17, height / 2 + 25). These are local measurements, sensitive to rendering, text and scrollbars. They cannot give a whole-screen similarity percentage.

| Rectangle | 1280 × 800 before → after | 1427 × 904 before → after |
|---|---:|---:|
| Reading footer | 6.246 → 1.320 | 7.084 → 1.203 |
| Writing footer | 5.395 → 1.034 | 5.050 → 0.928 |
| Split grip, hidden bars | 39.004 → 4.771 | 36.995 → 4.731 |
| Reading grip, visible bars | 17.451 → 7.517 | 16.249 → 7.478 |
| Writing grip, visible bars | 33.488 → 24.842 | 18.314 → 10.832 |

## Film and screenshot variants

The [British Council China introduction](https://www.chinaielts.org/about-ielts/computer) embeds [a 155-second film](https://assets.ielts.chinaielts.org/api/assets/ielts-cms/9a6d1452-faf6-439d-b003-560bd1bf5417). It is a 1920 × 1080 edit at 25 frames per second. A calendar shows April 2026. The publication date, inset scale and software version are unknown. The clock jumps between edits.

- 00:31–00:36 shows independent scrolling, candidate details above a countdown, pink header and an outlined finish control.
- 00:39.08–00:39.12 shows a selection followed by a vertical four-row menu near the pointer. Clear actions are grey. The first row appears blue with white text at 00:39.52–00:39.64. The selected area turns yellow by 00:39.68 and the menu disappears by 00:39.72. OIRP implements the right-click variant alongside a selection toolbar with underlining. Clear all requires confirmation and keeps notes, answers and flags. The recording does not establish the scope of deletion, easing or a required delay.
- 00:49 displays the count on the left under a resizable writing area. The full public practice player places it on the right. OIRP follows the latter.

The [legacy China tutorial](https://www.chinaielts.org/about-ielts/computer/guide) and [IDP Vietnam article](https://ielts.idp.com/vietnam/prepare/article-tips-for-ielts-on-computer-effectively) also show a dark header or central timer, question tiles and floating notes. The Vietnam article dates from 2022 with a 2026 update. Its screenshot build date is unknown. The [2025 video](https://www.youtube.com/watch?v=4_dCncUPBO4) exposed chapters only in this session. No frames from it were used. [JSAF keyboard guidance](https://jsaf-ieltsjapan.com/ielts/cdielts/keyboard/) supports conventional editing keys. Platform-specific shortcuts, actual centre software and assistive technology remain open.
