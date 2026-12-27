// The browser from github.com/antidrew/GoggleChrome, ported from Python line by line. The bugs are ported too.
(function (root) {
  const HEAD = ['base','basefont','bgsound','noscript','link','meta','title','style','script'];
  const SELF = ['area','base','br','col','embed','hr','img','input','link','meta','param','source','track','wbr'];
  const WS = /[ \t\n\r\f\v]+/;
  const words = s => s.split(WS).filter(Boolean);

  function parseURL(s) {
    const i = s.indexOf('://'); if (i < 0) throw new Error('No :// in there');
    const u = { scheme: s.slice(0, i), port: 80 }; let r = s.slice(i + 3);
    if (!['http', 'https'].includes(u.scheme)) throw new Error('It only knows http and https');
    if (!r.includes('/')) r += '/';
    const k = r.indexOf('/'); u.host = r.slice(0, k); u.path = '/' + r.slice(k + 1);
    if (u.scheme === 'https') u.port = 443;
    const c = u.host.indexOf(':'); if (c >= 0) { u.port = parseInt(u.host.slice(c + 1), 10); u.host = u.host.slice(0, c); if (Number.isNaN(u.port)) throw new Error('That port is not a number'); }
    return u;
  }
  const request = u => `GET ${u.path} HTTP/1.0\r\nHost: ${u.host}\r\nConnection: close\r\nUser-Agent: python-vscode\r\n\r\n`;

  class Parser {
    constructor(body) { this.body = body; this.open = []; }
    text(t) { if (!t.trim()) return; this.implicit(null); const p = this.open.at(-1); p.kids.push({ text: t }); }
    tag(raw) {
      const { tag, attrs } = this.attrs(raw);
      if (tag.startsWith('!')) return;
      this.implicit(tag);
      if (tag.startsWith('/')) { if (this.open.length === 1) return; const n = this.open.pop(); this.open.at(-1).kids.push(n); }
      else if (SELF.includes(tag)) this.open.at(-1).kids.push({ tag, attrs, kids: [] });
      else this.open.push({ tag, attrs, kids: [] });
    }
    implicit(tag) {
      for (;;) {
        const o = this.open.map(n => n.tag);
        if (!o.length && tag !== 'html') this.tag('html');
        else if (o.length === 1 && o[0] === 'html' && !['head', 'body', '/html'].includes(tag)) this.tag(HEAD.includes(tag) ? 'head' : 'body');
        else if (o.length === 2 && o[0] === 'html' && o[1] === 'head' && tag !== '/head' && !HEAD.includes(tag)) this.tag('/head');
        else break;
      }
    }
    attrs(raw) {
      const p = words(raw); if (!p.length) return { tag: '!', attrs: {} }; // the Python crashes on <>
      const attrs = {};
      for (const a of p.slice(1)) { const i = a.indexOf('='); if (i >= 0) attrs[a.slice(0, i).toLowerCase()] = a.slice(i + 1); else attrs[a.toLowerCase()] = ''; }
      return { tag: p[0].toLowerCase(), attrs };
    }
    // stop: only read this many characters, to watch it work
    run(stop = Infinity) {
      let t = '', inTag = false, n = 0;
      for (const c of this.body) { if (n++ >= stop) return { open: this.open, t, inTag };
        if (c === '<') { inTag = true; if (t) this.text(t); t = ''; }
        else if (c === '>') { inTag = false; this.tag(t); t = ''; }
        else t += c; }
      if (!inTag && t) this.text(t);
      if (!this.open.length) this.implicit(null);
      while (this.open.length > 1) { const k = this.open.pop(); this.open.at(-1).kids.push(k); }
      return this.open.pop();
    }
  }

  const HSTEP = 13, VSTEP = 18;
  // measure(word, font) gives { w, a, d }: width, ascent, descent
  function layout(tree, width, measure) {
    const out = [], lines = []; let x = HSTEP, y = VSTEP, bold = false, italic = false, size = 12, line = [];
    const flush = () => {
      if (!line.length) return;
      const A = Math.max(...line.map(l => l.m.a)), D = Math.max(...line.map(l => l.m.d)), base = y + 1.25 * A;
      for (const l of line) out.push({ x: l.x, y: base - l.m.a, w: l.m.w, h: l.m.a + l.m.d, word: l.word, font: l.font });
      lines.push(base); y = base + 1.25 * D; x = HSTEP; line = [];
    };
    const walk = n => {
      if (n.text !== undefined) { for (const word of words(n.text)) { const font = { size, bold, italic }, m = measure(word, font); if (x + m.w > width - HSTEP) flush(); line.push({ x, word, font, m }); x += m.w + measure(' ', font).w; } return; }
      if (n.tag === 'i') italic = true; else if (n.tag === 'b') bold = true; else if (n.tag === 'small') size -= 2; else if (n.tag === 'big') size += 4;
      n.kids.forEach(walk);
      if (n.tag === 'i') italic = false; else if (n.tag === 'b') bold = false; else if (n.tag === 'small') size += 2; else if (n.tag === 'big') size -= 4; else if (n.tag === 'br') flush(); else if (n.tag === 'p') { flush(); y += VSTEP; }
    };
    walk(tree); flush();
    return { list: out, lines, height: y };
  }
  const E = { parseURL, request, Parser, layout, HSTEP, VSTEP, parse: s => new Parser(s).run() };
  if (typeof module !== 'undefined') module.exports = E; else root.Goggle = E;
})(this);
