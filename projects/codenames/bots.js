// The codemaster and guesser from the 2019 paper (Algorithms 1 and 2).
(function (root) {
  function load(W) {
    const board = W.board.split(' '), clues = W.clues.split(' '), n = board.length;
    const dec = s => typeof atob === 'function' ? Uint8Array.from(atob(s), c => c.charCodeAt(0)) : new Uint8Array(Buffer.from(s, 'base64'));
    const g = dec(W.glove), w = dec(W.wordnet);
    // distances: lower is closer. WordNet path similarity is 1 / (steps + 1)
    return { board, clues, n, glove: (c, b) => g[c * n + b] / 200, wordnet: (c, b) => 1 - 1 / (w[c * n + b] + 1) };
  }
  // cards: [{ w: word index, t: 'red' | 'blue' | 'gray' | 'black', up: turned over }]
  // Best clue: covers the most red words that are closer than every bad word and closer than the limit t.
  function clue(M, cards, limit, used) {
    const red = cards.filter(c => c.t === 'red' && !c.up), bad = cards.filter(c => c.t !== 'red' && !c.up); let best = null;
    for (let c = 0; c < M.clues.length; c++) {
      if (used && used.has(c)) continue;
      const wall = Math.min(...bad.map(b => M.glove(c, b.w)));
      const near = red.map(r => ({ r, d: M.glove(c, r.w) })).sort((a, b) => a.d - b.d), ok = near.filter(x => x.d < wall && x.d < limit);
      if (!ok.length) continue;
      const far = ok[ok.length - 1].d;
      if (!best || ok.length > best.n || (ok.length === best.n && far < best.far)) best = { c, n: ok.length, far, wall, words: ok.map(x => x.r) };
    }
    if (!best) { // nothing under the limit: take the safest single word
      for (let c = 0; c < M.clues.length; c++) { if (used && used.has(c)) continue; const wall = Math.min(...bad.map(b => M.glove(c, b.w))); for (const r of red) { const d = M.glove(c, r.w); if (!best || d - wall < best.gap) best = { c, n: 1, far: d, wall, words: [r], gap: d - wall }; } }
    }
    return best;
  }
  const guess = (M, cards, c, brain) => { let b = null, d = 99; for (const k of cards) { if (k.up) continue; const x = M[brain](c, k.w); if (x < d) { d = x; b = k; } } return b; };
  function deal(M, rnd) {
    const p = [...Array(M.n).keys()]; for (let i = p.length - 1; i > 0; i--) { const j = Math.floor(rnd() * (i + 1)); [p[i], p[j]] = [p[j], p[i]]; }
    const t = [...Array(8).fill('red'), ...Array(7).fill('blue'), ...Array(9).fill('gray'), 'black']; for (let i = 24; i > 0; i--) { const j = Math.floor(rnd() * (i + 1)); [t[i], t[j]] = [t[j], t[i]]; }
    return p.slice(0, 25).map((w, i) => ({ w, t: t[i], up: false }));
  }
  const state = cards => { const left = k => cards.filter(c => c.t === k && !c.up).length; return cards.some(c => c.t === 'black' && c.up) || !left('blue') ? 'lost' : !left('red') ? 'won' : ''; };
  function game(M, brain, limit, rnd) {
    const cards = deal(M, rnd), used = new Set(); let turns = 0;
    while (!state(cards) && turns < 25) { turns++; const c = clue(M, cards, limit, used); used.add(c.c); for (let i = 0; i < c.n; i++) { const k = guess(M, cards, c.c, brain); k.up = true; if (k.t !== 'red' || state(cards)) break; } }
    return { won: state(cards) === 'won', turns };
  }
  const B = { load, clue, guess, deal, state, game };
  if (typeof module !== 'undefined') module.exports = B; else root.Bots = B;
})(this);
