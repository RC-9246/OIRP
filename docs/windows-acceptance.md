# Windows x64 实体机验收 · Physical PC acceptance

[记录表 / Run sheet](windows-run-template.csv) · [安装与清理 / Setup](distribution.md) · [Windows](../windows/README.md) · [参考矩阵 / Matrix](official-matrix.md) · [发布门槛 / Gate](release-gate.md) · [自动化范围 / CI limits](validation.md)

**状态为待验。** OIRP 是独立的非官方练习软件。以下为测试步骤与预期结果。CI、虚拟机、加速计时或模拟录音均不能替代本表实测。**Pending.** Run the downloaded build on a physical x64 PC. The English actions and expected results are in the CSV. Keep the full sitting, recovery runs and optional real AI reviews separate.

## 1 · 准备和验包 / A — Setup

1. 复制 CSV，每个发行包及环境一份。用文本格式导入各列，保留前导零。填写匿名 `run_id`、版本标签、完整提交 SHA、ZIP 的 SHA-256、Windows 构建号、WebView2 版本、显示分辨率与系统缩放。不同答卷分配独立 `attempt_id`，T 组共用一次。记录相对秒数、实际现象和匿名证据编号。`matrix` 对应发布表的检查编号，多项以空格分开。
2. 使用已获准的独立测试环境、普通权限、英语 SAPI 桌面语音、WebView2 Evergreen、实体耳机与默认麦克风。全程使用虚构身份和原创材料。不要更改安全策略、绕过系统警告、修改系统时间或运行加速测试入口。环境不满足就记录阻塞。不要清空日常使用的配置来模拟新装。
3. 从[同一发行版](https://github.com/RC-9246/OIRP/releases)取 Windows ZIP 和对应校验文件。在两者所在文件夹打开 PowerShell，逐项核对。任何错误或不匹配均停止安装。哈希只能验证文件一致性。

```powershell
$zip = 'OIRP-windows-x64.zip'
$line = (Get-Content -LiteralPath "$zip.sha256" -Raw -ErrorAction Stop).Trim()
if ($line -cnotmatch '^[0-9a-fA-F]{64}\s+\*?OIRP-windows-x64\.zip$') {
    throw 'Invalid checksum file'
}
$hash = (Get-FileHash -LiteralPath $zip -Algorithm SHA256 -ErrorAction Stop).Hash
if ($hash -ne $line.Substring(0,64)) { throw 'SHA-256 mismatch' }
$hash
```

4. 全部解压到新文件夹。对照[随包文件与许可](dependencies.md)，从 `OIRP` 文件夹双击未签名的 `OIRP.exe`。检查首次本机合成四段 WAV、再次启动复用缓存、重复启动仅保留一个窗口。确认首页为 **Harbour / Academic**、中英文可切换、AI 默认关闭。用耳机听清英语试音，单纯提示音不能证明 SAPI 可用。

## 2 · 原创卷与导入 / P — Original paper

内置 Harbour 可直接离线参加完整考试。另做导入副本，使用对应版本源码中的 [paper.cjs](../tools/paper.cjs) 和 Node.js 22+。导入现成 JSON 无需 Node。按[组卷指南](papers.md)在仓库和公开服务目录外新建空白工作夹及 `audio` 子目录。示例中的 `../my-paper` 代表该工作夹。在源码根目录运行第一条。

```sh
node tools/paper.cjs template "../my-paper/draft.json"
```

- 保留模板原创题、答案和四个 `.m4a` 占位符，设独立的 `id`、标题。为覆盖通用下拉题，在副本中只把听力第 26–30 题组的 `kind` 从 `matching` 改为 `select`，选项、答案不变。
- 按[原创脚本](../tools/listening.json)准备四段有本地使用授权的 PCM WAV，文件名为 `part1.wav` 至 `part4.wav`。建议单声道、16 kHz、16 位、每段 450 秒，含预读和停顿，末尾不加检查时间。单段 ≤32 MiB，媒体共 ≤96 MiB，JSON ≤160 MiB。只在许可允许时私下使用系统合成音，不随记录表分发。

```sh
node tools/paper.cjs pack "../my-paper/draft.json" "../my-paper/audio" "../my-paper/ready.json"
node tools/paper.cjs validate "../my-paper/ready.json"
```

先取消 **Import paper**，再确认导入 `ready.json`。核对标题、重新打开后的选卷、四段播放顺序与下拉题。另用空文件、截断 JSON、超过 160 MiB 的合成文件检查拒绝后原卷仍可用。未打包模板只能存为草稿，配对四段音轨、解决待补项并经本人核对后才能进入严格考试。无合规 WAV 时导入实测待验，仍可测试内置卷。GT 扩展另用有授权的完整 General Training 卷验证三段阅读、信件、议论文和换分，不能仅改 Academic 的卷别。切换试卷只改变当前选择。删除会移除该条目的全部版本，请先导出需保留的版本。做 T 组前切回 **Harbour**。

## 3 · 一次连续 152 分钟 / T — One uninterrupted sitting

在离线环境用独立秒表，不暂停、不跳段、不加速。**Exam mode → Start full test → My details are correct → 阅读说明 → Check headphones → Start test → Play**。检查试音和音轨加载完成前无法开始。点 **Play** 作为零点。下表均为内置 Windows 卷的累计时间。

| 分钟 / Elapsed | 实测动作与通过条件 / Expected |
|---|---|
| 0、7.5、15、22.5 | 四段各听一次，每段 10 题。跨题、跨段浏览、调音量不改变声音进度。没有 Pause、Replay part 或 Finish section。 |
| 30 → 32 | 停止播放，显示检查提示，只有 120 秒。到时自动锁听力并开始阅读。 |
| 32 → 92 | 三篇共 40 题共享一小时。82、87 分钟核对 10 / 5 分钟提示。带着打开的复查页过零，阅读锁定并进入写作。 |
| 92 → 152 | 两题共享一小时。分别完成 150 / 250 词以上原创作答，来回切换核对字数。142、147 分钟观察提示。到 152 分钟锁卷，仅生成一条完整笔试结果。 |

全程验证 **Options → Go to submission page** 只能复查。笔记和帮助不会停表。失焦和退出另在 R 组测试。记录各边界实测秒数及偏差，复核零点后无法补答或改动上一科。结果中的听读两科各按题号独立复算，原始分均为 40 分制。Band 仅作练习参考。任何异常中断都另起一轮完整 T 组。

## 4 · 独立短测 / Q and R — Controls and recovery

- **Practice** 单独试暂停、恢复、重播、取消和确认提前交卷。按 CSV 走完听读题号范围，改选、拖放、下拉、清空后跨页返回。单独新开两份练习作核分对照，其余留空。听力 1 填 `kelton`，2 填 `18th`，3 填 `six people`，14–15 先选 E 再选 B，应得 **4/40**。阅读 1–3 选 FALSE、TRUE、FALSE，35–36 选 D、B，应得 **3/40**。写作 `well-known, I'd pay 2.50.` 应计 4 词。
- 用鼠标与 Tab、Shift+Tab、方向键、Esc 操作导航、标记、选文高亮、笔记、分栏与弹窗。核对题内复制、粘贴和撤销。严格模式拒绝外部文本与自动纠错。按[动效对照表](motion.md)检查跳题、焦点、选项、拖动、计时提示。用可用的 100%、125%、150% 显示环境和窄窗检查字号、对比度及控件可达性。在可用环境补测 Narrator、减少动态效果、强制颜色及输入法组合文字。帧率和视口要注明，未测时长保留待验。
- **另开可丢弃的严格单科**。输入虚构答案并标记，等至少 10 秒。取消一次退出，再确认退出，隔 20 秒重开。听力按当前位置继续，倒计时扣除离开时间。另一轮在授权的隔离环境中，仅结束这次测试的 OIRP 应用，重开检查已保存内容并记下丢失改动。另在到期前退出、过零重开，核对仅交卷一次。不要结束共享 WebView2 进程或其他应用。多次打开禁止产生两份并行答卷。

## 5 · 耳麦及口语 / S — Hardware interview

**Exam mode → Speaking → Allow microphone & check audio**。仅使用同意录音的测试语音和虚构答复，无旁人背景声。先观察电平，**Play sample → Record again → Play sample → Start interview**。试录不计分。已有拒绝权限或无输入设备的环境应提示失败，不能假装已录音。不要改动系统级权限来制造故障。

实听 SAPI 问题和追问。第一阶段 4–5 分钟。第二阶段有 60 秒可写笔记，随后笔记只读，陈述 1–2 分钟并接受追问。第三阶段 4–5 分钟。记下三段及总时长，目标 11–14 分钟。严格模式不能跳题或重播。结果中抽听三阶段，确认无错位、截断或漏段。仅经同意私下测试 **Save WAV**，关闭后重开确认内存录音不会恢复。独立中断口试不能形成完整成绩。

## 6 · 评分、更新及清理 / I and D — Reviews and cleanup

- **先测本机失败场景**。在无已存凭据的独立测试环境，用下列 Node 命令启动只计数、只返回空对象的回环测试服务。仅在输出 `ready` 后继续。端口冲突或策略阻止时停止此项。勿在服务中使用真实密钥、录音或私人内容。

```sh
node -e "let n=0; require('node:http').createServer((q,r)=>{q.resume(); q.on('end',()=>{console.log(++n); r.end('{}')})}).listen(18746,'127.0.0.1',()=>console.log('ready'))"
```

- 在 **AI settings** 启用一个模型，填 `http://127.0.0.1:18746/v1/chat/completions`、模型名 `fixture`，密钥留空。保存、用合成作文点 **Request review → Cancel** 和 Esc，计数应始终为零。再核对接收方与内容，**Send for review** 后仅计一次，出现无效响应提示、无估分、无自动重试。Ctrl+C 停止自己启动的服务，另测连接失败和本地核分。用无效占位符单独测试 DPAPI 保存、重启后状态、地址隔离及清除，不发请求。模拟结果不能代替真实评分。
- **真实服务分开测**。仅使用已有授权的服务、额度及合成或明确获准外发的原创样本，逐次确认接收方与发送范围。不得发送实机验收者录音。无合规凭据或样本就保持 `PENDING`。按[校准说明](../calibration/README.md)复核写作两题各四项证据、改错理由和均分 1∶2 加权。纯文本口语仅评词汇和语法。音频评分请另开一次口试。只使用有权外发的合成测试语音和隔离的音频输入，覆盖三个阶段。结束后在同一会话、退出前核四项及时间戳。结果页不支持重新附加导出的 WAV。没有独立输入条件时留待实测。两次独立复校应分列，缺项或显著分歧不得强行合分。盲测另用有授权、有独立人工标注的样本，先保存预测再对照标签，报告样本数、缺项率和分差。
- 依[备份、升级和卸载步骤](distribution.md)先导出，再关软件并备份测试状态。新目录升级验证历史、导入卷、音频和新答卷。另用隔离的测试副本和对应旧版备份检查回滚，保留升级后的副本。两个版本勿并行运行。最后分别 **Clear key → Save settings**、移除测试卷和记录、退出并清理本次的应用副本。仅在专用测试配置中清理残留，保留共享运行库和其他应用数据。

**交付 / Sign-off.** `PASS` 必须有实测现象和证据编号，`FAIL` 关联缺陷，`BLOCKED` 说明依赖，未测保持 `PENDING`。修复后另留复测记录，请第二位审阅者对照证据复核。只提交匿名统计、相对时间和已裁剪的合成界面。禁止附设备名、账号、路径、凭据、原始日志、答卷 JSON、题库或录音。Keep sensitive files private. A pending, blocked or failed required check leaves Windows acceptance open.

## Alpha.4 新增检查 / Additional checks

- **P10 题库**　在隔离账户里用旧版本保存一套原创卷和一份作答，退出后备份。启动新版两次，确认只迁移一份，历史成绩仍能查看原题。再导入单科，重命名，修订题目，导出、再导入。取消一次删除，核对两份内容。删除新副本前核对范围。检查历史成绩对应原版本。
- **P11 编卷**　通过真实系统文件选择器逐一打开原创文本、两页 PDF、扫描图、错误文件、静态 PNG 和四段合规音频。预览、取消、修正、试听、重排、保存，重启后核对。下载两种示例与格式，分别复制两种语言的提示词。确认有缺项的草稿不能进入严格考试。
- **P12 外部评分**　用两份合成作文验证复制、保存文件和导入。将 A 的反馈导给 B，确认拒绝。故意使用错误引用、空反馈、极短音频证据及只有转写稿的发音分，核对缺项与旧报告。使用合规的合成 PCM 或经同意的试音，验证单段与整段 WAV，不要采集周围人员。评分前确认收件方，提供方不可用时记录待验。
- **P13 图标**　检查 EXE、快捷方式、任务栏、小图标与高缩放，白底红字，上排 O I、下排 R P。按 [图标说明](library.md#original-icons) 核对十种嵌入尺寸。记录可见窗口与后台测试的阶段和状态，不能把后台失败用前台成功覆盖。

The [run sheet](windows-run-template.csv) includes a separate group for library migration, source review, manual feedback and native artwork. Record results for the actual downloaded package. Do not copy candidate work or credentials into the run sheet.
