import { describe, expect, it, vi } from 'vitest';
import { chooseSide, earnedOni, hasOni, parseCpu, undoToHuman, unlockOni } from './settings';
import { chooseShogi } from '../shogi/cpu';
import { emptyHand, type Piece, type Position } from '../shogi/engine/types';
import { makeMove, newGame, resign, undoMove } from '../shogi/engine/game';
import { getLegalMoves } from '../shogi/engine/rules';
import { serializeSession, deserializeSession, defaultPreferences } from '../shogi/persistence';
import { chooseReversi } from '../reversi/cpu';
import * as rv from '../reversi/engine';
import { serialize, deserialize, defaults } from '../reversi/persistence';

const cpu = {level:10,humanFirst:false} as const;

describe('CPU対戦',()=>{
  it('先後とランダム',()=>{
    expect(chooseSide('first')).toBe(true);
    expect(chooseSide('second')).toBe(false);
    const rng=vi.spyOn(Math,'random').mockReturnValueOnce(.2).mockReturnValueOnce(.7);
    try { expect([chooseSide('random'),chooseSide('random')]).toEqual([true,false]); }
    finally { rng.mockRestore(); }
  });
  it('鬼は初手で角道を開け、後手でも定跡を使える',()=>{
    const game=newGame();
    const first=chooseShogi(game.position,11,Math.random,0);
    expect(first).toMatchObject({from:56,to:47});
    const reply=chooseShogi(makeMove(game,first).position,11,Math.random,0);
    expect(reply).toMatchObject({from:19,to:28});
  });
  it('解放はゲーム別でレベル10に勝ったときのみ自動',()=>{
    expect(earnedOni(cpu,true)).toBe(true);
    expect(earnedOni(cpu,false)).toBe(false);
    expect(earnedOni({...cpu,level:5},true)).toBe(false);
    expect(earnedOni(undefined,true)).toBe(false);
    unlockOni('shogi');
    expect(hasOni('shogi')).toBe(true);
    expect(hasOni('reversi')).toBe(false);
  });
  it('旧保存は対人戦として扱い、不正な設定は拒否',()=>{
    expect(parseCpu(undefined)).toBeUndefined();
    for(const level of [0,1.5,12,'5'])expect(()=>parseCpu({...cpu,level})).toThrow();
    expect(()=>parseCpu({...cpu,humanFirst:1})).toThrow();
  });
  it('旧版の鬼と現在のレベル6を区別する',()=>{
    expect(parseCpu({...cpu,level:6})?.level).toBe(11);
    for (const level of [6,10,11] as const) {
      const config={...cpu,level};
      expect(deserialize(serialize({game:rv.newGame(),preferences:defaults,cpu:config})).cpu).toEqual(config);
      expect(deserializeSession(serializeSession({game:newGame(),preferences:defaultPreferences,cpu:config})).cpu).toEqual(config);
    }
  });
  it('将棋はAIの先手初手を戻さず、人間の手まで戻す',()=>{
    const play=(g:ReturnType<typeof newGame>)=>makeMove(g,chooseShogi(g.position,1,()=>.5));
    const first=play(newGame());
    expect(undoToHuman(first,'gote',undoMove)).toBe(first);
    const second=play(first);
    expect(undoToHuman(second,'gote',undoMove)).toEqual(first);
    expect(undoToHuman(play(second),'gote',undoMove)).toEqual(first);
    for(const game of [second,resign(second,'gote')]){
      const session={game,cpu,preferences:defaultPreferences};
      expect(deserializeSession(serializeSession(session))).toEqual(session);
    }
  });
  it('初心者でも目の前の駒を取れる。上級は金打ちで詰める',()=>{
    const board=Array<Piece|null>(81).fill(null);
    board[0]={kind:'K',color:'gote',promoted:false};
    board[18]={kind:'K',color:'sente',promoted:false};
    board[19]={kind:'P',color:'sente',promoted:false};
    board[10]={kind:'S',color:'gote',promoted:false};
    const p:Position={board,turn:'sente',hands:{sente:{...emptyHand(),G:1},gote:emptyHand()}};
    expect(chooseShogi(p,1,()=>0).to).toBe(10);
    board[10]=null;
    board[19]=null; // Remove the alternative mate by pawn promotion.
    for(const level of [3,4,5,6,7,8,9,10,11] as const){
      const move=chooseShogi(p,level);
      expect(move.type).toBe('drop');
      expect(makeMove(newGame(p),move).result?.reason).toBe('checkmate');
    }
    expect(getLegalMoves(p)).toContainEqual(chooseShogi(p,2));
  });
  it('オセロは自動パス後も人間が打つ前に復元',()=>{
    let g=rv.newGame();
    while(!g.position.passed && !g.position.ended)g=rv.makeMove(g,rv.legalMoves(g.position)[0]!);
    expect(g.position.passed).toBeTruthy();
    const human=g.position.passed!;
    const next=rv.makeMove(g,chooseReversi(g.position,1));
    const back=undoToHuman(next,human,rv.undo);
    expect(back.position.turn).toBe(human);
    expect(back.moves.length).toBeLessThan(g.moves.length);
    const session={game:next,cpu,preferences:defaults};
    expect(deserialize(serialize(session))).toEqual(session);
  });
  it('鬼の終盤の選択が通常ルールでの全探索と一致',()=>{
    let p=rv.initialPosition();
    while(p.board.filter(c=>!c).length>6) p=rv.playMove(p,rv.legalMoves(p)[0]!);
    const human=rv.other(p.turn);
    function solve(q:rv.Position):number {
      const counts=rv.score(q);
      if(q.ended)return counts[p.turn]-counts[human];
      const scores=rv.legalMoves(q).map(s=>solve(rv.playMove(q,s)));
      return q.turn===human?Math.min(...scores):Math.max(...scores);
    }
    expect(rv.legalMoves(p).length).toBeGreaterThan(1);
    for(const level of [1,2,3,4,5,6,7,8,9,10,11] as const){
      const s=chooseReversi(p,level);
      expect(rv.legalMoves(p)).toContain(s);
      if(level===11)expect(solve(rv.playMove(p,s))).toBe(solve(p));
    }
  });
});
