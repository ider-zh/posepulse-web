import type {CSSProperties} from 'react';
import {CircleCheck,Info,Loader2,OctagonX,TriangleAlert} from 'lucide-react';
import {Toaster as Sonner,type ToasterProps} from 'sonner';

// Adapted from the official Radix shadcn/ui Sonner wrapper. This Vite app has a fixed dark theme.
export function Toaster(props:ToasterProps){
 return <Sonner theme="dark" className="toaster group" position="top-right" duration={4000} visibleToasts={2} closeButton
  containerAriaLabel="事件通知" customAriaLabel="事件通知（Alt+T 聚焦）"
  offset={{top:20,right:20}} mobileOffset={{top:'calc(env(safe-area-inset-top, 0px) + 16px)',left:'calc(env(safe-area-inset-left, 0px) + 16px)',right:'calc(env(safe-area-inset-right, 0px) + 16px)'}}
  icons={{success:<CircleCheck className="size-4"/>,info:<Info className="size-4"/>,warning:<TriangleAlert className="size-4"/>,error:<OctagonX className="size-4"/>,loading:<Loader2 className="size-4 animate-spin"/>}}
  style={{'--normal-bg':'var(--color-background, #0c141b)','--normal-text':'var(--color-foreground, #e6edf1)','--normal-border':'var(--color-border, #29363f)','--border-radius':'12px'} as CSSProperties}
  toastOptions={{closeButtonAriaLabel:'关闭通知',classNames:{toast:'group toast shadow-lg',description:'text-slate-300',closeButton:'focus-visible:outline-2 focus-visible:outline-teal-300'}}}
  {...props}/>;
}
