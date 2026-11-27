// 1) canonical не совпадает со своим URL (кроме страниц-редиректов)
// 2) URL из sitemap, которых нет в dist
const fs = require('fs'), path = require('path');
const dist = 'dist';
const files = new Set();
const pages = new Set();
(function walk(d) {
  for (const f of fs.readdirSync(d)) {
    const p = path.join(d, f);
    const s = fs.statSync(p);
    if (s.isDirectory()) walk(p);
    else {
      files.add(p.slice(dist.length + 1).split(path.sep).join('/'));
      if (f === 'index.html') pages.add(p.slice(dist.length + 1, p.length - 'index.html'.length).split(path.sep).join('/'));
    }
  }
})(dist);

console.log('=== CANONICAL != СВОЙ URL (не редиректы) ===');
let canIssues = 0;
for (const f of files) {
  if (!f.endsWith('index.html')) continue;
  const html = fs.readFileSync(path.join(dist, f), 'utf8');
  if (html.includes('http-equiv="refresh"')) continue;
  const self = '/' + f.slice(0, -'index.html'.length);
  const m = html.match(/rel="canonical" href="([^"]+)"/);
  if (!m) { console.log('  БЕЗ canonical: ' + self); canIssues++; continue; }
  let c = m[1].replace(/^https?:\/\/33navesa\.ru/, '');
  if (c !== self) {
    console.log('  ' + self + '  →  canonical: ' + m[1]);
    canIssues++;
  }
}
console.log('Проблем с canonical:', canIssues);

console.log('\n=== SITEMAP vs DIST ===');
let sm = [];
for (const f of files) {
  if (f.endsWith('.xml')) {
    const xml = fs.readFileSync(path.join(dist, f), 'utf8');
    for (const mm of xml.matchAll(/<loc>([^<]+)<\/loc>/g)) sm.push(mm[1]);
  }
}
const smUrls = sm.map((u) => u.replace(/^https?:\/\/33navesa\.ru/, '').replace(/\/?$/, '/') === '/' ? '/' : u.replace(/^https?:\/\/33navesa\.ru/, ''));
let missing = 0;
for (const u of new Set(smUrls)) {
  const clean = u.replace(/^\//, '').replace(/\/$/, '');
  const ok = clean === '' ? files.has('index.html') : files.has(clean + '/index.html') || files.has(clean);
  if (!ok) { console.log('  в sitemap, нет в dist: ' + u); missing++; }
}
console.log('URL в sitemap:', new Set(smUrls).size, '| нет в dist:', missing);
