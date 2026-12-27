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
        window.oirpSmokeStage='practice';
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
          // Use the real WebView2 controls, native persistence, WAV decoder and
          // playback clock. Only the headphone prompt and long waits are simulated.
          const native=window.nativeCall, realNow=Date.now, actualPlay=HTMLMediaElement.prototype.play;
          const tracks=[];
          let shift=0, sampleChecks=0;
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
          const playing=async i=>{
            await until(()=>tracks[i] && !tracks[i].paused && !tracks[i].seeking && tracks[i].readyState>=2);
            const track=tracks[i], started=track.currentTime;
            requireState(track.muted && track.currentSrc.endsWith('/audio/part'+(i+1)+'.wav'));
            // Seeking alone also sets currentTime. Demand subsequent playback.
            await until(()=>!track.paused && !track.seeking && track.currentTime>started+0.06);
            requireState(tracks.length===i+1 && tracks.slice(0,i).every(t=>t.paused));
          };
          Date.now=()=>realNow()+shift;
          HTMLMediaElement.prototype.play=function(){
            this.muted=true;
            if(!tracks.includes(this))tracks.push(this);
            return actualPlay.call(this);
          };
          window.nativeCall=async(op,params={})=>{
            if(op==='speak'){sampleChecks++;return true;}
            if(['ai','keySet','record','stopRecord'].includes(op))throw Error('Unexpected request.');
            return native(op,params);
          };
          try{
            window.oirpSmokeStage='instructions';
            click('#home');click('[data-mode="strict"]');click('[data-start="full"]');
            click('#confirm-id');
            requireState(select('#begin').disabled);
            click('#soundcheck');
            await until(()=>select('#begin:enabled'));
            requireState(sampleChecks===1);
            click('#begin');
            await wait('#play-once');
            requireState(!tracks.length && select('#time').textContent==='32:00');
            window.oirpSmokeStage='track1';
            click('#play-once');
            await playing(0);
            strict();
            window.oirpSmokeStage='map';
            field('[data-q="1"] input','Kelton');click('#flag');
            const top=rect('.examhead').top, position=tracks[0].currentTime;
            click('[data-part="1"]');click('[data-nav="16"]');
            await delay(100);
            requireState(Math.abs(top)<2 && Math.abs(rect('.examhead').top-top)<2);
            requireState(rect('#right svg[role="img"]').height>0 && select('[data-nav="16"].here'));
            requireState(tracks.length===1 && !tracks[0].paused && tracks[0].currentTime>=position);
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
            window.oirpSmokeStage='submission';
            click('#help');
            requireState(select('#dialog').open);
            advance(3600000);
            await wait('[data-rv-skill="writing"]');
            requireState(!select('#dialog').open && !select('#exam'));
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
            string status=await browser.ExecuteScriptAsync("window.oirpSmoke");
            if (status=="\"ok\"")
            {
                // Only emit numeric layout measurements from the temporary profile.
                var layout=await browser.ExecuteScriptAsync("window.oirpSmokeLayout");
                if (System.Text.RegularExpressions.Regex.IsMatch(layout,@"^\[[0-9]+(,[0-9]+){6}\]$"))
                    Console.WriteLine("OIRP layout CSS px [viewport width, viewport height, header, footer, reading left, reading right, essay height] "+layout);
                return;
            }
            if (status=="\"failed\"") break;
            await Task.Delay(100,stop);
        }
        var stage=await browser.ExecuteScriptAsync("window.oirpSmokeStage");
        if (System.Text.RegularExpressions.Regex.IsMatch(stage,"^\"[a-z0-9]{1,24}\"$"))
            Console.WriteLine("OIRP stage "+stage[1..^1]);
        throw new LocalError("Windows entry checks did not complete.");
    }
}
