/**
 * js/12_mod_qr_bridge.js (v9.1 — NEXUS QR Studio: Clean Mobile-First Edition)
 * ยกเครื่อง UX/UI ให้ใช้งานง่ายด้วยมือเดียว สวยคมชัดบนมือถือและคอมพิวเตอร์ โดยเก็บความสามารถ Tri-Core ครบ 100%
 * ทำงานคู่กับเครื่องยนต์ js/12b_qr_engine_pro.js (ไม่กระทบ API หรือ Apps Script เดิม):
 *   1. หัวหน้าต่างบรรทัดเดียว "QR Studio" + จุดสถานะสีเขียว (แตะดูสถานะเครื่องยนต์ Tri-Core)
 *   2. แถบ Segmented Bar 1 แถว 4 ช่องเท่ากัน (สแกน | สร้าง | รวม A4 | ประวัติ) พร้อมตัวเลขแจ้งเตือนอัปเดตสดตรง 100%
 *   3. แท็บสแกนแบบ 3 จังหวะ (ก่อนสแกน → กล้องสด AR + แช่ภาพ → การ์ดผลลัพธ์ 3 ชั้นเต็มความกว้าง + แถบ Batch ลอยล่าง)
 *   4. เมนู "⋯" (Action Sheet) รวบปุ่มเสริมทั้งหมด (พรีวิวเว็บ, ยิงขึ้นคอม, เก็บ Smart Vault, ส่งไปรวม A4, ปักหมุด, ลบ)
 *   5. แท็บสร้าง QR (พับ/ขยายพรีวิวเว็บได้บนมือถือ), แท็บแผ่นรวม A4 (ดึงจากที่สแกนล่าสุดได้ใน 1 คลิก) และแท็บประวัติจัดกลุ่มตามวัน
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
  _availableCams: [],
  _sweepMode: false,          // false = จับพร้อมกันในภาพเดียว | true = กวาดสะสมต่อเนื่อง
  _frozen: false,
  _torchOn: false,
  _hasTorch: false,
  _zoomLevel: 1,
  _zoomMin: 1,
  _zoomMax: 4,
  _hasHardwareZoom: false,
  _soundEnabled: true,
  _showPosterPreview: true,   // พับ/ขยายภาพโปสเตอร์ด้านบนในจังหวะผลลัพธ์

  // ผลลัพธ์ Multi-QR ที่ตรวจพบ
  _detectedItems: [],
  _selectedUids: new Set(),
  _activeHighlightUid: '',
  _staticImageCanvas: null,
  _staticSourceW: 0,
  _staticSourceH: 0,
  _lastRenderMap: null,
  _metaTitleCache: {},
  _seenBeepUids: new Set(),

  // สถานะแท็บ 2: สร้าง QR & พรีวิวเว็บ
  _currentText: '',
  _currentCaption: '',
  _previewDevice: 'desktop',
  _bridgePreviewOpen: false,
  _debounceTimer: null,

  // สถานะแท็บ 3: แผ่นรวมหลาย QR (A4)
  _sheetTitle: 'ศูนย์รวมลิงก์ QR Code',
  _sheetSub: 'สแกน QR Code เพื่อเข้าถึงเอกสารและระบบงาน',
  _sheetTheme: 'executive',
  _sheetHeadOpen: false,
  _sheetItems: [
    { label: 'รายการที่ 1', url: '' },
    { label: 'รายการที่ 2', url: '' },
    { label: 'รายการที่ 3', url: '' }
  ],

  // สถานะแท็บ 4: ประวัติ
  _historyQuery: '',

  /* ==================== 0. Scoped CSS (Clean Mobile-First & Native Sheet) ==================== */

  _injectStylesOnce() {
    const old = document.getElementById('nxQrUltraV90Styles');
    if (old) old.remove();
    if (document.getElementById('nxQrStudioV91Styles')) return;

    const style = document.createElement('style');
    style.id = 'nxQrStudioV91Styles';
    style.textContent = `
      /* Clean Modal Dialog Override (มีผลเฉพาะตอนเปิด QR Studio เท่านั้น) */
      .qru-dialog-clean .modal-header {
        padding: 12px 16px;
        gap: 10px;
      }
      .qru-dialog-clean .modal-header h3 {
        font-size: 1.02rem;
        margin: 0;
        display: flex;
        align-items: center;
        gap: 8px;
      }
      .qru-dialog-clean .modal-body {
        padding: 12px 14px 16px;
        overflow-x: hidden;
      }

      /* Mobile Full-Screen Native Sheet (เลื่อนชั้นเดียวลื่นๆ ไม่มี Double Scrollbar) */
      @media (max-width: 720px) {
        .modal-backdrop .qru-dialog-clean {
          width: 100vw !important;
          max-width: 100vw !important;
          height: 100dvh !important;
          max-height: 100dvh !important;
          margin: 0 !important;
          border-radius: 0 !important;
          display: flex;
          flex-direction: column;
        }
        .qru-dialog-clean .modal-body {
          flex: 1;
          overflow-y: auto;
          -webkit-overflow-scrolling: touch;
          padding: 10px 12px 24px;
        }
      }

      .qru-root {
        display: flex;
        flex-direction: column;
        gap: 12px;
        position: relative;
      }

      /* 1-Row 4-Column Segmented Navigation Bar */
      .qru-seg-nav {
        display: grid;
        grid-template-columns: repeat(4, minmax(0, 1fr));
        gap: 4px;
        padding: 4px;
        border-radius: 13px;
        background: var(--bg-subtle, #f1f5f9);
        border: 1px solid var(--border-color, #e2e8f0);
      }
      .qru-seg-tab {
        display: inline-flex;
        align-items: center;
        justify-content: center;
        gap: 5px;
        padding: 8px 4px;
        border-radius: 10px;
        border: none;
        background: transparent;
        color: var(--text-secondary, #475569);
        font-size: 0.8rem;
        font-weight: 700;
        cursor: pointer;
        white-space: nowrap;
        min-width: 0;
        transition: all 0.16s ease;
      }
      .qru-seg-tab svg { width: 14px; height: 14px; flex-shrink: 0; }
      .qru-seg-tab:hover { color: var(--text-primary, #0f172a); }
      .qru-seg-tab.active {
        background: #0f2544;
        color: #ffffff;
        box-shadow: 0 3px 10px rgba(15, 37, 68, 0.22);
      }
      .qru-tab-badge {
        display: inline-flex;
        align-items: center;
        justify-content: center;
        min-width: 18px;
        height: 18px;
        padding: 0 5px;
        border-radius: 99px;
        font-size: 0.68rem;
        font-weight: 800;
        background: rgba(217, 119, 6, 0.16);
        color: #b45309;
      }
      .qru-seg-tab.active .qru-tab-badge {
        background: #f59e0b;
        color: #091733;
      }

      /* Engine Status Dot (คลิกดูข้อมูลเครื่องยนต์ ไม่กินแถวเพิ่ม) */
      .qru-head-dot-btn {
        display: inline-flex;
        align-items: center;
        gap: 5px;
        padding: 3px 8px;
        border-radius: 99px;
        border: 1px solid rgba(22, 163, 74, 0.28);
        background: rgba(22, 163, 74, 0.10);
        color: #15803d;
        font-size: 0.7rem;
        font-weight: 700;
        cursor: pointer;
      }
      [data-theme="dark"] .qru-head-dot-btn { color: #4ade80; }
      .qru-head-dot {
        width: 7px;
        height: 7px;
        border-radius: 99px;
        background: #16a34a;
        box-shadow: 0 0 6px #22c55e;
      }

      /* ==================== TAB 1: SCAN (3 Clean States) ==================== */

      /* State 1: Initial / Idle Card */
      .qru-idle-card {
        border-radius: 16px;
        padding: 26px 18px 20px;
        background: linear-gradient(160deg, #091733 0%, #0f2544 65%, #173464 100%);
        color: #ffffff;
        text-align: center;
        display: flex;
        flex-direction: column;
        align-items: center;
        gap: 12px;
        border: 1.5px solid rgba(251, 191, 36, 0.28);
        transition: all 0.16s ease;
      }
      .qru-idle-card.dragover {
        border-color: #fbbf24;
        box-shadow: 0 0 0 4px rgba(251, 191, 36, 0.25);
      }
      .qru-idle-icon {
        width: 60px;
        height: 60px;
        border-radius: 18px;
        background: linear-gradient(135deg, #2563eb, #d97706);
        display: flex;
        align-items: center;
        justify-content: center;
        box-shadow: 0 10px 24px rgba(0, 0, 0, 0.28);
      }
      .qru-idle-icon svg { width: 28px; height: 28px; color: #fff; }
      .qru-idle-title {
        font-family: 'Prompt', sans-serif;
        font-size: 1.08rem;
        font-weight: 700;
        line-height: 1.3;
      }
      .qru-idle-sub {
        font-size: 0.8rem;
        color: #cbd5e1;
        max-width: 340px;
        line-height: 1.5;
        margin: 0;
      }
      .qru-idle-actions {
        display: flex;
        flex-direction: column;
        gap: 9px;
        width: 100%;
        max-width: 320px;
        margin-top: 4px;
      }
      .qru-big-btn {
        display: inline-flex;
        align-items: center;
        justify-content: center;
        gap: 8px;
        width: 100%;
        min-height: 46px;
        padding: 10px 16px;
        border-radius: 12px;
        font-size: 0.9rem;
        font-weight: 700;
        cursor: pointer;
        border: none;
        transition: transform 0.12s ease, opacity 0.15s ease;
      }
      .qru-big-btn:active { transform: scale(0.985); }
      .qru-big-btn.primary {
        background: linear-gradient(135deg, #d97706, #b45309);
        color: #ffffff;
        box-shadow: 0 6px 18px rgba(217, 119, 6, 0.35);
      }
      .qru-big-btn.secondary {
        background: rgba(255, 255, 255, 0.14);
        color: #ffffff;
        border: 1px solid rgba(255, 255, 255, 0.26);
      }
      .qru-idle-opts {
        display: flex;
        align-items: center;
        justify-content: center;
        gap: 8px;
        flex-wrap: wrap;
        margin-top: 4px;
      }
      .qru-ghost-pill {
        display: inline-flex;
        align-items: center;
        gap: 5px;
        padding: 5px 11px;
        border-radius: 99px;
        border: 1px solid rgba(255, 255, 255, 0.22);
        background: rgba(255, 255, 255, 0.08);
        color: #e2e8f0;
        font-size: 0.74rem;
        font-weight: 600;
        cursor: pointer;
      }
      .qru-ghost-pill svg { width: 13px; height: 13px; }

      /* State 2 & 3: Camera / Poster Viewport */
      .qru-scan-workspace {
        display: grid;
        grid-template-columns: 1fr;
        gap: 12px;
      }
      @media (min-width: 900px) {
        .qru-scan-workspace.has-results {
          grid-template-columns: minmax(0, 1fr) minmax(0, 1.05fr);
          align-items: start;
        }
      }

      .qru-cam-shell {
        border-radius: 16px;
        background: #060e1f;
        overflow: hidden;
        border: 1px solid #1e3a8a;
        display: flex;
        flex-direction: column;
      }
      .qru-cam-topbar {
        display: flex;
        align-items: center;
        justify-content: space-between;
        gap: 8px;
        padding: 8px 11px;
        background: rgba(9, 23, 51, 0.94);
        color: #ffffff;
      }
      .qru-cam-status-chip {
        display: inline-flex;
        align-items: center;
        gap: 6px;
        font-size: 0.76rem;
        font-weight: 700;
        color: #fde68a;
      }
      .qru-cam-mini-acts {
        display: inline-flex;
        align-items: center;
        gap: 6px;
      }
      .qru-cam-ico-btn {
        width: 32px;
        height: 32px;
        border-radius: 9px;
        border: 1px solid rgba(255, 255, 255, 0.2);
        background: rgba(255, 255, 255, 0.1);
        color: #ffffff;
        display: inline-flex;
        align-items: center;
        justify-content: center;
        cursor: pointer;
      }
      .qru-cam-ico-btn.active { background: #16a34a; border-color: #4ade80; }
      .qru-cam-ico-btn svg { width: 15px; height: 15px; }

      .qru-viewport {
        position: relative;
        width: 100%;
        min-height: 240px;
        max-height: 410px;
        aspect-ratio: 4 / 3;
        background: #050b18;
        overflow: hidden;
        display: flex;
        align-items: center;
        justify-content: center;
      }
      .qru-viewport.is-compact {
        min-height: 190px;
        max-height: 260px;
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
      .qru-laser {
        position: absolute;
        left: 8%;
        right: 8%;
        height: 2px;
        background: linear-gradient(90deg, transparent, #38bdf8, #fbbf24, #38bdf8, transparent);
        box-shadow: 0 0 12px #38bdf8;
        z-index: 3;
        pointer-events: none;
        animation: qruLaserScan 2.2s ease-in-out infinite;
      }
      @keyframes qruLaserScan {
        0%, 100% { top: 14%; opacity: 0.7; }
        50% { top: 84%; opacity: 1; }
      }

      /* Bottom Camera Thumb Bar (3 จุดกดง่ายด้วยนิ้วโป้ง) */
      .qru-cam-thumbbar {
        display: flex;
        align-items: center;
        justify-content: space-between;
        gap: 8px;
        padding: 10px 12px;
        background: rgba(9, 23, 51, 0.96);
        border-top: 1px solid rgba(255, 255, 255, 0.12);
      }
      .qru-thumb-side {
        display: inline-flex;
        align-items: center;
        gap: 6px;
        min-width: 78px;
      }
      .qru-thumb-side.right { justify-content: flex-end; }
      .qru-zoom-pill {
        border: 1px solid rgba(255, 255, 255, 0.25);
        background: rgba(255, 255, 255, 0.12);
        color: #ffffff;
        font-size: 0.78rem;
        font-weight: 700;
        padding: 7px 11px;
        border-radius: 99px;
        cursor: pointer;
      }
      .qru-capture-btn {
        display: inline-flex;
        align-items: center;
        justify-content: center;
        gap: 7px;
        padding: 10px 18px;
        border-radius: 99px;
        border: 2px solid #fde68a;
        background: linear-gradient(135deg, #d97706, #b45309);
        color: #ffffff;
        font-size: 0.84rem;
        font-weight: 700;
        cursor: pointer;
        box-shadow: 0 4px 16px rgba(217, 119, 6, 0.4);
      }
      .qru-capture-btn svg { width: 16px; height: 16px; }
      .qru-close-cam-btn {
        border: 1px solid rgba(248, 113, 113, 0.45);
        background: rgba(220, 38, 38, 0.2);
        color: #fecaca;
        font-size: 0.78rem;
        font-weight: 700;
        padding: 7px 12px;
        border-radius: 99px;
        cursor: pointer;
      }

      /* Poster Action Bar (ใต้ภาพโปสเตอร์ที่สแกนเสร็จแล้ว) */
      .qru-poster-bar {
        display: flex;
        align-items: center;
        justify-content: space-between;
        gap: 6px;
        padding: 8px 11px;
        background: var(--bg-subtle, #f8fafc);
        border-top: 1px solid var(--border-color, #e2e8f0);
        flex-wrap: wrap;
      }

      /* ==================== STACKED 3-LAYER CARDS (แก้ปัญหาบีบข้อความ 100%) ==================== */
      .qru-cards-col {
        display: flex;
        flex-direction: column;
        gap: 10px;
      }
      .qru-section-head {
        display: flex;
        align-items: center;
        justify-content: space-between;
        gap: 8px;
      }
      .qru-section-head strong {
        font-size: 0.9rem;
        color: var(--text-primary, #0f172a);
      }
      .qru-stack-card {
        border-radius: 14px;
        padding: 12px 13px;
        background: var(--bg-surface, #ffffff);
        border: 1.5px solid var(--border-color, #e2e8f0);
        border-left: 4px solid var(--card-accent, #1d4ed8);
        display: flex;
        flex-direction: column;
        gap: 8px;
        box-shadow: 0 2px 8px rgba(15, 23, 42, 0.04);
      }
      .qru-stack-card.is-highlighted {
        border-color: #d97706;
        box-shadow: 0 0 0 3px rgba(217, 119, 6, 0.16);
      }
      .qru-stack-card.is-danger {
        border-left-color: #dc2626;
        background: rgba(220, 38, 38, 0.03);
      }

      /* Layer 1: Full-width Header (Checkbox/Num + Title + Pin/Badge) */
      .qru-card-head {
        display: flex;
        align-items: flex-start;
        gap: 8px;
        width: 100%;
      }
      .qru-num-badge {
        display: inline-flex;
        align-items: center;
        justify-content: center;
        min-width: 26px;
        height: 24px;
        padding: 0 6px;
        border-radius: 7px;
        background: var(--card-accent, #1d4ed8);
        color: #ffffff;
        font-family: 'Prompt', sans-serif;
        font-size: 0.74rem;
        font-weight: 800;
        flex-shrink: 0;
      }
      .qru-card-title-wrap {
        flex: 1;
        min-width: 0;
      }
      .qru-card-title {
        font-size: 0.93rem;
        font-weight: 700;
        color: var(--text-primary, #0f172a);
        line-height: 1.35;
        word-break: break-word;
      }
      .qru-card-meta {
        display: flex;
        align-items: center;
        gap: 6px;
        flex-wrap: wrap;
        font-size: 0.74rem;
        color: var(--text-muted, #64748b);
        margin-top: 3px;
      }
      .qru-card-url {
        font-size: 0.74rem;
        color: var(--text-muted, #64748b);
        font-family: ui-monospace, SFMono-Regular, Menlo, monospace;
        white-space: nowrap;
        overflow: hidden;
        text-overflow: ellipsis;
        display: block;
        width: 100%;
      }

      /* Poster Label Crop (กระชับ ไม่กินจอ แตะขยายได้) */
      .qru-label-crop-box {
        border-radius: 9px;
        overflow: hidden;
        border: 1px solid var(--border-color, #e2e8f0);
        background: #0f172a;
        max-height: 68px;
        display: flex;
        align-items: center;
        justify-content: center;
        cursor: zoom-in;
      }
      .qru-label-crop-box img {
        max-width: 100%;
        max-height: 68px;
        object-fit: contain;
        display: block;
      }

      /* Security Pills */
      .qru-sec-pill {
        display: inline-flex;
        align-items: center;
        gap: 4px;
        padding: 1px 7px;
        border-radius: 99px;
        font-size: 0.68rem;
        font-weight: 700;
      }
      .qru-sec-pill.lvl-safe { background: rgba(22, 163, 74, 0.12); color: #15803d; }
      .qru-sec-pill.lvl-warn { background: rgba(217, 119, 6, 0.14); color: #b45309; }
      .qru-sec-pill.lvl-danger { background: rgba(220, 38, 38, 0.14); color: #b91c1c; }
      .qru-sec-pill.lvl-info { background: rgba(37, 99, 235, 0.10); color: #1d4ed8; }
      [data-theme="dark"] .qru-sec-pill.lvl-safe { color: #4ade80; }
      [data-theme="dark"] .qru-sec-pill.lvl-warn { color: #fbbf24; }
      [data-theme="dark"] .qru-sec-pill.lvl-danger { color: #fda4af; }
      [data-theme="dark"] .qru-sec-pill.lvl-info { color: #93c5fd; }

      .qru-alert-strip {
        font-size: 0.75rem;
        line-height: 1.45;
        padding: 7px 10px;
        border-radius: 9px;
        background: rgba(220, 38, 38, 0.08);
        color: #b91c1c;
        border: 1px solid rgba(220, 38, 38, 0.25);
      }
      .qru-alert-strip.is-warn {
        background: rgba(217, 119, 6, 0.09);
        color: #b45309;
        border-color: rgba(217, 119, 6, 0.28);
      }
      [data-theme="dark"] .qru-alert-strip { color: #fda4af; }
      [data-theme="dark"] .qru-alert-strip.is-warn { color: #fbbf24; }

      /* Layer 3: Clean 3-Button Footer */
      .qru-card-foot {
        display: flex;
        align-items: center;
        gap: 7px;
        padding-top: 8px;
        border-top: 1px solid var(--border-color, #e2e8f0);
      }
      .qru-card-foot .qru-act-primary {
        flex: 1.25;
        justify-content: center;
        min-height: 36px;
      }
      .qru-card-foot .qru-act-copy {
        flex: 0.95;
        justify-content: center;
        min-height: 36px;
      }
      .qru-card-foot .qru-act-more {
        width: 38px;
        height: 36px;
        padding: 0;
        justify-content: center;
        flex-shrink: 0;
      }

      /* Sticky Bottom Batch Bar */
      .qru-sticky-batch {
        position: sticky;
        bottom: 0;
        z-index: 8;
        display: flex;
        align-items: center;
        justify-content: space-between;
        gap: 7px;
        padding: 10px 12px;
        border-radius: 13px;
        background: #0f2544;
        color: #ffffff;
        box-shadow: 0 8px 24px rgba(9, 23, 51, 0.28);
        margin-top: 4px;
      }
      .qru-batch-sel-btn {
        border: none;
        background: transparent;
        color: #fde68a;
        font-size: 0.78rem;
        font-weight: 700;
        display: inline-flex;
        align-items: center;
        gap: 5px;
        cursor: pointer;
        padding: 4px 6px;
        white-space: nowrap;
      }
      .qru-batch-acts {
        display: inline-flex;
        align-items: center;
        gap: 6px;
      }
      .qru-batch-btn {
        border: 1px solid rgba(255, 255, 255, 0.24);
        background: rgba(255, 255, 255, 0.14);
        color: #ffffff;
        font-size: 0.76rem;
        font-weight: 700;
        padding: 6px 11px;
        border-radius: 9px;
        cursor: pointer;
        display: inline-flex;
        align-items: center;
        gap: 5px;
        white-space: nowrap;
      }
      .qru-batch-btn.gold {
        background: #d97706;
        border-color: #f59e0b;
      }
      .qru-batch-btn:disabled { opacity: 0.45; cursor: not-allowed; }
      .qru-batch-btn svg { width: 14px; height: 14px; }

      /* ==================== TAB 2: CREATE / BRIDGE ==================== */
      .qru-create-grid {
        display: grid;
        grid-template-columns: 1fr;
        gap: 14px;
      }
      @media (min-width: 900px) {
        .qru-create-grid {
          grid-template-columns: minmax(0, 420px) minmax(0, 1fr);
          align-items: start;
        }
      }
      .qru-qr-stage-box {
        padding: 16px;
        border-radius: 14px;
        background: var(--bg-subtle, #f8fafc);
        border: 1px solid var(--border-color, #e2e8f0);
        display: flex;
        flex-direction: column;
        align-items: center;
        gap: 12px;
      }
      .qru-qr-white-frame {
        padding: 14px;
        border-radius: 14px;
        background: #ffffff;
        border: 1px solid #cbd5e1;
        min-width: 204px;
        min-height: 204px;
        display: flex;
        align-items: center;
        justify-content: center;
      }
      .qru-collapsible-head {
        width: 100%;
        display: flex;
        align-items: center;
        justify-content: space-between;
        gap: 8px;
        padding: 11px 13px;
        border-radius: 12px;
        border: 1px solid var(--border-color, #e2e8f0);
        background: var(--bg-subtle, #f8fafc);
        color: var(--text-primary, #0f172a);
        font-size: 0.85rem;
        font-weight: 700;
        cursor: pointer;
      }

      /* ==================== TAB 3: A4 SHEET ==================== */
      .qru-sheet-row {
        display: flex;
        align-items: center;
        gap: 6px;
        padding: 8px 10px;
        border-radius: 11px;
        background: var(--bg-subtle, #f8fafc);
        border: 1px solid var(--border-color, #e2e8f0);
        flex-wrap: wrap;
      }
      .qru-sheet-preview-grid {
        display: grid;
        grid-template-columns: repeat(auto-fill, minmax(140px, 1fr));
        gap: 10px;
      }
      .qru-sheet-tile {
        padding: 11px 9px;
        border-radius: 12px;
        background: #ffffff;
        border: 1.5px solid #cbd5e1;
        border-top: 4px solid #0f2544;
        display: flex;
        flex-direction: column;
        align-items: center;
        gap: 6px;
        text-align: center;
      }
      .qru-sheet-tile strong {
        font-size: 0.78rem;
        color: #0f2544;
        line-height: 1.25;
      }

      /* ==================== TAB 4: HISTORY GROUPING ==================== */
      .qru-date-group-lbl {
        font-size: 0.75rem;
        font-weight: 700;
        color: var(--text-muted, #64748b);
        margin: 6px 0 4px;
        padding-left: 2px;
      }

      /* ==================== ACTION SHEET (สำหรับปุ่ม "⋯" ทุกจุด) ==================== */
      .qru-as-backdrop {
        position: fixed;
        inset: 0;
        z-index: 9999;
        background: rgba(9, 23, 51, 0.56);
        backdrop-filter: blur(3px);
        display: flex;
        align-items: flex-end;
        justify-content: center;
        padding: 12px;
      }
      @media (min-width: 720px) {
        .qru-as-backdrop { align-items: center; }
      }
      .qru-as-panel {
        width: 100%;
        max-width: 420px;
        border-radius: 18px;
        background: var(--bg-surface, #ffffff);
        border: 1px solid var(--border-color, #e2e8f0);
        box-shadow: 0 18px 46px rgba(9, 23, 51, 0.35);
        overflow: hidden;
        animation: qruSheetUp 0.16s ease-out;
      }
      @keyframes qruSheetUp {
        from { opacity: 0; transform: translateY(14px); }
        to { opacity: 1; transform: translateY(0); }
      }
      .qru-as-head {
        padding: 13px 15px 10px;
        border-bottom: 1px solid var(--border-color, #e2e8f0);
        display: flex;
        align-items: flex-start;
        justify-content: space-between;
        gap: 10px;
      }
      .qru-as-list {
        padding: 8px;
        display: flex;
        flex-direction: column;
        gap: 4px;
      }
      .qru-as-item {
        width: 100%;
        display: flex;
        align-items: center;
        gap: 11px;
        padding: 11px 12px;
        border-radius: 11px;
        border: none;
        background: transparent;
        color: var(--text-primary, #0f172a);
        font-size: 0.88rem;
        font-weight: 600;
        text-align: left;
        cursor: pointer;
        transition: background 0.12s ease;
      }
      .qru-as-item:hover:not(:disabled) { background: var(--bg-subtle, #f1f5f9); }
      .qru-as-item:disabled { opacity: 0.42; cursor: not-allowed; }
      .qru-as-item.is-danger { color: #dc2626; }
      .qru-as-item svg { width: 17px; height: 17px; flex-shrink: 0; }
    `;
    document.head.appendChild(style);
  },

  /* ==================== 1. Global Hooks (คงการเชื่อมต่อกับทุกหน้าใน NEXUS 100%) ==================== */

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

    // รองรับวางภาพ Ctrl+V เพื่อสแกน Multi-QR ทันทีขณะเปิด QR Studio อยู่
    document.addEventListener('paste', (e) => {
      if (!this._isOpen()) return;
      const items = (e.clipboardData && e.clipboardData.items) ? Array.from(e.clipboardData.items) : [];
      const imgItem = items.find(it => it.type && it.type.startsWith('image/'));
      if (!imgItem) return;
      const file = imgItem.getAsFile();
      if (file) {
        e.preventDefault();
        if (this._activeTab !== 'scan') this._switchTab('scan');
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
        this._closeActionSheet();
        const dialog = document.getElementById('globalModalDialog');
        if (dialog) dialog.classList.remove('qru-dialog-clean', 'modal-xl');
      }
    });
    obs.observe(backdrop, { attributes: true, attributeFilter: ['class'] });
  },

  _isOpen() {
    const backdrop = document.getElementById('globalModalBackdrop');
    return Boolean(backdrop && !backdrop.classList.contains('hidden') && document.getElementById('qrbRoot'));
  },

  /* ==================== 2. เปิดหน้าต่าง NEXUS QR Studio (v9.1) ==================== */

  open(options = {}) {
    this._injectStylesOnce();
    const opts = typeof options === 'string' ? { url: options } : (options || {});
    const initialVal = String(opts.url || '').trim();
    if (initialVal) this._currentText = initialVal;

    // เลือกแท็บเริ่มต้นอัตโนมัติตามบริบท
    if (opts.tab && ['scan', 'bridge', 'sheet', 'history'].includes(opts.tab)) {
      this._activeTab = opts.tab;
    } else if (opts.autoCamera) {
      this._activeTab = 'scan';
    } else if (initialVal) {
      this._activeTab = 'bridge';
    } else {
      this._activeTab = 'scan';
    }

    // เริ่มอุ่นเครื่องยนต์ Tri-Core เบื้องหลัง
    if (NEXUS.QR_ENGINE && typeof NEXUS.QR_ENGINE.initEngines === 'function') {
      NEXUS.QR_ENGINE.initEngines({ preloadWasm: true }).then(() => this._refreshHeaderStatusDot());
    }

    // ใช้ชื่อหัวข้อสั้นบรรทัดเดียว แล้วแนบจุดสถานะสีเขียวต่อท้าย
    NEXUS.UI.openModal('QR Studio', this._renderShellHtml(), '', { large: true, xl: true });

    const dialog = document.getElementById('globalModalDialog');
    if (dialog) dialog.classList.add('modal-xl', 'qru-dialog-clean');

    this._enhanceModalHeaderTitle();
    this._ensureModalCloseObserver();
    this._bindShellEvents();
    this._syncTabBadges();
    this._renderActiveTabBody();

    if (this._activeTab === 'scan' && opts.autoCamera) {
      setTimeout(() => this.startCamera(), 120);
    }
  },

  _enhanceModalHeaderTitle() {
    const titleEl = document.getElementById('globalModalTitle');
    if (!titleEl) return;
    titleEl.innerHTML = `
      <i data-lucide="scan-line" style="width:18px;height:18px;color:var(--navy-800);"></i>
      <span>QR Studio</span>
      <button type="button" id="qruHeadEngineBtn" class="qru-head-dot-btn" title="สถานะเครื่องยนต์ถอดรหัส QR">
        <span class="qru-head-dot"></span>
        <span>พร้อม</span>
      </button>
    `;
    const btn = document.getElementById('qruHeadEngineBtn');
    if (btn) {
      btn.addEventListener('click', () => {
        const label = NEXUS.QR_ENGINE ? NEXUS.QR_ENGINE.getEngineStatus().label : 'Standard jsQR';
        NEXUS.UI.toast(`เครื่องยนต์กำลังทำงาน: ${label}`, 'info');
      });
    }
    if (window.lucide) window.lucide.createIcons({ nodes: [titleEl] });
  },

  _refreshHeaderStatusDot() {
    const btn = document.getElementById('qruHeadEngineBtn');
    if (!btn || !NEXUS.QR_ENGINE) return;
    btn.setAttribute('title', NEXUS.QR_ENGINE.getEngineStatus().label);
  },

  _renderShellHtml() {
    return `
      <div id="qrbRoot" class="qru-root">
        <nav class="qru-seg-nav" id="qruMainTabs" role="tablist">
          <button type="button" class="qru-seg-tab ${this._activeTab === 'scan' ? 'active' : ''}" data-qru-tab="scan" role="tab">
            <i data-lucide="scan-line"></i>
            <span>สแกน</span>
            <span id="qruTabScanBadge" class="qru-tab-badge hidden">0</span>
          </button>

          <button type="button" class="qru-seg-tab ${this._activeTab === 'bridge' ? 'active' : ''}" data-qru-tab="bridge" role="tab">
            <i data-lucide="qr-code"></i>
            <span>สร้าง</span>
          </button>

          <button type="button" class="qru-seg-tab ${this._activeTab === 'sheet' ? 'active' : ''}" data-qru-tab="sheet" role="tab">
            <i data-lucide="layout-grid"></i>
            <span>รวม A4</span>
          </button>

          <button type="button" class="qru-seg-tab ${this._activeTab === 'history' ? 'active' : ''}" data-qru-tab="history" role="tab">
            <i data-lucide="history"></i>
            <span>ประวัติ</span>
            <span id="qruTabHistBadge" class="qru-tab-badge hidden">0</span>
          </button>
        </nav>

        <div id="qruTabStage"></div>
      </div>
    `;
  },

  _syncTabBadges() {
    const scanBadge = document.getElementById('qruTabScanBadge');
    const histBadge = document.getElementById('qruTabHistBadge');
    const scanCnt = this._detectedItems.length;
    const histCnt = NEXUS.QR_ENGINE ? NEXUS.QR_ENGINE.getHistory().length : 0;

    if (scanBadge) {
      scanBadge.textContent = String(scanCnt);
      scanBadge.classList.toggle('hidden', scanCnt === 0);
    }
    if (histBadge) {
      histBadge.textContent = String(histCnt);
      histBadge.classList.toggle('hidden', histCnt === 0);
    }
  },

  _bindShellEvents() {
    document.querySelectorAll('#qruMainTabs [data-qru-tab]').forEach(btn => {
      btn.addEventListener('click', () => {
        this._switchTab(btn.getAttribute('data-qru-tab') || 'scan');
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
    this._syncTabBadges();
    this._renderActiveTabBody();
  },

  _renderActiveTabBody() {
    const stage = document.getElementById('qruTabStage');
    if (!stage) return;

    if (this._activeTab === 'scan') this._renderScanTab(stage);
    else if (this._activeTab === 'bridge') this._renderBridgeTab(stage);
    else if (this._activeTab === 'sheet') this._renderSheetTab(stage);
    else this._renderHistoryTab(stage);

    this._syncTabBadges();
    if (window.lucide) window.lucide.createIcons({ nodes: [stage] });
  },

  /* ==================== 3. แท็บที่ 1: สแกน (3 จังหวะสะอาดตา) ==================== */

  _renderScanTab(stage) {
    const esc = NEXUS.UI.escapeHtml;
    const hasStatic = Boolean(this._staticImageCanvas);
    const hasResults = this._detectedItems.length > 0;
    const isIdle = !this._scanning && !hasStatic && !hasResults;

    // ---------- จังหวะที่ 1: ยังไม่ได้เริ่มสแกน (แสดงแค่ 2 ปุ่มใหญ่เลือกได้ใน 1 วิ) ----------
    if (isIdle) {
      stage.innerHTML = `
        <div class="qru-idle-card" id="qruIdleDropzone">
          <div class="qru-idle-icon"><i data-lucide="scan-line"></i></div>
          <div class="qru-idle-title">สแกนได้ทีเดียว 1 ถึง 16 โค้ด</div>
          <p class="qru-idle-sub">
            รองรับโปสเตอร์หลาย QR Code, โลโก้ LINE ตรงกลาง, PromptPay, Wi-Fi และบาร์โค้ด
          </p>

          <div class="qru-idle-actions">
            <button type="button" id="qruIdleCamBtn" class="qru-big-btn primary">
              <i data-lucide="camera"></i> เปิดกล้องสแกน (แนะนำ)
            </button>
            <button type="button" id="qruIdleUploadBtn" class="qru-big-btn secondary">
              <i data-lucide="image-up"></i> เลือกรูปโปสเตอร์จากเครื่อง
            </button>
            <input type="file" id="qruFileInput" accept="image/*" class="hidden" />
          </div>

          <div class="text-xs" style="color:#94a3b8;">
            วางภาพแคปด้วย <code style="color:#fde68a;">Ctrl+V</code> หรือลากไฟล์รูปมาวางได้เลย
          </div>

          <div class="qru-idle-opts">
            <button type="button" id="qruBtnModeQuick" class="qru-ghost-pill">
              <i data-lucide="sliders-horizontal"></i>
              <span>โหมด: ${this._sweepMode ? 'กวาดสะสมหลายป้าย' : 'จับหลายอันพร้อมกัน'}</span>
            </button>
            <button type="button" id="qruBtnSoundQuick" class="qru-ghost-pill">
              <i data-lucide="${this._soundEnabled ? 'volume-2' : 'volume-x'}"></i>
              <span>เสียง: ${this._soundEnabled ? 'เปิด' : 'ปิด'}</span>
            </button>
          </div>
        </div>
      `;

      this._bindIdleScanEvents(stage);
      return;
    }

    // ---------- จังหวะที่ 2 (กล้องสด) & จังหวะที่ 3 (มีผลลัพธ์ / ภาพโปสเตอร์) ----------
    const showCamShell = this._scanning || (hasStatic && this._showPosterPreview);

    stage.innerHTML = `
      <div class="qru-scan-workspace ${hasResults ? 'has-results' : ''}">
        <input type="file" id="qruFileInput" accept="image/*" class="hidden" />

        <!-- ฝั่งกล้อง / ภาพโปสเตอร์ -->
        <div style="display:flex;flex-direction:column;gap:8px;">
          ${showCamShell ? `
            <div class="qru-cam-shell">
              <div class="qru-cam-topbar">
                <span class="qru-cam-status-chip" id="qruCamStatusChip">
                  ${this._scanning
                    ? (this._frozen ? `❄️ แช่ภาพแล้ว • พบ ${this._detectedItems.length} โค้ด` : `● กำลังสแกนสด • พบแล้ว ${this._detectedItems.length} อัน`)
                    : `🖼️ ภาพโปสเตอร์ • พบ ${this._detectedItems.length} โค้ด (แตะที่กรอบสีเขียวได้)`}
                </span>

                <div class="qru-cam-mini-acts">
                  ${this._scanning && this._hasTorch ? `
                    <button type="button" id="qruBtnTorch" class="qru-cam-ico-btn ${this._torchOn ? 'active' : ''}" title="เปิด/ปิดไฟฉาย">
                      <i data-lucide="flashlight"></i>
                    </button>
                  ` : ''}
                  ${this._scanning && this._availableCams.length > 1 ? `
                    <button type="button" id="qruBtnSwitchCam" class="qru-cam-ico-btn" title="สลับกล้อง">
                      <i data-lucide="switch-camera"></i>
                    </button>
                  ` : ''}
                  <button type="button" id="qruBtnSound" class="qru-cam-ico-btn" title="เปิด/ปิดเสียงติ๊ง">
                    <i data-lucide="${this._soundEnabled ? 'volume-2' : 'volume-x'}"></i>
                  </button>
                  ${!this._scanning && hasStatic ? `
                    <button type="button" id="qruBtnTogglePoster" class="qru-cam-ico-btn" title="ซ่อนภาพเพื่อดูรายการเต็มจอ">
                      <i data-lucide="chevron-up"></i>
                    </button>
                  ` : ''}
                </div>
              </div>

              <div class="qru-viewport ${hasResults && !this._scanning ? 'is-compact' : ''}" id="qruViewport">
                <video id="qruVideo" playsinline muted autoplay class="${this._scanning && !this._frozen ? '' : 'hidden'}"></video>
                <canvas id="qruStaticCanvas" class="${(this._frozen || hasStatic) ? '' : 'hidden'}"></canvas>
                <canvas id="qruArCanvas"></canvas>
                <div id="qruLaserLine" class="qru-laser ${this._scanning && !this._frozen ? '' : 'hidden'}"></div>
                <canvas id="qruCaptureCanvas" class="hidden"></canvas>
              </div>

              ${this._scanning ? `
                <!-- แถบนิ้วโป้งสำหรับกล้องสด (3 จุดกดง่าย) -->
                <div class="qru-cam-thumbbar">
                  <div class="qru-thumb-side">
                    <button type="button" id="qruBtnZoomCycle" class="qru-zoom-pill" title="แตะสลับระดับซูม">
                      🔍 ${this._zoomLevel.toFixed(1)}x
                    </button>
                  </div>

                  <button type="button" id="qruBtnFreeze" class="qru-capture-btn">
                    <i data-lucide="${this._frozen ? 'play' : 'snowflake'}"></i>
                    <span>${this._frozen ? 'สแกนต่อ' : 'แช่ภาพ & เลือก'}</span>
                  </button>

                  <div class="qru-thumb-side right">
                    <button type="button" id="qruBtnStopCam" class="qru-close-cam-btn">ปิดกล้อง</button>
                  </div>
                </div>
              ` : `
                <!-- แถบเครื่องมือใต้ภาพโปสเตอร์ -->
                <div class="qru-poster-bar">
                  <div style="display:flex;gap:6px;flex-wrap:wrap;">
                    <button type="button" id="qruBtnCamAgain" class="btn btn-primary btn-sm" style="font-size:0.75rem;">
                      <i data-lucide="camera"></i> เปิดกล้อง
                    </button>
                    <button type="button" id="qruBtnUploadAgain" class="btn btn-outline btn-sm" style="font-size:0.75rem;">
                      <i data-lucide="image-up"></i> เลือกรูปใหม่
                    </button>
                  </div>
                  <button type="button" id="qruBtnRescanDeep" class="btn btn-ghost btn-sm" style="font-size:0.75rem;">
                    <i data-lucide="sparkles"></i> สแกนลึกซ้ำ
                  </button>
                </div>
              `}
            </div>
          ` : `
            <!-- กรณีพับภาพโปสเตอร์ไว้ -->
            <div style="display:flex;align-items:center;justify-content:space-between;gap:8px;flex-wrap:wrap;padding:8px 12px;border-radius:12px;background:var(--bg-subtle);border:1px solid var(--border-color);">
              <div style="display:flex;gap:6px;flex-wrap:wrap;">
                <button type="button" id="qruBtnCamAgain" class="btn btn-primary btn-sm" style="font-size:0.76rem;">
                  <i data-lucide="camera"></i> สแกนกล้อง
                </button>
                <button type="button" id="qruBtnUploadAgain" class="btn btn-outline btn-sm" style="font-size:0.76rem;">
                  <i data-lucide="image-up"></i> เลือกรูปใหม่
                </button>
              </div>
              ${hasStatic ? `
                <button type="button" id="qruBtnTogglePoster" class="btn btn-ghost btn-sm" style="font-size:0.76rem;">
                  <i data-lucide="image"></i> ดูภาพโปสเตอร์
                </button>
              ` : ''}
            </div>
          `}
        </div>

        <!-- ฝั่งรายการผลลัพธ์ (Stacked 3-Layer Cards + Sticky Batch Bar) -->
        <div class="qru-cards-col" id="qruResultsCol">
          ${this._renderResultsColumnHtml()}
        </div>
      </div>
    `;

    this._bindActiveScanEvents(stage);

    if (hasStatic && !this._scanning && this._showPosterPreview) {
      this._paintStaticCanvasAndAr();
    }
  },

  _bindIdleScanEvents(stage) {
    const fileInp = stage.querySelector('#qruFileInput');
    const triggerUpload = () => { if (fileInp) fileInp.click(); };

    const btnCam = stage.querySelector('#qruIdleCamBtn');
    const btnUp = stage.querySelector('#qruIdleUploadBtn');
    const btnMode = stage.querySelector('#qruBtnModeQuick');
    const btnSound = stage.querySelector('#qruBtnSoundQuick');
    const dz = stage.querySelector('#qruIdleDropzone');

    if (btnCam) btnCam.addEventListener('click', () => this.startCamera());
    if (btnUp) btnUp.addEventListener('click', triggerUpload);
    if (fileInp) {
      fileInp.addEventListener('change', (e) => {
        const f = e.target.files && e.target.files[0];
        if (f) this.decodeImageFile(f);
        fileInp.value = '';
      });
    }

    if (btnMode) {
      btnMode.addEventListener('click', () => {
        this._sweepMode = !this._sweepMode;
        this._renderScanTab(stage);
        if (window.lucide) window.lucide.createIcons({ nodes: [stage] });
        NEXUS.UI.toast(
          this._sweepMode ? 'เปลี่ยนเป็นโหมดกวาดสะสมต่อเนื่องหลายป้าย' : 'เปลี่ยนเป็นโหมดจับพร้อมกันหลายอันในภาพเดียว',
          'info'
        );
      });
    }

    if (btnSound) {
      btnSound.addEventListener('click', () => {
        this._soundEnabled = !this._soundEnabled;
        this._renderScanTab(stage);
        if (window.lucide) window.lucide.createIcons({ nodes: [stage] });
      });
    }

    if (dz) {
      dz.addEventListener('dragover', (e) => { e.preventDefault(); dz.classList.add('dragover'); });
      dz.addEventListener('dragleave', () => dz.classList.remove('dragover'));
      dz.addEventListener('drop', (e) => {
        e.preventDefault();
        dz.classList.remove('dragover');
        const f = e.dataTransfer && e.dataTransfer.files && e.dataTransfer.files[0];
        if (f && String(f.type || '').startsWith('image/')) this.decodeImageFile(f);
      });
    }
  },

  _bindActiveScanEvents(stage) {
    const fileInp = stage.querySelector('#qruFileInput');
    const bind = (sel, fn) => {
      const el = stage.querySelector(sel);
      if (el) el.addEventListener('click', fn);
    };

    bind('#qruBtnCamAgain', () => this.startCamera());
    bind('#qruBtnUploadAgain', () => { if (fileInp) fileInp.click(); });
    bind('#qruBtnStopCam', () => {
      this.stopCamera();
      this._renderActiveTabBody();
    });
    bind('#qruBtnFreeze', () => this._toggleFreezeAndDeepScan());
    bind('#qruBtnTorch', () => this._toggleTorch());
    bind('#qruBtnSwitchCam', () => this._cycleCamera());
    bind('#qruBtnZoomCycle', () => this._cycleZoomLevel());
    bind('#qruBtnTogglePoster', () => {
      this._showPosterPreview = !this._showPosterPreview;
      this._renderActiveTabBody();
    });

    bind('#qruBtnSound', () => {
      this._soundEnabled = !this._soundEnabled;
      const btn = document.getElementById('qruBtnSound');
      if (btn) {
        btn.innerHTML = `<i data-lucide="${this._soundEnabled ? 'volume-2' : 'volume-x'}"></i>`;
        if (window.lucide) window.lucide.createIcons({ nodes: [btn] });
      }
      NEXUS.UI.toast(this._soundEnabled ? 'เปิดเสียงติ๊งแล้ว' : 'ปิดเสียงติ๊งแล้ว', 'info');
    });

    bind('#qruBtnRescanDeep', async () => {
      if (!this._staticImageCanvas || !NEXUS.QR_ENGINE) return;
      NEXUS.UI.showLoading('กำลังสแกนลึก (Deep Rescue)...');
      try {
        const items = await NEXUS.QR_ENGINE.scanCanvas(this._staticImageCanvas, {
          mode: 'deep',
          maxCodes: 16,
          extractLabelCrops: true
        });
        this._ingestDetectedItems(items, { replace: true });
        this._paintStaticCanvasAndAr();
      } finally {
        NEXUS.UI.hideLoading();
      }
    });

    if (fileInp) {
      fileInp.addEventListener('change', (e) => {
        const f = e.target.files && e.target.files[0];
        if (f) this.decodeImageFile(f);
        fileInp.value = '';
      });
    }

    const arCanvas = stage.querySelector('#qruArCanvas');
    if (arCanvas) arCanvas.addEventListener('click', (e) => this._handleArCanvasClick(e));

    const resCol = stage.querySelector('#qruResultsCol');
    if (resCol) this._bindResultsColumnEvents(resCol);
  },

  /* ==================== 4. กล้อง Full HD, ซูมแตะวน, ไฟฉาย, แช่ภาพ & สแกนลึก ==================== */

  async startCamera(preferredDeviceId = '') {
    if (!navigator.mediaDevices || !navigator.mediaDevices.getUserMedia) {
      NEXUS.UI.toast('เบราว์เซอร์นี้ไม่รองรับการเปิดกล้อง (ใช้ปุ่มเลือกรูปหรือ Ctrl+V แทนได้)', 'error');
      return;
    }

    this.stopCamera();
    this._frozen = false;
    this._staticImageCanvas = null;
    this._zoomLevel = 1;
    this._torchOn = false;
    this._showPosterPreview = true;

    const constraints = preferredDeviceId
      ? { deviceId: { exact: preferredDeviceId }, width: { ideal: 1920 }, height: { ideal: 1080 } }
      : { facingMode: { ideal: 'environment' }, width: { ideal: 1920 }, height: { ideal: 1080 } };

    try {
      this._stream = await navigator.mediaDevices.getUserMedia({ video: constraints, audio: false });
      this._videoTrack = this._stream.getVideoTracks()[0] || null;
      this._scanning = true;

      this._detectCameraCapabilities();
      await this._loadCameraDevices();

      // วาดหน้าจอกล้องสด (State 2)
      const stage = document.getElementById('qruTabStage');
      if (stage && this._activeTab === 'scan') {
        this._renderScanTab(stage);
        if (window.lucide) window.lucide.createIcons({ nodes: [stage] });
      }

      const video = document.getElementById('qruVideo');
      if (video) {
        video.srcObject = this._stream;
        await video.play();
      }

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
        this._zoomMax = Math.min(5, Number(caps.zoom.max || 4));
      }
      if (caps && Array.isArray(caps.focusMode) && caps.focusMode.includes('continuous')) {
        this._videoTrack.applyConstraints({ advanced: [{ focusMode: 'continuous' }] }).catch(() => {});
      }
    } catch (e) {}
  },

  async _loadCameraDevices() {
    this._availableCams = [];
    if (!navigator.mediaDevices || !navigator.mediaDevices.enumerateDevices) return;
    try {
      const devices = await navigator.mediaDevices.enumerateDevices();
      this._availableCams = devices.filter(d => d.kind === 'videoinput');
      if (this._videoTrack && this._videoTrack.getSettings) {
        this._selectedDeviceId = this._videoTrack.getSettings().deviceId || this._selectedDeviceId;
      }
    } catch (e) {}
  },

  _cycleCamera() {
    if (this._availableCams.length <= 1) return;
    const curIdx = this._availableCams.findIndex(c => c.deviceId === this._selectedDeviceId);
    const nextCam = this._availableCams[(curIdx + 1) % this._availableCams.length];
    if (nextCam) {
      this._selectedDeviceId = nextCam.deviceId;
      this.startCamera(nextCam.deviceId);
    }
  },

  _cycleZoomLevel() {
    const steps = [1, 1.5, 2, 3].filter(z => z <= this._zoomMax);
    const curIdx = steps.findIndex(z => Math.abs(z - this._zoomLevel) < 0.15);
    const nextZ = steps[(curIdx + 1) % steps.length] || 1;
    this._applyZoom(nextZ);
  },

  _applyZoom(val) {
    const z = Math.max(this._zoomMin, Math.min(this._zoomMax, Number(val || 1)));
    this._zoomLevel = z;

    const btn = document.getElementById('qruBtnZoomCycle');
    if (btn) btn.textContent = `🔍 ${z.toFixed(1)}x`;

    const video = document.getElementById('qruVideo');
    if (this._hasHardwareZoom && this._videoTrack) {
      this._videoTrack.applyConstraints({ advanced: [{ zoom: z }] }).catch(() => {
        if (video) video.style.transform = `scale(${z})`;
      });
    } else if (video) {
      video.style.transform = z > 1 ? `scale(${z})` : '';
    }
  },

  async _toggleTorch() {
    if (!this._videoTrack || !this._hasTorch) return;
    const next = !this._torchOn;
    try {
      await this._videoTrack.applyConstraints({ advanced: [{ torch: next }] });
      this._torchOn = next;
      const btn = document.getElementById('qruBtnTorch');
      if (btn) btn.classList.toggle('active', next);
    } catch (err) {
      NEXUS.UI.toast('ไม่สามารถควบคุมไฟฉายบนอุปกรณ์นี้ได้', 'warning');
    }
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
    }
  },

  _captureVideoToCanvas(video, targetCanvas) {
    const vw = video.videoWidth || 1280;
    const vh = video.videoHeight || 720;
    const useDigitalCrop = !this._hasHardwareZoom && this._zoomLevel > 1.05;

    let sx = 0, sy = 0, sw = vw, sh = vh;
    if (useDigitalCrop) {
      sw = Math.round(vw / this._zoomLevel);
      sh = Math.round(vh / this._zoomLevel);
      sx = Math.round((vw - sw) / 2);
      sy = Math.round((vh - sh) / 2);
    }

    const maxSide = 1440;
    let outW = sw, outH = sh;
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
      const p = NEXUS.QR_ENGINE
        ? NEXUS.QR_ENGINE.scanCanvas(capCanvas, { mode: 'live', maxCodes: 12, extractLabelCrops: true })
        : Promise.resolve([]);

      p.then(items => {
        if (!this._scanning || this._frozen) return;
        if (items.length > 0) {
          this._ingestDetectedItems(items, { replace: false });
          this._drawArOverlay(items, w, h);
        } else {
          this._clearArCanvas();
        }
      }).catch(() => {}).finally(() => {
        this._scanBusy = false;
      });
    }

    this._rafId = requestAnimationFrame(() => this._scanLoop());
  },

  async _toggleFreezeAndDeepScan() {
    if (!this._scanning) return;

    const video = document.getElementById('qruVideo');
    const staticCvs = document.getElementById('qruStaticCanvas');
    const laser = document.getElementById('qruLaserLine');
    const btnFreeze = document.getElementById('qruBtnFreeze');
    const chip = document.getElementById('qruCamStatusChip');

    if (this._frozen) {
      this._frozen = false;
      this._staticImageCanvas = null;
      if (staticCvs) staticCvs.classList.add('hidden');
      if (video) video.classList.remove('hidden');
      if (laser) laser.classList.remove('hidden');
      if (btnFreeze) {
        btnFreeze.innerHTML = '<i data-lucide="snowflake"></i><span>แช่ภาพ & เลือก</span>';
        if (window.lucide) window.lucide.createIcons({ nodes: [btnFreeze] });
      }
      if (chip) chip.textContent = `● กำลังสแกนสด • พบแล้ว ${this._detectedItems.length} อัน`;
      this._clearArCanvas();
      this._scanLoop();
      return;
    }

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
    if (staticCvs) staticCvs.classList.remove('hidden');
    if (btnFreeze) {
      btnFreeze.innerHTML = '<i data-lucide="play"></i><span>สแกนต่อ</span>';
      if (window.lucide) window.lucide.createIcons({ nodes: [btnFreeze] });
    }
    this._paintStaticCanvasAndAr();

    try {
      NEXUS.UI.showLoading('กำลังสแกนลึกจับครบทุก QR ในภาพ...');
      const items = NEXUS.QR_ENGINE
        ? await NEXUS.QR_ENGINE.scanCanvas(snap, { mode: 'deep', maxCodes: 16, extractLabelCrops: true })
        : [];
      this._ingestDetectedItems(items, { replace: !this._sweepMode });
      this._paintStaticCanvasAndAr();
      if (chip) chip.textContent = `❄️ แช่ภาพแล้ว • พบ ${items.length} โค้ด`;
      if (items.length === 0) {
        NEXUS.UI.toast('ไม่พบ QR ในภาพที่แช่ไว้ กด "สแกนต่อ" แล้วขยับเข้าใกล้ขึ้นครับ', 'warning');
      }
    } finally {
      NEXUS.UI.hideLoading();
    }
  },

  async decodeImageFile(file) {
    if (!file) return;
    this.stopCamera();
    this._frozen = false;
    this._showPosterPreview = true;
    if (this._activeTab !== 'scan') this._switchTab('scan');

    NEXUS.UI.showLoading('กำลังสแกนลึก (Multi-QR + ตัดป้ายชื่อ)...');
    try {
      if (!NEXUS.QR_ENGINE || typeof NEXUS.QR_ENGINE.scanImageFile !== 'function') {
        throw new Error('ยังไม่พบเครื่องยนต์ js/12b_qr_engine_pro.js');
      }
      const result = await NEXUS.QR_ENGINE.scanImageFile(file);
      this._staticImageCanvas = result.canvas;
      this._staticSourceW = result.width;
      this._staticSourceH = result.height;

      this._ingestDetectedItems(result.items, { replace: !this._sweepMode });

      const stage = document.getElementById('qruTabStage');
      if (stage && this._activeTab === 'scan') {
        this._renderScanTab(stage);
        if (window.lucide) window.lucide.createIcons({ nodes: [stage] });
      }

      if (result.items.length > 0) {
        NEXUS.UI.toast(`ตรวจพบ ${result.items.length} QR Code พร้อมกัน!`, 'success');
      } else {
        NEXUS.UI.toast('ไม่พบ QR Code ในรูปภาพนี้ ลองใช้ภาพที่คมชัดขึ้นครับ', 'warning');
      }
    } catch (err) {
      NEXUS.UI.toast(err.message || 'ไม่สามารถอ่านรูปภาพนี้ได้', 'error');
    } finally {
      NEXUS.UI.hideLoading();
    }
  },

  /* ==================== 5. รวมผลลัพธ์ + วาดกรอบ AR นีออน ==================== */

  _ingestDetectedItems(newItems, { replace = false } = {}) {
    if (!Array.isArray(newItems)) return;

    let changed = false;
    if (replace) {
      this._detectedItems = newItems.map((it, i) => Object.assign({}, it, { index: i + 1 }));
      this._selectedUids = new Set(this._detectedItems.map(it => it.uid));
      changed = true;
    } else {
      const map = new Map(this._detectedItems.map(it => [it.uid, it]));
      newItems.forEach(it => {
        if (!map.has(it.uid)) {
          map.set(it.uid, it);
          this._selectedUids.add(it.uid);
          changed = true;
        } else {
          const prev = map.get(it.uid);
          map.set(it.uid, Object.assign({}, prev, {
            corners: it.corners,
            box: it.box,
            labelThumbUrl: prev.labelThumbUrl || it.labelThumbUrl
          }));
        }
      });
      const merged = Array.from(map.values());
      const sorted = (NEXUS.QR_ENGINE && typeof NEXUS.QR_ENGINE._sortSpatially === 'function' && !this._sweepMode)
        ? NEXUS.QR_ENGINE._sortSpatially(merged)
        : merged;
      this._detectedItems = sorted.map((it, i) => Object.assign({}, it, { index: i + 1 }));
    }

    const brandNew = this._detectedItems.filter(it => !this._seenBeepUids.has(it.uid));
    if (brandNew.length > 0) {
      brandNew.forEach(it => this._seenBeepUids.add(it.uid));
      if (this._soundEnabled && NEXUS.QR_ENGINE) NEXUS.QR_ENGINE.playLockBeep(this._detectedItems.length);
      if (NEXUS.QR_ENGINE) NEXUS.QR_ENGINE.recordToHistory(brandNew);
      this._enrichUrlTitlesAsync(brandNew);
    }

    this._syncTabBadges();

    const chip = document.getElementById('qruCamStatusChip');
    if (chip && this._scanning && !this._frozen) {
      chip.textContent = `● กำลังสแกนสด • พบแล้ว ${this._detectedItems.length} อัน`;
    }

    if (changed) {
      this._refreshResultsColumnDom();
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
      } catch (e) {}
    }
  },

  _updateSingleCardTitleDom(uid, title) {
    const el = document.querySelector(`#qruResultsCol [data-qru-card-title="${uid}"]`);
    if (el && title) el.textContent = title;
  },

  _paintStaticCanvasAndAr() {
    const staticCvs = document.getElementById('qruStaticCanvas');
    if (!staticCvs || !this._staticImageCanvas) return;
    staticCvs.width = this._staticImageCanvas.width;
    staticCvs.height = this._staticImageCanvas.height;
    const ctx = staticCvs.getContext('2d');
    ctx.drawImage(this._staticImageCanvas, 0, 0);

    requestAnimationFrame(() => {
      this._drawArOverlay(this._detectedItems, this._staticImageCanvas.width, this._staticImageCanvas.height);
    });
  },

  _computeContainRect(boxW, boxH, srcW, srcH) {
    if (!boxW || !boxH || !srcW || !srcH) return { ox: 0, oy: 0, rw: boxW, rh: boxH, sx: 1, sy: 1 };
    const boxRatio = boxW / boxH;
    const srcRatio = srcW / srcH;
    let rw = boxW, rh = boxH, ox = 0, oy = 0;
    if (srcRatio > boxRatio) {
      rw = boxW; rh = boxW / srcRatio; oy = (boxH - rh) / 2;
    } else {
      rh = boxH; rw = boxH * srcRatio; ox = (boxW - rw) / 2;
    }
    return { ox, oy, rw, rh, sx: rw / srcW, sy: rh / srcH };
  },

  _clearArCanvas() {
    const ar = document.getElementById('qruArCanvas');
    if (!ar) return;
    ar.getContext('2d').clearRect(0, 0, ar.width, ar.height);
  },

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
      const isHi = it.uid === this._activeHighlightUid;
      const isDanger = it.analysis && it.analysis.security && it.analysis.security.level === 'danger';
      const stroke = isDanger ? '#ef4444' : (isHi ? '#fbbf24' : '#22c55e');
      const fill = isDanger ? 'rgba(239,68,68,0.22)' : (isHi ? 'rgba(251,191,36,0.28)' : 'rgba(34,197,94,0.18)');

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
        ctx.rect(map.ox + it.box.x * map.sx, map.oy + it.box.y * map.sy, it.box.w * map.sx, it.box.h * map.sy);
      }
      ctx.fillStyle = fill;
      ctx.fill();
      ctx.lineWidth = isHi ? 3.5 : 2.5;
      ctx.strokeStyle = stroke;
      ctx.shadowColor = stroke;
      ctx.shadowBlur = 10;
      ctx.stroke();
      ctx.restore();

      const bx = map.ox + it.box.x * map.sx;
      const by = map.oy + it.box.y * map.sy;
      const lbl = `#${it.index}`;
      ctx.save();
      ctx.font = '800 13px "Prompt", sans-serif';
      const tw = ctx.measureText(lbl).width + 14;
      const th = 22;
      const rx = Math.max(4, Math.min(cw - tw - 4, bx));
      const ry = Math.max(4, by - th - 4);
      ctx.fillStyle = stroke;
      ctx.beginPath();
      ctx.roundRect ? ctx.roundRect(rx, ry, tw, th, 6) : ctx.rect(rx, ry, tw, th);
      ctx.fill();
      ctx.fillStyle = isHi ? '#0f172a' : '#ffffff';
      ctx.textBaseline = 'middle';
      ctx.textAlign = 'center';
      ctx.fillText(lbl, rx + tw / 2, ry + th / 2 + 0.5);
      ctx.restore();
    });
  },

  _handleArCanvasClick(e) {
    if (!this._lastRenderMap) return;
    const rect = e.currentTarget.getBoundingClientRect();
    const cx = e.clientX - rect.left;
    const cy = e.clientY - rect.top;
    const { map, items } = this._lastRenderMap;

    for (const it of items) {
      if (!it.box) continue;
      const x1 = map.ox + it.box.x * map.sx - 10;
      const y1 = map.oy + it.box.y * map.sy - 26;
      const x2 = map.ox + (it.box.x + it.box.w) * map.sx + 10;
      const y2 = map.oy + (it.box.y + it.box.h) * map.sy + 10;

      if (cx >= x1 && cx <= x2 && cy >= y1 && cy <= y2) {
        this._activeHighlightUid = it.uid;
        if (this._staticImageCanvas) {
          this._drawArOverlay(this._detectedItems, this._staticImageCanvas.width, this._staticImageCanvas.height);
        }
        this._refreshResultsColumnDom();
        const card = document.querySelector(`#qruResultsCol [data-qru-card="${it.uid}"]`);
        if (card && typeof card.scrollIntoView === 'function') {
          card.scrollIntoView({ behavior: 'smooth', block: 'center' });
        }
        return;
      }
    }
  },

  /* ==================== 6. การ์ดผลลัพธ์ 3 ชั้นเต็มความกว้าง + แถบ Batch ลอยล่าง ==================== */

  _renderResultsColumnHtml() {
    const esc = NEXUS.UI.escapeHtml;
    const count = this._detectedItems.length;

    if (count === 0) {
      return `
        <div class="card" style="padding:18px 14px;text-align:center;background:var(--bg-subtle);">
          <div style="font-weight:700;font-size:0.9rem;color:var(--text-primary);">กำลังรอตรวจจับ QR Code...</div>
          <p class="text-xs text-muted" style="margin:4px 0 0;">
            หันกล้องให้เห็นตัว QR ชัดเจน หรือกดปุ่ม <strong>"แช่ภาพ &amp; เลือก"</strong> เพื่อสแกนครบทุกอันบนโปสเตอร์
          </p>
        </div>
      `;
    }

    const selItems = this._getSelectedItems();
    const selUrls = selItems.filter(it => it.analysis && it.analysis.kind === 'url');

    const cardsHtml = this._detectedItems.map(it => {
      const an = it.analysis || {};
      const sec = an.security || { level: 'info', badge: 'ปกติ', reason: '' };
      const isDanger = sec.level === 'danger';
      const isWarn = sec.level === 'warn';
      const checked = this._selectedUids.has(it.uid);
      const isHi = it.uid === this._activeHighlightUid;
      const titleText = it.fetchedTitle || an.displayTitle || it.data;
      const cleanSub = an.kind === 'url' ? this._extractHost(it.data) : (an.subtitle || it.data);

      // ปุ่มหลัก 1 ปุ่มที่ตรงกับประเภท Payload ที่สุด
      let primaryBtnHtml = '';
      if (an.kind === 'url') {
        primaryBtnHtml = `
          <button type="button" class="btn ${isDanger ? 'btn-danger' : 'btn-primary'} btn-sm qru-act-primary" data-qru-open-url="${esc(it.uid)}">
            <i data-lucide="external-link"></i> ${isDanger ? 'ตรวจสอบก่อนเปิด' : 'เปิดเลย'}
          </button>
        `;
      } else if (an.kind === 'wifi') {
        primaryBtnHtml = `
          <button type="button" class="btn btn-primary btn-sm qru-act-primary" data-qru-copy-wifi="${esc(it.uid)}">
            <i data-lucide="key-round"></i> ก๊อปรหัส Wi-Fi
          </button>
        `;
      } else if (an.kind === 'promptpay') {
        primaryBtnHtml = `
          <button type="button" class="btn btn-primary btn-sm qru-act-primary" data-qru-copy-pp="${esc(it.uid)}">
            <i data-lucide="banknote"></i> ก๊อปพร้อมเพย์
          </button>
        `;
      } else if (an.kind === 'calendar' && NEXUS.RBAC && NEXUS.RBAC.canAccessApp('calendar')) {
        primaryBtnHtml = `
          <button type="button" class="btn btn-primary btn-sm qru-act-primary" data-qru-add-cal="${esc(it.uid)}">
            <i data-lucide="calendar-plus"></i> เพิ่มลงปฏิทิน
          </button>
        `;
      } else if (an.kind === 'tel' && an.parsed && an.parsed.phone) {
        primaryBtnHtml = `
          <a href="tel:${esc(an.parsed.phone)}" class="btn btn-primary btn-sm qru-act-primary">
            <i data-lucide="phone"></i> โทรออก
          </a>
        `;
      } else {
        primaryBtnHtml = `
          <button type="button" class="btn btn-primary btn-sm qru-act-primary" data-qru-preview="${esc(it.uid)}">
            <i data-lucide="qr-code"></i> ดูรายละเอียด
          </button>
        `;
      }

      return `
        <article class="qru-stack-card ${isHi ? 'is-highlighted' : ''} ${isDanger ? 'is-danger' : ''}" data-qru-card="${esc(it.uid)}" style="--card-accent:${esc(an.color || '#1d4ed8')};">
          <!-- ชั้น 1: เลขลำดับ + ชื่อเต็มความกว้าง + แท็กความปลอดภัย -->
          <div class="qru-card-head">
            <input type="checkbox" data-qru-sel="${esc(it.uid)}" ${checked ? 'checked' : ''} style="margin-top:4px;width:16px;height:16px;cursor:pointer;" />
            <span class="qru-num-badge">#${it.index}</span>
            <div class="qru-card-title-wrap">
              <div class="qru-card-title" data-qru-card-title="${esc(it.uid)}">${esc(titleText)}</div>
              <div class="qru-card-meta">
                <span>${esc(an.categoryLabel || 'QR')}</span>
                <span>•</span>
                <span class="qru-sec-pill lvl-${esc(sec.level)}">${esc(sec.badge)}</span>
              </div>
            </div>
          </div>

          <!-- ชั้น 2: ป้ายชื่อจากโปสเตอร์ (ถ้ามี) + ลิงก์ 1 บรรทัดตัดท้าย -->
          ${it.labelThumbUrl ? `
            <div class="qru-label-crop-box" data-qru-zoom-label="${esc(it.uid)}" title="แตะเพื่อขยายดูป้ายชื่อจากโปสเตอร์">
              <img src="${it.labelThumbUrl}" alt="ป้ายชื่อ QR #${it.index}" />
            </div>
          ` : ''}

          <span class="qru-card-url" title="${esc(it.data)}">${esc(cleanSub)}</span>

          ${(isDanger || isWarn) ? `
            <div class="qru-alert-strip ${isWarn ? 'is-warn' : ''}">
              <strong>${isDanger ? '🚨 เตือนภัย:' : '⚠️ ข้อควรระวัง:'}</strong> ${esc(sec.reason)}
            </div>
          ` : ''}

          <!-- ชั้น 3: แถบปุ่ม 3 ปุ่มใหญ่กดง่าย (เปิดเลย | ก๊อป | ⋯) -->
          <div class="qru-card-foot">
            ${primaryBtnHtml}
            <button type="button" class="btn btn-outline btn-sm qru-act-copy" data-qru-copy="${esc(it.uid)}">
              <i data-lucide="copy"></i> ก๊อป
            </button>
            <button type="button" class="btn btn-outline btn-sm qru-act-more" data-qru-more="${esc(it.uid)}" title="ตัวเลือกเพิ่มเติม" aria-label="ตัวเลือกเพิ่มเติม">
              <i data-lucide="more-horizontal"></i>
            </button>
          </div>
        </article>
      `;
    }).join('');

    return `
      <div class="qru-section-head">
        <strong>พบทั้งหมด ${count} รายการ (ซ้าย → ขวา)</strong>
        <button type="button" id="qruBtnClearHits" class="btn btn-ghost btn-sm" style="color:var(--danger);font-size:0.76rem;padding:4px 8px;">
          ล้างผลลัพธ์
        </button>
      </div>

      ${cardsHtml}

      <!-- แถบจัดการยกชุดลอยด้านล่าง -->
      <div class="qru-sticky-batch" id="qruStickyBatch">
        <button type="button" id="qruBtnToggleSelAll" class="qru-batch-sel-btn">
          <i data-lucide="${selItems.length === count ? 'check-square' : 'square'}" style="width:15px;height:15px;"></i>
          <span>เลือก ${selItems.length}/${count}</span>
        </button>

        <div class="qru-batch-acts">
          <button type="button" id="qruBatchOpen" class="qru-batch-btn gold" ${selUrls.length === 0 ? 'disabled' : ''}>
            <i data-lucide="external-link"></i> เปิด (${selUrls.length})
          </button>
          <button type="button" id="qruBatchLine" class="qru-batch-btn" ${selItems.length === 0 ? 'disabled' : ''}>
            <i data-lucide="send"></i> ส่ง LINE
          </button>
          <button type="button" id="qruBatchMore" class="qru-batch-btn" style="padding:6px 9px;" ${selItems.length === 0 ? 'disabled' : ''} title="จัดการยกชุดเพิ่มเติม">
            <i data-lucide="more-horizontal"></i>
          </button>
        </div>
      </div>
    `;
  },

  _refreshResultsColumnDom() {
    const col = document.getElementById('qruResultsCol');
    if (!col) return;
    const ws = col.closest('.qru-scan-workspace');
    if (ws) ws.classList.toggle('has-results', this._detectedItems.length > 0);
    col.innerHTML = this._renderResultsColumnHtml();
    this._bindResultsColumnEvents(col);
    if (window.lucide) window.lucide.createIcons({ nodes: [col] });
  },

  _bindResultsColumnEvents(col) {
    const btnClear = col.querySelector('#qruBtnClearHits');
    if (btnClear) {
      btnClear.addEventListener('click', () => {
        this._detectedItems = [];
        this._selectedUids.clear();
        this._seenBeepUids.clear();
        this._activeHighlightUid = '';
        this._staticImageCanvas = null;
        this._frozen = false;
        this._syncTabBadges();
        this._renderActiveTabBody();
      });
    }

    col.querySelectorAll('[data-qru-sel]').forEach(chk => {
      chk.addEventListener('change', () => {
        const uid = chk.getAttribute('data-qru-sel');
        if (chk.checked) this._selectedUids.add(uid);
        else this._selectedUids.delete(uid);
        this._refreshResultsColumnDom();
      });
    });

    col.querySelectorAll('[data-qru-zoom-label]').forEach(box => {
      box.addEventListener('click', () => {
        const it = this._findDetected(box.getAttribute('data-qru-zoom-label'));
        if (it && it.labelThumbUrl) NEXUS.UI.openLightbox(it.labelThumbUrl, `ป้ายข้อความเหนือ QR #${it.index}`);
      });
    });

    col.querySelectorAll('[data-qru-open-url]').forEach(btn => {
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

    col.querySelectorAll('[data-qru-preview]').forEach(btn => {
      btn.addEventListener('click', () => {
        const it = this._findDetected(btn.getAttribute('data-qru-preview'));
        if (!it) return;
        this._currentText = it.data;
        this._currentCaption = it.fetchedTitle || (it.analysis && it.analysis.displayTitle) || '';
        this._switchTab('bridge');
      });
    });

    col.querySelectorAll('[data-qru-copy]').forEach(btn => {
      btn.addEventListener('click', () => {
        const it = this._findDetected(btn.getAttribute('data-qru-copy'));
        if (it) NEXUS.UI.copyText(it.data, `คัดลอกรายการ #${it.index} แล้ว`);
      });
    });

    col.querySelectorAll('[data-qru-copy-wifi]').forEach(btn => {
      btn.addEventListener('click', () => {
        const it = this._findDetected(btn.getAttribute('data-qru-copy-wifi'));
        const pass = it && it.analysis && it.analysis.parsed ? it.analysis.parsed.password : '';
        if (pass) NEXUS.UI.copyText(pass, `คัดลอกรหัส Wi-Fi "${it.analysis.parsed.ssid}" แล้ว`);
        else NEXUS.UI.toast('เครือข่าย Wi-Fi นี้ไม่มีรหัสผ่าน', 'info');
      });
    });

    col.querySelectorAll('[data-qru-copy-pp]').forEach(btn => {
      btn.addEventListener('click', () => {
        const it = this._findDetected(btn.getAttribute('data-qru-copy-pp'));
        const target = it && it.analysis && it.analysis.parsed ? it.analysis.parsed.targetVal : '';
        NEXUS.UI.copyText(target || (it ? it.data : ''), 'คัดลอกข้อมูลพร้อมเพย์แล้ว');
      });
    });

    col.querySelectorAll('[data-qru-add-cal]').forEach(btn => {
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

    // ปุ่ม "⋯" ประจำแต่ละการ์ดผลสแกน
    col.querySelectorAll('[data-qru-more]').forEach(btn => {
      btn.addEventListener('click', () => {
        const it = this._findDetected(btn.getAttribute('data-qru-more'));
        if (!it) return;
        const isUrl = it.analysis && it.analysis.kind === 'url';
        const isImp = NEXUS.AUTH && NEXUS.AUTH.isImpersonating();
        const title = it.fetchedTitle || (it.analysis && it.analysis.displayTitle) || `รายการ #${it.index}`;

        const actions = [
          {
            icon: 'qr-code',
            label: isUrl ? 'ดูพรีวิวเว็บ / สร้างภาพ QR' : 'สร้างภาพ QR จากข้อความนี้',
            run: () => {
              this._currentText = it.data;
              this._currentCaption = title;
              this._bridgePreviewOpen = Boolean(isUrl);
              this._switchTab('bridge');
            }
          },
          {
            icon: 'laptop',
            label: 'ยิงขึ้นจอคอม (Cloud Clipboard)',
            disabled: isImp,
            run: () => this._beamItemsToPc([it])
          },
          {
            icon: 'folder-plus',
            label: 'เก็บเข้า Smart Vault',
            disabled: !isUrl || isImp,
            run: () => this._batchSaveToSmartVault([it])
          },
          {
            icon: 'layout-grid',
            label: 'เพิ่มเข้าแผ่นรวม QR (A4)',
            run: () => {
              this._sheetItems.push({ label: title.slice(0, 60), url: it.data });
              this._switchTab('sheet');
              NEXUS.UI.toast('เพิ่มรายการลงแผ่นรวม A4 แล้ว', 'success');
            }
          }
        ];

        if (it.labelThumbUrl) {
          actions.push({
            icon: 'zoom-in',
            label: 'ขยายภาพป้ายชื่อจากโปสเตอร์',
            run: () => NEXUS.UI.openLightbox(it.labelThumbUrl, `ป้ายข้อความเหนือ QR #${it.index}`)
          });
        }

        this._openActionSheet(`#${it.index} ${title}`, this._extractHost(it.data), actions);
      });
    });

    // แถบจัดการยกชุดด้านล่าง (Sticky Batch Bar)
    const btnSelAll = col.querySelector('#qruBtnToggleSelAll');
    if (btnSelAll) {
      btnSelAll.addEventListener('click', () => {
        if (this._selectedUids.size === this._detectedItems.length) this._selectedUids.clear();
        else this._detectedItems.forEach(it => this._selectedUids.add(it.uid));
        this._refreshResultsColumnDom();
      });
    }

    const btnBatchOpen = col.querySelector('#qruBatchOpen');
    if (btnBatchOpen) btnBatchOpen.addEventListener('click', () => this._batchOpenSelectedUrls());

    const btnBatchLine = col.querySelector('#qruBatchLine');
    if (btnBatchLine) btnBatchLine.addEventListener('click', () => this._batchCopyForLine());

    const btnBatchMore = col.querySelector('#qruBatchMore');
    if (btnBatchMore) {
      btnBatchMore.addEventListener('click', () => {
        const sel = this._getSelectedItems();
        const selUrls = sel.filter(it => it.analysis && it.analysis.kind === 'url');
        const isImp = NEXUS.AUTH && NEXUS.AUTH.isImpersonating();

        this._openActionSheet(
          `จัดการยกชุด (${sel.length} รายการ)`,
          'เลือกคำสั่งสำหรับรายการที่ติ๊กไว้ทั้งหมด',
          [
            {
              icon: 'laptop',
              label: `ยิงขึ้นจอคอมทั้งหมด (${sel.length} รายการ)`,
              disabled: isImp,
              run: () => this._beamItemsToPc(sel)
            },
            {
              icon: 'folder-plus',
              label: `เก็บเข้า Smart Vault (${selUrls.length} ลิงก์)`,
              disabled: selUrls.length === 0 || isImp,
              run: () => this._batchSaveToSmartVault(selUrls)
            },
            {
              icon: 'printer',
              label: `ส่งไปทำแผ่นรวม QR ลง A4 (${sel.length} รายการ)`,
              run: () => {
                this._sheetItems = sel.map(it => ({
                  label: (it.fetchedTitle || (it.analysis && it.analysis.displayTitle) || `รายการ #${it.index}`).slice(0, 60),
                  url: it.data
                }));
                this._switchTab('sheet');
                NEXUS.UI.toast(`ส่ง ${sel.length} รายการเข้าแผ่นรวม A4 แล้ว`, 'success');
              }
            }
          ]
        );
      });
    }
  },

  /* ==================== 7. Reusable Action Sheet (เมนู "⋯" สะอาดตา ไม่โดนตัดขอบ) ==================== */

  _openActionSheet(title, subtitle, actions) {
    this._closeActionSheet();
    const esc = NEXUS.UI.escapeHtml;

    const backdrop = document.createElement('div');
    backdrop.id = 'qruActionSheetBackdrop';
    backdrop.className = 'qru-as-backdrop';
    backdrop.innerHTML = `
      <div class="qru-as-panel" role="dialog" aria-modal="true">
        <div class="qru-as-head">
          <div style="min-width:0;flex:1;">
            <div style="font-weight:700;font-size:0.94rem;color:var(--text-primary);word-break:break-word;">${esc(title || 'ตัวเลือกเพิ่มเติม')}</div>
            ${subtitle ? `<div class="text-xs text-muted" style="margin-top:2px;white-space:nowrap;overflow:hidden;text-overflow:ellipsis;">${esc(subtitle)}</div>` : ''}
          </div>
          <button type="button" id="qruAsClose" class="btn-icon-sm" aria-label="ปิด"><i data-lucide="x"></i></button>
        </div>
        <div class="qru-as-list">
          ${actions.map((a, idx) => `
            <button type="button" class="qru-as-item ${a.danger ? 'is-danger' : ''}" data-qru-as-idx="${idx}" ${a.disabled ? 'disabled' : ''}>
              <i data-lucide="${esc(a.icon || 'chevron-right')}"></i>
              <span>${esc(a.label)}</span>
            </button>
          `).join('')}
        </div>
      </div>
    `;

    backdrop.addEventListener('click', (e) => {
      if (e.target === backdrop) this._closeActionSheet();
    });

    const closeBtn = backdrop.querySelector('#qruAsClose');
    if (closeBtn) closeBtn.addEventListener('click', () => this._closeActionSheet());

    backdrop.querySelectorAll('[data-qru-as-idx]').forEach(btn => {
      btn.addEventListener('click', () => {
        const act = actions[Number(btn.getAttribute('data-qru-as-idx'))];
        this._closeActionSheet();
        if (act && typeof act.run === 'function') act.run();
      });
    });

    document.body.appendChild(backdrop);
    if (window.lucide) window.lucide.createIcons({ nodes: [backdrop] });
  },

  _closeActionSheet() {
    const el = document.getElementById('qruActionSheetBackdrop');
    if (el) el.remove();
  },

  /* ==================== 8. Batch Actions & Danger Confirm ==================== */

  _batchOpenSelectedUrls() {
    const urls = this._getSelectedItems().filter(it => it.analysis && it.analysis.kind === 'url');
    if (urls.length === 0) return;

    const safeUrls = urls.filter(it => !(it.analysis.security && it.analysis.security.level === 'danger'));
    if (safeUrls.length < urls.length) {
      NEXUS.UI.toast('ระบบข้ามลิงก์เสี่ยงอันตรายให้อัตโนมัติ (กรุณากดตรวจสอบรายอัน)', 'warning');
    }
    if (safeUrls.length === 0) return;

    let blocked = 0;
    safeUrls.forEach(it => {
      const w = window.open(it.data, '_blank', 'noopener,noreferrer');
      if (!w) blocked++;
    });

    if (blocked > 0) {
      NEXUS.UI.toast(`เปิดแล้ว ${safeUrls.length - blocked}/${safeUrls.length} แท็บ (เบราว์เซอร์บล็อก Pop-up หลายแท็บ — แตะเปิดทีละใบได้ครับ)`, 'warning');
    } else {
      NEXUS.UI.toast(`เปิด ${safeUrls.length} ลิงก์พร้อมกันเรียบร้อยแล้ว`, 'success');
    }
  },

  _batchCopyForLine() {
    const sel = this._getSelectedItems();
    if (sel.length === 0) return;
    const lines = [`📌 สรุปรายการจาก QR Code (${sel.length} รายการ)`];
    sel.forEach((it, idx) => {
      const title = it.fetchedTitle || (it.analysis && it.analysis.displayTitle) || `รายการที่ ${idx + 1}`;
      lines.push(`${idx + 1}. ${title}`);
      lines.push(`   ${it.data}`);
    });
    NEXUS.UI.copyText(lines.join('\n'), `คัดลอกครบ ${sel.length} รายการพร้อมส่ง LINE แล้ว`);
  },

  _openDangerConfirmDrawer(item) {
    const esc = NEXUS.UI.escapeHtml;
    const sec = (item.analysis && item.analysis.security) || {};
    NEXUS.UI.openPreview(
      '🚨 ตรวจพบลิงก์เสี่ยงอันตราย',
      `#${item.index} • ${sec.badge || 'ความเสี่ยงสูง'}`,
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
          <a href="${esc(item.data)}" target="_blank" rel="noopener noreferrer" class="btn btn-danger btn-sm">ยืนยันเปิดลิงก์นี้</a>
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
      : items.map((it, i) => `${i + 1}. ${it.fetchedTitle || it.title || (it.analysis && it.analysis.displayTitle) || ''}\n${it.data}`).join('\n\n');

    if (!NEXUS.STATE.settings) NEXUS.STATE.settings = {};
    NEXUS.STATE.settings.scratchpad = payloadText;

    try {
      NEXUS.UI.showLoading('กำลังยิงลิงก์ขึ้นจอคอม (Cloud Clipboard)...');
      await NEXUS.API.call('personal_settings_save', { key: 'scratchpad', value: payloadText });
      if (NEXUS.APP && NEXUS.APP.saveLocalCache) NEXUS.APP.saveLocalCache();
      NEXUS.UI.toast(`⚡ ยิง ${items.length} รายการขึ้นจอคอมเรียบร้อยแล้ว!`, 'success');
    } catch (err) {
      NEXUS.UI.copyText(payloadText, 'ซิงก์ไม่สำเร็จ — คัดลอกลงคลิปบอร์ดเครื่องนี้ให้แทนแล้ว');
    } finally {
      NEXUS.UI.hideLoading();
    }
  },

  async _batchSaveToSmartVault(targetItems) {
    const urls = (targetItems || []).filter(it => /^https?:\/\//i.test(String(it.data || '')));
    if (urls.length === 0) return;
    if (NEXUS.AUTH && NEXUS.AUTH.isImpersonating()) {
      return NEXUS.UI.toast('ไม่สามารถบันทึกในโหมดจำลองมุมมองได้', 'error');
    }

    try {
      NEXUS.UI.showLoading(`กำลังเก็บ ${urls.length} ลิงก์เข้า Smart Vault...`);
      let okCount = 0;
      for (const it of urls) {
        const title = it.fetchedTitle || it.title || (it.analysis && it.analysis.displayTitle) || this._extractHost(it.data);
        const catLbl = (it.analysis && it.analysis.categoryLabel) || it.categoryLabel || 'ลิงก์';
        const res = await NEXUS.API.call('vault_create', {
          title,
          category: 'ลิงก์และแหล่งข้อมูล',
          summary: `บันทึกจาก QR Studio (${catLbl})`,
          scope: 'all',
          tags: ['QR-Scan', catLbl],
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
      NEXUS.UI.toast(`📁 เก็บเข้า Smart Vault สำเร็จ ${okCount}/${urls.length} รายการ`, 'success');
    } catch (err) {
      NEXUS.UI.toast(err.message || 'บันทึกเข้า Smart Vault ไม่สำเร็จ', 'error');
    } finally {
      NEXUS.UI.hideLoading();
    }
  },

  /* ==================== 9. แท็บที่ 2: สร้าง (ลิงก์ → QR Code + พรีวิวเว็บแบบพับได้) ==================== */

  _renderBridgeTab(stage) {
    const esc = NEXUS.UI.escapeHtml;
    const initialVal = this._currentText || '';
    const portals = Array.isArray(NEXUS.STATE && NEXUS.STATE.portalItems) ? NEXUS.STATE.portalItems : [];
    const isDesktop = typeof window !== 'undefined' && window.innerWidth >= 900;
    const showPreviewBox = isDesktop || this._bridgePreviewOpen;

    stage.innerHTML = `
      <div class="qru-create-grid">
        <!-- คอลัมน์หลัก: วางลิงก์ + สร้าง QR -->
        <div style="display:flex;flex-direction:column;gap:11px;">
          <div class="form-group" style="margin-bottom:0;">
            <div style="display:flex;align-items:center;justify-content:space-between;gap:8px;flex-wrap:wrap;margin-bottom:4px;">
              <label for="qrbUrlInput" style="margin:0;">ลิงก์เว็บไซต์หรือข้อความ</label>
              ${portals.length > 0 ? `
                <select id="qrbPortalPick" class="form-control" style="width:auto;max-width:190px;min-height:28px;padding:2px 8px;font-size:0.76rem;">
                  <option value="">⚡ เลือกจากระบบงาน...</option>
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
                placeholder="วางลิงก์ https://... หรือข้อความ"
                autocomplete="off"
              />
              <button type="button" id="qrbBtnClear" class="btn-icon-sm" title="ล้าง">
                <i data-lucide="eraser"></i>
              </button>
            </div>
          </div>

          <div class="form-group" style="margin-bottom:0;">
            <input
              type="text"
              id="qrbCaptionInput"
              class="form-control"
              value="${esc(this._currentCaption)}"
              placeholder="หัวข้อใต้ภาพ QR เวลาโหลด .PNG (เว้นว่างได้)"
            />
          </div>

          <div id="qrbShieldInline"></div>

          <!-- การ์ด QR Code ตรงกลาง + 2 ปุ่มใหญ่ + ปุ่ม ⋯ -->
          <div class="qru-qr-stage-box">
            <div id="qrbQrCanvasBox" class="qru-qr-white-frame"></div>

            <div style="display:flex;gap:7px;width:100%;max-width:300px;">
              <button type="button" id="qrbBtnDownloadQr" class="btn btn-primary btn-sm" style="flex:1.2;justify-content:center;" disabled>
                <i data-lucide="download"></i> โหลด PNG
              </button>
              <button type="button" id="qrbBtnCopy" class="btn btn-outline btn-sm" style="flex:1;justify-content:center;" disabled>
                <i data-lucide="copy"></i> ก๊อปลิงก์
              </button>
              <button type="button" id="qrbBtnMore" class="btn btn-outline btn-sm" style="width:36px;padding:0;justify-content:center;" title="ตัวเลือกเพิ่มเติม" disabled>
                <i data-lucide="more-horizontal"></i>
              </button>
            </div>
          </div>

          ${!isDesktop ? `
            <button type="button" id="qrbBtnTogglePreview" class="qru-collapsible-head">
              <span style="display:inline-flex;align-items:center;gap:7px;">
                <i data-lucide="globe" style="width:16px;height:16px;color:var(--navy-800);"></i>
                <span>ดูพรีวิวหน้าเว็บจริง</span>
              </span>
              <i data-lucide="${showPreviewBox ? 'chevron-up' : 'chevron-down'}" style="width:16px;height:16px;"></i>
            </button>
          ` : ''}
        </div>

        <!-- คอลัมน์พรีวิวเว็บ (พับได้บนมือถือ เปิดเต็มบนคอม) -->
        <div id="qrbPreviewPanelWrap" class="qrb-right ${showPreviewBox ? '' : 'hidden'}">
          <div class="qrb-preview-bar">
            <div style="display:flex;align-items:center;gap:8px;min-width:0;flex:1;">
              <i data-lucide="globe" style="color:var(--navy-800);"></i>
              <span id="qrbPreviewHost" class="text-sm" style="font-weight:600;white-space:nowrap;overflow:hidden;text-overflow:ellipsis;">พรีวิวหน้าเว็บ</span>
            </div>

            <div style="display:flex;align-items:center;gap:5px;flex-shrink:0;">
              <div class="tabs-bar">
                <button type="button" class="tab-btn ${this._previewDevice === 'desktop' ? 'active' : ''}" data-qrb-device="desktop" title="จอคอม"><i data-lucide="monitor"></i></button>
                <button type="button" class="tab-btn ${this._previewDevice === 'mobile' ? 'active' : ''}" data-qrb-device="mobile" title="จอมือถือ"><i data-lucide="smartphone"></i></button>
              </div>
              <button type="button" id="qrbBtnReloadFrame" class="btn-icon-sm" title="โหลดใหม่" disabled><i data-lucide="refresh-cw"></i></button>
              <a id="qrbBtnOpenTab" href="#" target="_blank" rel="noopener" class="btn btn-primary btn-sm hidden">
                <i data-lucide="external-link"></i> เปิด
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
    const capEl = stage.querySelector('#qrbCaptionInput');
    const portalPick = stage.querySelector('#qrbPortalPick');
    const btnClear = stage.querySelector('#qrbBtnClear');
    const btnCopy = stage.querySelector('#qrbBtnCopy');
    const btnDl = stage.querySelector('#qrbBtnDownloadQr');
    const btnMore = stage.querySelector('#qrbBtnMore');
    const btnReload = stage.querySelector('#qrbBtnReloadFrame');
    const btnTogglePv = stage.querySelector('#qrbBtnTogglePreview');

    if (inputEl) {
      inputEl.addEventListener('input', () => {
        clearTimeout(this._debounceTimer);
        this._debounceTimer = setTimeout(() => this._applyBridgeValue(inputEl.value.trim()), 260);
      });
      inputEl.addEventListener('keydown', (e) => {
        if (e.key === 'Enter') {
          e.preventDefault();
          clearTimeout(this._debounceTimer);
          this._applyBridgeValue(inputEl.value.trim(), { forceNormalize: true });
        }
      });
    }

    if (capEl) {
      capEl.addEventListener('input', () => { this._currentCaption = capEl.value; });
    }

    if (portalPick) {
      portalPick.addEventListener('change', () => {
        const url = portalPick.value;
        if (!url) return;
        const opt = portalPick.options[portalPick.selectedIndex];
        const title = opt ? opt.textContent.trim() : '';
        this._currentCaption = title;
        if (capEl) capEl.value = title;
        if (inputEl) inputEl.value = url;
        this._applyBridgeValue(url);
        portalPick.value = '';
      });
    }

    if (btnClear) {
      btnClear.addEventListener('click', () => {
        this._currentCaption = '';
        if (capEl) capEl.value = '';
        if (inputEl) { inputEl.value = ''; inputEl.focus(); }
        this._applyBridgeValue('');
      });
    }

    if (btnCopy) btnCopy.addEventListener('click', () => this._currentText && NEXUS.UI.copyText(this._currentText, 'คัดลอกเรียบร้อยแล้ว'));
    if (btnDl) btnDl.addEventListener('click', () => this._downloadBrandedQrPng());

    if (btnMore) {
      btnMore.addEventListener('click', () => {
        const val = this._currentText;
        if (!val) return;
        const isUrl = /^https?:\/\//i.test(val);
        const isImp = NEXUS.AUTH && NEXUS.AUTH.isImpersonating();

        this._openActionSheet(
          this._currentCaption || this._extractHost(val),
          val,
          [
            {
              icon: 'external-link',
              label: 'เปิดลิงก์ในแท็บใหม่',
              disabled: !isUrl,
              run: () => window.open(val, '_blank', 'noopener,noreferrer')
            },
            {
              icon: 'bookmark-plus',
              label: 'บันทึกลงศูนย์รวมระบบ (Web Portal)',
              disabled: !isUrl || isImp,
              run: () => this._sendToWebPortal()
            },
            {
              icon: 'laptop',
              label: 'ยิงขึ้นจอคอม (Cloud Clipboard)',
              disabled: isImp,
              run: () => this._beamItemsToPc([{ data: val, title: this._currentCaption || this._extractHost(val) }])
            },
            {
              icon: 'layout-grid',
              label: 'เพิ่มเข้าแผ่นรวม QR (A4)',
              run: () => {
                this._sheetItems.push({ label: (this._currentCaption || this._extractHost(val)).slice(0, 60), url: val });
                this._switchTab('sheet');
                NEXUS.UI.toast('เพิ่มลงแผ่นรวม A4 แล้ว', 'success');
              }
            }
          ]
        );
      });
    }

    if (btnTogglePv) {
      btnTogglePv.addEventListener('click', () => {
        this._bridgePreviewOpen = !this._bridgePreviewOpen;
        this._renderBridgeTab(stage);
        if (window.lucide) window.lucide.createIcons({ nodes: [stage] });
      });
    }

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
    const btnMore = document.getElementById('qrbBtnMore');
    const btnReload = document.getElementById('qrbBtnReloadFrame');
    const btnOpenTab = document.getElementById('qrbBtnOpenTab');
    const hostEl = document.getElementById('qrbPreviewHost');
    const shieldEl = document.getElementById('qrbShieldInline');

    if (btnCopy) btnCopy.disabled = !val;
    if (btnDl) btnDl.disabled = !val;
    if (btnMore) btnMore.disabled = !val;
    if (btnReload) btnReload.disabled = !isUrl;
    if (btnOpenTab) {
      btnOpenTab.classList.toggle('hidden', !isUrl);
      if (isUrl) btnOpenTab.href = val;
    }
    if (hostEl) hostEl.textContent = isUrl ? this._extractHost(val) : (val ? 'ข้อมูลข้อความ' : 'พรีวิวหน้าเว็บ');

    if (shieldEl) {
      if (analysis && analysis.security) {
        const s = analysis.security;
        shieldEl.innerHTML = `<span class="qru-sec-pill lvl-${NEXUS.UI.escapeHtml(s.level)}" style="padding:4px 9px;font-size:0.74rem;">${NEXUS.UI.escapeHtml(s.badge)} • ${NEXUS.UI.escapeHtml(s.reason)}</span>`;
      } else {
        shieldEl.innerHTML = '';
      }
    }

    const box = document.getElementById('qrbQrCanvasBox');
    if (box) {
      if (!val) {
        box.innerHTML = `<div class="text-xs text-muted" style="text-align:center;">วางลิงก์ด้านบน<br/>เพื่อสร้าง QR Code ทันที</div>`;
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

    const previewStage = document.getElementById('qrbPreviewStage');
    if (previewStage) {
      const esc = NEXUS.UI.escapeHtml;
      if (!val) {
        previewStage.innerHTML = `<div class="qrb-preview-empty"><i data-lucide="globe" style="width:36px;height:36px;opacity:0.45;"></i><div class="text-sm text-muted" style="margin-top:6px;">วางลิงก์เพื่อดูหน้าเว็บจริงที่นี่</div></div>`;
        if (window.lucide) window.lucide.createIcons({ nodes: [previewStage] });
      } else if (!isUrl) {
        previewStage.innerHTML = `<div class="qrb-text-result"><pre class="qrb-text-box">${esc(val)}</pre></div>`;
      } else {
        const embedUrl = NEXUS.QR_ENGINE ? NEXUS.QR_ENGINE.toEmbedUrl(val) : val;
        previewStage.innerHTML = `
          <div id="qrbFrameOuter" class="qrb-frame-outer ${this._previewDevice === 'mobile' ? 'is-mobile' : ''}">
            <iframe id="qrbLiveIframe" src="${esc(embedUrl)}" title="Web Preview" allow="clipboard-write" allowfullscreen></iframe>
          </div>
          <div class="qrb-preview-foot text-xs text-muted">
            หากเว็บปลายทางไม่ให้แสดงในกรอบ ให้กดปุ่ม <strong>"เปิด"</strong> ด้านบน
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

    const caption = String((document.getElementById('qrbCaptionInput') || {}).value || this._currentCaption || '').trim();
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
    NEXUS.UI.toast('ดาวน์โหลดภาพ QR (.PNG) เรียบร้อยแล้ว', 'success');
  },

  _sendToWebPortal() {
    const url = this._currentText;
    if (!/^https?:\/\//i.test(url)) return;
    if (!NEXUS.MOD_PORTAL || typeof NEXUS.MOD_PORTAL.openFormModal !== 'function') {
      return NEXUS.UI.toast('ยังไม่พบโมดูลศูนย์รวมระบบ (js/11_mod_portal.js)', 'error');
    }

    const hostTitle = this._currentCaption || this._extractHost(url).split('/')[0];
    this.stopCamera();
    NEXUS.UI.closeModal();
    if (NEXUS.APP) NEXUS.APP.navigate('portal');

    setTimeout(() => {
      NEXUS.MOD_PORTAL.openFormModal(null);
      const urlField = document.getElementById('ptUrl');
      const titleField = document.getElementById('ptTitle');
      if (urlField) { urlField.value = url; urlField.dispatchEvent(new Event('input')); }
      if (titleField && !titleField.value.trim()) { titleField.value = hostTitle; titleField.dispatchEvent(new Event('input')); }
    }, 100);
  },

  /* ==================== 10. แท็บที่ 3: รวม A4 (3 ขั้นตอนง่ายๆ + ดึงจากที่สแกนล่าสุด) ==================== */

  _renderSheetTab(stage) {
    const esc = NEXUS.UI.escapeHtml;
    const hasScanned = this._detectedItems.length > 0;

    stage.innerHTML = `
      <div style="display:flex;flex-direction:column;gap:11px;">
        <!-- 1. หัวกระดาษ (พับ/ขยายได้ ลดความรก) -->
        <div>
          <button type="button" id="qruToggleSheetHead" class="qru-collapsible-head">
            <span style="min-width:0;overflow:hidden;text-overflow:ellipsis;white-space:nowrap;">
              📄 หัวกระดาษ: <strong>${esc(this._sheetTitle)}</strong> (${this._sheetTheme === 'bw' ? 'ขาว-ดำ' : 'Navy & Gold'})
            </span>
            <i data-lucide="${this._sheetHeadOpen ? 'chevron-up' : 'chevron-down'}" style="width:16px;height:16px;flex-shrink:0;"></i>
          </button>

          <div id="qruSheetHeadBody" class="card ${this._sheetHeadOpen ? '' : 'hidden'}" style="margin-top:6px;padding:12px;display:flex;flex-direction:column;gap:9px;">
            <div class="form-group" style="margin-bottom:0;">
              <label for="qruSheetTitle">หัวข้อโปสเตอร์ A4</label>
              <input type="text" id="qruSheetTitle" value="${esc(this._sheetTitle)}" />
            </div>
            <div class="form-group" style="margin-bottom:0;">
              <label for="qruSheetSub">คำอธิบายรอง</label>
              <input type="text" id="qruSheetSub" value="${esc(this._sheetSub)}" />
            </div>
            <div class="form-group" style="margin-bottom:0;">
              <label for="qruSheetTheme">โทนสีการพิมพ์</label>
              <select id="qruSheetTheme">
                <option value="executive"${this._sheetTheme === 'executive' ? ' selected' : ''}>ทางการ (Navy &amp; Gold)</option>
                <option value="bw"${this._sheetTheme === 'bw' ? ' selected' : ''}>ขาว-ดำ ประหยัดหมึก</option>
              </select>
            </div>
          </div>
        </div>

        <!-- 2. รายการ QR ในแผ่น -->
        <div class="qru-section-head">
          <strong>รายการบนแผ่น (${this._sheetItems.length}/9)</strong>
          <div style="display:flex;gap:6px;flex-wrap:wrap;">
            ${hasScanned ? `
              <button type="button" id="qruBtnImportScanned" class="btn btn-gold btn-sm" style="font-size:0.74rem;padding:4px 9px;">
                <i data-lucide="download"></i> ดึงจากที่สแกน (${this._detectedItems.length})
              </button>
            ` : ''}
            <button type="button" id="qruBtnAddSheetRow" class="btn btn-outline btn-sm" style="font-size:0.74rem;padding:4px 9px;">
              <i data-lucide="plus"></i> เพิ่มช่อง
            </button>
          </div>
        </div>

        <div id="qruSheetRowsHost" style="display:flex;flex-direction:column;gap:7px;"></div>

        <!-- 3. พรีวิว + ปุ่มพิมพ์ลอยล่าง -->
        <div id="qruSheetPreviewHost" class="qru-sheet-preview-grid"></div>

        <button type="button" id="qruBtnPrintSheet" class="btn btn-primary" style="width:100%;justify-content:center;min-height:44px;">
          <i data-lucide="printer"></i> พิมพ์แผ่นรวม QR (A4) / บันทึก PDF
        </button>
      </div>
    `;

    const renderRowsAndPreview = () => {
      const rowsHost = stage.querySelector('#qruSheetRowsHost');
      if (rowsHost) {
        rowsHost.innerHTML = this._sheetItems.map((it, idx) => `
          <div class="qru-sheet-row">
            <span class="badge badge-navy">#${idx + 1}</span>
            <input type="text" data-qsh-lbl="${idx}" value="${esc(it.label)}" placeholder="ป้ายชื่อ เช่น สมัครรับทุน" style="flex:1;min-width:130px;" />
            <input type="text" data-qsh-url="${idx}" value="${esc(it.url)}" placeholder="วางลิงก์ https://..." style="flex:1.5;min-width:170px;" />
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
        prevHost.innerHTML = `<div class="text-xs text-muted" style="grid-column:1/-1;text-align:center;padding:12px;">กรอกลิงก์ด้านบนอย่างน้อย 1 ช่อง เพื่อดูพรีวิวแผ่นรวม QR</div>`;
        return;
      }

      prevHost.innerHTML = valid.map((it, idx) => `
        <div class="qru-sheet-tile">
          <span class="badge badge-gold" style="font-size:0.66rem;">#${idx + 1}</span>
          <strong>${esc(it.label || `รายการที่ ${idx + 1}`)}</strong>
          <div id="qshPrevQr_${idx}" style="width:106px;height:106px;display:flex;align-items:center;justify-content:center;"></div>
        </div>
      `).join('');

      if (typeof window.QRCode === 'function') {
        valid.forEach((it, idx) => {
          const box = document.getElementById(`qshPrevQr_${idx}`);
          if (!box) return;
          try {
            new window.QRCode(box, {
              text: it.url.trim(),
              width: 106,
              height: 106,
              colorDark: this._sheetTheme === 'bw' ? '#000000' : '#0f2544',
              colorLight: '#ffffff',
              correctLevel: window.QRCode.CorrectLevel ? window.QRCode.CorrectLevel.M : 0
            });
          } catch (e) {}
        });
      }
    };

    const btnToggleHead = stage.querySelector('#qruToggleSheetHead');
    if (btnToggleHead) {
      btnToggleHead.addEventListener('click', () => {
        this._sheetHeadOpen = !this._sheetHeadOpen;
        this._renderSheetTab(stage);
        if (window.lucide) window.lucide.createIcons({ nodes: [stage] });
      });
    }

    const tInp = stage.querySelector('#qruSheetTitle');
    const sInp = stage.querySelector('#qruSheetSub');
    const thSel = stage.querySelector('#qruSheetTheme');
    if (tInp) tInp.addEventListener('input', () => { this._sheetTitle = tInp.value; });
    if (sInp) sInp.addEventListener('input', () => { this._sheetSub = sInp.value; });
    if (thSel) thSel.addEventListener('change', () => { this._sheetTheme = thSel.value; renderPreviewTiles(); });

    const btnImport = stage.querySelector('#qruBtnImportScanned');
    if (btnImport) {
      btnImport.addEventListener('click', () => {
        this._sheetItems = this._detectedItems.slice(0, 9).map(it => ({
          label: (it.fetchedTitle || (it.analysis && it.analysis.displayTitle) || `รายการ #${it.index}`).slice(0, 60),
          url: it.data
        }));
        renderRowsAndPreview();
        NEXUS.UI.toast(`ดึง ${this._sheetItems.length} รายการจากผลสแกนล่าสุดแล้ว`, 'success');
      });
    }

    const btnAdd = stage.querySelector('#qruBtnAddSheetRow');
    if (btnAdd) {
      btnAdd.addEventListener('click', () => {
        if (this._sheetItems.length >= 9) return NEXUS.UI.toast('เพิ่มได้สูงสุด 9 QR ต่อหน้า A4', 'warning');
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
        <footer class="foot">จัดทำโดยระบบ NEXUS QR Studio • สแกนได้พร้อมกันหลายโค้ด</footer>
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

  /* ==================== 11. แท็บที่ 4: ประวัติ (Stacked 3-Layer Cards + จัดกลุ่มตามวัน) ==================== */

  _renderHistoryTab(stage) {
    const esc = NEXUS.UI.escapeHtml;
    const allList = NEXUS.QR_ENGINE ? NEXUS.QR_ENGINE.getHistory() : [];
    const q = String(this._historyQuery || '').trim().toLowerCase();
    const list = !q ? allList : allList.filter(h => [h.title, h.data, h.categoryLabel].join(' ').toLowerCase().includes(q));

    const secLabelMap = {
      safe: 'ปลอดภัย',
      warn: 'ควรตรวจสอบ',
      danger: 'เสี่ยงอันตราย',
      info: 'ปกติ'
    };

    // จัดกลุ่มรายการตามวัน (ปักหมุด / วันนี้ / เมื่อวาน / ก่อนหน้านี้)
    const todayYmd = this._ymdFromDate(new Date());
    const yest = new Date(); yest.setDate(yest.getDate() - 1);
    const yestYmd = this._ymdFromDate(yest);

    const groups = [
      { key: 'pinned', label: '📌 ปักหมุดไว้', items: [] },
      { key: 'today',  label: 'วันนี้',       items: [] },
      { key: 'yest',   label: 'เมื่อวาน',     items: [] },
      { key: 'older',  label: 'ก่อนหน้านี้',   items: [] }
    ];

    list.forEach(h => {
      if (h.pinned) { groups[0].items.push(h); return; }
      const d = h.scannedAt ? new Date(h.scannedAt) : null;
      const ymd = (d && !isNaN(d.getTime())) ? this._ymdFromDate(d) : '';
      if (ymd === todayYmd) groups[1].items.push(h);
      else if (ymd === yestYmd) groups[2].items.push(h);
      else groups[3].items.push(h);
    });

    const groupsHtml = groups
      .filter(g => g.items.length > 0)
      .map(g => `
        <div>
          <div class="qru-date-group-lbl">${esc(g.label)} (${g.items.length})</div>
          <div class="qru-cards-col">
            ${g.items.map(h => {
              const lvl = h.securityLevel || 'info';
              const isUrl = h.kind === 'url' || /^https?:\/\//i.test(String(h.data || ''));
              const timeStr = h.scannedAt ? new Date(h.scannedAt).toLocaleTimeString('th-TH', { hour: '2-digit', minute: '2-digit' }) + ' น.' : '';
              return `
                <article class="qru-stack-card" style="--card-accent:${esc(h.color || '#1d4ed8')};">
                  <!-- ชั้น 1: หัวข้อเต็มความกว้าง (ไม่โดนบีบแนวตั้งอีกต่อไป!) -->
                  <div class="qru-card-head">
                    <div class="qru-card-title-wrap">
                      <div class="qru-card-title">${h.pinned ? '📌 ' : ''}${esc(h.title || h.data)}</div>
                      <div class="qru-card-meta">
                        <span>${esc(h.categoryLabel || 'QR')}</span>
                        ${timeStr ? `<span>•</span><span>${esc(timeStr)}</span>` : ''}
                        <span>•</span>
                        <span class="qru-sec-pill lvl-${esc(lvl)}">${esc(secLabelMap[lvl] || 'ปกติ')}</span>
                      </div>
                    </div>
                  </div>

                  <!-- ชั้น 2: URL / ข้อความ 1 บรรทัดตัดท้ายสวยงาม -->
                  <span class="qru-card-url" title="${esc(h.data)}">${esc(isUrl ? this._extractHost(h.data) : h.data)}</span>

                  <!-- ชั้น 3: 3 ปุ่มใหญ่กดง่ายด้วยนิ้วเดียว -->
                  <div class="qru-card-foot">
                    ${isUrl ? `
                      <a href="${esc(h.data)}" target="_blank" rel="noopener noreferrer" class="btn btn-primary btn-sm qru-act-primary">
                        <i data-lucide="external-link"></i> เปิด
                      </a>
                    ` : `
                      <button type="button" class="btn btn-primary btn-sm qru-act-primary" data-qhist-bridge="${esc(h.id)}">
                        <i data-lucide="qr-code"></i> ดู QR
                      </button>
                    `}
                    <button type="button" class="btn btn-outline btn-sm qru-act-copy" data-qhist-copy="${esc(h.id)}">
                      <i data-lucide="copy"></i> ก๊อป
                    </button>
                    <button type="button" class="btn btn-outline btn-sm qru-act-more" data-qhist-more="${esc(h.id)}" title="ตัวเลือกเพิ่มเติม" aria-label="ตัวเลือกเพิ่มเติม">
                      <i data-lucide="more-horizontal"></i>
                    </button>
                  </div>
                </article>
              `;
            }).join('')}
          </div>
        </div>
      `).join('');

    stage.innerHTML = `
      <div style="display:flex;flex-direction:column;gap:10px;">
        <div class="qru-section-head">
          <strong>ประวัติล่าสุด (${allList.length})</strong>
          ${allList.length > 0 ? `
            <button type="button" id="qruBtnClearHist" class="btn btn-ghost btn-sm" style="color:var(--danger);font-size:0.76rem;padding:4px 8px;">
              <i data-lucide="trash-2"></i> ล้างทั่วไป
            </button>
          ` : ''}
        </div>

        ${allList.length > 5 ? `
          <div class="input-with-icon">
            <i data-lucide="search"></i>
            <input type="search" id="qruHistSearch" class="form-control" value="${esc(this._historyQuery)}" placeholder="ค้นหาประวัติการสแกน..." />
          </div>
        ` : ''}

        ${list.length === 0 ? `
          <div class="empty-state" style="padding:28px 14px;">
            <i data-lucide="history"></i>
            <h3 style="margin-bottom:4px;">${allList.length === 0 ? 'ยังไม่มีประวัติการสแกน' : 'ไม่พบรายการที่ค้นหา'}</h3>
            <p class="text-xs text-muted">${allList.length === 0 ? 'เมื่อสแกน QR Code ระบบจะเก็บประวัติย้อนหลังให้ที่นี่อัตโนมัติ' : 'ลองเปลี่ยนคำค้นหาใหม่อีกครั้ง'}</p>
          </div>
        ` : groupsHtml}
      </div>
    `;

    const searchInp = stage.querySelector('#qruHistSearch');
    if (searchInp) {
      searchInp.addEventListener('input', (e) => {
        this._historyQuery = e.target.value;
        this._renderHistoryTab(stage);
        const again = stage.querySelector('#qruHistSearch');
        if (again) {
          again.focus();
          again.setSelectionRange(again.value.length, again.value.length);
        }
        if (window.lucide) window.lucide.createIcons({ nodes: [stage] });
      });
    }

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
        const it = allList.find(x => x.id === btn.getAttribute('data-qhist-bridge'));
        if (!it) return;
        this._currentText = it.data;
        this._currentCaption = it.title || '';
        this._switchTab('bridge');
      });
    });

    stage.querySelectorAll('[data-qhist-copy]').forEach(btn => {
      btn.addEventListener('click', () => {
        const it = allList.find(x => x.id === btn.getAttribute('data-qhist-copy'));
        if (it) NEXUS.UI.copyText(it.data, 'คัดลอกเรียบร้อยแล้ว');
      });
    });

    // เมนู "⋯" สำหรับการ์ดประวัติ (ครบทุกฟังก์ชันเดิม 100%)
    stage.querySelectorAll('[data-qhist-more]').forEach(btn => {
      btn.addEventListener('click', () => {
        const it = allList.find(x => x.id === btn.getAttribute('data-qhist-more'));
        if (!it) return;
        const isUrl = it.kind === 'url' || /^https?:\/\//i.test(String(it.data || ''));
        const isImp = NEXUS.AUTH && NEXUS.AUTH.isImpersonating();

        this._openActionSheet(
          it.title || it.data,
          it.data,
          [
            {
              icon: 'qr-code',
              label: 'สร้างภาพ QR / ดูพรีวิวเว็บ',
              run: () => {
                this._currentText = it.data;
                this._currentCaption = it.title || '';
                this._bridgePreviewOpen = isUrl;
                this._switchTab('bridge');
              }
            },
            {
              icon: 'laptop',
              label: 'ยิงขึ้นจอคอม (Cloud Clipboard)',
              disabled: isImp,
              run: () => this._beamItemsToPc([it])
            },
            {
              icon: 'folder-plus',
              label: 'เก็บเข้า Smart Vault',
              disabled: !isUrl || isImp,
              run: () => this._batchSaveToSmartVault([it])
            },
            {
              icon: 'layout-grid',
              label: 'เพิ่มเข้าแผ่นรวม QR (A4)',
              run: () => {
                this._sheetItems.push({ label: (it.title || this._extractHost(it.data)).slice(0, 60), url: it.data });
                this._switchTab('sheet');
                NEXUS.UI.toast('เพิ่มลงแผ่นรวม A4 แล้ว', 'success');
              }
            },
            {
              icon: 'pin',
              label: it.pinned ? 'เลิกปักหมุด' : 'ปักหมุดไว้บนสุด',
              run: () => {
                if (!NEXUS.QR_ENGINE) return;
                NEXUS.QR_ENGINE.togglePinHistory(it.id);
                this._renderActiveTabBody();
              }
            },
            {
              icon: 'trash-2',
              label: 'ลบออกจากประวัติ',
              danger: true,
              run: () => {
                if (!NEXUS.QR_ENGINE) return;
                NEXUS.QR_ENGINE.deleteHistoryItem(it.id);
                this._renderActiveTabBody();
                NEXUS.UI.toast('ลบรายการออกจากประวัติแล้ว', 'info');
              }
            }
          ]
        );
      });
    });
  },

  /* ==================== 12. Helpers ==================== */

  _findDetected(uid) {
    return this._detectedItems.find(x => x.uid === uid) || null;
  },

  _getSelectedItems() {
    return this._detectedItems.filter(it => this._selectedUids.has(it.uid));
  },

  _ymdFromDate(d) {
    return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
  },

  _extractHost(rawUrl) {
    try {
      const u = new URL(rawUrl);
      return u.hostname + (u.pathname && u.pathname !== '/' ? u.pathname.replace(/\/$/, '') : '');
    } catch (e) {
      return String(rawUrl || '').slice(0, 56);
    }
  }
};

// ผูกปุ่มเปิดอัตโนมัติทันทีที่โหลดไฟล์
if (document.readyState === 'loading') {
  document.addEventListener('DOMContentLoaded', () => NEXUS.MOD_QR_BRIDGE.initGlobalHooks());
} else {
  NEXUS.MOD_QR_BRIDGE.initGlobalHooks();
}
