const CACHE = "ogorczak-v3";
const ASSETS = [
  ".", "index.html", "styles.css", "game.js", "manifest.webmanifest",
  "assets/ogorczak-3d.png", "assets/piotr-sprite.png", "assets/marcin-sprite.png",
  "assets/lucyfer.png", "assets/kura.png", "assets/kaczka.png", "assets/ges.png", "assets/indyk.png",
  "assets/bg-kurnik.jpg", "assets/bg-supermarket.jpg", "assets/bg-ksiezyc.jpg", "assets/bg-las.jpg",
  "assets/bg-pociag.jpg", "assets/bg-katakumby.jpg", "assets/bg-bazylika.jpg", "assets/bg-watykan.jpg",
];
self.addEventListener("install", (event) => {
  event.waitUntil(caches.open(CACHE).then((cache) => cache.addAll(ASSETS)).then(() => self.skipWaiting()));
});
self.addEventListener("activate", (event) => {
  event.waitUntil(caches.keys().then((keys) => Promise.all(keys.filter((k) => k !== CACHE).map((k) => caches.delete(k)))));
});
self.addEventListener("fetch", (event) => {
  event.respondWith(
    fetch(event.request).then((response) => {
      const copy = response.clone();
      caches.open(CACHE).then((cache) => cache.put(event.request, copy));
      return response;
    }).catch(() => caches.match(event.request))
  );
});
