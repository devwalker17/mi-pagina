// Entrega la app descifrada a esta pestaña. Sin la clave guardada, deja pasar la página del candado.
const TYPES = { html: 'text/html; charset=utf-8', js: 'text/javascript', css: 'text/css', wasm: 'application/wasm', json: 'application/json' };
let key = null;
let files = null;

const saved = () =>
  new Promise((ok) => {
    const open = indexedDB.open('candado', 1);
    open.onupgradeneeded = () => open.result.createObjectStore('k');
    open.onerror = () => ok(null);
    open.onsuccess = () => {
      const get = open.result.transaction('k').objectStore('k').get('clave');
      get.onsuccess = () => (open.result.close(), ok(get.result ?? null));
      get.onerror = () => (open.result.close(), ok(null));
    };
  });
const unseal = async (res) => {
  if (!res.ok) throw new Error(`HTTP ${res.status}`);
  const b = await res.arrayBuffer();
  return crypto.subtle.decrypt({ name: 'AES-GCM', iv: b.slice(0, 12) }, key, b.slice(12));
};
const load = async () => {
  key = await saved();
  files = null;
  if (key) files = JSON.parse(new TextDecoder().decode(await unseal(await fetch('d/lista.bin', { cache: 'no-store' }))));
};

self.addEventListener('install', () => self.skipWaiting());
self.addEventListener('activate', (e) => e.waitUntil(self.clients.claim()));
self.addEventListener('fetch', (e) => {
  const url = new URL(e.request.url);
  const root = new URL(self.registration.scope);
  if (e.request.method !== 'GET' || url.origin !== root.origin || !url.pathname.startsWith(root.pathname)) return;
  const path = url.pathname.slice(root.pathname.length);
  if (path.startsWith('d/') || path === 'params.json' || path === 'sw.js') return;
  e.respondWith(
    (async () => {
      const page = e.request.mode === 'navigate';
      try {
        // Cada vez que se abre la app se busca la versión más reciente.
        if (page || !files) await load();
        const name = path || 'index.html';
        if (files?.[name]) {
          return new Response(await unseal(await fetch(`d/${files[name]}`)), { headers: { 'Content-Type': TYPES[name.split('.').pop()] ?? 'application/octet-stream' } });
        }
      } catch (err) {
        console.error(err);
      }
      return fetch(e.request);
    })(),
  );
});
