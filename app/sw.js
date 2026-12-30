/**
 * 100% Offline Service Worker (Cache-First, Cloudflare Redirect-Safe) — Public Family Edition
 * File: app/sw.js
 * App: Adam Growth — Created by Dr. Ali Hegazy
 *
 * Fixes Cloudflare Workers/Pages 308 redirect on /index.html -> / by:
 *  - Precaching "./" instead of redirected /index.html
 *  - Stripping `response.redirected` via cleanResponse() before caching/serving
 *  - Serving cached "./" directly for all navigation requests ("/" and "/index.html")
 */

const CACHE_PREFIX = "ag-public-";
const CACHE_VERSION = "ag-public-v1.0.2";

const PRECACHE_ASSETS = [
  "./",
  "./manifest.webmanifest",
  "./css/styles.css",
  "./css/print.css",
  "./js/i18n.js",
  "./js/storage_service.js",
  "./js/age_and_target_engine.js",
  "./js/lms_calculator.js",
  "./js/sanity_check_gate.js",
  "./js/trajectory_alert_engine.js",
  "./js/chart_renderer.js",
  "./js/backup_export_engine.js",
  "./js/guide_content_ar.js",
  "./js/main.js",
  "./data/who_lms_0_24m.json",
  "./data/cdc_lms_2_18y.json",
  "./data/egypt_overlay_guide.json",
  "./assets/icons/icon.svg",
  "./assets/icons/icon-192.png",
  "./assets/icons/icon-512.png",
  "./assets/icons/icon-maskable-512.png",
  "./assets/icons/apple-touch-icon-180.png",
];

/**
 * Strip `redirected: true` from a Response so Chromium never throws ERR_FAILED
 * when a Service Worker answers a navigation request (e.g., on Cloudflare).
 */
async function cleanResponse(resp) {
  if (!resp || !resp.redirected) return resp;
  const body = await resp.arrayBuffer();
  const headers = new Headers(resp.headers);
  return new Response(body, {
    status: resp.status,
    statusText: resp.statusText,
    headers,
  });
}

self.addEventListener("install", (event) => {
  event.waitUntil(
    (async () => {
      const cache = await caches.open(CACHE_VERSION);
      await Promise.all(
        PRECACHE_ASSETS.map(async (assetUrl) => {
          const resp = await fetch(assetUrl, { cache: "no-cache" });
          if (!resp || !resp.ok) {
            throw new Error(`Precache failed for ${assetUrl}: ${resp ? resp.status : "network"}`);
          }
          const clean = await cleanResponse(resp);
          await cache.put(assetUrl, clean);
        })
      );
      await self.skipWaiting();
    })()
  );
});

self.addEventListener("activate", (event) => {
  event.waitUntil(
    (async () => {
      const keys = await caches.keys();
      await Promise.all(
        keys
          .filter((k) => k.startsWith(CACHE_PREFIX) && k !== CACHE_VERSION)
          .map((k) => caches.delete(k))
      );
      await self.clients.claim();
    })()
  );
});

self.addEventListener("message", (event) => {
  if (event.data && event.data.type === "SKIP_WAITING") self.skipWaiting();
});

self.addEventListener("fetch", (event) => {
  const req = event.request;
  if (req.method !== "GET") return;
  const url = new URL(req.url);
  if (url.origin !== self.location.origin) return;

  const isNav =
    req.mode === "navigate" ||
    (req.headers.get("accept") || "").includes("text/html");

  event.respondWith(
    (async () => {
      const cache = await caches.open(CACHE_VERSION);

      // Navigation requests ("/" or "/index.html"): always serve clean non-redirected "./"
      if (isNav) {
        const cachedRoot = await cache.match("./");
        if (cachedRoot) return cleanResponse(cachedRoot);

        try {
          const netRoot = await fetch("./");
          if (netRoot && netRoot.ok) {
            const clean = await cleanResponse(netRoot);
            cache.put("./", clean.clone()).catch(() => {});
            return clean;
          }
          return cleanResponse(netRoot);
        } catch {
          return new Response("Offline", {
            status: 503,
            headers: { "Content-Type": "text/plain; charset=utf-8" },
          });
        }
      }

      // Static assets: Cache-First with clean non-redirected responses
      const cached =
        (await cache.match(req)) ||
        (await cache.match(req, { ignoreSearch: true }));
      if (cached) return cleanResponse(cached);

      try {
        const resp = await fetch(req);
        if (resp && resp.status === 200 && resp.type === "basic") {
          const clean = await cleanResponse(resp);
          cache.put(req, clean.clone()).catch(() => {});
          return clean;
        }
        return cleanResponse(resp);
      } catch {
        return new Response("Offline", {
          status: 503,
          headers: { "Content-Type": "text/plain; charset=utf-8" },
        });
      }
    })()
  );
});
