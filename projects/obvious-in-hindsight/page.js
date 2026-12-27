const $ = i => document.getElementById(i);
// extra bugs fixed out of 32, from Table 1 and the issue-only statement (N32)
const H = [['Exactly where the bug is', 1], ['50 words guessed from the bug report', 1], ['One piece of the tests', 10], ['All of the tests', 11.5], ['50 words on what should happen, from someone who saw the tests', 13.5]];
H.forEach(([t], i) => { const d = document.createElement('div'); d.className = 'h'; d.innerHTML = `<label for="g${i}">${t}</label><output id="o${i}">?</output><div class="t"><input type="range" id="g${i}" min="0" max="32" value="0"></div>`; $('g').append(d); const s = $('g' + i); s.oninput = () => { s.dataset.t = 1; $('o' + i).textContent = '+' + s.value; }; });
$('chk').onclick = () => {
  if ($('chk').dataset.done) { location.hash = ''; H.forEach((_, i) => { const t = $('g').children[i].querySelector('.t'); t.innerHTML = `<input type="range" id="g${i}" min="0" max="32" value="0">`; $('o' + i).textContent = '?'; const s = $('g' + i); s.oninput = () => { s.dataset.t = 1; $('o' + i).textContent = '+' + s.value; }; }); $('chk').dataset.done = ''; $('chk').textContent = 'Show me'; $('res').textContent = ''; $('key').style.display = 'none'; return; }
  let off = 0, n = 0, loc = null; H.forEach(([, v], i) => { const s = $('g' + i), g = +s.value, did = s.dataset.t; if (did) { off += Math.abs(g - v); n++; if (!i) loc = g; } const t = $('g').children[i].querySelector('.t'); t.innerHTML = `<div class="bar${i === 4 ? ' best' : ''}"><i></i>${did ? `<b style="left:calc(${g / 32 * 100}% - 1px)"></b>` : ''}</div>`; $('o' + i).textContent = '+' + v; requestAnimationFrame(() => requestAnimationFrame(() => t.querySelector('i').style.width = v / 32 * 100 + '%')); });
  $('key').style.display = n ? 'block' : 'none';
  $('res').textContent = (n ? `You were off by ${(off / n).toFixed(1)} on average. ` : '') + (loc > 5 ? "You bet on the location. It's worth almost nothing." : 'Knowing where the bug is helped with one.') + ' Knowing what should happen helped with 13.5.';
  $('chk').dataset.done = 1; $('chk').textContent = 'Try again';
};

// six real runs
let run = 0; const box = RUNS.map(([n]) => { const i = document.createElement('i'); i.title = n; $('runs').append(i); return i; }), N = RUNS[0][1].length;
function draw(prev) { let n = 0, f = 0; RUNS.forEach(([, s], i) => { const on = s[run] === '1', fl = prev != null && s[prev] !== s[run]; n += on; f += fl; box[i].className = (on ? 'on' : '') + (fl ? ' flip' : ''); }); $('score').textContent = n + ' of 64'; $('which').textContent = `Run ${run + 1} of ${N}` + (prev != null ? `, ${f} flipped` : ''); }
$('again').onclick = () => { const p = run; run = (run + 1) % N; draw(p); }; draw();
{ const c = RUNS.map(([, s]) => [...s].filter(k => k === '1').length), some = c.filter(k => k && k < N).length; $('luck').textContent = `${c.filter(k => k === N).length} bugs got fixed every time, ${c.filter(k => !k).length} never did, and ${some} depended on luck.`; }

// 236 requirements
const KIND = { I: 'In the bug report', R: 'You could have figured it out', C: 'Could have gone either way', A: 'Pretty much arbitrary' }, W = ['', 'Claude', 'Gemma'], V = ["didn't guess it", 'got close', 'guessed it']; let who = 1, pick = null; const dots = [];
Object.keys(KIND).forEach(k => { const d = document.createElement('div'); d.innerHTML = `<h3>${KIND[k]}<span id="r${k}"></span></h3><div class="d"></div>`; $('reqs').append(d); REQS.forEach((r, i) => { if (r[0] !== k) return; const b = document.createElement('button'); b.ariaLabel = r[3]; b.onpointerenter = b.onfocus = b.onclick = () => tell(i); d.lastChild.append(b); dots[i] = b; }); });
function tell(i) { if (pick != null) dots[pick].classList.remove('on'); pick = i; dots[i].classList.add('on'); const r = REQS[i]; $('say').innerHTML = '<p></p><p></p>'; $('say').children[0].textContent = r[3]; $('say').children[1].textContent = `From ${r[4].replace(/_/g, ' ')}. ` + [1, 2].map(w => r[w] < 0 ? `${W[w]} skipped this one` : `${W[w]} ${V[r[w]]}`).join(', ') + '.'; }
function reqs() { Object.keys(KIND).forEach(k => { let s = 0, n = 0; REQS.forEach((r, i) => { if (r[0] !== k) return; const v = r[who]; dots[i].className = (v === 2 ? 'y' : v === 1 ? 'p' : '') + (i === pick ? ' on' : ''); if (v >= 0) { s += v / 2; n++; } }); $('r' + k).textContent = Math.round(100 * s / n) + '%'; }); }
[...$('who').children].forEach(b => b.onclick = () => { who = +b.dataset.w; [...$('who').children].forEach(q => q.setAttribute('aria-pressed', q === b)); reqs(); }); reqs();
tell(REQS.findIndex(r => r[3].startsWith('Empty FORCE_COLOR')));

// 50 words
const F = ['f1', 'f2', 'f3'].map($), txt = () => F.map(t => t.value.trim()).filter(Boolean).map(s => /[.!?]$/.test(s) ? s : s + '.').join(' ');
const cnt = () => { const n = txt().split(/\s+/).filter(Boolean).length; $('cnt').textContent = `${n} of 50 words`; $('cnt').className = n > 50 ? 'over' : ''; $('cp').disabled = !n; }; F.forEach(t => t.oninput = cnt); cnt();
$('cp').onclick = async () => { try { await navigator.clipboard.writeText(txt()); $('cp').textContent = 'Copied'; } catch (e) { $('cp').textContent = "Couldn't copy"; } setTimeout(() => $('cp').textContent = 'Copy', 1400); };
