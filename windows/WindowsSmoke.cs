using Microsoft.Web.WebView2.Core;

namespace OIRP;

// Only callable in an isolated, transient profile. No arbitrary JavaScript,
// credentials, file paths or URLs can be supplied by the caller.
internal static class WindowsSmoke
{
    internal static async Task Run(CoreWebView2 browser,string root,CancellationToken stop)
    {
        var key=new Provider(root,"primary","http://localhost:1234/v1/chat/completions");
        key.Set("generated-test-value");
        if (!key.Has() || new Provider(root,"primary","http://localhost:9876/test").Has())
            throw new LocalError("The Windows key binding check failed.");
        key.Set("");
        if (key.Has()) throw new LocalError("The Windows key deletion check failed.");
        for (int i=0;i<100;i++)
        {
            if (await browser.ExecuteScriptAsync("!!document.querySelector('#app button')")=="true") break;
            await Task.Delay(100,stop);
        }
        await browser.ExecuteScriptAsync("""
        window.oirpSmoke='waiting';
        (async()=>{
          if (!window.oirpWindows || !document.querySelector('#app button') ||
              !window.Exam || !window.Core || !window.Speaking || !window.Grader || !window.Review) throw Error();
          const secret='界'.repeat(580000), data=JSON.stringify({test:secret});
          await nativeCall('savePaper',{data});
          if((await nativeCall('loadPaper'))!==data)throw Error();
          await nativeCall('savePaper',{data:''});
          await nativeCall('setStrict',{value:true});
          let blocked=false;
          try { await nativeCall('keyHas',{slot:'primary',endpoint:'https://example.org/unused'}); }
          catch { blocked=true; }
          await nativeCall('setStrict',{value:false});
          if(!blocked)throw Error();
          const list=LISTENING.map((p,i)=>({...p,audio:'audio/part'+(i+1)+'.wav'}));
          const audio=await Exam.loadTracks({listening:list});
          if(audio.length!==4 || audio.some(a=>Math.abs(a.duration-450)>.01))throw Error();
          if(Core.score(READING,{},'reading','Academic').total!==40)throw Error();
          const select=s=>document.querySelector(s);
          const click=s=>select(s).click();
          const wait=async s=>{
            for(let i=0;i<150;i++){
              if(select(s))return select(s);
              await new Promise(resolve=>setTimeout(resolve,25));
            }
            throw Error();
          };
          click('[data-mode="practice"]');
          click('[data-start="writing"]');
          click('#begin');
          const essay=await wait('#essay');
          if(essay.spellcheck)throw Error();
          essay.value='A short check';
          essay.dispatchEvent(new Event('input'));
          if(!select('#count').textContent.includes('3'))throw Error();
          click('#next');
          if(select('#essay').value)throw Error();
          click('#prev');
          if(select('#essay').value!=='A short check')throw Error();
          click('#pause'); click('#resume');
          click('#submit'); click('#affirm');
          await wait('[data-rv-skill="writing"]');
          const state=JSON.parse(await nativeCall('load'));
          if(state.history?.[0]?.results?.[0]?.answers?.[1]!=='A short check')throw Error();
          window.oirpSmoke='ok';
        })().catch(()=>window.oirpSmoke='failed');
        """);
        for (int i=0;i<300;i++)
        {
            string status=await browser.ExecuteScriptAsync("window.oirpSmoke");
            if (status=="\"ok\"") return;
            if (status=="\"failed\"") break;
            await Task.Delay(100,stop);
        }
        throw new LocalError("Windows entry checks did not complete.");
    }
}
