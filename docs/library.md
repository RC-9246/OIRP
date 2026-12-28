# Local paper library · 本地题库

[简体中文](#中文操作) · [Paper format v1](papers.md) · [AI authoring](authoring.md) · [Manual review](manual-grades.md)

Use original or authorised material only. OIRP is an independent, unofficial practice simulator. Your library stays in the current desktop profile or browser origin. There is no account, sync or automatic upload.

![A saved writing draft with practice, verification, editing and management controls](images/library.png)

## First paper

### From PDF with your own AI

1. In **Library**, select **Copy AI prompt · EN** or **Copy AI prompt · 中文**. **Download prompt pack (.txt)** includes the prompt in your interface language and the draft v1 schema. Separate prompt and schema files are also available in the [authoring guide](authoring.md).
2. Give the authorised original PDF, including scanned pages, and its matching answer key directly to your AI. An optional blank answer sheet helps check numbering. Never use it as a key. Include figures or recordings only with permission and a tool that supports them. Ask the AI to read columns and tables, use OCR for scans and independently reread the pages to check its work. Flag gaps instead of guessing.
3. Save the returned JSON object as a UTF-8 `.json` file. Choose **Library → Import JSON → Preview**. Check the test, pages, item order, options and answers against the originals, then **Save to library**. Use **Edit paper** to correct the draft and pair media locally.

OIRP neither uploads nor automatically converts the PDF. This route requires no API key. The AI you choose handles any OCR. Use authorised screenshots or an accurate transcription with page numbers only if it cannot read the PDF.

### Work locally without AI

Choose **Library → Create paper**, enter a title, short ID and track, or choose **Try a writing draft** in an empty library. For existing JSON use **Import JSON** directly.

In **PDF & text**, open a local PDF or UTF-8 TXT, or paste text. Select the passage and choose **Use text**. Pick the target field, check line breaks, page references and answer numbers, then choose **Review changes**. Confirm when prompted and select **Apply to draft**. Add questions, choices, limits and keys. Retain your originals. Flag uncertainties in **Sources & gaps**. You can save an unfinished draft.

### Before an exam

Check **Current validation issues** for missing keys or media. **Draft notes to verify** come from the original draft and remain after you attach a file. Compare each note with the source before removing it in **Sources & gaps**. If you renumber questions, their numbered source references and key labels follow unique old numbers. Check duplicate numbers and any numbers written in prose yourself.

Match diagrams to static PNGs or enter verified chart data. Pair all four listening tracks in order and check playback and duration. Select **Use paper** to practise a complete, checked skill. For exam mode, resolve every gap and check all four skills. The four tracks must total 28–32 minutes including preview time. Leave out the [final two minutes for checking](https://takeielts.britishcouncil.org/what-is-ielts/how-it-works/test-format/listening). OIRP adds them after Part 4. If the last track ends in at least 120 seconds of exact digital silence in a single integer PCM WAV data chunk, it remains available for individual practice. Listen to the ending and replace the file before approving it. No audio is trimmed automatically. Check compressed recordings by ear. Expand each part, compare it with the source and tick its confirmation. Verify rights, keys and media before choosing **Approve for exam mode**. Check each new revision again.

Listening practice and exam mode check even previously approved papers for identical audio files and fully silent integer PCM WAV files (8, 16, 24 or 32 bits). Replace the named parts in **Edit paper**, save the revision and check it again. You can keep the draft, preview its audio and practise other complete sections. Attempts already in progress keep their original deadlines. A check cannot detect every quiet, compressed or misordered recording. Listen to each track and verify its content yourself.

![Editing an original letter prompt](images/editor.png)

## Limits and recovery

- [PDF](paper-pdf.md) up to 20 MiB, 200 pages and 60,000 characters per page. TXT up to 2 MiB. Form feeds split text pages. No OCR is included. For a scan, compare the image, type a transcription you can verify or use a separate authorised tool. Protected or oversized pages can be unreadable.
- JSON up to 160 MiB, decoded attachments up to 96 MiB in total. WAV, MP3 or audio-only M4A/MP4 up to 32 MiB and one hour each. Static PNG up to 4 MiB, 16 million pixels and 8,192 pixels per side. Actual playback depends on available codecs. Initial decoding and duration checks cannot guarantee every frame.
- Use **Manage** to rename a local entry, import a new revision, export or delete. The local display name is separate from the original title. Editing a paper saves a new version. Results use the version attempted. A draft export retains cited pages, unresolved items and media. Paper v1 exports include questions, keys and media, without your responses. Keep these readable files private.
- Deletion requires confirmation and removes **every revision** in that entry. Results remain but later feedback may require original prompts. Reimporting a file creates a separate entry. A failed write leaves the previous verified version. If a prior single paper cannot migrate, keep its original, export it from Library and retry after checking space.
- For backup and rollback follow the [platform instructions](distribution.md). Each revision can contain a full media copy. Export and check your backups before clearing local storage.

## Original icons

OIRP uses two original SVG masters drawn with closed paths. From the source root on macOS run `swift tools/icon.swift /tmp/oirp-icons` using an empty output directory. Compare the ten rasters in `AppIcon.iconset`, `AppIcon.icns`, `OIRP.ico` and `icon.png` against the checked-in files. A different system renderer can change raster bytes. On any platform run `python3 .github/scripts/verify_windows_icons.py OIRP-windows-x64.zip` from the source root to compare the ten embedded EXE frames at 16–256 px. macOS can inspect the kit icon with `iconutil -c iconset`. Check the installed application, Finder, Dock, taskbar and any cached shortcuts separately.

## 中文操作

### 直接把 PDF 交给自己的 AI

1. 在**题库**点**复制 AI 编卷提示词 · 中文**或**复制 AI 编卷提示词 · 英文**。点**下载提示词包（.txt）**，可一次取得当前界面语言的提示词和草稿 v1 格式定义。[编卷指南](authoring.md)也提供单独的提示词和格式文件。
2. 把获准分享的文字版或扫描版 PDF 原件及对应答案页直接交给自己的 AI。空白答题卡仅供核对题号。另附插图或录音前，须确认有权分享且工具支持。请 AI 识别分栏和表格，对扫描页做 OCR，再独立重读原页核对。存疑之处标为待补，不猜答案。
3. 将返回的一个 JSON 对象保存为 UTF-8 编码的 `.json` 文件。点 **题库 → 导入 JSON → 预览**，对照原稿核实套卷、页码、题序、选项和答案，再点**保存到题库**。点**编辑试卷**修正草稿，在本机配对媒体。

这条流程无需配置 API 密钥。OIRP 不会上传或自动转换 PDF。识别扫描页由你选择的 AI 完成。仅当它无法读取 PDF 时，再提供获准分享的截图或注明页码的准确转录稿。

### 不用 AI，在本机编卷

选 **题库 → 新建试卷**，填写标题、标识和类别。空题库也可点**试用写作草稿**。已有 JSON 可直接选**导入 JSON**。

用 **PDF 与文本** 打开本地 PDF、UTF-8 文本或粘贴文字。选中原文，点**采用文字**，选目标字段，核对断行、页码和题号。点**预览修改**，按提示确认后再点**写入草稿**。补充题型、选项、字数限制和答案。保留原件，把疑点记入**来源与待补项**，未完成也可保存草稿。

在**当前校验问题**中查看缺失的答案和媒体。**草稿中的待核对事项**来自原草稿，配对文件后仍会保留。请对照原件逐项确认，再到**来源与待补项**删除已解决的记录。重新编号时，题目和答案的来源及待补项标签会跟随唯一的旧题号。重复题号和备注正文中的数字需手动核对。

### 考试前核对

配对静态 PNG 插图或录入已核实的图表数据。按顺序配对四段听力，逐一试听并确认时长。点**选择试卷**可练习已核对的完整单科。严格考试需四科完整、无待补项，四段听力含预读总计 28–32 分钟。请排除[最后两分钟的核对时间](https://takeielts.britishcouncil.org/what-is-ielts/how-it-works/test-format/listening)，OIRP 会在第四段后自动计时。若第四段为单一数据块的整数 PCM WAV，且末尾至少有 120 秒数字静音，仍可单科练习。请试听结尾并更换文件后再核准。系统不会自动裁剪。压缩音轨请自行试听核对。展开各部分，对照原稿逐项勾选，确认授权、答案、插图和音轨后点**确认用于严格考试**。每个新版本须重新核对。

即使以前已核对，开始听力练习或新的严格考试前仍会检查重复文件以及整段数字静音的 8、16、24 或 32 位整数 PCM WAV。请在**编辑试卷**中更换提示所指的音轨，保存新版本后重新核对。草稿和历史保留，仍可试听音轨、练习已完成的其他科目。已开始的考试沿用原截止时间。请逐段试听，确认音量、内容和顺序。预检无法识别所有低音量、压缩录音或顺序错误。

**管理**中可改本地显示名称、导入新版本、导出或删除。历史作答继续关联原版本。草稿保留来源记录、待补项和附件。完整试卷 v1 含答案和媒体，不含本人作答。请妥善保管导出的明文文件。删除需二次确认，会移除该卷全部版本，保留历史成绩。再次导入会创建新条目，无法自动恢复原有成绩关联。

**容量与恢复**　JSON 上限 160 MiB，整卷附件解码后合计不超过 96 MiB。每段 WAV、MP3 或纯音频 M4A/MP4 不超过 32 MiB、1 小时。每张静态 PNG 不超过 4 MiB、1,600 万像素和单边 8,192 像素。预检不能保证整段可播放。PDF 限 20 MiB、200 页，TXT 限 2 MiB，每页最多 60,000 字符。内置解析不含 OCR，扫描件需对照图片手工核验。部分受保护或超限页面无法显示。旧单卷若迁移失败，请先导出原件、检查剩余容量再重试。版本会分别占用空间。升级或清理前，请按[安装说明](distribution.md)备份。
