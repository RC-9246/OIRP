using System.Text;
using System.Text.Json;
using System.Text.RegularExpressions;

namespace OIRP;

internal sealed class LocalError(string message) : Exception(message);

internal static class Policy
{
    internal const int MaxFile = 160 * 1024 * 1024;
    internal const int MaxIndex = 4 * 1024 * 1024;
    internal const int MaxReply = 8 * 1024 * 1024;
    internal const int MaxRequest = 96 * 1024 * 1024;
    internal static void EnforceMode(string operation, bool strict)
    {
        if (strict && operation is "ai" or "keySet" or "keyHas" or "savePaper" or "export"
            or "loadLibrary" or "saveLibrary" or "exportPaper")
            throw new LocalError("Unavailable during a timed test.");
    }
    internal static int LibraryLimit(string id)
    {
        if (id=="index") return MaxIndex;
        if (id.Length==34 && Regex.IsMatch(id,@"\Ap-[0-9a-f]{32}\z",RegexOptions.CultureInvariant)) return MaxFile;
        throw new LocalError("Invalid library identifier.");
    }
    internal static string Slot(string slot) => slot is "primary" or "secondary" ? slot :
        throw new LocalError("Choose a valid reviewer.");
    internal static string Key(string value) =>
        value.Length <= 8192 && value.All(c => c is >= '!' and <= '~') ? value :
        throw new LocalError("Invalid key characters.");
    internal static Uri Endpoint(string value)
    {
        if (value.Length > 4096 || value.Any(c => c < '!' || c > '~' || c is '\\' or '@' or '?' or '#') ||
            !Uri.TryCreate(value,UriKind.Absolute,out var uri) || string.IsNullOrEmpty(uri.Host)
            || uri.UserInfo != "" || uri.Port is <1 or >65535)
            throw new LocalError("Enter a full HTTPS or loopback URL without credentials, queries or fragments.");
        bool local = Regex.IsMatch(value, @"^http://(?:127\.0\.0\.1|localhost|\[::1\])(?::[0-9]+)?(?:/|$)",
            RegexOptions.IgnoreCase | RegexOptions.CultureInvariant);
        if (uri.Scheme != Uri.UriSchemeHttps && !local) throw new LocalError("HTTP is only available on loopback.");
        return uri;
    }
    internal static string ExportName(string name)
    {
        if (name.Length is <1 or >160 || name[0]=='.' || name.Any(c => c<32 || @"/\:*?""<>|".Contains(c))
            || !new[] {".json",".wav",".txt",".csv"}.Contains(Path.GetExtension(name), StringComparer.OrdinalIgnoreCase)
            || Regex.IsMatch(name, @"^(?:NUL|PRN|AUX|CON|LPT\d|COM\d)\s*\.",RegexOptions.IgnoreCase | RegexOptions.CultureInvariant))
            throw new LocalError("Choose a simple export file name.");
        return name;
    }
    internal static string PaperExportName(string name)
    {
        var ext=Path.GetExtension(ExportName(name));
        if (!(ext.Equals(".json",StringComparison.OrdinalIgnoreCase) || ext.Equals(".txt",StringComparison.OrdinalIgnoreCase))
            || name.Any(c=>c is >= '\u202a' and <= '\u202e' or >= '\u2066' and <= '\u2069'))
            throw new LocalError("Choose a simple .json or .txt file name.");
        return name;
    }
    internal static void Chat(string body)
    {
        if (Encoding.UTF8.GetByteCount(body) > MaxRequest) throw new LocalError("Maximum request size is 96 MiB.");
        try
        {
            using var doc=JsonDocument.Parse(body);
            var root=doc.RootElement;
            if (root.ValueKind == JsonValueKind.Object && root.TryGetProperty("model",out var name)
                && name.ValueKind==JsonValueKind.String && !string.IsNullOrWhiteSpace(name.GetString())
                && root.TryGetProperty("messages",out var messages) && messages.ValueKind==JsonValueKind.Array
                && messages.GetArrayLength()>0) return;
        }
        catch (JsonException) { }
        throw new LocalError("Expected a chat request with a model and messages.");
    }

    internal static string CheckedResponse(string response, string key)
    {
        if (key.Length<8) return response;
        const string warning="Review withheld because the provider echoed a credential.";
        if (response.Contains(key,StringComparison.Ordinal)) throw new LocalError(warning);
        try
        {
            var reader=new Utf8JsonReader(Encoding.UTF8.GetBytes(response));
            while (reader.Read())
            {
                if (reader.TokenType is JsonTokenType.String or JsonTokenType.PropertyName &&
                    reader.GetString()!.Contains(key,StringComparison.Ordinal))
                    throw new LocalError(warning);
            }
        }
        catch (JsonException) { throw new LocalError("The provider response was not valid JSON."); }
        return response;
    }

    // Support Chromium's single byte-range probes when reading bundled PCM audio.
    internal static (int offset, int count)? Range(string? header, int length)
    {
        if (header == null) return (0,length);
        var parts=Regex.Match(header,@"^bytes=(\d*)-(\d*)$",RegexOptions.CultureInvariant);
        if (!parts.Success || length<=0) return null;
        string begin=parts.Groups[1].Value, end=parts.Groups[2].Value;
        if (begin.Length==0)
        {
            if (!int.TryParse(end,out int suffix) || suffix==0) return null;
            int count=Math.Min(suffix,length);
            return (length-count,count);
        }
        if (!int.TryParse(begin,out int start) || start>=length) return null;
        long last=length-1;
        if (end.Length>0 && (!long.TryParse(end,out last) || last<start)) return null;
        return (start,(int)Math.Min(length-1,last)-start+1);
    }
}
