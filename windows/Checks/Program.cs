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
    // Fixed tracks have a canonical 44-byte header and speech throughout
    // the seven and a half minutes. Keep these fixtures local and synthetic.
    var demo=AudioMath.Wav(new byte[AudioMath.TrackSize-44]);
    Check(!AudioMath.IsListeningTrack(demo),"A correctly sized silent WAV is unusable");
    demo[45]=42;
    Check(!AudioMath.IsListeningTrack(demo),"A single click is not speech");
    demo.AsSpan(44).Fill(32);
    Check(!AudioMath.IsListeningTrack(demo),"Reject a flat DC signal");
    demo.AsSpan(44).Clear();
    var burst=Enumerable.Range(0,1600).Select(i=>(short)(i%2==0?8000:-8000)).ToArray();
    for(int offset=44;offset<demo.Length;offset+=150*32000)
        Buffer.BlockCopy(burst,0,demo,offset,3200);
    Check(!AudioMath.IsListeningTrack(demo),"A 100 ms burst in each third does not make a usable track");
    for(int offset=44;offset<demo.Length;offset+=32000)
        Buffer.BlockCopy(data,0,demo,offset,32000);
    Check(AudioMath.IsListeningTrack(demo),"A fixed non-silent 450 second track");
    Check(!AudioMath.IsListeningTrack(wav),"Short practice audio is not a fixed track");
    foreach(int offset in new[]{0,4,8,12,16,20,22,24,28,32,34,36,40})
    {
        demo[offset]^=1;
        Check(!AudioMath.IsListeningTrack(demo),"Reject a damaged fixed WAV field at "+offset);
        demo[offset]^=1;
    }

    var cache=Path.Combine(folder.FullName,"cache");
    var repairs=new List<int>();
    byte[] Generate(int index)
    {
        repairs.Add(index);
        var result=demo.ToArray();
        result[44]=(byte)index;
        return result;
    }
    ListeningCache.Load(cache,Generate,CancellationToken.None);
    Check(repairs.SequenceEqual(new[]{0,1,2,3}),"Build all four tracks when missing");
    repairs.Clear();
    var second=Path.Combine(cache,"part2.wav");
    using(var damage=File.OpenWrite(second))damage.WriteByte(0);
    var rebuilt=ListeningCache.Load(cache,Generate,CancellationToken.None);
    Check(repairs.SequenceEqual(new[]{1}) && rebuilt.All(track=>AudioMath.IsListeningTrack(track)),
        "Rebuild only the damaged track and serve the checked bytes");
    repairs.Clear();
    using(var damage=File.OpenWrite(second))
    {
        damage.Position=44;
        damage.Write(new byte[AudioMath.TrackSize-44]);
    }
    Denies(()=>ListeningCache.Load(cache,_=>throw new LocalError("No voice"),CancellationToken.None),
        "An unusable cache without a voice must reach the recoverable startup path");
    Denies(()=>ListeningCache.Load(cache,_=>wav,CancellationToken.None),"Do not cache failed generation");
    Check(new FileInfo(second).Length==AudioMath.TrackSize,"A failed replacement leaves the old file intact");
    ListeningCache.Load(cache,Generate,CancellationToken.None);
    Check(repairs.SequenceEqual(new[]{1}),"Only the silent part needs a voice");
    repairs.Clear();
    ListeningCache.Load(cache,Generate,CancellationToken.None);
    Check(repairs.Count==0,"Do not require a voice for a good cache");
    var fourth=Path.Combine(cache,"part4.wav");
    File.Copy(second,fourth,true);
    Denies(()=>ListeningCache.Load(cache,_=>demo,CancellationToken.None),"Do not serve duplicate regenerated audio");
    var distinct=ListeningCache.Load(cache,Generate,CancellationToken.None);
    Check(repairs.SequenceEqual(new[]{1,3}) && distinct.Select(b=>b[44]).SequenceEqual(new byte[]{0,1,2,3}),
        "Rebuild both ambiguous copies, retaining the other two cached tracks");
    repairs.Clear();
    if(!OperatingSystem.IsWindows())
    {
        File.Delete(second);
        File.CreateSymbolicLink(second,Path.Combine(cache,"part1.wav"));
        Denies(()=>ListeningCache.Load(cache,Generate,CancellationToken.None),"Do not follow linked tracks");
        Check(repairs.Count==0 && new FileInfo(second).LinkTarget!=null,"Do not replace linked tracks");
        var linked=Path.Combine(folder.FullName,"alias");
        Directory.CreateSymbolicLink(linked,cache);
        Denies(()=>ListeningCache.Load(linked,Generate,CancellationToken.None),"Do not follow linked cache folders");
        Directory.Delete(linked);
    }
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

prior=passed;
foreach (var op in new[] { "loadLibrary", "saveLibrary", "exportPaper" })
{
    Policy.EnforceMode(op, false);
    Denies(() => Policy.EnforceMode(op, true), "Library action during strict mode");
}
const string item="p-00112233445566778899aabbccddeeff";
const string other="p-ffeeddccbbaa99887766554433221100";
Check(Policy.LibraryLimit(item)==160*1024*1024 && Policy.LibraryLimit("index")==4*1024*1024, "Document limits");
foreach (var id in new[] { "", "Index", "paper", "index.json", "../index", @"..\index", "index:other",
         item[..^1], item+"0", item+"\n", item.ToUpperInvariant(), "p-"+new string('g',32), item+".json" })
    Denies(() => Policy.LibraryLimit(id),"Library accepts only exact, opaque IDs");
foreach (var name in new[] { "Draft.json", "试卷 2.txt", "AI-Notes.TXT" })
    Check(Policy.PaperExportName(name)==name,"Text export name");
foreach (var name in new[] { "Answer.wav", "data.csv", "test.txt.exe", "NUL.txt", "../paper.json", "notes\u202E.txt" })
    Denies(() => Policy.PaperExportName(name),"Export allows simple text and JSON names only");
var sandbox=Directory.CreateTempSubdirectory("oirp-library-");
try
{
    var store=new LocalFiles(sandbox.FullName);
    const string original="""{"title":"Letters 📕 中文","text":"Sample \"quoted\" words."}""";
    store.Write(true,original);
    store.Write(false,body);
    Check(store.ReadLibrary("index")=="" && store.ReadLibrary(item)=="","Empty library");
    store.WriteLibrary(item,"");
    Check(!Directory.Exists(Path.Combine(sandbox.FullName,"Library")),"No files created while reading or removing a missing record");
    store.WriteLibrary(item,original);
    store.WriteLibrary(other,body);
    store.WriteLibrary("index","[]");
    var reopened=new LocalFiles(sandbox.FullName);
    Check(reopened.ReadLibrary(item)==original && reopened.ReadLibrary(other)==body &&
        reopened.ReadLibrary("index")=="[]","Round-trip preserves Unicode, index and separate papers");
    Denies(()=>store.WriteLibrary(item,"{"),"Reject malformed JSON");
    Denies(()=>store.WriteLibrary(item,"{}{}"),"Reject extra JSON");
    Denies(()=>store.WriteLibrary(item,"\uD800"),"Reject malformed UTF-16");
    Denies(()=>store.WriteLibrary(item,new byte[]{0x22,0xff,0x22}),"Reject non-UTF-8 bytes");
    Denies(()=>store.WriteLibrary("../paper",""),"No legacy file deletion through library");
    Denies(()=>store.ReadLibrary("../session"),"No session access through library");
    Check(store.ReadLibrary(item)==original && store.Read(true)==original && store.Read(false)==body,
         "Failed edit or invalid ID preserves library and legacy records");
    var library=Path.Combine(sandbox.FullName,"Library");
    string exact="\""+new string('界',(4*1024*1024-2)/3)+"\"";
    exact=exact.PadRight(exact.Length+4*1024*1024-Encoding.UTF8.GetByteCount(exact));
    store.WriteLibrary("index",exact);
    Denies(()=>store.WriteLibrary("index",exact+" "),"UTF-8 byte limit");
    Check(store.ReadLibrary("index")==exact,"Index boundary and preservation");
    File.AppendAllText(Path.Combine(library,"index.json")," ");
    Denies(()=>store.ReadLibrary("index"),"Bounded index read");
    store.WriteLibrary("index","{}");
    var target=Path.Combine(library,item+".json");
    File.WriteAllBytes(target,[0x22,0xff,0x22]);
    Denies(()=>store.ReadLibrary(item),"Invalid UTF-8");
    File.WriteAllText(target,"[");
    Denies(()=>store.ReadLibrary(item),"Invalid on-disk JSON");
    store.WriteLibrary(item,"{}");
    Check(store.ReadLibrary(item)=="{}" && Directory.GetFiles(library,"*.tmp").Length==0,"Atomic replacement");
    store.WriteLibrary(item,"");
    Check(store.ReadLibrary(item)=="" && store.ReadLibrary(other)==body && store.ReadLibrary("index")=="{}","Delete only the requested item");
    if (!OperatingSystem.IsWindows())
    {
        File.CreateSymbolicLink(target,Path.Combine(sandbox.FullName,"paper.json"));
        Denies(()=>store.ReadLibrary(item),"Refuse linked record");
        Denies(()=>store.WriteLibrary(item,"{}"),"Refuse replacing linked record");
        File.Delete(target);
        Directory.Move(library,library+"-saved");
        Directory.CreateSymbolicLink(library,library+"-saved");
        Denies(()=>store.ReadLibrary(other),"Refuse linked folder");
        Denies(()=>store.WriteLibrary(other,""),"Refuse deleting through linked folder");
        Directory.Delete(library);
        Directory.Move(library+"-saved",library);
        Check(store.ReadLibrary(other)==body,"Refused operations kept data intact");
    }
    var request=new DesktopRequest();
    request.Append("@{\"op\":\"saveLibrary\",\"id\":\"index\"}\n");
    Check(request.Document is { IsEmpty:true },"Empty upload deletes a named record");
    request.Append(exact);
    using var input=request.Input();
    Check(input.RootElement.GetProperty("id").GetString()=="index" && request.Document is { } received &&
        Encoding.UTF8.GetString(received.Span)==exact,"Unescaped library transport");
    Denies(()=>request.Append(" "),"Bounded transfer");
    Denies(()=>new DesktopRequest().Append("@{\"op\":\"save\"}\n{}"),"Limit raw transport to document operations");
    Denies(()=>new DesktopRequest().Append("@{\"op\":\"saveLibrary\",\"id\":\"../paper\"}\n{}"),"Reject invalid raw ID");
    Denies(()=>new DesktopRequest().Append("@{\"op\":\"exportPaper\"}\nA\0B"),"Text only");
    var download=new DesktopRequest();
    download.Append("@{\"op\":\"exportPaper\",\"name\":\"paper.txt\"}\nExam\n");
    download.Append("中文📕");
    Check(download.Document is { } exported && exported.Span.SequenceEqual("Exam\n中文📕"u8),"Text export uses UTF-8 without BOM");
    var destination=Path.Combine(sandbox.FullName,"paper.txt");
    LocalFiles.Replace(destination,download.Document!.Value.Span);
    Check(File.ReadAllBytes(destination).AsSpan().SequenceEqual("Exam\n中文📕"u8),"Export saved exactly as received");
    var old=new DesktopRequest();
    old.Append("{\"op\":\"savePaper\",");
    old.Append("\"data\":\"{}\"}");
    using var legacy=old.Input();
    Check(legacy.RootElement.GetProperty("data").GetString()=="{}" && old.Document==null,"Legacy message transport");
    if (args.Contains("--large-documents"))
    {
        // Keep this opt-in to avoid high memory and disk usage on small runners.
        var large=new DesktopRequest();
        large.Append("@{\"op\":\"saveLibrary\",\"id\":\""+item+"\"}\n\"");
        string chunk=new('\\',256*1024);
        for(int offset=0;offset<Policy.MaxFile-2;offset+=chunk.Length)
            large.Append(chunk.AsSpan(0,Math.Min(chunk.Length,Policy.MaxFile-2-offset)));
        large.Append("\"");
        Denies(()=>large.Append(" "),"Reject item one byte above 160 MiB");
        store.WriteLibrary(item,large.Document!.Value);
        Check(new FileInfo(target).Length==Policy.MaxFile,"Exactly 160 MiB on disk");
        var text=store.ReadLibrary(item);
        Check(text.Length==Policy.MaxFile && text[0]=='"' && text[^1]=='"' &&
            text.AsSpan(1,text.Length-2).IndexOfAnyExcept('\\')<0,"Full item round-trip");
        File.AppendAllText(target," ");
        Denies(()=>store.ReadLibrary(item),"Reject oversized on-disk item");
        store.WriteLibrary(item,"");
    }
}
finally { sandbox.Delete(true); }
Console.WriteLine($"{passed-prior} OIRP library and document bridge checks passed.");

prior=passed;
var diagnostic=new SmokeDiagnostics { Step=SmokeStep.ScriptFailed };
Check(diagnostic.Failure("\"alignment\"","[true,false]")=="OIRP stage failed ScriptFailed alignment hidden unfocused",
    "Fixed smoke focus and visibility labels");
diagnostic.Step=SmokeStep.ScriptTimeout;
Check(diagnostic.Failure("\"track2\"","[false,true]")=="OIRP stage failed ScriptTimeout track2 visible focused",
    "Smoke timeout and playback stage");
diagnostic.Step=SmokeStep.KeyBinding;
foreach (var value in new string?[]{null,"\"synthetic123\"","\"focus\"\n","[true,false]\n","\"C:\\demo\\file\"","not a stage"})
    Check(diagnostic.Failure(value,value)=="OIRP stage failed KeyBinding unknown unknown",
        "Never print untrusted renderer data or exception details");
Console.WriteLine($"{passed-prior} OIRP smoke diagnostic checks passed.");
