// SPDX-License-Identifier: GPL-3.0-only
// Additional permission under section 7 for WebView2: ../licenses/WebView2-exception.txt
using Microsoft.Web.WebView2.Core;

namespace OIRP;

// Only callable in an isolated, transient profile. No arbitrary JavaScript,
// credentials, file paths or URLs can be supplied by the caller.
internal static class WindowsSmoke
{
    internal static async Task Run(CoreWebView2 browser,string root,CancellationToken stop)
    {
        var diagnostic=new SmokeDiagnostics();
        try { await RunChecks(browser,root,stop,diagnostic); }
        catch (Exception) when (!stop.IsCancellationRequested)
        {
            string? stage=null, context=null;
            try
            {
                if (browser.Source==Resources.Entry)
                {
                    stage=await browser.ExecuteScriptAsync("window.oirpSmokeStage").WaitAsync(TimeSpan.FromSeconds(1));
                    context=await browser.ExecuteScriptAsync("[document.hidden,document.hasFocus()]").WaitAsync(TimeSpan.FromSeconds(1));
                }
            }
            catch (Exception) { /* Retain the last native step if the renderer has stopped. */ }
            Console.WriteLine(diagnostic.Failure(stage,context));
            throw;
        }
    }

    private static async Task RunChecks(CoreWebView2 browser,string root,CancellationToken stop,SmokeDiagnostics diagnostic)
    {
        var previews=Previews.Start(browser);
        if (previews!=null) await browser.ExecuteScriptAsync("window.oirpSmokePreviews=true");
        diagnostic.Step=SmokeStep.KeyBinding;
        var key=new Provider(root,"primary","http://localhost:1234/v1/chat/completions");
        key.Set("generated-test-value");
        if (!key.Has() || new Provider(root,"primary","http://localhost:9876/test").Has())
            throw new LocalError("The Windows key binding check failed.");
        diagnostic.Step=SmokeStep.KeyRemoval;
        key.Set("");
        if (key.Has()) throw new LocalError("The Windows key deletion check failed.");
        diagnostic.Step=SmokeStep.HomeReady;
        for (int i=0;i<100;i++)
        {
            if (await browser.ExecuteScriptAsync("!!document.querySelector('#app button')")=="true") break;
            await Task.Delay(100,stop);
        }
        diagnostic.Step=SmokeStep.ScriptStart;
        await browser.ExecuteScriptAsync("""
        window.oirpSmokeStage='startup';
        window.oirpSmoke='waiting';
        (async()=>{
          if (!window.oirpWindows || !document.querySelector('#app button') ||
              !window.Exam || !window.Core || !window.Speaking || !window.Grader || !window.Review) throw Error();
          document.querySelector('#licence').click();
          for (let i=0;i<100 && !document.querySelector('#licence-text')?.textContent.includes('GNU GENERAL PUBLIC LICENSE');i++)
            await new Promise(resolve=>setTimeout(resolve,50));
          const notice=document.querySelector('#licence-text')?.textContent;
          if (!notice?.includes('GNU GENERAL PUBLIC LICENSE') || !notice.includes('WebView2-exception.txt')) throw Error();
          document.querySelector('#dialog [data-close]').click();
          window.oirpSmokeStage='legacy';
          const secret='界'.repeat(580000), data=JSON.stringify({test:secret});
          await nativeCall('savePaper',{data});
          window.oirpSmokeStage='library';
          const item='p-'+'a'.repeat(32);
          const documentText=JSON.stringify({test:secret,quoted:'\\"📕\n'.repeat(55000)});
          if(await nativeCall('loadLibrary',{id:item})!=='')throw Error();
          if(await nativeCall('saveLibrary',{id:item,data:documentText})!==true)throw Error();
          if(await nativeCall('loadLibrary',{id:item})!==documentText)throw Error();
          if((await nativeCall('loadPaper'))!==data)throw Error();
          await nativeCall('savePaper',{data:''});
          window.oirpSmokeStage='strictgate';
          await nativeCall('setStrict',{value:true});
          for(const [op,args] of [
            ['keyHas',{slot:'primary',endpoint:'https://example.org/unused'}],
            ['loadLibrary',{id:item}],['saveLibrary',{id:item,data:''}],
            ['exportPaper',{name:'draft.json',data:'{}'}]
          ]){
            let blocked=false;
            try { await nativeCall(op,args); }
            catch(error) { blocked=/timed test/.test(error.message); }
            if(!blocked)throw Error();
          }
          await nativeCall('setStrict',{value:false});
          window.oirpSmokeStage='cleanup';
          if(await nativeCall('loadLibrary',{id:item})!==documentText)throw Error();
          if(await nativeCall('saveLibrary',{id:item,data:''})!==true)throw Error();
          if(await nativeCall('loadLibrary',{id:item})!=='')throw Error();
          window.oirpSmokeStage='audio';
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
          window.oirpSmokeStage='practice';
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
          window.oirpSmokeStage='practice-save';
          click('#submit'); click('#affirm');
          await wait('[data-rv-skill="writing"]');
          const state=JSON.parse(await nativeCall('load'));
          if(state.history?.[0]?.results?.[0]?.answers?.[1]!=='A short check')throw Error();
          // Use the real WebView2 controls, native persistence, WAV decoder and
          // playback clock. Only the headphone prompt and long waits are simulated.
          const native=window.nativeCall, realNow=Date.now, actualPlay=HTMLMediaElement.prototype.play;
          const tracks=[];
          let shift=0, sampleChecks=0, sampleVolume;
          const delay=ms=>new Promise(resolve=>setTimeout(resolve,ms));
          const requireState=ok=>{if (!ok) throw Error('Unexpected application state.');};
          const until=async predicate=>{
            const limit=performance.now()+22000;
            while(!predicate()){
              if(performance.now()>limit)throw Error('Timed out.');
              await delay(40);
            }
          };
          const field=(selector,text)=>{
            const el=select(selector);
            el.focus();
            el.value=text;
            el.dispatchEvent(new Event('input',{bubbles:true}));
          };
          const advance=ms=>{
            shift+=ms;
            document.dispatchEvent(new Event('visibilitychange'));
          };
          const rect=selector=>select(selector).getBoundingClientRect();
          const strict=()=>requireState(!select('.practicebar,#submit,#pause,#replay'));
          // Hand off only settled, on-screen synthetic test views. Never capture
          // the home screen, account controls, a dialog, or an imported paper.
          const preview=async(name,selector)=>{
            if(!window.oirpSmokePreviews)return;
            await document.fonts.ready;
            await until(()=>select('#toast').hidden);
            await delay(650); // Let the 500 ms answer jump finish before measuring.
            // Preserve the real navigation position, including any clipping.
            const view=rect('#right');
            const measure=()=>{
              const box=rect(selector);
              const visible=Math.min(box.bottom,view.bottom)-Math.max(box.top,view.top);
              requireState(visible>=Math.min(box.height,view.height)*(name==='map'?.5:.95));
              if(name==='map'){
                const q16=rect('[data-q="16"] select');
                requireState(q16.top>=view.top-1 && q16.bottom<=view.bottom+1);
              }
              requireState(!select('#dialog').open && Math.abs(rect('.examhead').top)<2);
              return [innerWidth,innerHeight,devicePixelRatio*100,rect('.examhead').height,
                rect('.examfoot').height,select('#left')?rect('#left').width:0,view.width,
                box.left,box.top,box.width,box.height].map(Math.round);
            };
            const first=measure();
            await delay(180);
            const next=measure();
            requireState(first.every((n,i)=>Math.abs(n-next[i])<=1));
            window.oirpSmokeFrame=next;
            window.oirpSmoke='preview-'+name;
            await until(()=>window.oirpSmoke==='waiting');
          };
          const playing=async i=>{
            await until(()=>tracks[i] && !tracks[i].paused && !tracks[i].seeking && tracks[i].readyState>=2);
            const track=tracks[i];
            requireState(track.muted && track.currentSrc.endsWith('/audio/part'+(i+1)+'.wav'));
            // A recovery seek can advance currentTime without playing any audio.
            const played=()=>{
              const ranges=track.played;
              let seconds=0;
              for(let n=0;n<ranges.length;n++)seconds+=ranges.end(n)-ranges.start(n);
              return seconds;
            };
            const started=played();
            await until(()=>!track.paused && !track.seeking && played()>started+0.06);
            requireState(tracks.length===i+1 && tracks.slice(0,i).every(t=>t.paused));
          };
          Date.now=()=>realNow()+shift;
          HTMLMediaElement.prototype.play=function(){
            this.muted=true;
            if(!tracks.includes(this))tracks.push(this);
            return actualPlay.call(this);
          };
          window.nativeCall=async(op,params={})=>{
            if(op==='speak'){sampleChecks++;sampleVolume=params.volumePercent;return true;}
            if(['ai','keySet','record','stopRecord'].includes(op))throw Error('Unexpected request.');
            return native(op,params);
          };
          try{
            window.oirpSmokeStage='instructions';
            click('#home');click('[data-mode="strict"]');click('[data-start="full"]');
            click('#confirm-id');
            requireState(select('#begin').disabled);
            field('#sound-volume','0');
            click('#soundcheck');
            await until(()=>select('#soundcheck:enabled'));
            requireState(select('#begin').disabled && !sampleChecks);
            field('#sound-volume','37');
            click('#soundcheck');
            await until(()=>select('#begin:enabled'));
            requireState(sampleChecks===1 && sampleVolume===37);
            click('#begin');
            await wait('#play-once');
            requireState(!tracks.length && select('#time').textContent==='32:00');
            window.oirpSmokeStage='track1';
            click('#play-once');
            await playing(0);
            requireState(Math.abs(tracks[0].volume-.37)<.001);
            strict();
            window.oirpSmokeStage='map';
            field('[data-q="1"] input','Kelton');click('#flag');
            const top=rect('.examhead').top, position=tracks[0].currentTime;
            click('[data-part="1"]');click('[data-nav="16"]');
            await delay(100);
            requireState(Math.abs(top)<2 && Math.abs(rect('.examhead').top-top)<2);
            requireState(rect('#right svg[role="img"]').height>0 && select('[data-nav="16"].here'));
            requireState(tracks.length===1 && !tracks[0].paused && tracks[0].currentTime>=position);
            await preview('map','#right svg[role="img"]');
            click('[data-nav="14"]');
            const choices=document.querySelectorAll('[data-q="14"] input');
            choices[1].click();choices[2].click();
            click('[data-part="0"]');
            requireState(select('[data-nav="1"].flagged'));
            click('#check');click('[data-jump="1"]');
            for(let i=1;i<4;i++){
              window.oirpSmokeStage='track'+(i+1);
              advance(450000);
              await playing(i);
            }
            window.oirpSmokeStage='review';
            advance(450000);
            requireState(tracks.every(t=>t.paused) && select('#soundstatus').textContent.includes('Check'));
            requireState(select('#exam').dataset.skill==='listening');
            advance(120000);
            window.oirpSmokeStage='reading';
            await wait('.passage');
            strict();
            const left=rect('#left'),right=rect('#right');
            requireState(left.width>0 && right.width>0 && left.right<=right.left+1);
            await preview('reading','#right');
            window.oirpSmokeStage='motion';
            const motionOff=matchMedia('(prefers-reduced-motion: reduce)').matches;
            const startLeft=select('#left').scrollTop;
            requireState(getComputedStyle(select('.q-choice')).transitionDuration===(motionOff?'0s':'0.2s'));
            window.oirpSmokeStage='focus';
            click('[data-nav="8"]');
            const input8=select('[data-q="8"] input');
            // WebView2 retains the active element when the host loses focus,
            // but only a focused document applies the input's :focus rule.
            const checkFocus=()=>{
              const focused=document.hasFocus();
              requireState(input8===document.activeElement && input8.matches(':focus')===focused);
              const duration=motionOff?'0s':focused?'0.1s':'0.2s';
              requireState(getComputedStyle(input8).transitionDuration===duration);
            };
            checkFocus();
            // A short inline gap aligns by its input. A wrapped gap aligns by
            // the start of its question. At the end the pane can scroll no
            // further. In every case the answer itself must be fully visible.
            const aligned=()=>{
              const pane=select('#right'),view=rect('#right'),row=rect('[data-q="8"]');
              const box=input8.getBoundingClientRect(),offset=box.top-row.top;
              const top=(offset>=0 && offset<=12?box:row).top-view.top;
              const end=pane.scrollHeight-pane.clientHeight-pane.scrollTop;
              return (Math.abs(top-2)<=1 || (Math.abs(end)<=1 && top>=1)) &&
                box.top>=view.top-1 && box.bottom<=view.top+pane.clientHeight+1 &&
                box.left>=view.left-1 && box.right<=view.left+pane.clientWidth+1;
            };
            window.oirpSmokeStage='alignment';
            await until(aligned);
            await delay(100);
            requireState(aligned());
            checkFocus();
            requireState(select('#left').scrollTop===startLeft && rect('.examhead').top===0);
            click('[data-nav="7"]');field('[data-q="7"] input','pencil');
            click('[data-part="1"]');click('[data-part="0"]');
            requireState(select('[data-q="7"] input').value==='pencil');
            window.oirpSmokeStage='options';
            const regular=parseFloat(getComputedStyle(select('.instruction')).fontSize);
            const options=(scheme,size)=>{
              click('#options');click('#contrast');click('[data-choice="'+scheme+'"]');
              click('#optBack');click('#fontsize');click('[data-choice="'+size+'"]');click('#dialog [data-close]');
            };
            options('yellow',1);
            requireState(select('#exam').dataset.contrast==='yellow' &&
              parseFloat(getComputedStyle(select('.instruction')).fontSize)>regular);
            options('normal',0);
            requireState(select('#exam').dataset.contrast==='normal' &&
              parseFloat(getComputedStyle(select('.instruction')).fontSize)===regular);
            window.oirpSmokeStage='writing';
            advance(3600000);
            await wait('#essay');
            strict();
            field('#essay','The chart shows a long-term trend.');
            requireState(!select('#essay').spellcheck && select('#count').textContent==='Words: 6');
            click('#next');
            requireState(!select('#essay').value);
            field('#essay','This is a separate response.');
            click('#prev');
            requireState(select('#essay').value.startsWith('The chart'));
            window.oirpSmokeLayout=[innerWidth,innerHeight,rect('.examhead').height,
              rect('.examfoot').height,left.width,right.width,rect('#essay').height].map(Math.round);
            await preview('writing','#essay');
            window.oirpSmokeStage='submission';
            click('#help');
            requireState(select('#dialog').open);
            advance(3600000);
            await wait('[data-rv-skill="writing"]');
            requireState(!select('#dialog').open && !select('#exam'));
            window.oirpSmokeStage='result';
            const saved=JSON.parse(await native('load')),attempt=saved.history[0],results=attempt.results;
            requireState(!saved.active && attempt.skill==='full' && attempt.mode==='strict');
            requireState(results.length===3 && results.every(r=>r.expired));
            requireState(results.map(r=>r.elapsed).join(',')==='1920,3600,3600');
            requireState(results[0].report.raw===2 && results[1].report.raw===1);
            requireState(results[2].answers[2]==='This is a separate response.');
          }finally{
            tracks.forEach(t=>t.pause());
            Date.now=realNow;
            HTMLMediaElement.prototype.play=actualPlay;
            window.nativeCall=native;
          }
          window.oirpSmoke='ok';
        })().catch(()=>window.oirpSmoke='failed');
        """);
        for (int i=0;i<1500;i++)
        {
            diagnostic.Step=SmokeStep.ScriptPoll;
            string status=await browser.ExecuteScriptAsync("window.oirpSmoke");
            if (previews!=null && status.StartsWith("\"preview-",StringComparison.Ordinal))
            {
                diagnostic.Step=SmokeStep.PreviewCapture;
                await previews.Capture(browser,status,stop);
                continue;
            }
            if (status=="\"ok\"")
            {
                diagnostic.Step=SmokeStep.PreviewSave;
                previews?.Save();
                diagnostic.Step=SmokeStep.Layout;
                // Only emit numeric layout measurements from the temporary profile.
                var layout=await browser.ExecuteScriptAsync("window.oirpSmokeLayout");
                if (System.Text.RegularExpressions.Regex.IsMatch(layout,@"^\[[0-9]+(,[0-9]+){6}\]$"))
                    Console.WriteLine("OIRP layout CSS px [viewport width, viewport height, header, footer, reading left, reading right, essay height] "+layout);
                return;
            }
            if (status=="\"failed\"")
            {
                diagnostic.Step=SmokeStep.ScriptFailed;
                throw new LocalError("Windows entry checks failed.");
            }
            await Task.Delay(100,stop);
        }
        diagnostic.Step=SmokeStep.ScriptTimeout;
        throw new LocalError("Windows entry checks did not complete.");
    }

    // The smoke process never accepts a destination from the renderer or CLI.
    // Only hosted verification of the fixed workspace build opts in. Keep all
    // previews in memory until the entire synthetic assessment has passed.
    private sealed class Previews(string destination)
    {
        private static readonly string[] Names=["map","reading","writing"];
        private readonly Dictionary<string,byte[]> images=[];
        private readonly Dictionary<string,object> layout=[];

        internal static Previews? Start(CoreWebView2 browser)
        {
            if (Environment.GetEnvironmentVariable("OIRP_WINDOWS_PREVIEWS")!="1") return null;
            var app=new DirectoryInfo(AppContext.BaseDirectory);
            var dist=app.Parent;
            var workspace=dist?.Parent;
            if (Environment.GetCommandLineArgs() is not [_, "--smoke-test"] ||
                Environment.GetEnvironmentVariable("GITHUB_ACTIONS")!="true" ||
                Environment.GetEnvironmentVariable("RUNNER_OS")!="Windows" ||
                workspace==null || !workspace.FullName.Equals(Environment.GetEnvironmentVariable("GITHUB_WORKSPACE"),StringComparison.OrdinalIgnoreCase) ||
                dist?.Name!="dist" || app.Name!="windows" || !browser.Profile.IsInPrivateModeEnabled ||
                (app.Attributes | dist.Attributes | workspace.Attributes).HasFlag(FileAttributes.ReparsePoint))
                throw new LocalError("Preview capture requires the isolated Windows workflow.");
            return new Previews(Path.Combine(dist.FullName,"verification"));
        }

        private static bool HasContent(Bitmap image)
        {
            if (image.Width<320 || image.Height<240 ||
                image.RawFormat.Guid!=System.Drawing.Imaging.ImageFormat.Png.Guid) return false;
            // Sample the interior, not just the header, to reject blank frames.
            int ink=0,paper=0;
            for (int y=7;y<42;y++)
                for (int x=1;x<64;x++)
                {
                    var c=image.GetPixel(x*image.Width/64,y*image.Height/48);
                    if (c.A<200) continue;
                    int sum=c.R+c.G+c.B;
                    if (sum<470) ink++;
                    if (sum>690) paper++;
                }
            return ink>=8 && paper>=100;
        }

        internal async Task Capture(CoreWebView2 browser,string status,CancellationToken stop)
        {
            if (images.Count>=Names.Length) throw new LocalError("Unexpected preview.");
            var name=Names[images.Count];
            if (status!=$"\"preview-{name}\"" || browser.Source!=Resources.Entry)
                throw new LocalError("Unexpected preview stage.");
            Console.WriteLine("OIRP stage "+name+" preview");
            var json=await browser.ExecuteScriptAsync("window.oirpSmokeFrame");
            var numbers=System.Text.Json.JsonSerializer.Deserialize<int[]>(json);
            if (numbers is not [>=320,>=240,>0,>0,>0,>=0,>0,_,_,>0,>0] ||
                numbers.Any(n=>n is < -16384 or > 16384))
                throw new LocalError("Invalid preview measurements.");
            for (int attempt=0;attempt<3;attempt++)
            {
                stop.ThrowIfCancellationRequested();
                if (browser.Source!=Resources.Entry || !browser.Profile.IsInPrivateModeEnabled ||
                    await browser.ExecuteScriptAsync("self===top && !document.querySelector('iframe,frame,object,embed,video,input[type=password],dialog[open]') && !!document.querySelector('#exam')")!="true")
                    throw new LocalError("The local test view is unavailable.");
                using var png=new MemoryStream();
                await browser.CapturePreviewAsync(CoreWebView2CapturePreviewImageFormat.Png,png);
                png.Position=0;
                using var bitmap=new Bitmap(png);
                var bytes=png.ToArray();
                if (bytes.Length>=4096 && HasContent(bitmap) && browser.Source==Resources.Entry &&
                    !images.Values.Any(previous=>previous.AsSpan().SequenceEqual(bytes)))
                {
                    images.Add(name,bytes);
                    layout.Add(name,new {
                        viewportCss=numbers[..2],scalePercent=numbers[2],headerCss=numbers[3],footerCss=numbers[4],
                        paneWidthsCss=numbers[5..7],targetRectCss=numbers[7..],imagePixels=new[]{bitmap.Width,bitmap.Height}
                    });
                    await browser.ExecuteScriptAsync("window.oirpSmoke='waiting'");
                    return;
                }
                await Task.Delay(200,stop);
            }
            throw new LocalError("WebView2 did not return a distinct, non-empty PNG.");
        }

        internal void Save()
        {
            if (images.Count!=Names.Length) throw new LocalError("Incomplete Windows previews.");
            var folder=Directory.CreateDirectory(destination);
            if (folder.Attributes.HasFlag(FileAttributes.ReparsePoint))
                throw new LocalError("Unexpected preview directory.");
            void Create(string filename,byte[] bytes)
            {
                using var file=new FileStream(Path.Combine(folder.FullName,filename),FileMode.CreateNew,FileAccess.Write,FileShare.None);
                file.Write(bytes);
            }
            foreach (string name in Names) Create($"windows-{name}.png",images[name]);
            Create("windows-layout.json",System.Text.Json.JsonSerializer.SerializeToUtf8Bytes(layout));
        }
    }
}
