// Run before pushing: node tools/stamp.js
// Adds ?v=<hash> to every local css/js link, so a changed file is never served from an old browser cache.
// data/ is skipped because the daily update rewrites it.
const fs = require('fs'), path = require('path'), { createHash } = require('crypto'), { execSync } = require('child_process');
const root = path.join(__dirname, '..');
for (const f of execSync('git ls-files -co --exclude-standard "*.html"', { cwd: root, encoding: 'utf8' }).split('\n').filter(f => f && fs.existsSync(path.join(root, f)) && !/^(vendor|stylesheet)\//.test(f))) {
  const p = path.join(root, f), t = fs.readFileSync(p, 'utf8');
  const u = t.replace(/((?:src|href)=")([^"?:]+\.(?:css|js))(?:\?v=\w+)?"/g, (m, a, r) => {
    const q = r[0] === '/' ? path.join(root, r) : path.join(path.dirname(p), r);
    if (/(^|\/)(data|Build|TemplateData)\//.test(r) || !fs.existsSync(q)) return m;
    return `${a}${r}?v=${createHash('sha1').update(fs.readFileSync(q)).digest('hex').slice(0, 8)}"`;
  });
  if (u !== t) { fs.writeFileSync(p, u); console.log('stamped', f); }
}
