# OIRP — Open IELTS Replica Project

Copyright (c) 2026 OIRP contributors

SPDX-License-Identifier: GPL-3.0-only

On 27 December 2026 the project adopted the [GNU General Public License, version 3 only](LICENSE). You may redistribute and modify this version under those terms. It comes without warranty to the extent permitted by law. The [section 7 additional permission](licenses/WebView2-exception.txt) covers only linking and conveying OIRP with Microsoft's unmodified WebView2 SDK components and Runtime. It preserves the requirement to supply OIRP's own corresponding source.

Copies through [ded662f](https://github.com/RC-9246/OIRP/commit/ded662fa0dba2609780b5c3291343ac85719ff6c), including Alpha.1 through Alpha.5, retain their [original MIT grant](licenses/OIRP-legacy-MIT.txt). The retained notices do not offer the current combined work under MIT. Imported material, personal answers and recordings retain their own rights.

For a published kit, use **Source code** on its own release page or the matching archive identified with this build. For a local kit, keep the matching source archive. It includes the editable project, build and installation scripts, lockfiles and CONTRIBUTING.md. Preserve access to the exact sources for versions you distribute.

自 2026 年 12 月 27 日起，OIRP 采用 GNU GPL 第 3 版，仅限该版本。可依许可修改及再分发，在法律允许范围内不提供担保。第 7 条附加许可仅适用于微软原版 WebView2 SDK 指定组件及运行时的链接和组合分发。OIRP 及其修改仍须提供对应源码。发布版请从对应发行页的 Source code 或随包标明的归档获取源码与构建脚本。本地版请保留配套源码包。旧版 MIT 授权和第三方许可继续有效。用户自备材料与作答的权利不变。

## Third-party notices

An independent, unofficial practice simulator. No affiliation with, sponsorship by or endorsement from the owners of IELTS. IELTS belongs to its respective owners. The project reproduces practice interactions and uses original code and exercises alongside the following third-party components.

- [IELTS on Computer](https://github.com/aknahin/ielts-on-computer/tree/fe96c87483d59d69556ec94e22a7607c89cc5294/lib), © 2026 Asrafuzzaman Khan Nahin, [MIT](licenses/ielts-on-computer-MIT.txt). JavaScript ports of word indexing, range selection, question groups (components/questions/GroupView.tsx), scoring, progress and approximate score tables. Schema and checking adapted to a local paper. OIRP adds per-choice marks, explicit variants, word limits, media checks and a General Training extension.
- [IELTS Studio](https://github.com/Richienv/ielts-studio/blob/142bf82e234dd14628ad7848c9509e92cc934bd3/web/src/engine.ts), © 2026 Open Lingua, [MIT](licenses/ielts-studio-MIT.txt). Session deadlines, practice pause/resume, transition logic and catch-up adapted for media durations, autosave and strict exam progression.
- [PDF.js 6.5.438](https://github.com/mozilla/pdf.js/releases/tag/v6.5.438), © Mozilla Foundation and contributors, [Apache License 2.0](licenses/pdfjs-dist.txt). OIRP bundles a modified build for a dedicated offline worker. See the [editable upstream source](https://github.com/mozilla/pdf.js/tree/0a4153349dc473ba950fc17941c5ca7eda43c1de) and the transformations in `tools/paper-pdf.cjs`.
- The Windows kit retains Microsoft WebView2 SDK BSD terms and its NOTICE under `third-party/WebView2/`. The Evergreen Runtime is installed separately. Preserve the .NET, WindowsDesktop, ProtectedData and System.Speech notices. See [dependency versions and sources](docs/dependencies.md).

Harbour and Bellhaven are original examples, including their fictional settings, chart data and listening dialogue. No official questions, logos, recordings, examiner clips or score reports are distributed. Operating system voices and their output are excluded from the source distribution. Generate audio locally for personal practice under your operating system terms. Third-party runtimes remain subject to their own licences.
