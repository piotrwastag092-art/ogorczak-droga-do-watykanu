const CACHE = "ogorczak-v90";
const ASSETS = [
  ".", "index.html", "styles.css", "game.js", "manifest.webmanifest",
  "assets/ogorczak-3d.png", "assets/piotr-sprite.png", "assets/marcin-sprite.png", "assets/piotr-anim.png", "assets/marcin-anim.png", "assets/brainrot-tungtung.png", "assets/brainrot-tralalero.png", "assets/brainrot-ballerina.png", "assets/brainrot-cappuccino.png", "assets/brainrot-patapim.png", "assets/brainrot-bombardiro.png",
  "assets/lucyfer.png", "assets/kura.png", "assets/kaczka.png", "assets/ges.png", "assets/indyk.png",
  "assets/bg-kurnik.jpg", "assets/bg-supermarket.jpg", "assets/bg-ksiezyc.jpg", "assets/bg-las.jpg", "assets/mapa-swiata.jpg", "assets/pociag-mapa.png",
  "assets/setka-indyk.jpg","assets/setka-ges.jpg","assets/setka-krolowa.jpg","assets/setka-tramwaj.jpg",
  "assets/setka-tungtung.jpg","assets/setka-tralalero.jpg","assets/setka-ballerina.jpg","assets/setka-cappuccino.jpg","assets/setka-patapim.jpg","assets/setka-bombardiro.jpg", "assets/lodowka-tramwaj.png", "assets/portal.png", "assets/drogowskaz.png", "assets/domek-lucyfera.png", "assets/fontanna.png", "assets/stragan.png", "assets/biletomat.png", "assets/pierog.png", "assets/lucyfer-sen.png", "assets/lucyfer-jedzenie.png", "assets/lucyfer-zabawa.png", "assets/lucyfer-spacer.png",
  "assets/bg-pociag.jpg", "assets/bg-katakumby.jpg", "assets/bg-bazylika.jpg", "assets/bg-watykan.jpg",
  "assets/voices/tungtung.mp3", "assets/voices/tralalero.mp3", "assets/voices/ballerina.mp3", "assets/voices/cappuccino.mp3", "assets/voices/patapim.mp3", "assets/voices/bombardiro.mp3", "assets/voices/indyk.mp3", "assets/voices/ges.mp3", "assets/voices/krolowa.mp3", "assets/voices/tramwaj.mp3",
  "assets/akt2-port.jpg", "assets/akt2-jungle.jpg", "assets/akt2-desert.jpg", "assets/akt2-toasttown.jpg", "assets/akt2-pineapple.jpg", "assets/akt2-deep.jpg", "assets/akt2-ark.jpg", "assets/akt2-kitchen.jpg", "assets/mapa-akt2.jpg", "assets/arka-mapa.png",
  "assets/brainrot-chimpanzini.png", "assets/brainrot-lirili.png", "assets/brainrot-frigo.png", "assets/brainrot-blueberrinni.png", "assets/brainrot-orangutini.png", "assets/brainrot-rhino.png", "assets/brainrot-giraffa.png",
  "assets/setka-chimpanzini.jpg", "assets/setka-lirili.jpg", "assets/setka-frigo.jpg", "assets/setka-blueberrinni.jpg", "assets/setka-orangutini.jpg", "assets/setka-rhino.jpg", "assets/setka-giraffa.jpg",
  "assets/voices/chimpanzini.mp3", "assets/voices/lirili.mp3", "assets/voices/rhino.mp3", "assets/voices/orangutini.mp3", "assets/voices/blueberrinni.mp3", "assets/voices/frigo.mp3", "assets/voices/giraffa.mp3",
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
