const http = require('http');
const fs = require('fs');
const path = require('path');

const PORT = 3000;

const serverWishes = [
  { id: 101, title: 'Бездротові навушники Sony WH-1000XM5', price: 12500, priority: 'високий', url: 'https://rozetka.com.ua', purchased: false },
  { id: 102, title: 'Механічна клавіатура Keychron K2', price: 4200, priority: 'середній', url: 'https://hotline.ua', purchased: false },
  { id: 103, title: 'Зовнішній SSD Samsung T7 1TB', price: 4600, priority: 'високий', url: 'https://rozetka.com.ua', purchased: false },
  { id: 104, title: 'Настільна LED-лампа Xiaomi', price: 1100, priority: 'низький', url: '', purchased: true },
  { id: 105, title: 'Ергономічне крісло', price: 9800, priority: 'середній', url: 'https://epicentrk.ua', purchased: false },
  { id: 106, title: 'Портативний павербанк 20000 mAh', price: 2100, priority: 'високий', url: '', purchased: true }
];

const MIME_TYPES = {
  '.html': 'text/html; charset=utf-8',
  '.css': 'text/css; charset=utf-8',
  '.js': 'application/javascript; charset=utf-8',
  '.json': 'application/json; charset=utf-8',
  '.png': 'image/png',
  '.jpg': 'image/jpeg',
  '.svg': 'image/svg+xml'
};

function sendJson(res, statusCode, payload) {
  res.writeHead(statusCode, { 'Content-Type': 'application/json; charset=utf-8' });
  res.end(JSON.stringify(payload, null, 2));
}

const server = http.createServer((req, res) => {
  const parsedUrl = new URL(req.url, `http://${req.headers.host}`);
  const pathname = parsedUrl.pathname;

  if (req.method === 'GET' && pathname === '/api/wishes') {
    sendJson(res, 200, serverWishes);
    return;
  }

  const singleWishMatch = pathname.match(/^\/api\/wishes\/(\d+)$/);
  if (req.method === 'GET' && singleWishMatch) {
    const wishId = Number(singleWishMatch[1]);
    const wish = serverWishes.find((item) => item.id === wishId);

    if (!wish) {
      sendJson(res, 404, { error: `Бажання з id=${wishId} не знайдено` });
      return;
    }

    sendJson(res, 200, wish);
    return;
  }

  if (pathname.startsWith('/api/')) {
    sendJson(res, 404, { error: 'Ендпоінт API не знайдено' });
    return;
  }

  const relativePath = pathname === '/' ? 'index.html' : pathname.replace(/^\/+/, '');
  const filePath = path.join(__dirname, relativePath);

  if (!filePath.startsWith(__dirname)) {
    sendJson(res, 403, { error: 'Доступ заборонено' });
    return;
  }

  fs.readFile(filePath, (err, content) => {
    if (err) {
      if (err.code === 'ENOENT') {
        res.writeHead(404, { 'Content-Type': 'text/plain; charset=utf-8' });
        res.end('404 — Файл не знайдено');
      } else {
        res.writeHead(500, { 'Content-Type': 'text/plain; charset=utf-8' });
        res.end('500 — Внутрішня помилка сервера');
      }
      return;
    }

    const ext = path.extname(filePath).toLowerCase();
    const contentType = MIME_TYPES[ext] || 'application/octet-stream';
    res.writeHead(200, { 'Content-Type': contentType });
    res.end(content);
  });
});

server.listen(PORT, () => {
  console.log(`Сервер запущено: http://localhost:${PORT}`);
  console.log(`Ендпоінт списку: http://localhost:${PORT}/api/wishes`);
  console.log(`Ендпоінт деталей: http://localhost:${PORT}/api/wishes/101`);
});