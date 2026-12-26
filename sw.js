// 画面の部品をスマホに覚えさせ、2回目からネットを待たずに開く。電波がなくても画面は開く。ピン・人・写真などのデータはここでは覚えない
// FILES は 道具/版をつける.py が書く（手で直さない）。1つでも中身が合わなければ入れ替えないので、新旧の画面が混ざらない
const FILES = {
 "api.js": "0d94901062c0c2f5",
 "conv.json": "0c65d1a3112f267a",
 "https://cdnjs.cloudflare.com/ajax/libs/leaflet.markercluster/1.5.3/MarkerCluster.Default.min.css": "b7df1ae0045ecc7d",
 "https://cdnjs.cloudflare.com/ajax/libs/leaflet.markercluster/1.5.3/MarkerCluster.min.css": "5ea4d37ba829f275",
 "https://cdnjs.cloudflare.com/ajax/libs/leaflet.markercluster/1.5.3/leaflet.markercluster.min.js": "020a517be9a15b99",
 "https://cdnjs.cloudflare.com/ajax/libs/leaflet/1.9.4/leaflet.min.css": "b570abbda963c60b",
 "https://cdnjs.cloudflare.com/ajax/libs/leaflet/1.9.4/leaflet.min.js": "5c9aecfc30e45645",
 "index.html": "f6392bf96c668cd3",
 "login.html": "7c8831199ec79e11",
 "map.html": "b56423d2caee0f8b",
 "muni.json": "46e6f5c31478ffa4",
 "people.html": "2642cb7e552f604e",
 "共通.css": "71699e85bf97a67d",
 "共通.js": "8fbbdcc2170fb4e4",
 "設定.js": "b5b2d4893457dfe9",
 "部品/supabase-2.121.0.js": "4ec3b7e87b1e41c3"
};
const VER = 'd7cd5117', CACHE = 'sv-eigyo-' + VER, FONTS = 'sv-eigyo-fonts';
const LAZY = ['conv.json']; // 重いので、使った時に覚える
const at = f => new URL(f, self.registration.scope).href;
const WANT = new Map(Object.entries(FILES).map(([f, h]) => [at(f), h]));
const isFont = u => /^https:\/\/fonts\.(googleapis|gstatic)\.com\//.test(u);

async function get(url) { // ネットから取り、中身が今の版と同じ時だけ覚える
  const r = await fetch(url, { cache: 'no-cache', credentials: 'omit' });
  if (!r.ok) return r;
  const h = [...new Uint8Array(await crypto.subtle.digest('SHA-256', await r.clone().arrayBuffer()))].map(b => b.toString(16).padStart(2, '0')).join('').slice(0, 16);
  if (h !== WANT.get(url)) return Object.assign(r, { other: true });
  await (await caches.open(CACHE)).put(url, r.clone()).catch(() => {}); // 場所が足りなくても画面は出す
  return r;
}
self.addEventListener('install', e => e.waitUntil((async () => {
  const rs = await Promise.all([...WANT.keys()].filter(u => !LAZY.some(f => u === at(f))).map(get));
  if (rs.some(r => !r.ok || r.other)) throw new Error('画面の版がそろっていません'); // 今の版のまま。次に開いた時にもう一度
  await self.skipWaiting();
})()));
// 消すのは自分の前の版だけ。同じ GitHub にある、ほかのアプリが覚えた物には触らない
self.addEventListener('activate', e => e.waitUntil(caches.keys()
  .then(ks => Promise.all(ks.filter(k => k.startsWith('sv-eigyo-') && k !== CACHE && k !== FONTS).map(k => caches.delete(k)))).then(() => self.clients.claim())));
self.addEventListener('fetch', e => {
  if (e.request.method !== 'GET') return;
  const u = new URL(e.request.url); u.search = isFont(u.href) ? u.search : ''; u.hash = '';
  const url = u.href;
  if (WANT.has(url)) e.respondWith(caches.open(CACHE).then(c => c.match(url)).then(r => r || get(url))); // ほかのアプリに消されていたら、取り直して覚える
  else if (isFont(url)) e.respondWith(caches.open(FONTS).then(async c => await c.match(url) ||
    fetch(url, { credentials: 'omit' }).then(r => { if (r.ok) c.put(url, r.clone()).catch(() => {}); return r; })));
});
