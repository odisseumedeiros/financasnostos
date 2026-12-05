// sw.js — Cache-First: o app inteiro é local (sem CDN), então abre e funciona 100% offline.
// As chamadas à API do GitHub (outro domínio) nunca passam por aqui.
// Ao alterar qualquer arquivo do app, incremente VERSION para forçar a atualização do cache.
const VERSION = 'fp-v215';
const LOCAL = ['./', 'index.html', 'styles.css', 'chart.umd.min.js', 'app.js', 'sx.js', 'db.js', 'cloud-sync.js', 'login.js', 'config.js', 'manifest.json', 'gota.mp3'];
const OPT = ['fonts/inter-400.woff2', 'fonts/inter-500.woff2', 'fonts/inter-600.woff2', 'fonts/inter-700.woff2', 'fonts/inter-800.woff2', 'ic-nostos-180.png', 'ic-nostos-192.png', 'ic-nostos-512.png', 'ic-nostos-m512.png', 'ic-nostos2-180.png', 'ic-nostos2-192.png', 'ic-nostos2-512.png', 'ic-nostos2-m512.png']; // ícones: não bloqueiam a instalação se faltar algum // ícones: não bloqueiam a instalação se faltar algum // ícones: não bloqueiam a instalação se faltar algum

self.addEventListener('install', e => e.waitUntil((async () => {
  const c = await caches.open(VERSION);
  await c.addAll(LOCAL);
  await Promise.allSettled(OPT.map(u => c.add(u)));
  self.skipWaiting();
})()));

self.addEventListener('activate', e => e.waitUntil((async () => {
  for (const k of await caches.keys()) if (k !== VERSION && k !== 'fp-cfg') await caches.delete(k); // 'fp-cfg' guarda a configuração dos lembretes
  await self.clients.claim();
})()));

self.addEventListener('fetch', e => {
  const r = e.request, u = new URL(r.url);
  if (r.method !== 'GET' || u.origin !== location.origin || u.pathname.startsWith('/api/')) return;
  e.respondWith(
    caches.match(r).then(hit => hit || fetch(r).then(res => {
      if (res && res.ok) { const cp = res.clone(); caches.open(VERSION).then(c => c.put(r, cp)); }
      return res;
    }).catch(() => r.mode === 'navigate' ? caches.match('index.html') : undefined))
  );
});

/* ---- Lembretes em segundo plano (Android/Chrome com o app instalado; depende do sistema) ---- */
const hojeStr = o => new Date(Date.now() - new Date().getTimezoneOffset() * 6e4 + o * 864e5).toISOString().slice(0, 10);
async function remind() {
  const cache = await caches.open('fp-cfg'), r = await cache.match('notif.json'); if (!r) return;
  const cfg = await r.json(); if (!cfg.on) return;
  const hoje = hojeStr(0), d7 = hojeStr(7), last = await cache.match('last.json'); if (last && (await last.text()) === hoje) return;
  const db = await new Promise((ok, err) => { const q = indexedDB.open('financas_pessoais', 3); q.onsuccess = () => ok(q.result); q.onerror = () => err(q.error); });
  if (!db.objectStoreNames.contains('transactions')) return;
  const all = await new Promise(ok => { const q = db.transaction('transactions').objectStore('transactions').getAll(); q.onsuccess = () => ok(q.result); });
  const p = all.filter(t => !t.deleted && t.status === 'pending' && ((t.type === 'expense' && !t.cardId) || (t.type === 'income' && cfg.rec)));
  const od = p.filter(t => t.date < hoje).length, td = p.filter(t => t.date === hoje).length, s7 = p.filter(t => t.date > hoje && t.date <= d7).length, parts = [];
  if (cfg.over && od) parts.push(`${od} vencido${od > 1 ? 's' : ''}`); if (cfg.today && td) parts.push(`${td} vence${td > 1 ? 'm' : ''} hoje`); if (cfg.soon && s7) parts.push(`${s7} nos próximos 7 dias`);
  if (!parts.length) return;
  await self.registration.showNotification('Lembretes financeiros', { body: parts.join(' · '), icon: 'ic-nostos-192.png', badge: 'ic-nostos-192.png', tag: 'fp-reminder', data: { go: 'payments' } });
  await cache.put('last.json', new Response(hoje));
}
self.addEventListener('periodicsync', e => { if (e.tag === 'fp-reminders') e.waitUntil(remind()); });
self.addEventListener('push', e => {
  let d = {}; try { d = e.data.json(); } catch { }
  e.waitUntil(self.registration.showNotification(d.title || 'Nostos Finanças', { body: d.body || '', icon: 'ic-nostos-192.png', badge: 'ic-nostos-192.png', tag: 'fp-reminder', renotify: true, data: { go: d.go || 'payments' } }));
});
self.addEventListener('notificationclick', e => {
  e.notification.close();
  e.waitUntil((async () => {
    const cs = await clients.matchAll({ type: 'window', includeUncontrolled: true });
    if (cs[0]) { await cs[0].focus(); cs[0].postMessage({ go: 'payments' }); } else await clients.openWindow('./?v=payments');
  })());
});
