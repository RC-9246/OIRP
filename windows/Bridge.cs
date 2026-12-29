// SPDX-License-Identifier: GPL-3.0-only
// Additional permission under section 7 for WebView2: ../licenses/WebView2-exception.txt
using Microsoft.Web.WebView2.Core;
using System.Text;
using System.Text.Encodings.Web;
using System.Text.Json;
using System.Runtime.InteropServices;

namespace OIRP;

internal sealed class Bridge(Form owner,string profile, bool smoke, CancellationToken stop) : IDisposable
{
    private readonly LocalFiles local=new(profile);
    private readonly Examiner voice=new();
    private readonly SemaphoreSlim disk=new(1);
    private readonly Dictionary<int,DesktopRequest?> incoming=[];
    private readonly JsonSerializerOptions options = new() { Encoder=JavaScriptEncoder.UnsafeRelaxedJsonEscaping };
    private Microphone? mic;
    internal bool Strict {get;private set;}
    private const int Chunk=256*1024;

    // OEM and evergreen WebView2 builds vary in their IPC limits. Keep both
    // directions below a single megabyte while allowing large embedded audio.
    private const string Script="""
    (() => {
      if (location.href !== 'https://oirp.local/index.html' || top !== self) return;
      const pending=new Map();
      let counter=0;
      window.oirpWindows=true;
      window.oirpHost=(op,params={})=>new Promise((resolve,reject)=>{
        const id=++counter;
        const document=op==='saveLibrary'||op==='exportPaper';
        if(document&&(typeof params.data!=='string'||params.base64===true||/[\0\uD800-\uDFFF]/u.test(params.data)))
          throw new Error('Expected plain document text.');
        const msg=document?'@'+JSON.stringify(op==='exportPaper'?{op,name:params.name}:{op,id:params.id})+'\n'+params.data
                          :JSON.stringify({...params,op});
        pending.set(id,{resolve,reject,parts:[],plain:op==='loadLibrary'});
        for(let i=0;i<msg.length;){
          let j=Math.min(i+262144,msg.length);
          if (j<msg.length && /[\uD800-\uDBFF]/.test(msg[j-1])) j--;
          chrome.webview.postMessage(id+':'+(j===msg.length?'!':'+')+msg.slice(i,j));
          i=j;
        }
      });
      chrome.webview.addEventListener('message',event=>{
        if(typeof event.data!=='string')return;
        const msg=event.data, i=msg.indexOf(':'), id=Number(msg.slice(0,i)), data=pending.get(id);
        if(!data)return;
        data.parts.push(msg.slice(i+2));
        if(msg[i+1]==='+')return;
        pending.delete(id);
        try {
          if(data.plain && msg[i+1]==='='){data.resolve(data.parts.join(''));return;}
          const result=JSON.parse(data.parts.join(''));
          if(msg[i+1]==='!')data.resolve(result);
          else data.reject(new Error(result));
        } catch { data.reject(new Error('Invalid desktop response.')); }
      });
    })();
    """;

    internal async Task Attach(CoreWebView2 browser)
    {
        await browser.AddScriptToExecuteOnDocumentCreatedAsync(Script);
        browser.WebMessageReceived+=async (_,args)=>{
            if (args.Source!=Resources.Entry || browser.Source!=Resources.Entry) return;
            int id=0;
            string response;
            bool success=false,plain=false,continued=false;
            try
            {
                string text=args.TryGetWebMessageAsString();
                int colon=text.IndexOf(':');
                if (colon<1 || colon+1>=text.Length || !int.TryParse(text.AsSpan(0,colon),out id)
                    || id<1 || text[colon+1] is not ('!' or '+')) return;
                if (!incoming.TryGetValue(id,out var data))
                {
                    if (incoming.Count>=8) throw new LocalError("Too many pending requests.");
                    incoming.Add(id,data=new DesktopRequest());
                }
                continued=text[colon+1]=='+';
                // Discard the tail of a rejected request through its last chunk.
                if (data==null) { if (!continued) incoming.Remove(id); return; }
                data.Append(text.AsSpan(colon+2));
                if (continued) return;
                incoming.Remove(id);
                // Return from the WebView callback before opening any modal dialog.
                await Task.Yield();
                if (stop.IsCancellationRequested) return;
                using var json=data.Input();
                var value=await Dispatch(json.RootElement,data.Document);
                plain=json.RootElement.GetProperty("op").GetString()=="loadLibrary";
                response=plain ? (string)value : JsonSerializer.Serialize(value,options);
                success=true;
            }
            catch (Exception error)
            {
                if (continued) incoming[id]=null;
                else incoming.Remove(id);
                response=JsonSerializer.Serialize(error is LocalError ? error.Message : "The local action failed. Check your settings and try again.");
            }
            if (stop.IsCancellationRequested || owner.IsDisposed) return;
            try
            {
                if (browser.Source!=Resources.Entry) return;
                int offset=0;
                do
                {
                    int n=Math.Min(Chunk,response.Length-offset);
                    if (offset+n<response.Length && char.IsHighSurrogate(response[offset+n-1])) n--;
                    char marker=offset+n<response.Length ? '+' : !success ? '?' : plain ? '=' : '!';
                    browser.PostWebMessageAsString($"{id}:{marker}"+response.Substring(offset,n));
                    offset+=n;
                } while (offset<response.Length);
            }
            catch (Exception error) when (error is InvalidOperationException or COMException) { }
        };
    }

    private async Task<bool> ExportPaper(string suggestedName,ReadOnlyMemory<byte> bytes)
    {
        string name=Policy.PaperExportName(suggestedName);
        if (bytes.Length>Policy.MaxFile) throw new LocalError("Export too large.");
        string ext=Path.GetExtension(name);
        using var dialog=new SaveFileDialog {
            FileName=name, AddExtension=true, DefaultExt=ext[1..], OverwritePrompt=true, RestoreDirectory=true,
            Filter=ext.Equals(".json",StringComparison.OrdinalIgnoreCase) ? "JSON (*.json)|*.json" : "Text (*.txt)|*.txt"
        };
        if (dialog.ShowDialog(owner)!=DialogResult.OK) return false;
        Policy.EnforceMode("exportPaper",Strict);
        var destination=dialog.FileName;
        Policy.PaperExportName(Path.GetFileName(destination));
        if (!Path.GetExtension(destination).Equals(ext,StringComparison.OrdinalIgnoreCase))
            throw new LocalError("Keep the original export extension.");
        await Task.Run(()=>LocalFiles.Replace(destination,bytes.Span),stop);
        return true;
    }

    private async Task<object> Dispatch(JsonElement input,ReadOnlyMemory<byte>? document)
    {
        string Get(string key) => input.GetProperty(key).GetString() ?? throw new LocalError("Missing field.");
        bool Flag(string key) => input.TryGetProperty(key,out var flag) && flag.ValueKind==JsonValueKind.True;
        Provider Reviewer()=>new(profile,Get("slot"),Get("endpoint"));
        string operation=Get("op");
        Policy.EnforceMode(operation,Strict);
        if (smoke && operation is "record" or "ai" or "export" or "exportPaper" or "speak") throw new LocalError("Disabled during local checks.");
        switch (operation)
        {
            case "licences":
                string[] names=["NOTICE.md", "LICENSE", "licenses/OIRP-legacy-MIT.txt", "licenses/WebView2-exception.txt",
                    "licenses/ielts-on-computer-MIT.txt", "licenses/ielts-studio-MIT.txt", "licenses/pdfjs-dist.txt"];
                return string.Join("\n\n", names.Select(noticePath=>File.ReadAllText(Path.Combine(AppContext.BaseDirectory,noticePath))));
            case "load" or "loadPaper" or "save" or "savePaper":
                bool paper=operation.EndsWith("Paper",StringComparison.Ordinal);
                await disk.WaitAsync(stop);
                try
                {
                    if (operation.StartsWith("load",StringComparison.Ordinal)) return await Task.Run(()=>local.Read(paper),stop);
                    string data=Get("data");
                    await Task.Run(()=>local.Write(paper,data),stop);
                    return true;
                }
                finally { disk.Release(); }
            case "loadLibrary" or "saveLibrary" or "exportPaper":
                await disk.WaitAsync(stop);
                try
                {
                    Policy.EnforceMode(operation,Strict);
                    if (operation=="exportPaper")
                    {
                        if (Flag("base64")) throw new LocalError("Expected plain document text.");
                        return await ExportPaper(Get("name"),document ?? LocalFiles.Encode(Get("data"),Policy.MaxFile));
                    }
                    string id=Get("id");
                    if (operation=="loadLibrary")
                    {
                        string result=await Task.Run(()=>local.ReadLibrary(id),stop);
                        Policy.EnforceMode(operation,Strict);
                        return result;
                    }
                    var contents=document ?? LocalFiles.Encode(Get("data"),Policy.LibraryLimit(id));
                    await Task.Run(()=>local.WriteLibrary(id,contents),stop);
                    return true;
                }
                finally { disk.Release(); }
            case "export":
                string name=Policy.ExportName(Get("name"));
                var bytes=Flag("base64") ? Convert.FromBase64String(Get("data")) : Encoding.UTF8.GetBytes(Get("data"));
                if (bytes.Length>Policy.MaxFile) throw new LocalError("Export too large.");
                using (var dialog=new SaveFileDialog {FileName=name, AddExtension=true, DefaultExt=Path.GetExtension(name)[1..], OverwritePrompt=true, RestoreDirectory=true})
                {
                    if (dialog.ShowDialog(owner)!=DialogResult.OK) return false;
                    if (!Path.GetExtension(dialog.FileName).Equals(Path.GetExtension(name),StringComparison.OrdinalIgnoreCase))
                        throw new LocalError("Keep the original export extension.");
                    await File.WriteAllBytesAsync(dialog.FileName,bytes,stop);
                }
                return true;
            case "setStrict":
                Strict=input.GetProperty("value").GetBoolean();
                Native.SetThreadExecutionState(Strict ? 0x80000003 : 0x80000000);
                return true;
            case "speak":
                int volume=input.TryGetProperty("volumePercent",out var level) ? level.GetInt32() : 100;
                if (volume is <1 or >100) throw new LocalError("Invalid speech volume.");
                return await voice.Ask(Get("text"),volume);
            case "stopSpeech": voice.Stop(); return true;
            case "record":
                if (mic!=null) throw new LocalError("Already recording.");
                mic=new Microphone();
                try { mic.Start(); } catch { mic.Dispose(); mic=null; throw; }
                return true;
            case "level": return mic?.Level ?? 0;
            case "stopRecord":
                var active=mic ?? throw new LocalError("No active recording.");
                mic=null;
                using (active) return active.Finish();
            case "keySet": Reviewer().Set(Get("key")); return true;
            case "keyHas": return Reviewer().Has();
            case "ai":
                return await Reviewer().Send(Get("body"),Flag("useStored"),
                    input.TryGetProperty("key",out var key) ? key.GetString() ?? "" : "",stop);
            default: throw new LocalError("Unsupported desktop operation.");
        }
    }

    private static class Native
    {
        [DllImport("kernel32.dll")] internal static extern uint SetThreadExecutionState(uint flags);
    }
    public void Dispose()
    {
        Native.SetThreadExecutionState(0x80000000);
        mic?.Dispose();
        voice.Dispose();
    }
}
