"""Write one small, seekable WAV to the model input or audit a listening log."""
import argparse, base64, io, json, math, subprocess, wave
from pathlib import Path

def run(*cmd):
    return subprocess.check_output(cmd)

def audit(duration, heard):
    gaps, cursor = [], 0
    for a, b in sorted(heard):
        if not 0 <= a < b or not math.isfinite(b):
            raise ValueError("Use increasing, finite start/end seconds for each heard interval")
        if a > cursor:
            gaps.append([cursor, min(a, duration)])
        cursor = min(duration, max(cursor,b))
        if cursor >= duration:
            break
    if cursor < duration:
        gaps.append([cursor,duration])
    return gaps

p=argparse.ArgumentParser(description=__doc__)
p.add_argument('file',type=Path)
p.add_argument('--start',type=float,default=0)
p.add_argument('--seconds',type=float,default=45)
p.add_argument('--db',type=float,default=0,help='Playback trim only, zero or negative')
p.add_argument('--channel',choices=['mono','left','right','stereo'],default='mono')
p.add_argument('--plan',action='store_true')
p.add_argument('--log',type=Path,help='JSON list of audio ranges actually heard, seconds')
a=p.parse_args()
src=str(a.file.resolve(strict=True))
if not (0<=a.start and 0<a.seconds<=60 and -90<=a.db<=0):
    p.error('start >= 0, 0 < seconds <= 60, -90 <= db <= 0')
if a.plan or a.log:
    d=float(run('ffprobe','-v','error','-show_entries','format=duration','-of','csv=p=0',src))
    if a.log:
        print(json.dumps(dict(duration=d,unheard=audit(d,json.loads(a.log.read_text())))))
    else:
        t=0
        while True:
            print(f'{t:.3f} {min(d,t+a.seconds):.3f}')
            if t+a.seconds>=d: break
            t+=a.seconds-min(1,a.seconds/4)
else:
    channels=2 if a.channel=='stereo' else 1
    pan={'left':'pan=mono|c0=c0,','right':'pan=mono|c0=c1,'}.get(a.channel,'')
    raw=run('ffmpeg','-v','error','-nostdin','-ss',str(a.start),'-i',src,'-t',str(a.seconds),
            '-map','0:a:0','-af',pan+f'volume={a.db}dB','-ac',str(channels),'-ar','24000','-f','s16le','-')
    if not raw: p.error('No audio at this offset')
    out=io.BytesIO()
    with wave.open(out,'wb') as w:
        w.setparams((channels,2,24000,0,'NONE','')); w.writeframes(raw)
    print(base64.b64encode(out.getvalue()).decode())
