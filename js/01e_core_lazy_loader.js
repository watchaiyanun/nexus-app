/**
 * js/01e_core_lazy_loader.js (v1.0 — Dynamic Script Lazy Loader + Transparent Proxy + PWA Service Worker)
 * โหลดโมดูลขนาดใหญ่และไลบรารี CDN (jsQR, pdf-lib, JSZip) เฉพาะตอนที่ผู้ใช้เปิดใช้งานจริง
 * ช่วยลดขนาดดาวน์โหลดครั้งแรกกว่า 55% และจัดการลงทะเบียน Service Worker (sw.js) สำหรับโหมด Offline
 */
window.NEXUS = window.NEXUS || {};
window.NEXUS.TOOLS = window.NEXUS.TOOLS || {};

NEXUS.LAZY = {
  _scriptPromises: {},
  _loadedBundles: {},

  // แผนผังชุดไฟล์ที่โหลดตามลำดับ (Dependency Order) เฉพาะเมื่อเปิดใช้งาน
  BUNDLES: {
    // แท็บหลัก (โหลดตอนสลับเข้าแท็บ)
    portfolio: [
      { src: 'js/05_mod_portfolio.js?v=7.2' }
    ],
    multidrive: [
      { src: 'js/10_mod_multidrive.js?v=7.2' }
    ],
    admin_console: [
      { src: 'js/08_mod_admin.js?v=7.2' }
    ],
    personal_pin: [
      { src: 'js/07b_mod_pin_forms.js?v=8.0' },
      { src: 'js/07c_mod_pin_finance.js?v=8.1' },
      { src: 'js/07f_mod_pin_slip_scanner.js?v=1.0' },
      { src: 'js/07d_mod_pin_career.js?v=8.0' },
      { src: 'js/07e_mod_pin_career_a4.js?v=8.0' }
    ],

    // QR Studio Suite + jsQR CDN (~500 KB)
    qr_bridge: [
      { src: 'https://cdn.jsdelivr.net/npm/jsqr@1.4.0/dist/jsQR.min.js', crossOrigin: 'anonymous', globalCheck: () => typeof window.jsQR === 'function' },
      { src: 'js/12b_qr_engine_pro.js?v=10.1' },
      { src: 'js/12_mod_qr_bridge.js?v=10.1' },
      { src: 'js/12c_qr_autolock_patch.js?v=1.1' }
    ],

    // เครื่องมือย่อยใน Quick Tools + Heavy CDNs (pdf-lib, JSZip)
    pdf_studio: [
      { src: 'https://cdn.jsdelivr.net/npm/pdf-lib@1.17.1/dist/pdf-lib.min.js', crossOrigin: 'anonymous', globalCheck: () => Boolean(window.PDFLib) },
      { src: 'https://cdn.jsdelivr.net/npm/pdfjs-dist@3.11.174/build/pdf.min.js', crossOrigin: 'anonymous', globalCheck: () => Boolean(window.pdfjsLib) },
      { src: 'https://cdn.jsdelivr.net/npm/jszip@3.10.1/dist/jszip.min.js', crossOrigin: 'anonymous', globalCheck: () => typeof window.JSZip === 'function' },
      { src: 'js/14_tool_pdf_studio.js?v=8.0' }
    ],
    batch_image: [
      { src: 'https://cdn.jsdelivr.net/npm/jszip@3.10.1/dist/jszip.min.js', crossOrigin: 'anonymous', globalCheck: () => typeof window.JSZip === 'function' },
      { src: 'js/15_tool_batch_image.js?v=7.2' }
    ],
    drive_links: [
      { src: 'js/16_tool_drive_links.js?v=7.2' }
    ],
    line_builder: [
      { src: 'js/17_tool_line_builder.js?v=7.2' }
    ],
    batch_renamer: [
      { src: 'https://cdn.jsdelivr.net/npm/jszip@3.10.1/dist/jszip.min.js', crossOrigin: 'anonymous', globalCheck: () => typeof window.JSZip === 'function' },
      { src: 'js/18_tool_batch_renamer.js?v=7.2' }
    ],
    cert_copy: [
      { src: 'https://cdn.jsdelivr.net/npm/pdf-lib@1.17.1/dist/pdf-lib.min.js', crossOrigin: 'anonymous', globalCheck: () => Boolean(window.PDFLib) },
      { src: 'js/20_tool_cert_copy.js?v=7.2' }
    ]
  },

  hasBundle(name) {
    return Boolean(name && Array.isArray(this.BUNDLES[name]));
  },

  isLoaded(name) {
    return Boolean(this._loadedBundles[name]);
  },

  loadScript(entry) {
    const cfg = typeof entry === 'string' ? { src: entry } : entry;
    const src = String(cfg && cfg.src || '').trim();
    if (!src) return Promise.resolve();

    if (typeof cfg.globalCheck === 'function') {
      try {
        if (cfg.globalCheck()) return Promise.resolve();
      } catch (e) {}
    }

    if (this._scriptPromises[src]) {
      return this._scriptPromises[src];
    }

    // ตรวจว่ามี <script> เดิมอยู่ใน DOM แล้วหรือไม่
    const existing = document.querySelector(`script[src="${src}"]`);
    if (existing && existing.dataset.nxLoaded === '1') {
      this._scriptPromises[src] = Promise.resolve();
      return this._scriptPromises[src];
    }

    const p = new Promise((resolve, reject) => {
      const s = document.createElement('script');
      s.src = src;
      s.async = false;
      if (cfg.crossOrigin) s.crossOrigin = cfg.crossOrigin;
      if (cfg.integrity) s.integrity = cfg.integrity;

      s.onload = () => {
        s.dataset.nxLoaded = '1';
        resolve();
      };
      s.onerror = () => {
        delete this._scriptPromises[src];
        if (s.parentNode) s.parentNode.removeChild(s);
        reject(new Error('ไม่สามารถโหลดไฟล์โมดูลได้: ' + src));
      };
      document.head.appendChild(s);
    });

    this._scriptPromises[src] = p;
    return p;
  },

  async loadBundle(name) {
    if (!this.hasBundle(name)) return;
    if (this._loadedBundles[name]) return;

    const list = this.BUNDLES[name];
    for (let i = 0; i < list.length; i++) {
      await this.loadScript(list[i]);
    }
    this._loadedBundles[name] = true;
  },

  installProxies() {
    // 1. Proxy สำหรับ NEXUS.MOD_QR_BRIDGE (เรียกได้จาก Home, Vault, Tools, Spotlight)
    if (!NEXUS.MOD_QR_BRIDGE) {
      NEXUS.MOD_QR_BRIDGE = {
        __lazyProxy: true,
        async open(opts) {
          try {
            if (NEXUS.UI && NEXUS.UI.showLoading) NEXUS.UI.showLoading('กำลังเปิด NEXUS QR Studio...');
            await NEXUS.LAZY.loadBundle('qr_bridge');
            if (NEXUS.UI && NEXUS.UI.hideLoading) NEXUS.UI.hideLoading();
            if (NEXUS.MOD_QR_BRIDGE && !NEXUS.MOD_QR_BRIDGE.__lazyProxy && typeof NEXUS.MOD_QR_BRIDGE.open === 'function') {
              return NEXUS.MOD_QR_BRIDGE.open(opts);
            }
          } catch (err) {
            if (NEXUS.UI && NEXUS.UI.hideLoading) NEXUS.UI.hideLoading();
            if (NEXUS.UI && NEXUS.UI.toast) {
              NEXUS.UI.toast('โหลด QR Studio ไม่สำเร็จ (กรุณาตรวจสอบอินเทอร์เน็ต)', 'error');
            }
          }
        }
      };
    }

    // 2. Proxy สำหรับ NEXUS.TOOLS.cert_copy (สตูดิโอทำสำเนาถูกต้อง)
    if (!NEXUS.TOOLS.cert_copy) {
      NEXUS.TOOLS.cert_copy = {
        __lazyProxy: true,
        async open(doc, opts) {
          try {
            if (NEXUS.UI && NEXUS.UI.showLoading) NEXUS.UI.showLoading('กำลังโหลดสตูดิโอทำสำเนาถูกต้อง...');
            await NEXUS.LAZY.loadBundle('cert_copy');
            if (NEXUS.UI && NEXUS.UI.hideLoading) NEXUS.UI.hideLoading();
            if (NEXUS.TOOLS.cert_copy && !NEXUS.TOOLS.cert_copy.__lazyProxy && typeof NEXUS.TOOLS.cert_copy.open === 'function') {
              return NEXUS.TOOLS.cert_copy.open(doc, opts);
            }
          } catch (err) {
            if (NEXUS.UI && NEXUS.UI.hideLoading) NEXUS.UI.hideLoading();
            if (NEXUS.UI && NEXUS.UI.toast) {
              NEXUS.UI.toast('โหลดสตูดิโอทำสำเนาถูกต้องไม่สำเร็จ (กรุณาตรวจสอบอินเทอร์เน็ต)', 'error');
            }
          }
        }
      };
    }
  },

  registerServiceWorker() {
    if (typeof navigator === 'undefined' || !('serviceWorker' in navigator)) return;
    if (window.location.protocol !== 'https:' && window.location.hostname !== 'localhost' && window.location.hostname !== '127.0.0.1') {
      return;
    }

    const doRegister = () => {
      navigator.serviceWorker.register('./sw.js', { scope: './' }).then(reg => {
        const promptUpdate = worker => {
          if (!worker) return;
          if (NEXUS.UI && typeof NEXUS.UI.toast === 'function') {
            NEXUS.UI.toast('มี NEXUS เวอร์ชันใหม่พร้อมใช้งาน — รีเฟรชหน้าเพื่ออัปเดต', 'info');
          }
          // อัปเดตอัตโนมัติในรอบโหลดหน้าถัดไป
          try { worker.postMessage({ type: 'SKIP_WAITING' }); } catch (e) {}
        };

        if (reg.waiting) promptUpdate(reg.waiting);
        reg.addEventListener('updatefound', () => {
          const nw = reg.installing;
          if (!nw) return;
          nw.addEventListener('statechange', () => {
            if (nw.state === 'installed' && navigator.serviceWorker.controller) {
              promptUpdate(nw);
            }
          });
        });
      }).catch(() => {});
    };

    if (document.readyState === 'complete') {
      doRegister();
    } else {
      window.addEventListener('load', doRegister, { once: true });
    }
  }
};

NEXUS.LAZY.installProxies();
NEXUS.LAZY.registerServiceWorker();
