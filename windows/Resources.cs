// SPDX-License-Identifier: GPL-3.0-only
// Additional permission under section 7 for WebView2: ../licenses/WebView2-exception.txt
using Microsoft.Web.WebView2.Core;

namespace OIRP;

// No HTTP listener, directory traversal or remote resource fallback. Chromium
// sees one secure origin and can request byte ranges from its media decoder.
internal sealed class Resources
{
    private const string Origin="https://oirp.local/";
    internal const string Entry=Origin+"index.html";
    private readonly Dictionary<string,(string type, byte[] bytes)> items=new(StringComparer.Ordinal);
    internal Resources(string? audioPath)
    {
        foreach (string path in Directory.EnumerateFiles(Path.Combine(AppContext.BaseDirectory,"web")))
        {
            string? type=Path.GetExtension(path) switch {
                ".html"=>"text/html; charset=utf-8", ".js"=>"text/javascript; charset=utf-8",
                ".css"=>"text/css; charset=utf-8", ".svg"=>"image/svg+xml", _=>null
            };
            if (type!=null) items.Add(Origin+Path.GetFileName(path),(type, File.ReadAllBytes(path)));
        }
        if (!items.ContainsKey(Entry)) throw new LocalError("Missing web/index.html. Extract the entire OIRP archive.");
        if (audioPath==null) return;
        for (int i=1;i<=4;i++)
        {
            string name=$"part{i}.wav";
            byte[] track=File.ReadAllBytes(Path.Combine(audioPath,name));
            if (track.Length!=AudioMath.TrackSize || !track.AsSpan(0,4).SequenceEqual("RIFF"u8))
                throw new LocalError("Invalid locally generated track. Clear the OIRP audio cache and restart.");
            items.Add(Origin+"audio/"+name,("audio/wav",track));
        }
    }

    internal void Attach(CoreWebView2 browser)
    {
        browser.AddWebResourceRequestedFilter("*",CoreWebView2WebResourceContext.All,CoreWebView2WebResourceRequestSourceKinds.All);
        browser.WebResourceRequested+=(_,args)=>{
            var request=args.Request;
            var env=browser.Environment;
            if (request.Method is not ("GET" or "HEAD") || !items.TryGetValue(request.Uri,out var item))
            {
                args.Response=env.CreateWebResourceResponse(null,404,"Not Found","Content-Length: 0");
                return;
            }
            int size=item.bytes.Length;
            var requested=request.Headers.Contains("Range") ? request.Headers.GetHeader("Range") : null;
            var range=Policy.Range(requested,size);
            if (range==null)
            {
                args.Response=env.CreateWebResourceResponse(null,416,"Range Not Satisfiable",$"Content-Range: bytes */{size}");
                return;
            }
            var (start,count)=range.Value;
            string headers=$"Content-Type: {item.type}\r\nContent-Length: {count}\r\nCache-Control: no-store\r\nAccept-Ranges: bytes\r\nX-Content-Type-Options: nosniff";
            if (requested!=null) headers+=$"\r\nContent-Range: bytes {start}-{start+count-1}/{size}";
            var data=request.Method=="HEAD" ? null : new MemoryStream(item.bytes,start,count,false);
            args.Response=env.CreateWebResourceResponse(data,requested==null ? 200:206,requested==null ? "OK":"Partial Content",headers);
        };
    }
}
