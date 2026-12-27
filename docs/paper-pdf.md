# Local PDF intake

[简体中文](#本地-pdf-导入) · [Project notices](../NOTICE.md) · [Reader](../web/paper-pdf.js)

Choose a PDF you own or have permission to use. Check each page against the source before confirming questions, answers and media. Only copy text you intend to keep. A page image without text may be a scan. The reader has no OCR, cannot verify answer keys and makes no AI calls.

## Limits and recovery

| Check | Behaviour |
| --- | --- |
| File | One selected local `.pdf` per reader, up to 20 MiB and 200 pages. Files with invalid PDF markers or a password prompt are refused. Supply an accessible copy or split the file locally. |
| Text | Up to 60,000 UTF-16 code units including extracted line breaks, or 80,000 PDF.js text items per page. The reader closes on exceeding either limit. |
| Page preview | PNG, at most 1,200 × 1,600 and 1.5 million pixels. Embedded images and intermediate canvas surfaces are limited to 8 million pixels each. Blank surfaces produce no preview. A page can return text with no preview. |
| Timing | Each open or page request gets a 15-second host timer. A timeout terminates the worker. Reopen a smaller file. Browser scheduling and background throttling can delay the timer. |
| Accuracy | Check columns, word spacing, mathematical symbols, accented characters and CJK text manually. Text order and Unicode mapping follow the PDF. Complex filters, non-embedded fonts, external character maps and uncommon image codecs can give incomplete results. |

A blank text result needs manual transcription or a document with an accessible text layer. A missing or incomplete preview needs a separate check against the original. Never infer missing content. Use the text editor if the current WebView lacks dedicated workers or the preview canvas.

## Execution boundary

[PDF.js 6.5.438](https://github.com/mozilla/pdf.js/releases/tag/v6.5.438) runs entirely inside one dedicated worker per open PDF. PDF.js connects its parser and display code with its internal loopback port inside that worker. Only fixed, packaged scripts form the worker source. The PDF travels as a separate binary message. Every preview is rendered to a bounded offscreen canvas, then transferred as RGBA pixels for PNG encoding on the page. This avoids a file-origin WebKit error when reading a PNG blob inside a worker.

The reader accepts no URL or password. It does not open links, run PDF scripts, create annotation layers, render forms, submit answers or request microphone access. Worker networking and dynamic imports are disabled. No fonts, decoders, character maps, sandbox scripts, WASM binaries or optional Node dependencies are fetched or bundled. The Web client can cache both code chunks with the static app. User files and page outputs stay out of that cache. Worker isolation and input limits reduce risk, but browsers provide no hard per-document memory quota. Update the system WebView and use trusted, authorised source files.

The host loads `paper-pdf.js` as a classic script. Place `paper-pdf-data0.js` and `paper-pdf-data1.js` beside it. Keep `script-src 'self'` and `worker-src 'self' blob:` in the shell. Do not enable evaluation or document frames. Each `PaperPDF.open(file)` returns a promise for a document with a numeric `count`, async one-based `page(n)` and idempotent `close()`. Read one page at a time. Treat extracted text as untrusted plain text. Close the document on replacement, cancellation and exit.

```js
const doc = await PaperPDF.open(file);
try {
  const {text, preview} = await doc.page(1);
  sourceField.value = text;
  if (preview) sourceImage.src = preview;
  else sourceImage.removeAttribute('src');
} finally {
  doc.close();
}
```

## Reproduce the bundled code

Mozilla Foundation, copyright 2024. The upstream [Apache-2.0 licence](../licenses/pdfjs-dist.txt) and original source notices travel with the generated scripts. OIRP wraps the modern distribution in classic worker scopes, removes module exports and disables optional URL imports. There is no downstream npm install or remote service for end users.

Maintainers can verify the [pinned npm archive](https://registry.npmjs.org/pdfjs-dist/-/pdfjs-dist-6.5.438.tgz) in a new scratch directory outside the repository. Set `ROOT` to the checkout path first. These commands use Node.js 22.13+ and a POSIX shell. The generator checks SHA-256 for each input before writing anything.

```sh
npm pack pdfjs-dist@6.5.438 --ignore-scripts
node -e 'const fs=require("node:fs"), crypto=require("node:crypto"); const p=require(process.argv[1]); const file=fs.readFileSync("pdfjs-dist-"+p.version+".tgz"); if ("sha512-"+crypto.createHash("sha512").update(file).digest("base64")!==p.integrity) throw Error("Unexpected PDF.js archive")' "$ROOT/tools/paper-pdf.cjs"
tar -xzf pdfjs-dist-6.5.438.tgz package/LICENSE package/build/pdf.min.mjs package/build/pdf.worker.min.mjs
node "$ROOT/tools/paper-pdf.cjs" package --check
node --test "$ROOT/tests/paper-pdf.test.cjs"
```

Remove `--check` only when deliberately regenerating the three pinned files. Review upstream licensing, offline controls and browser behaviour again before any version change. Update [input hashes](../tools/paper-pdf.cjs), [output hashes](../tests/paper-pdf.test.cjs) and distribution licence checks together.

[Browser checks](../tests/paper-pdf-flow.js) generate an original PDF in memory, decode both PNGs and inspect pixels. They cover selectable text, an image-only page, an ignored link, malformed data, invalid page numbers, concurrency, cancellation, the page and text limits and successful recovery. Run this script in the loaded app with the static service worker active and the network disabled. Repeat in the installed desktop clients. Node tests separately use a test double for timeout and cleanup behaviour.

## 本地 PDF 导入

仅选择本人拥有或获准使用的材料。程序在本机按页读取文字和预览，不会调用 AI、执行文档脚本、打开链接或上传文件。扫描件可能只有图像。这里不含 OCR，不会补写缺失文字、音频或答案。请对照原件检查分栏顺序、词间距、汉字和符号，再确认题型、题号、答案与媒体。

每份 PDF 最大 20 MiB、200 页。单页最多 60,000 个 UTF-16 代码单元和 80,000 个文本项。预览最大 1,200 × 1,600，且不超过 150 万像素。单张内嵌图或中间画布最多 800 万像素。打开或翻页的计时上限为 15 秒，后台节流可能延迟超时处理。超时或单页文字超限时，阅读器会关闭，请先拆分文件后重试。需要密码的文档请另选有权使用且可直接打开的副本。

浏览器版本、特殊字体、图片编码或复杂排版可能导致缺字或预览缺失。此时请用原件人工核对并粘贴文字。Web 离线缓存只包含随应用发布的代码，不含用户所选 PDF。以上测试脚本使用原创合成样本，不能代替对每个原生安装包的实机验收。
