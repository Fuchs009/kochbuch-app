// Hält die App auf dem Gerät bereit, auch ohne Internet.
// VERSION muss zur obersten Nummer in neuigkeiten.js passen, das prüft werkzeug/ausliefern.py.
const VERSION = '1.8.2', PREFIX = 'kochbuch-', LAGER = PREFIX + VERSION;
const ROOT = new URL('./', self.registration.scope).href;
const DATEIEN = ['./', 'app.css', 'app.js', 'anleitung.js', 'bilder.js', 'zentrale.js', 'neuigkeiten.js', 'fuchsfenster.js', 'fuchsfenster.css', 'fuchs-koch.webp', 'daten/start.json', 'fonts/figtree.woff2', 'fonts/source-serif.woff2', 'manifest.webmanifest', 'icon-192.png', 'icon-180.png', 'icon-512.png', 'icon-maskable-512.png'];

self.addEventListener('install', e => e.waitUntil((async () => {
  const c = await caches.open(LAGER);
  try { await c.addAll(DATEIEN.map(d => new Request(d, {cache: 'reload'}))); } catch (f) { await caches.delete(LAGER); throw f; }
  // Kein skipWaiting: Die neue Version startet erst nach Tipp auf „Jetzt aktualisieren“.
})()));
self.addEventListener('message', e => { if (e.data?.type === 'SKIP_WAITING') self.skipWaiting(); });
self.addEventListener('activate', e => e.waitUntil((async () => {
  const alt = (await caches.keys()).filter(n => n.startsWith(PREFIX) && n !== LAGER);
  // Bisherige Version merken, damit die App danach „von … auf …“ zeigen kann
  const von = alt.map(n => n.slice(PREFIX.length)).sort((a, b) => a.localeCompare(b, 'en', {numeric: true}))[0];
  if (von) await (await caches.open(LAGER)).put(ROOT + 'vorher', new Response(von));
  for (const n of alt) await caches.delete(n);
  await self.clients.claim();
})()));

self.addEventListener('fetch', e => {
  const u = new URL(e.request.url);
  if (u.origin !== location.origin) return;
  // Eine Datei wurde aus WhatsApp oder einer anderen App ans Kochbuch geteilt
  if (e.request.method === 'POST' && u.pathname.endsWith('/teilen')) {
    e.respondWith((async () => {
      const d = (await e.request.formData()).get('datei');
      if (d) await (await caches.open('geteilt')).put('geteilt', new Response(d));
      return Response.redirect('./?geteilt#einkauf', 303);
    })());
    return;
  }
  if (e.request.method !== 'GET') return;
  // Testversion aus der Fuchs-Zentrale
  if (e.request.mode === 'navigate' && u.href.startsWith(ROOT + 'test/')) {
    e.respondWith(caches.open('kochbuch_test').then(c => c.match(ROOT + 'test/')).then(r => r || Response.redirect(ROOT)));
    return;
  }
  e.respondWith((async () => {
    const c = await caches.open(LAGER);
    return (await c.match(e.request.mode === 'navigate' ? './' : e.request, {ignoreSearch: true})) || fetch(e.request);
  })());
});
