"""Stream aligned audio into phrase, timing, level and spectral comparisons."""
import argparse, csv, math, subprocess, sys
from pathlib import Path
import numpy as np
from scipy.signal import find_peaks

p=argparse.ArgumentParser(description=__doc__)
p.add_argument('audio',type=Path)
p.add_argument('--against',type=Path,help='Aligned backing or other stem at unchanged gain')
p.add_argument('--start',type=float,default=0,help='Seconds to first downbeat to study')
p.add_argument('--bpm',type=float,required=True)
p.add_argument('--bars',type=int,default=8,help='Group this many bars per line')
p.add_argument('--count',type=int,help='Maximum number of lines')
p.add_argument('--first',type=int,default=1,help='Bar number at start')
a=p.parse_args()
if not (a.start>=0 and 0<a.bpm<=500 and a.bars>0 and (a.count is None or a.count>0)): p.error('Check time, tempo and group size')
sr=32000
size=a.bars*240/a.bpm*sr
def open_audio(f):
    return subprocess.Popen(['ffmpeg','-nostdin','-v','error','-ss',str(a.start),'-i',str(f.resolve(strict=True)),*(['-t',str(a.count*size/sr)] if a.count else []),'-map','0:a:0','-ac','2','-ar',str(sr),'-f','f32le','-'],stdout=subprocess.PIPE)
def db(x): return round(float(10*np.log10(max(float(x),1e-12))),2)
def frames(x,w,h):
    return np.lib.stride_tricks.sliding_window_view(x,w,axis=0)[::h]
def energy(x):
    # 400 ms RMS energy, every 50 ms. Analyze both channels without phase cancellation.
    return frames((x*x).mean(1),12800,1600).mean(1)
def features(x):
    f=frames(x,3200,800)
    win=np.hanning(3200).astype('f')
    spec=(abs(np.fft.rfft(f*win,axis=2))**2).mean(1)*(2/(3200*(win**2).sum()))
    return np.stack([spec[:,l//10:h//10].sum(1) for l,h in bands],1)
def groove(x):
    # 20ms window, 5ms hop, local maxima in spectral flux. Window centers are approximate.
    f=frames(x,640,160)
    m=abs(np.fft.rfft(f*np.hanning(640).astype('f'),axis=2)).mean(1)
    flux=np.maximum(np.diff(m,axis=0),0).sum(1)
    idx=find_peaks(flux,distance=8,prominence=max(1e-5,np.percentile(flux,90)*.65))[0]
    unit=15000/a.bpm
    offset=((idx*5+15+unit/2)%unit)-unit/2
    if len(idx)<3:return [len(idx),'','']
    mid=np.median(offset)
    return [len(idx),round(mid,1),round(np.median(abs(offset-mid)),1)]
bands=[(30,110),(110,350),(350,1800),(1800,5200),(5200,15000)]
names=[str(l)+'-'+str(h) for l,h in bands]
csvout=csv.writer(sys.stdout)
csvout.writerow(['bar','sec','duration','rms_dBFS','peak_dBFS','crest_dB','side_mid_dB','attacks','grid_ms','MAD_ms',*names]+
    (['focus400_sec','focus_minus_other_dB','other_attacks','shared_frames']+['both_s_'+s for s in names] if a.against else []))
streams=[open_audio(a.audio)]
if a.against:streams.append(open_audio(a.against))
i=0
try:
    while a.count is None or i<a.count:
        n=round((i+1)*size)-round(i*size)
        parts=[np.frombuffer(s.stdout.read(n*8),dtype='<f4').reshape(-1,2) for s in streams]
        if len(set(map(len,parts)))>1:sys.exit('Stem lengths differ. Use aligned renders with identical ranges.')
        x=parts[0]
        if len(x)<12800:
            if not i:sys.exit('Need at least 400ms at the specified start')
            break
        t=a.start+round(i*size)/sr
        rms=db((x*x).mean()); peak=db(np.max(abs(x))**2)
        width=db(((x[:,0]-x[:,1])**2).mean())-db(((x[:,0]+x[:,1])**2).mean())
        X=features(x)
        g=groove(x)
        row=[a.first+i*a.bars,round(t,3),round(len(x)/sr,3),rms,peak,round(peak-rms,2),round(width,2),*g,*map(db,X.mean(0))]
        if a.against:
            y=parts[1]; Y=features(y)
            e=energy(x); j=e.argmax()
            overlap=(np.minimum(X,Y)>=np.maximum(X,Y)*.1)&(np.minimum(X,Y)>=1e-6)
            row+=[round(t+.05*j,3),round(db(e[j])-db(energy(y)[j]),2) if e[j]>1e-10 else '',groove(y)[0],int(overlap.any(axis=1).sum()),*np.round(overlap.sum(0)*.025,3)]
        csvout.writerow(row); i+=1
finally:
    for stream in streams:
        if stream.poll() is None and stream.stdout.read(1):stream.kill()
        stream.stdout.close()
        stream.wait()
