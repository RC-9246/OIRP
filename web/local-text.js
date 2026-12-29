// Translate diagnostics, never source material. Only known messages, field
// paths and bounded numeric parameters may reach a toast or dialog. In
// particular, JSON.parse and native failures may contain private data.
(() => {
  'use strict';
  const messages=new Map();
  function add(en,zh,...aliases) {
    const pair=[en,zh];
    for (const key of [en,zh,...aliases]) messages.set(key,pair);
  }

  // Portable paper and draft v1 validators.
  add('expected an object','此处需要一个 JSON 对象。');
  add('expected a JSON value','此处须填写有效的 JSON 值。');
  add('expected plain JSON data','请使用普通 JSON 数据。');
  add('missing field','缺少必填字段。','Missing field.');
  add('unexpected or missing array entries','数组中有缺失或多余的项。');
  add('expected plain array entries','请使用普通 JSON 数组。');
  add('plain text only, without links, paths or markup','请使用纯文本，去掉链接、文件路径和标记。');
  add('invalid media length','媒体大小无效。单段音频上限为 32 MiB，单张图片上限为 4 MiB。');
  add('invalid base64 data','媒体的 Base64 编码无效，请重新选择本机文件。');
  add('expected embedded audio data','请为本部分配对本机音轨。');
  add('expected embedded image data','请嵌入本机 PNG 图片。');
  add('paper exceeds 96 MiB of media','试卷媒体总大小不能超过 96 MiB。');
  add('attach the referenced image','请补上所引用的图片。');
  add('embed an image instead of a filename','请用本机文件选择器嵌入图片，不能只填文件名。');
  add('option labels must be distinct','选项内容不能重复。');
  add('unsupported question type','请选择支持的题型。');
  add('only tables can have columns','只有表格题可以设置列。');
  add('must match item count and be between 2 and the number of choices','应选项数须与题目数量一致，至少为 2 且不超过选项总数。');
  add('only multi groups can specify a pick count','只有多选题组可以设置应选项数。');
  add('at most one blank per prompt','每个题干最多留一个 ___ 空位。');
  add('one ___ blank required per row','每行须有且仅有一个 ___ 空位。');
  add('requires table columns','请先设置表格列。');
  add('use only one option bank per item','每道题只能使用一组选项，请检查题组和单题设置。');
  add('missing choices','请补充选项。');
  add('judgement choices are automatic','判断题使用固定选项，请移除自填选项。');
  add('invalid answer for this question','答案与本题不符，请核对题型、选项编号和原始答案。');
  add('answer exceeds word limit','答案超过本题的词数上限。');
  add('duplicate correct choice','正确选项不能重复。');
  add('provide enough distinct choices for all blanks','题目限制每项只用一次，选项数量少于空格数。请核对题目和选项。');
  add('single-use instruction conflicts with a repeated answer','题目限制每项只用一次，但答案重复。请对照原件核实说明和答案。');
  add('passage exceeds 100,000 characters','文章超过 100,000 个字符，请拆分。');
  add('expected 10 questions per listening part','每个听力部分须有 10 道题。');
  add('expected 40 questions','本科目须有 40 道题。');
  add('expected paper format 1','请使用第 1 版试卷格式。');
  add('use a short identifier with letters, numbers, dots, - or _',
    '试卷标识须以英文字母或数字开头，最多 80 个字符，可包含点、连字符和下划线。');
  add('expected Academic or General Training','考试类别须为 Academic 或 General Training。');
  add('expected listening, reading, writing or speaking','请选择听力、阅读、写作或口语。');
  add('invalid chart value','请填写绝对值不超过 10¹⁵ 的有限数值。');
  add('expected 1','请将版本号设为数字 1。');
  add('expected oirp-draft','草稿的 format 字段须为 oirp-draft。');
  add('expected Academic / General Training','请选择 Academic（学术类）或 General Training（培训类）。');
  add('draft exceeds 8 Mi characters of text','草稿文字超过 8,388,608 个字符，请拆分。');
  add('at most 40 questions per skill','每个科目最多 40 道题。');
  add('Invalid draft','草稿格式无效，请对照示例检查。');
  add('Add a paper identifier.','请填写试卷标识。');
  add('Add a title.','请填写标题。');
  add('Resolve this missing item.','请核对并补齐此项。');
  add('Add at least one skill.','请至少添加一个科目。');
  add('Add text.','请补充文字。');
  add('Add at least one entry.','请至少添加一项。');
  add('Attach the image or remove the empty field.','请配对图片或移除空的图片字段。');
  add('Provide both writing tasks.','请提供两道写作任务。');
  add('Add a unit or an empty string.','请填写单位，无单位时填空字符串。');
  add('Provide one value per label.','每个标签须对应一个数值。');
  add('Add a numeric value.','请填写数值。');
  add('Check the answer against the source.','请对照原始材料补齐并核对答案。');
  add('Provide 10 questions per listening part.','请在每个听力部分提供 10 道题。');
  add('Provide 40 questions.','请提供 40 道题。');

  // Library, session recovery and file operations.
  add('Invalid local library record.','本机题库记录无效，请检查备份。');
  add('Paper storage requires a secure context.','保存试卷需要安全环境，请使用桌面端、HTTPS 或 localhost。');
  add('Invalid local paper index. No papers were replaced.','本机题库索引无效，未替换任何试卷。');
  add('Invalid library identifier.','题库记录标识无效。');
  add('Cannot read the local paper library.','无法读取本机题库，请检查存储权限。');
  add('Could not save local paper.','无法保存本机试卷，请检查剩余空间和存储权限。');
  add('Could not verify local paper storage.','无法确认试卷已保存，请检查本机存储空间并重试。');
  add('Cannot read local paper index.','无法读取本机题库索引，请检查备份。');
  add('Choose the latest paper revision.','请在题库中选择这套试卷的最新版本。');
  add('Missing or changed local paper revision. Import a verified copy.','所需的试卷版本已丢失或发生更改，请导入核对过的副本。');
  add('Previous paper still present.','旧试卷仍保留在本机。');
  add('Paper identifier collision. Try again.','试卷标识重复，请重试。');
  add('Use a plain title of 1–300 characters.','请填写 1 至 300 个字符的纯文本标题。');
  add('Complete and check every section before approval.','确认前请补齐并核对每个科目。');
  add('Could not migrate the previous paper. Its original copy was kept. Check storage and retry.',
    '旧试卷迁移失败，原文件已保留。请检查存储空间后重试。');
  add('Unknown session','考试模式或科目无效。');
  add('Cannot read four listening tracks.','无法读取全部四段听力音轨，请检查格式和时长。');
  add('Strict mode needs 28–32 minutes of audio, including reading time. Use practice for shorter recordings.',
    '严格考试要求四段录音总时长为 28 至 32 分钟，含预读时间。较短录音可用于练习。');
  add('Unrecognised session format.','无法识别考试记录格式。');
  add('The local paper for this attempt is unavailable.','本次作答对应的本机试卷不可用。');
  add('Sound check failed.','试音失败，请检查耳机和音量。');
  add('Open OIRP from its desktop application.','请从 OIRP 桌面应用启动。');
  add('Unavailable during a timed test.','计时考试期间无法使用此功能。');
  add('The local paper library is unavailable.','无法打开本机题库，请检查文件夹权限。');
  add('Could not save the local paper. Check available storage.','无法保存本机试卷，请检查可用存储空间。');
  add('Missing library record ID.','缺少题库记录标识。');
  add('Invalid library record ID.','题库记录标识无效。');
  add('The local paper record is unreadable or exceeds its size limit.','本机试卷记录无法读取或大小超限。');
  add('The library record is too large.','题库记录过大。');
  add('Invalid library JSON.','题库 JSON 格式无效。');
  add('The OIRP profile is unavailable.','无法打开 OIRP 本机数据目录。');
  add('Check Application Support access and try again.','请检查“应用程序支持”目录的访问权限后重试。');
  add('OIRP is already open or this profile is in use. Return to the first window and close it before reopening.',
    'OIRP 已打开或本机数据正在使用。请先关闭原窗口再重试。');
  add('The local document cannot be read.','无法读取本机文件。');
  add('Document exceeds the local size limit.','文件超过本机存储上限。');
  add('Invalid JSON document.','JSON 文件格式无效，请检查引号、逗号和括号。');
  add('Missing notices.','缺少许可与归属声明，请重新安装完整的 OIRP 应用。');
  add('Missing local licences.','未找到本地许可文件，请联网刷新后重新缓存应用。');
  add('Missing resources.','缺少应用资源，请重新安装 OIRP。');
  add('Missing app files. Rebuild OIRP with the web directory.','缺少应用文件，请保留 web 目录并重新构建 OIRP。');
  add('Request rejected.','本机请求已被拒绝。');
  add('Could not read or save local data.','无法读写本机数据，请检查存储空间和访问权限。');
  add('Document is missing.','缺少文件内容。');
  add('Missing test mode.','缺少考试模式。');
  add('Unsupported action.','不支持此操作。');
  add('The local operation failed.','本机操作失败，请重试。');
  add('Invalid file name or content.','文件名或内容无效。');
  add('Invalid file content.','文件内容无效。');
  add('Please keep the original file extension.','请保留原文件扩展名。');
  add('Could not export to this location.','无法导出到此处，请选择其他保存位置。');
  add('Invalid document header.','文件头无效。');
  add('Unsupported document operation.','不支持此文件操作。');
  add('Invalid document text.','文件文本无效，请使用 UTF-8 编码。');
  add('Document exceeds the size limit.','文件大小超限。');
  add('Local message too large.','本机传输内容过大。');
  add('Maximum local file size is 160 MiB.','本机文件上限为 160 MiB。');
  add('Invalid local file.','本机文件无效。');
  add('This library location is unavailable.','题库保存位置不可用。');
  add('Invalid library document.','题库文件无效。');
  add('Library document exceeds the size limit.','题库文件大小超限。');
  add('Cannot open the library folder.','无法打开题库文件夹。');
  add('Expected plain document text.','请使用纯文本文件。');
  add('Invalid desktop response.','桌面端返回的数据无效。');
  add('Too many pending requests.','待处理的请求过多，请稍后重试。');
  add('The local action failed. Check your settings and try again.','本机操作失败，请检查设置后重试。');
  add('Export too large.','导出文件过大。');
  add('Keep the original export extension.','请保留导出的原始扩展名。');
  add('Disabled during local checks.','本机检查期间已禁用此操作。');
  add('Unsupported desktop operation.','桌面端不支持此操作。');
  add('Choose a simple export file name.','请输入不含路径的简短导出文件名。');
  add('Choose a simple .json or .txt file name.','请使用简短的 .json 或 .txt 文件名。');
  add('This page has closed. Reopen OIRP.','此页面已关闭，请重新打开 OIRP。');
  const otherTab='OIRP is already open in another tab. Return there, or close that tab and choose Retry.';
  const otherTabZh='请回到已打开的 OIRP 标签页，或先关闭它再重试。';
  add(otherTab,otherTabZh,otherTab+' '+otherTabZh);
  add('Browser storage is unavailable. Allow site data and retry.','浏览器存储不可用，请允许保存网站数据后重试。');
  add('Browser storage is unavailable. Close other OIRP tabs and allow site data.','浏览器存储不可用，请关闭其他 OIRP 标签页并允许保存网站数据。');
  add('Empty library record.','题库记录为空。');
  add('Invalid paper JSON.','试卷 JSON 无效，请对照示例核对格式。');
  add('Local storage failed. Check available space and site permissions.','本机存储失败，请检查可用空间和网站权限。');
  add('Invalid export.','导出内容无效。');
  add('Invalid paper export.','试卷导出内容无效。');
  add('Missing mode.','未指定考试模式。');
  add('Unsupported browser operation.','浏览器不支持此操作。');

  // Offline PDF source pages and local audio.
  add('Choose a readable local .pdf file.','请选择可读取的本机 PDF 文件。');
  add('Choose a non-empty PDF up to 20 MiB.','请选择非空且不超过 20 MiB 的 PDF。');
  add('Use a PDF with 1 to 200 pages. Split larger documents first.','PDF 须有 1 至 200 页。页数超限时请先拆分。');
  add('Choose a page in this PDF.','请选择当前 PDF 内的页码。');
  add('This page exceeds the 60,000 character or text item limit. Split the PDF and reopen it.',
    '本页超过 60,000 个字符或文本项过多，请拆分 PDF 后重新打开。');
  add('The PDF took too long. Reopen it or try a smaller document.','读取 PDF 超时。请重新打开，或改用较小的文件。');
  add('The local PDF worker is unavailable. Use a current browser or paste text.','本机 PDF 解析器不可用，请更新浏览器或直接粘贴文本。');
  add('Password-protected PDFs are unsupported. Select an accessible copy.','不支持加密 PDF，请选择有权打开且无需密码的副本。');
  add('Cannot read this PDF. Check the file or paste the source text.','无法读取 PDF。请检查文件或粘贴原文。');
  add('Reopen this PDF to continue.','请重新打开此 PDF 以继续。');
  add('Wait for the current page to finish.','请等待当前页面处理完毕。');
  add('Local speech synthesis is unavailable. Import a paper with recorded audio.','本机语音合成不可用，请导入含录音的试卷。');
  add('Install a local English voice or import a paper with recorded audio. Online voices are disabled.',
    '请安装本机英语语音或导入带录音的试卷。在线语音已停用。');
  add('Unsupported Web listening speech plan version.','当前版本无法恢复这次听力的语音分段，请用创建这次考试的版本继续。');
  add('Missing Web listening dialogue.','缺少网页版听力对话。');
  add('Invalid Web listening dialogue.','网页版听力对话无效。');
  add('Invalid Web listening dialogue duration.','网页版听力对话时长无效。');
  add('Missing Web listening script.','缺少网页版听力脚本。');
  add('Local speech could not be stopped.','无法停止本机语音。');
  add('Local speech failed to start.','无法启动本机语音。');
  add('Invalid listening position.','听力播放位置无效。');
  add('Offline voice unavailable.','离线语音不可用。');
  add('Install and enable an offline English voice.','请安装并启用离线英语语音。');
  add('Install an English Windows desktop speech voice, then reopen OIRP.','请安装 Windows 桌面英语语音，再重新打开 OIRP。');
  add('Install an English system voice to use spoken prompts.','请安装系统英语语音以使用语音提示。');
  add('Invalid speech prompt.','语音提示无效。');
  add('Invalid speech volume.','试音音量无效。请调整音量后重试。');
  add('The installed English voice could not match the scripted timing.','当前英语语音无法匹配听力时间，请检查系统语音。');
  add('The installed voice returned no audio.','当前语音没有生成音频。请检查本机语音。');
  add('Audio timing mismatch.','音轨时长与试卷不符。');
  add('The local audio folder is unavailable.','本机音轨文件夹不可用。');
  add('The local audio file is unavailable.','本机音轨文件不可用。');
  add('An English voice returned unusable audio.','英语语音生成的音轨不可用。请检查本机语音。');
  add('Missing original listening material.','缺少原创听力材料。');
  add('An English voice returned silent audio.','英语语音合成未发声，请检查系统语音。');
  add('Speech interrupted.','语音播放已中断。');
  add('Speech playback failed.','语音播放失败，请检查音频设备和系统语音。');
  add('No microphone samples.','没有收到麦克风输入，请检查输入设备。');
  add('Microphone returned digital silence.','麦克风只有静音信号，请检查输入设备和音量。');
  add('Recording needs HTTPS or localhost, microphone permission and Web Audio.','录音需要 HTTPS 或 localhost、麦克风权限和网页音频支持。');
  add('Cancelled.','已取消。');
  add('Audio blocked.','音频被阻止，请检查浏览器音频权限。');
  add('Microphone unavailable.','麦克风不可用。');
  add('Check microphone permission and audio support.','请检查麦克风权限和音频支持。');
  add('Recording unavailable.','录音不可用。');
  add('Microphone interrupted.','麦克风输入中断。');
  add('No active recording.','没有正在进行的录音。');
  add('No audio captured. Check your microphone.','未采集到音频，请检查麦克风。');
  add('Recording is already in progress.','录音正在进行中。','Already recording.','A recording is already in progress.');
  add('Recording request cancelled.','录音请求已取消。');
  add('The recording limit was reached.','录音时长已达上限。');
  add('Could not start recording. Check the input device and microphone access.','无法启动录音，请检查输入设备和麦克风权限。');
  add('Allow OIRP in System Settings → Privacy & Security → Microphone, then try again.',
    '请在系统设置 → 隐私与安全性 → 麦克风中允许 OIRP 使用麦克风后重试。');
  add('Check the default microphone and Windows Privacy & security → Microphone → Let desktop apps access your microphone.',
    '请检查默认麦克风和 Windows 隐私和安全性 → 麦克风 → 允许桌面应用访问麦克风。');

  // Provider errors do not include URLs, response bodies or credentials.
  add('Choose a valid reviewer.','请选择有效的评分配置。');
  add('Invalid reviewer URL.','评分接口地址无效。');
  add('Only HTTPS or exact loopback addresses can be used.','请使用 HTTPS 或本机回环地址。');
  add('Enter a full HTTPS or loopback URL without credentials, queries or fragments.',
    '请输入完整的 HTTPS 或本机回环地址，移除凭据、查询参数和片段。');
  add('HTTP is only available on loopback.','仅本机回环地址可以使用 HTTP。');
  add('Invalid endpoint or key.','接口地址或密钥无效。');
  add('Invalid key.','密钥无效。');
  add('Invalid key characters.','密钥含无效字符，请重新输入。');
  add('Missing key.','请填写密钥。');
  add('No key for this endpoint.','此接口没有可用密钥。');
  add('No saved key for this endpoint.','此接口没有已保存的密钥。');
  add('No available key for this endpoint. Check the address and the Keychain.','此接口没有可用密钥，请检查地址和钥匙串。');
  add('Could not access the local Keychain. Unlock it or enter the key for this session.','无法访问本机钥匙串。请解锁钥匙串或仅为本次会话输入密钥。');
  add('Supply a full HTTPS or loopback URL without a query. Maximum request size is 96 MiB.',
    '请提供不含查询参数的完整 HTTPS 或本机回环地址。请求上限为 96 MiB。');
  add('Review unavailable.','暂时无法评分。');
  add('Review too large.','评分响应过大。');
  add('Review exceeds 8 MiB.','评分响应超过 8 MiB。');
  add('Unsafe provider response.','评分服务返回了不安全的内容，已停止处理。');
  add('Use HTTPS or localhost.','请使用 HTTPS 或 localhost。');
  add('Browser offline. Reconnect and retry.','浏览器已离线，请联网后重试。');
  add('Re-enter the temporary key for this address.','请为此地址重新输入临时密钥。');
  add('Maximum request size is 96 MiB.','请求大小上限为 96 MiB。');
  add('Missing model or messages.','缺少模型或消息。');
  add('Expected a chat request with a model and messages.','对话请求须包含模型和消息。');
  add('Review failed. Check network access, CORS, model and temporary key.','评分失败，请检查网络、跨域访问设置（CORS）、模型和临时密钥。');
  add('Review withheld because the provider echoed a credential.','评分服务回传了凭据，系统已拦截该响应。');
  add('The provider response was not valid JSON.','服务返回的 JSON 格式无效。');
  add('The reviewer returned invalid text.','评分服务返回了无效文本。');
  add('The reviewer returned invalid JSON.','评分服务返回了无效的 JSON。');
  add('Invalid reviewer response.','评分服务返回的内容无效。');
  add('Redirect blocked. Specify the final endpoint.','已拦截重定向，请直接填写最终接口地址。');
  add('Could not connect to the reviewer. Check availability and TLS.','无法连接评分服务，请检查服务状态和 TLS。');
  add('Check this endpoint in settings.','请在设置中核对接口地址。');
  const first='Prepare the request from the selected local result first.';
  const firstZh='请先从所选本地成绩生成请求。';
  add(first,firstZh,first+' '+firstZh);

  // Localized diagnostics can arrive in either language (a separate prompt
  // language may have been chosen). Match both without echoing arbitrary text.
  add('Choose a complete WAV, MP3 or audio-only M4A/MP4 file.','请选择完整的 WAV、MP3 或纯音频 M4A/MP4 文件。');
  add('Choose a complete, static PNG image.','请选择完整的静态 PNG 图片。');
  add('Choose audio or an image.','请选择音频或图片。');
  add('Limit each track to 32 MiB. Try mono AAC in M4A.','每段音频上限为 32 MiB。可尝试单声道 AAC 编码的 M4A。');
  add('Limit each PNG image to 4 MiB.','每张 PNG 上限为 4 MiB。');
  add('PNG validation requires a newer browser or WebView.','请升级浏览器或系统 WebView 以校验 PNG。');
  add('The image could not be decoded. Export a new static PNG.','图片解码失败。请重新导出静态 PNG。');
  add('Resize to at most 8,192 px per side and 16 million pixels total.','请将图片缩小至每边不超过 8,192 像素，总计不超过 1,600 万像素。');
  add('The track could not be decoded. Check the file or export it as PCM WAV.','音轨解码失败。请检查文件或导出为 PCM WAV。');
  add('Media check timed out. Try another file.','媒体检查超时。请重试或更换文件。');
  add('Each track needs a duration of up to one hour.','每段音轨须有有效时长且不超过一小时。');
  add('Invalid base64. Select the original file again.','Base64 数据无效。请重新选择原文件。');
  add('Choose a local media file.','请选择本机文件。');
  add('The file could not be read. Choose a local copy.','文件读取失败。请选择本机副本。');
  add('Select one or two reviewers.','请选择一个或两个评分模型。');
  add('Check the reviewer, model and full HTTPS or loopback URL. Remove credentials and query strings.',
    '请检查评分配置、模型及完整 HTTPS 或本机地址，移除网址内的凭据和查询参数。');
  add('Choose two distinct reviewers.','复校请使用不同的评分模型或服务。');
  add('Provide a writing response first.','请先提供写作回答。');
  add('Invalid skill.','科目无效。');
  add('Add a transcript for text review, or choose an audio model and attach a recording.','文本评分需要转写稿。也可以配置支持音频的模型并提供录音。');
  add('Audio exceeds the 40 MB limit.','录音超过 40 MB 上限。');
  add('A clip is not a supported PCM WAV recording.','录音格式无效，需要 PCM WAV。');
  add('No usable audio detected. Check the microphone.','未检测到有效录音，请检查麦克风。');
  add('Review failed. Check the URL, credentials, model and input limits.','请求失败。请核对地址、密钥、模型和输入限制。');
  add('The response did not contain the required JSON review. No score was used.','响应未包含所需的 JSON 评分，未使用任何分数。');
  add('Check the selected paper and responses.','请检查所选试卷与答卷。');
  add('Enter a transcript for text review.','请先填写用于文本评分的口语转写稿。');
  add('Select an interview with WAV recordings.','请选择含 WAV 录音的口试。');
  add('Every WAV needs its original part number and data.','每段 WAV 都需要原始口试阶段编号和录音数据。');
  add('Local matching needs Web Crypto. Use the desktop app or HTTPS/localhost.','本机匹配需要 Web Crypto。请使用桌面客户端、HTTPS 或 localhost。');
  add('Open a saved result with its original paper.','请打开与原卷对应的已保存成绩。');
  add('Choose text or audio.','请选择文本或音频。');
  add('Check the required fields and remove extra fields.','请检查必填字段并移除额外字段。');
  add('Use the OIRP v1 review template.','请使用 OIRP v1 评分模板。');
  add('This review does not match this paper, attempt, responses or mode. Reopen the matching result or make a fresh request.',
    '评分与试卷、作答记录、内容或模式不匹配。请打开相应记录或重新导出。');
  add('Return all tasks in order.','请按顺序提供全部评分任务。');
  add('Check the task number and order.','请检查任务编号与顺序。');
  add('For a null band use low confidence, empty evidence and next, and null locations.',
    '未评分时置信度须为 low，evidence 和 next 须为空字符串，定位字段须为 null。');
  add('A transcript cannot support FC or P. Use null.','仅凭转写不能评定 FC 或 P。请填 null。');
  add('Use a number 1–9 in half-band steps or null.','请填写 1 至 9 的整数或半分，缺项填 null。');
  add('Use low, medium or high.','请填写 low、medium 或 high。');
  add('Include the words or numbers being assessed.','请引用所评的词语或数字。');
  add('Use a non-quiet clip ID from the manifest and its matching part.','请填写清单中非静音片段的 clip 编号及其对应 part。');
  add('Cite at least 0.5 seconds of sustained sound relative to that clip.','请引用片段内至少 0.5 秒、包含持续声音的区间。');
  add('Quote at least two complete words with four letters or digits in total. For very short Band 1 writing, quote the whole answer.','请引用至少两个完整词，字母和数字共至少四个。极短的 1 分写作可引用作答全文。');
  add('Give specific feedback in at least two substantive words and eight letters, or four Chinese characters.','请提供具体反馈，至少四个汉字，或至少两个实词且合计至少八个字母。');
  add('Cite a non-silent interval in seconds from the beginning of that clip.','请使用片段内以秒计的非静音起止位置。');
  add('The quote must match the attached transcript too. Correct the transcript or request audio-only feedback.',
    '引用还须与附带的转写稿一致。请核对转写稿，或改用纯录音重新申请评分。');
  add('Quote a contiguous passage of the matching response exactly.','请逐字引用本题作答中的连续原文。');
  add('Use an array of at most three corrections.','请填写至多含三处修改的数组。');
  add('Quote the corresponding answer or cited audio evidence and supply a distinct correction.','请引用对应作答或已定位的录音证据，修改前后不可相同。');
  add('Use a JSON response up to 256 KiB.','请使用不超过 256 KiB 的评分 JSON。');
  add('Paste one complete JSON response. Remove commentary and check the quotes and commas.','请粘贴完整的 JSON 评分，删除额外说明并检查引号和逗号。');
  add('This file is empty. Choose the AI response.','文件为空，请选择 AI 返回的评分。');
  add('Choose a UTF-8 JSON file and try again.','请选择 UTF-8 编码的 JSON 文件后重试。');
  add('Could not save locally. Check your storage and try again.','本地保存失败，请检查存储空间后重试。');
  add('Source tools are unavailable.','来源工具不可用。');
  add('Select one file at a time.','请一次选择一个文件。');
  add('Media tools are unavailable.','媒体工具不可用。');
  add('Unsupported file.','不支持该文件。');
  add('All media together must fit in 96 MiB.','试卷媒体总大小不能超过 96 MiB。');

  // Keep the path exactly as shown in the JSON template. Only vocabulary in
  // the two schemas is trusted. In particular, unknown field names in the input
  // may themselves contain a pasted credential or a response.
  const fields=new Set((
    'draft format version paper id title track sources ref page note missing skill '+
    'listening reading writing speaking paragraphs groups audio label text kind instruction '+
    'options items limit pick columns figure n prompt key row explanation min chart unit labels '+
    'series name values intro card follow discussion '+
    'tasks task criteria FC P LR GRA TA TR CC reason band confidence evidence next errors original revision why'
  ).split(' '));
  function locationLabel(path) {
    if (['JSON','format / version','binding / skill / mode'].includes(path)) return true;
    if (/^HTTP [1-5]\d{2}$/.test(path)) return true;
    const parts=path.split('.');
    if (parts.length>10) return false;
    if (['clip / part','start / end'].includes(parts.at(-1))) parts.pop();
    return parts.length>0 && parts.every(part=>{
      const m=/^([a-zA-Z]+)(?:\[\d{1,3}\])?$/.exec(part);
      return !!m && fields.has(m[1]);
    });
  }

  // Only interpolate application-generated numbers and known media labels.
  function detail(message,t) {
    const pair=messages.get(message);
    if (pair) return t(...pair);
    if (message.startsWith('unsupported field '))
      return t('Remove the unsupported field. Check the template.','请对照模板移除不支持的字段。');
    if (message.startsWith('expected form / note / table / flow /'))
      return t('Choose a supported question type.','请选择支持的题型。');
    if (message.startsWith('Local speech interrupted:'))
      return t('Local speech was interrupted.','本机语音播放已中断。');
    let m;
    if ((m=/^expected (\d{1,3}(?:–\d{1,3})?) entries$/.exec(message)))
      return t(message,'此处需要 '+m[1]+' 项。');
    if ((m=/^expected (non-empty )?text up to (\d{1,5}) characters$/.exec(message)))
      return t(message,'请填写不超过 '+m[2]+' 个字符的'+(m[1]?'非空':'')+'文本。');
    if ((m=/^expected an integer from 1 to (\d{1,3})$/.exec(message)))
      return t(message,'请填写 1 至 '+m[1]+' 的整数。');
    if ((m=/^media header or dimensions do not match (audio\/(?:wav|mp4|mpeg)|image\/png)$/.exec(message)))
      return t(message,'媒体文件头或尺寸与 '+m[1]+' 不符，请重新导出。');
    if ((m=/^expected question (\d{1,3}) in sequence, at most 40$/.exec(message)))
      return t(message,'请按顺序填写题号，此处应为第 '+m[1]+' 题，题号最多为 40。');
    if ((m=/^Expected question (\d{1,3})\.$/.exec(message)))
      return t(message,'此处应为第 '+m[1]+' 题，请检查题号顺序。');
    if ((m=/^[Ee]xpected (150|250) words\.?$/.exec(message)))
      return t(message,'最低词数应为 '+m[1]+'。');
    if ((m=/^Provide ([34]) parts\.$/.exec(message)))
      return t(message,'请提供 '+m[1]+' 个部分。');
    if ((m=/^Attach the audio for part ([1-4])\.$/.exec(message)))
      return t(message,'请为第 '+m[1]+' 部分配对音轨。');
    if ((m=/^Audio for Part ([1-4]) could not be decoded\. Check the local recording\.$/.exec(message)))
      return t(message,'第 '+m[1]+' 部分音轨解码失败，请检查本机录音。');
    if ((m=/^Library record exceeds (\d{1,3}) MiB\.$/.exec(message)))
      return t(message,'题库记录超过 '+m[1]+' MiB。');
    if ((m=/^Invalid document or over (\d{1,3}) MiB\.$/.exec(message)))
      return t(message,'文件无效或超过 '+m[1]+' MiB。');
    if ((m=/^Stored document exceeds (\d{1,3}) MiB\.$/.exec(message)))
      return t(message,'已保存的文件超过 '+m[1]+' MiB。');
    if ((m=/^Reviewer returned HTTP ([1-5]\d{2})\. Check the (?:endpoint, model and credentials|final endpoint and model)\.$/.exec(message)))
      return t(message,'评分服务返回 HTTP '+m[1]+'。请检查最终接口地址、模型和密钥。');
    if ((m=/^Enter non-empty text up to (\d{1,4}) characters\.$/.exec(message)) ||
        (m=/^请填写不超过 (\d{1,4}) 字符的非空文本。$/.exec(message)))
      return t('Enter non-empty text up to '+m[1]+' characters.','请填写不超过 '+m[1]+' 字符的非空文本。');
    return null;
  }

  function error(value,tr) {
    const t=typeof tr==='function'?tr:(en,zh)=>/^zh/i.test(globalThis.document?.documentElement?.lang||'')?zh:en;
    const fallback=()=>t('Could not complete this action. Check the input and try again.','操作未完成，请核对输入内容后重试。');
    let message,kind;
    try {
      message=typeof value==='string'?value:value?.message;
      kind=value?.name;
    } catch {return fallback()}
    if (kind==='SyntaxError'||(typeof message==='string'&&/^(?:JSON Parse error|JSON\.parse|Unexpected (?:token|end of JSON))/.test(message)))
      return t('Invalid JSON. Check the quotes, commas and brackets.','JSON 格式无效，请检查引号、逗号和括号。');
    if (kind==='QuotaExceededError')
      return t('Not enough storage. Free some space and retry.','存储空间不足，请腾出空间后重试。');
    if (kind==='NotAllowedError')
      return t('Permission denied. Check the permission for this action.','未获授权，请检查此操作所需的权限。');
    if (typeof message!=='string'||message.length>600) return fallback();
    message=message.trim();
    const found=detail(message,t);
    if (found) return found;
    const item=/^(.{1,120})( [—·] )(.+)$/.exec(message);
    if (!item||!locationLabel(item[1])) return fallback();
    const reason=detail(item[3],t) || t('Check this field against the template.','请对照模板核对此字段。');
    return item[1]+item[2]+reason;
  }
  globalThis.LocalText=Object.freeze({error});
})();
