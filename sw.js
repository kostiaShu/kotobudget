// Після будь-якої зміни файлів додатка збільш номер, інакше телефон покаже стару версію.
const VERSION = 'kv-4';
const FILES = ['./',
  'FiraSans-Bold.ttf',
  'FiraSans-Medium.ttf',
  'FiraSansExtraCondensed-Black.ttf',
  'app.js',
  'calc.js',
  'cats/big.webp',
  'cats/broke.webp',
  'cats/c-clothes.webp',
  'cats/c-food.webp',
  'cats/c-fun.webp',
  'cats/c-gifts.webp',
  'cats/c-health.webp',
  'cats/c-home.webp',
  'cats/c-other.webp',
  'cats/c-tech.webp',
  'cats/c-transport.webp',
  'cats/check.webp',
  'cats/free.webp',
  'cats/head-z.png',
  'cats/head.svg',
  'cats/head.webp',
  'cats/hello.webp',
  'cats/long.webp',
  'cats/low.webp',
  'cats/over.webp',
  'cats/saved.webp',
  'cats/walk.webp',
  'demo.js',
  'head3d.js',
  'icon-180.png',
  'manifest.webmanifest',
  'meow.wav',
  'meow2.wav',
  'sound.js',
  'style.css',
];

self.addEventListener('install', e => e.waitUntil(
  caches.open(VERSION).then(c => c.addAll(FILES.map(f => new Request(f, { cache: 'reload' })))).then(() => self.skipWaiting())));
self.addEventListener('activate', e => e.waitUntil(
  caches.keys().then(ks => Promise.all(ks.filter(k => k.startsWith('kv-') && k !== VERSION).map(k => caches.delete(k)))).then(() => self.clients.claim())));
self.addEventListener('fetch', e => {
  if (e.request.method !== 'GET' || new URL(e.request.url).origin !== location.origin) return;
  e.respondWith(caches.open(VERSION).then(c => c.match(e.request, { ignoreSearch: true })).then(r => r || fetch(e.request)));
});
