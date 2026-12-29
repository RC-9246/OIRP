<h1 align="center">
  <img src="docs/images/icon.png" alt="" width="52" height="52" align="absmiddle"> OIRP — Open IELTS Replica Project
</h1>
<p align="center">
  <sub>Rehearse a timed IELTS Academic test offline, then review your answers at your own pace.</sub>
</p>
<p align="center">
  <a href="LICENSE"><img src="https://img.shields.io/badge/license-GPL--3.0--only-green" alt="GPL-3.0-only licence"></a>
  <a href="https://github.com/RC-9246/OIRP/releases"><img src="https://img.shields.io/badge/macOS-13%2B-50575e" alt="macOS 13+"></a>
  <a href="windows/README.md"><img src="https://img.shields.io/badge/Windows-x64-0078d4" alt="Windows x64"></a>
  <a href="https://rc-9246.github.io/OIRP/app/"><img src="https://img.shields.io/badge/Web-offline%20cache-16845b" alt="Web with offline cache"></a>
  <a href="https://github.com/RC-9246/OIRP/actions/workflows/desktop.yml"><img src="https://github.com/RC-9246/OIRP/actions/workflows/desktop.yml/badge.svg" alt="Desktop CI"></a>
  <a href="https://github.com/RC-9246/OIRP/releases"><img src="https://img.shields.io/github/v/release/RC-9246/OIRP?include_prereleases" alt="GitHub Release"></a>
</p>
<p align="center">
  <strong><a href="https://github.com/RC-9246/OIRP/releases">Download builds &amp; checksums</a></strong> ·
  <strong><a href="https://rc-9246.github.io/OIRP/app/">Open Web app</a></strong> ·
  <a href="https://github.com/RC-9246/OIRP#readme">Online guide</a>
  <br>
  <strong>English</strong> · <a href="README.zh-CN.md">简体中文</a>
</p>

**OIRP is an independent, unofficial IELTS practice simulator.** It is not affiliated with or endorsed by the IELTS owners. “Replica” refers to the practice experience. Both practice papers use original material.

**Alpha preview.** Read the [platform checks](docs/release-gate.md) and [tested features and limits](docs/validation.md) before a full sitting. Follow the [roadmap](https://github.com/users/RC-9246/projects/2) or ask in [Discussions](https://github.com/RC-9246/OIRP/discussions).

## Start here

No account or AI service is required. Choose the desktop app for a full sitting. It prepares listening audio locally and uses the operating system for recording and file storage. Check [Releases](https://github.com/RC-9246/OIRP/releases) for published archives and matching SHA-256 files. You can also run from source.

| Platform | First run |
| --- | --- |
| **macOS 13+ · Apple silicon** | Unzip `OIRP-macOS-arm64.zip` or open the source folder. Install Apple Command Line Tools (`xcode-select --install`) and the English voices Daniel, Karen, Moira and Samantha. Run `Install-macOS.command` once. It builds and opens a locally signed `OIRP.app`. Allow a few minutes for speech generation. |
| **Windows x64** | Extract all of `OIRP-windows-x64.zip` and open `OIRP.exe`. The kit includes .NET 10. Install the WebView2 Runtime and an English SAPI desktop voice if missing. The first launch prepares four tracks. [Windows setup and source build](windows/README.md) |
| **Web** | Open the [Web app](https://rc-9246.github.io/OIRP/app/) online and wait for **App cached** in the footer. For a local copy, extract `OIRP-web.zip` and serve the `OIRP` folder as shown below. Use HTTPS or localhost for recording and offline caching. |

<details>
<summary>Run the Web app locally</summary>

For a downloaded Web kit, extract to a fresh directory. In its `OIRP` folder run `python3 -I serve.py` (Windows `py -3 -I serve.py`) and open [the local app](http://127.0.0.1:8765/app/). Older kits have their own instructions in `START.txt`. Finish your exam, close all OIRP tabs and stop the previous server before upgrading. Keep the same browser profile and address.

From the source root, use Python 3 and a fresh output directory. On Windows, replace `python3` with `py -3`.

```sh
python3 .github/scripts/pages.py RC-9246/OIRP dist/site
cd dist/site
python3 -m http.server 8765 --bind 127.0.0.1
```

After caching, try reloading offline. Keep one tab open in the foreground and leave the device awake. The bundled listening script needs an installed English voice the browser identifies as local. Speech pace and resumption after refresh can vary. Import recorded tracks for consistent playback. The browser can evict its offline cache and IndexedDB data. Reloading discards recordings and may lose recent edits. Export important results before clearing site data or switching origins. [Web guide](docs/web.md)

</details>

## Take a practice test

Select **Academic / Harbour** to open the paper list. Harbour is the default. **Bellhaven** is a General Training pilot with everyday and workplace texts, a longer passage, a letter and an essay. The two papers share Listening and Speaking. Neither has a standardised difficulty.

Reserve **2 h 32 min** for three consecutive sections. Select **Exam mode → Start full test**, check the fictional ID and choose **My details are correct**. Use **Check headphones → Start test → Play** to start the clock. Each section submits at zero. The deadline keeps running through interruptions.
For a short trial, select **Practice** before starting a section. You can pause Listening, Reading or Writing, replay practice audio and finish early. Wait for **Progress saved on this device** before closing a paused session. If saving fails, keep the window open and select **Retry save**. Export any Speaking recordings you need before leaving. The test is in English. Use **中文** for Chinese menus and feedback.

| Section | What to try |
| --- | --- |
| **Listening · 32 min** | Answer 40 questions across four parts. Audio plays once, followed by two minutes to check answers. Type in gaps, select options or drag labels. |
| **Reading · 60 min** | Work through 40 questions alongside three passages. Use Tab and Shift+Tab to move between fields, flag questions and select text to highlight or add notes. Adjust text size and contrast in Options. |
| **Writing · 60 min** | Switch freely between two tasks sharing one clock. Each answer has a word count. Aim for at least 150 and 250 words respectively. The editor requests that spellcheck and autocorrection stay off. |
| **Speaking · 11–14 min, separate** | Check the microphone, answer introductory questions, prepare for one minute, speak for up to two minutes and take follow-up questions. An offline script guides all three parts. Save any WAV clips you want to keep before leaving. |

| [Test desk](docs/images/home.png) | [Reading](docs/images/reading.png) |
| :---: | :---: |
| ![Harbour paper and section picker](docs/images/home.png) | ![Reading passage beside the questions](docs/images/reading.png) |
| [**Writing**](docs/images/writing.png) | [**Speaking**](docs/images/speaking.png) |
| ![Writing task and response editor](docs/images/writing.png) | ![Recorded interview](docs/images/speaking.png) |

## Bring your own paper

**Turn an authorised PDF into a draft with your own AI.** OIRP uploads nothing and requires no API key for this workflow.

1. In **Library**, choose **Copy AI prompt · EN** or **Copy AI prompt · 中文**. **Download prompt pack (.txt)** includes the prompt in your interface language and the v1 schema.
2. Give your AI the prompt, the original PDF (text or scan) and the matching answer key. A blank answer sheet can help with numbering only. Ask it to check the layout, use OCR for scans and independently reread each page. It should return JSON and leave uncertain answers blank.
3. Save the reply as `.json`. Choose **Library → Import JSON**, compare the preview with the original and pair recordings and figures locally. Check every part before approving a timed paper.

[PDF instructions and examples](docs/authoring.md) · The local [visual editor](docs/library.md) also lets you select PDF or text passages without AI or Node.js.

| [Paper library](docs/library.md) | [Manual review](docs/manual-grades.md) |
| :---: | :---: |
| ![Local versions and authoring controls](docs/images/library.png) | ![Copy a prompt and check external feedback](docs/images/manual-review.png) |

## Review with or without AI

**Results** shows Listening and Reading marks from the answer key. Band conversions are approximate. You can export a private JSON report. Writing and Speaking feedback is off by default.

If **Result not saved** appears, keep the window open and choose **Retry save**. You can still use **Export JSON** to keep your answers. Save any recordings separately as WAV before quitting. A retry writes the existing result locally without restarting the test or requesting another review.

**Without a key**, open a saved Writing or Speaking result and choose **Manual review**. Copy the English or Chinese prompt, optionally save a Speaking WAV, then bring back the JSON reply. Check the quotations before saving. OIRP validates the attempt and computes the estimate locally. [Instructions and sample responses](docs/manual-grades.md)

**With your own API**, follow these steps.

1. In **AI settings**, enable reviews. Enter a full OpenAI-compatible Chat Completions URL, such as `http://127.0.0.1:1234/v1/chat/completions`, or use a trusted HTTPS service. Supply its model ID and a key if required. Web access depends on CORS permission for your site and browser network controls.
2. Enable WAV only if the model accepts audio. Optionally choose a second model for an independent review. Saving settings sends no answers.
3. In **Results**, choose **Request review**. Check each destination, prompt and description of the material to be sent before selecting **Send for review**. Provider charges and retention rules may apply.

Writing feedback requests evidence, reasons and corrections for four criteria per task. Task 2 counts twice. A full Speaking estimate requires recordings from all three parts and an audio model. **Transcripts alone cover vocabulary and grammar only.** Silent citations, missing evidence, low confidence or large disagreements can leave a score blank.

## Your material and privacy

- **Import paper** previews a [complete paper v1](docs/papers.md) or a [draft](docs/authoring.md). Use original or authorised materials only. OIRP supplies no official question bank or recordings.
- Answers and imported papers stay in local files or browser storage. They can contain readable text and answer keys. Keep exports and recordings private. Share work with a reviewer only if you have permission.
- Optional desktop key storage uses macOS Keychain or Windows user-scoped DPAPI. Web keys stay in page memory. Use a short-lived key in the browser. Never put a key in a URL, report or public issue. [Security and privacy](SECURITY.md)

## How the projects compare

These examples come from [pinned source revisions and licences](docs/upstream.md). The table compares selected workflows.

| Project | Focus in the reviewed code | OIRP’s approach |
| --- | --- | --- |
| [ielts-on-computer](https://github.com/aknahin/ielts-on-computer) | Listening and Academic Reading | Extends its navigation, annotation and marking code to a four-skill practice app. |
| [ielts-studio](https://github.com/Richienv/ielts-studio) | Browser test sequence and recorded interview | Adapts its timer and adds optional WAV review through your own endpoint. |
| [ielts-mastery-hub](https://github.com/open-lingua/ielts-mastery-hub) | Desktop library and content management | Keeps multiple local papers, preserves the revision used for a result and offers a separate recorded interview. |
| [ielts-prep](https://github.com/Luxshan2000/ielts-prep) | Live voice pipeline and local speech models | Uses installed voices and scripted follow-ups without a separate model server. |
| [ists](https://github.com/aimerfeng/ists) | Study plans, material import and error review | Times both Writing tasks together and supports a recorded interview. |

## Evidence and contributions

[Install, upgrade and remove](docs/distribution.md) · [Component licences](docs/dependencies.md) · [Motion measurements](docs/motion.md) · [Windows field test](docs/windows-acceptance.md)

See the [validation record](docs/validation.md), [interface references](docs/reference.md) and [tutorial comparison](docs/official-matrix.md) for tested behaviour and known differences. Automated runs cannot establish exact test-centre fidelity or real microphone quality.

In a [blind calibration exercise](calibration/README.md), two reviewers from the same model family agreed on 11 of 12 criterion scores across three original scripts. This small sample measures agreement only. Accuracy against examiner scores remains unknown.

OIRP and its original exercises use [GPL-3.0-only](LICENSE). Copies through `ded662f`, including Alpha.1–Alpha.5, retain the [previous MIT licence](licenses/OIRP-legacy-MIT.txt). The [section 7 permission](licenses/WebView2-exception.txt) covers only Microsoft's unmodified WebView2 SDK components and Runtime. Third-party components keep their own licences. For the matching source and build scripts, select **Source code** under the same tag in [Releases](https://github.com/RC-9246/OIRP/releases).

[Build, test and contribute](CONTRIBUTING.md) · [Report a bug](https://github.com/RC-9246/OIRP/issues) · [Changelog](CHANGELOG.md) · [Credits and required notices](NOTICE.md)
