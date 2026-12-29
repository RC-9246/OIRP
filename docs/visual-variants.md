# Which screens did we measure?

[Official sources and test cases](official-matrix.md) · [Motion traces](motion.md) · [Historical interfaces](reference.md) · [Release decision](release-gate.md)

OIRP is independent and unofficial. The library, language switch, score reports and launcher are OIRP screens. Start a section and enter the test to compare its controls. We cannot verify a 1:1 match to software at a test centre.

## Moving a word between answers

The [summary](https://ielts.inspera.com/player/?assessmentRunId=189699146&context=exam) and [sentence endings](https://ielts.inspera.com/player/?assessmentRunId=189730855&context=exam) linked from [IELTS Academic samples](https://ielts.org/take-a-test/preparation-resources/sample-test-questions/academic-test) both returned a replaced choice to its original place. Tests on 28 December 2026 used Chromium 159.0.8154.6 on macOS at 1280 × 800, 100% zoom, DPR 1. We observed 79 pointer, keyboard and navigation states and checked four earlier radio matrix states. The [features matrix](https://ielts.inspera.com/player/?assessmentRunId=189732026&context=exam) allowed selections in the same column across rows. Those are separate interactions.

| State | Public sample observation | Local coverage |
|---|---|---|
| Empty box | Summary 94 × 27 and ending 493 × 27 CSS px. Dashed border 2 px #418ec8 when active and 1 px #333 otherwise. | The regular field is 27 px tall. Width depends on the longest original choice and the available pane. Local labels, line breaks and exact positions differ. |
| Drag | Source at 30% opacity. A filled target dimmed the existing word. Unavailable words kept their places in the bank. | Drag into an empty or occupied slot, return a word to the list, navigate, review and reload. A cancelled drag keeps the earlier answer. |
| Keyboard | Arrows moved a focused word through vacant boxes. Passing the end, Delete and Backspace returned it. Tab changed focus. | [Browser exercises](../.github/scripts/web-word-bank.cjs) and [boundary cases](../tests/exam-boundary.test.cjs). Old v1 choices keep their original annotation offsets. |
| Compact window | The public desktop player does not establish an appropriate phone layout. | Preserve the active field and as many options as fit. Compact endings can put the bank first. A touch pointer can access the occupied native picker. |

The [authoring rule](papers.md) is explicit. The original OIRP summaries and endings use movable words. Letter-box exercises retain swaps between filled boxes. Restrictions on new copies in Listening come from the authored instructions. We have no evidence that every live test centre enforces these rules in its interface. Real assistive technologies, physical touch and native Windows pointer capture remain open.

## Writing, grouped answers and review

On 28 December 2026 we measured the public players again with Chromium 159.0.8154.6, 100% zoom and device scale 1. No examination answers were submitted. The comparison used the same synthetic input, engine and window size on both sides.

**Writing.** The [full Writing sample](https://demo-ielts.inspera.com/player/?assessmentRunId=131013741&context=exam) started with nine lines, 12 px padding and a 1 px border. At 1280 × 800 the blank editor measured (659, 216, 565, 188). At 1427 × 904 it measured (732.5, 216, 638.5, 188). The regular font used 18 px per extra line. OIRP now grows the field inside the answer pane at desktop sizes, accounts for wrapping on resize and leaves space for the floating arrows. Compact windows keep an internally scrolling field. Switching tasks retains each selection and scroll position within the current sitting. Browser undo history across task changes is unverified.

We compared thirteen states at each size, including empty, short, eight to 32 lines, a 600-word synthetic response, two extra words, task switches and deletion. In revision `072ca96`, all 26 field dimensions and 20 of the 26 positions matched. The six differences involved scrolling after filling many lines or returning to earlier work. OIRP exposes the count at the end of new text and preserves the position on return. These choices can scroll the pane earlier or farther than the sample. The public regional film also has another counter location.

| Fixed region | 1280 × 800, prior → revised | 1427 × 904, prior → revised |
|---|---:|---:|
| Empty field and count | 2.1674 → 0 | 2.0811 → 0 |
| Focused one-line field and count | 3.3747 → 0 | 3.2472 → 0 |
| Twelve-line field and count | 1.9326 → 0.0001 | 1.8159 → 0.0001 |
| Answer pane after typing the two extra words | 49.7789 → 0.0968 | 46.9003 → 0.0748 |

These are mean absolute RGB channel differences on a 0–255 scale against the supplied public practice view. The baseline is `513dd80`. The field rectangle starts two pixels above and to the left of the public field's floored origin. Its dimensions are the rounded-up field width plus four and field height plus 43. The pane starts at (floor(width / 2) + 2, 160) with size (floor(width / 2) − 3, height − 213). Each region is compared at native size. A zero means identical sampled pixels in that region on this run. It cannot establish whole-screen or exam-centre equivalence.

**Multiple answers.** In the [short Reading sample](https://ielts.inspera.com/player/?assessmentRunId=189731586&context=exam) and [full Reading player](https://demo-ielts.inspera.com/player/?assessmentRunId=131013388&context=exam) a choose-two range has one navigation button. Three adjacent pairs reduced a 13-mark part to ten stops. Single- and double-digit pairs measured 38.70 × 26.78 and 56.50 × 26.78 px. One choice counts toward the part total. Both are needed for a green completion rule. The local player now disables unused boxes at the maximum. Space deselects and restores them. Tab can move to the next group. Each question retains its original mark and review number. [Regression tests](../tests/group-navigation.test.cjs) cover old flags and continuation across groups and parts.

**Review.** Both full players retained the header and collapsed all parts into the footer. Previous returned to the final part. The top action at 1280 × 800 measured (927, 79, 117, 42). OIRP uses that position for a return action, keeps a timed status and adds explicit numbered jumps with accessible answered and flagged states. The [British Council](https://www.britishcouncil.hk/en/exam/ielts/prepare/ielts-computer-familiarisation-test) distinguishes early navigation in familiarisation from the real test. Strict review cannot finish a section early. Entering review keeps the deadline and playback. A separate short audio test verified that a 270 px scroll offset survived an automatic part change while the pane was hidden. See the [review exercise](../.github/scripts/web-exam-review.cjs) and [deadline tests](../tests/exam-boundary.test.cjs).

### Moving to another passage and reaching the last question

On 28 December 2026, at 1280 × 800 CSS px, DPR 1, Chromium 159.0.8154.6, we observed the [full Reading demo](https://demo-ielts.inspera.com/player/?assessmentRunId=131013388&context=exam) and the [short grouped exercise](https://ielts.inspera.com/player/?assessmentRunId=189731586&context=exam). Only control states were recorded. Both players were taken offline before testing the final navigation arrow. No attempt was submitted.

| Action | Public observation | OIRP |
| --- | --- | --- |
| Next from 13 or 26 | The next part began at 14 or 27. Both scroll offsets became zero. Focus stayed on Next. | Match on the original Academic paper at the reference size. In a short window, scroll enough to reveal the first answer. |
| Previous from 14 or 27 | Focus stayed on Previous. Passage at top, answer pane at its end. | Keep Previous focused, reset the passage and bring the last answer into view. The exact offset depends on the last group. |
| Visit a Part tab again | A passage previously scrolled by 201 px returned to that offset. | Retain the passage bookmark across arrow navigation and local recovery until the reader scrolls again. Preserve existing tab restoration for other visits. |
| Last Next | Click entered review in both samples. Enter did so at 40 in the full sample. Next was then disabled. | Reading now opens timed review at 40, including an ending range. The strict section stays open until expiry. The public player left focus on the page body. OIRP focuses Back to give keyboard users a visible return target. |
| Footer check | Direct entry kept focus on the check. Previous returned to 40 in the full sample. | Same focus and return for the full Reading layout. The standalone variant had no active number on return. |
| Normal colours | Previous #4c4c4c, hover #434343. Next black, hover #262626, disabled #ddd. Review selected #333, hover #262626. No measured transition. | Applied to Reading at normal contrast. Inverse colours and large controls remain available. |

The [offline browser test](../.github/scripts/web-reading-edges.cjs) exercises both a desktop and a short window. The [clock tests](../tests/exam-boundary.test.cjs) additionally cover 1 ms before expiry and the exact boundary. These observations do not establish Listening navigation, a live test centre's controls or a right to finish early.

### Reading in short windows and keyboard focus

Mac WKWebView at 1427 × 904 previously reserved a 17 px strip above the footer. After removing it and setting the Reading heading line height, the answer pane grew from 673 to 691 CSS px. The divider grip moved from y 480.5 to 489.5. With Notes open and closed, the header, instructions, two panes, grip and footer matched the reference below. At 1220 × 576 the grip moved from 352.5 to 352. At 1280 × 800 the grip sits at 437.5 in the variant with no horizontal bar. The historical layout check uses a visible bar and reports an 8.5 px difference against its y 429. Keep those configurations separate.

On 28 December 2026 we measured the [public Reading player](https://demo-ielts.inspera.com/player/?assessmentRunId=131013388&context=exam) in Chrome 159.0.8154.112 on macOS arm64, DPR 1. We went offline after loading the public view. We recorded control rectangles and colours without collecting the sample text or submitting answers.

- At 1427 × 904, the header, instruction panel, divider grip, right pane and footer matched the public rectangles both with and without Notes. These ten anchors do not measure whole-screen fidelity.
- At 1220 × 576, the instruction panel moved from (14, 64, 1192, 59) to the measured (16, 72, 1187, 72). The grip moved from y 310 to y 352. The answer pane ends at the top of the footer. Next stays docked at y 527 instead of floating at about y 432. In the floated trial, buttons covered answer controls in both original papers.
- When there is room for floating arrows, extra space beside a matching grid keeps the rightmost radio columns visible. Recheck after jumping to Academic Reading question 18 at 1427 × 904.
- In OIRP, Notes overlays the paper up to 850 px wide. Opening it transfers focus into the panel. Esc returns to Notes. Leaving it to navigate reveals the target. The public player narrowed its answer pane to 253 px at 810 × 501. OIRP keeps the 403 px answer pane beneath the temporary overlay. Verify keyboard focus when resizing across 850 px.

The [offline navigation probes](../.github/scripts/web-reading-edges.cjs) check both layouts, range focus, saved answers, flags and the original deadline. Browser automation does not establish physical keyboard or test-centre behaviour.

## Public reference set

On 27 December 2026 we opened the [IELTS Academic](https://ielts.org/take-a-test/preparation-resources/sample-test-questions/academic-test) and [General Training samples](https://ielts.org/take-a-test/preparation-resources/sample-test-questions/general-training-test) and the [IDP familiarisation](https://ielts.idp.com/about/ielts-familiarisation-tests) players. We used public screens without registration or submission. Demo timing, highlighting and note functions differ from the real test. No official screen image, code, audio or task is redistributed here.

| Screen and source | What we could observe | OIRP and remaining differences |
|---|---|---|
| Identity, instructions and headphones · [mainland test day](https://www.chinaielts.org/book-ielts/test-day/process-ielts) | Instructions describe separate credentials by subject, identity check, settings, a sound check, start, hide and resume. | Local identity, instructions and a sound check. No real credential, proctor unlock, identity service or remote invigilation. A continuous strict exam advances without permitting a timed break. |
| [Listening](https://demo-ielts.inspera.com/player/?assessmentRunId=131012334&context=exam) | Wide panel, volume and navigation, single-word answer boxes about 104 × 22.39 CSS px at default size. | Original material and local playback. Practice exposes separate controls. Strict mode has a deadline, one-way playback and automatic submission. Hardware, OS suspension and background continuity remain separate checks. |
| [Reading](https://demo-ielts.inspera.com/player/?assessmentRunId=131013388&context=exam) · [notes](https://ielts.inspera.com/player/?assessmentRunId=189731313&context=exam) | Independent scrolling, near-equal split, 36 px grip, 13 px radio buttons, text blanks 144 × 22.39 px. | Updated grip, text fields and footer. Text depends on the paper. Small windows dock arrows to avoid covering responses. |
| [Matching features](https://ielts.inspera.com/player/?assessmentRunId=189732026&context=exam) · [GT](https://ielts.inspera.com/player/?assessmentRunId=189733329&context=exam) · [map](https://ielts.inspera.com/player/?assessmentRunId=189695339&context=exam) | 4 × 5, 4 × 3 and 3 × 8 radio grids. Cells allow the same column in different rows. Tab moved focus. ArrowRight changed the selected cell. | Short shared feature lists without blanks use a grid. Other banks, including map exercises, retain alternatives. A synthetic 4 × 5 grid at the same panel width matched the rounded rectangles of 20 radio controls. OIRP also allows Delete or Backspace to clear. |
| [Summary](https://ielts.inspera.com/player/?assessmentRunId=189699146&context=exam) · [endings](https://ielts.inspera.com/player/?assessmentRunId=189730855&context=exam) · [tables](https://ielts.inspera.com/player/?assessmentRunId=189698337&context=exam) · [multiple answers](https://ielts.inspera.com/player/?assessmentRunId=189731586&context=exam) | Public examples include inline drop slots, ArrowRight moving a selected chip between slots, two blanks per row and grouped footer numbers. | Drag, keyboard and select controls are available. Chip movement, grouping and field positions vary by question renderer. The new multiple-answer ranges are measured above. Screen reader shortcuts still need device checks. |
| [Writing](https://demo-ielts.inspera.com/player/?assessmentRunId=131013741&context=exam) · [single task](https://ielts.inspera.com/player/?assessmentRunId=205993150&context=exam) | Left-aligned tabs, an inactive blank count, green tick and upper rule for answered work. Review changes when both tasks have text. | Progress follows input immediately. The counter follows whitespace in ten synthetic trials, including slash, dash and punctuation cases. This describes the display. Answer limits and assessment evidence still count lexical tokens. No inference about examiner policy. |
| Header, options and notes | Full player had a notes control. Individual exercises varied. Menu, focus, size, contrast and notes reflow were observed. | Independent symbols and identity. Notice, connection, modal focus and note editing may differ. Escape was inconclusive in two single-exercise observations. |
| Timing, flagging and submission · [BC Hong Kong](https://www.britishcouncil.hk/en/exam/ielts/prepare/ielts-computer-familiarisation-test) | The early-finish control belongs to familiarisation. Timed regional instructions describe warnings at 10 and 5 minutes in Reading and Writing. | Retain warnings, review flags and automatic expiry. Early submission is limited to practice. Public untimed examples cannot prove the exact timer, warning animation or lock screen. |

## Earlier same-size checks

Chromium 159.0.8154.6 on Apple silicon, DPR 1, 100% zoom. We compared settled screens from the same renderer at 1280 × 800 and 1427 × 904. We repeated the measurements with visible and hidden scrollbars. The 972 × 633 and 810 × 501 checks cover space constraints. Matching a Windows window size in Chromium gives no evidence about WebView2 scaling. A second reviewer separately inspected the two full players and the per-task examples.

At 1427 × 904 with hidden scrollbars the Reading instruction box measured (16, 72, 1394, 72). The split handle was (696.5, 489.5, 36, 36) vs a previous local y of 480.5. Next measured (1339.11, 760.81, 55.89, 55.19) vs the local (1339, 761, 56, 55). The new writing field starts at (732.5, 216) with width 638.5 or 621.5 depending on scrollbar space. The native Mac layout retains a fixed lower gutter to account for WebKit scrollbar differences. The earlier local field started at 193 px, compared with 188 on a fresh public load and 186 after resizing. The earlier implementation limited growth to keep the count and navigation visible. The sample expanded much further on a 600-word answer. At 810 × 501 the compact layout starts the field at y=96 while the sample kept y=216.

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
