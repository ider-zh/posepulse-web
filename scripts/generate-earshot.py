"""Run with the isolated official Earshot v1.0.0 environment, never in the web runtime.
All layers are genuine registry.render outputs; mixing/filtering/encoding only masters those outputs.
"""
import argparse, hashlib, importlib.metadata, json, subprocess
from pathlib import Path
import numpy as np
import soundfile as sf
from scipy.signal import butter, sosfilt
from earshot.sounds import registry
from earshot.synth import master
from earshot.forge import sfx

REVISION='7a7f7c5c70d4a763a1eca4b3666af7c77e313f97'
SR=48000
# id, primary design/voice/key, supporting design/voice/key, final cue length.
SPECS=[
 ('thumbs-amber','success/rise','marimba','C5','success/done','felt_piano','C4',.72),
 ('thumbs-bounce','coin/bright','kalimba','D5','notify/single','marimba','D4',.66),
 ('thumbs-chord','success/fifth','felt_piano','G4','success/done','marimba','G3',.78),
 ('heart-dewdrop','notify/pair','harp','E5','notify/single','felt_piano','C4',.76),
 ('heart-petal','success/done','felt_piano','A4','notify/lift','harp','E5',.78),
 ('heart-kalimba','notify/lift','kalimba','E5','notify/pair','marimba','C4',.72),
 ('hearts-bloom','success/triad','felt_piano','C4','success/fifth','harp','G4',.96),
 ('hearts-harmony','success/fifth','vibraphone','F4','notify/pair','felt_piano','A4',.92),
 ('hearts-starlight','success/triad','harp','D5','success/done','felt_piano','D4',.94),
 ('palm-welcome','notify/lift','marimba','C4','notify/single','felt_piano','G3',.68),
 ('fist-softknock','notify/single','marimba','D4','success/done','felt_piano','D3',.58),
 ('peace-twinkle','like/twinkle','kalimba','G5','notify/pair','marimba','G4',.72),
 ('point-focus','notify/single','glass_pluck','A4','success/done','felt_piano','A3',.62),
]
def metrics(y):
 y=np.asarray(y);peak=master.true_peak_db(y)
 return dict(duration=round(len(y)/SR,4),truePeakDbfs=round(float(peak),3),momentaryMaxLufs=round(float(master.loudness(y)),3),rmsDbfs=round(float(20*np.log10(np.sqrt(np.mean(y*y))+1e-12)),3),dc=round(float(abs(y.mean())),8),endPeak=round(float(abs(y[-240:]).max()),8),clippedSamples=int((abs(y)>=1).sum()))
def main():
 parser=argparse.ArgumentParser();parser.add_argument('--work',required=True);args=parser.parse_args()
 assert importlib.metadata.version('earshot')=='1.0.0'
 work=Path(args.work);work.mkdir(parents=True,exist_ok=True)
 out=Path('public/sounds');out.mkdir(parents=True,exist_ok=True)
 candidates=[];chosen=[]
 for index,(id,design,voice,key,bed,bed_voice,bed_key,duration) in enumerate(SPECS):
  takes=[]
  for variant in range(2):
   seed=20261210+index*23+variant*101
   layers=[];mix=np.zeros((int((duration+.2)*SR),2))
   for n,(sid,v,pitch,gain,at,dur) in enumerate([(design,voice,key,0,0,duration*.62),(bed,bed_voice,bed_key,-10,.025,duration*.68),('like/pop',None,None,-25,.015,.2)]):
    controls=dict(dur=dur,bright=-.3,hard=-.4,space=-.55,width=-.5,energy=-.2)
    if v:controls.update(voice=v,pitch=pitch)
    y,meta=registry.render(sid,seed=seed+n*7,**controls)
    start=int(at*SR);length=min(len(y),len(mix)-start);mix[start:start+length]+=y[:length]*10**(gain/20)
    layers.append(dict(design=sid,seed=seed+n*7,controls=controls,gainDb=gain,at=at,render=meta))
   # Warm high-frequency contour, brief onset, generous final decay; never synthesize replacement tones.
   mix=sosfilt(butter(2,6500,fs=SR,output='sos'),mix,axis=0)[:int(duration*SR)]
   fade=int(.11*SR);mix[-fade:]*=np.linspace(1,0,fade)[:,None];mix[:144]*=np.linspace(0,1,144)[:,None]
   mix=master.finish(mix,peak_db=-4,lufs=-21,cap=-21)
   path=work/f'{id}-{variant}.wav';sf.write(path,mix,SR,subtype='PCM_24')
   audit=sfx.check(mix);measure=metrics(mix)
   record=dict(id=id,variant=variant,seed=seed,layers=layers,measurements=measure,audit=audit,path=str(path))
   # Structural alarms are rejected; steady harmonics/multiple attacks are intentional musical layers.
   structural=[w for w in audit.get('warnings',[]) if w.get('code') in ('clip','silence','edge','truncated','dc')]
   score=len(structural)*100+abs(measure['momentaryMaxLufs']+21)+measure['dc']*100
   record['reviewScore']=score;record['structuralWarnings']=structural
   takes.append((score,record,mix));candidates.append(record)
   print(f'{id} candidate {variant}: {measure}',flush=True)
  _,record,mix=min(takes,key=lambda row:row[0]);assert not record['structuralWarnings'],record
  # Normalize AFTER folding down: otherwise correlated/phase-shifted stereo layers change cue loudness on mobile mono output.
  pcm,_=sf.read(record['path'],dtype='float64');mono=master.finish(pcm.mean(axis=1),peak_db=-4,lufs=-21,cap=-21)
  final=work/f'{id}-mono.wav';sf.write(final,mono,SR,subtype='PCM_24')
  file=out/f'{id}.mp3';subprocess.run(['ffmpeg','-hide_banner','-loglevel','error','-y','-i',str(final),'-ar','44100','-ac','1','-codec:a','libmp3lame','-b:a','96k',str(file)],check=True)
  decoded=subprocess.run(['ffmpeg','-hide_banner','-loglevel','error','-i',str(file),'-f','f32le','-ar',str(SR),'-ac','1','-'],capture_output=True,check=True).stdout
  y=np.frombuffer(decoded,dtype='<f4');measure=metrics(y);assert measure['truePeakDbfs']<-2 and measure['clippedSamples']==0 and measure['rmsDbfs']>-45 and measure['endPeak']<.002 and abs(measure['momentaryMaxLufs']+21)<1,measure
  chosen.append(dict(id=id,variant=record['variant'],seed=record['seed'],file=str(file).replace('\\','/'),bytes=file.stat().st_size,sha256=hashlib.sha256(file.read_bytes()).hexdigest(),decodedMeasurements=measure))
 assert len({r['sha256'] for r in chosen})==len(chosen)
 for record in candidates: record['path']='candidates/'+Path(record['path']).name
 report=dict(generator='https://github.com/Leonxlnx/earshot',version='1.0.0',revision=REVISION,renderApi='earshot.sounds.registry.render',review='26 two-take candidates; numerical waveform, Earshot audit and post-MP3 true-peak/loudness/edge checks; no claim of human listening',mastering=dict(monoBeforeFinalLoudness=True,lowpassHz=6500,fadeInMs=3,fadeOutMs=110,targetMomentaryMaxLufs=-21,truePeakCeilingDbfs=-4,format='MP3 mono 44.1kHz 96kbps'),candidates=candidates,selected=chosen,totalBytes=sum(r['bytes'] for r in chosen))
 Path('assets/earshot-report.json').write_text(json.dumps(report,ensure_ascii=False,indent=2,default=lambda value:value.item() if isinstance(value,np.generic) else str(value))+'\n',encoding='utf-8')
 print(json.dumps(dict(selected=len(chosen),totalBytes=report['totalBytes']),indent=2))
if __name__=='__main__':main()
