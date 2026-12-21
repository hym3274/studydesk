import { useEffect, useRef } from 'react';
import CpuWorker from './turn.worker?worker&inline';
import { think, type Request } from './think';
import type { Move } from '../shogi/engine/types';

// One cancellable job per turn. Menus pause play, and undo, navigation or
// restarting must invalidate pending replies even if the position repeats.
export function useCpu(request:Request | null, commit:(move:Move|number)=>void) {
  const latest = useRef(commit);
  latest.current = commit;
  const id=request?.id, level=request?.level, position=request?.position;
  useEffect(()=>{
    if (!request) return;
    let worker:Worker|undefined, timer:number|undefined, closed=false;
    const started=performance.now();
    function finish(move:Move|number) {
      if (closed) return;
      worker?.terminate();
      timer=window.setTimeout(()=>{if (!closed) latest.current(move);},
        Math.max(0,450-(performance.now()-started)));
    }
    function fallback() {
      if (closed || !request) return;
      worker?.terminate();
      // Some browsers restrict blob workers in local HTML files.
      timer=window.setTimeout(()=>finish(think(request,120)),0);
    }
    try {
      worker=new CpuWorker();
      worker.onmessage=({data}:MessageEvent<Move|number>)=>finish(data);
      worker.onerror=e=>{e.preventDefault();fallback();};
      worker.postMessage(request);
    } catch { fallback(); }
    return ()=>{closed=true;worker?.terminate();window.clearTimeout(timer);};
  },[id,level,position]);
}
