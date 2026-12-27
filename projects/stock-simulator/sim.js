/* Paper-trading simulator. No real money. Runs in the browser and in Node (tests).
 *
 * Rules
 *  - A signal is only known on the day its filing became public.
 *  - Buy at the opening price of the next trading day after that.
 *  - Sell at the close of the first trading day at least `hold` calendar days later.
 *  - Put the same amount into an S&P 500 fund (SPY) at the same moments.
 *  - Skip a new signal for a stock the same portfolio already holds.
 */
(function (root, factory) {
  if (typeof module === 'object' && module.exports) module.exports = factory();
  else root.Sim = factory();
})(typeof self !== 'undefined' ? self : this, function () {
  const DAY = 864e5;
  const DEFAULTS = { stake: 1000, hold: 90, cost: 0.1, maxShare: 100, overlapDays: 90 };
  const ms = d => Date.parse(d + 'T00:00:00Z');
  const daysBetween = (a, b) => Math.round((ms(b) - ms(a)) / DAY);

  // First trading day strictly after `date`; -1 when it hasn't happened yet.
  function nextSession(dates, date) {
    let lo = 0, hi = dates.length;
    while (lo < hi) { const m = (lo + hi) >> 1; if (dates[m] > date) hi = m; else lo = m + 1; }
    return lo < dates.length ? lo : -1;
  }

  // A stock flagged by a second dataset within `days` becomes an overlap signal
  // on the later of the two dates.
  function overlaps(signals, days) {
    const by = {};
    for (const s of signals) (by[s.t] = by[s.t] || []).push(s);
    const out = [];
    for (const t in by) {
      const list = by[t].slice().sort((a, b) => (a.public < b.public ? -1 : a.public > b.public ? 1 : 0));
      let last = null;
      for (let i = 1; i < list.length; i++) {
        const partners = list.slice(0, i).filter(p => p.src !== list[i].src && daysBetween(p.public, list[i].public) <= days);
        if (!partners.length || (last && daysBetween(last, list[i].public) <= days)) continue;
        const p = partners[partners.length - 1];
        last = list[i].public;
        out.push({ id: 'overlap-' + t + '-' + last, src: 'overlap', t, name: list[i].name, public: last,
          why: 'Showed up in 2 datasets: ' + p.src + ' (' + p.public + ') and ' + list[i].src + ' (' + list[i].public + ').' });
      }
    }
    return out;
  }

  const closeAt = (stock, i) => {
    let k = Math.min(i - stock.i0, stock.c.length - 1);
    while (k >= 0 && stock.c[k] == null) k--;
    return k >= 0 ? stock.c[k] : null;
  };

  function run(signals, prices, options) {
    const o = Object.assign({}, DEFAULTS, options);
    const { dates, stocks } = prices, spy = stocks.SPY, fee = o.cost / 100;
    const usable = signals.filter(s => !(s.src === 'insiders' && s.share > o.maxShare));
    const all = usable.concat(overlaps(usable, o.overlapDays))
      .sort((a, b) => (a.public < b.public ? -1 : a.public > b.public ? 1 : a.id < b.id ? -1 : 1));
    const trades = [], waiting = [], skipped = [], heldUntil = {};
    for (const s of all) {
      const i = nextSession(dates, s.public);
      if (i < 0) { waiting.push(s); continue; }
      const st = stocks[s.t], open = st && st.o[i], spyOpen = spy.o[i];
      if (!open || !spyOpen) { skipped.push(Object.assign({ reason: 'no price' }, s)); continue; }
      const key = s.src + s.t;
      if (heldUntil[key] !== undefined && i <= heldUntil[key]) { skipped.push(Object.assign({ reason: 'already held' }, s)); continue; }
      let x = -1;
      for (let j = i; j < dates.length; j++) if (daysBetween(dates[i], dates[j]) >= o.hold) { x = j; break; }
      heldUntil[key] = x < 0 ? Infinity : x;
      trades.push({ s, src: s.src, t: s.t, i, x, open, spyOpen });
    }

    // Value of one trade at the close of day j, after costs, as a fraction gained.
    const gain = (tr, j, stock, open) => {
      const end = tr.x >= 0 && j >= tr.x ? tr.x : j;
      const c = closeAt(stock, end);
      return c == null ? 0 : (c * (1 - fee)) / (open * (1 + fee)) - 1;
    };
    for (const tr of trades) {
      tr.at = j => (j < tr.i ? null : { r: gain(tr, j, stocks[tr.t], tr.open), m: gain(tr, j, spy, tr.spyOpen), closed: tr.x >= 0 && j >= tr.x });
    }
    return { options: o, trades, waiting, skipped, series: src => series(trades, dates.length, src, o.stake) };
  }

  // Day-by-day totals for one portfolio (or every single-dataset portfolio with src = null).
  function series(trades, n, src, stake) {
    const list = trades.filter(t => (src ? t.src === src : t.src !== 'overlap'));
    const out = [];
    for (let j = 0; j < n; j++) {
      let put = 0, pnl = 0, spy = 0, open = 0, count = 0, beat = 0;
      for (const t of list) {
        const v = t.at(j); if (!v) continue;
        put += stake; pnl += stake * v.r; spy += stake * v.m; count++;
        if (!v.closed) open++;
        if (v.r > v.m) beat++;
      }
      out.push({ put, pnl, spy, count, open, beat, r: put ? pnl / put : null, m: put ? spy / put : null });
    }
    return out;
  }
  return { run, overlaps, nextSession, daysBetween, DEFAULTS };
});
