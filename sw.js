'use strict';
const CACHE_NAME = 'moonlight-post-v57';
const CORE_ASSETS = [
 './',
 './index.html',
 './style.css',
 './manifest.json',
 './art.js',
 './crossing.js',
 './game.js',
 './data/local-data.js',
 './assets/fonts/nunito.css',
 './assets/icons/icon-192.png',
 './assets/icons/icon-512.png',
 './assets/art/upriver.webp', './assets/art/forest-route.webp',
 './assets/art/forest-route-portrait.webp',
 './assets/art/boat.webp',
 './assets/art/postie.webp',
 './assets/art/tangtang.webp',
 './assets/art/footbridge.webp',
 './assets/art/duck.webp',
 './assets/art/bear.webp',
 './assets/art/frog.webp',
 './assets/art/bird.webp',
 './assets/art/lamp.webp',
 './assets/art/hat.webp',
 './assets/art/one-bread.webp',
 './assets/art/one-milk.webp',
 './assets/art/one-cake.webp',
 './assets/art/one-juice.webp',
 './assets/art/green-book.webp',
 './assets/art/blue-book.webp',
 './assets/art/green-ruler.webp',
 './assets/art/blue-ruler.webp',
 './assets/art/clock.webp',
 './assets/art/radio.webp',
 './assets/art/flower.webp',
 './assets/art/blue-kite.webp',
 './assets/art/yellow-kite.webp',
 './assets/art/blue-guitar.webp',
 './assets/art/yellow-guitar.webp',
 './assets/art/ball.webp',
 './assets/art/camera.webp',
 './assets/art/shell.webp',
 './assets/art/red-bus.webp',
 './assets/art/blue-bus.webp',
 './assets/art/red-train.webp',
 './assets/art/blue-train.webp',
 './assets/art/red-balloon.webp',
 './assets/art/blue-balloon.webp',
 './assets/art/red-robot.webp',
 './assets/art/blue-robot.webp',
 './assets/art/monster.webp',
 './assets/art/alien.webp',
 './src/reed-cove.css',
 './src/reed-cove.js',
 './src/native-bridge.js',
 './src/time-guard.js',
 './src/mailbag.js',
 './src/challenge-modes.js',
 './src/adaptive-post.js',
 './src/state.js',
 './src/assessment.js',
 './src/parent-panel.js',
 './src/sfx.js',
 './src/audio.js',
 './src/phrase-audio.js',
 './src/speech.js',
 './src/echo-speak.js',
 './src/word-warmup.js',
 './src/basket-builder.js',
 './src/scene-search.js',
 './src/near-far-desk.js',
 './src/who-whose-mail.js',
 './src/dialogue-reply.js',
 './src/wordbook.js',
 './src/river-map.js',
 './src/journal.js',
 './src/world-view.js'
];

self.addEventListener('install', event => {
 event.waitUntil(
  caches.open(CACHE_NAME).then(cache => cache.addAll(CORE_ASSETS)).then(() => self.skipWaiting())
 );
});

self.addEventListener('activate', event => {
 event.waitUntil(
  caches.keys().then(keys => Promise.all(keys.filter(k => k !== CACHE_NAME).map(k => caches.delete(k))))
   .then(() => self.clients.claim())
 );
});

self.addEventListener('fetch', event => {
 if(event.request.method !== 'GET') return;
 if(event.request.headers.has('range')) return;
 const url = new URL(event.request.url);
 if(url.origin !== self.location.origin) return;
 event.respondWith(
  caches.match(event.request).then(cached => {
   const fetched = fetch(event.request).then(response => {
    const cc = (response?.headers?.get('cache-control') || '').toLowerCase();
    if(response && response.status === 200 && !cc.includes('no-store')){
     const copy = response.clone();
     caches.open(CACHE_NAME).then(cache => cache.put(event.request, copy));
    }
    return response;
   }).catch(() => cached);
   return cached || fetched;
  })
 );
});
