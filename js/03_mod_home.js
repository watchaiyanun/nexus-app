/**
 * js/03_mod_home.js (v8.4 — Fix Portal Hub CSS + Single-Line Portal Header + Unified Command Hero)
 * หน้าแรกโฉมผู้บริหาร NEXUS (Command Center)
 * - [แก้ไข v8.4] ซ่อมปีกกาปิด CSS ของ .nx-omni-mode-group ที่ตกหล่น ทำให้สไตล์การ์ดและแท็บหมวดหมู่ของ "ศูนย์รวมระบบงานด่วน" กลับมาแสดงผลครบถ้วน
 * - [อัปเกรด v8.3] ปรับหัวการ์ด "ศูนย์รวมระบบงานด่วน" ให้เรียงบรรทัดเดียวกันสวยงามบนทุกขนาดหน้าจอ (ไม่ตัดคำลงแนวตั้งบนมือถือ) + แท็บหมวดหมู่เรียงแถวเดียวเลื่อนแนวนอนได้
 * - Unified Command Hero: รวม Status Pills (ปฏิทิน+เวลาว่าง | งานค้างด่วน | เรดาร์ PIN PDPA-Safe) + Natural Omnibox ในกล่องเดียว
 * - การ์ดวันที่ 2 ภาษาเต็มความกว้าง (Signature Calendar Plaque: ไทย + อังกฤษ + Live Sync Pill)
 * - ปฏิทินวันนี้แบบ Vertical Time-Rail พร้อมไฮไลต์นัดปัจจุบัน/ถัดไป + อัปเดตเฉพาะจุดไม่กระพริบ
 * - เครื่องมือโปรดแบบ Floating 2.5D Glossy Squircles (4x2 ปรับแต่งได้สูงสุด 12 รายการ)
 * - Quick Capture (Segmented Control) + Agile Checklist (แก้ด่วนในบรรทัด, ระดับความสำคัญ, วันส่ง, โยนเข้า Calendar, สรุป LINE, Undo)
 * - สมุดโน้ตล่าสุด และคลังเอกสารล่าสุด (ภาพตัวอย่างจิ๋ว)
 */
window.NEXUS = window.NEXUS || {};

NEXUS.MOD_HOME = {
  _captureTarget: 'checklist',
  _captureText: '',
  _captureTitle: '',
  _captureExpanded: false,
  _checklistFilter: 'pending',
  _isSavingChecklist: false,
  _editingTaskId: '',
  _editDraftPriority: 'normal',
  _editDraftDueDate: '',
  _undoTimer: null,
  _undoPrevList: null,
  _calTodayFetching: false,
  _calTodayFetchedKey: '',

  // สถานะ Unified Command Hero (Omnibox + PDPA-Safe Wallet Expiry Radar)
  _omniText: '',
  _omniModeOverride: '',    // '' (auto) | 'both' | 'calendar' | 'checklist'
  _omniShowExamples: false,
  _omniSubmitting: false,
  _walletRadarFetching: false,
  _walletRadarFetchedKey: '',
  _walletRadarUnsupported: false,

  // สถานะแท็บหมวดหมู่ของวิดเจ็ต "ศูนย์รวมระบบงานด่วน"
  _portalCatFilter: 'all',

  TH_DAYS_FULL: ['อาทิตย์', 'จันทร์', 'อังคาร', 'พุธ', 'พฤหัสบดี', 'ศุกร์', 'เสาร์'],
  TH_MONTHS_FULL: [
    'มกราคม', 'กุมภาพันธ์', 'มีนาคม', 'เมษายน', 'พฤษภาคม', 'มิถุนายน',
    'กรกฎาคม', 'สิงหาคม', 'กันยายน', 'ตุลาคม', 'พฤศจิกายน', 'ธันวาคม'
  ],
  TH_MONTHS_SHORT: ['ม.ค.', 'ก.พ.', 'มี.ค.', 'เม.ย.', 'พ.ค.', 'มิ.ย.', 'ก.ค.', 'ส.ค.', 'ก.ย.', 'ต.ค.', 'พ.ย.', 'ธ.ค.'],
  EN_DAYS_FULL: ['Sunday', 'Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday'],
  EN_MONTHS_FULL: [
    'January', 'February', 'March', 'April', 'May', 'June',
    'July', 'August', 'September', 'October', 'November', 'December'
  ],

  PRIORITY_META: {
    urgent: { key: 'urgent', label: 'ด่วนมาก', rank: 0 },
    high:   { key: 'high',   label: 'สำคัญ',   rank: 1 },
    normal: { key: 'normal', label: 'ทั่วไป',   rank: 2 }
  },

  DEFAULT_DOCK_KEYS: [
    'tool:pdf_studio',
    'tool:batch_image',
    'tool:drive_links',
    'tool:line_builder',
    'tool:batch_renamer',
    'tool:qr_bridge',
    'app:notes',
    'app:personal_pin'
  ],

  /* ==================== 0. Scoped CSS (Unified Command Hero + Redesigned Portal Hub) ==================== */

  _injectExecutiveStylesOnce() {
    if (document.getElementById('nxHomeV84Styles')) return;
    ['nxHomeV8Styles', 'nxHomeV81Styles', 'nxHomeV82Styles', 'nxHomeV83Styles'].forEach(oldId => {
      const el = document.getElementById(oldId);
      if (el) el.remove();
    });

    const style = document.createElement('style');
    style.id = 'nxHomeV84Styles';
    style.textContent = `
      /* ==================== Unified Command Hero ==================== */
      .nx-cmd-hero {
        border-radius: var(--radius-md, 18px);
        background: var(--bg-surface, #ffffff);
        border: 1px solid var(--border-color, #e2e8f0);
        box-shadow: var(--shadow-sm, 0 6px 20px rgba(15, 23, 42, 0.06));
        padding: 13px 15px;
        margin-bottom: 14px;
        position: relative;
        overflow: hidden;
      }
      .nx-cmd-hero::before {
        content: '';
        position: absolute;
        left: 0;
        right: 0;
        top: 0;
        height: 3px;
        background: linear-gradient(90deg, #0f2544 0%, #2563eb 48%, #d97706 100%);
      }

      .nx-hero-pills {
        display: flex;
        align-items: center;
        flex-wrap: wrap;
        gap: 8px;
      }
      .nx-hero-pill {
        display: inline-flex;
        align-items: center;
        gap: 7px;
        padding: 6px 11px;
        border-radius: 99px;
        background: var(--pill-bg, rgba(15, 37, 68, 0.06));
        border: 1px solid var(--pill-bd, rgba(15, 37, 68, 0.12));
        color: var(--text-primary, #0f172a);
        font-size: 0.8rem;
        line-height: 1.25;
        cursor: pointer;
        max-width: 100%;
        min-width: 0;
        transition: transform 0.14s ease, border-color 0.14s ease, box-shadow 0.14s ease;
      }
      .nx-hero-pill:hover:not(:disabled) {
        transform: translateY(-1px);
        border-color: var(--pill-accent, #1d4ed8);
        box-shadow: 0 3px 10px rgba(15, 23, 42, 0.07);
      }
      .nx-hero-pill:disabled { opacity: 0.6; cursor: default; }
      .nx-hero-pill-ico {
        display: inline-flex;
        align-items: center;
        justify-content: center;
        color: var(--pill-accent, #1d4ed8);
        flex-shrink: 0;
      }
      .nx-hero-pill-ico svg { width: 15px; height: 15px; }
      .nx-hero-pill-main { font-weight: 700; white-space: nowrap; flex-shrink: 0; }
      .nx-hero-pill-detail {
        color: var(--text-secondary, #475569);
        white-space: nowrap;
        overflow: hidden;
        text-overflow: ellipsis;
        max-width: 240px;
      }
      .nx-hero-pill-sep { color: var(--text-muted, #94a3b8); flex-shrink: 0; }
      .nx-hero-pill-chev { width: 13px; height: 13px; color: var(--text-muted, #94a3b8); flex-shrink: 0; }
      .nx-hero-pill.pill-live .nx-hero-pill-main { color: #15803d; }
      [data-theme="dark"] .nx-hero-pill.pill-live .nx-hero-pill-main { color: #4ade80; }
      .nx-hero-pill.pill-pin-right { margin-left: auto; }

      .nx-hero-divider {
        height: 1px;
        background: var(--border-color, #e2e8f0);
        margin: 11px 0;
        opacity: 0.85;
      }

      .nx-omnibox-form { display: flex; align-items: center; gap: 8px; }
      .nx-omnibox-input-wrap {
        flex: 1;
        min-width: 0;
        display: flex;
        align-items: center;
        gap: 8px;
        padding: 3px 8px 3px 12px;
        border-radius: 12px;
        background: var(--bg-subtle, #f8fafc);
        border: 1.5px solid var(--border-strong, #cbd5e1);
        transition: border-color 0.16s ease, box-shadow 0.16s ease, background 0.16s ease;
      }
      .nx-omnibox-input-wrap:focus-within {
        border-color: var(--gold-500, #d97706);
        background: var(--bg-surface, #ffffff);
        box-shadow: 0 0 0 3px rgba(217, 119, 6, 0.14);
      }
      #homeOmniboxCard input.nx-omnibox-input,
      #homeOmniboxCard input.nx-omnibox-input:focus {
        flex: 1;
        min-width: 0;
        width: 100%;
        border: none !important;
        outline: none !important;
        box-shadow: none !important;
        background: transparent !important;
        color: var(--text-primary, #0f172a);
        font-size: 0.92rem;
        padding: 7px 0 !important;
        margin: 0 !important;
        height: auto !important;
        min-height: 0 !important;
        font-family: inherit;
      }
      #homeOmniboxCard input.nx-omnibox-input::placeholder { color: var(--text-muted, #94a3b8); }
      .nx-omni-ex-toggle {
        border: none;
        background: transparent;
        color: var(--text-muted, #64748b);
        font-size: 0.72rem;
        font-weight: 600;
        padding: 4px 7px;
        border-radius: 7px;
        cursor: pointer;
        white-space: nowrap;
        flex-shrink: 0;
        transition: background 0.14s ease, color 0.14s ease;
      }
      .nx-omni-ex-toggle:hover,
      .nx-omni-ex-toggle.active {
        background: var(--bg-hover, #e2e8f0);
        color: var(--text-primary, #0f172a);
      }

      .nx-omnibox-preview {
        margin-top: 9px;
        padding-top: 9px;
        border-top: 1px dashed var(--border-color, #e2e8f0);
        display: flex;
        align-items: center;
        justify-content: space-between;
        flex-wrap: wrap;
        gap: 8px;
      }
      .nx-omni-chips { display: flex; flex-wrap: wrap; align-items: center; gap: 6px; }
      .nx-omni-chip {
        display: inline-flex;
        align-items: center;
        gap: 4px;
        padding: 3px 8px;
        border-radius: 99px;
        font-size: 0.74rem;
        font-weight: 600;
        background: var(--bg-subtle, #f1f5f9);
        color: var(--text-primary, #0f172a);
        border: 1px solid var(--border-color, #e2e8f0);
      }
      .nx-omni-chip svg { width: 12px; height: 12px; }
      .nx-omni-chip.chip-cal { background: rgba(37, 99, 235, 0.1); color: #1d4ed8; border-color: rgba(37, 99, 235, 0.25); }
      .nx-omni-chip.chip-loc { background: rgba(15, 118, 110, 0.1); color: #0f766e; border-color: rgba(15, 118, 110, 0.25); }
      .nx-omni-chip.chip-urgent { background: rgba(220, 38, 38, 0.12); color: #b91c1c; border-color: rgba(220, 38, 38, 0.3); }
      .nx-omni-chip.chip-high { background: rgba(234, 88, 12, 0.12); color: #c2410c; border-color: rgba(234, 88, 12, 0.3); }
      [data-theme="dark"] .nx-omni-chip.chip-cal { color: #93c5fd; }
      [data-theme="dark"] .nx-omni-chip.chip-loc { color: #5eead4; }
      [data-theme="dark"] .nx-omni-chip.chip-urgent { color: #fca5a5; }
      [data-theme="dark"] .nx-omni-chip.chip-high { color: #fdba74; }

      .nx-omni-mode-group {
        display: inline-flex;
        align-items: center;
        gap: 4px;
        padding: 2px;
        border-radius: 99px;
        background: var(--bg-subtle, #f1f5f9);
        border: 1px solid var(--border-color, #e2e8f0);
      }
      .nx-omni-mode-btn {
        border: none;
        background: transparent;
        color: var(--text-secondary, #475569);
        font-size: 0.72rem;
        font-weight: 600;
        padding: 4px 9px;
        border-radius: 99px;
        cursor: pointer;
        transition: all 0.15s ease;
        white-space: nowrap;
      }
      .nx-omni-mode-btn.active {
        background: var(--navy-800, #0f2544);
        color: #ffffff;
      }
      .nx-omni-examples {
        display: flex;
        align-items: center;
        gap: 6px;
        flex-wrap: wrap;
        margin-top: 9px;
        padding-top: 8px;
        border-top: 1px dashed var(--border-color, #e2e8f0);
      }
      .nx-omni-ex-btn {
        border: 1px solid var(--border-color, #e2e8f0);
        background: var(--bg-subtle, #f8fafc);
        color: var(--text-secondary, #475569);
        font-size: 0.72rem;
        padding: 3px 9px;
        border-radius: 99px;
        cursor: pointer;
        transition: border-color 0.15s ease, color 0.15s ease;
      }
      .nx-omni-ex-btn:hover {
        border-color: var(--gold-500, #d97706);
        color: var(--text-primary, #0f172a);
      }

      /* ==================== Redesigned Portal Hub (v8.2 / v8.4) ==================== */
      #homePortalSection .nx-card-head {
        display: flex;
        align-items: center;
        justify-content: space-between;
        gap: 8px;
        flex-wrap: nowrap;
      }
      #homePortalSection .nx-card-title-group {
        display: flex;
        align-items: center;
        gap: 8px;
        min-width: 0;
        flex: 1 1 auto;
      }
      #homePortalSection .nx-title-ico,
      #homePortalSection .nx-count-pill {
        flex-shrink: 0;
      }
      #homePortalSection .nx-card-title {
        white-space: nowrap;
        overflow: hidden;
        text-overflow: ellipsis;
        margin: 0;
        line-height: 1.3;
      }
      #homePortalSection .nx-head-actions {
        display: flex;
        align-items: center;
        gap: 6px;
        flex-shrink: 0;
        white-space: nowrap;
      }
      #homePortalSection .nx-soft-btn,
      #homePortalSection .nx-link-btn {
        white-space: nowrap;
        flex-shrink: 0;
      }
      .nx-pt-filter-bar {
        display: flex;
        align-items: center;
        gap: 6px;
        flex-wrap: wrap;
        margin-bottom: 14px;
        padding-bottom: 12px;
        border-bottom: 1px solid var(--border-color, #e2e8f0);
      }
      .nx-pt-tab {
        display: inline-flex;
        align-items: center;
        gap: 6px;
        padding: 5px 12px;
        border-radius: 99px;
        border: 1px solid var(--border-color, #e2e8f0);
        background: var(--bg-subtle, #f8fafc);
        color: var(--text-secondary, #475569);
        font-size: 0.78rem;
        font-weight: 600;
        cursor: pointer;
        transition: all 0.15s ease;
      }
      .nx-pt-tab:hover {
        border-color: var(--navy-600, #1e3a8a);
        color: var(--text-primary, #0f172a);
      }
      .nx-pt-tab.active {
        background: var(--navy-800, #0f2544);
        border-color: var(--navy-800, #0f2544);
        color: #ffffff;
        box-shadow: 0 3px 10px rgba(15, 37, 68, 0.2);
      }
      .nx-pt-tab-dot {
        width: 7px;
        height: 7px;
        border-radius: 99px;
        flex-shrink: 0;
      }
      .nx-pt-tab.active .nx-pt-tab-dot {
        box-shadow: 0 0 0 2px rgba(255, 255, 255, 0.45);
      }
      .nx-pt-tab-cnt {
        font-size: 0.7rem;
        padding: 1px 6px;
        border-radius: 99px;
        background: rgba(15, 23, 42, 0.08);
        color: inherit;
      }
      .nx-pt-tab.active .nx-pt-tab-cnt {
        background: rgba(255, 255, 255, 0.2);
        color: #ffffff;
      }

      .nx-pt-groups-stack {
        display: flex;
        flex-direction: column;
        gap: 16px;
      }
      .nx-pt-group-head {
        display: flex;
        align-items: center;
        gap: 8px;
        margin-bottom: 9px;
      }
      .nx-pt-group-badge {
        display: inline-flex;
        align-items: center;
        gap: 6px;
        font-size: 0.76rem;
        font-weight: 700;
        letter-spacing: 0.01em;
        padding: 3px 10px;
        border-radius: 99px;
        background: var(--grp-bg, rgba(37, 99, 235, 0.1));
        color: var(--grp-color, #1d4ed8);
      }
      .nx-pt-group-badge svg { width: 13px; height: 13px; }
      .nx-pt-group-line {
        flex: 1;
        height: 1px;
        background: linear-gradient(90deg, var(--border-color, #e2e8f0) 0%, transparent 100%);
      }

      .nx-pt-grid {
        display: grid;
        grid-template-columns: repeat(auto-fill, minmax(255px, 1fr));
        gap: 11px;
      }
      .nx-pt-card {
        position: relative;
        display: flex;
        align-items: center;
        gap: 12px;
        padding: 12px 13px;
        border-radius: 14px;
        background: var(--bg-surface, #ffffff);
        border: 1px solid var(--border-color, #e2e8f0);
        text-align: left;
        cursor: pointer;
        overflow: hidden;
        transition: transform 0.16s ease, box-shadow 0.16s ease, border-color 0.16s ease, background 0.16s ease;
      }
      .nx-pt-card::before {
        content: '';
        position: absolute;
        left: 0;
        top: 10px;
        bottom: 10px;
        width: 3.5px;
        border-radius: 0 4px 4px 0;
        background: var(--pt-accent, #1d4ed8);
        opacity: 0.85;
        transition: top 0.16s ease, bottom 0.16s ease, opacity 0.16s ease;
      }
      .nx-pt-card:hover {
        transform: translateY(-2px);
        border-color: var(--pt-accent, #1d4ed8);
        box-shadow: 0 10px 24px rgba(15, 37, 68, 0.09);
      }
      .nx-pt-card:hover::before {
        top: 0;
        bottom: 0;
        opacity: 1;
      }
      .nx-pt-card:focus-visible {
        outline: 2px solid var(--gold-500, #d97706);
        outline-offset: 2px;
      }
      [data-theme="dark"] .nx-pt-card {
        background: rgba(30, 41, 59, 0.55);
      }
      [data-theme="dark"] .nx-pt-card:hover {
        background: rgba(30, 41, 59, 0.92);
        box-shadow: 0 10px 24px rgba(0, 0, 0, 0.32);
      }

      /* Vibrant 2.5D Icon Tile */
      .nx-pt-tile {
        position: relative;
        width: 44px;
        height: 44px;
        border-radius: 12px;
        display: inline-flex;
        align-items: center;
        justify-content: center;
        flex-shrink: 0;
        color: #ffffff;
        background: var(--pt-grad, linear-gradient(145deg, #1d4ed8 0%, #0f2544 100%));
        box-shadow: 0 6px 14px -4px var(--pt-glow, rgba(29, 78, 216, 0.45)), inset 0 1px 1px rgba(255, 255, 255, 0.35);
        overflow: hidden;
      }
      .nx-pt-tile svg { width: 20px; height: 20px; position: relative; z-index: 1; }
      .nx-pt-tile.has-real-fav {
        background: #ffffff;
        border: 1px solid var(--border-color, #e2e8f0);
        box-shadow: 0 4px 10px rgba(15, 23, 42, 0.07);
      }
      .nx-pt-tile-img {
        position: absolute;
        inset: 0;
        width: 100%;
        height: 100%;
        object-fit: contain;
        padding: 7px;
        background: #ffffff;
        opacity: 0;
        transition: opacity 0.18s ease;
        z-index: 2;
      }
      .nx-pt-tile-img.is-loaded { opacity: 1; }

      .nx-pt-body {
        flex: 1;
        min-width: 0;
        display: flex;
        flex-direction: column;
        gap: 3px;
      }
      .nx-pt-title-row {
        display: flex;
        align-items: flex-start;
        gap: 5px;
      }
      .nx-pt-title {
        font-size: 0.9rem;
        font-weight: 700;
        color: var(--text-primary, #0f172a);
        line-height: 1.32;
        display: -webkit-box;
        -webkit-line-clamp: 2;
        -webkit-box-orient: vertical;
        overflow: hidden;
        word-break: break-word;
      }
      .nx-pt-pin {
        display: inline-flex;
        align-items: center;
        justify-content: center;
        color: var(--gold-500, #d97706);
        flex-shrink: 0;
        margin-top: 2px;
      }
      .nx-pt-pin svg { width: 13px; height: 13px; fill: rgba(217, 119, 6, 0.22); }
      .nx-pt-sub {
        font-size: 0.74rem;
        color: var(--text-muted, #64748b);
        white-space: nowrap;
        overflow: hidden;
        text-overflow: ellipsis;
      }

      /* Right Action Cluster on Portal Card */
      .nx-pt-right {
        display: flex;
        flex-direction: column;
        align-items: flex-end;
        justify-content: space-between;
        gap: 6px;
        flex-shrink: 0;
      }
      .nx-pt-launch-arrow {
        width: 16px;
        height: 16px;
        color: var(--text-muted, #94a3b8);
        transition: transform 0.16s ease, color 0.16s ease;
      }
      .nx-pt-card:hover .nx-pt-launch-arrow {
        color: var(--pt-accent, #1d4ed8);
        transform: translate(2px, -2px);
      }
      .nx-pt-quick-acts {
        display: inline-flex;
        align-items: center;
        gap: 3px;
        opacity: 0.55;
        transition: opacity 0.15s ease;
      }
      .nx-pt-card:hover .nx-pt-quick-acts { opacity: 1; }
      .nx-pt-mini-btn {
        width: 24px;
        height: 24px;
        border-radius: 7px;
        border: 1px solid transparent;
        background: transparent;
        color: var(--text-muted, #64748b);
        display: inline-flex;
        align-items: center;
        justify-content: center;
        cursor: pointer;
        padding: 0;
        transition: background 0.14s ease, color 0.14s ease, border-color 0.14s ease;
      }
      .nx-pt-mini-btn:hover {
        background: var(--bg-subtle, #f1f5f9);
        border-color: var(--border-color, #cbd5e1);
        color: var(--text-primary, #0f172a);
      }
      .nx-pt-mini-btn svg { width: 13px; height: 13px; }

      @keyframes nxPulseHighlight {
        0% { box-shadow: 0 0 0 0 rgba(217, 119, 6, 0.45); }
        70% { box-shadow: 0 0 0 10px rgba(217, 119, 6, 0); }
        100% { box-shadow: 0 0 0 0 rgba(217, 119, 6, 0); }
      }
      .nx-pulse-focus {
        animation: nxPulseHighlight 1.1s ease 2;
        border-color: var(--gold-500, #d97706) !important;
      }

      @media (max-width: 780px) {
        .nx-hero-pills { gap: 6px; }
        .nx-hero-pill { width: 100%; justify-content: flex-start; border-radius: 11px; padding: 7px 11px; }
        .nx-hero-pill.pill-pin-right { margin-left: 0; }
        .nx-hero-pill-detail { max-width: none; flex: 1; }
        .nx-omnibox-form { flex-direction: column; align-items: stretch; }
        .nx-pt-grid { grid-template-columns: 1fr; gap: 9px; }
        .nx-pt-quick-acts { opacity: 1; }
      }
      @media (max-width: 540px) {
        #homePortalSection .nx-card-head { gap: 6px; }
        #homePortalSection .nx-card-title-group { gap: 6px; }
        #homePortalSection .nx-card-title { font-size: 0.94rem; }
        #homePortalSection .nx-pt-add-lbl,
        #homePortalSection .nx-pt-all-prefix { display: none; }
        #homePortalSection #btnHomeCardAddPortal {
          padding: 0;
          width: 30px;
          height: 30px;
          justify-content: center;
          border-radius: 99px;
        }
        .nx-pt-filter-bar {
          flex-wrap: nowrap;
          overflow-x: auto;
          -webkit-overflow-scrolling: touch;
          scrollbar-width: none;
        }
        .nx-pt-filter-bar::-webkit-scrollbar { display: none; }
        .nx-pt-tab { flex-shrink: 0; }
      }
    `;
    document.head.appendChild(style);
  },

  /* ==================== 1. Render หลัก ==================== */

  render(container) {
    const el = container || document.getElementById('mainContent');
    if (!el) return;

    this._injectExecutiveStylesOnce();

    const esc = NEXUS.UI.escapeHtml;
    const isImp = NEXUS.AUTH.isImpersonating();

    const canCalendar = NEXUS.RBAC.canAccessApp('calendar');
    const canNotes = NEXUS.RBAC.canAccessApp('notes');
    const canVault = NEXUS.RBAC.canAccessApp('vault');
    const canPortal = NEXUS.RBAC.canAccessApp('portal');
    const canPin = NEXUS.RBAC.canAccessApp('personal_pin');
    const canChecklist = NEXUS.RBAC.canAccessTool('checklist');
    const canMiniUtils = NEXUS.RBAC.canAccessTool('mini_utils');

    // ซิงก์ปฏิทินวันนี้ & เรดาร์เอกสารหมดอายุแบบเบื้องหลัง (PDPA-Safe, ไม่วาดหน้าซ้ำ)
    if (canCalendar) {
      this._ensureTodayCalendarLoaded();
    }
    if (canPin && !isImp) {
      this._ensureWalletExpiryRadarLoaded();
    }

    const allNotes = canNotes ? this._getNotes() : [];
    const allVault = canVault ? this._getVaultItems() : [];
    const allPortal = canPortal ? this._getPortalItems() : [];
    const allChecklist = canChecklist ? this._getChecklist() : [];

    const calToday = this._getTodayCalendarData();
    const todayEvents = Array.isArray(calToday.events) ? calToday.events : [];
    const todayStats = calToday.stats || { freeHours: 8.5, totalHours: 0 };

    const dockItems = this._resolveDockItems();
    const captureTargets = this._getAvailableCaptureTargets({ canChecklist, canNotes, canVault, canMiniUtils });
    if (captureTargets.length > 0 && !captureTargets.some(t => t.key === this._captureTarget)) {
      this._captureTarget = captureTargets[0].key;
    }

    const now = new Date();
    const thaiFullDate = this._formatFullThaiDate(now);
    const engFullDate = this._formatFullEngDate(now);
    const thaiShortMonth = this.TH_MONTHS_SHORT[now.getMonth()];
    const dayNum = now.getDate();
    const syncLabel = this._getSyncStatusLabel();

    const perms = { canCalendar, canChecklist, canPin, isImp };

    el.innerHTML = `
      <div class="nx-home-shell">
        <div class="nx-home-backdrop-arc" aria-hidden="true"></div>

        <div class="nx-home-canvas">
          <!-- ==================== 1. การ์ดวันที่ 2 ภาษาเต็มความกว้าง (Signature Calendar Plaque) ==================== -->
          <button type="button" class="nx-date-plaque" id="btnHomeDateCard" ${!canCalendar ? 'disabled' : ''}>
            <div class="nx-date-leaf" aria-hidden="true">
              <span class="nx-date-leaf-month">${esc(thaiShortMonth)}</span>
              <strong class="nx-date-leaf-day">${dayNum}</strong>
            </div>

            <div class="nx-date-copy">
              <div class="nx-date-th">${esc(thaiFullDate)}</div>
              <div class="nx-date-en">${esc(engFullDate)}</div>
            </div>

            <div class="nx-date-right">
              <span class="nx-sync-pill">
                <span class="nx-live-dot" aria-hidden="true"></span>
                <span id="homeSyncStatusText">${esc(syncLabel)}</span>
              </span>
              ${canCalendar ? `<i data-lucide="chevron-right" class="nx-date-chevron"></i>` : ''}
            </div>
          </button>

          <!-- ==================== 2. Unified Command Hero (Status Pills + Natural Omnibox ในกล่องเดียว) ==================== -->
          ${this._renderCommandHeroCard({ canCalendar, canChecklist, canPin, isImp, todayEvents, todayStats, allChecklist })}

          <!-- ==================== 3. วิดเจ็ต "ปฏิทินวันนี้" (Vertical Time-Rail) ==================== -->
          ${canCalendar ? this._renderTodayCalendarCard(todayEvents, isImp) : ''}

          <!-- ==================== 4. วิดเจ็ต "เครื่องมือโปรด" (Floating 2.5D Glossy Squircles 4x2) ==================== -->
          <section class="nx-card">
            <div class="nx-card-head">
              <div class="nx-card-title-group">
                <span class="nx-title-ico ico-navy"><i data-lucide="layout-grid"></i></span>
                <div>
                  <h3 class="nx-card-title">เครื่องมือโปรด</h3>
                </div>
              </div>
              <button type="button" id="btnHomeCustomizeDock" class="nx-link-btn" ${isImp ? 'disabled' : ''}>
                ปรับแต่ง <i data-lucide="chevron-right"></i>
              </button>
            </div>

            <div class="nx-fav-grid">
              ${dockItems.map(item => `
                <button type="button" class="nx-fav-btn" data-dock-launch="${esc(item.dockKey)}" title="${esc(item.desc || item.label)}">
                  <span class="nx-squircle" style="background:${esc(item.bg)};--sq-glow:${esc(item.shadowColor || 'rgba(15,37,68,0.45)')};">
                    <i data-lucide="${esc(item.icon)}"></i>
                  </span>
                  <span class="nx-fav-label">${esc(item.label)}</span>
                </button>
              `).join('')}
            </div>
          </section>

          <!-- ==================== 5. บันทึกด่วน (Segmented Control) + งานที่ต้องทำ (Agile Checklist) ==================== -->
          ${(captureTargets.length > 0 || canChecklist) ? `
            <div class="nx-bento-2">
              ${captureTargets.length > 0 ? this._renderQuickCaptureWidget(captureTargets, isImp) : ''}
              ${canChecklist ? this._renderInteractiveChecklistWidget(allChecklist, isImp, canCalendar) : ''}
            </div>
          ` : ''}

          <!-- ==================== 6. สมุดโน้ตล่าสุด + คลังเอกสารล่าสุด (Visual Preview Thumbnails) ==================== -->
          ${(canNotes || canVault) ? `
            <div class="nx-bento-2">
              ${canNotes ? this._renderNotesHomeCard(allNotes, isImp) : ''}
              ${canVault ? this._renderVaultHomeCard(allVault, isImp) : ''}
            </div>
          ` : ''}

          <!-- ==================== 7. ศูนย์รวมระบบงานด่วน (v8.2 Categorized Executive Portal Hub) ==================== -->
          ${canPortal ? this._renderPortalHomeCard(allPortal, isImp) : ''}
        </div>
      </div>
    `;

    this._bindEvents(el, captureTargets, todayEvents, perms);
    this._hydrateHomePreviewImages(el);
    if (NEXUS.APP && typeof NEXUS.APP.updateGlobalNotifBadge === 'function') {
      NEXUS.APP.updateGlobalNotifBadge();
    }
    if (window.lucide) window.lucide.createIcons({ nodes: [el] });
  },

  /* ==================== 1.1 Unified Command Hero (Status Pills + Natural Omnibox) ==================== */

  _renderCommandHeroCard({ canCalendar, canChecklist, canPin, isImp, todayEvents, todayStats, allChecklist }) {
    const esc = NEXUS.UI.escapeHtml;
    const showOmnibox = (canCalendar || canChecklist) && !isImp;
    const parsed = showOmnibox ? this._parseOmniboxInput(this._omniText, { canCalendar, canChecklist }) : null;

    return `
      <section class="nx-cmd-hero" id="homeOmniboxCard">
        <div class="nx-hero-pills" id="homeCommandHeroPills">
          ${this._renderCommandHeroPillsInnerHtml({ canCalendar, canChecklist, canPin, isImp, todayEvents, todayStats, allChecklist })}
        </div>

        ${showOmnibox ? `
          <div class="nx-hero-divider"></div>

          <form id="homeOmniboxForm" class="nx-omnibox-form" autocomplete="off">
            <div class="nx-omnibox-input-wrap">
              <i data-lucide="terminal" style="width:16px;height:16px;color:var(--gold-500);flex-shrink:0;"></i>
              <input
                type="text"
                id="homeOmniboxInput"
                class="nx-omnibox-input"
                value="${esc(this._omniText)}"
                placeholder="สั่งงานด่วน: พรุ่งนี้ 14:00 ประชุมสรุปแผน @ห้อง 3 !ด่วน"
              />
              <button
                type="button"
                id="btnHomeOmniClear"
                class="btn-icon-sm ${this._omniText.trim() ? '' : 'hidden'}"
                title="ล้างข้อความ"
                style="width:26px;height:26px;flex-shrink:0;"
              >
                <i data-lucide="x" style="width:14px;height:14px;"></i>
              </button>
              <button
                type="button"
                id="btnHomeOmniToggleEx"
                class="nx-omni-ex-toggle ${this._omniShowExamples && !this._omniText.trim() ? 'active' : ''}"
                title="ดูตัวอย่างคำสั่งภาษาคน"
              >
                ตัวอย่าง
              </button>
            </div>

            <button
              type="submit"
              id="btnHomeOmniSubmit"
              class="btn btn-primary btn-sm"
              style="height:40px;padding:0 16px;flex-shrink:0;border-radius:11px;"
              ${this._omniSubmitting ? 'disabled' : ''}
            >
              <i data-lucide="send"></i>
              <span id="homeOmniSubmitLabel">${esc(parsed.submitLabel)}</span>
            </button>
          </form>

          <div id="homeOmniboxPreviewHost">
            ${this._renderOmniboxPreviewHtml(parsed, { canCalendar, canChecklist })}
          </div>
        ` : ''}
      </section>
    `;
  },

  _renderCommandHeroPillsInnerHtml({ canCalendar, canChecklist, canPin, isImp, todayEvents, todayStats, allChecklist }) {
    const esc = NEXUS.UI.escapeHtml;
    const pills = [];

    if (canCalendar) {
      const nextDetail = this._getDetailedNextEvent(todayEvents);
      const freeHrs = Number(todayStats && todayStats.freeHours != null ? todayStats.freeHours : 8.5);
      const isLive = nextDetail.isLive;
      const accent = isLive ? '#16a34a' : (nextDetail.event ? '#1d4ed8' : '#2563eb');
      const bg = isLive ? 'rgba(22,163,74,0.10)' : 'rgba(37,99,235,0.08)';
      const bd = isLive ? 'rgba(22,163,74,0.28)' : 'rgba(37,99,235,0.20)';

      let mainTxt = `วันนี้ ${todayEvents.length} นัด`;
      let detailTxt = `ว่าง ${freeHrs} ชม.`;
      if (isLive && nextDetail.event) {
        mainTxt = `กำลังประชุม`;
        detailTxt = `${nextDetail.event.title} • ว่าง ${freeHrs} ชม.`;
      } else if (nextDetail.event && nextDetail.isUpcoming) {
        mainTxt = `${nextDetail.event.startTime} (${nextDetail.badge})`;
        detailTxt = `${nextDetail.event.title} • ว่าง ${freeHrs} ชม.`;
      } else if (todayEvents.length > 0) {
        mainTxt = `วันนี้ ${todayEvents.length} นัด`;
        detailTxt = `${nextDetail.badge} • ว่าง ${freeHrs} ชม.`;
      }

      pills.push(`
        <button
          type="button"
          class="nx-hero-pill ${isLive ? 'pill-live' : ''}"
          id="btnHeroCalPill"
          style="--pill-accent:${accent};--pill-bg:${bg};--pill-bd:${bd};"
          title="แตะเพื่อดูนัดหมายหรือเปิดปฏิทิน"
        >
          <span class="nx-hero-pill-ico"><i data-lucide="calendar-clock"></i></span>
          <span class="nx-hero-pill-main">${esc(mainTxt)}</span>
          <span class="nx-hero-pill-sep">•</span>
          <span class="nx-hero-pill-detail">${esc(detailTxt)}</span>
          <i data-lucide="chevron-right" class="nx-hero-pill-chev"></i>
        </button>
      `);
    }

    if (canChecklist) {
      const todayYmd = this._todayYmd();
      const sortedPending = this._sortChecklistItems((allChecklist || []).filter(x => !x.done));
      const urgentCount = sortedPending.filter(x => x.priority === 'urgent').length;
      const dueCount = sortedPending.filter(x => x.dueDate && x.dueDate <= todayYmd).length;
      const topTask = sortedPending[0] || null;

      let accent = '#16a34a';
      let bg = 'rgba(22,163,74,0.09)';
      let bd = 'rgba(22,163,74,0.22)';
      let ico = 'check-circle-2';
      let mainTxt = 'เคลียร์งานครบแล้ว';
      let detailTxt = `${(allChecklist || []).length} รายการ`;

      if (urgentCount > 0) {
        accent = '#dc2626';
        bg = 'rgba(220,38,38,0.09)';
        bd = 'rgba(220,38,38,0.26)';
        ico = 'flame';
        mainTxt = `ด่วน ${urgentCount} / ค้าง ${sortedPending.length}`;
        detailTxt = topTask ? topTask.text : '';
      } else if (dueCount > 0) {
        accent = '#d97706';
        bg = 'rgba(217,119,6,0.10)';
        bd = 'rgba(217,119,6,0.26)';
        ico = 'clock-alert';
        mainTxt = `ถึงกำหนด ${dueCount} / ค้าง ${sortedPending.length}`;
        detailTxt = topTask ? topTask.text : '';
      } else if (sortedPending.length > 0) {
        accent = '#0f766e';
        bg = 'rgba(15,118,110,0.09)';
        bd = 'rgba(15,118,110,0.22)';
        ico = 'check-circle-2';
        mainTxt = `งานค้าง ${sortedPending.length}`;
        detailTxt = topTask ? topTask.text : '';
      }

      pills.push(`
        <button
          type="button"
          class="nx-hero-pill"
          id="btnHeroTaskPill"
          style="--pill-accent:${accent};--pill-bg:${bg};--pill-bd:${bd};"
          title="แตะเพื่อเลื่อนไปจัดการ Checklist"
        >
          <span class="nx-hero-pill-ico"><i data-lucide="${ico}"></i></span>
          <span class="nx-hero-pill-main">${esc(mainTxt)}</span>
          ${detailTxt ? `<span class="nx-hero-pill-sep">•</span><span class="nx-hero-pill-detail">${esc(detailTxt)}</span>` : ''}
          <i data-lucide="chevron-right" class="nx-hero-pill-chev"></i>
        </button>
      `);
    }

    if (canPin && !isImp) {
      const radar = this._getWalletExpirySummary();
      let accent = '#64748b';
      let bg = 'rgba(100,116,139,0.08)';
      let bd = 'rgba(100,116,139,0.20)';
      let ico = 'shield-check';
      let mainTxt = 'PIN ปกติ';
      let detailTxt = '';

      if (radar.alerts.length > 0) {
        const first = radar.alerts[0];
        const isExpired = first.daysLeft <= 0;
        accent = isExpired ? '#be123c' : '#d97706';
        bg = isExpired ? 'rgba(190,18,60,0.10)' : 'rgba(217,119,6,0.12)';
        bd = isExpired ? 'rgba(190,18,60,0.32)' : 'rgba(217,119,6,0.34)';
        ico = 'shield-alert';
        mainTxt = `บัตรใกล้หมด ${radar.alerts.length} ใบ`;
        detailTxt = `${first.title} (${first.text})`;
      } else if (!radar.checked) {
        accent = '#7f1d1d';
        bg = 'rgba(127,29,29,0.07)';
        bd = 'rgba(127,29,29,0.18)';
        ico = 'wallet-cards';
        mainTxt = 'คลังลับ PIN';
        detailTxt = this._walletRadarFetching ? 'กำลังตรวจ...' : '';
      }

      pills.push(`
        <button
          type="button"
          class="nx-hero-pill pill-pin-right"
          id="btnHeroPinPill"
          style="--pill-accent:${accent};--pill-bg:${bg};--pill-bd:${bd};"
          title="เปิดกระเป๋าเอกสารส่วนตัว (PIN Wallet)"
        >
          <span class="nx-hero-pill-ico"><i data-lucide="${ico}"></i></span>
          <span class="nx-hero-pill-main">${esc(mainTxt)}</span>
          ${detailTxt ? `<span class="nx-hero-pill-sep">•</span><span class="nx-hero-pill-detail">${esc(detailTxt)}</span>` : ''}
        </button>
      `);
    }

    return pills.join('');
  },

  _bindCommandHeroPillsEvents(scopeEl, todayEvents) {
    if (!scopeEl) return;

    const btnCal = scopeEl.querySelector('#btnHeroCalPill');
    if (btnCal) {
      btnCal.addEventListener('click', () => {
        const nextDetail = this._getDetailedNextEvent(todayEvents || []);
        if (nextDetail.event && (nextDetail.isLive || nextDetail.isUpcoming) && NEXUS.MOD_CALENDAR && typeof NEXUS.MOD_CALENDAR.openEventModal === 'function') {
          NEXUS.MOD_CALENDAR.openEventModal(nextDetail.event);
        } else {
          NEXUS.APP.navigate('calendar');
        }
      });
    }

    const btnTask = scopeEl.querySelector('#btnHeroTaskPill');
    if (btnTask) {
      btnTask.addEventListener('click', () => {
        this._checklistFilter = 'pending';
        this._updateChecklistWidgetDom();
        const clCard = document.getElementById('homeChecklistCard');
        if (clCard) {
          clCard.scrollIntoView({ behavior: 'smooth', block: 'center' });
          clCard.classList.remove('nx-pulse-focus');
          void clCard.offsetWidth;
          clCard.classList.add('nx-pulse-focus');
          setTimeout(() => clCard.classList.remove('nx-pulse-focus'), 2300);
        } else {
          if (NEXUS.MOD_TOOLS) NEXUS.MOD_TOOLS._activeTool = 'checklist';
          NEXUS.APP.navigate('tools');
        }
      });
    }

    const btnPin = scopeEl.querySelector('#btnHeroPinPill');
    if (btnPin) {
      btnPin.addEventListener('click', () => {
        NEXUS.APP.navigate('personal_pin');
      });
    }
  },

  _updateCommandHeroStatusDom() {
    const pillsHost = document.getElementById('homeCommandHeroPills');
    if (!pillsHost || NEXUS.STATE.activeTab !== 'home') return;

    const isImp = NEXUS.AUTH && NEXUS.AUTH.isImpersonating();
    const canCalendar = NEXUS.RBAC && NEXUS.RBAC.canAccessApp('calendar');
    const canChecklist = NEXUS.RBAC && NEXUS.RBAC.canAccessTool('checklist');
    const canPin = NEXUS.RBAC && NEXUS.RBAC.canAccessApp('personal_pin');
    const calToday = this._getTodayCalendarData();
    const todayEvents = Array.isArray(calToday.events) ? calToday.events : [];
    const todayStats = calToday.stats || { freeHours: 8.5, totalHours: 0 };
    const allChecklist = canChecklist ? this._getChecklist() : [];

    pillsHost.innerHTML = this._renderCommandHeroPillsInnerHtml({
      canCalendar, canChecklist, canPin, isImp, todayEvents, todayStats, allChecklist
    });
    this._bindCommandHeroPillsEvents(pillsHost, todayEvents);
    if (window.lucide) window.lucide.createIcons({ nodes: [pillsHost] });
  },

  _updateBriefingStripDom() {
    this._updateCommandHeroStatusDom();
  },

  _getDetailedNextEvent(events) {
    if (!Array.isArray(events) || events.length === 0) {
      return {
        event: null,
        isLive: false,
        isUpcoming: false,
        badge: 'ว่าง',
        title: 'วันนี้ไม่มีนัดหมาย',
        sub: 'แตะเพื่อเปิดปฏิทินหรือลงนัดใหม่'
      };
    }

    const nowMin = this._getNowMinutes();
    let upcoming = null;
    let firstAllDay = null;

    for (const ev of events) {
      if (ev.allDay) {
        if (!firstAllDay) firstAllDay = ev;
        continue;
      }
      const st = this._parseHmToMin(ev.startTime);
      const en = this._parseHmToMin(ev.endTime);
      if (st != null && en != null && nowMin >= st && nowMin < en) {
        const left = en - nowMin;
        return {
          event: ev,
          isLive: true,
          isUpcoming: false,
          badge: `เหลือ ${this._formatMinutesTH(left)}`,
          title: ev.title || 'นัดหมาย',
          sub: `${ev.startTime}–${ev.endTime}${ev.location ? ' • ' + ev.location : ''}`
        };
      }
      if (st != null && st > nowMin && !upcoming) {
        upcoming = { ev, diff: st - nowMin };
      }
    }

    if (upcoming) {
      const ev = upcoming.ev;
      return {
        event: ev,
        isLive: false,
        isUpcoming: true,
        badge: `อีก ${this._formatMinutesTH(upcoming.diff)}`,
        title: ev.title || 'นัดหมาย',
        sub: `${ev.startTime}–${ev.endTime}${ev.location ? ' • ' + ev.location : ''}`
      };
    }

    if (firstAllDay) {
      return {
        event: firstAllDay,
        isLive: false,
        isUpcoming: true,
        badge: 'ทั้งวัน',
        title: firstAllDay.title || 'กิจกรรมทั้งวัน',
        sub: firstAllDay.location || 'กิจกรรมทั้งวันวันนี้'
      };
    }

    return {
      event: events[events.length - 1],
      isLive: false,
      isUpcoming: false,
      badge: 'ผ่านครบแล้ว',
      title: 'ผ่านครบทุกนัดวันนี้แล้ว',
      sub: `รวมวันนี้ ${events.length} รายการ`
    };
  },

  _formatMinutesTH(mins) {
    const m = Math.max(1, Math.round(Number(mins || 0)));
    if (m < 60) return `${m} น.`;
    const hrs = Math.floor(m / 60);
    const rem = m % 60;
    return rem > 0 ? `${hrs} ชม. ${rem} น.` : `${hrs} ชม.`;
  },

  /* ==================== 1.1.1 PDPA-Safe Wallet Expiry Radar ==================== */

  _getWalletExpirySummary() {
    if (NEXUS.MOD_PIN && typeof NEXUS.MOD_PIN.isUnlocked === 'function' && NEXUS.MOD_PIN.isUnlocked() && typeof NEXUS.MOD_PIN._getExpiryAlerts === 'function') {
      const liveAlerts = NEXUS.MOD_PIN._getExpiryAlerts().map(a => ({
        title: a.doc ? a.doc.title : 'เอกสารส่วนตัว',
        suffix: a.suffix || '',
        daysLeft: a.daysLeft,
        text: a.text
      }));
      this._saveLocalCache('wallet_expiry_radar', { checked: true, date: this._todayYmd(), alerts: liveAlerts });
      return { checked: true, alerts: liveAlerts };
    }

    if (NEXUS.STATE && NEXUS.STATE.walletExpiryRadar && NEXUS.STATE.walletExpiryRadar.date === this._todayYmd()) {
      return {
        checked: true,
        alerts: Array.isArray(NEXUS.STATE.walletExpiryRadar.alerts) ? NEXUS.STATE.walletExpiryRadar.alerts : []
      };
    }

    try {
      const raw = localStorage.getItem(this._getCacheKey('wallet_expiry_radar'));
      if (raw) {
        const parsed = JSON.parse(raw);
        if (parsed && parsed.date === this._todayYmd() && Array.isArray(parsed.alerts)) {
          return { checked: Boolean(parsed.checked), alerts: parsed.alerts };
        }
      }
    } catch (e) {}

    return { checked: false, alerts: [] };
  },

  async _ensureWalletExpiryRadarLoaded() {
    if (this._walletRadarFetching || this._walletRadarUnsupported) return;
    const u = NEXUS.AUTH && NEXUS.AUTH.getActiveUser ? NEXUS.AUTH.getActiveUser() : null;
    const today = this._todayYmd();
    const key = `${u ? u.userId : ''}:${today}`;
    if (this._walletRadarFetchedKey === key) return;

    this._walletRadarFetching = true;
    this._walletRadarFetchedKey = key;
    try {
      const res = await NEXUS.API.call('wallet_expiry_radar', {});
      if (res && res.ok && Array.isArray(res.alerts)) {
        const payload = { checked: true, date: today, alerts: res.alerts };
        NEXUS.STATE.walletExpiryRadar = payload;
        this._saveLocalCache('wallet_expiry_radar', payload);
        this._walletRadarFetching = false;
        this._updateCommandHeroStatusDom();
        return;
      }
    } catch (err) {
      const msg = String(err && err.message ? err.message : err);
      if (msg.includes('ไม่พบคำสั่ง') || msg.includes('PIN_REQUIRED')) {
        this._walletRadarUnsupported = true;
      }
    } finally {
      this._walletRadarFetching = false;
    }
  },

  /* ==================== 1.2 Natural Omnibox Engine ==================== */

  _renderOmniboxPreviewHtml(parsed, { canCalendar, canChecklist }) {
    const esc = NEXUS.UI.escapeHtml;

    if (!parsed.raw.trim()) {
      if (!this._omniShowExamples) return '';
      const examples = [
        'พรุ่งนี้ 14:00 ประชุมสรุปแผน @ห้อง 3 !ด่วน',
        'วันศุกร์ 09:30-11:00 ตรวจเยี่ยมพื้นที่ @สน.พญาไท',
        'ตรวจร่างหนังสือสั่งการ !ด่วน @วันนี้'
      ];
      return `
        <div class="nx-omni-examples">
          <span class="text-xs text-muted">ลองแตะตัวอย่าง:</span>
          ${examples.map(ex => `
            <button type="button" class="nx-omni-ex-btn" data-omni-example="${esc(ex)}">${esc(ex)}</button>
          `).join('')}
        </div>
      `;
    }

    const chips = [];
    chips.push(`<span class="nx-omni-chip"><i data-lucide="type"></i> ${esc(parsed.title || '(รอชื่อเรื่อง)')}</span>`);

    if (parsed.dateLabel) {
      const timePart = parsed.hasTime ? ` ${parsed.startTime}–${parsed.endTime}` : '';
      chips.push(`<span class="nx-omni-chip chip-cal"><i data-lucide="calendar"></i> ${esc(parsed.dateLabel + timePart)}</span>`);
    }
    if (parsed.location) {
      chips.push(`<span class="nx-omni-chip chip-loc"><i data-lucide="map-pin"></i> ${esc(parsed.location)}</span>`);
    }
    if (parsed.priority === 'urgent') {
      chips.push(`<span class="nx-omni-chip chip-urgent"><i data-lucide="flame"></i> ด่วนมาก</span>`);
    } else if (parsed.priority === 'high') {
      chips.push(`<span class="nx-omni-chip chip-high"><i data-lucide="flag"></i> สำคัญ</span>`);
    }

    const modes = [];
    if (canCalendar && canChecklist) modes.push({ key: 'both', label: 'ปฏิทิน + งาน' });
    if (canCalendar) modes.push({ key: 'calendar', label: 'เฉพาะปฏิทิน' });
    if (canChecklist) modes.push({ key: 'checklist', label: 'เฉพาะงาน' });

    return `
      <div class="nx-omnibox-preview">
        <div class="nx-omni-chips">${chips.join('')}</div>
        <div class="nx-omni-mode-group" role="group" aria-label="เลือกปลายทางบันทึก">
          ${modes.map(m => `
            <button type="button" class="nx-omni-mode-btn ${parsed.mode === m.key ? 'active' : ''}" data-omni-mode="${m.key}">
              ${esc(m.label)}
            </button>
          `).join('')}
        </div>
      </div>
    `;
  },

  _parseOmniboxInput(rawInput, { canCalendar, canChecklist }) {
    const thDigits = { '๐': '0', '๑': '1', '๒': '2', '๓': '3', '๔': '4', '๕': '5', '๖': '6', '๗': '7', '๘': '8', '๙': '9' };
    const raw = String(rawInput || '').replace(/[๐-๙]/g, c => thDigits[c] || c).trim();

    const out = {
      raw,
      title: '',
      dateYmd: '',
      dateLabel: '',
      hasExplicitDate: false,
      hasTime: false,
      startTime: '09:00',
      endTime: '10:00',
      location: '',
      priority: 'normal',
      category: 'work',
      mode: canChecklist ? 'checklist' : 'calendar',
      submitLabel: 'สั่งงาน'
    };

    if (!raw) return out;

    let s = raw;

    if (/(?:^|\s)(?:!ด่วนมาก|!ด่วน|!urgent|!1)(?=\s|$)/i.test(s)) {
      out.priority = 'urgent';
      s = s.replace(/(?:^|\s)(?:!ด่วนมาก|!ด่วน|!urgent|!1)(?=\s|$)/gi, ' ');
    } else if (/(?:^|\s)(?:!สำคัญ|!high|!2)(?=\s|$)/i.test(s)) {
      out.priority = 'high';
      s = s.replace(/(?:^|\s)(?:!สำคัญ|!high|!2)(?=\s|$)/gi, ' ');
    }

    if (/(?:^|\s)#ส่วนตัว(?=\s|$)/.test(s)) {
      out.category = 'personal';
      s = s.replace(/(?:^|\s)#ส่วนตัว(?=\s|$)/g, ' ');
    } else if (/(?:^|\s)#(?:อื่นๆ|อื่น)(?=\s|$)/.test(s)) {
      out.category = 'other';
      s = s.replace(/(?:^|\s)#(?:อื่นๆ|อื่น)(?=\s|$)/g, ' ');
    } else if (/(?:^|\s)#งาน(?=\s|$)/.test(s)) {
      out.category = 'work';
      s = s.replace(/(?:^|\s)#งาน(?=\s|$)/g, ' ');
    }

    if (/(?:^|\s)@(?:วันนี้|today)(?=\s|$)/i.test(s)) {
      out.dateYmd = this._todayYmd();
      out.dateLabel = 'วันนี้';
      out.hasExplicitDate = true;
      s = s.replace(/(?:^|\s)@(?:วันนี้|today)(?=\s|$)/gi, ' ');
    } else if (/(?:^|\s)@(?:พรุ่งนี้|tomorrow)(?=\s|$)/i.test(s)) {
      out.dateYmd = this._offsetYmd(1);
      out.dateLabel = 'พรุ่งนี้';
      out.hasExplicitDate = true;
      s = s.replace(/(?:^|\s)@(?:พรุ่งนี้|tomorrow)(?=\s|$)/gi, ' ');
    } else if (/(?:^|\s)@มะรืน(?=\s|$)/i.test(s)) {
      out.dateYmd = this._offsetYmd(2);
      out.dateLabel = 'มะรืน';
      out.hasExplicitDate = true;
      s = s.replace(/(?:^|\s)@มะรืน(?=\s|$)/gi, ' ');
    } else {
      const mAtDate = s.match(/(?:^|\s)@(\d{4}-\d{2}-\d{2})(?=\s|$)/);
      if (mAtDate) {
        out.dateYmd = mAtDate[1];
        out.dateLabel = this._formatShortYmdTH(mAtDate[1]);
        out.hasExplicitDate = true;
        s = s.replace(mAtDate[0], ' ');
      }
    }

    const locMatch = s.match(/(?:^|\s)@(.+?)(?=\s+(?:วันนี้|พรุ่งนี้|มะรืน|วัน(?:จันทร์|อังคาร|พุธ|พฤหัส(?:บดี)?|ศุกร์|เสาร์|อาทิตย์)|\d{1,2}[:.]\d{2})|$)/);
    if (locMatch) {
      out.location = locMatch[1].trim();
      s = s.replace(locMatch[0], ' ');
    }

    if (!out.hasExplicitDate) {
      if (/(?:^|\s)(?:วันนี้|today)(?=\s|$)/i.test(s)) {
        out.dateYmd = this._todayYmd();
        out.dateLabel = 'วันนี้';
        out.hasExplicitDate = true;
        s = s.replace(/(?:^|\s)(?:วันนี้|today)(?=\s|$)/gi, ' ');
      } else if (/(?:^|\s)(?:พรุ่งนี้|tomorrow)(?=\s|$)/i.test(s)) {
        out.dateYmd = this._offsetYmd(1);
        out.dateLabel = 'พรุ่งนี้';
        out.hasExplicitDate = true;
        s = s.replace(/(?:^|\s)(?:พรุ่งนี้|tomorrow)(?=\s|$)/gi, ' ');
      } else if (/(?:^|\s)มะรืน(?:นี้)?(?=\s|$)/i.test(s)) {
        out.dateYmd = this._offsetYmd(2);
        out.dateLabel = 'มะรืน';
        out.hasExplicitDate = true;
        s = s.replace(/(?:^|\s)มะรืน(?:นี้)?(?=\s|$)/gi, ' ');
      } else {
        const mIso = s.match(/(?:^|\s)(\d{4}-\d{2}-\d{2})(?=\s|$)/);
        const mDmy = !mIso ? s.match(/(?:^|\s)(\d{1,2})\/(\d{1,2})(?:\/(\d{2,4}))?(?=\s|$)/) : null;
        const mWeekday = (!mIso && !mDmy) ? s.match(/(?:^|\s)วัน(อาทิตย์|จันทร์|อังคาร|พุธ|พฤหัสบดี|พฤหัส|ศุกร์|เสาร์)(?:หน้า)?(?=\s|$)/) : null;

        if (mIso) {
          out.dateYmd = mIso[1];
          out.dateLabel = this._formatShortYmdTH(mIso[1]);
          out.hasExplicitDate = true;
          s = s.replace(mIso[0], ' ');
        } else if (mDmy) {
          const dd = Number(mDmy[1]);
          const mm = Number(mDmy[2]);
          let yy = mDmy[3] ? Number(mDmy[3]) : new Date().getFullYear();
          if (yy < 100) yy += (yy > 50 ? 1957 : 2000);
          if (yy > 2400) yy -= 543;
          if (dd >= 1 && dd <= 31 && mm >= 1 && mm <= 12) {
            out.dateYmd = `${yy}-${String(mm).padStart(2, '0')}-${String(dd).padStart(2, '0')}`;
            out.dateLabel = this._formatShortYmdTH(out.dateYmd);
            out.hasExplicitDate = true;
            s = s.replace(mDmy[0], ' ');
          }
        } else if (mWeekday) {
          const wMap = { 'อาทิตย์': 0, 'จันทร์': 1, 'อังคาร': 2, 'พุธ': 3, 'พฤหัส': 4, 'พฤหัสบดี': 4, 'ศุกร์': 5, 'เสาร์': 6 };
          const targetDay = wMap[mWeekday[1]];
          const isNextWeek = mWeekday[0].includes('หน้า');
          const now = new Date();
          let diff = (targetDay - now.getDay() + 7) % 7;
          if (diff === 0 && isNextWeek) diff = 7;
          else if (isNextWeek && diff < 7) diff += 7;
          out.dateYmd = this._offsetYmd(diff);
          out.dateLabel = `วัน${mWeekday[1]} (${this._formatShortYmdTH(out.dateYmd)})`;
          out.hasExplicitDate = true;
          s = s.replace(mWeekday[0], ' ');
        }
      }
    }

    const tmRange = s.match(/(?:^|\s)(\d{1,2})[:.](\d{2})\s*[-–ถึง]+\s*(\d{1,2})[:.](\d{2})(?:\s*น\.?)?(?=\s|$)/);
    const tmSingle = !tmRange ? s.match(/(?:^|\s)(?:เวลา\s*)?(\d{1,2})[:.](\d{2})(?:\s*น\.?)?(?=\s|$)/) : null;
    const tmThaiSpoken = (!tmRange && !tmSingle)
      ? s.match(/(?:^|\s)(บ่าย\s*(\d{1,2})|(\d{1,2})\s*โมง(?:เช้า|เย็น)?)(?:\s*(ครึ่ง))?(?=\s|$)/)
      : null;

    const pad2 = n => ('0' + Math.max(0, Math.min(23, Number(n)))).slice(-2);

    if (tmRange) {
      const sh = Number(tmRange[1]);
      const eh = Number(tmRange[3]);
      if (sh <= 23 && eh <= 23) {
        out.hasTime = true;
        out.startTime = `${pad2(sh)}:${tmRange[2]}`;
        out.endTime = `${pad2(eh)}:${tmRange[4]}`;
        s = s.replace(tmRange[0], ' ');
      }
    } else if (tmSingle) {
      const sh = Number(tmSingle[1]);
      const sm = Number(tmSingle[2]);
      if (sh <= 23 && sm <= 59) {
        out.hasTime = true;
        out.startTime = `${pad2(sh)}:${tmSingle[2]}`;
        out.endTime = `${pad2(Math.min(23, sh + 1))}:${tmSingle[2]}`;
        s = s.replace(tmSingle[0], ' ');
      }
    } else if (tmThaiSpoken) {
      let sh = 9;
      if (tmThaiSpoken[2]) {
        const b = Number(tmThaiSpoken[2]);
        sh = b >= 1 && b <= 6 ? b + 12 : b;
      } else if (tmThaiSpoken[3]) {
        sh = Number(tmThaiSpoken[3]);
        if (tmThaiSpoken[0].includes('เย็น') && sh >= 1 && sh <= 6) sh += 12;
      }
      const sm = tmThaiSpoken[4] ? '30' : '00';
      if (sh <= 23) {
        out.hasTime = true;
        out.startTime = `${pad2(sh)}:${sm}`;
        out.endTime = `${pad2(Math.min(23, sh + 1))}:${sm}`;
        s = s.replace(tmThaiSpoken[0], ' ');
      }
    }

    if (out.hasTime && !out.dateYmd) {
      out.dateYmd = this._todayYmd();
      out.dateLabel = 'วันนี้';
    }

    out.title = s.replace(/\s+/g, ' ').trim();

    let autoMode = 'checklist';
    if ((out.hasTime || out.location) && canCalendar && canChecklist) {
      autoMode = 'both';
    } else if ((out.hasTime || out.location) && canCalendar) {
      autoMode = 'calendar';
    } else if (!canChecklist && canCalendar) {
      autoMode = 'calendar';
    }

    let mode = this._omniModeOverride || autoMode;
    if (mode === 'both' && !(canCalendar && canChecklist)) mode = canCalendar ? 'calendar' : 'checklist';
    if (mode === 'calendar' && !canCalendar) mode = 'checklist';
    if (mode === 'checklist' && !canChecklist) mode = 'calendar';
    out.mode = mode;

    out.submitLabel = mode === 'both'
      ? 'ลงปฏิทิน + งาน'
      : (mode === 'calendar' ? 'ลงปฏิทิน' : 'เพิ่มลงงาน');

    return out;
  },

  _bindOmniboxEvents(container, perms) {
    const card = container.querySelector('#homeOmniboxCard');
    if (!card) return;

    const form = card.querySelector('#homeOmniboxForm');
    const inp = card.querySelector('#homeOmniboxInput');
    const btnClear = card.querySelector('#btnHomeOmniClear');
    const btnToggleEx = card.querySelector('#btnHomeOmniToggleEx');
    const previewHost = card.querySelector('#homeOmniboxPreviewHost');
    const submitLabel = card.querySelector('#homeOmniSubmitLabel');

    const refreshPreview = () => {
      const parsed = this._parseOmniboxInput(this._omniText, perms);
      const hasText = Boolean(this._omniText.trim());
      if (btnClear) btnClear.classList.toggle('hidden', !hasText);
      if (btnToggleEx) {
        btnToggleEx.classList.toggle('hidden', hasText);
        btnToggleEx.classList.toggle('active', this._omniShowExamples && !hasText);
      }
      if (submitLabel) submitLabel.textContent = parsed.submitLabel;
      if (previewHost) {
        previewHost.innerHTML = this._renderOmniboxPreviewHtml(parsed, perms);
        if (window.lucide) window.lucide.createIcons({ nodes: [previewHost] });
      }
    };

    if (inp) {
      inp.addEventListener('focus', () => {
        if (!this._omniText.trim() && !this._omniShowExamples) {
          this._omniShowExamples = true;
          refreshPreview();
        }
      });
      inp.addEventListener('blur', () => {
        setTimeout(() => {
          if (!this._omniText.trim() && document.activeElement !== inp) {
            this._omniShowExamples = false;
            refreshPreview();
          }
        }, 160);
      });
      inp.addEventListener('input', () => {
        this._omniText = inp.value;
        if (!this._omniText.trim()) this._omniModeOverride = '';
        refreshPreview();
      });
    }

    if (btnToggleEx) {
      btnToggleEx.addEventListener('mousedown', (e) => e.preventDefault());
      btnToggleEx.addEventListener('click', () => {
        this._omniShowExamples = !this._omniShowExamples;
        refreshPreview();
        if (this._omniShowExamples && inp) inp.focus();
      });
    }

    if (btnClear) {
      btnClear.addEventListener('mousedown', (e) => e.preventDefault());
      btnClear.addEventListener('click', () => {
        this._omniText = '';
        this._omniModeOverride = '';
        if (inp) { inp.value = ''; inp.focus(); }
        refreshPreview();
      });
    }

    if (previewHost) {
      previewHost.addEventListener('mousedown', (e) => {
        if (e.target.closest('[data-omni-example], [data-omni-mode]')) {
          e.preventDefault();
        }
      });
      previewHost.addEventListener('click', (e) => {
        const exBtn = e.target.closest('[data-omni-example]');
        if (exBtn) {
          this._omniText = exBtn.getAttribute('data-omni-example') || '';
          this._omniModeOverride = '';
          if (inp) { inp.value = this._omniText; inp.focus(); }
          refreshPreview();
          return;
        }
        const modeBtn = e.target.closest('[data-omni-mode]');
        if (modeBtn) {
          this._omniModeOverride = modeBtn.getAttribute('data-omni-mode') || '';
          refreshPreview();
        }
      });
    }

    if (form) {
      form.addEventListener('submit', (e) => {
        e.preventDefault();
        this._submitOmnibox(perms);
      });
    }
  },

  async _submitOmnibox(perms) {
    if (this._omniSubmitting) return;
    if (NEXUS.AUTH && NEXUS.AUTH.isImpersonating()) {
      return NEXUS.UI.toast('อยู่ในโหมดจำลองมุมมอง ไม่สามารถสั่งงานจริงได้', 'error');
    }

    const inp = document.getElementById('homeOmniboxInput');
    const rawText = String(inp ? inp.value : this._omniText).trim();
    if (!rawText) {
      NEXUS.UI.toast('กรุณาพิมพ์คำสั่ง เช่น พรุ่งนี้ 14:00 ประชุมสรุปแผน @ห้อง 3 !ด่วน', 'warning');
      if (inp) inp.focus();
      return;
    }

    const parsed = this._parseOmniboxInput(rawText, perms);
    if (!parsed.title) {
      NEXUS.UI.toast('กรุณาระบุชื่องานหรือหัวข้อนัดหมายด้วยครับ', 'warning');
      if (inp) inp.focus();
      return;
    }

    const doCalendar = parsed.mode === 'both' || parsed.mode === 'calendar';
    const doChecklist = parsed.mode === 'both' || parsed.mode === 'checklist';

    this._omniSubmitting = true;
    const btnSub = document.getElementById('btnHomeOmniSubmit');
    if (btnSub) btnSub.disabled = true;

    const results = [];
    try {
      if (doCalendar) {
        NEXUS.UI.showLoading('กำลังบันทึกนัดหมายลง Google Calendar...');
        const dateYmd = parsed.dateYmd || this._todayYmd();
        const colorKey = parsed.priority === 'urgent'
          ? 'red'
          : (parsed.priority === 'high' ? 'orange' : (parsed.category === 'personal' ? 'green' : 'blue'));

        const calRes = await NEXUS.API.call('cal_event_save', {
          title: parsed.title,
          date: dateYmd,
          endDate: dateYmd,
          allDay: !parsed.hasTime,
          startTime: parsed.startTime,
          endTime: parsed.endTime,
          location: parsed.location || '',
          description: 'สร้างด่วนจาก NEXUS Natural Omnibox',
          category: parsed.category || 'work',
          colorKey,
          reminderMinutes: 15
        });

        if (calRes && calRes.ok && calRes.event) {
          results.push('ปฏิทิน');
          if (dateYmd === this._todayYmd()) {
            const cur = this._getTodayCalendarData();
            const nextEvents = [...(cur.events || []), calRes.event].sort((a, b) => (a.startMs || 0) - (b.startMs || 0));
            NEXUS.STATE.calendarToday = Object.assign({}, cur, {
              date: dateYmd,
              events: nextEvents,
              count: nextEvents.length
            });
            this._updateTodayCalendarDom();
            this._ensureTodayCalendarLoaded(true);
          }
        }
      }

      if (doChecklist) {
        const taskLabelParts = [parsed.title];
        if (parsed.hasTime) taskLabelParts.push(`(${parsed.startTime})`);
        if (parsed.location) taskLabelParts.push(`@${parsed.location}`);

        const newTask = {
          id: 'cl_' + Date.now() + '_' + Math.floor(Math.random() * 1000),
          text: taskLabelParts.join(' '),
          done: false,
          priority: parsed.priority,
          dueDate: parsed.dateYmd || '',
          createdAt: new Date().toISOString()
        };

        const list = [...this._getChecklist()];
        list.unshift(newTask);
        await this._saveChecklist(list);
        results.push('Checklist');
      }

      this._omniText = '';
      this._omniModeOverride = '';
      this._omniShowExamples = false;
      if (inp) inp.value = '';
      const previewHost = document.getElementById('homeOmniboxPreviewHost');
      const btnClear = document.getElementById('btnHomeOmniClear');
      const btnToggleEx = document.getElementById('btnHomeOmniToggleEx');
      const submitLabel = document.getElementById('homeOmniSubmitLabel');
      const emptyParsed = this._parseOmniboxInput('', perms);
      if (btnClear) btnClear.classList.add('hidden');
      if (btnToggleEx) {
        btnToggleEx.classList.remove('hidden');
        btnToggleEx.classList.remove('active');
      }
      if (submitLabel) submitLabel.textContent = emptyParsed.submitLabel;
      if (previewHost) previewHost.innerHTML = '';

      this._haptic();
      this._updateCommandHeroStatusDom();
      NEXUS.UI.toast(`บันทึก "${parsed.title}" ลง ${results.join(' + ')} เรียบร้อยแล้ว`, 'success');
    } catch (err) {
      NEXUS.UI.toast(err.message || 'ไม่สามารถบันทึกคำสั่งได้', 'error');
    } finally {
      this._omniSubmitting = false;
      if (btnSub) btnSub.disabled = false;
      NEXUS.UI.hideLoading();
    }
  },

  /* ==================== 2. วิดเจ็ต "ปฏิทินวันนี้" (Vertical Time-Rail) + อัปเดตเฉพาะจุด ==================== */

  _renderTodayCalendarCard(events, isImp) {
    return `
      <section class="nx-card" id="homeTodayCalSection">
        ${this._renderTodayCalendarInnerHtml(events, isImp)}
      </section>
    `;
  },

  _renderTodayCalendarInnerHtml(events, isImp) {
    const esc = NEXUS.UI.escapeHtml;
    const list = events.slice(0, 5);
    const nowMin = this._getNowMinutes();

    const getCatStyle = (cat, colorKey) => {
      if (cat === 'personal' || colorKey === 'green') {
        return { rail: '#16a34a', bg: 'rgba(22,163,74,0.12)', text: '#15803d' };
      }
      if (colorKey === 'orange') {
        return { rail: '#ea580c', bg: 'rgba(234,88,12,0.12)', text: '#c2410c' };
      }
      if (cat === 'other' || colorKey === 'purple') {
        return { rail: '#7c3aed', bg: 'rgba(124,58,237,0.12)', text: '#6d28d9' };
      }
      if (colorKey === 'red') {
        return { rail: '#dc2626', bg: 'rgba(220,38,38,0.12)', text: '#b91c1c' };
      }
      return { rail: '#1d4ed8', bg: 'rgba(37,99,235,0.12)', text: '#1d4ed8' };
    };

    let highlightId = '';
    let highlightLabel = '';
    for (const ev of list) {
      if (ev.allDay) continue;
      const st = this._parseHmToMin(ev.startTime);
      const en = this._parseHmToMin(ev.endTime);
      if (st != null && en != null && nowMin >= st && nowMin < en) {
        highlightId = ev.id;
        highlightLabel = 'ตอนนี้';
        break;
      }
      if (st != null && st > nowMin && !highlightId) {
        highlightId = ev.id;
        highlightLabel = 'ถัดไป';
      }
    }

    return `
      <div class="nx-card-head">
        <div class="nx-card-title-group">
          <span class="nx-title-ico ico-gold"><i data-lucide="calendar-days"></i></span>
          <h3 class="nx-card-title">ปฏิทินวันนี้</h3>
          <span class="nx-count-pill">${events.length}</span>
          ${this._calTodayFetching ? `<span class="text-xs text-muted">กำลังซิงก์...</span>` : ''}
        </div>
        <div class="nx-head-actions">
          ${!isImp ? `
            <button type="button" id="btnHomeQuickAddEvent" class="nx-soft-btn">
              <i data-lucide="plus"></i> นัดใหม่
            </button>
          ` : ''}
          <button type="button" class="nx-link-btn" data-home-nav="calendar">
            ดูทั้งหมด <i data-lucide="chevron-right"></i>
          </button>
        </div>
      </div>

      ${list.length === 0 ? `
        <div class="nx-empty-inline">
          <div class="nx-empty-inline-left">
            <span class="nx-empty-ico"><i data-lucide="calendar-check"></i></span>
            <div>
              <div class="nx-empty-title">${this._calTodayFetching ? 'กำลังดึงตารางนัดหมายจาก Google Calendar...' : 'วันนี้ยังไม่มีนัดหมายในตาราง'}</div>
              <div class="text-xs text-muted">จัดการตารางงานและซิงก์แจ้งเตือน 2 ทางกับ Google Calendar</div>
            </div>
          </div>
          ${!isImp ? `
            <button type="button" id="btnHomeEmptyAddEvent" class="btn btn-primary btn-sm">
              <i data-lucide="calendar-plus"></i> เพิ่มนัดหมาย
            </button>
          ` : ''}
        </div>
      ` : `
        <div class="nx-timerail-list">
          ${list.map(ev => {
            const st = getCatStyle(ev.category, ev.colorKey);
            const isHighlighted = ev.id && ev.id === highlightId;
            return `
              <button type="button" class="nx-timerail-row ${isHighlighted ? 'is-featured' : ''}" data-home-cal-ev="${esc(ev.id)}">
                <div class="nx-tr-time">
                  ${ev.allDay
                    ? `<span class="nx-tr-allday">ทั้งวัน</span>`
                    : `<strong class="nx-tr-start">${esc(ev.startTime || '--:--')}</strong><span class="nx-tr-end">${esc(ev.endTime || '')}</span>`
                  }
                </div>

                <span class="nx-tr-rail" style="background:${st.rail};"></span>

                <div class="nx-tr-body">
                  <div class="nx-tr-title-row">
                    <span class="nx-tr-title">${esc(ev.title || 'นัดหมาย')}</span>
                    ${isHighlighted ? `<span class="nx-tr-now-chip">${esc(highlightLabel)}</span>` : ''}
                  </div>
                  ${ev.location ? `
                    <div class="nx-tr-loc">
                      <i data-lucide="map-pin"></i>
                      <span>${esc(ev.location)}</span>
                    </div>
                  ` : ''}
                </div>

                <span class="nx-soft-pill" style="background:${st.bg};color:${st.text};">${esc(ev.categoryLabel || 'งาน')}</span>
              </button>
            `;
          }).join('')}

          ${events.length > 5 ? `
            <button type="button" class="nx-list-more-btn" data-home-nav="calendar">
              ดูเพิ่มอีก ${events.length - 5} นัดหมายวันนี้ →
            </button>
          ` : ''}
        </div>
      `}
    `;
  },

  _bindTodayCalendarEvents(scopeEl, todayEvents) {
    if (!scopeEl) return;

    ['#btnHomeQuickAddEvent', '#btnHomeEmptyAddEvent'].forEach(sel => {
      const btn = scopeEl.querySelector(sel);
      if (btn) {
        btn.addEventListener('click', () => {
          if (NEXUS.MOD_CALENDAR) NEXUS.MOD_CALENDAR.openEventModal(null, { date: this._todayYmd() });
          else NEXUS.APP.navigate('calendar');
        });
      }
    });

    scopeEl.querySelectorAll('[data-home-cal-ev]').forEach(btn => {
      btn.addEventListener('click', () => {
        const id = btn.getAttribute('data-home-cal-ev');
        const ev = (todayEvents || []).find(x => x.id === id);
        if (ev && NEXUS.MOD_CALENDAR) {
          NEXUS.MOD_CALENDAR.openEventModal(ev);
        } else {
          NEXUS.APP.navigate('calendar');
        }
      });
    });

    scopeEl.querySelectorAll('[data-home-nav]').forEach(el => {
      el.addEventListener('click', () => {
        const target = el.getAttribute('data-home-nav');
        if (target) NEXUS.APP.navigate(target);
      });
    });
  },

  _updateTodayCalendarDom() {
    if (NEXUS.STATE.activeTab !== 'home') return;

    const calToday = this._getTodayCalendarData();
    const todayEvents = Array.isArray(calToday.events) ? calToday.events : [];

    this._updateCommandHeroStatusDom();

    if (NEXUS.APP && typeof NEXUS.APP.updateGlobalNotifBadge === 'function') {
      NEXUS.APP.updateGlobalNotifBadge();
    }

    const sec = document.getElementById('homeTodayCalSection');
    if (sec) {
      const isImp = NEXUS.AUTH && NEXUS.AUTH.isImpersonating();
      sec.innerHTML = this._renderTodayCalendarInnerHtml(todayEvents, isImp);
      this._bindTodayCalendarEvents(sec, todayEvents);
      if (window.lucide) window.lucide.createIcons({ nodes: [sec] });
    }
  },

  /* ==================== 3. Quick Capture Bar (Segmented Control) ==================== */

  _renderQuickCaptureWidget(targets, isImp) {
    const esc = NEXUS.UI.escapeHtml;
    const active = targets.find(t => t.key === this._captureTarget) || targets[0];
    const isDesktop = typeof window !== 'undefined' && window.innerWidth > 900;
    const isExpanded = isDesktop || this._captureExpanded || Boolean(this._captureText.trim());
    const showTitleInput = isExpanded && (active.key === 'note' || active.key === 'vault');
    const isUrl = /^https?:\/\//i.test(this._captureText.trim());

    return `
      <section class="nx-card nx-widget-card" id="homeQuickCaptureCard">
        <div class="nx-card-head">
          <div class="nx-card-title-group">
            <span class="nx-title-ico ico-gold"><i data-lucide="zap"></i></span>
            <h3 class="nx-card-title">บันทึกด่วน</h3>
          </div>
          <div class="nx-head-actions">
            ${!isDesktop ? `
              <button type="button" id="btnQcToggleExpand" class="btn-icon-sm" title="${isExpanded ? 'พับเก็บ' : 'ขยายช่องพิมพ์'}">
                <i data-lucide="${isExpanded ? 'chevron-up' : 'chevron-down'}"></i>
              </button>
            ` : `<span class="nx-subtle-hint">Ctrl+Enter ส่งทันที</span>`}
          </div>
        </div>

        <div class="nx-seg-control" id="qcTargetPills" role="tablist">
          ${targets.map(t => `
            <button type="button" class="nx-seg-btn ${t.key === active.key ? 'active' : ''}" data-qc-target="${t.key}" role="tab" aria-selected="${t.key === active.key ? 'true' : 'false'}">
              <i data-lucide="${t.icon}"></i>
              <span>${esc(t.label)}</span>
            </button>
          `).join('')}
        </div>

        <form id="qcCaptureForm" class="nx-qc-form">
          ${!isExpanded ? `
            <input
              type="text"
              id="qcCompactTriggerInput"
              class="nx-clean-input"
              placeholder="${esc(active.placeholder)}"
              readonly
              style="cursor:text;"
            />
          ` : `
            <div id="qcTitleWrap" class="${showTitleInput ? '' : 'hidden'}">
              <input
                type="text"
                id="qcTitleInput"
                class="nx-clean-input"
                value="${esc(this._captureTitle)}"
                placeholder="${active.key === 'vault' ? 'ชื่อลิงก์/เอกสาร (เว้นว่าง = อัตโนมัติ)' : 'หัวข้อโน้ต (เว้นว่าง = ดึงจากบรรทัดแรก)'}"
                autocomplete="off"
              />
            </div>

            <textarea
              id="qcBodyInput"
              class="nx-clean-textarea font-doc"
              rows="3"
              placeholder="${esc(active.placeholder)}"
            >${esc(this._captureText)}</textarea>

            <div class="nx-qc-foot">
              <div>
                ${isUrl && NEXUS.RBAC.canAccessTool('qr_bridge') ? `
                  <button type="button" id="btnQcOpenQr" class="nx-soft-btn">
                    <i data-lucide="qr-code"></i> ส่งเข้า QR Bridge
                  </button>
                ` : ''}
              </div>

              <div style="display:flex;gap:6px;">
                <button type="button" id="btnQcClear" class="btn btn-ghost btn-sm" style="color:var(--text-muted);">ล้าง</button>
                <button type="submit" id="btnQcSubmit" class="btn btn-primary btn-sm" ${isImp ? 'disabled' : ''}>
                  <i data-lucide="send"></i> <span id="qcSubmitLabel">${esc(active.actionLabel)}</span>
                </button>
              </div>
            </div>
          `}
        </form>
      </section>
    `;
  },

  /* ==================== 4. Agile Interactive Checklist ==================== */

  _renderInteractiveChecklistWidget(items, isImp, canCalendar) {
    const total = items.length;
    const doneCount = items.filter(x => x.done).length;
    const pendingCount = total - doneCount;
    const urgentPending = items.filter(x => !x.done && x.priority === 'urgent').length;
    const pct = total > 0 ? Math.round((doneCount / total) * 100) : 0;
    const radius = 24;
    const circumference = 2 * Math.PI * radius;
    const dashOffset = circumference - (pct / 100) * circumference;
    const isComplete = total > 0 && pendingCount === 0;

    return `
      <section class="nx-card nx-widget-card" id="homeChecklistCard">
        <div class="nx-card-head">
          <div style="display:flex;align-items:center;gap:11px;min-width:0;">
            <div class="nx-ring-wrap">
              <svg class="nx-ring-svg" viewBox="0 0 60 60">
                <defs>
                  <linearGradient id="nxClRingGrad" x1="0%" y1="0%" x2="100%" y2="100%">
                    <stop offset="0%" stop-color="#d97706" />
                    <stop offset="55%" stop-color="#f59e0b" />
                    <stop offset="100%" stop-color="#16a34a" />
                  </linearGradient>
                </defs>
                <circle class="nx-ring-track" cx="30" cy="30" r="${radius}" />
                <circle
                  id="homeClRingCircle"
                  class="nx-ring-progress ${isComplete ? 'is-complete' : ''}"
                  cx="30"
                  cy="30"
                  r="${radius}"
                  stroke="url(#nxClRingGrad)"
                  stroke-dasharray="${circumference.toFixed(2)}"
                  stroke-dashoffset="${dashOffset.toFixed(2)}"
                />
              </svg>
              <span class="nx-ring-pct" id="homeClRingPct">${pct}%</span>
            </div>

            <div style="min-width:0;">
              <h3 class="nx-card-title">งานที่ต้องทำ</h3>
              <div class="text-xs text-muted" id="homeClSubtitle" style="margin-top:2px;">
                ${this._isSavingChecklist
                  ? 'กำลังซิงก์ขึ้น Google Sheets...'
                  : (isComplete
                      ? '🎉 เคลียร์ครบทุกงานแล้ว!'
                      : `ค้างทำ ${pendingCount}${urgentPending > 0 ? ` (ด่วน ${urgentPending})` : ''} • เสร็จ ${doneCount}/${total}`)}
              </div>
            </div>
          </div>

          <div class="nx-head-actions">
            ${total > 0 ? `
              <button type="button" id="btnHomeClCopyLine" class="nx-soft-btn" title="คัดลอกสรุปสถานะงานส่ง LINE">
                <i data-lucide="clipboard-list"></i> สรุป LINE
              </button>
            ` : ''}
            <button type="button" class="nx-link-btn" data-home-tool="checklist">
              เต็มจอ <i data-lucide="chevron-right"></i>
            </button>
          </div>
        </div>

        <form id="homeClAddForm" class="nx-cl-add-row" autocomplete="off">
          <input
            type="text"
            id="homeClNewInput"
            class="nx-clean-input"
            placeholder="พิมพ์งานใหม่ (ใส่ !ด่วน หรือ @วันนี้ ได้) แล้วกด Enter..."
            ${isImp ? 'disabled' : ''}
          />
          <button type="submit" class="btn btn-primary btn-sm" ${isImp ? 'disabled' : ''} style="flex-shrink:0;">
            <i data-lucide="plus"></i> เพิ่ม
          </button>
        </form>

        <div class="nx-cl-toolbar">
          <div class="nx-seg-mini" id="homeClFilterTabs">
            <button type="button" class="nx-seg-mini-btn ${this._checklistFilter === 'pending' ? 'active' : ''}" data-hcl-filter="pending">ค้างทำ (${pendingCount})</button>
            <button type="button" class="nx-seg-mini-btn ${this._checklistFilter === 'all' ? 'active' : ''}" data-hcl-filter="all">ทั้งหมด (${total})</button>
          </div>
          <button
            type="button"
            id="btnHomeClClearDone"
            class="nx-danger-link ${doneCount > 0 && !isImp ? '' : 'hidden'}"
          >
            ล้างที่เสร็จ (${doneCount})
          </button>
        </div>

        <div id="homeClListWrap" class="nx-hairline-list nx-cl-scroll">
          ${this._renderChecklistRowsHtml(items, isImp, canCalendar)}
        </div>
      </section>
    `;
  },

  _renderChecklistRowsHtml(allItems, isImp, canCalendar = NEXUS.RBAC.canAccessApp('calendar')) {
    const esc = NEXUS.UI.escapeHtml;
    const filtered = this._sortChecklistItems(
      this._checklistFilter === 'pending' ? allItems.filter(x => !x.done) : allItems
    );

    if (filtered.length === 0) {
      return `
        <div class="nx-empty-mini">
          ${allItems.length === 0 ? 'ยังไม่มีรายการงานวันนี้ พิมพ์เพิ่มด้านบนได้เลย (ลองพิมพ์ !ด่วน หรือ @วันนี้)' : '🎉 ไม่มีงานค้างทำแล้ว'}
        </div>
      `;
    }

    const visibleList = filtered.slice(0, 12);
    const todayYmd = this._todayYmd();
    const tomorrowYmd = this._offsetYmd(1);

    const rowsHtml = visibleList.map(it => {
      if (!isImp && this._editingTaskId && this._editingTaskId === it.id) {
        const curPrio = this._editDraftPriority || it.priority || 'normal';
        const curDue = this._editDraftDueDate != null ? this._editDraftDueDate : (it.dueDate || '');
        return `
          <div class="nx-cl-inline-editor" data-hcl-editor="${esc(it.id)}">
            <input
              type="text"
              id="homeClEditInput"
              class="nx-clean-input"
              value="${esc(it.text)}"
              placeholder="แก้ไขชื่องาน..."
              autocomplete="off"
            />
            <div class="nx-cl-edit-bar">
              <div class="nx-cl-edit-group" aria-label="ระดับความสำคัญ">
                <button type="button" class="nx-cl-chip ${curPrio === 'normal' ? 'active' : ''}" data-hcl-edit-prio="normal">ทั่วไป</button>
                <button type="button" class="nx-cl-chip chip-high ${curPrio === 'high' ? 'active' : ''}" data-hcl-edit-prio="high">สำคัญ</button>
                <button type="button" class="nx-cl-chip chip-urgent ${curPrio === 'urgent' ? 'active' : ''}" data-hcl-edit-prio="urgent">ด่วนมาก</button>
              </div>
              <div class="nx-cl-edit-group" aria-label="วันครบกำหนด">
                <button type="button" class="nx-cl-chip ${curDue === todayYmd ? 'active' : ''}" data-hcl-edit-due="${todayYmd}">วันนี้</button>
                <button type="button" class="nx-cl-chip ${curDue === tomorrowYmd ? 'active' : ''}" data-hcl-edit-due="${tomorrowYmd}">พรุ่งนี้</button>
                <input type="date" id="homeClEditDate" class="nx-cl-date-input" value="${esc(curDue)}" title="เลือกวันส่ง" />
                ${curDue ? `<button type="button" class="nx-cl-chip" data-hcl-edit-due="" title="ล้างวันส่ง">ไม่ระบุ</button>` : ''}
              </div>
            </div>
            <div class="nx-cl-edit-actions">
              <button type="button" id="btnHomeClEditCancel" class="btn btn-ghost btn-sm">ยกเลิก</button>
              <button type="button" id="btnHomeClEditSave" class="btn btn-primary btn-sm">
                <i data-lucide="check"></i> บันทึก
              </button>
            </div>
          </div>
        `;
      }

      const prio = it.priority || 'normal';
      const prioLabel = (this.PRIORITY_META[prio] && this.PRIORITY_META[prio].label) || 'ทั่วไป';
      const dueBadge = this._getTaskDueBadge(it.dueDate, it.done);

      return `
        <div class="nx-cl-row ${it.done ? 'is-done' : ''} prio-${prio}">
          <label class="nx-cl-chk-wrap" title="${it.done ? 'ติ๊กกลับเป็นค้างทำ' : 'ติ๊กเสร็จงาน'}">
            <input type="checkbox" class="nx-cl-native-chk" data-hcl-toggle="${esc(it.id)}" ${it.done ? 'checked' : ''} ${isImp ? 'disabled' : ''} />
            <span class="nx-cl-check" aria-hidden="true">
              <i data-lucide="check"></i>
            </span>
          </label>

          <button
            type="button"
            class="nx-cl-prio-btn prio-${prio}"
            data-hcl-prio="${esc(it.id)}"
            title="ความสำคัญ: ${esc(prioLabel)} (แตะเพื่อสลับระดับ)"
            aria-label="สลับระดับความสำคัญ"
            ${isImp ? 'disabled' : ''}
          ></button>

          <div class="nx-cl-main" ${!isImp ? `data-hcl-dbl-edit="${esc(it.id)}" title="ดับเบิลคลิกเพื่อแก้ไขด่วน"` : ''}>
            <div class="nx-cl-text">${esc(it.text)}</div>
            ${(prio !== 'normal' || dueBadge) ? `
              <div class="nx-cl-meta-row">
                ${prio === 'urgent' ? `<span class="nx-cl-pill pill-urgent">ด่วนมาก</span>` : ''}
                ${prio === 'high' ? `<span class="nx-cl-pill pill-high">สำคัญ</span>` : ''}
                ${dueBadge ? `<span class="nx-cl-pill ${dueBadge.cls}"><i data-lucide="calendar"></i> ${esc(dueBadge.label)}</span>` : ''}
              </div>
            ` : ''}
          </div>

          <div class="nx-cl-actions">
            ${!isImp ? `
              <button type="button" class="nx-row-act-btn" data-hcl-edit="${esc(it.id)}" title="แก้ไขงาน / ตั้งวันส่ง" aria-label="แก้ไขงาน">
                <i data-lucide="pencil"></i>
              </button>
            ` : ''}
            ${canCalendar && !isImp ? `
              <button type="button" class="nx-row-act-btn act-cal" data-hcl-cal="${esc(it.id)}" title="โยนงานเข้า Google Calendar" aria-label="เพิ่มเข้าปฏิทิน">
                <i data-lucide="calendar-plus"></i>
              </button>
            ` : ''}
            ${!isImp ? `
              <button type="button" class="nx-row-del-btn" data-hcl-del="${esc(it.id)}" title="ลบรายการนี้" aria-label="ลบรายการนี้">
                <i data-lucide="trash-2"></i>
              </button>
            ` : ''}
          </div>
        </div>
      `;
    }).join('');

    const moreHtml = filtered.length > 12
      ? `<button type="button" class="nx-list-more-btn" data-home-tool="checklist">ดูเพิ่มอีก ${filtered.length - 12} รายการในหน้าเต็มจอ →</button>`
      : '';

    return rowsHtml + moreHtml;
  },

  /* ==================== 5. สมุดโน้ตล่าสุด, คลังเอกสารล่าสุด, และศูนย์รวมระบบงานด่วนโฉมใหม่ (v8.2) ==================== */

  _renderNotesHomeCard(allNotes, isImp) {
    const esc = NEXUS.UI.escapeHtml;
    const list = allNotes.slice(0, 4);
    const colorMeta = (NEXUS.MOD_NOTES && NEXUS.MOD_NOTES.COLOR_META) ? NEXUS.MOD_NOTES.COLOR_META : {};

    return `
      <section class="nx-card nx-widget-card">
        <div class="nx-card-head">
          <div class="nx-card-title-group">
            <span class="nx-title-ico ico-teal"><i data-lucide="notebook-pen"></i></span>
            <h3 class="nx-card-title">สมุดโน้ตล่าสุด</h3>
            <span class="nx-count-pill">${allNotes.length}</span>
          </div>
          <div class="nx-head-actions">
            ${!isImp ? `<button type="button" id="btnHomeCardAddNote" class="nx-soft-btn" title="จดโน้ตใหม่"><i data-lucide="plus"></i></button>` : ''}
            <button type="button" class="nx-link-btn" data-home-nav="notes">ทั้งหมด <i data-lucide="chevron-right"></i></button>
          </div>
        </div>

        ${list.length === 0 ? `
          <div class="nx-empty-mini">ยังไม่มีบันทึกในสมุดโน้ต</div>
        ` : `
          <div class="nx-hairline-list">
            ${list.map(n => {
              const dot = (colorMeta[n.color] && colorMeta[n.color].dot) ? colorMeta[n.color].dot : '#0f766e';
              const isShared = n.visibility === 'shared';
              return `
                <button type="button" class="nx-list-row" data-home-note="${esc(n.id)}">
                  <span class="nx-row-ico" style="background:${dot}18;color:${dot};">
                    <i data-lucide="file-pen-line"></i>
                  </span>
                  <div class="nx-row-body">
                    <div class="nx-row-title">${n.pinned ? '📌 ' : ''}${esc(n.title || 'บันทึกไม่มีชื่อ')}</div>
                    <div class="nx-row-meta">${esc(n.category || 'ทั่วไป')} • ${esc(NEXUS.UI.formatDateTH(n.updatedAt))}</div>
                  </div>
                  <span class="nx-soft-pill ${isShared ? 'pill-info' : 'pill-muted'}">${isShared ? 'แชร์' : 'ส่วนตัว'}</span>
                </button>
              `;
            }).join('')}
          </div>
        `}
      </section>
    `;
  },

  _renderVaultHomeCard(allVault, isImp) {
    const esc = NEXUS.UI.escapeHtml;
    const list = allVault.slice(0, 4);

    return `
      <section class="nx-card nx-widget-card">
        <div class="nx-card-head">
          <div class="nx-card-title-group">
            <span class="nx-title-ico ico-navy"><i data-lucide="folder-kanban"></i></span>
            <h3 class="nx-card-title">คลังเอกสารล่าสุด</h3>
            <span class="nx-count-pill">${allVault.length}</span>
          </div>
          <div class="nx-head-actions">
            ${!isImp ? `<button type="button" id="btnHomeCardAddVault" class="nx-soft-btn" title="เพิ่มเอกสาร/ลิงก์"><i data-lucide="plus"></i></button>` : ''}
            <button type="button" class="nx-link-btn" data-home-nav="vault">ทั้งหมด <i data-lucide="chevron-right"></i></button>
          </div>
        </div>

        ${list.length === 0 ? `
          <div class="nx-empty-mini">ยังไม่มีรายการในคลังเอกสาร</div>
        ` : `
          <div class="nx-hairline-list">
            ${list.map(v => {
              const tm = this._getVaultTypeMeta(v);
              const thumb = this._resolveVaultThumb(v);
              return `
                <button type="button" class="nx-list-row" data-home-vault="${esc(v.id)}">
                  <span class="nx-row-thumb" style="background:${tm.bg};color:${tm.color};">
                    <i data-lucide="${tm.icon}"></i>
                    ${thumb ? `
                      <img
                        src="${esc(thumb.src)}"
                        alt=""
                        loading="lazy"
                        referrerpolicy="no-referrer"
                        data-nx-preview-img="1"
                        style="${thumb.isFavicon ? 'object-fit:contain;padding:8px;background:#ffffff;' : (thumb.isPhoto ? 'object-position:center center;' : 'object-position:center top;')}"
                      />
                    ` : ''}
                  </span>
                  <div class="nx-row-body">
                    <div class="nx-row-title">${v.pinned ? '📌 ' : ''}${esc(v.title || 'ไม่มีชื่อ')}</div>
                    <div class="nx-row-meta">${esc(v.category || 'ทั่วไป')} • ${esc(NEXUS.UI.formatDateTH(v.updatedAt))}</div>
                  </div>
                  <span class="nx-soft-pill" style="background:${tm.bg};color:${tm.color};">${tm.label}</span>
                </button>
              `;
            }).join('')}
          </div>
        `}
      </section>
    `;
  },

  /* -------------------- 5.1 ศูนย์รวมระบบงานด่วนโฉมใหม่ (แยกหมวดหมู่ + ไอคอนสวยไม่ซ้ำ + อ่านชื่อเต็ม) -------------------- */

  _renderPortalHomeCard(allPortal, isImp = false) {
    return `
      <section class="nx-card" id="homePortalSection">
        ${this._renderPortalHomeCardInnerHtml(allPortal, isImp)}
      </section>
    `;
  },

  _renderPortalHomeCardInnerHtml(allPortal, isImp) {
    const esc = NEXUS.UI.escapeHtml;
    const list = Array.isArray(allPortal) ? allPortal : [];

    // จัดกลุ่มรายการตามหมวดหมู่ (เก็บเฉพาะหมวดที่มีข้อมูลจริง)
    const catMap = new Map();
    list.forEach(pt => {
      const cat = String(pt.category || 'ระบบงานทั่วไป').trim() || 'ระบบงานทั่วไป';
      if (!catMap.has(cat)) catMap.set(cat, []);
      catMap.get(cat).push(pt);
    });

    const categories = Array.from(catMap.keys()).sort((a, b) => {
      // ให้ Dashboard ขึ้นก่อน ตามด้วย Site แล้วเรียงตามตัวอักษร
      const rankOf = (s) => {
        const l = s.toLowerCase();
        if (l.includes('dashboard') || l.includes('แดชบอร์ด') || l.includes('รายงาน')) return 0;
        if (l.includes('site') || l.includes('เว็บ')) return 1;
        return 2;
      };
      const ra = rankOf(a);
      const rb = rankOf(b);
      if (ra !== rb) return ra - rb;
      return a.localeCompare(b, 'th');
    });

    if (this._portalCatFilter !== 'all' && !catMap.has(this._portalCatFilter)) {
      this._portalCatFilter = 'all';
    }

    const canQr = NEXUS.RBAC && NEXUS.RBAC.canAccessTool('qr_bridge');
    const activeGroups = this._portalCatFilter === 'all'
      ? categories
      : [this._portalCatFilter];

    return `
      <div class="nx-card-head">
        <div class="nx-card-title-group">
          <span class="nx-title-ico ico-indigo"><i data-lucide="globe"></i></span>
          <h3 class="nx-card-title">ศูนย์รวมระบบงานด่วน</h3>
          <span class="nx-count-pill">${list.length}</span>
        </div>
        <div class="nx-head-actions">
          ${!isImp ? `
            <button type="button" id="btnHomeCardAddPortal" class="nx-soft-btn" title="เพิ่มเว็บไซต์หรือระบบงานใหม่">
              <i data-lucide="plus"></i><span class="nx-pt-add-lbl">เพิ่มระบบ</span>
            </button>
          ` : ''}
          <button type="button" class="nx-link-btn" data-home-nav="portal">
            <span><span class="nx-pt-all-prefix">จัดการ</span>ทั้งหมด</span> <i data-lucide="chevron-right"></i>
          </button>
        </div>
      </div>

      ${list.length === 0 ? `
        <div class="nx-empty-mini">ยังไม่มีเว็บไซต์ในศูนย์รวมระบบ</div>
      ` : `
        <!-- แถบแท็บเลือกหมวดหมู่ (แสดงเมื่อมีมากกว่า 1 หมวดหมู่) -->
        ${categories.length > 1 ? `
          <div class="nx-pt-filter-bar" id="homePortalCatTabs" role="tablist" aria-label="กรองหมวดหมู่ระบบงาน">
            <button
              type="button"
              class="nx-pt-tab ${this._portalCatFilter === 'all' ? 'active' : ''}"
              data-hpt-cat="all"
              role="tab"
              aria-selected="${this._portalCatFilter === 'all' ? 'true' : 'false'}"
            >
              <span>ทั้งหมด</span>
              <span class="nx-pt-tab-cnt">${list.length}</span>
            </button>

            ${categories.map(cat => {
              const cm = this._getPortalCategoryTheme(cat);
              const cnt = catMap.get(cat).length;
              const isAct = this._portalCatFilter === cat;
              return `
                <button
                  type="button"
                  class="nx-pt-tab ${isAct ? 'active' : ''}"
                  data-hpt-cat="${esc(cat)}"
                  role="tab"
                  aria-selected="${isAct ? 'true' : 'false'}"
                >
                  <span class="nx-pt-tab-dot" style="background:${cm.color};"></span>
                  <span>${esc(cat)}</span>
                  <span class="nx-pt-tab-cnt">${cnt}</span>
                </button>
              `;
            }).join('')}
          </div>
        ` : ''}

        <!-- แสดงผลแยกตามหมวดหมู่ชัดเจน -->
        <div class="nx-pt-groups-stack">
          ${activeGroups.map(cat => {
            const groupItems = catMap.get(cat) || [];
            const cm = this._getPortalCategoryTheme(cat);
            const showGroupHeader = this._portalCatFilter === 'all' && categories.length > 1;

            return `
              <div class="nx-pt-group">
                ${showGroupHeader ? `
                  <div class="nx-pt-group-head">
                    <span class="nx-pt-group-badge" style="--grp-bg:${cm.softBg};--grp-color:${cm.color};">
                      <i data-lucide="${cm.icon}"></i>
                      <span>${esc(cat)}</span>
                      <span>(${groupItems.length})</span>
                    </span>
                    <span class="nx-pt-group-line" aria-hidden="true"></span>
                  </div>
                ` : ''}

                <div class="nx-pt-grid">
                  ${groupItems.map(pt => this._renderSinglePortalCardHtml(pt, cm, canQr, esc)).join('')}
                </div>
              </div>
            `;
          }).join('')}
        </div>
      `}
    `;
  },

  _renderSinglePortalCardHtml(pt, catTheme, canQr, esc) {
    const brand = this._resolvePortalVisual(pt, catTheme);
    const subtitle = String(pt.desc || '').trim() || brand.hostLabel || String(pt.category || 'ระบบงาน');

    return `
      <div
        class="nx-pt-card"
        role="button"
        tabindex="0"
        data-home-portal="${esc(pt.id)}"
        style="--pt-accent:${esc(brand.accent)};--pt-grad:${esc(brand.gradient)};--pt-glow:${esc(brand.glow)};"
        title="เปิดระบบ: ${esc(pt.title)}${pt.url ? ' (' + esc(pt.url) + ')' : ''}"
      >
        <span class="nx-pt-tile ${brand.faviconUrl ? 'has-real-fav' : ''}">
          <i data-lucide="${esc(brand.icon)}"></i>
          ${brand.faviconUrl ? `
            <img
              class="nx-pt-tile-img"
              src="${esc(brand.faviconUrl)}"
              alt=""
              loading="lazy"
              referrerpolicy="no-referrer"
              data-nx-preview-img="1"
            />
          ` : ''}
        </span>

        <div class="nx-pt-body">
          <div class="nx-pt-title-row">
            <span class="nx-pt-title">${esc(pt.title || 'ระบบงาน')}</span>
            ${pt.pinned ? `<span class="nx-pt-pin" title="ปักหมุด"><i data-lucide="pin"></i></span>` : ''}
          </div>
          <div class="nx-pt-sub">${esc(subtitle)}</div>
        </div>

        <div class="nx-pt-right">
          <i data-lucide="arrow-up-right" class="nx-pt-launch-arrow"></i>
          ${pt.url ? `
            <div class="nx-pt-quick-acts">
              <button type="button" class="nx-pt-mini-btn" data-hpt-copy="${esc(pt.url)}" title="คัดลอกลิงก์ระบบนี้" aria-label="คัดลอกลิงก์">
                <i data-lucide="copy"></i>
              </button>
              ${canQr ? `
                <button type="button" class="nx-pt-mini-btn" data-hpt-qr="${esc(pt.url)}" title="เปิด QR Code" aria-label="เปิด QR Code">
                  <i data-lucide="qr-code"></i>
                </button>
              ` : ''}
            </div>
          ` : ''}
        </div>
      </div>
    `;
  },

  _getPortalCategoryTheme(catName) {
    const c = String(catName || '').toLowerCase();
    if (c.includes('dashboard') || c.includes('แดชบอร์ด') || c.includes('สถิติ') || c.includes('รายงาน')) {
      return { color: '#1d4ed8', softBg: 'rgba(29, 78, 216, 0.11)', icon: 'bar-chart-3', gradEnd: '#091733' };
    }
    if (c.includes('site') || c.includes('เว็บ') || c.includes('knowledge') || c.includes('ความรู้')) {
      return { color: '#0f766e', softBg: 'rgba(15, 118, 110, 0.11)', icon: 'layout-template', gradEnd: '#064e3b' };
    }
    if (c.includes('form') || c.includes('ฟอร์ม') || c.includes('เอกสาร')) {
      return { color: '#b45309', softBg: 'rgba(180, 83, 9, 0.12)', icon: 'file-spreadsheet', gradEnd: '#78350f' };
    }
    if (c.includes('tool') || c.includes('เครื่องมือ') || c.includes('ระบบ')) {
      return { color: '#4338ca', softBg: 'rgba(67, 56, 202, 0.11)', icon: 'cpu', gradEnd: '#1e1b4b' };
    }
    return { color: '#0f2544', softBg: 'rgba(15, 37, 68, 0.10)', icon: 'globe', gradEnd: '#1e3a8a' };
  },

  _resolvePortalVisual(pt, catTheme) {
    const customAccent = /^#[0-9a-f]{3,8}$/i.test(String(pt.color || '').trim()) ? String(pt.color).trim() : '';
    const accent = customAccent || catTheme.color || '#1d4ed8';
    const gradient = `linear-gradient(145deg, ${accent} 0%, ${catTheme.gradEnd || '#091733'} 135%)`;
    const glow = `${accent}66`;

    // เลือกไอคอนให้สื่อความหมายตามชื่อเรื่อง/หมวดหมู่ หากผู้ใช้ไม่ได้ตั้งไอคอนเฉพาะไว้
    let icon = String(pt.icon || '').trim();
    if (!icon || icon === 'globe') {
      const titleLower = String(pt.title || '').toLowerCase();
      if (titleLower.includes('traffic') || titleLower.includes('อุบัติเหตุ') || titleLower.includes('road')) {
        icon = 'car-front';
      } else if (titleLower.includes('research') || titleLower.includes('วิจัย')) {
        icon = 'microscope';
      } else if (titleLower.includes('knowledge') || titleLower.includes('ความรู้')) {
        icon = 'book-open';
      } else if (titleLower.includes('ควบคุม') || titleLower.includes('command')) {
        icon = 'radar';
      } else {
        icon = catTheme.icon || 'globe';
      }
    }

    // ตรวจจับโดเมน Google ทั่วไปเพื่อเลี่ยงไอคอนตัว "G" ซ้ำกันทั้งแถว (เว้นแต่ผู้ใช้ใส่ logoUrl เอง)
    const customLogo = String(pt.faviconUrl || pt.logoUrl || '').trim();
    const rawUrl = String(pt.url || '').trim();
    let hostLabel = '';
    let faviconUrl = '';

    if (/^https?:\/\//i.test(rawUrl)) {
      try {
        const u = new URL(rawUrl);
        const host = String(u.hostname || '').toLowerCase();
        hostLabel = host.replace(/^www\./, '');

        const isGenericGoogleHost =
          host === 'sites.google.com' ||
          host === 'script.google.com' ||
          host === 'lookerstudio.google.com' ||
          host === 'datastudio.google.com' ||
          host === 'docs.google.com' ||
          host === 'drive.google.com' ||
          host === 'forms.gle';

        if (/^https?:\/\//i.test(customLogo)) {
          faviconUrl = customLogo;
        } else if (!isGenericGoogleHost) {
          faviconUrl = this._resolveFaviconUrl('', rawUrl);
        }
      } catch (e) {}
    } else if (/^https?:\/\//i.test(customLogo)) {
      faviconUrl = customLogo;
    }

    return { accent, gradient, glow, icon, faviconUrl, hostLabel };
  },

  _bindPortalHomeEvents(scopeEl) {
    if (!scopeEl) return;

    // ปุ่มเพิ่มระบบใหม่
    const btnAddPortal = scopeEl.querySelector('#btnHomeCardAddPortal');
    if (btnAddPortal) {
      btnAddPortal.addEventListener('click', () => {
        NEXUS.APP.navigate('portal');
        setTimeout(() => {
          if (NEXUS.MOD_PORTAL && typeof NEXUS.MOD_PORTAL.openFormModal === 'function') {
            NEXUS.MOD_PORTAL.openFormModal(null);
          }
        }, 70);
      });
    }

    // ปุ่มนำทางไปหน้าศูนย์รวมระบบทั้งหมด
    scopeEl.querySelectorAll('[data-home-nav]').forEach(btn => {
      btn.addEventListener('click', () => {
        const target = btn.getAttribute('data-home-nav');
        if (target) NEXUS.APP.navigate(target);
      });
    });

    // แท็บกรองหมวดหมู่ (อัปเดตเฉพาะกล่อง ไม่รีเฟรชทั้งหน้า)
    scopeEl.querySelectorAll('#homePortalCatTabs [data-hpt-cat]').forEach(tab => {
      tab.addEventListener('click', () => {
        this._portalCatFilter = tab.getAttribute('data-hpt-cat') || 'all';
        this._updatePortalHomeCardDom();
      });
    });

    // ปุ่มคัดลอกลิงก์บนการ์ด
    scopeEl.querySelectorAll('[data-hpt-copy]').forEach(btn => {
      btn.addEventListener('click', (e) => {
        e.stopPropagation();
        NEXUS.UI.copyText(btn.getAttribute('data-hpt-copy'), 'คัดลอกลิงก์ระบบงานแล้ว');
      });
    });

    // ปุ่มเปิด QR Code บนการ์ด
    scopeEl.querySelectorAll('[data-hpt-qr]').forEach(btn => {
      btn.addEventListener('click', (e) => {
        e.stopPropagation();
        const url = btn.getAttribute('data-hpt-qr') || '';
        if (NEXUS.MOD_QR_BRIDGE) NEXUS.MOD_QR_BRIDGE.open({ url, autoCamera: false });
      });
    });

    // คลิกหรือกด Enter บนการ์ดเพื่อเปิดระบบงาน
    const launchById = (id) => {
      const item = this._getPortalItems().find(p => p.id === id);
      if (!item) return;
      if (NEXUS.MOD_PORTAL && typeof NEXUS.MOD_PORTAL.openPortalItem === 'function') {
        NEXUS.MOD_PORTAL.openPortalItem(item);
      } else if (item.url) {
        window.open(item.url, '_blank', 'noopener,noreferrer');
      }
    };

    scopeEl.querySelectorAll('[data-home-portal]').forEach(card => {
      card.addEventListener('click', () => launchById(card.getAttribute('data-home-portal')));
      card.addEventListener('keydown', (e) => {
        if (e.key === 'Enter' || e.key === ' ') {
          e.preventDefault();
          launchById(card.getAttribute('data-home-portal'));
        }
      });
    });
  },

  _updatePortalHomeCardDom() {
    const sec = document.getElementById('homePortalSection');
    if (!sec) return;
    const isImp = NEXUS.AUTH && NEXUS.AUTH.isImpersonating();
    const allPortal = this._getPortalItems();
    sec.innerHTML = this._renderPortalHomeCardInnerHtml(allPortal, isImp);
    this._bindPortalHomeEvents(sec);
    this._hydrateHomePreviewImages(sec);
    if (window.lucide) window.lucide.createIcons({ nodes: [sec] });
  },

  _hydrateHomePreviewImages(scope) {
    if (!scope) return;
    scope.querySelectorAll('img[data-nx-preview-img]').forEach(img => {
      const markOk = () => {
        if (img.naturalWidth > 1 && img.naturalHeight > 1) {
          img.classList.add('is-loaded');
        } else {
          const tile = img.closest('.nx-pt-tile');
          if (tile) tile.classList.remove('has-real-fav');
          img.remove();
        }
      };

      const markFail = () => {
        const tile = img.closest('.nx-pt-tile');
        if (tile) tile.classList.remove('has-real-fav');
        img.remove();
      };

      if (img.complete) {
        markOk();
      } else {
        img.addEventListener('load', markOk, { once: true });
        img.addEventListener('error', markFail, { once: true });
      }
    });
  },

  _getVaultTypeMeta(v) {
    const titleLower = String(v.title || v.fileName || '').toLowerCase();
    const mimeLower = String(v.mimeType || '').toLowerCase();
    const urlLower = String(v.url || v.fileUrl || '').toLowerCase();

    if (v.type === 'image' || mimeLower.startsWith('image/') || /\.(png|jpe?g|webp|gif|bmp)$/i.test(titleLower)) {
      return { icon: 'image', bg: 'rgba(37,99,235,0.12)', color: '#2563eb', label: 'รูป' };
    }
    if (mimeLower === 'application/pdf' || titleLower.endsWith('.pdf')) {
      return { icon: 'file-text', bg: 'rgba(190,18,60,0.12)', color: '#be123c', label: 'PDF' };
    }
    if (/\.(xlsx?|csv)$/i.test(titleLower) || mimeLower.includes('sheet') || mimeLower.includes('excel') || urlLower.includes('docs.google.com/spreadsheets')) {
      return { icon: 'file-spreadsheet', bg: 'rgba(21,128,61,0.12)', color: '#15803d', label: 'ชีต' };
    }
    if (/\.(docx?)$/i.test(titleLower) || mimeLower.includes('word') || urlLower.includes('docs.google.com/document')) {
      return { icon: 'file-text', bg: 'rgba(29,78,216,0.12)', color: '#1d4ed8', label: 'DOC' };
    }
    if (v.type === 'link') {
      return { icon: 'link-2', bg: 'rgba(79,70,229,0.12)', color: '#4f46e5', label: 'ลิงก์' };
    }
    if (v.type === 'note') {
      return { icon: 'sticky-note', bg: 'rgba(15,118,110,0.12)', color: '#0f766e', label: 'บันทึก' };
    }
    return { icon: 'file-text', bg: 'rgba(15,37,68,0.10)', color: '#0f2544', label: 'ไฟล์' };
  },

  _extractDriveFileId(v) {
    if (!v) return '';
    const directId = String(v.driveFileId || v.fileId || '').trim();
    if (/^[a-zA-Z0-9_-]{15,}$/.test(directId)) return directId;

    const candidates = [v.thumbnailUrl, v.previewUrl, v.downloadUrl, v.fileUrl, v.driveUrl, v.url];
    for (const raw of candidates) {
      const s = String(raw || '').trim();
      if (!s) continue;
      if (!/drive\.google\.com|docs\.google\.com|googleusercontent\.com/i.test(s)) continue;
      const m1 = s.match(/\/(?:file|document|spreadsheets|presentation)\/d\/([a-zA-Z0-9_-]{15,})/);
      if (m1) return m1[1];
      const m2 = s.match(/[?&]id=([a-zA-Z0-9_-]{15,})/);
      if (m2) return m2[1];
    }
    return '';
  },

  _resolveVaultThumb(v) {
    if (!v) return null;
    const isPhoto = v.type === 'image' || String(v.mimeType || '').toLowerCase().startsWith('image/');

    if (v.thumbnailUrl && /^https?:\/\//i.test(v.thumbnailUrl)) {
      return { src: v.thumbnailUrl, isPhoto, isFavicon: false };
    }

    const driveId = this._extractDriveFileId(v);
    if (driveId) {
      return {
        src: `https://drive.google.com/thumbnail?id=${encodeURIComponent(driveId)}&sz=w240`,
        isPhoto,
        isFavicon: false
      };
    }

    const rawUrl = String(v.url || v.fileUrl || '').trim();
    if (isPhoto && /^https?:\/\//i.test(rawUrl)) {
      return { src: rawUrl, isPhoto: true, isFavicon: false };
    }

    if (v.type === 'link' && /^https?:\/\//i.test(rawUrl)) {
      const fav = this._resolveFaviconUrl('', rawUrl);
      if (fav) return { src: fav, isPhoto: false, isFavicon: true };
    }

    return null;
  },

  _resolveFaviconUrl(customUrl, pageUrl) {
    if (customUrl && /^https?:\/\//i.test(String(customUrl).trim())) {
      return String(customUrl).trim();
    }
    const raw = String(pageUrl || '').trim();
    if (!/^https?:\/\//i.test(raw)) return '';
    try {
      const u = new URL(raw);
      const host = String(u.hostname || '').toLowerCase();
      if (!host || host === 'localhost' || /^(127\.|10\.|192\.168\.|172\.(1[6-9]|2\d|3[01])\.)/.test(host)) {
        return '';
      }
      return `https://www.google.com/s2/favicons?domain=${encodeURIComponent(host)}&sz=128`;
    } catch (e) {
      return '';
    }
  },

  /* ==================== 6. โหลดปฏิทินวันนี้ & คำนวณมิติข้อมูล ==================== */

  _getTodayCalendarData() {
    const today = this._todayYmd();
    const cached = NEXUS.STATE && NEXUS.STATE.calendarToday;
    if (cached && cached.date === today) return cached;
    return { date: today, events: [], count: 0, stats: { freeHours: 8.5, totalHours: 0 } };
  },

  async _ensureTodayCalendarLoaded(force = false) {
    if (this._calTodayFetching) return;
    if (!force && NEXUS.APP && NEXUS.APP._isSyncing) return;

    const u = NEXUS.AUTH && NEXUS.AUTH.getActiveUser ? NEXUS.AUTH.getActiveUser() : null;
    const today = this._todayYmd();
    const key = `${u ? u.userId : ''}:${today}`;

    if (!force && this._calTodayFetchedKey === key && NEXUS.STATE.calendarToday && NEXUS.STATE.calendarToday.date === today) {
      return;
    }

    this._calTodayFetching = true;
    this._calTodayFetchedKey = key;
    try {
      const res = await NEXUS.API.call('cal_today_summary', {});
      if (res && res.ok) {
        NEXUS.STATE.calendarToday = res;
        if (NEXUS.APP && NEXUS.APP.saveLocalCache) NEXUS.APP.saveLocalCache();
        this._calTodayFetching = false;
        this._updateTodayCalendarDom();
        return;
      }
    } catch (e) {
    } finally {
      this._calTodayFetching = false;
    }
  },

  _getNowMinutes() {
    const d = new Date();
    return d.getHours() * 60 + d.getMinutes();
  },

  _parseHmToMin(hm) {
    const m = String(hm || '').match(/^(\d{1,2}):(\d{2})/);
    if (!m) return null;
    return Number(m[1]) * 60 + Number(m[2]);
  },

  /* ==================== 7. Modal แจ้งเตือนวันนี้ & Modal ตั้งค่าด่วน ==================== */

  openNotificationsModal() {
    const esc = NEXUS.UI.escapeHtml;
    const calToday = this._getTodayCalendarData();
    const events = Array.isArray(calToday.events) ? calToday.events : [];
    const pendingTasks = this._sortChecklistItems(this._getChecklist().filter(x => !x.done));
    const radar = this._getWalletExpirySummary();

    const bodyHtml = `
      <div style="display:flex;flex-direction:column;gap:14px;">
        <section>
          <div style="display:flex;align-items:center;justify-content:space-between;margin-bottom:6px;">
            <strong class="text-sm">นัดหมายวันนี้ (${events.length})</strong>
            <button type="button" class="btn btn-ghost btn-sm" onclick="NEXUS.UI.closeModal();NEXUS.APP.navigate('calendar');">เปิดปฏิทิน</button>
          </div>
          ${events.length === 0 ? `<p class="text-xs text-muted">ไม่มีนัดหมายวันนี้</p>` : `
            <div class="checklist-list" style="margin-top:0;">
              ${events.map(ev => `
                <div class="checklist-item">
                  <div style="min-width:0;">
                    <div style="font-weight:600;font-size:0.86rem;">${esc(ev.title)}</div>
                    <div class="text-xs text-muted">${ev.allDay ? 'ทั้งวัน' : `${esc(ev.startTime)} – ${esc(ev.endTime)}`}${ev.location ? ` • ${esc(ev.location)}` : ''}</div>
                  </div>
                  <span class="badge badge-navy">${esc(ev.categoryLabel || 'งาน')}</span>
                </div>
              `).join('')}
            </div>
          `}
        </section>

        <section>
          <div style="display:flex;align-items:center;justify-content:space-between;margin-bottom:6px;">
            <strong class="text-sm">งานค้างใน Checklist (${pendingTasks.length})</strong>
            <button type="button" class="btn btn-ghost btn-sm" onclick="NEXUS.UI.closeModal();if(NEXUS.MOD_TOOLS)NEXUS.MOD_TOOLS._activeTool='checklist';NEXUS.APP.navigate('tools');">จัดการงาน</button>
          </div>
          ${pendingTasks.length === 0 ? `<p class="text-xs text-muted">🎉 ไม่มีงานค้างทำแล้ว</p>` : `
            <div class="checklist-list" style="margin-top:0;max-height:180px;overflow-y:auto;">
              ${pendingTasks.slice(0, 8).map(t => {
                const due = this._getTaskDueBadge(t.dueDate, false);
                return `
                  <div class="checklist-item">
                    <span class="text-sm">${t.priority === 'urgent' ? '🔴 ' : (t.priority === 'high' ? '🟠 ' : '')}${esc(t.text)}</span>
                    ${due ? `<span class="badge ${due.cls === 'pill-overdue' ? 'badge-danger' : 'badge-gold'}" style="font-size:0.68rem;">${esc(due.label)}</span>` : ''}
                  </div>
                `;
              }).join('')}
            </div>
          `}
        </section>

        ${radar.alerts.length > 0 ? `
          <section>
            <div style="display:flex;align-items:center;justify-content:space-between;margin-bottom:6px;">
              <strong class="text-sm">เอกสารใกล้หมดอายุ (${radar.alerts.length})</strong>
              <button type="button" class="btn btn-ghost btn-sm" onclick="NEXUS.UI.closeModal();NEXUS.APP.navigate('personal_pin');">เปิด PIN Wallet</button>
            </div>
            <div class="checklist-list" style="margin-top:0;">
              ${radar.alerts.map(a => `
                <div class="checklist-item">
                  <span class="text-sm">${esc(a.title)}${a.suffix ? ` ${esc(a.suffix)}` : ''}</span>
                  <span class="badge ${a.daysLeft <= 0 ? 'badge-danger' : 'badge-warning'}" style="font-size:0.68rem;">${esc(a.text)}</span>
                </div>
              `).join('')}
            </div>
          </section>
        ` : ''}
      </div>
    `;

    NEXUS.UI.openModal('ศูนย์แจ้งเตือนวันนี้', bodyHtml, `<button type="button" class="btn btn-outline" onclick="NEXUS.UI.closeModal()">ปิด</button>`);
  },

  openQuickSettingsModal() {
    const isDark = document.documentElement.getAttribute('data-theme') === 'dark';
    const isImp = NEXUS.AUTH && NEXUS.AUTH.isImpersonating();
    const canCalendar = NEXUS.RBAC && NEXUS.RBAC.canAccessApp('calendar');
    const canPin = NEXUS.RBAC && NEXUS.RBAC.canAccessApp('personal_pin');

    const bodyHtml = `
      <div style="display:flex;flex-direction:column;gap:8px;">
        <button type="button" class="checklist-item card-interactive" id="qsBtnTheme" style="width:100%;text-align:left;cursor:pointer;">
          <div style="display:flex;align-items:center;gap:10px;">
            <i data-lucide="${isDark ? 'sun' : 'moon'}" style="color:var(--navy-700);"></i>
            <div>
              <div style="font-weight:600;font-size:0.9rem;">${isDark ? 'สลับเป็นโหมดสว่าง (Clean Light)' : 'สลับเป็นโหมดมืด (War Room)'}</div>
              <div class="text-xs text-muted">ปรับสีหน้าจอให้เหมาะกับห้องประชุมหรือตอนกลางคืน</div>
            </div>
          </div>
          <i data-lucide="chevron-right" style="color:var(--text-muted);"></i>
        </button>

        ${!isImp ? `
          <button type="button" class="checklist-item card-interactive" id="qsBtnBio" style="width:100%;text-align:left;cursor:pointer;">
            <div style="display:flex;align-items:center;gap:10px;">
              <i data-lucide="fingerprint" style="color:#0f766e;"></i>
              <div>
                <div style="font-weight:600;font-size:0.9rem;">สแกนลายนิ้วมือ / ใบหน้า &amp; อุปกรณ์</div>
                <div class="text-xs text-muted">ตั้งค่าล็อกอินและปลดล็อกคลังลับ PIN ด้วยเซ็นเซอร์เครื่อง</div>
              </div>
            </div>
            <i data-lucide="chevron-right" style="color:var(--text-muted);"></i>
          </button>
        ` : ''}

        ${canCalendar && !isImp ? `
          <button type="button" class="checklist-item card-interactive" id="qsBtnCal" style="width:100%;text-align:left;cursor:pointer;">
            <div style="display:flex;align-items:center;gap:10px;">
              <i data-lucide="calendar-plus" style="color:#2563eb;"></i>
              <div>
                <div style="font-weight:600;font-size:0.9rem;">จัดการ / สร้างปฏิทิน Google Calendar</div>
                <div class="text-xs text-muted">เลือกปฏิทินที่แสดง สร้างปฏิทินใหม่ และกำหนดเวลาทำงาน</div>
              </div>
            </div>
            <i data-lucide="chevron-right" style="color:var(--text-muted);"></i>
          </button>
        ` : ''}

        ${!isImp ? `
          <button type="button" class="checklist-item card-interactive" id="qsBtnDock" style="width:100%;text-align:left;cursor:pointer;">
            <div style="display:flex;align-items:center;gap:10px;">
              <i data-lucide="sliders-horizontal" style="color:#d97706;"></i>
              <div>
                <div style="font-weight:600;font-size:0.9rem;">ปรับแต่งเครื่องมือโปรดหน้าแรก (App Dock)</div>
                <div class="text-xs text-muted">เลือกและเรียงลำดับ 8–12 ปุ่มลัดที่ใช้บ่อยที่สุด</div>
              </div>
            </div>
            <i data-lucide="chevron-right" style="color:var(--text-muted);"></i>
          </button>
        ` : ''}

        ${canPin ? `
          <button type="button" class="checklist-item card-interactive" id="qsBtnPin" style="width:100%;text-align:left;cursor:pointer;">
            <div style="display:flex;align-items:center;gap:10px;">
              <i data-lucide="wallet-cards" style="color:var(--maroon-700);"></i>
              <div>
                <div style="font-weight:600;font-size:0.9rem;">เปิดกระเป๋าเอกสารส่วนตัว (PIN Wallet)</div>
                <div class="text-xs text-muted">บัตรประชาชน บัตรข้าราชการ ทำสำเนาถูกต้อง + OCR</div>
              </div>
            </div>
            <i data-lucide="chevron-right" style="color:var(--text-muted);"></i>
          </button>
        ` : ''}

        <button type="button" class="checklist-item card-interactive" id="qsBtnSync" style="width:100%;text-align:left;cursor:pointer;">
          <div style="display:flex;align-items:center;gap:10px;">
            <i data-lucide="refresh-cw" style="color:#0369a1;"></i>
            <div>
              <div style="font-weight:600;font-size:0.9rem;">ซิงก์ข้อมูลทั้งหมดใหม่ทันที</div>
              <div class="text-xs text-muted">ดึงข้อมูลล่าสุดจาก Google Sheets และ Google Calendar</div>
            </div>
          </div>
          <i data-lucide="chevron-right" style="color:var(--text-muted);"></i>
        </button>

        <button type="button" class="checklist-item card-interactive" id="qsBtnSidebar" style="width:100%;text-align:left;cursor:pointer;">
          <div style="display:flex;align-items:center;gap:10px;">
            <i data-lucide="panel-left-open" style="color:#475569;"></i>
            <div>
              <div style="font-weight:600;font-size:0.9rem;">เปิดแถบเมนูหลักทั้งหมด (Sidebar)</div>
              <div class="text-xs text-muted">เข้าถึง Multi-Drive, ศูนย์รวมระบบ, แฟ้มประวัติ และแอดมิน</div>
            </div>
          </div>
          <i data-lucide="chevron-right" style="color:var(--text-muted);"></i>
        </button>
      </div>
    `;

    const footerHtml = `
      <button type="button" id="qsBtnLogout" class="btn btn-danger btn-sm" style="margin-right:auto;">
        <i data-lucide="log-out"></i> ออกจากระบบ
      </button>
      <button type="button" class="btn btn-outline btn-sm" onclick="NEXUS.UI.closeModal()">ปิด</button>
    `;

    NEXUS.UI.openModal('ตั้งค่าระบบและทางลัดด่วน', bodyHtml, footerHtml);

    const bind = (id, fn) => {
      const el = document.getElementById(id);
      if (el) el.addEventListener('click', fn);
    };

    bind('qsBtnTheme', () => {
      NEXUS.UI.closeModal();
      if (NEXUS.APP) NEXUS.APP.toggleTheme();
    });
    bind('qsBtnBio', () => {
      NEXUS.UI.closeModal();
      if (NEXUS.MOD_BIOMETRIC) NEXUS.MOD_BIOMETRIC.openManageModal();
      else NEXUS.UI.toast('ยังไม่พบโมดูล js/21_mod_biometric.js', 'warning');
    });
    bind('qsBtnCal', () => {
      NEXUS.UI.closeModal();
      if (NEXUS.MOD_CALENDAR) NEXUS.MOD_CALENDAR.openCalendarManagerModal();
      else NEXUS.UI.toast('ยังไม่พบโมดูล js/22_mod_calendar.js', 'warning');
    });
    bind('qsBtnDock', () => {
      NEXUS.UI.closeModal();
      this.openDockCustomizerModal();
    });
    bind('qsBtnPin', () => {
      NEXUS.UI.closeModal();
      NEXUS.APP.navigate('personal_pin');
    });
    bind('qsBtnSync', () => {
      NEXUS.UI.closeModal();
      if (NEXUS.APP) NEXUS.APP.syncAllData(false);
    });
    bind('qsBtnSidebar', () => {
      NEXUS.UI.closeModal();
      if (NEXUS.APP && typeof NEXUS.APP._toggleMobileSidebar === 'function') {
        NEXUS.APP._toggleMobileSidebar();
      }
    });
    bind('qsBtnLogout', () => {
      NEXUS.UI.closeModal();
      if (NEXUS.AUTH && typeof NEXUS.AUTH.logout === 'function') NEXUS.AUTH.logout();
    });
  },

  /* ==================== 8. Event Binding ==================== */

  setSearch() {},

  _bindEvents(container, captureTargets, todayEvents, perms) {
    const btnDateCard = container.querySelector('#btnHomeDateCard');
    if (btnDateCard) btnDateCard.addEventListener('click', () => NEXUS.APP.navigate('calendar'));

    const pillsHost = container.querySelector('#homeCommandHeroPills');
    if (pillsHost) this._bindCommandHeroPillsEvents(pillsHost, todayEvents);
    if (perms && !perms.isImp) this._bindOmniboxEvents(container, perms);

    const calSec = container.querySelector('#homeTodayCalSection');
    if (calSec) this._bindTodayCalendarEvents(calSec, todayEvents);

    container.querySelectorAll('[data-dock-launch]').forEach(btn => {
      btn.addEventListener('click', () => this._launchDockKey(btn.getAttribute('data-dock-launch')));
    });

    const btnDockCust = container.querySelector('#btnHomeCustomizeDock');
    if (btnDockCust) btnDockCust.addEventListener('click', () => this.openDockCustomizerModal());

    this._bindQuickCaptureEvents(container, captureTargets);
    this._bindInteractiveChecklistEvents(container);

    const btnAddNote = container.querySelector('#btnHomeCardAddNote');
    if (btnAddNote) {
      btnAddNote.addEventListener('click', () => {
        NEXUS.APP.navigate('notes');
        setTimeout(() => { if (NEXUS.MOD_NOTES) NEXUS.MOD_NOTES.openEditorModal(null); }, 70);
      });
    }

    const btnAddVault = container.querySelector('#btnHomeCardAddVault');
    if (btnAddVault) {
      btnAddVault.addEventListener('click', () => {
        NEXUS.APP.navigate('vault');
        setTimeout(() => { if (NEXUS.MOD_VAULT) NEXUS.MOD_VAULT.openFormModal(null); }, 70);
      });
    }

    container.querySelectorAll('[data-home-nav]').forEach(el => {
      if (el.closest('#homeTodayCalSection') || el.closest('#homePortalSection')) return;
      el.addEventListener('click', () => {
        const target = el.getAttribute('data-home-nav');
        if (!target) return;
        if (target === 'tools' && NEXUS.MOD_TOOLS) NEXUS.MOD_TOOLS._activeTool = null;
        NEXUS.APP.navigate(target);
      });
    });

    container.querySelectorAll('[data-home-tool]').forEach(el => {
      el.addEventListener('click', () => {
        const toolKey = el.getAttribute('data-home-tool');
        if (!toolKey) return;
        if (toolKey === 'qr_bridge') {
          if (NEXUS.APP) NEXUS.APP.openInstantQrScanner();
          return;
        }
        if (NEXUS.MOD_TOOLS) NEXUS.MOD_TOOLS._activeTool = toolKey;
        NEXUS.APP.navigate('tools');
      });
    });

    container.querySelectorAll('[data-home-note]').forEach(el => {
      el.addEventListener('click', () => {
        const note = this._getNotes().find(n => n.id === el.getAttribute('data-home-note'));
        if (!note) return;
        NEXUS.APP.navigate('notes');
        setTimeout(() => { if (NEXUS.MOD_NOTES) NEXUS.MOD_NOTES.openNoteReader(note); }, 70);
      });
    });

    container.querySelectorAll('[data-home-vault]').forEach(el => {
      el.addEventListener('click', () => {
        const item = this._getVaultItems().find(v => v.id === el.getAttribute('data-home-vault'));
        if (!item) return;
        NEXUS.APP.navigate('vault');
        setTimeout(() => { if (NEXUS.MOD_VAULT) NEXUS.MOD_VAULT.openItemPreview(item); }, 70);
      });
    });

    // ผูกเหตุการณ์วิดเจ็ต "ศูนย์รวมระบบงานด่วน" โฉมใหม่
    const portalSec = container.querySelector('#homePortalSection');
    if (portalSec) this._bindPortalHomeEvents(portalSec);
  },

  /* ==================== 9. Quick Capture Logic ==================== */

  _bindQuickCaptureEvents(container, targets) {
    const card = container.querySelector('#homeQuickCaptureCard');
    if (!card) return;

    const btnExpand = card.querySelector('#btnQcToggleExpand');
    if (btnExpand) {
      btnExpand.addEventListener('click', () => {
        this._captureExpanded = !this._captureExpanded;
        this.render();
      });
    }

    const compactInp = card.querySelector('#qcCompactTriggerInput');
    if (compactInp) {
      const expandAndFocus = () => {
        this._captureExpanded = true;
        this.render();
        setTimeout(() => {
          const ta = document.getElementById('qcBodyInput');
          if (ta) ta.focus();
        }, 30);
      };
      compactInp.addEventListener('focus', expandAndFocus);
      compactInp.addEventListener('click', expandAndFocus);
    }

    card.querySelectorAll('#qcTargetPills [data-qc-target]').forEach(btn => {
      btn.addEventListener('click', () => {
        this._captureTarget = btn.getAttribute('data-qc-target') || targets[0].key;
        this._captureExpanded = true;
        this.render();
        setTimeout(() => {
          const ta = document.getElementById('qcBodyInput');
          if (ta) ta.focus();
        }, 30);
      });
    });

    const form = card.querySelector('#qcCaptureForm');
    const titleInp = card.querySelector('#qcTitleInput');
    const bodyInp = card.querySelector('#qcBodyInput');
    const btnClear = card.querySelector('#btnQcClear');
    const btnQr = card.querySelector('#btnQcOpenQr');

    if (titleInp) titleInp.addEventListener('input', () => { this._captureTitle = titleInp.value; });
    if (bodyInp) {
      bodyInp.addEventListener('input', () => { this._captureText = bodyInp.value; });
      bodyInp.addEventListener('keydown', (e) => {
        if ((e.ctrlKey || e.metaKey) && e.key === 'Enter') {
          e.preventDefault();
          this._submitQuickCapture();
        }
      });
    }

    if (btnClear) {
      btnClear.addEventListener('click', () => {
        this._captureText = '';
        this._captureTitle = '';
        if (titleInp) titleInp.value = '';
        if (bodyInp) { bodyInp.value = ''; bodyInp.focus(); }
      });
    }

    if (btnQr) {
      btnQr.addEventListener('click', () => {
        if (NEXUS.MOD_QR_BRIDGE) NEXUS.MOD_QR_BRIDGE.open({ url: this._captureText.trim(), autoCamera: false });
      });
    }

    if (form) {
      form.addEventListener('submit', (e) => {
        e.preventDefault();
        this._submitQuickCapture();
      });
    }
  },

  async _submitQuickCapture() {
    if (NEXUS.AUTH.isImpersonating()) {
      return NEXUS.UI.toast('อยู่ในโหมดจำลองมุมมอง ไม่สามารถบันทึกข้อมูลจริงได้', 'error');
    }

    const bodyInp = document.getElementById('qcBodyInput');
    const titleInp = document.getElementById('qcTitleInput');
    const text = String(bodyInp ? bodyInp.value : this._captureText).trim();
    const title = String(titleInp ? titleInp.value : this._captureTitle).trim();

    if (!text) {
      NEXUS.UI.toast('กรุณาพิมพ์ข้อความหรือวางลิงก์ก่อนบันทึก', 'warning');
      if (bodyInp) bodyInp.focus();
      return;
    }

    const target = this._captureTarget;

    if (target === 'checklist') {
      const lines = text.split(/\r?\n/).map(s => s.trim()).filter(Boolean);
      const list = [...this._getChecklist()];
      lines.reverse().forEach((line, idx) => {
        list.unshift(this._createTaskFromInput(line, idx));
      });

      this._captureText = '';
      if (bodyInp) bodyInp.value = '';
      this._haptic();
      await this._saveChecklist(list);
      NEXUS.UI.toast(`เพิ่มเข้า Checklist แล้ว ${lines.length} รายการ`, 'success');
      return;
    }

    if (target === 'note') {
      try {
        NEXUS.UI.showLoading('กำลังบันทึกเข้าสมุดโน้ต...');
        const res = await NEXUS.API.call('notes_save', {
          id: '',
          title: title || text.split(/\r?\n/)[0].slice(0, 60),
          content: text,
          category: 'บันทึกงานประจำวัน',
          color: 'teal',
          tags: [],
          pinned: false,
          visibility: 'owner'
        });
        if (res.item) {
          if (!Array.isArray(NEXUS.STATE.notesItems)) NEXUS.STATE.notesItems = [];
          NEXUS.STATE.notesItems.unshift(res.item);
          if (NEXUS.MOD_NOTES) {
            NEXUS.MOD_NOTES._items = NEXUS.STATE.notesItems;
            NEXUS.MOD_NOTES._loaded = true;
          }
          if (NEXUS.APP && NEXUS.APP.saveLocalCache) NEXUS.APP.saveLocalCache();
        }
        this._captureText = '';
        this._captureTitle = '';
        this._captureExpanded = false;
        this._haptic();
        this.render();
        NEXUS.UI.toast('บันทึกเข้าสมุดโน้ตเรียบร้อยแล้ว', 'success');
      } catch (err) {
        NEXUS.UI.toast(err.message || 'บันทึกสมุดโน้ตไม่สำเร็จ', 'error');
      } finally {
        NEXUS.UI.hideLoading();
      }
      return;
    }

    if (target === 'vault') {
      const isUrl = /^https?:\/\//i.test(text);
      const fallbackTitle = isUrl ? this._extractHost(text) : text.split(/\r?\n/)[0].slice(0, 60);
      try {
        NEXUS.UI.showLoading('กำลังบันทึกลงคลังเอกสาร...');
        const res = await NEXUS.API.call('vault_create', {
          title: title || fallbackTitle,
          category: isUrl ? 'ลิงก์และแหล่งข้อมูล' : 'ทั่วไป',
          summary: isUrl ? '' : text,
          scope: 'all',
          tags: ['QuickCapture'],
          pinned: false,
          type: isUrl ? 'link' : 'note',
          url: isUrl ? text : ''
        });
        if (res.item) {
          if (!Array.isArray(NEXUS.STATE.vaultItems)) NEXUS.STATE.vaultItems = [];
          NEXUS.STATE.vaultItems.unshift(res.item);
          if (NEXUS.APP && NEXUS.APP.saveLocalCache) NEXUS.APP.saveLocalCache();
        }
        this._captureText = '';
        this._captureTitle = '';
        this._captureExpanded = false;
        this._haptic();
        this.render();
        NEXUS.UI.toast(isUrl ? 'เก็บลิงก์ลงคลังเอกสารแล้ว' : 'เก็บบันทึกลงคลังเอกสารแล้ว', 'success');
      } catch (err) {
        NEXUS.UI.toast(err.message || 'บันทึกลงคลังเอกสารไม่สำเร็จ', 'error');
      } finally {
        NEXUS.UI.hideLoading();
      }
      return;
    }

    if (target === 'scratchpad') {
      if (!NEXUS.STATE.settings) NEXUS.STATE.settings = {};
      NEXUS.STATE.settings.scratchpad = text;
      this._saveLocalCache('scratchpad', text);
      try {
        NEXUS.UI.showLoading('กำลังส่งขึ้นคลิปบอร์ดข้ามเครื่อง...');
        await NEXUS.API.call('personal_settings_save', { key: 'scratchpad', value: text });
        if (NEXUS.APP && NEXUS.APP.saveLocalCache) NEXUS.APP.saveLocalCache();
        this._haptic();
        NEXUS.UI.toast('ส่งขึ้นคลิปบอร์ดข้ามเครื่องแล้ว', 'success');
      } catch (err) {
        NEXUS.UI.toast(err.message || 'ซิงก์คลิปบอร์ดไม่สำเร็จ', 'warning');
      } finally {
        NEXUS.UI.hideLoading();
      }
    }
  },

  /* ==================== 10. Agile Checklist Logic ==================== */

  _bindInteractiveChecklistEvents(container) {
    const card = container.querySelector('#homeChecklistCard');
    if (!card) return;

    const form = card.querySelector('#homeClAddForm');
    const inp = card.querySelector('#homeClNewInput');
    const listWrap = card.querySelector('#homeClListWrap');
    const btnClearDone = card.querySelector('#btnHomeClClearDone');
    const btnCopyLine = card.querySelector('#btnHomeClCopyLine');

    if (btnCopyLine) {
      btnCopyLine.addEventListener('click', () => this._copyChecklistLineSummary());
    }

    if (form && inp) {
      form.addEventListener('submit', (e) => {
        e.preventDefault();
        const raw = String(inp.value || '').trim();
        if (!raw) {
          NEXUS.UI.toast('กรุณาพิมพ์รายการงานก่อนกดเพิ่ม', 'warning');
          inp.focus();
          return;
        }
        const list = [...this._getChecklist()];
        list.unshift(this._createTaskFromInput(raw, 0));
        inp.value = '';
        inp.focus();
        this._haptic();
        this._saveChecklist(list);
      });
    }

    card.querySelectorAll('#homeClFilterTabs [data-hcl-filter]').forEach(btn => {
      btn.addEventListener('click', () => {
        this._checklistFilter = btn.getAttribute('data-hcl-filter') || 'pending';
        card.querySelectorAll('#homeClFilterTabs [data-hcl-filter]').forEach(b => {
          b.classList.toggle('active', b.getAttribute('data-hcl-filter') === this._checklistFilter);
        });
        this._updateChecklistWidgetDom();
      });
    });

    if (btnClearDone) {
      btnClearDone.addEventListener('click', () => {
        const prev = [...this._getChecklist()];
        const doneCnt = prev.filter(x => x.done).length;
        if (doneCnt === 0) return;
        const next = prev.filter(x => !x.done);
        this._editingTaskId = '';
        this._saveChecklist(next);
        this._showUndoToast(`ล้างงานที่เสร็จแล้ว ${doneCnt} รายการ`, prev);
      });
    }

    if (listWrap) {
      listWrap.addEventListener('change', (e) => {
        const chk = e.target.closest('[data-hcl-toggle]');
        if (chk) {
          const id = chk.getAttribute('data-hcl-toggle');
          const list = this._getChecklist().map(it => it.id === id ? { ...it, done: chk.checked, updatedAt: new Date().toISOString() } : it);
          this._haptic();
          this._saveChecklist(list);
          return;
        }

        const dateInp = e.target.closest('#homeClEditDate');
        if (dateInp) {
          this._editDraftDueDate = dateInp.value || '';
          listWrap.querySelectorAll('[data-hcl-edit-due]').forEach(b => {
            b.classList.toggle('active', b.getAttribute('data-hcl-edit-due') === this._editDraftDueDate);
          });
        }
      });

      listWrap.addEventListener('dblclick', (e) => {
        const dbl = e.target.closest('[data-hcl-dbl-edit]');
        if (!dbl) return;
        this._startInlineEditTask(dbl.getAttribute('data-hcl-dbl-edit'));
      });

      listWrap.addEventListener('keydown', (e) => {
        if (e.target && e.target.id === 'homeClEditInput') {
          if (e.key === 'Enter') {
            e.preventDefault();
            this._commitInlineEditTask();
          } else if (e.key === 'Escape') {
            e.preventDefault();
            this._cancelInlineEditTask();
          }
        }
      });

      listWrap.addEventListener('click', (e) => {
        const prioBtn = e.target.closest('[data-hcl-prio]');
        if (prioBtn) {
          const id = prioBtn.getAttribute('data-hcl-prio');
          const order = ['normal', 'high', 'urgent'];
          const list = this._getChecklist().map(it => {
            if (it.id !== id) return it;
            const cur = order.indexOf(it.priority || 'normal');
            const nextPrio = order[(cur + 1) % order.length];
            return { ...it, priority: nextPrio, updatedAt: new Date().toISOString() };
          });
          this._haptic();
          this._saveChecklist(list);
          return;
        }

        const editBtn = e.target.closest('[data-hcl-edit]');
        if (editBtn) {
          this._startInlineEditTask(editBtn.getAttribute('data-hcl-edit'));
          return;
        }

        const editPrioBtn = e.target.closest('[data-hcl-edit-prio]');
        if (editPrioBtn) {
          this._editDraftPriority = editPrioBtn.getAttribute('data-hcl-edit-prio') || 'normal';
          listWrap.querySelectorAll('[data-hcl-edit-prio]').forEach(b => {
            b.classList.toggle('active', b.getAttribute('data-hcl-edit-prio') === this._editDraftPriority);
          });
          return;
        }

        const editDueBtn = e.target.closest('[data-hcl-edit-due]');
        if (editDueBtn) {
          this._editDraftDueDate = editDueBtn.getAttribute('data-hcl-edit-due') || '';
          const dateInp = document.getElementById('homeClEditDate');
          if (dateInp) dateInp.value = this._editDraftDueDate;
          listWrap.querySelectorAll('[data-hcl-edit-due]').forEach(b => {
            b.classList.toggle('active', b.getAttribute('data-hcl-edit-due') === this._editDraftDueDate);
          });
          return;
        }

        if (e.target.closest('#btnHomeClEditSave')) {
          this._commitInlineEditTask();
          return;
        }
        if (e.target.closest('#btnHomeClEditCancel')) {
          this._cancelInlineEditTask();
          return;
        }

        const calBtn = e.target.closest('[data-hcl-cal]');
        if (calBtn) {
          const id = calBtn.getAttribute('data-hcl-cal');
          const task = this._getChecklist().find(x => x.id === id);
          if (task) this._pushTaskToCalendar(task);
          return;
        }

        const delBtn = e.target.closest('[data-hcl-del]');
        if (delBtn) {
          const id = delBtn.getAttribute('data-hcl-del');
          const prev = [...this._getChecklist()];
          const target = prev.find(x => x.id === id);
          if (!target) return;
          if (this._editingTaskId === id) this._editingTaskId = '';
          this._saveChecklist(prev.filter(x => x.id !== id));
          this._showUndoToast(`ลบ "${target.text.slice(0, 28)}${target.text.length > 28 ? '…' : ''}" แล้ว`, prev);
          return;
        }

        const moreBtn = e.target.closest('[data-home-tool="checklist"]');
        if (moreBtn) {
          if (NEXUS.MOD_TOOLS) NEXUS.MOD_TOOLS._activeTool = 'checklist';
          NEXUS.APP.navigate('tools');
        }
      });
    }
  },

  _startInlineEditTask(taskId) {
    if (!taskId || (NEXUS.AUTH && NEXUS.AUTH.isImpersonating())) return;
    const item = this._getChecklist().find(x => x.id === taskId);
    if (!item) return;
    this._editingTaskId = taskId;
    this._editDraftPriority = item.priority || 'normal';
    this._editDraftDueDate = item.dueDate || '';
    this._updateChecklistWidgetDom();

    setTimeout(() => {
      const inp = document.getElementById('homeClEditInput');
      if (inp) {
        inp.focus();
        inp.setSelectionRange(inp.value.length, inp.value.length);
      }
    }, 20);
  },

  _cancelInlineEditTask() {
    this._editingTaskId = '';
    this._updateChecklistWidgetDom();
  },

  _commitInlineEditTask() {
    const id = this._editingTaskId;
    const inp = document.getElementById('homeClEditInput');
    const dateInp = document.getElementById('homeClEditDate');
    if (!id || !inp) return;

    const nextText = String(inp.value || '').trim();
    if (!nextText) {
      NEXUS.UI.toast('ชื่องานต้องไม่ว่างเปล่า', 'warning');
      inp.focus();
      return;
    }

    const nextDue = dateInp ? String(dateInp.value || '').trim() : (this._editDraftDueDate || '');
    const nextPrio = this._editDraftPriority || 'normal';

    const list = this._getChecklist().map(it => {
      if (it.id !== id) return it;
      return {
        ...it,
        text: nextText,
        priority: nextPrio,
        dueDate: nextDue,
        updatedAt: new Date().toISOString()
      };
    });

    this._editingTaskId = '';
    this._haptic();
    this._saveChecklist(list);
    NEXUS.UI.toast('อัปเดตรายการงานแล้ว', 'success');
  },

  _createTaskFromInput(rawInput, seq = 0) {
    let text = String(rawInput || '').trim();
    let priority = 'normal';
    let dueDate = '';

    if (/(?:^|\s)(?:!ด่วนมาก|!ด่วน|!urgent|!1)(?=\s|$)/i.test(text)) {
      priority = 'urgent';
      text = text.replace(/(?:^|\s)(?:!ด่วนมาก|!ด่วน|!urgent|!1)(?=\s|$)/gi, ' ');
    } else if (/(?:^|\s)(?:!สำคัญ|!high|!2)(?=\s|$)/i.test(text)) {
      priority = 'high';
      text = text.replace(/(?:^|\s)(?:!สำคัญ|!high|!2)(?=\s|$)/gi, ' ');
    }

    if (/(?:^|\s)(?:@วันนี้|@today)(?=\s|$)/i.test(text)) {
      dueDate = this._todayYmd();
      text = text.replace(/(?:^|\s)(?:@วันนี้|@today)(?=\s|$)/gi, ' ');
    } else if (/(?:^|\s)(?:@พรุ่งนี้|@tomorrow)(?=\s|$)/i.test(text)) {
      dueDate = this._offsetYmd(1);
      text = text.replace(/(?:^|\s)(?:@พรุ่งนี้|@tomorrow)(?=\s|$)/gi, ' ');
    } else {
      const mDate = text.match(/(?:^|\s)@(\d{4}-\d{2}-\d{2})(?=\s|$)/);
      if (mDate) {
        dueDate = mDate[1];
        text = text.replace(mDate[0], ' ');
      }
    }

    text = text.replace(/\s+/g, ' ').trim() || String(rawInput || '').trim();

    return {
      id: 'cl_' + Date.now() + '_' + seq + '_' + Math.floor(Math.random() * 1000),
      text,
      done: false,
      priority,
      dueDate,
      createdAt: new Date().toISOString()
    };
  },

  _pushTaskToCalendar(item) {
    if (!item) return;
    if (!NEXUS.RBAC || !NEXUS.RBAC.canAccessApp('calendar')) {
      return NEXUS.UI.toast('บัญชีนี้ไม่ได้เปิดสิทธิ์ใช้งานปฏิทิน', 'warning');
    }
    const targetDate = item.dueDate || this._todayYmd();
    if (NEXUS.MOD_CALENDAR && typeof NEXUS.MOD_CALENDAR.openEventModal === 'function') {
      NEXUS.MOD_CALENDAR.openEventModal(null, { date: targetDate, title: item.text });
      setTimeout(() => {
        const titleInput =
          document.getElementById('cevTitle') ||
          document.getElementById('calEvTitle') ||
          document.getElementById('calEventTitle') ||
          document.querySelector('#globalModalBody input[type="text"]');
        if (titleInput && !String(titleInput.value || '').trim()) {
          titleInput.value = item.text;
          titleInput.dispatchEvent(new Event('input', { bubbles: true }));
        }
      }, 60);
    } else {
      NEXUS.APP.navigate('calendar');
    }
  },

  _copyChecklistLineSummary() {
    const items = this._sortChecklistItems(this._getChecklist());
    if (items.length === 0) {
      return NEXUS.UI.toast('ยังไม่มีรายการงานสำหรับสรุป', 'warning');
    }

    const now = new Date();
    const dateStr = `${now.getDate()} ${this.TH_MONTHS_SHORT[now.getMonth()]} ${now.getFullYear() + 543}`;
    const done = items.filter(x => x.done);
    const pending = items.filter(x => !x.done);
    const pct = Math.round((done.length / items.length) * 100);

    const lines = [
      `📋 สรุปงานประจำวัน (${dateStr})`,
      `ความคืบหน้า: ${done.length}/${items.length} รายการ (${pct}%)`
    ];

    if (pending.length > 0) {
      lines.push('', `⏳ ค้างดำเนินการ (${pending.length}):`);
      pending.forEach((it, idx) => {
        const pTag = it.priority === 'urgent' ? '[ด่วนมาก] ' : (it.priority === 'high' ? '[สำคัญ] ' : '');
        const due = this._getTaskDueBadge(it.dueDate, false);
        const dTag = due ? ` (${due.label})` : '';
        lines.push(`${idx + 1}. ${pTag}${it.text}${dTag}`);
      });
    }

    if (done.length > 0) {
      lines.push('', `✅ เสร็จแล้ว (${done.length}):`);
      done.forEach(it => lines.push(`• ${it.text}`));
    }

    NEXUS.UI.copyText(lines.join('\n'), 'คัดลอกสรุปงานพร้อมส่ง LINE แล้ว');
  },

  _showUndoToast(message, prevList) {
    if (this._undoTimer) {
      clearTimeout(this._undoTimer);
      this._undoTimer = null;
    }
    this._undoPrevList = Array.isArray(prevList) ? prevList : null;

    let bar = document.getElementById('nexusUndoToast');
    if (!bar) {
      bar = document.createElement('div');
      bar.id = 'nexusUndoToast';
      bar.className = 'nx-undo-toast';
      document.body.appendChild(bar);
    }

    const esc = NEXUS.UI.escapeHtml;
    bar.innerHTML = `
      <span class="nx-undo-msg">${esc(message)}</span>
      <button type="button" id="btnNexusUndoAction" class="nx-undo-btn">
        <i data-lucide="rotate-ccw"></i> เลิกทำ (Undo)
      </button>
    `;
    bar.classList.add('is-visible');
    if (window.lucide) window.lucide.createIcons({ nodes: [bar] });

    const btnUndo = bar.querySelector('#btnNexusUndoAction');
    if (btnUndo) {
      btnUndo.addEventListener('click', () => {
        if (this._undoTimer) clearTimeout(this._undoTimer);
        this._undoTimer = null;
        bar.classList.remove('is-visible');
        if (this._undoPrevList) {
          const restore = this._undoPrevList;
          this._undoPrevList = null;
          this._haptic();
          this._saveChecklist(restore);
          NEXUS.UI.toast('กู้คืนรายการงานกลับคืนแล้ว', 'success');
        }
      });
    }

    this._undoTimer = setTimeout(() => {
      bar.classList.remove('is-visible');
      this._undoPrevList = null;
      this._undoTimer = null;
    }, 5500);
  },

  async _saveChecklist(nextList) {
    if (NEXUS.AUTH && NEXUS.AUTH.isImpersonating()) {
      NEXUS.UI.toast('อยู่ในโหมดจำลองมุมมอง ไม่สามารถบันทึก Checklist จริงได้', 'error');
      this._updateChecklistWidgetDom();
      return;
    }

    const normalized = (Array.isArray(nextList) ? nextList : []).map(x => this._normalizeTask(x));
    if (!NEXUS.STATE.settings) NEXUS.STATE.settings = {};
    NEXUS.STATE.settings.checklist = normalized;
    this._saveLocalCache('checklist', normalized);
    if (NEXUS.APP && NEXUS.APP.saveLocalCache) NEXUS.APP.saveLocalCache();

    this._isSavingChecklist = true;
    this._updateChecklistWidgetDom();

    try {
      await NEXUS.API.call('personal_settings_save', { key: 'checklist', value: normalized });
      this._isSavingChecklist = false;
      this._updateChecklistWidgetDom();
    } catch (err) {
      this._isSavingChecklist = false;
      this._updateChecklistWidgetDom();
      NEXUS.UI.toast(err.message || 'ซิงก์ Checklist ขึ้น Google Sheets ไม่สำเร็จ', 'warning');
    }
  },

  _updateChecklistWidgetDom() {
    const card = document.getElementById('homeChecklistCard');
    const items = this._getChecklist();
    const total = items.length;
    const doneCount = items.filter(x => x.done).length;
    const pendingCount = total - doneCount;
    const urgentPending = items.filter(x => !x.done && x.priority === 'urgent').length;
    const pct = total > 0 ? Math.round((doneCount / total) * 100) : 0;
    const isComplete = total > 0 && pendingCount === 0;
    const isImp = NEXUS.AUTH.isImpersonating();

    this._updateCommandHeroStatusDom();

    if (NEXUS.APP && typeof NEXUS.APP.updateGlobalNotifBadge === 'function') {
      NEXUS.APP.updateGlobalNotifBadge();
    }

    if (!card) return;

    const radius = 24;
    const circumference = 2 * Math.PI * radius;
    const dashOffset = circumference - (pct / 100) * circumference;

    const ring = card.querySelector('#homeClRingCircle');
    if (ring) {
      ring.setAttribute('stroke-dashoffset', dashOffset.toFixed(2));
      ring.classList.toggle('is-complete', isComplete);
    }

    const pctEl = card.querySelector('#homeClRingPct');
    if (pctEl) pctEl.textContent = pct + '%';

    const subEl = card.querySelector('#homeClSubtitle');
    if (subEl) {
      subEl.textContent = this._isSavingChecklist
        ? 'กำลังซิงก์ขึ้น Google Sheets...'
        : (isComplete
            ? '🎉 เคลียร์ครบทุกงานแล้ว!'
            : `ค้างทำ ${pendingCount}${urgentPending > 0 ? ` (ด่วน ${urgentPending})` : ''} • เสร็จ ${doneCount}/${total}`);
    }

    const tabPending = card.querySelector('[data-hcl-filter="pending"]');
    const tabAll = card.querySelector('[data-hcl-filter="all"]');
    if (tabPending) {
      tabPending.textContent = `ค้างทำ (${pendingCount})`;
      tabPending.classList.toggle('active', this._checklistFilter === 'pending');
    }
    if (tabAll) {
      tabAll.textContent = `ทั้งหมด (${total})`;
      tabAll.classList.toggle('active', this._checklistFilter === 'all');
    }

    const btnClearDone = card.querySelector('#btnHomeClClearDone');
    if (btnClearDone) {
      btnClearDone.classList.toggle('hidden', doneCount === 0 || isImp);
      btnClearDone.textContent = `ล้างที่เสร็จ (${doneCount})`;
    }

    const listWrap = card.querySelector('#homeClListWrap');
    if (listWrap) {
      listWrap.innerHTML = this._renderChecklistRowsHtml(items, isImp);
      if (window.lucide) window.lucide.createIcons({ nodes: [listWrap] });
    }
  },

  _normalizeTask(raw) {
    if (!raw || typeof raw !== 'object') {
      return { id: 'cl_' + Date.now(), text: String(raw || ''), done: false, priority: 'normal', dueDate: '', createdAt: '' };
    }
    const p = raw.priority === 'urgent' || raw.priority === 'high' ? raw.priority : 'normal';
    const d = /^\d{4}-\d{2}-\d{2}/.test(String(raw.dueDate || '')) ? String(raw.dueDate).slice(0, 10) : '';
    return Object.assign({}, raw, {
      id: String(raw.id || ('cl_' + Date.now() + '_' + Math.random().toString(36).slice(2, 6))),
      text: String(raw.text || ''),
      done: Boolean(raw.done),
      priority: p,
      dueDate: d
    });
  },

  _sortChecklistItems(items) {
    const rankOf = (p) => (this.PRIORITY_META[p] ? this.PRIORITY_META[p].rank : 2);
    return [...items].sort((a, b) => {
      if (Boolean(a.done) !== Boolean(b.done)) return a.done ? 1 : -1;
      const ra = rankOf(a.priority);
      const rb = rankOf(b.priority);
      if (ra !== rb) return ra - rb;
      if (a.dueDate && b.dueDate && a.dueDate !== b.dueDate) return a.dueDate.localeCompare(b.dueDate);
      if (Boolean(a.dueDate) !== Boolean(b.dueDate)) return a.dueDate ? -1 : 1;
      return String(b.createdAt || '').localeCompare(String(a.createdAt || ''));
    });
  },

  _getTaskDueBadge(dueYmd, isDone) {
    const m = String(dueYmd || '').match(/^(\d{4})-(\d{2})-(\d{2})$/);
    if (!m) return null;
    const target = new Date(Number(m[1]), Number(m[2]) - 1, Number(m[3]));
    const now = new Date();
    const today = new Date(now.getFullYear(), now.getMonth(), now.getDate());
    const diff = Math.round((target.getTime() - today.getTime()) / 86400000);
    const shortLabel = `${target.getDate()} ${this.TH_MONTHS_SHORT[target.getMonth()]}`;

    if (isDone) return { label: shortLabel, cls: 'pill-due-muted' };
    if (diff < 0) return { label: `เลยกำหนด ${Math.abs(diff)} วัน`, cls: 'pill-overdue' };
    if (diff === 0) return { label: 'วันนี้', cls: 'pill-today' };
    if (diff === 1) return { label: 'พรุ่งนี้', cls: 'pill-soon' };
    return { label: shortLabel, cls: 'pill-due-muted' };
  },

  /* ==================== 11. App Dock / Favorites Customizer ==================== */

  _getAllDockCandidates() {
    const list = [];
    if (NEXUS.RBAC.canAccessApp('tools')) {
      NEXUS.RBAC.getVisibleTools().forEach(t => {
        const baseColor = t.color || '#0f2544';
        list.push({
          dockKey: 'tool:' + t.key,
          group: 'เครื่องมือด่วน (Quick Tools)',
          label: t.label,
          desc: t.desc,
          icon: t.icon,
          bg: `linear-gradient(145deg, ${baseColor} 0%, #091733 135%)`,
          shadowColor: baseColor
        });
      });
    }

    NEXUS.RBAC.getVisibleApps()
      .filter(a => a.key !== 'home')
      .forEach(a => {
        list.push({
          dockKey: 'app:' + a.key,
          group: 'แอปหลักใน NEXUS',
          label: a.shortLabel || a.label,
          desc: a.desc,
          icon: a.icon,
          bg: a.gradient || 'linear-gradient(145deg, #1d4ed8 0%, #091733 100%)',
          shadowColor: '#1d4ed8'
        });
      });

    if (NEXUS.RBAC.canAccessApp('portal')) {
      this._getPortalItems().forEach(p => {
        const baseColor = p.color || '#4338ca';
        list.push({
          dockKey: 'portal:' + p.id,
          group: 'ศูนย์รวมระบบ (Web Portal)',
          label: p.title,
          desc: p.category || p.url,
          icon: p.icon || 'globe',
          bg: `linear-gradient(145deg, ${baseColor} 0%, #091733 140%)`,
          shadowColor: baseColor
        });
      });
    }
    return list;
  },

  _getSavedDockKeys() {
    const st = NEXUS.STATE && NEXUS.STATE.settings ? NEXUS.STATE.settings : {};
    const raw = st.home_favorites;
    if (Array.isArray(raw) && raw.length > 0) return raw;
    if (typeof raw === 'string' && raw.trim()) {
      try {
        const parsed = JSON.parse(raw);
        if (Array.isArray(parsed) && parsed.length > 0) return parsed;
      } catch (e) {}
    }
    try {
      const cached = localStorage.getItem(this._getCacheKey('home_favorites'));
      if (cached) {
        const parsed = JSON.parse(cached);
        if (Array.isArray(parsed) && parsed.length > 0) return parsed;
      }
    } catch (e) {}
    return [...this.DEFAULT_DOCK_KEYS];
  },

  _resolveDockItems() {
    const candidates = this._getAllDockCandidates();
    const map = new Map(candidates.map(c => [c.dockKey, c]));
    const resolved = [];
    this._getSavedDockKeys().forEach(k => { if (map.has(k)) resolved.push(map.get(k)); });
    return resolved.length > 0 ? resolved : candidates.slice(0, 8);
  },

  _launchDockKey(dockKey) {
    if (!dockKey) return;
    const [kind, id] = String(dockKey).split(':');

    if (kind === 'app') {
      if (id === 'tools' && NEXUS.MOD_TOOLS) NEXUS.MOD_TOOLS._activeTool = null;
      NEXUS.APP.navigate(id);
      return;
    }
    if (kind === 'tool') {
      if (id === 'qr_bridge') {
        if (NEXUS.MOD_QR_BRIDGE) NEXUS.MOD_QR_BRIDGE.open({ url: '', autoCamera: false });
        return;
      }
      if (NEXUS.MOD_TOOLS) NEXUS.MOD_TOOLS._activeTool = id;
      NEXUS.APP.navigate('tools');
      return;
    }
    if (kind === 'portal') {
      const item = this._getPortalItems().find(p => p.id === id);
      if (!item) return;
      if (NEXUS.MOD_PORTAL && typeof NEXUS.MOD_PORTAL.openPortalItem === 'function') {
        NEXUS.MOD_PORTAL.openPortalItem(item);
      } else if (item.url) {
        window.open(item.url, '_blank', 'noopener,noreferrer');
      }
    }
  },

  openDockCustomizerModal() {
    if (NEXUS.AUTH.isImpersonating()) {
      return NEXUS.UI.toast('กรุณาออกจากโหมดจำลองมุมมองก่อนปรับแต่งเครื่องมือโปรด', 'error');
    }

    const esc = NEXUS.UI.escapeHtml;
    const candidates = this._getAllDockCandidates();
    const candMap = new Map(candidates.map(c => [c.dockKey, c]));
    let selectedKeys = this._resolveDockItems().map(x => x.dockKey);
    const groups = Array.from(new Set(candidates.map(c => c.group)));

    const renderOrderChips = () => {
      if (selectedKeys.length === 0) return `<p class="text-xs text-muted">ยังไม่ได้เลือกรายการปักหมุด</p>`;
      return selectedKeys.map((k, idx) => {
        const it = candMap.get(k);
        if (!it) return '';
        return `
          <div class="checklist-item" style="padding:7px 10px;">
            <div style="display:flex;align-items:center;gap:8px;min-width:0;">
              <span class="badge badge-navy">${idx + 1}</span>
              <span style="font-weight:600;font-size:0.86rem;">${esc(it.label)}</span>
            </div>
            <div style="display:flex;gap:3px;">
              <button type="button" class="btn-icon-sm" data-dk-up="${idx}" ${idx === 0 ? 'disabled' : ''}><i data-lucide="chevron-up"></i></button>
              <button type="button" class="btn-icon-sm" data-dk-down="${idx}" ${idx === selectedKeys.length - 1 ? 'disabled' : ''}><i data-lucide="chevron-down"></i></button>
              <button type="button" class="btn-icon-sm" data-dk-rm="${idx}" style="color:var(--danger);"><i data-lucide="x"></i></button>
            </div>
          </div>
        `;
      }).join('');
    };

    const bodyHtml = `
      <div style="display:flex;flex-direction:column;gap:14px;">
        <div>
          <div style="display:flex;align-items:center;justify-content:space-between;margin-bottom:6px;">
            <span class="text-xs text-muted" style="font-weight:700;">ลำดับเครื่องมือโปรด (<span id="dkSelCount">${selectedKeys.length}</span>/12 รายการ — แนะนำ 8 รายการสำหรับกริด 4×2):</span>
            <button type="button" id="btnDkResetDefault" class="btn btn-ghost btn-sm" style="font-size:0.75rem;">คืนค่าเริ่มต้น</button>
          </div>
          <div id="dkOrderWrap" class="checklist-list" style="margin-top:0;max-height:170px;overflow-y:auto;">
            ${renderOrderChips()}
          </div>
        </div>
        <hr style="border:none;border-top:1px dashed var(--border-color);margin:0;" />
        <div style="display:flex;flex-direction:column;gap:12px;max-height:260px;overflow-y:auto;padding-right:4px;">
          ${groups.map(grp => `
            <div>
              <div class="text-xs text-muted" style="font-weight:700;margin-bottom:6px;">${esc(grp)}</div>
              <div style="display:flex;flex-wrap:wrap;gap:6px;">
                ${candidates.filter(c => c.group === grp).map(c => `
                  <label class="check-chip">
                    <input type="checkbox" data-dk-chk="${esc(c.dockKey)}" ${selectedKeys.includes(c.dockKey) ? 'checked' : ''} />
                    <i data-lucide="${esc(c.icon)}" style="width:14px;height:14px;"></i>
                    <span>${esc(c.label)}</span>
                  </label>
                `).join('')}
              </div>
            </div>
          `).join('')}
        </div>
      </div>
    `;

    const footerHtml = `
      <button type="button" class="btn btn-outline" onclick="NEXUS.UI.closeModal()">ยกเลิก</button>
      <button type="button" id="btnDkSave" class="btn btn-primary">
        <i data-lucide="save"></i> บันทึกเครื่องมือโปรด
      </button>
    `;

    NEXUS.UI.openModal('ปรับแต่งเครื่องมือโปรดหน้าแรก', bodyHtml, footerHtml, { large: true });

    const syncCheckboxes = () => {
      document.querySelectorAll('#globalModalBody [data-dk-chk]').forEach(chk => {
        chk.checked = selectedKeys.includes(chk.getAttribute('data-dk-chk'));
      });
    };

    const syncUi = () => {
      const wrap = document.getElementById('dkOrderWrap');
      const cnt = document.getElementById('dkSelCount');
      if (cnt) cnt.textContent = String(selectedKeys.length);
      if (wrap) {
        wrap.innerHTML = renderOrderChips();
        wrap.querySelectorAll('[data-dk-up]').forEach(btn => {
          btn.addEventListener('click', () => {
            const i = Number(btn.getAttribute('data-dk-up'));
            if (i > 0) {
              [selectedKeys[i - 1], selectedKeys[i]] = [selectedKeys[i], selectedKeys[i - 1]];
              syncUi();
            }
          });
        });
        wrap.querySelectorAll('[data-dk-down]').forEach(btn => {
          btn.addEventListener('click', () => {
            const i = Number(btn.getAttribute('data-dk-down'));
            if (i < selectedKeys.length - 1) {
              [selectedKeys[i], selectedKeys[i + 1]] = [selectedKeys[i + 1], selectedKeys[i]];
              syncUi();
            }
          });
        });
        wrap.querySelectorAll('[data-dk-rm]').forEach(btn => {
          btn.addEventListener('click', () => {
            selectedKeys.splice(Number(btn.getAttribute('data-dk-rm')), 1);
            syncCheckboxes();
            syncUi();
          });
        });
        if (window.lucide) window.lucide.createIcons({ nodes: [wrap] });
      }
    };

    document.querySelectorAll('#globalModalBody [data-dk-chk]').forEach(chk => {
      chk.addEventListener('change', () => {
        const key = chk.getAttribute('data-dk-chk');
        if (chk.checked) {
          if (selectedKeys.length >= 12) {
            chk.checked = false;
            NEXUS.UI.toast('เลือกเครื่องมือโปรดได้สูงสุด 12 รายการ', 'warning');
            return;
          }
          if (!selectedKeys.includes(key)) selectedKeys.push(key);
        } else {
          selectedKeys = selectedKeys.filter(k => k !== key);
        }
        syncUi();
      });
    });

    const btnReset = document.getElementById('btnDkResetDefault');
    if (btnReset) {
      btnReset.addEventListener('click', () => {
        selectedKeys = this.DEFAULT_DOCK_KEYS.filter(k => candMap.has(k));
        syncCheckboxes();
        syncUi();
      });
    }

    const btnSave = document.getElementById('btnDkSave');
    if (btnSave) {
      btnSave.addEventListener('click', async () => {
        const finalKeys = selectedKeys.length > 0 ? selectedKeys : this.DEFAULT_DOCK_KEYS.filter(k => candMap.has(k));
        if (!NEXUS.STATE.settings) NEXUS.STATE.settings = {};
        NEXUS.STATE.settings.home_favorites = finalKeys;
        this._saveLocalCache('home_favorites', finalKeys);
        if (NEXUS.APP && NEXUS.APP.saveLocalCache) NEXUS.APP.saveLocalCache();

        try {
          NEXUS.UI.showLoading('กำลังบันทึกเครื่องมือโปรดลง Google Sheets...');
          await NEXUS.API.call('personal_settings_save', { key: 'home_favorites', value: finalKeys });
          NEXUS.UI.closeModal();
          this.render();
          NEXUS.UI.toast('อัปเดตเครื่องมือโปรดเรียบร้อยแล้ว', 'success');
        } catch (err) {
          NEXUS.UI.closeModal();
          this.render();
          NEXUS.UI.toast('บันทึกในเครื่องแล้ว (ซิงก์ Sheets ไม่สำเร็จ)', 'warning');
        } finally {
          NEXUS.UI.hideLoading();
        }
      });
    }

    syncUi();
  },

  /* ==================== 12. Helpers ==================== */

  _getSyncStatusLabel() {
    if (NEXUS.APP && NEXUS.APP._isSyncing) {
      return NEXUS.STATE.isCacheHydrated ? 'กำลังอัปเดต...' : 'กำลังซิงก์...';
    }
    if (NEXUS.STATE.lastSyncAt) {
      const t = new Date(NEXUS.STATE.lastSyncAt).toLocaleTimeString('th-TH', { hour: '2-digit', minute: '2-digit' });
      return `ซิงก์ ${t} น.`;
    }
    return 'พร้อมใช้งาน';
  },

  _getAvailableCaptureTargets({ canChecklist, canNotes, canVault, canMiniUtils }) {
    const arr = [];
    if (canChecklist) {
      arr.push({
        key: 'checklist',
        label: 'Checklist',
        icon: 'check-square',
        actionLabel: 'เพิ่มงาน',
        placeholder: 'พิมพ์งานที่ต้องทำ (ใส่ !ด่วน หรือ @วันนี้ ได้ • ขึ้นบรรทัดใหม่ = เพิ่มหลายข้อ)...'
      });
    }
    if (canNotes) {
      arr.push({
        key: 'note',
        label: 'โน้ต',
        icon: 'notebook-pen',
        actionLabel: 'บันทึกโน้ต',
        placeholder: 'จดบันทึกงานหรือไอเดียลงสมุดโน้ตทันที...'
      });
    }
    if (canVault) {
      arr.push({
        key: 'vault',
        label: 'คลัง',
        icon: 'folder-kanban',
        actionLabel: 'เก็บลงคลัง',
        placeholder: 'วางลิงก์ https://... หรือข้อความเก็บเข้าคลัง...'
      });
    }
    if (canMiniUtils) {
      arr.push({
        key: 'scratchpad',
        label: 'คลิปบอร์ด',
        icon: 'clipboard-paste',
        actionLabel: 'ส่งขึ้นคลาวด์',
        placeholder: 'วางข้อความ/ลิงก์โยนข้ามเครื่อง คอม ↔ มือถือ...'
      });
    }
    return arr;
  },

  _formatFullThaiDate(d) {
    return `วัน${this.TH_DAYS_FULL[d.getDay()]}ที่ ${d.getDate()} ${this.TH_MONTHS_FULL[d.getMonth()]} ${d.getFullYear() + 543}`;
  },

  _formatFullEngDate(d) {
    return `${this.EN_DAYS_FULL[d.getDay()]}, ${this.EN_MONTHS_FULL[d.getMonth()]} ${d.getDate()}, ${d.getFullYear()}`;
  },

  _formatShortYmdTH(ymd) {
    const m = String(ymd || '').match(/^(\d{4})-(\d{2})-(\d{2})/);
    if (!m) return ymd;
    return `${Number(m[3])} ${this.TH_MONTHS_SHORT[Number(m[2]) - 1]} ${Number(m[1]) + 543}`;
  },

  _todayYmd() {
    const d = new Date();
    return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
  },

  _offsetYmd(days) {
    const d = new Date();
    d.setDate(d.getDate() + Number(days || 0));
    return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
  },

  _haptic() {
    try { if (navigator.vibrate) navigator.vibrate(12); } catch (e) {}
  },

  _getNotes() {
    const list = Array.isArray(NEXUS.STATE.notesItems) ? [...NEXUS.STATE.notesItems] : [];
    list.sort((a, b) => {
      if (Boolean(a.pinned) !== Boolean(b.pinned)) return a.pinned ? -1 : 1;
      return String(b.updatedAt || '').localeCompare(String(a.updatedAt || ''));
    });
    return list;
  },

  _getVaultItems() {
    const list = Array.isArray(NEXUS.STATE.vaultItems) ? [...NEXUS.STATE.vaultItems] : [];
    list.sort((a, b) => {
      if (Boolean(a.pinned) !== Boolean(b.pinned)) return a.pinned ? -1 : 1;
      return String(b.updatedAt || '').localeCompare(String(a.updatedAt || ''));
    });
    return list;
  },

  _getPortalItems() {
    const list = Array.isArray(NEXUS.STATE.portalItems) ? [...NEXUS.STATE.portalItems] : [];
    list.sort((a, b) => {
      if (Boolean(a.pinned) !== Boolean(b.pinned)) return a.pinned ? -1 : 1;
      return String(a.title || '').localeCompare(String(b.title || ''), 'th');
    });
    return list;
  },

  _getChecklist() {
    let arr = [];
    const raw = NEXUS.STATE && NEXUS.STATE.settings ? NEXUS.STATE.settings.checklist : null;
    if (Array.isArray(raw)) {
      arr = raw;
    } else if (typeof raw === 'string' && raw.trim()) {
      try {
        const parsed = JSON.parse(raw);
        if (Array.isArray(parsed)) arr = parsed;
      } catch (e) {}
    } else {
      try {
        const cached = localStorage.getItem(this._getCacheKey('checklist'));
        if (cached) {
          const parsed = JSON.parse(cached);
          if (Array.isArray(parsed)) arr = parsed;
        }
      } catch (e) {}
    }
    return arr.map(x => this._normalizeTask(x));
  },

  _getCacheKey(name) {
    const u = NEXUS.AUTH && NEXUS.AUTH.getActiveUser ? NEXUS.AUTH.getActiveUser() : null;
    return `nexus_${name}_` + (u && u.userId ? u.userId : 'default');
  },

  _saveLocalCache(name, val) {
    try {
      localStorage.setItem(this._getCacheKey(name), typeof val === 'string' ? val : JSON.stringify(val));
    } catch (e) {}
  },

  _extractHost(rawUrl) {
    try { return new URL(rawUrl).hostname; } catch (e) { return String(rawUrl || '').slice(0, 48); }
  }
};
