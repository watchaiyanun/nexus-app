/**
 * js/12b_qr_engine_pro.js (v10.0 — NEXUS Multi-QR APEX Engine: Zero-Lag Web Worker + Region Crop-to-Scan)
 * เครื่องยนต์ถอดรหัส QR Code & Barcode ระดับโปรสำหรับ NEXUS (ทำงานคู่กับ js/12_mod_qr_bridge.js)
 * ความสามารถหลัก:
 *   1. Tri-Core + Web Worker 60 FPS:
 *      - Core 1: Native Hardware BarcodeDetector (ความเร็วระดับ GPU/NPU จับได้หลายโค้ดพร้อมกันใน 1 เฟรม)
 *      - Core 2: WASM ZBar Engine (โหลดเสริมอัตโนมัติแบบ Non-Blocking ถอดรหัส QR เอียง/มีโลโก้กลาง/บาร์โค้ด 1D)
 *      - Core 3: Zero-Lag Inline Web Worker (รัน Multi-Pass jsQR + 3×1 Strips บน Background Thread ไม่บล็อกหน้าจอกล้อง!)
 *        พร้อม Deep Rescue Pipeline (Iterative Mask-Out + Overlapping Tiling + Contrast Boost) สำหรับภาพนิ่ง/โปสเตอร์
 *   2. Precision Region Crop-to-Scan (scanRegion): ครอปจุดที่ผู้ใช้ลากกรอบ -> ขยายความคมชัดสูงสุด 3× + กวาดหลายระดับ Contrast
 *   3. Auto Low-Light Brightness Estimator (estimateBrightness): วัดความสว่างเฟรมเพื่อเตือนเปิดไฟฉายเมื่อห้องมืด
 *   4. Spatial Grid Sorter + Spatial Poster Label Cropper + Zero-Trust Quishing Cyber Shield + Deep Payload Parser
 */
window.NEXUS = window.NEXUS || {}; 

NEXUS.QR_ENGINE = {
  _nativeDetector: null,
  _nativeChecked: false,
  _nativeSupported: false,

  _zbarModule: null,
  _zbarLoading: false,
  _zbarFailed: false,

  // [ใหม่ v10.0] Inline Web Worker สำหรับรัน jsQR แบบ Non-Blocking 60 FPS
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

// ... existing code ...
  /* ==================== 1. เริ่มต้นเครื่องยนต์ Tri-Core (Native + WASM + Web Worker) ==================== */

  async initEngines(options = {}) {
    await this._initNativeDetector();
    this._initWorker();
    if (options.preloadWasm !== false) {
      // โหลด WASM เบื้องหลังแบบไม่บล็อกการทำงานของหน้าจอ
      this.ensureWasmLoaded().catch(() => {});
    }
    return this.getEngineStatus();
  },

  /**
   * [ใหม่ v10.0] สร้าง Inline Web Worker เพื่อย้ายการสแกน jsQR ออกจาก Main Thread (ลดอาการกระตุก 100%)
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

// ... existing code ...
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
// ... existing code ...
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
        fetchedTitle: '' // เติมทีหลังด้วย vault_fetch_meta ในฝั่ง UI
      });
    });
  },

  /**
   * [ใหม่ v10.0] Precision Region Crop-to-Scan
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
   * [ใหม่ v10.0] วัดความสว่างเฉลี่ยของเฟรมกล้องอย่างรวดเร็ว (0–255) เพื่อเตือนเปิดไฟฉายเมื่อห้องมืด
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
// ... existing code ...
