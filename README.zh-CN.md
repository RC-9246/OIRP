<h1 align="center">
  <img src="docs/images/icon.png" alt="" width="52" height="52" align="absmiddle"> OIRP — Open IELTS Replica Project
</h1>
<p align="center">
  <sub>离线完成一套限时雅思学术类机考，再按自己的节奏复盘。</sub>
</p>
<p align="center">
  <a href="LICENSE"><img src="https://img.shields.io/badge/license-GPL--3.0--only-green" alt="GPL-3.0-only 许可"></a>
  <a href="https://github.com/RC-9246/OIRP/releases"><img src="https://img.shields.io/badge/macOS-13%2B-50575e" alt="macOS 13+"></a>
  <a href="windows/README.md"><img src="https://img.shields.io/badge/Windows-x64-0078d4" alt="Windows x64"></a>
  <a href="https://rc-9246.github.io/OIRP/app/"><img src="https://img.shields.io/badge/Web-offline%20cache-16845b" alt="Web 离线缓存"></a>
  <a href="https://github.com/RC-9246/OIRP/actions/workflows/desktop.yml"><img src="https://github.com/RC-9246/OIRP/actions/workflows/desktop.yml/badge.svg" alt="桌面端持续集成"></a>
  <a href="https://github.com/RC-9246/OIRP/releases"><img src="https://img.shields.io/github/v/release/RC-9246/OIRP?include_prereleases" alt="GitHub 发布版本"></a>
</p>
<p align="center">
  <strong><a href="https://github.com/RC-9246/OIRP/releases">下载安装包和校验文件</a></strong> ·
  <strong><a href="https://rc-9246.github.io/OIRP/app/">打开网页版</a></strong> ·
  <a href="https://github.com/RC-9246/OIRP/blob/main/README.zh-CN.md">在线指南</a>
  <br>
  <a href="README.md">English</a> · <strong>简体中文</strong>
</p>

**OIRP 是独立开发的非官方雅思机考模拟器，与雅思考试主办方无隶属关系，未经其背书。** 项目名中的 Replica 指对机考操作体验的模拟。内置两套原创练习卷。

**Alpha 预览版。** 完整模拟前请先查看[分端发布门槛](docs/release-gate.md)和[实测范围与待验收项](docs/validation.md)。进度见[路线图](https://github.com/users/RC-9246/projects/2)，使用问题可到[讨论区](https://github.com/RC-9246/OIRP/discussions)交流。

## 开始使用

无需注册，也无需接入 AI。建议用桌面端完成整场模拟，听力音轨在本机生成，录音和文件保存由系统处理。可在 [Releases](https://github.com/RC-9246/OIRP/releases) 查看已发布的压缩包及对应的 SHA-256 校验文件，也可从源码运行。

| 平台 | 首次使用 |
| --- | --- |
| **macOS 13+ · Apple 芯片** | 解压 `OIRP-macOS-arm64.zip` 或打开源码目录。安装 Apple 命令行工具（`xcode-select --install`）和 Daniel、Karen、Moira、Samantha 四个英语语音。运行一次 `Install-macOS.command`，它会生成听力音轨、在本机编译签名并打开 `OIRP.app`，可能需要几分钟。 |
| **Windows x64** | 完整解压 `OIRP-windows-x64.zip`，打开 `OIRP.exe`。安装包已含 .NET 10。请确保系统已安装 WebView2 运行时和英语 SAPI 桌面语音。首次启动会生成四段音轨。[Windows 安装和源码构建](windows/README.md) |
| **Web** | 首次联网打开[网页版](https://rc-9246.github.io/OIRP/app/)，等页脚显示“应用已缓存”。也可解压 `OIRP-web.zip`，在其中的 `OIRP` 文件夹按下方步骤启动本机服务。录音和离线缓存需要 HTTPS 或 localhost。 |

<details>
<summary>在本机运行网页版</summary>

使用 Web 压缩包时，解压到新目录。在其中的 `OIRP` 文件夹运行 `python3 -I serve.py`（Windows 用 `py -3 -I serve.py`），打开[本机网页版](http://127.0.0.1:8765/app/)。旧包请按随附的 `START.txt` 启动。升级前先完成考试，关闭所有 OIRP 标签页并停止旧服务。升级后沿用同一浏览器配置和地址。

请先安装 Python 3。Windows 用户可将 `python3` 换成 `py -3`。从源码运行时，在源码根目录执行以下命令，使用一个尚未创建的输出目录。

```sh
python3 .github/scripts/pages.py RC-9246/OIRP dist/site
cd dist/site
python3 -m http.server 8765 --bind 127.0.0.1
```

缓存完成后，先断网刷新一次确认可用。只开一个考试标签页，保持在前台并避免设备休眠。内置听力需要浏览器能识别的本地英语语音，语速和刷新后的衔接可能有偏差。需要固定播放节奏时，可导入带录音的试卷。浏览器可能清理离线缓存和 IndexedDB 数据。刷新页面会丢失录音，最新编辑也可能丢失，清除网站数据或更换访问地址前请导出重要成绩。[网页版指南](docs/web.md)

</details>

## 开始模拟考试

点 **Academic / Harbour** 打开选卷菜单。默认学术类试卷为 Harbour。培训类试用卷 **Bellhaven** 提供日常和职场短文、一篇长文、书信与议论文。两卷共用听力与口语，难度均未经过标准化。

听、读、写连续进行，预留 **2 小时 32 分钟**。选择 **严格考试 → 开始全科模拟**，核对虚构的考生信息后点**确认资料无误**。按 **耳机试音 → 开始考试 → Play** 启动计时。每科到时自动交卷，中途退出也会继续计时。

想先试几题，请先切换到**练习模式**，再选择单科。听读写练习可暂停和提前交卷，听力练习可以重播。暂停后请等到显示**进度已保存在本机**再关闭窗口。若保存失败，保持窗口开启，点击**重试保存**。需要保留的口语录音请在退出前导出。试题为英文，点 **中文** 可切换菜单和反馈语言。

| 科目 | 操作 |
| --- | --- |
| **听力 · 32 分钟** | 4 部分共 40 题，音频只播一次，最后留 2 分钟检查。支持填空、选择和拖放标签。 |
| **阅读 · 60 分钟** | 3 篇文章与 40 道题分栏显示。用 Tab 和 Shift+Tab 在输入框间移动，标记待检查题目，选中文字后高亮或记笔记。在 Options 中调整字号和对比度。 |
| **写作 · 60 分钟** | 两题共用一小时，可随时切换，分别统计词数。两篇分别至少写 150 词和 250 词。编辑器会请求系统关闭拼写检查和自动纠错。 |
| **口语 · 单独进行，11–14 分钟** | 先检查麦克风，再进行自我介绍与问答。第二部分准备 1 分钟，最多陈述 2 分钟，之后还有追问和讨论。三个阶段均由离线脚本引导。离开前请将需要的片段导出为 WAV。 |

| [考试首页](docs/images/home.png) | [阅读](docs/images/reading.png) |
| :---: | :---: |
| ![Harbour 试卷和单科选择](docs/images/home.png) | ![文章和问题分栏显示](docs/images/reading.png) |
| [**写作**](docs/images/writing.png) | [**口语**](docs/images/speaking.png) |
| ![写作任务和答题区](docs/images/writing.png) | ![录音面试界面](docs/images/speaking.png) |

## 使用自己的试卷

**把授权 PDF 直接交给自己的 AI 编卷。** 这条流程无需配置 API 密钥，OIRP 不会上传文件。

1. 在**题库**点**复制 AI 编卷提示词 · 中文**或**复制 AI 编卷提示词 · 英文**。也可点**下载提示词包（.txt）**，一个文件包含当前界面语言的提示词和 v1 格式定义。
2. 把提示词、原始文字版或扫描版 PDF 及对应答案页直接交给能读取这些材料的 AI。空白答题卡只能辅助核对题号。请 AI 识别版面，对扫描页做 OCR，再独立重读原页核对后返回 JSON。存疑的答案留空。
3. 将回复另存为 `.json`，在 **题库 → 导入 JSON** 中预览，对照原稿逐项检查，在本机配对音频和插图。整卷核对完毕后再确认用于严格考试。

[PDF 编卷说明与示例](docs/authoring.md) · 也可全程使用本机的[可视化编卷器](docs/library.md)，手动选取 PDF 或文本内容，无需 AI 或 Node.js。

| [本地题库](docs/library.md) | [手动评分](docs/manual-grades.md) |
| :---: | :---: |
| ![本地版本与编卷功能](docs/images/library.png) | ![复制提示词并核对外部反馈](docs/images/manual-review.png) |

## 查看成绩与接入自己的 AI

**成绩记录**显示按答案表计算的听读原始分，换算的分档仅供参考。可以把成绩导出为 JSON 文件并自行保管。写作和口语的 AI 估分默认关闭。

看到**成绩未保存**时，请保持窗口开启，点**重试保存**。也可以先用**导出 JSON**保留答案。录音需要在退出前单独导出为 WAV。重试只会把已有成绩写到本机，不会重新考试或再次请求评分。

**不用密钥**也可评分。进入写作或口语成绩页，选择**手动评分**，复制中文或英文提示词。口语可选另存 WAV。将外部 AI 或教师返回的 JSON 导入，核对引用后再保存。OIRP 在本机匹配答卷并计算估分。[操作说明和返回示例](docs/manual-grades.md)

**接入自己的 API** 请按以下步骤操作。

1. 在 **AI 设置** 中启用可选评分。填写兼容 OpenAI Chat Completions 的完整接口地址，例如 `http://127.0.0.1:1234/v1/chat/completions`，也可使用可信的 HTTPS 服务。填入模型 ID，按需填写密钥。网页版还受服务端 CORS 授权和浏览器网络访问策略限制。
2. 仅当模型能接收音频时勾选 WAV。可选配第二个模型独立复校。保存设置不会发送答卷。
3. 在**成绩记录**里选择**申请评分**，逐一核对接收地址、提示词和待发送内容摘要，再点**发送并评分**。请先了解服务商的费用与数据留存规则。

写作按每题四项标准要求模型提供证据、理由和修改建议，第二题权重为第一题的两倍。完整口语估分需要三部分的录音和支持音频的模型。**仅提供转写稿时只评词汇和语法。** 引用静音片段、证据不足、置信度低或复校分歧过大时，相关分数可能留空。

## 题库与隐私

- **导入试卷**可以预览[完整试卷 v1](docs/papers.md) 或[草稿](docs/authoring.md)。请仅使用原创或授权材料。项目不附带官方题库或录音。
- 答卷和导入试卷保存在本地文件或浏览器存储中，可能含有可直接读取的文本和答案。请妥善保管导出文件和录音，确保有权将相关内容发送给评分服务。
- 桌面端可选用 macOS 钥匙串或 Windows 当前用户的 DPAPI 保存密钥。网页版密钥只保留在当前页面的内存中，建议使用短期密钥。不要把密钥写进网址、报告或公开议题。[安全与隐私说明](SECURITY.md)

## 同类项目对比

以下仅比较[所核查版本的源码与许可](docs/upstream.md)中涉及的部分使用场景。

| 项目 | 所核查版本的侧重点 | OIRP 的做法 |
| --- | --- | --- |
| [ielts-on-computer](https://github.com/aknahin/ielts-on-computer) | 听力与学术类阅读 | 在四科模拟器中移植了该项目的导航、批注和判分逻辑。 |
| [ielts-studio](https://github.com/Richienv/ielts-studio) | 浏览器连考与口语录音 | 移植计时逻辑，支持用自己的模型接口评估 WAV 录音。 |
| [ielts-mastery-hub](https://github.com/open-lingua/ielts-mastery-hub) | 桌面题库和内容管理 | 支持多套本地试卷，保留成绩对应的历史版本，录音口试单独启动。 |
| [ielts-prep](https://github.com/Luxshan2000/ielts-prep) | 实时语音交互与本地语音模型 | 使用系统语音和脚本追问，无需另开模型服务。 |
| [ists](https://github.com/aimerfeng/ists) | 学习计划、资料导入和错题复习 | 写作两题统一计时，另有录音口试。 |

## 验证与贡献

[安装、升级与卸载](docs/distribution.md) · [第三方组件许可](docs/dependencies.md) · [动效实测](docs/motion.md) · [Windows 实机验收](docs/windows-acceptance.md)

[验收记录](docs/validation.md)、[界面参考资料](docs/reference.md)和[官方公开教程对照表](docs/official-matrix.md)列出了测试范围和已知差异。自动化测试无法证明界面与真实考场完全相同，也无法确认实际麦克风的录音质量。

在一次[评分校准盲测](calibration/README.md)中，同一模型系列的两个评分者独立评阅了 3 篇原创答卷，12 项评分中有 11 项一致。这组小样本仅反映评分者之间的一致性，与真人考官评分相比的准确度仍未知。

OIRP 及其原创练习采用 [GPL-3.0-only](LICENSE)。截至 `ded662f` 的旧版本（含 Alpha.1 至 Alpha.5）保留[原 MIT 许可](licenses/OIRP-legacy-MIT.txt)。[第 7 条附加许可](licenses/WebView2-exception.txt)仅适用于微软原版 WebView2 SDK 指定组件及运行时。第三方组件沿用各自许可。请在[发行页](https://github.com/RC-9246/OIRP/releases)的同一版本标签下选择 **Source code**，获取对应源码和构建脚本。

[构建、测试与贡献](CONTRIBUTING.md) · [反馈问题](https://github.com/RC-9246/OIRP/issues) · [变更记录](CHANGELOG.md) · [代码归属与第三方声明](NOTICE.md)
