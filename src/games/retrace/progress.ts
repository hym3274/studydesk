import { levels, type Difficulty, type StageId } from './levels';

// The original third score slot belongs to the mine, now displayed as 09.
// Never reinterpret an old lunar score as a clear of the new city mission.
export const scoreSlot=(id:StageId)=>id===8?2:id>=2 && id<8?id+1:id;

// Only completed, non-demo missions have a best score in existing saves.
export function createProgress(){
  let revealed=false;
  try { revealed=localStorage.getItem('retrace:future')==='seen'; }catch { /* session only */ }
  function firstArrival(stage:StageId,to:number,demo:boolean){
    if(stage!==0 || to!==2 || demo || revealed)return false;
    revealed=true;
    try { localStorage.setItem('retrace:future','seen'); }catch { /* session only */ }
    return true;
  }
  function read(id:StageId, difficulty:Difficulty){
    try {
      const points=Number(localStorage.getItem('retrace:best:'+scoreSlot(id)+':'+difficulty));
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
  // Derive the current chapter from the contiguous set of clears. This
  // covers old saves with a lunar score but gaps in the new campaign.
  function latest(){
    return (levels.find(level=>!cleared(level.id))??levels[levels.length-1]!).id;
  }
  let last=latest();
  function unlocked(id:StageId){
    return id<=last;
  }
  function move(stage:StageId,delta:1|-1){
    const count=last+1;
    return levels[(stage+delta+count)%count]!.id;
  }
  function complete(id:StageId,difficulty:Difficulty,points:number){
    if(!unlocked(id) || !Number.isSafeInteger(points) || points<=scores[difficulty][id]!) return;
    scores[difficulty][id]=points;
    if(id===last)last=latest();
    try { localStorage.setItem('retrace:best:'+scoreSlot(id)+':'+difficulty,String(points)); }
    catch { /* Continue with in-memory progress. */ }
  }
  return {firstArrival,cleared,unlocked,move,complete,latest:()=>last,best:(id:StageId,difficulty:Difficulty)=>scores[difficulty][id]!};
}
export type Progress=ReturnType<typeof createProgress>;
