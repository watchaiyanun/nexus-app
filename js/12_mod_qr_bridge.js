/**
 * js/12_mod_qr_bridge.js
 * เครื่องมือสะพานเชื่อม 2 ทาง: สแกน QR Code (กล้อง/รูป/Ctrl+V) <-> ลิงก์ URL <-> พรีวิวหน้าเว็บสด + สร้าง QR
 * เรียกใช้ได้จากทุกหน้าผ่านปุ่ม #btnOpenQrBridge บน Topbar หรือปุ่มที่มีแอตทริบิวต์ [data-open-qr-bridge]
 */
window.NEXUS = window.NEXUS || {};

NEXUS.MOD_QR_BRIDGE = {
  _stream: null,
  _rafId: 0,
  _scanning: false,
  _lastScanAt: 0,
  _selectedDeviceId: '',
  _currentText: '',
  _previewDevice: 'desktop', // 'desktop' | 'mobile'
  _history: [],
  _debounceTimer: null,
  _observerBound: false,
  _globalBound: false,

  /* ==================== 1. ผูกปุ่มเปิดอัตโนมัติทั่วทั้งแอป ==================== */

  initGlobalHooks() {
    if (this._globalBound) return;
    this._globalBound = true;

    // รองรับทั้งปุ่มบน Topbar (#btnOpenQrBridge) และปุ่มในหน้าเครื่องมือด่วน ([data-open-qr-bridge])
    document.addEventListener('click', (e) => {
      const trigger = e.target.closest('#btnOpenQrBridge, [data-open-qr-bridge]');
      if (!trigger) return;
      e.preventDefault();
      const presetUrl = trigger.getAttribute('data-qr-url') || '';
      const autoCamera = trigger.getAttribute('data-qr-autocam') === '1';
      this.open({ url: presetUrl, autoCamera });
    });

    // รองรับการกด Ctrl+V วางภาพแคป QR Code ขณะเปิดหน้าต่าง QR Bridge อยู่
    document.addEventListener('paste', (e) => {
      if (!this._isOpen()) return;
      const items = (e.clipboardData && e.clipboardData.items) ? Array.from(e.clipboardData.items) : [];
      const imgItem = items.find(it => it.type && it.type.startsWith('image/'));
      if (!imgItem) return;
      const file = imgItem.getAsFile();
      if (file) {
        e.preventDefault();
        this.decodeImageFile(file);
      }
    });
  },

  _ensureModalCloseObserver() {
    if (this._observerBound) return;
    const backdrop = document.getElementById('globalModalBackdrop');
    if (!backdrop || typeof MutationObserver === 'undefined') return;
    this._observerBound = true;

    const obs = new MutationObserver(() => {
      if (backdrop.classList.contains('hidden')) {
        this.stopCamera();
      }
    });
    obs.observe(backdrop, { attributes: true, attributeFilter: ['class'] });
  },

  _isOpen() {
    const backdrop = document.getElementById('globalModalBackdrop');
    return Boolean(backdrop && !backdrop.classList.contains('hidden') && document.getElementById('qrbRoot'));
  },

  /* ==================== 2. เปิดหน้าต่าง QR <-> Web Bridge ==================== */

  open(options = {}) {
    const opts = typeof options === 'string' ? { url: options } : (options || {});
    const esc = NEXUS.UI.escapeHtml;
    const initialVal = String(opts.url || this._currentText || '').trim();
    this._currentText = initialVal;

    const portals = Array.isArray(NEXUS.STATE && NEXUS.STATE.portalItems) ? NEXUS.STATE.portalItems : [];

    const bodyHtml = `
      <div id="qrbRoot" class="qrb-layout">
        <!-- ==================== ฝั่งซ้าย: สแกน QR + ช่องลิงก์ + รูป QR Code ==================== -->
        <div class="qrb-left">
          <!-- แถบปุ่มสแกน QR -->
          <div class="qrb-scan-bar">
            <button type="button" id="qrbBtnCamToggle" class="btn btn-primary btn-sm">
              <i data-lucide="camera"></i> เปิดกล้องสแกน QR
            </button>
            <button type="button" id="qrbBtnUploadImg" class="btn btn-outline btn-sm">
              <i data-lucide="image-up"></i> อัปโหลดรูป QR
            </button>
            <input type="file" id="qrbFileInput" accept="image/*" class="hidden" />
            <span class="text-xs text-muted" style="margin-left:auto;">รองรับวางภาพ <code>Ctrl+V</code></span>
          </div>

          <!-- กล่องกล้องสแกน (ซ่อนเมื่อยังไม่เปิดกล้อง) -->
          <div id="qrbCamWrap" class="qrb-cam-wrap hidden">
            <div class="qrb-cam-toolbar">
              <select id="qrbCamSelect" class="form-control" style="min-height:34px;font-size:0.82rem;padding:4px 8px;">
                <option value="">กำลังค้นหากล้อง...</option>
              </select>
              <button type="button" id="qrbBtnCamStop" class="btn btn-danger btn-sm">
                <i data-lucide="video-off"></i> ปิดกล้อง
              </button>
            </div>
            <div class="qrb-video-box">
              <video id="qrbVideo" playsinline muted autoplay></video>
              <div class="qrb-scan-frame" aria-hidden="true"><span></span></div>
            </div>
            <div id="qrbCamStatus" class="text-xs text-muted" style="text-align:center;margin-top:6px;">
              นำ QR Code มาวางให้อยู่ในกรอบเพื่อสแกนอัตโนมัติ
            </div>
            <canvas id="qrbScanCanvas" class="hidden"></canvas>
          </div>

          <!-- ช่องลิงก์เว็บ (พิมพ์หรือวางลิงก์เพื่อสร้าง QR + พรีวิวทันที) -->
          <div class="form-group">
            <div style="display:flex;align-items:center;justify-content:space-between;gap:8px;flex-wrap:wrap;">
              <label for="qrbUrlInput">ลิงก์เว็บไซต์หรือข้อความ (พิมพ์/วาง หรือสแกนจาก QR)</label>
              ${portals.length > 0 ? `
                <select id="qrbPortalPick" class="form-control" style="width:auto;max-width:210px;min-height:30px;padding:3px 8px;font-size:0.78rem;">
                  <option value="">⚡ เลือกจากศูนย์รวมระบบ...</option>
                  ${portals.map(p => `<option value="${esc(p.url)}">${esc(p.title)}</option>`).join('')}
                </select>
              ` : ''}
            </div>
            <div class="input-group-inline">
              <input
                type="text"
                id="qrbUrlInput"
                class="form-control"
                value="${esc(initialVal)}"
                placeholder="วางลิงก์ https://... หรือกดเปิดกล้องสแกน QR ด้านบน"
                autocomplete="off"
              />
              <button type="button" id="qrbBtnClear" class="btn-icon-sm" title="ล้างช่องข้อความ">
                <i data-lucide="eraser"></i>
              </button>
            </div>
          </div>

          <!-- กล่องแสดง QR Code แบบ Real-time -->
          <div class="qrb-qr-panel">
            <div id="qrbQrCanvasBox" class="qrb-qr-box">
              <div class="text-xs text-muted" style="text-align:center;padding:12px;">
                วางลิงก์หรือสแกน QR<br/>เพื่อสร้างรหัส QR ที่นี่
              </div>
            </div>

            <div class="qrb-qr-actions">
              <button type="button" id="qrbBtnCopy" class="btn btn-outline btn-sm" disabled>
                <i data-lucide="copy"></i> คัดลอกลิงก์
              </button>
              <button type="button" id="qrbBtnDownloadQr" class="btn btn-outline btn-sm" disabled>
                <i data-lucide="download"></i> โหลด QR (PNG)
              </button>
              <button type="button" id="qrbBtnSavePortal" class="btn btn-gold btn-sm" disabled>
                <i data-lucide="bookmark-plus"></i> บันทึกลงศูนย์รวมระบบ
              </button>
            </div>
          </div>

          <!-- ประวัติลิงก์ล่าสุดในรอบการใช้งาน -->
          <div id="qrbHistoryWrap" class="qrb-history-wrap ${this._history.length ? '' : 'hidden'}"></div>
        </div>

        <!-- ==================== ฝั่งขวา: แสดงหน้าเว็บจริง (Live Web Preview) ==================== -->
        <div class="qrb-right">
          <div class="qrb-preview-bar">
            <div style="display:flex;align-items:center;gap:8px;min-width:0;flex:1;">
              <i data-lucide="globe" style="color:var(--navy-800);"></i>
              <span id="qrbPreviewHost" class="text-sm" style="font-weight:600;white-space:nowrap;overflow:hidden;text-overflow:ellipsis;">
                พรีวิวหน้าเว็บไซต์
              </span>
            </div>

            <div style="display:flex;align-items:center;gap:6px;flex-shrink:0;">
              <div class="tabs-bar">
                <button type="button" class="tab-btn ${this._previewDevice === 'desktop' ? 'active' : ''}" data-qrb-device="desktop" title="ขนาดจอคอม">
                  <i data-lucide="monitor"></i>
                </button>
                <button type="button" class="tab-btn ${this._previewDevice === 'mobile' ? 'active' : ''}" data-qrb-device="mobile" title="ขนาดจอมือถือ">
                  <i data-lucide="smartphone"></i>
                </button>
              </div>
              <button type="button" id="qrbBtnReloadFrame" class="btn-icon-sm" title="โหลดหน้าเว็บใหม่" disabled>
                <i data-lucide="refresh-cw"></i>
              </button>
              <a id="qrbBtnOpenTab" href="#" target="_blank" rel="noopener" class="btn btn-primary btn-sm hidden">
                <i data-lucide="external-link"></i> เปิดแท็บใหม่
              </a>
            </div>
          </div>

          <div id="qrbPreviewStage" class="qrb-preview-stage">
            <div class="qrb-preview-empty">
              <i data-lucide="scan-line" style="width:42px;height:42px;color:var(--text-muted);opacity:0.6;"></i>
              <div style="font-family:var(--font-heading);font-weight:600;margin-top:8px;">พร้อมแสดงหน้าเว็บและ QR Code คู่กัน</div>
              <p class="text-xs text-muted" style="max-width:320px;margin-top:4px;">
                สแกน QR Code เพื่อเปิดดูลิงก์และหน้าเว็บ หรือวางลิงก์เว็บเพื่อดูพรีวิวพร้อมรับ QR Code แชร์ต่อได้ทันที
              </p>
            </div>
          </div>
        </div>
      </div>
    `;

    NEXUS.UI.openModal('QR ↔ Web Bridge (สแกน • แปลงลิงก์ • พรีวิวหน้าเว็บ)', bodyHtml, '', { large: true });

    const dialog = document.getElementById('globalModalDialog');
    if (dialog) dialog.classList.add('modal-xl');

    this._ensureModalCloseObserver();
    this._bindModalEvents();
    this._renderHistoryChips();

    if (initialVal) {
      this._applyValue(initialVal, { addHistory: false });
    }
    if (opts.autoCamera) {
      setTimeout(() => this.startCamera(), 120);
    }
  },

  /* ==================== 3. ผูกอีเวนต์ภายในหน้าต่าง ==================== */

  _bindModalEvents() {
    const inputEl = document.getElementById('qrbUrlInput');
    const btnCamToggle = document.getElementById('qrbBtnCamToggle');
    const btnCamStop = document.getElementById('qrbBtnCamStop');
    const camSelect = document.getElementById('qrbCamSelect');
    const btnUpload = document.getElementById('qrbBtnUploadImg');
    const fileInput = document.getElementById('qrbFileInput');
    const portalPick = document.getElementById('qrbPortalPick');
    const btnClear = document.getElementById('qrbBtnClear');
    const btnCopy = document.getElementById('qrbBtnCopy');
    const btnDl = document.getElementById('qrbBtnDownloadQr');
    const btnSavePortal = document.getElementById('qrbBtnSavePortal');
    const btnReload = document.getElementById('qrbBtnReloadFrame');

    if (inputEl) {
      inputEl.addEventListener('input', () => {
        clearTimeout(this._debounceTimer);
        this._debounceTimer = setTimeout(() => {
          this._applyValue(inputEl.value.trim(), { addHistory: false });
        }, 320);
      });

      inputEl.addEventListener('keydown', (e) => {
        if (e.key === 'Enter') {
          e.preventDefault();
          clearTimeout(this._debounceTimer);
          this._applyValue(inputEl.value.trim(), { addHistory: true, forceNormalize: true });
        }
      });
    }

    if (btnCamToggle) {
      btnCamToggle.addEventListener('click', () => {
        if (this._scanning) this.stopCamera();
        else this.startCamera();
      });
    }

    if (btnCamStop) {
      btnCamStop.addEventListener('click', () => this.stopCamera());
    }

    if (camSelect) {
      camSelect.addEventListener('change', () => {
        this._selectedDeviceId = camSelect.value || '';
        if (this._scanning) this.startCamera(this._selectedDeviceId);
      });
    }

    if (btnUpload && fileInput) {
      btnUpload.addEventListener('click', () => fileInput.click());
      fileInput.addEventListener('change', (e) => {
        const f = e.target.files && e.target.files[0];
        if (f) this.decodeImageFile(f);
        fileInput.value = '';
      });
    }

    if (portalPick) {
      portalPick.addEventListener('change', () => {
        const url = portalPick.value;
        if (!url) return;
        if (inputEl) inputEl.value = url;
        this._applyValue(url, { addHistory: true });
        portalPick.value = '';
      });
    }

    if (btnClear) {
      btnClear.addEventListener('click', () => {
        if (inputEl) {
          inputEl.value = '';
          inputEl.focus();
        }
        this._applyValue('', { addHistory: false });
      });
    }

    if (btnCopy) {
      btnCopy.addEventListener('click', () => {
        if (this._currentText) NEXUS.UI.copyText(this._currentText, 'คัดลอกลิงก์/ข้อความเรียบร้อย');
      });
    }

    if (btnDl) {
      btnDl.addEventListener('click', () => this._downloadQrPng());
    }

    if (btnSavePortal) {
      btnSavePortal.addEventListener('click', () => this._sendToWebPortal());
    }

    if (btnReload) {
      btnReload.addEventListener('click', () => {
        const ifr = document.getElementById('qrbLiveIframe');
        if (ifr) ifr.src = ifr.src;
      });
    }

    document.querySelectorAll('#qrbRoot [data-qrb-device]').forEach(btn => {
      btn.addEventListener('click', () => {
        this._previewDevice = btn.getAttribute('data-qrb-device') || 'desktop';
        document.querySelectorAll('#qrbRoot [data-qrb-device]').forEach(b => {
          b.classList.toggle('active', b.getAttribute('data-qrb-device') === this._previewDevice);
        });
        const wrap = document.getElementById('qrbFrameOuter');
        if (wrap) wrap.classList.toggle('is-mobile', this._previewDevice === 'mobile');
      });
    });
  },

  /* ==================== 4. กล้องสแกน QR สด + อ่านจากไฟล์รูปภาพ ==================== */

  async startCamera(preferredDeviceId = '') {
    if (!navigator.mediaDevices || !navigator.mediaDevices.getUserMedia) {
      NEXUS.UI.toast('เบราว์เซอร์นี้ไม่รองรับการเปิดกล้อง (ใช้ปุ่มอัปโหลดรูปหรือ Ctrl+V แทนได้)', 'error');
      return;
    }

    this.stopCamera();

    const camWrap = document.getElementById('qrbCamWrap');
    const video = document.getElementById('qrbVideo');
    const statusEl = document.getElementById('qrbCamStatus');
    const btnToggle = document.getElementById('qrbBtnCamToggle');
    if (!camWrap || !video) return;

    camWrap.classList.remove('hidden');
    if (statusEl) statusEl.textContent = 'กำลังขอสิทธิ์เปิดกล้อง...';

    const videoConstraints = preferredDeviceId
      ? { deviceId: { exact: preferredDeviceId }, width: { ideal: 1280 }, height: { ideal: 720 } }
      : { facingMode: { ideal: 'environment' }, width: { ideal: 1280 }, height: { ideal: 720 } };

    try {
      this._stream = await navigator.mediaDevices.getUserMedia({ video: videoConstraints, audio: false });
      video.srcObject = this._stream;
      await video.play();
      this._scanning = true;

      if (btnToggle) {
        btnToggle.innerHTML = '<i data-lucide="video-off"></i> ปิดกล้องสแกน';
        if (window.lucide) window.lucide.createIcons({ nodes: [btnToggle] });
      }
      if (statusEl) statusEl.textContent = 'กำลังสแกน... นำ QR Code มาวางในกรอบสีทอง';

      await this._populateCameraList();
      this._scanLoop();
    } catch (err) {
      this.stopCamera();
      const msg = err && err.name === 'NotAllowedError'
        ? 'กรุณาอนุญาตสิทธิ์การใช้กล้องในเบราว์เซอร์ แล้วลองใหม่อีกครั้ง'
        : ('เปิดกล้องไม่สำเร็จ: ' + (err.message || err));
      NEXUS.UI.toast(msg, 'error');
    }
  },

  async _populateCameraList() {
    const sel = document.getElementById('qrbCamSelect');
    if (!sel || !navigator.mediaDevices || !navigator.mediaDevices.enumerateDevices) return;

    try {
      const devices = await navigator.mediaDevices.enumerateDevices();
      const cams = devices.filter(d => d.kind === 'videoinput');
      const activeTrack = this._stream && this._stream.getVideoTracks()[0];
      const activeId = activeTrack && activeTrack.getSettings ? (activeTrack.getSettings().deviceId || '') : this._selectedDeviceId;

      if (cams.length === 0) {
        sel.innerHTML = '<option value="">ไม่พบกล้องเพิ่มเติม</option>';
        return;
      }

      sel.innerHTML = cams.map((c, idx) => {
        const label = c.label || `กล้องตัวที่ ${idx + 1}`;
        const selected = c.deviceId === activeId ? ' selected' : '';
        return `<option value="${NEXUS.UI.escapeHtml(c.deviceId)}"${selected}>${NEXUS.UI.escapeHtml(label)}</option>`;
      }).join('');
    } catch (e) {
      // ข้ามหากเบราว์เซอร์จำกัดการอ่านชื่อกล้อง
    }
  },

  stopCamera() {
    this._scanning = false;
    if (this._rafId) {
      cancelAnimationFrame(this._rafId);
      this._rafId = 0;
    }
    if (this._stream) {
      this._stream.getTracks().forEach(t => {
        try { t.stop(); } catch (e) {}
      });
      this._stream = null;
    }

    const video = document.getElementById('qrbVideo');
    if (video) video.srcObject = null;

    const camWrap = document.getElementById('qrbCamWrap');
    if (camWrap) camWrap.classList.add('hidden');

    const btnToggle = document.getElementById('qrbBtnCamToggle');
    if (btnToggle) {
      btnToggle.innerHTML = '<i data-lucide="camera"></i> เปิดกล้องสแกน QR';
      if (window.lucide) window.lucide.createIcons({ nodes: [btnToggle] });
    }
  },

  _scanLoop() {
    if (!this._scanning) return;

    const now = performance.now();
    const video = document.getElementById('qrbVideo');
    const canvas = document.getElementById('qrbScanCanvas');

    if (video && canvas && video.readyState === video.HAVE_ENOUGH_DATA && (now - this._lastScanAt) > 150) {
      this._lastScanAt = now;
      const w = video.videoWidth || 640;
      const h = video.videoHeight || 480;
      canvas.width = w;
      canvas.height = h;
      const ctx = canvas.getContext('2d', { willReadFrequently: true });
      ctx.drawImage(video, 0, 0, w, h);

      const decoded = this._decodeCanvasWithJsQR(ctx, w, h);
      if (decoded) {
        this._handleDecodedResult(decoded, 'สแกน QR Code จากกล้องสำเร็จ');
        this.stopCamera();
        return;
      }
    }

    this._rafId = requestAnimationFrame(() => this._scanLoop());
  },

  decodeImageFile(file) {
    if (typeof window.jsQR !== 'function') {
      NEXUS.UI.toast('ยังไม่พบไลบรารี jsQR กรุณาตรวจสอบแท็ก <script> ใน index.html', 'error');
      return;
    }

    const reader = new FileReader();
    reader.onload = () => {
      const img = new Image();
      img.onload = () => {
        const canvas = document.createElement('canvas');
        const maxSide = 1400;
        let w = img.naturalWidth || img.width;
        let h = img.naturalHeight || img.height;
        if (Math.max(w, h) > maxSide) {
          const ratio = maxSide / Math.max(w, h);
          w = Math.round(w * ratio);
          h = Math.round(h * ratio);
        }
        canvas.width = w;
        canvas.height = h;
        const ctx = canvas.getContext('2d', { willReadFrequently: true });
        ctx.drawImage(img, 0, 0, w, h);

        const decoded = this._decodeCanvasWithJsQR(ctx, w, h);
        if (decoded) {
          this._handleDecodedResult(decoded, 'อ่าน QR Code จากรูปภาพสำเร็จ');
        } else {
          NEXUS.UI.toast('ไม่พบ QR Code ในรูปภาพนี้ ลองครอปภาพให้ชัดเจนขึ้นแล้วลองใหม่', 'warning');
        }
      };
      img.onerror = () => NEXUS.UI.toast('ไม่สามารถอ่านไฟล์รูปภาพนี้ได้', 'error');
      img.src = reader.result;
    };
    reader.readAsDataURL(file);
  },

  _decodeCanvasWithJsQR(ctx, width, height) {
    if (typeof window.jsQR !== 'function') return '';
    try {
      const imageData = ctx.getImageData(0, 0, width, height);
      const code = window.jsQR(imageData.data, width, height, { inversionAttempts: 'attemptBoth' });
      return code && code.data ? String(code.data).trim() : '';
    } catch (e) {
      return '';
    }
  },

  _handleDecodedResult(text, toastMsg) {
    const inputEl = document.getElementById('qrbUrlInput');
    if (inputEl) inputEl.value = text;
    this._applyValue(text, { addHistory: true });
    NEXUS.UI.toast(toastMsg, 'success');
  },

  /* ==================== 5. อัปเดตผลลัพธ์ 2 ทาง (สร้าง QR + พรีวิวหน้าเว็บ) ==================== */

  _applyValue(rawValue, opts = {}) {
    let val = String(rawValue || '').trim();
    if (opts.forceNormalize && val && !/^https?:\/\//i.test(val) && /^[a-z0-9.-]+\.[a-z]{2,}/i.test(val)) {
      val = 'https://' + val;
      const inputEl = document.getElementById('qrbUrlInput');
      if (inputEl) inputEl.value = val;
    }

    this._currentText = val;
    const isUrl = /^https?:\/\//i.test(val);

    const btnCopy = document.getElementById('qrbBtnCopy');
    const btnDl = document.getElementById('qrbBtnDownloadQr');
    const btnSave = document.getElementById('qrbBtnSavePortal');
    const btnReload = document.getElementById('qrbBtnReloadFrame');
    const btnOpenTab = document.getElementById('qrbBtnOpenTab');
    const hostEl = document.getElementById('qrbPreviewHost');

    if (btnCopy) btnCopy.disabled = !val;
    if (btnDl) btnDl.disabled = !val;
    if (btnSave) btnSave.disabled = !isUrl || (NEXUS.AUTH && NEXUS.AUTH.isImpersonating());
    if (btnReload) btnReload.disabled = !isUrl;

    if (btnOpenTab) {
      btnOpenTab.classList.toggle('hidden', !isUrl);
      if (isUrl) btnOpenTab.href = val;
    }

    if (hostEl) {
      hostEl.textContent = isUrl ? this._extractHost(val) : (val ? 'ข้อความที่สแกนได้ (ไม่ใช่ลิงก์เว็บ)' : 'พรีวิวหน้าเว็บไซต์');
    }

    this._renderQrBox(val);
    this._renderPreviewStage(val, isUrl);

    if (val && opts.addHistory) {
      this._pushHistory(val);
    }
  },

  _renderQrBox(text) {
    const box = document.getElementById('qrbQrCanvasBox');
    if (!box) return;

    if (!text) {
      box.innerHTML = `
        <div class="text-xs text-muted" style="text-align:center;padding:12px;">
          วางลิงก์หรือสแกน QR<br/>เพื่อสร้างรหัส QR ที่นี่
        </div>
      `;
      return;
    }

    if (typeof window.QRCode !== 'function') {
      box.innerHTML = `<div class="text-xs text-muted">ไม่พบไลบรารี QRCode</div>`;
      return;
    }

    box.innerHTML = '';
    try {
      new window.QRCode(box, {
        text: text,
        width: 176,
        height: 176,
        colorDark: '#0f2544',
        colorLight: '#ffffff',
        correctLevel: window.QRCode.CorrectLevel.M
      });
    } catch (err) {
      box.innerHTML = `<div class="text-xs text-muted">ข้อความยาวเกินกว่าจะสร้างเป็น QR Code</div>`;
    }
  },

  _renderPreviewStage(val, isUrl) {
    const stage = document.getElementById('qrbPreviewStage');
    if (!stage) return;
    const esc = NEXUS.UI.escapeHtml;

    if (!val) {
      stage.innerHTML = `
        <div class="qrb-preview-empty">
          <i data-lucide="scan-line" style="width:42px;height:42px;color:var(--text-muted);opacity:0.6;"></i>
          <div style="font-family:var(--font-heading);font-weight:600;margin-top:8px;">พร้อมแสดงหน้าเว็บและ QR Code คู่กัน</div>
          <p class="text-xs text-muted" style="max-width:320px;margin-top:4px;">
            สแกน QR Code เพื่อเปิดดูลิงก์และหน้าเว็บ หรือวางลิงก์เว็บเพื่อดูพรีวิวพร้อมรับ QR Code แชร์ต่อได้ทันที
          </p>
        </div>
      `;
      if (window.lucide) window.lucide.createIcons({ nodes: [stage] });
      return;
    }

    if (!isUrl) {
      stage.innerHTML = `
        <div class="qrb-text-result">
          <span class="badge badge-gold" style="align-self:flex-start;">ผลลัพธ์แบบข้อความ</span>
          <pre class="qrb-text-box">${esc(val)}</pre>
          <p class="text-xs text-muted">ข้อมูลนี้ไม่ได้ขึ้นต้นด้วย http:// หรือ https:// จึงแสดงเป็นข้อความพร้อมสร้าง QR Code ให้ด้านซ้ายแทน</p>
        </div>
      `;
      return;
    }

    const embedUrl = this._toEmbedUrl(val);
    stage.innerHTML = `
      <div id="qrbFrameOuter" class="qrb-frame-outer ${this._previewDevice === 'mobile' ? 'is-mobile' : ''}">
        <iframe
          id="qrbLiveIframe"
          src="${esc(embedUrl)}"
          title="Web Preview"
          allow="clipboard-write; camera; geolocation"
          allowfullscreen
        ></iframe>
      </div>
      <div class="qrb-preview-foot text-xs text-muted">
        หากเว็บปลายทางป้องกันการแสดงผลในกรอบ (เช่น เว็บล็อกอินภายนอก) ให้กดปุ่ม <strong>"เปิดแท็บใหม่"</strong> มุมขวาบน
      </div>
    `;
  },

  /* ==================== 6. ดาวน์โหลด QR, ส่งไป Web Portal และประวัติ ==================== */

  _downloadQrPng() {
    const box = document.getElementById('qrbQrCanvasBox');
    if (!box) return;
    const canvas = box.querySelector('canvas');
    const img = box.querySelector('img');
    const dataUrl = canvas ? canvas.toDataURL('image/png') : (img ? img.src : '');
    if (!dataUrl) return NEXUS.UI.toast('ยังไม่มีภาพ QR Code ให้ดาวน์โหลด', 'error');

    const safeName = this._extractHost(this._currentText).replace(/[^\wก-๙-]+/g, '_').slice(0, 40) || 'nexus_qr';
    const a = document.createElement('a');
    a.href = dataUrl;
    a.download = `QR_${safeName}.png`;
    a.click();
    NEXUS.UI.toast('ดาวน์โหลดภาพ QR Code เรียบร้อย', 'success');
  },

  _sendToWebPortal() {
    const url = this._currentText;
    if (!/^https?:\/\//i.test(url)) return;
    if (!NEXUS.MOD_PORTAL || typeof NEXUS.MOD_PORTAL.openFormModal !== 'function') {
      NEXUS.UI.toast('ยังไม่พบโมดูลศูนย์รวมระบบ (js/11_mod_portal.js)', 'error');
      return;
    }

    const hostTitle = this._extractHost(url).split('/')[0];
    this.stopCamera();
    NEXUS.UI.closeModal();

    if (NEXUS.APP && typeof NEXUS.APP.navigate === 'function') {
      NEXUS.APP.navigate('portal');
    }

    setTimeout(() => {
      NEXUS.MOD_PORTAL.openFormModal(null);
      const urlField = document.getElementById('ptUrl');
      const titleField = document.getElementById('ptTitle');
      if (urlField) {
        urlField.value = url;
        urlField.dispatchEvent(new Event('input'));
      }
      if (titleField && !titleField.value.trim()) {
        titleField.value = hostTitle;
        titleField.dispatchEvent(new Event('input'));
      }
    }, 100);
  },

  _pushHistory(val) {
    this._history = [val, ...this._history.filter(x => x !== val)].slice(0, 5);
    this._renderHistoryChips();
  },

  _renderHistoryChips() {
    const wrap = document.getElementById('qrbHistoryWrap');
    if (!wrap) return;
    if (this._history.length === 0) {
      wrap.classList.add('hidden');
      wrap.innerHTML = '';
      return;
    }

    const esc = NEXUS.UI.escapeHtml;
    wrap.classList.remove('hidden');
    wrap.innerHTML = `
      <div class="text-xs text-muted" style="font-weight:600;margin-bottom:5px;">ล่าสุดในรอบนี้:</div>
      <div style="display:flex;flex-wrap:wrap;gap:5px;">
        ${this._history.map((h, i) => `
          <button type="button" class="filter-pill" data-qrb-hist="${i}" style="font-size:0.74rem;padding:4px 9px;max-width:100%;overflow:hidden;text-overflow:ellipsis;">
            ${esc(this._extractHost(h))}
          </button>
        `).join('')}
      </div>
    `;

    wrap.querySelectorAll('[data-qrb-hist]').forEach(btn => {
      btn.addEventListener('click', () => {
        const item = this._history[Number(btn.getAttribute('data-qrb-hist'))];
        if (!item) return;
        const inp = document.getElementById('qrbUrlInput');
        if (inp) inp.value = item;
        this._applyValue(item, { addHistory: false });
      });
    });
  },

  _toEmbedUrl(rawUrl) {
    const url = String(rawUrl || '').trim();
    const driveMatch = url.match(/drive\.google\.com\/file\/d\/([^/]+)/i);
    if (driveMatch) return `https://drive.google.com/file/d/${driveMatch[1]}/preview`;
    const gdocMatch = url.match(/(docs\.google\.com\/(?:document|spreadsheets|presentation)\/d\/[^/]+)/i);
    if (gdocMatch) return `https://${gdocMatch[1]}/preview`;
    const ytWatch = url.match(/(?:youtube\.com\/watch\?v=|youtu\.be\/)([A-Za-z0-9_-]{6,})/i);
    if (ytWatch) return `https://www.youtube.com/embed/${ytWatch[1]}`;
    return url;
  },

  _extractHost(rawUrl) {
    try {
      const u = new URL(rawUrl);
      return u.hostname + (u.pathname && u.pathname !== '/' ? u.pathname.replace(/\/$/, '') : '');
    } catch (e) {
      return String(rawUrl || '').slice(0, 48);
    }
  }
};

// ผูกปุ่มเปิดอัตโนมัติทันทีที่โหลดไฟล์
if (document.readyState === 'loading') {
  document.addEventListener('DOMContentLoaded', () => NEXUS.MOD_QR_BRIDGE.initGlobalHooks());
} else {
  NEXUS.MOD_QR_BRIDGE.initGlobalHooks();
}
