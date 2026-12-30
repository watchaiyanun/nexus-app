/**
 * js/03b_mod_home_widgets.js (v8.7 — Complete Edition: Quick Capture + Modern Focus Checklist v8.7 + Portal Hub แบบ A)
 * ฉบับเต็มสมบูรณ์พร้อมใช้งาน ไม่ตัดทอน (ต้องโหลดต่อจาก js/03_mod_home.js ใน index.html)
 * ประกอบด้วยครบทั้ง 3 วิดเจ็ตหลักของหน้าแรก NEXUS:
 *   1. Quick Capture Bar (Segmented Control: Checklist / โน้ต / คลังเอกสาร / คลิปบอร์ดข้ามเครื่อง)
 *   2. Quick Checklist โฉมใหม่ (v8.7 — Modern Focus Edition):
 *      - วงแหวนความคืบหน้าสด (Animated Progress Ring) + ปุ่ม "ส่ง LINE" 1 คลิก
 *      - แท็บโฟกัส 3 มุมมอง: ค้างทำ | ด่วน/วันนี้ | เสร็จแล้ว
 *      - ช่องเพิ่มงานเร็วแบบ Progressive Disclosure (แตะพิมพ์แล้วกางชิปเลือกความด่วน/วันส่ง 1 แตะ + รองรับ !ด่วน @วันนี้ และวางหลายบรรทัด)
 *      - แถวงาน 2 ชั้นกดง่ายบนมือถือ + แก้ไขด่วนในบรรทัด (Inline Edit) + เมนู ⋯ Action Sheet (แก้/ปรับความด่วน/โยนลง Google Calendar/ก๊อป/ลบ)
 *      - คุมความยาวหน้าแรกอัตโนมัติ (แสดง 5 งานสำคัญสุด + ปุ่มแสดงเพิ่ม) + แถบ Undo 4.5 วินาทีกันมือลั่น
 *   3. ศูนย์รวมระบบงานด่วนแบบ A (Flagship Scalable Portal Hub — รองรับ 50+ ระบบโดยหน้าแรกไม่ยาว):
 *      - แท็บแรก "📌 ด่วน" (ปักหมุด + ใช้ล่าสุด) + แท็บ "ทั้งหมด" ปัดซ้าย-ขวาแยกหมวดบนมือถือ + สลับตาราง 2 คอลัมน์ / รายการ
 *      - ช่องกรองชื่อระบบอัตโนมัติเมื่อมี > 8 ระบบ + แทนที่ไอคอนลูกโลกสีเทาเบลอด้วย 2.5D Squircle คมชัด
 */
window.NEXUS = window.NEXUS || {};
NEXUS.MOD_HOME = NEXUS.MOD_HOME || {};

Object.assign(NEXUS.MOD_HOME, {
  // สถานะ Quick Capture
  _captureSubmitting: false,

  // สถานะ Quick Checklist v8.7 (Modern Focus)
  _clDraftPriority: 'normal', // 'normal' | 'high' | 'urgent'
  _clDraftDueDate: '',        // '' | 'YYYY-MM-DD'
  _clAddBarExpanded: false,
  _clShowAllMap: {},          // { pending: bool, focus: bool, done: bool }
  _clPageSize: 5,
  _clUndoMessage: '',

  // สถานะศูนย์รวมระบบงานด่วนแบบ A
  _portalCatFilter: 'quick',  // 'quick' | 'all' | '<ชื่อหมวดหมู่>'
  _portalViewMode: '',        // 'grid' | 'list'
  _portalSearchQuery: '',
  _portalExpandedMap: {},
  _portalPageSize: 6,

  /* ==================== 0. Scoped CSS (Quick Capture + Checklist v8.7 + Portal Hub แบบ A) ==================== */

  _injectPortalWidgetStylesOnce() {
    ['nxHomePortalV85Styles', 'nxHomePortalV86Styles', 'nxHomeWidgetsV87Styles'].forEach(oldId => {
      const el = document.getElementById(oldId);
      if (el) el.remove();
    });

    const style = document.createElement('style');
    style.id = 'nxHomeWidgetsV87Styles';
    style.textContent = `
      /* ==================== 1. QUICK CAPTURE BAR ==================== */
      .nx-qc-seg {
        display: grid;
        grid-template-columns: repeat(auto-fit, minmax(72px, 1fr));
        gap: 4px;
        padding: 4px;
        border-radius: 12px;
        background: var(--bg-subtle, #f1f5f9);
        border: 1px solid var(--border-color, #e2e8f0);
        margin-bottom: 10px;
      }
      .nx-qc-seg-btn {
        display: inline-flex;
        align-items: center;
        justify-content: center;
        gap: 5px;
        padding: 6px 8px;
        border-radius: 9px;
        border: none;
        background: transparent;
        color: var(--text-secondary, #475569);
        font-size: 0.77rem;
        font-weight: 700;
        cursor: pointer;
        white-space: nowrap;
        transition: all 0.15s ease;
      }
      .nx-qc-seg-btn svg { width: 13px; height: 13px; flex-shrink: 0; }
      .nx-qc-seg-btn:hover { color: var(--text-primary, #0f172a); }
      .nx-qc-seg-btn.active {
        background: var(--navy-800, #0f2544);
        color: #ffffff;
        box-shadow: 0 2px 8px rgba(15, 37, 68, 0.2);
      }
      .nx-qc-form {
        display: flex;
        flex-direction: column;
        gap: 8px;
      }
      .nx-qc-title-inp {
        width: 100%;
        padding: 8px 11px;
        border-radius: 10px;
        border: 1px solid var(--border-color, #e2e8f0);
        background: var(--bg-subtle, #f8fafc);
        color: var(--text-primary, #0f172a);
        font-size: 0.84rem;
        font-weight: 600;
        font-family: inherit;
      }
      .nx-qc-title-inp:focus {
        outline: none;
        border-color: var(--navy-700, #1e3a8a);
        background: var(--bg-surface, #ffffff);
      }
      .nx-qc-textarea {
        width: 100%;
        min-height: 78px;
        padding: 10px 12px;
        border-radius: 12px;
        border: 1.5px solid var(--border-color, #e2e8f0);
        background: var(--bg-subtle, #f8fafc);
        color: var(--text-primary, #0f172a);
        font-size: 0.86rem;
        line-height: 1.5;
        font-family: inherit;
        resize: vertical;
        transition: border-color 0.15s ease, background 0.15s ease, box-shadow 0.15s ease;
      }
      .nx-qc-textarea:focus {
        outline: none;
        border-color: var(--gold-500, #d97706);
        background: var(--bg-surface, #ffffff);
        box-shadow: 0 0 0 3px rgba(217, 119, 6, 0.12);
      }
      .nx-qc-foot {
        display: flex;
        align-items: center;
        justify-content: space-between;
        gap: 8px;
        flex-wrap: wrap;
      }
      .nx-qc-clip-preview {
        margin-top: 8px;
        padding: 8px 10px;
        border-radius: 10px;
        background: var(--bg-subtle, #f8fafc);
        border: 1px dashed var(--border-strong, #cbd5e1);
        display: flex;
        align-items: center;
        justify-content: space-between;
        gap: 8px;
      }
      .nx-qc-clip-text {
        flex: 1;
        min-width: 0;
        font-size: 0.76rem;
        color: var(--text-secondary, #475569);
        white-space: nowrap;
        overflow: hidden;
        text-overflow: ellipsis;
      }

      /* ==================== 2. QUICK CHECKLIST v8.7 (MODERN FOCUS) ==================== */
      .nx-cl-head-left {
        display: flex;
        align-items: center;
        gap: 8px;
        min-width: 0;
      }
      .nx-cl-ring-wrap {
        position: relative;
        width: 34px;
        height: 34px;
        display: inline-flex;
        align-items: center;
        justify-content: center;
        flex-shrink: 0;
      }
      .nx-cl-ring-svg {
        width: 34px;
        height: 34px;
        transform: rotate(-90deg);
      }
      .nx-cl-ring-bg {
        fill: none;
        stroke: var(--border-color, #e2e8f0);
        stroke-width: 3.4;
      }
      .nx-cl-ring-fg {
        fill: none;
        stroke: var(--cl-ring-color, #1d4ed8);
        stroke-width: 3.4;
        stroke-linecap: round;
        transition: stroke-dashoffset 0.35s ease, stroke 0.25s ease;
      }
      .nx-cl-ring-pct {
        position: absolute;
        font-family: 'Prompt', sans-serif;
        font-size: 0.6rem;
        font-weight: 800;
        color: var(--text-primary, #0f172a);
      }

      /* แท็บโฟกัส 3 มุมมอง */
      .nx-cl-tabs {
        display: grid;
        grid-template-columns: repeat(3, minmax(0, 1fr));
        gap: 4px;
        padding: 4px;
        border-radius: 11px;
        background: var(--bg-subtle, #f1f5f9);
        border: 1px solid var(--border-color, #e2e8f0);
        margin-bottom: 10px;
      }
      .nx-cl-tab {
        display: inline-flex;
        align-items: center;
        justify-content: center;
        gap: 5px;
        padding: 6px 4px;
        border-radius: 8px;
        border: none;
        background: transparent;
        color: var(--text-secondary, #475569);
        font-size: 0.76rem;
        font-weight: 700;
        cursor: pointer;
        white-space: nowrap;
        min-width: 0;
        transition: all 0.15s ease;
      }
      .nx-cl-tab.active {
        background: var(--navy-800, #0f2544);
        color: #ffffff;
        box-shadow: 0 2px 7px rgba(15, 37, 68, 0.2);
      }
      .nx-cl-tab-cnt {
        font-size: 0.67rem;
        font-weight: 800;
        padding: 1px 5px;
        border-radius: 99px;
        background: rgba(15, 23, 42, 0.08);
      }
      .nx-cl-tab.active .nx-cl-tab-cnt {
        background: rgba(255, 255, 255, 0.22);
        color: #fde68a;
      }

      /* ช่องเพิ่มงานเร็วแบบ Progressive Disclosure */
      .nx-cl-add-box {
        border-radius: 12px;
        background: var(--bg-subtle, #f8fafc);
        border: 1.5px solid var(--border-color, #e2e8f0);
        padding: 6px 7px;
        margin-bottom: 10px;
        transition: border-color 0.15s ease, background 0.15s ease, box-shadow 0.15s ease;
      }
      .nx-cl-add-box:focus-within,
      .nx-cl-add-box.is-expanded {
        border-color: var(--gold-500, #d97706);
        background: var(--bg-surface, #ffffff);
        box-shadow: 0 0 0 3px rgba(217, 119, 6, 0.12);
      }
      .nx-cl-add-row {
        display: flex;
        align-items: center;
        gap: 6px;
      }
      #homeChecklistCard input.nx-cl-add-input,
      #homeChecklistCard input.nx-cl-add-input:focus {
        flex: 1;
        min-width: 0;
        border: none !important;
        outline: none !important;
        box-shadow: none !important;
        background: transparent !important;
        color: var(--text-primary, #0f172a);
        font-size: 0.87rem;
        padding: 6px 6px !important;
        margin: 0 !important;
        height: auto !important;
        min-height: 0 !important;
        font-family: inherit;
      }
      .nx-cl-chips-drawer {
        margin-top: 8px;
        padding-top: 8px;
        border-top: 1px dashed var(--border-color, #e2e8f0);
        display: flex;
        flex-direction: column;
        gap: 7px;
      }
      .nx-cl-chip-line {
        display: flex;
        align-items: center;
        gap: 5px;
        flex-wrap: wrap;
      }
      .nx-cl-chip-lbl {
        font-size: 0.7rem;
        font-weight: 700;
        color: var(--text-muted, #64748b);
        min-width: 42px;
      }
      .nx-cl-opt-chip {
        display: inline-flex;
        align-items: center;
        gap: 4px;
        padding: 4px 9px;
        border-radius: 99px;
        border: 1px solid var(--border-color, #cbd5e1);
        background: var(--bg-subtle, #f8fafc);
        color: var(--text-secondary, #475569);
        font-size: 0.72rem;
        font-weight: 600;
        cursor: pointer;
        transition: all 0.13s ease;
      }
      .nx-cl-opt-chip.active {
        background: var(--navy-800, #0f2544);
        border-color: var(--navy-800, #0f2544);
        color: #ffffff;
      }
      .nx-cl-opt-chip.p-urgent.active { background: #dc2626; border-color: #dc2626; }
      .nx-cl-opt-chip.p-high.active { background: #d97706; border-color: #d97706; }
      .nx-cl-date-mini {
        padding: 3px 7px;
        border-radius: 99px;
        border: 1px solid var(--border-strong, #cbd5e1);
        background: var(--bg-surface, #ffffff);
        color: var(--text-primary, #0f172a);
        font-size: 0.72rem;
        font-family: inherit;
      }

      /* รายการแถวงาน 2 ชั้น สะอาดตา */
      .nx-cl-list {
        display: flex;
        flex-direction: column;
        gap: 7px;
      }
      .nx-cl-item {
        display: flex;
        align-items: flex-start;
        gap: 10px;
        padding: 10px 10px 10px 11px;
        border-radius: 12px;
        background: var(--bg-subtle, #f8fafc);
        border: 1px solid var(--border-color, #e2e8f0);
        border-left: 3.5px solid var(--cl-accent, #cbd5e1);
        transition: border-color 0.15s ease, background 0.15s ease, transform 0.12s ease;
      }
      .nx-cl-item:hover {
        background: var(--bg-surface, #ffffff);
        border-color: var(--border-strong, #cbd5e1);
        border-left-color: var(--cl-accent, #1d4ed8);
      }
      .nx-cl-item.is-urgent { --cl-accent: #dc2626; background: rgba(220, 38, 38, 0.03); }
      .nx-cl-item.is-high { --cl-accent: #d97706; }
      .nx-cl-item.is-done {
        --cl-accent: #16a34a;
        opacity: 0.72;
      }

      .nx-cl-check-btn {
        width: 24px;
        height: 24px;
        margin-top: 1px;
        border-radius: 99px;
        border: 2px solid var(--cl-accent, #94a3b8);
        background: var(--bg-surface, #ffffff);
        color: #ffffff;
        display: inline-flex;
        align-items: center;
        justify-content: center;
        flex-shrink: 0;
        cursor: pointer;
        transition: all 0.15s ease;
      }
      .nx-cl-check-btn:hover { transform: scale(1.08); }
      .nx-cl-check-btn.is-checked {
        background: #16a34a;
        border-color: #16a34a;
      }
      .nx-cl-check-btn svg { width: 14px; height: 14px; }

      .nx-cl-item-body {
        flex: 1;
        min-width: 0;
        cursor: pointer;
      }
      .nx-cl-item-text {
        font-size: 0.89rem;
        font-weight: 600;
        color: var(--text-primary, #0f172a);
        line-height: 1.38;
        word-break: break-word;
      }
      .nx-cl-item.is-done .nx-cl-item-text {
        text-decoration: line-through;
        color: var(--text-muted, #64748b);
      }
      .nx-cl-badges {
        display: flex;
        align-items: center;
        gap: 5px;
        flex-wrap: wrap;
        margin-top: 4px;
      }
      .nx-cl-pill {
        display: inline-flex;
        align-items: center;
        gap: 3px;
        padding: 1px 7px;
        border-radius: 99px;
        font-size: 0.68rem;
        font-weight: 700;
      }
      .nx-cl-pill.pill-urgent { background: rgba(220, 38, 38, 0.12); color: #b91c1c; }
      .nx-cl-pill.pill-high { background: rgba(217, 119, 6, 0.14); color: #b45309; }
      .nx-cl-pill.pill-overdue { background: rgba(220, 38, 38, 0.14); color: #b91c1c; }
      .nx-cl-pill.pill-today { background: rgba(37, 99, 235, 0.12); color: #1d4ed8; }
      .nx-cl-pill.pill-soon { background: rgba(217, 119, 6, 0.12); color: #b45309; }
      .nx-cl-pill.pill-due-muted { background: rgba(100, 116, 139, 0.12); color: #475569; }
      [data-theme="dark"] .nx-cl-pill.pill-urgent,
      [data-theme="dark"] .nx-cl-pill.pill-overdue { color: #fda4af; }
      [data-theme="dark"] .nx-cl-pill.pill-high,
      [data-theme="dark"] .nx-cl-pill.pill-soon { color: #fbbf24; }
      [data-theme="dark"] .nx-cl-pill.pill-today { color: #93c5fd; }
      [data-theme="dark"] .nx-cl-pill.pill-due-muted { color: #cbd5e1; }

      .nx-cl-more-btn {
        width: 30px;
        height: 30px;
        border-radius: 8px;
        border: 1px solid transparent;
        background: transparent;
        color: var(--text-muted, #64748b);
        display: inline-flex;
        align-items: center;
        justify-content: center;
        cursor: pointer;
        flex-shrink: 0;
        transition: all 0.13s ease;
      }
      .nx-cl-more-btn:hover {
        background: var(--bg-hover, #e2e8f0);
        color: var(--text-primary, #0f172a);
      }
      .nx-cl-more-btn svg { width: 16px; height: 16px; }

      /* โหมดแก้ไขด่วนในบรรทัด (Inline Edit) */
      .nx-cl-edit-box {
        padding: 10px 11px;
        border-radius: 12px;
        background: var(--bg-surface, #ffffff);
        border: 1.5px solid var(--gold-500, #d97706);
        box-shadow: 0 4px 14px rgba(217, 119, 6, 0.12);
        display: flex;
        flex-direction: column;
        gap: 8px;
      }
      .nx-cl-edit-inp {
        width: 100%;
        padding: 7px 10px;
        border-radius: 9px;
        border: 1px solid var(--border-strong, #cbd5e1);
        background: var(--bg-subtle, #f8fafc);
        color: var(--text-primary, #0f172a);
        font-size: 0.88rem;
        font-weight: 600;
        font-family: inherit;
      }

      /* แถบ Undo ลอยด้านล่างการ์ด Checklist */
      .nx-cl-undo-bar {
        margin-top: 10px;
        padding: 9px 12px;
        border-radius: 11px;
        background: #0f2544;
        color: #ffffff;
        display: flex;
        align-items: center;
        justify-content: space-between;
        gap: 10px;
        font-size: 0.78rem;
        box-shadow: 0 6px 18px rgba(9, 23, 51, 0.24);
      }
      .nx-cl-undo-btn {
        border: 1px solid rgba(253, 230, 138, 0.5);
        background: rgba(217, 119, 6, 0.26);
        color: #fde68a;
        font-size: 0.76rem;
        font-weight: 700;
        padding: 4px 10px;
        border-radius: 8px;
        cursor: pointer;
        white-space: nowrap;
        display: inline-flex;
        align-items: center;
        gap: 4px;
      }

      /* Floating Action Sheet สำหรับเมนู ⋯ ของ Checklist */
      .nx-cl-as-backdrop {
        position: fixed;
        inset: 0;
        z-index: 9999;
        background: rgba(9, 23, 51, 0.54);
        backdrop-filter: blur(3px);
        display: flex;
        align-items: flex-end;
        justify-content: center;
        padding: 12px;
      }
      @media (min-width: 720px) {
        .nx-cl-as-backdrop { align-items: center; }
      }
      .nx-cl-as-panel {
        width: 100%;
        max-width: 390px;
        border-radius: 18px;
        background: var(--bg-surface, #ffffff);
        border: 1px solid var(--border-color, #e2e8f0);
        box-shadow: 0 18px 46px rgba(9, 23, 51, 0.34);
        overflow: hidden;
      }
      .nx-cl-as-head {
        padding: 13px 15px 10px;
        border-bottom: 1px solid var(--border-color, #e2e8f0);
        display: flex;
        align-items: flex-start;
        justify-content: space-between;
        gap: 8px;
      }
      .nx-cl-as-list {
        padding: 7px;
        display: flex;
        flex-direction: column;
        gap: 3px;
      }
      .nx-cl-as-item {
        width: 100%;
        display: flex;
        align-items: center;
        gap: 10px;
        padding: 10px 12px;
        border-radius: 10px;
        border: none;
        background: transparent;
        color: var(--text-primary, #0f172a);
        font-size: 0.87rem;
        font-weight: 600;
        text-align: left;
        cursor: pointer;
      }
      .nx-cl-as-item:hover { background: var(--bg-subtle, #f1f5f9); }
      .nx-cl-as-item.is-danger { color: #dc2626; }
      .nx-cl-as-item svg { width: 16px; height: 16px; flex-shrink: 0; }

      /* ==================== 3. PORTAL HUB แบบ A (SCALABLE 50+ SYSTEMS) ==================== */
      .nx-pt-head {
        display: flex;
        align-items: center;
        justify-content: space-between;
        gap: 8px;
        flex-wrap: nowrap;
        margin-bottom: 11px;
      }
      .nx-pt-head-left {
        display: flex;
        align-items: center;
        gap: 8px;
        min-width: 0;
        flex: 1;
      }
      .nx-pt-head-left .nx-card-title {
        white-space: nowrap;
        overflow: hidden;
        text-overflow: ellipsis;
        margin: 0;
      }
      .nx-pt-head-right {
        display: flex;
        align-items: center;
        gap: 6px;
        flex-shrink: 0;
      }
      .nx-pt-view-toggle {
        display: inline-flex;
        align-items: center;
        padding: 2px;
        border-radius: 99px;
        background: var(--bg-subtle, #f1f5f9);
        border: 1px solid var(--border-color, #e2e8f0);
      }
      .nx-pt-view-btn {
        width: 26px;
        height: 26px;
        border-radius: 99px;
        border: none;
        background: transparent;
        color: var(--text-muted, #64748b);
        display: inline-flex;
        align-items: center;
        justify-content: center;
        cursor: pointer;
        transition: all 0.14s ease;
      }
      .nx-pt-view-btn svg { width: 13px; height: 13px; }
      .nx-pt-view-btn.active {
        background: var(--navy-800, #0f2544);
        color: #ffffff;
        box-shadow: 0 2px 6px rgba(15, 37, 68, 0.22);
      }
      .nx-pt-add-btn {
        display: inline-flex;
        align-items: center;
        gap: 5px;
        padding: 5px 11px;
        border-radius: 99px;
        border: 1px solid var(--border-strong, #cbd5e1);
        background: var(--bg-surface, #ffffff);
        color: var(--text-primary, #0f172a);
        font-size: 0.78rem;
        font-weight: 600;
        cursor: pointer;
        white-space: nowrap;
        transition: all 0.15s ease;
      }
      .nx-pt-add-btn:hover {
        border-color: var(--navy-700, #1e3a8a);
        background: var(--bg-subtle, #f8fafc);
      }
      .nx-pt-add-btn svg { width: 14px; height: 14px; }
      .nx-pt-manage-btn { white-space: nowrap; flex-shrink: 0; }
      .nx-pt-desktop-only { display: inline; }

      .nx-pt-tabs {
        display: flex;
        align-items: center;
        gap: 7px;
        overflow-x: auto;
        flex-wrap: nowrap;
        padding-bottom: 4px;
        margin-bottom: 11px;
        -webkit-overflow-scrolling: touch;
        scrollbar-width: none;
      }
      .nx-pt-tabs::-webkit-scrollbar { display: none; }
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
        white-space: nowrap;
        flex-shrink: 0;
        transition: all 0.15s ease;
      }
      .nx-pt-tab:hover {
        border-color: var(--navy-700, #1e3a8a);
        color: var(--text-primary, #0f172a);
      }
      .nx-pt-tab.active {
        background: var(--navy-800, #0f2544);
        border-color: var(--navy-800, #0f2544);
        color: #ffffff;
      }
      .nx-pt-tab.is-quick-tab.active {
        background: linear-gradient(135deg, #0f2544 0%, #1e3a8a 100%);
        border-color: #1e3a8a;
      }
      .nx-pt-tab-dot { width: 7px; height: 7px; border-radius: 99px; flex-shrink: 0; }
      .nx-pt-tab-cnt {
        font-size: 0.7rem;
        font-weight: 700;
        padding: 1px 6px;
        border-radius: 99px;
        background: rgba(15, 23, 42, 0.08);
        color: inherit;
      }
      .nx-pt-tab.active .nx-pt-tab-cnt { background: rgba(255, 255, 255, 0.22); color: #ffffff; }

      .nx-pt-search-wrap {
        position: relative;
        display: flex;
        align-items: center;
        margin-bottom: 12px;
      }
      .nx-pt-search-ico {
        position: absolute;
        left: 11px;
        width: 14px;
        height: 14px;
        color: var(--text-muted, #94a3b8);
        pointer-events: none;
      }
      .nx-pt-search-input {
        width: 100%;
        padding: 7px 32px 7px 32px;
        border-radius: 10px;
        border: 1px solid var(--border-color, #e2e8f0);
        background: var(--bg-subtle, #f8fafc);
        color: var(--text-primary, #0f172a);
        font-size: 0.82rem;
        font-family: inherit;
      }
      .nx-pt-search-input:focus {
        outline: none;
        border-color: var(--navy-700, #1e3a8a);
        background: var(--bg-surface, #ffffff);
      }
      .nx-pt-search-clear {
        position: absolute;
        right: 6px;
        width: 24px;
        height: 24px;
        border-radius: 99px;
        border: none;
        background: transparent;
        color: var(--text-muted, #64748b);
        display: inline-flex;
        align-items: center;
        justify-content: center;
        cursor: pointer;
      }
      .nx-pt-search-clear svg { width: 13px; height: 13px; }

      .nx-pt-subbar {
        display: flex;
        align-items: center;
        justify-content: space-between;
        gap: 8px;
        margin-bottom: 9px;
        font-size: 0.74rem;
        color: var(--text-muted, #64748b);
      }
      .nx-pt-groups { display: flex; flex-direction: column; gap: 15px; }
      .nx-pt-group-head { display: flex; align-items: center; gap: 8px; margin-bottom: 9px; }
      .nx-pt-group-pill {
        display: inline-flex;
        align-items: center;
        gap: 6px;
        padding: 4px 11px;
        border-radius: 99px;
        font-size: 0.77rem;
        font-weight: 700;
        background: var(--grp-bg, rgba(37, 99, 235, 0.1));
        color: var(--grp-color, #1d4ed8);
        border: none;
        cursor: pointer;
        flex-shrink: 0;
      }
      .nx-pt-group-pill svg { width: 13px; height: 13px; }
      .nx-pt-group-line { flex: 1; height: 1px; background: var(--border-color, #e2e8f0); }
      .nx-pt-swipe-hint {
        display: none;
        font-size: 0.7rem;
        font-weight: 600;
        color: var(--text-muted, #94a3b8);
        white-space: nowrap;
        flex-shrink: 0;
      }
      .nx-pt-bento { display: grid; grid-template-columns: repeat(auto-fill, minmax(275px, 1fr)); gap: 10px; }
      .nx-pt-compact-grid { display: grid; grid-template-columns: repeat(auto-fill, minmax(195px, 1fr)); gap: 10px; }
      .nx-pt-carousel { display: grid; grid-template-columns: repeat(auto-fill, minmax(265px, 1fr)); gap: 10px; }

      .nx-pt-card {
        position: relative;
        display: flex;
        align-items: center;
        gap: 11px;
        padding: 11px 12px;
        border-radius: 14px;
        background: var(--bg-surface, #ffffff);
        border: 1px solid var(--border-color, #e2e8f0);
        border-left: 3.5px solid var(--pt-accent, #1d4ed8);
        cursor: pointer;
        text-align: left;
        transition: transform 0.16s ease, box-shadow 0.16s ease, border-color 0.16s ease;
        min-width: 0;
      }
      .nx-pt-card:hover {
        transform: translateY(-2px);
        box-shadow: 0 8px 20px rgba(15, 23, 42, 0.08);
        border-color: var(--pt-accent, #1d4ed8);
      }

      .nx-pt-tile-card {
        position: relative;
        display: flex;
        flex-direction: column;
        gap: 8px;
        padding: 11px 11px 10px;
        border-radius: 14px;
        background: var(--bg-surface, #ffffff);
        border: 1px solid var(--border-color, #e2e8f0);
        border-top: 3px solid var(--pt-accent, #1d4ed8);
        cursor: pointer;
        text-align: left;
        transition: transform 0.16s ease, box-shadow 0.16s ease, border-color 0.16s ease;
        min-width: 0;
      }
      .nx-pt-tile-card:hover {
        transform: translateY(-2px);
        box-shadow: 0 8px 20px rgba(15, 23, 42, 0.08);
        border-color: var(--pt-accent, #1d4ed8);
      }
      .nx-pt-tile-top { display: flex; align-items: flex-start; justify-content: space-between; gap: 6px; }
      .nx-pt-tile-body { min-width: 0; flex: 1; }
      .nx-pt-tile-card .nx-pt-title { font-size: 0.85rem; line-height: 1.3; }
      .nx-pt-tile-card .nx-pt-sub { font-size: 0.71rem; margin-top: 3px; }
      .nx-pt-tile-foot {
        display: flex;
        align-items: center;
        justify-content: space-between;
        gap: 6px;
        margin-top: auto;
        padding-top: 5px;
        border-top: 1px dashed var(--border-color, #e2e8f0);
      }
      .nx-pt-cat-tag {
        font-size: 0.67rem;
        font-weight: 700;
        color: var(--pt-accent, #1d4ed8);
        white-space: nowrap;
        overflow: hidden;
        text-overflow: ellipsis;
      }
      .nx-pt-tile {
        position: relative;
        width: 42px;
        height: 42px;
        border-radius: 12px;
        background: var(--pt-grad, linear-gradient(145deg, #1d4ed8, #0f2544));
        color: #ffffff;
        display: inline-flex;
        align-items: center;
        justify-content: center;
        flex-shrink: 0;
        box-shadow: 0 4px 12px rgba(15, 37, 68, 0.18);
        overflow: hidden;
      }
      .nx-pt-tile.is-sm { width: 36px; height: 36px; border-radius: 10px; }
      .nx-pt-tile svg { width: 19px; height: 19px; }
      .nx-pt-tile.is-sm svg { width: 17px; height: 17px; }
      .nx-pt-tile.has-real-fav {
        background: #ffffff;
        border: 1px solid var(--border-color, #e2e8f0);
        box-shadow: 0 2px 8px rgba(15, 23, 42, 0.06);
      }
      .nx-pt-tile img {
        position: absolute;
        inset: 0;
        width: 100%;
        height: 100%;
        object-fit: contain;
        padding: 6px;
        background: #ffffff;
        opacity: 0;
        transition: opacity 0.18s ease;
      }
      .nx-pt-tile img.is-loaded { opacity: 1; }
      .nx-pt-body { flex: 1; min-width: 0; }
      .nx-pt-title-row { display: flex; align-items: flex-start; gap: 4px; }
      .nx-pt-title {
        font-size: 0.89rem;
        font-weight: 700;
        color: var(--text-primary, #0f172a);
        line-height: 1.32;
        display: -webkit-box;
        -webkit-line-clamp: 2;
        -webkit-box-orient: vertical;
        overflow: hidden;
        word-break: break-word;
      }
      .nx-pt-pin-ico { width: 12px; height: 12px; color: #d97706; flex-shrink: 0; margin-top: 2px; }
      .nx-pt-sub {
        font-size: 0.73rem;
        color: var(--text-muted, #64748b);
        white-space: nowrap;
        overflow: hidden;
        text-overflow: ellipsis;
        margin-top: 3px;
      }
      .nx-pt-right {
        display: flex;
        flex-direction: column;
        align-items: flex-end;
        justify-content: space-between;
        gap: 6px;
        flex-shrink: 0;
        align-self: stretch;
      }
      .nx-pt-open-arrow {
        width: 14px;
        height: 14px;
        color: var(--text-muted, #94a3b8);
        transition: transform 0.15s ease, color 0.15s ease;
      }
      .nx-pt-card:hover .nx-pt-open-arrow,
      .nx-pt-tile-card:hover .nx-pt-open-arrow {
        color: var(--pt-accent, #1d4ed8);
        transform: translate(1px, -1px);
      }
      .nx-pt-mini-acts { display: inline-flex; align-items: center; gap: 4px; }
      .nx-pt-mini-btn {
        width: 26px;
        height: 26px;
        border-radius: 7px;
        border: 1px solid var(--border-color, #e2e8f0);
        background: var(--bg-subtle, #f8fafc);
        color: var(--text-secondary, #475569);
        display: inline-flex;
        align-items: center;
        justify-content: center;
        cursor: pointer;
      }
      .nx-pt-mini-btn:hover {
        border-color: var(--navy-700, #1e3a8a);
        color: var(--navy-800, #0f2544);
        background: var(--bg-surface, #ffffff);
      }
      .nx-pt-mini-btn svg { width: 13px; height: 13px; }

      .nx-pt-more-wrap { margin-top: 10px; display: flex; justify-content: center; }
      .nx-pt-more-btn {
        width: 100%;
        display: inline-flex;
        align-items: center;
        justify-content: center;
        gap: 6px;
        padding: 8px 14px;
        border-radius: 11px;
        border: 1px dashed var(--border-strong, #cbd5e1);
        background: var(--bg-subtle, #f8fafc);
        color: var(--navy-800, #0f2544);
        font-size: 0.78rem;
        font-weight: 700;
        cursor: pointer;
        transition: all 0.15s ease;
      }
      .nx-pt-more-btn:hover {
        border-style: solid;
        border-color: var(--navy-700, #1e3a8a);
        background: var(--bg-surface, #ffffff);
      }
      [data-theme="dark"] .nx-pt-more-btn { color: #93c5fd; }
      .nx-pt-more-btn svg { width: 14px; height: 14px; }

      @media (max-width: 680px) {
        .nx-pt-desktop-only { display: none; }
        .nx-pt-add-btn { width: 30px; height: 30px; padding: 0; justify-content: center; }
        .nx-pt-bento { grid-template-columns: 1fr; }
        .nx-pt-compact-grid { grid-template-columns: repeat(2, minmax(0, 1fr)); gap: 8px; }
        .nx-pt-swipe-hint { display: inline; }
        .nx-pt-carousel {
          display: flex;
          flex-wrap: nowrap;
          overflow-x: auto;
          scroll-snap-type: x mandatory;
          -webkit-overflow-scrolling: touch;
          gap: 9px;
          padding-bottom: 4px;
          scrollbar-width: none;
        }
        .nx-pt-carousel::-webkit-scrollbar { display: none; }
        .nx-pt-carousel .nx-pt-card { flex: 0 0 84%; max-width: 300px; scroll-snap-align: start; }
        .nx-pt-carousel.is-single .nx-pt-card { flex: 1 0 100%; max-width: 100%; }
      }
    `;
    document.head.appendChild(style);
  },

  /* ==================== 1. QUICK CAPTURE BAR (บันทึกด่วนข้ามโมดูล) ==================== */

  _renderQuickCaptureWidget(captureTargets, isImp) {
    const esc = NEXUS.UI.escapeHtml;
    const targets = Array.isArray(captureTargets) ? captureTargets : [];
    const active = targets.find(t => t.key === this._captureTarget) || targets[0];
    if (!active) return '';

    const needsTitle = active.key === 'note' || active.key === 'vault';
    const currentClip = this._getCloudScratchpadText();

    return `
      <section class="nx-card nx-widget-card" id="homeQuickCaptureCard">
        <div class="nx-card-head">
          <div class="nx-card-title-group">
            <span class="nx-title-ico ico-gold"><i data-lucide="zap"></i></span>
            <h3 class="nx-card-title">บันทึกด่วน</h3>
          </div>
          <span class="text-xs text-muted">Ctrl+Enter เพื่อส่ง</span>
        </div>

        <div class="nx-qc-seg" id="homeCaptureSeg" role="tablist">
          ${targets.map(t => `
            <button
              type="button"
              class="nx-qc-seg-btn ${active.key === t.key ? 'active' : ''}"
              data-qc-target="${esc(t.key)}"
              role="tab"
              aria-selected="${active.key === t.key}"
            >
              <i data-lucide="${esc(t.icon)}"></i>
              <span>${esc(t.label)}</span>
            </button>
          `).join('')}
        </div>

        <form id="homeQuickCaptureForm" class="nx-qc-form">
          ${needsTitle ? `
            <input
              type="text"
              id="homeCaptureTitle"
              class="nx-qc-title-inp"
              value="${esc(this._captureTitle || '')}"
              placeholder="${active.key === 'note' ? 'หัวข้อโน้ต (เว้นว่างจะใช้บรรทัดแรก)...' : 'ชื่อเรื่อง / ชื่อลิงก์ (เว้นว่างจะเดาให้)...'}"
              ${isImp ? 'disabled' : ''}
            />
          ` : ''}

          <textarea
            id="homeCaptureInput"
            class="nx-qc-textarea"
            rows="3"
            placeholder="${esc(active.placeholder || 'พิมพ์หรือวางข้อความ...')}"
            ${isImp ? 'disabled' : ''}
          >${esc(this._captureText || '')}</textarea>

          <div class="nx-qc-foot">
            <span class="text-xs text-muted">
              ${active.key === 'checklist'
                ? 'ขึ้นบรรทัดใหม่ = แตกเป็นหลายข้ออัตโนมัติ'
                : (active.key === 'scratchpad' ? 'ซิงก์ข้ามคอม ↔ มือถือทันที' : 'บันทึกลง Google Sheets อัตโนมัติ')}
            </span>

            <button
              type="submit"
              id="btnHomeCaptureSubmit"
              class="btn btn-primary btn-sm"
              ${isImp || this._captureSubmitting ? 'disabled' : ''}
            >
              <i data-lucide="${esc(active.icon)}"></i>
              <span>${esc(active.actionLabel || 'บันทึก')}</span>
            </button>
          </div>
        </form>

        ${(active.key === 'scratchpad' && currentClip) ? `
          <div class="nx-qc-clip-preview">
            <span class="nx-qc-clip-text" title="${esc(currentClip)}">📋 ล่าสุด: ${esc(currentClip)}</span>
            <button type="button" id="btnHomeCopyLastClip" class="btn btn-outline btn-sm" style="font-size:0.72rem;padding:3px 9px;flex-shrink:0;">
              <i data-lucide="copy"></i> คัดลอก
            </button>
          </div>
        ` : ''}
      </section>
    `;
  },

  _bindQuickCaptureEvents(container, captureTargets) {
    const card = container.querySelector('#homeQuickCaptureCard');
    if (!card) return;

    const form = card.querySelector('#homeQuickCaptureForm');
    const titleInp = card.querySelector('#homeCaptureTitle');
    const textInp = card.querySelector('#homeCaptureInput');
    const btnCopyClip = card.querySelector('#btnHomeCopyLastClip');

    card.querySelectorAll('#homeCaptureSeg [data-qc-target]').forEach(btn => {
      btn.addEventListener('click', () => {
        const next = btn.getAttribute('data-qc-target');
        if (!next || next === this._captureTarget) return;
        this._captureTarget = next;
        this._refreshQuickCaptureCardDom(captureTargets);
      });
    });

    if (titleInp) {
      titleInp.addEventListener('input', () => { this._captureTitle = titleInp.value; });
    }
    if (textInp) {
      textInp.addEventListener('input', () => { this._captureText = textInp.value; });
      textInp.addEventListener('keydown', (e) => {
        if ((e.ctrlKey || e.metaKey) && e.key === 'Enter') {
          e.preventDefault();
          this._submitQuickCapture(captureTargets);
        }
      });
    }

    if (btnCopyClip) {
      btnCopyClip.addEventListener('click', () => {
        const clip = this._getCloudScratchpadText();
        if (clip) NEXUS.UI.copyText(clip, 'คัดลอกจากคลิปบอร์ดข้ามเครื่องแล้ว');
      });
    }

    if (form) {
      form.addEventListener('submit', (e) => {
        e.preventDefault();
        this._submitQuickCapture(captureTargets);
      });
    }
  },

  _refreshQuickCaptureCardDom(captureTargets) {
    const oldCard = document.getElementById('homeQuickCaptureCard');
    if (!oldCard || !oldCard.parentNode) return;
    const isImp = Boolean(NEXUS.AUTH && NEXUS.AUTH.isImpersonating());
    const tmp = document.createElement('div');
    tmp.innerHTML = this._renderQuickCaptureWidget(captureTargets, isImp);
    const nextCard = tmp.firstElementChild;
    if (!nextCard) return;
    oldCard.replaceWith(nextCard);
    this._bindQuickCaptureEvents(nextCard.parentNode, captureTargets);
    if (window.lucide) window.lucide.createIcons({ nodes: [nextCard] });
  },

  async _submitQuickCapture(captureTargets) {
    if (this._captureSubmitting) return;
    if (NEXUS.AUTH && NEXUS.AUTH.isImpersonating()) {
      return NEXUS.UI.toast('อยู่ในโหมดจำลองมุมมอง ไม่สามารถบันทึกจริงได้', 'error');
    }

    const titleInp = document.getElementById('homeCaptureTitle');
    const textInp = document.getElementById('homeCaptureInput');
    const rawText = String(textInp ? textInp.value : this._captureText).trim();
    const rawTitle = String(titleInp ? titleInp.value : this._captureTitle).trim();

    if (!rawText) {
      NEXUS.UI.toast('กรุณาพิมพ์หรือวางข้อความก่อนบันทึก', 'warning');
      if (textInp) textInp.focus();
      return;
    }

    this._captureSubmitting = true;
    const btnSub = document.getElementById('btnHomeCaptureSubmit');
    if (btnSub) btnSub.disabled = true;

    try {
      const target = this._captureTarget || 'checklist';

      if (target === 'checklist') {
        const lines = rawText.split(/\r?\n/).map(s => s.replace(/^[-•*\d.)\s\[\]xX]+/, '').trim()).filter(Boolean);
        if (lines.length === 0) return;
        const list = [...this._getChecklist()];
        const nowIso = new Date().toISOString();

        lines.reverse().forEach((line, idx) => {
          const parsed = this._parseQuickTaskLine(line);
          list.unshift({
            id: 'cl_' + Date.now() + '_' + idx + '_' + Math.floor(Math.random() * 1000),
            text: parsed.text,
            done: false,
            priority: parsed.priority,
            dueDate: parsed.dueDate,
            createdAt: nowIso
          });
        });

        await this._saveChecklist(list);
        NEXUS.UI.toast(`เพิ่มลงงานที่ต้องทำแล้ว ${lines.length} รายการ`, 'success');
      } else if (target === 'note') {
        NEXUS.UI.showLoading('กำลังบันทึกโน้ตลง Google Sheets...');
        const firstLine = rawText.split(/\r?\n/)[0].trim().slice(0, 80);
        const title = rawTitle || firstLine || 'บันทึกด่วน';
        const res = await NEXUS.API.call('notes_save', {
          id: '',
          title,
          content: rawText,
          category: 'ทั่วไป',
          visibility: 'owner',
          color: 'teal',
          tags: ['บันทึกด่วน'],
          pinned: false
        });
        if (res && res.item) {
          if (!Array.isArray(NEXUS.STATE.notesItems)) NEXUS.STATE.notesItems = [];
          NEXUS.STATE.notesItems.unshift(res.item);
          if (NEXUS.MOD_NOTES && Array.isArray(NEXUS.MOD_NOTES._items)) {
            NEXUS.MOD_NOTES._items.unshift(res.item);
          }
          if (NEXUS.APP && NEXUS.APP.saveLocalCache) NEXUS.APP.saveLocalCache();
        }
        NEXUS.UI.toast(`บันทึกโน้ต "${title}" เรียบร้อยแล้ว`, 'success');
      } else if (target === 'vault') {
        NEXUS.UI.showLoading('กำลังเก็บข้อมูลเข้า Smart Vault...');
        const urlMatch = rawText.match(/https?:\/\/[^\s]+/i);
        const isUrl = Boolean(urlMatch);
        const url = isUrl ? urlMatch[0] : '';
        const title = rawTitle || (isUrl ? this._extractHost(url) : rawText.split(/\r?\n/)[0].slice(0, 80));
        const res = await NEXUS.API.call('vault_create', {
          title,
          category: isUrl ? 'ลิงก์และแหล่งข้อมูล' : 'ทั่วไป',
          summary: isUrl ? rawText.replace(url, '').trim() : rawText,
          scope: 'all',
          tags: ['บันทึกด่วน'],
          pinned: false,
          type: isUrl ? 'link' : 'note',
          url
        });
        if (res && res.item) {
          if (!Array.isArray(NEXUS.STATE.vaultItems)) NEXUS.STATE.vaultItems = [];
          NEXUS.STATE.vaultItems.unshift(res.item);
          if (NEXUS.APP && NEXUS.APP.saveLocalCache) NEXUS.APP.saveLocalCache();
        }
        NEXUS.UI.toast(`เก็บ "${title}" ลงคลังเอกสารแล้ว`, 'success');
      } else if (target === 'scratchpad') {
        NEXUS.UI.showLoading('กำลังส่งขึ้นคลิปบอร์ดข้ามเครื่อง...');
        if (!NEXUS.STATE.settings) NEXUS.STATE.settings = {};
        NEXUS.STATE.settings.scratchpad = rawText;
        this._saveLocalCache('scratchpad', rawText);
        await NEXUS.API.call('personal_settings_save', { key: 'scratchpad', value: rawText });
        if (NEXUS.APP && NEXUS.APP.saveLocalCache) NEXUS.APP.saveLocalCache();
        NEXUS.UI.toast('ส่งขึ้นคลิปบอร์ดข้ามเครื่องเรียบร้อยแล้ว', 'success');
      }

      this._captureText = '';
      this._captureTitle = '';
      this._haptic();
      this._refreshQuickCaptureCardDom(captureTargets);
    } catch (err) {
      NEXUS.UI.toast(err.message || 'บันทึกด่วนไม่สำเร็จ', 'error');
    } finally {
      this._captureSubmitting = false;
      if (btnSub) btnSub.disabled = false;
      NEXUS.UI.hideLoading();
    }
  },

  _getCloudScratchpadText() {
    const raw = NEXUS.STATE && NEXUS.STATE.settings ? NEXUS.STATE.settings.scratchpad : '';
    if (typeof raw === 'string' && raw.trim()) return raw.trim();
    try {
      const cached = localStorage.getItem(this._getCacheKey('scratchpad'));
      if (cached && cached.trim()) return cached.trim();
    } catch (e) {}
    return '';
  },

  /* ==================== 2. QUICK CHECKLIST v8.7 (MODERN FOCUS EDITION) ==================== */

  _renderInteractiveChecklistWidget(allChecklist, isImp, canCalendar) {
    return `
      <section class="nx-card nx-widget-card" id="homeChecklistCard">
        ${this._renderChecklistInnerHtml(allChecklist, isImp, canCalendar)}
      </section>
    `;
  },

  _renderChecklistInnerHtml(allChecklist, isImp, canCalendar) {
    const esc = NEXUS.UI.escapeHtml;
    const all = this._sortChecklistItems((Array.isArray(allChecklist) ? allChecklist : []).map(x => this._normalizeTask(x)));
    const todayYmd = this._todayYmd();

    const pendingItems = all.filter(x => !x.done);
    const doneItems = all.filter(x => x.done);
    const focusItems = pendingItems.filter(x => x.priority === 'urgent' || (x.dueDate && x.dueDate <= todayYmd));

    const total = all.length;
    const doneCount = doneItems.length;
    const pct = total > 0 ? Math.round((doneCount / total) * 100) : 0;

    // คำนวณ SVG Progress Ring (r = 13 -> circumference ≈ 81.68)
    const r = 13;
    const circ = 2 * Math.PI * r;
    const offset = total > 0 ? (circ - (pct / 100) * circ) : circ;
    const ringColor = total > 0 && pct === 100 ? '#16a34a' : (focusItems.length > 0 ? '#d97706' : '#1d4ed8');

    const activeFilter = ['pending', 'focus', 'done'].includes(this._checklistFilter)
      ? this._checklistFilter
      : 'pending';

    const activeList = activeFilter === 'done'
      ? doneItems
      : (activeFilter === 'focus' ? focusItems : pendingItems);

    const isExpanded = Boolean(this._clShowAllMap[activeFilter]);
    const pageLimit = this._clPageSize || 5;
    const hasMore = activeList.length > pageLimit;
    const visibleItems = (hasMore && !isExpanded) ? activeList.slice(0, pageLimit) : activeList;
    const remainCount = Math.max(0, activeList.length - visibleItems.length);

    const tomorrowYmd = this._offsetYmd(1);
    const hasDraftCustomDate = Boolean(this._clDraftDueDate && this._clDraftDueDate !== todayYmd && this._clDraftDueDate !== tomorrowYmd);

    return `
      <!-- หัวการ์ด + วงแหวนความคืบหน้า + ปุ่มส่ง LINE -->
      <div class="nx-card-head" style="margin-bottom:10px;">
        <div class="nx-cl-head-left">
          <div class="nx-cl-ring-wrap" title="เสร็จแล้ว ${doneCount}/${total} งาน (${pct}%)">
            <svg class="nx-cl-ring-svg" viewBox="0 0 34 34" aria-hidden="true">
              <circle class="nx-cl-ring-bg" cx="17" cy="17" r="${r}"></circle>
              <circle
                class="nx-cl-ring-fg"
                cx="17"
                cy="17"
                r="${r}"
                style="--cl-ring-color:${ringColor};stroke-dasharray:${circ.toFixed(2)};stroke-dashoffset:${offset.toFixed(2)};"
              ></circle>
            </svg>
            <span class="nx-cl-ring-pct">${total > 0 ? `${pct}%` : '0%'}</span>
          </div>

          <div>
            <h3 class="nx-card-title" style="margin:0;">งานที่ต้องทำ</h3>
            <div class="text-xs text-muted">${doneCount}/${total} เสร็จแล้ว</div>
          </div>
        </div>

        <div class="nx-head-actions">
          ${total > 0 ? `
            <button type="button" id="btnHomeClCopyLine" class="nx-soft-btn" title="คัดลอกสรุปงานวันนี้ส่ง LINE">
              <i data-lucide="send"></i> LINE
            </button>
          ` : ''}
          <button type="button" class="nx-link-btn" data-home-tool="checklist">
            ทั้งหมด <i data-lucide="chevron-right"></i>
          </button>
        </div>
      </div>

      <!-- แท็บโฟกัส 3 มุมมอง -->
      <div class="nx-cl-tabs" id="homeClTabs" role="tablist">
        <button type="button" class="nx-cl-tab ${activeFilter === 'pending' ? 'active' : ''}" data-cl-filter="pending" role="tab">
          <span>ค้างทำ</span>
          <span class="nx-cl-tab-cnt">${pendingItems.length}</span>
        </button>
        <button type="button" class="nx-cl-tab ${activeFilter === 'focus' ? 'active' : ''}" data-cl-filter="focus" role="tab">
          <span>🔥 ด่วน/วันนี้</span>
          <span class="nx-cl-tab-cnt">${focusItems.length}</span>
        </button>
        <button type="button" class="nx-cl-tab ${activeFilter === 'done' ? 'active' : ''}" data-cl-filter="done" role="tab">
          <span>เสร็จแล้ว</span>
          <span class="nx-cl-tab-cnt">${doneItems.length}</span>
        </button>
      </div>

      <!-- ช่องเพิ่มงานเร็วแบบ Progressive Disclosure (ปกติคลีน แตะแล้วกางชิปเลือกความด่วน/วันส่ง) -->
      ${!isImp ? `
        <form id="homeClAddForm" class="nx-cl-add-box ${this._clAddBarExpanded ? 'is-expanded' : ''}" autocomplete="off">
          <div class="nx-cl-add-row">
            <input
              type="text"
              id="homeClNewInput"
              class="nx-cl-add-input"
              placeholder="+ พิมพ์งานที่ต้องทำ..."
            />
            <button type="submit" id="btnHomeClAddSubmit" class="btn btn-primary btn-sm" style="height:32px;padding:0 12px;border-radius:9px;flex-shrink:0;">
              <i data-lucide="plus"></i> เพิ่ม
            </button>
          </div>

          <div id="homeClChipsDrawer" class="nx-cl-chips-drawer ${this._clAddBarExpanded ? '' : 'hidden'}">
            <div class="nx-cl-chip-line">
              <span class="nx-cl-chip-lbl">ระดับ:</span>
              <button type="button" class="nx-cl-opt-chip ${this._clDraftPriority === 'normal' ? 'active' : ''}" data-cl-draft-p="normal">ปกติ</button>
              <button type="button" class="nx-cl-opt-chip p-high ${this._clDraftPriority === 'high' ? 'active' : ''}" data-cl-draft-p="high">🟠 สำคัญ</button>
              <button type="button" class="nx-cl-opt-chip p-urgent ${this._clDraftPriority === 'urgent' ? 'active' : ''}" data-cl-draft-p="urgent">🔥 ด่วนมาก</button>
            </div>

            <div class="nx-cl-chip-line">
              <span class="nx-cl-chip-lbl">กำหนด:</span>
              <button type="button" class="nx-cl-opt-chip ${!this._clDraftDueDate ? 'active' : ''}" data-cl-draft-d="">ไม่ระบุ</button>
              <button type="button" class="nx-cl-opt-chip ${this._clDraftDueDate === todayYmd ? 'active' : ''}" data-cl-draft-d="${todayYmd}">📅 วันนี้</button>
              <button type="button" class="nx-cl-opt-chip ${this._clDraftDueDate === tomorrowYmd ? 'active' : ''}" data-cl-draft-d="${tomorrowYmd}">🌅 พรุ่งนี้</button>
              <input
                type="date"
                id="homeClDraftDateInput"
                class="nx-cl-date-mini"
                value="${esc(this._clDraftDueDate)}"
                title="เลือกวันกำหนดส่งเอง"
                style="${hasDraftCustomDate ? 'border-color:var(--navy-800);font-weight:700;' : ''}"
              />
            </div>
          </div>
        </form>
      ` : ''}

      <!-- รายการงาน -->
      ${visibleItems.length === 0 ? `
        <div class="nx-empty-mini" style="padding:18px 10px;">
          ${activeFilter === 'done'
            ? 'ยังไม่มีงานที่ติ๊กเสร็จแล้ว'
            : (activeFilter === 'focus'
              ? '✨ ไม่มีงานด่วนมากหรือครบกำหนดวันนี้'
              : (total === 0 ? 'ยังไม่มีรายการงาน — พิมพ์ด้านบนเพื่อเพิ่มงานแรกได้เลย' : '🎉 เคลียร์งานค้างครบทั้งหมดแล้ว!'))}
        </div>
      ` : `
        <div class="nx-cl-list">
          ${visibleItems.map(item => this._renderChecklistItemRowHtml(item, isImp, esc)).join('')}
        </div>
      `}

      <!-- ปุ่มขยายดูเพิ่ม / ปุ่มล้างงานที่เสร็จแล้ว -->
      ${hasMore ? `
        <div class="nx-pt-more-wrap">
          <button type="button" class="nx-pt-more-btn" id="btnHomeClToggleExpand">
            ${isExpanded
              ? `<i data-lucide="chevron-up"></i><span>ย่อรายการเก็บ (แสดง ${pageLimit} งานแรก)</span>`
              : `<i data-lucide="chevron-down"></i><span>แสดงเพิ่มอีก ${remainCount} งาน (ทั้งหมด ${activeList.length})</span>`}
          </button>
        </div>
      ` : ''}

      ${(activeFilter === 'done' && doneItems.length > 0 && !isImp) ? `
        <div style="margin-top:9px;display:flex;justify-content:flex-end;">
          <button type="button" id="btnHomeClClearDone" class="btn btn-ghost btn-sm" style="color:var(--danger);font-size:0.76rem;">
            <i data-lucide="trash-2"></i> ล้างงานที่เสร็จแล้ว (${doneItems.length})
          </button>
        </div>
      ` : ''}

      <!-- แถบ Undo ลอยชั่วคราว 4.5 วิ -->
      ${(this._undoPrevList && this._clUndoMessage) ? `
        <div class="nx-cl-undo-bar" role="status">
          <span style="min-width:0;overflow:hidden;text-overflow:ellipsis;white-space:nowrap;">${esc(this._clUndoMessage)}</span>
          <button type="button" id="btnHomeClUndo" class="nx-cl-undo-btn">
            <i data-lucide="undo-2" style="width:13px;height:13px;"></i> เลิกทำ
          </button>
        </div>
      ` : ''}
    `;
  },

  _renderChecklistItemRowHtml(item, isImp, esc) {
    // โหมดแก้ไขด่วนในบรรทัด (Inline Edit)
    if (this._editingTaskId && this._editingTaskId === item.id && !isImp) {
      const todayYmd = this._todayYmd();
      const tomorrowYmd = this._offsetYmd(1);
      return `
        <div class="nx-cl-edit-box" data-cl-edit-wrap="${esc(item.id)}">
          <input type="text" id="homeClEditInput" class="nx-cl-edit-inp" value="${esc(item.text)}" />

          <div class="nx-cl-chip-line">
            <span class="nx-cl-chip-lbl">ระดับ:</span>
            <button type="button" class="nx-cl-opt-chip ${this._editDraftPriority === 'normal' ? 'active' : ''}" data-cl-edit-p="normal">ปกติ</button>
            <button type="button" class="nx-cl-opt-chip p-high ${this._editDraftPriority === 'high' ? 'active' : ''}" data-cl-edit-p="high">🟠 สำคัญ</button>
            <button type="button" class="nx-cl-opt-chip p-urgent ${this._editDraftPriority === 'urgent' ? 'active' : ''}" data-cl-edit-p="urgent">🔥 ด่วนมาก</button>
          </div>

          <div class="nx-cl-chip-line">
            <span class="nx-cl-chip-lbl">กำหนด:</span>
            <button type="button" class="nx-cl-opt-chip ${!this._editDraftDueDate ? 'active' : ''}" data-cl-edit-d="">ไม่ระบุ</button>
            <button type="button" class="nx-cl-opt-chip ${this._editDraftDueDate === todayYmd ? 'active' : ''}" data-cl-edit-d="${todayYmd}">วันนี้</button>
            <button type="button" class="nx-cl-opt-chip ${this._editDraftDueDate === tomorrowYmd ? 'active' : ''}" data-cl-edit-d="${tomorrowYmd}">พรุ่งนี้</button>
            <input type="date" id="homeClEditDateInp" class="nx-cl-date-mini" value="${esc(this._editDraftDueDate)}" />
          </div>

          <div style="display:flex;justify-content:flex-end;gap:6px;">
            <button type="button" id="btnHomeClEditCancel" class="btn btn-outline btn-sm" style="font-size:0.76rem;padding:4px 10px;">ยกเลิก</button>
            <button type="button" id="btnHomeClEditSave" class="btn btn-primary btn-sm" style="font-size:0.76rem;padding:4px 12px;">
              <i data-lucide="check"></i> บันทึก
            </button>
          </div>
        </div>
      `;
    }

    const rowCls = item.done
      ? 'is-done'
      : (item.priority === 'urgent' ? 'is-urgent' : (item.priority === 'high' ? 'is-high' : ''));

    const due = this._getTaskDueBadge(item.dueDate, item.done);
    const hasBadges = (!item.done && (item.priority === 'urgent' || item.priority === 'high')) || Boolean(due);

    return `
      <div class="nx-cl-item ${rowCls}" data-cl-id="${esc(item.id)}">
        <button
          type="button"
          class="nx-cl-check-btn ${item.done ? 'is-checked' : ''}"
          data-cl-toggle="${esc(item.id)}"
          aria-label="${item.done ? 'เปลี่ยนเป็นยังไม่เสร็จ' : 'ติ๊กเสร็จแล้ว'}"
          ${isImp ? 'disabled' : ''}
        >
          ${item.done ? `<i data-lucide="check"></i>` : ''}
        </button>

        <div class="nx-cl-item-body" data-cl-start-edit="${esc(item.id)}" title="แตะเพื่อแก้ไขงาน">
          <div class="nx-cl-item-text">${esc(item.text)}</div>
          ${hasBadges ? `
            <div class="nx-cl-badges">
              ${(!item.done && item.priority === 'urgent') ? `<span class="nx-cl-pill pill-urgent">🔥 ด่วนมาก</span>` : ''}
              ${(!item.done && item.priority === 'high') ? `<span class="nx-cl-pill pill-high">🟠 สำคัญ</span>` : ''}
              ${due ? `<span class="nx-cl-pill ${esc(due.cls)}">⏰ ${esc(due.label)}</span>` : ''}
            </div>
          ` : ''}
        </div>

        ${!isImp ? `
          <button type="button" class="nx-cl-more-btn" data-cl-more="${esc(item.id)}" title="ตัวเลือกเพิ่มเติม" aria-label="ตัวเลือกเพิ่มเติม">
            <i data-lucide="more-horizontal"></i>
          </button>
        ` : ''}
      </div>
    `;
  },

  _bindInteractiveChecklistEvents(container) {
    const card = container.querySelector('#homeChecklistCard');
    if (!card) return;

    const isImp = Boolean(NEXUS.AUTH && NEXUS.AUTH.isImpersonating());
    const canCalendar = Boolean(NEXUS.RBAC && NEXUS.RBAC.canAccessApp('calendar'));

    // ปุ่มสรุปส่ง LINE
    const btnLine = card.querySelector('#btnHomeClCopyLine');
    if (btnLine) btnLine.addEventListener('click', () => this._copyChecklistForLine());

    // ปุ่มไปหน้าเต็ม Checklist
    card.querySelectorAll('[data-home-tool="checklist"]').forEach(btn => {
      btn.addEventListener('click', () => {
        if (NEXUS.MOD_TOOLS) NEXUS.MOD_TOOLS._activeTool = 'checklist';
        NEXUS.APP.navigate('tools');
      });
    });

    // สลับแท็บโฟกัส 3 มุมมอง
    card.querySelectorAll('#homeClTabs [data-cl-filter]').forEach(tab => {
      tab.addEventListener('click', () => {
        this._checklistFilter = tab.getAttribute('data-cl-filter') || 'pending';
        this._editingTaskId = '';
        this._updateChecklistWidgetDom();
      });
    });

    // ฟอร์มเพิ่มงานเร็ว + ชิปตัวเลือก
    const addForm = card.querySelector('#homeClAddForm');
    const newInp = card.querySelector('#homeClNewInput');
    const drawer = card.querySelector('#homeClChipsDrawer');
    const draftDateInp = card.querySelector('#homeClDraftDateInput');

    if (newInp) {
      newInp.addEventListener('focus', () => {
        if (!this._clAddBarExpanded) {
          this._clAddBarExpanded = true;
          if (addForm) addForm.classList.add('is-expanded');
          if (drawer) drawer.classList.remove('hidden');
        }
      });

      // รองรับวางหลายบรรทัดลงช่องเพิ่มงานเร็ว
      newInp.addEventListener('paste', (e) => {
        const pasted = (e.clipboardData && e.clipboardData.getData('text')) || '';
        if (pasted.includes('\n')) {
          e.preventDefault();
          const lines = pasted.split(/\r?\n/).map(s => s.replace(/^[-•*\d.)\s\[\]xX]+/, '').trim()).filter(Boolean);
          if (lines.length > 0) this._addMultipleChecklistLines(lines);
        }
      });
    }

    card.querySelectorAll('[data-cl-draft-p]').forEach(chip => {
      chip.addEventListener('click', () => {
        this._clDraftPriority = chip.getAttribute('data-cl-draft-p') || 'normal';
        card.querySelectorAll('[data-cl-draft-p]').forEach(c => {
          c.classList.toggle('active', c.getAttribute('data-cl-draft-p') === this._clDraftPriority);
        });
        if (newInp) newInp.focus();
      });
    });

    card.querySelectorAll('[data-cl-draft-d]').forEach(chip => {
      chip.addEventListener('click', () => {
        this._clDraftDueDate = chip.getAttribute('data-cl-draft-d') || '';
        if (draftDateInp) draftDateInp.value = this._clDraftDueDate;
        card.querySelectorAll('[data-cl-draft-d]').forEach(c => {
          c.classList.toggle('active', (c.getAttribute('data-cl-draft-d') || '') === this._clDraftDueDate);
        });
        if (newInp) newInp.focus();
      });
    });

    if (draftDateInp) {
      draftDateInp.addEventListener('change', () => {
        this._clDraftDueDate = draftDateInp.value || '';
        card.querySelectorAll('[data-cl-draft-d]').forEach(c => {
          c.classList.toggle('active', (c.getAttribute('data-cl-draft-d') || '') === this._clDraftDueDate);
        });
      });
    }

    if (addForm && !isImp) {
      addForm.addEventListener('submit', async (e) => {
        e.preventDefault();
        const raw = String(newInp ? newInp.value : '').trim();
        if (!raw) {
          if (newInp) newInp.focus();
          return;
        }
        const parsed = this._parseQuickTaskLine(raw);
        const finalPriority = parsed.explicitPriority ? parsed.priority : (this._clDraftPriority || 'normal');
        const finalDueDate = parsed.explicitDueDate ? parsed.dueDate : (this._clDraftDueDate || '');

        const list = [...this._getChecklist()];
        list.unshift({
          id: 'cl_' + Date.now() + '_' + Math.floor(Math.random() * 1000),
          text: parsed.text,
          done: false,
          priority: finalPriority,
          dueDate: finalDueDate,
          createdAt: new Date().toISOString()
        });

        this._clDraftPriority = 'normal';
        this._clDraftDueDate = '';
        this._clAddBarExpanded = false;
        if (this._checklistFilter === 'done') this._checklistFilter = 'pending';

        await this._saveChecklist(list);
        this._haptic();
        NEXUS.UI.toast(`เพิ่มงาน "${parsed.text}" แล้ว`, 'success');
      });
    }

    // ติ๊กเสร็จ / ยังไม่เสร็จ
    card.querySelectorAll('[data-cl-toggle]').forEach(btn => {
      btn.addEventListener('click', async () => {
        if (isImp) return;
        const id = btn.getAttribute('data-cl-toggle');
        const prevList = this._getChecklist();
        const target = prevList.find(x => x.id === id);
        if (!target) return;

        const nextDone = !target.done;
        const nextList = prevList.map(x => x.id === id ? Object.assign({}, x, { done: nextDone, updatedAt: new Date().toISOString() }) : x);

        this._armChecklistUndo(prevList, nextDone ? `✓ เคลียร์แล้ว "${target.text}"` : `↺ ย้ายกลับค้างทำ "${target.text}"`);
        this._haptic();
        await this._saveChecklist(nextList);
      });
    });

    // แตะข้อความเพื่อเข้าโหมดแก้ไขด่วนในบรรทัด
    card.querySelectorAll('[data-cl-start-edit]').forEach(body => {
      body.addEventListener('click', () => {
        if (isImp) return;
        const id = body.getAttribute('data-cl-start-edit');
        const item = this._getChecklist().find(x => x.id === id);
        if (!item) return;
        this._startChecklistInlineEdit(item);
      });
    });

    // เมนู ⋯ Action Sheet
    card.querySelectorAll('[data-cl-more]').forEach(btn => {
      btn.addEventListener('click', (e) => {
        e.stopPropagation();
        if (isImp) return;
        const id = btn.getAttribute('data-cl-more');
        const item = this._getChecklist().find(x => x.id === id);
        if (item) this._openChecklistActionSheet(item, canCalendar);
      });
    });

    // ผูกปุ่มภายในโหมดแก้ไขด่วนในบรรทัด (Inline Edit)
    const editInp = card.querySelector('#homeClEditInput');
    const editDateInp = card.querySelector('#homeClEditDateInp');
    const btnEditSave = card.querySelector('#btnHomeClEditSave');
    const btnEditCancel = card.querySelector('#btnHomeClEditCancel');

    if (editInp) {
      editInp.focus();
      editInp.setSelectionRange(editInp.value.length, editInp.value.length);
      editInp.addEventListener('keydown', (e) => {
        if (e.key === 'Enter') { e.preventDefault(); this._commitChecklistInlineEdit(); }
        else if (e.key === 'Escape') { this._editingTaskId = ''; this._updateChecklistWidgetDom(); }
      });
    }
    card.querySelectorAll('[data-cl-edit-p]').forEach(chip => {
      chip.addEventListener('click', () => {
        this._editDraftPriority = chip.getAttribute('data-cl-edit-p') || 'normal';
        card.querySelectorAll('[data-cl-edit-p]').forEach(c => {
          c.classList.toggle('active', c.getAttribute('data-cl-edit-p') === this._editDraftPriority);
        });
      });
    });
    card.querySelectorAll('[data-cl-edit-d]').forEach(chip => {
      chip.addEventListener('click', () => {
        this._editDraftDueDate = chip.getAttribute('data-cl-edit-d') || '';
        if (editDateInp) editDateInp.value = this._editDraftDueDate;
        card.querySelectorAll('[data-cl-edit-d]').forEach(c => {
          c.classList.toggle('active', (c.getAttribute('data-cl-edit-d') || '') === this._editDraftDueDate);
        });
      });
    });
    if (editDateInp) {
      editDateInp.addEventListener('change', () => {
        this._editDraftDueDate = editDateInp.value || '';
        card.querySelectorAll('[data-cl-edit-d]').forEach(c => {
          c.classList.toggle('active', (c.getAttribute('data-cl-edit-d') || '') === this._editDraftDueDate);
        });
      });
    }
    if (btnEditSave) btnEditSave.addEventListener('click', () => this._commitChecklistInlineEdit());
    if (btnEditCancel) {
      btnEditCancel.addEventListener('click', () => {
        this._editingTaskId = '';
        this._updateChecklistWidgetDom();
      });
    }

    // ปุ่มขยายดูเพิ่ม / ย่อเก็บ
    const btnExpand = card.querySelector('#btnHomeClToggleExpand');
    if (btnExpand) {
      btnExpand.addEventListener('click', () => {
        const f = ['pending', 'focus', 'done'].includes(this._checklistFilter) ? this._checklistFilter : 'pending';
        this._clShowAllMap[f] = !this._clShowAllMap[f];
        this._updateChecklistWidgetDom();
      });
    }

    // ปุ่มล้างงานที่เสร็จแล้ว (พร้อม Undo)
    const btnClearDone = card.querySelector('#btnHomeClClearDone');
    if (btnClearDone) {
      btnClearDone.addEventListener('click', async () => {
        const prevList = this._getChecklist();
        const remaining = prevList.filter(x => !x.done);
        const cleared = prevList.length - remaining.length;
        if (cleared <= 0) return;
        this._armChecklistUndo(prevList, `🗑 ล้างงานที่เสร็จแล้ว ${cleared} รายการ`);
        await this._saveChecklist(remaining);
      });
    }

    // ปุ่ม Undo 4.5 วิ
    const btnUndo = card.querySelector('#btnHomeClUndo');
    if (btnUndo) {
      btnUndo.addEventListener('click', async () => {
        if (!Array.isArray(this._undoPrevList)) return;
        const restore = [...this._undoPrevList];
        this._clearChecklistUndo();
        await this._saveChecklist(restore);
        NEXUS.UI.toast('ย้อนกลับรายการเดิมเรียบร้อยแล้ว', 'info');
      });
    }
  },

  _startChecklistInlineEdit(item) {
    this._editingTaskId = item.id;
    this._editDraftPriority = item.priority || 'normal';
    this._editDraftDueDate = item.dueDate || '';
    this._updateChecklistWidgetDom();
  },

  async _commitChecklistInlineEdit() {
    const id = this._editingTaskId;
    if (!id) return;
    const inp = document.getElementById('homeClEditInput');
    const newText = String(inp ? inp.value : '').trim();
    if (!newText) return NEXUS.UI.toast('กรุณาระบุชื่องาน', 'warning');

    const list = this._getChecklist().map(x => x.id === id
      ? Object.assign({}, x, {
          text: newText,
          priority: this._editDraftPriority || 'normal',
          dueDate: this._editDraftDueDate || '',
          updatedAt: new Date().toISOString()
        })
      : x
    );

    this._editingTaskId = '';
    await this._saveChecklist(list);
    NEXUS.UI.toast('บันทึกการแก้ไขงานแล้ว', 'success');
  },

  async _addMultipleChecklistLines(lines) {
    const list = [...this._getChecklist()];
    const nowIso = new Date().toISOString();
    lines.reverse().forEach((line, idx) => {
      const parsed = this._parseQuickTaskLine(line);
      list.unshift({
        id: 'cl_' + Date.now() + '_' + idx + '_' + Math.floor(Math.random() * 1000),
        text: parsed.text,
        done: false,
        priority: parsed.explicitPriority ? parsed.priority : (this._clDraftPriority || 'normal'),
        dueDate: parsed.explicitDueDate ? parsed.dueDate : (this._clDraftDueDate || ''),
        createdAt: nowIso
      });
    });
    if (this._checklistFilter === 'done') this._checklistFilter = 'pending';
    await this._saveChecklist(list);
    this._haptic();
    NEXUS.UI.toast(`วางและแตกเป็นงานใหม่ ${lines.length} ข้อเรียบร้อยแล้ว`, 'success');
  },

  _openChecklistActionSheet(item, canCalendar) {
    this._closeChecklistActionSheet();
    const esc = NEXUS.UI.escapeHtml;

    const nextPriority = item.priority === 'urgent'
      ? { key: 'normal', label: 'ลดระดับเป็นงาน "ทั่วไป"', icon: 'circle' }
      : (item.priority === 'high'
        ? { key: 'urgent', label: 'ยกระดับเป็น "🔥 ด่วนมาก"', icon: 'flame' }
        : { key: 'urgent', label: 'ตั้งเป็น "🔥 ด่วนมาก"', icon: 'flame' });

    const actions = [
      {
        icon: 'pencil',
        label: 'แก้ไขงาน / วันกำหนดส่ง',
        run: () => this._startChecklistInlineEdit(item)
      },
      {
        icon: nextPriority.icon,
        label: nextPriority.label,
        run: async () => {
          const nextList = this._getChecklist().map(x =>
            x.id === item.id ? Object.assign({}, x, { priority: nextPriority.key, updatedAt: new Date().toISOString() }) : x
          );
          await this._saveChecklist(nextList);
          NEXUS.UI.toast('ปรับระดับความสำคัญแล้ว', 'success');
        }
      }
    ];

    if (canCalendar) {
      actions.push({
        icon: 'calendar-plus',
        label: 'โยนลง Google Calendar',
        run: () => {
          if (NEXUS.MOD_CALENDAR && typeof NEXUS.MOD_CALENDAR.openEventModal === 'function') {
            NEXUS.MOD_CALENDAR.openEventModal(null, {
              title: item.text,
              date: item.dueDate || this._todayYmd(),
              startTime: '09:00',
              description: 'สร้างจาก NEXUS Quick Checklist'
            });
          } else {
            NEXUS.APP.navigate('calendar');
          }
        }
      });
    }

    actions.push(
      {
        icon: 'copy',
        label: 'คัดลอกข้อความงาน',
        run: () => NEXUS.UI.copyText(item.text, 'คัดลอกข้อความงานแล้ว')
      },
      {
        icon: 'trash-2',
        label: 'ลบงานนี้',
        danger: true,
        run: async () => {
          const prevList = this._getChecklist();
          const nextList = prevList.filter(x => x.id !== item.id);
          this._armChecklistUndo(prevList, `🗑 ลบแล้ว "${item.text}"`);
          await this._saveChecklist(nextList);
        }
      }
    );

    const backdrop = document.createElement('div');
    backdrop.id = 'nxClActionSheetBackdrop';
    backdrop.className = 'nx-cl-as-backdrop';
    backdrop.innerHTML = `
      <div class="nx-cl-as-panel" role="dialog" aria-modal="true">
        <div class="nx-cl-as-head">
          <div style="min-width:0;flex:1;">
            <div style="font-weight:700;font-size:0.9rem;color:var(--text-primary);word-break:break-word;">${esc(item.text)}</div>
            <div class="text-xs text-muted" style="margin-top:2px;">
              ระดับ: ${esc((this.PRIORITY_META[item.priority] && this.PRIORITY_META[item.priority].label) || 'ทั่วไป')}
              ${item.dueDate ? ` • กำหนด: ${esc(this._formatShortYmdTH(item.dueDate))}` : ''}
            </div>
          </div>
          <button type="button" id="nxClAsCloseBtn" class="btn-icon-sm" aria-label="ปิด"><i data-lucide="x"></i></button>
        </div>
        <div class="nx-cl-as-list">
          ${actions.map((a, idx) => `
            <button type="button" class="nx-cl-as-item ${a.danger ? 'is-danger' : ''}" data-cl-as-idx="${idx}">
              <i data-lucide="${esc(a.icon)}"></i>
              <span>${esc(a.label)}</span>
            </button>
          `).join('')}
        </div>
      </div>
    `;

    backdrop.addEventListener('click', (e) => {
      if (e.target === backdrop) this._closeChecklistActionSheet();
    });
    document.body.appendChild(backdrop);
    if (window.lucide) window.lucide.createIcons({ nodes: [backdrop] });

    const btnClose = backdrop.querySelector('#nxClAsCloseBtn');
    if (btnClose) btnClose.addEventListener('click', () => this._closeChecklistActionSheet());

    backdrop.querySelectorAll('[data-cl-as-idx]').forEach(btn => {
      btn.addEventListener('click', () => {
        const act = actions[Number(btn.getAttribute('data-cl-as-idx'))];
        this._closeChecklistActionSheet();
        if (act && typeof act.run === 'function') act.run();
      });
    });
  },

  _closeChecklistActionSheet() {
    const old = document.getElementById('nxClActionSheetBackdrop');
    if (old) old.remove();
  },

  _armChecklistUndo(prevList, message) {
    clearTimeout(this._undoTimer);
    this._undoPrevList = Array.isArray(prevList) ? prevList.map(x => Object.assign({}, x)) : null;
    this._clUndoMessage = String(message || 'อัปเดตรายการแล้ว');
    this._undoTimer = setTimeout(() => {
      this._clearChecklistUndo();
      this._updateChecklistWidgetDom();
    }, 4500);
  },

  _clearChecklistUndo() {
    clearTimeout(this._undoTimer);
    this._undoTimer = null;
    this._undoPrevList = null;
    this._clUndoMessage = '';
  },

  _parseQuickTaskLine(rawLine) {
    let s = String(rawLine || '').trim();
    let priority = 'normal';
    let explicitPriority = false;
    let dueDate = '';
    let explicitDueDate = false;

    if (/(?:^|\s)(?:!ด่วนมาก|!ด่วน|!urgent|!1)(?=\s|$)/i.test(s)) {
      priority = 'urgent';
      explicitPriority = true;
      s = s.replace(/(?:^|\s)(?:!ด่วนมาก|!ด่วน|!urgent|!1)(?=\s|$)/gi, ' ');
    } else if (/(?:^|\s)(?:!สำคัญ|!high|!2)(?=\s|$)/i.test(s)) {
      priority = 'high';
      explicitPriority = true;
      s = s.replace(/(?:^|\s)(?:!สำคัญ|!high|!2)(?=\s|$)/gi, ' ');
    }

    if (/(?:^|\s)@(?:วันนี้|today)(?=\s|$)/i.test(s)) {
      dueDate = this._todayYmd();
      explicitDueDate = true;
      s = s.replace(/(?:^|\s)@(?:วันนี้|today)(?=\s|$)/gi, ' ');
    } else if (/(?:^|\s)@(?:พรุ่งนี้|tomorrow)(?=\s|$)/i.test(s)) {
      dueDate = this._offsetYmd(1);
      explicitDueDate = true;
      s = s.replace(/(?:^|\s)@(?:พรุ่งนี้|tomorrow)(?=\s|$)/gi, ' ');
    } else if (/(?:^|\s)@มะรืน(?=\s|$)/i.test(s)) {
      dueDate = this._offsetYmd(2);
      explicitDueDate = true;
      s = s.replace(/(?:^|\s)@มะรืน(?=\s|$)/gi, ' ');
    } else {
      const m = s.match(/(?:^|\s)@(\d{4}-\d{2}-\d{2})(?=\s|$)/);
      if (m) {
        dueDate = m[1];
        explicitDueDate = true;
        s = s.replace(m[0], ' ');
      }
    }

    return {
      text: s.replace(/\s+/g, ' ').trim() || String(rawLine || '').trim(),
      priority,
      explicitPriority,
      dueDate,
      explicitDueDate
    };
  },

  _copyChecklistForLine() {
    const items = this._sortChecklistItems(this._getChecklist());
    if (items.length === 0) return NEXUS.UI.toast('ยังไม่มีรายการงานสำหรับสรุปส่ง LINE', 'warning');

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
        lines.push(`${idx + 1}. ${pTag}${it.text}${due ? ` (${due.label})` : ''}`);
      });
    }

    if (done.length > 0) {
      lines.push('', `✅ เสร็จแล้ว (${done.length}):`);
      done.forEach(it => lines.push(`• ${it.text}`));
    }

    NEXUS.UI.copyText(lines.join('\n'), 'คัดลอกสรุปงานพร้อมส่ง LINE เรียบร้อยแล้ว');
  },

  _updateChecklistWidgetDom() {
    const card = document.getElementById('homeChecklistCard');
    if (!card || NEXUS.STATE.activeTab !== 'home') return;

    const isImp = Boolean(NEXUS.AUTH && NEXUS.AUTH.isImpersonating());
    const canCalendar = Boolean(NEXUS.RBAC && NEXUS.RBAC.canAccessApp('calendar'));
    card.innerHTML = this._renderChecklistInnerHtml(this._getChecklist(), isImp, canCalendar);
    this._bindInteractiveChecklistEvents(card.parentNode || document);
    if (window.lucide) window.lucide.createIcons({ nodes: [card] });
  },

  async _saveChecklist(nextList) {
    const clean = (Array.isArray(nextList) ? nextList : []).map(x => this._normalizeTask(x));
    if (!NEXUS.STATE.settings) NEXUS.STATE.settings = {};
    NEXUS.STATE.settings.checklist = clean;
    this._saveLocalCache('checklist', clean);
    if (NEXUS.APP && NEXUS.APP.saveLocalCache) NEXUS.APP.saveLocalCache();

    this._updateChecklistWidgetDom();
    if (typeof this._updateCommandHeroStatusDom === 'function') this._updateCommandHeroStatusDom();
    if (NEXUS.APP && typeof NEXUS.APP.updateGlobalNotifBadge === 'function') NEXUS.APP.updateGlobalNotifBadge();

    if (this._isSavingChecklist) return;
    this._isSavingChecklist = true;
    try {
      await NEXUS.API.call('personal_settings_save', { key: 'checklist', value: clean });
    } catch (err) {
      console.warn('checklist cloud sync:', err && err.message ? err.message : err);
    } finally {
      this._isSavingChecklist = false;
    }
  },

  /* ==================== 3. ศูนย์รวมระบบงานด่วนแบบ A (Flagship Scalable Portal Hub) ==================== */

  _getPortalViewMode() {
    if (!this._portalViewMode) {
      try {
        const saved = localStorage.getItem('nexus_portal_home_view_v1');
        this._portalViewMode = saved === 'list' ? 'list' : 'grid';
      } catch (e) {
        this._portalViewMode = 'grid';
      }
    }
    return this._portalViewMode;
  },

  _setPortalViewMode(mode) {
    this._portalViewMode = mode === 'list' ? 'list' : 'grid';
    try {
      localStorage.setItem('nexus_portal_home_view_v1', this._portalViewMode);
    } catch (e) {}
  },

  _getPortalRecentMap() {
    try {
      const raw = localStorage.getItem(this._getCacheKey('portal_recent_v1'));
      if (!raw) return {};
      const parsed = JSON.parse(raw);
      return (parsed && typeof parsed === 'object') ? parsed : {};
    } catch (e) {
      return {};
    }
  },

  _recordPortalRecent(portalId) {
    if (!portalId) return;
    const map = this._getPortalRecentMap();
    const prev = map[portalId] || { count: 0, lastAt: 0 };
    map[portalId] = {
      count: Number(prev.count || 0) + 1,
      lastAt: Date.now()
    };
    this._saveLocalCache('portal_recent_v1', map);
  },

  _getQuickPortalItems(allPortal) {
    const recentMap = this._getPortalRecentMap();
    return [...(allPortal || [])].sort((a, b) => {
      const aPin = Boolean(a.pinned) ? 1 : 0;
      const bPin = Boolean(b.pinned) ? 1 : 0;
      if (aPin !== bPin) return bPin - aPin;

      const aRec = recentMap[a.id] ? Number(recentMap[a.id].lastAt || 0) : 0;
      const bRec = recentMap[b.id] ? Number(recentMap[b.id].lastAt || 0) : 0;
      if (aRec !== bRec) return bRec - aRec;

      return String(a.title || '').localeCompare(String(b.title || ''), 'th');
    });
  },

  _getPortalCategoryTheme(catName) {
    const raw = String(catName || 'ระบบงาน').trim();
    const low = raw.toLowerCase();

    if (low.includes('dashboard') || low.includes('แดชบอร์ด') || low.includes('สถิติ')) {
      return { color: '#1d4ed8', bg: 'rgba(29, 78, 216, 0.10)', grad: 'linear-gradient(145deg, #2563eb 0%, #0f2544 100%)', icon: 'bar-chart-3' };
    }
    if (low.includes('map') || low.includes('แผนที่') || low.includes('พิกัด')) {
      return { color: '#4f46e5', bg: 'rgba(79, 70, 229, 0.11)', grad: 'linear-gradient(145deg, #6366f1 0%, #1e1b4b 100%)', icon: 'map' };
    }
    if (low.includes('site') || low.includes('เว็บ') || low.includes('ความรู้')) {
      return { color: '#0f766e', bg: 'rgba(15, 118, 110, 0.10)', grad: 'linear-gradient(145deg, #0d9488 0%, #115e59 100%)', icon: 'layout-template' };
    }
    if (low.includes('จราจร') || low.includes('อุบัติเหตุ')) {
      return { color: '#b45309', bg: 'rgba(180, 83, 9, 0.11)', grad: 'linear-gradient(145deg, #d97706 0%, #78350f 100%)', icon: 'shield-alert' };
    }
    if (low.includes('ฟอร์ม') || low.includes('รายงาน') || low.includes('เอกสาร')) {
      return { color: '#7c3aed', bg: 'rgba(124, 58, 237, 0.10)', grad: 'linear-gradient(145deg, #7c3aed 0%, #3b0764 100%)', icon: 'file-spreadsheet' };
    }
    return { color: '#4338ca', bg: 'rgba(67, 56, 202, 0.10)', grad: 'linear-gradient(145deg, #4338ca 0%, #1e1b4b 100%)', icon: 'globe' };
  },

  _guessPortalItemIcon(pt, catTheme) {
    if (pt.icon && pt.icon !== 'globe') return pt.icon;
    const text = `${pt.title || ''} ${pt.desc || ''}`.toLowerCase();
    if (/อุบัติเหตุ|จราจร|รถ|traffic/.test(text)) return 'car';
    if (/แผนที่|รถไฟฟ้า|map|gps|พิกัด/.test(text)) return 'map-pin';
    if (/ควบคุม|ติดตาม|radar|vanguard|ศูนย์/.test(text)) return 'activity';
    if (/รายงาน|ฟอร์ม|form|เอกสาร/.test(text)) return 'clipboard-list';
    if (/สถิติ|ยอด|dashboard|กราฟ/.test(text)) return 'bar-chart-3';
    return catTheme.icon || 'globe';
  },

  _isGenericGoogleDomain(rawUrl) {
    const s = String(rawUrl || '').toLowerCase();
    return /sites\.google\.com|lookerstudio\.google\.com|datastudio\.google\.com|script\.google\.com|docs\.google\.com|drive\.google\.com|forms\.gle|github\.io|web\.app|firebaseapp\.com|appspot\.com|netlify\.app|vercel\.app/.test(s);
  },

  _renderPortalHomeCard(allPortal, isImp) {
    const esc = NEXUS.UI.escapeHtml;
    const list = Array.isArray(allPortal) ? allPortal : [];
    const viewMode = this._getPortalViewMode();

    const catCounts = new Map();
    list.forEach(pt => {
      const c = String(pt.category || 'ระบบงาน').trim() || 'ระบบงาน';
      catCounts.set(c, (catCounts.get(c) || 0) + 1);
    });
    const categories = Array.from(catCounts.keys()).sort((a, b) => a.localeCompare(b, 'th'));

    if (this._portalCatFilter !== 'quick' && this._portalCatFilter !== 'all' && !catCounts.has(this._portalCatFilter)) {
      this._portalCatFilter = 'quick';
    }

    const quickCount = Math.min(list.length, this._portalPageSize);
    const showInlineSearch = list.length > 8;

    return `
      <section class="nx-card" id="homePortalSection">
        <div class="nx-pt-head">
          <div class="nx-pt-head-left">
            <span class="nx-title-ico ico-indigo"><i data-lucide="globe"></i></span>
            <h3 class="nx-card-title">ศูนย์รวมระบบงานด่วน</h3>
            <span class="nx-count-pill">${list.length}</span>
          </div>

          <div class="nx-pt-head-right">
            ${list.length > 1 ? `
              <div class="nx-pt-view-toggle" id="homePortalViewToggle" role="group" aria-label="สลับมุมมองการ์ด">
                <button type="button" class="nx-pt-view-btn ${viewMode === 'grid' ? 'active' : ''}" data-pt-view="grid" title="มุมมองตาราง 2 คอลัมน์ (กระชับ)">
                  <i data-lucide="layout-grid"></i>
                </button>
                <button type="button" class="nx-pt-view-btn ${viewMode === 'list' ? 'active' : ''}" data-pt-view="list" title="มุมมองรายการเต็มแถว">
                  <i data-lucide="list"></i>
                </button>
              </div>
            ` : ''}

            ${!isImp ? `
              <button type="button" id="btnHomeCardAddPortal" class="nx-pt-add-btn" title="เพิ่มเว็บไซต์หรือระบบงานใหม่">
                <i data-lucide="plus"></i>
                <span class="nx-pt-desktop-only">เพิ่มระบบ</span>
              </button>
            ` : ''}
            <button type="button" class="nx-link-btn nx-pt-manage-btn" data-home-portal-all="1">
              <span class="nx-pt-desktop-only">จัดการ</span>ทั้งหมด <i data-lucide="chevron-right"></i>
            </button>
          </div>
        </div>

        ${list.length === 0 ? `
          <div class="nx-empty-mini">ยังไม่มีเว็บไซต์ในศูนย์รวมระบบ</div>
        ` : `
          <div class="nx-pt-tabs" id="homePortalTabs" role="tablist">
            <button type="button" class="nx-pt-tab is-quick-tab ${this._portalCatFilter === 'quick' ? 'active' : ''}" data-pt-cat="quick" role="tab">
              <span>📌 ด่วน</span>
              <span class="nx-pt-tab-cnt">${quickCount}</span>
            </button>
            <button type="button" class="nx-pt-tab ${this._portalCatFilter === 'all' ? 'active' : ''}" data-pt-cat="all" role="tab">
              <span>ทั้งหมด</span>
              <span class="nx-pt-tab-cnt">${list.length}</span>
            </button>
            ${categories.map(cat => {
              const th = this._getPortalCategoryTheme(cat);
              const isAct = this._portalCatFilter === cat;
              return `
                <button type="button" class="nx-pt-tab ${isAct ? 'active' : ''}" data-pt-cat="${esc(cat)}" role="tab">
                  <span class="nx-pt-tab-dot" style="background:${isAct ? '#fde68a' : th.color};"></span>
                  <span>${esc(cat)}</span>
                  <span class="nx-pt-tab-cnt">${catCounts.get(cat)}</span>
                </button>
              `;
            }).join('')}
          </div>

          ${showInlineSearch ? `
            <div class="nx-pt-search-wrap">
              <i data-lucide="search" class="nx-pt-search-ico"></i>
              <input
                type="search"
                id="homePortalSearchInput"
                class="nx-pt-search-input"
                value="${esc(this._portalSearchQuery)}"
                placeholder="กรองชื่อระบบงาน, หมวดหมู่ หรือคำอธิบาย..."
                autocomplete="off"
              />
              <button type="button" id="btnHomePortalSearchClear" class="nx-pt-search-clear ${this._portalSearchQuery ? '' : 'hidden'}" aria-label="ล้างคำกรอง">
                <i data-lucide="x"></i>
              </button>
            </div>
          ` : ''}

          <div id="homePortalBodyHost">
            ${this._renderPortalGroupsHtml(list, categories)}
          </div>
        `}
      </section>
    `;
  },

  _renderPortalGroupsHtml(allPortal, categories) {
    const esc = NEXUS.UI.escapeHtml;
    const activeCat = this._portalCatFilter || 'quick';
    const viewMode = this._getPortalViewMode();
    const q = String(this._portalSearchQuery || '').trim().toLowerCase();

    if (q) {
      const matched = allPortal.filter(pt =>
        [pt.title, pt.category, pt.desc, pt.url].join(' ').toLowerCase().includes(q)
      );
      if (matched.length === 0) {
        return `<div class="nx-empty-mini">ไม่พบระบบงานที่ตรงกับ "${esc(this._portalSearchQuery)}"</div>`;
      }
      return this._renderPortalFlatCollectionHtml(matched, viewMode, 'search', esc, true);
    }

    if (activeCat === 'quick') {
      const ranked = this._getQuickPortalItems(allPortal);
      const recentCount = Object.keys(this._getPortalRecentMap()).length;
      const hintText = recentCount > 0
        ? 'เรียงจากปักหมุดและระบบที่กดเปิดใช้ล่าสุด'
        : 'ระบบปักหมุดและทางลัดหลัก (แตะแท็บ "ทั้งหมด" เพื่อดูครบทุกหมวด)';

      return `
        <div class="nx-pt-subbar">
          <span>${esc(hintText)}</span>
        </div>
        ${this._renderPortalFlatCollectionHtml(ranked, viewMode, 'quick', esc, true)}
      `;
    }

    if (activeCat !== 'all') {
      const filtered = allPortal.filter(pt => (String(pt.category || 'ระบบงาน').trim() || 'ระบบงาน') === activeCat);
      return this._renderPortalFlatCollectionHtml(filtered, viewMode, 'cat:' + activeCat, esc, false);
    }

    const groupsToShow = categories.length > 0 ? categories : ['ระบบงาน'];
    return `
      <div class="nx-pt-groups">
        ${groupsToShow.map(cat => {
          const items = allPortal.filter(pt => (String(pt.category || 'ระบบงาน').trim() || 'ระบบงาน') === cat);
          if (items.length === 0) return '';
          const th = this._getPortalCategoryTheme(cat);
          const isSingle = items.length === 1;
          return `
            <div class="nx-pt-group">
              <div class="nx-pt-group-head">
                <button
                  type="button"
                  class="nx-pt-group-pill"
                  data-pt-jump-cat="${esc(cat)}"
                  style="--grp-bg:${th.bg};--grp-color:${th.color};"
                  title="แตะเพื่อดูเฉพาะหมวด ${esc(cat)}"
                >
                  <i data-lucide="${th.icon}"></i>
                  <span>${esc(cat)} (${items.length})</span>
                </button>
                <span class="nx-pt-group-line"></span>
                ${!isSingle ? `<span class="nx-pt-swipe-hint">ปัดซ้าย-ขวา →</span>` : ''}
              </div>
              <div class="nx-pt-carousel ${isSingle ? 'is-single' : ''}">
                ${items.map(pt => this._renderSinglePortalCardHtml(pt, esc, 'list', false)).join('')}
              </div>
            </div>
          `;
        }).join('')}
      </div>
    `;
  },

  _renderPortalFlatCollectionHtml(items, viewMode, expandKey, esc, showCatTag) {
    const isExpanded = Boolean(this._portalExpandedMap[expandKey]);
    const limit = this._portalPageSize || 6;
    const hasMore = items.length > limit;
    const visible = (hasMore && !isExpanded) ? items.slice(0, limit) : items;
    const remain = Math.max(0, items.length - visible.length);

    const gridCls = viewMode === 'grid' ? 'nx-pt-compact-grid' : 'nx-pt-bento';
    const cardsHtml = visible.map(pt => this._renderSinglePortalCardHtml(pt, esc, viewMode, showCatTag)).join('');

    const moreBtnHtml = hasMore ? `
      <div class="nx-pt-more-wrap">
        <button type="button" class="nx-pt-more-btn" data-pt-toggle-expand="${esc(expandKey)}">
          ${isExpanded
            ? `<i data-lucide="chevron-up"></i><span>ย่อรายการเก็บ (แสดง ${limit} รายการแรก)</span>`
            : `<i data-lucide="chevron-down"></i><span>แสดงเพิ่มอีก ${remain} ระบบ (ทั้งหมด ${items.length})</span>`}
        </button>
      </div>
    ` : '';

    return `<div class="${gridCls}">${cardsHtml}</div>${moreBtnHtml}`;
  },

  _renderSinglePortalCardHtml(pt, esc, layout = 'list', showCatTag = false) {
    const cat = String(pt.category || 'ระบบงาน').trim() || 'ระบบงาน';
    const th = this._getPortalCategoryTheme(cat);
    const accent = pt.color || th.color;
    const grad = pt.color
      ? `linear-gradient(145deg, ${pt.color} 0%, #091733 135%)`
      : th.grad;

    const customLogo = String(pt.faviconUrl || pt.logoUrl || '').trim();
    const isCustomLogo = Boolean(customLogo && /^https?:\/\//i.test(customLogo));
    const favUrl = isCustomLogo
      ? customLogo
      : (!this._isGenericGoogleDomain(pt.url) ? this._resolveFaviconUrl('', pt.url) : '');

    const iconName = this._guessPortalItemIcon(pt, th);
    const subText = String(pt.desc || '').trim() || this._extractHost(pt.url || '');

    if (layout === 'grid') {
      return `
        <div class="nx-pt-tile-card" role="button" tabindex="0" data-home-portal="${esc(pt.id)}" style="--pt-accent:${esc(accent)};">
          <div class="nx-pt-tile-top">
            <span class="nx-pt-tile is-sm ${favUrl ? 'has-real-fav' : ''}" style="--pt-grad:${esc(grad)};">
              <i data-lucide="${esc(iconName)}"></i>
              ${favUrl ? `
                <img
                  src="${esc(favUrl)}"
                  alt=""
                  loading="lazy"
                  referrerpolicy="no-referrer"
                  data-nx-portal-fav="1"
                  data-custom-logo="${isCustomLogo ? '1' : '0'}"
                />
              ` : ''}
            </span>

            ${pt.url ? `
              <div class="nx-pt-mini-acts">
                <button type="button" class="nx-pt-mini-btn" data-pt-copy="${esc(pt.url)}" title="คัดลอกลิงก์">
                  <i data-lucide="copy"></i>
                </button>
                <button type="button" class="nx-pt-mini-btn" data-pt-qr="${esc(pt.url)}" title="แสดง QR Code">
                  <i data-lucide="qr-code"></i>
                </button>
              </div>
            ` : `<i data-lucide="arrow-up-right" class="nx-pt-open-arrow" aria-hidden="true"></i>`}
          </div>

          <div class="nx-pt-tile-body">
            <div class="nx-pt-title-row">
              <span class="nx-pt-title">${esc(pt.title || 'ระบบงาน')}</span>
              ${pt.pinned ? `<i data-lucide="pin" class="nx-pt-pin-ico" title="ปักหมุด"></i>` : ''}
            </div>
            ${subText ? `<div class="nx-pt-sub" title="${esc(subText)}">${esc(subText)}</div>` : ''}
          </div>

          ${showCatTag ? `
            <div class="nx-pt-tile-foot">
              <span class="nx-pt-cat-tag">${esc(cat)}</span>
              <i data-lucide="arrow-up-right" class="nx-pt-open-arrow" aria-hidden="true"></i>
            </div>
          ` : ''}
        </div>
      `;
    }

    return `
      <div class="nx-pt-card" role="button" tabindex="0" data-home-portal="${esc(pt.id)}" style="--pt-accent:${esc(accent)};">
        <span class="nx-pt-tile ${favUrl ? 'has-real-fav' : ''}" style="--pt-grad:${esc(grad)};">
          <i data-lucide="${esc(iconName)}"></i>
          ${favUrl ? `
            <img
              src="${esc(favUrl)}"
              alt=""
              loading="lazy"
              referrerpolicy="no-referrer"
              data-nx-portal-fav="1"
              data-custom-logo="${isCustomLogo ? '1' : '0'}"
            />
          ` : ''}
        </span>

        <div class="nx-pt-body">
          <div class="nx-pt-title-row">
            <span class="nx-pt-title">${esc(pt.title || 'ระบบงาน')}</span>
            ${pt.pinned ? `<i data-lucide="pin" class="nx-pt-pin-ico" title="ปักหมุด"></i>` : ''}
          </div>
          ${subText ? `<div class="nx-pt-sub" title="${esc(subText)}">${esc(subText)}</div>` : ''}
        </div>

        <div class="nx-pt-right">
          <i data-lucide="arrow-up-right" class="nx-pt-open-arrow" aria-hidden="true"></i>
          ${pt.url ? `
            <div class="nx-pt-mini-acts">
              <button type="button" class="nx-pt-mini-btn" data-pt-copy="${esc(pt.url)}" title="คัดลอกลิงก์">
                <i data-lucide="copy"></i>
              </button>
              <button type="button" class="nx-pt-mini-btn" data-pt-qr="${esc(pt.url)}" title="แสดง QR Code">
                <i data-lucide="qr-code"></i>
              </button>
            </div>
          ` : ''}
        </div>
      </div>
    `;
  },

  _hydratePortalFavicons(scope) {
    if (!scope) return;
    scope.querySelectorAll('img[data-nx-portal-fav]').forEach(img => {
      const isCustom = img.getAttribute('data-custom-logo') === '1';
      const fallbackToSquircle = () => {
        const tile = img.closest('.nx-pt-tile');
        if (tile) tile.classList.remove('has-real-fav');
        img.remove();
      };
      const checkImage = () => {
        const w = img.naturalWidth || 0;
        const h = img.naturalHeight || 0;
        if (w <= 1 || h <= 1 || (!isCustom && w <= 24 && h <= 24)) {
          fallbackToSquircle();
        } else {
          img.classList.add('is-loaded');
        }
      };
      if (img.complete) checkImage();
      else {
        img.addEventListener('load', checkImage, { once: true });
        img.addEventListener('error', fallbackToSquircle, { once: true });
      }
    });
  },

  _refreshPortalHomeBody(sec) {
    if (!sec) return;
    const allPortal = this._getPortalItems();
    const catSet = new Set();
    allPortal.forEach(pt => catSet.add(String(pt.category || 'ระบบงาน').trim() || 'ระบบงาน'));
    const categories = Array.from(catSet).sort((a, b) => a.localeCompare(b, 'th'));

    const tabsWrap = sec.querySelector('#homePortalTabs');
    if (tabsWrap) {
      tabsWrap.querySelectorAll('[data-pt-cat]').forEach(btn => {
        const catVal = btn.getAttribute('data-pt-cat');
        const isAct = catVal === this._portalCatFilter;
        btn.classList.toggle('active', isAct);
        const dot = btn.querySelector('.nx-pt-tab-dot');
        if (dot && catVal !== 'all' && catVal !== 'quick') {
          const th = this._getPortalCategoryTheme(catVal);
          dot.style.background = isAct ? '#fde68a' : th.color;
        }
      });
    }

    const viewToggle = sec.querySelector('#homePortalViewToggle');
    if (viewToggle) {
      const mode = this._getPortalViewMode();
      viewToggle.querySelectorAll('[data-pt-view]').forEach(btn => {
        btn.classList.toggle('active', btn.getAttribute('data-pt-view') === mode);
      });
    }

    const host = sec.querySelector('#homePortalBodyHost');
    if (host) {
      host.innerHTML = this._renderPortalGroupsHtml(allPortal, categories);
      this._hydratePortalFavicons(host);
      if (window.lucide) window.lucide.createIcons({ nodes: [host] });
    }
  },

  _bindPortalHomeEvents(sec) {
    if (!sec) return;
    this._hydratePortalFavicons(sec);

    const btnAdd = sec.querySelector('#btnHomeCardAddPortal');
    if (btnAdd) {
      btnAdd.addEventListener('click', () => {
        NEXUS.APP.navigate('portal');
        setTimeout(() => {
          if (NEXUS.MOD_PORTAL && typeof NEXUS.MOD_PORTAL.openFormModal === 'function') {
            NEXUS.MOD_PORTAL.openFormModal(null);
          }
        }, 80);
      });
    }

    const btnAll = sec.querySelector('[data-home-portal-all]');
    if (btnAll) btnAll.addEventListener('click', () => NEXUS.APP.navigate('portal'));

    const viewToggle = sec.querySelector('#homePortalViewToggle');
    if (viewToggle) {
      viewToggle.addEventListener('click', (e) => {
        const btn = e.target.closest('[data-pt-view]');
        if (!btn) return;
        this._setPortalViewMode(btn.getAttribute('data-pt-view') || 'grid');
        this._refreshPortalHomeBody(sec);
      });
    }

    const tabsWrap = sec.querySelector('#homePortalTabs');
    if (tabsWrap) {
      tabsWrap.addEventListener('click', (e) => {
        const tabBtn = e.target.closest('[data-pt-cat]');
        if (!tabBtn) return;
        this._portalCatFilter = tabBtn.getAttribute('data-pt-cat') || 'quick';
        this._refreshPortalHomeBody(sec);
      });
    }

    const searchInp = sec.querySelector('#homePortalSearchInput');
    const clearBtn = sec.querySelector('#btnHomePortalSearchClear');
    if (searchInp) {
      searchInp.addEventListener('input', () => {
        this._portalSearchQuery = searchInp.value;
        if (clearBtn) clearBtn.classList.toggle('hidden', !this._portalSearchQuery);
        this._refreshPortalHomeBody(sec);
      });
    }
    if (clearBtn) {
      clearBtn.addEventListener('click', () => {
        this._portalSearchQuery = '';
        if (searchInp) { searchInp.value = ''; searchInp.focus(); }
        clearBtn.classList.add('hidden');
        this._refreshPortalHomeBody(sec);
      });
    }

    const bodyHost = sec.querySelector('#homePortalBodyHost');
    if (bodyHost) {
      bodyHost.addEventListener('click', (e) => {
        const expandBtn = e.target.closest('[data-pt-toggle-expand]');
        if (expandBtn) {
          const key = expandBtn.getAttribute('data-pt-toggle-expand');
          if (key) {
            this._portalExpandedMap[key] = !this._portalExpandedMap[key];
            this._refreshPortalHomeBody(sec);
          }
          return;
        }

        const jumpCatBtn = e.target.closest('[data-pt-jump-cat]');
        if (jumpCatBtn) {
          const cat = jumpCatBtn.getAttribute('data-pt-jump-cat');
          if (cat) {
            this._portalCatFilter = cat;
            this._refreshPortalHomeBody(sec);
          }
          return;
        }

        const copyBtn = e.target.closest('[data-pt-copy]');
        if (copyBtn) {
          e.stopPropagation();
          NEXUS.UI.copyText(copyBtn.getAttribute('data-pt-copy'), 'คัดลอกลิงก์ระบบงานแล้ว');
          return;
        }

        const qrBtn = e.target.closest('[data-pt-qr]');
        if (qrBtn) {
          e.stopPropagation();
          const url = qrBtn.getAttribute('data-pt-qr') || '';
          if (NEXUS.MOD_QR_BRIDGE && typeof NEXUS.MOD_QR_BRIDGE.open === 'function') {
            NEXUS.MOD_QR_BRIDGE.open({ url, autoCamera: false });
          } else {
            NEXUS.UI.copyText(url, 'คัดลอกลิงก์แล้ว');
          }
          return;
        }

        const card = e.target.closest('[data-home-portal]');
        if (card) {
          const item = this._getPortalItems().find(p => p.id === card.getAttribute('data-home-portal'));
          if (!item) return;
          this._recordPortalRecent(item.id);
          if (NEXUS.MOD_PORTAL && typeof NEXUS.MOD_PORTAL.openPortalItem === 'function') {
            NEXUS.MOD_PORTAL.openPortalItem(item);
          } else if (item.url) {
            window.open(item.url, '_blank', 'noopener,noreferrer');
          }
        }
      });

      bodyHost.addEventListener('keydown', (e) => {
        if (e.key !== 'Enter' && e.key !== ' ') return;
        const card = e.target.closest('[data-home-portal]');
        if (!card || e.target.closest('button')) return;
        e.preventDefault();
        card.click();
      });
    }
  }
});
