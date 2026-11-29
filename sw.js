const CACHE = "financas-__BUILD_VERSION__";
const ASSETS = [
  "./", "./index.html", "./styles.css", "./version.js", "./app.js",
  "./patrimonio.js", "./patrimonio_filha.js", "./manifest.webmanifest", "./icon.svg",
];

self.addEventListener("install", (event) => event.waitUntil(
  caches.open(CACHE).then((cache) => cache.addAll(ASSETS)).then(() => self.skipWaiting())
));
self.addEventListener("activate", (event) => event.waitUntil(self.clients.claim()));
self.addEventListener("fetch", (event) => {
  if (event.request.method !== "GET" || new URL(event.request.url).origin !== self.location.origin) return;
  event.respondWith(caches.open(CACHE).then(async (cache) => {
    const cached = await cache.match(event.request);
    return cached || fetch(event.request);
  }));
});
