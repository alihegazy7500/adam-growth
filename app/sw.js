/**
 * 100% Offline Service Worker (Cache-First) — Public Family Edition
 * File: app/sw.js
 * App: Adam Growth — Created by Dr. Ali Hegazy
 */

const CACHE_PREFIX = "ag-public-";
const CACHE_VERSION = "ag-public-v1.0.1";

const PRECACHE_ASSETS = [
  "./",
  "./index.html",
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

self.addEventListener("install", (event) => {
  event.waitUntil(
    caches.open(CACHE_VERSION).then((cache) => cache.addAll(PRECACHE_ASSETS))
  );
});

self.addEventListener("activate", (event) => {
  event.waitUntil(
    (async () => {
      const keys = await caches.keys();
      await Promise.all(
        keys.filter((k) => k.startsWith(CACHE_PREFIX) && k !== CACHE_VERSION).map((k) => caches.delete(k))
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

  event.respondWith(
    (async () => {
      const cache = await caches.open(CACHE_VERSION);
      const cached = (await cache.match(req)) || (await cache.match(req, { ignoreSearch: true }));
      if (cached) return cached;

      try {
        const resp = await fetch(req);
        if (resp && resp.status === 200 && resp.type === "basic") {
          cache.put(req, resp.clone()).catch(() => {});
        }
        return resp;
      } catch {
        if (req.mode === "navigate" || (req.headers.get("accept") || "").includes("text/html")) {
          const fallback = await cache.match("./index.html");
          if (fallback) return fallback;
        }
        return new Response("Offline", { status: 503, headers: { "Content-Type": "text/plain; charset=utf-8" } });
      }
    })()
  );
});
