using System.Net.Http.Headers;
using System.Security.Cryptography;
using System.Text;
using System.Text.Json;

namespace OIRP;

// Each key is encrypted for this Windows user and bound to both its slot and
// the exact configured endpoint. The renderer only receives a presence flag.
internal sealed class Provider
{
    private readonly string path, endpoint;
    private readonly byte[] binding;
    internal Provider(string folder, string slot, string endpoint)
    {
        this.endpoint = endpoint;
        path=Path.Combine(folder,Policy.Slot(slot)+".dpapi");
        binding=Encoding.UTF8.GetBytes("OIRP\n"+slot+"\n"+endpoint);
    }
    internal void Set(string key)
    {
        if (key=="") { File.Delete(path); return; }
        Policy.Endpoint(endpoint);
        byte[] source=Encoding.UTF8.GetBytes(Policy.Key(key));
        try { LocalFiles.Replace(path,ProtectedData.Protect(source,binding,DataProtectionScope.CurrentUser)); }
        finally { CryptographicOperations.ZeroMemory(source); }
    }
    private byte[]? Read()
    {
        var info=new FileInfo(path);
        if (!info.Exists || info.LinkTarget!=null || info.Length>32768) return null;
        try { return ProtectedData.Unprotect(File.ReadAllBytes(path),binding,DataProtectionScope.CurrentUser); }
        catch (CryptographicException) { return null; }
    }
    internal bool Has()
    {
        byte[]? bytes=Read();
        if (bytes==null) return false;
        CryptographicOperations.ZeroMemory(bytes);
        return true;
    }
    internal async Task<string> Send(string body, bool stored, string key, CancellationToken stop)
    {
        Uri target=Policy.Endpoint(endpoint);
        Policy.Chat(body);
        if (stored)
        {
            var bytes=Read() ?? throw new LocalError("No saved key for this endpoint.");
            try { key=Encoding.UTF8.GetString(bytes); }
            finally { CryptographicOperations.ZeroMemory(bytes); }
        }
        Policy.Key(key);
        // Never follow a redirect with a bearer token or exam content. No cookie
        // jar, integrated credentials or background retries.
        using var client=new HttpClient(new HttpClientHandler {
            AllowAutoRedirect=false, UseCookies=false, UseDefaultCredentials=false, UseProxy=!target.IsLoopback
        }) { Timeout=TimeSpan.FromMinutes(5), MaxResponseContentBufferSize=Policy.MaxReply };
        using var request=new HttpRequestMessage(HttpMethod.Post,target);
        request.Content=new StringContent(body,Encoding.UTF8,"application/json");
        request.Headers.Accept.Add(new MediaTypeWithQualityHeaderValue("application/json"));
        if (key.Length!=0) request.Headers.Authorization=new AuthenticationHeaderValue("Bearer",key);
        using var response=await client.SendAsync(request,stop);
        if (!response.IsSuccessStatusCode)
            throw new LocalError($"Reviewer returned HTTP {(int)response.StatusCode}. Check the final endpoint and model.");
        string reply=new UTF8Encoding(false,true).GetString(await response.Content.ReadAsByteArrayAsync(stop));
        return Policy.CheckedResponse(reply,key);
    }
}
