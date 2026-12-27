# Create a paper with your own AI · 用自己的 AI 编卷

[English](#english) · [简体中文](#zh-cn)

<a id="english"></a>
## English

**Give the original PDF directly to your own AI.** Choose a tool that accepts PDFs and can read scanned pages if needed. OIRP supplies instructions and checks the JSON you choose to import. It does not upload your files, run OCR, call an API or convert pages automatically. No OIRP API key or Node.js is needed.

| Download | How to use it |
| --- | --- |
| [English prompt](authoring/prompt.en.txt) · [中文提示词](authoring/prompt.zh-CN.txt) | Copy the entire text into a new conversation. Either language works on its own. |
| [Draft v1 JSON Schema](authoring/oirp-draft-v1.schema.json) | Attach as an optional format reference. Import one of the examples below to try a paper. |
| [The Lending Shed](authoring/example-single.json) | Try this first. Two original General Training writing tasks can be reviewed and practised without media. |
| [Harbour](authoring/example-full.json) | Explore a four-skill Academic draft with 80 keyed questions, two writing tasks and a speaking interview. Four listening tracks need local pairing. |

### From a document to a reviewed paper

1. **Get the instructions.** In **Library**, choose **Copy AI prompt · EN** or **Copy AI prompt · 中文**. Paste the whole prompt into a new conversation. Alternatively, choose **Download prompt pack (.txt)** and attach the file or paste its contents. It contains both the prompt in your interface language and the draft v1 schema. The separate downloads above work too.
2. **Attach one test in your AI chat.** Include the original PDF (text or scan) and the matching answer key from the same edition. Specify Academic or General Training, the selected skills or full paper, title and ID. Ask the AI to follow the page layout, apply OCR to scans and make a second, independent pass over the original pages. It should flag gaps or contradictions and never solve questions or invent missing answers.
3. **Bring the draft back to OIRP.** Save the single returned JSON object as a UTF-8 `.json` file, without Markdown or comments. Select **Library → Import JSON → Preview**. Compare the preview with the original, then **Save to library**. Use **Edit paper** to resolve gaps and pair media on your device. If the reply was cut short, request a smaller section and recheck it.

**Before sharing.** Use only material you own or can share for processing with that provider. Remove personal details and credentials. Check the provider’s retention terms. A blank answer sheet is optional and helps locate question numbers. Never use it as an answer key. Attach separate diagrams or recordings only when authorised and supported by the tool. Keep the originals for local pairing. Use authorised screenshots or a checked transcription with page references only if the AI cannot read the PDF. For an entirely local workflow, use the [manual editor](library.md).

### Check the result yourself

- Compare columns, tables, diagrams, word limits, question types, option order and numbers against the source pages. Keep separate references for each question and key, for example `reading.7` and `reading.7.key`. Record `page` as a string. For unpaged text use `""` and a line or paragraph in `note`. An unknown key is `[]`. Only use “NOT GIVEN” if the key explicitly says so.
- The AI should return placeholders without media bytes. In `audio`, `audio/part1.m4a` through `audio/part4.m4a` identify the four slots even for WAV or MP3. Match each `image:shortId` to a local PNG. Check labels, track order, playback and duration. Keep unresolved entries in `missing` until you verify them.
- Practise a complete, checked skill on its own. For exam mode, review all four skills, resolve every gap and confirm the full paper. A valid JSON file may still contain OCR or transcription errors. Back up exports privately, as they can include keys and recordings.

### Format boundaries

- `oirp-draft` v1 wraps `paper` v1 with `sources` and `missing`. Omit unrequested skills. Keep earlier positions with `{}` if a later part alone is supplied. For instance, an excerpt from Task 2 goes in the second writing slot. Preserve original numbering even for an incomplete passage.
- The downloadable JSON Schema (2020-12) describes the media-free AI exchange format. It rejects extra fields, embedded media and mismatched slot names. Local draft import also supports editable gaps and previously packed data. OIRP separately checks aggregate limits, skill completeness, numbering, scoring rules and media. Validation cannot establish permission, answer accuracy or audio quality.
- The [v1 paper guide](papers.md) describes the 19 question kinds, media limits, timing and optional CLI. Existing complete v1 papers remain importable. The CLI operates on the complete inner `paper` object, without the draft wrapper. Keep the draft when you need the source trail.

<a id="zh-cn"></a>
## 简体中文

**把原始 PDF 直接交给自己的 AI。** 请选择能读 PDF 的工具。若是扫描版，请确认工具能识别扫描页。OIRP 提供编卷提示词，在本机校验你导入的 JSON。它不会上传原件、执行 OCR、调用 API 或自动转换页面。无需在 OIRP 配置 API 密钥或安装 Node.js。

| 下载 | 用法 |
| --- | --- |
| [中文提示词](authoring/prompt.zh-CN.txt) · [English prompt](authoring/prompt.en.txt) | 任选一种语言，全文复制到新对话即可。 |
| [草稿 v1 JSON Schema](authoring/oirp-draft-v1.schema.json) | 可附给 AI 作格式参考。它只描述格式，不能当作试卷导入。 |
| [The Lending Shed 单科示例](authoring/example-single.json) | 建议先试这份。包含两道原创培训类写作题，核对后不需要媒体即可练习。 |
| [Harbour 四科示例](authoring/example-full.json) | 学术类草稿，含 80 道有答案的听读题、两道写作题和一套口试。四段听力仍需在本机配对。 |

### 从材料到核对完成的试卷

1. **取得提示词。** 在**题库**点**复制 AI 编卷提示词 · 中文**或**复制 AI 编卷提示词 · 英文**，把全文粘贴到新对话。也可点**下载提示词包（.txt）**，把文件附给 AI 或粘贴文件内容。包内含当前界面语言的提示词和草稿 v1 格式定义。上表也提供分开的文件。
2. **直接把一套试卷交给自己的 AI。** 附上文字版或扫描版 PDF 原件、同一版本的对应答案页，注明学术类或培训类、单科或整卷、标题和标识。请 AI 按版面顺序读取，对扫描页做 OCR，再独立重读一遍原页，逐项比对。缺失、模糊或冲突的内容须标记待补，不解题、不猜答案。
3. **回到 OIRP 导入草稿。** 把返回的单个 JSON 对象保存为 UTF-8 编码的 `.json` 文件，去掉代码围栏和说明。点 **题库 → 导入 JSON → 预览**，对照原稿检查，再点**保存到题库**。点**编辑试卷**核对待补项并在本机配对媒体。若回复被截断，请缩小范围，重新整理并核对。

**分享前先核实授权。** 仅把原创或获准交给该服务处理的内容发给对方，移除个人信息和凭据，查看服务商的数据保留条款。可另附空白答题卡辅助定位题号，不能把它当成答案表。只有获得授权且工具支持时才另附插图或录音，原件留在本机用于配对。仅当 AI 读不了 PDF 时，再提供获准分享的截图或带页码的准确转录稿。如需全程离线，可用[本机编卷器](library.md)。

### 对照原件亲自复核

- 检查分栏、表格、插图、字数限制、题型、选项顺序和题号。题目和答案分别记录来源，例如 `reading.7` 和 `reading.7.key`。`page` 用字符串。纯文本无页码时填 `""`，在 `note` 中注明行号或段落。缺答案填 `[]`，只有答案表明确给出时才能填“NOT GIVEN”。
- 请 AI 只写媒体占位符。`audio` 字段中的 `audio/part1.m4a` 至 `audio/part4.m4a` 对应四个听力位置，实际文件是 WAV 或 MP3 也沿用这些标记。为每个 `image:shortId` 选择本地 PNG。核实图中文字，逐段试听并检查顺序和时长。每个待补项核实后再从 `missing` 中移除。
- 核对完整的单科可独立练习。严格考试需四科齐全、解决全部待补项并人工确认整卷。JSON 通过校验后仍可能有识别或转录错误。导出文件可能包含答案和录音，请妥善私存。

### 格式边界

- `oirp-draft` v1 在 `paper` v1 外增加 `sources` 和 `missing`。未要求的科目可以省略。只有后面的部分时，前面的槽位用 `{}` 占位。例如仅有第二道写作题时，要保留它在数组中的第二个位置。即使文章不全也要保留原题号。
- 可下载的 JSON Schema（2020-12）用于不含媒体数据的 AI 交换格式，会拒绝多余字段、内嵌媒体和位置错配的音轨标记。本地草稿导入还支持待编辑的缺项及已有的打包数据。OIRP 会另行检查总量、科目完整性、题序、判分规则与媒体。格式校验无法证明版权许可、答案准确性或播放质量。
- [v1 试卷指南](papers.md) 列出 19 种题型、媒体限制、时长和可选命令行操作。已有完整 v1 试卷仍可导入。命令行工具读取完整的内层 `paper` 对象，不带草稿外层。需要保留来源时，请另存原草稿。
