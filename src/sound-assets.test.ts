import {it,expect} from 'vitest';
import {readFileSync} from 'node:fs';
import {createHash} from 'node:crypto';
import report from '../assets/earshot-report.json';
import {builtinSounds,defaultSounds} from './gesture-sounds';
it('ships the audited genuine Earshot assets with matching bytes/hash, bounded levels and no duplicates',()=>{
 expect(report.revision).toBe('7a7f7c5c70d4a763a1eca4b3666af7c77e313f97');expect(report.candidates).toHaveLength(26);expect(report.selected).toHaveLength(13);expect(new Set(report.selected.map(s=>s.sha256)).size).toBe(13);
 let bytes=0;for(const sound of builtinSounds){const audit=report.selected.find(s=>s.id===sound.id)!;const file=readFileSync(`public/${sound.file}`);expect(createHash('sha256').update(file).digest('hex')).toBe(audit.sha256);expect(file.length).toBe(audit.bytes);bytes+=file.length;const m=audit.decodedMeasurements;expect(m.duration).toBeGreaterThan(.3);expect(m.duration).toBeLessThan(.9);expect(m.truePeakDbfs).toBeLessThan(-3);expect(m.momentaryMaxLufs).toBeGreaterThan(-22);expect(m.momentaryMaxLufs).toBeLessThan(-20);expect(m.clippedSamples).toBe(0);expect(m.endPeak).toBeLessThan(.002);}
 expect(bytes).toBeLessThan(110000);expect(bytes).toBe(report.totalBytes);
});
it('offers three different options for each original gesture while new cues are opt-in',()=>{
 for(const gesture of ['thumbs_up','finger_heart','two_hand_heart'] as const){const options=builtinSounds.filter(s=>s.gesture===gesture);expect(options).toHaveLength(3);expect(options.some(s=>s.id===defaultSounds[gesture])).toBe(true);}
 for(const gesture of ['open_palm','closed_fist','peace','pointing_up'] as const){expect(builtinSounds.filter(s=>s.gesture===gesture)).toHaveLength(1);expect(defaultSounds[gesture]).toBe('off');}
});
