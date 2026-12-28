const $ = i => document.getElementById(i), G = Goggle, esc = s => s.replace(/&/g, '&amp;').replace(/</g, '&lt;');
const still = matchMedia('(prefers-reduced-motion:reduce)').matches, INK = '#111', RED = '#e4002b', BLUE = '#0000ee';
const mc = document.createElement('canvas').getContext('2d'), cache = new Map();
const css = f => `${f.italic ? 'italic ' : ''}${f.bold ? '700 ' : '400 '}${f.size * 1.5}px Inter, sans-serif`;
const measure = (w, f) => { const k = f.size + (f.bold ? 'b' : '') + (f.italic ? 'i' : '') + w; let m = cache.get(k); if (!m) { mc.font = css(f); cache.set(k, m = { w: mc.measureText(w).width, a: f.size * 1.38, d: f.size * .42 }); } return m; };
function canvas(c) { const D = Math.min(2, devicePixelRatio || 1), w = c.clientWidth, h = c.clientHeight; if (c.width !== Math.round(w * D) || c.height !== Math.round(h * D)) { c.width = Math.round(w * D); c.height = Math.round(h * D); } const x = c.getContext('2d'); x.setTransform(D, 0, 0, D, 0, 0); x.clearRect(0, 0, w, h); x.textBaseline = 'alphabetic'; return [x, w, h, D]; }
const put = (x, d, dy = 0) => { x.font = css(d.font); const y = d.y + d.font.size * 1.38 - dy; x.fillText(d.word, d.x, y); if (d.link) x.fillRect(d.x, y + 2.5, d.w, 1.5); };

// ---- the browser ----
const HOME = 'https://anydrew.com/projects/goggle-chrome/web/', P = $('page');
const S = { url: HOME, past: [], mode: '3d', scroll: 0, view: { list: [], height: 0 }, boxes: [], t: still ? 1 : 0, yaw: -.5, pitch: .36, hover: null, near: false, load: 0 };
const wide = () => Math.min(P.clientWidth, 800); // same width as the Python window
const max = () => Math.max(0, S.view.height - P.clientHeight);

async function open(address, back) {
  const n = ++S.load; let body, url = address.trim();
  try {
    G.parseURL(url); const u = new URL(url), ours = u.hostname === 'anydrew.com';
    const r = await fetch(ours ? u.pathname + u.search : u.href, { credentials: 'omit' }); if (!r.ok) throw new Error('The server said ' + r.status); body = await r.text();
    if (ours && r.redirected) url = 'https://anydrew.com' + new URL(r.url).pathname;
  } catch (e) { body = `<title>Can't open this page</title><h1>Can't open this page</h1><p>${e instanceof TypeError ? "Most sites don't let a web page read them, and this browser is inside a web page. The Python one doesn't have that problem." : esc(e.message)}</p><p><a href="${HOME}">Start</a></p>`; }
  if (n !== S.load) return;
  if (!back && S.shown) S.past.push(S.shown); S.shown = S.url = url; $('addr').value = url; $('back').disabled = !S.past.length; $('html').value = body; S.scroll = 0; build();
}
function build() {
  const t0 = performance.now(), tree = G.parse($('html').value); S.view = G.layout(tree, wide(), measure); const ms = performance.now() - t0;
  let tags = 0; const count = n => { if (n.tag) { tags++; n.kids.forEach(count); } }; count(tree);
  const title = G.find(tree, 'title'); $('title').textContent = title?.kids[0]?.text || $('addr').value || 'Untitled';
  $('stats').textContent = `${tags.toLocaleString('en-US')} tags, ${S.view.list.length.toLocaleString('en-US')} words, ${ms < 1 ? 'under 1' : Math.round(ms)} ms`;
  boxes(tree); S.hover = null; path(); S.scroll = Math.min(S.scroll, max()); wake();
}
// one box per tag. Inline tags get one per line, like in a real browser
function boxes(tree) {
  const at = new Map(), W = wide(), deep = new Map(), H = Math.max(S.view.height, P.clientHeight); S.depth = 1;
  for (const d of S.view.list) d.up.forEach((n, i) => { const block = i < 2 || G.OWN.includes(n.tag) || d.up.slice(i + 1).some(q => G.OWN.includes(q.tag)), key = block ? 0 : d.line; let m = at.get(n); if (!m) at.set(n, m = new Map()); let b = m.get(key); if (!b) m.set(key, b = { n, z: i + 1, block, x0: 1e9, y0: 1e9, x1: 0, y1: 0, words: [] }); b.x0 = Math.min(b.x0, d.x); b.y0 = Math.min(b.y0, d.y); b.x1 = Math.max(b.x1, d.x + d.w); b.y1 = Math.max(b.y1, d.y + d.h); if (i === d.up.length - 1) b.words.push(d); S.depth = Math.max(S.depth, i + 1); deep.set(n, Math.max(deep.get(n) || 0, d.up.length - 1 - i)); });
  S.boxes = [...at.values()].flatMap(m => [...m.values()]).sort((a, b) => a.z - b.z);
  for (const b of S.boxes) { if (b.z === 1) Object.assign(b, { x0: 0, y0: 0, x1: W, y1: H }); else if (b.z === 2) Object.assign(b, { x0: 5, y0: 5, x1: W - 5, y1: H - 5 }); else { const p = Math.min(6, 1.5 + 1.5 * deep.get(b.n)); b.x0 -= b.block ? 5 : 2; b.x1 = b.block ? W - 9 : b.x1 + 2; b.y0 -= p; b.y1 += p; } }
}
const ease = t => t * t * (3 - 2 * t);
// turn the page, then zoom so the whole thing fits in the window
function cam() {
  const e = ease(S.t), a = S.yaw * e, b = S.pitch * e, W = wide(), w = P.clientWidth, h = P.clientHeight, g = Math.min(38, 230 / S.depth) * e, c = { ca: Math.cos(a), sa: Math.sin(a), cb: Math.cos(b), sb: Math.sin(b), s: 1, px: W / 2, py: h / 2, cx: W / 2, cy: h / 2, g, mid: S.depth / 2 };
  if (!e) return c;
  const q = [0, S.depth].flatMap(z => { const m = plane(c, z); return [[0, 0], [W, 0], [0, h], [W, h]].map(([x, y]) => spot(m, x, y)); }), X = q.map(v => v[0]), Y = q.map(v => v[1]), x0 = Math.min(...X), x1 = Math.max(...X), y0 = Math.min(...Y), y1 = Math.max(...Y), fit = Math.min(w * .93 / (x1 - x0), h * .92 / (y1 - y0));
  c.s = 1 + (fit - 1) * e; c.cx = W / 2 + (w / 2 - W / 2) * e - c.s * ((x0 + x1) / 2 - W / 2) * e; c.cy = h / 2 - c.s * ((y0 + y1) / 2 - h / 2) * e; return c;
}
// where the point (0,0) of layer z lands on the screen, and how x and y stretch
function plane(c, z) { const d = (z - c.mid) * c.g, A = c.s * c.ca, B = c.s * c.sa * c.sb, D = c.s * c.cb; return [A, B, 0, D, c.cx - A * c.px + c.s * d * c.sa, c.cy - B * c.px - D * c.py - c.s * d * c.ca * c.sb]; }
const spot = (m, x, y) => [m[0] * x + m[4], m[1] * x + m[3] * y + m[5]];
function draw() {
  const [x, w, h, D] = canvas(P);
  if (!S.t) { for (const d of S.view.list) if (d.y < S.scroll + h && d.y + d.h > S.scroll) { x.fillStyle = d.link ? BLUE : INK; put(x, d, S.scroll); } return; }
  const c = cam(), al = Math.min(1, S.t * 2.5), quad = (f, ...p) => { x.fillStyle = x.strokeStyle = f; x.beginPath(); p.forEach((q, i) => x[i ? 'lineTo' : 'moveTo'](...q)); x.closePath(); x.fill(); x.stroke(); }; x.lineWidth = .7;
  for (const b of S.boxes) {
    const y0 = Math.max(0, b.y0 - S.scroll), y1 = Math.min(h, b.y1 - S.scroll); if (y1 <= y0) continue;
    const lo = plane(c, b.z - 1), hi = plane(c, b.z), link = b.n.tag === 'a', on = S.hover && S.hover.n === b.n, side = link || on ? RED : INK, face = on ? '#ffd9de' : b.z === 1 ? INK : b.z === 2 ? RED : '#fff';
    x.setTransform(D, 0, 0, D, 0, 0); x.globalAlpha = al;
    const sx = c.sa > 0 ? b.x0 : b.x1, sy = c.sb > 0 ? y1 : y0;
    quad(side, spot(lo, sx, y0), spot(hi, sx, y0), spot(hi, sx, y1), spot(lo, sx, y1)); quad(b.z === 2 ? '#8f001b' : link || on ? '#b00021' : '#3a3a38', spot(lo, b.x0, sy), spot(hi, b.x0, sy), spot(hi, b.x1, sy), spot(lo, b.x1, sy));
    x.setTransform(...hi.map(v => v * D)); x.fillStyle = face; x.fillRect(b.x0, y0, b.x1 - b.x0, y1 - y0); if (b.z > 2) { x.strokeStyle = INK; x.lineWidth = 1; x.strokeRect(b.x0, y0, b.x1 - b.x0, y1 - y0); }
    x.globalAlpha = 1; x.save(); x.beginPath(); x.rect(b.x0, y0, b.x1 - b.x0, y1 - y0); x.clip(); for (const d of b.words) { x.fillStyle = d.link ? BLUE : b.z < 3 && S.t > .3 ? '#fff' : INK; put(x, d, S.scroll); } x.restore();
  }
  x.setTransform(D, 0, 0, D, 0, 0);
}
// what's under the mouse, front to back
function hit(px, py) {
  if (!S.t) { const y = py + S.scroll, d = S.view.list.find(d => px >= d.x && px < d.x + d.w && y >= d.y && y < d.y + d.h); return d ? { n: d.up.at(-1), up: d.up, link: d.link } : null; }
  const c = cam(); for (let i = S.boxes.length - 1; i >= 0; i--) { const b = S.boxes[i], m = plane(c, b.z), x = (px - m[4]) / m[0], y = (py - m[5] - m[1] * x) / m[3] + S.scroll; if (x >= b.x0 && x <= b.x1 && y >= Math.max(S.scroll, b.y0) && y <= Math.min(S.scroll + P.clientHeight, b.y1)) { const d = S.view.list.find(d => d.up.includes(b.n)); return { n: b.n, up: d.up.slice(0, d.up.indexOf(b.n) + 1), link: d.up.slice(0, d.up.indexOf(b.n) + 1).reverse().find(n => n.tag === 'a')?.attrs.href }; } }
  return null;
}
function path() { $('path').textContent = S.hover ? S.hover.up.map(n => n.tag).join(' > ') + (S.hover.link ? '  ' + S.hover.link : '') : S.mode === '3d' ? 'Drag to turn it' : ''; P.classList.toggle('link', !!S.hover?.link); }
let raf = 0, last = 0, grab = null, sway = 0;
const wake = () => { if (!raf) { last = performance.now(); raf = requestAnimationFrame(tick); } };
function tick(now) { raf = 0; const dt = Math.min(.05, (now - last) / 1000), to = S.mode === '3d' ? 1 : 0; last = now; S.t = still ? to : to > S.t ? Math.min(1, S.t + dt / .9) : Math.max(0, S.t - dt / .5); const idle = S.mode === '3d' && !still && !grab && !S.touched && S.near; if (idle) { sway += dt; S.yaw = -.5 + Math.sin(sway * .5) * .16; } draw(); if (S.t !== to || idle) raf = requestAnimationFrame(tick); }
new IntersectionObserver(e => { S.near = e[0].isIntersecting; if (S.near) wake(); }).observe(P);
function mode(m) { S.mode = m; document.querySelectorAll('#mode button').forEach(b => b.setAttribute('aria-pressed', b.dataset.m === m)); $('view').className = m === 'html' ? 'html' : ''; P.classList.toggle('d3', m === '3d'); S.hover = null; build(); }
document.querySelectorAll('#mode button').forEach(b => b.onclick = () => mode(b.dataset.m));
const follow = link => { let u; try { u = new URL(link, S.url).href; } catch { u = link; } open(u); };
const by = n => { S.scroll = Math.max(0, Math.min(max(), S.scroll + n)); wake(); };
const where = e => { const r = P.getBoundingClientRect(); return [e.clientX - r.left, e.clientY - r.top]; };
P.onpointerdown = e => { grab = { x: e.clientX, y: e.clientY, yaw: S.yaw, pitch: S.pitch, sc: S.scroll, far: 0 }; if (S.mode === '3d') { S.touched = true; if (e.pointerType === 'mouse') P.setPointerCapture(e.pointerId); P.classList.add('on'); } };
P.onpointermove = e => { if (grab && e.buttons) { const dx = e.clientX - grab.x, dy = e.clientY - grab.y; grab.far = Math.max(grab.far, Math.hypot(dx, dy)); if (S.mode === '3d' && grab.far > 4) { S.yaw = Math.max(-1.15, Math.min(1.15, grab.yaw + dx * .006)); if (e.pointerType === 'mouse') S.pitch = Math.max(-1.1, Math.min(1.1, grab.pitch + dy * .006)); wake(); } return; } const h = hit(...where(e)); if (h?.n !== S.hover?.n || h?.link !== S.hover?.link) { S.hover = h; path(); if (S.t) wake(); } };
P.onpointerup = e => { const d = grab; grab = null; P.classList.remove('on'); if (d && d.far < 6) { const h = hit(...where(e)); if (h?.link) follow(h.link); } };
P.onpointercancel = () => { grab = null; P.classList.remove('on'); }; P.onpointerleave = () => { if (!grab && S.hover) { S.hover = null; path(); wake(); } };
P.addEventListener('wheel', e => { if (e.ctrlKey) return; if (e.deltaY > 0 ? S.scroll < max() - 1 : S.scroll > 0) { e.preventDefault(); by(e.deltaMode ? e.deltaY * 30 : e.deltaY); } }, { passive: false });
let ty = null; P.addEventListener('touchstart', e => ty = e.touches[0].clientY, { passive: true });
P.addEventListener('touchmove', e => { const y = e.touches[0].clientY, d = ty - y; ty = y; if (d > 0 ? S.scroll < max() - 1 : S.scroll > 0) { if (e.cancelable) e.preventDefault(); by(d); } }, { passive: false });
P.onkeydown = e => { const n = { ArrowDown: 60, ArrowUp: -60 }[e.key], a = { ArrowLeft: -.12, ArrowRight: .12 }[e.key]; if (n) { e.preventDefault(); by(n); } if (a && S.mode === '3d') { e.preventDefault(); S.touched = true; S.yaw = Math.max(-1.15, Math.min(1.15, S.yaw + a)); wake(); } };
$('html').oninput = build; $('back').onclick = () => S.past.length && open(S.past.pop(), true); $('go').onsubmit = e => { e.preventDefault(); const v = $('addr').value.trim(); open(v.includes('://') ? v : 'https://' + v); $('addr').blur(); };

const BUGS = [
  ['Gaps before commas', 'It puts a space between any two words, even when there isn\'t one.', '<p>This is <b>bold</b>, and this is <i>italic</i>.</p>'],
  ['A stray > eats words', 'It thinks everything before a > is a tag, so the sentence starts late.', '<p>Everyone knows 5 > 3 is true.</p>'],
  ['Code loses its line breaks', "It doesn't know <pre>, so spaces and new lines get squashed.", '<pre>\nfor i in range(3):\n    print(i)\n</pre>'],
  ['Headings swallow the page', 'Forget to close one and everything after it is a heading too.', '<h1>Oops\n<p>I should be a normal paragraph.</p>\n<p>So should I.</p>'],
];
BUGS.forEach(([t, p, h]) => { const d = document.createElement('div'); d.innerHTML = `<h3>${esc(t)}</h3><p>${esc(p)}</p>`; const b = document.createElement('button'); b.textContent = 'Try it'; b.onclick = () => { S.load++; $('html').value = h; $('addr').value = ''; S.url = HOME; S.scroll = 0; mode('html'); $('app').scrollIntoView({ behavior: still ? 'auto' : 'smooth', block: 'start' }); }; d.append(b); $('bugs').append(d); });

// ---- the Python next to each part ----
const paint = s => s.split('\n').map(l => l.replace(/("""|f?"(?:[^"\\]|\\.)*"|f?'(?:[^'\\]|\\.)*')|(#.*)|\b(def|class|return|if|elif|else|for|in|while|not|and|or|import|from|try|except|as|with|assert|break|lambda|True|False|None|is)\b|([&<])/g, (m, str, com, key, h) => str ? `<u>${esc(str)}</u>` : com ? `<i>${esc(com)}</i>` : key ? `<b>${key}</b>` : esc(h))).join('\n');
function snip(file, start) { const L = CODE[file].split('\n'), i = L.findIndex(l => l.trim().startsWith(start)), pad = L[i].search(/\S/); let j = i + 1; while (j < L.length && (!L[j].trim() || L[j].search(/\S/) > pad)) j++; return L.slice(i, j).map(l => l.slice(pad)).join('\n').trimEnd(); }
document.querySelectorAll('.py').forEach(d => { const [f, s] = d.dataset.c.split('|'); d.dataset.f = f; d.innerHTML = `<pre tabindex="0">${paint(snip(f, s))}</pre>`; });
{ const F = Object.entries(CODE), rows = []; F.forEach(([f, t]) => { const c = document.createElement('div'); c.innerHTML = `<p title="${f}">${f.replace('.py', '')}</p>`; t.split('\n').forEach((l, k) => { const r = document.createElement('div'), n = l.trim().length, a = l.length - l.trimStart().length; r.innerHTML = n ? `<i style="margin-left:${Math.min(60, a * 1.1)}%;width:${Math.max(4, Math.min(100 - Math.min(60, a * 1.1), n * 1.1))}%"></i>` : ''; r.dataset.i = rows.length; rows.push([r, f, k]); c.append(r); }); $('map').append(c); });
  let file, was; const pick = i => { const [r, f, k] = rows[i]; if (file !== f) { file = f; $('full').innerHTML = `<span><i># ${f}</i></span>` + paint(CODE[f]).split('\n').map(l => `<span>${l}</span>`).join(''); } was?.forEach(e => e.classList.remove('on')); const s = $('full').children[k + 1]; was = [r, s]; was.forEach(e => e.classList.add('on')); $('full').scrollTop = s.offsetTop - $('full').clientHeight / 2; };
  $('full').style.position = 'relative'; const go = e => { const r = e.target.closest('[data-i]'); if (r) pick(+r.dataset.i); }; $('map').onpointermove = go; $('map').onclick = go; pick(rows.findIndex(r => r[1] === 'browser.py') + 27); }

// address
function url() { let u; try { u = G.parseURL($('url').value.trim()); } catch (e) { $('parts').textContent = e.message + '.'; $('req').textContent = ''; return; }
  $('parts').innerHTML = [['how', u.scheme], ['who', u.host || '?'], ['which door', u.port], ['what', u.path]].map(([a, b]) => `<span>${esc(String(b))}<small>${{ how: 'scheme', who: 'host', 'which door': 'port', what: 'path' }[a]}</small></span>`).join('');
  $('req').innerHTML = esc(G.request(u)).replace(/\r\n/g, '<i>\\r\\n</i>\n').trimEnd(); }
$('url').oninput = url;

// round trips
const CITY = [[0, 'the same room'], [600, 'San Francisco to Los Angeles'], [4100, 'San Francisco to New York'], [8700, 'San Francisco to London'], [9000, 'San Francisco to Seoul'], [12000, 'San Francisco to Sydney'], [18000, 'close to the other side of the planet']];
let t0 = 0, tripsOn = false;
function trips(now) { const km = +$('km').value, rtt = km / 100, [x, w, h] = canvas($('trips')), L = 46, R = w - 60, top = 40, bot = h - 16, step = (bot - top) / 6, T = ['Connect', 'Encrypt', 'Get page'];
  const el = still ? 9 : Math.max(0, (now - t0) / 1000), pr = Math.min(6, el / Math.max(.18, rtt / 1000 * 4)); // slowed down 8x
  x.font = '600 16px Inter'; x.fillStyle = '#111'; x.textAlign = 'center'; x.fillText('You', L, 18); x.fillText('Server', R, 18); x.lineWidth = 3; x.strokeStyle = '#111'; x.beginPath(); x.moveTo(L, top - 8); x.lineTo(L, bot); x.moveTo(R, top - 8); x.lineTo(R, bot); x.stroke();
  for (let i = 0; i < 6; i++) { const f = Math.max(0, Math.min(1, pr - i)); if (!f) break; const a = i % 2 ? R : L, b = i % 2 ? L : R, y = top + i * step; x.strokeStyle = i > 3 ? '#e4002b' : '#111'; x.beginPath(); x.moveTo(a, y); x.lineTo(a + (b - a) * f, y + step * f); x.stroke(); x.fillStyle = x.strokeStyle; x.beginPath(); x.arc(a + (b - a) * f, y + step * f, 7, 0, 7); x.fill();
    if (i % 2 === 0) { x.fillStyle = '#111'; x.save(); x.translate((L + R) / 2, y + step / 2); x.rotate(Math.atan2(step, R - L)); x.globalAlpha = f; x.fillText(T[i / 2], 0, -9); x.restore(); } }
  if (pr < 6) requestAnimationFrame(trips); }
function dist(go = true) { const km = +$('km').value, c = CITY.reduce((a, b) => Math.abs(b[0] - km) < Math.abs(a[0] - km) ? b : a); $('ms').textContent = Math.round(km / 100 * 3) + ' ms'; $('city').textContent = 'at best, ' + (Math.abs(c[0] - km) < 700 ? 'about ' + c[1] : km.toLocaleString('en-US') + ' km away'); if (go) { t0 = performance.now(); requestAnimationFrame(trips); } }
$('km').oninput = () => dist();

// parser
const SRC = '<p>Hello <b>big <i>world</i></b></p><p>Bye';
const chars = [...SRC]; $('ch').max = chars.length + 1;
const had = new Set(['p', 'b', 'i']);
function node(n) { if (n.text !== undefined) return `<div><em>"${esc(n.text.trim())}"</em></div>`; return `<div><span class="${had.has(n.tag) ? '' : 'auto'}">${esc(n.tag)}</span>${n.kids.map(node).join('')}</div>`; }
function parser() { const k = +$('ch').value, done = k > chars.length, r = new G.Parser(SRC).run(done ? Infinity : k);
  $('src').innerHTML = `<b>${esc(chars.slice(0, Math.max(0, k - 1)).join(''))}</b>${k && !done ? `<u>${esc(chars[k - 1])}</u>` : ''}${esc(chars.slice(k).join(''))}`;
  if (done || !r.open) { $('stack').innerHTML = ''; $('tree').innerHTML = node(r); return; }
  $('stack').innerHTML = r.open.map(n => `<span>${esc(n.tag)}</span>`).join('');
  // show the unfinished pile as one tree
  let t = null; for (const n of [...r.open].reverse()) t = { tag: n.tag, kids: [...n.kids, ...(t ? [t] : [])] }; $('tree').innerHTML = t ? node(t) : ''; }
let pt = 0; const halt = () => { clearInterval(pt); pt = 0; $('play').textContent = 'Play'; };
$('play').onclick = () => { if (pt) return halt(); if (+$('ch').value >= +$('ch').max) $('ch').value = 0; $('play').textContent = 'Pause'; pt = setInterval(() => { $('ch').value = +$('ch').value + 1; parser(); if (+$('ch').value >= +$('ch').max) halt(); }, 160); };
$('ch').oninput = () => { halt(); parser(); };

// layout
const LAY = G.parse('<p>Every word is a <b>box</b>. The browser lines the boxes up until one <i>does not fit</i>, then it goes to the next line.</p><p><small>Small</small> words and <big><big><big>big</big></big></big> words sit on the same line, and <b>nobody</b> floats.</p>');
function lay() { const [x, w] = canvas($('lay')), W = Math.min(w, +$('w').value / 800 * w), l = G.layout(LAY, W, measure); x.fillStyle = '#ebebe7'; x.fillRect(W, 0, w, 999); x.fillStyle = '#111'; x.fillRect(W - 1, 0, 3, 999); x.lineWidth = 1; x.strokeStyle = '#b9b9b4'; for (const d of l.list) x.strokeRect(Math.round(d.x) + .5, Math.round(d.y) + .5, Math.round(d.w), Math.round(d.h)); x.fillStyle = '#e4002b'; for (const b of l.lines) x.fillRect(G.HSTEP, b, W - G.HSTEP * 2, 1.5); x.fillStyle = '#111'; l.list.forEach(d => put(x, d)); }
$('w').oninput = lay;

// painting
const LONG = G.layout(G.parse(Array.from({ length: 60 }, (_, i) => `<p>${i + 1}. ${i + 1} squared is ${(i + 1) ** 2}, and it takes ${(i + 1).toString(2).length} bits to write down.</p>`).join('')), 800, measure); let cy = .18;
function cull() { const [x, w, h] = canvas($('cull')), k = h / LONG.height, vh = 600, top = cy * (LONG.height - vh); let n = 0; for (const d of LONG.list) { const on = !(d.y > top + vh || d.y + d.h < top); n += on; x.fillStyle = on ? '#e4002b' : '#c9c9c4'; x.fillRect(d.x / 800 * w, d.y * k, d.w / 800 * w, Math.max(1.4, d.h * k * .6)); } x.strokeStyle = '#111'; x.lineWidth = 3; x.strokeRect(1.5, top * k, w - 3, vh * k); $('drawn').textContent = n; $('total').textContent = `words drawn, out of ${LONG.list.length.toLocaleString('en-US')} on the page`; }
const drag = e => { const r = $('cull').getBoundingClientRect(), vh = 600 / LONG.height; cy = Math.max(0, Math.min(1, ((e.clientY - r.top) / r.height - vh / 2) / (1 - vh))); cull(); };
$('cull').onpointerdown = e => { $('cull').setPointerCapture(e.pointerId); drag(e); }; $('cull').onpointermove = e => { if (e.buttons) drag(e); };

function all() { build(); url(); dist(false); parser(); lay(); cull(); trips(performance.now()); }
mode('3d'); all(); open(HOME); $('ch').value = 24; parser(); addEventListener('resize', all); document.fonts.ready.then(() => { cache.clear(); all(); });
new IntersectionObserver((e, o) => { if (e[0].isIntersecting) { o.disconnect(); dist(); } }, { threshold: .4 }).observe($('trips'));
