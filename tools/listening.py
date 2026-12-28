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
import hashlib
from array import array
import json
import os
from pathlib import Path
import shutil
import subprocess
import sys
import tempfile
import time
import wave

SAY_TIMEOUT = 25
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
    for attempt in range(2):
        try:
            subprocess.run(['/usr/bin/say','-v',voice,'-r',str(rate),'-o',str(file),
                            '--file-format=WAVE','--data-format=LEI16@22050','--',line['text']],
                           check=True,timeout=SAY_TIMEOUT)
            break
        except subprocess.TimeoutExpired:
            issue = f'{voice} timed out after {SAY_TIMEOUT} s'
        except subprocess.CalledProcessError as exc:
            if exc.returncode != 75:  # macOS EX_TEMPFAIL
                raise RuntimeError(f'{voice} failed (say exit {exc.returncode})') from None
            issue = f'{voice} is temporarily unavailable'
        if attempt:
            raise RuntimeError(f'{issue} on retry')
        print(f'{issue}. Retrying once in 1 s.', file=sys.stderr, flush=True)
        time.sleep(1)
        # The terminated process may have left an incomplete WAV behind.
        file = file.with_suffix('.retry.wav')
    try:
        with wave.open(str(file),'rb') as handle:
            if (handle.getnchannels(),handle.getframerate(),handle.getsampwidth()) != (1,HZ,2):
                raise RuntimeError(f'{voice} must produce mono 16-bit audio at 22050 Hz')
            frames = handle.getnframes()
            data = handle.readframes(frames)
    except (wave.Error, EOFError, FileNotFoundError):
        raise RuntimeError(f'{voice} produced no readable WAV file') from None
    if len(data) != frames*2 or len(data)<HZ//4:
        raise RuntimeError(f'{voice} produced incomplete or unexpectedly short audio')
    return data

def signal(pcm):
    """Check the final mix, excluding authored gaps. Not speech recognition."""
    width = max(2, round(HZ / 50))
    windows = len(pcm) // width
    active = 0
    for start in range(0, windows * width, width):
        block = pcm[start:start+width]
        # Check the AC component in each 20 ms window. A DC offset alone
        # makes neither the whole utterance nor a single click acceptable.
        energy = sum(x*x for x in block)*width - sum(block)**2
        if energy >= (100*width)**2:
            active += 1
    return dict(windows=windows, active=active, peak=max(max(pcm), -min(pcm)),
                clipped=pcm.count(32767)+pcm.count(-32768))

def mix(lines, samples, output, track, rate):
    frames = SECONDS*HZ
    speech = sum(len(s)//2 for s in samples)
    silence = sum(round(line['gap']*HZ) for line in lines)
    ratio = (frames - silence) / speech
    if not .9 < ratio < 1.1:
        raise RuntimeError('Timed speech differs from target by over 10%. Check the installed voices.')
    marks = []
    start = 0
    src = 0
    with wave.open(str(output),'wb') as out:
        out.setparams((1,2,HZ,0,'NONE','not compressed'))
        for line,data in zip(lines,samples):
            pcm = array('h',data)
            if sys.byteorder=='big':
                pcm.byteswap()
            gain = GAINS[line['speaker']]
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
            stats = signal(adjusted)
            if stats['active'] < 3 or stats['active'] * 10 < stats['windows']:
                raise RuntimeError(f"Insufficient signal in {line['speaker']} synthesis on line {len(marks)+1}")
            if sys.byteorder=='big':
                adjusted.byteswap()
            out.writeframesraw(adjusted.tobytes())
            gap = round(line['gap']*HZ)
            marks.append(dict(start=start, length=target, gap=gap, speaker=line['speaker'], **stats))
            out.writeframesraw(bytes(gap*2))
            if line['gap']>=15:
                print(f'  Part {track}, pause from {(start+target)/HZ:.1f} s for {gap/HZ:.0f} s',flush=True)
            start += target + gap
        if start!=frames:
            raise RuntimeError('Unexpected track duration')
    print(f'  Part {track}, voice rate {rate}, timing adjustment {(ratio-1)*100:+.2f}%',flush=True)
    return marks

def build(part,lines,dest,ffmpeg,*,audit=False):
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
            # Concurrent say processes can stall the macOS speech service.
            print(f'Part {part} • preparing {len(jobs)} lines at rate {rate}', flush=True)
            samples=[render(job) for job in jobs]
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
        marks = mix(lines,samples,source,part,rate)
        if ffmpeg:
            encoded=tmp/'output.m4a'
            subprocess.run([ffmpeg,'-v','error','-nostdin','-i',str(source),'-c:a','aac',
                            '-b:a','64k','-movflags','+faststart','-y',str(encoded)],check=True)
            source=encoded
        shutil.copyfile(source,dest/f'part{part}{source.suffix}')
        if audit:
            report = dict(part=part, rate=rate, hz=HZ, lines=marks,
                          sha256=hashlib.sha256(source.read_bytes()).hexdigest())
            (dest/f'part{part}.audit.json').write_text(json.dumps(report,indent=2)+'\n', encoding='utf-8')

def main():
    parser=argparse.ArgumentParser(description=__doc__)
    parser.add_argument('output',type=Path)
    parser.add_argument('--part',type=int,choices=(1,2,3,4))
    parser.add_argument('--wav',action='store_true',help='write PCM WAV even if ffmpeg is installed')
    parser.add_argument('--audit',action='store_true',help='force WAV and save per-line signal and timing measurements')
    args=parser.parse_args()
    ffmpeg=None if args.wav or args.audit else (os.environ.get('OIRP_FFMPEG') or shutil.which('ffmpeg'))
    print('Rendering AAC' if ffmpeg else 'Rendering PCM WAV',flush=True)
    scripts=json.loads(Path(__file__).with_suffix('.json').read_text(encoding='utf-8'))
    args.output.mkdir(exist_ok=True,parents=True)
    for i,lines in enumerate(scripts,1):
        if not args.part or i==args.part:
            try:
                build(i,lines,args.output,ffmpeg,audit=args.audit)
            except RuntimeError as exc:
                sys.exit(f'Listening Part {i} failed: {exc}. '
                         'Check the English voices in macOS System Settings, then run the installer again.')

if __name__=='__main__':
    main()
