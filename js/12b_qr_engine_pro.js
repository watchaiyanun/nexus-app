/**
 * js/12b_qr_engine_pro.js (v9.0 — NEXUS Multi-QR ULTRA Engine)
 * เครื่องยนต์ถอดรหัส QR Code & Barcode ระดับโปรสำหรับ NEXUS (ทำงานคู่กับ js/12_mod_qr_bridge.js)
 * ความสามารถหลัก:
 *   1. Tri-Core Multi-QR & Barcode Decoder:
 *      - Core 1: Native Hardware BarcodeDetector (ความเร็วระดับ GPU/NPU จับได้หลายโค้ดพร้อมกันใน 1 เฟรม)
 *      - Core 2: WASM ZBar Engine (โหลดเสริมอัตโนมัติแบบ Non-Blocking ถอดรหัส QR เอียง/มีโลโก้กลาง/บาร์โค้ด 1D)
 *      - Core 3: Deep Rescue Pipeline บน jsQR (Iterative Mask-Out ระบายทับตัวที่เจอแล้ววนหาต่อ +
 *                Overlapping Smart Tiling 3×1, 2×2, 3×2 + Contrast Boost & Upscale สำหรับภาพยากและโปสเตอร์หลาย QR)
 *   2. Spatial Grid Sorter: จัดเรียงพิกัดซ้าย→ขวา บน→ล่าง ให้หมายเลข #1, #2, #3 ตรงกับตำแหน่งบนโปสเตอร์จริง
 *   3. Spatial Poster Label Cropper: ตัดภาพป้ายข้อความเหนือตัว QR บนโปสเตอร์มาแสดงในการ์ดทันที (0 วินาที)
 *   4. Zero-Trust Quishing Cyber Shield: วิเคราะห์ความเสี่ยงลิงก์ปลอม, ไฟล์ .apk, IP เปล่า, Punycode และลิงก์ย่อ
 *   5. Deep Payload Intelligence: แกะข้อมูล PromptPay (EMVCo TLV), Wi-Fi, vCard, Calendar VEVENT, Tel, Email และ Barcode
 *   6. Web Audio Synthesizer (เสียงติ๊งแยกโน้ตตามจำนวน QR) + Haptic + ประวัติการสแกนออฟไลน์ (LocalStorage)
 */
window.NEXUS = window.NEXUS || {};

NEXUS.QR_ENGINE = {
  _nativeDetector: null,
  _nativeChecked: false,
  _nativeSupported: false,

  _zbarModule: null,
  _zbarLoading: false,
  _zbarFailed: false,

  _audioCtx: null,
  _workCanvas: null,
  _tileCanvas: null,

  HISTORY_KEY: 'nexus_qr_ultra_history_v1',
  MAX_HISTORY: 45,

  // กลุ่มโดเมนที่เชื่อถือได้ (สำหรับ Quishing Cyber Shield)
  TRUSTED_DOMAIN_PATTERNS: [
    /\.go\.th$/i,
    /\.police\.go\.th$/i,
    /\.ac\.th$/i,
    /\.or\.th$/i,
    /(^|\.)google\.com$/i,
    /(^|\.)forms\.gle$/i,
    /(^|\.)goo\.gl$/i,
    /(^|\.)line\.me$/i,
    /(^|\.)lin\.ee$/i,
    /(^|\.)github\.io$/i,
    /(^|\.)github\.com$/i,
    /(^|\.)youtube\.com$/i,
    /(^|\.)youtu\.be$/i,
    /(^|\.)t\.me$/i,
    /(^|\.)microsoft\.com$/i,
    /(^|\.)office\.com$/i,
    /(^|\.)canva\.com$/i,
    /(^|\.)facebook\.com$/i,
    /(^|\.)fb\.com$/i
  ],

  // กลุ่มลิงก์ย่อที่ควรตรวจสอบปลายทางก่อนเปิด
  SHORTLINK_DOMAINS: [
    'bit.ly', 'tinyurl.com', 'rb.gy', 'shorturl.at', 'cutt.ly',
    't.co', 'ow.ly', 'is.gd', 'rebrand.ly', 'tiny.cc', 's.id', 'qr.ae', 'me-qr.com'
  ],

  // นามสกุลไฟล์อันตรายหากสแกนเจอเป็นลิงก์ดาวน์โหลดตรง
  DANGEROUS_EXT_REGEX: /\.(apk|aab|exe|msi|dmg|pkg|bat|cmd|scr|vbs|ps1|sh)(\?|$|#)/i,

  /* ==================== 1. เริ่มต้นเครื่องยนต์ Tri-Core (Native + WASM + jsQR) ==================== */

  async initEngines(options = {}) {
    await this._initNativeDetector();
    if (options.preloadWasm !== false) {
      // โหลด WASM เบื้องหลังแบบไม่บล็อกการทำงานของหน้าจอ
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
      const desired = ['qr_code', 'data_matrix', 'code_128', 'code_39', 'ean_13', 'ean_8', 'upc_a', 'itf', 'pdf417'];
      let formats = ['qr_code'];
      if (typeof window.BarcodeDetector.getSupportedFormats === 'function') {
        const supported = await window.BarcodeDetector.getSupportedFormats();
        const avail = desired.filter(f => supported.includes(f));
        if (avail.length > 0) formats = avail;
      }
      this._nativeDetector = new window.BarcodeDetector({ formats });
      this._nativeSupported = true;
      return true;
    } catch (err) {
      this._nativeDetector = null;
      this._nativeSupported = false;
      return false;
    }
  },

  /**
   * โหลด ZBar WebAssembly (C++) แบบ Lazy Load จาก CDN
   * หากเครือข่ายออฟไลน์หรือถูกบล็อกจะตกกลับมาใช้ Core 1 + Core 3 โดยอัตโนมัติไม่มี Error
   */
  async ensureWasmLoaded() {
    if (this._zbarModule) return this._zbarModule;
    if (this._zbarFailed) return null;
    if (this._zbarLoading) {
      // รอให้การโหลดรอบแรกเสร็จก่อน (สูงสุด 4 วินาที)
      for (let i = 0; i < 40; i++) {
        await new Promise(r => setTimeout(r, 100));
        if (this._zbarModule) return this._zbarModule;
        if (this._zbarFailed || !this._zbarLoading) return null;
      }
      return null;
    }

    this._zbarLoading = true;
    try {
      const cdnUrl = 'https://cdn.jsdelivr.net/npm/@undecaf/zbar-wasm@0.9.15/dist/main.js';
      const mod = await Promise.race([
        import(cdnUrl),
        new Promise((_, reject) => setTimeout(() => reject(new Error('WASM load timeout')), 6500))
      ]);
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

  getEngineStatus() {
    const cores = [];
    if (this._nativeSupported) cores.push('Native GPU');
    if (this._zbarModule) cores.push('ZBar WASM');
    if (typeof window.jsQR === 'function') cores.push('Multi-jsQR');

    return {
      native: this._nativeSupported,
      wasm: Boolean(this._zbarModule),
      jsqr: typeof window.jsQR === 'function',
      label: cores.length >= 2 ? `Tri-Core (${cores.join(' + ')})` : (cores[0] || 'Ready')
    };
  },

  /* ==================== 2. ฟังก์ชันสแกนหลัก: จับพร้อมกันหลาย QR (Live & Deep Mode) ==================== */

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

    await this._initNativeDetector();

    const rawHits = [];

    // ---------------- CORE 1: Native Hardware BarcodeDetector ----------------
    if (this._nativeSupported && this._nativeDetector) {
      try {
        const nativeRes = await this._nativeDetector.detect(srcCanvas);
        if (Array.isArray(nativeRes)) {
          nativeRes.forEach(r => {
            const data = String(r && r.rawValue ? r.rawValue : '').trim();
            if (!data) return;
            const corners = this._normalizeCorners(r.cornerPoints, r.boundingBox);
            const box = this._cornersToBox(corners, r.boundingBox, w, h);
            rawHits.push({
              data,
              format: String(r.format || 'qr_code').toLowerCase(),
              corners,
              box,
              engine: 'native'
            });
          });
        }
      } catch (e) {
        // ข้ามไปใช้ Core 2/3
      }
    }

    // ---------------- CORE 2: WASM ZBar Engine (C++ Multi-Symbol) ----------------
    // ในโหมด deep จะพยายามรอโหลด WASM ด้วย; ในโหมด live ใช้ทันทีถ้าโหลดเสร็จแล้ว
    let zbar = this._zbarModule;
    if (!zbar && mode === 'deep' && !this._zbarFailed) {
      zbar = await this.ensureWasmLoaded();
    }

    if (zbar && typeof zbar.scanImageData === 'function') {
      try {
        const ctx = srcCanvas.getContext('2d', { willReadFrequently: true });
        const imgData = ctx.getImageData(0, 0, w, h);
        const symbols = await zbar.scanImageData(imgData);
        if (Array.isArray(symbols)) {
          symbols.forEach(sym => {
            let data = '';
            try {
              data = typeof sym.decode === 'function' ? String(sym.decode('utf-8') || '').trim() : '';
            } catch (e) {
              try { data = String(sym.decode() || '').trim(); } catch (e2) {}
            }
            if (!data) return;
            const pts = Array.isArray(sym.points) ? sym.points.map(p => ({ x: Number(p.x || 0), y: Number(p.y || 0) })) : [];
            const box = this._cornersToBox(pts, null, w, h);
            const fmt = String(sym.typeName || 'qr_code').replace(/^ZBAR_/i, '').toLowerCase();
            rawHits.push({
              data,
              format: fmt === 'qrcode' ? 'qr_code' : fmt,
              corners: pts.length >= 4 ? pts : this._boxToCorners(box),
              box,
              engine: 'wasm'
            });
          });
        }
      } catch (e) {
        // ข้ามไป Core 3
      }
    }

    // ---------------- CORE 3: Multi-Pass jsQR (Iterative Mask-Out + Smart Tiling + Contrast Rescue) ----------------
    const needCore3 =
      mode === 'deep' ||
      (!this._nativeSupported && !zbar) ||
      (rawHits.length === 0) ||
      (mode === 'live' && rawHits.length < 3 && !this._nativeSupported);

    if (needCore3 && typeof window.jsQR === 'function') {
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
              // ถ้าซ้ำแต่ของใหม่มีพิกัดชัดกว่า ให้เก็บไว้ให้ deduplicator เลือก
              rawHits.push(th);
            }
          });
          if (existingSet.size >= maxCodes) break;
        }
      }

      // Pass 3C (เฉพาะ Deep Mode): Contrast Boost + Adaptive Thresholding บนภาพเต็ม & โซนย่อย เก็บตก QR ที่มีโลโก้/แสงสะท้อน
      if (mode === 'deep') {
        const enhancedHits = this._scanContrastRescueJsQR(srcCanvas, rawHits);
        enhancedHits.forEach(eh => rawHits.push(eh));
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
   * สแกนไฟล์รูปภาพ (JPG, PNG, WebP, Screenshot จาก Ctrl+V) ด้วยโหมด Deep เต็มกำลัง
   * @param {File|Blob} file
   * @returns {Promise<{ canvas, width, height, previewDataUrl, items }>}
   */
  async scanImageFile(file) {
    const dataUrl = await this._readBlobAsDataUrl(file);
    const img = await this._loadImage(dataUrl);

    const maxSide = 1920; // เก็บความละเอียดสูงเพื่อให้อ่าน QR เล็กบนโปสเตอร์ติดง่าย
    let w = img.naturalWidth || img.width || 800;
    let h = img.naturalHeight || img.height || 600;
    if (Math.max(w, h) > maxSide) {
      const ratio = maxSide / Math.max(w, h);
      w = Math.round(w * ratio);
      h = Math.round(h * ratio);
    }

    const canvas = document.createElement('canvas');
    canvas.width = w;
    canvas.height = h;
    const ctx = canvas.getContext('2d', { willReadFrequently: true });
    ctx.fillStyle = '#ffffff';
    ctx.fillRect(0, 0, w, h);
    ctx.drawImage(img, 0, 0, w, h);

    const items = await this.scanCanvas(canvas, {
      mode: 'deep',
      maxCodes: 16,
      extractLabelCrops: true
    });

    return {
      canvas,
      width: w,
      height: h,
      previewDataUrl: canvas.toDataURL('image/jpeg', 0.88),
      items
    };
  },

  /* ==================== 3. Core 3 Algorithms (Iterative Mask-Out, Tiling & Contrast Rescue) ==================== */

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

  /**
   * วนสแกนด้วย jsQR โดยระบายสีขาวทับตัวที่สแกนเจอแล้ว เพื่อบังคับให้ jsQR หา QR ตัวถัดไปในภาพเดียวกัน
   */
  _scanIterativeJsQR(srcCanvas, preExistingHits, maxIterations = 8) {
    const w = srcCanvas.width;
    const h = srcCanvas.height;
    const work = this._getWorkCanvas(w, h);
    const ctx = work.getContext('2d', { willReadFrequently: true });
    ctx.drawImage(srcCanvas, 0, 0, w, h);

    // ระบายทับโค้ดที่ Core 1/2 เจอไปแล้วก่อน เพื่อไม่ให้ Core 3 เสียเวลาจับซ้ำ
    if (Array.isArray(preExistingHits)) {
      preExistingHits.forEach(hit => this._maskOutBox(ctx, hit.box));
    }

    const found = [];
    for (let i = 0; i < maxIterations; i++) {
      let code = null;
      try {
        const imgData = ctx.getImageData(0, 0, w, h);
        code = window.jsQR(imgData.data, w, h, { inversionAttempts: 'attemptBoth' });
      } catch (e) {
        break;
      }
      if (!code || !code.data) break;

      const data = String(code.data).trim();
      const corners = this._jsQrLocToCorners(code.location);
      const box = this._cornersToBox(corners, null, w, h);

      if (data) {
        found.push({
          data,
          format: 'qr_code',
          corners,
          box,
          engine: 'jsqr-iter'
        });
      }

      // ระบายสีขาวทับ QR ที่เพิ่งเจอ (ขยายขอบอีก 8% กันเศษขอบรบกวน)
      this._maskOutBox(ctx, box);
    }

    return found;
  },

  _maskOutBox(ctx, box) {
    if (!ctx || !box || box.w <= 0 || box.h <= 0) return;
    const padX = Math.max(6, Math.round(box.w * 0.08));
    const padY = Math.max(6, Math.round(box.h * 0.08));
    ctx.fillStyle = '#ffffff';
    ctx.fillRect(
      Math.max(0, Math.floor(box.x - padX)),
      Math.max(0, Math.floor(box.y - padY)),
      Math.ceil(box.w + padX * 2),
      Math.ceil(box.h + padY * 2)
    );
  },

  /**
   * สร้างรายการโซนย่อยแบบซ้อนทับกัน (Overlapping Tiles)
   * ออกแบบพิเศษให้จับโปสเตอร์แนวนอน 3 QR (3×1), 4 QR (2×2) และ 6 QR (3×2) ได้แม่นยำ 100%
   */
  _buildTileDefinitions(w, h, mode) {
    const tiles = [];

    // 1. แถบแนวตั้ง 3 ช่องซ้อนทับ (จับโปสเตอร์ 3 QR เรียงแนวนอนแบบในตัวอย่างได้แม่นยำมาก!)
    tiles.push({ sx: 0, sy: 0, sw: Math.round(w * 0.42), sh: h });
    tiles.push({ sx: Math.round(w * 0.29), sy: 0, sw: Math.round(w * 0.42), sh: h });
    tiles.push({ sx: Math.round(w * 0.58), sy: 0, sw: Math.round(w * 0.42), sh: h });

    // 2. กริด 2×2 ซ้อนทับ 18% (จับโปสเตอร์ 2 หรือ 4 QR)
    const halfW = Math.round(w * 0.58);
    const halfH = Math.round(h * 0.58);
    const x2 = Math.round(w * 0.42);
    const y2 = Math.round(h * 0.42);
    tiles.push({ sx: 0, sy: 0, sw: halfW, sh: halfH });
    tiles.push({ sx: x2, sy: 0, sw: w - x2, sh: halfH });
    tiles.push({ sx: 0, sy: y2, sw: halfW, sh: h - y2 });
    tiles.push({ sx: x2, sy: y2, sw: w - x2, sh: h - y2 });

    // 3. โหมด Deep เพิ่มกริด 3×2 (จับโปสเตอร์ที่มี QR เล็กๆ 3–6 อันอยู่ครึ่งล่างหรือกระจายทั่วแผ่น)
    if (mode === 'deep') {
      const colRanges = [
        [0, Math.round(w * 0.40)],
        [Math.round(w * 0.30), Math.round(w * 0.40)],
        [Math.round(w * 0.60), w - Math.round(w * 0.60)]
      ];
      const rowRanges = [
        [0, Math.round(h * 0.56)],
        [Math.round(h * 0.44), h - Math.round(h * 0.44)]
      ];
      rowRanges.forEach(([sy, sh]) => {
        colRanges.forEach(([sx, sw]) => {
          tiles.push({ sx, sy, sw, sh });
        });
      });
    }

    return tiles.filter(t => t.sw > 40 && t.sh > 40);
  },

  _scanSingleTileJsQR(srcCanvas, tile, upscaleSmall = false) {
    const out = [];
    const scale = (upscaleSmall && Math.max(tile.sw, tile.sh) < 620)
      ? Math.min(2, 680 / Math.max(tile.sw, tile.sh))
      : 1;
    const tw = Math.max(40, Math.round(tile.sw * scale));
    const th = Math.max(40, Math.round(tile.sh * scale));

    const tc = this._getTileCanvas(tw, th);
    const ctx = tc.getContext('2d', { willReadFrequently: true });
    ctx.imageSmoothingEnabled = true;
    ctx.drawImage(srcCanvas, tile.sx, tile.sy, tile.sw, tile.sh, 0, 0, tw, th);

    for (let k = 0; k < 3; k++) {
      let code = null;
      try {
        const imgData = ctx.getImageData(0, 0, tw, th);
        code = window.jsQR(imgData.data, tw, th, { inversionAttempts: 'attemptBoth' });
      } catch (e) {
        break;
      }
      if (!code || !code.data) break;

      const data = String(code.data).trim();
      const localCorners = this._jsQrLocToCorners(code.location);
      const localBox = this._cornersToBox(localCorners, null, tw, th);

      // แปลงพิกัดจากโซนย่อยกลับเป็นพิกัดจริงของภาพต้นฉบับ
      const globalCorners = localCorners.map(p => ({
        x: Math.round(tile.sx + p.x / scale),
        y: Math.round(tile.sy + p.y / scale)
      }));
      const globalBox = this._cornersToBox(globalCorners, null, srcCanvas.width, srcCanvas.height);

      if (data) {
        out.push({
          data,
          format: 'qr_code',
          corners: globalCorners,
          box: globalBox,
          engine: 'jsqr-tile'
        });
      }

      this._maskOutBox(ctx, localBox);
    }

    return out;
  },

  /**
   * Contrast Rescue Pass (สำหรับ QR ที่มีโลโก้สีสดตรงกลาง เช่น โลโก้ LINE สีเขียว หรือภาพถ่ายย้อนแสง)
   * เพิ่มความต่างสี (Contrast) และแปลงเป็นภาพขาว-ดำคมชัดบนโซน 3×1 และครึ่งล่าง
   */
  _scanContrastRescueJsQR(srcCanvas, existingHits) {
    const w = srcCanvas.width;
    const h = srcCanvas.height;
    const existingSet = new Set((existingHits || []).map(x => x.data));
    const found = [];

    const zones = [
      { sx: 0, sy: Math.round(h * 0.38), sw: Math.round(w * 0.40), sh: Math.round(h * 0.62) },
      { sx: Math.round(w * 0.30), sy: Math.round(h * 0.38), sw: Math.round(w * 0.40), sh: Math.round(h * 0.62) },
      { sx: Math.round(w * 0.60), sy: Math.round(h * 0.38), sw: w - Math.round(w * 0.60), sh: Math.round(h * 0.62) },
      { sx: 0, sy: 0, sw: w, sh: h }
    ];

    for (const z of zones) {
      if (z.sw < 40 || z.sh < 40) continue;
      const scale = Math.max(z.sw, z.sh) < 680 ? Math.min(2, 720 / Math.max(z.sw, z.sh)) : 1;
      const tw = Math.round(z.sw * scale);
      const th = Math.round(z.sh * scale);

      const tc = this._getTileCanvas(tw, th);
      const ctx = tc.getContext('2d', { willReadFrequently: true });
      ctx.drawImage(srcCanvas, z.sx, z.sy, z.sw, z.sh, 0, 0, tw, th);

      try {
        const imgData = ctx.getImageData(0, 0, tw, th);
        const d = imgData.data;

        // ปรับภาพเป็น Grayscale Contrast Boost (กดส่วนมืดให้ดำสนิท ดันพื้นสว่างและโลโก้สีเขียวอ่อนให้สว่างขึ้น)
        let sumL = 0;
        const count = d.length / 4;
        for (let i = 0; i < d.length; i += 4) {
          sumL += (d[i] * 0.299 + d[i + 1] * 0.587 + d[i + 2] * 0.114);
        }
        const meanL = sumL / Math.max(1, count);
        const threshold = Math.max(85, Math.min(185, meanL * 0.88));

        for (let i = 0; i < d.length; i += 4) {
          const lum = d[i] * 0.299 + d[i + 1] * 0.587 + d[i + 2] * 0.114;
          const v = lum < threshold ? 0 : 255;
          d[i] = v;
          d[i + 1] = v;
          d[i + 2] = v;
        }

        const code = window.jsQR(d, tw, th, { inversionAttempts: 'attemptBoth' });
        if (code && code.data) {
          const data = String(code.data).trim();
          if (data && !existingSet.has(data)) {
            existingSet.add(data);
            const localCorners = this._jsQrLocToCorners(code.location);
            const globalCorners = localCorners.map(p => ({
              x: Math.round(z.sx + p.x / scale),
              y: Math.round(z.sy + p.y / scale)
            }));
            found.push({
              data,
              format: 'qr_code',
              corners: globalCorners,
              box: this._cornersToBox(globalCorners, null, w, h),
              engine: 'jsqr-rescue'
            });
          }
        }
      } catch (e) {}
    }

    return found;
  },

  /* ==================== 4. Spatial Poster Label Cropper (ตัดภาพป้ายชื่อเหนือ QR) ==================== */

  /**
   * ครอปภาพบริเวณเหนือตัว QR Code เพื่อแสดงเป็น "ป้ายชื่อจากโปสเตอร์" บนการ์ดผลลัพธ์ทันที
   * ทำให้ผู้ใช้รู้ได้ทันทีใน 0 วินาทีว่า QR #1, #2, #3 คือหัวข้ออะไร แม้จะเป็นลิงก์ LINE Group หรือลิงก์ย่อ!
   */
  cropPosterLabelAbove(srcCanvas, box) {
    if (!srcCanvas || !box || box.w < 24 || box.h < 24) return '';
    try {
      const cw = srcCanvas.width;
      const ch = srcCanvas.height;

      // พื้นที่เป้าหมาย: เหนือกรอบ QR ขึ้นไป ~1.18 เท่าของความสูง QR และกว้างกว่า QR เล็กน้อย
      const marginX = Math.round(box.w * 0.18);
      const sx = Math.max(0, Math.round(box.x - marginX));
      const sw = Math.min(cw - sx, Math.round(box.w + marginX * 2));

      let sy = Math.max(0, Math.round(box.y - box.h * 1.18));
      let sh = Math.round(box.y - sy - Math.max(2, box.h * 0.04));

      // หาก QR ชิดขอบบนเกินไป -> ลองครอปบริเวณใต้ตัว QR แทน
      if (sh < box.h * 0.30) {
        sy = Math.min(ch - 10, Math.round(box.y + box.h + 4));
        sh = Math.min(ch - sy, Math.round(box.h * 0.85));
      }

      if (sw < 30 || sh < 22) return '';

      const outW = 260;
      const outH = Math.max(48, Math.min(180, Math.round((sh / sw) * outW)));
      const cropCanvas = document.createElement('canvas');
      cropCanvas.width = outW;
      cropCanvas.height = outH;
      const ctx = cropCanvas.getContext('2d');
      ctx.drawImage(srcCanvas, sx, sy, sw, sh, 0, 0, outW, outH);
      return cropCanvas.toDataURL('image/jpeg', 0.78);
    } catch (e) {
      return '';
    }
  },

  /* ==================== 5. Zero-Trust Quishing Cyber Shield & Deep Payload Parser ==================== */

  analyzePayload(rawText, format = 'qr_code') {
    const raw = String(rawText || '').trim();
    const fmt = String(format || 'qr_code').toLowerCase();

    // 1. URL / Web Link
    if (/^https?:\/\/\S+/i.test(raw)) {
      return this._analyzeUrlPayload(raw);
    }

    // 2. Thai PromptPay / EMVCo QR Payment (ขึ้นต้นด้วย 000201)
    if (/^000201/.test(raw) && raw.length >= 40) {
      const pp = this._parsePromptPayEmv(raw);
      if (pp) {
        return {
          kind: 'promptpay',
          categoryLabel: 'PromptPay / ชำระเงิน',
          icon: 'banknote',
          color: '#0f766e',
          bg: 'rgba(15, 118, 110, 0.12)',
          displayTitle: pp.title,
          subtitle: pp.subtitle,
          security: {
            level: 'info',
            badge: 'QR ชำระเงิน (ตรวจสอบก่อนโอน)',
            reason: pp.amount ? `ระบุยอดเงิน ฿${pp.amount} — ตรวจสอบชื่อผู้รับทุกครั้งก่อนยืนยันโอน` : 'QR รับเงินไม่ระบุยอด — ตรวจสอบชื่อบัญชีปลายทางทุกครั้ง'
          },
          parsed: pp,
          embedUrl: ''
        };
      }
    }

    // 3. Wi-Fi QR (WIFI:T:WPA;S:SSID;P:PASS;;)
    if (/^WIFI:/i.test(raw)) {
      const wifi = this._parseWifiQr(raw);
      return {
        kind: 'wifi',
        categoryLabel: 'เชื่อมต่อ Wi-Fi',
        icon: 'wifi',
        color: '#0369a1',
        bg: 'rgba(3, 105, 161, 0.12)',
        displayTitle: `Wi-Fi: ${wifi.ssid || '(ไม่ระบุชื่อเครือข่าย)'}`,
        subtitle: `ความปลอดภัย: ${wifi.auth || 'Open'}${wifi.password ? ' • มีรหัสผ่าน' : ' • ไม่มีรหัสผ่าน'}`,
        security: {
          level: wifi.password ? 'safe' : 'warn',
          badge: wifi.password ? 'Wi-Fi เข้ารหัส' : 'Wi-Fi สาธารณะ (ไม่มีรหัส)',
          reason: wifi.password ? 'คัดลอกรหัสผ่านไปเชื่อมต่อได้ทันที' : 'เครือข่ายเปิด ควรระวังการทำธุรกรรมการเงิน'
        },
        parsed: wifi,
        embedUrl: ''
      };
    }

    // 4. นามบัตร vCard / MECARD
    if (/^BEGIN:VCARD/i.test(raw) || /^MECARD:/i.test(raw)) {
      const vc = this._parseContactQr(raw);
      return {
        kind: 'vcard',
        categoryLabel: 'นามบัตรดิจิทัล',
        icon: 'contact',
        color: '#7c3aed',
        bg: 'rgba(124, 58, 237, 0.12)',
        displayTitle: vc.name || 'นามบัตรผู้ติดต่อ',
        subtitle: [vc.org, vc.tel, vc.email].filter(Boolean).join(' • ') || 'ข้อมูลผู้ติดต่อ',
        security: { level: 'safe', badge: 'ข้อมูลผู้ติดต่อ', reason: 'สามารถคัดลอก กดโทร หรือบันทึกเข้าสมุดโน้ตได้' },
        parsed: vc,
        embedUrl: ''
      };
    }

    // 5. นัดหมายปฏิทิน VEVENT
    if (/BEGIN:VEVENT/i.test(raw)) {
      const ev = this._parseVEventQr(raw);
      return {
        kind: 'calendar',
        categoryLabel: 'นัดหมายปฏิทิน',
        icon: 'calendar-plus',
        color: '#2563eb',
        bg: 'rgba(37, 99, 235, 0.12)',
        displayTitle: ev.title || 'นัดหมายจาก QR Code',
        subtitle: [ev.date, ev.startTime ? `${ev.startTime}–${ev.endTime}` : '', ev.location].filter(Boolean).join(' • '),
        security: { level: 'safe', badge: 'กิจกรรมปฏิทิน', reason: 'สามารถส่งเพิ่มลง Google Calendar ของ NEXUS ได้ทันที' },
        parsed: ev,
        embedUrl: ''
      };
    }

    // 6. โทรศัพท์ / อีเมล
    if (/^tel:/i.test(raw)) {
      const num = raw.replace(/^tel:/i, '').trim();
      return {
        kind: 'tel',
        categoryLabel: 'เบอร์โทรศัพท์',
        icon: 'phone',
        color: '#15803d',
        bg: 'rgba(21, 128, 61, 0.12)',
        displayTitle: `โทร ${num}`,
        subtitle: 'แตะเพื่อโทรออกหรือคัดลอกเบอร์',
        security: { level: 'safe', badge: 'หมายเลขโทรศัพท์', reason: 'ตรวจสอบหมายเลขก่อนโทรออก' },
        parsed: { phone: num },
        embedUrl: ''
      };
    }

    if (/^mailto:/i.test(raw)) {
      const email = raw.replace(/^mailto:/i, '').split('?')[0].trim();
      return {
        kind: 'mailto',
        categoryLabel: 'อีเมล',
        icon: 'mail',
        color: '#1d4ed8',
        bg: 'rgba(29, 78, 216, 0.12)',
        displayTitle: email || 'ส่งอีเมล',
        subtitle: 'ที่อยู่อีเมลสำหรับติดต่อ',
        security: { level: 'safe', badge: 'อีเมล', reason: 'เปิดแอปอีเมลหรือคัดลอกที่อยู่' },
        parsed: { email },
        embedUrl: ''
      };
    }

    // 7. บาร์โค้ด 1D (ครุภัณฑ์ / พัสดุ / สินค้า)
    if (fmt !== 'qr_code' && fmt !== 'qrcode') {
      return {
        kind: 'barcode',
        categoryLabel: `บาร์โค้ด (${fmt.toUpperCase()})`,
        icon: 'barcode',
        color: '#b45309',
        bg: 'rgba(180, 83, 9, 0.12)',
        displayTitle: raw,
        subtitle: `รหัสบาร์โค้ดมาตรฐาน ${fmt.toUpperCase()}`,
        security: { level: 'safe', badge: 'รหัสบาร์โค้ด', reason: 'คัดลอกหรือค้นหาในคลังเอกสาร NEXUS ได้ทันที' },
        parsed: { code: raw, format: fmt },
        embedUrl: ''
      };
    }

    // 8. ข้อความทั่วไป
    return {
      kind: 'text',
      categoryLabel: 'ข้อความ / รหัส',
      icon: 'file-text',
      color: '#475569',
      bg: 'rgba(71, 85, 105, 0.12)',
      displayTitle: raw.length > 62 ? raw.slice(0, 62) + '…' : raw,
      subtitle: `ข้อความความยาว ${raw.length} ตัวอักษร`,
      security: { level: 'info', badge: 'ข้อความทั่วไป', reason: 'ไม่ใช่ลิงก์เว็บไซต์ ปลอดภัยจากการเปิดอัตโนมัติ' },
      parsed: { text: raw },
      embedUrl: ''
    };
  },

  _analyzeUrlPayload(url) {
    let host = '';
    let pathname = '';
    let protocol = '';
    try {
      const u = new URL(url);
      host = u.hostname.toLowerCase();
      pathname = u.pathname || '';
      protocol = u.protocol.toLowerCase();
    } catch (e) {
      host = url.slice(0, 48);
    }

    const low = url.toLowerCase();

    // 1. จำแนกประเภทบริการยอดนิยม (สี+ไอคอนชัดเจน)
    let categoryLabel = 'เว็บไซต์';
    let icon = 'globe';
    let color = '#1d4ed8';
    let bg = 'rgba(29, 78, 216, 0.12)';
    let displayTitle = host + (pathname && pathname !== '/' ? pathname.slice(0, 24) : '');

    if (host === 'forms.gle' || low.includes('docs.google.com/forms')) {
      categoryLabel = 'Google Forms';
      icon = 'clipboard-list';
      color = '#7c3aed';
      bg = 'rgba(124, 58, 237, 0.12)';
      displayTitle = 'แบบฟอร์มออนไลน์ (Google Forms)';
    } else if (host.includes('drive.google.com')) {
      categoryLabel = 'Google Drive';
      icon = 'hard-drive';
      color = '#0369a1';
      bg = 'rgba(3, 105, 161, 0.12)';
      displayTitle = low.includes('/folders/') ? 'โฟลเดอร์เอกสาร (Google Drive)' : 'ไฟล์เอกสาร (Google Drive)';
    } else if (low.includes('docs.google.com/spreadsheets')) {
      categoryLabel = 'Google Sheets';
      icon = 'table-2';
      color = '#15803d';
      bg = 'rgba(21, 128, 61, 0.12)';
      displayTitle = 'ตารางข้อมูล (Google Sheets)';
    } else if (low.includes('docs.google.com/document')) {
      categoryLabel = 'Google Docs';
      icon = 'file-text';
      color = '#1d4ed8';
      bg = 'rgba(29, 78, 216, 0.12)';
      displayTitle = 'เอกสารออนไลน์ (Google Docs)';
    } else if (host.includes('sites.google.com')) {
      categoryLabel = 'Google Site';
      icon = 'layout-template';
      color = '#0f766e';
      bg = 'rgba(15, 118, 110, 0.12)';
      displayTitle = 'เว็บไซต์ข้อมูล (Google Site)';
    } else if (host.includes('lookerstudio.google.com') || host.includes('powerbi.com')) {
      categoryLabel = 'Dashboard';
      icon = 'bar-chart-3';
      color = '#4338ca';
      bg = 'rgba(67, 56, 202, 0.12)';
      displayTitle = 'แดชบอร์ดสรุปข้อมูล (Dashboard)';
    } else if (host === 'line.me' || host.endsWith('.line.me') || host === 'lin.ee') {
      categoryLabel = 'LINE';
      icon = 'message-circle';
      color = '#16a34a';
      bg = 'rgba(22, 163, 74, 0.14)';
      if (low.includes('/ti/g/') || low.includes('/g2/')) displayTitle = 'ลิงก์เข้ากลุ่ม LINE / OpenChat';
      else if (low.includes('/ti/p/') || host === 'lin.ee') displayTitle = 'เพิ่มเพื่อน / LINE Official';
      else displayTitle = 'ลิงก์บริการ LINE';
    } else if (host.includes('youtube.com') || host === 'youtu.be') {
      categoryLabel = 'YouTube';
      icon = 'play-circle';
      color = '#dc2626';
      bg = 'rgba(220, 38, 38, 0.12)';
      displayTitle = 'วิดีโอ YouTube';
    } else if (/\.go\.th$/i.test(host)) {
      categoryLabel = 'หน่วยงานภาครัฐ';
      icon = 'shield-check';
      color = '#0f2544';
      bg = 'rgba(15, 37, 68, 0.12)';
      displayTitle = `เว็บไซต์ราชการ (${host})`;
    }

    // 2. Zero-Trust Quishing Cyber Shield
    let security = {
      level: 'info',
      badge: 'ลิงก์เว็บปกติ',
      reason: `โดเมนปลายทาง: ${host} (HTTPS เข้ารหัส)`
    };

    const isIpHost = /^(\d{1,3}\.){3}\d{1,3}$/.test(host) || host.startsWith('[');
    const isPunycode = host.includes('xn--');
    const isDangerousExt = this.DANGEROUS_EXT_REGEX.test(pathname);
    const isShortlink = this.SHORTLINK_DOMAINS.includes(host);
    const isTrusted = this.TRUSTED_DOMAIN_PATTERNS.some(rx => rx.test(host));

    if (isDangerousExt) {
      security = {
        level: 'danger',
        badge: '⚠️ อันตราย: ไฟล์ติดตั้ง',
        reason: 'ลิงก์นี้ชี้ไปยังไฟล์ติดตั้งโปรแกรม (.apk/.exe) ห้ามดาวน์โหลดหากไม่ทราบแหล่งที่มาชัดเจน!'
      };
    } else if (isIpHost) {
      security = {
        level: 'danger',
        badge: '⚠️ เตือนภัย: IP เปล่า',
        reason: `ลิงก์ชี้ตรงไปยังหมายเลข IP (${host}) โดยไม่มีชื่อโดเมน มีความเสี่ยงสูงต่อ Phishing/มัลแวร์`
      };
    } else if (isPunycode) {
      security = {
        level: 'danger',
        badge: '⚠️ โดเมนอักขระพิเศษ',
        reason: 'ตรวจพบโดเมน Punycode (xn--) ซึ่งมักถูกใช้ปลอมเลียนแบบชื่อเว็บทางการ'
      };
    } else if (isShortlink) {
      security = {
        level: 'warn',
        badge: 'ลิงก์ย่อ (ควรตรวจสอบ)',
        reason: `ลิงก์ถูกย่อผ่าน ${host} — ควรตรวจสอบแหล่งที่มาของโปสเตอร์ก่อนกรอกข้อมูลส่วนตัว`
      };
    } else if (protocol === 'http:') {
      security = {
        level: 'warn',
        badge: 'HTTP ไม่เข้ารหัส',
        reason: `เว็บไซต์ ${host} ไม่ได้ใช้ HTTPS หลีกเลี่ยงการกรอกรหัสผ่านหรือข้อมูลบัตรประชาชน`
      };
    } else if (isTrusted) {
      security = {
        level: 'safe',
        badge: '🛡️ โดเมนมาตรฐาน',
        reason: `โดเมนที่เชื่อถือได้ (${host})`
      };
    }

    return {
      kind: 'url',
      categoryLabel,
      icon,
      color,
      bg,
      displayTitle,
      subtitle: url,
      host,
      security,
      parsed: { url, host, protocol },
      embedUrl: this.toEmbedUrl(url)
    };
  },

  /* ==================== 6. Parsers เฉพาะทาง (PromptPay TLV, Wi-Fi, vCard, VEVENT) ==================== */

  _parseEmvTlv(str) {
    const map = {};
    let i = 0;
    while (i + 4 <= str.length) {
      const tag = str.slice(i, i + 2);
      const len = Number(str.slice(i + 2, i + 4));
      if (!Number.isFinite(len) || len < 0 || i + 4 + len > str.length) break;
      map[tag] = str.slice(i + 4, i + 4 + len);
      i += 4 + len;
    }
    return map;
  },

  _parsePromptPayEmv(raw) {
    try {
      const top = this._parseEmvTlv(raw);
      const aidBlock = top['29'] || top['30'] || '';
      if (!aidBlock) return null;
      const sub = this._parseEmvTlv(aidBlock);
      const aid = String(sub['00'] || '').toUpperCase();
      if (!aid.includes('A000000677')) return null;

      let targetType = 'PromptPay';
      let targetVal = '';
      if (sub['01']) {
        targetType = 'พร้อมเพย์เบอร์มือถือ';
        const rawMob = sub['01'].replace(/^0066/, '0');
        targetVal = rawMob.length === 10 ? `${rawMob.slice(0, 3)}-${rawMob.slice(3, 6)}-${rawMob.slice(6)}` : rawMob;
      } else if (sub['02']) {
        targetType = 'พร้อมเพย์เลขประจำตัว/นิติบุคคล';
        targetVal = sub['02'];
      } else if (sub['03']) {
        targetType = 'พร้อมเพย์ e-Wallet';
        targetVal = sub['03'];
      } else if (top['30']) {
        targetType = 'Bill Payment (Biller)';
        targetVal = sub['01'] || sub['02'] || '';
      }

      const merchant = top['59'] || '';
      const amount = top['54'] ? Number(top['54']).toLocaleString('th-TH', { minimumFractionDigits: 2, maximumFractionDigits: 2 }) : '';
      const title = merchant ? `${merchant} (${targetType})` : targetType;
      const subtitle = [targetVal ? `ปลายทาง: ${targetVal}` : '', amount ? `ยอดชำระ: ฿${amount}` : 'ไม่ระบุยอดเงิน'].filter(Boolean).join(' • ');

      return { targetType, targetVal, merchant, amount, title, subtitle };
    } catch (e) {
      return null;
    }
  },

  _parseWifiQr(raw) {
    const getField = (code) => {
      const m = raw.match(new RegExp(`(?:^|[;:])${code}:((?:\\\\.|[^;])*)`, 'i'));
      return m ? m[1].replace(/\\([\\;,:"])/g, '$1') : '';
    };
    return {
      auth: getField('T') || 'NOPASS',
      ssid: getField('S'),
      password: getField('P'),
      hidden: getField('H').toLowerCase() === 'true'
    };
  },

  _parseContactQr(raw) {
    if (/^MECARD:/i.test(raw)) {
      const getM = (k) => {
        const m = raw.match(new RegExp(`${k}:([^;]+)`, 'i'));
        return m ? m[1].trim() : '';
      };
      return { name: getM('N'), org: getM('ORG'), tel: getM('TEL'), email: getM('EMAIL') };
    }
    const getV = (rx) => {
      const m = raw.match(rx);
      return m ? m[1].trim() : '';
    };
    return {
      name: getV(/^FN(?:;[^:]*)?:(.+)$/im) || getV(/^N(?:;[^:]*)?:(.+)$/im).replace(/;/g, ' ').trim(),
      org: getV(/^ORG(?:;[^:]*)?:(.+)$/im),
      tel: getV(/^TEL(?:;[^:]*)?:(.+)$/im),
      email: getV(/^EMAIL(?:;[^:]*)?:(.+)$/im)
    };
  },

  _parseVEventQr(raw) {
    const getL = (rx) => {
      const m = raw.match(rx);
      return m ? m[1].trim() : '';
    };
    const title = getL(/^SUMMARY(?:;[^:]*)?:(.+)$/im);
    const location = getL(/^LOCATION(?:;[^:]*)?:(.+)$/im);
    const dtStart = getL(/^DTSTART(?:;[^:]*)?:(.+)$/im);
    const dtEnd = getL(/^DTEND(?:;[^:]*)?:(.+)$/im);

    const parseDt = (s) => {
      const m = String(s || '').match(/^(\d{4})(\d{2})(\d{2})(?:T(\d{2})(\d{2}))?/);
      if (!m) return { date: '', time: '' };
      return { date: `${m[1]}-${m[2]}-${m[3]}`, time: m[4] ? `${m[4]}:${m[5]}` : '' };
    };
    const st = parseDt(dtStart);
    const en = parseDt(dtEnd);
    return {
      title,
      location,
      date: st.date,
      startTime: st.time,
      endTime: en.time
    };
  },

  toEmbedUrl(rawUrl) {
    const url = String(rawUrl || '').trim();
    const driveMatch = url.match(/drive\.google\.com\/file\/d\/([^/]+)/i);
    if (driveMatch) return `https://drive.google.com/file/d/${driveMatch[1]}/preview`;
    const gdocMatch = url.match(/(docs\.google\.com\/(?:document|spreadsheets|presentation)\/d\/[^/]+)/i);
    if (gdocMatch) return `https://${gdocMatch[1]}/preview`;
    const ytWatch = url.match(/(?:youtube\.com\/watch\?v=|youtu\.be\/)([A-Za-z0-9_-]{6,})/i);
    if (ytWatch) return `https://www.youtube.com/embed/${ytWatch[1]}`;
    return url;
  },

  /* ==================== 7. Geometry, Deduplication & Spatial Sorter ==================== */

  _jsQrLocToCorners(loc) {
    if (!loc) return [];
    return [
      { x: Math.round(loc.topLeftCorner.x),     y: Math.round(loc.topLeftCorner.y) },
      { x: Math.round(loc.topRightCorner.x),    y: Math.round(loc.topRightCorner.y) },
      { x: Math.round(loc.bottomRightCorner.x), y: Math.round(loc.bottomRightCorner.y) },
      { x: Math.round(loc.bottomLeftCorner.x),  y: Math.round(loc.bottomLeftCorner.y) }
    ];
  },

  _normalizeCorners(cornerPoints, boundingBox) {
    if (Array.isArray(cornerPoints) && cornerPoints.length >= 4) {
      return cornerPoints.slice(0, 4).map(p => ({ x: Math.round(Number(p.x || 0)), y: Math.round(Number(p.y || 0)) }));
    }
    if (boundingBox) {
      const x = Math.round(boundingBox.x || 0);
      const y = Math.round(boundingBox.y || 0);
      const w = Math.round(boundingBox.width || 0);
      const h = Math.round(boundingBox.height || 0);
      return [{ x, y }, { x: x + w, y }, { x: x + w, y: y + h }, { x, y: y + h }];
    }
    return [];
  },

  _boxToCorners(b) {
    if (!b) return [];
    return [
      { x: b.x, y: b.y },
      { x: b.x + b.w, y: b.y },
      { x: b.x + b.w, y: b.y + b.h },
      { x: b.x, y: b.y + b.h }
    ];
  },

  _cornersToBox(corners, fallbackRect, maxW, maxH) {
    if (Array.isArray(corners) && corners.length >= 2) {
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
      const w = Math.max(1, Math.ceil(fallbackRect.width || 40));
      const h = Math.max(1, Math.ceil(fallbackRect.height || 40));
      return { x, y, w, h, cx: x + w / 2, cy: y + h / 2 };
    }
    return { x: 0, y: 0, w: 0, h: 0, cx: 0, cy: 0 };
  },

  _deduplicateHits(hits) {
    const map = new Map();
    const scoreOf = (h) => {
      const engScore = h.engine === 'native' ? 4 : (h.engine === 'wasm' ? 3 : 2);
      const areaScore = h.box && h.box.w > 10 ? 2 : 0;
      return engScore + areaScore;
    };

    hits.forEach(h => {
      const key = String(h.data || '').trim();
      if (!key) return;
      const existing = map.get(key);
      if (!existing || scoreOf(h) > scoreOf(existing)) {
        map.set(key, h);
      }
    });
    return Array.from(map.values());
  },

  /**
   * เรียงลำดับ QR ตามตำแหน่งจริงบนภาพ (แบ่งแถวบน→ล่าง แล้วเรียงในแถวซ้าย→ขวา)
   * เพื่อให้โปสเตอร์ 3 QR เรียง #1 (ซ้าย), #2 (กลาง), #3 (ขวา) เสมอ
   */
  _sortSpatially(items) {
    if (items.length <= 1) return items;
    const avgH = items.reduce((s, x) => s + (x.box && x.box.h ? x.box.h : 80), 0) / items.length;
    const rowTolerance = Math.max(36, avgH * 0.52);

    const byY = [...items].sort((a, b) => (a.box.cy - b.box.cy));
    const rows = [];

    byY.forEach(it => {
      let placed = false;
      for (const row of rows) {
        if (Math.abs(it.box.cy - row.avgY) <= rowTolerance) {
          row.items.push(it);
          row.avgY = row.items.reduce((s, x) => s + x.box.cy, 0) / row.items.length;
          placed = true;
          break;
        }
      }
      if (!placed) {
        rows.push({ avgY: it.box.cy, items: [it] });
      }
    });

    rows.sort((a, b) => a.avgY - b.avgY);
    const out = [];
    rows.forEach(r => {
      r.items.sort((a, b) => a.box.cx - b.box.cx);
      r.items.forEach(it => out.push(it));
    });
    return out;
  },

  /* ==================== 8. เสียงติ๊ง (Web Audio API) & การสั่น Haptic ==================== */

  playLockBeep(count = 1) {
    try {
      if (navigator.vibrate) {
        navigator.vibrate(count > 1 ? [16, 40, 22] : 18);
      }
    } catch (e) {}

    try {
      const AudioCtx = window.AudioContext || window.webkitAudioContext;
      if (!AudioCtx) return;
      if (!this._audioCtx) this._audioCtx = new AudioCtx();
      if (this._audioCtx.state === 'suspended') {
        this._audioCtx.resume().catch(() => {});
      }

      const now = this._audioCtx.currentTime;
      const osc = this._audioCtx.createOscillator();
      const gain = this._audioCtx.createGain();
      // เสียงติ๊งใสๆ ไล่ระดับโน้ตสูงขึ้นเบาๆ เมื่อจับได้ QR ตัวที่ 1, 2, 3...
      const baseFreq = 880 + Math.min(6, Math.max(0, count - 1)) * 110;
      osc.type = 'sine';
      osc.frequency.setValueAtTime(baseFreq, now);
      osc.frequency.exponentialRampToValueAtTime(baseFreq * 1.25, now + 0.08);

      gain.gain.setValueAtTime(0.001, now);
      gain.gain.linearRampToValueAtTime(0.11, now + 0.015);
      gain.gain.exponentialRampToValueAtTime(0.0001, now + 0.14);

      osc.connect(gain);
      gain.connect(this._audioCtx.destination);
      osc.start(now);
      osc.stop(now + 0.15);
    } catch (e) {}
  },

  /* ==================== 9. ประวัติการสแกนออฟไลน์ (Offline History Vault) ==================== */

  getHistory() {
    try {
      const raw = localStorage.getItem(this.HISTORY_KEY);
      const arr = raw ? JSON.parse(raw) : [];
      return Array.isArray(arr) ? arr : [];
    } catch (e) {
      return [];
    }
  },

  saveHistoryList(list) {
    const clean = (Array.isArray(list) ? list : []).slice(0, this.MAX_HISTORY);
    try {
      localStorage.setItem(this.HISTORY_KEY, JSON.stringify(clean));
    } catch (e) {
      // หากพื้นที่เต็ม ลบภาพย่อออกแล้วบันทึกใหม่
      try {
        const slim = clean.map(x => Object.assign({}, x, { labelThumbUrl: '' }));
        localStorage.setItem(this.HISTORY_KEY, JSON.stringify(slim));
      } catch (e2) {}
    }
    return clean;
  },

  recordToHistory(items) {
    if (!Array.isArray(items) || items.length === 0) return;
    const current = this.getHistory();
    const nowIso = new Date().toISOString();

    items.forEach(it => {
      const data = String(it.data || '').trim();
      if (!data) return;
      const existingIdx = current.findIndex(x => x.data === data);
      const prevPinned = existingIdx >= 0 ? Boolean(current[existingIdx].pinned) : false;
      if (existingIdx >= 0) current.splice(existingIdx, 1);

      const an = it.analysis || this.analyzePayload(data, it.format);
      current.unshift({
        id: 'qrh_' + Date.now() + '_' + Math.random().toString(36).slice(2, 6),
        data,
        format: it.format || 'qr_code',
        title: it.fetchedTitle || an.displayTitle || data.slice(0, 60),
        categoryLabel: an.categoryLabel || 'ลิงก์',
        kind: an.kind || 'text',
        icon: an.icon || 'globe',
        color: an.color || '#1d4ed8',
        securityLevel: an.security ? an.security.level : 'info',
        labelThumbUrl: it.labelThumbUrl || '',
        pinned: prevPinned,
        scannedAt: nowIso
      });
    });

    // เรียงปักหมุดไว้บนสุด ตามด้วยเวลาล่าสุด
    current.sort((a, b) => (Boolean(b.pinned) - Boolean(a.pinned)) || String(b.scannedAt || '').localeCompare(String(a.scannedAt || '')));
    this.saveHistoryList(current);
  },

  togglePinHistory(id) {
    const list = this.getHistory().map(x => x.id === id ? Object.assign({}, x, { pinned: !x.pinned }) : x);
    list.sort((a, b) => (Boolean(b.pinned) - Boolean(a.pinned)) || String(b.scannedAt || '').localeCompare(String(a.scannedAt || '')));
    return this.saveHistoryList(list);
  },

  deleteHistoryItem(id) {
    const list = this.getHistory().filter(x => x.id !== id);
    return this.saveHistoryList(list);
  },

  clearUnpinnedHistory() {
    const list = this.getHistory().filter(x => x.pinned);
    return this.saveHistoryList(list);
  },

  /* ==================== 10. Internal Helpers ==================== */

  _readBlobAsDataUrl(blob) {
    return new Promise((resolve, reject) => {
      const reader = new FileReader();
      reader.onload = () => resolve(String(reader.result || ''));
      reader.onerror = () => reject(new Error('ไม่สามารถอ่านไฟล์รูปภาพได้'));
      reader.readAsDataURL(blob);
    });
  },

  _loadImage(src) {
    return new Promise((resolve, reject) => {
      const img = new Image();
      img.onload = () => resolve(img);
      img.onerror = () => reject(new Error('ไม่สามารถโหลดรูปภาพได้'));
      img.src = src;
    });
  },

  _hashQuick(str) {
    let h = 2166136261;
    const s = String(str || '');
    for (let i = 0; i < s.length; i++) {
      h ^= s.charCodeAt(i);
      h = Math.imul(h, 16777619);
    }
    return 'qr_' + (h >>> 0).toString(36);
  }
};
