/* كاشير المحل — service worker
   بيخلي البرنامج يفتح من غير نت بعد أول زيارة.
   لو غيّرت الملفات، غيّر رقم VERSION عشان المتصفح ينزّل النسخة الجديدة. */
const VERSION = 'v1';
const CACHE = 'daftar-pos-' + VERSION;

const PRECACHE = [
  './',
  './index.html',
  './manifest.json',
  './icon-192.png',
  './icon-512.png',
  './icon-maskable-512.png',
  './apple-touch-icon.png'
];

/* ---------- install: نزّل الملفات واحفظها ---------- */
self.addEventListener('install', (event) => {
  event.waitUntil((async () => {
    const cache = await caches.open(CACHE);
    await Promise.all(PRECACHE.map(async (url) => {
      try {
        const res = await fetch(new Request(url, { cache: 'reload' }));
        if (res && res.ok) await cache.put(url, res);
      } catch (e) { /* ملف مش موجود — كمّل بالباقي */ }
    }));
    await self.skipWaiting();
  })());
});

/* ---------- activate: امسح النسخ القديمة ---------- */
self.addEventListener('activate', (event) => {
  event.waitUntil((async () => {
    const keys = await caches.keys();
    await Promise.all(keys.map((k) => (k === CACHE ? Promise.resolve() : caches.delete(k))));
    await self.clients.claim();
  })());
});

self.addEventListener('message', (event) => {
  if (event.data === 'SKIP_WAITING') self.skipWaiting();
});

function offlinePage() {
  const html = '<!doctype html><html lang="ar" dir="rtl"><meta charset="utf-8">'
    + '<meta name="viewport" content="width=device-width,initial-scale=1">'
    + '<body style="font-family:Tahoma,Arial,sans-serif;background:#f4f6f5;color:#132320;'
    + 'padding:28px 20px;text-align:center;line-height:1.7">'
    + '<h1 style="font-size:20px;margin:0 0 10px">الدفتر لسه مش محمّل على الجهاز ده</h1>'
    + '<p style="color:#6b7c78;margin:0">افتح الصفحة مرة واحدة والنت شغال، وبعد كده هتفتح من غير نت.</p>'
    + '</body></html>';
  return new Response(html, {
    status: 200,
    headers: { 'Content-Type': 'text/html; charset=utf-8' }
  });
}

/* ---------- fetch ---------- */
self.addEventListener('fetch', (event) => {
  const req = event.request;
  if (req.method !== 'GET') return;

  let url;
  try { url = new URL(req.url); } catch (e) { return; }
  if (url.origin !== self.location.origin) return; // حاجات برّه الموقع: سيبها للنت

  if (req.mode === 'navigate') {
    event.respondWith(handleNavigation(event));
    return;
  }
  event.respondWith(handleAsset(req));
});

/* الصفحة نفسها: من الكاش فورًا (سريع + شغال من غير نت)،
   وفي نفس الوقت بنجيب أحدث نسخة من النت ونحدّث الكاش للفتحة اللي بعدها. */
async function handleNavigation(event) {
  const req = event.request;
  const cache = await caches.open(CACHE);

  let cached = null;
  try {
    cached = (await cache.match('./index.html'))
      || (await cache.match('./'))
      || (await cache.match(req, { ignoreSearch: true }));
  } catch (e) { cached = null; }

  const network = fetch(req).then((res) => {
    if (res && res.ok && !res.redirected) {
      cache.put('./index.html', res.clone()).catch(() => {});
    }
    return res;
  });

  if (cached) {
    event.waitUntil(network.catch(() => {}));
    return cached;
  }

  try {
    const res = await network;
    if (res) return res;
  } catch (e) { /* النت قاطع */ }
  return offlinePage();
}

/* باقي الملفات (الأيقونات، المانيفست): من الكاش، ولو مش موجود نجيب من النت ونحفظه */
async function handleAsset(req) {
  const cache = await caches.open(CACHE);
  const cached = await cache.match(req);
  if (cached) return cached;

  try {
    const res = await fetch(req);
    if (res && res.ok && res.type === 'basic') {
      cache.put(req, res.clone()).catch(() => {});
    }
    return res;
  } catch (e) {
    return new Response('', { status: 504, statusText: 'offline' });
  }
}
