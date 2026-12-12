import type {Gesture} from './gestures';
export type BuiltinSound={id:string;name:string;gesture:Gesture;file:string};
export const builtinSounds:BuiltinSound[]=[
 ['thumbs-amber','琥珀上扬','thumbs_up'],['thumbs-bounce','木糖弹跳','thumbs_up'],['thumbs-chord','暖调和弦','thumbs_up'],
 ['heart-dewdrop','心动露珠','finger_heart'],['heart-petal','花瓣轻响','finger_heart'],['heart-kalimba','拇指琴心语','finger_heart'],
 ['hearts-bloom','双心绽放','two_hand_heart'],['hearts-harmony','相遇和声','two_hand_heart'],['hearts-starlight','星光拥抱','two_hand_heart'],
 ['palm-welcome','温柔招呼','open_palm'],['fist-softknock','木质轻叩','closed_fist'],['peace-twinkle','双星闪耀','peace'],['point-focus','灵感一点','pointing_up'],
].map(([id,name,gesture])=>({id,name,gesture:gesture as Gesture,file:`sounds/${id}.mp3`}));
export const defaultSounds:Record<Gesture,string>={thumbs_up:'thumbs-amber',finger_heart:'heart-dewdrop',two_hand_heart:'hearts-bloom',open_palm:'off',closed_fist:'off',peace:'off',pointing_up:'off'};
export const soundFor=(gesture:Gesture,id:string)=>builtinSounds.find(s=>s.gesture===gesture&&s.id===id);
