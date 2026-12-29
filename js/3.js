// Press 3 to pull the page apart into its HTML tags. Press 3 or Esc to put it back. Adding #3d to the address works too.
(() => {
  const INK = '#111', RED = '#e4002b', still = matchMedia('(prefers-reduced-motion:reduce)').matches;
  const clear = c => !c || c === 'transparent' || /^rgba\(.*, 0\)$/.test(c), ease = t => t * t * (3 - 2 * t);
  let o, x, items = [], depth = 1, t = 0, to = 0, yaw = -.5, pitch = .34, grab, hover, raf = 0, last = 0, W, H, bg, touched, sway = 0;

  // every tag you can see, how deep it sits, and what's drawn on it
  function collect() {
    W = innerWidth; H = innerHeight; items = []; depth = 2; let n = 0;
    bg = getComputedStyle(document.body).backgroundColor; if (clear(bg)) bg = '#f5f5f3';
    const box = (a, b, c, d) => [[a, b], [c, b], [c, d], [a, d]];
    items.push({ el: document.documentElement, z: 1, q: box(0, 0, W, H), face: INK, text: [] }, { el: document.body, z: 2, q: box(0, 0, W, H), face: bg, text: [] });
    const word = (s, r, cs, into) => { if (r.bottom < 0 || r.top > H || r.right < 0 || r.left > W || !r.width) return; n++; into.push({ s, x: r.left, y: r.top, h: r.height, c: cs.color, f: `${cs.fontStyle} ${cs.fontWeight} ${cs.fontSize} ${cs.fontFamily}`, ls: cs.letterSpacing }); };
    const words = (el, cs, into) => { for (const k of el.childNodes) if (k.nodeType === 3 && k.data.trim() && n < 3000) { const g = document.createRange(); for (const m of k.data.matchAll(/\S+/g)) { g.setStart(k, m.index); g.setEnd(k, m.index + m[0].length); word(m[0], g.getBoundingClientRect(), cs, into); } } };
    const walk = (el, z, back) => {
      if (el === o || /^(SCRIPT|STYLE|NOSCRIPT|TEMPLATE|LINK|OPTION)$/.test(el.tagName)) return;
      const cs = getComputedStyle(el); if (cs.display === 'none' || cs.visibility === 'hidden' || +cs.opacity === 0) return;
      const svg = el.tagName === 'svg', media = svg || /^(CANVAS|IMG)$/.test(el.tagName), field = /^(INPUT|TEXTAREA|SELECT)$/.test(el.tagName), text = []; let turned;
      if (!media && !field) words(el, cs, text); if (!clear(cs.backgroundColor)) back = cs.backgroundColor;
      const line = ['Top', 'Right', 'Bottom', 'Left'].map(s => parseFloat(cs['border' + s + 'Width']) && !clear(cs['border' + s + 'Color']) ? [parseFloat(cs['border' + s + 'Width']), cs['border' + s + 'Color']] : 0);
      if (text.length || media || field || !clear(cs.backgroundColor) || line.some(Boolean)) {
        let Q;
        if (cs.transform !== 'none' && !el.children.length && el.offsetParent) { // rotated things, like the bars on the front page
          const p = el.offsetParent.getBoundingClientRect(), m = new DOMMatrix(cs.transform), [a, b] = cs.transformOrigin.split(' ').map(parseFloat), l = p.left + el.offsetLeft, u = p.top + el.offsetTop, w = el.offsetWidth, h = el.offsetHeight;
          Q = [box(0, 0, w, h).map(([i, j]) => [l + a + m.a * (i - a) + m.c * (j - b) + m.e, u + b + m.b * (i - a) + m.d * (j - b) + m.f])]; turned = true;
        } else Q = [...el.getClientRects()].slice(0, 12).map(r => box(Math.max(0, r.left), Math.max(0, r.top), Math.min(W, r.right), Math.min(H, r.bottom)));
        Q = Q.filter(q => { const X = q.map(p => p[0]), Y = q.map(p => p[1]); return Math.max(...X) > 0 && Math.min(...X) < W && Math.max(...Y) > 0 && Math.min(...Y) < H && Math.max(...X) - Math.min(...X) > .8 && Math.max(...Y) - Math.min(...Y) > .8; });
        if (Q.length) {
          z++; depth = Math.max(depth, z); const r = el.getBoundingClientRect(), big = r.width * r.height > W * H * .5;
          Q.forEach((q, i) => items.push({ el, z, q, turned, back, face: clear(cs.backgroundColor) ? null : cs.backgroundColor, big, line: Q.length === 1 && !turned ? line : null, text: i === Q.length - 1 ? text : [], art: media && !i ? { r, svg } : null, field: field ? { r, cs } : null }));
        }
      }
      if (!svg) for (const k of el.children) walk(k, z, back);
    };
    for (const k of document.body.children) walk(k, 2, bg);
    items.sort((a, b) => a.z - b.z);
  }

  // turn it, then zoom so it all fits
  function cam() {
    const e = ease(t), a = yaw * e, b = pitch * e, c = { ca: Math.cos(a), sa: Math.sin(a), cb: Math.cos(b), sb: Math.sin(b), s: 1, cx: W / 2, cy: H / 2, g: Math.min(44, 250 / depth) * e }; if (!e) return c;
    const p = [0, depth].flatMap(z => { const m = plane(c, z); return [[0, 0], [W, 0], [0, H], [W, H]].map(v => at(m, v)); }), X = p.map(v => v[0]), Y = p.map(v => v[1]), x0 = Math.min(...X), x1 = Math.max(...X), y0 = Math.min(...Y), y1 = Math.max(...Y), fit = Math.min(W * .9 / (x1 - x0), H * .86 / (y1 - y0));
    c.s = 1 + (fit - 1) * e; c.cx -= c.s * ((x0 + x1) / 2 - W / 2) * e; c.cy -= c.s * ((y0 + y1) / 2 - H / 2) * e; return c;
  }
  const plane = (c, z) => { const d = (z - depth / 2) * c.g, A = c.s * c.ca, B = c.s * c.sa * c.sb, D = c.s * c.cb; return [A, B, 0, D, c.cx - A * W / 2 + c.s * d * c.sa, c.cy - B * W / 2 - D * H / 2 - c.s * d * c.ca * c.sb]; };
  const at = (m, [a, b]) => [m[0] * a + m[4], m[1] * a + m[3] * b + m[5]];
  const poly = p => { x.beginPath(); p.forEach((q, i) => x[i ? 'lineTo' : 'moveTo'](q[0], q[1])); x.closePath(); };

  function shapes(svg, m, D) {
    for (const s of svg.querySelectorAll('path,line,rect,circle,polyline,polygon,text')) {
      const cs = getComputedStyle(s), k = s.getScreenCTM(); if (!k || cs.display === 'none' || cs.visibility === 'hidden' || s.closest('defs,clipPath,mask')) continue;
      let al = 1; for (let p = s; p && p !== svg.parentNode; p = p.parentNode) al *= +getComputedStyle(p).opacity; if (!al) continue;
      const v = a => s[a].baseVal.value; x.save(); x.globalAlpha *= al;
      if (s.tagName === 'text') { const r = s.getBoundingClientRect(); x.fillStyle = cs.fill; x.font = `${cs.fontWeight} ${parseFloat(cs.fontSize) * k.d}px ${cs.fontFamily}`; const g = x.measureText('x'); x.fillText(s.textContent, r.left, r.top + (r.height - g.fontBoundingBoxAscent - g.fontBoundingBoxDescent) / 2 + g.fontBoundingBoxAscent); x.restore(); continue; }
      x.transform(k.a, k.b, k.c, k.d, k.e, k.f); let p = new Path2D();
      if (s.tagName === 'path') p = new Path2D(s.getAttribute('d') || ''); else if (s.tagName === 'line') { p.moveTo(v('x1'), v('y1')); p.lineTo(v('x2'), v('y2')); } else if (s.tagName === 'rect') p.rect(v('x'), v('y'), v('width'), v('height')); else if (s.tagName === 'circle') p.arc(v('cx'), v('cy'), v('r'), 0, 7); else [...s.points].forEach((q, i) => p[i ? 'lineTo' : 'moveTo'](q.x, q.y));
      if (cs.fill !== 'none' && s.tagName !== 'line') { x.save(); x.globalAlpha *= +cs.fillOpacity; x.fillStyle = cs.fill; x.fill(p); x.restore(); }
      if (cs.stroke !== 'none') { x.globalAlpha *= +cs.strokeOpacity; x.strokeStyle = cs.stroke; x.lineWidth = parseFloat(cs.strokeWidth) || 1; x.lineCap = cs.strokeLinecap; x.lineJoin = cs.strokeLinejoin; x.stroke(p); }
      x.restore();
    }
  }

  function draw() {
    const D = Math.min(2, devicePixelRatio || 1), cv = x.canvas; if (cv.width !== Math.round(W * D) || cv.height !== Math.round(H * D)) { cv.width = Math.round(W * D); cv.height = Math.round(H * D); }
    x.setTransform(D, 0, 0, D, 0, 0); x.globalAlpha = 1; x.fillStyle = bg; x.fillRect(0, 0, W, H); const c = cam(), al = Math.min(1, t * 2.2); x.globalAlpha = al; x.fillStyle = RED; x.fillRect(0, 0, W, H);
    for (const it of items) {
      const lo = plane(c, it.z - 1), hi = plane(c, it.z), link = it.el.closest('a'), on = hover && hover.el === it.el, solid = it.face || !it.big;
      x.setTransform(D, 0, 0, D, 0, 0); x.globalAlpha = al;
      if (solid && t) { // the sides you can see from here
        const a = it.q.map(p => at(lo, p)), b = it.q.map(p => at(hi, p)), dx = b[0][0] - a[0][0], dy = b[0][1] - a[0][1]; let s = 0; b.forEach((p, i) => { const q = b[(i + 1) % 4]; s += p[0] * q[1] - q[0] * p[1]; }); s = Math.sign(s) || 1;
        b.forEach((p, i) => { const j = (i + 1) % 4, ex = b[j][0] - p[0], ey = b[j][1] - p[1]; if ((ey * dx - ex * dy) * s >= 0) return; const side = Math.abs(ex) < Math.abs(ey); x.fillStyle = x.strokeStyle = on || (link && !it.turned) ? (side ? RED : '#a3001f') : it.turned && it.face && it.face !== 'rgb(17, 17, 17)' ? (side ? '#a3001f' : '#7d0018') : side ? INK : '#3a3a38'; x.lineWidth = .6; poly([a[i], a[j], b[j], p]); x.fill(); x.stroke(); });
      }
      x.setTransform(...hi.map(v => v * D)); poly(it.q);
      if (it.face) { x.globalAlpha = 1; x.fillStyle = on ? '#ffd9de' : it.face; x.fill(); } else if (!it.big) { x.globalAlpha = al; x.fillStyle = on ? '#ffd9de' : it.back; x.fill(); }
      if (!it.turned && it.z > 2 && !it.big) { x.globalAlpha = al * .55; x.strokeStyle = INK; x.lineWidth = .8; x.stroke(); }
      x.globalAlpha = 1; const [[l, u], , [r, d]] = it.q;
      if (it.line) it.line.forEach((b, i) => { if (!b) return; x.fillStyle = b[1]; i === 0 ? x.fillRect(l, u, r - l, b[0]) : i === 1 ? x.fillRect(r - b[0], u, b[0], d - u) : i === 2 ? x.fillRect(l, d - b[0], r - l, b[0]) : x.fillRect(l, u, b[0], d - u); });
      if (it.art) { x.save(); poly(it.q); x.clip(); if (it.art.svg) shapes(it.el, hi, D); else try { x.drawImage(it.el, it.art.r.left, it.art.r.top, it.art.r.width, it.art.r.height); } catch {} x.restore(); }
      if (it.field) { const { r: b, cs } = it.field; if (it.el.type === 'range') { const f = (it.el.value - it.el.min) / ((it.el.max || 100) - it.el.min) || 0, y = (b.top + b.bottom) / 2; x.fillStyle = '#ccc'; x.fillRect(b.left, y - 3, b.width, 6); x.fillStyle = RED; x.fillRect(b.left, y - 3, b.width * f, 6); x.beginPath(); x.arc(b.left + 8 + (b.width - 16) * f, y, 8, 0, 7); x.fill(); } else { x.save(); poly(it.q); x.clip(); x.font = `${cs.fontWeight} ${cs.fontSize} ${cs.fontFamily}`; x.fillStyle = cs.color; const s = it.el.selectedOptions ? it.el.selectedOptions[0]?.text : it.el.value || it.el.placeholder || '', lh = parseFloat(cs.lineHeight) || 20; s.split('\n').forEach((k, i) => x.fillText(k, b.left + parseFloat(cs.paddingLeft) + parseFloat(cs.borderLeftWidth), it.el.tagName === 'TEXTAREA' ? b.top + parseFloat(cs.paddingTop) + lh * (i + .75) - it.el.scrollTop : (b.top + b.bottom) / 2 + parseFloat(cs.fontSize) * .35)); x.restore(); } }
      for (const w of it.text) { x.font = w.f; if ('letterSpacing' in x) x.letterSpacing = w.ls === 'normal' ? '0px' : w.ls; const g = x.measureText('x'); x.fillStyle = w.c; x.fillText(w.s, w.x, w.y + (w.h - g.fontBoundingBoxAscent - g.fontBoundingBoxDescent) / 2 + g.fontBoundingBoxAscent); }
      if ('letterSpacing' in x) x.letterSpacing = '0px';
    }
  }

  const under = (px, py) => { const c = cam(); for (let i = items.length - 1; i > 1; i--) { const it = items[i]; if (it.big && !it.face) continue; const m = plane(c, it.z), a = (px - m[4]) / m[0], b = (py - m[5] - m[1] * a) / m[3]; let s = 0; if (it.q.every((p, k) => { const q = it.q[(k + 1) % 4], v = (q[0] - p[0]) * (b - p[1]) - (q[1] - p[1]) * (a - p[0]); if (!s) s = Math.sign(v); return v * s >= 0; })) return it; } return null; };
  const path = el => { const p = []; for (; el && el !== document.documentElement; el = el.parentElement) p.unshift(el.tagName.toLowerCase()); return ['html', ...p].join(' > '); };
  function look(it) { if (it?.el === hover?.el) return; hover = it; o.querySelector('p').textContent = it ? path(it.el) : 'Drag to turn it'; const a = it?.el.closest('a'); o.style.cursor = a ? 'pointer' : 'grab'; if (a) for (const k of ['mouseenter', 'pointerenter']) a.dispatchEvent(new PointerEvent(k)); wake(); }
  const wake = () => { if (!raf && o) { last = performance.now(); raf = requestAnimationFrame(tick); } };
  function tick(now) {
    raf = 0; if (!o) return; const dt = Math.min(.05, (now - last) / 1000); last = now; t = still ? to : to > t ? Math.min(1, t + dt / 1.1) : Math.max(0, t - dt / .6);
    if (!to && !t) { o.remove(); o = null; hover = null; return; }
    const idle = to && !still && !touched; if (idle) { sway += dt; yaw = -.5 + Math.sin(sway * .45) * .14; }
    const live = document.getAnimations().length > 0; if (live) collect(); draw(); if (t !== to || idle || live) raf = requestAnimationFrame(tick);
  }
  const turn = (a, b) => { touched = true; yaw = Math.max(-1.2, Math.min(1.2, yaw + a)); pitch = Math.max(-1.1, Math.min(1.1, pitch + b)); wake(); };
  function open() {
    to = 1; if (o) return wake(); o = document.createElement('div'); o.id = 'lift'; o.style.cssText = 'position:fixed;inset:0;z-index:9999;touch-action:none;cursor:grab;user-select:none;-webkit-user-select:none';
    o.innerHTML = '<canvas style="display:block;width:100%;height:100%"></canvas><p style="position:absolute;left:16px;bottom:14px;margin:0;color:#fff;font:600 15px/1.4 Inter,sans-serif;max-width:70vw;pointer-events:none">Drag to turn it</p><button style="position:absolute;right:14px;bottom:12px;border:0;background:#111;color:#fff;font:600 15px/1 Inter,sans-serif;padding:13px 16px;cursor:pointer">Put it back</button>';
    x = o.firstChild.getContext('2d'); touched = false; sway = 0; pitch = .34; collect(); document.body.append(o); o.lastChild.onclick = shut;
    o.onpointerdown = e => { if (e.target.tagName === 'BUTTON') return; o.setPointerCapture(e.pointerId); grab = { x: e.clientX, y: e.clientY, far: 0 }; };
    o.onpointermove = e => { if (!grab) return e.target.tagName !== 'BUTTON' && look(under(e.clientX, e.clientY)); const a = e.clientX - grab.x, b = e.clientY - grab.y; grab.far += Math.hypot(a, b); grab.x = e.clientX; grab.y = e.clientY; if (grab.far > 5) turn(a * .006, b * .006); };
    o.onpointerup = e => { const g = grab; grab = null; if (g && g.far <= 5) { const a = under(e.clientX, e.clientY)?.el.closest('a[href]'); if (a) location.href = a.href; } }; o.onpointercancel = () => grab = null;
    o.addEventListener('wheel', e => { e.preventDefault(); scrollBy(0, e.deltaMode ? e.deltaY * 30 : e.deltaY); collect(); wake(); }, { passive: false }); wake();
  }
  function shut() { to = 0; collect(); wake(); }
  addEventListener('keydown', e => {
    if (e.ctrlKey || e.metaKey || e.altKey) return; const f = e.target; if (!o && (f.isContentEditable || /^(TEXTAREA|SELECT)$/.test(f.tagName) || (f.tagName === 'INPUT' && f.type !== 'range'))) return;
    if (e.key === '3') { e.preventDefault(); to ? shut() : open(); return; } if (!o) return;
    const k = { ArrowLeft: [-.12, 0], ArrowRight: [.12, 0], ArrowUp: [0, -.1], ArrowDown: [0, .1] }[e.key]; if (e.key === 'Escape') shut(); if (k) turn(...k); if (k || e.key === ' ') { e.preventDefault(); e.stopPropagation(); }
  }, true);
  addEventListener('resize', () => { if (o) { collect(); wake(); } }); addEventListener('pagehide', () => { o?.remove(); o = null; to = t = 0; });
  if (location.hash === '#3d') addEventListener('load', () => setTimeout(open, 1200));
})();
