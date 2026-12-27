const test = require('node:test'), assert = require('node:assert');
const Sim = require('../sim.js');
const dates = ['2026-01-02', '2026-01-05', '2026-01-06', '2026-01-07', '2026-01-08'];
const all = a => Object.fromEntries(a.map((v, i) => [i, v]));
const prices = { dates, stocks: {
  SPY: { i0: 0, o: all([100, 100, 100, 100, 100]), c: [100, 101, 102, 103, 104] },
  AAA: { i0: 0, o: all([10, 10, 20, 10, 10]), c: [10, 15, 22, 11, 30] } } };
const sig = (src, t, d, x) => Object.assign({ id: src + t + d, src, t, name: t, public: d, why: '' }, x);
const near = (a, b) => assert.ok(Math.abs(a - b) < 1e-9, a + ' vs ' + b);

test('buys at the next open, never on the filing day', () => {
  const r = Sim.run([sig('insiders', 'AAA', '2026-01-05')], prices, { cost: 0 });
  assert.equal(dates[r.trades[0].i], '2026-01-06'); assert.equal(r.trades[0].open, 20);
});
test('weekend filing is bought on Monday', () => {
  assert.equal(dates[Sim.nextSession(dates, '2026-01-03')], '2026-01-05');
});
test('sells after the holding period and then stops moving', () => {
  const t = Sim.run([sig('insiders', 'AAA', '2026-01-02')], prices, { cost: 0, hold: 2 }).trades[0];
  assert.equal(dates[t.x], '2026-01-07'); near(t.at(3).r, 0.1); near(t.at(4).r, 0.1); near(t.at(4).m, 0.03);
});
test('later prices cannot change earlier results', () => {
  const s = [sig('insiders', 'AAA', '2026-01-02')];
  const cut = { dates: dates.slice(0, 3), stocks: { SPY: { i0: 0, o: prices.stocks.SPY.o, c: [100, 101, 102] }, AAA: { i0: 0, o: prices.stocks.AAA.o, c: [10, 15, 22] } } };
  near(Sim.run(s, cut).trades[0].at(2).r, Sim.run(s, prices).trades[0].at(2).r);
});
test('filing with no trading day after it waits', () => {
  const r = Sim.run([sig('congress', 'AAA', '2026-01-08')], prices); assert.equal(r.waiting.length, 1); assert.equal(r.trades.length, 0);
});
test('does not double up on a held stock', () => {
  const r = Sim.run([sig('insiders', 'AAA', '2026-01-02'), sig('insiders', 'AAA', '2026-01-05')], prices);
  assert.equal(r.trades.length, 1); assert.equal(r.skipped[0].reason, 'already held');
});
test('overlap starts at the second dataset, and needs two different ones', () => {
  const r = Sim.run([sig('insiders', 'AAA', '2026-01-02'), sig('congress', 'AAA', '2026-01-06')], prices);
  const o = r.trades.filter(t => t.src === 'overlap'); assert.equal(o.length, 1); assert.equal(dates[o[0].i], '2026-01-07');
  assert.equal(Sim.overlaps([sig('insiders', 'AAA', '2026-01-02'), sig('insiders', 'AAA', '2026-01-06')], 90).length, 0);
});
test('costs are charged both ways; overlap is not double counted in the total', () => {
  const r = Sim.run([sig('insiders', 'AAA', '2026-01-02'), sig('congress', 'AAA', '2026-01-02')], prices, { cost: 1 });
  near(r.trades[0].at(1).r, (15 * 0.99) / (10 * 1.01) - 1); assert.equal(r.series(null)[1].count, 2);
});
test('one-buyer limit filters insider signals only', () => {
  const r = Sim.run([sig('insiders', 'AAA', '2026-01-02', { share: 87 })], prices, { maxShare: 80 }); assert.equal(r.trades.length, 0);
});
