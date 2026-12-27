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
    internal static byte[] Wav(ReadOnlySpan<byte> raw)
    {
        byte[] output=new byte[44+raw.Length];
        "RIFF"u8.CopyTo(output);
        "WAVEfmt "u8.CopyTo(output.AsSpan(8));
        "data"u8.CopyTo(output.AsSpan(36));
        void D(int index,int value)=>BinaryPrimitives.WriteInt32LittleEndian(output.AsSpan(index),value);
        void W(int index,short value)=>BinaryPrimitives.WriteInt16LittleEndian(output.AsSpan(index),value);
        D(4,output.Length-8); D(16,16); W(20,1); W(22,1); D(24,Hz);
        D(28,Hz*2); W(32,2); W(34,16); D(40,raw.Length);
        raw.CopyTo(output.AsSpan(44));
        return output;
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
