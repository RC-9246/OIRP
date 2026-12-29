# Install, update and remove OIRP

[简体中文](#安装升级与卸载) · [Releases](https://github.com/RC-9246/OIRP/releases) · [Test evidence](validation.md) · [Licences](dependencies.md) · [Security](../SECURITY.md)

OIRP is independent, unofficial practice software with no affiliation to the IELTS owners. These are **Alpha** builds. Check the release tag and [changes](../CHANGELOG.md) first. No account or AI service is required.

**Source and redistribution.** For a [GPL-3.0-only](../LICENSE) build, download **Source code (zip)** or **Source code (tar.gz)** from the [same release tag](https://github.com/RC-9246/OIRP/releases) as the kit. This includes [build instructions](../CONTRIBUTING.md), installation scripts and [packaging tools](../.github/scripts/kit.py). When offering binaries for download, preserve the [notices](../NOTICE.md) and offer the complete corresponding source, including any changes and build scripts, alongside them at no extra charge. A newer branch may differ from your build.

**Local previews.** From a reviewed Git checkout with no tracked changes, run `python3 .github/scripts/local_kits.py ../oirp-preview` with a new destination. The command archives HEAD and builds the Web and Apple silicon kits from that archive. It includes all committed files, so review them before sharing. Keep `OIRP-source.zip` and its checksum with both kits. The About dialog and offline notices show its commit and SHA-256. Extract `OIRP-source` beside the desktop kit's `OIRP` folder for document links. Serve only the Web kit's separate `OIRP` folder.

## Verify and install

Download the ZIP and its matching `.zip.sha256` file from the same release into a new folder. From that folder run the command for your system. For Web, substitute `OIRP-web.zip`. If the digest differs, stop. A matching hash checks the file contents only. Keep OS security checks enabled.

- macOS Terminal — `shasum -a 256 -c OIRP-macOS-arm64.zip.sha256` should print `OK`.
- Windows PowerShell — `(Get-FileHash -Algorithm SHA256 .\OIRP-windows-x64.zip).Hash` should match the first field in the checksum file, ignoring letter case.

**macOS 13+ on Apple silicon.** Extract the kit to a new writable local folder. Install [Apple Command Line Tools](https://developer.apple.com/documentation/xcode/installing-the-command-line-tools) with `xcode-select --install` if needed. Check that Daniel, Karen, Moira and Samantha are available in `say -v '?'` and [download missing voices](https://support.apple.com/guide/mac-help/change-the-voice-your-mac-uses-to-speak-text-mchlp2290/mac). Open `Install-macOS.command`. It builds `OIRP.app` beside the script, generates four WAVs locally and opens the app. Allow several minutes. Once closed you can move the app to your own Applications folder. The app uses a local ad hoc signature and has no Apple notarisation. Intel x86-64 is unverified.

If the alpha.4 Mac installer stops during synthesis, quit that installer and extract the newer kit into a fresh folder. Starting with alpha.5, the installer requests one line at a time, allows 25 seconds per line and retries a timeout or temporary failure once. If it still fails, confirm the four local voices, free space and the terminal message before retrying. No existing test data needs to be deleted.

**If the installer offers a reduced build.** In a fresh directory, enter `y` to install without the built-in listening tracks. Reading, Writing and authorised papers with their own recordings remain available. Press Return to stop. To restore built-in Listening and full tests, check the four voices and free space, then run the installer again. If another copy exists, use a fresh folder for the reduced build.

**Windows x64.** Use a supported 64-bit Windows desktop with an English SAPI voice and [WebView2 Evergreen Runtime](https://learn.microsoft.com/en-us/microsoft-edge/webview2/concepts/distribution). Extract the entire folder and open `OIRP\OIRP.exe`. Keep all files together. The unsigned application includes .NET 10 and generates four WAVs on first launch. If speech preparation fails, check the installed English desktop voice and reopen OIRP. New builds check the four locally generated WAVs on startup. Missing parts, incorrect headers, long stretches without signal and identical tracks trigger local regeneration. If repair fails, Reading and Writing remain available. [Windows details](../windows/README.md)

**Headphone check.** Set the test volume above zero. Play the sample again after any change. If a desktop voice is unavailable, the app can use a short tone to test output for fixed recordings. Start only if you heard it clearly. This check does not change system volume.

**Web.** Open the [Web app](https://rc-9246.github.io/OIRP/app/) online in a current desktop browser or extract the Web kit. In a freshly extracted `OIRP` folder run `python3 -I serve.py`. For an older kit, follow its `START.txt`. On Windows use `py -3` in place of `python3`. Open [the local client](http://127.0.0.1:8765/app/). Keep private files outside the served folder. Wait for **App cached**, then try an offline reload before starting. Stop the local server with Ctrl+C. A browser-recognised local English voice is needed for built-in listening. Recording needs HTTPS or loopback, permission and AudioWorklet. [Browser limits](web.md)

## Before a timed test

1. Use one app window or tab. Select **Practice** and try **Listening → Check headphones**. Check **Speaking** separately by recording and playing back a short sample. Allow microphone access only when needed.
2. Use *Harbour* or open [Library](library.md) and preview your authorised paper (JSON up to 160 MiB). Save a local copy. Verify every section, the answer keys and the four recordings. Only complete papers can be approved for exam mode.
3. Switch to **Exam mode → Start full test**. Confirm the fictional ID, read the instructions, check the headphones, then choose **Start test → Play**. The timed sections continue through interruptions. After a restart check the remaining time and latest saved answers. An abrupt exit may lose recent edits. Speaking recordings do not resume.

## Back up and update

If a result is still saving, leave the window open. A failed or delayed write leaves an indication in **Results**. Export the current answers before quitting if you cannot confirm a save. Reopening can only recover the most recent successful write. A storage retry sends nothing to a scoring service. When deleting an attempt, check that the row disappears. If deletion fails the row remains available for another try.

Finish any active attempt first. Open each **Results** entry and use **Export JSON**. Save wanted clips separately with **Save WAV** before quitting or reloading. Check that the exports open. Reports can include answers and keys. They omit audio, settings and notes and cannot restore an attempt. Keep private copies outside the application and server folders.

- **Desktop** — quit, then back up `Library/`, `session.json` and the previous `paper.json` together if present in the profile below. Protect these readable files. Keep the old application and install the new version in a fresh folder. Open just the new copy and check past results, selected paper and audio. Both versions use the same profile. A previous single paper can migrate. Older builds cannot read the new library. Restore a matching backup for rollback. If loading fails, retain the backup and current files and avoid overwriting either.
- **Web** — keep the same browser profile, scheme, host and port. For a local update, serve the newly extracted folder at the old address. Open online, close all OIRP tabs and reopen. Check **App cached**, history and the paper before going offline. A different origin has separate data. Browser cleanup or quota limits can erase local records.

## Remove only what you intend

- **Saved keys** — in **AI settings**, reveal the primary and second reviewer fields as needed. Select **Clear key** for each used slot, switch off **Enable optional reviews** and choose **Save settings**. Disabling alone can leave saved desktop keys. Close every Web tab to release temporary tokens. Revoke a key at its provider separately if needed.
- **Individual records** — in **Results**, use the × beside the chosen entry and confirm. Choose **Library → Manage → Delete paper** to remove all revisions. Scores remain but later reviews may be unavailable. Original files and exports remain wherever you saved them.
- **macOS** — quit and move the app and unneeded kit to Trash. To erase local records, use Finder → Go → Go to Folder and remove only `~/Library/Application Support/OIRP`. A crash may leave a temporary `microphone-take.wav` there. If needed, use Keychain Access to remove only service `org.oirp.desktop.model`, accounts `primary` and `secondary`. Review [microphone access](https://support.apple.com/guide/mac-help/control-access-to-the-microphone-on-mac-mchla1b1e1fe/mac) for OIRP.
- **Windows** — quit and remove the extracted application folder. To erase records, remove only `%LOCALAPPDATA%\OIRP`. This also removes its generated audio, WebView2 profile and user-bound `primary.dpapi` and `secondary.dpapi` files. Keep the shared WebView2 Runtime. The [desktop microphone switch](https://support.microsoft.com/en-us/windows/privacy/turn-on-app-permissions-for-your-microphone-in-windows) can affect other applications.
- **Web** — remove any installed shortcut and stop the local server. For a targeted reset in Chromium DevTools → Application, unregister only the [service worker](https://developer.chrome.com/docs/devtools/progressive-web-apps) for the exact OIRP `/app/` scope, remove its [cache](https://developer.chrome.com/docs/devtools/storage/cache) named `oirp-static:<scope>:<digest>` and delete [IndexedDB](https://developer.chrome.com/docs/devtools/storage/indexeddb) database `OIRP-Web` if no other OIRP copy on that origin needs it. Close the tab. Review [site microphone permission](https://support.google.com/chrome/answer/2693767?hl=en). Other apps on the same origin can share permissions and storage. Avoid clearing the whole site or browser.

## 安装、升级与卸载

OIRP 是独立开发的非官方练习软件，与 IELTS 主办方无隶属关系。当前为 **Alpha 预览版**，无需注册或启用 AI。请先查阅[变更记录](../CHANGELOG.md)和[验证范围](validation.md)。

**源码与再分发。** 使用 [GPL-3.0-only](../LICENSE) 版本时，请在[发行页](https://github.com/RC-9246/OIRP/releases)找到安装包对应的标签，下载 **Source code (zip)** 或 **Source code (tar.gz)**，其中包含[构建说明](../CONTRIBUTING.md)、安装脚本和[打包工具](../.github/scripts/kit.py)。若提供二进制包下载，请保留[许可及归属声明](../NOTICE.md)，并在同一下载处提供完整对应源码，包括所做的修改及构建脚本，不另收费。最新分支可能与该版本不同。

**本地预览。** 在已审核且没有未提交修改的 Git 工作树中运行 `python3 .github/scripts/local_kits.py ../oirp-preview`，指定一个新目录。命令将当前提交的全部文件归档，并用该归档生成 Web 和 Apple 芯片 Mac 安装包。分享前请审核已提交文件，并将 `OIRP-source.zip` 及其校验文件一同提供。关于窗口和离线声明会显示提交号与源码包 SHA-256。请将 `OIRP-source` 解压到桌面套件 `OIRP` 文件夹旁，方便打开文档链接。启动 Web 服务时，只在单独解压的 Web 套件 `OIRP` 目录运行。

### 安装和首次运行

在[同一版本](https://github.com/RC-9246/OIRP/releases)下载 ZIP 及对应的 `.zip.sha256` 文件，在下载目录执行[上方校验命令](#verify-and-install)。校验 Web 包时替换成 `OIRP-web.zip`。摘要只用来核对文件内容。若不一致请停止安装，保留系统安全保护。

- **macOS 13+，Apple 芯片**　解压到新的本机可写文件夹。按需执行 `xcode-select --install` 安装命令行工具。用 `say -v '?'` 确认已安装 Daniel、Karen、Moira、Samantha 四种英语语音。打开 `Install-macOS.command`，等待几分钟。本机会生成四段 WAV，在脚本旁构建并启动 `OIRP.app`。退出后可以移到个人“应用程序”文件夹。仅使用本地临时签名，未经 Apple 公证。Intel x86-64 尚未验证。
- **Mac 语音生成**　如果 Alpha.4 在合成听力时卡住，请停止该次安装，把新版解压到新目录再运行。Alpha.5 起逐句生成，每句限时 25 秒，超时或临时故障只重试一次。仍失败请核对四种系统语音、可用空间与终端提示。无需删除试卷或答卷。
- **Mac 安装器提供无内置音轨选项时**　在新目录输入 `y`，仍可练习阅读、写作或导入已获授权的带录音试卷。直接回车可取消安装。请检查四种英语语音和可用空间，再运行安装程序恢复内置听力和整卷模拟。已有同名应用时，另选新目录安装无内置音轨版本。
- **耳机试音**　将考试音量调至非零，调整后需重新试音。桌面端系统语音不可用时可用短提示音检查固定录音的播放设备。听清后再开始。试音不会调整系统音量。
- **Windows x64**　使用受支持的 64 位 Windows 桌面系统，准备英语 SAPI 桌面语音及 [WebView2 Evergreen Runtime](https://learn.microsoft.com/en-us/microsoft-edge/webview2/concepts/distribution)。完整解压后打开 `OIRP\OIRP.exe`，保留同目录的文件。程序未签名，自带 .NET 10。首次启动生成四段 WAV，若失败请检查英语语音并重新打开。新版启动时会检查本机生成的 WAV，遇到缺失、文件头错误、长时间缺少信号或音轨完全重复，会在本机重建受影响的部分。修复失败时仍可使用阅读和写作。
- **Web**　在桌面浏览器中联网打开[网页版](https://rc-9246.github.io/OIRP/app/)，或在新解压的 `OIRP` 目录运行 `python3 -I serve.py`，旧包请按其中的 `START.txt` 操作。Windows 可用 `py -3` 替换 `python3`。打开[本机入口](http://127.0.0.1:8765/app/)，等页脚出现 **App cached** 后先试一次离线刷新。用 Ctrl+C 关闭本机服务。私人文件应另存。内置听力需浏览器认定的本地英语语音。录音需要 HTTPS 或回环地址、麦克风授权及 AudioWorklet。[浏览器限制](web.md)
- **成绩保存**　如果仍在等待确认，请保持窗口开启。写入失败时，成绩记录会保留提示，点重试只重新写入本机。如仍未确认，请在关闭前导出当前答案和要保留的录音。重新打开只能恢复最后一次成功写入的内容。删除成绩后请确认记录已消失，若提示未删除，可再次操作。

请仅打开一个实例。选 **练习模式 → 听力 → 耳机试音**，再单独进入**口语**试录、回放。可用内置原创卷 *Harbour* 或在[题库](library.md)中导入自备的授权试卷（JSON 最高 160 MiB）。预览并保存后，逐项核对四科、答案和音轨，再确认用于严格考试。请另存原卷。

选 **严格考试 → 开始全科模拟**，核对模拟考号、阅读说明并试音，再点 **开始考试 → Play**。中断期间继续计时。重开后核对剩余时间与已保存的答案。突然退出可能丢失最近的编辑，口语录音无法续录。

### 备份和升级

先完成当前作答。在**成绩记录**逐条**导出 JSON**，退出或刷新前另行**导出 WAV**。检查文件可打开，保存在程序目录和网站目录以外的私人位置。报告可能包含作答和答案表，不含录音、设置或笔记，不能用来恢复答卷。

- **桌面端**　退出后，将下方数据目录中已有的 `Library/`、`session.json` 和旧版 `paper.json` 一同备份并妥善保护。保留旧版，在新文件夹安装。仅启动新版，核对历史记录、当前试卷和播放情况。新旧版本共用数据，支持迁移旧版单卷，旧版无法读取新题库。回退请使用对应版本的备份。加载失败请保留备份和现有文件，避免覆盖。
- **Web**　保持浏览器个人资料、协议、主机及端口不变。本地版用新目录在原地址重新提供服务。在线打开一次，关闭所有 OIRP 标签页后重开，检查缓存提示、历史和试卷。不同来源的数据相互独立。浏览器清理或配额限制可能导致记录丢失。

### 按需清理

1. **密钥**　在 **AI 设置** 中按需展开主评分和复校模型，分别选择**清除密钥**，再关闭**启用可选评分**并**保存设置**。仅关闭评分可能保留桌面密钥。关闭全部 Web 标签页可释放临时令牌。如需撤销密钥，请在服务商处另行处理。
2. **单项记录**　在**成绩记录**中点相应条目的 × 并确认。在**题库 → 管理 → 删除试卷**中确认移除全部版本，历史成绩保留，但可能无法重新评分。原文件和导出文件需单独管理。
3. **macOS**　退出后将应用及不需要的安装目录移入废纸篓。如需删除全部数据，在访达选择“前往 → 前往文件夹”，仅移除 `~/Library/Application Support/OIRP`。异常中断可能留下临时文件 `microphone-take.wav`。如有残留，可在“钥匙串访问”中仅移除服务 `org.oirp.desktop.model` 下的 `primary` 和 `secondary` 条目。在系统设置的“隐私与安全性 → 麦克风”中检查 OIRP 权限。
4. **Windows**　退出后移除解压出的程序目录。如需清空数据，只移除 `%LOCALAPPDATA%\OIRP`。这也会移除缓存语音、专用 WebView2 数据及当前用户的 `primary.dpapi`、`secondary.dpapi`。保留共用的 WebView2 运行时。系统的桌面应用麦克风开关可能影响其他应用。
5. **Web**　删除已安装的快捷方式，停止本地服务。在 Chromium 开发者工具的“应用”中，仅注销作用域对应 OIRP `/app/` 的服务工作线程，移除对应的 `oirp-static:<scope>:<digest>` 缓存。确认同一来源的其他 OIRP 实例不需要数据后，可删除 IndexedDB 的 `OIRP-Web` 数据库。关闭页面，在网站权限中检查麦克风授权。同源应用可能共用权限和存储，避免清空整个网站或浏览器的数据。
