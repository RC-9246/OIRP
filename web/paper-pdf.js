// OIRP local source-page reader. Only the fixed, bundled PDF.js code and the
// functions below enter the worker script. Files travel in data messages.
(() => {
  'use strict';
  const limits = Object.freeze({
    bytes:20*1024*1024, pages:200, chars:60000, items:80000, ms:15000,
    imagePixels:8000000, previewPixels:1500000, width:1200, height:1600,
    previewBytes:6500000
  });
  const messages = {
    FILE:'Choose a readable local .pdf file.',
    SIZE:'Choose a non-empty PDF up to 20 MiB.',
    PAGES:'Use a PDF with 1 to 200 pages. Split larger documents first.',
    PAGE:'Choose a page in this PDF.',
    TEXT:'This page exceeds the 60,000 character or text item limit. Split the PDF and reopen it.',
    TIMEOUT:'The PDF took too long. Reopen it or try a smaller document.',
    UNSUPPORTED:'The local PDF worker is unavailable. Use a current browser or paste text.',
    PASSWORD:'Password-protected PDFs are unsupported. Select an accessible copy.',
    FORMAT:'Cannot read this PDF. Check the file or paste the source text.',
    CLOSED:'Reopen this PDF to continue.',
    BUSY:'Wait for the current page to finish.'
  };
  function fail(code) {
    if (!Object.hasOwn(messages,code)) code='FORMAT';
    return Object.assign(new Error(messages[code]),{code});
  }

  // All compatibility shims and network restrictions are confined to this
  // dedicated worker. No OIRP bridge, DOM, credentials, or other answers.
  function isolate() {
    const block = () => {throw Error('External resource disabled')};
    Object.defineProperty(globalThis,'oirpNoImport',{value:block});
    for (const api of ['fetch','XMLHttpRequest','WebSocket','EventSource','WebTransport',
      'importScripts','Worker','SharedWorker']) Object.defineProperty(globalThis,api,{value:undefined});
    // Older WebKit and Chromium lack some APIs used by the modern PDF.js build.
    Promise.try ??= (fn,...args)=>new Promise(resolve=>resolve(fn(...args)));
    Promise.withResolvers ??= function () {
      let resolve,reject;
      const promise = new Promise((ok,no)=>{resolve=ok;reject=no});
      return {promise,resolve,reject};
    };
    for (const type of [Map,WeakMap]) {
      type.prototype.getOrInsertComputed ??= function (key,compute) {
        if (!this.has(key)) this.set(key,compute(key));
        return this.get(key);
      };
      type.prototype.getOrInsert ??= function (key,value) {
        if (!this.has(key)) this.set(key,value);
        return this.get(key);
      };
    }
    Uint8Array.prototype.toHex ??= function () {
      return Array.from(this,b=>b.toString(16).padStart(2,'0')).join('');
    };
    ArrayBuffer.prototype.transferToFixedLength ??= function (n=this.byteLength) {
      const result = new Uint8Array(n);
      result.set(new Uint8Array(this,0,Math.min(n,this.byteLength)));
      return result.buffer;
    };
  }

  function processSource(config) {
    let doc;
    const {pdfjsLib:pdf} = globalThis;
    // Permit only bounded raster surfaces, no SVG filters or resource URLs.
    function checkSurface(w,h) {
      if (!Number.isInteger(w)||!Number.isInteger(h)||w<1||h<1||
          w>8192||h>8192||w*h>config.imagePixels) throw Error('Surface limit');
    }
    class CanvasFactory {
      create(w,h) {
        checkSurface(w,h);
        const canvas = new OffscreenCanvas(w,h);
        return {canvas,context:canvas.getContext('2d',{willReadFrequently:true})};
      }
      reset({canvas},w,h) {
        checkSurface(w,h);
        // Shrink first so rotating a narrow canvas cannot allocate a square.
        canvas.width=1;canvas.height=h;canvas.width=w;
      }
      getNoAlphaContext(canvas) {return canvas.getContext('2d',{alpha:false,willReadFrequently:true})}
      destroy(surface) {
        surface.canvas.width=surface.canvas.height=0;
        surface.canvas=surface.context=null;
      }
    }
    class FilterFactory {
      addFilter(){return 'none'}
      addHCMFilter(){return 'none'}
      addKnockoutFilter(){return 'none'}
      addAlphaFilter(){return 'none'}
      addLuminosityFilter(){return 'none'}
      destroy(){}
    }
    class BinaryDataFactory {
      async fetch() {throw Error('No external fonts, decoders or resources')}
    }
    async function open(data) {
      const task=pdf.getDocument({
        data,verbosity:0,stopAtErrors:true,disableRange:true,disableStream:true,
        disableAutoFetch:true,useWorkerFetch:false,withCredentials:false,
        disableFontFace:true,useSystemFonts:true,enableXfa:false,useWasm:false,
        isOffscreenCanvasSupported:false,isImageDecoderSupported:false,
        disableWorkerRendering:true,enableHWA:false,enableWebGPU:false,
        maxImageSize:config.imagePixels,canvasMaxAreaInBytes:config.imagePixels*4,
        CanvasFactory,FilterFactory,BinaryDataFactory
      });
      doc=await task.promise;
      if (!Number.isInteger(doc.numPages)||doc.numPages<1||doc.numPages>config.pages)
        return {error:'PAGES'};
      return {count:doc.numPages};
    }
    async function extract(page) {
      const reader=page.streamTextContent({includeMarkedContent:false}).getReader();
      let text='',items=0;
      try {
        while (true) {
          const {done,value}=await reader.read();
          if (done) return text.trim();
          for (const item of value.items) {
            if (++items>config.items) throw Error('TEXT');
            const str=item.str??'';
            if (text.length+str.length+(item.hasEOL?1:0)>config.chars) throw Error('TEXT');
            text+=str+(item.hasEOL?'\n':'');
          }
        }
      } finally {
        // Leave buffered chunks to the worker teardown on a cap violation.
        // Canceling this loopback stream can race already queued PDF.js chunks.
        reader.releaseLock();
      }
    }
    async function preview(page) {
      if (typeof OffscreenCanvas==='undefined') return null;
      const {width,height}=page.getViewport({scale:1});
      if (!(width>0&&height>0&&Number.isFinite(width+height))) return null;
      const scale=Math.min(2,config.width/width,config.height/height,
        Math.sqrt(config.previewPixels/(width*height)));
      const viewport=page.getViewport({scale});
      const w=Math.floor(viewport.width),h=Math.floor(viewport.height);
      checkSurface(w,h);
      if (w*h>config.previewPixels||w>config.width||h>config.height) return null;
      const canvas=new OffscreenCanvas(w,h);
      try {
        await page.render({canvas,viewport,intent:'print',
          annotationMode:pdf.AnnotationMode.DISABLE}).promise;
        // WKWebView on a file: origin can reject arrayBuffer() on a PNG
        // Blob created in a blob: worker. Transfer bounded pixels instead.
        const rgba=canvas.getContext('2d').getImageData(0,0,w,h).data;
        // Oversized or unsupported scans may yield a white surface. Avoid
        // presenting a blank bitmap as a usable source-page preview.
        for (let i=0;i<rgba.length;i+=4) {
          if (rgba[i+3]&&(rgba[i]<255||rgba[i+1]<255||rgba[i+2]<255)) return {w,h,rgba};
        }
        return null;
      } finally {canvas.width=canvas.height=0}
    }
    async function read(n) {
      if (!Number.isInteger(n)||n<1||n>doc.numPages) return {error:'PAGE'};
      const page=await doc.getPage(n);
      try {
        const text=await extract(page);
        const pixels=await preview(page).catch(()=>null);
        return {text,pixels};
      } finally {page.cleanup()}
    }
    globalThis.onmessage=async ({data})=>{
      try {
        const result=data.bytes?await open(data.bytes):await read(data.n);
        postMessage(result,result.pixels?[result.pixels.rgba.buffer]:[]);
      } catch(error) {
        postMessage({error:error?.name==='PasswordException'?'PASSWORD':
          error?.message==='TEXT'?'TEXT':'FORMAT'});
      }
    };
  }

  // File origins in WKWebView cannot rely on dynamic module imports or fetch.
  // Load fixed local scripts through the existing same-origin script policy.
  let bundle;
  function source() {
    if (!bundle) {
      bundle=Promise.all([0,1].map(index=>new Promise((resolve,reject)=>{
        const key='oirpPdfSource'+index;
        const script=document.createElement('script');
        script.src='paper-pdf-data'+index+'.js';
        script.onload=()=>{
          const part=globalThis[key];
          delete globalThis[key];
          script.remove();
          typeof part==='string'?resolve(part):reject(fail('UNSUPPORTED'));
        };
        script.onerror=()=>{script.remove();reject(fail('UNSUPPORTED'))};
        document.head.append(script);
      }))).then(parts=>new Blob([
        '"use strict";\n(',isolate.toString(),')();\n',...parts,
        '\n(',processSource.toString(),')(',JSON.stringify(limits),');\n'
      ],{type:'text/javascript'})).catch(error=>{bundle=null;throw error});
    }
    return bundle;
  }
  function asURL(pixels) {
    if (!pixels) return '';
    const {w,h,rgba}=pixels;
    if (!Number.isInteger(w)||!Number.isInteger(h)||w<1||h<1||
        w>limits.width||h>limits.height||w*h>limits.previewPixels||
        !(rgba instanceof Uint8ClampedArray)||rgba.length!==4*w*h) return '';
    const canvas=document.createElement('canvas');
    canvas.width=w;canvas.height=h;
    try {
      canvas.getContext('2d').putImageData(new ImageData(rgba,w,h),0,0);
      const url=canvas.toDataURL('image/png');
      return url.startsWith('data:image/png;base64,')&&url.length<=limits.previewBytes*4/3+26?url:'';
    } catch {return ''}
    finally {canvas.width=canvas.height=0}
  }
  async function open(file) {
    if (!(file instanceof Blob)||typeof file.name!=='string'||!/\.pdf$/i.test(file.name))
      throw fail('FILE');
    if (!file.size||file.size>limits.bytes) throw fail('SIZE');
    if (typeof Worker!=='function'||typeof URL.createObjectURL!=='function') throw fail('UNSUPPORTED');
    let worker,url,pending,closed=false;
    function finish(code,value) {
      if (!pending) return;
      const {timer,resolve,reject}=pending;
      pending=null;
      clearTimeout(timer);
      if (code) reject(fail(code)); else resolve(value);
    }
    function stop(code) {
      closed=true;
      worker?.terminate();
      if (url) URL.revokeObjectURL(url);
      url=worker=null;
      finish(code);
    }
    function request(n) {
      if (closed) return Promise.reject(fail('CLOSED'));
      if (pending) return Promise.reject(fail('BUSY'));
      return new Promise((resolve,reject)=>{
        const timer=setTimeout(()=>stop('TIMEOUT'),limits.ms);
        pending={resolve,reject,timer};
        if (n) {
          try {worker.postMessage({n})} catch {stop('UNSUPPORTED')}
        } else start().catch(e=>stop(e?.code==='FORMAT'?'FORMAT':'UNSUPPORTED'));
      });
    }
    async function start() {
      const bytes=new Uint8Array(await file.arrayBuffer().catch(()=>{throw fail('FORMAT')}));
      if (closed) return;
      // Check the envelope only. All structure parsing is left to PDF.js.
      if (bytes.length!==file.size||bytes.length>limits.bytes||
          String.fromCharCode(...bytes.subarray(0,5))!=='%PDF-'||
          !/%%EOF[\0\t\n\f\r ]*$/.test(String.fromCharCode(...bytes.slice(-1024)))) throw fail('FORMAT');
      const code=await source();
      if (closed) return;
      url=URL.createObjectURL(code);
      worker=new Worker(url);
      worker.onerror=event=>{event.preventDefault();stop('UNSUPPORTED')};
      worker.onmessageerror=()=>stop('FORMAT');
      worker.onmessage=({data})=>{
        if (closed||!pending) return;
        if (url) {URL.revokeObjectURL(url);url=null}
        if (data?.error==='TEXT') {stop('TEXT');return}
        finish(data?.error,data);
      };
      worker.postMessage({bytes},[bytes.buffer]);
    }
    try {
      const {count}=await request();
      if (!Number.isInteger(count)||count<1||count>limits.pages) throw fail('PAGES');
      return Object.freeze({count,async page(n) {
        if (!Number.isInteger(n)||n<1||n>count) throw fail('PAGE');
        const {text,pixels}=await request(n);
        if (typeof text!=='string'||text.length>limits.chars) throw fail('TEXT');
        return {text,preview:asURL(pixels)};
      },close:()=>stop('CLOSED')});
    } catch(error) {stop('CLOSED');throw error}
  }
  globalThis.PaperPDF=Object.freeze({open,limits});
})();
