# Local paper library · 本地题库

[简体中文](#中文操作) · [Paper format v1](papers.md) · [AI authoring](authoring.md) · [Manual review](manual-grades.md)

Use original or authorised material only. OIRP is an independent, unofficial practice simulator. Your library stays in the current desktop profile or browser origin. There is no account, sync or automatic upload.

![A saved writing draft with practice, verification, editing and management controls](images/library.png)

## First paper

1. Open **Library → Create paper**. Enter a title, short ID and track. You can start with just Writing. Choose each task, enter the prompt and check the word requirement. Alternatively use **Try a writing draft** in an empty library.
2. Use **PDF & text** to open an authorised PDF or UTF-8 TXT, or paste text. Select a page and copy the intended portion. Choose a destination, review the proposed change, then apply. Confirm answer numbers against a separate answer key. Check line breaks, column order, diagrams, ambiguous text and page references yourself. Only approved edits and notes enter the draft. Keep your source file for later checks.
3. Add questions, options, word limits and keys. Attach a static PNG or enter chart values. In Listening, pair four local audio files, check duration and audition each part. Use **Sources & gaps** to flag anything uncertain. Save incomplete work as a draft.
4. For an existing JSON file, choose **Import JSON**. Review the preview and save a local copy. For an external AI, copy the [English or Chinese conversion prompt](authoring.md). Import its JSON reply and pair media here. OIRP never sends the source files.
5. **Use paper** takes a complete section into practice after your check. Unavailable sections are omitted. To unlock a timed paper, resolve every gap, verify four complete sections and 28–32 minutes of audio including reading time, open each part and tick its confirmation. Check rights, media order and answer keys before the final approval. A new revision needs a fresh check.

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

1. 打开**题库 → 新建试卷**，填写标题、标识和类别。可以先编一个完整单科，例如两题写作。空题库也可直接试用原创写作草稿。
2. 选择 **PDF 与文本**，打开有权使用的 PDF、UTF-8 文本或粘贴文字。选择原页、目标科目和字段，预览变更后写入。答案请单独对照答案页。回到编卷器核对断行、分栏、题型、选项顺序、题号、答案、字数和页码。原文件需另行保管。
3. 可在本机添加静态 PNG 或编写图表数据，按顺序配对四段音轨并逐一试听。无法确定的内容在**来源与待补项**中标记。没完成也可以保存草稿。
4. 已有试卷可选**导入 JSON**，预览后入库。也可先复制[中英文 AI 编卷提示词](authoring.md)，自行选择可信服务，导入返回的 JSON 并在本机补齐媒体。OIRP 不会自动发送原始文件。
5. **选择试卷**后，核对过的完整单科可以练习。严格考试需四科完整、无待补项，四段听力含预读总计 28–32 分钟。展开各部分，对照原稿逐项核对，再确认授权、答案、插图、音轨顺序和时长。每个新版本须重新核对。
6. **管理**中可改本地显示名称、导入新版本、导出或删除。历史作答继续关联原版本。草稿保留来源记录、待补项和附件。完整试卷 v1 含答案和媒体，不含本人作答。请妥善保管导出的明文文件。删除需二次确认，会移除该卷全部版本，保留历史成绩。再次导入会创建新条目，无法自动恢复原有成绩关联。

**容量与恢复**　JSON 上限 160 MiB，整卷附件解码后合计不超过 96 MiB。每段 WAV、MP3 或纯音频 M4A/MP4 不超过 32 MiB、1 小时。每张静态 PNG 不超过 4 MiB、1,600 万像素和单边 8,192 像素。预检不能保证整段可播放。PDF 限 20 MiB、200 页，TXT 限 2 MiB，每页最多 60,000 字符。内置解析不含 OCR，扫描件需对照图片手工核验。部分受保护或超限页面无法显示。旧单卷若迁移失败，请先导出原件、检查剩余容量再重试。版本会分别占用空间。升级或清理前，请按[安装说明](distribution.md)备份。
