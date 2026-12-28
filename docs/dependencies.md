# Components and redistribution

[简体中文](#依赖与再分发) · [Install and update](distribution.md) · [Project notices](../NOTICE.md) · [Source comparison](upstream.md)

The Windows file counts below refer to [alpha.3](https://github.com/RC-9246/OIRP/releases/tag/v0.1.0-alpha.3). Check the files in each new build before redistribution. OIRP is an independent, unofficial simulator. The IELTS owners do not endorse it.

## Shared assets

- OIRP and its original *Harbour* and *Bellhaven* exercises, scripts and illustrations use [GPL-3.0-only](../LICENSE). Preserve the [original MIT notice](../licenses/OIRP-legacy-MIT.txt) for earlier OIRP code through `ded662f`. No official item bank, brand artwork, recordings, system voices, generated speech files, AI weights or provider keys ship in these kits.
- The exam core includes MIT adaptations from [IELTS on Computer](../licenses/ielts-on-computer-MIT.txt) by Asrafuzzaman Khan Nahin and [IELTS Studio](../licenses/ielts-studio-MIT.txt) by Open Lingua. [NOTICE.md](../NOTICE.md) identifies revisions and scope. Preserve both copyright and permission notices.
- The [local PDF reader](paper-pdf.md) packages modified PDF.js 6.5.438 browser modules under [Apache-2.0](../licenses/pdfjs-dist.txt). The [editable upstream source](https://github.com/mozilla/pdf.js/tree/0a4153349dc473ba950fc17941c5ca7eda43c1de) matches this distribution. The build tool verifies original module digests and produces two offline worker resources.
- The desktop ZIPs contain `LICENSE`, `NOTICE.md` and all five `licenses/*.txt` files. The Mac builder also puts them in `OIRP.app/Contents/Resources/`. Web combines these texts in `app/licences.txt`, part of the offline cache.

## Windows x64 payload

The [GPLv3 section 7 permission](../licenses/WebView2-exception.txt) applies only to the listed unmodified Microsoft WebView2 SDK components and Runtime. OIRP source remains required. For the .NET versions in this table, see [runtime](https://github.com/dotnet/runtime/tree/v10.0.16), [Windows Desktop](https://github.com/dotnet/windowsdesktop/tree/v10.0.16), [WinForms](https://github.com/dotnet/winforms/tree/v10.0.16) and [WPF](https://github.com/dotnet/wpf/tree/v10.0.16). When versions differ, follow the tags corresponding to the actual runtime manifest.

For this release, [the project](../windows/OIRP.csproj) and [NuGet lock](../windows/packages.lock.json) describe build inputs. The ZIP's `OIRP.runtimeconfig.json` and `OIRP.deps.json` identify the resolved runtime. Preserve the entire `OIRP/third-party/` directory, including the original vendor text and notices for embedded dependencies.

| Component | Distribution and attribution | Files below `third-party/` |
| --- | --- | --- |
| [Microsoft.NETCore.App.Runtime.win-x64 10.0.16](https://www.nuget.org/packages/Microsoft.NETCore.App.Runtime.win-x64/10.0.16) | Self-contained .NET runtime including `createdump.exe`. MIT, .NET Foundation and Contributors | `NET/10.0.16/LICENSE.TXT` and `THIRD-PARTY-NOTICES.TXT` alongside it |
| [Microsoft.WindowsDesktop.App.Runtime.win-x64 10.0.16](https://www.nuget.org/packages/Microsoft.WindowsDesktop.App.Runtime.win-x64/10.0.16) | Windows Forms and desktop assemblies. MIT, .NET Foundation and Contributors | `WindowsDesktop/10.0.16/LICENSE` |
| [System.Speech](https://www.nuget.org/packages/System.Speech/10.0.16) and [System.Security.Cryptography.ProtectedData](https://www.nuget.org/packages/System.Security.Cryptography.ProtectedData/10.0.16) 10.0.16 | Microsoft, MIT. Speech is a package DLL. The runtime manifest resolves ProtectedData through WindowsDesktop | `System.Speech/THIRD-PARTY-NOTICES.TXT` and `ProtectedData/THIRD-PARTY-NOTICES.TXT`, with the .NET MIT text above |
| [Microsoft.Web.WebView2 1.0.4443.33](https://www.nuget.org/packages/Microsoft.Web.WebView2/1.0.4443.33) | Core, WinForms and the x64 loader. Microsoft [three-clause BSD terms](https://www.nuget.org/packages/Microsoft.Web.WebView2/1.0.4443.33/License) | `WebView2/LICENSE.txt` and `WebView2/NOTICE.txt` |

The [Windows packaging check](../.github/scripts/windows_payload.py) matches the selected x64 dependency graph and both NuGet lock entries against the [reviewed WebView2 files](../windows/webview2.json). It checks SHA-256 before packaging and inside the ZIP. For an SDK update, review the new terms and the section 7 permission first. Recompute the digests from the original NuGet archive using Core and WinForms under `lib_manual/netcoreapp3.0/`, the loader under `runtimes/win-x64/native/` and both notice files at the archive root. The same loader digest applies to both output paths. Review the published DLL list, including WindowsDesktop language resources, whenever the runtime changes.

Of 321 alpha.3 Windows files, 271 third-party binary paths matched the corresponding NuGet archives by filename and SHA-256. The two copies of `WebView2Loader.dll` were identical. The seven notice files matched the restored package files byte for byte. The [WebView2 Evergreen Runtime](https://learn.microsoft.com/en-us/microsoft-edge/webview2/concepts/distribution) and SAPI voices are installed separately.

## System and development tools

- The Mac kit builds Swift locally against Apple frameworks including AppKit, WebKit, AVFoundation and Security. The Apple SDK, Command Line Tools and voices are provided separately under Apple's terms. Web relies on the user's browser, speech engine and device permissions. Optional reviewers have their own terms.
- Only tests use [Ajv 8.20.0](https://github.com/ajv-validator/ajv/blob/master/LICENSE) (MIT), [jsdom 26.1.0](https://github.com/jsdom/jsdom/blob/main/LICENSE.txt) (MIT) and [playwright-core 1.65.2](https://github.com/microsoft/playwright/blob/main/LICENSE) (Apache-2.0). The [CI lockfile](../.github/ci/package-lock.json) lists 45 development packages including transitives. Their declared licences are MIT (36), MIT-0 (1), BSD-2-Clause (2), BSD-3-Clause (2), ISC (2) and Apache-2.0 (2). No `node_modules` or browser binary ships.
- Build and test environments supply [Node.js](https://github.com/nodejs/node/blob/v24.x/LICENSE) (MIT plus component notices), [Python](https://docs.python.org/3/license.html) (PSF and included notices), .NET SDK, [PowerShell](https://github.com/PowerShell/PowerShell/blob/master/LICENSE.txt) (MIT) and [GitHub CLI](https://github.com/cli/cli/blob/trunk/LICENSE) (MIT). The eight pinned GitHub actions in [Desktop](../.github/workflows/desktop.yml) and [Pages](../.github/workflows/pages.yml) declare MIT. The Mac installer requests WAV output. Optional local AAC conversion in [the script](../tools/listening.py) can invoke a separately installed [FFmpeg](https://ffmpeg.org/legal.html), whose licence depends on the build.

Keep generated system speech for private use under the relevant platform terms. Before publishing a derivative, recheck the actual archives, versions and required notices, plus permissions for any added content. [Packaging code](../.github/scripts/kit.py) · [Security and reporting](../SECURITY.md)

## 依赖与再分发

下方 Windows 文件统计针对公开的 [v0.1.0-alpha.3](https://github.com/RC-9246/OIRP/releases/tag/v0.1.0-alpha.3)。OIRP 是独立、非官方模拟器，与 IELTS 主办方无隶属关系。请按每次实际构建复查依赖和授权。

- **文档解析**　[本地阅读器](paper-pdf.md)包含经修改的 PDF.js 6.5.438 浏览器模块，按 [Apache-2.0](../licenses/pdfjs-dist.txt) 保留许可。离线工作线程资源分两份，构建工具核对原始摘要。
- **共享内容**　OIRP 及原创 *Harbour* 和 *Bellhaven* 试卷、脚本和插图采用 [GPL-3.0-only](../LICENSE)。截至 `ded662f` 的旧版 OIRP 代码保留[原 MIT 声明](../licenses/OIRP-legacy-MIT.txt)。移植的两个项目分别为 Asrafuzzaman Khan Nahin 的 [IELTS on Computer](../licenses/ielts-on-computer-MIT.txt) 和 Open Lingua 的 [IELTS Studio](../licenses/ielts-studio-MIT.txt)。保留两份上游 MIT 版权和许可文本、项目许可及[归属说明](../NOTICE.md)。桌面 ZIP 根目录和 Mac 应用的 `Contents/Resources/` 均含这些文件，Web 合并存入 `app/licences.txt` 并离线缓存。公开包不含官方题库、商标图形、录音、系统语音及其合成音频、模型权重或服务密钥。
- **Windows x64**　[第 7 条附加许可](../licenses/WebView2-exception.txt)只涉及指定的微软原版 WebView2 组件，OIRP 自身仍需提供对应源码。[上表](#windows-x64-payload)列出 NuGet 来源和七个声明文件的路径。随包分发 .NET 及 WindowsDesktop 10.0.16、System.Speech 和 ProtectedData。以上组件采用 MIT。实际清单从 WindowsDesktop 解析 ProtectedData。WebView2 SDK 1.0.4443.33 的 Core、WinForms 与加载器采用微软三条款 BSD 许可。保留完整的 `third-party/` 目录和原始声明。共 321 个文件，271 个第三方二进制文件路径与相应 NuGet 包的文件名及 SHA-256 相符，两处加载器内容相同，七份声明与还原包逐字节一致。WebView2 Evergreen 运行时与 SAPI 语音另行安装。
- **Windows 打包校验**　[校验脚本](../.github/scripts/windows_payload.py)核对 x64 实际依赖、两项 NuGet 锁记录及 [WebView2 原件清单](../windows/webview2.json)，打包前和写入 ZIP 后分别检查 SHA-256。升级 SDK 时先复核新条款和第 7 条附加许可，再从 NuGet 原包的 `lib_manual/netcoreapp3.0/` 取 Core 和 WinForms，从 `runtimes/win-x64/native/` 取加载器，从根目录取两份声明，重新计算摘要。两处加载器必须匹配同一摘要。运行时升级后复核 DLL 清单及 WindowsDesktop 语言资源。
- **Mac 和 Web**　Mac 在本机编译，依赖系统提供的 AppKit、WebKit、AVFoundation 和 Security 等框架。Apple SDK、命令行工具和系统语音适用各自条款。Web 使用现有浏览器、语音和设备权限。可选 AI 服务另受供应商条款约束。
- **开发工具**　[CI 锁文件](../.github/ci/package-lock.json)的 45 个 npm 开发包仅用于测试，包括 Ajv 8.20.0、jsdom 26.1.0 和 playwright-core 1.65.2。各许可数量见[工具清单](#system-and-development-tools)。Node.js、Python、.NET SDK、PowerShell、GitHub CLI 和八项固定提交的 GitHub Actions 均由构建环境提供。发布包不附带浏览器、`node_modules` 或 FFmpeg。Mac 安装脚本生成 WAV，另行转换 AAC 时所用 FFmpeg 许可取决于其编译选项。

请遵守平台的系统语音条款，生成音频仅供个人练习。发布衍生版本前，请核查实际打包内容、各组件及其内含依赖的声明，并确认新增题目、图片或音频的使用权。[打包代码](../.github/scripts/kit.py) · [隐私与反馈](../SECURITY.md)
