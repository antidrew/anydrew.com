// Boils the simulator's data down to one small file for the home page, the planet and Beat Congress.
const fs = require('fs'), path = require('path'), S = require('../sim.js'), dir = path.join(__dirname, '../data/');
const read = f => JSON.parse(fs.readFileSync(dir + f, 'utf8')), prices = read('prices.json'), last = prices.dates.length - 1;
const pct = v => +(v * 100).toFixed(1);
const picks = S.run(read('signals.json').signals, prices, {}).trades.filter(t => t.src !== 'overlap').map(t => {
  const r = [], m = [];
  for (let j = t.i; j <= last; j++) { const v = t.at(j); r.push(pct(v.r)); m.push(pct(v.m)); }
  const end = t.at(last);
  return { b: end.r > end.m ? 1 : 0, t: t.t, n: t.s.name, w: t.s.why, d: prices.dates[t.i], r, m };
});
if (picks.length < 50) throw new Error('only ' + picks.length + ' picks, not saving');
fs.writeFileSync(dir + 'picks.js', '// Made by collector/picks.js, do not edit\nwindow.PICKS=' + JSON.stringify(picks.slice(-160)) + ';\nwindow.SCORE=' + JSON.stringify([picks.filter(p => p.b).length, picks.length]) + ';\n');
console.log(picks.length + ' picks, ' + picks.filter(p => p.b).length + ' ahead of the S&P');
