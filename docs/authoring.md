# Create a paper with your own AI · 用自己的 AI 编卷

[English](#english) · [简体中文](#zh-cn)

<a id="english"></a>
## English

You can use an existing chat or a local model that accepts your materials. **OIRP needs no API key, Node.js or connection to that model.** For this workflow the original PDF or text stays with you and the tool you choose. OIRP receives the JSON you import and the media you select locally.

| Download | How to use it |
| --- | --- |
| [English prompt](authoring/prompt.en.txt) · [中文提示词](authoring/prompt.zh-CN.txt) | Copy the entire text into a new conversation. Either language works on its own. |
| [Draft v1 JSON Schema](authoring/oirp-draft-v1.schema.json) | Attach as an optional format reference. Import one of the examples below to try a paper. |
| [The Lending Shed](authoring/example-single.json) | Try this first. Two original General Training writing tasks can be reviewed and practised without media. |
| [Harbour](authoring/example-full.json) | Explore a four-skill Academic draft with 80 keyed questions, two writing tasks and a speaking interview. Four listening tracks need local pairing. |

### From a document to a reviewed paper

1. **Choose what to share.** Use only material you own or have permission to process with the chosen provider. Remove personal data, credentials and unrelated pages. Check the provider’s retention terms. For private work use a suitable local tool or enter the paper in the editor yourself. Copying the prompt shares no files.
2. **Choose one paper.** Open **Paper library → Copy AI prompt** or use one of the text downloads above. Paste the prompt and supply the selected material directly to your tool. Include the matching answer pages. For a short trial you can paste plain text and add “General Training, Writing only. Use ID lending-trial and title Lending trial. Keep missing content blank.” For a full paper specify the track, all four skills, the paper ID and the title. Keep audio and illustrations on your device. You can provide the schema alongside the prompt. Examples show structure only.
3. **Import the reply.** Save the returned JSON object as a UTF-8 `.json` file, without a code fence or surrounding message. Use **Paper library → Import JSON** and select that draft. If the tool truncated the text, request one smaller scope and recheck it. Never substitute plausible answers to clear a warning. A rejected field can be corrected in the JSON or by asking for a corrected export.
4. **Compare with the original.** Check each text, task, question type and number, option order, limit, key and source location. A question and its answer may be on different pages. For example, `reading.7` locates the question and `reading.7.key` locates its answer. `page` is a string. For unpaged text use `""` and identify a line or paragraph in `note`. An unknown key is `[]`. “NOT GIVEN” is an answer only when explicitly supplied. A valid file can still contain OCR or transcription errors.
5. **Pair media and review.** Select your local files in the editor. `audio/part1.m4a` through `audio/part4.m4a` identify listening slots in order, even for MP3 and WAV files. Only the `audio` field can contain these markers. Use a note such as `listening.part1 — attach track 1` in `missing`. Match every `image:shortId` to the corresponding PNG. Verify image labels, listen to all four tracks, and check order and duration. Remove each missing entry only after resolving it. Save and confirm the reviewed version.
6. **Practise before a strict run.** A complete, checked skill can be used on its own for practice. Partial drafts, unpaired media and unresolved issues cannot qualify a paper for a full strict run. Preserve a local backup before editing. A saved export may contain readable keys and recordings. Store it privately.

### Format boundaries

- `oirp-draft` v1 wraps `paper` v1 with `sources` and `missing`. Omit unrequested skills. Keep earlier positions with `{}` if a later part alone is supplied. For instance, an excerpt from Task 2 goes in the second writing slot. Preserve original numbering even for an incomplete passage.
- The downloadable JSON Schema (2020-12) describes the media-free AI exchange format. It rejects extra fields, embedded media and mismatched slot names. Local draft import also supports editable gaps and previously packed data. OIRP separately checks aggregate limits, skill completeness, numbering, scoring rules and media. Validation cannot establish permission, answer accuracy or audio quality.
- The [v1 paper guide](papers.md) describes the 19 question kinds, media limits, timing and optional CLI. Existing complete v1 papers remain importable. The CLI operates on the complete inner `paper` object, without the draft wrapper. Keep the draft when you need the source trail.

<a id="zh-cn"></a>
## 简体中文

可以使用已有的 AI 对话工具或能读取材料的本地模型。**OIRP 无需配置 API 密钥，也无需安装 Node.js 或连接该模型。** 在这条流程中，原 PDF 或文本由你直接交给所选工具。OIRP 只接收你导入的 JSON 和你在本机选择的媒体。

| 下载 | 用法 |
| --- | --- |
| [中文提示词](authoring/prompt.zh-CN.txt) · [English prompt](authoring/prompt.en.txt) | 任选一种语言，全文复制到新对话即可。 |
| [草稿 v1 JSON Schema](authoring/oirp-draft-v1.schema.json) | 可附给 AI 作格式参考。它只描述格式，不能当作试卷导入。 |
| [The Lending Shed 单科示例](authoring/example-single.json) | 建议先试这份。包含两道原创培训类写作题，核对后不需要媒体即可练习。 |
| [Harbour 四科示例](authoring/example-full.json) | 学术类草稿，含 80 道有答案的听读题、两道写作题和一套口试。四段听力仍需在本机配对。 |

### 从材料到核对完成的试卷

1. **选择可分享的材料。** 仅处理自己原创或已获许可交给所选服务处理的内容。删除个人信息、凭据和无关页面，查看服务商的数据保留条款。敏感材料可以交给合适的本地工具处理，或在编辑器里自行录入。复制提示词不会分享文件。
2. **指定一套试卷。** 把提示词和材料直接交给选定的工具，附上对应的答案页。单科试用时，可以粘贴纯文本并补充“General Training，只整理写作。id 用 lending-trial，标题用 Lending trial。缺失内容留空。”整卷则写清类别、四科范围、试卷标识和标题。音频和插图留在本机。可另附 Schema，示例只用于说明结构。
3. **导入回复。** 把返回的 JSON 对象保存为 UTF-8 编码的 `.json` 文件，去掉代码围栏和额外说明。选择**本地题库 → 导入 JSON**，打开这份草稿。若回复被截断，可缩小范围重新整理并核对。遇到校验错误，可修正相应字段或请工具重新导出，不要为了消除提示而猜答案。
4. **逐项对照原件。** 检查原文、任务、题型、题号、选项顺序、字数限制、答案和来源。题目与答案可能在不同页，例如 `reading.7` 指向题目，`reading.7.key` 指向答案。`page` 用字符串。纯文本无页码时填 `""`，在 `note` 里注明行号或段落。缺答案填 `[]`，只有原答案明确给出时才能填“NOT GIVEN”。文件通过校验后仍可能存在识别或转录错误。
5. **本机配对并人审。** 在编辑器选择本地文件。`audio/part1.m4a` 至 `audio/part4.m4a` 按顺序标记四个听力位置，即便实际音频是 MP3 或 WAV 也沿用这些标记。标记只能出现在 `audio` 字段。`missing` 中可写 `listening.part1 — 待配对第 1 段音轨`。为每个 `image:shortId` 选择对应 PNG，核实图中文字，逐段试听并检查顺序和时长。每个待补项处理完毕后再删除，保存并确认核对过的版本。
6. **先练习再严格模拟。** 已核对完整的单科可以独立练习。残卷、未配对的媒体或未处理的待补项都会阻止整卷进入严格考试。编辑前请保留本地备份。导出的文件可能包含可直接读取的答案和录音，请妥善私存。

### 格式边界

- `oirp-draft` v1 在 `paper` v1 外增加 `sources` 和 `missing`。未要求的科目可以省略。只有后面的部分时，前面的槽位用 `{}` 占位。例如仅有第二道写作题时，要保留它在数组中的第二个位置。即使文章不全也要保留原题号。
- 可下载的 JSON Schema（2020-12）用于不含媒体数据的 AI 交换格式，会拒绝多余字段、内嵌媒体和位置错配的音轨标记。本地草稿导入还支持待编辑的缺项及已有的打包数据。OIRP 会另行检查总量、科目完整性、题序、判分规则与媒体。格式校验无法证明版权许可、答案准确性或播放质量。
- [v1 试卷指南](papers.md) 列出 19 种题型、媒体限制、时长和可选命令行操作。已有完整 v1 试卷仍可导入。命令行工具读取完整的内层 `paper` 对象，不带草稿外层。需要保留来源时，请另存原草稿。
