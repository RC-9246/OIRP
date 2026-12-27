using System.Runtime.InteropServices;

namespace OIRP;

// No microphone files on disk. A waveIn event wakes a dedicated consumer for
// each block, so a busy WebView cannot stall recording or extend the interview.
internal sealed class Microphone : IDisposable
{
    [StructLayout(LayoutKind.Sequential,Pack=2)]
    private struct Format
    {
        internal ushort format,channels;
        internal uint rate,bytesPerSecond;
        internal ushort align,bits,extra;
    }

    [StructLayout(LayoutKind.Sequential)]
    private struct Header
    {
        internal nint data;
        internal uint length,recorded;
        internal nuint user;
        internal uint flags,loops;
        internal nint next;
        internal nuint reserved;
    }
    private const int Block=3200;
    private static readonly uint HeaderSize=(uint)Marshal.SizeOf<Header>();
    private readonly List<(nint header,nint data)> buffers=[];
    private readonly AutoResetEvent ready=new(false);
    private readonly MemoryStream raw=new();
    private readonly byte[] block=new byte[Block];
    private nint device;
    private Task? loop;
    private int first;
    private float meter;

    [DllImport("winmm.dll")] private static extern uint waveInOpen(out nint handle,uint id,ref Format format,nint callback,nuint instance,uint flags);
    [DllImport("winmm.dll")] private static extern uint waveInPrepareHeader(nint handle,nint header,uint length);
    [DllImport("winmm.dll")] private static extern uint waveInUnprepareHeader(nint handle,nint header,uint length);
    [DllImport("winmm.dll")] private static extern uint waveInAddBuffer(nint handle,nint header,uint length);
    [DllImport("winmm.dll")] private static extern uint waveInStart(nint handle);
    [DllImport("winmm.dll")] private static extern uint waveInReset(nint handle);
    [DllImport("winmm.dll")] private static extern uint waveInClose(nint handle);

    internal float Level => Volatile.Read(ref meter);
    private static void Verify(uint result)
    {
        if (result!=0) throw new LocalError("Check the default microphone and Windows Privacy & security → Microphone → Let desktop apps access your microphone.");
    }

    internal void Start()
    {
        if (device!=0) throw new LocalError("Recording is already in progress.");
        var format=new Format { format=1,channels=1,rate=16000,bytesPerSecond=32000,align=2,bits=16 };
        Verify(waveInOpen(out var handle,uint.MaxValue,ref format,ready.SafeWaitHandle.DangerousGetHandle(),0,0x00050000));
        device=handle;
        try
        {
            for (int i=0;i<12;i++)
            {
                var header=Marshal.AllocHGlobal((int)HeaderSize);
                var data=Marshal.AllocHGlobal(Block);
                buffers.Add((header,data));
                Marshal.StructureToPtr(new Header { data=data,length=Block }, header,false);
                Verify(waveInPrepareHeader(device,header,HeaderSize));
                Verify(waveInAddBuffer(device,header,HeaderSize));
            }
            Verify(waveInStart(device));
            loop=Task.Run(Pump);
        }
        catch { Discard(); throw; }
    }

    private readonly ManualResetEvent stopping=new(false);
    private void Pump()
    {
        WaitHandle[] handles=[stopping,ready];
        while (WaitHandle.WaitAny(handles)==1)
        {
            Drain(true);
            if (raw.Length>1800L*32000) throw new LocalError("The recording limit was reached.");
        }
    }
    private void Drain(bool requeue)
    {
        for (int i=0;i<buffers.Count;i++)
        {
            var (pointer,data)=buffers[first];
            var header=Marshal.PtrToStructure<Header>(pointer);
            if ((header.flags & 1)==0) break; // WHDR_DONE
            int count=(int)Math.Min(header.recorded,Block);
            if (count>0)
            {
                Marshal.Copy(data,block,0,count);
                raw.Write(block,0,count);
                Volatile.Write(ref meter,(float)AudioMath.Rms(block.AsSpan(0,count)));
            }
            first=(first+1)%buffers.Count;
            if (requeue) Verify(waveInAddBuffer(device,pointer,HeaderSize));
        }
    }
    private void Release(bool keep)
    {
        if (device==0) return;
        stopping.Set();
        try
        {
            loop?.GetAwaiter().GetResult();
            Verify(waveInReset(device));
            if (keep) Drain(false);
        }
        finally
        {
            waveInReset(device);
            foreach (var (header,data) in buffers)
            {
                // Retain driver-owned memory if a faulty driver still reports
                // outstanding handles. The OS reclaims it on process exit.
                if (waveInUnprepareHeader(device,header,HeaderSize)==33) continue;
                Marshal.FreeHGlobal(header);
                Marshal.FreeHGlobal(data);
            }
            buffers.Clear();
            waveInClose(device);
            device=0;
            loop=null;
            Volatile.Write(ref meter,0);
        }
    }
    internal string Finish()
    {
        Release(true);
        if (raw.Length<=0) throw new LocalError("No audio captured. Check your microphone.");
        return Convert.ToBase64String(AudioMath.Wav(raw.GetBuffer().AsSpan(0,(int)raw.Length)));
    }
    private void Discard()
    {
        try { Release(false); } catch (LocalError) { }
    }
    public void Dispose()
    {
        Discard();
        if (raw.TryGetBuffer(out var segment)) segment.AsSpan().Clear();
        raw.Dispose();
        stopping.Dispose();
        ready.Dispose();
    }
}
