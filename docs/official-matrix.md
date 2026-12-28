# OIRP — Open IELTS Replica Project

## 考点机考验收基准

[分屏、题型与官方版本逐屏实测](visual-variants.md) · [分端验收结果与发布门槛](release-gate.md) · [动态交互实测](motion.md) · [安装及卸载](distribution.md)

核对日期为 2026 年 12 月 27 日。本文给出依据和复测方法，客户端实测结果另列。目标是考点内键盘作答的 Academic 机考，兼顾 General Training（GT）扩展。口语按真人考官流程设计练习。OIRP 是独立、非官方的模拟器。

**证据有三层。** 考试规则以 IELTS 分科说明和考点指南为准。页面与操作以实开的 IELTS 官方 Inspera 演示为参考。公开材料未确定的细节列为模拟选择。British Council 将[熟悉测试](https://takeielts.britishcouncil.org/en-gb/prepare/ielts-free-practice-mock-tests/ielts-familiarisation-test)用于熟悉界面、练习操作和查看听读成绩。[IELTS 官方样卷入口](https://ielts.org/take-a-test/preparation-resources/sample-test-questions/academic-test)明确提示练习版不计时，计时器、高亮和笔记与正式版有差异。不能仅凭演示推断所有考点的行为。

### 1　连续考试与时间

| 编号 | 复测动作 | 预期结果和范围 | 依据 |
|---|---|---|---|
| E01 | 从头开始一次完整考试 | 先读说明，再开始。听力、阅读、写作依次连续进行，科间没有自由休息。口语另行安排，可在笔试前后。 | [考试日](https://ielts.org/take-a-test/preparation-resources/on-test-day) · [IDP 考点流程](https://ielts.idp.com/oman/about/which-test-do-i-take/computer-delivered-ielts/en-gb) |
| E02 | 开始听力前检查耳机，入场后调整音量 | 能听清说明并调节音量。应使用单独的试音材料，避免提前听见考题。官方演示入口的播放确认不能证明每个考点都采用相同试音步骤。 | [IDP 耳机说明](https://ielts.idp.com/ielts-community/test-day-topics/listening?page=2) · [听力演示](https://demo-ielts.inspera.com/player/?assessmentRunId=131012334&context=exam) |
| L01 | 播放完整音轨，来回点题号 | 四部分各 10 题。日常场景对话、日常场景独白、教育或培训讨论、学术独白依次出现。信息按题序呈现。每段只听一次，跳题不能改变音频位置。正式模拟不提供暂停、回放、拖动进度或调速。 | [听力题型与顺序](https://ielts.org/take-a-test/test-types/ielts-academic-test/ielts-academic-format-listening) · [BC 听力说明](https://takeielts.britishcouncil.org/what-is-ielts/how-it-works/test-format/listening) |
| L02 | 对照音轨、预读、结尾与提交时间 | 每部分前有预读。录音约 30 分钟，结束后检查 120 秒，机考全程通常 30–34 分钟。没有额外 10 分钟誊写。自备第四轨排除最后两分钟。用 450、450、450、570 秒合成音轨校验，末轨含 120 秒数字静音时保留单科练习，换回 450 秒才可核准。压缩音频仍须人工核对。 | [BC 听力时限](https://takeielts.britishcouncil.org/what-is-ielts/how-it-works/test-format/listening) · [IDP 时间范围](https://ielts.idp.com/oman/about/which-test-do-i-take/computer-delivered-ielts/en-gb) |
| R01 | 跨篇作答，最后一分钟返回首篇 | Academic 三篇共 2,150–2,750 词，至少一篇包含细致论证。40 题共用 60 分钟，不分篇锁时，不另给誊写时间。 | [Academic 阅读](https://ielts.org/take-a-test/test-types/ielts-academic-test/ielts-academic-format-reading/) |
| W01 | 先写第二题，中途切换，返回检查内容 | 两题共用 60 分钟。第一题概述图表、过程或示意图，至少 150 词，建议约 20 分钟。第二题论述，至少 250 词，建议约 40 分钟。保留两份独立答案和各自字数。 | [Academic 写作](https://ielts.org/take-a-test/test-types/ielts-academic-test/ielts-academic-format-writing) · [IDP 写作界面](https://ielts.idp.com/malaysia/about/which-test-do-i-take/computer-based-ielts) |
| E03 | 读写剩余时间经过 10 分钟、5 分钟和零点 | 顶部倒计时在两个临界点有醒目闪动提示。到时保存、停止作答。隐藏题目、打开选项、笔记或帮助均不应给严格模式增加时间。 | [IDP 倒计时与结束](https://ielts.idp.com/prepare/article-how-computer-delivered-ielts-works) · [IDP 操作概览](https://ielts.idp.com/singapore/about/which-test-do-i-take/computer-based-ielts) |
| G01 | 用 GT 题组检查题型、计时和分数口径 | 听力与口语共用。GT 阅读三个部分，日常短文、工作材料及一篇较长文章，专页列总长 2,150–2,375 词，40 题 60 分钟。写作第一题是按情境与要点写信，第二题为议论文。时间和最低字数同 Academic。 | [GT 阅读专页](https://ielts.org/take-a-test/test-types/ielts-general-training-test/ielts-general-training-format-reading) · [GT 写作专页](https://ielts.org/take-a-test/test-types/ielts-general-training-test/ielts-general-training-format-writing) |

### 2　题型、输入与计分

按题型逐组复测，勿将一种输入控件等同于全部题型。相同题型可使用不同作答方式。具体做法以该组题干为准。题源可采用原创题或拥有使用权的材料。

| 编号 | 覆盖项 | 建议验收动作 |
|---|---|---|
| Q01 | 听读单选与多选 | 单选改选，多选检查所需选项数、取消选择、跨页保存与返回。多空题按可得分的题号核对，不能把整组无条件压为一分。 |
| Q02 | 听力匹配，平面图、地图、示意图标注 | 对照图例和位置，在表格选格、选择列表或将标签移入空位。调整选项、清除后再填，验证选项能否重复符合题干。 |
| Q03 | 听力表单、笔记、表格、流程图、摘要、句子填空及简答 | 同时覆盖直接键入和给定选项。核对表格行列、流程箭头和空位题号。切题后音轨继续。 |
| Q04 | 阅读识别事实与识别作者观点 | 事实用 True / False / Not Given，观点用 Yes / No / Not Given。区分内容矛盾和缺少信息。 |
| Q05 | 阅读匹配信息、段落标题、特征、句子结尾 | 标题有干扰项，不得重复。匹配信息与特征是否允许复用按指示。保留每个题号与目标段落的对应关系。对照[单次使用词块](visual-variants.md#moving-a-word-between-answers)，验证覆盖后原词归位、方向键跳过已填位置、标注随词块移动、到期不写入和跨版本恢复。 |
| Q06 | 阅读句子、摘要、笔记、表格、流程图、示意图标签填空及简答 | 有的答案从文中取词，有的从词表选词。核对移动至空位、下拉、表格选格或键入等具体交互。提供可操作的键盘等效路径。 |
| Q07 | 听读字词与数字限制 | 对照答案表测试拼写、备选答案、空白、超字数、数字和连字符。超出题目限制失分。连字符连接的词按一个词计算。不得用相似度猜对答案。 |

主要依据为 [IELTS 听力六类题](https://ielts.org/take-a-test/test-types/ielts-academic-test/ielts-academic-format-listening)、[阅读十一类题](https://ielts.org/take-a-test/test-types/ielts-academic-test/ielts-academic-format-reading/)、[机考样题操作说明](https://ielts.org/take-a-test/preparation-resources/sample-test-questions/academic-test)及 [IDP 题目操作](https://ielts.idp.com/malaysia/about/which-test-do-i-take/computer-based-ielts)。公开样题可支持选格、点击、移入空位和键入等操作。不能据此认定所有匹配题都用下拉框，或所有拖放题都只支持鼠标。

### 3　界面与键盘实测基准

在 macOS Safari 中从 IELTS 官方样卷页进入三个公开演示。只记录布局和操作结果，未提交答卷，未保存官方图片、试题或录音。以下尺寸来自约 1,248 × 866 逻辑像素的网页视区，已扣除浏览器工具栏，允许随宽度、字号和系统缩放变化。浏览器配色扩展影响画面，所以颜色档位以菜单选中状态为准。

| 编号 | 公开演示或教程中的观察 | 客户端复测要点 |
|---|---|---|
| U01 | [阅读演示](https://demo-ielts.inspera.com/player/?assessmentRunId=131013388&context=exam)顶部栏约 56 像素，左侧为考生标识，右侧有连接状态、消息、选项和笔记。说明框距外缘约 16 像素，高约 72 像素，列出当前部分和题号范围。 | 使用独立标识，不仿冒联网监考。顶部提示不应覆盖文字。正文约 16 像素，行高约 24 像素。 |
| U02 | 阅读左侧为文章，右侧为问题，两栏近等宽，分别有滚动区域，中央分隔线带双向箭头把手。 | 左右分别滚动，点题号、切换字号和调节分栏后检查内容是否可达。实测观察到把手，未测量其可拖动极限。 |
| U03 | 阅读底栏约 54 像素。当前部分展开题号，蓝色边框指示当前题。其他部分折叠为已答数和总数。该样卷为 13、13、14 题。右下方悬有约 56 像素的前后箭头，首题的向前按钮禁用。[官方多选练习](https://ielts.inspera.com/player/?assessmentRunId=189731586&context=exam)与完整阅读样卷均用一个题号范围表示一组。勾选部分答案时分区已答数增加，整组尚未完成。 | 点题号定位，跨部分返回后仍保留答案。切换时区分当前、未答、已答、已标记。整卷只要求共 40 题，不应将某一套分配数强制用于所有卷。勾满后禁用其余选项，空格可取消，Tab 进入可用选项。前后箭头按组跳转。计分和复查仍保留原题号。 |
| U04 | 实测从阅读底部点第 7 题，辅助功能树标记第 7 题为当前项。按 Tab 后当前项变为第 8 题，再按 Shift + Tab 回到第 7 题。 | 在相邻填空题复测前进、后退和焦点框。此结果仅覆盖相邻输入框，未验证所有单选组、跨篇或所有考点的跳转规则。 |
| U05 | 阅读演示的 Options 有 Contrast 和 Text size。对比度为黑字白底、白字黑底、黄字黑底。字号为 Regular、Large、Extra large，默认黑字白底、常规字号。 | 三档分别切换，核对正文、答案、按钮、选中项与高亮的可读性，保证答案和计时不变。 |
| U06 | 实测顶栏 Show notes 可展开 Notes 侧栏，空状态提示选中文字后可高亮或记笔记。[BC 操作教程目录](https://takeielts.britishcouncil.org/what-is-ielts/how-it-works/test-modes/ielts-on-computer)列出高亮、下划线、帮助和笔记。[IDP 早期图文说明](https://ielts.idp.com/prepare/article-how-computer-delivered-ielts-works)描述选中文字后右击。 | 对正文及题目分别选词，检查添加、返回定位、编辑和删除。笔记与答案隔离。窗口宽度不超过 850 CSS 像素时，实测焦点需落在可见控件，按 Esc 返回笔记按钮，跳题后选项不得被覆盖。窄屏阈值为本地适配。具体弹出位置和正式版菜单未核实。 |
| U07 | [写作演示](https://demo-ielts.inspera.com/player/?assessmentRunId=131013741&context=exam)实测点 Next 从 Part 1 切到 Part 2。左侧题目、右侧输入框，字数显示在输入框右下角。点击底部勾号进入复查页，仍能看到返回按钮和两题页签。 | 核对切题、字数、回到上一题及提交前复查。旧版 IDP 教程的字数位置不同。演示的复查页不证明真实考点允许提前交卷。 |
| U08 | [听力演示](https://demo-ielts.inspera.com/player/?assessmentRunId=131012334&context=exam)先要求点击 Play。检查止于播放入口，未从演示推算音轨节奏。 | 分别验证用户确认播放、音量调整、单向进度、预读及最后两分钟。依据为正式听力规则。 |
| U09 | [IDP 机考键盘说明](https://ielts.idp.com/canada/news/article-how-do-i-manage-time-better-for-ielts-on-computer)列出 Ctrl + C、Ctrl + V 和 Ctrl + Z。[IDP 写作说明](https://ielts.idp.com/about/news-and-articles/article-ielts-on-computer-writing-on-paper-key-facts-to-put-your-mind-at-ease)确认无自动纠正和拼写检查。 | 在卷内复制、粘贴和撤销，输入拼错的词观察是否自动修改。跨题复制两段文字时，核实仅有[平台换行编码](https://www.w3.org/TR/clipboard-apis/#write-content-to-the-clipboard)差异时仍可粘贴，删减空格、段落或更换字词时仍受本地限制。Mac 的 Command 键映射、阻止外部粘贴及禁用页内查找属于本地实现选择。 输入法确认换行后检查文末与字数，取消后保留滚动位置。切题后保留选区，同题内使用原生撤销。官方是否保留跨题撤销历史尚未核实。 |
| U10 | [IDP 早期说明](https://ielts.idp.com/prepare/article-how-computer-delivered-ielts-works)以 Review 开关及方框转圆形标记复查。[IDP 近期说明](https://ielts.idp.com/about/news-and-articles/article-ielts-on-computer-wop-expect-on-test-day)也描述标记问题功能。完整读写样卷点勾号后保留顶栏和分区页签。点向左箭头会回到最后一个分区。 | 验证标记、取消、带标记跨页返回，以及区分标记状态和是否有答案。演示中右下角勾号对应整卷复查，不可直接视作单题标记。核对常规和最大字号、黄字黑底、题号及标记、分区返回、听力复查时换段、到时只收一次。严格模式不引入演示专用的提前结束。见[逐项测量](visual-variants.md#writing-grouped-answers-and-review)。 |

### 4　口语与估分边界

| 编号 | 复测场景 | 公开规则和验证范围 |
|---|---|---|
| S01 | 开场与第一阶段 | 真人考官自我介绍、确认身份，围绕熟悉话题问答，4–5 分钟。练习可使用化名，不需要真实证件。 |
| S02 | 话题卡与个人陈述 | 第二阶段共 3–4 分钟，含 60 秒准备和记笔记。[陈述 1–2 分钟](https://takeielts.britishcouncil.org/en-cm/prepare/ielts-free-practice-mock-tests/academic/speaking)，到时考官叫停，可围绕本题追问一至两个问题。准备时间不能侵占陈述时间。 |
| S03 | 讨论 | 第三阶段 4–5 分钟，承接话题卡进入更抽象、深入的讨论。三阶段共 11–14 分钟。逐问倒计时、录音分段、静音判定及自动追问均是模拟策略。 |
| M01 | 听读原始分与换算 | 每题一分，满分 40。官方列出的平均参考点为听力 16、23、30、35 分约对应 5、6、7、8 级，Academic 阅读为 15、23、30、35 分约对应 5、6、7、8 级，GT 阅读为 15、23、30、35 分约对应 4、5、6、7 级。精确门槛因卷而变。 |
| M02 | 写作两题分别评分 | 第一题看任务完成情况，第二题看任务回应。每题另含连贯与衔接、词汇、语法多样性与准确性。四项等权，第二题权重为第一题两倍。笔记不计入答卷。核对证据能在原文中找到。 |
| M03 | 口语四项与证据 | 流利与连贯、词汇、语法多样性与准确性、发音四项等权。仅有文本时不能验证发音、真实停顿和语速。AI 缺少证据时应保留缺项，不能补造完整成绩。 |

依据为 [IELTS 口语流程](https://ielts.org/take-a-test/test-types/ielts-academic-test/ielts-academic-format-speaking)、[IELTS 写作任务及权重](https://ielts.org/take-a-test/test-types/ielts-academic-test/ielts-academic-format-writing)、[官方评分说明及评分量表入口](https://ielts.org/take-a-test/your-results/ielts-scoring-in-detail)。AI 的证据检查、缺项处理、交叉复核与异常提示属于模拟器的质量控制，未经真实考官样本验证不能据此推定评分准确率。

### 5　适用范围

- [考点机考](https://ielts.org/take-a-test/why-choose-ielts/ways-to-take-ielts)可由真人考官现场或实时视频实施口语。录音练习和自动追问只能模拟。考试可选的纸笔写作与[远程 IELTS Online](https://takeielts.britishcouncil.org/what-is-ielts/how-it-works/test-modes/ielts-online)另有规则，后者明确限制复制粘贴快捷键。
- British Council 的[机考教程页](https://takeielts.britishcouncil.org/what-is-ielts/how-it-works/test-modes/ielts-on-computer)提供操作视频入口。本次核对了公开文字、入口及交互演示，未逐帧核对视频。真实考场的精确像素、科间过渡秒数、每组预读秒数、所有快捷键和监考工作站行为未获得统一公开规格。
- 如需复测，先从[官方样卷总页](https://ielts.org/take-a-test/preparation-resources/sample-test-questions/academic-test)进入底部的练习体验。直达链接或界面可能更新。对照时记录日期、窗口尺寸、缩放、配色和平台版本。仅在原创或有授权的题目上做客户端测试。
