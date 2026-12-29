/**
 * js/12_mod_qr_bridge.js (v10.1 — NEXUS QR Studio: APEX Full-Bleed 60FPS + Full-Height Label Preview)
 * อัปเกรดขั้นสุดบนมือถือและคอมพิวเตอร์ ทำงานคู่กับ js/12b_qr_engine_pro.js (v10.0 Web Worker):
 *   1. Full-Bleed Edge-to-Edge Camera (object-fit: cover — กว้างเต็มขอบจอ 100% ไร้แถบดำปิดซ้าย-ขวา!)
 *   2. ตัดเส้นเลเซอร์วิ่งขึ้นลงทิ้ง 100% -> ลื่น 60 FPS นิ่งสนิท + กรอบมุมโค้งสไตล์ iOS + AR Cover-Projection เป๊ะทุกพิกเซล
 *   3. Pinch-to-Zoom (ถ่าง 2 นิ้วซูมสด) + ปุ่มระยะเลนส์ (0.6x ถ้ารองรับ / 1x / 2x / 3x)
 *   4. Tap-to-Focus (แตะจอโฟกัสพร้อมวงแหวนสีทอง) + แถบปรับความสว่าง EV สู้แสงจอโปรเจกเตอร์ + เตือนเปิดไฟฉายเมื่อห้องมืด
 *   5. Smart Floating Result Pill (เจอ 1 อันแตะเปิดได้ใน 1 วิ / เจอหลายอันแตะกรอบ AR หรือกดดูครบทุกอันทันที)
 *   6. Auto-Freeze เมื่อจับนิ่ง (เลือกเปิด-ปิดได้) + ลากนิ้วครอบสแกนเจาะจุด (✂️ Crop-to-Scan) สำหรับ QR จิ๋วบนโปสเตอร์
 *   7. คงครบทั้ง 4 แท็บ (สแกน | สร้าง | รวม A4 | ประวัติ), การ์ด 3 ชั้นอ่านเต็มจอ และเมนู ⋯ 100%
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

  /* ==================== 0. Scoped CSS (APEX Full-Bleed Camera + Clean Studio) ==================== */

  _injectStylesOnce() {
    ['nxQrUltraV90Styles', 'nxQrStudioV91Styles'].forEach(id => {
      const old = document.getElementById(id);
      if (old) old.remove();
    });
    if (document.getElementById('nxQrApexV10Styles')) return;

    const style = document.createElement('style');
    style.id = 'nxQrApexV10Styles';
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
        padding: 12px 14px 16px;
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
          padding: 10px 12px 36px;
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

      /* วิดีโอกล้องเต็มขอบจอ 100% ไร้แถบดำปิดซ้าย-ขวา! */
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

      /* มุมกรอบเล็งบางๆ นิ่งๆ สไตล์กล้อง iOS (ไม่มีเส้นวิ่งกระตุก!) */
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
      .qru-float-pill-info {
        flex: 1;
        min-width: 0;
      }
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

      /* iPhone-Style Lens Zoom Selector */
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

      /* Stacked 3-Layer Cards */
      .qru-cards-col { display: flex; flex-direction: column; gap: 11px; padding-bottom: 18px; }
      .qru-section-head { display: flex; align-items: center; justify-content: space-between; gap: 8px; }
      .qru-section-head strong { font-size: 0.9rem; color: var(--text-primary, #0f172a); }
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
      .qru-stack-card.is-highlighted { border-color: #d97706; box-shadow: 0 0 0 3px rgba(217, 119, 6, 0.16); }
      .qru-stack-card.is-danger { border-left-color: #dc2626; background: rgba(220, 38, 38, 0.03); }
      .qru-card-head { display: flex; align-items: flex-start; gap: 8px; width: 100%; }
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
      .qru-card-title { font-size: 0.93rem; font-weight: 700; color: var(--text-primary, #0f172a); line-height: 1.35; word-break: break-word; }
      .qru-card-meta { display: flex; align-items: center; gap: 6px; flex-wrap: wrap; font-size: 0.74rem; color: var(--text-muted, #64748b); margin-top: 3px; }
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
      .qru-label-crop-box img { width: 100%; height: auto; max-height: 168px; object-fit: contain; display: block; }
      .qru-sec-pill { display: inline-flex; align-items: center; gap: 4px; padding: 1px 7px; border-radius: 99px; font-size: 0.68rem; font-weight: 700; }
      .qru-sec-pill.lvl-safe { background: rgba(22, 163, 74, 0.12); color: #15803d; }
      .qru-sec-pill.lvl-warn { background: rgba(217, 119, 6, 0.14); color: #b45309; }
      .qru-sec-pill.lvl-danger { background: rgba(220, 38, 38, 0.14); color: #b91c1c; }
      .qru-sec-pill.lvl-info { background: rgba(37, 99, 235, 0.10); color: #1d4ed8; }
      [data-theme="dark"] .qru-sec-pill.lvl-safe { color: #4ade80; }
      [data-theme="dark"] .qru-sec-pill.lvl-warn { color: #fbbf24; }
      [data-theme="dark"] .qru-sec-pill.lvl-danger { color: #fda4af; }
      [data-theme="dark"] .qru-sec-pill.lvl-info { color: #93c5fd; }

      .qru-alert-strip {
        font-size: 0.75rem; line-height: 1.45; padding: 7px 10px; border-radius: 9px;
        background: rgba(220, 38, 38, 0.08); color: #b91c1c; border: 1px solid rgba(220, 38, 38, 0.25);
      }
      .qru-alert-strip.is-warn { background: rgba(217, 119, 6, 0.09); color: #b45309; border-color: rgba(217, 119, 6, 0.28); }
      [data-theme="dark"] .qru-alert-strip { color: #fda4af; }
      [data-theme="dark"] .qru-alert-strip.is-warn { color: #fbbf24; }

      .qru-card-foot { display: flex; align-items: center; gap: 7px; padding-top: 8px; border-top: 1px solid var(--border-color, #e2e8f0); }
      .qru-card-foot .qru-act-primary { flex: 1.25; justify-content: center; min-height: 36px; }
      .qru-card-foot .qru-act-copy { flex: 0.95; justify-content: center; min-height: 36px; }
      .qru-card-foot .qru-act-more { width: 38px; height: 36px; padding: 0; justify-content: center; flex-shrink: 0; }

      /* Sticky Bottom Batch Bar */
      .qru-sticky-batch {
        position: sticky; bottom: 6px; z-index: 8;
        display: flex; align-items: center; justify-content: space-between; gap: 7px;
        padding: 10px 12px; border-radius: 13px; background: #0f2544; color: #ffffff;
        box-shadow: 0 8px 24px rgba(9, 23, 51, 0.28); margin-top: 10px;
      }
      .qru-batch-sel-btn { border: none; background: transparent; color: #fde68a; font-size: 0.78rem; font-weight: 700; display: inline-flex; align-items: center; gap: 5px; cursor: pointer; padding: 4px 6px; white-space: nowrap; }
      .qru-batch-acts { display: inline-flex; align-items: center; gap: 6px; }
      .qru-batch-btn { border: 1px solid rgba(255, 255, 255, 0.24); background: rgba(255, 255, 255, 0.14); color: #ffffff; font-size: 0.76rem; font-weight: 700; padding: 6px 11px; border-radius: 9px; cursor: pointer; display: inline-flex; align-items: center; gap: 5px; white-space: nowrap; }
      .qru-batch-btn.gold { background: #d97706; border-color: #f59e0b; }
      .qru-batch-btn:disabled { opacity: 0.45; cursor: not-allowed; }
      .qru-batch-btn svg { width: 14px; height: 14px; }

      /* Create, Sheet, History & Action Sheet */
      .qru-create-grid { display: grid; grid-template-columns: 1fr; gap: 14px; }
      @media (min-width: 900px) { .qru-create-grid { grid-template-columns: minmax(0, 420px) minmax(0, 1fr); align-items: start; } }
      .qru-qr-stage-box { padding: 16px; border-radius: 14px; background: var(--bg-subtle, #f8fafc); border: 1px solid var(--border-color, #e2e8f0); display: flex; flex-direction: column; align-items: center; gap: 12px; }
      .qru-qr-white-frame { padding: 14px; border-radius: 14px; background: #ffffff; border: 1px solid #cbd5e1; min-width: 204px; min-height: 204px; display: flex; align-items: center; justify-content: center; }
      .qru-collapsible-head { width: 100%; display: flex; align-items: center; justify-content: space-between; gap: 8px; padding: 11px 13px; border-radius: 12px; border: 1px solid var(--border-color, #e2e8f0); background: var(--bg-subtle, #f8fafc); color: var(--text-primary, #0f172a); font-size: 0.85rem; font-weight: 700; cursor: pointer; }
      .qru-sheet-row { display: flex; align-items: center; gap: 6px; padding: 8px 10px; border-radius: 11px; background: var(--bg-subtle, #f8fafc); border: 1px solid var(--border-color, #e2e8f0); flex-wrap: wrap; }
      .qru-sheet-preview-grid { display: grid; grid-template-columns: repeat(auto-fill, minmax(140px, 1fr)); gap: 10px; }
      .qru-sheet-tile { padding: 11px 9px; border-radius: 12px; background: #ffffff; border: 1.5px solid #cbd5e1; border-top: 4px solid #0f2544; display: flex; flex-direction: column; align-items: center; gap: 6px; text-align: center; }
      .qru-sheet-tile strong { font-size: 0.78rem; color: #0f2544; line-height: 1.25; }
      .qru-date-group-lbl { font-size: 0.75rem; font-weight: 700; color: var(--text-muted, #64748b); margin: 6px 0 4px; padding-left: 2px; }

      .qru-as-backdrop { position: fixed; inset: 0; z-index: 9999; background: rgba(9, 23, 51, 0.56); backdrop-filter: blur(3px); display: flex; align-items: flex-end; justify-content: center; padding: 12px; }
      @media (min-width: 720px) { .qru-as-backdrop { align-items: center; } }
      .qru-as-panel { width: 100%; max-width: 420px; border-radius: 18px; background: var(--bg-surface, #ffffff); border: 1px solid var(--border-color, #e2e8f0); box-shadow: 0 18px 46px rgba(9, 23, 51, 0.35); overflow: hidden; animation: qruSheetUp 0.16s ease-out; }
      @keyframes qruSheetUp { from { opacity: 0; transform: translateY(14px); } to { opacity: 1; transform: translateY(0); } }
      .qru-as-head { padding: 13px 15px 10px; border-bottom: 1px solid var(--border-color, #e2e8f0); display: flex; align-items: flex-start; justify-content: space-between; gap: 10px; }
      .qru-as-list { padding: 8px; display: flex; flex-direction: column; gap: 4px; }
      .qru-as-item { width: 100%; display: flex; align-items: center; gap: 11px; padding: 11px 12px; border-radius: 11px; border: none; background: transparent; color: var(--text-primary, #0f172a); font-size: 0.88rem; font-weight: 600; text-align: left; cursor: pointer; transition: background 0.12s ease; }
      .qru-as-item:hover:not(:disabled) { background: var(--bg-subtle, #f1f5f9); }
      .qru-as-item:disabled { opacity: 0.42; cursor: not-allowed; }
      .qru-as-item.is-danger { color: #dc2626; }
      .qru-as-item svg { width: 17px; height: 17px; flex-shrink: 0; }
    `;
    document.head.appendChild(style);
  },

  /* ==================== 1. Global Hooks ==================== */

  initGlobalHooks() {
// ... existing code ...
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

// ... existing code ...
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

// ... existing code ...
  /* ==================== 3. แท็บที่ 1: สแกน (Idle -> Full-Bleed Live Camera -> Poster & Results) ==================== */

  _renderScanTab(stage) {
    const esc = NEXUS.UI.escapeHtml;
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

          <!-- แผงปรับความสว่าง EV (ซ่อนจนกว่าจะแตะปุ่ม ☀️) -->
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

    // ถ้าเป็นลิงก์อันตราย หรือ QR พิเศษ (Wi-Fi / PromptPay / ข้อความ) -> แช่ภาพเข้าหน้าผลลัพธ์เพื่อให้ตรวจสอบปลอดภัย
    this._activeHighlightUid = it.uid;
    this._freezeToResultsView();
    if (isDanger) {
      setTimeout(() => this._openDangerConfirmDrawer(it), 150);
    }
  },

  _bindIdleScanEvents(stage) {
// ... existing code ...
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

    // ปุ่มสลับระยะเลนส์ (0.6x / 1x / 2x / 3x)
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

// ... existing code ...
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

    // สั่งกล้องโฟกัสจุดที่แตะหากฮาร์ดแวร์รองรับ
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

    // หากผู้ใช้ปรับ EV บนเครื่องที่ไม่มี Hardware EV ให้ใช้ฟิลเตอร์ปรับแสงช่วยอ่าน QR จอโปรเจกเตอร์ด้วย!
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

      // วัดความสว่างห้องทุก ~1.5 วินาที เพื่อเรืองแสงปุ่มไฟฉายเตือนเมื่อห้องมืด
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

          // ตรวจโหมดแช่ภาพอัตโนมัติเมื่อจับนิ่ง (Auto-Freeze)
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

  /**
   * แช่ภาพจากกล้องสด -> ปิดโหมด Full-Bleed Camera -> วิ่ง Deep Rescue จับครบทุกอัน -> โชว์หน้าผลลัพธ์พร้อมปุ่มครอบจุดสแกน
   */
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

// ... existing code ...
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

// ... existing code ...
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

  /**
   * แปลงพิกัดจากภาพต้นฉบับ -> พิกัดแสดงผลบนหน้าจอ (รองรับทั้ง object-fit: cover ของกล้องสด และ contain ของภาพนิ่ง)
   */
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

// ... existing code ...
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

        // ป้ายตัวเลข #1 #2 #3 (บนกล้องสดแสดงป้ายประเภทสั้นๆ กำกับด้วย)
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

    // วาดกรอบลากครอบสแกน (Crop-to-Scan) ทับบน AR Canvas เมื่อกำลังลาก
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

  /* ==================== 5.1 Interactive Precision Crop-to-Scan (ลากนิ้วครอบสแกนเจาะจุด) ==================== */

  _bindCropDrawEvents(arCanvas) {
    const getPt = (ev) => {
      const rect = arCanvas.getBoundingClientRect();
      const src = (ev.touches && ev.touches[0]) || (ev.changedTouches && ev.changedTouches[0]) || ev;
      return { x: src.clientX - rect.left, y: src.clientY - rect.top };
    };

    const onStart = (ev) => {
      if (!this._cropMode) return;
      ev.preventDefault();
      this._cropDragging = true;
      this._cropStartPt = getPt(ev);
      this._cropCurPt = this._cropStartPt;
    };

    const onMove = (ev) => {
      if (!this._cropMode || !this._cropDragging) return;
      ev.preventDefault();
      this._cropCurPt = getPt(ev);
      if (this._staticImageCanvas) {
        this._drawArOverlay(this._detectedItems, this._staticImageCanvas.width, this._staticImageCanvas.height, { mode: 'contain' });
      }
    };

    const onEnd = async (ev) => {
      if (!this._cropMode || !this._cropDragging) return;
      ev.preventDefault();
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

      // แปลงกรอบหน้าจอกลับเป็นพิกัดภาพต้นฉบับ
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

    arCanvas.addEventListener('mousedown', onStart);
    window.addEventListener('mousemove', onMove);
    window.addEventListener('mouseup', onEnd);
    arCanvas.addEventListener('touchstart', onStart, { passive: false });
    arCanvas.addEventListener('touchmove', onMove, { passive: false });
    arCanvas.addEventListener('touchend', onEnd, { passive: false });
  },

  /* ==================== 6. การ์ดผลลัพธ์ 3 ชั้นเต็มความกว้าง + แถบ Batch ลอยล่าง ==================== */
// ... existing code ...
