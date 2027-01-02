/**
 * js/12_mod_qr_bridge.js (v10.1 — NEXUS QR Studio: APEX Full-Bleed 60FPS + Full-Height Label Preview — Full Edition)
 * ฉบับเต็มสมบูรณ์พร้อมใช้งาน ไม่ตัดทอน ทำงานคู่กับ js/12b_qr_engine_pro.js (v10.1 Web Worker):
 *   1. Full-Bleed Edge-to-Edge Camera (object-fit: cover — กว้างเต็มขอบจอ 100% ไร้แถบดำปิดซ้าย-ขวา)
 *   2. ตัดเส้นเลเซอร์วิ่งขึ้นลงทิ้ง 100% -> ลื่น 60 FPS นิ่งสนิท + กรอบมุมโค้งสไตล์ iOS + AR Cover-Projection เป๊ะทุกพิกเซล
 *   3. Pinch-to-Zoom (ถ่าง 2 นิ้วซูมสด) + ปุ่มระยะเลนส์ (0.6x ถ้ารองรับ / 1x / 2x / 3x)
 *   4. Tap-to-Focus (แตะจอโฟกัสพร้อมวงแหวนสีทอง) + แถบปรับความสว่าง EV สู้แสงจอโปรเจกเตอร์ + เตือนเปิดไฟฉายเมื่อห้องมืด
 *   5. Smart Floating Result Pill (เจอ 1 อันแตะเปิดได้ใน 1 วิ / เจอหลายอันแตะกรอบ AR หรือกดเลือกครบทุกอันทันที)
 *   6. Auto-Freeze เมื่อจับนิ่ง (เลือกเปิด-ปิดได้) + ลากนิ้วครอบสแกนเจาะจุด (Crop-to-Scan) สำหรับ QR จิ๋วบนโปสเตอร์
 *   7. กรอบภาพป้ายชื่อเหนือ QR สูงขึ้นสูงสุด 168px อ่านครบทุกบรรทัด + เผื่อระยะเลื่อนด้านล่างกันแถบดำบังการ์ดใบสุดท้าย
 *   8. ครบทั้ง 4 แท็บ (สแกน | สร้าง | รวม A4 | ประวัติ), การ์ด 3 ชั้นอ่านเต็มความกว้าง และเมนู Action Sheet (⋯)
 */
window.NEXUS = window.NEXUS || {};

NEXUS.MOD_QR_BRIDGE = {
  // สถานะหน้าต่างและแท็บ
  _activeTab: 'scan',         // 'scan' | 'bridge' | 'sheet' | 'history'
  _observerBound: false,
  _globalBound: false,

  // สถานะกล้อง Full-Bleed และ AR Multi-Scanner
  _stream: null,
  _videoTrack: null,
  _rafId: 0,
  _scanning: false,
  _scanBusy: false,
  _lastScanAt: 0,
  _lastBrightCheckAt: 0,
  _isLowLight: false,
  _selectedDeviceId: '',
  _availableCams: [],
  _sweepMode: false,          // false = จับพร้อมกันในภาพเดียว | true = กวาดสะสมต่อเนื่อง
  _autoFreeze: false,         // true = แช่ภาพอัตโนมัติเมื่อจับนิ่งครบ ~0.8 วิ
  _stableSignature: '',
  _stableCount: 0,
  _frozen: false,
  _torchOn: false,
  _hasTorch: false,
  _zoomLevel: 1,
  _zoomMin: 1,
  _zoomMax: 4,
  _hasHardwareZoom: false,
  _evLevel: 0,                // ระดับชดเชยแสง (-2 .. +2) สู้จอโปรเจกเตอร์จ้า
  _evMin: -2,
  _evMax: 2,
  _hasHardwareEv: false,
  _evOpen: false,
  _soundEnabled: true,
  _showPosterPreview: true,
  _focusRingTimer: null,

  // สถานะ Pinch-to-Zoom และ Interactive Crop-to-Scan
  _pinchStartDist: 0,
  _pinchStartZoom: 1,
  _cropMode: false,
  _cropDragging: false,
  _cropStartPt: null,
  _cropCurPt: null,

  // ผลลัพธ์ Multi-QR ที่ตรวจพบ
  _detectedItems: [],
  _liveFrameItems: [],        // รายการที่เห็นอยู่ในเฟรมกล้องปัจจุบัน (สำหรับ Floating Pill)
  _selectedUids: new Set(),
  _activeHighlightUid: '',
  _staticImageCanvas: null,
  _staticSourceW: 0,
  _staticSourceH: 0,
  _lastCaptureMeta: null,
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

  /* ==================== 0. Scoped CSS (APEX Full-Bleed Camera + Clean Studio v10.1) ==================== */

  _injectStylesOnce() {
    ['nxQrUltraV90Styles', 'nxQrStudioV91Styles', 'nxQrApexV10Styles'].forEach(id => {
      const old = document.getElementById(id);
      if (old) old.remove();
    });
    if (document.getElementById('nxQrApexV101Styles')) return;

    const style = document.createElement('style');
    style.id = 'nxQrApexV101Styles';
    style.textContent = `
      /* Clean Modal Dialog Override */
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
        padding: 12px 14px 18px;
        overflow-x: hidden;
      }

      /* Mobile Full-Screen Native Sheet */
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
          padding: 10px 12px 42px;
        }
      }

      /* ==================== APEX FULL-BLEED IMMERSIVE CAMERA MODE ==================== */
      .qru-dialog-clean.qru-cam-live-mode .modal-header {
        display: none !important;
      }
      .qru-dialog-clean.qru-cam-live-mode .modal-body {
        padding: 0 !important;
        overflow: hidden !important;
        display: flex;
        flex-direction: column;
        background: #000000;
      }
      .qru-dialog-clean.qru-cam-live-mode #qrbRoot,
      .qru-dialog-clean.qru-cam-live-mode #qruTabStage {
        flex: 1;
        display: flex;
        flex-direction: column;
        min-height: 0;
        gap: 0;
      }
      .qru-dialog-clean.qru-cam-live-mode #qruMainTabs {
        display: none !important;
      }

      .qru-immersive-stage {
        position: relative;
        width: 100%;
        flex: 1;
        min-height: 76vh;
        background: #000000;
        overflow: hidden;
        touch-action: none;
        user-select: none;
        -webkit-user-select: none;
      }
      @media (max-width: 720px) {
        .qru-immersive-stage {
          min-height: 100dvh;
          height: 100dvh;
        }
      }

      /* วิดีโอกล้องเต็มขอบจอ 100% ไร้แถบดำปิดซ้าย-ขวา */
      .qru-immersive-stage video {
        position: absolute;
        inset: 0;
        width: 100%;
        height: 100%;
        object-fit: cover;
        display: block;
        transform-origin: center center;
        will-change: transform;
      }
      .qru-immersive-stage #qruArCanvas {
        position: absolute;
        inset: 0;
        width: 100%;
        height: 100%;
        z-index: 4;
        cursor: pointer;
      }

      /* มุมกรอบเล็งบางๆ นิ่งๆ สไตล์กล้อง iOS (ไม่มีเส้นวิ่งกระตุก) */
      .qru-guide-corners {
        position: absolute;
        left: 50%;
        top: 46%;
        transform: translate(-50%, -50%);
        width: min(74vw, 310px);
        height: min(74vw, 310px);
        pointer-events: none;
        z-index: 3;
        transition: opacity 0.22s ease;
      }
      .qru-guide-corners.is-faded { opacity: 0.16; }
      .qru-guide-corners span {
        position: absolute;
        width: 28px;
        height: 28px;
        border-color: rgba(255, 255, 255, 0.78);
        border-style: solid;
        filter: drop-shadow(0 1px 4px rgba(0, 0, 0, 0.6));
      }
      .qru-guide-corners span:nth-child(1) { top: 0; left: 0; border-width: 3px 0 0 3px; border-top-left-radius: 12px; }
      .qru-guide-corners span:nth-child(2) { top: 0; right: 0; border-width: 3px 3px 0 0; border-top-right-radius: 12px; }
      .qru-guide-corners span:nth-child(3) { bottom: 0; left: 0; border-width: 0 0 3px 3px; border-bottom-left-radius: 12px; }
      .qru-guide-corners span:nth-child(4) { bottom: 0; right: 0; border-width: 0 3px 3px 0; border-bottom-right-radius: 12px; }

      /* Focus Ring Animation เมื่อแตะหน้าจอกล้อง */
      .qru-focus-ring {
        position: absolute;
        width: 68px;
        height: 68px;
        margin-left: -34px;
        margin-top: -34px;
        border-radius: 14px;
        border: 2px solid #fbbf24;
        box-shadow: 0 0 14px rgba(251, 191, 36, 0.65);
        pointer-events: none;
        z-index: 6;
        opacity: 0;
        transform: scale(1.25);
        transition: transform 0.2s ease, opacity 0.25s ease;
      }
      .qru-focus-ring.is-show {
        opacity: 1;
        transform: scale(1);
      }

      /* Top Frosted Glass HUD */
      .qru-hud-top {
        position: absolute;
        top: 0;
        left: 0;
        right: 0;
        z-index: 8;
        padding: max(12px, env(safe-area-inset-top)) 12px 12px;
        background: linear-gradient(180deg, rgba(6, 14, 31, 0.78) 0%, rgba(6, 14, 31, 0) 100%);
        display: flex;
        align-items: center;
        justify-content: space-between;
        gap: 8px;
      }
      .qru-glass-pill {
        display: inline-flex;
        align-items: center;
        gap: 6px;
        padding: 7px 12px;
        border-radius: 99px;
        border: 1px solid rgba(255, 255, 255, 0.24);
        background: rgba(9, 23, 51, 0.62);
        backdrop-filter: blur(10px);
        -webkit-backdrop-filter: blur(10px);
        color: #ffffff;
        font-size: 0.78rem;
        font-weight: 700;
        cursor: pointer;
        white-space: nowrap;
      }
      .qru-glass-pill svg { width: 15px; height: 15px; }
      .qru-glass-ico {
        width: 36px;
        height: 36px;
        border-radius: 99px;
        border: 1px solid rgba(255, 255, 255, 0.24);
        background: rgba(9, 23, 51, 0.62);
        backdrop-filter: blur(10px);
        -webkit-backdrop-filter: blur(10px);
        color: #ffffff;
        display: inline-flex;
        align-items: center;
        justify-content: center;
        cursor: pointer;
        transition: all 0.16s ease;
      }
      .qru-glass-ico svg { width: 16px; height: 16px; }
      .qru-glass-ico.active {
        background: #d97706;
        border-color: #fde68a;
        color: #ffffff;
      }
      .qru-glass-ico.lowlight-hint {
        border-color: #fbbf24;
        box-shadow: 0 0 0 3px rgba(251, 191, 36, 0.45);
        color: #fde68a;
      }

      /* Floating Exposure EV Control Panel (สู้แสงจอโปรเจกเตอร์) */
      .qru-ev-popover {
        position: absolute;
        top: calc(max(12px, env(safe-area-inset-top)) + 48px);
        right: 12px;
        z-index: 9;
        padding: 10px 12px;
        border-radius: 14px;
        background: rgba(9, 23, 51, 0.84);
        backdrop-filter: blur(12px);
        -webkit-backdrop-filter: blur(12px);
        border: 1px solid rgba(255, 255, 255, 0.22);
        color: #ffffff;
        display: flex;
        flex-direction: column;
        gap: 6px;
        width: 210px;
      }
      .qru-ev-popover input[type="range"] {
        width: 100%;
        accent-color: #fbbf24;
      }

      /* Bottom Frosted Glass Control Stack (Floating Result Pill + Zoom Lenses + Main Dock) */
      .qru-hud-bottom {
        position: absolute;
        left: 0;
        right: 0;
        bottom: 0;
        z-index: 8;
        padding: 18px 14px max(14px, env(safe-area-inset-bottom));
        background: linear-gradient(0deg, rgba(6, 14, 31, 0.88) 0%, rgba(6, 14, 31, 0.42) 68%, rgba(6, 14, 31, 0) 100%);
        display: flex;
        flex-direction: column;
        align-items: center;
        gap: 10px;
      }

      /* Smart Floating Result Pill (แตะเปิดได้ใน 1 วิ) */
      .qru-float-pill {
        width: 100%;
        max-width: 440px;
        display: flex;
        align-items: center;
        gap: 10px;
        padding: 9px 10px 9px 13px;
        border-radius: 14px;
        background: rgba(15, 37, 68, 0.92);
        backdrop-filter: blur(12px);
        -webkit-backdrop-filter: blur(12px);
        border: 1.5px solid #4ade80;
        color: #ffffff;
        box-shadow: 0 10px 28px rgba(0, 0, 0, 0.45);
        animation: qruSheetUp 0.16s ease-out;
      }
      .qru-float-pill.is-danger { border-color: #f87171; }
      .qru-float-pill-info { flex: 1; min-width: 0; }
      .qru-float-pill-title {
        font-size: 0.86rem;
        font-weight: 700;
        white-space: nowrap;
        overflow: hidden;
        text-overflow: ellipsis;
      }
      .qru-float-pill-sub {
        font-size: 0.72rem;
        color: #cbd5e1;
        white-space: nowrap;
        overflow: hidden;
        text-overflow: ellipsis;
      }
      .qru-float-pill-btn {
        border: none;
        border-radius: 10px;
        padding: 7px 13px;
        background: #22c55e;
        color: #052e16;
        font-size: 0.8rem;
        font-weight: 800;
        cursor: pointer;
        white-space: nowrap;
        display: inline-flex;
        align-items: center;
        gap: 5px;
      }
      .qru-float-pill-btn.is-gold { background: #fbbf24; color: #0f172a; }
      .qru-float-pill-btn.is-danger { background: #ef4444; color: #ffffff; }

      /* Lens Zoom Selector */
      .qru-lens-bar {
        display: inline-flex;
        align-items: center;
        gap: 4px;
        padding: 3px;
        border-radius: 99px;
        background: rgba(9, 23, 51, 0.68);
        backdrop-filter: blur(10px);
        -webkit-backdrop-filter: blur(10px);
        border: 1px solid rgba(255, 255, 255, 0.18);
      }
      .qru-lens-btn {
        min-width: 38px;
        height: 30px;
        padding: 0 8px;
        border-radius: 99px;
        border: none;
        background: transparent;
        color: #e2e8f0;
        font-family: 'Prompt', sans-serif;
        font-size: 0.74rem;
        font-weight: 700;
        cursor: pointer;
        transition: all 0.14s ease;
      }
      .qru-lens-btn.active {
        background: #fbbf24;
        color: #091733;
      }

      /* Bottom Camera Main Dock */
      .qru-cam-dock {
        width: 100%;
        max-width: 440px;
        display: flex;
        align-items: center;
        justify-content: space-between;
        gap: 10px;
      }
      .qru-dock-side-btn {
        min-width: 82px;
        height: 44px;
        padding: 0 12px;
        border-radius: 13px;
        border: 1px solid rgba(255, 255, 255, 0.24);
        background: rgba(255, 255, 255, 0.14);
        backdrop-filter: blur(10px);
        -webkit-backdrop-filter: blur(10px);
        color: #ffffff;
        font-size: 0.78rem;
        font-weight: 700;
        display: inline-flex;
        align-items: center;
        justify-content: center;
        gap: 6px;
        cursor: pointer;
      }
      .qru-dock-side-btn.has-hits {
        background: rgba(22, 163, 74, 0.85);
        border-color: #86efac;
      }
      .qru-dock-side-btn svg { width: 16px; height: 16px; }

      .qru-capture-btn {
        flex: 1;
        max-width: 210px;
        height: 48px;
        display: inline-flex;
        align-items: center;
        justify-content: center;
        gap: 7px;
        padding: 0 16px;
        border-radius: 99px;
        border: 2px solid #fde68a;
        background: linear-gradient(135deg, #d97706, #b45309);
        color: #ffffff;
        font-size: 0.86rem;
        font-weight: 800;
        cursor: pointer;
        box-shadow: 0 6px 20px rgba(217, 119, 6, 0.45);
      }
      .qru-capture-btn svg { width: 17px; height: 17px; }

      /* ==================== STANDARD CLEAN STUDIO LAYOUT (TABS 1-4) ==================== */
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

      /* Idle Card */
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
        transition: transform 0.12s ease;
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

      /* Static / Frozen Poster Workspace */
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
      .qru-poster-shell {
        border-radius: 15px;
        background: #060e1f;
        overflow: hidden;
        border: 1.5px solid var(--border-strong, #cbd5e1);
        display: flex;
        flex-direction: column;
      }
      .qru-poster-topbar {
        display: flex;
        align-items: center;
        justify-content: space-between;
        gap: 8px;
        padding: 8px 11px;
        background: #091733;
        color: #ffffff;
        font-size: 0.76rem;
        font-weight: 700;
      }
      .qru-poster-viewport {
        position: relative;
        width: 100%;
        min-height: 210px;
        max-height: 360px;
        background: #050b18;
        overflow: hidden;
        display: flex;
        align-items: center;
        justify-content: center;
      }
      .qru-poster-viewport.is-crop-mode {
        touch-action: none;
        cursor: crosshair;
      }
      .qru-poster-viewport #qruStaticCanvas {
        width: 100%;
        height: 100%;
        max-height: 360px;
        object-fit: contain;
        display: block;
      }
      .qru-poster-viewport #qruArCanvas {
        position: absolute;
        inset: 0;
        width: 100%;
        height: 100%;
        z-index: 4;
      }
      .qru-crop-hint {
        padding: 7px 11px;
        background: #d97706;
        color: #ffffff;
        font-size: 0.76rem;
        font-weight: 700;
        text-align: center;
      }
      .qru-poster-bar {
        display: flex;
        align-items: center;
        justify-content: space-between;
        gap: 6px;
        padding: 8px 10px;
        background: var(--bg-subtle, #f8fafc);
        border-top: 1px solid var(--border-color, #e2e8f0);
        flex-wrap: wrap;
      }

      /* Stacked 3-Layer Cards (เผื่อระยะล่างกันแถบดำบังการ์ดใบสุดท้าย) */
      .qru-cards-col {
        display: flex;
        flex-direction: column;
        gap: 11px;
        padding-bottom: 84px;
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
      .qru-card-title-wrap { flex: 1; min-width: 0; }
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

      /* กรอบภาพป้ายชื่อเหนือ QR ที่ขยายความสูงแล้ว (v10.1 — อ่านครบทุกบรรทัดไม่แหว่ง) */
      .qru-label-crop-box {
        border-radius: 11px;
        overflow: hidden;
        border: 1px solid var(--border-color, #e2e8f0);
        background: #091733;
        min-height: 96px;
        max-height: 168px;
        width: 100%;
        display: flex;
        align-items: center;
        justify-content: center;
        cursor: zoom-in;
      }
      .qru-label-crop-box img {
        width: 100%;
        height: auto;
        max-height: 168px;
        object-fit: contain;
        display: block;
      }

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

      .qru-card-foot {
        display: flex;
        align-items: center;
        gap: 7px;
        padding-top: 8px;
        border-top: 1px solid var(--border-color, #e2e8f0);
      }
      .qru-card-foot .qru-act-primary { flex: 1.25; justify-content: center; min-height: 36px; }
      .qru-card-foot .qru-act-copy { flex: 0.95; justify-content: center; min-height: 36px; }
      .qru-card-foot .qru-act-more { width: 38px; height: 36px; padding: 0; justify-content: center; flex-shrink: 0; }

      /* Sticky Bottom Batch Bar */
      .qru-sticky-batch {
        position: sticky;
        bottom: 6px;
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
      .qru-batch-acts { display: inline-flex; align-items: center; gap: 6px; }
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
      .qru-batch-btn.gold { background: #d97706; border-color: #f59e0b; }
      .qru-batch-btn:disabled { opacity: 0.45; cursor: not-allowed; }
      .qru-batch-btn svg { width: 14px; height: 14px; }

      /* Create, Sheet, History & Action Sheet */
      .qru-create-grid { display: grid; grid-template-columns: 1fr; gap: 14px; }
      @media (min-width: 900px) {
        .qru-create-grid { grid-template-columns: minmax(0, 420px) minmax(0, 1fr); align-items: start; }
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
      .qru-date-group-lbl {
        font-size: 0.75rem;
        font-weight: 700;
        color: var(--text-muted, #64748b);
        margin: 6px 0 4px;
        padding-left: 2px;
      }

      /* Floating Action Sheet */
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

  /* ==================== 1. Global Hooks ==================== */

  initGlobalHooks() {
    if (this._globalBound) return;
    this._globalBound = true;

    // รองรับปุ่ม #btnOpenQrBridge และปุ่มที่มีแอตทริบิวต์ [data-open-qr-bridge] ทั่วทั้งแอป
    document.addEventListener('click', (e) => {
      const trigger = e.target.closest('#btnOpenQrBridge, [data-open-qr-bridge]');
      if (!trigger) return;
      e.preventDefault();
      const presetUrl = trigger.getAttribute('data-qr-url') || '';
      const autoCamera = trigger.getAttribute('data-qr-autocam') === '1';
      this.open({ url: presetUrl, autoCamera });
    });

    // รองรับวางภาพแคปด้วย Ctrl+V ขณะเปิด QR Studio อยู่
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
        this._closeActionSheet();
        const dialog = document.getElementById('globalModalDialog');
        if (dialog) dialog.classList.remove('qru-dialog-clean', 'qru-cam-live-mode', 'modal-xl');
      }
    });
    obs.observe(backdrop, { attributes: true, attributeFilter: ['class'] });
  },

  _isOpen() {
    const backdrop = document.getElementById('globalModalBackdrop');
    return Boolean(backdrop && !backdrop.classList.contains('hidden') && document.getElementById('qrbRoot'));
  },

  /* ==================== 2. เปิดหน้าต่าง QR Studio ==================== */

  open(options = {}) {
    this._injectStylesOnce();
    const opts = typeof options === 'string' ? { url: options } : (options || {});
    const initialVal = String(opts.url || '').trim();

    if (initialVal) {
      this._currentText = initialVal;
      this._activeTab = opts.autoCamera ? 'scan' : 'bridge';
    } else if (opts.tab && ['scan', 'bridge', 'sheet', 'history'].includes(opts.tab)) {
      this._activeTab = opts.tab;
    } else {
      this._activeTab = 'scan';
    }

    const histCount = NEXUS.QR_ENGINE ? NEXUS.QR_ENGINE.getHistory().length : 0;
    const detCount = this._detectedItems.length;

    const bodyHtml = `
      <div id="qrbRoot" class="qru-root">
        <div class="qru-seg-nav" id="qruMainTabs" role="tablist">
          <button type="button" class="qru-seg-tab ${this._activeTab === 'scan' ? 'active' : ''}" data-qru-tab="scan" role="tab">
            <i data-lucide="scan-line"></i>
            <span>สแกน</span>
            <span id="qruScanBadge" class="qru-tab-badge ${detCount > 0 ? '' : 'hidden'}">${detCount}</span>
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
            <span id="qruHistBadge" class="qru-tab-badge ${histCount > 0 ? '' : 'hidden'}">${histCount}</span>
          </button>
        </div>

        <div id="qruTabStage"></div>
      </div>
    `;

    NEXUS.UI.openModal('QR Studio', bodyHtml, '', { large: true });

    const dialog = document.getElementById('globalModalDialog');
    if (dialog) dialog.classList.add('qru-dialog-clean', 'modal-xl');

    // แต่งหัวหน้าต่างให้สั้นกระชับ 1 บรรทัดพร้อมจุดสถานะเครื่องยนต์ APEX
    const titleEl = document.getElementById('globalModalTitle');
    if (titleEl) {
      titleEl.innerHTML = `
        <i data-lucide="scan-line" style="width:18px;height:18px;color:var(--navy-800);"></i>
        <span>QR Studio</span>
        <button type="button" id="qruEngineStatusPill" class="qru-head-dot-btn" title="แตะเพื่อดูสถานะเครื่องยนต์สแกน">
          <span class="qru-head-dot"></span>
          <span>พร้อม</span>
        </button>
      `;
      if (window.lucide) window.lucide.createIcons({ nodes: [titleEl] });
      const statusBtn = titleEl.querySelector('#qruEngineStatusPill');
      if (statusBtn) {
        statusBtn.addEventListener('click', () => {
          const st = NEXUS.QR_ENGINE ? NEXUS.QR_ENGINE.getEngineStatus() : { label: 'jsQR' };
          NEXUS.UI.toast(`เครื่องยนต์สแกน: ${st.label}`, 'info');
        });
      }
    }

    this._ensureModalCloseObserver();

    document.querySelectorAll('#qruMainTabs [data-qru-tab]').forEach(btn => {
      btn.addEventListener('click', () => {
        const next = btn.getAttribute('data-qru-tab') || 'scan';
        this._switchTab(next);
      });
    });

    if (NEXUS.QR_ENGINE && typeof NEXUS.QR_ENGINE.initEngines === 'function') {
      NEXUS.QR_ENGINE.initEngines({ preloadWasm: true }).then(() => this._updateEnginePill()).catch(() => {});
    }

    this._renderActiveTabBody();

    if (opts.autoCamera && this._activeTab === 'scan') {
      setTimeout(() => this.startCamera(), 120);
    }
  },

  _updateEnginePill() {
    const pill = document.getElementById('qruEngineStatusPill');
    if (!pill || !NEXUS.QR_ENGINE) return;
    const st = NEXUS.QR_ENGINE.getEngineStatus();
    pill.setAttribute('title', `เครื่องยนต์สแกน: ${st.label}`);
  },

  _syncTabBadges() {
    const scanBadge = document.getElementById('qruScanBadge');
    if (scanBadge) {
      const n = this._detectedItems.length;
      scanBadge.textContent = String(n);
      scanBadge.classList.toggle('hidden', n <= 0);
    }

    const histBadge = document.getElementById('qruHistBadge');
    if (histBadge) {
      const h = NEXUS.QR_ENGINE ? NEXUS.QR_ENGINE.getHistory().length : 0;
      histBadge.textContent = String(h);
      histBadge.classList.toggle('hidden', h <= 0);
    }
  },

  _switchTab(nextTab) {
    if (nextTab !== 'scan' && this._scanning) {
      this.stopCamera();
    }
    this._cropMode = false;
    this._activeTab = nextTab;
    this._setLiveCameraDialogMode(false);
    document.querySelectorAll('#qruMainTabs [data-qru-tab]').forEach(btn => {
      btn.classList.toggle('active', btn.getAttribute('data-qru-tab') === nextTab);
    });
    this._syncTabBadges();
    this._renderActiveTabBody();
  },

  _setLiveCameraDialogMode(isLive) {
    const dialog = document.getElementById('globalModalDialog');
    if (dialog) dialog.classList.toggle('qru-cam-live-mode', Boolean(isLive));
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

  /* ==================== 3. แท็บที่ 1: สแกน (Idle -> Full-Bleed Live Camera -> Poster & Results) ==================== */

  _renderScanTab(stage) {
    const hasStatic = Boolean(this._staticImageCanvas);
    const hasResults = this._detectedItems.length > 0;
    const isLiveCam = this._scanning && !this._frozen;

    this._setLiveCameraDialogMode(isLiveCam);

    // ---------- จังหวะที่ 2: กล้องสดเต็มจอกว้างสุดไร้แถบดำ (Full-Bleed APEX Camera) ----------
    if (isLiveCam) {
      const zoomPresets = this._getZoomPresets();
      const totalHits = this._detectedItems.length;

      stage.innerHTML = `
        <div class="qru-immersive-stage" id="qruImmersiveStage">
          <input type="file" id="qruFileInput" accept="image/*" class="hidden" />
          <video id="qruVideo" playsinline muted autoplay></video>
          <canvas id="qruArCanvas"></canvas>
          <canvas id="qruCaptureCanvas" class="hidden"></canvas>

          <!-- กรอบมุมโค้งนิ่งๆ สไตล์กล้อง iOS (ไร้เส้นวิ่งกระตุก 100%) -->
          <div id="qruGuideCorners" class="qru-guide-corners ${this._liveFrameItems.length > 0 ? 'is-faded' : ''}" aria-hidden="true">
            <span></span><span></span><span></span><span></span>
          </div>

          <!-- วงแหวนโฟกัสเมื่อแตะจอ -->
          <div id="qruFocusRing" class="qru-focus-ring" aria-hidden="true"></div>

          <!-- แถบกระจกฝ้าด้านบน -->
          <div class="qru-hud-top">
            <button type="button" id="qruBtnExitCam" class="qru-glass-pill" title="กลับหน้าเมนู QR Studio">
              <i data-lucide="chevron-left"></i>
              <span>กลับ</span>
            </button>

            <div style="display:inline-flex;align-items:center;gap:6px;">
              <button type="button" id="qruBtnAutoFreeze" class="qru-glass-ico ${this._autoFreeze ? 'active' : ''}" title="แช่ภาพอัตโนมัติเมื่อจับนิ่ง">
                <i data-lucide="zap"></i>
              </button>
              <button type="button" id="qruBtnEvToggle" class="qru-glass-ico ${this._evOpen || Math.abs(this._evLevel) > 0.05 ? 'active' : ''}" title="ปรับความสว่างสู้แสงจอโปรเจกเตอร์">
                <i data-lucide="sun"></i>
              </button>
              ${this._hasTorch ? `
                <button type="button" id="qruBtnTorch" class="qru-glass-ico ${this._torchOn ? 'active' : ''} ${this._isLowLight && !this._torchOn ? 'lowlight-hint' : ''}" title="เปิด/ปิดไฟฉาย">
                  <i data-lucide="flashlight"></i>
                </button>
              ` : ''}
              ${this._availableCams.length > 1 ? `
                <button type="button" id="qruBtnSwitchCam" class="qru-glass-ico" title="สลับกล้อง">
                  <i data-lucide="switch-camera"></i>
                </button>
              ` : ''}
              <button type="button" id="qruBtnSound" class="qru-glass-ico" title="เปิด/ปิดเสียงติ๊ง">
                <i data-lucide="${this._soundEnabled ? 'volume-2' : 'volume-x'}"></i>
              </button>
            </div>
          </div>

          <!-- แผงปรับความสว่าง EV (ซ่อนจนกว่าจะแตะปุ่มดวงอาทิตย์) -->
          <div id="qruEvPopover" class="qru-ev-popover ${this._evOpen ? '' : 'hidden'}">
            <div style="display:flex;justify-content:space-between;align-items:center;font-size:0.75rem;font-weight:700;">
              <span>☀️ ปรับแสงสู้จอโปรเจกเตอร์</span>
              <span id="qruEvValLabel">${this._evLevel > 0 ? '+' : ''}${this._evLevel.toFixed(1)}</span>
            </div>
            <input type="range" id="qruEvSlider" min="${this._evMin}" max="${this._evMax}" step="0.2" value="${this._evLevel}" />
            <div style="display:flex;justify-content:space-between;font-size:0.68rem;color:#cbd5e1;">
              <span>มืดลง (ลดแสงจ้า)</span>
              <button type="button" id="qruBtnEvReset" style="border:none;background:transparent;color:#fde68a;font-size:0.7rem;font-weight:700;cursor:pointer;">รีเซ็ต</button>
              <span>สว่างขึ้น</span>
            </div>
          </div>

          <!-- แผงกระจกฝ้าด้านล่าง: ป้ายลอยแตะเปิด 1 วิ + ระยะเลนส์ + แถบหลัก 3 ปุ่ม -->
          <div class="qru-hud-bottom">
            <div id="qruFloatPillHost" style="width:100%;display:flex;justify-content:center;">
              ${this._renderLiveFloatPillHtml()}
            </div>

            <div class="qru-lens-bar" id="qruLensBar" role="group" aria-label="ปรับระยะซูมกล้อง">
              ${zoomPresets.map(z => {
                const isAct = Math.abs(z - this._zoomLevel) < 0.2;
                return `<button type="button" class="qru-lens-btn ${isAct ? 'active' : ''}" data-qru-zoom="${z}">${z < 1 ? z.toFixed(1) : (Number.isInteger(z) ? z : z.toFixed(1))}x</button>`;
              }).join('')}
            </div>

            <div class="qru-cam-dock">
              <button type="button" id="qruBtnCamPickImg" class="qru-dock-side-btn">
                <i data-lucide="image-up"></i>
                <span>รูปภาพ</span>
              </button>

              <button type="button" id="qruBtnFreeze" class="qru-capture-btn">
                <i data-lucide="snowflake"></i>
                <span>แช่ภาพ &amp; เลือก</span>
              </button>

              <button type="button" id="qruBtnViewHits" class="qru-dock-side-btn ${totalHits > 0 ? 'has-hits' : ''}">
                <i data-lucide="${totalHits > 0 ? 'list-checks' : 'x'}"></i>
                <span id="qruDockHitsLabel">${totalHits > 0 ? `พบ ${totalHits}` : 'ปิด'}</span>
              </button>
            </div>
          </div>
        </div>
      `;

      this._bindLiveImmersiveEvents(stage);
      return;
    }

    // ---------- จังหวะที่ 1: ยังไม่ได้เริ่มสแกน (Idle View) ----------
    if (!hasStatic && !hasResults) {
      stage.innerHTML = `
        <div class="qru-idle-card" id="qruIdleDropzone">
          <div class="qru-idle-icon"><i data-lucide="scan-line"></i></div>
          <div class="qru-idle-title">สแกนได้ทีเดียว 1 ถึง 16 โค้ด</div>
          <p class="qru-idle-sub">
            กล้องเต็มจอกว้างสุด 60 FPS รองรับโปสเตอร์หลาย QR, โลโก้ LINE ตรงกลาง, PromptPay, Wi-Fi และบาร์โค้ด
          </p>

          <div class="qru-idle-actions">
            <button type="button" id="qruIdleCamBtn" class="qru-big-btn primary">
              <i data-lucide="camera"></i> เปิดกล้องสแกนเต็มจอ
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

    // ---------- จังหวะที่ 3: ภาพโปสเตอร์/แช่ภาพ + การ์ดผลลัพธ์ + ปุ่มครอบจุดสแกน ----------
    stage.innerHTML = `
      <div class="qru-scan-workspace ${hasResults ? 'has-results' : ''}">
        <input type="file" id="qruFileInput" accept="image/*" class="hidden" />

        <div style="display:flex;flex-direction:column;gap:8px;">
          ${(hasStatic && this._showPosterPreview) ? `
            <div class="qru-poster-shell">
              <div class="qru-poster-topbar">
                <span>${this._cropMode ? '✂️ ลากครอบตัว QR ที่ต้องการเจาะสแกน' : `🖼️ พบ ${this._detectedItems.length} โค้ด (แตะกรอบเขียวเพื่อเลื่อนดู)`}</span>
                <button type="button" id="qruBtnTogglePoster" class="btn-icon-sm" style="background:rgba(255,255,255,0.12);border-color:rgba(255,255,255,0.2);color:#fff;width:28px;height:28px;" title="ซ่อนภาพเพื่อดูรายการเต็มจอ">
                  <i data-lucide="chevron-up"></i>
                </button>
              </div>

              ${this._cropMode ? `
                <div class="qru-crop-hint">ใช้นิ้วหรือเมาส์ลากสี่เหลี่ยมครอบรอบตัว QR ขนาดเล็ก เพื่อขยาย 3× แล้วอ่านทันที</div>
              ` : ''}

              <div class="qru-poster-viewport ${this._cropMode ? 'is-crop-mode' : ''}" id="qruViewport">
                <canvas id="qruStaticCanvas"></canvas>
                <canvas id="qruArCanvas"></canvas>
              </div>

              <div class="qru-poster-bar">
                <div style="display:flex;gap:6px;flex-wrap:wrap;">
                  <button type="button" id="qruBtnCamAgain" class="btn btn-primary btn-sm" style="font-size:0.75rem;">
                    <i data-lucide="camera"></i> สแกนกล้อง
                  </button>
                  <button type="button" id="qruBtnUploadAgain" class="btn btn-outline btn-sm" style="font-size:0.75rem;">
                    <i data-lucide="image-up"></i> รูปใหม่
                  </button>
                </div>

                <div style="display:flex;gap:6px;flex-wrap:wrap;">
                  <button type="button" id="qruBtnToggleCrop" class="btn ${this._cropMode ? 'btn-gold' : 'btn-outline'} btn-sm" style="font-size:0.75rem;" title="ลากกรอบสแกนเจาะจุดสำหรับ QR จิ๋ว">
                    <i data-lucide="crop"></i> ${this._cropMode ? 'ยกเลิกครอบ' : 'ครอบจุดสแกน'}
                  </button>
                  <button type="button" id="qruBtnRescanDeep" class="btn btn-ghost btn-sm" style="font-size:0.75rem;" title="สแกนลึกซ้ำทั้งภาพ">
                    <i data-lucide="sparkles"></i> สแกนลึก
                  </button>
                </div>
              </div>
            </div>
          ` : `
            <div style="display:flex;align-items:center;justify-content:space-between;gap:8px;flex-wrap:wrap;padding:8px 12px;border-radius:12px;background:var(--bg-subtle);border:1px solid var(--border-color);">
              <div style="display:flex;gap:6px;flex-wrap:wrap;">
                <button type="button" id="qruBtnCamAgain" class="btn btn-primary btn-sm" style="font-size:0.76rem;">
                  <i data-lucide="camera"></i> เปิดกล้องสแกน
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

        <div class="qru-cards-col" id="qruResultsCol">
          ${this._renderResultsColumnHtml()}
        </div>
      </div>
    `;

    this._bindPosterResultEvents(stage);

    if (hasStatic && this._showPosterPreview) {
      this._paintStaticCanvasAndAr();
    }
  },

  _renderLiveFloatPillHtml() {
    const esc = NEXUS.UI.escapeHtml;
    const live = this._liveFrameItems || [];
    if (live.length === 0) return '';

    if (live.length === 1) {
      const it = live[0];
      const an = it.analysis || {};
      const sec = an.security || { level: 'info', badge: 'ปกติ' };
      const isDanger = sec.level === 'danger';
      const isUrl = an.kind === 'url';
      const title = it.fetchedTitle || an.displayTitle || it.data;
      const sub = isUrl ? this._extractHost(it.data) : (an.subtitle || sec.badge);

      return `
        <div class="qru-float-pill ${isDanger ? 'is-danger' : ''}">
          <div class="qru-float-pill-info">
            <div class="qru-float-pill-title">${esc(title)}</div>
            <div class="qru-float-pill-sub">${esc(sec.badge)} • ${esc(sub)}</div>
          </div>
          <button type="button" class="qru-float-pill-btn ${isDanger ? 'is-danger' : ''}" data-qru-live-quick-open="${esc(it.uid)}">
            <i data-lucide="${isUrl ? 'external-link' : 'copy'}" style="width:14px;height:14px;"></i>
            <span>${isDanger ? 'ตรวจสอบ' : (isUrl ? 'เปิดเลย' : 'ดู/ก๊อป')}</span>
          </button>
        </div>
      `;
    }

    return `
      <div class="qru-float-pill">
        <div class="qru-float-pill-info">
          <div class="qru-float-pill-title">🎯 จับได้พร้อมกัน ${live.length} QR Code</div>
          <div class="qru-float-pill-sub">แตะที่กรอบสีเขียวบนภาพ หรือกดดูทั้งหมดเพื่อเลือกเปิด</div>
        </div>
        <button type="button" class="qru-float-pill-btn is-gold" data-qru-live-freeze-all="1">
          <span>เลือก (${live.length})</span>
        </button>
      </div>
    `;
  },

  _refreshLiveHudDom() {
    const host = document.getElementById('qruFloatPillHost');
    if (host) {
      host.innerHTML = this._renderLiveFloatPillHtml();
      if (window.lucide) window.lucide.createIcons({ nodes: [host] });
      this._bindLiveFloatPillEvents(host);
    }

    const guide = document.getElementById('qruGuideCorners');
    if (guide) guide.classList.toggle('is-faded', this._liveFrameItems.length > 0);

    const dockBtn = document.getElementById('qruBtnViewHits');
    const dockLbl = document.getElementById('qruDockHitsLabel');
    const cnt = this._detectedItems.length;
    if (dockBtn) dockBtn.classList.toggle('has-hits', cnt > 0);
    if (dockLbl) dockLbl.textContent = cnt > 0 ? `พบ ${cnt}` : 'ปิด';
  },

  _bindLiveFloatPillEvents(scope) {
    if (!scope) return;
    const btnQuick = scope.querySelector('[data-qru-live-quick-open]');
    if (btnQuick) {
      btnQuick.addEventListener('click', (e) => {
        e.stopPropagation();
        const uid = btnQuick.getAttribute('data-qru-live-quick-open');
        const it = this._findDetected(uid) || this._liveFrameItems.find(x => x.uid === uid);
        if (!it) return;
        this._openLiveItemImmediately(it);
      });
    }

    const btnAll = scope.querySelector('[data-qru-live-freeze-all]');
    if (btnAll) {
      btnAll.addEventListener('click', (e) => {
        e.stopPropagation();
        this._freezeToResultsView();
      });
    }
  },

  _openLiveItemImmediately(it) {
    if (!it) return;
    const isUrl = it.analysis && it.analysis.kind === 'url';
    const isDanger = it.analysis && it.analysis.security && it.analysis.security.level === 'danger';

    if (isUrl && !isDanger) {
      window.open(it.data, '_blank', 'noopener,noreferrer');
      NEXUS.UI.toast('เปิดลิงก์เรียบร้อยแล้ว', 'success');
      return;
    }

    this._activeHighlightUid = it.uid;
    this._freezeToResultsView();
    if (isDanger) {
      setTimeout(() => this._openDangerConfirmDrawer(it), 150);
    }
  },

  _bindIdleScanEvents(stage) {
    const fileInp = stage.querySelector('#qruFileInput');
    const dropzone = stage.querySelector('#qruIdleDropzone');

    const btnCam = stage.querySelector('#qruIdleCamBtn');
    if (btnCam) btnCam.addEventListener('click', () => this.startCamera());

    const btnUp = stage.querySelector('#qruIdleUploadBtn');
    if (btnUp && fileInp) btnUp.addEventListener('click', () => fileInp.click());

    if (fileInp) {
      fileInp.addEventListener('change', (e) => {
        const f = e.target.files && e.target.files[0];
        if (f) this.decodeImageFile(f);
        fileInp.value = '';
      });
    }

    if (dropzone) {
      dropzone.addEventListener('dragover', (e) => { e.preventDefault(); dropzone.classList.add('dragover'); });
      dropzone.addEventListener('dragleave', () => dropzone.classList.remove('dragover'));
      dropzone.addEventListener('drop', (e) => {
        e.preventDefault();
        dropzone.classList.remove('dragover');
        const f = e.dataTransfer && e.dataTransfer.files && e.dataTransfer.files[0];
        if (f && f.type && f.type.startsWith('image/')) this.decodeImageFile(f);
      });
    }

    const btnMode = stage.querySelector('#qruBtnModeQuick');
    if (btnMode) {
      btnMode.addEventListener('click', () => {
        this._sweepMode = !this._sweepMode;
        this._renderActiveTabBody();
      });
    }

    const btnSound = stage.querySelector('#qruBtnSoundQuick');
    if (btnSound) {
      btnSound.addEventListener('click', () => {
        this._soundEnabled = !this._soundEnabled;
        this._renderActiveTabBody();
      });
    }
  },

  _bindLiveImmersiveEvents(stage) {
    const fileInp = stage.querySelector('#qruFileInput');
    const bind = (sel, fn) => {
      const el = stage.querySelector(sel);
      if (el) el.addEventListener('click', fn);
    };

    bind('#qruBtnExitCam', () => {
      this.stopCamera();
      this._renderActiveTabBody();
    });

    bind('#qruBtnCamPickImg', () => { if (fileInp) fileInp.click(); });
    bind('#qruBtnFreeze', () => this._freezeToResultsView());
    bind('#qruBtnViewHits', () => {
      if (this._detectedItems.length > 0) {
        this._freezeToResultsView();
      } else {
        this.stopCamera();
        this._renderActiveTabBody();
      }
    });

    bind('#qruBtnTorch', () => this._toggleTorch());
    bind('#qruBtnSwitchCam', () => this._cycleCamera());

    bind('#qruBtnAutoFreeze', () => {
      this._autoFreeze = !this._autoFreeze;
      this._stableCount = 0;
      const btn = document.getElementById('qruBtnAutoFreeze');
      if (btn) btn.classList.toggle('active', this._autoFreeze);
      NEXUS.UI.toast(
        this._autoFreeze ? 'เปิดโหมดแช่ภาพอัตโนมัติเมื่อจับ QR นิ่ง' : 'ปิดโหมดแช่ภาพอัตโนมัติ (กดแช่เองได้)',
        'info'
      );
    });

    bind('#qruBtnEvToggle', () => {
      this._evOpen = !this._evOpen;
      const pop = document.getElementById('qruEvPopover');
      const btn = document.getElementById('qruBtnEvToggle');
      if (pop) pop.classList.toggle('hidden', !this._evOpen);
      if (btn) btn.classList.toggle('active', this._evOpen || Math.abs(this._evLevel) > 0.05);
    });

    const evSlider = stage.querySelector('#qruEvSlider');
    if (evSlider) {
      evSlider.addEventListener('input', () => this._applyExposure(Number(evSlider.value)));
    }
    bind('#qruBtnEvReset', () => {
      if (evSlider) evSlider.value = '0';
      this._applyExposure(0);
    });

    bind('#qruBtnSound', () => {
      this._soundEnabled = !this._soundEnabled;
      const btn = document.getElementById('qruBtnSound');
      if (btn) {
        btn.innerHTML = `<i data-lucide="${this._soundEnabled ? 'volume-2' : 'volume-x'}"></i>`;
        if (window.lucide) window.lucide.createIcons({ nodes: [btn] });
      }
    });

    stage.querySelectorAll('#qruLensBar [data-qru-zoom]').forEach(btn => {
      btn.addEventListener('click', () => {
        this._applyZoom(Number(btn.getAttribute('data-qru-zoom') || 1));
      });
    });

    if (fileInp) {
      fileInp.addEventListener('change', (e) => {
        const f = e.target.files && e.target.files[0];
        if (f) this.decodeImageFile(f);
        fileInp.value = '';
      });
    }

    // Pinch-to-Zoom (2 นิ้ว) + Tap-to-Focus + แตะกรอบ AR เปิดทันที
    const arCanvas = stage.querySelector('#qruArCanvas');
    if (arCanvas) {
      arCanvas.addEventListener('click', (e) => {
        if (this._handleArCanvasClick(e, true)) return;
        this._handleTapToFocus(e);
      });

      arCanvas.addEventListener('touchstart', (e) => {
        if (e.touches && e.touches.length === 2) {
          e.preventDefault();
          const dx = e.touches[0].clientX - e.touches[1].clientX;
          const dy = e.touches[0].clientY - e.touches[1].clientY;
          this._pinchStartDist = Math.hypot(dx, dy);
          this._pinchStartZoom = this._zoomLevel;
        }
      }, { passive: false });

      arCanvas.addEventListener('touchmove', (e) => {
        if (e.touches && e.touches.length === 2 && this._pinchStartDist > 10) {
          e.preventDefault();
          const dx = e.touches[0].clientX - e.touches[1].clientX;
          const dy = e.touches[0].clientY - e.touches[1].clientY;
          const curDist = Math.hypot(dx, dy);
          const ratio = curDist / this._pinchStartDist;
          this._applyZoom(this._pinchStartZoom * ratio);
        }
      }, { passive: false });

      arCanvas.addEventListener('touchend', () => {
        this._pinchStartDist = 0;
      });
    }

    this._bindLiveFloatPillEvents(stage.querySelector('#qruFloatPillHost'));
  },

  _bindPosterResultEvents(stage) {
    const fileInp = stage.querySelector('#qruFileInput');
    const bind = (sel, fn) => {
      const el = stage.querySelector(sel);
      if (el) el.addEventListener('click', fn);
    };

    bind('#qruBtnCamAgain', () => this.startCamera());
    bind('#qruBtnUploadAgain', () => { if (fileInp) fileInp.click(); });
    bind('#qruBtnTogglePoster', () => {
      this._cropMode = false;
      this._showPosterPreview = !this._showPosterPreview;
      this._renderActiveTabBody();
    });
    bind('#qruBtnToggleCrop', () => {
      this._cropMode = !this._cropMode;
      this._cropDragging = false;
      this._cropStartPt = null;
      this._cropCurPt = null;
      this._renderActiveTabBody();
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
    if (arCanvas) {
      if (this._cropMode) {
        this._bindCropDrawEvents(arCanvas);
      } else {
        arCanvas.addEventListener('click', (e) => this._handleArCanvasClick(e, false));
      }
    }

    const resCol = stage.querySelector('#qruResultsCol');
    if (resCol) this._bindResultsColumnEvents(resCol);
  },

  /* ==================== 4. กล้อง Full-Bleed, เลนส์ซูม, Tap-to-Focus, EV และ Auto-Freeze ==================== */

  async startCamera(preferredDeviceId = '') {
    if (!navigator.mediaDevices || !navigator.mediaDevices.getUserMedia) {
      NEXUS.UI.toast('เบราว์เซอร์นี้ไม่รองรับการเปิดกล้อง (ใช้ปุ่มเลือกรูปหรือ Ctrl+V แทนได้)', 'error');
      return;
    }

    this.stopCamera();
    this._frozen = false;
    this._cropMode = false;
    this._staticImageCanvas = null;
    this._liveFrameItems = [];
    this._stableSignature = '';
    this._stableCount = 0;
    this._zoomLevel = 1;
    this._evLevel = 0;
    this._evOpen = false;
    this._torchOn = false;
    this._isLowLight = false;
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
    this._hasHardwareEv = false;
    this._evMin = -2;
    this._evMax = 2;

    if (!this._videoTrack || typeof this._videoTrack.getCapabilities !== 'function') return;
    try {
      const caps = this._videoTrack.getCapabilities();
      if (caps && caps.torch) this._hasTorch = true;
      if (caps && caps.zoom && typeof caps.zoom.max === 'number' && caps.zoom.max > 1) {
        this._hasHardwareZoom = true;
        this._zoomMin = Number(caps.zoom.min || 1);
        this._zoomMax = Math.min(5, Number(caps.zoom.max || 4));
      }
      if (caps && caps.exposureCompensation && typeof caps.exposureCompensation.max === 'number') {
        this._hasHardwareEv = true;
        this._evMin = Math.max(-3, Number(caps.exposureCompensation.min || -2));
        this._evMax = Math.min(3, Number(caps.exposureCompensation.max || 2));
      }
      if (caps && Array.isArray(caps.focusMode) && caps.focusMode.includes('continuous')) {
        this._videoTrack.applyConstraints({ advanced: [{ focusMode: 'continuous' }] }).catch(() => {});
      }
    } catch (e) {}
  },

  _getZoomPresets() {
    const arr = [];
    if (this._hasHardwareZoom && this._zoomMin <= 0.8) {
      arr.push(Number(Math.max(0.5, this._zoomMin).toFixed(1)));
    }
    [1, 2, 3].forEach(z => {
      if (z <= this._zoomMax + 0.05) arr.push(z);
    });
    return arr.length > 0 ? arr : [1, 2, 3];
  },

  async _loadCameraDevices() {
    if (!navigator.mediaDevices || typeof navigator.mediaDevices.enumerateDevices !== 'function') return;
    try {
      const devices = await navigator.mediaDevices.enumerateDevices();
      this._availableCams = devices.filter(d => d.kind === 'videoinput');
      const settings = this._videoTrack && typeof this._videoTrack.getSettings === 'function'
        ? this._videoTrack.getSettings()
        : null;
      if (settings && settings.deviceId) {
        this._selectedDeviceId = settings.deviceId;
      }
    } catch (e) {}
  },

  _cycleCamera() {
    if (!Array.isArray(this._availableCams) || this._availableCams.length <= 1) return;
    const idx = this._availableCams.findIndex(c => c.deviceId === this._selectedDeviceId);
    const next = this._availableCams[(idx + 1) % this._availableCams.length];
    if (next && next.deviceId) {
      this._selectedDeviceId = next.deviceId;
      this.startCamera(next.deviceId);
    }
  },

  _applyZoom(val) {
    const z = Math.max(this._zoomMin, Math.min(this._zoomMax, Number(val || 1)));
    this._zoomLevel = Math.round(z * 10) / 10;

    document.querySelectorAll('#qruLensBar [data-qru-zoom]').forEach(btn => {
      const bz = Number(btn.getAttribute('data-qru-zoom') || 1);
      btn.classList.toggle('active', Math.abs(bz - this._zoomLevel) < 0.25);
    });

    const video = document.getElementById('qruVideo');
    if (this._hasHardwareZoom && this._videoTrack) {
      this._videoTrack.applyConstraints({ advanced: [{ zoom: this._zoomLevel }] }).catch(() => {
        if (video) video.style.transform = `scale(${this._zoomLevel})`;
      });
    } else if (video) {
      video.style.transform = this._zoomLevel > 1.02 ? `scale(${this._zoomLevel})` : '';
    }
  },

  _applyExposure(val) {
    const ev = Math.max(this._evMin, Math.min(this._evMax, Number(val || 0)));
    this._evLevel = Math.round(ev * 10) / 10;

    const lbl = document.getElementById('qruEvValLabel');
    if (lbl) lbl.textContent = `${this._evLevel > 0 ? '+' : ''}${this._evLevel.toFixed(1)}`;

    const btn = document.getElementById('qruBtnEvToggle');
    if (btn) btn.classList.toggle('active', this._evOpen || Math.abs(this._evLevel) > 0.05);

    const video = document.getElementById('qruVideo');
    if (this._hasHardwareEv && this._videoTrack) {
      this._videoTrack.applyConstraints({ advanced: [{ exposureCompensation: this._evLevel }] }).catch(() => {});
    }
    if (video) {
      const bright = Math.max(0.55, Math.min(1.5, 1 + this._evLevel * 0.18));
      const contrast = this._evLevel < -0.1 ? (1 + Math.abs(this._evLevel) * 0.14) : 1;
      video.style.filter = Math.abs(this._evLevel) > 0.05 ? `brightness(${bright.toFixed(2)}) contrast(${contrast.toFixed(2)})` : '';
    }
  },

  _handleTapToFocus(e) {
    const stageEl = document.getElementById('qruImmersiveStage');
    const ring = document.getElementById('qruFocusRing');
    if (!stageEl || !ring) return;

    const rect = stageEl.getBoundingClientRect();
    const x = e.clientX - rect.left;
    const y = e.clientY - rect.top;

    ring.style.left = `${x}px`;
    ring.style.top = `${y}px`;
    ring.classList.remove('is-show');
    void ring.offsetWidth;
    ring.classList.add('is-show');
    clearTimeout(this._focusRingTimer);
    this._focusRingTimer = setTimeout(() => ring.classList.remove('is-show'), 750);

    if (this._videoTrack && typeof this._videoTrack.getCapabilities === 'function') {
      try {
        const caps = this._videoTrack.getCapabilities();
        const nx = Math.max(0, Math.min(1, x / Math.max(1, rect.width)));
        const ny = Math.max(0, Math.min(1, y / Math.max(1, rect.height)));
        const adv = {};
        if (caps && caps.pointsOfInterest) adv.pointsOfInterest = [{ x: nx, y: ny }];
        if (caps && Array.isArray(caps.focusMode)) {
          adv.focusMode = caps.focusMode.includes('single-shot') ? 'single-shot' : 'continuous';
        }
        if (Object.keys(adv).length > 0) {
          this._videoTrack.applyConstraints({ advanced: [adv] }).catch(() => {});
        }
      } catch (err) {}
    }
  },

  async _toggleTorch() {
    if (!this._videoTrack || !this._hasTorch) return;
    const next = !this._torchOn;
    try {
      await this._videoTrack.applyConstraints({ advanced: [{ torch: next }] });
      this._torchOn = next;
      const btn = document.getElementById('qruBtnTorch');
      if (btn) {
        btn.classList.toggle('active', next);
        btn.classList.remove('lowlight-hint');
      }
    } catch (err) {
      NEXUS.UI.toast('ไม่สามารถควบคุมไฟฉายบนอุปกรณ์นี้ได้', 'warning');
    }
  },

  stopCamera() {
    this._scanning = false;
    this._scanBusy = false;
    this._torchOn = false;
    this._hasTorch = false;
    this._evOpen = false;
    this._liveFrameItems = [];
    this._setLiveCameraDialogMode(false);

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
      video.style.filter = '';
    }
  },

  _captureVideoToCanvas(video, targetCanvas) {
    const vw = video.videoWidth || 1280;
    const vh = video.videoHeight || 720;
    const dz = (!this._hasHardwareZoom && this._zoomLevel > 1.04) ? this._zoomLevel : 1;

    let sx = 0, sy = 0, sw = vw, sh = vh;
    if (dz > 1) {
      sw = Math.round(vw / dz);
      sh = Math.round(vh / dz);
      sx = Math.round((vw - sw) / 2);
      sy = Math.round((vh - sh) / 2);
    }

    const maxSide = 1280;
    let outW = sw, outH = sh;
    if (Math.max(outW, outH) > maxSide) {
      const r = maxSide / Math.max(outW, outH);
      outW = Math.round(outW * r);
      outH = Math.round(outH * r);
    }

    targetCanvas.width = outW;
    targetCanvas.height = outH;
    const ctx = targetCanvas.getContext('2d', { willReadFrequently: true });

    if (!this._hasHardwareEv && Math.abs(this._evLevel) > 0.05) {
      const bright = Math.max(0.55, Math.min(1.5, 1 + this._evLevel * 0.18));
      const contrast = this._evLevel < -0.1 ? (1 + Math.abs(this._evLevel) * 0.18) : 1;
      ctx.filter = `brightness(${bright.toFixed(2)}) contrast(${contrast.toFixed(2)})`;
    } else {
      ctx.filter = 'none';
    }

    ctx.drawImage(video, sx, sy, sw, sh, 0, 0, outW, outH);
    ctx.filter = 'none';
    return { vw, vh, sx, sy, sw, sh, outW, outH, dz };
  },

  _scanLoop() {
    if (!this._scanning || this._frozen) return;

    const now = performance.now();
    const hasFastCore = NEXUS.QR_ENGINE && (NEXUS.QR_ENGINE._nativeSupported || NEXUS.QR_ENGINE._workerReady);
    const interval = hasFastCore ? 140 : 230;
    const video = document.getElementById('qruVideo');
    const capCanvas = document.getElementById('qruCaptureCanvas');

    if (video && capCanvas && video.readyState >= 2 && !this._scanBusy && (now - this._lastScanAt) >= interval) {
      this._lastScanAt = now;
      this._scanBusy = true;

      const meta = this._captureVideoToCanvas(video, capCanvas);
      this._lastCaptureMeta = meta;

      if (this._hasTorch && !this._torchOn && (now - this._lastBrightCheckAt) > 1500 && NEXUS.QR_ENGINE && typeof NEXUS.QR_ENGINE.estimateBrightness === 'function') {
        this._lastBrightCheckAt = now;
        const lum = NEXUS.QR_ENGINE.estimateBrightness(capCanvas);
        const low = lum < 52;
        if (low !== this._isLowLight) {
          this._isLowLight = low;
          const tBtn = document.getElementById('qruBtnTorch');
          if (tBtn) tBtn.classList.toggle('lowlight-hint', low);
        }
      }

      const p = NEXUS.QR_ENGINE
        ? NEXUS.QR_ENGINE.scanCanvas(capCanvas, { mode: 'live', maxCodes: 12, extractLabelCrops: true })
        : Promise.resolve([]);

      p.then(items => {
        if (!this._scanning || this._frozen) return;
        this._liveFrameItems = items;

        if (items.length > 0) {
          this._ingestDetectedItems(items, { replace: false, skipResultDom: true });
          this._drawArOverlay(items, meta.outW, meta.outH, { mode: 'cover', captureMeta: meta });
          this._refreshLiveHudDom();

          if (this._autoFreeze) {
            const sig = items.map(x => x.uid).sort().join(',');
            if (sig === this._stableSignature) this._stableCount++;
            else { this._stableSignature = sig; this._stableCount = 1; }
            if (this._stableCount >= 4) {
              this._stableCount = 0;
              this._freezeToResultsView();
            }
          }
        } else {
          this._stableCount = 0;
          this._clearArCanvas();
          this._refreshLiveHudDom();
        }
      }).catch(() => {}).finally(() => {
        this._scanBusy = false;
      });
    }

    this._rafId = requestAnimationFrame(() => this._scanLoop());
  },

  async _freezeToResultsView() {
    const video = document.getElementById('qruVideo');
    let snap = null;

    if (this._scanning && video && video.readyState >= 2) {
      snap = document.createElement('canvas');
      const meta = this._captureVideoToCanvas(video, snap);
      this._staticImageCanvas = snap;
      this._staticSourceW = meta.outW;
      this._staticSourceH = meta.outH;
    }

    this.stopCamera();
    this._frozen = true;
    this._showPosterPreview = true;
    this._renderActiveTabBody();

    if (snap && NEXUS.QR_ENGINE) {
      NEXUS.UI.showLoading('กำลังสแกนลึกจับครบทุก QR ในภาพ...');
      try {
        const items = await NEXUS.QR_ENGINE.scanCanvas(snap, {
          mode: 'deep',
          maxCodes: 16,
          extractLabelCrops: true
        });
        this._ingestDetectedItems(items, { replace: !this._sweepMode });
        this._paintStaticCanvasAndAr();
        if (items.length === 0 && this._detectedItems.length === 0) {
          NEXUS.UI.toast('ไม่พบ QR ในภาพที่แช่ไว้ — ใช้ปุ่ม "ครอบจุดสแกน" ลากครอบตัว QR ได้ครับ', 'warning');
        }
      } finally {
        NEXUS.UI.hideLoading();
      }
    }
  },

  async decodeImageFile(file) {
    if (!file) return;
    if (!NEXUS.QR_ENGINE || typeof NEXUS.QR_ENGINE.scanImageFile !== 'function') {
      NEXUS.UI.toast('ยังไม่พบเครื่องยนต์สแกน js/12b_qr_engine_pro.js', 'error');
      return;
    }

    this.stopCamera();
    this._frozen = true;
    this._cropMode = false;
    this._showPosterPreview = true;

    if (this._activeTab !== 'scan') {
      this._activeTab = 'scan';
      document.querySelectorAll('#qruMainTabs [data-qru-tab]').forEach(btn => {
        btn.classList.toggle('active', btn.getAttribute('data-qru-tab') === 'scan');
      });
    }

    NEXUS.UI.showLoading('กำลังสแกนลึก (Tri-Core Multi-QR)...');
    try {
      const res = await NEXUS.QR_ENGINE.scanImageFile(file);
      this._staticImageCanvas = res.canvas;
      this._staticSourceW = res.width;
      this._staticSourceH = res.height;

      this._ingestDetectedItems(res.items || [], { replace: !this._sweepMode, skipResultDom: true });
      this._renderActiveTabBody();

      const count = (res.items || []).length;
      if (count > 0) {
        NEXUS.UI.toast(`ตรวจพบ ${count} โค้ดพร้อมกัน`, 'success');
      } else {
        NEXUS.UI.toast('ไม่พบ QR Code อัตโนมัติ — ลองกดปุ่ม "ครอบจุดสแกน" แล้วลากครอบตัว QR ดูครับ', 'warning');
      }
    } catch (err) {
      NEXUS.UI.toast(err.message || 'ไม่สามารถอ่านรูปภาพนี้ได้', 'error');
    } finally {
      NEXUS.UI.hideLoading();
    }
  },

  /* ==================== 5. รวมผลลัพธ์ + AR Cover/Contain Projection + Crop-to-Scan ==================== */

  _ingestDetectedItems(newItems, { replace = false, skipResultDom = false } = {}) {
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

    if (changed && !skipResultDom) {
      this._refreshResultsColumnDom();
    }
  },

  async _enrichUrlTitlesAsync(items) {
    if (!NEXUS.API || typeof NEXUS.API.call !== 'function') return;
    const urlItems = (items || []).filter(it =>
      it && it.analysis && it.analysis.kind === 'url' &&
      (!it.analysis.security || it.analysis.security.level !== 'danger')
    );

    for (const it of urlItems) {
      const url = it.data;
      if (this._metaTitleCache[url]) {
        it.fetchedTitle = this._metaTitleCache[url];
        this._syncTitleToCardAndHistory(it);
        continue;
      }

      try {
        const res = await NEXUS.API.call('vault_fetch_meta', { url });
        const title = String((res && res.meta && res.meta.title) || '').trim();
        if (title && title !== url) {
          this._metaTitleCache[url] = title;
          it.fetchedTitle = title;
          this._syncTitleToCardAndHistory(it);
        }
      } catch (e) {
        // ข้ามเงียบๆ หากเว็บปลายทางไม่อนุญาตดึง Title
      }
    }
  },

  _syncTitleToCardAndHistory(it) {
    if (!it || !it.fetchedTitle) return;
    if (NEXUS.QR_ENGINE) NEXUS.QR_ENGINE.recordToHistory([it]);

    const cardTitle = document.querySelector(`#qruResultsCol [data-qru-card="${it.uid}"] .qru-card-title`);
    if (cardTitle) cardTitle.textContent = it.fetchedTitle;

    if (this._scanning && !this._frozen) {
      this._refreshLiveHudDom();
    }
  },

  _paintStaticCanvasAndAr() {
    const staticCvs = document.getElementById('qruStaticCanvas');
    if (!staticCvs || !this._staticImageCanvas) return;
    staticCvs.width = this._staticImageCanvas.width;
    staticCvs.height = this._staticImageCanvas.height;
    const ctx = staticCvs.getContext('2d');
    ctx.drawImage(this._staticImageCanvas, 0, 0);

    requestAnimationFrame(() => {
      this._drawArOverlay(this._detectedItems, this._staticImageCanvas.width, this._staticImageCanvas.height, { mode: 'contain' });
    });
  },

  _computeContainRect(cw, ch, srcW, srcH) {
    const scale = Math.min(cw / Math.max(1, srcW), ch / Math.max(1, srcH));
    const drawW = srcW * scale;
    const drawH = srcH * scale;
    return {
      sx: scale,
      sy: scale,
      ox: (cw - drawW) / 2,
      oy: (ch - drawH) / 2,
      drawW,
      drawH
    };
  },

  _projectPoint(px, py, cw, ch, srcW, srcH, opts = {}) {
    if (opts.mode === 'cover') {
      const m = opts.captureMeta || { vw: srcW, vh: srcH, sx: 0, sy: 0, sw: srcW, sh: srcH, outW: srcW, outH: srcH, dz: 1 };
      const coverScale = Math.max(cw / Math.max(1, m.vw), ch / Math.max(1, m.vh));
      const ox = (cw - m.vw * coverScale) / 2;
      const oy = (ch - m.vh * coverScale) / 2;

      const vidX = m.sx + px * (m.sw / Math.max(1, m.outW));
      const vidY = m.sy + py * (m.sh / Math.max(1, m.outH));
      const baseX = ox + vidX * coverScale;
      const baseY = oy + vidY * coverScale;
      const dz = m.dz || 1;
      return {
        x: cw / 2 + (baseX - cw / 2) * dz,
        y: ch / 2 + (baseY - ch / 2) * dz
      };
    }

    const map = this._computeContainRect(cw, ch, srcW, srcH);
    return {
      x: map.ox + px * map.sx,
      y: map.oy + py * map.sy
    };
  },

  _clearArCanvas() {
    const ar = document.getElementById('qruArCanvas');
    if (!ar) return;
    const ctx = ar.getContext('2d');
    ctx.clearRect(0, 0, ar.width, ar.height);
    this._lastRenderMap = null;
  },

  _drawArOverlay(items, srcW, srcH, opts = {}) {
    const ar = document.getElementById('qruArCanvas');
    const host = document.getElementById('qruImmersiveStage') || document.getElementById('qruViewport');
    if (!ar || !host) return;

    const rect = host.getBoundingClientRect();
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

    const renderedBoxes = [];

    if (Array.isArray(items) && items.length > 0) {
      items.forEach(it => {
        if (!it.box || it.box.w <= 0) return;
        const isHi = it.uid === this._activeHighlightUid;
        const isDanger = it.analysis && it.analysis.security && it.analysis.security.level === 'danger';
        const stroke = isDanger ? '#ef4444' : (isHi ? '#fbbf24' : '#22c55e');
        const fill = isDanger ? 'rgba(239,68,68,0.22)' : (isHi ? 'rgba(251,191,36,0.26)' : 'rgba(34,197,94,0.18)');

        const pts = (Array.isArray(it.corners) && it.corners.length >= 4)
          ? it.corners.map(pt => this._projectPoint(pt.x, pt.y, cw, ch, srcW, srcH, opts))
          : [
              this._projectPoint(it.box.x, it.box.y, cw, ch, srcW, srcH, opts),
              this._projectPoint(it.box.x + it.box.w, it.box.y, cw, ch, srcW, srcH, opts),
              this._projectPoint(it.box.x + it.box.w, it.box.y + it.box.h, cw, ch, srcW, srcH, opts),
              this._projectPoint(it.box.x, it.box.y + it.box.h, cw, ch, srcW, srcH, opts)
            ];

        let minX = Infinity, minY = Infinity, maxX = -Infinity, maxY = -Infinity;
        pts.forEach(p => {
          if (p.x < minX) minX = p.x;
          if (p.y < minY) minY = p.y;
          if (p.x > maxX) maxX = p.x;
          if (p.y > maxY) maxY = p.y;
        });
        renderedBoxes.push({ item: it, x1: minX, y1: minY, x2: maxX, y2: maxY });

        ctx.save();
        ctx.beginPath();
        pts.forEach((p, idx) => {
          if (idx === 0) ctx.moveTo(p.x, p.y);
          else ctx.lineTo(p.x, p.y);
        });
        ctx.closePath();
        ctx.fillStyle = fill;
        ctx.fill();
        ctx.lineWidth = isHi ? 3.5 : 2.5;
        ctx.strokeStyle = stroke;
        ctx.shadowColor = stroke;
        ctx.shadowBlur = 10;
        ctx.stroke();
        ctx.restore();

        const catShort = opts.mode === 'cover' && it.analysis ? ` ${String(it.analysis.categoryLabel || '').slice(0, 10)}` : '';
        const lbl = `#${it.index}${catShort}`;
        ctx.save();
        ctx.font = '800 12.5px "Prompt", sans-serif';
        const tw = ctx.measureText(lbl).width + 14;
        const th = 22;
        const rx = Math.max(4, Math.min(cw - tw - 4, minX));
        const ry = Math.max(4, minY - th - 5);
        ctx.fillStyle = stroke;
        ctx.beginPath();
        ctx.roundRect ? ctx.roundRect(rx, ry, tw, th, 7) : ctx.rect(rx, ry, tw, th);
        ctx.fill();
        ctx.fillStyle = isHi ? '#0f172a' : '#ffffff';
        ctx.textBaseline = 'middle';
        ctx.textAlign = 'center';
        ctx.fillText(lbl, rx + tw / 2, ry + th / 2 + 0.5);
        ctx.restore();
      });
    }

    if (this._cropMode && this._cropDragging && this._cropStartPt && this._cropCurPt) {
      const rx = Math.min(this._cropStartPt.x, this._cropCurPt.x);
      const ry = Math.min(this._cropStartPt.y, this._cropCurPt.y);
      const rw = Math.abs(this._cropCurPt.x - this._cropStartPt.x);
      const rh = Math.abs(this._cropCurPt.y - this._cropStartPt.y);
      ctx.save();
      ctx.fillStyle = 'rgba(251, 191, 36, 0.20)';
      ctx.fillRect(rx, ry, rw, rh);
      ctx.strokeStyle = '#fbbf24';
      ctx.lineWidth = 2.5;
      ctx.setLineDash([6, 4]);
      ctx.strokeRect(rx, ry, rw, rh);
      ctx.restore();
    }

    this._lastRenderMap = { cw, ch, srcW, srcH, boxes: renderedBoxes };
  },

  _handleArCanvasClick(e, isLiveCam = false) {
    if (!this._lastRenderMap || !Array.isArray(this._lastRenderMap.boxes)) return false;
    const rect = e.currentTarget.getBoundingClientRect();
    const cx = e.clientX - rect.left;
    const cy = e.clientY - rect.top;

    for (const b of this._lastRenderMap.boxes) {
      if (cx >= b.x1 - 10 && cx <= b.x2 + 10 && cy >= b.y1 - 28 && cy <= b.y2 + 10) {
        const it = b.item;
        if (isLiveCam) {
          this._openLiveItemImmediately(it);
          return true;
        }
        this._activeHighlightUid = it.uid;
        if (this._staticImageCanvas) {
          this._drawArOverlay(this._detectedItems, this._staticImageCanvas.width, this._staticImageCanvas.height, { mode: 'contain' });
        }
        this._refreshResultsColumnDom();
        const card = document.querySelector(`#qruResultsCol [data-qru-card="${it.uid}"]`);
        if (card && typeof card.scrollIntoView === 'function') {
          card.scrollIntoView({ behavior: 'smooth', block: 'center' });
        }
        return true;
      }
    }
    return false;
  },

  /* ==================== 5.1 Interactive Precision Crop-to-Scan (Pointer Events — ไร้ Listener รั่ว) ==================== */

  _bindCropDrawEvents(arCanvas) {
    const getPt = (ev) => {
      const rect = arCanvas.getBoundingClientRect();
      return { x: ev.clientX - rect.left, y: ev.clientY - rect.top };
    };

    arCanvas.addEventListener('pointerdown', (ev) => {
      if (!this._cropMode) return;
      ev.preventDefault();
      try { arCanvas.setPointerCapture(ev.pointerId); } catch (e) {}
      this._cropDragging = true;
      this._cropStartPt = getPt(ev);
      this._cropCurPt = this._cropStartPt;
    });

    arCanvas.addEventListener('pointermove', (ev) => {
      if (!this._cropMode || !this._cropDragging) return;
      ev.preventDefault();
      this._cropCurPt = getPt(ev);
      if (this._staticImageCanvas) {
        this._drawArOverlay(this._detectedItems, this._staticImageCanvas.width, this._staticImageCanvas.height, { mode: 'contain' });
      }
    });

    const finishCrop = async (ev) => {
      if (!this._cropMode || !this._cropDragging) return;
      ev.preventDefault();
      try { arCanvas.releasePointerCapture(ev.pointerId); } catch (e) {}
      this._cropDragging = false;
      this._cropCurPt = getPt(ev);

      const x1 = Math.min(this._cropStartPt.x, this._cropCurPt.x);
      const y1 = Math.min(this._cropStartPt.y, this._cropCurPt.y);
      const x2 = Math.max(this._cropStartPt.x, this._cropCurPt.x);
      const y2 = Math.max(this._cropStartPt.y, this._cropCurPt.y);
      this._cropStartPt = null;
      this._cropCurPt = null;

      if ((x2 - x1) < 18 || (y2 - y1) < 18 || !this._staticImageCanvas || !NEXUS.QR_ENGINE) {
        this._paintStaticCanvasAndAr();
        return;
      }

      const rect = arCanvas.getBoundingClientRect();
      const map = this._computeContainRect(rect.width, rect.height, this._staticImageCanvas.width, this._staticImageCanvas.height);
      const srcRect = {
        x: Math.max(0, (x1 - map.ox) / map.sx),
        y: Math.max(0, (y1 - map.oy) / map.sy),
        w: (x2 - x1) / map.sx,
        h: (y2 - y1) / map.sy
      };

      NEXUS.UI.showLoading('กำลังขยาย 3× และถอดรหัสในกรอบที่ครอบ...');
      try {
        const found = await NEXUS.QR_ENGINE.scanRegion(this._staticImageCanvas, srcRect);
        this._cropMode = false;
        if (found.length > 0) {
          this._ingestDetectedItems(found, { replace: false });
          this._renderActiveTabBody();
          NEXUS.UI.toast(`เจาะสแกนสำเร็จ! พบ ${found.length} รายการ`, 'success');
        } else {
          this._renderActiveTabBody();
          NEXUS.UI.toast('ไม่พบ QR Code ในกรอบที่ครอบ ลองครอบให้เห็นกรอบสี่เหลี่ยมทั้ง 4 มุมของ QR ครับ', 'warning');
        }
      } finally {
        NEXUS.UI.hideLoading();
      }
    };

    arCanvas.addEventListener('pointerup', finishCrop);
    arCanvas.addEventListener('pointercancel', () => {
      this._cropDragging = false;
      this._cropStartPt = null;
      this._cropCurPt = null;
      this._paintStaticCanvasAndAr();
    });
  },

  /* ==================== 6. การ์ดผลลัพธ์ 3 ชั้นเต็มความกว้าง + แถบ Batch ลอยล่าง ==================== */

  _renderResultsColumnHtml() {
    const esc = NEXUS.UI.escapeHtml;
    const list = this._detectedItems;

    if (list.length === 0) {
      return `
        <div class="card" style="padding:20px 14px;text-align:center;background:var(--bg-subtle);">
          <div style="font-weight:700;font-size:0.9rem;margin-bottom:4px;">ไม่พบ QR Code ในภาพนี้</div>
          <p class="text-xs text-muted" style="margin:0;">
            กดปุ่ม <strong>"ครอบจุดสแกน"</strong> แล้วลากนิ้วครอบตัว QR ขนาดเล็ก หรือกด <strong>"สแกนกล้อง"</strong> ใหม่อีกครั้ง
          </p>
        </div>
      `;
    }

    const selItems = this._getSelectedDetectedItems();
    const selCount = selItems.length;
    const allSelected = selCount === list.length;

    return `
      <div class="qru-section-head">
        <strong>พบทั้งหมด ${list.length} รายการ (${this._sweepMode ? 'กวาดสะสม' : 'ซ้าย → ขวา'})</strong>
        <button type="button" id="qruBtnClearDetected" class="btn btn-ghost btn-sm" style="color:var(--danger);font-size:0.75rem;padding:4px 8px;">
          ล้างผลลัพธ์
        </button>
      </div>

      ${list.map(it => {
        const an = it.analysis || {};
        const sec = an.security || { level: 'info', badge: 'ปกติ', warnings: [] };
        const isChecked = this._selectedUids.has(it.uid);
        const isHi = it.uid === this._activeHighlightUid;
        const isDanger = sec.level === 'danger';
        const displayTitle = it.fetchedTitle || an.displayTitle || it.data;
        const prim = this._getPrimaryActionMeta(it);

        return `
          <article
            class="qru-stack-card ${isHi ? 'is-highlighted' : ''} ${isDanger ? 'is-danger' : ''}"
            data-qru-card="${esc(it.uid)}"
            style="--card-accent:${esc(an.color || '#1d4ed8')};"
          >
            <!-- ชั้นที่ 1: Checkbox + ป้าย #เลข + ชื่อเรื่อง + สถานะความปลอดภัย -->
            <div class="qru-card-head">
              <input type="checkbox" data-qru-chk="${esc(it.uid)}" ${isChecked ? 'checked' : ''} style="margin-top:4px;width:16px;height:16px;flex-shrink:0;" />
              <span class="qru-num-badge">#${it.index}</span>
              <div class="qru-card-title-wrap">
                <div class="qru-card-title">${esc(displayTitle)}</div>
                <div class="qru-card-meta">
                  <span>${esc(an.categoryLabel || 'QR Code')}</span>
                  <span>•</span>
                  <span class="qru-sec-pill lvl-${esc(sec.level)}">${esc(sec.badge)}</span>
                </div>
              </div>
            </div>

            <!-- ชั้นที่ 2: ภาพครอปป้ายชื่อเหนือ QR บนโปสเตอร์ (ขยายสูงขึ้นอ่านครบทุกบรรทัด) + URL/รายละเอียด -->
            ${it.labelThumbUrl ? `
              <div class="qru-label-crop-box" data-qru-zoom-label="${esc(it.uid)}" title="แตะเพื่อขยายดูภาพป้ายชื่อ">
                <img src="${it.labelThumbUrl}" alt="ป้ายชื่อเหนือ QR #${it.index}" />
              </div>
            ` : ''}

            ${an.kind === 'url'
              ? `<span class="qru-card-url" title="${esc(it.data)}">${esc(this._extractHost(it.data))}</span>`
              : `<div class="text-xs text-muted" style="word-break:break-word;">${esc(an.subtitle || it.data)}</div>`}

            ${(Array.isArray(sec.warnings) && sec.warnings.length > 0) ? `
              <div class="qru-alert-strip ${sec.level === 'warn' ? 'is-warn' : ''}">
                ${sec.warnings.map(w => `<div>• ${esc(w)}</div>`).join('')}
              </div>
            ` : ''}

            <!-- ชั้นที่ 3: แถบปุ่ม 3 จุดสะอาดตา -->
            <div class="qru-card-foot">
              <button
                type="button"
                class="btn ${isDanger ? 'btn-danger' : 'btn-primary'} btn-sm qru-act-primary"
                data-qru-primary="${esc(it.uid)}"
              >
                <i data-lucide="${esc(prim.icon)}"></i> ${esc(prim.label)}
              </button>

              <button type="button" class="btn btn-outline btn-sm qru-act-copy" data-qru-copy="${esc(it.uid)}">
                <i data-lucide="copy"></i> ก๊อป
              </button>

              <button type="button" class="btn btn-outline btn-sm qru-act-more" data-qru-more="${esc(it.uid)}" title="ตัวเลือกเพิ่มเติม">
                <i data-lucide="more-horizontal"></i>
              </button>
            </div>
          </article>
        `;
      }).join('')}

      <!-- แถบจัดการยกชุดลอยล่าง -->
      <div class="qru-sticky-batch">
        <button type="button" id="qruBatchToggleAll" class="qru-batch-sel-btn">
          <i data-lucide="${allSelected ? 'check-square' : 'square'}" style="width:15px;height:15px;"></i>
          <span>เลือก ${selCount}/${list.length}</span>
        </button>

        <div class="qru-batch-acts">
          <button type="button" id="qruBatchOpenBtn" class="qru-batch-btn gold" ${selCount === 0 ? 'disabled' : ''}>
            <i data-lucide="external-link"></i> เปิด (${selCount})
          </button>
          <button type="button" id="qruBatchLineBtn" class="qru-batch-btn" ${selCount === 0 ? 'disabled' : ''}>
            <i data-lucide="send"></i> ส่ง LINE
          </button>
          <button type="button" id="qruBatchMoreBtn" class="qru-batch-btn" ${selCount === 0 ? 'disabled' : ''} title="ยิงขึ้นคอม / เก็บ Vault / ทำแผ่น A4">
            <i data-lucide="more-horizontal"></i>
          </button>
        </div>
      </div>
    `;
  },

  _getPrimaryActionMeta(it) {
    const an = (it && it.analysis) || {};
    const sec = an.security || {};
    if (an.kind === 'url') {
      return sec.level === 'danger'
        ? { label: 'ตรวจสอบก่อนเปิด', icon: 'shield-alert' }
        : { label: 'เปิดเลย', icon: 'external-link' };
    }
    if (an.kind === 'wifi') return { label: 'ก๊อปรหัส Wi-Fi', icon: 'wifi' };
    if (an.kind === 'promptpay') return { label: 'ก๊อปพร้อมเพย์', icon: 'banknote' };
    if (an.kind === 'tel') return { label: 'โทรออก', icon: 'phone' };
    if (an.kind === 'mailto') return { label: 'ส่งอีเมล', icon: 'mail' };
    if (an.kind === 'geo') return { label: 'เปิดแผนที่', icon: 'map-pin' };
    if (an.kind === 'vevent') return { label: 'ลงปฏิทิน', icon: 'calendar-plus' };
    return { label: 'สร้าง QR/ดูเต็ม', icon: 'qr-code' };
  },

  _refreshResultsColumnDom() {
    const col = document.getElementById('qruResultsCol');
    if (!col) return;
    col.innerHTML = this._renderResultsColumnHtml();
    this._bindResultsColumnEvents(col);
    if (window.lucide) window.lucide.createIcons({ nodes: [col] });
  },

  _bindResultsColumnEvents(scope) {
    if (!scope) return;

    const btnClear = scope.querySelector('#qruBtnClearDetected');
    if (btnClear) {
      btnClear.addEventListener('click', () => {
        this._detectedItems = [];
        this._selectedUids.clear();
        this._seenBeepUids.clear();
        this._staticImageCanvas = null;
        this._frozen = false;
        this._cropMode = false;
        this._renderActiveTabBody();
      });
    }

    scope.querySelectorAll('[data-qru-chk]').forEach(chk => {
      chk.addEventListener('change', () => {
        const uid = chk.getAttribute('data-qru-chk');
        if (chk.checked) this._selectedUids.add(uid);
        else this._selectedUids.delete(uid);
        this._refreshResultsColumnDom();
      });
    });

    scope.querySelectorAll('[data-qru-zoom-label]').forEach(box => {
      box.addEventListener('click', () => {
        const it = this._findDetected(box.getAttribute('data-qru-zoom-label'));
        if (it && it.labelThumbUrl) {
          NEXUS.UI.openLightbox(it.labelThumbUrl, `ป้ายชื่อเหนือ QR #${it.index}`);
        }
      });
    });

    scope.querySelectorAll('[data-qru-primary]').forEach(btn => {
      btn.addEventListener('click', () => {
        const it = this._findDetected(btn.getAttribute('data-qru-primary'));
        if (it) this._handlePrimaryCardAction(it);
      });
    });

    scope.querySelectorAll('[data-qru-copy]').forEach(btn => {
      btn.addEventListener('click', () => {
        const it = this._findDetected(btn.getAttribute('data-qru-copy'));
        if (it) NEXUS.UI.copyText(it.data, 'คัดลอกข้อมูลแล้ว');
      });
    });

    scope.querySelectorAll('[data-qru-more]').forEach(btn => {
      btn.addEventListener('click', () => {
        const it = this._findDetected(btn.getAttribute('data-qru-more'));
        if (it) this._openResultCardMoreSheet(it);
      });
    });

    const btnToggleAll = scope.querySelector('#qruBatchToggleAll');
    if (btnToggleAll) {
      btnToggleAll.addEventListener('click', () => {
        if (this._selectedUids.size === this._detectedItems.length) {
          this._selectedUids.clear();
        } else {
          this._selectedUids = new Set(this._detectedItems.map(it => it.uid));
        }
        this._refreshResultsColumnDom();
      });
    }

    const btnBatchOpen = scope.querySelector('#qruBatchOpenBtn');
    if (btnBatchOpen) btnBatchOpen.addEventListener('click', () => this._batchOpenSelected());

    const btnBatchLine = scope.querySelector('#qruBatchLineBtn');
    if (btnBatchLine) btnBatchLine.addEventListener('click', () => this._batchCopyForLine(this._getSelectedDetectedItems()));

    const btnBatchMore = scope.querySelector('#qruBatchMoreBtn');
    if (btnBatchMore) btnBatchMore.addEventListener('click', () => this._openBatchMoreSheet(this._getSelectedDetectedItems()));
  },

  _findDetected(uid) {
    return this._detectedItems.find(x => x.uid === uid) || null;
  },

  _getSelectedDetectedItems() {
    return this._detectedItems.filter(it => this._selectedUids.has(it.uid));
  },

  _handlePrimaryCardAction(it) {
    const an = it.analysis || {};
    const sec = an.security || {};
    const p = an.parsed || {};

    if (an.kind === 'url') {
      if (sec.level === 'danger') {
        this._openDangerConfirmDrawer(it);
        return;
      }
      window.open(it.data, '_blank', 'noopener,noreferrer');
      return;
    }
    if (an.kind === 'wifi') {
      const txt = p.password || p.ssid || it.data;
      NEXUS.UI.copyText(txt, p.password ? `คัดลอกรหัสผ่าน Wi-Fi "${p.ssid || ''}" แล้ว` : 'คัดลอกชื่อ Wi-Fi แล้ว');
      return;
    }
    if (an.kind === 'promptpay') {
      NEXUS.UI.copyText(p.targetLabel || it.data, 'คัดลอกหมายเลขพร้อมเพย์แล้ว');
      return;
    }
    if (an.kind === 'tel' && p.phone) {
      window.location.href = `tel:${p.phone}`;
      return;
    }
    if (an.kind === 'mailto' && p.email) {
      window.location.href = `mailto:${p.email}`;
      return;
    }
    if (an.kind === 'geo' && p.mapsUrl) {
      window.open(p.mapsUrl, '_blank', 'noopener,noreferrer');
      return;
    }
    if (an.kind === 'vevent') {
      if (NEXUS.MOD_CALENDAR && typeof NEXUS.MOD_CALENDAR.openEventModal === 'function') {
        NEXUS.UI.closeModal();
        NEXUS.MOD_CALENDAR.openEventModal(null, {
          title: p.summary || '',
          date: p.dateYmd || NEXUS.MOD_CALENDAR.todayYmd(),
          startTime: p.startTime || '09:00',
          location: p.location || ''
        });
      } else {
        NEXUS.UI.copyText(it.data, 'คัดลอกข้อมูลนัดหมายแล้ว');
      }
      return;
    }

    this._currentText = it.data;
    this._currentCaption = it.fetchedTitle || an.displayTitle || '';
    this._switchTab('bridge');
  },

  _openDangerConfirmDrawer(it) {
    const warns = (it.analysis && it.analysis.security && it.analysis.security.warnings) || [];
    this._openActionSheet({
      title: '⚠️ แจ้งเตือนความปลอดภัย (Quishing Shield)',
      subtitle: `${warns.join(' • ') || 'ลิงก์นี้มีความเสี่ยง'} (${it.data})`,
      items: [
        {
          icon: 'copy',
          label: 'คัดลอกลิงก์ไว้ตรวจสอบ (แนะนำ)',
          onClick: () => NEXUS.UI.copyText(it.data, 'คัดลอกลิงก์แล้ว')
        },
        {
          icon: 'external-link',
          label: 'ยืนยันเปิดลิงก์เสี่ยงในแท็บใหม่',
          danger: true,
          onClick: () => window.open(it.data, '_blank', 'noopener,noreferrer')
        }
      ]
    });
  },

  _openResultCardMoreSheet(it) {
    const an = it.analysis || {};
    const title = it.fetchedTitle || an.displayTitle || it.data;
    const isImp = Boolean(NEXUS.AUTH && NEXUS.AUTH.isImpersonating());
    const canVault = Boolean(NEXUS.RBAC && NEXUS.RBAC.canAccessApp('vault') && !isImp);

    const actions = [
      {
        icon: 'qr-code',
        label: 'ดูพรีวิวเว็บ / สร้างภาพ QR (.PNG)',
        onClick: () => {
          this._currentText = it.data;
          this._currentCaption = title;
          this._bridgePreviewOpen = an.kind === 'url';
          this._switchTab('bridge');
        }
      },
      {
        icon: 'monitor-up',
        label: 'ยิงขึ้นจอคอม (Beam to PC)',
        disabled: isImp,
        onClick: () => this._beamItemsToPc([it])
      }
    ];

    if (it.labelThumbUrl) {
      actions.push({
        icon: 'zoom-in',
        label: 'ขยายดูภาพป้ายชื่อจากโปสเตอร์',
        onClick: () => NEXUS.UI.openLightbox(it.labelThumbUrl, `ป้ายชื่อเหนือ QR #${it.index}`)
      });
    }

    if (canVault) {
      actions.push({
        icon: 'folder-plus',
        label: 'เก็บเข้าคลังเอกสาร (Smart Vault)',
        onClick: () => this._saveItemsToSmartVault([it])
      });
    }

    actions.push({
      icon: 'layout-grid',
      label: 'ส่งเข้าแผ่นรวมหลาย QR (A4)',
      onClick: () => this._sendItemsToA4Sheet([it])
    });

    this._openActionSheet({
      title: `#${it.index} ${title}`,
      subtitle: it.data,
      items: actions
    });
  },

  _openBatchMoreSheet(items) {
    if (!items || items.length === 0) return;
    const isImp = Boolean(NEXUS.AUTH && NEXUS.AUTH.isImpersonating());
    const canVault = Boolean(NEXUS.RBAC && NEXUS.RBAC.canAccessApp('vault') && !isImp);

    const actions = [
      {
        icon: 'monitor-up',
        label: `ยิงขึ้นจอคอมทั้งหมด (${items.length} รายการ)`,
        disabled: isImp,
        onClick: () => this._beamItemsToPc(items)
      },
      {
        icon: 'layout-grid',
        label: `ส่งไปสร้างแผ่นรวม A4 (${items.length} รายการ)`,
        onClick: () => this._sendItemsToA4Sheet(items)
      }
    ];

    if (canVault) {
      actions.push({
        icon: 'folder-plus',
        label: `เก็บยกชุดเข้า Smart Vault (${items.length} รายการ)`,
        onClick: () => this._saveItemsToSmartVault(items)
      });
    }

    actions.push({
      icon: 'copy',
      label: 'คัดลอกเฉพาะลิงก์ทั้งหมด (บรรทัดละอัน)',
      onClick: () => NEXUS.UI.copyText(items.map(x => x.data).join('\n'), `คัดลอกครบ ${items.length} รายการแล้ว`)
    });

    this._openActionSheet({
      title: `จัดการยกชุด (${items.length} รายการ)`,
      subtitle: 'เลือกปลายทางที่ต้องการดำเนินการพร้อมกัน',
      items: actions
    });
  },

  _batchOpenSelected() {
    const items = this._getSelectedDetectedItems();
    const urls = items.filter(it => it.analysis && it.analysis.kind === 'url');
    if (urls.length === 0) {
      NEXUS.UI.toast('รายการที่เลือกไม่มีลิงก์เว็บไซต์ให้เปิด', 'warning');
      return;
    }

    const safeUrls = urls.filter(it => !it.analysis.security || it.analysis.security.level !== 'danger');
    const skippedDanger = urls.length - safeUrls.length;

    let opened = 0;
    safeUrls.forEach(it => {
      const w = window.open(it.data, '_blank', 'noopener,noreferrer');
      if (w) opened++;
    });

    if (opened < safeUrls.length) {
      NEXUS.UI.toast(`เปิดแล้ว ${opened}/${safeUrls.length} แท็บ (หากเบราว์เซอร์บล็อก Pop-up ให้กดอนุญาตหรือแตะเปิดทีละการ์ด)`, 'warning');
    } else if (skippedDanger > 0) {
      NEXUS.UI.toast(`เปิด ${opened} ลิงก์ปลอดภัยแล้ว (ข้าม ${skippedDanger} ลิงก์เสี่ยง)`, 'warning');
    } else {
      NEXUS.UI.toast(`เปิดครบทั้ง ${opened} ลิงก์แล้ว`, 'success');
    }
  },

  _batchCopyForLine(items) {
    if (!items || items.length === 0) return;
    const lines = [`📌 สรุปรายการจาก QR Code (${items.length} รายการ):`, ''];
    items.forEach((it, idx) => {
      const an = it.analysis || {};
      const title = it.fetchedTitle || an.displayTitle || `รายการที่ ${idx + 1}`;
      lines.push(`${idx + 1}. ${title}`);
      lines.push(`   ${it.data}`);
    });
    NEXUS.UI.copyText(lines.join('\n'), `คัดลอกสรุป ${items.length} รายการพร้อมส่ง LINE แล้ว`);
  },

  async _beamItemsToPc(items) {
    if (!items || items.length === 0) return;
    if (NEXUS.AUTH && NEXUS.AUTH.isImpersonating()) {
      return NEXUS.UI.toast('อยู่ในโหมดจำลองมุมมอง ไม่สามารถส่งขึ้นคลิปบอร์ดจริงได้', 'error');
    }

    const payloadText = items.length === 1
      ? items[0].data
      : items.map((it, idx) => `${idx + 1}. ${it.fetchedTitle || (it.analysis && it.analysis.displayTitle) || 'QR'}\n${it.data}`).join('\n\n');

    if (!NEXUS.STATE.settings) NEXUS.STATE.settings = {};
    NEXUS.STATE.settings.scratchpad = payloadText;
    try {
      const u = NEXUS.AUTH && NEXUS.AUTH.getActiveUser ? NEXUS.AUTH.getActiveUser() : null;
      localStorage.setItem(`nexus_scratchpad_${u && u.userId ? u.userId : 'default'}`, payloadText);
    } catch (e) {}

    try {
      NEXUS.UI.showLoading('กำลังยิงข้อมูลขึ้นคลิปบอร์ดข้ามเครื่อง (Beam to PC)...');
      await NEXUS.API.call('personal_settings_save', { key: 'scratchpad', value: payloadText });
      if (NEXUS.APP && NEXUS.APP.saveLocalCache) NEXUS.APP.saveLocalCache();
      NEXUS.UI.toast(`ยิงขึ้นจอคอมแล้ว (${items.length} รายการ) — เปิดวางจากคลิปบอร์ดบนคอมได้ทันที`, 'success');
    } catch (err) {
      NEXUS.UI.toast(err.message || 'ส่งขึ้นคลิปบอร์ดไม่สำเร็จ', 'error');
    } finally {
      NEXUS.UI.hideLoading();
    }
  },

  async _saveItemsToSmartVault(items) {
    if (!items || items.length === 0) return;
    if (NEXUS.AUTH && NEXUS.AUTH.isImpersonating()) {
      return NEXUS.UI.toast('ไม่สามารถบันทึกลงคลังเอกสารในโหมดจำลองมุมมองได้', 'error');
    }

    let okCount = 0;
    try {
      NEXUS.UI.showLoading(`กำลังบันทึก ${items.length} รายการเข้า Smart Vault...`);
      for (const it of items) {
        const an = it.analysis || {};
        const isUrl = an.kind === 'url';
        const title = it.fetchedTitle || an.displayTitle || (isUrl ? this._extractHost(it.data) : it.data.slice(0, 60));
        const res = await NEXUS.API.call('vault_create', {
          title,
          category: isUrl ? 'ลิงก์และแหล่งข้อมูล' : 'ทั่วไป',
          summary: isUrl ? `สแกนจาก NEXUS QR Studio (${an.categoryLabel || 'ลิงก์'})` : it.data,
          scope: 'all',
          tags: ['QRStudio'],
          pinned: false,
          type: isUrl ? 'link' : 'note',
          url: isUrl ? it.data : ''
        });
        if (res && res.item) {
          if (!Array.isArray(NEXUS.STATE.vaultItems)) NEXUS.STATE.vaultItems = [];
          NEXUS.STATE.vaultItems.unshift(res.item);
          okCount++;
        }
      }
      if (okCount > 0 && NEXUS.APP && NEXUS.APP.saveLocalCache) NEXUS.APP.saveLocalCache();
      NEXUS.UI.toast(`เก็บเข้าคลังเอกสาร (Smart Vault) สำเร็จ ${okCount}/${items.length} รายการ`, 'success');
    } catch (err) {
      NEXUS.UI.toast(err.message || 'บันทึกเข้า Smart Vault ไม่สำเร็จ', 'error');
    } finally {
      NEXUS.UI.hideLoading();
    }
  },

  _sendItemsToA4Sheet(items) {
    if (!items || items.length === 0) return;
    const mapped = items.slice(0, 9).map((it, idx) => ({
      label: it.fetchedTitle || (it.analysis && it.analysis.displayTitle) || `รายการที่ ${idx + 1}`,
      url: it.data
    }));
    this._sheetItems = mapped;
    this._switchTab('sheet');
    NEXUS.UI.toast(`ดึง ${mapped.length} รายการเข้าแผ่นรวม A4 แล้ว`, 'success');
  },

  /* ==================== 7. แท็บที่ 2: สร้าง QR & พรีวิวเว็บสด (Bridge) ==================== */

  _renderBridgeTab(stage) {
    const esc = NEXUS.UI.escapeHtml;
    const portals = Array.isArray(NEXUS.STATE && NEXUS.STATE.portalItems) ? NEXUS.STATE.portalItems : [];
    const val = this._currentText || '';
    const isUrl = /^https?:\/\//i.test(val);
    const isDesktop = typeof window !== 'undefined' && window.innerWidth >= 900;
    const showPreview = isDesktop || this._bridgePreviewOpen;
    const isImp = Boolean(NEXUS.AUTH && NEXUS.AUTH.isImpersonating());

    stage.innerHTML = `
      <div class="qru-create-grid">
        <!-- คอลัมน์ซ้าย: กรอกลิงก์ + สร้างภาพ QR -->
        <div style="display:flex;flex-direction:column;gap:11px;">
          <div class="form-group" style="margin-bottom:0;">
            <div style="display:flex;align-items:center;justify-content:space-between;gap:8px;flex-wrap:wrap;margin-bottom:4px;">
              <label for="qrbUrlInput" style="margin:0;">ลิงก์เว็บไซต์หรือข้อความ</label>
              ${portals.length > 0 ? `
                <select id="qrbPortalPick" class="form-control" style="width:auto;max-width:190px;min-height:30px;padding:3px 8px;font-size:0.75rem;">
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
                value="${esc(val)}"
                placeholder="วางลิงก์ https://... หรือข้อความที่ต้องการสร้าง QR"
                autocomplete="off"
              />
              <button type="button" id="qrbBtnClear" class="btn-icon-sm" title="ล้างข้อความ">
                <i data-lucide="eraser"></i>
              </button>
            </div>
          </div>

          <div class="form-group" style="margin-bottom:0;">
            <label for="qrbCaptionInput">ชื่อหัวข้อใต้ภาพ QR (เว้นว่างได้)</label>
            <input
              type="text"
              id="qrbCaptionInput"
              class="form-control"
              value="${esc(this._currentCaption)}"
              placeholder="เช่น แจ้งความประสงค์สมัครรับทุน / กลุ่มไลน์ผู้ปกครอง"
            />
          </div>

          <div id="qrbSecurityBadgeHost"></div>

          <div class="qru-qr-stage-box">
            <div id="qrbQrCanvasBox" class="qru-qr-white-frame"></div>

            <div style="display:flex;gap:7px;flex-wrap:wrap;justify-content:center;width:100%;">
              <button type="button" id="qrbBtnDownloadQr" class="btn btn-primary btn-sm" ${!val ? 'disabled' : ''}>
                <i data-lucide="download"></i> โหลดภาพ QR (.PNG)
              </button>
              <button type="button" id="qrbBtnCopy" class="btn btn-outline btn-sm" ${!val ? 'disabled' : ''}>
                <i data-lucide="copy"></i> คัดลอก
              </button>
              <button type="button" id="qrbBtnSavePortal" class="btn btn-gold btn-sm" ${(!isUrl || isImp) ? 'disabled' : ''}>
                <i data-lucide="bookmark-plus"></i> บันทึกเข้า Portal
              </button>
            </div>
          </div>
        </div>

        <!-- คอลัมน์ขวา: พรีวิวหน้าเว็บสด (พับเก็บได้บนมือถือ) -->
        <div style="display:flex;flex-direction:column;gap:9px;">
          ${!isDesktop ? `
            <button type="button" id="qrbBtnTogglePreview" class="qru-collapsible-head">
              <span style="display:inline-flex;align-items:center;gap:7px;">
                <i data-lucide="globe" style="width:16px;height:16px;color:var(--navy-800);"></i>
                <span>ดูพรีวิวหน้าเว็บไซต์จริง</span>
              </span>
              <i data-lucide="${showPreview ? 'chevron-up' : 'chevron-down'}" style="width:16px;height:16px;"></i>
            </button>
          ` : ''}

          <div id="qrbPreviewPanel" class="${showPreview ? '' : 'hidden'}" style="display:flex;flex-direction:column;gap:8px;">
            <div style="display:flex;align-items:center;justify-content:space-between;gap:8px;flex-wrap:wrap;padding:8px 11px;border-radius:11px;background:var(--bg-subtle);border:1px solid var(--border-color);">
              <span id="qrbPreviewHost" class="text-xs" style="font-weight:700;white-space:nowrap;overflow:hidden;text-overflow:ellipsis;max-width:200px;">
                ${isUrl ? esc(this._extractHost(val)) : 'พรีวิวหน้าเว็บไซต์'}
              </span>

              <div style="display:inline-flex;align-items:center;gap:5px;">
                <div class="tabs-bar">
                  <button type="button" class="tab-btn ${this._previewDevice === 'desktop' ? 'active' : ''}" data-qrb-device="desktop" title="ขนาดจอคอม">
                    <i data-lucide="monitor"></i>
                  </button>
                  <button type="button" class="tab-btn ${this._previewDevice === 'mobile' ? 'active' : ''}" data-qrb-device="mobile" title="ขนาดจอมือถือ">
                    <i data-lucide="smartphone"></i>
                  </button>
                </div>
                <button type="button" id="qrbBtnReloadFrame" class="btn-icon-sm" title="โหลดใหม่" ${!isUrl ? 'disabled' : ''}>
                  <i data-lucide="refresh-cw"></i>
                </button>
                <a id="qrbBtnOpenTab" href="${isUrl ? esc(val) : '#'}" target="_blank" rel="noopener noreferrer" class="btn btn-primary btn-sm ${isUrl ? '' : 'hidden'}" style="font-size:0.75rem;">
                  <i data-lucide="external-link"></i> เปิดแท็บใหม่
                </a>
              </div>
            </div>

            <div id="qrbPreviewStage" class="qrb-preview-stage" style="min-height:360px;"></div>
          </div>
        </div>
      </div>
    `;

    this._bindBridgeEvents(stage);
    this._applyBridgeValue(val, { updateInput: false });
  },

  _bindBridgeEvents(stage) {
    const inputEl = stage.querySelector('#qrbUrlInput');
    const capEl = stage.querySelector('#qrbCaptionInput');
    const portalPick = stage.querySelector('#qrbPortalPick');

    if (inputEl) {
      inputEl.addEventListener('input', () => {
        clearTimeout(this._debounceTimer);
        this._debounceTimer = setTimeout(() => {
          this._applyBridgeValue(inputEl.value.trim(), { updateInput: false });
        }, 260);
      });
      inputEl.addEventListener('keydown', (e) => {
        if (e.key === 'Enter') {
          e.preventDefault();
          clearTimeout(this._debounceTimer);
          this._applyBridgeValue(inputEl.value.trim(), { forceNormalize: true, updateInput: true });
        }
      });
    }

    if (capEl) {
      capEl.addEventListener('input', () => {
        this._currentCaption = capEl.value;
      });
    }

    if (portalPick) {
      portalPick.addEventListener('change', () => {
        const url = portalPick.value;
        if (!url) return;
        const opt = portalPick.options[portalPick.selectedIndex];
        this._currentCaption = opt ? opt.text : '';
        if (capEl) capEl.value = this._currentCaption;
        this._applyBridgeValue(url, { updateInput: true });
        portalPick.value = '';
      });
    }

    const bind = (sel, fn) => {
      const el = stage.querySelector(sel);
      if (el) el.addEventListener('click', fn);
    };

    bind('#qrbBtnClear', () => {
      this._currentText = '';
      this._currentCaption = '';
      if (inputEl) { inputEl.value = ''; inputEl.focus(); }
      if (capEl) capEl.value = '';
      this._applyBridgeValue('', { updateInput: false });
    });

    bind('#qrbBtnCopy', () => {
      if (this._currentText) NEXUS.UI.copyText(this._currentText, 'คัดลอกลิงก์/ข้อความแล้ว');
    });

    bind('#qrbBtnDownloadQr', () => this._downloadSingleQrPng());
    bind('#qrbBtnSavePortal', () => this._sendToWebPortal());

    bind('#qrbBtnReloadFrame', () => {
      const ifr = document.getElementById('qrbLiveIframe');
      if (ifr) ifr.src = ifr.src;
    });

    bind('#qrbBtnTogglePreview', () => {
      this._bridgePreviewOpen = !this._bridgePreviewOpen;
      this._renderActiveTabBody();
    });

    stage.querySelectorAll('[data-qrb-device]').forEach(btn => {
      btn.addEventListener('click', () => {
        this._previewDevice = btn.getAttribute('data-qrb-device') || 'desktop';
        stage.querySelectorAll('[data-qrb-device]').forEach(b => {
          b.classList.toggle('active', b.getAttribute('data-qrb-device') === this._previewDevice);
        });
        const outer = document.getElementById('qrbFrameOuter');
        if (outer) outer.classList.toggle('is-mobile', this._previewDevice === 'mobile');
      });
    });
  },

  _applyBridgeValue(rawVal, opts = {}) {
    let val = String(rawVal || '').trim();
    if (opts.forceNormalize && val && !/^https?:\/\//i.test(val) && /^[a-z0-9.-]+\.[a-z]{2,}/i.test(val)) {
      val = 'https://' + val;
    }

    this._currentText = val;
    const inp = document.getElementById('qrbUrlInput');
    if (opts.updateInput && inp) inp.value = val;

    const isUrl = /^https?:\/\//i.test(val);
    const isImp = Boolean(NEXUS.AUTH && NEXUS.AUTH.isImpersonating());

    const btnCopy = document.getElementById('qrbBtnCopy');
    const btnDl = document.getElementById('qrbBtnDownloadQr');
    const btnSave = document.getElementById('qrbBtnSavePortal');
    const btnReload = document.getElementById('qrbBtnReloadFrame');
    const btnOpenTab = document.getElementById('qrbBtnOpenTab');
    const hostEl = document.getElementById('qrbPreviewHost');

    if (btnCopy) btnCopy.disabled = !val;
    if (btnDl) btnDl.disabled = !val;
    if (btnSave) btnSave.disabled = !isUrl || isImp;
    if (btnReload) btnReload.disabled = !isUrl;
    if (btnOpenTab) {
      btnOpenTab.classList.toggle('hidden', !isUrl);
      if (isUrl) btnOpenTab.href = val;
    }
    if (hostEl) {
      hostEl.textContent = isUrl ? this._extractHost(val) : (val ? 'ข้อมูลข้อความ' : 'พรีวิวหน้าเว็บไซต์');
    }

    // แสดงป้ายตรวจความปลอดภัย Quishing Shield
    const secHost = document.getElementById('qrbSecurityBadgeHost');
    if (secHost) {
      if (!val || !NEXUS.QR_ENGINE) {
        secHost.innerHTML = '';
      } else {
        const esc = NEXUS.UI.escapeHtml;
        const an = NEXUS.QR_ENGINE.analyzePayload(val, 'qr_code');
        const sec = an.security || { level: 'info', badge: 'ปกติ', warnings: [] };
        secHost.innerHTML = `
          <div style="display:flex;align-items:center;gap:6px;flex-wrap:wrap;font-size:0.75rem;">
            <span class="qru-sec-pill lvl-${esc(sec.level)}">${esc(sec.badge)}</span>
            <span class="text-muted">${esc(an.categoryLabel || '')}</span>
          </div>
          ${(sec.warnings && sec.warnings.length > 0) ? `
            <div class="qru-alert-strip ${sec.level === 'warn' ? 'is-warn' : ''}" style="margin-top:6px;">
              ${sec.warnings.map(w => `<div>• ${esc(w)}</div>`).join('')}
            </div>
          ` : ''}
        `;
      }
    }

    this._renderBridgeQrBox();
    this._renderBridgePreviewStage();
  },

  _renderBridgeQrBox() {
    const box = document.getElementById('qrbQrCanvasBox');
    if (!box) return;
    const text = this._currentText;

    if (!text) {
      box.innerHTML = `<div class="text-xs text-muted" style="text-align:center;padding:12px;">วางลิงก์หรือพิมพ์ข้อความด้านบน<br/>เพื่อสร้าง QR Code ทันที</div>`;
      return;
    }

    if (typeof window.QRCode !== 'function') {
      box.innerHTML = `<div class="text-xs text-muted">ไม่พบไลบรารี QRCode</div>`;
      return;
    }

    box.innerHTML = '';
    try {
      new window.QRCode(box, {
        text,
        width: 184,
        height: 184,
        colorDark: '#0f2544',
        colorLight: '#ffffff',
        correctLevel: window.QRCode.CorrectLevel ? window.QRCode.CorrectLevel.M : 0
      });
    } catch (err) {
      box.innerHTML = `<div class="text-xs text-muted">ข้อความยาวเกินกว่าจะสร้างเป็น QR Code</div>`;
    }
  },

  _renderBridgePreviewStage() {
    const stage = document.getElementById('qrbPreviewStage');
    if (!stage) return;
    const esc = NEXUS.UI.escapeHtml;
    const val = this._currentText;
    const isUrl = /^https?:\/\//i.test(val);

    if (!val) {
      stage.innerHTML = `
        <div class="qrb-preview-empty">
          <i data-lucide="globe" style="width:36px;height:36px;color:var(--text-muted);opacity:0.55;"></i>
          <div style="font-weight:700;margin-top:6px;">พร้อมพรีวิวหน้าเว็บไซต์</div>
          <p class="text-xs text-muted" style="margin-top:3px;">วางลิงก์ด้านซ้ายเพื่อดูหน้าเว็บจริงคู่กับภาพ QR Code</p>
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
        หากเว็บปลายทางป้องกันการแสดงในกรอบ ให้กดปุ่ม <strong>"เปิดแท็บใหม่"</strong> ด้านบน
      </div>
    `;
  },

  _downloadSingleQrPng() {
    const box = document.getElementById('qrbQrCanvasBox');
    if (!box) return;
    const srcCanvas = box.querySelector('canvas');
    const srcImg = box.querySelector('img');
    const source = (srcCanvas && srcCanvas.width > 0)
      ? srcCanvas
      : ((srcImg && srcImg.complete && srcImg.naturalWidth > 0) ? srcImg : null);
    if (!source) return NEXUS.UI.toast('ยังไม่มีภาพ QR Code ให้ดาวน์โหลด', 'warning');

    try {
      const qrSize = 620;
      const padX = 70;
      const padTop = 74;
      const caption = String(this._currentCaption || '').trim();
      const sub = /^https?:\/\//i.test(this._currentText) ? this._extractHost(this._currentText) : '';

      const out = document.createElement('canvas');
      const ctx = out.getContext('2d');
      const totalW = qrSize + padX * 2;
      const lines = [];

      if (caption) {
        ctx.font = '700 30px "Prompt", "Sarabun", sans-serif';
        this._wrapCanvasText(ctx, caption, qrSize).slice(0, 2).forEach(l => lines.push({ text: l, bold: true }));
      }
      if (sub) {
        ctx.font = '500 21px "Sarabun", sans-serif';
        this._wrapCanvasText(ctx, sub, qrSize).slice(0, 1).forEach(l => lines.push({ text: l, bold: false }));
      }

      const capH = lines.length > 0 ? (28 + lines.length * 38 + 30) : 64;
      const totalH = padTop + qrSize + capH;

      out.width = totalW;
      out.height = totalH;

      ctx.fillStyle = '#ffffff';
      ctx.fillRect(0, 0, totalW, totalH);
      ctx.fillStyle = '#0f2544';
      ctx.fillRect(0, 0, totalW, 14);
      ctx.fillStyle = '#d97706';
      ctx.fillRect(0, 14, totalW, 5);

      ctx.imageSmoothingEnabled = false;
      ctx.drawImage(source, padX, padTop, qrSize, qrSize);
      ctx.imageSmoothingEnabled = true;

      if (lines.length > 0) {
        ctx.textAlign = 'center';
        ctx.textBaseline = 'top';
        let y = padTop + qrSize + 24;
        lines.forEach(l => {
          ctx.font = l.bold ? '700 30px "Prompt", "Sarabun", sans-serif' : '500 21px "Sarabun", sans-serif';
          ctx.fillStyle = l.bold ? '#0f2544' : '#475569';
          ctx.fillText(l.text, totalW / 2, y);
          y += 38;
        });
      }

      const safeName = String(caption || this._extractHost(this._currentText) || 'nexus_qr')
        .replace(/[^\wก-๙-]+/g, '_')
        .replace(/^_+|_+$/g, '')
        .slice(0, 44) || 'nexus_qr';

      const a = document.createElement('a');
      a.href = out.toDataURL('image/png');
      a.download = `QR_${safeName}.png`;
      document.body.appendChild(a);
      a.click();
      document.body.removeChild(a);
      NEXUS.UI.toast('ดาวน์โหลดภาพ QR Code (.PNG) ความคมชัดสูงเรียบร้อย', 'success');
    } catch (err) {
      NEXUS.UI.toast('สร้างภาพ PNG ไม่สำเร็จ: ' + (err.message || err), 'error');
    }
  },

  _sendToWebPortal() {
    const url = this._currentText;
    if (!/^https?:\/\//i.test(url)) return;
    if (!NEXUS.MOD_PORTAL || typeof NEXUS.MOD_PORTAL.openFormModal !== 'function') {
      NEXUS.UI.toast('ยังไม่พบโมดูลศูนย์รวมระบบ (js/11_mod_portal.js)', 'error');
      return;
    }

    const hostTitle = this._currentCaption || this._extractHost(url).split('/')[0];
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

  /* ==================== 8. แท็บที่ 3: แผ่นรวมหลาย QR ลง A4 (Multi-QR Sheet) ==================== */

  _renderSheetTab(stage) {
    const esc = NEXUS.UI.escapeHtml;
    const validCount = this._sheetItems.filter(x => String(x.url || '').trim()).length;

    stage.innerHTML = `
      <div style="display:flex;flex-direction:column;gap:12px;">
        <!-- ส่วนที่ 1: หัวกระดาษ (พับ/ขยายได้) -->
        <div style="display:flex;flex-direction:column;gap:8px;">
          <button type="button" id="qruBtnToggleSheetHead" class="qru-collapsible-head">
            <span>📄 หัวกระดาษ: <strong>${esc(this._sheetTitle)}</strong> (${this._sheetTheme === 'bw' ? 'ขาว-ดำ' : 'Navy & Gold'})</span>
            <i data-lucide="${this._sheetHeadOpen ? 'chevron-up' : 'chevron-down'}" style="width:16px;height:16px;"></i>
          </button>

          <div id="qruSheetHeadFields" class="card ${this._sheetHeadOpen ? '' : 'hidden'}" style="padding:12px;display:flex;flex-direction:column;gap:9px;">
            <div class="form-row">
              <div class="form-group" style="margin-bottom:0;">
                <label for="qruSheetTitleInp">หัวเรื่องโปสเตอร์ A4</label>
                <input type="text" id="qruSheetTitleInp" value="${esc(this._sheetTitle)}" />
              </div>
              <div class="form-group" style="margin-bottom:0;">
                <label for="qruSheetThemeSel">โทนสีการพิมพ์</label>
                <select id="qruSheetThemeSel">
                  <option value="executive"${this._sheetTheme === 'executive' ? ' selected' : ''}>ทางการ (Navy &amp; Gold)</option>
                  <option value="bw"${this._sheetTheme === 'bw' ? ' selected' : ''}>ขาว-ดำประหยัดหมึก</option>
                </select>
              </div>
            </div>
            <div class="form-group" style="margin-bottom:0;">
              <label for="qruSheetSubInp">คำอธิบายรอง</label>
              <input type="text" id="qruSheetSubInp" value="${esc(this._sheetSub)}" />
            </div>
          </div>
        </div>

        <!-- ส่วนที่ 2: รายการช่อง QR (1–9 ช่อง) -->
        <div style="display:flex;align-items:center;justify-content:space-between;gap:8px;flex-wrap:wrap;">
          <strong class="text-sm">รายการ QR บนแผ่น A4 (${this._sheetItems.length}/9 ช่อง)</strong>
          <div style="display:flex;gap:6px;flex-wrap:wrap;">
            ${this._detectedItems.length > 0 ? `
              <button type="button" id="qruBtnImportScanned" class="btn btn-gold btn-sm" style="font-size:0.75rem;">
                <i data-lucide="download"></i> ดึงจากที่สแกน (${this._detectedItems.length})
              </button>
            ` : ''}
            <button type="button" id="qruBtnAddSheetRow" class="btn btn-outline btn-sm" style="font-size:0.75rem;" ${this._sheetItems.length >= 9 ? 'disabled' : ''}>
              <i data-lucide="plus"></i> เพิ่มช่อง
            </button>
          </div>
        </div>

        <div id="qruSheetRowsHost" style="display:flex;flex-direction:column;gap:7px;">
          ${this._sheetItems.map((row, idx) => `
            <div class="qru-sheet-row">
              <span class="badge badge-navy">#${idx + 1}</span>
              <input
                type="text"
                class="form-control"
                data-sheet-lbl="${idx}"
                value="${esc(row.label)}"
                placeholder="ป้ายชื่อ (เช่น สมัครรับทุน)"
                style="flex:1;min-width:120px;min-height:36px;font-size:0.82rem;"
              />
              <input
                type="text"
                class="form-control"
                data-sheet-url="${idx}"
                value="${esc(row.url)}"
                placeholder="ลิงก์ https://... หรือข้อความ"
                style="flex:1.5;min-width:160px;min-height:36px;font-size:0.82rem;"
              />
              <button
                type="button"
                class="btn-icon-sm"
                data-sheet-rm="${idx}"
                ${this._sheetItems.length <= 1 ? 'disabled' : ''}
                style="color:var(--danger);"
                title="ลบช่องนี้"
              >
                <i data-lucide="x"></i>
              </button>
            </div>
          `).join('')}
        </div>

        <!-- ส่วนที่ 3: พรีวิวจิ๋ว + ปุ่มพิมพ์ A4 -->
        <div id="qruSheetPreviewGrid" class="qru-sheet-preview-grid"></div>

        <div style="position:sticky;bottom:6px;display:flex;justify-content:flex-end;">
          <button type="button" id="qruBtnPrintA4Sheet" class="btn btn-primary" style="width:100%;justify-content:center;min-height:44px;" ${validCount === 0 ? 'disabled' : ''}>
            <i data-lucide="printer"></i> พิมพ์แผ่นรวม QR ลง A4 / บันทึก PDF (${validCount} โค้ด)
          </button>
        </div>
      </div>
    `;

    this._bindSheetEvents(stage);
    this._renderSheetPreviewGrid();
  },

  _bindSheetEvents(stage) {
    const btnToggleHead = stage.querySelector('#qruBtnToggleSheetHead');
    if (btnToggleHead) {
      btnToggleHead.addEventListener('click', () => {
        this._sheetHeadOpen = !this._sheetHeadOpen;
        this._renderActiveTabBody();
      });
    }

    const titleInp = stage.querySelector('#qruSheetTitleInp');
    const subInp = stage.querySelector('#qruSheetSubInp');
    const themeSel = stage.querySelector('#qruSheetThemeSel');

    if (titleInp) titleInp.addEventListener('input', () => { this._sheetTitle = titleInp.value; });
    if (subInp) subInp.addEventListener('input', () => { this._sheetSub = subInp.value; });
    if (themeSel) themeSel.addEventListener('change', () => { this._sheetTheme = themeSel.value; });

    const btnImport = stage.querySelector('#qruBtnImportScanned');
    if (btnImport) {
      btnImport.addEventListener('click', () => this._sendItemsToA4Sheet(this._detectedItems));
    }

    const btnAdd = stage.querySelector('#qruBtnAddSheetRow');
    if (btnAdd) {
      btnAdd.addEventListener('click', () => {
        if (this._sheetItems.length >= 9) return;
        this._sheetItems.push({ label: `รายการที่ ${this._sheetItems.length + 1}`, url: '' });
        this._renderActiveTabBody();
      });
    }

    stage.querySelectorAll('[data-sheet-lbl]').forEach(inp => {
      inp.addEventListener('input', () => {
        const i = Number(inp.getAttribute('data-sheet-lbl'));
        if (this._sheetItems[i]) this._sheetItems[i].label = inp.value;
        clearTimeout(this._debounceTimer);
        this._debounceTimer = setTimeout(() => this._renderSheetPreviewGrid(), 220);
      });
    });

    stage.querySelectorAll('[data-sheet-url]').forEach(inp => {
      inp.addEventListener('input', () => {
        const i = Number(inp.getAttribute('data-sheet-url'));
        if (this._sheetItems[i]) this._sheetItems[i].url = inp.value;
        clearTimeout(this._debounceTimer);
        this._debounceTimer = setTimeout(() => {
          this._renderSheetPreviewGrid();
          const cnt = this._sheetItems.filter(x => String(x.url || '').trim()).length;
          const btnP = document.getElementById('qruBtnPrintA4Sheet');
          if (btnP) {
            btnP.disabled = cnt === 0;
            btnP.innerHTML = `<i data-lucide="printer"></i> พิมพ์แผ่นรวม QR ลง A4 / บันทึก PDF (${cnt} โค้ด)`;
            if (window.lucide) window.lucide.createIcons({ nodes: [btnP] });
          }
        }, 250);
      });
    });

    stage.querySelectorAll('[data-sheet-rm]').forEach(btn => {
      btn.addEventListener('click', () => {
        const i = Number(btn.getAttribute('data-sheet-rm'));
        if (this._sheetItems.length > 1) {
          this._sheetItems.splice(i, 1);
          this._renderActiveTabBody();
        }
      });
    });

    const btnPrint = stage.querySelector('#qruBtnPrintA4Sheet');
    if (btnPrint) btnPrint.addEventListener('click', () => this._printMultiQrA4Sheet());
  },

  _renderSheetPreviewGrid() {
    const grid = document.getElementById('qruSheetPreviewGrid');
    if (!grid) return;
    const esc = NEXUS.UI.escapeHtml;
    const valid = this._sheetItems.filter(x => String(x.url || '').trim());

    if (valid.length === 0) {
      grid.innerHTML = '';
      return;
    }

    grid.innerHTML = valid.map((item, idx) => `
      <div class="qru-sheet-tile">
        <strong>${esc(item.label || `รายการที่ ${idx + 1}`)}</strong>
        <div id="qruSheetQrTile_${idx}" style="width:108px;height:108px;display:flex;align-items:center;justify-content:center;"></div>
      </div>
    `).join('');

    if (typeof window.QRCode === 'function') {
      valid.forEach((item, idx) => {
        const box = document.getElementById(`qruSheetQrTile_${idx}`);
        if (!box) return;
        try {
          new window.QRCode(box, {
            text: String(item.url).trim(),
            width: 108,
            height: 108,
            colorDark: '#0f2544',
            colorLight: '#ffffff',
            correctLevel: window.QRCode.CorrectLevel ? window.QRCode.CorrectLevel.M : 0
          });
        } catch (e) {}
      });
    }
  },

  _printMultiQrA4Sheet() {
    const valid = this._sheetItems.filter(x => String(x.url || '').trim());
    if (valid.length === 0) return NEXUS.UI.toast('กรุณากรอกลิงก์อย่างน้อย 1 ช่อง', 'warning');

    const esc = NEXUS.UI.escapeHtml;
    const isBw = this._sheetTheme === 'bw';
    const primary = isBw ? '#111827' : '#0f2544';
    const accent = isBw ? '#4b5563' : '#d97706';

    // แปลงแต่ละ QR เป็น DataURL เพื่อให้พิมพ์คมชัด 100%
    const tilesData = valid.map((item, idx) => {
      const tmp = document.createElement('div');
      tmp.style.cssText = 'position:fixed;left:-9999px;top:-9999px;';
      document.body.appendChild(tmp);
      let dataUrl = '';
      try {
        if (typeof window.QRCode === 'function') {
          new window.QRCode(tmp, {
            text: String(item.url).trim(),
            width: 320,
            height: 320,
            colorDark: primary,
            colorLight: '#ffffff',
            correctLevel: window.QRCode.CorrectLevel ? window.QRCode.CorrectLevel.M : 0
          });
          const c = tmp.querySelector('canvas');
          const im = tmp.querySelector('img');
          dataUrl = c ? c.toDataURL('image/png') : (im ? im.src : '');
        }
      } catch (e) {}
      tmp.remove();
      return {
        num: idx + 1,
        label: item.label || `รายการที่ ${idx + 1}`,
        url: String(item.url).trim(),
        host: /^https?:\/\//i.test(item.url) ? this._extractHost(item.url) : '',
        dataUrl
      };
    });

    const cols = valid.length === 1 ? 1 : (valid.length <= 4 ? 2 : 3);
    const html = `<!DOCTYPE html>
<html lang="th">
<head>
  <meta charset="UTF-8" />
  <title>${esc(this._sheetTitle)} — NEXUS QR A4</title>
  <link href="https://fonts.googleapis.com/css2?family=Prompt:wght@600;700;800&family=Sarabun:wght@400;600;700&display=swap" rel="stylesheet" />
  <style>
    @page { size: A4 portrait; margin: 12mm; }
    * { box-sizing: border-box; }
    body { margin: 0; font-family: 'Sarabun', sans-serif; background: #e2e8f0; color: #0f172a; -webkit-print-color-adjust: exact; print-color-adjust: exact; }
    .bar { position: sticky; top: 0; background: #0f2544; color: #fff; padding: 10px 16px; display: flex; justify-content: space-between; align-items: center; gap: 8px; }
    .bar button { border: none; border-radius: 8px; padding: 8px 14px; font-weight: 700; cursor: pointer; font-family: inherit; }
    .page { width: 210mm; min-height: 280mm; margin: 14px auto; background: #fff; padding: 14mm; border-radius: 6px; box-shadow: 0 10px 28px rgba(0,0,0,0.14); display: flex; flex-direction: column; }
    .head { text-align: center; padding: 14px 18px; border-radius: 14px; background: ${primary}; color: #fff; border-bottom: 5px solid ${accent}; margin-bottom: 14mm; }
    .head h1 { margin: 0; font-family: 'Prompt', sans-serif; font-size: 22pt; }
    .head p { margin: 4px 0 0; font-size: 13pt; opacity: 0.9; }
    .grid { display: grid; grid-template-columns: repeat(${cols}, minmax(0, 1fr)); gap: 8mm; flex: 1; align-content: start; }
    .card { border: 2px solid ${primary}; border-top: 6px solid ${accent}; border-radius: 14px; padding: 14px 12px; text-align: center; display: flex; flex-direction: column; align-items: center; gap: 8px; page-break-inside: avoid; }
    .num { display: inline-flex; align-items: center; justify-content: center; padding: 2px 10px; border-radius: 99px; background: ${primary}; color: #fff; font-family: 'Prompt', sans-serif; font-size: 11pt; font-weight: 700; }
    .lbl { font-family: 'Prompt', sans-serif; font-size: 14pt; font-weight: 700; color: ${primary}; line-height: 1.3; }
    .qr { width: ${cols === 1 ? '76mm' : (cols === 2 ? '58mm' : '44mm')}; height: auto; image-rendering: pixelated; }
    .host { font-size: 10pt; color: #475569; word-break: break-all; }
    .foot { margin-top: auto; padding-top: 8mm; text-align: center; font-size: 10pt; color: #64748b; }
    @media print {
      body { background: #fff; }
      .bar { display: none !important; }
      .page { width: auto; min-height: auto; margin: 0; padding: 0; box-shadow: none; }
    }
  </style>
</head>
<body>
  <div class="bar">
    <strong>🖨️ พรีวิวแผ่นรวม QR Code (A4)</strong>
    <div style="display:flex;gap:8px;">
      <button type="button" style="background:#d97706;color:#fff;" onclick="window.print()">พิมพ์ / บันทึก PDF</button>
      <button type="button" style="background:rgba(255,255,255,0.18);color:#fff;" onclick="window.close()">ปิด</button>
    </div>
  </div>
  <main class="page">
    <header class="head">
      <h1>${esc(this._sheetTitle)}</h1>
      ${this._sheetSub ? `<p>${esc(this._sheetSub)}</p>` : ''}
    </header>
    <section class="grid">
      ${tilesData.map(t => `
        <article class="card">
          <span class="num">#${t.num}</span>
          <div class="lbl">${esc(t.label)}</div>
          ${t.dataUrl ? `<img class="qr" src="${t.dataUrl}" alt="${esc(t.label)}" />` : ''}
          ${t.host ? `<div class="host">${esc(t.host)}</div>` : ''}
        </article>
      `).join('')}
    </section>
    <footer class="foot">จัดทำด้วย NEXUS QR Studio • ${esc(NEXUS.UI.formatDateTH(new Date().toISOString()))}</footer>
  </main>
</body>
</html>`;

    let win = null;
    try { win = window.open('', '_blank'); } catch (e) { win = null; }
    if (win && win.document) {
      win.document.open();
      win.document.write(html);
      win.document.close();
      win.focus();
    } else {
      let ifr = document.getElementById('nxQrSheetPrintFrame');
      if (ifr) ifr.remove();
      ifr = document.createElement('iframe');
      ifr.id = 'nxQrSheetPrintFrame';
      ifr.style.cssText = 'position:fixed;right:0;bottom:0;width:0;height:0;border:0;visibility:hidden;';
      document.body.appendChild(ifr);
      ifr.contentWindow.document.open();
      ifr.contentWindow.document.write(html);
      ifr.contentWindow.document.close();
      setTimeout(() => {
        try { ifr.contentWindow.focus(); ifr.contentWindow.print(); } catch (e) {}
      }, 450);
    }
  },

  /* ==================== 9. แท็บที่ 4: ประวัติการสแกนออฟไลน์ (Stacked 3-Layer Cards + จัดกลุ่มตามวัน) ==================== */

  _renderHistoryTab(stage) {
    const esc = NEXUS.UI.escapeHtml;
    const allHist = NEXUS.QR_ENGINE ? NEXUS.QR_ENGINE.getHistory() : [];
    const q = String(this._historyQuery || '').trim().toLowerCase();
    const list = !q
      ? allHist
      : allHist.filter(h => [h.title, h.data, h.categoryLabel].join(' ').toLowerCase().includes(q));

    if (allHist.length === 0) {
      stage.innerHTML = `
        <div class="empty-state" style="padding:32px 16px;">
          <i data-lucide="history" style="width:36px;height:36px;color:var(--text-muted);"></i>
          <h3 style="margin:8px 0 4px;">ยังไม่มีประวัติการสแกน</h3>
          <p class="text-xs text-muted">เมื่อสแกน QR Code จากกล้องหรือรูปภาพ ระบบจะบันทึกเก็บไว้ในเครื่องให้อัตโนมัติสูงสุด 45 รายการ</p>
        </div>
      `;
      return;
    }

    const unpinnedCount = allHist.filter(x => !x.pinned).length;
    let lastGroup = '';

    stage.innerHTML = `
      <div style="display:flex;flex-direction:column;gap:10px;padding-bottom:18px;">
        <div class="qru-section-head">
          <strong>ประวัติล่าสุด (${allHist.length} รายการ)</strong>
          ${unpinnedCount > 0 ? `
            <button type="button" id="qruBtnClearHistory" class="btn btn-outline btn-sm" style="color:var(--danger);font-size:0.75rem;padding:4px 9px;">
              <i data-lucide="trash-2"></i> ล้างทั่วไป (${unpinnedCount})
            </button>
          ` : ''}
        </div>

        ${allHist.length > 5 ? `
          <div class="input-with-icon">
            <i data-lucide="search"></i>
            <input type="search" id="qruHistSearchInp" class="form-control" value="${esc(this._historyQuery)}" placeholder="ค้นหาประวัติที่เคยสแกน..." />
          </div>
        ` : ''}

        ${list.length === 0 ? `
          <div class="text-xs text-muted" style="text-align:center;padding:18px;">ไม่พบประวัติที่ตรงกับ "${esc(this._historyQuery)}"</div>
        ` : list.map(h => {
          const grp = h.pinned ? 'ปักหมุดไว้' : this._getDateGroupLabel(h.scannedAt);
          const groupHeader = grp !== lastGroup ? `<div class="qru-date-group-lbl">${esc(grp)}</div>` : '';
          lastGroup = grp;

          const isUrl = h.kind === 'url' || /^https?:\/\//i.test(h.data);
          const secLvl = h.securityLevel || 'info';
          const secText = secLvl === 'safe' ? 'ปลอดภัย' : (secLvl === 'danger' ? 'เสี่ยงอันตราย' : (secLvl === 'warn' ? 'ตรวจสอบ' : 'ปกติ'));

          return `
            ${groupHeader}
            <article class="qru-stack-card" style="--card-accent:${esc(h.color || '#1d4ed8')};">
              <div class="qru-card-head">
                <div class="qru-card-title-wrap">
                  <div class="qru-card-title">${h.pinned ? '📌 ' : ''}${esc(h.title || h.data)}</div>
                  <div class="qru-card-meta">
                    <span>${esc(h.categoryLabel || 'QR Code')}</span>
                    <span>•</span>
                    <span>${esc(this._formatShortTimeTH(h.scannedAt))}</span>
                    <span class="qru-sec-pill lvl-${esc(secLvl)}">${esc(secText)}</span>
                  </div>
                </div>
              </div>

              <span class="qru-card-url" title="${esc(h.data)}">${esc(isUrl ? this._extractHost(h.data) : h.data)}</span>

              <div class="qru-card-foot">
                ${isUrl ? `
                  <a href="${(NEXUS.UI && NEXUS.UI.safeUrl ? NEXUS.UI.safeUrl(h.data) : '#')}" target="_blank" rel="noopener noreferrer" class="btn btn-primary btn-sm qru-act-primary">
                    <i data-lucide="external-link"></i> เปิดเลย
                  </a>
                ` : `
                  <button type="button" class="btn btn-primary btn-sm qru-act-primary" data-hist-bridge="${esc(h.uid)}">
                    <i data-lucide="qr-code"></i> ดู / สร้าง QR
                  </button>
                `}
                <button type="button" class="btn btn-outline btn-sm qru-act-copy" data-hist-copy="${esc(h.uid)}">
                  <i data-lucide="copy"></i> ก๊อป
                </button>
                <button type="button" class="btn btn-outline btn-sm qru-act-more" data-hist-more="${esc(h.uid)}" title="ตัวเลือกเพิ่มเติม">
                  <i data-lucide="more-horizontal"></i>
                </button>
              </div>
            </article>
          `;
        }).join('')}
      </div>
    `;

    const btnClr = stage.querySelector('#qruBtnClearHistory');
    if (btnClr) {
      btnClr.addEventListener('click', () => {
        if (NEXUS.QR_ENGINE) NEXUS.QR_ENGINE.clearUnpinnedHistory();
        this._renderActiveTabBody();
        NEXUS.UI.toast('ล้างประวัติที่ไม่ได้ปักหมุดแล้ว', 'info');
      });
    }

    const searchInp = stage.querySelector('#qruHistSearchInp');
    if (searchInp) {
      searchInp.addEventListener('input', () => {
        this._historyQuery = searchInp.value;
        this._renderActiveTabBody();
        const nextInp = document.getElementById('qruHistSearchInp');
        if (nextInp) {
          nextInp.focus();
          nextInp.setSelectionRange(nextInp.value.length, nextInp.value.length);
        }
      });
    }

    const findHist = (uid) => allHist.find(x => x.uid === uid) || null;

    stage.querySelectorAll('[data-hist-bridge]').forEach(btn => {
      btn.addEventListener('click', () => {
        const h = findHist(btn.getAttribute('data-hist-bridge'));
        if (!h) return;
        this._currentText = h.data;
        this._currentCaption = h.title || '';
        this._switchTab('bridge');
      });
    });

    stage.querySelectorAll('[data-hist-copy]').forEach(btn => {
      btn.addEventListener('click', () => {
        const h = findHist(btn.getAttribute('data-hist-copy'));
        if (h) NEXUS.UI.copyText(h.data, 'คัดลอกข้อมูลแล้ว');
      });
    });

    stage.querySelectorAll('[data-hist-more]').forEach(btn => {
      btn.addEventListener('click', () => {
        const h = findHist(btn.getAttribute('data-hist-more'));
        if (h) this._openHistoryMoreSheet(h);
      });
    });
  },

  _openHistoryMoreSheet(h) {
    const isImp = Boolean(NEXUS.AUTH && NEXUS.AUTH.isImpersonating());
    const canVault = Boolean(NEXUS.RBAC && NEXUS.RBAC.canAccessApp('vault') && !isImp);
    const asItem = {
      uid: h.uid,
      data: h.data,
      fetchedTitle: h.title,
      analysis: NEXUS.QR_ENGINE ? NEXUS.QR_ENGINE.analyzePayload(h.data, h.format) : { kind: 'text', displayTitle: h.title }
    };

    const actions = [
      {
        icon: 'qr-code',
        label: 'ดูพรีวิวเว็บ / สร้างภาพ QR (.PNG)',
        onClick: () => {
          this._currentText = h.data;
          this._currentCaption = h.title || '';
          this._bridgePreviewOpen = /^https?:\/\//i.test(h.data);
          this._switchTab('bridge');
        }
      },
      {
        icon: 'monitor-up',
        label: 'ยิงขึ้นจอคอม (Beam to PC)',
        disabled: isImp,
        onClick: () => this._beamItemsToPc([asItem])
      }
    ];

    if (canVault) {
      actions.push({
        icon: 'folder-plus',
        label: 'เก็บเข้า Smart Vault',
        onClick: () => this._saveItemsToSmartVault([asItem])
      });
    }

    actions.push(
      {
        icon: 'layout-grid',
        label: 'ส่งไปสร้างแผ่นรวม A4',
        onClick: () => this._sendItemsToA4Sheet([asItem])
      },
      {
        icon: 'pin',
        label: h.pinned ? 'เลิกปักหมุดรายการนี้' : 'ปักหมุดไว้ด้านบนสุด',
        onClick: () => {
          if (NEXUS.QR_ENGINE) NEXUS.QR_ENGINE.toggleHistoryPin(h.uid);
          this._renderActiveTabBody();
        }
      },
      {
        icon: 'trash-2',
        label: 'ลบออกจากประวัติ',
        danger: true,
        onClick: () => {
          if (NEXUS.QR_ENGINE) NEXUS.QR_ENGINE.deleteHistoryItem(h.uid);
          this._renderActiveTabBody();
          NEXUS.UI.toast('ลบออกจากประวัติแล้ว', 'info');
        }
      }
    );

    this._openActionSheet({
      title: h.title || h.data,
      subtitle: h.data,
      items: actions
    });
  },

  /* ==================== 10. Action Sheet กลาง (ใช้แทน confirm() และเมนู ⋯) ==================== */

  _openActionSheet({ title, subtitle, items }) {
    this._closeActionSheet();
    const esc = NEXUS.UI.escapeHtml;

    const backdrop = document.createElement('div');
    backdrop.id = 'qruActionSheetBackdrop';
    backdrop.className = 'qru-as-backdrop';
    backdrop.innerHTML = `
      <div class="qru-as-panel" role="dialog" aria-modal="true">
        <div class="qru-as-head">
          <div style="min-width:0;flex:1;">
            <div style="font-weight:700;font-size:0.92rem;color:var(--text-primary);word-break:break-word;">${esc(title || 'ตัวเลือก')}</div>
            ${subtitle ? `<div class="text-xs text-muted" style="margin-top:2px;white-space:nowrap;overflow:hidden;text-overflow:ellipsis;">${esc(subtitle)}</div>` : ''}
          </div>
          <button type="button" id="qruAsCloseBtn" class="btn-icon-sm" aria-label="ปิด"><i data-lucide="x"></i></button>
        </div>
        <div class="qru-as-list">
          ${(items || []).map((it, idx) => `
            <button
              type="button"
              class="qru-as-item ${it.danger ? 'is-danger' : ''}"
              data-qru-as-idx="${idx}"
              ${it.disabled ? 'disabled' : ''}
            >
              <i data-lucide="${esc(it.icon || 'circle')}"></i>
              <span>${esc(it.label)}</span>
            </button>
          `).join('')}
        </div>
      </div>
    `;

    backdrop.addEventListener('click', (e) => {
      if (e.target === backdrop) this._closeActionSheet();
    });

    document.body.appendChild(backdrop);
    if (window.lucide) window.lucide.createIcons({ nodes: [backdrop] });

    const btnClose = backdrop.querySelector('#qruAsCloseBtn');
    if (btnClose) btnClose.addEventListener('click', () => this._closeActionSheet());

    backdrop.querySelectorAll('[data-qru-as-idx]').forEach(btn => {
      btn.addEventListener('click', () => {
        const idx = Number(btn.getAttribute('data-qru-as-idx'));
        const item = items[idx];
        this._closeActionSheet();
        if (item && typeof item.onClick === 'function') item.onClick();
      });
    });
  },

  _closeActionSheet() {
    const existing = document.getElementById('qruActionSheetBackdrop');
    if (existing) existing.remove();
  },

  /* ==================== 11. Helpers ==================== */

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
      return String(rawUrl || '').slice(0, 56);
    }
  },

  _wrapCanvasText(ctx, text, maxWidth) {
    const raw = String(text || '').trim();
    if (!raw) return [];
    const lines = [];
    let cur = '';
    for (const ch of raw) {
      const next = cur + ch;
      if (ctx.measureText(next).width > maxWidth && cur) {
        lines.push(cur.trim());
        cur = ch;
      } else {
        cur = next;
      }
    }
    if (cur.trim()) lines.push(cur.trim());
    return lines;
  },

  _formatShortTimeTH(isoStr) {
    if (!isoStr) return '-';
    const d = new Date(isoStr);
    if (isNaN(d.getTime())) return '-';
    try {
      return d.toLocaleTimeString('th-TH', { hour: '2-digit', minute: '2-digit' }) + ' น.';
    } catch (e) {
      return '';
    }
  },

  _getDateGroupLabel(isoStr) {
    if (!isoStr) return 'ก่อนหน้านี้';
    const d = new Date(isoStr);
    if (isNaN(d.getTime())) return 'ก่อนหน้านี้';
    const now = new Date();
    const t0 = new Date(now.getFullYear(), now.getMonth(), now.getDate()).getTime();
    const d0 = new Date(d.getFullYear(), d.getMonth(), d.getDate()).getTime();
    const diffDays = Math.round((t0 - d0) / 86400000);
    if (diffDays === 0) return `วันนี้ • ${NEXUS.UI.formatDateTH(isoStr)}`;
    if (diffDays === 1) return `เมื่อวาน • ${NEXUS.UI.formatDateTH(isoStr)}`;
    return NEXUS.UI.formatDateTH(isoStr);
  }
};

// ผูกปุ่มเปิดอัตโนมัติทันทีที่โหลดไฟล์
if (document.readyState === 'loading') {
  document.addEventListener('DOMContentLoaded', () => NEXUS.MOD_QR_BRIDGE.initGlobalHooks());
} else {
  NEXUS.MOD_QR_BRIDGE.initGlobalHooks();
}
