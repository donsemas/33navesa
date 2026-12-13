// Проверка живого сайта: как сервер отвечает на мусорный адрес.
// Запуск: node scripts/check-404.cjs [https://33navesa.ru]
// Ловит типичную ошибку хостинга: несуществующий URL отдаёт 301 на /404.html
// (и тот 200) вместо честного 404/410.
const https = require('https');

const base = (process.argv[2] || 'https://33navesa.ru').replace(/\/$/, '');
const rnd = Math.random().toString(36).slice(2, 10);

function head(path) {
  return new Promise((resolve) => {
    const req = https.request(
      base + path,
      { method: 'GET', headers: { 'User-Agent': 'Mozilla/5.0 (33navesa check-404)' }, timeout: 15000 },
      (res) => {
        res.resume();
        resolve({ status: res.statusCode, location: res.headers.location || '' });
      }
    );
    req.on('timeout', () => { req.destroy(); resolve({ status: 0, location: 'timeout' }); });
    req.on('error', (e) => resolve({ status: 0, location: String(e.message || e) }));
    req.end();
  });
}

(async () => {
  const results = [];
  results.push(['мусорный адрес', await head(`/check-404-${rnd}/`)]);
  results.push(['главная', await head('/')]);
  results.push(['хаб навесов', await head('/katalog/navesy/')]);
  results.push(['/katalog/ (301)', await head('/katalog/')]);

  let bad = 0;
  for (const [name, r] of results) {
    console.log(`  ${name.padEnd(20)} ${r.status}${r.location ? ' -> ' + r.location : ''}`);
  }
  const junk = results[0][1];
  if (!(junk.status === 404 || junk.status === 410)) {
    bad++;
    console.log('\n✗ ОШИБКА: несуществующий адрес должен отдавать 404 или 410.');
    if (junk.status === 301 || junk.status === 302) console.log('  Похоже, хостинг редиректит ошибки на страницу 404 — нужен правильный обработчик.');
  }
  if (results[1][1].status !== 200) { bad++; console.log('✗ главная не отдаёт 200'); }
  if (results[2][1].status !== 200) { bad++; console.log('✗ /katalog/navesy/ не отдаёт 200'); }
  if (![301, 308].includes(results[3][1].status)) { bad++; console.log('✗ /katalog/ должен отдавать 301'); }

  console.log(bad ? `\nПроблем: ${bad}` : '\nOK: 404/410 и редиректы в порядке');
  process.exit(bad ? 1 : 0);
})();
