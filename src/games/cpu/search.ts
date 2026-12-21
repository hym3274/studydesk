/** Scores are always relative to the root player. A pass can leave the
 * same player on move, so alternating signs by depth would be incorrect. */
export interface SearchRules<P,M> {
  moves(position:P): M[];
  play(position:P, move:M): P;
  maximizing(position:P): boolean;
  evaluate(position:P): number;
  terminal(position:P): number | undefined;
  priority(position:P, move:M): number;
  key?(position:P): string;
}

export function search<P,M>(root:P, rules:SearchRules<P,M>, maxDepth:number, budgetMs:number): M {
  const deadline = performance.now() + budgetMs;
  const expired = Symbol('deadline');
  const ordered = (p:P) => rules.moves(p).map(move => ({move, rank:rules.priority(p,move)}))
    .sort((a,b) => b.rank - a.rank).map(item => item.move);
  const choices = ordered(root);
  if (!choices.length) throw new Error('合法手がありません');
  let best: M = choices[0]!;
  const cache = new Map<string,{depth:number;score:number;bound:'lower'|'upper'|'exact'}>();
  function visit(p:P, depth:number, alpha:number, beta:number): number {
    if (performance.now() >= deadline) throw expired;
    const terminal = rules.terminal(p);
    if (terminal !== undefined) return terminal;
    if (!depth) return rules.evaluate(p);
    const key = rules.key?.(p);
    const cached = key && cache.get(key);
    if (cached && cached.depth >= depth) {
      if (cached.bound==='exact') return cached.score;
      if (cached.bound==='lower') alpha=Math.max(alpha,cached.score);
      else beta=Math.min(beta,cached.score);
      if (alpha>=beta) return cached.score;
    }
    const low = alpha, high = beta;
    const maximizing = rules.maximizing(p);
    let value = maximizing ? -Infinity : Infinity;
    for (const move of ordered(p)) {
      const score = visit(rules.play(p,move),depth-1,alpha,beta);
      if (maximizing) { value = Math.max(value,score); alpha = Math.max(alpha,value); }
      else { value = Math.min(value,score); beta = Math.min(beta,value); }
      if (alpha >= beta) break;
    }
    // A cutoff is a bound, not an exact score.
    if (key && cache.size < 50000) {
      cache.set(key,{depth,score:value,bound:value<=low?'upper':value>=high?'lower':'exact'});
    }
    return value;
  }

  // Commit only complete iterations, with the previous winner searched first.
  for (let depth=1; depth<=maxDepth; depth++) {
    let top = -Infinity, next = best;
    try {
      for (const move of choices) {
        const score = visit(rules.play(root,move),depth-1,top,Infinity);
        if (score > top) { top = score; next = move; }
      }
    } catch (error) {
      if (error !== expired) throw error;
      break;
    }
    best = next;
    choices.splice(choices.indexOf(best),1);
    choices.unshift(best);
  }
  return best;
}
