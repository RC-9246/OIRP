using OIRP;
using System.Drawing;
using System.Text;
using System.Text.Json;

int passed = 0;
void Check(bool ok, string title)
{
    if (!ok) throw new InvalidOperationException(title);
    passed++;
}
void Denies(Action run, string title)
{
    try { run(); } catch (LocalError) { passed++; return; }
    throw new InvalidOperationException(title);
}
foreach (string address in new[] { "https://example.org/v1/chat/completions", "http://127.0.0.1:11434/v1/chat/completions",
        "http://localhost:1234", "http://[::1]:11434/v1/chat/completions" })
    Check(Policy.Endpoint(address).IsAbsoluteUri, "Supported provider");
foreach (string address in new[] { "http://example.org/path", "https://user:pass@example.org", "https://example.org?p=1",
        "https://example.org/#private", "http://192.168.1.1/", "file:///test", "http://127.1/", "http://localhost.example.org/",
        "http://localhost@host/", "https://example.org\\address", "http://localhost:65536/" })
    Denies(() => Policy.Endpoint(address), "Invalid provider accepted");
foreach (string name in new[] { "abc.wav", "Results 01.json", "报告.json", "notes.txt" })
    Check(Policy.ExportName(name) == name, "Valid export name");
foreach (string name in new[] { "sub/dir.wav", @"C:\test.json", ".test.txt", "run.cmd", "CON.wav", "NUL.txt", "a:b.csv" })
    Denies(() => Policy.ExportName(name), "Invalid export name");
Check(Policy.Key("") == "" && Policy.Key("synthetic-only") == "synthetic-only", "Optional bearer key");
Denies(() => Policy.Key("bad\nheader"), "Invalid bearer key");
Denies(() => Policy.Slot("other"), "Invalid slot");
foreach (string op in new[] { "ai", "keySet", "keyHas", "savePaper", "export" })
    Denies(() => Policy.EnforceMode(op, true), "Strict bypass");
Policy.EnforceMode("save", true);
var body = """{"model":"local","messages":[{"role":"user","content":"test"}]}""";
Policy.Chat(body);
Denies(() => Policy.Chat("""{"model":"x","messages":[]}"""), "Missing messages");
Denies(() => Policy.Chat("not an object"), "Malformed request");
Denies(() => Policy.CheckedResponse("""{"echo":"synthetic-only"}""","synthetic-only"), "Returned reviewer credential");
Denies(() => Policy.CheckedResponse("""{"echo":"synthetic\u002donly"}""","synthetic-only"), "JSON-escaped credential");
Check(Policy.CheckedResponse(body, "synthetic-only")==body,"Safe response");
Check(Policy.CheckedResponse(body, "")==body,"No credential");
Check(Policy.Range(null, 100) == (0,100), "Full response");
Check(Policy.Range("bytes=2-",100) == (2,98), "Open range");
Check(Policy.Range("bytes=10-19",100) == (10,10), "Partial range");
Check(Policy.Range("bytes=-12",100) == (88,12), "Suffix range");
Check(Policy.Range("bytes=0-100",100) == (0,100), "Capped range");
Check(Policy.Range("bytes=100-",100) == null, "Unsatisfiable range");
Check(Policy.Range("bytes=9-2",100) == null, "Reversed range");
Check(Policy.Range("bytes=0-2,4-9",100) == null, "Multiple ranges");
var folder=Directory.CreateTempSubdirectory("oirp-checks-");
try
{
    var store = new LocalFiles(folder.FullName);
    Check(store.Read(false) == "", "No initial data");
    store.Write(false, body);
    store.Write(true, """{"version":1}""");
    Check(store.Read(false)==body && store.Read(true)!=body, "Separate paper and state");
    Denies(() => store.Write(false, "{"), "Malformed save");
    Check(store.Read(false)==body, "Prior data preserved on validation failure");
    store.Write(true, "");
    Check(store.Read(true)=="", "Paper removed");
    var transcriptPath = Path.Combine(AppContext.BaseDirectory,"listening.json");
    var tracks = JsonSerializer.Deserialize<Line[][]>(File.ReadAllBytes(transcriptPath))!;
    Check(tracks.Length == 4, "Four listening tracks");
    foreach (var track in tracks)
    {
        var frames = AudioMath.SpeechFrames(track);
        Check(300 * 16000 <= frames && frames <= 380 * 16000, "Previews, checks and pauses");
    }
    var data = Enumerable.Range(0,16000).Select(i=>(short)(8000*Math.Sin(i*0.1))).ToArray();
    Line[] script = [new("a","First",.15),new("b","Second",.35)];
    var wav=AudioMath.Mix(script, [data, data], 2.5);
    Check(wav.Length==44+80000 && Encoding.ASCII.GetString(wav,0,4)=="RIFF","Timed output");
    Check(BitConverter.ToInt32(wav,24)==16000 && BitConverter.ToInt32(wav,40)==80000,"Mono 16 kHz");
    Check(wav.AsSpan(44+32000,4800).IndexOfAnyExcept((byte)0)==-1,"Pause preserved");
    Check(AudioMath.Rms(wav.AsSpan(44,3200)) is >0.1 and <0.3, "Input meter");
    Check(AudioMath.Wav(new byte[16000]).Length==16044, "Microphone container");
    Check(AudioMath.Mix(script,[data,data],2.4).Length == 44 + 76800, "Resampling long source");
    Check(AudioMath.Mix(script,[data,data],2.6).Length == 44 + 83200, "Resampling short source");
}
finally { folder.Delete(true); }
Console.WriteLine($"{passed} OIRP desktop policy, storage and audio checks passed.");

int prior=passed;
foreach (var (dpi,width,height) in new[] {
    (96,1440,940), (120,1800,1175), (144,2160,1410), (168,2520,1645), (192,2880,1880) })
{
    var desktop = new Rectangle(-3840,48,3840,2112);
    var large = WindowLayout.Initial(desktop,dpi);
    Check(large.Bounds.Size==new Size(width,height), $"Scaled window at {dpi} DPI");
    Check(large.MinimumSize==new Size(920,610), $"Unchanged manual limits at {dpi} DPI");
    foreach (var work in new[] { desktop, new Rectangle(75,-720,1024,720), new Rectangle(0,0,800,600) })
    {
        var (bounds,minimum) = WindowLayout.Initial(work,dpi);
        Check(work.Contains(bounds) && bounds.Width<work.Width && bounds.Height<work.Height,
            "Stay within taskbar-adjusted monitor bounds");
        Check(Math.Abs((bounds.Left-work.Left)-(work.Right-bounds.Right))<=1 &&
            Math.Abs((bounds.Top-work.Top)-(work.Bottom-bounds.Bottom))<=1, "Centre on initial monitor");
        Check(minimum.Width<=bounds.Width && minimum.Height<=bounds.Height, "Minimum cannot enlarge the window");
    }
}
Check(WindowLayout.Initial(new Rectangle(0,0,1024,720),96).Bounds==new Rectangle(18,24,988,672),
    "100 percent desktop remains unchanged");
Check(WindowLayout.Initial(new Rectangle(0,0,2560,1516),168).Bounds==new Rectangle(20,24,2520,1468),
    "175 percent laptop uses available height beyond 940 physical pixels");
Check(WindowLayout.Initial(new Rectangle(0,0,1920,1032),0).Bounds.Size==new Size(1440,940),
    "Fallback for an unavailable monitor DPI");
Console.WriteLine($"{passed-prior} OIRP initial window layout checks passed.");
