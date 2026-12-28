// The browser from github.com/antidrew/GoggleChrome, ported from Python line by line so it can run on this page
(function (root) {
  const HEAD = ['base', 'link', 'meta', 'title', 'noscript'];
  const SELF = ['area', 'base', 'br', 'col', 'embed', 'hr', 'img', 'input', 'link', 'meta', 'source', 'track', 'wbr'];
  const SKIP = /<!--[^]*?-->|<(script|style)\b[^]*?<\/\1\s*>/gi;
  const words = s => s.split(/\s+/).filter(Boolean);
  const NAMED = { amp: '&', lt: '<', gt: '>', quot: '"', apos: "'", nbsp: '\u00a0', copy: '©', larr: '←', rarr: '→', middot: '·', hellip: '…', ndash: '–', mdash: '—', times: '×' };
  const code = n => n > 0 && n < 0x110000 ? String.fromCodePoint(n) : '\ufffd';
  const unescape = s => s.includes('&') ? s.replace(/&(?:#x([0-9a-f]+)|#(\d+)|(\w+));/gi, (m, h, d, n) => h ? code(parseInt(h, 16)) : d ? code(+d) : NAMED[n] ?? m) : s;

  function parseURL(s) {
    const i = s.indexOf('://'), scheme = s.slice(0, i); if (i < 0 || !['http', 'https'].includes(scheme)) throw new Error('Only http and https work');
    const rest = s.slice(i + 3), k = rest.indexOf('/'), u = { scheme, host: k < 0 ? rest : rest.slice(0, k), path: '/' + (k < 0 ? '' : rest.slice(k + 1)).split('#')[0], port: scheme === 'https' ? 443 : 80 };
    const c = u.host.indexOf(':'); if (c >= 0) { const p = u.host.slice(c + 1); u.host = u.host.slice(0, c); if (!/^\d+$/.test(p)) throw new Error('That port is not a number'); u.port = +p; }
    return u;
  }
  const request = u => `GET ${u.path} HTTP/1.0\r\nHost: ${u.host}\r\nConnection: close\r\nUser-Agent: goggle-chrome\r\n\r\n`;

  class Parser {
    constructor(body) { this.body = body.replace(SKIP, ''); this.open = []; }
    // stop: only read this many characters, to watch it work
    run(stop = Infinity) {
      let t = '', n = 0;
      for (const c of this.body) { if (n++ >= stop) return { open: this.open };
        if (c === '<') { this.text(t); t = ''; } else if (c === '>') { this.tag(t); t = ''; } else t += c; }
      this.text(t); this.implicit(null);
      while (this.open.length > 1) this.close();
      return this.open[0];
    }
    text(t) { if (t.trim()) { this.implicit(null); this.open.at(-1).kids.push({ text: unescape(t) }); } }
    tag(text) {
      const { tag, attrs } = this.attrs(text); if (tag.startsWith('!')) return;
      this.implicit(tag);
      if (tag.startsWith('/')) { const name = tag.slice(1); if (this.open.slice(1).some(n => n.tag === name)) { while (this.open.at(-1).tag !== name) this.close(); this.close(); } return; }
      if (['p', 'li'].includes(tag) && this.open.at(-1).tag === tag) this.close();
      this.open.push({ tag, attrs, kids: [] });
      if (this.open.length > 1 && (SELF.includes(tag) || text.endsWith('/'))) this.close();
    }
    close() { const n = this.open.pop(); this.open.at(-1).kids.push(n); }
    implicit(tag) {
      for (;;) {
        const o = this.open.map(n => n.tag);
        if (!o.length && tag !== 'html') this.tag('html');
        else if (o.length === 1 && o[0] === 'html' && !['head', 'body', '/html'].includes(tag)) this.tag(HEAD.includes(tag) ? 'head' : 'body');
        else if (o.length === 2 && o[0] === 'html' && o[1] === 'head' && tag !== '/head' && !HEAD.includes(tag)) this.tag('/head');
        else break;
      }
    }
    attrs(text) {
      const p = words(text.replace(/\/+$/, '')), attrs = {}; if (!p.length) return { tag: '!', attrs };
      for (const a of p.slice(1)) { const i = a.indexOf('='); attrs[(i < 0 ? a : a.slice(0, i)).toLowerCase()] = i < 0 ? '' : unescape(a.slice(i + 1).replace(/^['"]+|['"]+$/g, '')); }
      return { tag: p[0].toLowerCase(), attrs };
    }
  }

  const HSTEP = 13, VSTEP = 18, SIZES = { h1: 12, h2: 8, h3: 4, big: 4, small: -2 };
  const BOLD = ['b', 'strong', 'h1', 'h2', 'h3'], ITALIC = ['i', 'em'], OWN = ['p', 'h1', 'h2', 'h3', 'ul', 'ol', 'li', 'div', 'br'], GAP = ['p', 'h1', 'h2', 'h3', 'ul', 'ol'], HIDDEN = ['head', 'svg'];
  // measure(word, font) gives { w, a, d }: width, ascent, descent
  function layout(tree, width, measure) {
    const list = [], lines = []; let x = HSTEP, y = VSTEP, line = [];
    const flush = () => {
      if (!line.length) return;
      const A = Math.max(...line.map(l => l.m.a)), D = Math.max(...line.map(l => l.m.d)), base = y + 1.25 * A;
      for (const l of line) list.push({ x: l.x, y: base - l.m.a, w: l.m.w, h: l.m.a + l.m.d, word: l.word, font: l.font, link: l.link, up: l.up, line: lines.length });
      lines.push(base); y = base + 1.25 * D; x = HSTEP; line = [];
    };
    const put = (word, font, link, up) => { const m = measure(word, font); if (x + m.w > width - HSTEP) flush(); line.push({ x, word, font, link, up, m }); x += m.w + measure(' ', font).w; };
    // up: the elements around this one, only used by the 3D view
    const walk = (n, size, bold, italic, link, up) => {
      if (n.text !== undefined) { for (const w of words(n.text)) put(w, { size, bold, italic }, link, up); return; }
      const t = n.tag; if (HIDDEN.includes(t)) return;
      size += SIZES[t] || 0; if (BOLD.includes(t)) bold = true; if (ITALIC.includes(t)) italic = true; if (t === 'a') link = n.attrs.href; up = [...up, n];
      if (OWN.includes(t)) flush();
      if (t === 'li') put('•', { size, bold, italic }, undefined, up);
      for (const k of n.kids) walk(k, size, bold, italic, link, up);
      if (OWN.includes(t)) flush();
      if (GAP.includes(t)) y += VSTEP;
    };
    walk(tree, 12, false, false, undefined, []); flush();
    return { list, lines, height: y };
  }
  const find = (n, tag) => { if (n.tag === tag) return n; for (const k of n.kids || []) { const f = find(k, tag); if (f) return f; } };
  const E = { parseURL, request, Parser, layout, find, OWN, HSTEP, VSTEP, parse: s => new Parser(s).run() };
  if (typeof module !== 'undefined') module.exports = E; else root.Goggle = E;
})(this);
