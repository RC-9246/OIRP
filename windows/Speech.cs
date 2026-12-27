using System.Runtime.InteropServices;
using System.Security.Cryptography;
using System.Speech.AudioFormat;
using System.Speech.Synthesis;
using System.Text;
using System.Text.Json;

namespace OIRP;

internal sealed class Examiner : IDisposable
{
    private SpeechSynthesizer? speech;
    private TaskCompletionSource<bool>? pending;
    private Prompt? current;
    internal static string[] EnglishVoices(SpeechSynthesizer synth)
    {
        var voices=synth.GetInstalledVoices()
            .Where(v => v.Enabled && v.VoiceInfo.Culture.TwoLetterISOLanguageName=="en")
            .Select(v=>v.VoiceInfo.Name).ToArray();
        if (voices.Length==0) throw new LocalError("Install an English Windows desktop speech voice, then reopen OIRP.");
        return voices;
    }
    internal Task<bool> Ask(string text)
    {
        if (Encoding.UTF8.GetByteCount(text) is <1 or >8192) throw new LocalError("Invalid speech prompt.");
        Stop();
        if (speech==null)
        {
            var engine=new SpeechSynthesizer();
            try
            {
                engine.SelectVoice(EnglishVoices(engine)[0]);
                engine.SetOutputToDefaultAudioDevice();
                engine.SpeakCompleted+=Completed;
                speech=engine;
            }
            catch { engine.Dispose(); throw; }
        }
        var reply=new TaskCompletionSource<bool>(TaskCreationOptions.RunContinuationsAsynchronously);
        current=new Prompt(text,SynthesisTextFormat.Text);
        pending=reply;
        try { speech.SpeakAsync(current); }
        catch { pending=null; current=null; throw; }
        return reply.Task;
    }
    private void Completed(object? sender,SpeakCompletedEventArgs e)
    {
        if (current==null || !ReferenceEquals(current,e.Prompt)) return;
        var reply=pending;
        pending=null;
        current=null;
        if (e.Error!=null) reply?.TrySetException(new LocalError("Speech playback failed."));
        else reply?.TrySetResult(!e.Cancelled);
    }
    internal void Stop()
    {
        if (current==null) return;
        current=null;
        pending?.TrySetResult(false);
        pending=null;
        speech?.SpeakAsyncCancelAll();
    }
    public void Dispose()
    {
        Stop();
        speech?.Dispose();
    }
}

internal static class Listening
{
    // Voice names identify dramatic roles in the original transcript. Windows
    // chooses installed offline English voices. Two-voice systems alternate by role.
    private static readonly Dictionary<string,int> Roles = new()
    {
        ["Daniel"]=0, ["Karen"]=1, ["Moira"]=2, ["Samantha"]=3
    };
    private static readonly SpeechAudioFormatInfo Format =
        new(AudioMath.Hz,AudioBitsPerSample.Sixteen,AudioChannel.Mono);

    internal static string Render(string profile, IProgress<string> stage, CancellationToken stop)
    {
        byte[] source=File.ReadAllBytes(Path.Combine(AppContext.BaseDirectory,"tools","listening.json"));
        string version=Convert.ToHexString(SHA256.HashData(source))[..16];
        string cache=Path.Combine(profile,"audio-v1-"+version);
        Directory.CreateDirectory(cache);
        Line[][] tracks=JsonSerializer.Deserialize<Line[][]>(source)!;
        if (tracks.Length!=4) throw new LocalError("Missing original listening material.");
        using var worker=new SpeechSynthesizer();
        string[]? names=null;
        for (int part=0;part<tracks.Length;part++)
        {
            var output=new FileInfo(Path.Combine(cache,$"part{part+1}.wav"));
            if (output.Exists && output.Length==AudioMath.TrackSize && output.LinkTarget==null) continue;
            names??=Examiner.EnglishVoices(worker);
            var track=tracks[part];
            int target=AudioMath.SpeechFrames(track);
            double smallest=double.MaxValue;
            int rate=-1;
            short[][]? best=null;
            var tried=new HashSet<int>();
            for (int attempt=0;attempt<4 && tried.Add(rate);attempt++)
            {
                stage.Report($"Preparing offline listening · Part {part+1} of 4");
                short[][] samples=new short[track.Length][];
                for (int i=0;i<track.Length;i++)
                {
                    stop.ThrowIfCancellationRequested();
                    var line=track[i];
                    int role=Roles[line.speaker];
                    string voice=names[role%names.Length];
                    worker.SelectVoice(voice);
                    worker.Rate=Math.Clamp(rate+(names.Length==1 && role%2==1 ? 1:0),-9,9);
                    using var temp=new MemoryStream();
                    worker.SetOutputToAudioStream(temp,Format);
                    try { worker.Speak(new Prompt(line.text,SynthesisTextFormat.Text)); }
                    finally { worker.SetOutputToNull(); }
                    samples[i]=MemoryMarshal.Cast<byte,short>(temp.ToArray()).ToArray();
                    if (samples[i].Length<800 || !samples[i].Any(v=>v is >150 or <-150))
                        throw new LocalError("An English voice returned silent audio.");
                }
                double scale=(double)samples.Sum(s=>s.Length)/target;
                if (Math.Abs(scale-1)<smallest)
                {
                    smallest=Math.Abs(scale-1);
                    best=samples;
                }
                if (smallest<.04) break;
                int step=Math.Max(1,(int)Math.Round(Math.Abs(Math.Log(scale)/Math.Log(1.12))));
                rate=Math.Clamp(rate+Math.Sign(scale-1)*step,-9,9);
            }
            LocalFiles.Replace(output.FullName,AudioMath.Mix(track,best!));
        }
        return cache;
    }
}
