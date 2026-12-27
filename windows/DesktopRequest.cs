using System.Buffers;
using System.Text;
using System.Text.Json;

namespace OIRP;

// Keep the old JSON wire format for existing calls. Document uploads use
// @<short JSON header>\n<raw text> so quoting a large JSON paper a second
// time cannot exhaust the request limit. The header fits in the first chunk.
internal sealed class DesktopRequest
{
    private readonly StringBuilder body=new();
    private ArrayBufferWriter<byte>? document;
    private string? header;
    private int remaining;
    private static readonly UTF8Encoding Utf8=new(false,true);

    internal void Append(ReadOnlySpan<char> chunk)
    {
        if (header==null && body.Length==0 && chunk.StartsWith("@"))
        {
            int end=chunk.IndexOf('\n');
            if (end is <2 or >4096) throw new LocalError("Invalid document header.");
            header=chunk[1..end].ToString();
            using var input=JsonDocument.Parse(header);
            var root=input.RootElement;
            remaining=root.GetProperty("op").GetString() switch
            {
                "saveLibrary" => Policy.LibraryLimit(root.GetProperty("id").GetString() ?? ""),
                "exportPaper" => Policy.MaxFile,
                _ => throw new LocalError("Unsupported document operation.")
            };
            document=new();
            chunk=chunk[(end+1)..];
        }
        if (document!=null)
        {
            if (chunk.IsEmpty) return;
            if (chunk.Contains('\0')) throw new LocalError("Invalid document text.");
            int count;
            try { count=Utf8.GetByteCount(chunk); }
            catch (EncoderFallbackException) { throw new LocalError("Invalid document text."); }
            if (count>remaining) throw new LocalError("Document exceeds the size limit.");
            remaining-=count;
            // Encode once, without retaining a second 160 MiB UTF-16 message.
            document.Advance(Utf8.GetBytes(chunk,document.GetSpan(count)));
            return;
        }
        if (chunk.Length>Policy.MaxFile+1024*1024-body.Length)
            throw new LocalError("Local message too large.");
        body.Append(chunk);
    }

    internal JsonDocument Input()=>JsonDocument.Parse(header ?? body.ToString());
    internal ReadOnlyMemory<byte>? Document=>document?.WrittenMemory;
}
