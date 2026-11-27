// Проверка внутренних ссылок и картинок в dist
const fs = require('fs'), path = require('path');
const dist = 'dist';
const files = new Set();
let pageCount = 0;

(function walk(d) {
  for (const f of fs.readdirSync(d)) {
    const p = path.join(d, f);
    const s = fs.statSync(p);
    if (s.isDirectory()) walk(p);
    else {
      files.add(p.slice(dist.length + 1).split(path.sep).join('/'));
      if (f === 'index.html') pageCount++;
    }
  }
})(dist);
console.log('HTML-страниц:', pageCount, '| файлов всего:', files.size);

const broken = {};
let checked = 0;
for (const f of files) {
  if (!f.endsWith('.html')) continue;
  const html = fs.readFileSync(path.join(dist, f), 'utf8');
  const re = /(href|src)="([^"]+)"/g;
  let m;
  while ((m = re.exec(html))) {
    let u = m[2];
    checked++;
    if (u.startsWith('#') || u.startsWith('mailto:') || u.startsWith('tel:') || u.startsWith('javascript:')) continue;
    if (/^https?:\/\//.test(u)) {
      if (!u.includes('33navesa.ru')) continue; // внешняя ссылка
      u = u.replace(/^https?:\/\/33navesa\.ru/, '');
    }
    u = u.split('#')[0].split('?')[0];
    if (!u || !u.startsWith('/')) continue;
    const clean = u.slice(1);
    const candidates = [
      clean === '' ? 'index.html' : clean,
      clean.endsWith('/') ? clean + 'index.html' : clean + '/index.html',
    ];
    if (candidates.some((c) => files.has(c))) continue;
    const key = m[2].slice(0, 120);
    (broken[key] = broken[key] || []).push(f);
  }
}
const n = Object.keys(broken).length;
console.log('Ссылок/ресурсов проверено:', checked, '| уникальных битых URL:', n);
for (const [k, srcs] of Object.entries(broken)) {
  console.log('\n  ' + k + '  (' + srcs.length + ' стр.)');
  for (const s of srcs.slice(0, 3)) console.log('      из: ' + s);
  if (srcs.length > 3) console.log('      ...и ещё ' + (srcs.length - 3));
}
