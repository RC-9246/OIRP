namespace OIRP;

// Only these fixed labels may leave the isolated smoke profile. In particular
// a renderer value that merely looks like a short identifier is not trusted.
internal enum SmokeStep
{
    PreviewSetup, KeyBinding, KeyRemoval, HomeReady, ScriptStart, ScriptPoll,
    PreviewCapture, PreviewSave, Layout, ScriptFailed, ScriptTimeout
}

internal sealed class SmokeDiagnostics
{
    internal SmokeStep Step { get; set; }=SmokeStep.PreviewSetup;
    private static readonly string[] Stages=[
        "startup","legacy","library","strictgate","cleanup","audio","practice","practice-save",
        "instructions","track1","track2","track3","track4","map","review","reading","motion",
        "focus","alignment","options","writing","submission","result"
    ];

    internal string Failure(string? stageJson,string? contextJson)
    {
        var stage=Stages.FirstOrDefault(s=>stageJson=="\""+s+"\"") ?? "unknown";
        var context=contextJson switch
        {
            "[true,true]"=>"hidden focused", "[true,false]"=>"hidden unfocused",
            "[false,true]"=>"visible focused", "[false,false]"=>"visible unfocused",
            _=>"unknown"
        };
        return $"OIRP stage failed {Step} {stage} {context}";
    }
}
