using System.Text;
using System.Text.Json;

namespace OIRP;

internal sealed class LocalFiles(string root)
{
    private string Name(bool paper) => Path.Combine(root, paper ? "paper.json" : "session.json");
    internal string Read(bool paper)
    {
        var file=new FileInfo(Name(paper));
        if (!file.Exists) return "";
        if (file.Length>Policy.MaxFile || file.LinkTarget!=null)
            throw new LocalError("The local document cannot be read.");
        return File.ReadAllText(file.FullName,Encoding.UTF8);
    }
    internal void Write(bool paper,string data)
    {
        var path=Name(paper);
        if (data.Length==0) { File.Delete(path); return; }
        if (Encoding.UTF8.GetByteCount(data)>Policy.MaxFile) throw new LocalError("Maximum local file size is 160 MiB.");
        try { using var doc=JsonDocument.Parse(data); }
        catch (JsonException) { throw new LocalError("Invalid local file."); }
        Replace(path,Encoding.UTF8.GetBytes(data));
    }
    internal static void Replace(string path,byte[] bytes)
    {
        var temp=path+"."+Guid.NewGuid().ToString("N")+".tmp";
        try
        {
            File.WriteAllBytes(temp,bytes);
            File.Move(temp,path,true);
        }
        finally { File.Delete(temp); }
    }
}
