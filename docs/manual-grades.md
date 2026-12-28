# Review Writing or Speaking without an API key

[简体中文](#中文操作指南) · [Response schema v1](scoring/review-v1.schema.json) · [Scoring references and limitations](../calibration/README.md)

OIRP is an independent, unofficial practice simulator. **Manual review** works with a tutor or an AI service you choose. You can leave the API switched off. OIRP prepares the material and checks the response on your device. You decide whether to share anything.

## Get feedback

1. Open the saved result, select **Writing** or **Speaking**, then choose **Manual review · no key**. Keep the original paper available.
2. Choose what to share. Writing includes both questions, any text or numerical chart data, both responses and the scoring guidance. Speaking starts in **Transcript only**. Enter your own words. Choose **With recordings** for an audio-capable reviewer. This leaves the transcript out unless you select **Include my transcript as well**.
3. Open **Preview and download files** to inspect the exact prompt. Choose **Copy English prompt** or **复制中文提示词**. Paste it into your own AI or give it to a tutor. The prompt already contains the questions, selected responses, assessment criteria and JSON template. You can also save a text prompt or request JSON.
4. For audio, attach **Save interview WAV** or the complete set from **Save individual clips**. Choose one method. The prompt contains the timing manifest. The sound is in separate WAV files. **Import the reply before quitting or reloading.** OIRP keeps the original recordings and draft transcript in the current session.
5. Paste the returned JSON or choose **Open JSON file**. Use one UTF-8 JSON object up to 256 KiB. Choose **Check JSON**, inspect the cited evidence, then **Save feedback**. **Replace feedback** updates the review for this skill on the selected attempt. If a check fails, correct the response and try again. Checking alone leaves your saved feedback unchanged.

A blank template or a reply with no verified ratings cannot replace feedback. If a partial review would remove a saved estimate, read the warning and opt in before choosing **Replace feedback**. Editing the JSON clears that choice.

For API reviews, the transcript is read-only while the request is pending. A failed second opinion or an incomplete review leaves the previous estimate intact. Inspect the unsaved reply on the result page. If the local write fails, choose **Retry local save** before leaving the session. This uses the returned feedback without contacting the reviewer again. Editing the transcript invalidates the pending retry. An unanswered request or a failed model response cannot be recovered by retrying storage.

Share only material you have permission to send. Read the recipient’s retention terms, especially for recordings. The exported request excludes credentials, API settings, local paper and attempt IDs, raw timestamps, other skills and other attempts. Anything you wrote or recorded can itself identify you. Review clipboard contents and downloaded files accordingly. Saved and exported feedback includes the reviewer’s quotations and edits. A short answer may be quoted in full.

## What the estimate means

| Material | Local checks and limits |
| --- | --- |
| Writing | Task 1 uses TA, CC, LR and GRA. Task 2 uses TR, CC, LR and GRA. OIRP averages each task’s four criteria, then uses `(Task 1 + 2 × Task 2) / 3`. It rounds only the final estimate to the nearest half band, with ties upward. Embedded images are omitted. If Task 1 depends on an omitted image and there is no numerical chart, TA and the section estimate stay blank. |
| Transcript | Only lexical resource (LR) and grammatical range and accuracy (GRA) are eligible. Fluency and coherence (FC), pronunciation (P) and the interview estimate stay blank. |
| Recordings | One holistic review covers all three parts, with FC, LR, GRA and P equally weighted. A section estimate requires at least 30 seconds of usable clips, sufficient signal across the interview, all four supported ratings and verified citations across all three parts. |

A dash means the evidence was missing, uncertain or inconsistent. Each returned criterion needs a reason. Use `band: null`, `confidence: "low"`, empty strings for `evidence` and `next`, and null location fields where applicable if the reviewer cannot judge it. OIRP withholds low-confidence scores and never fills a missing criterion with zero. A numeric band must be 1–9 in 0.5 steps. Totals supplied by a reviewer are rejected. These are local practice rules. The estimates do not establish official performance.

### Evidence checks shared with API reviews

- A rated quote must include at least two complete words with four or more letters or digits in total. An authentic 1–20 word Writing answer rated Band 1 may instead be quoted in full. A contraction, hyphenated word, decimal or time counts once. A correction can target a single word, number or punctuation mark. Quote the entire word or number, including all three digits in `120`.
- Give specific feedback for both `reason` and `next`. The local minimum for each is two substantive words and eight letters, or four Chinese characters. Repeating a single character and using markup as filler fail these checks. Software cannot establish whether a comment is pedagogically useful.
- Each citation must span at least 0.5 seconds. At least 0.15 seconds and 10% of its frames must exceed the signal floor. An interview estimate needs at least 10 seconds of above-floor signal overall, including at least 2 seconds and 10% of the usable duration in **each** part. A frame counts once if at least one PCM16 channel exceeds 90 in absolute value both before and after local offset removal. OIRP estimates the offset separately per channel in 20 ms windows, omitting one minimum and maximum when possible. A constant offset alone contributes no signal. A clip with at most 0.05 seconds of such frames is excluded as quiet.

These conservative local checks can withhold a valid quiet answer or accept a noise source. They measure signal presence only. They are independent of the official band descriptors and do not establish speech quality, rater accuracy or authenticity.

## Fix a reply that will not import

- **Wrong request.** Use the response template from the same result and mode. A local SHA-256 fingerprint called `binding` covers the selected attempt, original paper, track, prompts, exact responses and any selected WAVs. Changing the prompt language alone is fine. Editing a transcript, changing a clip or switching attempts needs a fresh request. Do not copy a binding from another review. Matching detects mix-ups and cannot authenticate a reviewer.
- **Wrong quotation.** Text evidence must appear in the corresponding answer or transcript. Matching respects case and collapses whitespace. Corrections need an exact original, a changed English revision and a reason. For audio, corrections must refer to cited words. If you include a transcript with the recordings, quotes must also match that transcript. If it is inaccurate, correct it or request a new audio-only review.
- **Wrong time.** Cite `part` and the usable `clip` ID. Use seconds within that clip, with `0 ≤ start < end ≤ seconds`. A manifest entry with `clip: null` is quiet. It remains in the complete recording to preserve timing. For `OIRP-interview.wav`, subtract the clip’s `offset` from each file timestamp. For example, if a clip starts at 12.5 seconds, a passage from 14 to 16 seconds uses `start: 1.5` and `end: 3.5`. The displayed clip number is the original file position.
- **Unusable audio.** OIRP checks PCM16 WAV structure, the total size limit of about 40 MB, the selected files and the presence of a signal in each cited time range. These checks cannot distinguish speech from noise or verify what a reviewer heard. Replay the clip. If the reviewer could not listen, use transcript mode or leave the audio ratings blank.
- **Wrong file.** Ask for one response in the downloaded template with no extra fields. The request, schema and blank template are separate files. The blank template represents no ratings.

## Examples and reproducibility

The [Writing reply](scoring/writing-v1.json), [transcript reply](scoring/speaking-text-v1.json) and [audio abstention](scoring/speaking-audio-v1.json) match only the [synthetic examples](scoring/samples.cjs). The last sample uses tones without speech, so every criterion is unscored. The samples illustrate format and arithmetic. They provide no evidence of grading accuracy. The [JSON Schema](scoring/review-v1.schema.json) checks structure. OIRP performs the checks that require the actual local attempt.

Developers can run `node --test tests/manual-grades.test.cjs` or reproduce one example with `node docs/scoring/samples.cjs writing-v1.json`. The app requires no Node installation. Browser matching uses Web Crypto in a secure context such as HTTPS or localhost.

## 中文操作指南

OIRP 是独立开发的非官方练习模拟器。手动评分无需 API 密钥，可以交给自己选择的 AI 或老师。生成请求和校验评分均在本机完成。OIRP 不会替你上传材料。

1. 打开原试卷对应的成绩，选择**写作**或**口语**，点击**手动评分 · 免密钥**。
2. 写作请求包含两道原题、文字或数值图表、两篇作答和评分说明。口语默认**仅转写稿**，请填入本人作答。选择**使用录音**后，默认不附转写稿，勾选**同时附上转写稿**才会附带。
3. 展开**预览与下载文件**核对内容。点击**复制中文提示词**或 **Copy English prompt**，自行交给可信的 AI 或老师。提示词已经包含所选材料、评分要求和返回模板，也可下载提示词文本或请求 JSON。
4. 录音评分还需另附**导出整场 WAV**生成的文件，或通过**单独导出片段**保存的全部 WAV。两种方式选一种即可。**请在退出或刷新前导入评分。** 原始录音和转写稿草稿仅保留在当前会话。
5. 粘贴返回的 JSON 或点击**打开 JSON 文件**，使用不超过 256 KiB 的单个 UTF-8 JSON 对象。点击**校验 JSON**，核对引用和建议后再**保存评分**。已有评分时，**替换原评分**只更新本次作答的对应科目。校验失败可以修正后重试，单独校验不会覆盖已保存的反馈。

空白模板和没有有效单项分数的回复不能替换评分。如果部分反馈会移除已有估分，须先勾选确认，再点**替换原评分**。编辑 JSON 后须重新确认。

使用 API 评分时，等待回复期间转写稿只读。第二个模型请求失败或复评不完整时，原有估分保留，可在成绩页查看未保存的反馈。如果模型已经回复、本机写入失败，请在退出前点**重试本地保存**。它会利用已有回复，不会再次请求模型。编辑转写稿会让旧回复的重试失效。模型没有返回结果时，重试本地保存无法恢复该结果。

只分享有权提供给对方的材料，尤其要确认录音和文件的留存方式。请求不含凭据、接口配置、本地试卷或作答编号、原始时间戳和其他作答。你的文字、声音、剪贴板和下载文件仍可能包含个人信息。引文和改写会随成绩保存和导出，短答可能被全文引用。

### 如何看懂估分

- **写作**每题四项等权。任务 1 为 TA、CC、LR、GRA，任务 2 为 TR、CC、LR、GRA。两题按 1 比 2 加权，保留中间精度，最后按本软件规则就近取半分，正中间向上取。嵌入图片不会导出。任务 1 依赖未附图片且无数值图表时，TA 和写作总估分留空。
- **仅转写稿**只能评估词汇资源 LR 和语法多样性与准确性 GRA。流利与连贯 FC、发音 P 和整场估分留空。
- **录音**按整场口试综合评估，FC、LR、GRA、P 等权。整场估分要求四项依据有效，可用录音合计至少 30 秒，各阶段有足够声音信号，通过核验的引用覆盖三个阶段。
- **缺项**用 `band: null` 和 `confidence: "low"`，填写原因，`evidence` 与 `next` 留空字符串，定位字段如有则填 null。低置信度评分不计入估分，缺项不按零分计算。数字评分必须为 1 至 9 的整数或半分。请勿附加总分。估分仅供练习参考。

### 手动评分和 API 评分共用的依据校验

- 评分引文至少包含两个完整词，字母和数字合计不少于四个。真实英文写作仅 1 至 20 词且评为 1 分时，可改引全文。缩写、连字符连接的单词、小数和时间各计一个词。修改可针对一个词、数字或标点。单词和数字须完整引用，例如 `120` 要保留三位数字。
- `reason` 和 `next` 应各自提供具体反馈。每项至少四个汉字，或至少两个实词且合计至少八个字母。反复填写同一个字或用标签凑数无法通过校验。软件无法判断建议的实际教学价值。
- 每次引用至少 0.5 秒，超过信号门槛的帧需达到 0.15 秒且占该区间至少 10%。整场估分要求超过门槛的声音帧合计至少 10 秒，且**每个阶段**都达到 2 秒并占该阶段可用时长的至少 10%。PCM16 任一声道的采样绝对值在去除局部偏移前后均大于 90 时，该帧计入一次。每个声道按 20 毫秒分段计算均值，采样点足够时各去掉一个最大值和最小值。仅有固定偏移的片段不会计入。此类声音帧合计不超过 0.05 秒的片段视为静音。

以上为 OIRP 自定的保守检查条件，独立于官方分档标准。它们只能判断信号是否存在，可能漏掉较轻的讲话，也可能把噪声算作声音，无法证明语音质量、真实性或评分准确度。

### 导入失败时

- **答卷不匹配**。请使用本次作答与相同模式生成的模板。`binding` 是本机计算的 SHA-256 匹配标识，覆盖本次作答、原卷、考试类别、题干、原始答卷和所选录音。切换提示词语言不影响匹配。更改转写、录音或作答后请重新生成请求。不要自行替换标识。该检查用于防止串卷，无法证明评分者身份。
- **引文不匹配**。按题逐字引用，区分大小写，连续空白按一个空格处理。修改建议需写出原文、不同的英文修改及原因。录音修改必须来自已定位的引用。若同时附带转写稿，引用也需与转写吻合。转写有误时请更正，或只附录音重新申请评分。
- **时间不匹配**。使用清单中的 `part` 和可用的 `clip` 编号，按片段内秒数填写 `0 ≤ start < end ≤ seconds`。`clip: null` 表示静音片段，整场文件仍保留该段。整场 WAV 的时间需减去相应 `offset`。若片段从 12.5 秒开始，整场第 14 至 16 秒对应片段内 1.5 至 3.5 秒。报告显示原始文件位置。
- **录音不可用**。本机检查 PCM16 WAV、约 40 MB 的总大小上限、片段和引用时间内是否有声音信号。程序无法将噪声与真实讲话可靠区分，也无法确认评分者听到的内容，请回听核实。无法听取音频时请使用转写模式或将录音评分留空。
- **文件格式不符**。请让对方按本次模板返回单个 JSON 对象，移除额外字段。请求、格式规范和空白返回模板是不同文件。空模板表示各项均未评分。

[写作示例](scoring/writing-v1.json)、[口语转写示例](scoring/speaking-text-v1.json)和[录音缺项示例](scoring/speaking-audio-v1.json)仅对应[原创合成材料](scoring/samples.cjs)。录音示例只有音调，没有真人讲话，因此各项留空。示例仅演示格式与核分流程，不能用来证明评分准确率。浏览器需通过 HTTPS 或 localhost 等安全环境使用 Web Crypto。本功能无需安装 Node。
