# Changelog

## Unreleased

- Keep focused matching cells and movable words visible after resizing. Restore horizontal table positions on reopening and keep keyboard focus in Notes when a card is deleted.

- Keep the active Reading or Listening answer and question number visible when resizing a window. On narrow screens, the numbers have their own row.

- Keep Reading answers clear of the floating navigation buttons when using Tab or Shift+Tab.

- Keep the last reported word position across a strict Web Listening reload in the same tab. Ignore positions from another part, speech plan or sitting.

- Let Web users retry a failed local voice without reopening the test. Keep the last confirmed cue, answers and original deadline.

- Offer **Enable audio** when a recording stays stuck after a forward correction or a queued browser voice ends immediately. Recovery keeps the original exam deadline. A failed voice replay leaves the practice clock alone.
- Flag gaps in recorded Listening playback when the player reports incomplete ranges at a part change.
- Give Mac Reading the full height above the footer and centre the divider grip in the visible pane.

- Keep the word count visible when a writing answer wraps, including after an input method commits text. Keep the last line visible in compact windows.
- Show unconfirmed results in the review and history screens. Retry local storage without resubmitting the test, recording again or sending another AI request.
- Remove a result and its session recordings only after storage confirms deletion. Keep cancelled test starts out of the timer and history when a local change is delayed.
- Confirm local saves in the practice pause dialog on desktop and Web. Retry a failed write without resuming the clock or replaying audio. A slow save leaves a warning and lets you resume after four seconds.

- Keep answer choices and complete question numbers visible when jumping through Reading on smaller laptops.
- Move single-use summary and sentence-ending words by mouse or keyboard, with notes attached. Returning a displaced word to the list leaves reusable matching questions available.
- Check explicit single-use instructions against option counts and answer keys before a new sitting. Retain the previous controls when resuming older attempts.
- Move review into the test window. Keep contrast, type size, navigation and the original timer. Preserve scroll when Listening changes part during review.
- Use one navigation stop per multiple-answer group, preserve individual marks and disable unused checkboxes when the requested number is reached.
- Grow long Writing responses in the desktop answer pane. Keep the word count clear of navigation and retain the editing position when switching tasks.

- Show pending browser updates on the test desk. Finish the attempt, save drafts and export recordings before closing all OIRP windows to update.
- Keep a short final audio phrase playing within the original deadline. Report missing tails and mark strict attempts reopened after expiry even when all sections are already due.
- Flag fully silent integer PCM recordings and identical Listening files, including in previously checked papers. Keep drafts, previews and the other complete sections available during repairs.
- Protect saved estimates from blank templates, delayed replies, partial replacement and failed second opinions. Find an unsaved review in Results and retry the save without sending answers again. Check explicit task numbers, transcript quotations and recording citations.
- Align the Mac background timer with Listening transitions and silence retired players. An optional [Mac handoff test](docs/validation.md#reproduce-an-early-mac-track-change) checks the start of each recording with digital silence.
- Distinguish incomplete drafts from usable sections and separate current validation errors from notes that still need a human check. Renumbering now carries unique answer references and gap labels along with each question.
- Keep strict Listening open after a failed reload. Recover from an unexpected pause or a blocked start at the original deadline, and flag stalled speech when parts change. Web saves completed phrases to reduce repetition on reload. Exact word position still varies.

## 0.1.0-alpha.6 · Preview

- OIRP now uses [GPL-3.0-only](LICENSE). The [previous MIT licence](licenses/OIRP-legacy-MIT.txt) still applies to OIRP copies through `ded662f`, including Alpha.1–Alpha.5. A [narrow linking exception](licenses/WebView2-exception.txt) covers the unmodified Microsoft WebView2 components. [Third-party terms](NOTICE.md) are unchanged.
- Open the Web desk sooner with parallel script downloads. Try a section on a phone or a full sitting on a computer. Shared entry links can reopen offline after caching, even with a query string.
- Retry a failed offline install or sound check from the same page. Test the opening voice at the selected volume before starting a built-in Listening test.
- Copy instructions or download a language-specific prompt pack with the draft v1 schema. Attach a licensed PDF to your own AI, import its JSON and check each page. OIRP does not send the document to a model or perform OCR.
- Wait for the local save before showing a newly selected paper. An immediate reload can no longer overtake a successful selection. If the save fails, the library stays open for retry.
- Record gaps when strict Listening skips a part or loses a cue between recordings. The [continuity check](docs/validation.md#listening-continuity) also looks at played ranges. Keep the app visible and the device awake. Interrupted playback remains a known issue.
- Added [mixed PDF and external feedback checks](docs/validation.md#pdf-conversion-and-offline-feedback). Keep the original files until you have checked all text, answer keys and media.

## 0.1.0-alpha.5 · Preview

- Fixed the macOS installer stalling while preparing local Listening audio. It renders one utterance at a time and retries a timed-out or temporarily busy voice once. Earlier exam data stays in place.
- Restore the positions of both Reading panes at a saved checkpoint, even when the candidate has stayed in the same part. Recent movements after the last save can be lost. Changing size or zoom may move text.
- Made the Windows check distinguish a background document from a lost active control. Verify actual playback after seeking and detect temporary browser shutdown or profile cleanup failures.

## 0.1.0-alpha.4 · Preview

- Store multiple papers locally, edit one section at a time and link results to the attempted revision. Earlier single-paper imports can migrate. Back up the entire profile before upgrading.
- Check local PDFs, text, charts, PNG diagrams and four listening tracks. Drafts require manual review before exam mode.
- Copy bilingual prompts for paper conversion or assessment. Verify a returned review against the selected attempt before saving. Speaking transcripts support only vocabulary and grammar.
- Added minimum citation and signal checks to manual and API assessment. A failed API refresh preserves existing feedback.
- Matched more [public player controls](docs/visual-variants.md), including radio grids, inline fields, writing progress, word display and the right-click marking menu. Fixed a jump that could miss a field after resizing.
- Shipped original white and red OIRP application icons and added Windows smoke-test stage diagnostics.
- See [known limitations](docs/release-gate.md) before a full exam. This preview has no certified scores or test-centre equivalence.

## 0.1.0-alpha.3 · Preview

- Kept the answer box, word count and question text clear of the navigation buttons in compact windows. At very short heights, scroll to reach the footer.
- Updated the current result when changing AI settings from the top bar. Switching language now retains the selected skill and the in-memory transcript draft. Reopening an attempt while a review is running keeps its send button disabled.
- Added a blind comparison of two General Training answers and one invented transcript. All three reviewers abstained on pronunciation and timed fluency.
- Recorded an interruption during an unaccelerated, hidden-window Mac listening check. Keep the application in view and the computer awake.

## 0.1.0-alpha.2 · Preview

- Added the original Bellhaven General Training pilot and an editable template. Both papers use the same listening and speaking materials.
- Kept the last question and dropdown arrows clear on dense reading pages. Added a native clock check during timed Mac sessions and recovered warnings after short rendering delays.
- Matched selected answer colours, text-field focus and header feedback to the public demo. Added cancellable answer-pane scrolling, reduced motion and accessible timer warnings.
- Sized the initial Windows window for display scaling and kept all five launch actions visible at 810 × 501 in both languages.
- Protected deadline submission when discarding, changing sections and swapping answers. Late playback errors no longer interrupt the next track.
- Prevented conflicting profile writers on Mac and in browsers with Web Locks. Added multi-tab offline recovery checks and corrected storage of large Unicode papers. Keep the original JSON before a downgrade.
- Withheld estimates based on silent or out-of-bounds citations, invalid confidence and responses without any Latin letters.
- Added a platform release matrix, repeat packaging checks, component notices and installation guidance. Physical devices and independent scoring calibration remain open.

## 0.1.0-alpha.1 · Source preview

- Fixed a delayed close event that could ignore an explicit answer after opening a second dialog. Added real Chrome and WebKit regression checks for cancellation and confirmation.
- Extended the Windows entry test to run the three timed sections, with muted WAV playback and an accelerated clock.
- Added automatic Pages updates after web changes land on main.

### Added

- Shared exam engine for macOS, Windows and Web with separate exam and practice modes, timed section transitions, local results and English or Simplified Chinese menus.
- Original Harbour Academic paper, locally synthesised listening dialogue, a three-part recorded interview and a [paper format](docs/papers.md) for authorised Academic or General Training materials.
- Split reading view, keyboard navigation, drag and drop, dropdown choices, review flags, text annotations, contrast settings and a two-task writing editor.
- Answer-key scoring, optional OpenAI-compatible writing and audio reviews, an independent second reviewer and [reproducible calibration checks](calibration/README.md).
- Desktop build checks, archive checksums and static Web packaging. See [validation](docs/validation.md) for tested paths and remaining gaps.
