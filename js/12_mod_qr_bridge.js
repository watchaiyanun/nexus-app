/**
 * js/12_mod_qr_bridge.js (v9.0 — NEXUS Multi-QR ULTRA: Cyber-AR Multi-Scanner + 2-Way Web Bridge + A4 Sheet)
 * ยกระดับเครื่องมือสแกน QR Code ของ NEXUS สู่ระดับโปร (ทำงานคู่กับ js/12b_qr_engine_pro.js):
 *   1. Multi-QR AR Scanner (สแกนพร้อมกัน 3–16 โค้ดในช็อตเดียว):
 *      - ตีกรอบ AR นีออนพร้อมหมายเลข #1, #2, #3... ทับบนตัว QR จริง แตะจิ้มที่กรอบ AR เลือกเปิดได้ทันที
 *      - โหมด "จับพร้อมกัน" (Multi-Lock) และ "กวาดสะสม" (Sweep Mode) เดินไล่ส่องบอร์ดหลายป้ายไม่ซ้ำ
 *      - ปุ่มแช่ภาพ & สแกนลึก (Freeze & Deep Rescue), ไฟฉาย (Torch), ซูม (1x–4x Hardware/Digital)
 *      - รองรับอัปโหลดภาพโปสเตอร์, ลากวาง (Drag & Drop) และกด Ctrl+V วางภาพแคปหน้าจอ
 *      - ตัดภาพป้ายชื่อเหนือตัว QR บนโปสเตอร์มาโชว์ในการ์ด (0 วินาที) + ดึงชื่อเว็บจริงอัตโนมัติ (vault_fetch_meta)
 *      - เกราะป้องกันลิงก์มิจฉาชีพ (Quishing Cyber Shield) + แกะ PromptPay / Wi-Fi / vCard / Calendar / Barcode
 *      - จัดการยกชุด: เปิดที่เลือก, ยิงขึ้นจอคอม (Beam-to-PC), เก็บเข้า Smart Vault, ก๊อปส่ง LINE และสร้างแผ่นรวม A4
 *   2. สะพาน 2 ทาง (Link ↔ Branded QR ↔ Live Web Preview) คงความเข้ากันได้กับทุกปุ่มใน NEXUS 100%
 *   3. ตัวสร้างแผ่นรวมหลาย QR ลง A4 (Multi-QR Poster Sheet Builder) พร้อมพิมพ์ PDF และดาวน์โหลดภาพ .PNG
 *   4. ประวัติการสแกนออฟไลน์ (History Vault) ปักหมุดและเรียกดูย้อนหลังได้ทันที
 */
window.NEXUS = window.NEXUS || {};

NEXUS.MOD_QR_BRIDGE = {
  // สถานะหน้าต่างและแท็บ
  _activeTab: 'scan',         // 'scan' | 'bridge' | 'sheet' | 'history'
  _observerBound: false,
  _globalBound: false,

  // สถานะกล้องและ AR Multi-Scanner
  _stream: null,
  _videoTrack: null,
  _rafId: 0,
  _scanning: false,
  _scanBusy: false,
  _lastScanAt: 0,
  _selectedDeviceId: '',
  _sweepMode: false,          // false = จับหลายอันในเฟรม | true = กวาดสะสมต่อเนื่อง
  _frozen: false,
  _torchOn: false,
  _hasTorch: false,
  _zoomLevel: 1,
  _zoomMin: 1,
  _zoomMax: 4,
  _hasHardwareZoom: false,
  _soundEnabled: true,

  // ผลลัพธ์ Multi-QR ที่ตรวจพบ
  _detectedItems: [],         // Array จาก NEXUS.QR_ENGINE.scanCanvas
  _selectedUids: new Set(),   // ชุด uid ที่ติ๊กเลือกสำหรับ Batch Action
  _activeHighlightUid: '',
  _staticImageCanvas: null,   // เก็บภาพแช่แข็งหรือภาพโปสเตอร์ที่อัปโหลด
  _staticSourceW: 0,
  _staticSourceH: 0,
  _lastRenderMap: null,       // พิกัดพื้นที่แสดงผลสื่อจริงสำหรับแมปคลิกกรอบ AR
  _metaTitleCache: {},        // { [url]: title } แคชชื่อเว็บที่ดึงจาก vault_fetch_meta
  _seenBeepUids: new Set(),

  // สถานะแท็บ 2-Way Bridge
  _currentText: '',
  _previewDevice: 'desktop',
  _debounceTimer: null,

  // สถานะแท็บ A4 Multi-QR Sheet
  _sheetTitle: 'ศูนย์รวมลิงก์ QR Code',
  _sheetSub: 'สแกน QR Code เพื่อเข้าถึงเอกสารและระบบงาน',
  _sheetTheme: 'executive',   // 'executive' | 'bw'
  _sheetItems: [
    { label: 'รายการที่ 1', url: '' },
    { label: 'รายการที่ 2', url: '' },
    { label: 'รายการที่ 3', url: '' }
  ],

  /* ==================== 0. Scoped CSS (Cyber-AR Scanner & Action Deck) ==================== */

  _injectStylesOnce() {
    if (document.getElementById('nxQrUltraV90Styles')) return;
    const style = document.createElement('style');
    style.id = 'nxQrUltraV90Styles';
    style.textContent = `
      .qru-root { display: flex; flex-direction: column; gap: 12px; }

      /* Top Mode Tabs */
      .qru-nav-bar {
        display: flex;
        align-items: center;
        justify-content: space-between;
        gap: 8px;
        flex-wrap: wrap;
        padding-bottom: 10px;
        border-bottom: 1px solid var(--border-color, #e2e8f0);
      }
      .qru-tabs {
        display: inline-flex;
        gap: 5px;
        flex-wrap: wrap;
      }
      .qru-tab-btn {
        display: inline-flex;
        align-items: center;
        gap: 6px;
        padding: 7px 12px;
        border-radius: 10px;
        border: 1px solid var(--border-color, #e2e8f0);
        background: var(--bg-subtle, #f8fafc);
        color: var(--text-secondary, #475569);
        font-size: 0.8rem;
        font-weight: 700;
        cursor: pointer;
        transition: all 0.15s ease;
      }
      .qru-tab-btn:hover { border-color: var(--navy-700, #1e3a8a); color: var(--text-primary, #0f172a); }
      .qru-tab-btn.active {
        background: linear-gradient(135deg, #091733, #0f2544);
        border-color: #0f2544;
        color: #ffffff;
        box-shadow: 0 4px 12px rgba(9, 23, 51, 0.2);
      }
      .qru-tab-btn svg { width: 15px; height: 15px; }
      .qru-engine-pill {
        display: inline-flex;
        align-items: center;
        gap: 6px;
        padding: 4px 10px;
        border-radius: 99px;
        font-size: 0.72rem;
        font-weight: 700;
        background: rgba(22, 163, 74, 0.10);
        color: #15803d;
        border: 1px solid rgba(22, 163, 74, 0.25);
      }
      [data-theme="dark"] .qru-engine-pill { color: #4ade80; }
      .qru-engine-dot {
        width: 7px; height: 7px; border-radius: 99px; background: #16a34a;
        box-shadow: 0 0 8px #22c55e;
      }

      /* Scanner Workspace Layout */
      .qru-scan-grid {
        display: grid;
        grid-template-columns: minmax(0, 1.05fr) minmax(0, 1fr);
        gap: 14px;
        align-items: start;
      }

      /* Left Viewfinder Stage */
      .qru-stage-card {
        border-radius: 15px;
        background: #071124;
        border: 1.5px solid #1e3a8a;
        overflow: hidden;
        color: #ffffff;
        display: flex;
        flex-direction: column;
        box-shadow: 0 12px 28px rgba(7, 17, 36, 0.28);
      }
      .qru-stage-hud {
        display: flex;
        align-items: center;
        justify-content: space-between;
        gap: 8px;
        flex-wrap: wrap;
        padding: 9px 12px;
        background: rgba(15, 37, 68, 0.92);
        border-bottom: 1px solid rgba(255, 255, 255, 0.12);
      }
      .qru-hud-seg {
        display: inline-flex;
        gap: 3px;
        padding: 2px;
        border-radius: 99px;
        background: rgba(0, 0, 0, 0.35);
      }
      .qru-hud-seg-btn {
        border: none;
        background: transparent;
        color: #cbd5e1;
        font-size: 0.72rem;
        font-weight: 700;
        padding: 4px 10px;
        border-radius: 99px;
        cursor: pointer;
        transition: all 0.14s ease;
      }
      .qru-hud-seg-btn.active {
        background: #d97706;
        color: #ffffff;
      }
      .qru-cam-select {
        max-width: 170px;
        padding: 4px 8px;
        border-radius: 8px;
        border: 1px solid rgba(255, 255, 255, 0.22);
        background: rgba(0, 0, 0, 0.38);
        color: #ffffff;
        font-size: 0.74rem;
      }

      /* Viewport */
      .qru-viewport {
        position: relative;
        width: 100%;
        min-height: 310px;
        max-height: 440px;
        aspect-ratio: 4 / 3;
        background: radial-gradient(circle at center, #0f2544 0%, #050b18 100%);
        overflow: hidden;
        display: flex;
        align-items: center;
        justify-content: center;
      }
      .qru-viewport video,
      .qru-viewport #qruStaticCanvas {
        width: 100%;
        height: 100%;
        object-fit: contain;
        display: block;
      }
      #qruArCanvas {
        position: absolute;
        inset: 0;
        width: 100%;
        height: 100%;
        z-index: 4;
        cursor: pointer;
      }
      .qru-idle-overlay {
        position: absolute;
        inset: 0;
        z-index: 5;
        display: flex;
        flex-direction: column;
        align-items: center;
        justify-content: center;
        text-align: center;
        padding: 20px;
        gap: 10px;
        background: radial-gradient(circle at center, rgba(15, 37, 68, 0.75) 0%, rgba(5, 11, 24, 0.94) 100%);
        transition: background 0.16s ease;
      }
      .qru-idle-overlay.dragover {
        background: rgba(217, 119, 6, 0.24);
        outline: 2.5px dashed #fbbf24;
        outline-offset: -10px;
      }
      .qru-idle-ico {
        width: 58px; height: 58px; border-radius: 18px;
        background: linear-gradient(135deg, #2563eb, #d97706);
        display: flex; align-items: center; justify-content: center;
        box-shadow: 0 8px 24px rgba(37, 99, 235, 0.4);
      }
      .qru-idle-ico svg { width: 28px; height: 28px; color: #fff; }

      /* Scanning Laser Line (visual cue while live scanning) */
      .qru-laser {
        position: absolute;
        left: 6%;
        right: 6%;
        height: 2px;
        background: linear-gradient(90deg, transparent, #38bdf8, #fbbf24, #38bdf8, transparent);
        box-shadow: 0 0 12px #38bdf8;
        z-index: 3;
        pointer-events: none;
        animation: qruLaserMove 2.3s ease-in-out infinite;
      }
      @keyframes qruLaserMove {
        0%, 100% { top: 12%; opacity: 0.75; }
        50% { top: 86%; opacity: 1; }
      }

      /* Bottom Camera Controls */
      .qru-stage-controls {
        padding: 10px 12px;
        background: rgba(9, 23, 51, 0.96);
        border-top: 1px solid rgba(255, 255, 255, 0.12);
        display: flex;
        flex-direction: column;
        gap: 8px;
      }
      .qru-ctrl-row {
        display: flex;
        align-items: center;
        justify-content: space-between;
        gap: 7px;
        flex-wrap: wrap;
      }
      .qru-dark-btn {
        display: inline-flex;
        align-items: center;
        gap: 5px;
        padding: 6px 11px;
        border-radius: 9px;
        border: 1px solid rgba(255, 255, 255, 0.22);
        background: rgba(255, 255, 255, 0.10);
        color: #f8fafc;
        font-size: 0.77rem;
        font-weight: 600;
        cursor: pointer;
        transition: all 0.14s ease;
      }
      .qru-dark-btn:hover:not(:disabled) { background: rgba(255, 255, 255, 0.20); }
      .qru-dark-btn:disabled { opacity: 0.45; cursor: not-allowed; }
      .qru-dark-btn.is-gold { background: linear-gradient(135deg, #d97706, #b45309); border-color: #fbbf24; color: #fff; }
      .qru-dark-btn.is-blue { background: linear-gradient(135deg, #2563eb, #1d4ed8); border-color: #60a5fa; color: #fff; }
      .qru-dark-btn.is-danger { background: rgba(220, 38, 38, 0.24); border-color: rgba(248, 113, 113, 0.55); color: #fecaca; }
      .qru-dark-btn.is-active { background: #16a34a; border-color: #4ade80; color: #fff; }
      .qru-dark-btn svg { width: 14px; height: 14px; }

      .qru-zoom-bar {
        display: flex;
        align-items: center;
        gap: 8px;
        font-size: 0.74rem;
        color: #cbd5e1;
      }
      .qru-zoom-bar input[type="range"] {
        flex: 1;
        accent-color: #f59e0b;
      }

      /* Right Action Deck */
      .qru-deck-card {
        border-radius: 15px;
        background: var(--bg-surface, #ffffff);
        border: 1px solid var(--border-color, #e2e8f0);
        display: flex;
        flex-direction: column;
        min-height: 360px;
        max-height: 560px;
        overflow: hidden;
      }
      .qru-deck-head {
        padding: 11px 13px;
        background: var(--bg-subtle, #f8fafc);
        border-bottom: 1px solid var(--border-color, #e2e8f0);
        display: flex;
        align-items: center;
        justify-content: space-between;
        gap: 8px;
        flex-wrap: wrap;
      }
      .qru-deck-list {
        flex: 1;
        overflow-y: auto;
        padding: 10px 11px;
        display: flex;
        flex-direction: column;
        gap: 9px;
      }

      /* Individual Detected QR Card */
      .qru-hit-card {
        border-radius: 12px;
        padding: 10px 11px;
        background: var(--bg-subtle, #f8fafc);
        border: 1.5px solid var(--border-color, #e2e8f0);
        border-left: 4px solid var(--hit-color, #1d4ed8);
        display: flex;
        flex-direction: column;
        gap: 7px;
        transition: all 0.16s ease;
      }
      .qru-hit-card.is-highlighted {
        border-color: #d97706;
        box-shadow: 0 0 0 3px rgba(217, 119, 6, 0.18);
        background: var(--bg-surface, #ffffff);
      }
      .qru-hit-card.is-danger {
        border-left-color: #dc2626;
        background: rgba(220, 38, 38, 0.05);
      }
      .qru-hit-top {
        display: flex;
        align-items: flex-start;
        gap: 8px;
      }
      .qru-hit-num {
        display: inline-flex;
        align-items: center;
        justify-content: center;
        min-width: 26px;
        height: 24px;
        padding: 0 6px;
        border-radius: 7px;
        background: var(--hit-color, #1d4ed8);
        color: #ffffff;
        font-family: 'Prompt', sans-serif;
        font-size: 0.76rem;
        font-weight: 800;
        flex-shrink: 0;
      }
      .qru-hit-label-crop {
        border-radius: 8px;
        overflow: hidden;
        border: 1px solid var(--border-strong, #cbd5e1);
        background: #0f172a;
        max-height: 76px;
        display: flex;
        align-items: center;
        justify-content: center;
        cursor: zoom-in;
      }
      .qru-hit-label-crop img {
        max-width: 100%;
        max-height: 76px;
        object-fit: contain;
        display: block;
      }
      .qru-hit-title {
        font-size: 0.88rem;
        font-weight: 700;
        color: var(--text-primary, #0f172a);
        line-height: 1.3;
        word-break: break-word;
      }
      .qru-hit-sub {
        font-size: 0.73rem;
        color: var(--text-muted, #64748b);
        font-family: monospace;
        word-break: break-all;
        margin-top: 2px;
      }
      .qru-shield-pill {
        display: inline-flex;
        align-items: center;
        gap: 4px;
        padding: 2px 7px;
        border-radius: 99px;
        font-size: 0.68rem;
        font-weight: 700;
      }
      .qru-shield-pill.lvl-safe { background: rgba(22, 163, 74, 0.12); color: #15803d; }
      .qru-shield-pill.lvl-warn { background: rgba(217, 119, 6, 0.14); color: #b45309; }
      .qru-shield-pill.lvl-danger { background: rgba(220, 38, 38, 0.14); color: #b91c1c; }
      .qru-shield-pill.lvl-info { background: rgba(37, 99, 235, 0.10); color: #1d4ed8; }
      [data-theme="dark"] .qru-shield-pill.lvl-safe { color: #4ade80; }
      [data-theme="dark"] .qru-shield-pill.lvl-warn { color: #fbbf24; }
      [data-theme="dark"] .qru-shield-pill.lvl-danger { color: #fda4af; }
      [data-theme="dark"] .qru-shield-pill.lvl-info { color: #93c5fd; }

      .qru-warn-box {
        font-size: 0.74rem;
        padding: 6px 9px;
        border-radius: 8px;
        background: rgba(220, 38, 38, 0.09);
        color: #b91c1c;
        border: 1px solid rgba(220, 38, 38, 0.28);
      }
      [data-theme="dark"] .qru-warn-box { color: #fda4af; }

      .qru-hit-actions {
        display: flex;
        align-items: center;
        gap: 5px;
        flex-wrap: wrap;
        padding-top: 4px;
      }

      /* Batch Footer Bar */
      .qru-batch-bar {
        padding: 10px 12px;
        background: linear-gradient(135deg, rgba(9, 23, 51, 0.06), rgba(217, 119, 6, 0.08));
        border-top: 1px solid var(--border-color, #e2e8f0);
        display: flex;
        align-items: center;
        gap: 6px;
        flex-wrap: wrap;
      }

      /* Multi-QR A4 Sheet Builder */
      .qru-sheet-grid {
        display: grid;
        grid-template-columns: repeat(auto-fill, minmax(175px, 1fr));
        gap: 10px;
        margin-top: 10px;
      }
      .qru-sheet-preview-tile {
        padding: 12px 10px;
        border-radius: 12px;
        background: #ffffff;
        border: 1.5px solid #cbd5e1;
        border-top: 4px solid #0f2544;
        display: flex;
        flex-direction: column;
        align-items: center;
        gap: 7px;
        text-align: center;
      }
      .qru-sheet-preview-tile strong {
        font-size: 0.82rem;
        color: #0f2544;
        line-height: 1.25;
      }

      @media (max-width: 860px) {
        .qru-scan-grid { grid-template-columns: 1fr; }
        .qru-deck-card { max-height: none; }
      }
    `;
    document.head.appendChild(style);
  },

  /* ==================== 1. Global Hooks (คงการเชื่อมต่อเดิม 100%) ==================== */

  initGlobalHooks() {
    if (this._globalBound) return;
    this._globalBound = true;

    document.addEventListener('click', (e) => {
      const trigger = e.target.closest('#btnOpenQrBridge, [data-open-qr-bridge]');
      if (!trigger) return;
      e.preventDefault();
      const presetUrl = trigger.getAttribute('data-qr-url') || '';
      const autoCamera = trigger.getAttribute('data-qr-autocam') === '1';
      this.open({ url: presetUrl, autoCamera });
    });

    // รองรับวางภาพ Ctrl+V เพื่อสแกน Multi-QR ทันทีขณะเปิดหน้าต่างอยู่
    document.addEventListener('paste', (e) => {
      if (!this._isOpen()) return;
      const items = (e.clipboardData && e.clipboardData.items) ? Array.from(e.clipboardData.items) : [];
      const imgItem = items.find(it => it.type && it.type.startsWith('image/'));
      if (!imgItem) return;
      const file = imgItem.getAsFile();
      if (file) {
        e.preventDefault();
        if (this._activeTab !== 'scan') {
          this._switchTab('scan');
        }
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

  /* ==================== 2. เปิดหน้าต่าง NEXUS Multi-QR ULTRA ==================== */

  open(options = {}) {
    this._injectStylesOnce();
    const opts = typeof options === 'string' ? { url: options } : (options || {});
    const initialVal = String(opts.url || '').trim();
    if (initialVal) this._currentText = initialVal;

    // ตัดสินใจเลือกแท็บเริ่มต้นอัตโนมัติ:
    // - หากกดสแกนด้วยกล้อง -> แท็บ 'scan'
    // - หากส่งลิงก์มา (เช่น กดปุ่ม QR จากศูนย์รวมระบบ) -> แท็บ 'bridge' เพื่อโชว์ QR + พรีวิวเว็บทันที
    // - หากเปิดว่างๆ -> แท็บ 'scan'
    if (opts.tab && ['scan', 'bridge', 'sheet', 'history'].includes(opts.tab)) {
      this._activeTab = opts.tab;
    } else if (opts.autoCamera) {
      this._activeTab = 'scan';
    } else if (initialVal) {
      this._activeTab = 'bridge';
    } else {
      this._activeTab = 'scan';
    }

    // เริ่มอุ่นเครื่องยนต์ Tri-Core (Native + WASM) แบบ Non-Blocking
    if (NEXUS.QR_ENGINE && typeof NEXUS.QR_ENGINE.initEngines === 'function') {
      NEXUS.QR_ENGINE.initEngines({ preloadWasm: true }).then(() => this._updateEngineBadge());
    }

    const bodyHtml = this._renderModalShellHtml();
    NEXUS.UI.openModal('NEXUS Multi-QR ULTRA (สแกนหลายโค้ด AR • ป้องกันลิงก์ปลอม • แผ่นรวม A4)', bodyHtml, '', { large: true, xl: true });

    const dialog = document.getElementById('globalModalDialog');
    if (dialog) dialog.classList.add('modal-xl');

    this._ensureModalCloseObserver();
    this._bindShellEvents();
    this._renderActiveTabBody();

    if (this._activeTab === 'scan' && opts.autoCamera) {
      setTimeout(() => this.startCamera(), 120);
    }
  },

  _renderModalShellHtml() {
    const esc = NEXUS.UI.escapeHtml;
    const engLabel = NEXUS.QR_ENGINE ? NEXUS.QR_ENGINE.getEngineStatus().label : 'jsQR Standard';
    const histCount = NEXUS.QR_ENGINE ? NEXUS.QR_ENGINE.getHistory().length : 0;

    return `
      <div id="qrbRoot" class="qru-root">
        <div class="qru-nav-bar">
          <div class="qru-tabs" id="qruMainTabs" role="tablist">
            <button type="button" class="qru-tab-btn ${this._activeTab === 'scan' ? 'active' : ''}" data-qru-tab="scan">
              <i data-lucide="scan-line"></i> สแกน Multi-QR
              ${this._detectedItems.length > 0 ? `<span class="badge badge-gold" id="qruTabScanBadge" style="font-size:0.68rem;">${this._detectedItems.length}</span>` : `<span class="badge badge-gold hidden" id="qruTabScanBadge" style="font-size:0.68rem;">0</span>`}
            </button>
            <button type="button" class="qru-tab-btn ${this._activeTab === 'bridge' ? 'active' : ''}" data-qru-tab="bridge">
              <i data-lucide="globe"></i> ลิงก์ ↔ QR &amp; พรีวิวเว็บ
            </button>
            <button type="button" class="qru-tab-btn ${this._activeTab === 'sheet' ? 'active' : ''}" data-qru-tab="sheet">
              <i data-lucide="layout-grid"></i> แผ่นรวมหลาย QR (A4)
            </button>
            <button type="button" class="qru-tab-btn ${this._activeTab === 'history' ? 'active' : ''}" data-qru-tab="history">
              <i data-lucide="history"></i> ประวัติ (${histCount})
            </button>
          </div>

          <span class="qru-engine-pill" id="qruEngineBadge" title="เครื่องยนต์ถอดรหัสที่กำลังทำงาน">
            <span class="qru-engine-dot"></span>
            <span id="qruEngineText">${esc(engLabel)}</span>
          </span>
        </div>

        <div id="qruTabStage"></div>
      </div>
    `;
  },

  _updateEngineBadge() {
    const txt = document.getElementById('qruEngineText');
    if (txt && NEXUS.QR_ENGINE) {
      txt.textContent = NEXUS.QR_ENGINE.getEngineStatus().label;
    }
  },

  _bindShellEvents() {
    document.querySelectorAll('#qruMainTabs [data-qru-tab]').forEach(btn => {
      btn.addEventListener('click', () => {
        const next = btn.getAttribute('data-qru-tab') || 'scan';
        this._switchTab(next);
      });
    });
  },

  _switchTab(nextTab) {
    if (nextTab !== 'scan' && this._scanning) {
      this.stopCamera();
    }
    this._activeTab = nextTab;
    document.querySelectorAll('#qruMainTabs [data-qru-tab]').forEach(btn => {
      btn.classList.toggle('active', btn.getAttribute('data-qru-tab') === nextTab);
    });
    this._renderActiveTabBody();
  },

  _renderActiveTabBody() {
    const stage = document.getElementById('qruTabStage');
    if (!stage) return;

    if (this._activeTab === 'scan') {
      this._renderScanTab(stage);
    } else if (this._activeTab === 'bridge') {
      this._renderBridgeTab(stage);
    } else if (this._activeTab === 'sheet') {
      this._renderSheetTab(stage);
    } else {
      this._renderHistoryTab(stage);
    }
    if (window.lucide) window.lucide.createIcons({ nodes: [stage] });
  },

  /* ==================== 3. แท็บที่ 1: Multi-QR ULTRA AR Scanner ==================== */

  _renderScanTab(stage) {
    const hasStatic = Boolean(this._staticImageCanvas);
    const showIdle = !this._scanning && !hasStatic;

    stage.innerHTML = `
      <div class="qru-scan-grid">
        <!-- ฝั่งซ้าย: กล้อง AR / ภาพโปสเตอร์ + แผงควบคุม -->
        <div class="qru-stage-card">
          <div class="qru-stage-hud">
            <div class="qru-hud-seg" id="qruScanModeSeg" title="เลือกระหว่างจับพร้อมกันหลายอันในภาพเดียว หรือเดินกวาดสะสมหลายป้าย">
              <button type="button" class="qru-hud-seg-btn ${!this._sweepMode ? 'active' : ''}" data-qru-sweep="0">จับพร้อมกัน</button>
              <button type="button" class="qru-hud-seg-btn ${this._sweepMode ? 'active' : ''}" data-qru-sweep="1">กวาดสะสม</button>
            </div>

            <div style="display:flex;align-items:center;gap:6px;">
              <select id="qruCamSelect" class="qru-cam-select ${this._scanning ? '' : 'hidden'}">
                <option value="">กำลังค้นหากล้อง...</option>
              </select>
              <button type="button" id="qruBtnSound" class="qru-dark-btn" style="padding:4px 8px;" title="เปิด/ปิดเสียงติ๊งเมื่อจับ QR ติด">
                <i data-lucide="${this._soundEnabled ? 'volume-2' : 'volume-x'}"></i>
              </button>
            </div>
          </div>

          <div class="qru-viewport" id="qruViewport">
            <video id="qruVideo" playsinline muted autoplay class="${this._scanning && !this._frozen ? '' : 'hidden'}"></video>
            <canvas id="qruStaticCanvas" class="${(this._frozen || hasStatic) ? '' : 'hidden'}"></canvas>
            <canvas id="qruArCanvas"></canvas>
            <div id="qruLaserLine" class="qru-laser ${this._scanning && !this._frozen ? '' : 'hidden'}"></div>
            <canvas id="qruCaptureCanvas" class="hidden"></canvas>

            <div id="qruIdleOverlay" class="qru-idle-overlay ${showIdle ? '' : 'hidden'}">
              <div class="qru-idle-ico"><i data-lucide="scan-line"></i></div>
              <div style="font-size:1rem;font-weight:700;">สแกน QR Code พร้อมกันได้ 3–16 โค้ดในช็อตเดียว</div>
              <p class="text-xs" style="color:#cbd5e1;max-width:340px;margin:0;">
                รองรับโปสเตอร์หลาย QR (เช่น สมัครรับทุน + เอกสาร + กลุ่ม LINE), QR มีโลโก้ตรงกลาง, PromptPay, Wi-Fi และบาร์โค้ด
              </p>
              <div style="display:flex;gap:8px;flex-wrap:wrap;justify-content:center;margin-top:4px;">
                <button type="button" id="qruIdleCamBtn" class="qru-dark-btn is-gold" style="padding:9px 16px;font-size:0.84rem;">
                  <i data-lucide="camera"></i> เปิดกล้องสแกน (Full HD)
                </button>
                <button type="button" id="qruIdleUploadBtn" class="qru-dark-btn is-blue" style="padding:9px 16px;font-size:0.84rem;">
                  <i data-lucide="image-up"></i> เลือกรูปโปสเตอร์
                </button>
              </div>
              <div class="text-xs" style="color:#94a3b8;margin-top:4px;">
                หรือลากไฟล์รูปมาวางที่นี่ / กด <code style="color:#fde68a;">Ctrl+V</code> เพื่อวางภาพแคปทันที
              </div>
            </div>
          </div>

          <!-- แถบควบคุมใต้กล้อง -->
          <div class="qru-stage-controls">
            <div id="qruZoomWrap" class="qru-zoom-bar ${this._scanning && !this._frozen ? '' : 'hidden'}">
              <span>🔍 ซูม</span>
              <input type="range" id="qruZoomSlider" min="1" max="4" step="0.2" value="${this._zoomLevel}" />
              <strong id="qruZoomVal" style="min-width:34px;text-align:right;">${this._zoomLevel.toFixed(1)}x</strong>
            </div>

            <div class="qru-ctrl-row">
              <div style="display:flex;gap:6px;flex-wrap:wrap;">
                <button type="button" id="qruBtnCamToggle" class="qru-dark-btn ${this._scanning ? 'is-danger' : 'is-gold'}">
                  <i data-lucide="${this._scanning ? 'video-off' : 'camera'}"></i>
                  <span>${this._scanning ? 'ปิดกล้อง' : 'เปิดกล้อง'}</span>
                </button>

                <button type="button" id="qruBtnUpload" class="qru-dark-btn">
                  <i data-lucide="image-up"></i> อัปโหลดรูป
                </button>
                <input type="file" id="qruFileInput" accept="image/*" class="hidden" />

                <button type="button" id="qruBtnTorch" class="qru-dark-btn ${this._torchOn ? 'is-active' : ''} ${this._hasTorch && this._scanning ? '' : 'hidden'}" title="เปิด/ปิดไฟฉาย">
                  <i data-lucide="flashlight"></i> ไฟฉาย
                </button>
              </div>

              <div style="display:flex;gap:6px;flex-wrap:wrap;">
                <button type="button" id="qruBtnFreeze" class="qru-dark-btn is-blue ${this._scanning ? '' : 'hidden'}" title="แช่ภาพและสแกนลึก (จับครบทุก QR บนโปสเตอร์แล้วเลือกจิ้มสบายๆ)">
                  <i data-lucide="${this._frozen ? 'play' : 'snowflake'}"></i>
                  <span>${this._frozen ? 'สแกนต่อ' : 'แช่ภาพ & สแกนลึก'}</span>
                </button>

                ${hasStatic && !this._scanning ? `
                  <button type="button" id="qruBtnRescanDeep" class="qru-dark-btn is-blue" title="รัน Deep Rescue สแกนซ้ำอีกครั้ง">
                    <i data-lucide="sparkles"></i> สแกนลึกซ้ำ
                  </button>
                ` : ''}
              </div>
            </div>

            <div id="qruCamStatus" class="text-xs" style="color:#94a3b8;text-align:center;">
              ${this._scanning
                ? 'กำลังสแกนสด — ส่องให้เห็น QR ทั้งหมดแล้วแตะกรอบ AR หรือกด "แช่ภาพ & สแกนลึก"'
                : (hasStatic ? 'แตะที่กรอบสีนีออนบนภาพ หรือเลือกเปิดจากแผงด้านขวาได้เลย' : 'พร้อมสแกนจากกล้อง รูปภาพ หรือวาง Ctrl+V')}
            </div>
          </div>
        </div>

        <!-- ฝั่งขวา: Multi-QR Action Deck -->
        <div class="qru-deck-card">
          <div class="qru-deck-head">
            <div style="display:flex;align-items:center;gap:7px;">
              <strong class="text-sm" id="qruDeckTitle">ผลลัพธ์ที่ตรวจพบ (${this._detectedItems.length})</strong>
            </div>
            <div style="display:flex;align-items:center;gap:5px;">
              <button type="button" id="qruBtnSelectAll" class="btn btn-outline btn-sm ${this._detectedItems.length ? '' : 'hidden'}" style="font-size:0.72rem;padding:3px 8px;">
                เลือกทั้งหมด
              </button>
              <button type="button" id="qruBtnClearHits" class="btn btn-ghost btn-sm ${this._detectedItems.length ? '' : 'hidden'}" style="font-size:0.72rem;padding:3px 8px;color:var(--danger);">
                ล้าง
              </button>
            </div>
          </div>

          <div id="qruDeckList" class="qru-deck-list">
            ${this._renderDeckListHtml()}
          </div>

          <div id="qruBatchBar" class="qru-batch-bar ${this._detectedItems.length ? '' : 'hidden'}">
            ${this._renderBatchBarHtml()}
          </div>
        </div>
      </div>
    `;

    this._bindScanTabEvents(stage);

    // หากมีภาพโปสเตอร์ค้างอยู่ (เช่น สลับแท็บไปมา) วาดภาพและกรอบ AR กลับคืนทันที
    if (hasStatic && !this._scanning) {
      this._paintStaticCanvasAndAr();
    }
  },

  _bindScanTabEvents(stage) {
    const fileInp = stage.querySelector('#qruFileInput');
    const triggerUpload = () => { if (fileInp) fileInp.click(); };

    const bind = (sel, fn) => {
      const el = stage.querySelector(sel);
      if (el) el.addEventListener('click', fn);
    };

    bind('#qruIdleCamBtn', () => this.startCamera());
    bind('#qruIdleUploadBtn', triggerUpload);
    bind('#qruBtnUpload', triggerUpload);

    bind('#qruBtnCamToggle', () => {
      if (this._scanning) this.stopCamera();
      else this.startCamera();
    });

    bind('#qruBtnFreeze', () => this._toggleFreezeAndDeepScan());
    bind('#qruBtnTorch', () => this._toggleTorch());

    bind('#qruBtnSound', () => {
      this._soundEnabled = !this._soundEnabled;
      const btn = document.getElementById('qruBtnSound');
      if (btn) {
        btn.innerHTML = `<i data-lucide="${this._soundEnabled ? 'volume-2' : 'volume-x'}"></i>`;
        if (window.lucide) window.lucide.createIcons({ nodes: [btn] });
      }
      NEXUS.UI.toast(this._soundEnabled ? 'เปิดเสียงติ๊งเมื่อสแกนติดแล้ว' : 'ปิดเสียงสแกนแล้ว', 'info');
    });

    bind('#qruBtnRescanDeep', async () => {
      if (!this._staticImageCanvas || !NEXUS.QR_ENGINE) return;
      NEXUS.UI.showLoading('กำลังสแกนลึก (Tri-Core Deep Rescue)...');
      try {
        const items = await NEXUS.QR_ENGINE.scanCanvas(this._staticImageCanvas, {
          mode: 'deep',
          maxCodes: 16,
          extractLabelCrops: true
        });
        this._ingestDetectedItems(items, { replace: true, sourceLabel: 'สแกนลึกซ้ำ' });
        this._paintStaticCanvasAndAr();
      } finally {
        NEXUS.UI.hideLoading();
      }
    });

    // สลับโหมด จับพร้อมกัน / กวาดสะสม
    stage.querySelectorAll('#qruScanModeSeg [data-qru-sweep]').forEach(btn => {
      btn.addEventListener('click', () => {
        this._sweepMode = btn.getAttribute('data-qru-sweep') === '1';
        stage.querySelectorAll('#qruScanModeSeg [data-qru-sweep]').forEach(b => {
          b.classList.toggle('active', (b.getAttribute('data-qru-sweep') === '1') === this._sweepMode);
        });
        NEXUS.UI.toast(
          this._sweepMode
            ? 'เปิดโหมดกวาดสะสม — แพนกล้องผ่านหลายป้ายเพื่อเก็บสะสมต่อเนื่องไม่ซ้ำ'
            : 'เปิดโหมดจับพร้อมกันหลาย QR ในเฟรมเดียว',
          'info'
        );
      });
    });

    // เลือกกล้อง
    const camSel = stage.querySelector('#qruCamSelect');
    if (camSel) {
      camSel.addEventListener('change', () => {
        this._selectedDeviceId = camSel.value || '';
        if (this._scanning) this.startCamera(this._selectedDeviceId);
      });
    }

    // ซูมกล้อง (Hardware หรือ Digital Zoom)
    const zoomSlider = stage.querySelector('#qruZoomSlider');
    if (zoomSlider) {
      zoomSlider.addEventListener('input', () => {
        this._applyZoom(Number(zoomSlider.value || 1));
      });
    }

    // อัปโหลดไฟล์รูปภาพ
    if (fileInp) {
      fileInp.addEventListener('change', (e) => {
        const f = e.target.files && e.target.files[0];
        if (f) this.decodeImageFile(f);
        fileInp.value = '';
      });
    }

    // Drag & Drop รูปโปสเตอร์ลงบน Viewport ได้เลย
    const vp = stage.querySelector('#qruViewport');
    const idleOv = stage.querySelector('#qruIdleOverlay');
    if (vp) {
      vp.addEventListener('dragover', (e) => {
        e.preventDefault();
        if (idleOv) idleOv.classList.add('dragover');
      });
      vp.addEventListener('dragleave', () => {
        if (idleOv) idleOv.classList.remove('dragover');
      });
      vp.addEventListener('drop', (e) => {
        e.preventDefault();
        if (idleOv) idleOv.classList.remove('dragover');
        const f = e.dataTransfer && e.dataTransfer.files && e.dataTransfer.files[0];
        if (f && String(f.type || '').startsWith('image/')) {
          this.decodeImageFile(f);
        }
      });
    }

    // แตะ/คลิกบนกรอบ AR นีออน เพื่อเลือกและไฮไลต์การ์ด QR นั้นทันที!
    const arCanvas = stage.querySelector('#qruArCanvas');
    if (arCanvas) {
      arCanvas.addEventListener('click', (e) => this._handleArCanvasClick(e));
    }

    // ปุ่มเลือกทั้งหมด & ล้างผลลัพธ์
    bind('#qruBtnSelectAll', () => {
      if (this._selectedUids.size === this._detectedItems.length) {
        this._selectedUids.clear();
      } else {
        this._detectedItems.forEach(it => this._selectedUids.add(it.uid));
      }
      this._refreshDeckDom();
    });

    bind('#qruBtnClearHits', () => {
      this._detectedItems = [];
      this._selectedUids.clear();
      this._seenBeepUids.clear();
      this._activeHighlightUid = '';
      this._staticImageCanvas = null;
      this._frozen = false;
      this._renderScanTab(stage);
      if (window.lucide) window.lucide.createIcons({ nodes: [stage] });
    });

    this._bindDeckEvents(stage);
  },

  /* ==================== 4. กล้อง Full HD, ซูม, ไฟฉาย, แช่ภาพ & สแกนลึก ==================== */

  async startCamera(preferredDeviceId = '') {
    if (!navigator.mediaDevices || !navigator.mediaDevices.getUserMedia) {
      NEXUS.UI.toast('เบราว์เซอร์นี้ไม่รองรับการเปิดกล้อง (ใช้ปุ่มอัปโหลดรูปหรือ Ctrl+V แทนได้)', 'error');
      return;
    }

    this.stopCamera();
    this._frozen = false;
    this._staticImageCanvas = null;
    this._zoomLevel = 1;
    this._torchOn = false;

    const video = document.getElementById('qruVideo');
    const idleOv = document.getElementById('qruIdleOverlay');
    const staticCvs = document.getElementById('qruStaticCanvas');
    const laser = document.getElementById('qruLaserLine');
    const statusEl = document.getElementById('qruCamStatus');
    const btnCam = document.getElementById('qruBtnCamToggle');
    const btnFreeze = document.getElementById('qruBtnFreeze');
    const camSel = document.getElementById('qruCamSelect');
    const zoomWrap = document.getElementById('qruZoomWrap');
    if (!video) return;

    if (idleOv) idleOv.classList.add('hidden');
    if (staticCvs) staticCvs.classList.add('hidden');
    video.classList.remove('hidden');
    if (statusEl) statusEl.textContent = 'กำลังขอสิทธิ์เปิดกล้องความละเอียดสูง (Full HD)...';

    const constraints = preferredDeviceId
      ? { deviceId: { exact: preferredDeviceId }, width: { ideal: 1920 }, height: { ideal: 1080 } }
      : { facingMode: { ideal: 'environment' }, width: { ideal: 1920 }, height: { ideal: 1080 } };

    try {
      this._stream = await navigator.mediaDevices.getUserMedia({ video: constraints, audio: false });
      this._videoTrack = this._stream.getVideoTracks()[0] || null;
      video.srcObject = this._stream;
      await video.play();
      this._scanning = true;

      // ตรวจความสามารถของเลนส์กล้อง (ไฟฉาย + ฮาร์ดแวร์ซูม + โฟกัสต่อเนื่อง)
      this._detectCameraCapabilities();

      if (laser) laser.classList.remove('hidden');
      if (btnFreeze) btnFreeze.classList.remove('hidden');
      if (camSel) camSel.classList.remove('hidden');
      if (zoomWrap) zoomWrap.classList.remove('hidden');
      if (btnCam) {
        btnCam.className = 'qru-dark-btn is-danger';
        btnCam.innerHTML = '<i data-lucide="video-off"></i><span>ปิดกล้อง</span>';
        if (window.lucide) window.lucide.createIcons({ nodes: [btnCam] });
      }
      if (statusEl) {
        statusEl.textContent = 'กำลังสแกนสด Multi-QR — ส่องให้เห็นครบทุกอัน หรือกด "แช่ภาพ & สแกนลึก"';
      }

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

  _detectCameraCapabilities() {
    this._hasTorch = false;
    this._hasHardwareZoom = false;
    this._zoomMin = 1;
    this._zoomMax = 4;

    if (!this._videoTrack || typeof this._videoTrack.getCapabilities !== 'function') return;
    try {
      const caps = this._videoTrack.getCapabilities();
      if (caps && caps.torch) this._hasTorch = true;
      if (caps && caps.zoom && typeof caps.zoom.max === 'number' && caps.zoom.max > 1) {
        this._hasHardwareZoom = true;
        this._zoomMin = Number(caps.zoom.min || 1);
        this._zoomMax = Math.min(6, Number(caps.zoom.max || 4));
      }
      // พยายามเปิด Continuous Autofocus เพื่อจับ QR ไวขึ้น
      if (caps && Array.isArray(caps.focusMode) && caps.focusMode.includes('continuous')) {
        this._videoTrack.applyConstraints({ advanced: [{ focusMode: 'continuous' }] }).catch(() => {});
      }
    } catch (e) {}

    const btnTorch = document.getElementById('qruBtnTorch');
    if (btnTorch) btnTorch.classList.toggle('hidden', !this._hasTorch);

    const slider = document.getElementById('qruZoomSlider');
    if (slider) {
      slider.min = String(this._zoomMin);
      slider.max = String(this._zoomMax);
      slider.value = String(this._zoomLevel);
    }
  },

  async _toggleTorch() {
    if (!this._videoTrack || !this._hasTorch) return;
    const next = !this._torchOn;
    try {
      await this._videoTrack.applyConstraints({ advanced: [{ torch: next }] });
      this._torchOn = next;
      const btn = document.getElementById('qruBtnTorch');
      if (btn) btn.classList.toggle('is-active', next);
    } catch (err) {
      NEXUS.UI.toast('ไม่สามารถควบคุมไฟฉายบนอุปกรณ์นี้ได้', 'warning');
    }
  },

  _applyZoom(val) {
    const z = Math.max(this._zoomMin, Math.min(this._zoomMax, Number(val || 1)));
    this._zoomLevel = z;

    const lbl = document.getElementById('qruZoomVal');
    if (lbl) lbl.textContent = z.toFixed(1) + 'x';

    const video = document.getElementById('qruVideo');
    if (this._hasHardwareZoom && this._videoTrack) {
      this._videoTrack.applyConstraints({ advanced: [{ zoom: z }] }).catch(() => {
        if (video) video.style.transform = `scale(${z})`;
      });
    } else if (video) {
      video.style.transform = z > 1 ? `scale(${z})` : '';
    }
  },

  async _populateCameraList() {
    const sel = document.getElementById('qruCamSelect');
    if (!sel || !navigator.mediaDevices || !navigator.mediaDevices.enumerateDevices) return;

    try {
      const devices = await navigator.mediaDevices.enumerateDevices();
      const cams = devices.filter(d => d.kind === 'videoinput');
      const activeId = this._videoTrack && this._videoTrack.getSettings
        ? (this._videoTrack.getSettings().deviceId || '')
        : this._selectedDeviceId;

      if (cams.length === 0) {
        sel.innerHTML = '<option value="">กล้องหลัก</option>';
        return;
      }

      sel.innerHTML = cams.map((c, idx) => {
        const label = c.label || `กล้องตัวที่ ${idx + 1}`;
        return `<option value="${NEXUS.UI.escapeHtml(c.deviceId)}"${c.deviceId === activeId ? ' selected' : ''}>${NEXUS.UI.escapeHtml(label)}</option>`;
      }).join('');
    } catch (e) {}
  },

  stopCamera() {
    this._scanning = false;
    this._scanBusy = false;
    this._torchOn = false;
    this._hasTorch = false;

    if (this._rafId) {
      cancelAnimationFrame(this._rafId);
      this._rafId = 0;
    }
    if (this._stream) {
      this._stream.getTracks().forEach(t => {
        try { t.stop(); } catch (e) {}
      });
      this._stream = null;
      this._videoTrack = null;
    }

    const video = document.getElementById('qruVideo');
    if (video) {
      video.srcObject = null;
      video.style.transform = '';
      video.classList.add('hidden');
    }

    const laser = document.getElementById('qruLaserLine');
    if (laser) laser.classList.add('hidden');

    const camSel = document.getElementById('qruCamSelect');
    if (camSel) camSel.classList.add('hidden');

    const zoomWrap = document.getElementById('qruZoomWrap');
    if (zoomWrap) zoomWrap.classList.add('hidden');

    const btnFreeze = document.getElementById('qruBtnFreeze');
    if (btnFreeze) btnFreeze.classList.add('hidden');

    const btnTorch = document.getElementById('qruBtnTorch');
    if (btnTorch) btnTorch.classList.add('hidden');

    const btnCam = document.getElementById('qruBtnCamToggle');
    if (btnCam) {
      btnCam.className = 'qru-dark-btn is-gold';
      btnCam.innerHTML = '<i data-lucide="camera"></i><span>เปิดกล้อง</span>';
      if (window.lucide) window.lucide.createIcons({ nodes: [btnCam] });
    }

    const idleOv = document.getElementById('qruIdleOverlay');
    if (idleOv && !this._staticImageCanvas) {
      idleOv.classList.remove('hidden');
      this._clearArCanvas();
    }
  },

  _captureVideoToCanvas(video, targetCanvas) {
    const vw = video.videoWidth || 1280;
    const vh = video.videoHeight || 720;

    // หากใช้ Digital Zoom ให้ครอปภาพตรงกลางตามระดับซูมเพื่อให้เครื่องยนต์สแกนเห็น QR ใหญ่ขึ้นจริง
    const useDigitalCrop = !this._hasHardwareZoom && this._zoomLevel > 1.05;
    let sx = 0, sy = 0, sw = vw, sh = vh;
    if (useDigitalCrop) {
      sw = Math.round(vw / this._zoomLevel);
      sh = Math.round(vh / this._zoomLevel);
      sx = Math.round((vw - sw) / 2);
      sy = Math.round((vh - sh) / 2);
    }

    const maxSide = 1440;
    let outW = sw;
    let outH = sh;
    if (Math.max(outW, outH) > maxSide) {
      const r = maxSide / Math.max(outW, outH);
      outW = Math.round(outW * r);
      outH = Math.round(outH * r);
    }

    targetCanvas.width = outW;
    targetCanvas.height = outH;
    const ctx = targetCanvas.getContext('2d', { willReadFrequently: true });
    ctx.drawImage(video, sx, sy, sw, sh, 0, 0, outW, outH);
    return { w: outW, h: outH };
  },

  _scanLoop() {
    if (!this._scanning || this._frozen) return;

    const now = performance.now();
    const interval = (NEXUS.QR_ENGINE && NEXUS.QR_ENGINE._nativeSupported) ? 160 : 250;
    const video = document.getElementById('qruVideo');
    const capCanvas = document.getElementById('qruCaptureCanvas');

    if (video && capCanvas && video.readyState >= 2 && !this._scanBusy && (now - this._lastScanAt) >= interval) {
      this._lastScanAt = now;
      this._scanBusy = true;

      const { w, h } = this._captureVideoToCanvas(video, capCanvas);
      const scanPromise = NEXUS.QR_ENGINE
        ? NEXUS.QR_ENGINE.scanCanvas(capCanvas, { mode: 'live', maxCodes: 12, extractLabelCrops: true })
        : this._fallbackBasicScan(capCanvas);

      scanPromise
        .then(items => {
          if (!this._scanning || this._frozen) return;
          if (items.length > 0) {
            this._ingestDetectedItems(items, { replace: false, sourceLabel: 'กล้องสด' });
            this._drawArOverlay(items, w, h);
          } else {
            this._clearArCanvas();
          }
        })
        .catch(() => {})
        .finally(() => {
          this._scanBusy = false;
        });
    }

    this._rafId = requestAnimationFrame(() => this._scanLoop());
  },

  async _toggleFreezeAndDeepScan() {
    const video = document.getElementById('qruVideo');
    const staticCvs = document.getElementById('qruStaticCanvas');
    const laser = document.getElementById('qruLaserLine');
    const btnFreeze = document.getElementById('qruBtnFreeze');
    const zoomWrap = document.getElementById('qruZoomWrap');
    const statusEl = document.getElementById('qruCamStatus');

    if (!this._scanning) return;

    // กรณีกดปลดแช่ภาพเพื่อกลับไปสแกนต่อ
    if (this._frozen) {
      this._frozen = false;
      this._staticImageCanvas = null;
      if (staticCvs) staticCvs.classList.add('hidden');
      if (video) video.classList.remove('hidden');
      if (laser) laser.classList.remove('hidden');
      if (zoomWrap) zoomWrap.classList.remove('hidden');
      if (btnFreeze) {
        btnFreeze.innerHTML = '<i data-lucide="snowflake"></i><span>แช่ภาพ & สแกนลึก</span>';
        if (window.lucide) window.lucide.createIcons({ nodes: [btnFreeze] });
      }
      if (statusEl) statusEl.textContent = 'กลับมาสแกนสดแล้ว...';
      this._clearArCanvas();
      this._scanLoop();
      return;
    }

    // แช่ภาพเฟรมปัจจุบันแล้วรัน Tri-Core Deep Rescue เต็มกำลัง!
    if (!video || video.readyState < 2) return;
    this._frozen = true;
    if (this._rafId) {
      cancelAnimationFrame(this._rafId);
      this._rafId = 0;
    }

    const snap = document.createElement('canvas');
    const { w, h } = this._captureVideoToCanvas(video, snap);
    this._staticImageCanvas = snap;
    this._staticSourceW = w;
    this._staticSourceH = h;

    if (video) video.classList.add('hidden');
    if (laser) laser.classList.add('hidden');
    if (zoomWrap) zoomWrap.classList.add('hidden');
    if (staticCvs) staticCvs.classList.remove('hidden');
    if (btnFreeze) {
      btnFreeze.innerHTML = '<i data-lucide="play"></i><span>สแกนต่อ</span>';
      if (window.lucide) window.lucide.createIcons({ nodes: [btnFreeze] });
    }
    if (statusEl) statusEl.textContent = '❄️ แช่ภาพแล้ว — กำลังรัน Tri-Core Deep Scan จับทุก QR บนภาพ...';

    this._paintStaticCanvasAndAr();

    try {
      NEXUS.UI.showLoading('กำลังสแกนลึก (Tri-Core Deep Rescue)...');
      const items = NEXUS.QR_ENGINE
        ? await NEXUS.QR_ENGINE.scanCanvas(snap, { mode: 'deep', maxCodes: 16, extractLabelCrops: true })
        : await this._fallbackBasicScan(snap);

      this._ingestDetectedItems(items, { replace: !this._sweepMode, sourceLabel: 'แช่ภาพสแกนลึก' });
      this._paintStaticCanvasAndAr();

      if (statusEl) {
        statusEl.textContent = items.length > 0
          ? `❄️ แช่ภาพพบ ${items.length} โค้ด — แตะกรอบนีออนบนภาพหรือเลือกจากแผงขวาได้เลย`
          : 'ไม่พบ QR Code ในเฟรมนี้ ลองกด "สแกนต่อ" แล้วขยับเข้าใกล้ขึ้น';
      }
      if (items.length === 0) {
        NEXUS.UI.toast('ไม่พบ QR Code ในภาพที่แช่ไว้ ลองกด "สแกนต่อ" เพื่อปรับมุมกล้อง', 'warning');
      }
    } finally {
      NEXUS.UI.hideLoading();
    }
  },

  /**
   * อ่านภาพโปสเตอร์จากไฟล์หรือ Ctrl+V ด้วยโหมด Deep Rescue (จับครบ 3+ QR พร้อมตัดป้ายชื่อเหนือ QR)
   */
  async decodeImageFile(file) {
    if (!file) return;
    this.stopCamera();
    this._frozen = false;

    if (this._activeTab !== 'scan') {
      this._switchTab('scan');
    }

    NEXUS.UI.showLoading('กำลังสแกนลึก (Tri-Core Multi-QR + ตัดป้ายชื่อ)...');
    try {
      let result = null;
      if (NEXUS.QR_ENGINE && typeof NEXUS.QR_ENGINE.scanImageFile === 'function') {
        result = await NEXUS.QR_ENGINE.scanImageFile(file);
      } else {
        throw new Error('ยังไม่พบเครื่องยนต์ js/12b_qr_engine_pro.js');
      }

      this._staticImageCanvas = result.canvas;
      this._staticSourceW = result.width;
      this._staticSourceH = result.height;

      const stage = document.getElementById('qruTabStage');
      if (stage && this._activeTab === 'scan') {
        this._renderScanTab(stage);
        if (window.lucide) window.lucide.createIcons({ nodes: [stage] });
      }

      this._ingestDetectedItems(result.items, { replace: !this._sweepMode, sourceLabel: 'รูปภาพ' });
      this._paintStaticCanvasAndAr();

      if (result.items.length > 0) {
        NEXUS.UI.toast(`ตรวจพบ ${result.items.length} QR Code พร้อมกัน! เลือกเปิดจากภาพหรือแผงขวาได้เลย`, 'success');
      } else {
        NEXUS.UI.toast('ไม่พบ QR Code ในรูปภาพนี้ ลองใช้ภาพที่คมชัดขึ้นหรือครอปใกล้ขึ้น', 'warning');
      }
    } catch (err) {
      NEXUS.UI.toast(err.message || 'ไม่สามารถอ่านรูปภาพนี้ได้', 'error');
    } finally {
      NEXUS.UI.hideLoading();
    }
  },

  async _fallbackBasicScan(canvas) {
    if (typeof window.jsQR !== 'function') return [];
    const ctx = canvas.getContext('2d', { willReadFrequently: true });
    const imgData = ctx.getImageData(0, 0, canvas.width, canvas.height);
    const code = window.jsQR(imgData.data, canvas.width, canvas.height, { inversionAttempts: 'attemptBoth' });
    if (!code || !code.data) return [];
    const data = String(code.data).trim();
    return [{
      index: 1,
      uid: 'qr_fb_1',
      data,
      format: 'qr_code',
      corners: [],
      box: { x: 0, y: 0, w: canvas.width, h: canvas.height, cx: canvas.width / 2, cy: canvas.height / 2 },
      engine: 'jsqr',
      labelThumbUrl: '',
      fetchedTitle: '',
      analysis: {
        kind: /^https?:\/\//i.test(data) ? 'url' : 'text',
        categoryLabel: /^https?:\/\//i.test(data) ? 'เว็บไซต์' : 'ข้อความ',
        icon: /^https?:\/\//i.test(data) ? 'globe' : 'file-text',
        color: '#1d4ed8',
        bg: 'rgba(29,78,216,0.12)',
        displayTitle: data.slice(0, 60),
        subtitle: data,
        security: { level: 'info', badge: 'ปกติ', reason: '' },
        parsed: { url: data },
        embedUrl: data
      }
    }];
  },

  /* ==================== 5. รวมผลลัพธ์ Multi-QR + วาดกรอบ AR นีออนแบบแตะจิ้มได้ ==================== */

  _ingestDetectedItems(newItems, { replace = false } = {}) {
    if (!Array.isArray(newItems)) return;

    let addedCount = 0;

    if (replace) {
      this._detectedItems = newItems.map((it, i) => Object.assign({}, it, { index: i + 1 }));
      this._selectedUids = new Set(this._detectedItems.map(it => it.uid));
      addedCount = this._detectedItems.length;
    } else {
      const map = new Map(this._detectedItems.map(it => [it.uid, it]));
      newItems.forEach(it => {
        if (!map.has(it.uid)) {
          map.set(it.uid, it);
          this._selectedUids.add(it.uid);
          addedCount++;
        } else {
          // อัปเดตพิกัด AR และภาพป้ายชื่อล่าสุด โดยเก็บ fetchedTitle เดิมไว้
          const prev = map.get(it.uid);
          map.set(it.uid, Object.assign({}, prev, {
            corners: it.corners,
            box: it.box,
            labelThumbUrl: prev.labelThumbUrl || it.labelThumbUrl
          }));
        }
      });
      const merged = Array.from(map.values());
      // จัดเรียงซ้าย→ขวา บน→ล่าง เมื่อมีมากกว่า 1 รายการ
      const sorted = (NEXUS.QR_ENGINE && typeof NEXUS.QR_ENGINE._sortSpatially === 'function' && !this._sweepMode)
        ? NEXUS.QR_ENGINE._sortSpatially(merged)
        : merged;
      this._detectedItems = sorted.map((it, i) => Object.assign({}, it, { index: i + 1 }));
    }

    // เสียงติ๊ง + สั่นเฉพาะเมื่อพบโค้ดใหม่จริง
    const brandNew = this._detectedItems.filter(it => !this._seenBeepUids.has(it.uid));
    if (brandNew.length > 0) {
      brandNew.forEach(it => this._seenBeepUids.add(it.uid));
      if (this._soundEnabled && NEXUS.QR_ENGINE) {
        NEXUS.QR_ENGINE.playLockBeep(this._detectedItems.length);
      }
      // บันทึกลงประวัติออฟไลน์ทันที
      if (NEXUS.QR_ENGINE) {
        NEXUS.QR_ENGINE.recordToHistory(brandNew);
      }
      // สั่งดึงชื่อหัวเว็บจริงเบื้องหลังสำหรับลิงก์ใหม่
      this._enrichUrlTitlesAsync(brandNew);
    }

    if (addedCount > 0 || replace) {
      this._refreshDeckDom();
    }
  },

  async _enrichUrlTitlesAsync(items) {
    if (!Array.isArray(items) || !NEXUS.API || typeof NEXUS.API.call !== 'function') return;

    const urlItems = items.filter(it => it.analysis && it.analysis.kind === 'url').slice(0, 6);
    for (const it of urlItems) {
      const url = it.data;
      if (this._metaTitleCache[url]) {
        it.fetchedTitle = this._metaTitleCache[url];
        this._updateSingleCardTitleDom(it.uid, it.fetchedTitle);
        continue;
      }

      // ข้ามการยิง meta สำหรับโดเมนที่มักไม่คืนชื่อหน้า (เช่น ลิงก์ไฟล์ดาวน์โหลดตรง)
      if (it.analysis.security && it.analysis.security.level === 'danger') continue;

      try {
        const res = await NEXUS.API.call('vault_fetch_meta', { url });
        const title = String((res && res.meta && res.meta.title) || '').trim();
        if (title && !/^https?:\/\//i.test(title) && title.toLowerCase() !== 'sign in - google accounts') {
          this._metaTitleCache[url] = title;
          const liveItem = this._detectedItems.find(x => x.uid === it.uid);
          if (liveItem) {
            liveItem.fetchedTitle = title;
            this._updateSingleCardTitleDom(it.uid, title);
            if (NEXUS.QR_ENGINE) NEXUS.QR_ENGINE.recordToHistory([liveItem]);
          }
        }
      } catch (e) {
        // ข้ามเงียบๆ
      }
    }
  },

  _updateSingleCardTitleDom(uid, title) {
    const titleEl = document.querySelector(`#qruDeckList [data-qru-card-title="${uid}"]`);
    if (titleEl && title) titleEl.textContent = title;
  },

  _paintStaticCanvasAndAr() {
    const staticCvs = document.getElementById('qruStaticCanvas');
    if (!staticCvs || !this._staticImageCanvas) return;

    staticCvs.width = this._staticImageCanvas.width;
    staticCvs.height = this._staticImageCanvas.height;
    const ctx = staticCvs.getContext('2d');
    ctx.drawImage(this._staticImageCanvas, 0, 0);

    // รอ 1 เฟรมให้ขนาด layout นิ่งก่อนวาดกรอบ AR
    requestAnimationFrame(() => {
      this._drawArOverlay(this._detectedItems, this._staticImageCanvas.width, this._staticImageCanvas.height);
    });
  },

  /**
   * คำนวณกรอบสี่เหลี่ยมจริงของภาพภายในกล่อง Viewport แบบ object-fit: contain
   */
  _computeContainRect(boxW, boxH, srcW, srcH) {
    if (!boxW || !boxH || !srcW || !srcH) return { ox: 0, oy: 0, rw: boxW, rh: boxH, sx: 1, sy: 1 };
    const boxRatio = boxW / boxH;
    const srcRatio = srcW / srcH;
    let rw = boxW, rh = boxH, ox = 0, oy = 0;

    if (srcRatio > boxRatio) {
      rw = boxW;
      rh = boxW / srcRatio;
      oy = (boxH - rh) / 2;
    } else {
      rh = boxH;
      rw = boxH * srcRatio;
      ox = (boxW - rw) / 2;
    }
    return { ox, oy, rw, rh, sx: rw / srcW, sy: rh / srcH };
  },

  _clearArCanvas() {
    const ar = document.getElementById('qruArCanvas');
    if (!ar) return;
    const ctx = ar.getContext('2d');
    ctx.clearRect(0, 0, ar.width, ar.height);
  },

  /**
   * วาดกรอบ AR นีออนรอบทุก QR Code พร้อมป้ายหมายเลข #1, #2, #3...
   */
  _drawArOverlay(items, srcW, srcH) {
    const ar = document.getElementById('qruArCanvas');
    const vp = document.getElementById('qruViewport');
    if (!ar || !vp) return;

    const rect = vp.getBoundingClientRect();
    const dpr = Math.min(2, window.devicePixelRatio || 1);
    const cw = Math.max(1, Math.round(rect.width));
    const ch = Math.max(1, Math.round(rect.height));

    if (ar.width !== Math.round(cw * dpr) || ar.height !== Math.round(ch * dpr)) {
      ar.width = Math.round(cw * dpr);
      ar.height = Math.round(ch * dpr);
    }

    const ctx = ar.getContext('2d');
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    ctx.clearRect(0, 0, cw, ch);

    if (!Array.isArray(items) || items.length === 0) return;

    const map = this._computeContainRect(cw, ch, srcW, srcH);
    this._lastRenderMap = { map, items };

    items.forEach(it => {
      if (!it.box || it.box.w <= 0) return;
      const isHighlighted = it.uid === this._activeHighlightUid;
      const isDanger = it.analysis && it.analysis.security && it.analysis.security.level === 'danger';
      const strokeColor = isDanger ? '#ef4444' : (isHighlighted ? '#fbbf24' : '#22c55e');
      const fillColor = isDanger
        ? 'rgba(239, 68, 68, 0.22)'
        : (isHighlighted ? 'rgba(251, 191, 36, 0.28)' : 'rgba(34, 197, 94, 0.18)');

      // วาดรูปหลายเหลี่ยม (Polygon) ตามมุมจริงของ QR
      ctx.save();
      ctx.beginPath();
      if (Array.isArray(it.corners) && it.corners.length >= 4) {
        it.corners.forEach((pt, idx) => {
          const px = map.ox + pt.x * map.sx;
          const py = map.oy + pt.y * map.sy;
          if (idx === 0) ctx.moveTo(px, py);
          else ctx.lineTo(px, py);
        });
        ctx.closePath();
      } else {
        ctx.rect(
          map.ox + it.box.x * map.sx,
          map.oy + it.box.y * map.sy,
          it.box.w * map.sx,
          it.box.h * map.sy
        );
      }

      ctx.fillStyle = fillColor;
      ctx.fill();
      ctx.lineWidth = isHighlighted ? 3.5 : 2.5;
      ctx.strokeStyle = strokeColor;
      ctx.shadowColor = strokeColor;
      ctx.shadowBlur = 10;
      ctx.stroke();
      ctx.restore();

      // วาดป้ายหมายเลข #1, #2, #3 บนมุมซ้ายบนของกรอบ AR
      const bx = map.ox + it.box.x * map.sx;
      const by = map.oy + it.box.y * map.sy;
      const badgeLabel = `#${it.index}`;
      ctx.save();
      ctx.font = '800 13px "Prompt", sans-serif';
      const tw = ctx.measureText(badgeLabel).width + 14;
      const th = 22;
      const rx = Math.max(4, Math.min(cw - tw - 4, bx));
      const ry = Math.max(4, by - th - 4);

      ctx.fillStyle = strokeColor;
      this._roundRect(ctx, rx, ry, tw, th, 6);
      ctx.fill();

      ctx.fillStyle = isHighlighted ? '#0f172a' : '#ffffff';
      ctx.textBaseline = 'middle';
      ctx.textAlign = 'center';
      ctx.fillText(badgeLabel, rx + tw / 2, ry + th / 2 + 0.5);
      ctx.restore();
    });
  },

  _roundRect(ctx, x, y, w, h, r) {
    ctx.beginPath();
    ctx.moveTo(x + r, y);
    ctx.arcTo(x + w, y, x + w, y + h, r);
    ctx.arcTo(x + w, y + h, x, y + h, r);
    ctx.arcTo(x, y + h, x, y, r);
    ctx.arcTo(x, y, x + w, y, r);
    ctx.closePath();
  },

  _handleArCanvasClick(e) {
    if (!this._lastRenderMap) return;
    const ar = e.currentTarget;
    const rect = ar.getBoundingClientRect();
    const clickX = e.clientX - rect.left;
    const clickY = e.clientY - rect.top;
    const { map, items } = this._lastRenderMap;

    for (const it of items) {
      if (!it.box) continue;
      const x1 = map.ox + it.box.x * map.sx - 10;
      const y1 = map.oy + it.box.y * map.sy - 26;
      const x2 = map.ox + (it.box.x + it.box.w) * map.sx + 10;
      const y2 = map.oy + (it.box.y + it.box.h) * map.sy + 10;

      if (clickX >= x1 && clickX <= x2 && clickY >= y1 && clickY <= y2) {
        this._activeHighlightUid = it.uid;
        if (this._staticImageCanvas) {
          this._drawArOverlay(this._detectedItems, this._staticImageCanvas.width, this._staticImageCanvas.height);
        }
        this._refreshDeckDom();
        const card = document.querySelector(`#qruDeckList [data-qru-card="${it.uid}"]`);
        if (card && typeof card.scrollIntoView === 'function') {
          card.scrollIntoView({ behavior: 'smooth', block: 'nearest' });
        }
        NEXUS.UI.toast(`เลือก QR #${it.index}: ${it.fetchedTitle || (it.analysis && it.analysis.displayTitle) || ''}`, 'info');
        return;
      }
    }
  },

  /* ==================== 6. Render & Bind แผง Multi-QR Action Deck ==================== */

  _refreshDeckDom() {
    const titleEl = document.getElementById('qruDeckTitle');
    const tabBadge = document.getElementById('qruTabScanBadge');
    const btnSelAll = document.getElementById('qruBtnSelectAll');
    const btnClear = document.getElementById('qruBtnClearHits');
    const listWrap = document.getElementById('qruDeckList');
    const batchBar = document.getElementById('qruBatchBar');

    const count = this._detectedItems.length;
    if (titleEl) titleEl.textContent = `ผลลัพธ์ที่ตรวจพบ (${count})`;
    if (tabBadge) {
      tabBadge.textContent = String(count);
      tabBadge.classList.toggle('hidden', count === 0);
    }
    if (btnSelAll) {
      btnSelAll.classList.toggle('hidden', count === 0);
      btnSelAll.textContent = this._selectedUids.size === count && count > 0 ? 'ยกเลิกเลือก' : 'เลือกทั้งหมด';
    }
    if (btnClear) btnClear.classList.toggle('hidden', count === 0);

    if (listWrap) {
      listWrap.innerHTML = this._renderDeckListHtml();
      this._bindDeckEvents(listWrap.parentElement);
      if (window.lucide) window.lucide.createIcons({ nodes: [listWrap] });
    }
    if (batchBar) {
      batchBar.classList.toggle('hidden', count === 0);
      batchBar.innerHTML = this._renderBatchBarHtml();
      this._bindBatchBarEvents(batchBar);
      if (window.lucide) window.lucide.createIcons({ nodes: [batchBar] });
    }
  },

  _renderDeckListHtml() {
    const esc = NEXUS.UI.escapeHtml;
    if (this._detectedItems.length === 0) {
      return `
        <div class="empty-state" style="padding:26px 12px;">
          <i data-lucide="qr-code" style="width:36px;height:36px;color:var(--text-muted);opacity:0.65;"></i>
          <div style="font-weight:700;font-size:0.9rem;margin-top:6px;">รอตรวจจับ QR Code</div>
          <p class="text-xs text-muted" style="margin:4px 0 0;">
            เมื่อสแกนโปสเตอร์ที่มีหลาย QR โค้ดทั้งหมดจะเรียงลำดับ #1, #2, #3 ซ้าย→ขวา ขึ้นมาให้คุณเลือกเปิดหรือจัดการยกชุดที่นี่
          </p>
        </div>
      `;
    }

    return this._detectedItems.map(it => {
      const an = it.analysis || {};
      const sec = an.security || { level: 'info', badge: 'ปกติ', reason: '' };
      const checked = this._selectedUids.has(it.uid);
      const isHighlight = it.uid === this._activeHighlightUid;
      const isDanger = sec.level === 'danger';
      const titleText = it.fetchedTitle || an.displayTitle || it.data;
      const engineTag = it.engine === 'native' ? 'GPU' : (it.engine === 'wasm' ? 'WASM' : 'Deep');

      // ปุ่มการทำงานเฉพาะตามประเภท Payload
      let primaryActionsHtml = '';
      if (an.kind === 'url') {
        primaryActionsHtml = `
          <button type="button" class="btn ${isDanger ? 'btn-danger' : 'btn-primary'} btn-sm" data-qru-open-url="${esc(it.uid)}" style="font-size:0.74rem;padding:4px 10px;">
            <i data-lucide="external-link"></i> ${isDanger ? 'ตรวจสอบก่อนเปิด' : 'เปิดลิงก์'}
          </button>
          <button type="button" class="btn btn-outline btn-sm" data-qru-preview="${esc(it.uid)}" style="font-size:0.74rem;padding:4px 9px;">
            <i data-lucide="eye"></i> พรีวิวเว็บ
          </button>
        `;
      } else if (an.kind === 'wifi') {
        primaryActionsHtml = `
          <button type="button" class="btn btn-primary btn-sm" data-qru-copy-wifi="${esc(it.uid)}" style="font-size:0.74rem;padding:4px 10px;">
            <i data-lucide="key-round"></i> คัดลอกรหัส Wi-Fi
          </button>
        `;
      } else if (an.kind === 'promptpay') {
        primaryActionsHtml = `
          <button type="button" class="btn btn-primary btn-sm" data-qru-copy-pp="${esc(it.uid)}" style="font-size:0.74rem;padding:4px 10px;">
            <i data-lucide="banknote"></i> คัดลอกพร้อมเพย์
          </button>
        `;
      } else if (an.kind === 'calendar' && NEXUS.RBAC && NEXUS.RBAC.canAccessApp('calendar')) {
        primaryActionsHtml = `
          <button type="button" class="btn btn-primary btn-sm" data-qru-add-cal="${esc(it.uid)}" style="font-size:0.74rem;padding:4px 10px;">
            <i data-lucide="calendar-plus"></i> เพิ่มลงปฏิทิน
          </button>
        `;
      } else if (an.kind === 'tel' && an.parsed && an.parsed.phone) {
        primaryActionsHtml = `
          <a href="tel:${esc(an.parsed.phone)}" class="btn btn-primary btn-sm" style="font-size:0.74rem;padding:4px 10px;">
            <i data-lucide="phone"></i> โทรออก
          </a>
        `;
      }

      return `
        <article class="qru-hit-card ${isHighlight ? 'is-highlighted' : ''} ${isDanger ? 'is-danger' : ''}" data-qru-card="${esc(it.uid)}" style="--hit-color:${esc(an.color || '#1d4ed8')};">
          <div class="qru-hit-top">
            <input type="checkbox" data-qru-sel="${esc(it.uid)}" ${checked ? 'checked' : ''} style="margin-top:4px;cursor:pointer;" />
            <span class="qru-hit-num">#${it.index}</span>
            <div style="flex:1;min-width:0;">
              <div style="display:flex;align-items:center;gap:5px;flex-wrap:wrap;margin-bottom:3px;">
                <span class="badge badge-muted" style="font-size:0.68rem;">${esc(an.categoryLabel || 'QR')}</span>
                <span class="qru-shield-pill lvl-${esc(sec.level)}" title="${esc(sec.reason || '')}">${esc(sec.badge)}</span>
                <span class="text-xs text-muted" style="margin-left:auto;font-size:0.66rem;">${engineTag}</span>
              </div>
              <div class="qru-hit-title" data-qru-card-title="${esc(it.uid)}">${esc(titleText)}</div>
              <div class="qru-hit-sub">${esc(an.subtitle || it.data)}</div>
            </div>
          </div>

          ${it.labelThumbUrl ? `
            <div class="qru-hit-label-crop" data-qru-zoom-label="${esc(it.uid)}" title="ป้ายข้อความเหนือ QR บนโปสเตอร์ (แตะเพื่อขยาย)">
              <img src="${it.labelThumbUrl}" alt="ป้ายชื่อ QR #${it.index}" />
            </div>
          ` : ''}

          ${(isDanger || sec.level === 'warn') ? `
            <div class="qru-warn-box">
              <strong>${isDanger ? '🚨 เตือนภัย Quishing:' : '⚠️ ข้อควรระวัง:'}</strong> ${esc(sec.reason)}
            </div>
          ` : ''}

          <div class="qru-hit-actions">
            ${primaryActionsHtml}
            <button type="button" class="btn btn-outline btn-sm" data-qru-copy="${esc(it.uid)}" style="font-size:0.74rem;padding:4px 9px;">
              <i data-lucide="copy"></i> คัดลอก
            </button>
            <button type="button" class="btn btn-outline btn-sm" data-qru-beam="${esc(it.uid)}" style="font-size:0.74rem;padding:4px 9px;" title="ส่งขึ้น Cloud Clipboard ไปเปิดบนคอมทันที">
              <i data-lucide="laptop"></i> ยิงขึ้นคอม
            </button>
          </div>
        </article>
      `;
    }).join('');
  },

  _renderBatchBarHtml() {
    const selItems = this._getSelectedItems();
    const selCount = selItems.length;
    const selUrls = selItems.filter(it => it.analysis && it.analysis.kind === 'url');
    const isImp = NEXUS.AUTH && NEXUS.AUTH.isImpersonating();

    return `
      <span class="text-xs text-muted" style="font-weight:700;width:100%;">
        จัดการยกชุด (เลือกไว้ ${selCount}/${this._detectedItems.length} รายการ):
      </span>
      <button type="button" id="qruBatchOpen" class="btn btn-primary btn-sm" style="font-size:0.74rem;padding:5px 10px;" ${selUrls.length === 0 ? 'disabled' : ''}>
        <i data-lucide="external-link"></i> เปิดที่เลือก (${selUrls.length})
      </button>
      <button type="button" id="qruBatchBeam" class="btn btn-gold btn-sm" style="font-size:0.74rem;padding:5px 10px;" ${selCount === 0 || isImp ? 'disabled' : ''}>
        <i data-lucide="laptop"></i> ยิงขึ้นคอม
      </button>
      <button type="button" id="qruBatchLine" class="btn btn-outline btn-sm" style="font-size:0.74rem;padding:5px 10px;" ${selCount === 0 ? 'disabled' : ''}>
        <i data-lucide="send"></i> ก๊อปส่ง LINE
      </button>
      <button type="button" id="qruBatchVault" class="btn btn-outline btn-sm" style="font-size:0.74rem;padding:5px 10px;" ${selUrls.length === 0 || isImp ? 'disabled' : ''}>
        <i data-lucide="folder-plus"></i> เก็บ Vault
      </button>
      <button type="button" id="qruBatchToSheet" class="btn btn-outline btn-sm" style="font-size:0.74rem;padding:5px 10px;" ${selCount === 0 ? 'disabled' : ''}>
        <i data-lucide="printer"></i> ทำแผ่นรวม A4
      </button>
    `;
  },

  _bindDeckEvents(scope) {
    if (!scope) return;
    const listWrap = scope.querySelector('#qruDeckList');
    if (listWrap) {
      listWrap.querySelectorAll('[data-qru-sel]').forEach(chk => {
        chk.addEventListener('change', () => {
          const uid = chk.getAttribute('data-qru-sel');
          if (chk.checked) this._selectedUids.add(uid);
          else this._selectedUids.delete(uid);
          const bar = document.getElementById('qruBatchBar');
          if (bar) {
            bar.innerHTML = this._renderBatchBarHtml();
            this._bindBatchBarEvents(bar);
            if (window.lucide) window.lucide.createIcons({ nodes: [bar] });
          }
        });
      });

      listWrap.querySelectorAll('[data-qru-zoom-label]').forEach(box => {
        box.addEventListener('click', () => {
          const it = this._findDetected(box.getAttribute('data-qru-zoom-label'));
          if (it && it.labelThumbUrl) {
            NEXUS.UI.openLightbox(it.labelThumbUrl, `ป้ายข้อความเหนือ QR #${it.index}`);
          }
        });
      });

      listWrap.querySelectorAll('[data-qru-open-url]').forEach(btn => {
        btn.addEventListener('click', () => {
          const it = this._findDetected(btn.getAttribute('data-qru-open-url'));
          if (!it) return;
          if (it.analysis && it.analysis.security && it.analysis.security.level === 'danger') {
            this._openDangerConfirmDrawer(it);
          } else {
            window.open(it.data, '_blank', 'noopener,noreferrer');
          }
        });
      });

      listWrap.querySelectorAll('[data-qru-preview]').forEach(btn => {
        btn.addEventListener('click', () => {
          const it = this._findDetected(btn.getAttribute('data-qru-preview'));
          if (!it) return;
          this._currentText = it.data;
          this._switchTab('bridge');
        });
      });

      listWrap.querySelectorAll('[data-qru-copy]').forEach(btn => {
        btn.addEventListener('click', () => {
          const it = this._findDetected(btn.getAttribute('data-qru-copy'));
          if (it) NEXUS.UI.copyText(it.data, `คัดลอก QR #${it.index} เรียบร้อยแล้ว`);
        });
      });

      listWrap.querySelectorAll('[data-qru-copy-wifi]').forEach(btn => {
        btn.addEventListener('click', () => {
          const it = this._findDetected(btn.getAttribute('data-qru-copy-wifi'));
          const pass = it && it.analysis && it.analysis.parsed ? it.analysis.parsed.password : '';
          if (pass) NEXUS.UI.copyText(pass, `คัดลอกรหัสผ่าน Wi-Fi "${it.analysis.parsed.ssid}" แล้ว`);
          else NEXUS.UI.toast('เครือข่าย Wi-Fi นี้ไม่มีรหัสผ่าน', 'info');
        });
      });

      listWrap.querySelectorAll('[data-qru-copy-pp]').forEach(btn => {
        btn.addEventListener('click', () => {
          const it = this._findDetected(btn.getAttribute('data-qru-copy-pp'));
          const target = it && it.analysis && it.analysis.parsed ? it.analysis.parsed.targetVal : '';
          NEXUS.UI.copyText(target || (it ? it.data : ''), 'คัดลอกข้อมูลพร้อมเพย์แล้ว');
        });
      });

      listWrap.querySelectorAll('[data-qru-add-cal]').forEach(btn => {
        btn.addEventListener('click', () => {
          const it = this._findDetected(btn.getAttribute('data-qru-add-cal'));
          const ev = it && it.analysis && it.analysis.parsed;
          if (!ev) return;
          this.stopCamera();
          NEXUS.UI.closeModal();
          if (NEXUS.MOD_CALENDAR && typeof NEXUS.MOD_CALENDAR.openEventModal === 'function') {
            NEXUS.MOD_CALENDAR.openEventModal(null, {
              title: ev.title || 'นัดหมายจาก QR',
              date: ev.date || NEXUS.MOD_CALENDAR.todayYmd(),
              startTime: ev.startTime || '09:00',
              endTime: ev.endTime || '10:00',
              location: ev.location || ''
            });
          }
        });
      });

      listWrap.querySelectorAll('[data-qru-beam]').forEach(btn => {
        btn.addEventListener('click', () => {
          const it = this._findDetected(btn.getAttribute('data-qru-beam'));
          if (it) this._beamItemsToPc([it]);
        });
      });
    }

    const batchBar = scope.querySelector('#qruBatchBar');
    if (batchBar) this._bindBatchBarEvents(batchBar);
  },

  _bindBatchBarEvents(bar) {
    const bind = (sel, fn) => {
      const el = bar.querySelector(sel);
      if (el) el.addEventListener('click', fn);
    };

    bind('#qruBatchOpen', () => {
      const urls = this._getSelectedItems().filter(it => it.analysis && it.analysis.kind === 'url');
      if (urls.length === 0) return;

      const safeUrls = urls.filter(it => !(it.analysis.security && it.analysis.security.level === 'danger'));
      if (safeUrls.length < urls.length) {
        NEXUS.UI.toast('ระบบข้ามลิงก์ที่ตรวจพบความเสี่ยงสูงอัตโนมัติ (กรุณากดตรวจสอบรายอัน)', 'warning');
      }
      if (safeUrls.length === 0) return;

      let blocked = 0;
      safeUrls.forEach(it => {
        const w = window.open(it.data, '_blank', 'noopener,noreferrer');
        if (!w) blocked++;
      });

      if (blocked > 0) {
        NEXUS.UI.toast(`เปิดแล้ว ${safeUrls.length - blocked}/${safeUrls.length} แท็บ (เบราว์เซอร์บล็อก Pop-up หลายแท็บ — กดเปิดทีละใบหรืออนุญาต Pop-up)`, 'warning');
      } else {
        NEXUS.UI.toast(`เปิด ${safeUrls.length} ลิงก์พร้อมกันเรียบร้อยแล้ว`, 'success');
      }
    });

    bind('#qruBatchBeam', () => {
      this._beamItemsToPc(this._getSelectedItems());
    });

    bind('#qruBatchLine', () => {
      const sel = this._getSelectedItems();
      if (sel.length === 0) return;
      const lines = [`📌 สรุปรายการจาก QR Code (${sel.length} รายการ)`];
      sel.forEach((it, idx) => {
        const title = it.fetchedTitle || (it.analysis && it.analysis.displayTitle) || `รายการที่ ${idx + 1}`;
        lines.push(`${idx + 1}. ${title}`);
        lines.push(`   ${it.data}`);
      });
      NEXUS.UI.copyText(lines.join('\n'), `คัดลอกครบ ${sel.length} รายการพร้อมส่ง LINE แล้ว`);
    });

    bind('#qruBatchVault', () => this._batchSaveToSmartVault());

    bind('#qruBatchToSheet', () => {
      const sel = this._getSelectedItems();
      if (sel.length === 0) return;
      this._sheetItems = sel.map(it => ({
        label: (it.fetchedTitle || (it.analysis && it.analysis.displayTitle) || `รายการ #${it.index}`).slice(0, 60),
        url: it.data
      }));
      this._switchTab('sheet');
      NEXUS.UI.toast(`ส่ง ${sel.length} รายการเข้าตัวสร้างแผ่นรวม QR (A4) แล้ว`, 'success');
    });
  },

  _openDangerConfirmDrawer(item) {
    const esc = NEXUS.UI.escapeHtml;
    const sec = (item.analysis && item.analysis.security) || {};
    NEXUS.UI.openPreview(
      '🚨 ตรวจพบลิงก์เสี่ยงอันตราย (Quishing Shield)',
      `QR #${item.index} • ${sec.badge || 'ความเสี่ยงสูง'}`,
      `
        <div class="card" style="border-left:4px solid #dc2626;background:rgba(220,38,38,0.06);padding:14px;">
          <strong style="color:#b91c1c;">คำเตือนความปลอดภัย:</strong>
          <p class="text-sm" style="margin:6px 0 0;">${esc(sec.reason || 'ลิงก์นี้อาจไม่ปลอดภัย')}</p>
        </div>
        <div class="card" style="padding:12px;margin-top:10px;">
          <div class="text-xs text-muted" style="margin-bottom:4px;">URL ปลายทางจริง:</div>
          <code style="word-break:break-all;font-size:0.84rem;">${esc(item.data)}</code>
        </div>
        <div style="display:flex;gap:8px;margin-top:14px;flex-wrap:wrap;">
          <button type="button" class="btn btn-primary btn-sm" onclick="NEXUS.UI.closePreview()">ยกเลิก (ปลอดภัย)</button>
          <a href="${esc(item.data)}" target="_blank" rel="noopener noreferrer" class="btn btn-danger btn-sm">ยืนยันเปิดลิงก์นี้ด้วยความระมัดระวัง</a>
        </div>
      `,
      ''
    );
  },

  async _beamItemsToPc(items) {
    if (!Array.isArray(items) || items.length === 0) return;
    if (NEXUS.AUTH && NEXUS.AUTH.isImpersonating()) {
      return NEXUS.UI.toast('ไม่สามารถยิงเข้าคลิปบอร์ดในโหมดจำลองมุมมองได้', 'error');
    }

    const payloadText = items.length === 1
      ? items[0].data
      : items.map((it, i) => `${i + 1}. ${it.fetchedTitle || (it.analysis && it.analysis.displayTitle) || ''}\n${it.data}`).join('\n\n');

    if (!NEXUS.STATE.settings) NEXUS.STATE.settings = {};
    NEXUS.STATE.settings.scratchpad = payloadText;

    try {
      NEXUS.UI.showLoading('กำลังยิงลิงก์ขึ้น Cloud Clipboard (Beam-to-PC)...');
      await NEXUS.API.call('personal_settings_save', { key: 'scratchpad', value: payloadText });
      if (NEXUS.APP && NEXUS.APP.saveLocalCache) NEXUS.APP.saveLocalCache();
      NEXUS.UI.toast(`⚡ ยิง ${items.length} รายการขึ้นจอคอม (Cloud Clipboard) เรียบร้อยแล้ว!`, 'success');
    } catch (err) {
      NEXUS.UI.copyText(payloadText, 'ซิงก์ไม่สำเร็จ — คัดลอกลงคลิปบอร์ดเครื่องนี้ให้แทนแล้ว');
    } finally {
      NEXUS.UI.hideLoading();
    }
  },

  async _batchSaveToSmartVault() {
    const urls = this._getSelectedItems().filter(it => it.analysis && it.analysis.kind === 'url');
    if (urls.length === 0) return;
    if (NEXUS.AUTH && NEXUS.AUTH.isImpersonating()) {
      return NEXUS.UI.toast('ไม่สามารถบันทึกในโหมดจำลองมุมมองได้', 'error');
    }

    try {
      NEXUS.UI.showLoading(`กำลังเก็บ ${urls.length} ลิงก์เข้า Smart Vault...`);
      let okCount = 0;
      for (const it of urls) {
        const title = it.fetchedTitle || (it.analysis && it.analysis.displayTitle) || this._extractHost(it.data);
        const res = await NEXUS.API.call('vault_create', {
          title,
          category: 'ลิงก์และแหล่งข้อมูล',
          summary: `สแกนจาก Multi-QR ULTRA (${(it.analysis && it.analysis.categoryLabel) || 'ลิงก์'})`,
          scope: 'all',
          tags: ['QR-Scan', (it.analysis && it.analysis.categoryLabel) || 'ลิงก์'],
          pinned: false,
          type: 'link',
          url: it.data
        });
        if (res && res.item) {
          if (!Array.isArray(NEXUS.STATE.vaultItems)) NEXUS.STATE.vaultItems = [];
          NEXUS.STATE.vaultItems.unshift(res.item);
          okCount++;
        }
      }
      if (NEXUS.APP && NEXUS.APP.saveLocalCache) NEXUS.APP.saveLocalCache();
      NEXUS.UI.toast(`📁 บันทึกเข้า Smart Vault สำเร็จ ${okCount}/${urls.length} รายการ`, 'success');
    } catch (err) {
      NEXUS.UI.toast(err.message || 'บันทึกเข้า Smart Vault ไม่สำเร็จ', 'error');
    } finally {
      NEXUS.UI.hideLoading();
    }
  },

  /* ==================== 7. แท็บที่ 2: สะพาน 2 ทาง (Link ↔ Branded QR ↔ Live Web Preview) ==================== */

  _renderBridgeTab(stage) {
    const esc = NEXUS.UI.escapeHtml;
    const initialVal = this._currentText || '';
    const portals = Array.isArray(NEXUS.STATE && NEXUS.STATE.portalItems) ? NEXUS.STATE.portalItems : [];

    stage.innerHTML = `
      <div class="qrb-layout">
        <div class="qrb-left">
          <div class="form-group">
            <div style="display:flex;align-items:center;justify-content:space-between;gap:8px;flex-wrap:wrap;">
              <label for="qrbUrlInput">ลิงก์เว็บไซต์หรือข้อความ (สร้าง QR + พรีวิวทันที)</label>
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
                placeholder="วางลิงก์ https://... หรือข้อความเพื่อสร้าง QR Code"
                autocomplete="off"
              />
              <button type="button" id="qrbBtnClear" class="btn-icon-sm" title="ล้างช่องข้อความ">
                <i data-lucide="eraser"></i>
              </button>
            </div>
          </div>

          <div class="form-group" style="margin-bottom:0;">
            <label for="qrbCaptionInput">ชื่อหัวข้อใต้ภาพ QR (สำหรับดาวน์โหลด .PNG — เว้นว่างได้)</label>
            <input type="text" id="qrbCaptionInput" class="form-control" placeholder="เช่น สมัครรับทุนการศึกษา / แบบฟอร์มลงทะเบียน" />
          </div>

          <div id="qrbShieldInline"></div>

          <div class="qrb-qr-panel">
            <div id="qrbQrCanvasBox" class="qrb-qr-box"></div>
            <div class="qrb-qr-actions">
              <button type="button" id="qrbBtnCopy" class="btn btn-outline btn-sm" disabled>
                <i data-lucide="copy"></i> คัดลอกลิงก์
              </button>
              <button type="button" id="qrbBtnDownloadQr" class="btn btn-primary btn-sm" disabled>
                <i data-lucide="download"></i> โหลด QR (.PNG คมชัด)
              </button>
              <button type="button" id="qrbBtnSavePortal" class="btn btn-gold btn-sm" disabled>
                <i data-lucide="bookmark-plus"></i> บันทึกลงศูนย์รวมระบบ
              </button>
            </div>
          </div>
        </div>

        <div class="qrb-right">
          <div class="qrb-preview-bar">
            <div style="display:flex;align-items:center;gap:8px;min-width:0;flex:1;">
              <i data-lucide="globe" style="color:var(--navy-800);"></i>
              <span id="qrbPreviewHost" class="text-sm" style="font-weight:600;white-space:nowrap;overflow:hidden;text-overflow:ellipsis;">พรีวิวหน้าเว็บไซต์</span>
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

          <div id="qrbPreviewStage" class="qrb-preview-stage"></div>
        </div>
      </div>
    `;

    this._bindBridgeTabEvents(stage);
    this._applyBridgeValue(initialVal, { forceNormalize: false });
  },

  _bindBridgeTabEvents(stage) {
    const inputEl = stage.querySelector('#qrbUrlInput');
    const portalPick = stage.querySelector('#qrbPortalPick');
    const btnClear = stage.querySelector('#qrbBtnClear');
    const btnCopy = stage.querySelector('#qrbBtnCopy');
    const btnDl = stage.querySelector('#qrbBtnDownloadQr');
    const btnSave = stage.querySelector('#qrbBtnSavePortal');
    const btnReload = stage.querySelector('#qrbBtnReloadFrame');

    if (inputEl) {
      inputEl.addEventListener('input', () => {
        clearTimeout(this._debounceTimer);
        this._debounceTimer = setTimeout(() => this._applyBridgeValue(inputEl.value.trim()), 280);
      });
      inputEl.addEventListener('keydown', (e) => {
        if (e.key === 'Enter') {
          e.preventDefault();
          clearTimeout(this._debounceTimer);
          this._applyBridgeValue(inputEl.value.trim(), { forceNormalize: true });
        }
      });
    }

    if (portalPick) {
      portalPick.addEventListener('change', () => {
        const url = portalPick.value;
        if (!url) return;
        const opt = portalPick.options[portalPick.selectedIndex];
        const capInp = document.getElementById('qrbCaptionInput');
        if (capInp && opt) capInp.value = opt.textContent.trim();
        if (inputEl) inputEl.value = url;
        this._applyBridgeValue(url);
        portalPick.value = '';
      });
    }

    if (btnClear) {
      btnClear.addEventListener('click', () => {
        if (inputEl) { inputEl.value = ''; inputEl.focus(); }
        this._applyBridgeValue('');
      });
    }
    if (btnCopy) btnCopy.addEventListener('click', () => this._currentText && NEXUS.UI.copyText(this._currentText, 'คัดลอกลิงก์แล้ว'));
    if (btnDl) btnDl.addEventListener('click', () => this._downloadBrandedQrPng());
    if (btnSave) btnSave.addEventListener('click', () => this._sendToWebPortal());
    if (btnReload) {
      btnReload.addEventListener('click', () => {
        const ifr = document.getElementById('qrbLiveIframe');
        if (ifr) ifr.src = ifr.src;
      });
    }

    stage.querySelectorAll('[data-qrb-device]').forEach(btn => {
      btn.addEventListener('click', () => {
        this._previewDevice = btn.getAttribute('data-qrb-device') || 'desktop';
        stage.querySelectorAll('[data-qrb-device]').forEach(b => b.classList.toggle('active', b === btn));
        const wrap = document.getElementById('qrbFrameOuter');
        if (wrap) wrap.classList.toggle('is-mobile', this._previewDevice === 'mobile');
      });
    });
  },

  _applyBridgeValue(rawValue, opts = {}) {
    let val = String(rawValue || '').trim();
    if (opts.forceNormalize && val && !/^https?:\/\//i.test(val) && /^[a-z0-9.-]+\.[a-z]{2,}/i.test(val)) {
      val = 'https://' + val;
      const inp = document.getElementById('qrbUrlInput');
      if (inp) inp.value = val;
    }

    this._currentText = val;
    const isUrl = /^https?:\/\//i.test(val);
    const analysis = (val && NEXUS.QR_ENGINE) ? NEXUS.QR_ENGINE.analyzePayload(val) : null;

    const btnCopy = document.getElementById('qrbBtnCopy');
    const btnDl = document.getElementById('qrbBtnDownloadQr');
    const btnSave = document.getElementById('qrbBtnSavePortal');
    const btnReload = document.getElementById('qrbBtnReloadFrame');
    const btnOpenTab = document.getElementById('qrbBtnOpenTab');
    const hostEl = document.getElementById('qrbPreviewHost');
    const shieldEl = document.getElementById('qrbShieldInline');

    if (btnCopy) btnCopy.disabled = !val;
    if (btnDl) btnDl.disabled = !val;
    if (btnSave) btnSave.disabled = !isUrl || (NEXUS.AUTH && NEXUS.AUTH.isImpersonating());
    if (btnReload) btnReload.disabled = !isUrl;
    if (btnOpenTab) {
      btnOpenTab.classList.toggle('hidden', !isUrl);
      if (isUrl) btnOpenTab.href = val;
    }
    if (hostEl) hostEl.textContent = isUrl ? this._extractHost(val) : (val ? 'ข้อมูลข้อความ / รหัส' : 'พรีวิวหน้าเว็บไซต์');

    if (shieldEl) {
      if (analysis && analysis.security) {
        const s = analysis.security;
        shieldEl.innerHTML = `<div class="qru-shield-pill lvl-${NEXUS.UI.escapeHtml(s.level)}" style="padding:5px 10px;font-size:0.74rem;">${NEXUS.UI.escapeHtml(s.badge)} — ${NEXUS.UI.escapeHtml(s.reason)}</div>`;
      } else {
        shieldEl.innerHTML = '';
      }
    }

    // วาด QR
    const box = document.getElementById('qrbQrCanvasBox');
    if (box) {
      if (!val) {
        box.innerHTML = `<div class="text-xs text-muted" style="text-align:center;padding:12px;">วางลิงก์หรือเลือกจากศูนย์รวมระบบ<br/>เพื่อสร้างรหัส QR ที่นี่</div>`;
      } else if (typeof window.QRCode === 'function') {
        box.innerHTML = '';
        try {
          new window.QRCode(box, {
            text: val,
            width: 184,
            height: 184,
            colorDark: '#0f2544',
            colorLight: '#ffffff',
            correctLevel: window.QRCode.CorrectLevel ? window.QRCode.CorrectLevel.M : 0
          });
        } catch (err) {
          box.innerHTML = `<div class="text-xs text-muted">ข้อความยาวเกินกว่าจะสร้างเป็น QR Code</div>`;
        }
      }
    }

    // วาดพรีวิวเว็บ
    const previewStage = document.getElementById('qrbPreviewStage');
    if (previewStage) {
      const esc = NEXUS.UI.escapeHtml;
      if (!val) {
        previewStage.innerHTML = `
          <div class="qrb-preview-empty">
            <i data-lucide="globe" style="width:42px;height:42px;color:var(--text-muted);opacity:0.55;"></i>
            <div style="font-weight:700;margin-top:8px;">พร้อมแสดงพรีวิวหน้าเว็บและ QR Code คู่กัน</div>
          </div>
        `;
        if (window.lucide) window.lucide.createIcons({ nodes: [previewStage] });
      } else if (!isUrl) {
        previewStage.innerHTML = `
          <div class="qrb-text-result">
            <span class="badge badge-gold" style="align-self:flex-start;">${esc((analysis && analysis.categoryLabel) || 'ผลลัพธ์แบบข้อความ')}</span>
            <pre class="qrb-text-box">${esc(val)}</pre>
          </div>
        `;
      } else {
        const embedUrl = NEXUS.QR_ENGINE ? NEXUS.QR_ENGINE.toEmbedUrl(val) : val;
        previewStage.innerHTML = `
          <div id="qrbFrameOuter" class="qrb-frame-outer ${this._previewDevice === 'mobile' ? 'is-mobile' : ''}">
            <iframe id="qrbLiveIframe" src="${esc(embedUrl)}" title="Web Preview" allow="clipboard-write" allowfullscreen></iframe>
          </div>
          <div class="qrb-preview-foot text-xs text-muted">
            หากเว็บปลายทางป้องกันการแสดงผลในกรอบ ให้กดปุ่ม <strong>"เปิดแท็บใหม่"</strong> มุมขวาบน
          </div>
        `;
      }
    }
  },

  _downloadBrandedQrPng() {
    const box = document.getElementById('qrbQrCanvasBox');
    if (!box) return;
    const srcCvs = box.querySelector('canvas');
    const srcImg = box.querySelector('img');
    const source = (srcCvs && srcCvs.width > 0) ? srcCvs : ((srcImg && srcImg.complete) ? srcImg : null);
    if (!source) return NEXUS.UI.toast('ยังไม่มีภาพ QR Code ให้ดาวน์โหลด', 'error');

    const caption = String((document.getElementById('qrbCaptionInput') || {}).value || '').trim();
    const out = document.createElement('canvas');
    const qrSz = 560;
    const pad = 64;
    const extraH = caption ? 92 : 44;
    out.width = qrSz + pad * 2;
    out.height = qrSz + pad + extraH;

    const ctx = out.getContext('2d');
    ctx.fillStyle = '#ffffff';
    ctx.fillRect(0, 0, out.width, out.height);
    ctx.fillStyle = '#0f2544';
    ctx.fillRect(0, 0, out.width, 12);
    ctx.fillStyle = '#d97706';
    ctx.fillRect(0, 12, out.width, 4);

    ctx.imageSmoothingEnabled = false;
    ctx.drawImage(source, pad, pad, qrSz, qrSz);

    if (caption) {
      ctx.imageSmoothingEnabled = true;
      ctx.font = '700 28px "Prompt", "Sarabun", sans-serif';
      ctx.fillStyle = '#0f2544';
      ctx.textAlign = 'center';
      ctx.fillText(caption.slice(0, 36), out.width / 2, pad + qrSz + 46);
    }

    const safeName = (caption || this._extractHost(this._currentText)).replace(/[^\wก-๙-]+/g, '_').slice(0, 42) || 'nexus_qr';
    const a = document.createElement('a');
    a.href = out.toDataURL('image/png');
    a.download = `QR_${safeName}.png`;
    a.click();
    NEXUS.UI.toast('ดาวน์โหลดภาพ QR Code (.PNG) ความละเอียดสูงเรียบร้อย', 'success');
  },

  _sendToWebPortal() {
    const url = this._currentText;
    if (!/^https?:\/\//i.test(url)) return;
    if (!NEXUS.MOD_PORTAL || typeof NEXUS.MOD_PORTAL.openFormModal !== 'function') {
      return NEXUS.UI.toast('ยังไม่พบโมดูลศูนย์รวมระบบ (js/11_mod_portal.js)', 'error');
    }

    const hostTitle = this._extractHost(url).split('/')[0];
    this.stopCamera();
    NEXUS.UI.closeModal();
    if (NEXUS.APP) NEXUS.APP.navigate('portal');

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

  /* ==================== 8. แท็บที่ 3: ตัวสร้างแผ่นรวมหลาย QR (A4 Multi-QR Sheet) ==================== */

  _renderSheetTab(stage) {
    const esc = NEXUS.UI.escapeHtml;

    stage.innerHTML = `
      <div style="display:flex;flex-direction:column;gap:12px;">
        <div class="card" style="padding:12px 14px;background:var(--bg-subtle);display:flex;flex-direction:column;gap:10px;">
          <div class="form-row">
            <div class="form-group" style="margin-bottom:0;">
              <label for="qruSheetTitle">หัวข้อโปสเตอร์ / แผ่นรวม QR</label>
              <input type="text" id="qruSheetTitle" value="${esc(this._sheetTitle)}" placeholder="เช่น ศูนย์รวม QR Code โครงการ..." />
            </div>
            <div class="form-group" style="margin-bottom:0;">
              <label for="qruSheetSub">คำอธิบายรอง</label>
              <input type="text" id="qruSheetSub" value="${esc(this._sheetSub)}" placeholder="เช่น สแกนเพื่อเข้าถึงแบบฟอร์ม เอกสาร และกลุ่ม LINE" />
            </div>
          </div>

          <div style="display:flex;align-items:center;justify-content:space-between;gap:8px;flex-wrap:wrap;">
            <div style="display:flex;align-items:center;gap:8px;flex-wrap:wrap;">
              <select id="qruSheetTheme" class="form-control" style="width:auto;min-height:34px;font-size:0.8rem;">
                <option value="executive"${this._sheetTheme === 'executive' ? ' selected' : ''}>โทนสีทางการ (Navy &amp; Gold)</option>
                <option value="bw"${this._sheetTheme === 'bw' ? ' selected' : ''}>โทนขาว-ดำ ประหยัดหมึก</option>
              </select>
              <button type="button" id="qruBtnAddSheetRow" class="btn btn-outline btn-sm">
                <i data-lucide="plus"></i> เพิ่มช่อง QR (สูงสุด 9)
              </button>
            </div>

            <button type="button" id="qruBtnPrintSheet" class="btn btn-primary btn-sm">
              <i data-lucide="printer"></i> พิมพ์แผ่นรวม A4 / บันทึก PDF
            </button>
          </div>
        </div>

        <div id="qruSheetRowsHost" style="display:flex;flex-direction:column;gap:7px;"></div>
        <div id="qruSheetPreviewHost" class="qru-sheet-grid"></div>
      </div>
    `;

    const renderRowsAndPreview = () => {
      const rowsHost = stage.querySelector('#qruSheetRowsHost');
      const prevHost = stage.querySelector('#qruSheetPreviewHost');
      if (rowsHost) {
        rowsHost.innerHTML = this._sheetItems.map((it, idx) => `
          <div style="display:flex;align-items:center;gap:6px;flex-wrap:wrap;">
            <span class="badge badge-navy">#${idx + 1}</span>
            <input type="text" data-qsh-lbl="${idx}" value="${esc(it.label)}" placeholder="ชื่อป้ายเหนือ QR เช่น สมัครรับทุน" style="flex:1;min-width:140px;" />
            <input type="text" data-qsh-url="${idx}" value="${esc(it.url)}" placeholder="วางลิงก์ https://..." style="flex:1.6;min-width:190px;" />
            <button type="button" class="btn-icon-sm" data-qsh-rm="${idx}" ${this._sheetItems.length <= 1 ? 'disabled' : ''} style="color:var(--danger);"><i data-lucide="x"></i></button>
          </div>
        `).join('');

        rowsHost.querySelectorAll('[data-qsh-lbl]').forEach(inp => {
          inp.addEventListener('input', () => {
            const i = Number(inp.getAttribute('data-qsh-lbl'));
            if (this._sheetItems[i]) this._sheetItems[i].label = inp.value;
            renderPreviewTiles();
          });
        });
        rowsHost.querySelectorAll('[data-qsh-url]').forEach(inp => {
          inp.addEventListener('input', () => {
            const i = Number(inp.getAttribute('data-qsh-url'));
            if (this._sheetItems[i]) this._sheetItems[i].url = inp.value.trim();
            renderPreviewTiles();
          });
        });
        rowsHost.querySelectorAll('[data-qsh-rm]').forEach(btn => {
          btn.addEventListener('click', () => {
            this._sheetItems.splice(Number(btn.getAttribute('data-qsh-rm')), 1);
            renderRowsAndPreview();
          });
        });
        if (window.lucide) window.lucide.createIcons({ nodes: [rowsHost] });
      }
      renderPreviewTiles();
    };

    const renderPreviewTiles = () => {
      const prevHost = stage.querySelector('#qruSheetPreviewHost');
      if (!prevHost) return;
      const valid = this._sheetItems.filter(x => x.url.trim());
      if (valid.length === 0) {
        prevHost.innerHTML = `<div class="text-xs text-muted" style="grid-column:1/-1;text-align:center;padding:12px;">กรอกลิงก์อย่างน้อย 1 ช่องด้านบนเพื่อดูพรีวิวแผ่นรวม QR</div>`;
        return;
      }

      prevHost.innerHTML = valid.map((it, idx) => `
        <div class="qru-sheet-preview-tile">
          <span class="badge badge-gold" style="font-size:0.68rem;">#${idx + 1}</span>
          <strong>${esc(it.label || `รายการที่ ${idx + 1}`)}</strong>
          <div id="qshPrevQr_${idx}" style="width:120px;height:120px;display:flex;align-items:center;justify-content:center;"></div>
        </div>
      `).join('');

      if (typeof window.QRCode === 'function') {
        valid.forEach((it, idx) => {
          const box = document.getElementById(`qshPrevQr_${idx}`);
          if (!box) return;
          try {
            new window.QRCode(box, {
              text: it.url.trim(),
              width: 120,
              height: 120,
              colorDark: this._sheetTheme === 'bw' ? '#000000' : '#0f2544',
              colorLight: '#ffffff',
              correctLevel: window.QRCode.CorrectLevel ? window.QRCode.CorrectLevel.M : 0
            });
          } catch (e) {}
        });
      }
    };

    const tInp = stage.querySelector('#qruSheetTitle');
    const sInp = stage.querySelector('#qruSheetSub');
    const thSel = stage.querySelector('#qruSheetTheme');
    if (tInp) tInp.addEventListener('input', () => { this._sheetTitle = tInp.value; });
    if (sInp) sInp.addEventListener('input', () => { this._sheetSub = sInp.value; });
    if (thSel) thSel.addEventListener('change', () => { this._sheetTheme = thSel.value; renderPreviewTiles(); });

    const btnAdd = stage.querySelector('#qruBtnAddSheetRow');
    if (btnAdd) {
      btnAdd.addEventListener('click', () => {
        if (this._sheetItems.length >= 9) return NEXUS.UI.toast('สร้างแผ่นรวมได้สูงสุด 9 QR ต่อหน้า A4', 'warning');
        this._sheetItems.push({ label: `รายการที่ ${this._sheetItems.length + 1}`, url: '' });
        renderRowsAndPreview();
      });
    }

    const btnPrint = stage.querySelector('#qruBtnPrintSheet');
    if (btnPrint) btnPrint.addEventListener('click', () => this._printMultiQrA4Sheet());

    renderRowsAndPreview();
  },

  _printMultiQrA4Sheet() {
    const valid = this._sheetItems.filter(x => x.url.trim());
    if (valid.length === 0) return NEXUS.UI.toast('กรุณากรอกลิงก์อย่างน้อย 1 รายการก่อนพิมพ์', 'warning');

    // แปลง QR แต่ละใบเป็น DataURL ความละเอียดสูงก่อนเปิดหน้าพิมพ์ A4
    const qrDataList = valid.map((it, idx) => {
      const tmp = document.createElement('div');
      tmp.style.cssText = 'position:fixed;left:-9999px;top:-9999px;';
      document.body.appendChild(tmp);
      let dataUrl = '';
      try {
        new window.QRCode(tmp, {
          text: it.url.trim(),
          width: 360,
          height: 360,
          colorDark: this._sheetTheme === 'bw' ? '#000000' : '#0f2544',
          colorLight: '#ffffff',
          correctLevel: window.QRCode.CorrectLevel ? window.QRCode.CorrectLevel.M : 0
        });
        const cvs = tmp.querySelector('canvas');
        const img = tmp.querySelector('img');
        dataUrl = cvs ? cvs.toDataURL('image/png') : (img ? img.src : '');
      } catch (e) {}
      tmp.remove();
      return { index: idx + 1, label: it.label || `รายการที่ ${idx + 1}`, url: it.url.trim(), dataUrl };
    });

    const esc = NEXUS.UI.escapeHtml;
    const isBw = this._sheetTheme === 'bw';
    const cols = valid.length === 1 ? 1 : (valid.length === 2 || valid.length === 4 ? 2 : 3);
    const primary = isBw ? '#111827' : '#0f2544';
    const accent = isBw ? '#4b5563' : '#d97706';

    const html = `<!DOCTYPE html><html lang="th"><head><meta charset="utf-8"><title>${esc(this._sheetTitle)}</title>
      <link href="https://fonts.googleapis.com/css2?family=Prompt:wght@600;700&family=Sarabun:wght@400;600;700&display=swap" rel="stylesheet">
      <style>
        @page{size:A4 portrait;margin:12mm;}
        *{box-sizing:border-box;}
        body{margin:0;font-family:"Sarabun",sans-serif;background:#e2e8f0;color:#0f172a;-webkit-print-color-adjust:exact;print-color-adjust:exact;}
        .bar{position:sticky;top:0;background:#0f2544;color:#fff;padding:10px 16px;display:flex;justify-content:space-between;align-items:center;}
        .bar button{border:none;border-radius:8px;padding:7px 14px;font-weight:700;cursor:pointer;background:#d97706;color:#fff;font-family:inherit;}
        .sheet{width:210mm;min-height:275mm;margin:16px auto;background:#fff;padding:14mm;border-radius:6px;box-shadow:0 8px 28px rgba(0,0,0,.15);display:flex;flex-direction:column;}
        .hero{text-align:center;padding:16px 18px;border-radius:14px;background:${primary};color:#fff;border-bottom:4px solid ${accent};margin-bottom:16px;}
        .hero h1{margin:0;font-family:"Prompt",sans-serif;font-size:22pt;line-height:1.25;}
        .hero p{margin:6px 0 0;font-size:13pt;opacity:.9;}
        .grid{display:grid;grid-template-columns:repeat(${cols},minmax(0,1fr));gap:14px;flex:1;align-content:start;}
        .card{border:2px solid ${primary};border-top:6px solid ${accent};border-radius:14px;padding:14px 12px;text-align:center;display:flex;flex-direction:column;align-items:center;gap:8px;page-break-inside:avoid;}
        .num{display:inline-flex;align-items:center;justify-content:center;width:28px;height:28px;border-radius:99px;background:${primary};color:#fff;font-family:"Prompt",sans-serif;font-weight:700;font-size:12pt;}
        .lbl{font-family:"Prompt",sans-serif;font-weight:700;font-size:13.5pt;color:${primary};line-height:1.3;min-height:2.4em;display:flex;align-items:center;justify-content:center;}
        .card img{width:100%;max-width:${cols === 1 ? '75mm' : (cols === 2 ? '58mm' : '44mm')};aspect-ratio:1/1;image-rendering:pixelated;}
        .foot{margin-top:auto;padding-top:12px;text-align:center;font-size:10.5pt;color:#64748b;border-top:1px dashed #cbd5e1;}
        @media print{body{background:#fff;}.bar{display:none!important;}.sheet{width:auto;min-height:auto;margin:0;padding:0;box-shadow:none;}}
      </style></head><body>
      <div class="bar"><strong>🖨️ แผ่นรวม QR Code (A4)</strong><button onclick="window.print()">พิมพ์ / บันทึก PDF</button></div>
      <div class="sheet">
        <header class="hero"><h1>${esc(this._sheetTitle)}</h1>${this._sheetSub ? `<p>${esc(this._sheetSub)}</p>` : ''}</header>
        <main class="grid">
          ${qrDataList.map(q => `
            <div class="card">
              <span class="num">${q.index}</span>
              <div class="lbl">${esc(q.label)}</div>
              ${q.dataUrl ? `<img src="${q.dataUrl}" alt="${esc(q.label)}" />` : ''}
            </div>
          `).join('')}
        </main>
        <footer class="foot">จัดทำโดยระบบ NEXUS Multi-QR ULTRA • สแกนได้พร้อมกันหลายโค้ด</footer>
      </div></body></html>`;

    const win = window.open('', '_blank');
    if (win && win.document) {
      win.document.open();
      win.document.write(html);
      win.document.close();
      win.focus();
    } else {
      NEXUS.UI.toast('กรุณาอนุญาต Pop-up เพื่อเปิดหน้าพิมพ์ A4', 'warning');
    }
  },

  /* ==================== 9. แท็บที่ 4: ประวัติการสแกนออฟไลน์ (History Vault) ==================== */

  _renderHistoryTab(stage) {
    const esc = NEXUS.UI.escapeHtml;
    const list = NEXUS.QR_ENGINE ? NEXUS.QR_ENGINE.getHistory() : [];

    stage.innerHTML = `
      <div style="display:flex;flex-direction:column;gap:10px;">
        <div style="display:flex;align-items:center;justify-content:space-between;gap:8px;flex-wrap:wrap;">
          <span class="text-sm" style="font-weight:700;">ประวัติการสแกนล่าสุดในเครื่อง (${list.length} รายการ)</span>
          ${list.length > 0 ? `
            <button type="button" id="qruBtnClearHist" class="btn btn-outline btn-sm" style="color:var(--danger);font-size:0.76rem;">
              <i data-lucide="trash-2"></i> ล้างรายการที่ไม่ได้ปักหมุด
            </button>
          ` : ''}
        </div>

        ${list.length === 0 ? `
          <div class="empty-state" style="padding:28px 14px;">
            <i data-lucide="history"></i>
            <h3 style="margin-bottom:4px;">ยังไม่มีประวัติการสแกน</h3>
            <p class="text-xs text-muted">เมื่อสแกน QR Code ระบบจะเก็บประวัติย้อนหลังให้ที่นี่อัตโนมัติ (ทำงานแม้ไม่มีอินเทอร์เน็ต)</p>
          </div>
        ` : `
          <div style="display:flex;flex-direction:column;gap:8px;max-height:450px;overflow-y:auto;">
            ${list.map(h => `
              <div class="qru-hit-card" style="--hit-color:${esc(h.color || '#1d4ed8')};">
                <div style="display:flex;align-items:center;justify-content:space-between;gap:8px;flex-wrap:wrap;">
                  <div style="flex:1;min-width:0;">
                    <div class="qru-hit-title">${h.pinned ? '📌 ' : ''}${esc(h.title || h.data)}</div>
                    <div class="qru-hit-sub">${esc(h.data)}</div>
                    <div class="text-xs text-muted" style="margin-top:2px;">${esc(h.categoryLabel || 'QR')} • ${esc(NEXUS.UI.formatDateTimeTH(h.scannedAt))}</div>
                  </div>
                  <div style="display:flex;gap:5px;flex-wrap:wrap;">
                    ${h.kind === 'url' ? `
                      <a href="${esc(h.data)}" target="_blank" rel="noopener noreferrer" class="btn btn-primary btn-sm" style="font-size:0.74rem;padding:4px 9px;">
                        <i data-lucide="external-link"></i> เปิด
                      </a>
                    ` : ''}
                    <button type="button" class="btn btn-outline btn-sm" data-qhist-bridge="${esc(h.id)}" style="font-size:0.74rem;padding:4px 9px;">QR/พรีวิว</button>
                    <button type="button" class="btn-icon-sm" data-qhist-copy="${esc(h.id)}" title="คัดลอก"><i data-lucide="copy"></i></button>
                    <button type="button" class="btn-icon-sm" data-qhist-pin="${esc(h.id)}" title="${h.pinned ? 'เลิกปักหมุด' : 'ปักหมุด'}"><i data-lucide="pin"></i></button>
                    <button type="button" class="btn-icon-sm" data-qhist-del="${esc(h.id)}" title="ลบ" style="color:var(--danger);"><i data-lucide="trash-2"></i></button>
                  </div>
                </div>
              </div>
            `).join('')}
          </div>
        `}
      </div>
    `;

    const btnClr = stage.querySelector('#qruBtnClearHist');
    if (btnClr && NEXUS.QR_ENGINE) {
      btnClr.addEventListener('click', () => {
        NEXUS.QR_ENGINE.clearUnpinnedHistory();
        this._renderActiveTabBody();
        NEXUS.UI.toast('ล้างประวัติที่ไม่ได้ปักหมุดแล้ว', 'info');
      });
    }

    stage.querySelectorAll('[data-qhist-bridge]').forEach(btn => {
      btn.addEventListener('click', () => {
        const it = list.find(x => x.id === btn.getAttribute('data-qhist-bridge'));
        if (!it) return;
        this._currentText = it.data;
        this._switchTab('bridge');
      });
    });

    stage.querySelectorAll('[data-qhist-copy]').forEach(btn => {
      btn.addEventListener('click', () => {
        const it = list.find(x => x.id === btn.getAttribute('data-qhist-copy'));
        if (it) NEXUS.UI.copyText(it.data, 'คัดลอกเรียบร้อยแล้ว');
      });
    });

    stage.querySelectorAll('[data-qhist-pin]').forEach(btn => {
      btn.addEventListener('click', () => {
        if (!NEXUS.QR_ENGINE) return;
        NEXUS.QR_ENGINE.togglePinHistory(btn.getAttribute('data-qhist-pin'));
        this._renderActiveTabBody();
      });
    });

    stage.querySelectorAll('[data-qhist-del]').forEach(btn => {
      btn.addEventListener('click', () => {
        if (!NEXUS.QR_ENGINE) return;
        NEXUS.QR_ENGINE.deleteHistoryItem(btn.getAttribute('data-qhist-del'));
        this._renderActiveTabBody();
      });
    });
  },

  /* ==================== 10. Helpers ==================== */

  _findDetected(uid) {
    return this._detectedItems.find(x => x.uid === uid) || null;
  },

  _getSelectedItems() {
    return this._detectedItems.filter(it => this._selectedUids.has(it.uid));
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
