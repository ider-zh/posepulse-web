export const RUNTIME_BUILD='timeline-snapshots-20261212-1';
export class RuntimePolicy {
 backend:'worker'|'main'='worker';reason='优先使用 Worker，等待实际能力检查';fallbacks=0;
 fallback(reason:string){if(this.backend!=='worker'||!/worker|offscreen|webgl|canvas|context|gpu|wasm|webassembly|document|线程/i.test(reason))return false;this.backend='main';this.reason=reason;this.fallbacks++;return true;}
 snapshot(){return {backend:this.backend,reason:this.reason,fallbacks:this.fallbacks,build:RUNTIME_BUILD};}
}
