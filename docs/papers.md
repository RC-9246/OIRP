# OIRP paper format v1 · 自备题库格式

[中文说明](#中文说明) · [English guide](#english-guide) · [字段与题型 / Field reference](#schema)

## 中文说明

**无需命令行**　打开[本地题库](library.md)就能编写、预览和修订试卷。也可复制[外部 AI 编卷提示词](authoring.md)。以下命令行流程仍支持原有的完整四科 v1 文件。

**已有完整试卷**　从 OIRP 首页点 **导入试卷**，选择一个 UTF-8 JSON 文件。它应包含听、读、写、说四科，听力音频已嵌入。导入现成文件无需 Node.js。请先用练习模式逐段试听并核对题序、图表和答案。

**培训类样卷**　在首页点 **Academic / Harbour**，选择 **Bellhaven · Pilot** 即可参加这套原创 GT 练习。若要编辑，执行 `node tools/paper.cjs template-gt "../my-paper/draft.json"`，再按下方步骤打包。内置两卷共用听力、口语和四段音轨，Bellhaven 听力第 26–30 题演示下拉框。

**命令行编卷**　准备 Node.js 22 或更高版本。在源码根目录开终端，把下面的 `../my-paper` 换成自己在仓库外创建的文件夹。工具只用 Node.js 自带模块，支持 macOS 和 Windows。

1. 导出可编辑模板。它包含 OIRP 的完整原创样题和答案，音频位置暂用标记表示。

   ```sh
   node tools/paper.cjs template "../my-paper/draft.json"
   ```

2. 用文本编辑器修改 `draft.json`，换上独立的 `id`、标题、试题、答案、解析及口试问题。保留 `audio/part1.m4a` 至 `audio/part4.m4a` 四个标记，即使实际文件为 WAV 或 MP3 也一样。题号、选项和题型规则见[下表](#schema)。
3. 在 `../my-paper/audio` 放四个普通文件。文件名依次为 `part1`、`part2`、`part3`、`part4`，每个仅有一种小写扩展名 `.m4a`、`.wav` 或 `.mp3`。不要放同编号的多个版本或符号链接。按题目顺序录制，包含各段说明、预读和段内停顿。严格模式要求四段合计约 **28–32 分钟**。OIRP 最后另给 **120 秒**检查，请勿再把这段时间录进音频。
4. 打包再校验，两个命令都成功后，在首页导入 `ready.json`。工具不会覆盖已有文件。再次编卷时请用新文件名。

   ```sh
   node tools/paper.cjs pack "../my-paper/draft.json" "../my-paper/audio" "../my-paper/ready.json"
   node tools/paper.cjs validate "../my-paper/ready.json"
   ```

**容量和排错**　完整 JSON 文件最多 160 MiB。嵌入媒体按解码前的原文件字节计，合计最多 96 MiB，单段音频最多 32 MiB，单张 PNG 最多 4 MiB。体积过大时可用单声道 AAC 编码的 M4A。校验会检查文件结构、题号、答案、媒体头和大小。实际解码、时长及内容要在目标设备确认。错误位置如 `reading[1].groups[0].items[2]` 对应第 2 篇、第 1 组、第 3 个题目。方括号内下标从 0 开始。

**版权与隐私**　只使用原创或已获许可的内容。打包文件含答案和原始录音，可直接读取。在仓库外保存文件，勿将个人材料、未经许可的试题和系统语音输出提交给公共仓库。OIRP 原创文字样例适用 [GPL-3.0-only](../LICENSE)。导入材料的权利归属不变，系统语音另受各平台条款约束。脚本只在本地读写文件，不发网络请求。

## English guide

Use the [visual library](library.md) or the [external AI conversion prompt](authoring.md) to start without a command line. The original complete four-section v1 tools below remain available.

**Import a finished paper.** Choose **Import paper** on the OIRP home screen and select one UTF-8 JSON file containing all four skills and the embedded listening recordings. No Node.js installation is needed for this step. Use practice mode first to check playback, question order, charts and keys.

**General Training pilot.** Select **Academic / Harbour → Bellhaven · Pilot** to practise without any file import. To edit a copy, use `node tools/paper.cjs template-gt "../my-paper/draft.json"` in place of the template command below. The two papers share four listening tracks and a speaking interview. Bellhaven uses dropdowns for Listening 26–30.

**Command-line authoring.** Run the commands below from the source root with Node.js 22 or later. The tool has no external dependencies. Replace `../my-paper` with an existing folder outside the repository.

1. Run `node tools/paper.cjs template "../my-paper/draft.json"` to get a complete editable copy of the original paper. Keep the four markers `audio/part1.m4a` through `audio/part4.m4a` unchanged, even for WAV or MP3 recordings. Replace the ID, title, tasks, keys, explanations and speaking prompts as needed.
2. Place one regular file for each of `part1` through `part4` in `../my-paper/audio`. Use one lowercase extension per part, chosen from `.m4a`, `.wav` and `.mp3`. Remove duplicate formats and symbolic links. Include instructions, preview time and internal pauses in the recordings. Strict mode expects **28–32 minutes of audio in total**. OIRP adds a separate **120-second** final check.
3. Run the two commands below, then import `ready.json`. Use a new output name each time. Existing files are protected against accidental replacement.

   ```sh
   node tools/paper.cjs pack "../my-paper/draft.json" "../my-paper/audio" "../my-paper/ready.json"
   node tools/paper.cjs validate "../my-paper/ready.json"
   ```

The JSON file may be up to 160 MiB. Media limits before base64 encoding are 32 MiB per track, 4 MiB per PNG and 96 MiB combined. Mono AAC in M4A generally keeps file sizes small. Validation checks structure, numbering, keys, file headers and sizes. Verify duration and decoding in the desktop app. Error paths use zero-based indices. For example, `reading[1].groups[0].items[2]` points to the third question in the first group of passage two.

**Rights and privacy.** Bundle original or authorised material only. The file contains readable answer keys and complete recordings. Keep personal papers, restricted content and system-voice output outside public repositories. OIRP’s original text examples use [GPL-3.0-only](../LICENSE). Importing a paper leaves rights to that material unchanged. System voices have separate platform terms. The CLI reads and writes local files only.

<a id="schema"></a>
## 字段与题型 / Field reference

| 字段 · Field | 规则 · Rule |
|---|---|
| `version`, `id`, `title`, `track` | 版本号为数字 `1`。标识以英文字母或数字开头，限 80 字符，后续可含 `.`、`_`、`-`。 / Use numeric version `1`, a short ASCII ID beginning with a letter or digit, a title and either `Academic` or `General Training`. |
| `listening` | 四段，每段 10 题。 / Four parts of 10 questions. Each has `title`, `groups` and `audio`. A packed track uses a base64 data URI with media type `audio/mp4`, `audio/mpeg` or `audio/wav`. |
| `reading` | 三篇共 40 题，每篇含段落。 / Three parts, 40 questions total. Each has `title`, `groups` and `paragraphs`. Each paragraph has `text` and an optional `label`. |
| `groups[]` | 题组含类型、说明、题目，可含标题、选项和插图。 / Required fields are `kind`, `instruction`, `items`. Optional fields include `title`, `options` and `figure`. |
| `items[]` | 听力和阅读各从 1 至 40 连续编号。 / `n` runs from 1 to 40 separately in each skill. Include `prompt` and `key` as an array of accepted strings. Add `explanation` for review. One `___` marks the input position. |
| `writing` | 两题按顺序排列，最低字数 150、250。GT 第一题可导入书信任务。 / Two tasks each with `prompt` and `min` set to 150 then 250. An optional `figure` or a `chart` can accompany the prompt. Use a letter prompt for GT Task 1. |
| `chart` | 每个系列的数据长度对应标签数。 / Provide `title`, `unit`, `labels` and `series`. Each series needs a `name` and one numeric entry in `values` per label. |
| `speaking` | 一、三部分及追问使用问题数组，第二部分题卡为可换行文本。 / Use arrays of questions for `intro`, `follow`, `discussion`, and a single multiline string for `card`. |

| `kind` | 作答与答案 · Interaction and keys |
|---|---|
| `form`, `note`, `summary`, `sentence`, `short`, `flow`, `diagram`, `map` | 填写文本，或用选项作答。 / Text by default. List permitted variants separately, e.g. `["six","6"]`. Optional group `limit` counts words including numbers. Add `options` for a choice bank. |
| `table` | 表头和每行列数相同。 / Put `columns` on the group and a `row` array on each item. Include exactly one `___` in the row. Keep an accessible `prompt` for each item. |
| `single`, `select` | 单选或下拉。 / Set `options` on the group or the item. Supply 2–26 distinct choices without prefixes. Use one uppercase letter in `key`, e.g. `["B"]`. |
| `multi` | 多选每个正确选项 1 分，顺序不限。 / Put the question in `title`, use group `options` and set `pick` equal to the number of numbered items. Each has `prompt: ""` and one distinct correct choice letter. Each correct selection earns a separate mark, in either order. |
| `tfng`, `ynng` | 无需自定义选项。 / Omit `options`. Use one of `TRUE`, `FALSE`, `NOT GIVEN` or one of `YES`, `NO`, `NOT GIVEN`, respectively. |
| `headings`, `information`, `features`, `endings`, `matching` | 题组设置选项可用拖动和下拉。 / Set group `options` to enable dragging or a drop-down list. Headings take lowercase Roman keys such as `["iv"]`. Other matches take uppercase letters. |

正文使用纯文本。插图可用纯文本或内嵌 PNG。禁止链接、HTML 和任意文件路径。 / Use plain text throughout. A `figure` can also contain a `data:image/png;base64,…` URI. PNG dimensions may be up to 8,192 pixels per side and 16 million pixels overall. External links, HTML, arbitrary file references and unknown fields are rejected.

### 单次使用的选项 / Single-use banks

对于含题组级 `options` 的 `map`、`matching`、`select`、`summary`、`endings`、`headings` 或 `information`，仅当原题明确限用一次时，可将完整独立句 `Use each letter once only.` 放在 `instruction` 末尾。也可将 `letter` 改为 `option`、`word`、`heading` 或 `ending`。保存前请核对原文。不得根据答案猜测复用规则。选项不够或标准答案重复会阻止该单科进入新考试。原文件、其他完整单科和旧成绩仍可访问。旧版已开始的考试继续使用原控件。

For these seven group types the final standalone sentence above opts the shared bank into single use. Include the sentence only when the original instructions require it. The importer checks that there are enough choices and that keys are distinct. A conflict can be edited as a draft. A sitting already started with the older controls keeps them on recovery. Other v1 lists, including reusable feature grids, keep their existing interaction.

在限用一次的摘要和句尾词块题中，拖到另一个已填位置会把原词块退回列表。聚焦词块后用方向键跳到相邻空位，按 Delete 或 Backspace 退回。也可使用下拉框。 / In a single-use summary or sentence-ending exercise, dropping onto another answer returns the displaced word to the list. Focus a word and use an arrow key to move it to a vacant slot. Delete and Backspace return it. A native picker is also available.

### 多选题组示例 / Example group

```json
{
  "kind": "multi",
  "instruction": "Choose TWO letters.",
  "title": "Which TWO facilities are free at weekends?",
  "options": ["Swimming pool", "Tennis courts", "Cycle park", "Gym"],
  "pick": 2,
  "items": [
    {"n": 1, "prompt": "", "key": ["A"]},
    {"n": 2, "prompt": "", "key": ["C"]}
  ]
}
```

把示例放入现有题组位置并按实际顺序修改题号。 / Insert this group within a complete part and adjust the numbers to match its position.
