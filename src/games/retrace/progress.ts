import { levels, type Difficulty, type StageId } from './levels';

// Only completed, non-demo missions have a best score in existing saves.
export function createProgress(){
  function read(id:StageId, difficulty:Difficulty){
    try {
      const points=Number(localStorage.getItem('retrace:best:'+id+':'+difficulty));
      return Number.isSafeInteger(points) && points>0 ? points : 0;
    } catch { return 0; }
  }
  const scores={
    standard:levels.map(level=>read(level.id,'standard')),
    ace:levels.map(level=>read(level.id,'ace'))
  };
  function cleared(id:StageId){
    return !!(scores.standard[id] || scores.ace[id]);
  }
  function unlocked(id:StageId){
    return levels.every(level=>level.id>=id || cleared(level.id));
  }
  function move(stage:StageId,delta:1|-1){
    const count=levels.filter(level=>unlocked(level.id)).length;
    return levels[(stage+delta+count)%count]!.id;
  }
  function complete(id:StageId,difficulty:Difficulty,points:number){
    if(!unlocked(id) || !Number.isSafeInteger(points) || points<=scores[difficulty][id]!) return;
    scores[difficulty][id]=points;
    try { localStorage.setItem('retrace:best:'+id+':'+difficulty,String(points)); }
    catch { /* Continue with in-memory progress. */ }
  }
  return {cleared,unlocked,move,complete,best:(id:StageId,difficulty:Difficulty)=>scores[difficulty][id]!};
}
export type Progress=ReturnType<typeof createProgress>;
