(async function () {
  const $ = id => document.getElementById(id);
  const SRC = [['insiders', 'Insider buying'], ['congress', 'Congress'], ['lobbying', 'Lobbying'], ['contracts', 'Federal contracts'], ['overlap', 'In two datasets']];
  const label = Object.fromEntries(SRC), color = s => `var(--${s})`;
  const esc = s => String(s).replace(/[&<>"]/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));
  const pct = (v, d = 1) => { if (v == null) return '–'; const r = +(v * 100).toFixed(d); return (r > 0 ? '+' : r < 0 ? '−' : '') + Math.abs(r).toFixed(d) + '%'; };
  const cash = v => '$' + Math.round(v).toLocaleString('en-US');
  const price = v => '$' + v.toLocaleString('en-US', { minimumFractionDigits: 2, maximumFractionDigits: 2 });
  const day = (d, y) => new Date(d + 'T12:00:00Z').toLocaleDateString('en-US', { month: 'short', day: 'numeric', year: y ? 'numeric' : undefined, timeZone: 'UTC' });

  let book, prices;
  try {
    if (window.SIM_DATA) ({ book, prices } = window.SIM_DATA);
    else [book, prices] = await Promise.all(['signals', 'prices'].map(f => fetch(`data/${f}.json`, { cache: 'no-cache' }).then(r => { if (!r.ok) throw r.status; return r.json(); })));
  } catch (e) { $('loading').textContent = "Data didn't load. Try refreshing."; return; }

  const dates = prices.dates, last = dates.length - 1;
  const S = { j: last, src: null, pick: null, m: 'diff', opts: { ...Sim.DEFAULTS }, sort: ['diff', -1], find: '', more: false, timer: null };
  let R, curves;
  const compute = () => {
    R = Sim.run(book.signals, prices, S.opts);
    curves = Object.fromEntries(SRC.map(([k]) => [k, R.series(k)])); curves.all = R.series(null);
    if (S.pick && !R.trades.some(t => t.s.id === S.pick)) S.pick = null;
  };
  const shown = t => !S.src || t.src === S.src;
  const live = () => R.trades.map(t => ({ t, v: t.at(S.j) })).filter(x => x.v);

  // ---- tooltip
  const tip = $('tip');
  const showTip = (html, x, y) => { tip.innerHTML = html; tip.hidden = false; const b = tip.getBoundingClientRect();
    tip.style.left = Math.max(8, Math.min(x + 14, innerWidth - b.width - 8)) + 'px'; tip.style.top = (y - b.height - 14 < 8 ? y + 18 : y - b.height - 14) + 'px'; };
  const hideTip = () => { tip.hidden = true; };

  // ---- scoreboard
  function score() {
    const e = curves.all[S.j], n = e.count;
    $('h-score').textContent = !n ? 'No picks yet.' :
      `${e.beat} of ${n} picks ${n === 1 ? 'is' : 'are'} beating the S&P 500. ` + (Math.abs(e.r - e.m) < .0005 ? "All together it's about even." : `All together it's ${(Math.abs(e.r - e.m) * 100).toFixed(1)} points ${e.r > e.m ? 'ahead' : 'behind'}.`);
    const lim = Math.max(.05, ...SRC.flatMap(([k]) => curves[k].map(p => Math.abs((p.r || 0) - (p.m || 0)))));
    const line = (k, name, c) => {
      const p = curves[k][S.j], d = p.r == null ? null : p.r - p.m, w = d == null ? 0 : Math.abs(d) / lim * 50;
      const bar = d == null ? '' : `<b class="${d < 0 ? 'down' : 'up'}" style="left:${d < 0 ? 50 - w : 50}%;width:${w}%"></b>`;
      return `<span>${k === 'all' ? '' : '<i></i>'}${name}</span><span class="bar">${bar}</span><span class="num">${pct(p.r)}</span><span class="num">${pct(p.m)}</span><span class="num main">${pct(d)}</span><span class="num">${p.count ? p.beat + ' of ' + p.count : '–'}</span>`;
    };
    if (!$('score').children.length) {
      $('score').innerHTML = `<div class="row labels"><span>Portfolio</span><span></span><span>Picks</span><span>S&amp;P 500</span><span>Difference</span><span>Beat it</span></div>` +
        SRC.map(([k]) => `<button type="button" class="row" data-k="${k}" style="--c:${color(k)}"></button>`).join('') + `<button type="button" class="row" data-k="all" style="--c:#d0d0d0"></button>`;
      $('score').onclick = ev => { const b = ev.target.closest('button'); if (!b) return; const k = b.dataset.k; S.src = k === 'all' || S.src === k ? null : k; draw(); };
    }
    for (const b of $('score').querySelectorAll('button')) { const k = b.dataset.k; b.innerHTML = line(k, k === 'all' ? 'All 4 together' : label[k], color(k)); b.setAttribute('aria-pressed', k === 'all' ? !S.src : S.src === k); }
  }

  // ---- dots: one lane per dataset, x = ahead or behind the fund
  let dots = {};
  function swarm() {
    const box = $('swarm'), W = box.clientWidth, small = W < 620, left = small ? 0 : 150, r = small ? 5 : 6, top = 26;
    const laneH = { insiders: small ? 170 : 150, congress: small ? 104 : 92, lobbying: small ? 66 : 54, contracts: small ? 66 : 54, overlap: small ? 66 : 54 };
    const lim = Math.min(.6, Math.ceil(Math.max(.1, ...R.trades.map(t => { const v = t.at(last); return Math.abs(v.r - v.m); })) * 10) / 10);
    const x = d => left + 14 + (Math.max(-lim, Math.min(lim, d)) + lim) / (2 * lim) * (W - left - 28);
    let y = top, H = top + SRC.reduce((a, [k]) => a + laneH[k], 0);
    let svg = box.querySelector('svg');
    if (!svg || box.dataset.w != W || box.dataset.lim != lim) {
      box.dataset.w = W; box.dataset.lim = lim; dots = {};
      let g = '';
      const step = small ? .2 : .1;
      for (let v = -lim; v <= lim + 1e-9; v += step) { const z = Math.abs(v) < 1e-9; g += `<line x1="${x(v)}" x2="${x(v)}" y1="${top}" y2="${H}" stroke="${z ? '#8a8a8a' : '#262626'}"/><text x="${x(v)}" y="14" text-anchor="middle">${z ? 'Same as S&amp;P' : pct(v, 0)}</text>`; }
      for (const [k, n] of SRC) { g += `<text class="lane" x="0" y="${small ? y + 15 : y + laneH[k] / 2 + 4}">${n}</text><line x1="0" x2="${W}" y1="${y + laneH[k]}" y2="${y + laneH[k]}" stroke="#2e2e2e"/>`; y += laneH[k]; }
      box.innerHTML = `<svg viewBox="0 0 ${W} ${H}" height="${H}" role="group" aria-label="Picks by how far ahead or behind the S&amp;P 500 they are"><g>${g}</g><g id="dots"></g></svg>`;
      svg = box.querySelector('svg');
    }
    const layer = svg.querySelector('#dots'), seen = new Set(); y = top;
    for (const [k] of SRC) {
      const lift = small ? 10 : 0, mid = y + lift + (laneH[k] - lift) / 2, half = (laneH[k] - lift) / 2 - r - 2, placed = [];
      for (const { t, v } of live().filter(q => q.t.src === k).sort((a, b) => a.v.r - a.v.m - b.v.r + b.v.m)) {
        const cx = x(v.r - v.m); let cy = mid;
        for (let n = 0; n < 80; n++) { const o = (n % 2 ? 1 : -1) * Math.ceil(n / 2) * r * .9; if (Math.abs(o) > half) { cy = mid; continue; } cy = mid + o; if (!placed.some(q => (q[0] - cx) ** 2 + (q[1] - cy) ** 2 < (2 * r) ** 2)) break; }
        placed.push([cx, cy]);
        const id = t.s.id; seen.add(id); let c = dots[id];
        if (!c) { c = dots[id] = document.createElementNS('http://www.w3.org/2000/svg', 'circle'); c.setAttribute('r', r); c.setAttribute('fill', color(k)); c.dataset.id = id; c.setAttribute('tabindex', '0'); c.setAttribute('role', 'button'); layer.append(c); }
        c.setAttribute('cx', cx); c.setAttribute('cy', cy); c.setAttribute('class', 'dot' + (shown(t) ? '' : ' off') + (S.pick === id ? ' on' : ''));
        c.setAttribute('aria-label', `${t.s.name}, ${label[k]}, ${pct(v.r - v.m)} against the S&P 500`);
      }
      y += laneH[k];
    }
    for (const id in dots) if (!seen.has(id)) { dots[id].remove(); delete dots[id]; }
  }
  const dotAt = ev => ev.target.closest && ev.target.closest('.dot');
  $('swarm').onpointermove = ev => { const c = dotAt(ev); if (!c || ev.pointerType === 'touch') return hideTip(); const t = R.trades.find(q => q.s.id === c.dataset.id), v = t.at(S.j); showTip(`<strong>${esc(t.s.name)}</strong> ${esc(t.t)}<br>Stock ${pct(v.r)}, S&amp;P ${pct(v.m)}`, ev.clientX, ev.clientY); };
  $('swarm').onpointerleave = hideTip;
  $('swarm').onclick = ev => { const c = dotAt(ev); if (c) { S.pick = c.dataset.id; draw(); } };
  $('swarm').onkeydown = ev => { const c = dotAt(ev); if (c && (ev.key === 'Enter' || ev.key === ' ')) { ev.preventDefault(); S.pick = c.dataset.id; draw(); } };

  // ---- small helpers for line charts
  function nice(lo, hi, n) { const s = [.005, .01, .02, .05, .1, .2, .25, .5, 1, 2].find(k => (hi - lo) / k <= n) || 5; const a = []; for (let v = Math.ceil(lo / s - 1e-9) * s; v <= hi + 1e-9; v += s) a.push(Math.abs(v) < 1e-9 ? 0 : v); return a; }
  const path = (pts, x, y) => pts.map((p, i) => (i ? 'L' : 'M') + x(p[0]).toFixed(1) + ' ' + y(p[1]).toFixed(1)).join('');

  function detail() {
    const list = live(); let hit = list.find(q => q.t.s.id === S.pick);
    if (!hit) { const c = list.filter(q => shown(q.t)).sort((a, b) => b.v.r - b.v.m - a.v.r + a.v.m)[0]; hit = c; }
    const el = $('detail'); if (!hit) { el.innerHTML = '<p>No picks yet. Hit play or drag the date forward.</p>'; return; }
    const { t, v } = hit, end = t.x >= 0 && S.j >= t.x ? t.x : S.j, A = [[t.i - .5, 0]], B = [[t.i - .5, 0]];
    for (let j = t.i; j <= end; j++) { const q = t.at(j); A.push([j, q.r]); B.push([j, q.m]); }
    el.innerHTML = `<div style="--c:${color(t.src)}"><h3>${esc(t.s.name)} (${esc(t.t)})</h3><p>${esc(t.s.why)}</p><p class="facts">Filing came out ${day(t.s.public)}. Bought ${day(dates[t.i], 1)} at ${price(t.open)}${v.closed ? `, sold ${day(dates[t.x], 1)}` : ', still holding'}. ${cash(S.opts.stake)} became ${cash(S.opts.stake * (1 + v.r))}. The S&amp;P would've been ${cash(S.opts.stake * (1 + v.m))}.</p></div><div class="plot" id="mini"></div>`;
    const box = $('mini'), W = box.clientWidth, H = 165, all = A.concat(B).map(p => p[1]), lo = Math.min(0, ...all), hi = Math.max(0, ...all), pad = Math.max(.01, (hi - lo) * .1);
    const R0 = 112, x = j => 42 + (j - t.i + .5) / Math.max(1, end - t.i + .5) * (W - 42 - R0), y = q => H - 20 - (q - lo + pad) / (hi - lo + 2 * pad) * (H - 32);
    let ya = y(A.at(-1)[1]), yb = y(B.at(-1)[1]); if (Math.abs(ya - yb) < 15) { const m = (ya + yb) / 2, s = ya <= yb ? 1 : -1; ya = m - 7.5 * s; yb = m + 7.5 * s; }
    const nm = t.t + ' ' + pct(A.at(-1)[1]);
    box.innerHTML = `<svg viewBox="0 0 ${W} ${H}" height="${H}" role="img" aria-label="${esc(t.s.name)} ${pct(v.r)} against S&P 500 ${pct(v.m)} since purchase">` +
      nice(lo - pad, hi + pad, 4).map(q => `<line x1="42" x2="${W - R0}" y1="${y(q)}" y2="${y(q)}" stroke="${q ? '#303030' : '#777'}"/><text x="36" y="${y(q) + 4}" text-anchor="end">${pct(q, 0)}</text>`).join('') +
      `<path d="${path(B, x, y)}" fill="none" stroke="#a8a8a8" stroke-width="2"/><path d="${path(A, x, y)}" fill="none" stroke="${color(t.src)}" stroke-width="2.5" stroke-linejoin="round"/>` +
      `<text x="${W - R0 + 8}" y="${ya + 4}" style="fill:var(--ink)">${esc(nm)}</text><text x="${W - R0 + 8}" y="${yb + 4}">S&amp;P ${pct(B.at(-1)[1])}</text><text x="42" y="${H - 2}">${day(dates[t.i])}</text><text x="${W - R0}" y="${H - 2}" text-anchor="end">${end > t.i ? day(dates[end]) : ''}</text></svg>`;
  }

  // ---- lines over time
  let geo;
  function lines() {
    const box = $('lines'), W = box.clientWidth, small = W < 620, H = small ? 300 : 340, RP = small ? 12 : 148, L = 46;
    const val = p => p.r == null ? null : S.m === 'diff' ? p.r - p.m : p.r;
    const sets = SRC.map(([k]) => [k, label[k], curves[k].map(val)]);
    if (S.m === 'r') sets.unshift(['spy', 'S&P 500', curves.all.map(p => p.m)]);
    const flat = sets.flatMap(s => s[2]).filter(v => v != null), lo = Math.min(0, ...flat), hi = Math.max(0, ...flat), pad = (hi - lo || .1) * .06;
    const x = j => L + (j - 1) / Math.max(1, last - 1) * (W - L - RP), y = v => 12 + (hi + pad - v) / (hi - lo + 2 * pad) * (H - 40);
    geo = { x, y, sets, L, W, RP, H };
    let g = nice(lo - pad, hi + pad, 6).map(v => `<line x1="${L}" x2="${W - RP}" y1="${y(v)}" y2="${y(v)}" stroke="${v ? '#262626' : '#8a8a8a'}"/><text x="${L - 8}" y="${y(v) + 4}" text-anchor="end">${pct(v, 0)}</text>`).join('');
    for (const [j, n] of months()) g += `<text x="${x(j)}" y="${H - 6}">${n}</text>`;
    const li = dates.findIndex(d => d >= book.liveFrom); if (li > 0) g += `<line x1="${x(li)}" x2="${x(li)}" y1="4" y2="${H - 24}" stroke="#8a8a8a" stroke-dasharray="3 4"/><text x="${x(li) + 5}" y="14">Live</text>`;
    const tags = [];
    for (const [k, n, a] of sets) {
      const pts = a.map((v, j) => [j, v]).filter(p => p[1] != null && p[0] <= S.j && p[0] > 0); if (!pts.length) continue;
      const dim = S.src && S.src !== k && k !== 'spy', c = k === 'spy' ? '#d0d0d0' : color(k), e = pts.at(-1);
      g += `<path d="${path(pts, x, y)}" fill="none" stroke="${c}" stroke-width="${S.src === k ? 3 : 2}" stroke-linejoin="round" opacity="${dim ? .22 : 1}"/><circle cx="${x(e[0])}" cy="${y(e[1])}" r="4" fill="${c}" opacity="${dim ? .22 : 1}"/>`;
      tags.push([y(e[1]), n, dim, x(e[0])]);
    }
    if (!small) { tags.sort((a, b) => a[0] - b[0]); for (let n = 0; n < 40; n++) for (let i = 1; i < tags.length; i++) if (tags[i][0] - tags[i - 1][0] < 15) { const m = (tags[i][0] + tags[i - 1][0]) / 2; tags[i - 1][0] = m - 7.6; tags[i][0] = m + 7.6; }
      for (const [ty, n, dim, tx] of tags) g += `<text x="${tx + 10}" y="${ty + 4}" style="fill:var(--ink)" opacity="${dim ? .35 : 1}">${esc(n)}</text>`; }
    box.innerHTML = `<svg viewBox="0 0 ${W} ${H}" height="${H}" role="img" aria-label="Each portfolio over time. The table below lists every pick.">${g}<line id="hair" y1="4" y2="${H - 24}" stroke="#777" visibility="hidden"/></svg>` +
      (small ? `<div class="keys">${sets.map(([k, n]) => `<span style="--c:${k === 'spy' ? '#d0d0d0' : color(k)}"><i></i>${esc(n)}</span>`).join('')}</div>` : '');
  }
  $('lines').onpointermove = ev => {
    const b = $('lines').getBoundingClientRect(), px = ev.clientX - b.left, { x, sets, L, W, RP } = geo, j = Math.max(1, Math.min(S.j, Math.round(1 + (px - L) / (W - L - RP) * (last - 1))));
    const h = $('hair'); h.setAttribute('x1', x(j)); h.setAttribute('x2', x(j)); h.setAttribute('visibility', 'visible');
    showTip(`<strong>${day(dates[j], 1)}</strong>` + sets.map(([k, n, a]) => [k, n, a[j]]).filter(q => q[2] != null).sort((p, q) => q[2] - p[2]).map(([k, n, v]) => `<div style="--c:${k === 'spy' ? '#d0d0d0' : color(k)}"><i></i>${esc(n)}<b>${pct(v)}</b></div>`).join(''), ev.clientX, ev.clientY);
  };
  $('lines').onpointerleave = () => { hideTip(); $('hair') && $('hair').setAttribute('visibility', 'hidden'); };
  const months = () => { const a = []; let m = ''; dates.forEach((d, j) => { if (j && d.slice(0, 7) !== m) { m = d.slice(0, 7); a.push([j, new Date(d + 'T12:00Z').toLocaleDateString('en-US', { month: 'short', timeZone: 'UTC' })]); } }); const k = Math.ceil(a.length / 8); return a.filter((_, i) => i % k === 0); };

  // ---- table
  const COLS = [['name', 'Company'], ['src', 'Dataset'], ['i', 'Bought'], ['state', 'Status'], ['r', 'Stock'], ['m', 'S&P 500'], ['diff', 'Difference']];
  function table() {
    const f = S.find.trim().toLowerCase(), key = { name: q => q.t.s.name.toLowerCase(), src: q => q.t.src, i: q => q.t.i, state: q => +q.v.closed, r: q => q.v.r, m: q => q.v.m, diff: q => q.v.r - q.v.m }[S.sort[0]];
    const list = live().filter(q => shown(q.t) && (!f || (q.t.s.name + ' ' + q.t.t).toLowerCase().includes(f))).sort((a, b) => { const p = key(a), q = key(b); return (p < q ? -1 : p > q ? 1 : 0) * S.sort[1]; });
    $('thead').innerHTML = COLS.map(([k, n]) => `<th scope="col"${S.sort[0] === k ? ` aria-sort="${S.sort[1] > 0 ? 'ascending' : 'descending'}"` : ''}><button type="button" data-k="${k}">${esc(n)}${S.sort[0] === k ? (S.sort[1] > 0 ? ' ↑' : ' ↓') : ''}</button></th>`).join('');
    const cut = S.more ? list : list.slice(0, 12);
    $('rows').innerHTML = cut.map(({ t, v }) => `<tr><td><button type="button" data-id="${esc(t.s.id)}">${esc(t.s.name)}</button><small>${esc(t.t)}</small></td><td><i style="--c:${color(t.src)}"></i>${label[t.src]}</td><td>${day(dates[t.i])}</td><td>${v.closed ? 'Sold ' + day(dates[t.x]) : 'Holding'}</td><td>${pct(v.r)}</td><td>${pct(v.m)}</td><td>${pct(v.r - v.m)}</td></tr>`).join('') || `<tr><td colspan="7">Nothing found.</td></tr>`;
    $('more').hidden = list.length <= 12; $('more').textContent = S.more ? 'Show fewer' : `Show all ${list.length}`;
  }
  $('thead').onclick = ev => { const b = ev.target.closest('button'); if (!b) return; const k = b.dataset.k; S.sort = [k, S.sort[0] === k ? -S.sort[1] : (k === 'name' || k === 'src' ? 1 : -1)]; table(); $('thead').querySelector(`[data-k=${k}]`).focus(); };
  $('rows').onclick = ev => { const b = ev.target.closest('button'); if (!b) return; S.pick = b.dataset.id; draw(); $('detail').scrollIntoView({ block: 'center', behavior: matchMedia('(prefers-reduced-motion:reduce)').matches ? 'auto' : 'smooth' }); };
  $('more').onclick = () => { S.more = !S.more; table(); };
  $('find').oninput = ev => { S.find = ev.target.value; table(); };

  // ---- date, playback, rules
  const fill = el => el.style.setProperty('--p', (el.value - el.min) / (el.max - el.min) * 100 + '%');
  function time() { $('scrub').value = S.j; fill($('scrub')); $('scrub').setAttribute('aria-valuetext', day(dates[S.j], 1)); $('date').textContent = day(dates[S.j], 1); $('mode').textContent = dates[S.j] < book.liveFrom ? 'Replay' : 'Live'; }
  function draw() { time(); score(); swarm(); detail(); lines(); if (!S.timer) table(); }
  const stop = () => { clearInterval(S.timer); S.timer = null; $('playicon').setAttribute('d', 'M4 2l10 6-10 6z'); $('play').setAttribute('aria-label', S.j >= last ? 'Play from the start' : 'Play'); table(); };
  $('play').onclick = () => { if (S.timer) return stop(); if (S.j >= last) S.j = 1; $('playicon').setAttribute('d', 'M3 2h4v12H3zM9 2h4v12H9z'); $('play').setAttribute('aria-label', 'Pause');
    S.timer = setInterval(() => { S.j++; draw(); if (S.j >= last) stop(); }, Math.max(60, Math.min(160, 11000 / last))); draw(); };
  $('scrub').max = last; $('scrub').oninput = ev => { if (S.timer) stop(); S.j = +ev.target.value; draw(); };
  $('ticks').innerHTML = months().map(([j, n]) => `<span style="left:${(j - 1) / Math.max(1, last - 1) * 100}%">${n}</span>`).join('');
  const fmt = { hold: v => v + ' days', stake: cash, cost: v => (+v).toFixed(2) + '%', maxShare: v => v >= 100 ? 'No limit' : v + '%' };
  const rules = () => { for (const k in fmt) { $(k).value = S.opts[k]; fill($(k)); $('o-' + k).textContent = fmt[k](S.opts[k]); } $('reset').hidden = Object.keys(fmt).every(k => S.opts[k] === Sim.DEFAULTS[k]); };
  for (const k in fmt) $(k).oninput = ev => { S.opts[k] = +ev.target.value; compute(); rules(); draw(); };
  $('reset').onclick = () => { S.opts = { ...Sim.DEFAULTS }; compute(); rules(); draw(); $('hold').focus(); };
  document.querySelector('.seg').onclick = ev => { const b = ev.target.closest('button'); if (!b) return; S.m = b.dataset.m; document.querySelectorAll('.seg button').forEach(q => q.setAttribute('aria-pressed', q === b)); lines(); };

  $('live').textContent = day(book.liveFrom, 1);
  const bad = Object.entries(book.status).filter(([, s]) => !s.ok).map(([k]) => (label[k] || 'Prices').toLowerCase());
  $('status').textContent = `Prices through ${day(dates[last], 1)}. Last checked ${day(book.updated.slice(0, 10), 1)}.` + (bad.length ? ` Didn't update last time: ${bad.join(', ')}.` : '');
  $('loading').hidden = true; $('app').hidden = false; compute(); rules(); draw();
  let w = innerWidth; addEventListener('resize', () => { if (innerWidth !== w) { w = innerWidth; draw(); } });
  if (document.fonts) document.fonts.ready.then(draw);
})();
