# OIRP Web

[简体中文](#网页版使用指南) · [Project overview](../README.md)

OIRP is an independent, unofficial IELTS practice simulator. It has no affiliation with the IELTS owners. Web uses the same papers, test engine and assessment protocol as the desktop applications. Use a desktop client for long timed sessions where background audio, persistent credentials or browser restrictions matter.

## Run locally and go offline

From the source root, build into a **new** directory. The command below serves only the generated public files on this computer. It does not publish anything.

```sh
python3 .github/scripts/pages.py RC-9246/OIRP ../oirp-web
python3 -m http.server 8765 --bind 127.0.0.1 --directory ../oirp-web
```

On Windows, use `py -3` in place of `python3`. Open [the local application](http://127.0.0.1:8765/app/) in a recent desktop browser. Opening the source HTML directly skips Web packaging. Keep the same browser profile, address and port on later visits.

For a downloaded Web ZIP use `python3 -I serve.py` in the extracted `OIRP` folder (older packages have their own `START.txt`). The launcher verifies the packaged files, binds only to this computer and serves the public site from memory. It ignores file dates because all deterministic ZIPs use the same timestamp. Before upgrading, finish the test, export important results, close every OIRP tab and stop the previous server. Extract to a new folder and run its launcher. Keep the same address and browser profile. If the old cached version appears first, wait for the update and close all OIRP tabs before reopening. Avoid clearing site data.

For a quick visit on a phone, rotate to landscape and try an individual section. For a full sitting, use a computer. If a messaging app limits storage or audio, open the link in your regular browser. Use the same browser for each visit.

1. Wait for **App cached** in the footer. Only static application files enter the offline cache. Bookmark the app. If you see **Retry caching**, stay online, check free space and site permissions, then retry. A failed update keeps the previous offline copy.
2. Before starting an exam, disconnect or stop the local server, then reload the bookmark. Verify that the test desk opens and your headphones work. If it fails, reconnect and check that the browser allows service workers and site storage.
3. Use one tab and keep the device awake. With Web Locks, a second tab sharing the same browser storage shows Retry until the first releases the local database. Browsers without Web Locks cannot enforce this restriction. To update a local build, close its tabs, serve a fresh build on the same port and reopen it. Public hosts and browsers may check for updated static files. AI is off by default.

When **An update is ready** appears on the test desk, finish the test and save any open draft. Export the recordings you want to keep from Results and copy any unsaved transcript or feedback. Close all OIRP tabs and application windows, then reopen the app. The browser applies the update after the last window closes. A page running an older build without this notice needs the same steps for its first upgrade. OIRP never forces a reload during a test or edit.

## What survives a reload

| Item | Behavior |
| --- | --- |
| Written work, history, settings and imported paper | Saved locally in IndexedDB, database `OIRP-Web`. Storage is shared by pages on the [same origin](https://developer.mozilla.org/en-US/docs/Web/API/IndexedDB_API), including other paths on a shared host. Use a dedicated local origin for sensitive work. |
| Timed listening, reading and writing | Reopening uses the last committed snapshot and original deadline. At expiry the engine locks the answers when it next runs. Closing a tab cannot stop the clock. An abrupt shutdown may lose recent edits. [Browser warnings](https://developer.mozilla.org/en-US/docs/Web/API/Window/beforeunload_event) are best effort. |
| Paused Listening, Reading or Writing practice | Wait for **Progress saved on this device** before reloading. If a write fails, stay on the page and select **Retry save**. After four seconds a slow write lets you resume with a warning. The Resume button alone does not confirm persistence. |
| Speaking and API credentials | Live interview progress, clips and temporary keys disappear on reload or close. Export individual WAVs from Results first. The browser controls download completion. Exported files remain on disk until you remove them. |

Private browsing, a full disk, site eviction or clearing site data can remove progress or prevent saves. After a save warning, keep the tab open and export available results. Clearing the site's storage can affect other apps on that origin. OIRP does not sync browser records with desktop clients.

Keep [paper exports](library.md) outside browser storage. The previous single document can migrate. Older builds cannot open the new library. Large records normally use UTF-8 blobs. A specific WebKit blob preparation error causes one retry as text. Storage quotas, memory and codec support still apply. A 160 MiB format limit does not guarantee browser capacity.

## Listening and speaking

Set **Test volume** and use **Check headphones** before starting. Listen for a short English sentence on a built-in test, or a tone with imported recordings. If you hear nothing, check the tab, system output and local English voices, then retry on the same page. Start only after you hear the sample clearly. A playback callback cannot tell whether your headphones are connected.

Install a local English voice before going offline. Built-in listening and examiner prompts use only voices the browser identifies as [local](https://developer.mozilla.org/en-US/docs/Web/API/SpeechSynthesisVoice/localService). The original dialogue targets four 7½-minute parts. Voices, pause lengths, resumed word position and playback reliability vary by engine. Use an [authorized paper with embedded recordings](papers.md) for fixed listening audio. A strict attempt saves the last completed speech cue and its following silence. The word position within a phrase is approximate on reload.

If a recording falls behind, the player tries to catch up once. If it stays stuck, a local voice stops responding or the browser blocks playback, check your output device and choose **Enable audio**. If a local voice fails during the test, make sure a local English voice is available and select **Retry audio**. This checks the device again and uses the saved cue and elapsed time. In a strict test the player also uses the last word boundary the browser reported. On a same-tab reload it carries six numbers in temporary tab storage to identify the timing, part, speech plan, phrase and word. The app consumes this position on the next Listening start. No speech or answers go into this temporary entry. If storage or word events are unavailable, or the browser closes unexpectedly, the position within a sentence may be approximate. Use the same button if recordings or voices are unavailable on reopening. Playback joins the current part at the current test time. The deadline stays fixed while you work, even if you cannot restore audio. The answer check needs no voice. Its two minutes are part of the original deadline. A final recording that finishes slightly late can use up to 1.5 seconds of that time. Follow the on-screen clock. Results flag interrupted attempts.

Recording requires HTTPS or a trustworthy loopback origin, [microphone permission](https://developer.mozilla.org/en-US/docs/Web/API/MediaDevices/getUserMedia) and Web Audio with AudioWorklet. Allow the prompt, read the test sentence and check playback. Recordings are 16 kHz, mono, 16-bit PCM WAV. No samples or digital silence will fail the check. If the device is unavailable, practice offers an unrecorded option. Strict interviews require working audio. Browser sleep, device changes and revoked permissions can interrupt an interview.

## Optional AI review

Enter the full OpenAI-compatible Chat Completions URL and model ID in **AI settings**. Use only a trusted endpoint designed for browser access. Prefer a temporary, limited key or a local service. Leave permanent provider secrets out of the browser, URL and model ID. Settings alone send no review. After a completed attempt, inspect the recipients and data types, then confirm each review. Text alone cannot establish pronunciation or timed fluency.

- Remote services require HTTPS. Plain HTTP is limited to exact loopback hosts. Try `http://127.0.0.1:1234/v1/chat/completions` for an appropriately configured local server. IPv6 loopback may be blocked by browser content policy. Redirects, URL credentials, query strings and fragments are rejected.
- For [CORS](https://developer.mozilla.org/en-US/docs/Web/HTTP/Guides/CORS), the server must accept the app's exact origin, an OPTIONS preflight and JSON POST with Content-Type and, when used, Authorization. Browsers may additionally restrict local network access. Respect these checks. If the provider does not support browser clients, use a desktop client.
- The request omits browser cookies and referrer. Model replies bypass the app cache. The chosen provider controls its own retention and billing. A failed response does not prove that the provider received nothing. There is no automatic retry.

Run `node --test tests/browser-host.test.cjs` for deterministic bridge and WAV checks. These use synthetic samples and substitute browser devices, storage and responses. For acceptance, also test the built app with the intended browser, offline reload, permissions allowed and denied, a real recording and an authorized endpoint.

---

# 网页版使用指南

[English](#oirp-web) · [项目介绍](../README.zh-CN.md)

OIRP 是独立、非官方的雅思练习模拟器，与雅思考试主办方无隶属关系。网页版与桌面版共用试卷、考试逻辑和评分协议。长时间严格模拟、需要安全保存密钥或浏览器限制较多时，建议使用桌面端。

## 本机启动与离线使用

在源码根目录运行上方两条命令，输出到一个新目录。Windows 可将 `python3` 改为 `py -3`。本地服务只提供生成的网站文件，仅在本机监听。通过近期的桌面浏览器打开[本机应用](http://127.0.0.1:8765/app/)，直接双击源码 HTML 会缺少网页端组件。

使用下载的 Web 压缩包时，在解压出的 `OIRP` 文件夹执行 `python3 -I serve.py`，旧包按其中的 `START.txt` 操作。启动脚本会校验包内文件，仅向本机提供内存中的公开网页资源。各版压缩包使用相同时间戳，启动脚本不以文件日期判断版本。升级前先完成考试、导出重要成绩，关闭所有 OIRP 标签页并停止旧服务。把新包解压到新文件夹并运行其中的启动脚本。沿用同一浏览器配置和地址。若首次显示旧版，等待更新就绪后关闭全部 OIRP 标签页再打开。请勿清除网站数据。

手机上建议横屏试做单科，全程模拟建议用电脑。若聊天应用内置的浏览器限制声音或存储，请在常用浏览器中打开链接。续考时使用同一浏览器。

1. 等待页脚显示“应用已缓存”，将该应用地址加入书签。离线缓存只保存应用静态文件。如出现“重试缓存”，请保持联网，核对可用空间和网站权限后重试。更新未完成时，原有离线副本仍可使用。
2. 考试前先断网或停止本机服务，再重新加载书签，检查首页和声音。失败时请重新连接，确认浏览器允许服务工作线程和网站存储。
3. 只开一个标签页，保持设备唤醒。支持 Web Locks 时，共享同一浏览器存储的第二个标签页会提示重试。先关闭原页面再重试。旧版浏览器可能无法强制阻止多个标签页同时写入。更新本机版本时，关闭旧页面，在同一端口提供新构建并重新打开。浏览器可能检查静态文件更新，AI 默认关闭。

首页提示**新版已就绪**时，请先完成考试、保存试卷草稿，在成绩页导出要保留的录音，另存未保存的转写稿或评分反馈。关闭所有 OIRP 标签页和应用窗口，再重新打开。浏览器会在最后一个窗口关闭后启用新版。首次从不带提醒的旧版升级时也请这样操作。答题和编辑期间不会强制刷新。

## 保存与恢复

- **答卷、成绩、设置和导入试卷**保存在当前浏览器配置下的 IndexedDB 数据库 `OIRP-Web`。访问时保持相同的协议、主机和端口。[同源页面](https://developer.mozilla.org/en-US/docs/Web/API/IndexedDB_API)可共享存储，同一托管域名下的不同路径也可能同源。敏感内容宜使用独立本机地址。
- **听读写严格考试**按最近一次成功保存的状态和原截止时间恢复。退出不会暂停倒计时，过期后会在程序下次运行时锁卷。突然关页可能丢失最近输入，浏览器也可能不显示[退出提醒](https://developer.mozilla.org/en-US/docs/Web/API/Window/beforeunload_event)。
- **听读写练习暂停后**请等到显示“进度已保存在本机”再刷新。若写入失败，留在原页，点击“重试保存”。等待超过 4 秒时可以继续练习，但仍会提示保存尚未确认。看到继续按钮不代表写入已经完成。
- **口语面试进度、录音和临时密钥**在刷新或关闭页面后失效。请提前在成绩页逐段导出 WAV，并检查下载是否完成。已下载文件需自行删除。

隐私浏览、空间不足、系统回收或清除站点数据可能导致无法保存或进度丢失。遇到保存错误时请保持页面打开，导出已有结果。清除站点存储可能影响同源的其他应用。网页端与桌面端之间不自动同步。

请在浏览器外另存[试卷](library.md)。旧版单卷支持迁移，旧版客户端无法读取新题库。大文件通常使用 UTF-8 文件对象，遇到特定的 WebKit 文件对象准备错误会以文本重试一次。即使未超出 160 MiB 格式上限，容量、内存或编解码能力也可能限制导入。

## 听力和口语

先调整“考试音量”，再点“耳机试音”。内置卷播放英文短句，自带录音的导入卷播放提示音。未听清时，请核对标签页静音、系统输出设备和本地英语语音，在原页面重试。浏览器无法判断耳机是否佩戴，听清后再开始。

离线前请安装英语语音。内置听力和口语考官只使用浏览器标记为[本地](https://developer.mozilla.org/en-US/docs/Web/API/SpeechSynthesisVoice/localService)的英语声音。原创听力四段各以 7 分 30 秒为目标，音色、停顿、恢复时的单词位置和播放稳定性会随语音引擎变化。需要固定音轨时，请[导入有授权录音的试卷](papers.md)。严格考试会记录最近播完的语句和其后的停顿。刷新后，句内的恢复位置只能估算。

录音落后时，播放器会尝试向前校正一次。如果仍然卡住、本机语音无响应或浏览器阻止播放，请检查声音输出设备，再点 **Enable audio**。若考试中途本机朗读报错，请确认设备上有可用的本地英语语音，再点 **Retry audio**。系统会重新检测本机语音，按已保存的朗读进度和当前时间接入。严格模式还会参考浏览器上报的最后一个词位。在同一标签页刷新时，应用用标签页临时存储中的 6 个数字记录起止时间、段号、分句方案、句子序号和词位。下次进入听力时读取并移除这条记录。记录不包含语音或答案。浏览器禁用存储、未上报词位或意外退出时，句内位置可能只能估算。重开后无法加载录音或语音时也可使用这个按钮。音频从当前考试进度接入。恢复期间仍可继续答题，截止时间不变，核对答案无需语音。两分钟核对时间已计入原定时限。若最后一段录音稍有延迟，最多会占用其中 1.5 秒，请以屏幕倒计时为准。成绩页会标记中断。

录音需要 HTTPS 或可信的本机回环地址、[麦克风权限](https://developer.mozilla.org/en-US/docs/Web/API/MediaDevices/getUserMedia)，以及支持 AudioWorklet 的 Web Audio。允许访问后朗读试音句并回放。导出格式为 16 kHz 单声道 16 位 PCM WAV。未收到样本或样本全部为数字静音时试录失败。练习模式可在设备不可用时选择不录音，严格口试必须具备可用的音频设备。休眠、设备切换或撤销权限可能中断面试。

## 可选 AI 估分

在“AI 设置”填写兼容 OpenAI 的 Chat Completions 完整接口和模型 ID。仅使用可信且支持浏览器的服务，优先使用权限受限的短期密钥或本地服务。请勿在浏览器、地址或模型名中填写长期密钥。仅保存配置不会发送作答。交卷后先核对接收方与发送内容，再逐次确认。仅凭转写稿无法判断发音和实际流利度。

- 远端要求 HTTPS。普通 HTTP 只允许精确的本机回环地址，例如已启用相应服务的 `http://127.0.0.1:1234/v1/chat/completions`。部分浏览器的内容策略可能阻止 IPv6 回环。拒绝跳转，以及带登录信息、查询参数或片段的地址。
- 服务端需通过 [CORS](https://developer.mozilla.org/en-US/docs/Web/HTTP/Guides/CORS) 允许当前网页来源、OPTIONS 预检和 JSON POST，并按需允许 Content-Type 和 Authorization 请求头。浏览器也可能限制本地网络访问。请保留这些保护，服务端不支持浏览器时可使用桌面端。
- 评分请求不附带浏览器 Cookie 和来源页地址。模型响应不进入应用缓存。数据保留和费用由所选服务决定。响应失败时服务端仍可能已经收到内容，应用不会自动重发。

执行 `node --test tests/browser-host.test.cjs` 可验证通信接口与 WAV 格式。自动化测试采用合成样本和模拟设备、存储及服务响应。实际验收还需在目标浏览器检查离线刷新、麦克风允许与拒绝、真实录音和授权服务连接。
