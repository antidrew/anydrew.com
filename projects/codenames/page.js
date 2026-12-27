const $ = i => document.getElementById(i), M = Bots.load(WORDS); let cards, used, cur, left, over, botting = false, fresh, last;
const wd = c => M.board[c.w], COL = { red: 'red', blue: 'blue', gray: 'nobody\'s', black: 'the assassin' };
function start() { cards = Bots.deal(M, Math.random); used = new Set(); over = ''; botting = false; $('board').innerHTML = ''; cards.forEach(c => { const b = document.createElement('button'); b.textContent = wd(c); b.onclick = () => { if (!botting) pick(c); }; c.el = b; $('board').append(b); }); turn("Eight words are red. Find them from the clues. Hit the black one and it's over."); }
function turn(m) { cur = Bots.clue(M, cards, $('risk').value / 100, used); left = cur.n; fresh = true; $('msg').textContent = m || ''; draw(); }
function draw() { cards.forEach(c => { c.el.className = c.t + (c.up ? ' up' : ''); c.el.disabled = c.up || !!over; }); $('clue').innerHTML = over ? (over === 'won' ? 'Won' : 'Lost') : `${M.clues[cur.c]} <span>${cur.n}</span>`; $('bot').disabled = !!over || botting; $('risk').disabled = !!over; if (!over) line(); }
function pick(c) {
  if (c.up || over) return; c.up = true; fresh = false; over = Bots.state(cards); const red = cards.filter(k => k.t === 'red' && !k.up).length;
  if (over) { cards.forEach(k => k.up = true); used.add(cur.c); $('msg').textContent = over === 'won' ? `Got all eight in ${used.size} clue${used.size > 1 ? 's' : ''}.` : c.t === 'black' ? `${wd(c)} was the assassin.` : 'All the blue words are out.'; botting = false; return draw(); }
  if (c.t !== 'red') { used.add(cur.c); botting = false; return turn(`${wd(c)} was ${COL[c.t]}. New clue, ${red} to go.`); }
  if (--left === 0) { used.add(cur.c); botting = false; return turn(`${wd(c)} was red. New clue, ${red} to go.`); }
  $('msg').textContent = `${wd(c)} was red. ${left} more for this clue.`; draw();
}
$('bot').onclick = () => { botting = true; draw(); const step = () => { if (!botting) return; pick(Bots.guess(M, cards, cur.c, 'glove')); if (botting) setTimeout(step, 650); else draw(); }; step(); };
$('new').onclick = start; $('key').onclick = () => $('key').setAttribute('aria-pressed', $('board').classList.toggle('key'));
$('risk').oninput = () => { if (fresh && !botting) turn($('msg').textContent); };

// words along a line, by distance from the clue
function line() {
  const L = $('line'), W = L.clientWidth, H = L.clientHeight; L.innerHTML = '<div class="ax"></div>'; const live = cards.filter(c => !c.up).map(c => ({ c, d: M.glove(cur.c, c.w) })).sort((a, b) => a.d - b.d), lo = live[0].d - .03, hi = live.at(-1).d + .03, X = d => 30 + (d - lo) / (hi - lo) * (W - 70), up = [], dn = [];
  const s = document.createElement('div'); s.className = 'stop'; s.style.left = X(cur.wall) + 'px'; L.append(s);
  for (const { c, d } of live) { const e = document.createElement('span'), r = c.t === 'red'; e.textContent = wd(c); e.className = c.t + (cur.words.includes(c) ? ' hit' : ''); L.append(e); const w = e.offsetWidth / 2 + 5, x = Math.max(w, Math.min(W - w, X(d))), rows = r ? up : dn; let k = 0; while (rows[k] > x - w) k++; rows[k] = x + w; e.style.left = x + 'px'; e.style.top = (r ? H / 2 - 30 - k * 25 : H / 2 + 10 + k * 25) + 'px'; }
  $('cap').textContent = `"${M.clues[cur.c]}" for ${cur.words.map(wd).join(', ')}`;
}

// 100 games each
const brains = ['glove', 'wordnet']; brains.forEach((_, i) => { for (let k = 0; k < 100; k++) $('g' + i).append(document.createElement('i')); });
$('run').onclick = () => { $('run').disabled = true; [0, 1].forEach(i => { [...$('g' + i).children].forEach(e => e.className = ''); $('r' + i).textContent = ''; }); const w = [0, 0]; let k = 0; (function go() { const t = performance.now(); while (k < 100 && performance.now() - t < 24) { brains.forEach((b, i) => { const g = Bots.game(M, b, .5, Math.random); w[i] += g.won; $('g' + i).children[k].className = g.won ? 'w' : 'l'; }); k++; } w.forEach((n, i) => $('r' + i).textContent = `${n} of ${k} won`); if (k < 100) requestAnimationFrame(go); else { $('run').disabled = false; $('run').textContent = 'Play 100 more'; } })(); };
start(); addEventListener('resize', () => over || line()); document.fonts.ready.then(() => over || line());
new IntersectionObserver((e, o) => { if (e[0].isIntersecting) { o.disconnect(); $('run').click(); } }, { threshold: .6 }).observe($('two'));
