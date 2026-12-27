const $ = i => document.getElementById(i), G = Goggle, esc = s => s.replace(/&/g, '&amp;').replace(/</g, '&lt;');
const still = matchMedia('(prefers-reduced-motion:reduce)').matches;
const mc = document.createElement('canvas').getContext('2d');
const css = f => `${f.italic ? 'italic ' : ''}${f.bold ? '700 ' : '400 '}${f.size * 1.5}px Georgia, "Times New Roman", serif`;
const measure = (w, f) => { mc.font = css(f); const m = mc.measureText(w); return { w: m.width, a: f.size * 1.38, d: f.size * .38 }; };
function canvas(c) { const D = Math.min(2, devicePixelRatio || 1), w = c.clientWidth, h = c.clientHeight; if (c.width !== Math.round(w * D) || c.height !== Math.round(h * D)) { c.width = Math.round(w * D); c.height = Math.round(h * D); } const x = c.getContext('2d'); x.setTransform(D, 0, 0, D, 0, 0); x.clearRect(0, 0, w, h); x.textBaseline = 'alphabetic'; return [x, w, h]; }
const put = (x, d, dy = 0) => { x.font = css(d.font); x.fillText(d.word, d.x, d.y + d.font.size * 1.38 - dy); };

const PAGES = {
  'Hello': `<p><b><big><big>Goggle Chrome</big></big></b></p>
<p>It can do <b>bold</b>, <i>italic</i>, <big>big</big> and <small>small</small>.</p>
<p>It can also scroll!</p>
<p>Go ahead, change something.</p>`,
  'Messy': `No html tag. No body tag.
<p>This paragraph never closes
<p>and neither does <b>this bold
<br>so it all just keeps going`,
  'Long': '<b><big>One line about each number</big></b>\n<p></p>\n' + Array.from({ length: 60 }, (_, i) => `<p>${i + 1}. ${i + 1} squared is ${(i + 1) ** 2}, and it takes ${(i + 1).toString(2).length} bits to write down.</p>`).join('\n'),
};
const BUGS = [
  ['It closes the wrong tag', "It never checks the name. Any closing tag closes whatever's on top.", `<b>bold <i>both</b> this should be italic, but it isn't</i> and this is normal`],
  ['Styles show up as text', "It can't read CSS, so it prints it. The page title too.", `<title>My page</title><style>p { color: red; }</style><p>The actual page.</p>`],
  ['You can scroll past the top', "There's no limit on scrolling up. Press Up a few times.", `<p>Scroll up from here.</p>`],
  ['&amp;amp; stays &amp;amp;', "Pages write some characters as codes. It doesn't know any of them.", `Tom &amp; Jerry &lt;3`],
];

// the browser window
let scroll = 0, view = { list: [], height: 0 };
function render() { const c = $('page'), w = c.clientWidth; view = G.layout(G.parse($('html').value), w, measure); paint(); }
function paint() { const [x, , h] = canvas($('page')); x.fillStyle = '#111'; for (const d of view.list) { if (d.y > scroll + h || d.y + d.h < scroll) continue; put(x, d, scroll); } }
const by = n => { scroll += n; paint(); };
function show(html) { $('html').value = html; scroll = 0; render(); }
Object.keys(PAGES).forEach((k, i) => { const b = document.createElement('button'); b.textContent = k; b.setAttribute('aria-pressed', !i); b.onclick = () => { [...$('pages').children].forEach(q => q.setAttribute('aria-pressed', q === b)); show(PAGES[k]); }; $('pages').append(b); });
$('html').oninput = render;
$('page').addEventListener('wheel', e => { const max = view.height - $('page').clientHeight; if (e.deltaY > 0 ? scroll < max : scroll > 0) { e.preventDefault(); scroll = Math.max(0, Math.min(Math.max(0, max), scroll + e.deltaY)); paint(); } }, { passive: false });
$('page').onkeydown = e => { const n = { ArrowDown: 60, ArrowUp: -60 }[e.key]; if (n) { e.preventDefault(); by(n); } };
let ty = null; $('page').addEventListener('touchstart', e => ty = e.touches[0].clientY, { passive: true });
$('page').addEventListener('touchmove', e => { const y = e.touches[0].clientY, max = Math.max(0, view.height - $('page').clientHeight), n = scroll + ty - y; if (n > 0 && n < max) { e.preventDefault(); scroll = n; paint(); } ty = y; }, { passive: false });
BUGS.forEach(([t, p, h], i) => { const d = document.createElement('div'); d.innerHTML = `<h3>${t}</h3><p>${p}</p>`; const b = document.createElement('button'); b.textContent = 'Try it'; b.onclick = () => { [...$('pages').children].forEach(q => q.setAttribute('aria-pressed', false)); show(h); $('app').scrollIntoView({ behavior: still ? 'auto' : 'smooth', block: 'center' }); $('page').focus({ preventScroll: true }); }; d.append(b); $('bugs').append(d); });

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
const LONG = G.layout(G.parse(PAGES.Long), 800, measure); let cy = .18;
function cull() { const [x, w, h] = canvas($('cull')), k = h / LONG.height, vh = 600, top = cy * (LONG.height - vh); let n = 0; for (const d of LONG.list) { const on = !(d.y > top + vh || d.y + d.h < top); n += on; x.fillStyle = on ? '#e4002b' : '#c9c9c4'; x.fillRect(d.x / 800 * w, d.y * k, d.w / 800 * w, Math.max(1.4, d.h * k * .6)); } x.strokeStyle = '#111'; x.lineWidth = 3; x.strokeRect(1.5, top * k, w - 3, vh * k); $('drawn').textContent = n; $('total').textContent = `words drawn, out of ${LONG.list.length.toLocaleString('en-US')} on the page`; }
const drag = e => { const r = $('cull').getBoundingClientRect(), vh = 600 / LONG.height; cy = Math.max(0, Math.min(1, ((e.clientY - r.top) / r.height - vh / 2) / (1 - vh))); cull(); };
$('cull').onpointerdown = e => { $('cull').setPointerCapture(e.pointerId); drag(e); }; $('cull').onpointermove = e => { if (e.buttons) drag(e); };

function all() { render(); url(); dist(false); parser(); lay(); cull(); trips(performance.now()); }
show(PAGES.Hello); all(); $('ch').value = 24; parser(); addEventListener('resize', all); document.fonts.ready.then(all);
new IntersectionObserver((e, o) => { if (e[0].isIntersecting) { o.disconnect(); dist(); } }, { threshold: .4 }).observe($('trips'));
