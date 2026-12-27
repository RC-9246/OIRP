#!/usr/bin/env python3
"""Build local-only spoken audio, with macOS system voices and no online service.

python3 tools/listening.py OUTPUT_DIRECTORY
Without ffmpeg, this writes ordinary WAV files. Pass --wav to force WAV, or
set OIRP_FFMPEG to an existing local ffmpeg executable for smaller AAC files.
No voice output is part of the public source. Use the rendered files privately.
The input is UTF-8 JSON. Each of four tracks is an array of records with the
voice, the spoken text, then a gap in seconds. The 120 s final review is in the UI.
"""
from __future__ import annotations
import argparse
from array import array
from concurrent.futures import ThreadPoolExecutor
import json
import os
from pathlib import Path
import shutil
import subprocess
import sys
import tempfile
import wave

HZ = 22050
SECONDS = 450
VOICES = {'Karen', 'Moira', 'Samantha', 'Daniel'}
# Keep participant and narrator volumes near each other without raising peaks.
GAINS = {'Daniel': .93, 'Moira': .77, 'Karen': .74, 'Samantha': .71}

def render(job):
    line, rate, file = job
    voice = line['speaker']
    if voice not in VOICES or '[[' in line['text']:
        raise ValueError('Unknown voice or synthesis tag')
    subprocess.run(['/usr/bin/say','-v',voice,'-r',str(rate),'-o',str(file),
                    '--file-format=WAVE','--data-format=LEI16@22050','--',line['text']],check=True)
    with wave.open(str(file),'rb') as handle:
        if (handle.getnchannels(),handle.getframerate(),handle.getsampwidth()) != (1,HZ,2):
            raise RuntimeError('System voice must produce mono 16-bit audio at 22050 Hz')
        data = handle.readframes(handle.getnframes())
    if len(data)<HZ//4:
        raise RuntimeError('Voice unavailable or unexpectedly short audio')
    return data

def mix(lines, samples, output, track, rate):
    frames = SECONDS*HZ
    speech = sum(len(s)//2 for s in samples)
    silence = sum(round(line['gap']*HZ) for line in lines)
    ratio = (frames - silence) / speech
    if not .9 < ratio < 1.1:
        raise RuntimeError('Timed speech differs from target by over 10%. Check the installed voices.')
    start = 0
    src = 0
    with wave.open(str(output),'wb') as out:
        out.setparams((1,2,HZ,0,'NONE','not compressed'))
        for line,data in zip(lines,samples):
            pcm = array('h',data)
            if sys.byteorder=='big':
                pcm.byteswap()
            gain = GAINS[line['speaker']]
            if max(pcm)<200:
                raise RuntimeError('Silent synthesis')
            # Rounding applies to cumulative frames. This preserves all planned
            # reading and checking gaps and avoids losing words at boundaries.
            target = round((src+len(pcm))*ratio)-round(src*ratio)
            src += len(pcm)
            step = len(pcm)/target
            pcm.append(pcm[-1])
            adjusted = array('h')
            for i in range(target):
                x = i*step
                j = int(x)
                adjusted.append(round(gain*(pcm[j]+(pcm[j+1]-pcm[j])*(x-j))))
            if sys.byteorder=='big':
                adjusted.byteswap()
            out.writeframesraw(adjusted.tobytes())
            gap = round(line['gap']*HZ)
            out.writeframesraw(bytes(gap*2))
            if line['gap']>=15:
                print(f'  Part {track}, pause from {(start+target)/HZ:.1f} s for {gap/HZ:.0f} s',flush=True)
            start += target + gap
        if start!=frames:
            raise RuntimeError('Unexpected track duration')
    print(f'  Part {track}, voice rate {rate}, timing adjustment {(ratio-1)*100:+.2f}%',flush=True)

def build(part,lines,dest,ffmpeg):
    with tempfile.TemporaryDirectory(prefix='oirp-speech-') as root:
        tmp = Path(root)
        # Compact voices use discrete rate steps. Prefer the closest measured
        # output to avoid overcorrecting small errors across a step boundary.
        rate=(130,130,158,158)[part-1]
        best=None
        tried=set()
        desired=SECONDS-sum(line['gap'] for line in lines)
        if not 300<=desired<=380:
            raise ValueError('Check timing gaps')
        for attempt in range(3):
            if rate in tried:
                break
            tried.add(rate)
            jobs=[(line, rate, tmp/f'{attempt}-{i}.wav') for i,line in enumerate(lines)]
            with ThreadPoolExecutor(max_workers=4) as pool:
                samples=list(pool.map(render,jobs))
            actual=sum(len(s) for s in samples)/(HZ*2)
            print(f'Part {part} • rate {rate}, spoken {actual:.1f} s, target {desired:.1f} s',flush=True)
            error=abs(actual/desired-1)
            if not best or best[0]>error:
                best=(error,rate,samples)
            if error<.03:
                break
            rate=max(110,min(210,round(rate*actual/desired)))
        _,rate,samples=best
        source=tmp/'raw.wav'
        mix(lines,samples,source,part,rate)
        if ffmpeg:
            encoded=tmp/'output.m4a'
            subprocess.run([ffmpeg,'-v','error','-nostdin','-i',str(source),'-c:a','aac',
                            '-b:a','64k','-movflags','+faststart','-y',str(encoded)],check=True)
            source=encoded
        shutil.copyfile(source,dest/f'part{part}{source.suffix}')

def main():
    parser=argparse.ArgumentParser(description=__doc__)
    parser.add_argument('output',type=Path)
    parser.add_argument('--part',type=int,choices=(1,2,3,4))
    parser.add_argument('--wav',action='store_true',help='write PCM WAV even if ffmpeg is installed')
    args=parser.parse_args()
    ffmpeg=None if args.wav else (os.environ.get('OIRP_FFMPEG') or shutil.which('ffmpeg'))
    print('Rendering AAC' if ffmpeg else 'Rendering PCM WAV',flush=True)
    scripts=json.loads(Path(__file__).with_suffix('.json').read_text(encoding='utf-8'))
    args.output.mkdir(exist_ok=True,parents=True)
    for i,lines in enumerate(scripts,1):
        if not args.part or i==args.part:
            build(i,lines,args.output,ffmpeg)

if __name__=='__main__':
    main()
