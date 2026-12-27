# Changelog

## Unreleased

- Fixed a delayed close event that could ignore an explicit answer after opening a second dialog. Added real Chrome and WebKit regression checks for cancellation and confirmation.
- Extended the Windows entry test to run the three timed sections, with muted WAV playback and an accelerated clock.
- Added automatic Pages updates after web changes land on main.

## 0.1.0-alpha.1 · Source preview

### Added

- Shared exam engine for macOS, Windows and Web with separate exam and practice modes, timed section transitions, local results and English or Simplified Chinese menus.
- Original Harbour Academic paper, locally synthesised listening dialogue, a three-part recorded interview and a [paper format](docs/papers.md) for authorised Academic or General Training materials.
- Split reading view, keyboard navigation, drag and drop, dropdown choices, review flags, text annotations, contrast settings and a two-task writing editor.
- Answer-key scoring, optional OpenAI-compatible writing and audio reviews, an independent second reviewer and [reproducible calibration checks](calibration/README.md).
- Desktop build checks, archive checksums and static Web packaging. See [validation](docs/validation.md) for tested paths and remaining gaps.
