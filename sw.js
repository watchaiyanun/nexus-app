/**
 * sw.js (v2.0.1 — NEXUS Offline-First Service Worker)
 * วางไว้ที่ root ข้าง index.html เพื่อครอบคลุม scope "./" (รองรับ GitHub Pages subpath)
 *
 * กลยุทธ์แคช:
 *  - Google Apps Script API / POST requests -> Network-Only (ไม่แคช เพื่อให้ 01b_core_sync_pro จัดการ Outbox Queue)
 *  - หน้าเว็บหลัก (Navigation / index.html) -> Network-First + Cache Fallback (เปิดได้แม้ไม่มีสัญญาณ)
 *  - ไฟล์ JS/CSS/Manifest/CDN (รวมโมดูล Lazy Load) -> Stale-While-Revalidate (เปิดไวทันที + อัปเดตเบื้องหลัง)
 */
const CACHE_NAME = 'nexus-shell-v2.0.3';

// Core App Shell ที่ pre-cache ทันทีเมื่อติดตั้ง (ใช้ path แบบ ./ เพื่อรองรับ GitHub Pages)
const CORE_SHELL_ASSETS = [
  './',
  './index.html',
  './manifest.json',
  './icons/icon-180.png',
  './icons/icon-192.png',
  './icons/icon-512.png',
  './css/theme.css?v=8.0',
  './css/components.css?v=8.0',
  './css/responsive.css?v=8.0',
  './css/context_hub.css?v=1.0',
  './css/app_patches.css?v=8.9',
  './js/01_config_api.js?v=7.2',
  './js/01b_core_sync_pro.js?v=1.0',
  './js/01e_core_lazy_loader.js?v=1.0',
  './js/02_auth_rbac.js?v=8.1',
  './js/03_mod_home.js?v=8.6',
  './js/03b_mod_home_widgets.js?v=8.8',
  './js/03c_mod_home_datehub.js?v=8.5',
  './js/04_mod_vault.js?v=8.0',
  './js/06_mod_tools.js?v=7.2',
  './js/07_mod_pin.js?v=8.1',
  './js/09_app_init.js?v=8.6',
  './js/01c_core_form_guard_tpl.js?v=1.0',
  './js/01d_core_media_guard.js?v=1.0'
];

// โฮสต์ที่ห้ามแคชเด็ดขาด (API หลังบ้าน Google Apps Script)
const BYPASS_HOSTS = [
  'script.google.com',
  'script.googleusercontent.com'
];

// โฮสต์ภายนอกที่อนุญาตให้แคชแบบ Runtime (CDN และ Google Fonts)
const CACHEABLE_EXTERNAL_HOSTS = [
  'cdn.jsdelivr.net',
  'fonts.googleapis.com',
  'fonts.gstatic.com'
];

self.addEventListener('install', event => {
  event.waitUntil(
    caches.open(CACHE_NAME).then(cache =>
      Promise.allSettled(
        CORE_SHELL_ASSETS.map(url =>
          cache.add(new Request(url, { cache: 'reload' })).catch(() => {})
        )
      )
    ).then(() => self.skipWaiting())
  );
});

self.addEventListener('activate', event => {
  event.waitUntil(
    caches.keys().then(keys =>
      Promise.all(
        keys
          .filter(k => k.startsWith('nexus-shell-') && k !== CACHE_NAME)
          .map(k => caches.delete(k))
      )
    ).then(() => self.clients.claim())
  );
});

self.addEventListener('message', event => {
  if (event.data && event.data.type === 'SKIP_WAITING') {
    self.skipWaiting();
  }
});

self.addEventListener('fetch', event => {
  const req = event.request;
  if (!req || req.method !== 'GET') return;

  let url;
  try {
    url = new URL(req.url);
  } catch (e) {
    return;
  }

  if (url.protocol !== 'http:' && url.protocol !== 'https:') return;
  if (BYPASS_HOSTS.some(h => url.hostname === h || url.hostname.endsWith('.' + h))) return;

  const isSameOrigin = url.origin === self.location.origin;
  const isAllowedExternal = CACHEABLE_EXTERNAL_HOSTS.some(h => url.hostname === h || url.hostname.endsWith('.' + h));
  if (!isSameOrigin && !isAllowedExternal) return;

  // 1. Navigation (เปิดหน้าเว็บ / รีเฟรช) -> Network-First + Cache Fallback
  if (req.mode === 'navigate') {
    event.respondWith(
      fetch(req)
        .then(res => {
          if (res && res.ok) {
            const copy = res.clone();
            caches.open(CACHE_NAME).then(c => c.put('./index.html', copy)).catch(() => {});
          }
          return res;
        })
        .catch(() =>
          caches.match('./index.html').then(cached => cached || caches.match('./'))
        )
    );
    return;
  }

  // 2. Static Assets & Lazy Modules & CDNs -> Stale-While-Revalidate
  event.respondWith(
    caches.open(CACHE_NAME).then(cache =>
      cache.match(req).then(cached => {
        const netFetch = fetch(req)
          .then(res => {
            if (res && (res.ok || res.type === 'opaque')) {
              cache.put(req, res.clone()).catch(() => {});
            }
            return res;
          })
          .catch(() => cached);

        return cached || netFetch;
      })
    )
  );
});
