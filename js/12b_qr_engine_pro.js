/**
 * js/12b_qr_engine_pro.js (v10.1 — NEXUS Multi-QR APEX Engine — Full-Label Poster Cropper)
 * เครื่องยนต์ถอดรหัส QR Code & Barcode ระดับโปรสำหรับ NEXUS (ทำงานคู่กับ js/12_mod_qr_bridge.js)
 * ความสามารถครบชุด:
 *   1. Tri-Core + Web Worker 60 FPS:
 *      - Core 1: Native Hardware BarcodeDetector (ความเร็วระดับ GPU/NPU จับได้หลายโค้ดพร้อมกันใน 1 เฟรม)
 *      - Core 2: WASM ZBar Engine (โหลดเสริมอัตโนมัติแบบ Non-Blocking ถอดรหัส QR เอียง/มีโลโก้กลาง/บาร์โค้ด 1D)
 *      - Core 3: Zero-Lag Inline Web Worker (รัน Multi-Pass jsQR + 3×1 Strips บน Background Thread ไม่บล็อกกล้อง)
 *        พร้อม Deep Rescue Pipeline (Iterative Mask-Out + Overlapping Tiling + Contrast Boost) สำหรับภาพนิ่ง/โปสเตอร์
 *   2. Precision Region Crop-to-Scan (scanRegion): ครอปจุดที่ผู้ใช้ลากกรอบ -> ขยายสูงสุด 3× + กวาด Adaptive Contrast
 *   3. Auto Low-Light Brightness Estimator (estimateBrightness): วัดความสว่างเฟรมเพื่อเตือนเปิดไฟฉายเมื่อห้องมืด
 *   4. Spatial Grid Sorter (เรียงซ้าย→ขวา บน→ล่าง) + Spatial Poster Label Cropper (ตัดภาพป้ายชื่อเหนือ QR ทันที)
 *   5. Zero-Trust Quishing Cyber Shield (ตรวจลิงก์ปลอม / .apk / IP เปล่า / Punycode / ลิงก์ย่อ)
 *   6. Deep Payload Parser (PromptPay EMVCo TLV, Wi-Fi, นามบัตร vCard/MECARD, นัดปฏิทิน VEVENT, บาร์โค้ด 1D)
 *   7. Audio Lock Chime + Haptic Vibration + Offline History Vault
 */
window.NEXUS = window.NEXUS || {};

NEXUS.QR_ENGINE = {
  _nativeDetector: null,
  _nativeChecked: false,
  _nativeSupported: false,

  _zbarModule: null,
  _zbarLoading: false,
  _zbarFailed: false,

  // Inline Web Worker สำหรับรัน jsQR แบบ Non-Blocking 60 FPS
  _worker: null,
  _workerReady: false,
  _workerFailed: false,
  _workerJobSeq: 0,
  _workerPending: {},
  _brightCanvas: null,

  _audioCtx: null,
  _workCanvas: null,
  _tileCanvas: null,

  HISTORY_KEY: 'nexus_qr_ultra_history_v1',
  MAX_HISTORY: 45,

  TRUSTED_DOMAINS: [
    'go.th', 'ac.th', 'or.th', 'police.go.th', 'royalthaipolice.go.th',
    'google.com', 'docs.google.com', 'drive.google.com', 'forms.gle', 'sites.google.com',
    'lookerstudio.google.com', 'calendar.google.com', 'maps.app.goo.gl', 'goo.gl',
    'line.me', 'lin.ee', 'liff.line.me', 'openchat.line.me',
    'youtube.com', 'youtu.be', 'github.com', 'github.io',
    'microsoft.com', 'office.com', 'sharepoint.com', 'teams.microsoft.com',
    'zoom.us', 'canva.com', 'facebook.com', 'fb.me', 'm.me', 't.me',
    'apple.com', 'play.google.com', 'thaiid.dopa.go.th', 'dopa.go.th'
  ],

  SHORTENER_DOMAINS: [
    'bit.ly', 'tinyurl.com', 't.co', 'rb.gy', 'shorturl.at', 'cutt.ly',
    'rebrand.ly', 'is.gd', 'v.gd', 'ow.ly', 'tiny.cc', 's.id', 'shrtco.de',
    'lnkd.in', 'buff.ly', 'bl.ink', 'short.io', 'qr.ae', 'me-qr.com', 'qrco.de'
  ],

  DANGEROUS_EXT_RE: /\.(apk|exe|msi|dmg|bat|cmd|scr|vbs|js|jar|sh|ps1|ipa|deb|pkg)(\?|#|$)/i,

  /* ==================== 1. เริ่มต้นเครื่องยนต์ Tri-Core (Native + WASM + Web Worker) ==================== */

  async initEngines(options = {}) {
    await this._initNativeDetector();
    this._initWorker();
    if (options.preloadWasm !== false) {
      this.ensureWasmLoaded().catch(() => {});
    }
    return this.getEngineStatus();
  },

  async _initNativeDetector() {
    if (this._nativeChecked) return this._nativeSupported;
    this._nativeChecked = true;

    if (typeof window.BarcodeDetector !== 'function') {
      this._nativeSupported = false;
      return false;
    }

    try {
      const supported = typeof window.BarcodeDetector.getSupportedFormats === 'function'
        ? await window.BarcodeDetector.getSupportedFormats()
        : ['qr_code'];

      const wanted = [
        'qr_code', 'code_128', 'code_39', 'ean_13', 'ean_8',
        'upc_a', 'upc_e', 'data_matrix', 'pdf417', 'aztec'
      ];
      const formats = wanted.filter(f => supported.includes(f));
      if (!formats.includes('qr_code') && supported.includes('qr_code')) {
        formats.unshift('qr_code');
      }

      if (formats.length > 0) {
        this._nativeDetector = new window.BarcodeDetector({ formats });
        this._nativeSupported = true;
      } else {
        this._nativeSupported = false;
      }
    } catch (e) {
      this._nativeDetector = null;
      this._nativeSupported = false;
    }

    return this._nativeSupported;
  },

  async ensureWasmLoaded() {
    if (this._zbarModule) return this._zbarModule;
    if (this._zbarFailed || this._zbarLoading) return null;

    this._zbarLoading = true;
    try {
      const mod = await import('https://cdn.jsdelivr.net/npm/@undecaf/zbar-wasm@0.9.15/dist/main.js');
      if (mod && typeof mod.scanImageData === 'function') {
        this._zbarModule = mod;
        return mod;
      }
      this._zbarFailed = true;
      return null;
    } catch (err) {
      this._zbarFailed = true;
      return null;
    } finally {
      this._zbarLoading = false;
    }
  },

  /**
   * สร้าง Inline Web Worker เพื่อย้ายการสแกน jsQR ออกจาก Main Thread (ลดอาการกระตุก 100%)
   */
  _initWorker() {
    if (this._worker || this._workerFailed || typeof window.Worker !== 'function' || typeof window.Blob !== 'function') {
      return;
    }

    function _nexusQrWorkerMain() {
      var ready = false;
      try {
        importScripts('https://cdn.jsdelivr.net/npm/jsqr@1.4.0/dist/jsQR.min.js');
        ready = (typeof self.jsQR === 'function');
      } catch (e) {
        ready = false;
      }
      self.postMessage({ type: 'init', ok: ready });
      if (!ready) return;

      function fillWhiteRect(data, w, h, box) {
        if (!box || box.w <= 0 || box.h <= 0) return;
        var padX = Math.max(6, Math.round(box.w * 0.08));
        var padY = Math.max(6, Math.round(box.h * 0.08));
        var x0 = Math.max(0, Math.floor(box.x - padX));
        var y0 = Math.max(0, Math.floor(box.y - padY));
        var x1 = Math.min(w, Math.ceil(box.x + box.w + padX));
        var y1 = Math.min(h, Math.ceil(box.y + box.h + padY));
        for (var row = y0; row < y1; row++) {
          var idx = (row * w + x0) * 4;
          var end = (row * w + x1) * 4;
          while (idx < end) {
            data[idx++] = 255;
            data[idx++] = 255;
            data[idx++] = 255;
            data[idx++] = 255;
          }
        }
      }

      function locToCorners(loc, ox, oy) {
        return [
          { x: Math.round(loc.topLeftCorner.x + ox),     y: Math.round(loc.topLeftCorner.y + oy) },
          { x: Math.round(loc.topRightCorner.x + ox),    y: Math.round(loc.topRightCorner.y + oy) },
          { x: Math.round(loc.bottomRightCorner.x + ox), y: Math.round(loc.bottomRightCorner.y + oy) },
          { x: Math.round(loc.bottomLeftCorner.x + ox),  y: Math.round(loc.bottomLeftCorner.y + oy) }
        ];
      }

      function cornersToBox(corners, maxW, maxH) {
        var minX = Infinity, minY = Infinity, maxX = -Infinity, maxY = -Infinity;
        for (var i = 0; i < corners.length; i++) {
          var p = corners[i];
          if (p.x < minX) minX = p.x;
          if (p.y < minY) minY = p.y;
          if (p.x > maxX) maxX = p.x;
          if (p.y > maxY) maxY = p.y;
        }
        var x = Math.max(0, Math.floor(minX));
        var y = Math.max(0, Math.floor(minY));
        var bw = Math.max(1, Math.min(maxW - x, Math.ceil(maxX - minX)));
        var bh = Math.max(1, Math.min(maxH - y, Math.ceil(maxY - minY)));
        return { x: x, y: y, w: bw, h: bh, cx: x + bw / 2, cy: y + bh / 2 };
      }

      function cropRgba(src, w, sx, sy, sw, sh) {
        var out = new Uint8ClampedArray(sw * sh * 4);
        for (var r = 0; r < sh; r++) {
          var start = ((sy + r) * w + sx) * 4;
          out.set(src.subarray(start, start + sw * 4), r * sw * 4);
        }
        return out;
      }

      self.onmessage = function (ev) {
        var msg = ev.data || {};
        var id = msg.id;
        try {
          var data = new Uint8ClampedArray(msg.buffer);
          var w = msg.width;
          var h = msg.height;
          var maxCodes = msg.maxCodes || 8;
          var preBoxes = msg.preMaskBoxes || [];

          for (var p = 0; p < preBoxes.length; p++) {
            fillWhiteRect(data, w, h, preBoxes[p]);
          }

          var hits = [];
          var seen = {};

          // Pass 1: Iterative Mask-Out บนภาพเต็ม
          for (var i = 0; i < Math.min(maxCodes, 6); i++) {
            var code = self.jsQR(data, w, h, { inversionAttempts: 'attemptBoth' });
            if (!code || !code.data) break;
            var text = String(code.data).trim();
            var corners = locToCorners(code.location, 0, 0);
            var box = cornersToBox(corners, w, h);
            if (text && !seen[text]) {
              seen[text] = true;
              hits.push({ data: text, format: 'qr_code', corners: corners, box: box, engine: 'worker-iter' });
            }
            fillWhiteRect(data, w, h, box);
          }

          // Pass 2: หั่นแถบ 3×1 ซ้อนทับเพื่อจับโปสเตอร์หลาย QR สดบนกล้องได้ทันที
          if (hits.length < 3 && w >= 120 && h >= 120) {
            var sw = Math.round(w * 0.42);
            var strips = [0, Math.round(w * 0.29), Math.max(0, w - sw)];
            for (var s = 0; s < strips.length; s++) {
              var sx = strips[s];
              var curSw = Math.min(sw, w - sx);
              if (curSw < 60) continue;
              var sub = cropRgba(data, w, sx, 0, curSw, h);
              var sc = self.jsQR(sub, curSw, h, { inversionAttempts: 'attemptBoth' });
              if (sc && sc.data) {
                var stxt = String(sc.data).trim();
                var scCorners = locToCorners(sc.location, sx, 0);
                var scBox = cornersToBox(scCorners, w, h);
                if (stxt && !seen[stxt]) {
                  seen[stxt] = true;
                  hits.push({ data: stxt, format: 'qr_code', corners: scCorners, box: scBox, engine: 'worker-tile' });
                  fillWhiteRect(data, w, h, scBox);
                }
              }
            }
          }

          self.postMessage({ type: 'result', id: id, hits: hits });
        } catch (err) {
          self.postMessage({ type: 'result', id: id, hits: [], error: String(err && err.message ? err.message : err) });
        }
      };
    }

    try {
      const blob = new Blob(['(' + _nexusQrWorkerMain.toString() + ')();'], { type: 'application/javascript' });
      const url = URL.createObjectURL(blob);
      const worker = new Worker(url);
      this._worker = worker;

      worker.onmessage = (ev) => {
        const msg = ev.data || {};
        if (msg.type === 'init') {
          this._workerReady = Boolean(msg.ok);
          if (!msg.ok) {
            this._workerFailed = true;
            try { worker.terminate(); } catch (e) {}
            this._worker = null;
          }
          try { URL.revokeObjectURL(url); } catch (e) {}
          return;
        }
        if (msg.type === 'result' && this._workerPending[msg.id]) {
          const resolve = this._workerPending[msg.id];
          delete this._workerPending[msg.id];
          resolve(Array.isArray(msg.hits) ? msg.hits : []);
        }
      };

      worker.onerror = () => {
        this._workerReady = false;
        this._workerFailed = true;
        Object.keys(this._workerPending).forEach(k => {
          try { this._workerPending[k]([]); } catch (e) {}
          delete this._workerPending[k];
        });
        try { worker.terminate(); } catch (e) {}
        this._worker = null;
      };
    } catch (e) {
      this._workerFailed = true;
      this._worker = null;
    }
  },

  _scanWithWorker(srcCanvas, preExistingHits, maxCodes = 8) {
    if (!this._worker || !this._workerReady) return Promise.resolve([]);

    return new Promise((resolve) => {
      try {
        const w = srcCanvas.width;
        const h = srcCanvas.height;
        const ctx = srcCanvas.getContext('2d', { willReadFrequently: true });
        const imgData = ctx.getImageData(0, 0, w, h);
        const buf = imgData.data.buffer;
        const id = ++this._workerJobSeq;

        const timer = setTimeout(() => {
          if (this._workerPending[id]) {
            delete this._workerPending[id];
            resolve([]);
          }
        }, 1200);

        this._workerPending[id] = (hits) => {
          clearTimeout(timer);
          resolve(hits);
        };

        const preMaskBoxes = Array.isArray(preExistingHits)
          ? preExistingHits.map(x => x.box).filter(Boolean)
          : [];

        this._worker.postMessage(
          { id, buffer: buf, width: w, height: h, maxCodes, preMaskBoxes },
          [buf]
        );
      } catch (e) {
        resolve([]);
      }
    });
  },

  getEngineStatus() {
    const cores = [];
    if (this._nativeSupported) cores.push('Native GPU');
    if (this._zbarModule) cores.push('ZBar WASM');
    if (this._workerReady) cores.push('Worker 60FPS');
    else if (typeof window.jsQR === 'function') cores.push('Multi-jsQR');

    return {
      native: this._nativeSupported,
      wasm: Boolean(this._zbarModule),
      worker: this._workerReady,
      jsqr: typeof window.jsQR === 'function',
      label: cores.length >= 2 ? `APEX (${cores.join(' + ')})` : (cores[0] || 'Ready')
    };
  },

  /* ==================== 2. ฟังก์ชันสแกนหลัก: จับพร้อมกันหลาย QR (Live 60FPS & Deep Mode) ==================== */

  /**
   * สแกน Canvas เพื่อหา QR Code และ Barcode ทั้งหมดในภาพเดียว
   * @param {HTMLCanvasElement} srcCanvas
   * @param {Object} opts { mode: 'live' | 'deep', maxCodes: 16, extractLabelCrops: false }
   * @returns {Promise<Array>} รายการ QR ที่เรียงซ้าย→ขวา บน→ล่าง พร้อมพิกัด AR และผลวิเคราะห์ Cyber Shield
   */
  async scanCanvas(srcCanvas, opts = {}) {
    if (!srcCanvas || !srcCanvas.width || !srcCanvas.height) return [];

    const mode = opts.mode === 'deep' ? 'deep' : 'live';
    const maxCodes = Math.max(1, Number(opts.maxCodes || 16));
    const extractLabelCrops = Boolean(opts.extractLabelCrops);
    const w = srcCanvas.width;
    const h = srcCanvas.height;

    if (!this._nativeChecked) await this._initNativeDetector();
    if (!this._worker && !this._workerFailed) this._initWorker();

    const rawHits = [];

    // ---------------- CORE 1: Native Hardware BarcodeDetector ----------------
    if (this._nativeSupported && this._nativeDetector) {
      try {
        const detected = await this._nativeDetector.detect(srcCanvas);
        if (Array.isArray(detected)) {
          detected.forEach(d => {
            const text = String(d && d.rawValue ? d.rawValue : '').trim();
            if (!text) return;
            const corners = Array.isArray(d.cornerPoints) && d.cornerPoints.length >= 4
              ? d.cornerPoints.map(pt => ({ x: Math.round(pt.x), y: Math.round(pt.y) }))
              : this._rectToCorners(d.boundingBox);
            const box = this._cornersToBox(corners, d.boundingBox, w, h);
            rawHits.push({
              data: text,
              format: String(d.format || 'qr_code').toLowerCase(),
              corners,
              box,
              engine: 'native'
            });
          });
        }
      } catch (e) {
        // Fallback ไป Core 2 / Core 3 อัตโนมัติ
      }
    }

    // ---------------- CORE 2: ZBar WASM (C++ Multi-Barcode) ----------------
    const zbar = this._zbarModule || (mode === 'deep' ? await this.ensureWasmLoaded() : null);
    if (zbar && typeof zbar.scanImageData === 'function' && (mode === 'deep' || rawHits.length === 0)) {
      try {
        const ctx = srcCanvas.getContext('2d', { willReadFrequently: true });
        const imgData = ctx.getImageData(0, 0, w, h);
        const symbols = await zbar.scanImageData(imgData);
        if (Array.isArray(symbols)) {
          symbols.forEach(sym => {
            let text = '';
            try {
              text = typeof sym.decode === 'function' ? String(sym.decode() || '').trim() : '';
            } catch (e) {
              text = '';
            }
            if (!text) return;
            const pts = Array.isArray(sym.points) ? sym.points : [];
            const corners = pts.length >= 4
              ? pts.slice(0, 4).map(p => ({ x: Math.round(p.x), y: Math.round(p.y) }))
              : (pts.length > 0 ? this._pointsToCorners(pts) : []);
            const box = this._cornersToBox(corners, null, w, h);
            rawHits.push({
              data: text,
              format: String(sym.typeName || 'qr_code').toLowerCase().replace(/^zbar_/, ''),
              corners,
              box,
              engine: 'wasm'
            });
          });
        }
      } catch (e) {
        // ข้ามหาก WASM อ่านเฟรมนี้ไม่ได้
      }
    }

    // ---------------- CORE 3: Zero-Lag Web Worker (Live) / Multi-Pass jsQR (Deep) ----------------
    const needCore3 =
      mode === 'deep' ||
      (!this._nativeSupported && !zbar) ||
      (rawHits.length === 0) ||
      (mode === 'live' && rawHits.length < 3 && !this._nativeSupported);

    if (needCore3) {
      if (mode === 'live' && this._workerReady && this._worker) {
        // รันบน Background Thread ไม่ทำให้กล้องกระตุก 100%
        const workerHits = await this._scanWithWorker(srcCanvas, rawHits, Math.min(maxCodes, 8));
        workerHits.forEach(hit => rawHits.push(hit));
      } else if (typeof window.jsQR === 'function') {
        // Pass 3A: Iterative Mask-Out บนภาพเต็ม (เจอตัวแรก -> ระบายขาวทับ -> วนจับตัวที่ 2, 3, 4... ต่อทันที)
        const iterLimit = mode === 'deep' ? Math.min(maxCodes, 14) : 6;
        const iterHits = this._scanIterativeJsQR(srcCanvas, rawHits, iterLimit);
        iterHits.forEach(hit => rawHits.push(hit));

        // Pass 3B: Smart Overlapping Tiling (หั่นโซน 3×1 แนวนอนสำหรับโปสเตอร์ 3 QR + 2×2 + 3×2 ในโหมด Deep)
        const shouldTile = mode === 'deep' || (mode === 'live' && rawHits.length <= 2 && !this._nativeSupported);
        if (shouldTile) {
          const tileDefs = this._buildTileDefinitions(w, h, mode);
          const existingSet = new Set(rawHits.map(x => x.data));

          for (const tile of tileDefs) {
            const tileHits = this._scanSingleTileJsQR(srcCanvas, tile, mode === 'deep');
            tileHits.forEach(th => {
              if (!existingSet.has(th.data)) {
                existingSet.add(th.data);
                rawHits.push(th);
              } else {
                rawHits.push(th);
              }
            });
            if (existingSet.size >= maxCodes) break;
          }
        }

        // Pass 3C (เฉพาะ Deep Mode): Contrast Boost + Adaptive Thresholding เก็บตก QR โลโก้กลาง/แสงสะท้อน
        if (mode === 'deep') {
          const enhancedHits = this._scanContrastRescueJsQR(srcCanvas, rawHits);
          enhancedHits.forEach(eh => rawHits.push(eh));
        }
      }
    }

    // ---------------- Deduplicate + Spatial Sort (ซ้าย→ขวา บน→ล่าง) ----------------
    const merged = this._deduplicateHits(rawHits).slice(0, maxCodes);
    const sorted = this._sortSpatially(merged);

    // ---------------- วิเคราะห์ Cyber Shield + Deep Payload + ครอปป้ายชื่อเหนือ QR ----------------
    return sorted.map((item, idx) => {
      const analysis = this.analyzePayload(item.data, item.format);
      const labelThumbUrl = extractLabelCrops ? this.cropPosterLabelAbove(srcCanvas, item.box) : '';
      return Object.assign({}, item, {
        index: idx + 1,
        uid: this._hashQuick(item.data),
        analysis,
        labelThumbUrl,
        fetchedTitle: ''
      });
    });
  },

  /**
   * Precision Region Crop-to-Scan
   * ครอปเฉพาะกรอบที่ผู้ใช้ลากเลือก -> ขยายความคมชัดสูงสุด 3× -> กวาดหลายระดับ Threshold เพื่อกู้คืน QR จิ๋วหรือเอียง
   */
  async scanRegion(srcCanvas, regionRect) {
    if (!srcCanvas || !regionRect || regionRect.w < 12 || regionRect.h < 12) return [];

    const cw = srcCanvas.width;
    const ch = srcCanvas.height;
    const padX = Math.round(regionRect.w * 0.10);
    const padY = Math.round(regionRect.h * 0.10);
    const sx = Math.max(0, Math.floor(regionRect.x - padX));
    const sy = Math.max(0, Math.floor(regionRect.y - padY));
    const sw = Math.min(cw - sx, Math.ceil(regionRect.w + padX * 2));
    const sh = Math.min(ch - sy, Math.ceil(regionRect.h + padY * 2));
    if (sw < 16 || sh < 16) return [];

    const scale = Math.min(3, Math.max(1.5, 960 / Math.max(sw, sh)));
    const tw = Math.min(1200, Math.max(120, Math.round(sw * scale)));
    const th = Math.min(1200, Math.max(120, Math.round(sh * scale)));
    const realScaleX = tw / sw;
    const realScaleY = th / sh;

    const cropCvs = document.createElement('canvas');
    cropCvs.width = tw;
    cropCvs.height = th;
    const ctx = cropCvs.getContext('2d', { willReadFrequently: true });
    ctx.fillStyle = '#ffffff';
    ctx.fillRect(0, 0, tw, th);
    ctx.imageSmoothingEnabled = true;
    ctx.drawImage(srcCanvas, sx, sy, sw, sh, 0, 0, tw, th);

    // 1. สแกนภาพขยายปกติด้วย Tri-Core Deep
    let hits = await this.scanCanvas(cropCvs, { mode: 'deep', maxCodes: 4, extractLabelCrops: false });

    // 2. หากยังไม่เจอ -> กวาด Adaptive Contrast Threshold 3 ระดับบนภาพขยาย
    if (hits.length === 0 && typeof window.jsQR === 'function') {
      const origData = ctx.getImageData(0, 0, tw, th).data;
      let sumL = 0;
      const totalPx = origData.length / 4;
      for (let i = 0; i < origData.length; i += 4) {
        sumL += origData[i] * 0.299 + origData[i + 1] * 0.587 + origData[i + 2] * 0.114;
      }
      const meanL = sumL / Math.max(1, totalPx);
      const multipliers = [0.78, 0.94, 1.12];

      for (const mul of multipliers) {
        const thresh = Math.max(60, Math.min(210, meanL * mul));
        const buf = new Uint8ClampedArray(origData.length);
        for (let i = 0; i < origData.length; i += 4) {
          const lum = origData[i] * 0.299 + origData[i + 1] * 0.587 + origData[i + 2] * 0.114;
          const v = lum < thresh ? 0 : 255;
          buf[i] = v; buf[i + 1] = v; buf[i + 2] = v; buf[i + 3] = 255;
        }
        try {
          const code = window.jsQR(buf, tw, th, { inversionAttempts: 'attemptBoth' });
          if (code && code.data) {
            const data = String(code.data).trim();
            const corners = this._jsQrLocToCorners(code.location);
            const box = this._cornersToBox(corners, null, tw, th);
            hits.push({
              data,
              format: 'qr_code',
              corners,
              box,
              engine: 'region-rescue',
              uid: this._hashQuick(data),
              analysis: this.analyzePayload(data, 'qr_code')
            });
            break;
          }
        } catch (e) {}
      }
    }

    // แปลงพิกัดกลับเป็นพิกัดจริงของภาพต้นฉบับและครอปป้ายชื่อเหนือ QR
    return hits.map(it => {
      const globalCorners = (it.corners || []).map(p => ({
        x: Math.round(sx + p.x / realScaleX),
        y: Math.round(sy + p.y / realScaleY)
      }));
      const globalBox = this._cornersToBox(globalCorners, null, cw, ch);
      return Object.assign({}, it, {
        corners: globalCorners,
        box: globalBox,
        labelThumbUrl: this.cropPosterLabelAbove(srcCanvas, globalBox)
      });
    });
  },

  /**
   * วัดความสว่างเฉลี่ยของเฟรมกล้องอย่างรวดเร็ว (0–255) เพื่อเตือนเปิดไฟฉายเมื่อห้องมืด
   */
  estimateBrightness(srcCanvas) {
    if (!srcCanvas || !srcCanvas.width || !srcCanvas.height) return 128;
    try {
      if (!this._brightCanvas) {
        this._brightCanvas = document.createElement('canvas');
        this._brightCanvas.width = 24;
        this._brightCanvas.height = 24;
      }
      const ctx = this._brightCanvas.getContext('2d', { willReadFrequently: true });
      ctx.drawImage(srcCanvas, 0, 0, 24, 24);
      const d = ctx.getImageData(0, 0, 24, 24).data;
      let sum = 0;
      const count = d.length / 4;
      for (let i = 0; i < d.length; i += 4) {
        sum += d[i] * 0.299 + d[i + 1] * 0.587 + d[i + 2] * 0.114;
      }
      return Math.round(sum / Math.max(1, count));
    } catch (e) {
      return 128;
    }
  },

  /**
   * สแกนไฟล์รูปภาพ (JPG, PNG, WebP, Screenshot จาก Ctrl+V) ด้วยโหมด Deep เต็มกำลัง
   */
  scanImageFile(file) {
    return new Promise((resolve, reject) => {
      if (!file) return reject(new Error('ไม่พบไฟล์รูปภาพ'));

      const reader = new FileReader();
      reader.onload = () => {
        const img = new Image();
        img.onload = async () => {
          try {
            const maxSide = 1800;
            let w = img.naturalWidth || img.width || 800;
            let h = img.naturalHeight || img.height || 600;
            if (Math.max(w, h) > maxSide) {
              const r = maxSide / Math.max(w, h);
              w = Math.round(w * r);
              h = Math.round(h * r);
            }

            const cvs = document.createElement('canvas');
            cvs.width = w;
            cvs.height = h;
            const ctx = cvs.getContext('2d', { willReadFrequently: true });
            ctx.fillStyle = '#ffffff';
            ctx.fillRect(0, 0, w, h);
            ctx.drawImage(img, 0, 0, w, h);

            const items = await this.scanCanvas(cvs, {
              mode: 'deep',
              maxCodes: 16,
              extractLabelCrops: true
            });

            resolve({ canvas: cvs, width: w, height: h, items });
          } catch (err) {
            reject(err);
          }
        };
        img.onerror = () => reject(new Error('ไม่สามารถเปิดอ่านไฟล์รูปภาพนี้ได้'));
        img.src = reader.result;
      };
      reader.onerror = () => reject(new Error('ไม่สามารถอ่านไฟล์จากเครื่องได้'));
      reader.readAsDataURL(file);
    });
  },

  /* ==================== 3. Multi-Pass jsQR, Overlapping Tiling & Contrast Rescue ==================== */

  _getWorkCanvas(w, h) {
    if (!this._workCanvas) this._workCanvas = document.createElement('canvas');
    if (this._workCanvas.width !== w) this._workCanvas.width = w;
    if (this._workCanvas.height !== h) this._workCanvas.height = h;
    return this._workCanvas;
  },

  _getTileCanvas(w, h) {
    if (!this._tileCanvas) this._tileCanvas = document.createElement('canvas');
    if (this._tileCanvas.width !== w) this._tileCanvas.width = w;
    if (this._tileCanvas.height !== h) this._tileCanvas.height = h;
    return this._tileCanvas;
  },

  _scanIterativeJsQR(srcCanvas, preExistingHits, maxIter = 8) {
    const w = srcCanvas.width;
    const h = srcCanvas.height;
    const work = this._getWorkCanvas(w, h);
    const ctx = work.getContext('2d', { willReadFrequently: true });
    ctx.drawImage(srcCanvas, 0, 0, w, h);

    // ระบายสีขาวทับตำแหน่งที่ Core 1 / Core 2 เจอไปแล้ว เพื่อบังคับให้ jsQR มองหา QR ตัวที่เหลือ
    (preExistingHits || []).forEach(hit => {
      if (hit && hit.box) this._maskOutBox(ctx, hit.box);
    });

    const found = [];
    for (let i = 0; i < maxIter; i++) {
      try {
        const imgData = ctx.getImageData(0, 0, w, h);
        const code = window.jsQR(imgData.data, w, h, { inversionAttempts: 'attemptBoth' });
        if (!code || !code.data) break;

        const text = String(code.data).trim();
        const corners = this._jsQrLocToCorners(code.location);
        const box = this._cornersToBox(corners, null, w, h);

        if (text) {
          found.push({
            data: text,
            format: 'qr_code',
            corners,
            box,
            engine: 'jsqr-iter'
          });
        }
        this._maskOutBox(ctx, box);
      } catch (e) {
        break;
      }
    }
    return found;
  },

  _buildTileDefinitions(w, h, mode) {
    const tiles = [];
    // โซน 3×1 แนวนอนซ้อนทับ (จับโปสเตอร์ 3 คอลัมน์ได้แม่นยำมาก)
    const sw3 = Math.round(w * 0.42);
    tiles.push({ x: 0, y: 0, w: sw3, h });
    tiles.push({ x: Math.round(w * 0.29), y: 0, w: sw3, h });
    tiles.push({ x: Math.max(0, w - sw3), y: 0, w: sw3, h });

    if (mode === 'deep') {
      // โซน 2×2 ซ้อนทับ
      const hw = Math.round(w * 0.58);
      const hh = Math.round(h * 0.58);
      const x2 = Math.max(0, w - hw);
      const y2 = Math.max(0, h - hh);
      tiles.push({ x: 0, y: 0, w: hw, h: hh });
      tiles.push({ x: x2, y: 0, w: hw, h: hh });
      tiles.push({ x: 0, y: y2, w: hw, h: hh });
      tiles.push({ x: x2, y: y2, w: hw, h: hh });

      // โซนล่าง 3 คอลัมน์ (เจาะจงโปสเตอร์ที่มีหัวเรื่องด้านบน 40% และ QR เรียงแถวด้านล่าง 60%)
      const botY = Math.round(h * 0.36);
      const botH = Math.max(60, h - botY);
      tiles.push({ x: 0, y: botY, w: sw3, h: botH });
      tiles.push({ x: Math.round(w * 0.29), y: botY, w: sw3, h: botH });
      tiles.push({ x: Math.max(0, w - sw3), y: botY, w: sw3, h: botH });
    }

    return tiles.filter(t => t.w >= 64 && t.h >= 64);
  },

  _scanSingleTileJsQR(srcCanvas, tile, withContrastRetry = false) {
    const hits = [];
    const tw = Math.min(900, Math.max(64, Math.round(tile.w)));
    const th = Math.min(900, Math.max(64, Math.round(tile.h)));
    const scaleX = tw / tile.w;
    const scaleY = th / tile.h;

    const tc = this._getTileCanvas(tw, th);
    const ctx = tc.getContext('2d', { willReadFrequently: true });
    ctx.drawImage(srcCanvas, tile.x, tile.y, tile.w, tile.h, 0, 0, tw, th);

    const runDecode = (rgbaData, engineTag) => {
      try {
        const code = window.jsQR(rgbaData, tw, th, { inversionAttempts: 'attemptBoth' });
        if (!code || !code.data) return null;
        const text = String(code.data).trim();
        if (!text) return null;
        const localCorners = this._jsQrLocToCorners(code.location);
        const globalCorners = localCorners.map(pt => ({
          x: Math.round(tile.x + pt.x / scaleX),
          y: Math.round(tile.y + pt.y / scaleY)
        }));
        const box = this._cornersToBox(globalCorners, null, srcCanvas.width, srcCanvas.height);
        return { data: text, format: 'qr_code', corners: globalCorners, box, engine: engineTag };
      } catch (e) {
        return null;
      }
    };

    const imgData = ctx.getImageData(0, 0, tw, th);
    const hit1 = runDecode(imgData.data, 'jsqr-tile');
    if (hit1) {
      hits.push(hit1);
      return hits;
    }

    if (withContrastRetry) {
      // เร่งคอนทราสต์ขาว-ดำ เพื่อแก้ QR ที่มีโลโก้ตรงกลางหรือพื้นหลังไล่สีอ่อนๆ
      const data = imgData.data;
      const bin = new Uint8ClampedArray(data.length);
      for (let i = 0; i < data.length; i += 4) {
        const lum = data[i] * 0.299 + data[i + 1] * 0.587 + data[i + 2] * 0.114;
        const v = lum < 142 ? 0 : 255;
        bin[i] = v; bin[i + 1] = v; bin[i + 2] = v; bin[i + 3] = 255;
      }
      const hit2 = runDecode(bin, 'jsqr-tile-bin');
      if (hit2) hits.push(hit2);
    }

    return hits;
  },

  _scanContrastRescueJsQR(srcCanvas, preExistingHits) {
    const w = srcCanvas.width;
    const h = srcCanvas.height;
    const work = this._getWorkCanvas(w, h);
    const ctx = work.getContext('2d', { willReadFrequently: true });
    ctx.drawImage(srcCanvas, 0, 0, w, h);

    (preExistingHits || []).forEach(hit => {
      if (hit && hit.box) this._maskOutBox(ctx, hit.box);
    });

    const imgData = ctx.getImageData(0, 0, w, h);
    const orig = imgData.data;
    const found = [];

    [115, 150].forEach(thresh => {
      const bin = new Uint8ClampedArray(orig.length);
      for (let i = 0; i < orig.length; i += 4) {
        const lum = orig[i] * 0.299 + orig[i + 1] * 0.587 + orig[i + 2] * 0.114;
        const v = lum < thresh ? 0 : 255;
        bin[i] = v; bin[i + 1] = v; bin[i + 2] = v; bin[i + 3] = 255;
      }
      try {
        const code = window.jsQR(bin, w, h, { inversionAttempts: 'attemptBoth' });
        if (code && code.data) {
          const text = String(code.data).trim();
          const corners = this._jsQrLocToCorners(code.location);
          const box = this._cornersToBox(corners, null, w, h);
          if (text) {
            found.push({
              data: text,
              format: 'qr_code',
              corners,
              box,
              engine: 'jsqr-rescue'
            });
          }
        }
      } catch (e) {}
    });

    return found;
  },

  _maskOutBox(ctx, box) {
    if (!box || box.w <= 0 || box.h <= 0) return;
    const padX = Math.max(8, Math.round(box.w * 0.08));
    const padY = Math.max(8, Math.round(box.h * 0.08));
    ctx.save();
    ctx.fillStyle = '#ffffff';
    ctx.fillRect(
      Math.max(0, box.x - padX),
      Math.max(0, box.y - padY),
      box.w + padX * 2,
      box.h + padY * 2
    );
    ctx.restore();
  },

  /* ==================== 4. Deduplication, Spatial Sort & Poster Label Cropper ==================== */

  _deduplicateHits(hits) {
    const map = new Map();
    const priority = { native: 4, wasm: 3, 'worker-iter': 2, 'jsqr-iter': 2, 'worker-tile': 1, 'jsqr-tile': 1, 'jsqr-tile-bin': 1, 'jsqr-rescue': 1 };

    (hits || []).forEach(h => {
      if (!h || !h.data) return;
      const key = h.data;
      const existing = map.get(key);
      if (!existing) {
        map.set(key, h);
      } else {
        const pNew = priority[h.engine] || 0;
        const pOld = priority[existing.engine] || 0;
        const newHasBox = Boolean(h.box && h.box.w > 10);
        const oldHasBox = Boolean(existing.box && existing.box.w > 10);
        if ((newHasBox && !oldHasBox) || (pNew > pOld && newHasBox)) {
          map.set(key, h);
        }
      }
    });

    return Array.from(map.values());
  },

  /**
   * เรียงลำดับ QR บนโปสเตอร์ตามสายตามนุษย์ (แถวบน→ล่าง และในแถวเดียวกันเรียงซ้าย→ขวา)
   */
  _sortSpatially(items) {
    if (!Array.isArray(items) || items.length <= 1) return items || [];
    const avgH = items.reduce((s, it) => s + ((it.box && it.box.h) || 80), 0) / items.length;
    const rowTol = Math.max(36, avgH * 0.55);

    return [...items].sort((a, b) => {
      const ay = (a.box && a.box.cy) || 0;
      const by = (b.box && b.box.cy) || 0;
      if (Math.abs(ay - by) > rowTol) return ay - by;
      const ax = (a.box && a.box.cx) || 0;
      const bx = (b.box && b.box.cx) || 0;
      return ax - bx;
    });
  },

  /**
   * ตัดภาพบริเวณเหนือตัว QR บนโปสเตอร์ (Spatial Label Crop) เพื่อแสดงป้ายชื่อภาษาไทยคู่กับแต่ละ QR ทันที 0 วินาที
   * [อัปเกรด v10.1] ขยายระยะครอปสูง-กว้างขึ้นและตัดขอบขาวว่างๆ เหนือตัว QR ออก เพื่อให้อ่านครบทุกบรรทัดไม่แหว่ง
   */
  cropPosterLabelAbove(srcCanvas, box) {
    if (!srcCanvas || !box || box.w < 30 || box.h < 30) return '';
    try {
      const cw = srcCanvas.width;
      const ch = srcCanvas.height;

      // ขยายขอบซ้าย-ขวาข้างละ 30% และตัดขอบขาวว่างๆ เหนือตัว QR ออก ~18% เพื่อให้ได้ข้อความป้ายชื่อเต็มทุกบรรทัด
      const padX = Math.round(box.w * 0.30);
      const bottomTrim = Math.round(box.h * 0.18);
      const bottomY = (box.y - bottomTrim) >= 24 ? (box.y - bottomTrim) : box.y;
      const cropH = Math.round(box.h * 1.38);
      const sy = Math.max(0, bottomY - cropH);
      const actualH = Math.min(cropH, bottomY - sy);
      if (actualH < 24) return '';

      const sx = Math.max(0, box.x - padX);
      const sw = Math.min(cw - sx, box.w + padX * 2);
      if (sw < 40) return '';

      const outW = Math.min(560, sw);
      const outH = Math.max(32, Math.round(actualH * (outW / sw)));

      const c = document.createElement('canvas');
      c.width = outW;
      c.height = outH;
      const ctx = c.getContext('2d');
      ctx.drawImage(srcCanvas, sx, sy, sw, actualH, 0, 0, outW, outH);
      return c.toDataURL('image/jpeg', 0.88);
    } catch (e) {
      return '';
    }
  },

  /* ==================== 5. Zero-Trust Quishing Cyber Shield & Deep Payload Parser ==================== */

  analyzePayload(rawText, format = 'qr_code') {
    const text = String(rawText || '').trim();
    const fmt = String(format || 'qr_code').toLowerCase();

    // 1. URL / Web Link
    if (/^https?:\/\//i.test(text) || /^www\.[a-z0-9-]+\.[a-z]{2,}/i.test(text)) {
      const normalizedUrl = /^https?:\/\//i.test(text) ? text : ('https://' + text);
      return this._analyzeUrlPayload(normalizedUrl);
    }

    // 2. Thai PromptPay / EMVCo QR Payment (000201...)
    if (/^000201/.test(text) && text.length >= 40) {
      const pp = this._parsePromptPay(text);
      return {
        kind: 'promptpay',
        categoryLabel: 'PromptPay / ชำระเงิน',
        displayTitle: pp.merchantName || 'รหัสชำระเงิน Thai QR / PromptPay',
        subtitle: [
          pp.targetLabel ? `${pp.targetType}: ${pp.targetLabel}` : '',
          pp.amount ? `ยอดเงิน ฿${Number(pp.amount).toLocaleString('th-TH', { minimumFractionDigits: 2 })}` : 'ไม่ระบุจำนวนเงิน'
        ].filter(Boolean).join(' • '),
        icon: 'banknote',
        color: '#0f766e',
        bg: 'rgba(15, 118, 110, 0.12)',
        security: {
          level: pp.amount ? 'warn' : 'info',
          badge: pp.amount ? 'ตรวจสอบยอดก่อนโอน' : 'รหัสพร้อมเพย์',
          warnings: pp.amount ? [`QR นี้ล็อกยอดเงินโอนไว้ที่ ${pp.amount} บาท กรุณาตรวจสอบชื่อผู้รับก่อนชำระ`] : []
        },
        parsed: pp
      };
    }

    // 3. Wi-Fi Configuration (WIFI:T:WPA;S:Name;P:Pass;;)
    if (/^WIFI:/i.test(text)) {
      const wf = this._parseWifi(text);
      return {
        kind: 'wifi',
        categoryLabel: 'เชื่อมต่อ Wi-Fi',
        displayTitle: wf.ssid ? `Wi-Fi: ${wf.ssid}` : 'ข้อมูลเชื่อมต่อ Wi-Fi',
        subtitle: `ความปลอดภัย: ${wf.encryption || 'OPEN'}${wf.password ? ' • มีรหัสผ่าน' : ' • ไม่ใช้รหัสผ่าน'}`,
        icon: 'wifi',
        color: '#2563eb',
        bg: 'rgba(37, 99, 235, 0.12)',
        security: {
          level: 'info',
          badge: 'เครือข่าย Wi-Fi',
          warnings: !wf.password ? ['เครือข่าย Wi-Fi นี้ไม่เข้ารหัส (Open Network) ควรระวังการส่งข้อมูลสำคัญ'] : []
        },
        parsed: wf
      };
    }

    // 4. นามบัตร (vCard / MECARD)
    if (/^BEGIN:VCARD/i.test(text) || /^MECARD:/i.test(text)) {
      const vc = this._parseVCard(text);
      return {
        kind: 'vcard',
        categoryLabel: 'นามบัตรดิจิทัล',
        displayTitle: vc.name || 'ข้อมูลผู้ติดต่อ (vCard)',
        subtitle: [vc.org, vc.tel, vc.email].filter(Boolean).join(' • ') || 'แตะเพื่อดูรายละเอียดผู้ติดต่อ',
        icon: 'contact',
        color: '#4338ca',
        bg: 'rgba(67, 56, 202, 0.12)',
        security: { level: 'safe', badge: 'นามบัตร', warnings: [] },
        parsed: vc
      };
    }

    // 5. นัดหมายปฏิทิน (VEVENT)
    if (/BEGIN:VEVENT/i.test(text)) {
      const ev = this._parseVEvent(text);
      return {
        kind: 'vevent',
        categoryLabel: 'นัดหมายปฏิทิน',
        displayTitle: ev.summary || 'กิจกรรมปฏิทิน (iCalendar)',
        subtitle: [ev.dateYmd, ev.startTime, ev.location].filter(Boolean).join(' • '),
        icon: 'calendar-plus',
        color: '#1d4ed8',
        bg: 'rgba(29, 78, 216, 0.12)',
        security: { level: 'safe', badge: 'ปฏิทิน', warnings: [] },
        parsed: ev
      };
    }

    // 6. เบอร์โทร / อีเมล / SMS / พิกัดแผนที่
    if (/^tel:/i.test(text)) {
      const phone = text.replace(/^tel:/i, '').trim();
      return {
        kind: 'tel',
        categoryLabel: 'เบอร์โทรศัพท์',
        displayTitle: `โทร: ${phone}`,
        subtitle: 'แตะเพื่อโทรออกหรือคัดลอกหมายเลข',
        icon: 'phone',
        color: '#15803d',
        bg: 'rgba(21, 128, 61, 0.12)',
        security: { level: 'safe', badge: 'เบอร์โทร', warnings: [] },
        parsed: { phone }
      };
    }

    if (/^mailto:/i.test(text)) {
      const email = text.replace(/^mailto:/i, '').split('?')[0].trim();
      return {
        kind: 'mailto',
        categoryLabel: 'อีเมล',
        displayTitle: email || text,
        subtitle: 'ที่อยู่อีเมลจาก QR Code',
        icon: 'mail',
        color: '#0369a1',
        bg: 'rgba(3, 105, 161, 0.12)',
        security: { level: 'safe', badge: 'อีเมล', warnings: [] },
        parsed: { email }
      };
    }

    if (/^geo:/i.test(text)) {
      const coords = text.replace(/^geo:/i, '').split('?')[0].trim();
      return {
        kind: 'geo',
        categoryLabel: 'พิกัดแผนที่',
        displayTitle: `พิกัด GPS: ${coords}`,
        subtitle: 'เปิดดูตำแหน่งบน Google Maps',
        icon: 'map-pin',
        color: '#dc2626',
        bg: 'rgba(220, 38, 38, 0.12)',
        security: { level: 'safe', badge: 'พิกัด GPS', warnings: [] },
        parsed: { coords, mapsUrl: `https://maps.google.com/?q=${encodeURIComponent(coords)}` }
      };
    }

    // 7. บาร์โค้ด 1D (Code128 / EAN / UPC)
    if (fmt && fmt !== 'qr_code' && fmt !== 'qrcode') {
      return {
        kind: 'barcode',
        categoryLabel: `บาร์โค้ด (${fmt.toUpperCase()})`,
        displayTitle: text,
        subtitle: 'รหัสบาร์โค้ดสินค้า / พัสดุ / ครุภัณฑ์',
        icon: 'barcode',
        color: '#475569',
        bg: 'rgba(71, 85, 105, 0.12)',
        security: { level: 'info', badge: fmt.toUpperCase(), warnings: [] },
        parsed: { code: text, format: fmt }
      };
    }

    // 8. ข้อความทั่วไป
    return {
      kind: 'text',
      categoryLabel: 'ข้อความ',
      displayTitle: text.length > 68 ? (text.slice(0, 68) + '…') : text,
      subtitle: `ข้อความความยาว ${text.length} ตัวอักษร`,
      icon: 'file-text',
      color: '#475569',
      bg: 'rgba(71, 85, 105, 0.12)',
      security: { level: 'info', badge: 'ข้อความ', warnings: [] },
      parsed: { text }
    };
  },

  _analyzeUrlPayload(urlStr) {
    let parsedUrl = null;
    try {
      parsedUrl = new URL(urlStr);
    } catch (e) {
      return {
        kind: 'url',
        categoryLabel: 'ลิงก์เว็บ',
        displayTitle: urlStr.slice(0, 60),
        subtitle: urlStr,
        icon: 'globe',
        color: '#1d4ed8',
        bg: 'rgba(29, 78, 216, 0.12)',
        security: { level: 'warn', badge: 'ตรวจสอบลิงก์', warnings: ['รูปแบบ URL ไม่มาตรฐาน'] },
        parsed: { url: urlStr, host: '' }
      };
    }

    const host = String(parsedUrl.hostname || '').toLowerCase();
    const path = String(parsedUrl.pathname || '');
    const fullLower = urlStr.toLowerCase();
    const warnings = [];
    let level = 'info';
    let badge = 'เว็บทั่วไป';

    // จำแนกบริการยอดนิยมเพื่อแสดงไอคอนและสีให้แยกออกทันที
    let categoryLabel = 'เว็บไซต์';
    let icon = 'globe';
    let color = '#1d4ed8';
    let bg = 'rgba(29, 78, 216, 0.12)';
    let defaultTitle = host;

    if (host === 'forms.gle' || fullLower.includes('docs.google.com/forms')) {
      categoryLabel = 'Google Forms';
      icon = 'clipboard-list';
      color = '#7c3aed';
      bg = 'rgba(124, 58, 237, 0.12)';
      defaultTitle = 'แบบฟอร์ม Google Forms';
    } else if (host.includes('drive.google.com')) {
      categoryLabel = 'Google Drive';
      icon = 'folder-open';
      color = '#0369a1';
      bg = 'rgba(3, 105, 161, 0.12)';
      defaultTitle = path.includes('/folders/') ? 'โฟลเดอร์ Google Drive' : 'ไฟล์เอกสาร Google Drive';
    } else if (host.includes('docs.google.com/spreadsheets') || fullLower.includes('docs.google.com/spreadsheets')) {
      categoryLabel = 'Google Sheets';
      icon = 'file-spreadsheet';
      color = '#15803d';
      bg = 'rgba(21, 128, 61, 0.12)';
      defaultTitle = 'ตารางข้อมูล Google Sheets';
    } else if (host.includes('line.me') || host === 'lin.ee') {
      categoryLabel = 'LINE';
      icon = 'message-circle';
      color = '#16a34a';
      bg = 'rgba(22, 163, 74, 0.12)';
      if (path.includes('/ti/g/') || path.includes('/R/ti/g/')) defaultTitle = 'ลิงก์เข้ากลุ่ม LINE';
      else if (path.includes('/ti/p/') || host === 'lin.ee') defaultTitle = 'เพิ่มเพื่อน / LINE Official';
      else defaultTitle = 'ลิงก์ LINE';
    } else if (host.includes('youtube.com') || host === 'youtu.be') {
      categoryLabel = 'YouTube';
      icon = 'play-circle';
      color = '#dc2626';
      bg = 'rgba(220, 38, 38, 0.12)';
      defaultTitle = 'วิดีโอ YouTube';
    } else if (host.includes('facebook.com') || host === 'fb.me' || host === 'm.me') {
      categoryLabel = 'Facebook';
      icon = 'share-2';
      color = '#1d4ed8';
      bg = 'rgba(29, 78, 216, 0.12)';
      defaultTitle = 'เพจ / โพสต์ Facebook';
    } else if (host.endsWith('.go.th')) {
      categoryLabel = 'เว็บไซต์ราชการ (.go.th)';
      icon = 'shield-check';
      color = '#0f2544';
      bg = 'rgba(15, 37, 68, 0.12)';
      defaultTitle = host;
    }

    // ตรวจ Zero-Trust Quishing Cyber Shield
    const isTrusted = this.TRUSTED_DOMAINS.some(d => host === d || host.endsWith('.' + d));
    const isShortener = this.SHORTENER_DOMAINS.some(d => host === d || host.endsWith('.' + d));
    const isRawIp = /^(\d{1,3}\.){3}\d{1,3}$/.test(host) || host.startsWith('[');
    const isPunycode = host.includes('xn--');
    const isDangerousExt = this.DANGEROUS_EXT_RE.test(path);
    const isPlainHttp = parsedUrl.protocol === 'http:';

    if (isDangerousExt) {
      level = 'danger';
      badge = '⚠️ เสี่ยงไฟล์ติดตั้งอันตราย';
      warnings.push('ลิงก์นี้ชี้ไปยังไฟล์ติดตั้ง/รันโปรแกรม (.apk / .exe) ระวังมัลแวร์ดูดเงิน!');
    }
    if (isRawIp) {
      level = 'danger';
      badge = '⚠️ ลิงก์ IP เปล่าผิดปกติ';
      warnings.push('ลิงก์ใช้หมายเลข IP โดยตรงแทนชื่อโดเมน มีความเสี่ยงสูงต่อเว็บปลอม');
    }
    if (isPunycode) {
      level = 'danger';
      badge = '⚠️ โดเมนอักขระปลอม';
      warnings.push('ตรวจพบรหัส Punycode (xn--) ซึ่งมิจฉาชีพมักใช้ปลอมตัวอักษรเลียนแบบเว็บจริง');
    }
    if (parsedUrl.username || parsedUrl.password) {
      level = 'danger';
      badge = '⚠️ ลิงก์พรางโดเมน (@)';
      warnings.push('พบสัญลักษณ์ @ ในโครงสร้าง URL ซึ่งอาจใช้หลอกชื่อเว็บ');
    }

    if (level !== 'danger') {
      if (isShortener) {
        level = 'warn';
        badge = 'ลิงก์ย่อ (ควรตรวจสอบ)';
        warnings.push('เป็นบริการย่อลิงก์ซึ่งซ่อนโดเมนปลายทางจริง กรุณาตรวจสอบก่อนกรอกข้อมูลส่วนตัว');
      } else if (isPlainHttp) {
        level = 'warn';
        badge = 'ไม่เข้ารหัส (HTTP)';
        warnings.push('เว็บไซต์ไม่ได้ใช้ HTTPS ไม่ควรกรอกรหัสผ่านหรือข้อมูลสำคัญ');
      } else if (isTrusted) {
        level = 'safe';
        badge = 'ปลอดภัย';
      }
    }

    return {
      kind: 'url',
      categoryLabel,
      displayTitle: defaultTitle,
      subtitle: host + (path && path !== '/' ? path.slice(0, 42) : ''),
      icon,
      color,
      bg,
      security: { level, badge, warnings, isShortener, isTrusted },
      parsed: { url: urlStr, host, protocol: parsedUrl.protocol }
    };
  },

  _parsePromptPay(raw) {
    const tlv = this._readEmvTlv(raw);
    const amount = tlv['54'] || '';
    const merchantName = tlv['59'] || '';
    const city = tlv['60'] || '';
    let targetType = 'PromptPay';
    let targetLabel = '';

    const tag29 = tlv['29'] ? this._readEmvTlv(tlv['29']) : null;
    const tag30 = tlv['30'] ? this._readEmvTlv(tlv['30']) : null;

    if (tag29) {
      if (tag29['01']) {
        targetType = 'พร้อมเพย์มือถือ';
        const m = tag29['01'].replace(/^0066/, '0');
        targetLabel = m.length === 10 ? `${m.slice(0, 3)}-${m.slice(3, 6)}-${m.slice(6)}` : m;
      } else if (tag29['02']) {
        targetType = 'พร้อมเพย์ 13 หลัก';
        targetLabel = tag29['02'];
      } else if (tag29['03']) {
        targetType = 'e-Wallet ID';
        targetLabel = tag29['03'];
      }
    } else if (tag30 && tag30['01']) {
      targetType = 'Bill Payment (Biller ID)';
      targetLabel = tag30['01'];
    }

    return { merchantName, city, amount, targetType, targetLabel };
  },

  _readEmvTlv(str) {
    const out = {};
    let i = 0;
    while (i + 4 <= str.length) {
      const tag = str.slice(i, i + 2);
      const len = Number(str.slice(i + 2, i + 4));
      if (!Number.isFinite(len) || len < 0 || i + 4 + len > str.length) break;
      out[tag] = str.slice(i + 4, i + 4 + len);
      i += 4 + len;
    }
    return out;
  },

  _parseWifi(raw) {
    const get = (k) => {
      const m = raw.match(new RegExp(`${k}:((?:\\\\.|[^;])*)`, 'i'));
      return m ? m[1].replace(/\\([;,:""\\])/g, '$1') : '';
    };
    return {
      encryption: get('T') || 'NOPASS',
      ssid: get('S'),
      password: get('P'),
      hidden: /^true$/i.test(get('H'))
    };
  },

  _parseVCard(raw) {
    if (/^MECARD:/i.test(raw)) {
      const pick = (k) => {
        const m = raw.match(new RegExp(`${k}:([^;]+)`, 'i'));
        return m ? m[1].trim() : '';
      };
      return { name: pick('N').replace(/,/g, ' '), org: pick('ORG'), tel: pick('TEL'), email: pick('EMAIL') };
    }
    const pickLine = (re) => {
      const m = raw.match(re);
      return m ? m[1].trim() : '';
    };
    return {
      name: pickLine(/^FN(?:;[^:]*)?:(.+)$/im) || pickLine(/^N(?:;[^:]*)?:(.+)$/im).replace(/;/g, ' ').trim(),
      org: pickLine(/^ORG(?:;[^:]*)?:(.+)$/im),
      tel: pickLine(/^TEL(?:;[^:]*)?:(.+)$/im),
      email: pickLine(/^EMAIL(?:;[^:]*)?:(.+)$/im)
    };
  },

  _parseVEvent(raw) {
    const pick = (k) => {
      const m = raw.match(new RegExp(`^${k}(?:;[^:]*)?:(.+)$`, 'im'));
      return m ? m[1].trim() : '';
    };
    const dtStart = pick('DTSTART');
    let dateYmd = '';
    let startTime = '';
    const dm = dtStart.match(/^(\d{4})(\d{2})(\d{2})(?:T(\d{2})(\d{2}))?/);
    if (dm) {
      dateYmd = `${dm[1]}-${dm[2]}-${dm[3]}`;
      if (dm[4] && dm[5]) startTime = `${dm[4]}:${dm[5]}`;
    }
    return {
      summary: pick('SUMMARY'),
      location: pick('LOCATION'),
      description: pick('DESCRIPTION'),
      dateYmd,
      startTime
    };
  },

  /* ==================== 6. Audio Lock Chime & Haptic Feedback ==================== */

  playLockBeep(count = 1) {
    try {
      if (navigator.vibrate) navigator.vibrate(count > 1 ? [18, 30, 22] : 18);
    } catch (e) {}

    try {
      const AudioCtx = window.AudioContext || window.webkitAudioContext;
      if (!AudioCtx) return;
      if (!this._audioCtx) this._audioCtx = new AudioCtx();
      if (this._audioCtx.state === 'suspended') this._audioCtx.resume().catch(() => {});

      const now = this._audioCtx.currentTime;
      const osc = this._audioCtx.createOscillator();
      const gain = this._audioCtx.createGain();
      const baseFreq = Math.min(1320, 740 + (Math.max(1, count) - 1) * 110);

      osc.type = 'sine';
      osc.frequency.setValueAtTime(baseFreq, now);
      osc.frequency.exponentialRampToValueAtTime(baseFreq * 1.18, now + 0.08);

      gain.gain.setValueAtTime(0.001, now);
      gain.gain.exponentialRampToValueAtTime(0.09, now + 0.015);
      gain.gain.exponentialRampToValueAtTime(0.001, now + 0.11);

      osc.connect(gain);
      gain.connect(this._audioCtx.destination);
      osc.start(now);
      osc.stop(now + 0.12);
    } catch (e) {}
  },

  /* ==================== 7. ประวัติการสแกนออฟไลน์ (Scan History Vault) ==================== */

  getHistory() {
    try {
      const raw = localStorage.getItem(this.HISTORY_KEY);
      if (!raw) return [];
      const parsed = JSON.parse(raw);
      return Array.isArray(parsed) ? parsed : [];
    } catch (e) {
      return [];
    }
  },

  saveHistory(list) {
    try {
      const clean = (Array.isArray(list) ? list : []).slice(0, this.MAX_HISTORY);
      localStorage.setItem(this.HISTORY_KEY, JSON.stringify(clean));
    } catch (e) {}
  },

  recordToHistory(items) {
    if (!Array.isArray(items) || items.length === 0) return;
    const current = this.getHistory();
    const map = new Map(current.map(x => [x.uid || this._hashQuick(x.data), x]));
    const nowIso = new Date().toISOString();

    items.forEach(it => {
      if (!it || !it.data) return;
      const uid = it.uid || this._hashQuick(it.data);
      const prev = map.get(uid);
      const an = it.analysis || this.analyzePayload(it.data, it.format);
      map.set(uid, {
        uid,
        data: it.data,
        format: it.format || 'qr_code',
        title: it.fetchedTitle || (prev && prev.title) || an.displayTitle || it.data,
        categoryLabel: an.categoryLabel || 'QR Code',
        kind: an.kind || 'text',
        color: an.color || '#1d4ed8',
        icon: an.icon || 'qr-code',
        securityLevel: (an.security && an.security.level) || 'info',
        pinned: Boolean(prev && prev.pinned),
        scannedAt: nowIso
      });
    });

    const next = Array.from(map.values()).sort((a, b) => {
      if (Boolean(a.pinned) !== Boolean(b.pinned)) return a.pinned ? -1 : 1;
      return String(b.scannedAt || '').localeCompare(String(a.scannedAt || ''));
    });

    this.saveHistory(next);
  },

  toggleHistoryPin(uid) {
    const list = this.getHistory().map(x => x.uid === uid ? Object.assign({}, x, { pinned: !x.pinned }) : x);
    list.sort((a, b) => {
      if (Boolean(a.pinned) !== Boolean(b.pinned)) return a.pinned ? -1 : 1;
      return String(b.scannedAt || '').localeCompare(String(a.scannedAt || ''));
    });
    this.saveHistory(list);
    return list;
  },

  deleteHistoryItem(uid) {
    const list = this.getHistory().filter(x => x.uid !== uid);
    this.saveHistory(list);
    return list;
  },

  clearUnpinnedHistory() {
    const list = this.getHistory().filter(x => x.pinned);
    this.saveHistory(list);
    return list;
  },

  /* ==================== 8. Geometry & Hashing Helpers ==================== */

  _jsQrLocToCorners(loc) {
    if (!loc) return [];
    return [
      { x: Math.round(loc.topLeftCorner.x),     y: Math.round(loc.topLeftCorner.y) },
      { x: Math.round(loc.topRightCorner.x),    y: Math.round(loc.topRightCorner.y) },
      { x: Math.round(loc.bottomRightCorner.x), y: Math.round(loc.bottomRightCorner.y) },
      { x: Math.round(loc.bottomLeftCorner.x),  y: Math.round(loc.bottomLeftCorner.y) }
    ];
  },

  _rectToCorners(rect) {
    if (!rect) return [];
    const x = Math.round(rect.x || 0);
    const y = Math.round(rect.y || 0);
    const w = Math.round(rect.width || 0);
    const h = Math.round(rect.height || 0);
    return [
      { x, y },
      { x: x + w, y },
      { x: x + w, y: y + h },
      { x, y: y + h }
    ];
  },

  _pointsToCorners(pts) {
    if (!Array.isArray(pts) || pts.length === 0) return [];
    let minX = Infinity, minY = Infinity, maxX = -Infinity, maxY = -Infinity;
    pts.forEach(p => {
      if (p.x < minX) minX = p.x;
      if (p.y < minY) minY = p.y;
      if (p.x > maxX) maxX = p.x;
      if (p.y > maxY) maxY = p.y;
    });
    return [
      { x: Math.round(minX), y: Math.round(minY) },
      { x: Math.round(maxX), y: Math.round(minY) },
      { x: Math.round(maxX), y: Math.round(maxY) },
      { x: Math.round(minX), y: Math.round(maxY) }
    ];
  },

  _cornersToBox(corners, fallbackRect, maxW, maxH) {
    if (Array.isArray(corners) && corners.length > 0) {
      let minX = Infinity, minY = Infinity, maxX = -Infinity, maxY = -Infinity;
      corners.forEach(p => {
        if (p.x < minX) minX = p.x;
        if (p.y < minY) minY = p.y;
        if (p.x > maxX) maxX = p.x;
        if (p.y > maxY) maxY = p.y;
      });
      const x = Math.max(0, Math.floor(minX));
      const y = Math.max(0, Math.floor(minY));
      const w = Math.max(1, Math.min(maxW - x, Math.ceil(maxX - minX)));
      const h = Math.max(1, Math.min(maxH - y, Math.ceil(maxY - minY)));
      return { x, y, w, h, cx: x + w / 2, cy: y + h / 2 };
    }
    if (fallbackRect) {
      const x = Math.max(0, Math.floor(fallbackRect.x || 0));
      const y = Math.max(0, Math.floor(fallbackRect.y || 0));
      const w = Math.max(1, Math.min(maxW - x, Math.ceil(fallbackRect.width || 1)));
      const h = Math.max(1, Math.min(maxH - y, Math.ceil(fallbackRect.height || 1)));
      return { x, y, w, h, cx: x + w / 2, cy: y + h / 2 };
    }
    return { x: 0, y: 0, w: 0, h: 0, cx: 0, cy: 0 };
  },

  _hashQuick(str) {
    const s = String(str || '');
    let h = 2166136261;
    for (let i = 0; i < s.length; i++) {
      h ^= s.charCodeAt(i);
      h = Math.imul(h, 16777619);
    }
    return 'qr_' + (h >>> 0).toString(36) + '_' + s.length;
  }
};
