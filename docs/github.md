# Maintaining OIRP on GitHub Free

These files are configuration and operating instructions. Check the live repository for actual runs, releases, branch rules and deployments. Committing these files alone does not create a project board, enable Discussions or publish a version.

## Public checks

[Desktop](../.github/workflows/desktop.yml) runs on pull requests targeting `main`, pushes to `main` and manual runs. Every job requires a public repository. The three matrix checks have stable names.

| Check | Standard runner | Evidence produced |
| --- | --- | --- |
| `macOS arm64` | `macos-15` | Shared Node and DOM suite, native policy checks, Swift build, local signature verification, WebKit smoke test, install-kit ZIP integrity and digest |
| `Windows x64` | `windows-2025` | Shared suite, .NET 10 checks, self-contained build, Windows smoke test, executable kit ZIP integrity and digest |
| `Web` | `ubuntu-24.04` | Shared suite, real Chrome against the built site, synthetic microphone, CORS denial, offline strict reload and submission, web kit ZIP and digest |

The Mac workflow uses four 450-second silent WAV fixtures to exercise the timed player. It skips acoustic validation. Run the separate [voice check](../CONTRIBUTING.md) on a Mac using locally generated tracks. Do not publish system voice output, personal sessions or endpoint credentials. Windows synthesises the listening tracks locally. A hosted run cannot establish physical microphone quality, real-time test fidelity or AI grading accuracy.

The [standard hosted machines](https://docs.github.com/en/actions/reference/runners/github-hosted-runners) used here are free for public repositories. Workflow permissions are read-only during tests. There is no self-hosted runner, package registry publication, external model, custom runner image, workflow cache or paid runner label. Actions are pinned to full commit hashes. Check the action's publisher and release before changing a pin.

[Storage is accounted separately](https://docs.github.com/en/billing/concepts/product-billing/github-actions). Routine CI prints SHA-256 digests in job summaries and retains no ZIP artifacts. A manual run from `main` retains the kits and three separate verification artifacts for one day. The latter contain only views from isolated synthetic sessions. Do not upload a whole desktop, an actual candidate session or a browser profile. Pages uses a separate one-day archive. Check available storage before running these jobs. Keep paid overages disabled. Project workflows never change an account's billing settings.

Each platform job validates the [release matrix](release-gate.md), reports unresolved cells and repacks the same inputs twice for byte comparison. A green workflow permits alpha review. Stable review additionally requires `python3 .github/scripts/readiness.py --require-stable`, an independent look at the evidence and real hardware records. The publisher only accepts new alpha tags.

## Repository features

Use only the destination repository's settings. Leave unrelated repositories, organisation defaults, global workflows and security policies untouched.

1. Enable **Issues** and **Discussions** under **Settings → General → Features** if needed. The [issue forms](../.github/ISSUE_TEMPLATE) cover app bugs and verifiable exam discrepancies. The [Ideas form](../.github/DISCUSSION_TEMPLATE/ideas.yml) applies to the discussion category with slug `ideas`. Use Q&A for support and Ideas for proposals. See [GitHub Discussions](https://docs.github.com/en/discussions/quickstart).
2. Enable [private vulnerability reporting](https://docs.github.com/en/code-security/how-tos/report-and-fix-vulnerabilities/configure-vulnerability-reporting/configure-for-a-repository) under **Settings → Advanced Security**. Keep confidential reports out of public issues. See the [security policy](../SECURITY.md).
3. For this personal repository, create a [user-owned GitHub Project](https://docs.github.com/en/issues/planning-and-tracking-with-projects/learning-about-projects/quickstart-for-projects) named **OIRP roadmap**. Link only this repository from its Projects tab. For a later authorised organisation deployment, choose that organisation as project owner. Make a project public only if every item and field is suitable for public display.
4. Create a board grouped by Status and a roadmap using Start and Target dates. Suggested states are Backlog, In progress, Needs device test and Verified. Add a Platform field with Shared, macOS, Windows and Web. Configure [one auto-add workflow](https://docs.github.com/en/issues/planning-and-tracking-with-projects/automating-your-project/adding-items-automatically) for this repository using `is:issue is:open`, the GitHub Free limit. Add existing open issues manually. Keep microphone data, model replies and candidate samples off the board.

### Suggested initial issues

| Scope | Milestone | Evidence for closure |
| --- | --- | --- |
| Windows | Physical microphone and first launch | Clean x64 installation, local voice preparation, permission denial and retry, recording playback, offline restart |
| macOS | On-device interview | A timed three-part session with a real microphone and replay checked locally, with only an anonymous outcome recorded |
| Web | Offline and capture | Clean profile, app cached status, reload recovery, microphone permission rejection and retry, local voice support on each target browser |
| Shared | Exam timing | One wall-clock listening → reading → writing run, with a second suspension/reload regression and documented timing differences |
| Shared | Marking reliability | Authorised held-out material, blinded reference labels, provider/version, abstention rate and uncertainty. See [calibration](../calibration/README.md). |
| Shared | Accessibility | Keyboard-only navigation, focus, resizing, high contrast and multilingual peripheral controls on both desktops |

## Protect main after the first passing checks

GitHub Free supports [rulesets for public repositories](https://docs.github.com/en/repositories/configuring-branches-and-merges-in-your-repository/managing-rulesets/about-rulesets). The optional [JSON template](../.github/main-ruleset.json) starts **disabled**. To activate it, first confirm that all three CI check names have appeared successfully on the actual repository.

1. Under **Settings → Rules → Rulesets**, use [Import a ruleset](https://docs.github.com/en/repositories/configuring-branches-and-merges-in-your-repository/managing-rulesets/managing-rulesets-for-a-repository) to preview the JSON. Check the target is only `refs/heads/main`. If equivalent protection already exists, review it instead of stacking duplicate rules.
2. The proposed rules prevent deletion and force pushes and require a pull request, resolved review threads and all three passing checks against current main. Choose GitHub Actions as each check's source where available. The approval count is zero so a sole maintainer can merge their own tested change. Review the template and set enforcement to **Active**.
3. Check a harmless documentation pull request. Confirm all three checks appear and there is no merge before they pass. If checks must be renamed, update the rules and workflow together to avoid blocking every change. The [pull request template](../.github/pull_request_template.md) distinguishes real hardware checks from automated evidence.

## Release procedure

1. Inspect the source at the intended commit for personal paths, tokens, third-party rights, prompts, media and accidental binaries. Read all platform results and the outstanding hardware checks. Keep the project version and release tag consistent.
2. Under **Actions → Desktop → Run workflow**, select `main` and leave `version` blank for downloadable test kits. Compare each ZIP to its SHA-256 file. The macOS kit contains the build command, Swift and web sources and original dialogue. The Windows kit contains the published executable, required runtime files and notices. The web kit includes the guide, browser client and local startup instructions. Inspect all three kits before publication.
3. To publish a [GitHub Release](https://docs.github.com/en/repositories/releasing-projects-on-github/managing-releases-in-a-repository), run **Desktop** from `main` with an unused version such as `v0.1.0-alpha.1`. This preview workflow accepts only numbered alpha tags. A non-empty valid version requests a **public prerelease**. This rebuilds and retests all three targets. The publishing job requires successful checks, verifies the main commit and tag, downloads only the three same-run artifacts, rechecks ZIPs and digests, and creates a new release using the built-in token. It does not overwrite a previous version. Only this job needs `contents: write`.
4. Open the release URL in the workflow summary. Confirm all three ZIPs and matching SHA-256 files, download the kits and check a clean installation. Resolve any failed upload before announcing availability. If the workflow cannot publish under the current repository policy, leave the policy intact and examine the specific error before retrying.

## Guide and browser app

Enable [GitHub Pages from Actions](https://docs.github.com/en/pages/getting-started-with-github-pages/using-custom-workflows-with-github-pages) for this repository. Changes to the browser app, site, dialogue, licences and Pages build rules on `main` trigger deployment. To retry manually, choose **Actions → Pages → Run workflow** on `main`. The [workflow](../.github/workflows/pages.yml) exports the guide and a static app under `./app/`, rewrites repository links, and exercises the same browser test before uploading. The separate deployment job requires `pages: write` and `id-token: write` and uses the `github-pages` environment. Verify the deployment URL, browser entry, guide links and release assets after each update.

Preview the exact static files locally from the repository root. Use a fresh output directory for each build.

```sh
python3 .github/scripts/pages.py RC-9246/OIRP dist/site
python3 -m http.server 8765 --bind 127.0.0.1 --directory dist/site
```

Open <http://127.0.0.1:8765/> and follow **Open web app**. The service worker caches a versioned list of public files under `./app/` only. Bookmark that path for offline access. Once “App cached” appears, a reload without network access should retain an active writing exam and its original deadline. Close old exam tabs to allow a waiting app update to activate. Clearing site data can remove local sessions and the offline copy.

To repeat CI with a local Chrome installation, run the following after building the site. The test starts disposable loopback servers, uses synthetic microphone input and exercises a denied CORS preflight. To choose a specific Chromium executable, set `OIRP_HEADLESS` to its path.

```sh
npm ci --prefix .github/ci --ignore-scripts --no-audit --no-fund
node .github/scripts/browser.cjs dist/site
python3 .github/scripts/kit.py web dist/kit
```

Treat all pages sharing a web origin as one trust boundary. Keep sensitive work on a dedicated origin or the desktop client. The Pages site has no server-side candidate store. Browser results and imported papers use local site storage, while provider keys stay in the tab's memory. Optional grading sends content directly to the chosen provider with consent and requires compatible CORS settings. The browser needs HTTPS or localhost for microphone access and a supported offline English voice for the built-in listening exercise. Browser synthetic tests do not establish voice quality or microphone hardware compatibility.

---

**中文操作摘要**　公开仓库普通推送和 PR 会在三台标准托管机上运行检查，摘要记录校验值。首次三项检查均通过后，再导入仅限本仓库主分支的规则模板并核对状态。个人仓库用个人 Projects 路线图，免费方案可设置一条自动收录规则。仅从主分支手动运行 Desktop，版本留空可获取保留一天的测试包。填写新版本号会在三项验证成功后请求公开发布。Pages 启用后会随主分支的网页相关变更自动部署，也可以手动重试，网页考试入口位于 `./app/`。实机测试、云端模型精度及公开网址均以真实记录为准。
