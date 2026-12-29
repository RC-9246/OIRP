using System.Buffers.Binary;
using System.Runtime.InteropServices;

namespace OIRP;

internal record Line(string speaker,string text,double gap);

internal static class AudioMath
{
    internal const int Hz=16000;
    internal const int Seconds=450;
    internal const int TrackSize=44+Seconds*Hz*2;
    internal static int Frames(double seconds) => checked((int)Math.Round(seconds*Hz));
    internal static int SpeechFrames(Line[] lines,double length=Seconds) =>
        Frames(length)-lines.Sum(x => Frames(x.gap));

    internal static double Rms(ReadOnlySpan<byte> bytes)
    {
        var samples=MemoryMarshal.Cast<byte,short>(bytes);
        double sum=0;
        foreach (int sample in samples) sum+=(double)sample*sample;
        return samples.Length==0 ? 0 : Math.Sqrt(sum/samples.Length)/32768;
    }
    private static byte[] Header(int size)
    {
        byte[] output=new byte[44];
        "RIFF"u8.CopyTo(output);
        "WAVEfmt "u8.CopyTo(output.AsSpan(8));
        "data"u8.CopyTo(output.AsSpan(36));
        void D(int index,int value)=>BinaryPrimitives.WriteInt32LittleEndian(output.AsSpan(index),value);
        void W(int index,short value)=>BinaryPrimitives.WriteInt16LittleEndian(output.AsSpan(index),value);
        D(4,36+size); D(16,16); W(20,1); W(22,1); D(24,Hz);
        D(28,Hz*2); W(32,2); W(34,16); D(40,size);
        return output;
    }
    internal static byte[] Wav(ReadOnlySpan<byte> raw)
    {
        byte[] output=new byte[44+raw.Length];
        Header(raw.Length).CopyTo(output,0);
        raw.CopyTo(output.AsSpan(44));
        return output;
    }
    private static readonly byte[] TrackHeader=Header(TrackSize-44);
    internal static bool IsListeningTrack(ReadOnlySpan<byte> wav)
    {
        if (wav.Length!=TrackSize || !wav[..44].SequenceEqual(TrackHeader)) return false;
        // All four scripts have speech throughout their 450 seconds. In
        // each third, require signal in at least 30 s of 100 ms windows.
        // Ignore constant offsets, isolated clicks and short bursts.
        var pcm=MemoryMarshal.Cast<byte,short>(wav[44..]);
        const int third=Hz*Seconds/3, window=Hz/10;
        for (int start=0;start<pcm.Length;start+=third)
        {
            int active=0;
            for(int at=start;at<start+third && active<300;at+=window)
            {
                int high=0,low=0;
                foreach(short sample in pcm.Slice(at,window))
                {
                    if (sample>150) high++;
                    if (sample< -150) low++;
                    if (high>=40 && low>=40) { active++; break; }
                }
            }
            if (active<300) return false;
        }
        return true;
    }
    // Round cumulative endpoints so the track ends on the exact sample, without
    // moving the scripted gaps or cutting the last syllable of a line.
    internal static byte[] Mix(Line[] lines,short[][] speech,double length=Seconds)
    {
        int total=speech.Sum(data=>data.Length), target=SpeechFrames(lines,length);
        if (total<=0 || lines.Length!=speech.Length || Math.Abs((double)target/total-1)>.20)
            throw new LocalError("The installed English voice could not match the scripted timing.");
        short[] output=new short[Frames(length)];
        int sourcePos=0, offset=0;
        int Map(int pos)=>(int)Math.Round((double)pos*target/total);
        for (int i=0;i<speech.Length;i++)
        {
            short[] data=speech[i];
            int count=Map(sourcePos+data.Length)-Map(sourcePos);
            if (count<=0) throw new LocalError("The installed voice returned no audio.");
            for (int j=0;j<count;j++)
            {
                double where=(double)j*data.Length/count;
                int a=(int)where, b=Math.Min(a+1,data.Length-1);
                output[offset+j]=(short)Math.Round(data[a]+(data[b]-data[a])*(where-a));
            }
            offset+=count+Frames(lines[i].gap);
            sourcePos+=data.Length;
        }
        if (offset!=output.Length) throw new LocalError("Audio timing mismatch.");
        return Wav(MemoryMarshal.AsBytes(output.AsSpan()));
    }
}

// Only for local, app-generated audio. Imported recordings are handled separately.
internal static class ListeningCache
{
    internal static byte[][] Load(string path,Func<int,byte[]> generate,CancellationToken stop)
    {
        var directory=Directory.CreateDirectory(path);
        if (directory.Attributes.HasFlag(FileAttributes.ReparsePoint))
            throw new LocalError("The local audio folder is unavailable.");
        var tracks=new byte[4][];
        for (int part=0;part<tracks.Length;part++)
        {
            stop.ThrowIfCancellationRequested();
            var file=new FileInfo(Path.Combine(path,$"part{part+1}.wav"));
            if (file.LinkTarget!=null || (file.Exists && file.Attributes.HasFlag(FileAttributes.ReparsePoint)))
                throw new LocalError("The local audio file is unavailable.");
            if (file.Exists)
            {
                using var input=file.OpenRead();
                if (input.Length==AudioMath.TrackSize)
                {
                    var bytes=new byte[AudioMath.TrackSize];
                    input.ReadExactly(bytes);
                    if (AudioMath.IsListeningTrack(bytes)) tracks[part]=bytes;
                }
            }
        }
        // Identical scripts cannot occur in the built-in paper. Neither copy
        // tells us which part is correct, so rebuild every ambiguous slot.
        static bool[] Duplicates(byte[][] items)
        {
            var repeated=new bool[items.Length];
            for(int i=0;i<items.Length;i++)
                for(int j=0;j<i;j++)
                    if(items[i]!=null && items[j]!=null && items[i].AsSpan().SequenceEqual(items[j]))
                        repeated[i]=repeated[j]=true;
            return repeated;
        }
        var repair=Duplicates(tracks);
        for(int part=0;part<tracks.Length;part++)
        {
            if(tracks[part]!=null && !repair[part]) continue;
            stop.ThrowIfCancellationRequested();
            repair[part]=true;
            var rendered=generate(part);
            if (!AudioMath.IsListeningTrack(rendered))
                throw new LocalError("An English voice returned unusable audio.");
            tracks[part]=rendered;
        }
        if (Duplicates(tracks).Contains(true))
            throw new LocalError("An English voice returned unusable audio.");
        stop.ThrowIfCancellationRequested();
        for(int part=0;part<tracks.Length;part++)
            if(repair[part]) LocalFiles.Replace(Path.Combine(path,$"part{part+1}.wav"),tracks[part]);
        return tracks;
    }
}
