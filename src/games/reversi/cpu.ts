import { search } from '../cpu/search';
import type { Level } from '../cpu/settings';
import { flips, legalMoves, type Position } from './engine';

// Compact search board. Bits 0 through 63 are in the same order as the UI.
// Excluding the edge files from horizontal runs prevents wrapping at a row.
const bits = Array.from({length:64},(_,i)=>1n<<BigInt(i));
const full = (1n<<64n)-1n, inner = 0x7e7e7e7e7e7e7e7en;
const corners = 0x8100000000000081n, edges = 0xff818181818181ffn;
const directions = [1n,7n,8n,9n,-1n,-7n,-8n,-9n];
function runs(seed:bigint, enemy:bigint, d:bigint) {
  const mask = d===8n || d===-8n ? enemy : enemy & inner;
  let line = (seed<<d)&mask;
  for (let i=1;i<6;i++) line |= (line<<d)&mask;
  return line;
}
function available(self:bigint,enemy:bigint) {
  let result=0n;
  for (const d of directions) result |= runs(self,enemy,d)<<d;
  return result & full & ~(self|enemy);
}
function count(n:bigint) {
  let total=0;
  while(n){n &= n-1n;total++;}
  return total;
}
interface Node { self:bigint; enemy:bigint; moves:bigint; max:boolean }
function node(self:bigint,enemy:bigint,max:boolean):Node {
  const moves=available(self,enemy);
  if (moves) return {self,enemy,moves,max};
  return {self:enemy,enemy:self,moves:available(enemy,self),max:!max};
}
function play(p:Node,s:number) {
  const placed=bits[s]!;
  let captured=0n;
  for(const d of directions){
    const line=runs(placed,p.enemy,d);
    if ((line<<d)&p.self) captured|=line;
  }
  return node(p.enemy^captured,p.self|placed|captured,!p.max);
}
function squares(p:Node) {
  const result:number[]=[];
  for(let m=p.moves;m;m &= m-1n) {
    const bit = m & -m;
    result.push(bit>0xffffffffn ? 63-Math.clz32(Number(bit>>32n)) : 31-Math.clz32(Number(bit)));
  }
  return result;
}
function score(p:Node,mask:bigint) {
  return (count(p.self&mask)-count(p.enemy&mask))*(p.max?1:-1);
}
const danger = [[0,1,8,9],[7,6,15,14],[56,48,57,49],[63,55,62,54]] as const;
function risk(p:Node) {
  let mask=0n;
  for(const [corner,...near] of danger) if (!((p.self|p.enemy)&bits[corner]!)) {
    for (const s of near) mask |= bits[s]!;
  }
  return mask;
}

export function chooseReversi(position:Position,level:Level,random=Math.random, budgetMs=Infinity) {
  const legal=legalMoves(position);
  if(!legal.length)throw new Error('合法手がありません');
  if(legal.length===1)return legal[0]!;
  if(level===1)return legal[Math.floor(random()*legal.length)]!;
  if(level===2)return legal.sort((a,b)=>flips(position,b).length-flips(position,a).length)[0]!;
  let self=0n,enemy=0n;
  position.board.forEach((cell,s)=>{
    if(cell===position.turn)self|=bits[s]!;
    else if(cell)enemy|=bits[s]!;
  });
  const root=node(self,enemy,true);
  const [depth,time]=({
    3:[2,120],4:[3,200],5:[4,310],6:[5,480],7:[6,740],
    8:[8,1100],9:[10,1600],10:[14,2300],11:[20,4200]
  } as const)[level];
  const move=search<Node,number>(root,{
    moves:squares,play,maximizing:p=>p.max,
    key:p=>p.self.toString(36)+'/'+p.enemy.toString(36)+(p.max?'+':'-'),
    priority:(p,s)=>bits[s]!&corners?100:bits[s]!&risk(p)?-30:bits[s]!&edges?8:0,
    terminal:p=>{
      if(p.moves)return undefined;
      const margin=score(p,full);
      return Math.sign(margin)*100000+margin;
    },
    evaluate:p=>{
      const occupied=count(p.self|p.enemy);
      const mobility=(count(p.moves)-count(available(p.enemy,p.self)))*(p.max?1:-1);
      // Frontier discs can be attacked from an adjacent empty square.
      let frontier=0n;
      if(level>=7 && occupied<54) {
        const holes=full & ~(p.self|p.enemy);
        for(const d of directions) frontier|=(holes<<d)&(d===8n||d===-8n?full:inner);
      }
      return -score(p,frontier)*6+score(p,corners)*320+score(p,edges)*12-score(p,risk(p))*58
        +mobility*17+score(p,full)*(occupied>53?9:1);
    }
  },Math.min(depth,64-count(self|enemy)),Math.min(time,budgetMs));
  if(!legal.includes(move))throw new Error('不正な候補手');
  return move;
}
