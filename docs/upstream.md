# 开源项目核查与代码归属

**OIRP — Open IELTS Replica Project** 是非官方本地模拟器。它移植了两个 MIT 项目的部分代码。听读判分、导航、批注采用 aknahin 的实现，连续考试的计时逻辑采用 Richienv 的实现。其余三个项目用于比较。候选项目的题库、图像、品牌素材和录音均未纳入本次复用范围。

## 版本记录

下表记录核查时各仓库 `main` 分支末次提交的 UTC 日期。仓库名指向精确提交，许可链接指向该提交内的原文。署名依照各自的根目录 LICENSE。最近一次提交可能只涉及文档或网站。

| 仓库与提交 | UTC 日期 | 提交前缀 | 许可与版权署名 |
| --- | --- | --- | --- |
| [aknahin/ielts-on-computer](https://github.com/aknahin/ielts-on-computer/commit/fe96c87483d59d69556ec94e22a7607c89cc5294) | 2026-08-26 | `fe96c87483` | [MIT](https://github.com/aknahin/ielts-on-computer/blob/fe96c87483d59d69556ec94e22a7607c89cc5294/LICENSE) · Asrafuzzaman Khan Nahin |
| [Richienv/ielts-studio](https://github.com/Richienv/ielts-studio/commit/142bf82e234dd14628ad7848c9509e92cc934bd3) | 2026-10-17 | `142bf82e23` | [MIT](https://github.com/Richienv/ielts-studio/blob/142bf82e234dd14628ad7848c9509e92cc934bd3/LICENSE) · Open Lingua |
| [open-lingua/ielts-mastery-hub](https://github.com/open-lingua/ielts-mastery-hub/commit/3185aaf90bb8b1c1bf7d9b445398fe0a8a136de4) | 2026-12-25 | `3185aaf90b` | [MIT](https://github.com/open-lingua/ielts-mastery-hub/blob/3185aaf90bb8b1c1bf7d9b445398fe0a8a136de4/LICENSE) · Open Lingua |
| [Luxshan2000/ielts-prep](https://github.com/Luxshan2000/ielts-prep/commit/b0987410f4510d67447daf81fad18f8d31e13c08) | 2026-11-25 | `b0987410f4` | [MIT](https://github.com/Luxshan2000/ielts-prep/blob/b0987410f4510d67447daf81fad18f8d31e13c08/LICENSE) · Luxshan Thavarasa |
| [aimerfeng/ists](https://github.com/aimerfeng/ists/commit/1088fe0f11391ec0106d5225c40ae310c57a37ba) | 2026-07-18 | `1088fe0f11` | [MIT](https://github.com/aimerfeng/ists/blob/1088fe0f11391ec0106d5225c40ae310c57a37ba/LICENSE) · Aimer Feng |

## 采用的代码

### aknahin/ielts-on-computer

[考试主界面](https://github.com/aknahin/ielts-on-computer/blob/fe96c87483d59d69556ec94e22a7607c89cc5294/components/test/TestScreen.tsx)将阅读材料和问题分栏，配有分组导航、批注、显示选项和最后一分钟顶栏提醒。[依赖清单](https://github.com/aknahin/ielts-on-computer/blob/fe96c87483d59d69556ec94e22a7607c89cc5294/package.json)包含 Next.js 16.3.3、React 19.2.8、Zod 和 Zustand，列出 lint 脚本，未列出自动测试脚本。听读核心与框架的耦合较小，便于单独移植。原项目只覆盖听力和 Academic 阅读。

- [lib/words.ts](https://github.com/aknahin/ielts-on-computer/blob/fe96c87483d59d69556ec94e22a7607c89cc5294/lib/words.ts) 按稳定词序号定位高亮及笔记，便于改变字号或重绘后重新定位。
- [lib/progress.ts](https://github.com/aknahin/ielts-on-computer/blob/fe96c87483d59d69556ec94e22a7607c89cc5294/lib/progress.ts) 生成题号索引和已答集合。OIRP 对多选按已选数量显示进度，避免以答案正确性驱动考中提示。
- [lib/scoring.ts](https://github.com/aknahin/ielts-on-computer/blob/fe96c87483d59d69556ec94e22a7607c89cc5294/lib/scoring.ts) 和 [lib/schema.ts](https://github.com/aknahin/ielts-on-computer/blob/fe96c87483d59d69556ec94e22a7607c89cc5294/lib/schema.ts) 提供答案规范化、判分与试卷结构基础。OIRP 要求题库显式列出允许的冠词变体，并对多选组的不同正确选项逐个计分，重复项不累计。
- [lib/bandTables.ts](https://github.com/aknahin/ielts-on-computer/blob/fe96c87483d59d69556ec94e22a7607c89cc5294/lib/bandTables.ts) 提供听读分数映射起点。OIRP 仅为 40 题整卷提供估算分档。不同考卷的分界可能变化，详见 [IELTS 官方计分说明](https://ielts.org/take-a-test/your-results/ielts-scoring-in-detail)。

[原听力播放器](https://github.com/aknahin/ielts-on-computer/blob/fe96c87483d59d69556ec94e22a7607c89cc5294/components/test/AudioRunner.tsx)只暴露音量控制，但每次挂载时从第一条音轨初始化，播放出错与正常结束共用处理路径。移植时需独立验证恢复后的播放位置、音频故障提示及最后检查时间。

### Richienv/ielts-studio

[浏览器考试引擎](https://github.com/Richienv/ielts-studio/blob/142bf82e234dd14628ad7848c9509e92cc934bd3/web/src/engine.ts)将听、读、写串联，口试单独启动。OIRP 移植了以截止时刻计算剩余时间、区分练习暂停与严格计时、超时跨科推进的逻辑。核心原则是把上一科的预定截止时刻作为下一科的起点，避免切换窗口或休眠带来额外作答时间。原实现的各段预读秒数是项目参数，不能据此推定所有考场统一采用这些时长。

[听力界面](https://github.com/Richienv/ielts-studio/blob/142bf82e234dd14628ad7848c9509e92cc934bd3/web/src/Listening.tsx)按时间偏移对齐播放，练习模式提供重播。[口试界面](https://github.com/Richienv/ielts-studio/blob/142bf82e234dd14628ad7848c9509e92cc934bd3/web/src/Speaking.tsx)通过 MediaRecorder 分段保存录音。[考试页](https://github.com/Richienv/ielts-studio/blob/142bf82e234dd14628ad7848c9509e92cc934bd3/web/src/Exam.tsx)在严格模式下仍展示提前结束按钮，移植时需单独处理。[项目说明](https://github.com/Richienv/ielts-studio/blob/142bf82e234dd14628ad7848c9509e92cc934bd3/README-SIMULATOR.md)明确其 ChatGPT 复盘不评估口语发音。[浏览器版依赖](https://github.com/Richienv/ielts-studio/blob/142bf82e234dd14628ad7848c9509e92cc934bd3/web/package.json)包含 React 19、Vite、ffmpeg-static、jose、Vitest 和 Playwright。独立提取计时逻辑可避免引入订阅登录和媒体工具链。

## 其余候选项目

### open-lingua/ielts-mastery-hub

[路由表](https://github.com/open-lingua/ielts-mastery-hub/blob/3185aaf90bb8b1c1bf7d9b445398fe0a8a136de4/src/ui/App.tsx)覆盖阅读、听力、写作、试卷库和内容管理，未见口试入口。[写作界面](https://github.com/open-lingua/ielts-mastery-hub/blob/3185aaf90bb8b1c1bf7d9b445398fe0a8a136de4/src/ui/pages/WritingSimulator.tsx)提供持久计时和交卷流程。[前端](https://github.com/open-lingua/ielts-mastery-hub/blob/3185aaf90bb8b1c1bf7d9b445398fe0a8a136de4/package.json)采用 React 19、Vite 和 Vitest，[桌面核心](https://github.com/open-lingua/ielts-mastery-hub/blob/3185aaf90bb8b1c1bf7d9b445398fe0a8a136de4/src/core/Cargo.toml)采用 Tauri 2.11.5、Rust 和 SQLx/SQLite。适合需要本地题库管理的桌面应用。整套引入会增加 Rust、前端和数据库迁移的维护工作。表中最近一次提交针对官网依赖。

### Luxshan2000/ielts-prep

[桌面端](https://github.com/Luxshan2000/ielts-prep/blob/b0987410f4510d67447daf81fad18f8d31e13c08/app/package.json)使用 Electron、React 18 和 Pipecat 客户端，[本地服务](https://github.com/Luxshan2000/ielts-prep/blob/b0987410f4510d67447daf81fad18f8d31e13c08/sidecar/pyproject.toml)依赖 Python 3.11 或更新版本和 FastAPI。[听力组件](https://github.com/Luxshan2000/ielts-prep/blob/b0987410f4510d67447daf81fad18f8d31e13c08/app/src/features/listening/qtypes.ts)列出八类题型，包含地图、表格和配对。[项目说明](https://github.com/Luxshan2000/ielts-prep/blob/b0987410f4510d67447daf81fad18f8d31e13c08/README.md)涵盖四科、GT、实时 WebRTC 追问、Kokoro 合成和 Whisper 转写。语音功能需要另备模型权重，作者提到实时连接仍缺自动化验证。云端批改只接收文本，转写结果不足以证明模型能评估发音。整套引入会扩大首次离线运行和跨平台打包的依赖范围。

### aimerfeng/ists

[联考组件](https://github.com/aimerfeng/ists/blob/1088fe0f11391ec0106d5225c40ae310c57a37ba/src/components/mock-exam.tsx)以已用时间正计时，使用浏览器语音合成播放听力，写作阶段只提交 Task 2。[依赖清单](https://github.com/aimerfeng/ists/blob/1088fe0f11391ec0106d5225c40ae310c57a37ba/package.json)包含 Next.js 16.2.10、React 19、better-sqlite3、Zod 和 Vitest。[项目说明](https://github.com/aimerfeng/ists/blob/1088fe0f11391ec0106d5225c40ae310c57a37ba/README.md)定位于学习计划、错题复习和材料导入，明确排除口试，并包含读取其他客户端模型配置的回退路径。OIRP 仅使用用户主动配置并确认的模型服务。

## 核查范围与再分发

本次核查读取了五个仓库的提交元数据、许可原文、依赖清单、说明文档和上述关键源码。界面描述来自组件实现。未安装或运行五套上游应用，未对其逐项截图或执行依赖审计。上游列有测试工具只说明提供了相应测试入口。OIRP 的运行结果以本次交付的验收记录为准。

再分发含有移植代码的副本时，应保留[随附许可目录](../licenses/)内相应的版权声明与完整 MIT 许可文本。题库、图片、音频及第三方品牌需要分别核实使用权。导入时请仅使用自行创作或获准使用的材料。
