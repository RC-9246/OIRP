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

    private static readonly UTF8Encoding Utf8=new(false,true);
    private static bool Exists(string path,bool directory)
    {
        try
        {
            var attrs=File.GetAttributes(path);
            if (attrs.HasFlag(FileAttributes.ReparsePoint) || attrs.HasFlag(FileAttributes.Directory)!=directory)
                throw new LocalError("This library location is unavailable.");
            return true;
        }
        catch (FileNotFoundException) { return false; }
        catch (DirectoryNotFoundException) { return false; }
    }
    private static void Validate(ReadOnlySpan<byte> bytes)
    {
        try
        {
            var reader=new Utf8JsonReader(bytes);
            while (reader.Read()) { }
        }
        catch (JsonException) { throw new LocalError("Invalid library document."); }
    }
    internal static byte[] Encode(string text,int limit)
    {
        try
        {
            if (Utf8.GetByteCount(text)>limit) throw new LocalError("Document exceeds the size limit.");
            return Utf8.GetBytes(text);
        }
        catch (EncoderFallbackException) { throw new LocalError("Invalid document text."); }
    }
    internal string ReadLibrary(string id)
    {
        int limit=Policy.LibraryLimit(id);
        var folder=Path.Combine(root,"Library");
        var path=Path.Combine(folder,id+".json");
        if (!Exists(folder,true) || !Exists(path,false)) return "";
        using var input=File.OpenRead(path);
        long length=input.Length;
        if (length>limit) throw new LocalError("Library document exceeds the size limit.");
        var bytes=new byte[(int)length];
        input.ReadExactly(bytes);
        Validate(bytes);
        try { return Utf8.GetString(bytes); }
        catch (DecoderFallbackException) { throw new LocalError("Invalid document text."); }
    }
    internal void WriteLibrary(string id,string data) => WriteLibrary(id,Encode(data,Policy.LibraryLimit(id)));
    internal void WriteLibrary(string id,ReadOnlyMemory<byte> bytes)
    {
        int limit=Policy.LibraryLimit(id);
        if (bytes.Length>limit) throw new LocalError("Document exceeds the size limit.");
        var folder=Path.Combine(root,"Library");
        var path=Path.Combine(folder,id+".json");
        if (bytes.IsEmpty)
        {
            if (Exists(folder,true) && Exists(path,false)) File.Delete(path);
            return;
        }
        try { Utf8.GetCharCount(bytes.Span); }
        catch (DecoderFallbackException) { throw new LocalError("Invalid document text."); }
        Validate(bytes.Span);
        if (!Exists(folder,true)) Directory.CreateDirectory(folder);
        if (!Exists(folder,true)) throw new LocalError("Cannot open the library folder.");
        Exists(path,false);
        Replace(path,bytes.Span);
    }
    internal static void Replace(string path,ReadOnlySpan<byte> bytes)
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
