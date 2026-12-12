// @vitest-environment jsdom
import {afterEach,it,expect,vi} from 'vitest';
import {render,screen,cleanup} from '@testing-library/react';
import {GesturePanel} from './gesture-panel';
import {GestureAudio} from './gesture-audio';
import {gestureLabels,type Gesture} from './gestures';
afterEach(cleanup);
it('shows seven named anatomical SVG schematics, hints and sound controls without inventing recognition',()=>{
 const {container}=render(<GesturePanel enabled={false} onEnabled={vi.fn()} audio={new GestureAudio()}/>);
 expect(screen.getAllByRole('img')).toHaveLength(7);expect(container.querySelectorAll('[data-schematic-hand]')).toHaveLength(8);expect(container.querySelectorAll('.gesture-illustration circle')).toHaveLength(168);
 for(const [kind,label] of Object.entries(gestureLabels)){expect(screen.getByRole('img',{name:`${label}手势示意图`})).toBeTruthy();expect(screen.getByLabelText(`${label}音效`)).toBeTruthy();expect(container.querySelector(`[data-gesture="${kind}"] .tiny`)?.textContent?.length).toBeGreaterThan(12);}
 expect(container.querySelector('.gesture-effect')).toBeNull();expect(screen.getByTestId('gesture-live').textContent).toContain('关闭');
});
it('shows real pipeline confirmation progress and only event-derived, distinct per-gesture effects',()=>{
 const audio=new GestureAudio(),props={enabled:true,onEnabled:vi.fn(),audio};
 const {container,rerender}=render(<GesturePanel {...props} live={{candidate:'thumbs_up',confirmed:null,releasing:false,progress:.5}}/>);
 expect(screen.getByRole('progressbar').getAttribute('aria-valuenow')).toBe('50');expect(container.querySelector('.gesture-effect')).toBeNull();
 for(const kind of Object.keys(gestureLabels) as Gesture[]){rerender(<GesturePanel {...props} live={{candidate:null,confirmed:kind,releasing:false,progress:0}} event={{id:kind,kind,at:Date.now(),message:gestureLabels[kind]}}/>);expect(container.querySelectorAll('.gesture-effect')).toHaveLength(1);expect(container.querySelector(`.effect-${kind}`)).toBeTruthy();expect(container.querySelector(`[data-gesture="${kind}"]`)?.getAttribute('data-confirmed')).toBe('true');}
 rerender(<GesturePanel {...props} live={{candidate:null,confirmed:null,releasing:false,progress:0}} reason="模型结果过期"/>);expect(container.querySelector('.gesture-effect')).toBeNull();expect(screen.getByTestId('gesture-live').textContent).toContain('过期');
});
