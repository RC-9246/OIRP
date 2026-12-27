// SPDX-License-Identifier: GPL-3.0-only
// Additional permission under section 7 for WebView2: ../licenses/WebView2-exception.txt
using Microsoft.Web.WebView2.Core;
using System.Diagnostics;
using System.Text.Json;

namespace OIRP;

// Replaces WindowsSmoke only in the temporary build made by windows/realtime.ps1.
// Keep the normal exam, clock, media, storage and shared LRW assertions intact.
internal static class WindowsSmoke
{
    private const string Adapter="""
    function progress(phase){
      return {phase,hidden:document.hidden,focused:document.hasFocus()};
    }
    window.winTimed=progress('preparation');
    (async()=>{
      const call=window.nativeCall;
      window.nativeCall=async(op,args)=>{
        if(op==='snapshot'){
          // Only mark the transition. Do not write screenshots or answer data.
          window.winTimed=progress(args.name);
          return true;
        }
        if(op==='finishTest'){
          const [decision,json]=args.data.split('\n');
          const observed=JSON.parse(json);
          const problems=realtimeFailures(observed);
          if(!decision.startsWith('PASS ')&&!problems.length)throw Error('Missing decision');
          window.winTimed.report={trace:observed,failures:problems};
          return true;
        }
        return call(op,args);
      };
    """;

    private const string Failure="""
    })().catch(error=>{
      // Never log page content, answers, bridge errors or file paths.
      const allowed=['Wall clock exceeded budget','Strict controls changed','Manual submission',
        'Section duration','Marking','Answers and flag','Writing retention','Unexpected operation'];
      window.winTimed.failed=allowed.includes(error?.message)?error.message:'Incomplete exercise';
    });
    """;

    internal static async Task Run(CoreWebView2 browser,string root,CancellationToken stop)
    {
        string Read(string name)=>File.ReadAllText(Path.Combine(AppContext.BaseDirectory,name));
        var script=Adapter+"\n"+Read("realtime-evidence.cjs")+"\n"+Read("realtime-mac.js")+
            "\n"+Failure;
        var clock=Stopwatch.StartNew();
        await browser.ExecuteScriptAsync(script).WaitAsync(TimeSpan.FromSeconds(15),stop);
        string? last=null;
        while(clock.Elapsed<TimeSpan.FromMinutes(155))
        {
            if(browser.Source!=Resources.Entry)throw new LocalError("Unexpected exam page.");
            string json=await browser.ExecuteScriptAsync("window.winTimed").WaitAsync(TimeSpan.FromSeconds(15),stop);
            using var state=JsonDocument.Parse(json);
            var value=state.RootElement;
            string? phase=value.GetProperty("phase").GetString();
            if(last!=phase){
                bool hidden=value.GetProperty("hidden").GetBoolean();
                bool focused=value.GetProperty("focused").GetBoolean();
                Console.WriteLine($"PHASE {phase} {clock.ElapsedMilliseconds} ms hidden={hidden} focused={focused}");
                Console.Out.Flush();
                last=phase;
            }
            if(value.TryGetProperty("failed",out var failed)){
                Console.WriteLine("FAILED "+failed.GetString());
                throw new LocalError("Timed exam assertion failed.");
            }
            if(value.TryGetProperty("report",out var report)){
                Console.WriteLine("REPORT "+report.GetRawText());
                Console.Out.Flush();
                if(report.GetProperty("failures").GetArrayLength()!=0 ||
                    clock.ElapsedMilliseconds<9_115_000)
                    throw new LocalError("Incomplete timing or playback evidence.");
                return;
            }
            await Task.Delay(2500,stop);
        }
        throw new LocalError("Timed exam did not finish.");
    }
}
