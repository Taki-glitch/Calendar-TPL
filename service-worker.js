/****************************************************
 * 📦 SERVICE WORKER — Planning TPL
 ****************************************************/

const CACHE_VERSION = "v4.7";
const CACHE_NAME = `tpl-calendar-cache-${CACHE_VERSION}`;

const ASSETS = [
  "./",
  "./index.html",
  "./offline.html",
  "./style.css",
  "./script.js",
  "./admin.js",
  "./instructions.html",
  "./gestion.html",
  "./gestion.js",
  "./manifest.json",
  "./tpl-logo.png",

  // FullCalendar
  "https://cdn.jsdelivr.net/npm/fullcalendar@6.1.15/index.global.min.css",
  "https://cdn.jsdelivr.net/npm/fullcalendar@6.1.15/index.global.min.js"
];

/****************************************************
 * 🧱 INSTALLATION — Mise en cache des assets statiques
 ****************************************************/
self.addEventListener("install", (event) => {
  console.log("✅ Service Worker installé — version", CACHE_VERSION);
  event.waitUntil(
    caches.open(CACHE_NAME)
      .then((cache) => cache.addAll(ASSETS))
      .then(() => self.skipWaiting())
  );
});

/****************************************************
 * 🚀 ACTIVATION — Nettoyage anciens caches
 ****************************************************/
self.addEventListener("activate", (event) => {
  event.waitUntil(
    caches.keys().then((keys) =>
      Promise.all(keys.map((key) => key !== CACHE_NAME && caches.delete(key)))
    ).then(() => self.clients.claim())
  );
});

/****************************************************
 * ⚠️ URLS À NE JAMAIS METTRE EN CACHE
 * (planning → toujours en Network First)
 ****************************************************/
function isDynamicDataRequest(request) {
  const url = request.url;

  return (
    url.includes("script.google.com") || // Google Apps Script
    url.includes("workers.dev")         // Proxy Cloudflare
  );
}

/****************************************************
 * ⚙️ FETCH — stratégie hybridée :
 * - pour les données : Network First
 * - pour le reste : Cache First + fallback réseau
 ****************************************************/
self.addEventListener("fetch", (event) => {
  const request = event.request;

  // ❌ On ne touche pas aux extensions / data URIs
  if (request.url.startsWith("chrome-extension") || request.url.startsWith("data:")) return;

  // ❌ Les envois (POST) vont directement au réseau : une erreur ne doit pas
  // être remplacée par une fausse réponse vide.
  if (request.method !== "GET") return;

  // 🟦 1) CAS SPÉCIAL : Données du planning → NETWORK FIRST
  if (isDynamicDataRequest(request)) {
    event.respondWith(
      fetch(request)
        .then((res) => res)
        .catch(() => {
          console.warn("⚠️ Offline — impossible de contacter le serveur.");
          return new Response(JSON.stringify([]), {
            headers: { "Content-Type": "application/json" }
          });
        })
    );
    return;
  }

  // 🟨 2) PAGES / JS / CSS DU SITE → NETWORK FIRST
  // (sinon les mises à jour du site ne sont jamais vues par les utilisateurs)
  const url = new URL(request.url);
  const isOwnCode = url.origin === self.location.origin &&
    (request.mode === "navigate" || /\.(html|js|css|json)$/.test(url.pathname));
  if (request.method === "GET" && isOwnCode) {
    event.respondWith(
      fetch(request)
        .then((res) => {
          if (res && res.ok) {
            const clone = res.clone();
            caches.open(CACHE_NAME).then((cache) => cache.put(request, clone));
          }
          return res;
        })
        .catch(() =>
          caches.match(request).then((cached) =>
            cached || (request.mode === "navigate" ? caches.match("./offline.html") : undefined)
          )
        )
    );
    return;
  }

  // 🟩 3) AUTRES ASSETS (images, FullCalendar) → CACHE FIRST
  event.respondWith(
    caches.match(request).then((cached) => {
      if (cached) return cached;

      return fetch(request)
        .then((res) => {
          if (!res || !res.ok) return res;
          const clone = res.clone();
          caches.open(CACHE_NAME).then((cache) => cache.put(request, clone));
          return res;
        })
        .catch(() => {
          if (request.mode === "navigate") {
            return caches.match("./offline.html");
          }
        });
    })
  );
});

/****************************************************
 * 🔄 Mise à jour forcée
 ****************************************************/
self.addEventListener("message", (event) => {
  if (event.data === "forceUpdate") {
    console.log("♻️ Forçage mise à jour SW");
    self.skipWaiting();
  }
});
