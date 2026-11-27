// Проверка целей meta-refresh редиректов в dist
const fs = require('fs'), path = require('path');
const dist = 'dist';
const files = new Set();
(function walk(d) {
  for (const f of fs.readdirSync(d)) {
    const p = path.join(d, f);
    const s = fs.statSync(p);
    if (s.isDirectory()) walk(p);
    else files.add(p.slice(dist.length + 1).split(path.sep).join('/'));
  }
})(dist);

let total = 0;
const bad = [];
for (const f of files) {
  if (!f.endsWith('.html')) continue;
  const html = fs.readFileSync(path.join(dist, f), 'utf8');
  const m = html.match(/http-equiv="refresh" content="0;url=([^"]+)"/);
  if (!m) continue;
  total++;
  let t = m[1].split('#')[0].split('?')[0];
  if (/^https?:\/\//.test(t)) {
    if (!t.includes('33navesa.ru')) { bad.push([f, m[1], 'внешний']); continue; }
    t = t.replace(/^https?:\/\/33navesa\.ru/, '');
  }
  const clean = t.replace(/^\//, '');
  const ok = clean === '' ? files.has('index.html')
    : files.has(clean) || files.has(clean + '/index.html') || files.has(clean.replace(/\/?$/, '/index.html'));
  if (!ok) bad.push([f, m[1], 'цель не существует']);
}
console.log('Редиректов (meta-refresh):', total, '| битых целей:', bad.length);
for (const [f, t, why] of bad.slice(0, 50)) console.log('  ' + f + '  →  ' + t + '  (' + why + ')');
