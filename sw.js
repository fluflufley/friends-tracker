// GitHub Pages lets browsers reuse saved files for 10 minutes, which can show
// an old version or mix old and new files. This asks the server every time.
self.addEventListener("install", () => self.skipWaiting());
self.addEventListener("activate", (e) => e.waitUntil(self.clients.claim()));
self.addEventListener("fetch", (e) => {
  const { method, url } = e.request;
  if (method !== "GET" || new URL(url).origin !== location.origin) return;
  e.respondWith(fetch(url, { cache: "no-cache" }).catch(() => fetch(e.request)));
});
