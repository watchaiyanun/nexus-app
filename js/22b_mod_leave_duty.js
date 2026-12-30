/**
 * js/22b_mod_leave_duty.js (v1.0 — NEXUS Leave, Duty & Attendance Tracker)
 * ไฟล์เสริมของโมดูลปฏิทิน (โหลดต่อท้าย js/22_mod_calendar.js ใน index.html — ไม่ต้องแก้ 22_mod_calendar.js และไม่ต้องแก้ Apps Script)
 * ความสามารถหลัก:
 *   1. แทรกแถบสลับ 2 โหมดบนหน้าปฏิทินโดยอัตโนมัติ: [ 📅 ตารางนัดหมาย ] | [ 🏖️ วันลา & เวรยาม ]
 *   2. แยก 2 กลุ่ม 7 ประเภทชัดเจน:
 *      - กลุ่มวันลา/วันหยุด: ลาป่วย, ลากิจส่วนตัว, ลาพักผ่อน, หยุดชดเชยเวร
 *      - กลุ่มปฏิบัติราชการพิเศษ: เข้าเวร/เวรยาม, ไปราชการ/ลงพื้นที่, ไปประชุม/อบรม
 *   3. คำนวณวันทำการอัตโนมัติ (หักเสาร์–อาทิตย์ & วันหยุดราชการไทยสำหรับวันลา / นับรวมวันหยุดสำหรับเข้าเวร-ไปราชการ) + รองรับครึ่งวัน (0.5)
 *   4. ปฏิทินภาพรวมสีประจำเดือน แตะวันที่เพื่อดูรายการหรือบันทึกทันที + สรุปยอดรายเดือน + รายงานทั้งปีงบประมาณ
 *   5. เรดาร์โควตาวันลาพักผ่อนปีงบประมาณไทย (1 ต.ค.–30 ก.ย.) และเกณฑ์วันลาป่วย+ลากิจรอบประเมิน 6 เดือน
 *   6. ซิงก์เก็บลง Google Sheets ผ่าน personal_settings_save + เลือกบันทึกลง Google Calendar 2 ทางในคลิกเดียว
 *   7. ปุ่มคัดลอกสรุปส่ง LINE และพิมพ์รายงาน A4 (รองรับทั้งโหมดสว่างและ War Room)
 */
window.NEXUS = window.NEXUS || {};

NEXUS.MOD_LEAVE_DUTY = {
  _data: null,
  _selectedYm: '',         // 'YYYY-MM'
  _selectedDayYmd: '',     // กรองเฉพาะวันที่ที่แตะบนปฏิทิน ('' = แสดงทั้งเดือน)
  _listFilter: 'all',      // 'all' | 'leave' | 'duty' | '<typeKey>'
  _loadedForUserId: '',
  _saving: false,
  _calendarHooked: false,

  SETTINGS_KEY: 'leave_duty_v1',

  TH_DAYS_FULL: ['อาทิตย์', 'จันทร์', 'อังคาร', 'พุธ', 'พฤหัสบดี', 'ศุกร์', 'เสาร์'],
  TH_DAYS_SHORT: ['อา', 'จ', 'อ', 'พ', 'พฤ', 'ศ', 'ส'],
  TH_MONTHS_FULL: [
    'มกราคม', 'กุมภาพันธ์', 'มีนาคม', 'เมษายน', 'พฤษภาคม', 'มิถุนายน',
    'กรกฎาคม', 'สิงหาคม', 'กันยายน', 'ตุลาคม', 'พฤศจิกายน', 'ธันวาคม'
  ],
  TH_MONTHS_SHORT: ['ม.ค.', 'ก.พ.', 'มี.ค.', 'เม.ย.', 'พ.ค.', 'มิ.ย.', 'ก.ค.', 'ส.ค.', 'ก.ย.', 'ต.ค.', 'พ.ย.', 'ธ.ค.'],

  // วันหยุดราชการไทยแบบคงที่รายปี (MM-DD)
  FIXED_HOLIDAYS_MD: {
    '01-01': 'วันขึ้นปีใหม่',
    '04-06': 'วันจักรี',
    '04-13': 'วันสงกรานต์',
    '04-14': 'วันสงกรานต์',
    '04-15': 'วันสงกรานต์',
    '05-04': 'วันฉัตรมงคล',
    '06-03': 'วันเฉลิมฯ พระบรมราชินี',
    '07-28': 'วันเฉลิมฯ ร.10',
    '08-12': 'วันแม่แห่งชาติ',
    '10-13': 'วันนวมินทรมหาราช',
    '10-23': 'วันปิยมหาราช',
    '12-05': 'วันพ่อแห่งชาติ',
    '12-10': 'วันรัฐธรรมนูญ',
    '12-31': 'วันสิ้นปี'
  },

  // วันหยุดสำคัญทางศาสนา (พ.ศ. 2569–2571)
  EXTRA_HOLIDAYS_YMD: {
    '2026-03-03': 'วันมาฆบูชา',
    '2026-06-01': 'ชดเชยวันวิสาขบูชา',
    '2026-07-29': 'วันอาสาฬหบูชา',
    '2026-07-30': 'วันเข้าพรรษา',
    '2027-02-22': 'ชดเชยวันมาฆบูชา',
    '2027-05-20': 'วันวิสาขบูชา',
    '2027-07-19': 'วันอาสาฬหบูชา',
    '2027-07-20': 'วันเข้าพรรษา',
    '2028-02-10': 'วันมาฆบูชา',
    '2028-05-08': 'วันวิสาขบูชา',
    '2028-07-06': 'วันอาสาฬหบูชา',
    '2028-07-07': 'วันเข้าพรรษา'
  },

  // ประเภททั้งหมด 7 ประเภท แยก 2 กลุ่มชัดเจน
  TYPES: [
    {
      key: 'sick',
      group: 'leave',
      label: 'ลาป่วย',
      shortLabel: 'ป่วย',
      unit: 'วัน',
      icon: 'thermometer',
      color: '#dc2626',
      bg: 'rgba(220, 38, 38, 0.12)',
      calColor: 'red',
      calCat: 'personal',
      defaultExcludeWeekends: true,
      countsHalfYearEval: true,
      deductsVacation: false
    },
    {
      key: 'personal',
      group: 'leave',
      label: 'ลากิจส่วนตัว',
      shortLabel: 'กิจ',
      unit: 'วัน',
      icon: 'home',
      color: '#ea580c',
      bg: 'rgba(234, 88, 12, 0.12)',
      calColor: 'orange',
      calCat: 'personal',
      defaultExcludeWeekends: true,
      countsHalfYearEval: true,
      deductsVacation: false
    },
    {
      key: 'vacation',
      group: 'leave',
      label: 'ลาพักผ่อน',
      shortLabel: 'พักผ่อน',
      unit: 'วัน',
      icon: 'palmtree',
      color: '#0284c7',
      bg: 'rgba(2, 132, 199, 0.12)',
      calColor: 'teal',
      calCat: 'personal',
      defaultExcludeWeekends: true,
      countsHalfYearEval: false,
      deductsVacation: true
    },
    {
      key: 'comp_off',
      group: 'leave',
      label: 'หยุดชดเชยเวร',
      shortLabel: 'ชดเชย',
      unit: 'วัน',
      icon: 'bed-double',
      color: '#64748b',
      bg: 'rgba(100, 116, 139, 0.14)',
      calColor: 'teal',
      calCat: 'personal',
      defaultExcludeWeekends: false,
      countsHalfYearEval: false,
      deductsVacation: false
    },
    {
      key: 'duty',
      group: 'duty',
      label: 'เข้าเวร / เวรยาม',
      shortLabel: 'เข้าเวร',
      unit: 'ผลัด',
      icon: 'shield',
      color: '#7c3aed',
      bg: 'rgba(124, 58, 237, 0.12)',
      calColor: 'purple',
      calCat: 'work',
      defaultExcludeWeekends: false,
      countsHalfYearEval: false,
      deductsVacation: false
    },
    {
      key: 'official_trip',
      group: 'duty',
      label: 'ไปราชการ / ลงพื้นที่',
      shortLabel: 'ไปราชการ',
      unit: 'วัน',
      icon: 'car',
      color: '#15803d',
      bg: 'rgba(21, 128, 61, 0.12)',
      calColor: 'green',
      calCat: 'work',
      defaultExcludeWeekends: false,
      countsHalfYearEval: false,
      deductsVacation: false
    },
    {
      key: 'meeting',
      group: 'duty',
      label: 'ไปประชุม / อบรม',
      shortLabel: 'ประชุม',
      unit: 'วัน',
      icon: 'users',
      color: '#1d4ed8',
      bg: 'rgba(29, 78, 216, 0.12)',
      calColor: 'blue',
      calCat: 'work',
      defaultExcludeWeekends: false,
      countsHalfYearEval: false,
      deductsVacation: false
    }
  ],

  /* ==================== 0. Scoped CSS ==================== */

  _injectStylesOnce() {
    if (document.getElementById('nxLeaveDutyV1Styles')) return;
    const style = document.createElement('style');
    style.id = 'nxLeaveDutyV1Styles';
    style.textContent = `
      /* Top 2-Mode Segmented Switcher inside Calendar Sheet */
      .ld-mode-switcher {
        display: grid;
        grid-template-columns: repeat(2, minmax(0, 1fr));
        gap: 6px;
        padding: 4px;
        border-radius: 14px;
        background: var(--bg-subtle, #f1f5f9);
        border: 1px solid var(--border-color, #e2e8f0);
        margin-bottom: 14px;
      }
      .ld-mode-btn {
        display: inline-flex;
        align-items: center;
        justify-content: center;
        gap: 7px;
        padding: 9px 10px;
        border-radius: 11px;
        border: none;
        background: transparent;
        color: var(--text-secondary, #475569);
        font-size: 0.85rem;
        font-weight: 700;
        cursor: pointer;
        white-space: nowrap;
        transition: all 0.16s ease;
      }
      .ld-mode-btn svg { width: 16px; height: 16px; flex-shrink: 0; }
      .ld-mode-btn:hover { color: var(--text-primary, #0f172a); }
      .ld-mode-btn.active {
        background: linear-gradient(135deg, #091733 0%, #0f2544 65%, #1e3a8a 100%);
        color: #ffffff;
        box-shadow: 0 4px 12px rgba(15, 37, 68, 0.24);
      }
      .ld-mode-pill {
        font-size: 0.69rem;
        font-weight: 800;
        padding: 1px 7px;
        border-radius: 99px;
        background: rgba(217, 119, 6, 0.16);
        color: #b45309;
      }
      .ld-mode-btn.active .ld-mode-pill {
        background: rgba(251, 191, 36, 0.26);
        color: #fde68a;
      }

      /* Main Layout inside Leave & Duty Tab */
      .ld-wrap {
        display: flex;
        flex-direction: column;
        gap: 14px;
      }

      /* Top Month & Action Bar */
      .ld-topbar {
        display: flex;
        align-items: center;
        justify-content: space-between;
        gap: 10px;
        flex-wrap: wrap;
        padding: 11px 13px;
        border-radius: 14px;
        background: var(--bg-subtle, #f8fafc);
        border: 1px solid var(--border-color, #e2e8f0);
      }
      .ld-month-nav {
        display: inline-flex;
        align-items: center;
        gap: 6px;
        flex-wrap: wrap;
      }
      .ld-month-title {
        font-family: 'Prompt', sans-serif;
        font-size: 0.98rem;
        font-weight: 700;
        color: var(--text-primary, #0f172a);
        min-width: 130px;
        text-align: center;
      }
      .ld-top-actions {
        display: flex;
        align-items: center;
        gap: 6px;
        flex-wrap: wrap;
      }

      /* 2 Executive KPI Cards */
      .ld-kpi-grid {
        display: grid;
        grid-template-columns: repeat(2, minmax(0, 1fr));
        gap: 12px;
      }
      .ld-kpi-card {
        padding: 14px 15px;
        border-radius: 15px;
        background: var(--bg-surface, #ffffff);
        border: 1px solid var(--border-color, #e2e8f0);
        border-top: 4px solid var(--ld-accent, #dc2626);
        box-shadow: var(--shadow-xs, 0 2px 8px rgba(15, 23, 42, 0.04));
        display: flex;
        flex-direction: column;
        gap: 8px;
      }
      .ld-kpi-head {
        display: flex;
        align-items: center;
        justify-content: space-between;
        gap: 8px;
      }
      .ld-kpi-label {
        font-size: 0.8rem;
        font-weight: 700;
        color: var(--text-secondary, #475569);
        display: inline-flex;
        align-items: center;
        gap: 6px;
      }
      .ld-kpi-label svg { width: 15px; height: 15px; color: var(--ld-accent, #dc2626); }
      .ld-kpi-big {
        font-family: 'Prompt', sans-serif;
        font-size: 1.48rem;
        font-weight: 800;
        color: var(--text-primary, #0f172a);
        line-height: 1.15;
      }
      .ld-kpi-big small {
        font-size: 0.78rem;
        font-weight: 600;
        color: var(--text-muted, #64748b);
        margin-left: 3px;
      }
      .ld-breakdown-chips {
        display: flex;
        flex-wrap: wrap;
        gap: 5px;
      }
      .ld-mini-stat {
        display: inline-flex;
        align-items: center;
        gap: 5px;
        padding: 3px 9px;
        border-radius: 99px;
        font-size: 0.73rem;
        font-weight: 700;
        background: var(--chip-bg, rgba(15, 37, 68, 0.06));
        color: var(--chip-color, #0f2544);
      }
      .ld-mini-dot {
        width: 7px;
        height: 7px;
        border-radius: 99px;
        background: var(--chip-color, #0f2544);
      }

      /* 2-Column Workspace (Calendar Grid + List/Quota) */
      .ld-main-grid {
        display: grid;
        grid-template-columns: minmax(0, 1.05fr) minmax(0, 1fr);
        gap: 14px;
        align-items: start;
      }
      .ld-card {
        padding: 14px 15px;
        border-radius: 15px;
        background: var(--bg-surface, #ffffff);
        border: 1px solid var(--border-color, #e2e8f0);
        box-shadow: var(--shadow-xs, 0 2px 8px rgba(15, 23, 42, 0.04));
      }
      .ld-card-head {
        display: flex;
        align-items: center;
        justify-content: space-between;
        gap: 8px;
        flex-wrap: wrap;
        margin-bottom: 10px;
      }
      .ld-card-title {
        font-size: 0.92rem;
        font-weight: 700;
        color: var(--text-primary, #0f172a);
        display: inline-flex;
        align-items: center;
        gap: 7px;
      }
      .ld-card-title svg { width: 16px; height: 16px; }

      /* Visual Color Calendar Grid */
      .ld-cal-weekdays {
        display: grid;
        grid-template-columns: repeat(7, minmax(0, 1fr));
        gap: 4px;
        margin-bottom: 6px;
        text-align: center;
      }
      .ld-cal-wd {
        font-size: 0.72rem;
        font-weight: 700;
        color: var(--text-muted, #64748b);
        padding: 3px 0;
      }
      .ld-cal-wd.is-wknd { color: #dc2626; }
      .ld-cal-grid {
        display: grid;
        grid-template-columns: repeat(7, minmax(0, 1fr));
        gap: 5px;
      }
      .ld-cal-cell {
        position: relative;
        min-height: 54px;
        padding: 5px 4px;
        border-radius: 10px;
        border: 1px solid var(--border-color, #e2e8f0);
        background: var(--bg-subtle, #f8fafc);
        color: var(--text-primary, #0f172a);
        display: flex;
        flex-direction: column;
        align-items: center;
        justify-content: space-between;
        gap: 3px;
        cursor: pointer;
        transition: all 0.14s ease;
      }
      .ld-cal-cell:hover {
        border-color: var(--navy-700, #1e3a8a);
        background: var(--bg-surface, #ffffff);
      }
      .ld-cal-cell.is-empty {
        border: none;
        background: transparent;
        cursor: default;
        pointer-events: none;
      }
      .ld-cal-cell.is-wknd {
        background: rgba(220, 38, 38, 0.03);
      }
      .ld-cal-cell.is-wknd .ld-day-num { color: #dc2626; }
      .ld-cal-cell.is-holiday .ld-day-num { color: #dc2626; }
      .ld-cal-cell.is-today {
        border: 1.5px solid #d97706;
        box-shadow: inset 0 0 0 1px rgba(217, 119, 6, 0.25);
      }
      .ld-cal-cell.is-selected {
        background: var(--navy-800, #0f2544);
        border-color: var(--navy-800, #0f2544);
        color: #ffffff;
      }
      .ld-cal-cell.is-selected .ld-day-num { color: #ffffff !important; }
      .ld-cal-cell.has-mark {
        background: var(--mark-bg, rgba(29, 78, 216, 0.09));
        border-color: var(--mark-color, #1d4ed8);
      }
      .ld-cal-cell.is-selected.has-mark {
        background: var(--navy-800, #0f2544);
        border-color: #fbbf24;
      }
      .ld-day-num {
        font-family: 'Prompt', sans-serif;
        font-size: 0.8rem;
        font-weight: 700;
        line-height: 1;
      }
      .ld-day-tag {
        font-size: 0.6rem;
        font-weight: 700;
        padding: 1px 4px;
        border-radius: 5px;
        background: var(--mark-color, #1d4ed8);
        color: #ffffff;
        max-width: 100%;
        white-space: nowrap;
        overflow: hidden;
        text-overflow: ellipsis;
        line-height: 1.2;
      }
      .ld-day-dots {
        display: flex;
        align-items: center;
        justify-content: center;
        gap: 3px;
        flex-wrap: wrap;
      }
      .ld-day-dots span {
        width: 6px;
        height: 6px;
        border-radius: 99px;
      }
      .ld-hol-dot {
        position: absolute;
        top: 4px;
        right: 4px;
        width: 5px;
        height: 5px;
        border-radius: 99px;
        background: #dc2626;
      }

      /* Legend Strip under Calendar */
      .ld-legend {
        display: flex;
        flex-wrap: wrap;
        gap: 7px;
        margin-top: 10px;
        padding-top: 9px;
        border-top: 1px dashed var(--border-color, #e2e8f0);
      }
      .ld-legend-item {
        display: inline-flex;
        align-items: center;
        gap: 4px;
        font-size: 0.7rem;
        color: var(--text-muted, #64748b);
      }
      .ld-legend-dot {
        width: 8px;
        height: 8px;
        border-radius: 99px;
        flex-shrink: 0;
      }

      /* Record List Cards */
      .ld-filter-pills {
        display: flex;
        align-items: center;
        gap: 6px;
        overflow-x: auto;
        flex-wrap: nowrap;
        padding-bottom: 3px;
        margin-bottom: 10px;
        scrollbar-width: none;
      }
      .ld-filter-pills::-webkit-scrollbar { display: none; }
      .ld-record-list {
        display: flex;
        flex-direction: column;
        gap: 8px;
      }
      .ld-record-row {
        display: flex;
        align-items: flex-start;
        gap: 10px;
        padding: 11px 12px;
        border-radius: 12px;
        background: var(--bg-subtle, #f8fafc);
        border: 1px solid var(--border-color, #e2e8f0);
        border-left: 4px solid var(--rec-color, #1d4ed8);
      }
      .ld-rec-ico {
        width: 36px;
        height: 36px;
        border-radius: 10px;
        display: inline-flex;
        align-items: center;
        justify-content: center;
        flex-shrink: 0;
      }
      .ld-rec-ico svg { width: 17px; height: 17px; }
      .ld-rec-body { flex: 1; min-width: 0; }
      .ld-rec-head {
        display: flex;
        align-items: center;
        gap: 6px;
        flex-wrap: wrap;
      }
      .ld-rec-date {
        font-size: 0.88rem;
        font-weight: 700;
        color: var(--text-primary, #0f172a);
      }
      .ld-rec-title {
        font-size: 0.83rem;
        color: var(--text-secondary, #475569);
        margin-top: 3px;
        line-height: 1.42;
        word-break: break-word;
      }
      .ld-rec-meta {
        display: flex;
        align-items: center;
        gap: 7px;
        flex-wrap: wrap;
        font-size: 0.72rem;
        color: var(--text-muted, #64748b);
        margin-top: 4px;
      }
      .ld-rec-actions {
        display: inline-flex;
        align-items: center;
        gap: 4px;
        flex-shrink: 0;
      }

      /* Quota & 6-Month Evaluation Card */
      .ld-quota-grid {
        display: grid;
        grid-template-columns: repeat(2, minmax(0, 1fr));
        gap: 12px;
      }
      .ld-gauge-box {
        padding: 12px 13px;
        border-radius: 12px;
        background: var(--bg-subtle, #f8fafc);
        border: 1px solid var(--border-color, #e2e8f0);
        display: flex;
        flex-direction: column;
        gap: 6px;
      }
      .ld-gauge-track {
        height: 8px;
        border-radius: 99px;
        background: var(--bg-hover, #e2e8f0);
        overflow: hidden;
      }
      .ld-gauge-fill {
        height: 100%;
        border-radius: 99px;
        transition: width 0.3s ease;
      }

      /* Type Selector Chips in Form Modal */
      .ld-type-group-lbl {
        font-size: 0.73rem;
        font-weight: 700;
        color: var(--text-muted, #64748b);
        margin-bottom: 5px;
      }
      .ld-type-chips {
        display: grid;
        grid-template-columns: repeat(auto-fill, minmax(136px, 1fr));
        gap: 7px;
      }
      .ld-type-chip {
        display: flex;
        align-items: center;
        gap: 7px;
        padding: 8px 10px;
        border-radius: 11px;
        border: 1.5px solid var(--border-color, #cbd5e1);
        background: var(--bg-subtle, #f8fafc);
        color: var(--text-primary, #0f172a);
        font-size: 0.8rem;
        font-weight: 700;
        cursor: pointer;
        text-align: left;
        transition: all 0.14s ease;
      }
      .ld-type-chip svg { width: 15px; height: 15px; color: var(--tc-color); flex-shrink: 0; }
      .ld-type-chip.active {
        background: var(--tc-color);
        border-color: var(--tc-color);
        color: #ffffff;
        box-shadow: 0 4px 12px rgba(15, 23, 42, 0.16);
      }
      .ld-type-chip.active svg { color: #ffffff; }

      .ld-portion-row {
        display: grid;
        grid-template-columns: repeat(3, minmax(0, 1fr));
        gap: 6px;
      }
      .ld-portion-btn {
        padding: 7px 6px;
        border-radius: 9px;
        border: 1.5px solid var(--border-color, #cbd5e1);
        background: var(--bg-subtle, #f8fafc);
        color: var(--text-secondary, #475569);
        font-size: 0.78rem;
        font-weight: 700;
        cursor: pointer;
        text-align: center;
      }
      .ld-portion-btn.active {
        background: var(--navy-800, #0f2544);
        border-color: var(--navy-800, #0f2544);
        color: #ffffff;
      }

      .ld-calc-banner {
        padding: 9px 12px;
        border-radius: 10px;
        background: rgba(29, 78, 216, 0.08);
        border: 1px solid rgba(29, 78, 216, 0.24);
        color: var(--text-primary, #0f172a);
        font-size: 0.8rem;
        display: flex;
        align-items: center;
        justify-content: space-between;
        gap: 10px;
        flex-wrap: wrap;
      }

      /* Fiscal Year Table Modal */
      .ld-fy-table {
        width: 100%;
        border-collapse: collapse;
        font-size: 0.8rem;
      }
      .ld-fy-table th, .ld-fy-table td {
        padding: 7px 6px;
        border-bottom: 1px solid var(--border-color, #e2e8f0);
        text-align: center;
      }
      .ld-fy-table th {
        background: var(--bg-subtle, #f1f5f9);
        font-weight: 700;
        color: var(--text-secondary, #475569);
      }
      .ld-fy-table td:first-child, .ld-fy-table th:first-child { text-align: left; }
      .ld-fy-table tr.is-total td {
        font-weight: 800;
        background: var(--bg-subtle, #f8fafc);
        border-top: 2px solid var(--navy-800, #0f2544);
      }

      @media (max-width: 860px) {
        .ld-main-grid { grid-template-columns: 1fr; }
      }
      @media (max-width: 640px) {
        .ld-kpi-grid { grid-template-columns: 1fr; }
        .ld-quota-grid { grid-template-columns: 1fr; }
        .ld-cal-cell { min-height: 46px; padding: 4px 2px; }
        .ld-day-tag { display: none; }
      }
    `;
    document.head.appendChild(style);
  },

  /* ==================== 1. Zero-Touch Integration Hook เข้าสู่ NEXUS.MOD_CALENDAR ==================== */

  hookCalendarModule() {
    if (this._calendarHooked || !NEXUS.MOD_CALENDAR) return;
    this._calendarHooked = true;

    const cal = NEXUS.MOD_CALENDAR;
    if (!cal._mainMode) cal._mainMode = 'schedule'; // 'schedule' | 'leave'

    const origRender = cal.render.bind(cal);
    const origRenderLayout = cal._renderLayout.bind(cal);

    cal.render = (container) => {
      this._injectStylesOnce();
      if (cal._mainMode === 'leave') {
        const el = container || document.getElementById('mainContent');
        if (el) this.renderInsideCalendar(el);
        return;
      }
      origRender(container);
    };

    cal._renderLayout = (el) => {
      this._injectStylesOnce();
      if (cal._mainMode === 'leave') {
        this.renderInsideCalendar(el);
        return;
      }
      origRenderLayout(el);
      this.injectModeSwitcher(el);
    };
  },

  open(initialYm = '') {
    if (initialYm) this._selectedYm = initialYm;
    if (NEXUS.MOD_CALENDAR) NEXUS.MOD_CALENDAR._mainMode = 'leave';
    if (NEXUS.APP && typeof NEXUS.APP.navigate === 'function') {
      NEXUS.APP.navigate('calendar', { forceRender: true });
    } else {
      const el = document.getElementById('mainContent');
      if (el) this.renderInsideCalendar(el);
    }
  },

  _buildModeSwitcherHtml(activeMode) {
    this._ensureDataLoaded();
    const curYm = this._currentYm();
    const mStats = this._computeMonthStats(curYm);
    const leavePill = mStats.totalLeaveDays > 0 ? `ลา ${this._fmtDays(mStats.totalLeaveDays)} ว.` : '';

    return `
      <div class="ld-mode-switcher" id="calMainModeSwitcher" role="tablist" aria-label="สลับโหมดปฏิทินและบันทึกวันลา">
        <button
          type="button"
          class="ld-mode-btn ${activeMode === 'schedule' ? 'active' : ''}"
          data-cal-main-mode="schedule"
          role="tab"
          aria-selected="${activeMode === 'schedule'}"
        >
          <i data-lucide="calendar-days"></i>
          <span>ตารางนัดหมาย</span>
        </button>

        <button
          type="button"
          class="ld-mode-btn ${activeMode === 'leave' ? 'active' : ''}"
          data-cal-main-mode="leave"
          role="tab"
          aria-selected="${activeMode === 'leave'}"
        >
          <i data-lucide="clipboard-check"></i>
          <span>วันลา &amp; เวรยาม</span>
          ${leavePill ? `<span class="ld-mode-pill">${NEXUS.UI.escapeHtml(leavePill)}</span>` : ''}
        </button>
      </div>
    `;
  },

  injectModeSwitcher(el) {
    if (!el) return;
    const sheet = el.querySelector('.cal-app-sheet');
    if (!sheet) return;

    const old = sheet.querySelector('#calMainModeSwitcher');
    if (old) old.remove();

    const tmp = document.createElement('div');
    tmp.innerHTML = this._buildModeSwitcherHtml('schedule');
    const switcher = tmp.firstElementChild;
    if (!switcher) return;

    sheet.insertBefore(switcher, sheet.firstChild);
    this._bindModeSwitcherEvents(switcher);
    if (window.lucide) window.lucide.createIcons({ nodes: [switcher] });
  },

  _bindModeSwitcherEvents(scope) {
    if (!scope) return;
    scope.querySelectorAll('[data-cal-main-mode]').forEach(btn => {
      btn.addEventListener('click', () => {
        const nextMode = btn.getAttribute('data-cal-main-mode') || 'schedule';
        if (!NEXUS.MOD_CALENDAR || NEXUS.MOD_CALENDAR._mainMode === nextMode) return;
        NEXUS.MOD_CALENDAR._mainMode = nextMode;
        NEXUS.MOD_CALENDAR.render();
      });
    });
  },

  /* ==================== 2. Data Lifecycle & Cloud Sync (Google Sheets Personal_Settings) ==================== */

  _defaultData() {
    return {
      version: 1,
      config: {
        vacationQuota: 20,      // สิทธิ์ลาพักผ่อนประจำปีงบประมาณ (เช่น สิทธิ์ปีนี้ 10 + สะสมยกมา 10)
        halfYearWarnLimit: 15,  // เกณฑ์แจ้งเตือนวันลาป่วย+ลากิจในรอบประเมิน 6 เดือน
        autoSyncCalendar: true
      },
      records: [],
      updatedAt: ''
    };
  },

  _getCacheKey() {
    const u = NEXUS.AUTH && NEXUS.AUTH.getActiveUser ? NEXUS.AUTH.getActiveUser() : null;
    return `nexus_leave_duty_v1_${u && u.userId ? u.userId : 'default'}`;
  },

  _normalizeData(raw) {
    const def = this._defaultData();
    if (!raw || typeof raw !== 'object') return def;

    const cfg = raw.config && typeof raw.config === 'object' ? raw.config : {};
    const validKeys = new Set(this.TYPES.map(t => t.key));

    return {
      version: 1,
      config: {
        vacationQuota: Math.max(0, Math.min(60, Number(cfg.vacationQuota != null ? cfg.vacationQuota : 20))),
        halfYearWarnLimit: Math.max(1, Math.min(60, Number(cfg.halfYearWarnLimit != null ? cfg.halfYearWarnLimit : 15))),
        autoSyncCalendar: cfg.autoSyncCalendar !== false
      },
      records: Array.isArray(raw.records)
        ? raw.records
            .filter(r => r && r.startDate)
            .map((r, i) => ({
              id: String(r.id || ('ld_' + Date.now() + '_' + i)),
              type: validKeys.has(r.type) ? r.type : 'personal',
              startDate: String(r.startDate).slice(0, 10),
              endDate: String(r.endDate || r.startDate).slice(0, 10),
              portion: ['full', 'am', 'pm'].includes(r.portion) ? r.portion : 'full',
              daysCount: Math.max(0.5, Number(r.daysCount || 1)),
              excludeWeekends: Boolean(r.excludeWeekends),
              title: String(r.title || '').trim(),
              location: String(r.location || '').trim(),
              orderRef: String(r.orderRef || '').trim(),
              note: String(r.note || '').trim(),
              calEventId: String(r.calEventId || '').trim(),
              calCalendarId: String(r.calCalendarId || '').trim(),
              calStartMs: Number(r.calStartMs || 0),
              createdAt: String(r.createdAt || ''),
              updatedAt: String(r.updatedAt || '')
            }))
        : [],
      updatedAt: String(raw.updatedAt || '')
    };
  },

  _ensureDataLoaded() {
    const u = NEXUS.AUTH && NEXUS.AUTH.getActiveUser ? NEXUS.AUTH.getActiveUser() : null;
    const uid = u ? u.userId : '';

    if (this._data && this._loadedForUserId === uid) return this._data;
    this._loadedForUserId = uid;

    if (!this._selectedYm) this._selectedYm = this._currentYm();

    let raw = null;
    const settings = NEXUS.STATE && NEXUS.STATE.settings ? NEXUS.STATE.settings : {};
    const fromState = settings[this.SETTINGS_KEY];
    if (fromState && typeof fromState === 'object') {
      raw = fromState;
    } else if (typeof fromState === 'string' && fromState.trim()) {
      try { raw = JSON.parse(fromState); } catch (e) {}
    }

    if (!raw) {
      try {
        const cached = localStorage.getItem(this._getCacheKey());
        if (cached) raw = JSON.parse(cached);
      } catch (e) {}
    }

    this._data = this._normalizeData(raw);
    this._sortRecords();
    return this._data;
  },

  _sortRecords() {
    if (!this._data || !Array.isArray(this._data.records)) return;
    this._data.records.sort((a, b) =>
      String(b.startDate || '').localeCompare(String(a.startDate || '')) ||
      String(b.updatedAt || '').localeCompare(String(a.updatedAt || ''))
    );
  },

  async syncFromCloud(silent = false) {
    try {
      if (!silent) NEXUS.UI.showLoading('กำลังซิงก์ข้อมูลวันลา & เวรยามล่าสุด...');
      const res = await NEXUS.API.call('personal_settings_get');
      if (res && res.settings) {
        NEXUS.STATE.settings = Object.assign({}, NEXUS.STATE.settings || {}, res.settings);
      }
      this._data = null;
      this._ensureDataLoaded();
      if (NEXUS.APP && NEXUS.APP.saveLocalCache) NEXUS.APP.saveLocalCache();
      if (NEXUS.STATE.activeTab === 'calendar' && NEXUS.MOD_CALENDAR && NEXUS.MOD_CALENDAR._mainMode === 'leave') {
        this.renderInsideCalendar(document.getElementById('mainContent'));
      }
      if (!silent) NEXUS.UI.toast('ซิงก์ข้อมูลวันลา & เวรยามเรียบร้อยแล้ว', 'success');
    } catch (err) {
      if (!silent) NEXUS.UI.toast(err.message || 'ซิงก์ข้อมูลไม่สำเร็จ', 'error');
    } finally {
      if (!silent) NEXUS.UI.hideLoading();
    }
  },

  async _saveData(silent = false) {
    if (!this._data) return;
    this._sortRecords();
    this._data.updatedAt = new Date().toISOString();

    if (!NEXUS.STATE.settings) NEXUS.STATE.settings = {};
    NEXUS.STATE.settings[this.SETTINGS_KEY] = this._data;

    try {
      localStorage.setItem(this._getCacheKey(), JSON.stringify(this._data));
    } catch (e) {}
    if (NEXUS.APP && NEXUS.APP.saveLocalCache) NEXUS.APP.saveLocalCache();

    this._saving = true;
    try {
      await NEXUS.API.call('personal_settings_save', {
        key: this.SETTINGS_KEY,
        value: this._data
      });
    } catch (err) {
      if (!silent) NEXUS.UI.toast(err.message || 'บันทึกขึ้น Google Sheets ไม่สำเร็จ (เก็บไว้ในเครื่องแล้ว)', 'warning');
    } finally {
      this._saving = false;
    }
  },

  /* ==================== 3. Render หน้าหลักของแท็บ "วันลา & เวรยาม" ==================== */

  renderInsideCalendar(el) {
    if (!el) return;
    this._injectStylesOnce();
    this._ensureDataLoaded();

    const esc = NEXUS.UI.escapeHtml;
    const isImp = Boolean(NEXUS.AUTH && NEXUS.AUTH.isImpersonating());
    const ym = this._selectedYm || this._currentYm();
    const curYm = this._currentYm();

    // ล้างการกรองรายวันหากเปลี่ยนไปเดือนอื่น
    if (this._selectedDayYmd && !this._selectedDayYmd.startsWith(ym)) {
      this._selectedDayYmd = '';
    }

    const mStats = this._computeMonthStats(ym);
    const fyStats = this._computeFiscalStatsForYm(ym);

    const leaveTypes = this.TYPES.filter(t => t.group === 'leave');
    const dutyTypes = this.TYPES.filter(t => t.group === 'duty');

    el.innerHTML = `
      <div class="cal-app-shell">
        <header class="cal-app-header">
          <div class="cal-app-header-left">
            <button type="button" id="btnLdOpenSidebar" class="cal-header-icon-btn" aria-label="เปิดเมนู">
              <i data-lucide="menu"></i>
            </button>
            <div style="min-width:0;">
              <h2 class="cal-app-title">วันลา &amp; เวรยาม</h2>
              <p class="cal-app-subtitle">ติดตามวันหยุด ลาป่วย ลากิจ เข้าเวร และไปราชการ</p>
            </div>
          </div>

          <div class="cal-app-header-right">
            <button type="button" id="btnLdSync" class="cal-header-icon-btn" title="ซิงก์ข้อมูลล่าสุด">
              <i data-lucide="refresh-cw"></i>
            </button>
            <button type="button" id="btnLdSettingsTop" class="cal-header-icon-btn" title="ตั้งค่าโควตาวันลาและเกณฑ์ประเมิน">
              <i data-lucide="sliders-horizontal"></i>
            </button>
          </div>
        </header>

        <div class="cal-app-sheet">
          ${this._buildModeSwitcherHtml('leave')}

          <div class="ld-wrap">
            <!-- 1. แถบเลือกเดือน + ปุ่มสรุปปีงบ / ส่ง LINE / เพิ่มบันทึก -->
            <div class="ld-topbar">
              <div class="ld-month-nav">
                <button type="button" id="btnLdPrevMonth" class="btn-icon-sm" title="เดือนก่อนหน้า"><i data-lucide="chevron-left"></i></button>
                <div class="ld-month-title">${esc(this._formatYmFull(ym))}</div>
                <button type="button" id="btnLdNextMonth" class="btn-icon-sm" title="เดือนถัดไป"><i data-lucide="chevron-right"></i></button>
                ${ym !== curYm ? `
                  <button type="button" id="btnLdThisMonth" class="btn btn-outline btn-sm" style="font-size:0.74rem;padding:4px 9px;">เดือนนี้</button>
                ` : ''}
                <span class="badge badge-navy" style="font-size:0.7rem;">ปีงบ ${fyStats.fiscalYearBe}</span>
              </div>

              <div class="ld-top-actions">
                <button type="button" id="btnLdFiscalTable" class="btn btn-outline btn-sm" title="ดูตารางสรุปครบทั้ง 12 เดือนของปีงบประมาณ">
                  <i data-lucide="table-2"></i> สรุปทั้งปีงบ
                </button>
                <button type="button" id="btnLdCopyLine" class="btn btn-outline btn-sm" title="คัดลอกสรุปประจำเดือนส่ง LINE">
                  <i data-lucide="send"></i> ส่ง LINE
                </button>
                <button type="button" id="btnLdPrintA4" class="btn btn-outline btn-sm" title="พิมพ์รายงานสรุปลงกระดาษ A4">
                  <i data-lucide="printer"></i> พิมพ์ A4
                </button>
                <button type="button" id="btnLdAddTop" class="btn btn-primary btn-sm" ${isImp ? 'disabled' : ''}>
                  <i data-lucide="plus"></i> บันทึกวันลา/เวร
                </button>
              </div>
            </div>

            <!-- 2. การ์ดสรุป 2 กลุ่มหลัก: วันลา/หยุด vs ปฏิบัติราชการพิเศษ -->
            <div class="ld-kpi-grid">
              <!-- การ์ดซ้าย: วันลา/วันหยุด -->
              <section class="ld-kpi-card" style="--ld-accent:#dc2626;">
                <div class="ld-kpi-head">
                  <span class="ld-kpi-label"><i data-lucide="palmtree"></i> วันลา / หยุดเดือนนี้</span>
                  <span class="badge badge-muted">${mStats.leaveRecordCount} ครั้ง</span>
                </div>
                <div class="ld-kpi-big">
                  ${esc(this._fmtDays(mStats.totalLeaveDays))}<small>วันทำการ/หยุด</small>
                </div>
                <div class="ld-breakdown-chips">
                  ${leaveTypes.map(t => {
                    const val = mStats.byType[t.key] || 0;
                    if (val <= 0 && mStats.totalLeaveDays > 0) return '';
                    return `
                      <span class="ld-mini-stat" style="--chip-bg:${t.bg};--chip-color:${t.color};">
                        <span class="ld-mini-dot"></span>
                        ${esc(t.shortLabel)} ${esc(this._fmtDays(val))} ${esc(t.unit)}
                      </span>
                    `;
                  }).join('')}
                </div>
              </section>

              <!-- การ์ดขวา: เข้าเวร / ไปราชการ / ไปประชุม -->
              <section class="ld-kpi-card" style="--ld-accent:#7c3aed;">
                <div class="ld-kpi-head">
                  <span class="ld-kpi-label"><i data-lucide="shield"></i> เข้าเวร &amp; ไปราชการเดือนนี้</span>
                  <span class="badge badge-muted">${mStats.dutyRecordCount} ครั้ง</span>
                </div>
                <div class="ld-kpi-big">
                  ${esc(this._fmtDays(mStats.totalDutyDays))}<small>วัน/ผลัด</small>
                </div>
                <div class="ld-breakdown-chips">
                  ${dutyTypes.map(t => {
                    const val = mStats.byType[t.key] || 0;
                    if (val <= 0 && mStats.totalDutyDays > 0) return '';
                    return `
                      <span class="ld-mini-stat" style="--chip-bg:${t.bg};--chip-color:${t.color};">
                        <span class="ld-mini-dot"></span>
                        ${esc(t.shortLabel)} ${esc(this._fmtDays(val))} ${esc(t.unit)}
                      </span>
                    `;
                  }).join('')}
                </div>
              </section>
            </div>

            <!-- 3. โซนปฏิทินสีภาพรวมรายเดือน + รายการบันทึกประจำเดือน -->
            <div class="ld-main-grid">
              <!-- ซ้าย: ปฏิทินสีประจำเดือน (เห็นทันทีว่าหยุดวันไหนบ้าง) -->
              <section class="ld-card">
                <div class="ld-card-head">
                  <span class="ld-card-title">
                    <i data-lucide="calendar-range" style="color:var(--navy-700);"></i>
                    ปฏิทินภาพรวม ${esc(this._formatYmFull(ym))}
                  </span>
                  <span class="text-xs text-muted">แตะวันที่เพื่อกรองหรือเพิ่มบันทึก</span>
                </div>

                ${this._renderMonthColorGridHtml(ym, mStats.dayMap, esc)}

                <div class="ld-legend">
                  ${this.TYPES.map(t => `
                    <span class="ld-legend-item">
                      <span class="ld-legend-dot" style="background:${t.color};"></span>
                      ${esc(t.shortLabel)}
                    </span>
                  `).join('')}
                </div>
              </section>

              <!-- ขวา: รายการบันทึกของเดือนนี้ (หรือวันที่ที่แตะเลือก) -->
              <section class="ld-card">
                ${this._renderMonthRecordsPanelHtml(ym, mStats, isImp, esc)}
              </section>
            </div>

            <!-- 4. โควตาปีงบประมาณ & เกณฑ์รอบประเมิน 6 เดือน -->
            <section class="ld-card">
              <div class="ld-card-head">
                <span class="ld-card-title">
                  <i data-lucide="award" style="color:#d97706;"></i>
                  โควตาและเกณฑ์ปีงบประมาณ พ.ศ. ${fyStats.fiscalYearBe} (${esc(fyStats.fyRangeLabel)})
                </span>
                <button type="button" id="btnLdEditQuota" class="btn btn-outline btn-sm" style="font-size:0.76rem;" ${isImp ? 'disabled' : ''}>
                  <i data-lucide="settings"></i> ตั้งค่าโควตา
                </button>
              </div>

              <div class="ld-quota-grid">
                <!-- เกจ 1: โควตาวันลาพักผ่อนปีงบประมาณ -->
                <div class="ld-gauge-box">
                  <div style="display:flex;align-items:center;justify-content:space-between;gap:6px;flex-wrap:wrap;">
                    <strong class="text-sm" style="color:#0284c7;">🌴 สิทธิ์ลาพักผ่อนประจำปีงบ ${fyStats.fiscalYearBe}</strong>
                    <span class="badge ${fyStats.vacationRemain <= 2 ? 'badge-danger' : 'badge-navy'}">
                      คงเหลือ ${esc(this._fmtDays(fyStats.vacationRemain))} / ${esc(this._fmtDays(fyStats.vacationQuota))} วัน
                    </span>
                  </div>
                  <div class="ld-gauge-track">
                    <div class="ld-gauge-fill" style="width:${fyStats.vacationPct}%;background:${fyStats.vacationPct >= 90 ? '#dc2626' : '#0284c7'};"></div>
                  </div>
                  <div class="text-xs text-muted">
                    ใช้ไปแล้ว <strong>${esc(this._fmtDays(fyStats.vacationUsed))} วัน</strong> (${fyStats.vacationPct}%) • หยุดชดเชยเวรปีงบนี้ ${esc(this._fmtDays(fyStats.compOffUsed))} วัน
                  </div>
                </div>

                <!-- เกจ 2: เกณฑ์รอบประเมิน 6 เดือน (ลาป่วย + ลากิจ) -->
                <div class="ld-gauge-box">
                  <div style="display:flex;align-items:center;justify-content:space-between;gap:6px;flex-wrap:wrap;">
                    <strong class="text-sm" style="color:${fyStats.evalStatusColor};">⚖️ ${esc(fyStats.halfPeriodLabel)}</strong>
                    <span class="badge ${fyStats.evalBadgeCls}">
                      ป่วย+กิจ ${esc(this._fmtDays(fyStats.halfEvalUsed))} / ${esc(this._fmtDays(fyStats.halfYearWarnLimit))} วัน
                    </span>
                  </div>
                  <div class="ld-gauge-track">
                    <div class="ld-gauge-fill" style="width:${fyStats.halfEvalPct}%;background:${fyStats.evalStatusColor};"></div>
                  </div>
                  <div class="text-xs text-muted">
                    ลาป่วย <strong>${esc(this._fmtDays(fyStats.halfSickUsed))} วัน</strong> + ลากิจ <strong>${esc(this._fmtDays(fyStats.halfPersonalUsed))} วัน</strong> • ${esc(fyStats.evalNote)}
                  </div>
                </div>
              </div>
            </section>
          </div>
        </div>

        ${!isImp ? `
          <button type="button" id="btnLdFabAdd" class="cal-fab-btn" title="บันทึกวันลา / เข้าเวร / ไปราชการใหม่">
            <i data-lucide="plus"></i>
          </button>
        ` : ''}
      </div>
    `;

    this._bindLeaveViewEvents(el, ym);
    if (window.lucide) window.lucide.createIcons({ nodes: [el] });
  },

  _renderMonthColorGridHtml(ym, dayMap, esc) {
    const [yStr, mStr] = ym.split('-');
    const year = Number(yStr);
    const monthIdx = Number(mStr) - 1;
    const firstDow = new Date(year, monthIdx, 1).getDay();
    const daysInMonth = new Date(year, monthIdx + 1, 0).getDate();
    const todayYmd = this._todayYmd();

    const cells = [];
    for (let i = 0; i < firstDow; i++) cells.push(null);
    for (let d = 1; d <= daysInMonth; d++) {
      cells.push(`${year}-${String(monthIdx + 1).padStart(2, '0')}-${String(d).padStart(2, '0')}`);
    }
    while (cells.length % 7 !== 0) cells.push(null);

    return `
      <div class="ld-cal-weekdays">
        ${this.TH_DAYS_SHORT.map((dn, idx) => `<div class="ld-cal-wd ${idx === 0 || idx === 6 ? 'is-wknd' : ''}">${dn}</div>`).join('')}
      </div>
      <div class="ld-cal-grid">
        ${cells.map(ymd => {
          if (!ymd) return `<div class="ld-cal-cell is-empty"></div>`;
          const dObj = this._parseYmd(ymd);
          const dow = dObj.getDay();
          const isWknd = dow === 0 || dow === 6;
          const holName = this._getHolidayName(ymd);
          const isToday = ymd === todayYmd;
          const isSel = ymd === this._selectedDayYmd;
          const recs = dayMap[ymd] || [];
          const primaryMeta = recs.length > 0 ? this._getTypeMeta(recs[0].type) : null;

          const tooltipParts = [this._formatShortYmdTH(ymd)];
          if (holName) tooltipParts.push(`วันหยุด: ${holName}`);
          recs.forEach(r => {
            const tm = this._getTypeMeta(r.type);
            tooltipParts.push(`${tm.label}${r.title ? ': ' + r.title : ''}`);
          });

          return `
            <button
              type="button"
              class="ld-cal-cell ${isWknd ? 'is-wknd' : ''} ${holName ? 'is-holiday' : ''} ${isToday ? 'is-today' : ''} ${isSel ? 'is-selected' : ''} ${primaryMeta ? 'has-mark' : ''}"
              data-ld-day="${esc(ymd)}"
              title="${esc(tooltipParts.join(' • '))}"
              style="${primaryMeta ? `--mark-color:${primaryMeta.color};--mark-bg:${primaryMeta.bg};` : ''}"
            >
              ${holName ? `<span class="ld-hol-dot" title="${esc(holName)}"></span>` : ''}
              <span class="ld-day-num">${dObj.getDate()}</span>
              ${recs.length > 0 ? `
                <span class="ld-day-tag">${esc(primaryMeta.shortLabel)}${recs.length > 1 ? `+${recs.length - 1}` : ''}</span>
                <div class="ld-day-dots">
                  ${recs.slice(0, 3).map(r => `<span style="background:${this._getTypeMeta(r.type).color};"></span>`).join('')}
                </div>
              ` : `<span style="height:6px;"></span>`}
            </button>
          `;
        }).join('')}
      </div>
    `;
  },

  _renderMonthRecordsPanelHtml(ym, mStats, isImp, esc) {
    let list = mStats.monthRecords || [];
    const activeDay = this._selectedDayYmd;

    if (activeDay) {
      list = mStats.dayMap[activeDay] || [];
    } else if (this._listFilter === 'leave') {
      list = list.filter(r => this._getTypeMeta(r.type).group === 'leave');
    } else if (this._listFilter === 'duty') {
      list = list.filter(r => this._getTypeMeta(r.type).group === 'duty');
    } else if (this._listFilter !== 'all') {
      list = list.filter(r => r.type === this._listFilter);
    }

    const totalAll = (mStats.monthRecords || []).length;
    const totalLeaveRecs = (mStats.monthRecords || []).filter(r => this._getTypeMeta(r.type).group === 'leave').length;
    const totalDutyRecs = totalAll - totalLeaveRecs;

    return `
      <div class="ld-card-head">
        <span class="ld-card-title">
          <i data-lucide="list-checks" style="color:var(--navy-700);"></i>
          ${activeDay ? `รายการวันที่ ${esc(this._formatShortYmdTH(activeDay))}` : `รายการประจำเดือน (${totalAll})`}
        </span>

        <div style="display:inline-flex;align-items:center;gap:6px;">
          ${activeDay ? `
            <button type="button" id="btnLdClearDaySel" class="btn btn-outline btn-sm" style="font-size:0.74rem;padding:3px 9px;">ดูทั้งเดือน</button>
            ${!isImp ? `
              <button type="button" id="btnLdAddOnSelectedDay" class="btn btn-primary btn-sm" style="font-size:0.74rem;padding:3px 9px;">
                <i data-lucide="plus"></i> บันทึกวันนี้
              </button>
            ` : ''}
          ` : ''}
        </div>
      </div>

      ${!activeDay ? `
        <div class="ld-filter-pills" id="ldFilterPills">
          <button type="button" class="filter-pill ${this._listFilter === 'all' ? 'active' : ''}" data-ld-filter="all">ทั้งหมด (${totalAll})</button>
          <button type="button" class="filter-pill ${this._listFilter === 'leave' ? 'active' : ''}" data-ld-filter="leave">วันลา/หยุด (${totalLeaveRecs})</button>
          <button type="button" class="filter-pill ${this._listFilter === 'duty' ? 'active' : ''}" data-ld-filter="duty">เวร/ราชการ (${totalDutyRecs})</button>
        </div>
      ` : ''}

      ${list.length === 0 ? `
        <div class="empty-state" style="padding:22px 12px;">
          <i data-lucide="calendar-check" style="color:var(--text-muted);width:30px;height:30px;"></i>
          <div style="font-weight:700;font-size:0.9rem;margin-top:6px;">
            ${activeDay ? 'วันที่เลือกยังไม่มีรายการวันลาหรือเวรยาม' : 'เดือนนี้ยังไม่มีรายการบันทึก'}
          </div>
          <p class="text-xs text-muted" style="margin:4px 0 12px;">
            ${activeDay ? 'กดปุ่มด้านล่างเพื่อบันทึกวันลา เข้าเวร หรือไปราชการในวันนี้ได้เลย' : 'กด "+ บันทึกวันลา/เวร" หรือแตะที่วันที่บนปฏิทินเพื่อบันทึก'}
          </p>
          ${!isImp ? `
            <button type="button" id="btnLdEmptyAdd" class="btn btn-primary btn-sm">
              <i data-lucide="plus"></i> บันทึกรายการ${activeDay ? 'วันนี้' : 'แรก'}
            </button>
          ` : ''}
        </div>
      ` : `
        <div class="ld-record-list">
          ${list.map(r => {
            const tm = this._getTypeMeta(r.type);
            const dateRangeStr = r.startDate === r.endDate
              ? this._formatFullShortDate(r.startDate)
              : `${this._formatShortYmdTH(r.startDate)} – ${this._formatShortYmdTH(r.endDate)}`;
            const portionTxt = r.startDate === r.endDate && r.portion !== 'full'
              ? (r.portion === 'am' ? ' • ครึ่งเช้า' : ' • ครึ่งบ่าย')
              : '';
            const monthPortionDays = this._calcRecordDaysInMonth(r, ym);
            const daysBadge = r.startDate.slice(0, 7) !== r.endDate.slice(0, 7)
              ? `${this._fmtDays(monthPortionDays)} ${tm.unit} ในเดือนนี้ (รวม ${this._fmtDays(r.daysCount)})`
              : `${this._fmtDays(r.daysCount)} ${tm.unit}${portionTxt}`;

            return `
              <article class="ld-record-row" style="--rec-color:${tm.color};">
                <span class="ld-rec-ico" style="background:${tm.bg};color:${tm.color};">
                  <i data-lucide="${tm.icon}"></i>
                </span>

                <div class="ld-rec-body">
                  <div class="ld-rec-head">
                    <span class="ld-rec-date">${esc(dateRangeStr)}</span>
                    <span class="badge" style="background:${tm.bg};color:${tm.color};font-size:0.7rem;">${esc(tm.label)}</span>
                    <span class="badge badge-navy" style="font-size:0.7rem;">${esc(daysBadge)}</span>
                  </div>

                  ${r.title ? `<div class="ld-rec-title">${esc(r.title)}</div>` : ''}

                  <div class="ld-rec-meta">
                    ${r.location ? `<span>📍 ${esc(r.location)}</span>` : ''}
                    ${r.orderRef ? `<span>📄 ${esc(r.orderRef)}</span>` : ''}
                    ${r.calEventId ? `<span style="color:#15803d;font-weight:700;">📅 ซิงก์ปฏิทินแล้ว</span>` : ''}
                  </div>
                </div>

                ${!isImp ? `
                  <div class="ld-rec-actions">
                    <button type="button" class="btn-icon-sm" data-ld-edit="${esc(r.id)}" title="แก้ไข"><i data-lucide="pencil"></i></button>
                    <button type="button" class="btn-icon-sm" data-ld-del="${esc(r.id)}" title="ลบ" style="color:var(--danger);"><i data-lucide="trash-2"></i></button>
                  </div>
                ` : ''}
              </article>
            `;
          }).join('')}
        </div>
      `}
    `;
  },

  /* ==================== 4. Event Binding หน้าหลัก ==================== */

  _bindLeaveViewEvents(el, ym) {
    this._bindModeSwitcherEvents(el.querySelector('#calMainModeSwitcher'));

    const bind = (sel, fn) => {
      const node = el.querySelector(sel);
      if (node) node.addEventListener('click', fn);
    };

    bind('#btnLdOpenSidebar', () => {
      if (NEXUS.APP && typeof NEXUS.APP._toggleMobileSidebar === 'function') {
        NEXUS.APP._toggleMobileSidebar();
      }
    });

    bind('#btnLdSync', () => this.syncFromCloud(false));
    bind('#btnLdSettingsTop', () => this.openQuotaSettingsModal());
    bind('#btnLdEditQuota', () => this.openQuotaSettingsModal());
    bind('#btnLdFiscalTable', () => this.openFiscalYearModal(ym));
    bind('#btnLdCopyLine', () => this._copyMonthSummaryForLine(ym));
    bind('#btnLdPrintA4', () => this._printMonthlyReportA4(ym));

    bind('#btnLdPrevMonth', () => {
      this._selectedYm = this._offsetYm(ym, -1);
      this._selectedDayYmd = '';
      this.renderInsideCalendar(el);
    });
    bind('#btnLdNextMonth', () => {
      this._selectedYm = this._offsetYm(ym, 1);
      this._selectedDayYmd = '';
      this.renderInsideCalendar(el);
    });
    bind('#btnLdThisMonth', () => {
      this._selectedYm = this._currentYm();
      this._selectedDayYmd = '';
      this.renderInsideCalendar(el);
    });

    const defaultAddDate = this._selectedDayYmd || (ym === this._currentYm() ? this._todayYmd() : `${ym}-01`);
    bind('#btnLdAddTop', () => this.openRecordModal(null, { startDate: defaultAddDate }));
    bind('#btnLdFabAdd', () => this.openRecordModal(null, { startDate: defaultAddDate }));
    bind('#btnLdAddOnSelectedDay', () => this.openRecordModal(null, { startDate: this._selectedDayYmd || defaultAddDate }));
    bind('#btnLdEmptyAdd', () => this.openRecordModal(null, { startDate: defaultAddDate }));

    bind('#btnLdClearDaySel', () => {
      this._selectedDayYmd = '';
      this.renderInsideCalendar(el);
    });

    // แตะวันที่บนปฏิทินสี (แตะครั้งแรก = กรองดูวันนั้น / แตะซ้ำวันเดิม = เปิดฟอร์มเพิ่มบันทึกในวันนั้นทันที)
    el.querySelectorAll('[data-ld-day]').forEach(btn => {
      btn.addEventListener('click', () => {
        const clickedYmd = btn.getAttribute('data-ld-day') || '';
        if (!clickedYmd) return;
        const isImp = Boolean(NEXUS.AUTH && NEXUS.AUTH.isImpersonating());
        if (this._selectedDayYmd === clickedYmd && !isImp) {
          this.openRecordModal(null, { startDate: clickedYmd });
          return;
        }
        this._selectedDayYmd = clickedYmd;
        this.renderInsideCalendar(el);
      });
    });

    el.querySelectorAll('#ldFilterPills [data-ld-filter]').forEach(pill => {
      pill.addEventListener('click', () => {
        this._listFilter = pill.getAttribute('data-ld-filter') || 'all';
        this.renderInsideCalendar(el);
      });
    });

    el.querySelectorAll('[data-ld-edit]').forEach(btn => {
      btn.addEventListener('click', () => {
        const rec = this._findRecord(btn.getAttribute('data-ld-edit'));
        if (rec) this.openRecordModal(rec);
      });
    });

    el.querySelectorAll('[data-ld-del]').forEach(btn => {
      btn.addEventListener('click', () => {
        const rec = this._findRecord(btn.getAttribute('data-ld-del'));
        if (rec) this._confirmDeleteRecord(rec);
      });
    });
  },

  /* ==================== 5. Modal เพิ่ม / แก้ไข รายการวันลา • เข้าเวร • ไปราชการ ==================== */

  openRecordModal(editRec = null, defaults = {}) {
    if (NEXUS.AUTH && NEXUS.AUTH.isImpersonating()) {
      return NEXUS.UI.toast('กรุณาออกจากโหมดจำลองมุมมองก่อนบันทึกรายการ', 'error');
    }

    this._ensureDataLoaded();
    const isEdit = Boolean(editRec);
    const esc = NEXUS.UI.escapeHtml;

    const initType = isEdit ? editRec.type : (defaults.type || 'personal');
    const initMeta = this._getTypeMeta(initType);
    const initStart = isEdit ? editRec.startDate : (defaults.startDate || this._todayYmd());
    const initEnd = isEdit ? editRec.endDate : (defaults.endDate || initStart);
    const initPortion = isEdit ? (editRec.portion || 'full') : 'full';
    const initExcludeWknd = isEdit ? Boolean(editRec.excludeWeekends) : initMeta.defaultExcludeWeekends;
    const initCalc = this._calculateDaysForRange(initStart, initEnd, initPortion, initExcludeWknd);
    const initDays = isEdit ? Number(editRec.daysCount || initCalc.days) : initCalc.days;
    const initSyncCal = isEdit ? Boolean(editRec.calEventId) : Boolean(this._data.config.autoSyncCalendar);

    const leaveTypes = this.TYPES.filter(t => t.group === 'leave');
    const dutyTypes = this.TYPES.filter(t => t.group === 'duty');

    const bodyHtml = `
      <form id="ldRecordForm" class="auth-form">
        <!-- 1. เลือกประเภท (แยก 2 กลุ่มชัดเจน) -->
        <div>
          <div class="ld-type-group-lbl">กลุ่มที่ 1: วันลา / วันหยุด</div>
          <div class="ld-type-chips" id="ldTypeGroup1">
            ${leaveTypes.map(t => `
              <button type="button" class="ld-type-chip ${initType === t.key ? 'active' : ''}" data-ld-type="${t.key}" style="--tc-color:${t.color};">
                <i data-lucide="${t.icon}"></i>
                <span>${esc(t.label)}</span>
              </button>
            `).join('')}
          </div>

          <div class="ld-type-group-lbl" style="margin-top:9px;">กลุ่มที่ 2: เข้าเวร / ปฏิบัติราชการพิเศษ</div>
          <div class="ld-type-chips" id="ldTypeGroup2">
            ${dutyTypes.map(t => `
              <button type="button" class="ld-type-chip ${initType === t.key ? 'active' : ''}" data-ld-type="${t.key}" style="--tc-color:${t.color};">
                <i data-lucide="${t.icon}"></i>
                <span>${esc(t.label)}</span>
              </button>
            `).join('')}
          </div>
          <input type="hidden" id="ldTypeVal" value="${esc(initType)}" />
        </div>

        <!-- 2. ช่วงวันที่ -->
        <div class="form-row">
          <div class="form-group">
            <label for="ldStartDate">ตั้งแต่วันที่ <span style="color:var(--danger);">*</span></label>
            <input type="date" id="ldStartDate" value="${esc(initStart)}" required />
          </div>
          <div class="form-group">
            <label for="ldEndDate">ถึงวันที่ <span style="color:var(--danger);">*</span></label>
            <input type="date" id="ldEndDate" value="${esc(initEnd)}" required />
          </div>
        </div>

        <!-- 3. เต็มวัน / ครึ่งเช้า / ครึ่งบ่าย (แสดงเมื่อเลือก 1 วัน) -->
        <div id="ldPortionWrap" class="${initStart === initEnd ? '' : 'hidden'}">
          <label style="display:block;font-size:0.8rem;font-weight:700;margin-bottom:5px;">ช่วงเวลา</label>
          <div class="ld-portion-row" id="ldPortionRow">
            <button type="button" class="ld-portion-btn ${initPortion === 'full' ? 'active' : ''}" data-ld-portion="full">เต็มวัน (1.0)</button>
            <button type="button" class="ld-portion-btn ${initPortion === 'am' ? 'active' : ''}" data-ld-portion="am">ครึ่งเช้า (0.5)</button>
            <button type="button" class="ld-portion-btn ${initPortion === 'pm' ? 'active' : ''}" data-ld-portion="pm">ครึ่งบ่าย (0.5)</button>
          </div>
          <input type="hidden" id="ldPortionVal" value="${esc(initPortion)}" />
        </div>

        <!-- 4. ตัวคำนวณวันทำการอัตโนมัติ + ปรับตัวเลขเองได้ -->
        <div class="ld-calc-banner">
          <div style="flex:1;min-width:190px;">
            <div id="ldCalcExplain" style="font-weight:700;"></div>
            <label style="display:inline-flex;align-items:center;gap:6px;margin-top:4px;font-size:0.75rem;cursor:pointer;">
              <input type="checkbox" id="ldExcludeWkndChk" ${initExcludeWknd ? 'checked' : ''} />
              <span>หักวันเสาร์–อาทิตย์ และวันหยุดราชการไทยอัตโนมัติ</span>
            </label>
          </div>
          <div style="display:inline-flex;align-items:center;gap:6px;">
            <label for="ldDaysCount" class="text-xs" style="font-weight:700;margin:0;">นับรวม:</label>
            <input type="number" id="ldDaysCount" step="0.5" min="0.5" max="90" value="${initDays}" style="width:74px;text-align:center;font-weight:700;" />
            <span id="ldDaysUnitLbl" class="text-xs" style="font-weight:700;">${esc(initMeta.unit)}</span>
          </div>
        </div>

        <!-- 5. รายละเอียด / เหตุผล / สถานที่ / เลขคำสั่ง -->
        <div class="form-group">
          <label for="ldTitle">เหตุผล / รายละเอียดสั้น</label>
          <input type="text" id="ldTitle" value="${isEdit ? esc(editRec.title) : ''}" placeholder="เช่น มีไข้พักรักษาตัว / ธุระส่วนตัว / เวรอำนวยการ / ตรวจเยี่ยมโครงการ ชมส." />
        </div>

        <div class="form-row">
          <div class="form-group">
            <label for="ldLocation">สถานที่ / หน่วยงาน (เว้นว่างได้)</label>
            <input type="text" id="ldLocation" value="${isEdit ? esc(editRec.location) : ''}" placeholder="เช่น สยศ.ตร. / จ.ชลบุรี / ห้องประชุมชั้น 3" />
          </div>
          <div class="form-group">
            <label for="ldOrderRef">เลขที่คำสั่ง / ผลัดเวร (เว้นว่างได้)</label>
            <input type="text" id="ldOrderRef" value="${isEdit ? esc(editRec.orderRef) : ''}" placeholder="เช่น คำสั่งที่ 412/2569 / ผลัด 08:30–08:30" />
          </div>
        </div>

        <!-- 6. ซิงก์ลง Google Calendar 2 ทาง -->
        <label class="check-chip" style="padding:8px 12px;">
          <input type="checkbox" id="ldSyncCalChk" ${initSyncCal ? 'checked' : ''} />
          <span><strong>บันทึกลง Google Calendar ด้วย</strong> (สร้างนัดหมายสีตรงประเภทให้แจ้งเตือนบนมือถืออัตโนมัติ)</span>
        </label>
      </form>
    `;

    const footerHtml = `
      <button type="button" class="btn btn-outline" onclick="NEXUS.UI.closeModal()">ยกเลิก</button>
      <button type="button" id="btnLdSaveRec" class="btn btn-primary">
        <i data-lucide="save"></i> ${isEdit ? 'บันทึกการแก้ไข' : 'บันทึกรายการ'}
      </button>
    `;

    NEXUS.UI.openModal(
      isEdit ? 'แก้ไขบันทึกวันลา / เวรยาม' : 'บันทึกวันลา • เข้าเวร • ไปราชการ',
      bodyHtml,
      footerHtml,
      { large: true }
    );

    const typeValEl = document.getElementById('ldTypeVal');
    const startEl = document.getElementById('ldStartDate');
    const endEl = document.getElementById('ldEndDate');
    const portionWrap = document.getElementById('ldPortionWrap');
    const portionValEl = document.getElementById('ldPortionVal');
    const exclChk = document.getElementById('ldExcludeWkndChk');
    const daysInp = document.getElementById('ldDaysCount');
    const unitLbl = document.getElementById('ldDaysUnitLbl');
    const explainEl = document.getElementById('ldCalcExplain');

    const recalc = (overwriteDays = true) => {
      const s = (startEl && startEl.value) || this._todayYmd();
      let e = (endEl && endEl.value) || s;
      if (e < s && endEl) {
        e = s;
        endEl.value = s;
      }

      const singleDay = s === e;
      if (portionWrap) portionWrap.classList.toggle('hidden', !singleDay);
      if (!singleDay && portionValEl) {
        portionValEl.value = 'full';
        document.querySelectorAll('#ldPortionRow [data-ld-portion]').forEach(b => {
          b.classList.toggle('active', b.getAttribute('data-ld-portion') === 'full');
        });
      }

      const portion = singleDay ? ((portionValEl && portionValEl.value) || 'full') : 'full';
      const excl = Boolean(exclChk && exclChk.checked);
      const calc = this._calculateDaysForRange(s, e, portion, excl);
      const meta = this._getTypeMeta((typeValEl && typeValEl.value) || 'personal');

      if (unitLbl) unitLbl.textContent = meta.unit;
      if (overwriteDays && daysInp) daysInp.value = String(calc.days);
      if (explainEl) {
        const skipNote = calc.skippedCount > 0 ? ` (ข้ามวันหยุด/เสาร์-อาทิตย์ ${calc.skippedCount} วัน)` : '';
        explainEl.textContent = `📊 คำนวณอัตโนมัติ: ${this._fmtDays(calc.days)} ${meta.unit}${skipNote}`;
      }
    };

    document.querySelectorAll('#globalModalBody [data-ld-type]').forEach(btn => {
      btn.addEventListener('click', () => {
        const nextKey = btn.getAttribute('data-ld-type') || 'personal';
        const nextMeta = this._getTypeMeta(nextKey);
        if (typeValEl) typeValEl.value = nextKey;
        document.querySelectorAll('#globalModalBody [data-ld-type]').forEach(b => {
          b.classList.toggle('active', b.getAttribute('data-ld-type') === nextKey);
        });
        if (exclChk) exclChk.checked = nextMeta.defaultExcludeWeekends;
        recalc(true);
      });
    });

    document.querySelectorAll('#ldPortionRow [data-ld-portion]').forEach(btn => {
      btn.addEventListener('click', () => {
        const p = btn.getAttribute('data-ld-portion') || 'full';
        if (portionValEl) portionValEl.value = p;
        document.querySelectorAll('#ldPortionRow [data-ld-portion]').forEach(b => {
          b.classList.toggle('active', b.getAttribute('data-ld-portion') === p);
        });
        recalc(true);
      });
    });

    if (startEl) startEl.addEventListener('change', () => recalc(true));
    if (endEl) endEl.addEventListener('change', () => recalc(true));
    if (exclChk) exclChk.addEventListener('change', () => recalc(true));

    recalc(!isEdit);

    const submitForm = async () => {
      const typeKey = (typeValEl && typeValEl.value) || 'personal';
      const meta = this._getTypeMeta(typeKey);
      const startDate = (startEl && startEl.value) || this._todayYmd();
      const endDate = Math.max(0, (endEl && endEl.value || startDate) >= startDate ? 1 : 0)
        ? ((endEl && endEl.value) || startDate)
        : startDate;
      const portion = startDate === endDate ? ((portionValEl && portionValEl.value) || 'full') : 'full';
      const excludeWeekends = Boolean(exclChk && exclChk.checked);
      const daysCount = Math.max(0.5, Number((daysInp && daysInp.value) || 1));
      const title = String((document.getElementById('ldTitle') || {}).value || '').trim();
      const location = String((document.getElementById('ldLocation') || {}).value || '').trim();
      const orderRef = String((document.getElementById('ldOrderRef') || {}).value || '').trim();
      const wantSyncCal = Boolean((document.getElementById('ldSyncCalChk') || {}).checked);

      let calEventId = isEdit ? (editRec.calEventId || '') : '';
      let calCalendarId = isEdit ? (editRec.calCalendarId || '') : '';
      let calStartMs = isEdit ? Number(editRec.calStartMs || 0) : 0;

      const btnSave = document.getElementById('btnLdSaveRec');
      if (btnSave) btnSave.disabled = true;

      try {
        NEXUS.UI.showLoading(wantSyncCal ? 'กำลังบันทึกและซิงก์ลง Google Calendar...' : 'กำลังบันทึกข้อมูลวันลา & เวรยาม...');

        if (wantSyncCal) {
          const calTitle = `[${meta.label}] ${title || (location || meta.label)}`;
          const isHalf = startDate === endDate && portion !== 'full';
          const calPayload = {
            eventId: calEventId,
            originalCalendarId: calCalendarId,
            originalStartMs: calStartMs,
            calendarId: calCalendarId || (NEXUS.MOD_CALENDAR && NEXUS.MOD_CALENDAR._defaultCalendarId) || '',
            title: calTitle,
            date: startDate,
            endDate: endDate,
            allDay: !isHalf,
            startTime: portion === 'pm' ? '13:00' : '08:30',
            endTime: portion === 'am' ? '12:00' : '16:30',
            category: meta.calCat,
            colorKey: meta.calColor,
            icon: meta.group === 'leave' ? 'heart' : 'shield',
            location,
            description: [
              `ประเภท: ${meta.label} (${this._fmtDays(daysCount)} ${meta.unit})`,
              orderRef ? `อ้างอิง/คำสั่ง: ${orderRef}` : '',
              'บันทึกอัตโนมัติจาก NEXUS Leave & Duty Tracker'
            ].filter(Boolean).join('\n'),
            reminderMinutes: 15
          };

          try {
            const calRes = await NEXUS.API.call('cal_event_save', calPayload);
            if (calRes && calRes.event) {
              calEventId = calRes.event.id || calEventId;
              calCalendarId = calRes.event.calendarId || calCalendarId;
              calStartMs = Number(calRes.event.startMs || calStartMs);
            }
            if (NEXUS.MOD_CALENDAR) {
              NEXUS.MOD_CALENDAR._dayEventsCache = {};
              NEXUS.MOD_CALENDAR._loadedRangeKey = '';
              if (typeof NEXUS.MOD_CALENDAR.refreshTodaySummarySilently === 'function') {
                NEXUS.MOD_CALENDAR.refreshTodaySummarySilently();
              }
            }
          } catch (calErr) {
            NEXUS.UI.toast(`บันทึกวันลาได้ แต่ซิงก์ลง Google Calendar ไม่สำเร็จ: ${calErr.message || calErr}`, 'warning');
          }
        }

        const nowIso = new Date().toISOString();
        const recObj = {
          id: isEdit ? editRec.id : ('ld_' + Date.now() + '_' + Math.floor(Math.random() * 1000)),
          type: typeKey,
          startDate,
          endDate,
          portion,
          daysCount,
          excludeWeekends,
          title,
          location,
          orderRef,
          note: '',
          calEventId,
          calCalendarId,
          calStartMs,
          createdAt: isEdit ? (editRec.createdAt || nowIso) : nowIso,
          updatedAt: nowIso
        };

        if (isEdit) {
          const idx = this._data.records.findIndex(x => x.id === editRec.id);
          if (idx >= 0) this._data.records[idx] = recObj;
        } else {
          this._data.records.unshift(recObj);
        }

        // ย้ายเดือนที่แสดงไปยังเดือนของรายการที่เพิ่งบันทึก
        this._selectedYm = startDate.slice(0, 7);
        this._selectedDayYmd = '';

        await this._saveData();
        NEXUS.UI.closeModal();
        this.renderInsideCalendar(document.getElementById('mainContent'));
        NEXUS.UI.toast(
          isEdit ? `อัปเดต "${meta.label}" เรียบร้อยแล้ว` : `บันทึก "${meta.label}" (${this._fmtDays(daysCount)} ${meta.unit}) เรียบร้อยแล้ว`,
          'success'
        );
      } finally {
        if (btnSave) btnSave.disabled = false;
        NEXUS.UI.hideLoading();
      }
    };

    const form = document.getElementById('ldRecordForm');
    if (form) form.addEventListener('submit', (e) => { e.preventDefault(); submitForm(); });
    const btnSave = document.getElementById('btnLdSaveRec');
    if (btnSave) btnSave.addEventListener('click', submitForm);
  },

  _confirmDeleteRecord(rec) {
    const esc = NEXUS.UI.escapeHtml;
    const tm = this._getTypeMeta(rec.type);
    const hasCal = Boolean(rec.calEventId);

    const bodyHtml = `
      <p>ต้องการลบรายการ <strong>${esc(tm.label)}</strong> วันที่ <strong>${esc(this._formatShortYmdTH(rec.startDate))}</strong>${rec.title ? ` (${esc(rec.title)})` : ''} ใช่หรือไม่?</p>
      ${hasCal ? `
        <label class="check-chip" style="margin-top:10px;padding:7px 11px;">
          <input type="checkbox" id="ldDelAlsoCal" checked />
          <span>ลบนัดหมายที่ซิงก์ไว้บน Google Calendar ออกด้วย</span>
        </label>
      ` : ''}
    `;

    const footerHtml = `
      <button type="button" class="btn btn-outline" onclick="NEXUS.UI.closeModal()">ยกเลิก</button>
      <button type="button" id="btnLdConfirmDel" class="btn btn-maroon">
        <i data-lucide="trash-2"></i> ยืนยันการลบ
      </button>
    `;

    NEXUS.UI.openModal('ยืนยันการลบรายการ', bodyHtml, footerHtml);

    const btn = document.getElementById('btnLdConfirmDel');
    if (btn) {
      btn.addEventListener('click', async () => {
        const alsoCal = Boolean((document.getElementById('ldDelAlsoCal') || {}).checked);
        try {
          NEXUS.UI.showLoading('กำลังลบรายการ...');
          if (hasCal && alsoCal) {
            try {
              await NEXUS.API.call('cal_event_delete', {
                eventId: rec.calEventId,
                calendarId: rec.calCalendarId,
                startMs: rec.calStartMs
              });
              if (NEXUS.MOD_CALENDAR) {
                NEXUS.MOD_CALENDAR._dayEventsCache = {};
                NEXUS.MOD_CALENDAR._loadedRangeKey = '';
                if (typeof NEXUS.MOD_CALENDAR.refreshTodaySummarySilently === 'function') {
                  NEXUS.MOD_CALENDAR.refreshTodaySummarySilently();
                }
              }
            } catch (e) {}
          }
          this._data.records = this._data.records.filter(x => x.id !== rec.id);
          await this._saveData();
          NEXUS.UI.closeModal();
          this.renderInsideCalendar(document.getElementById('mainContent'));
          NEXUS.UI.toast('ลบรายการเรียบร้อยแล้ว', 'info');
        } finally {
          NEXUS.UI.hideLoading();
        }
      });
    }
  },

  /* ==================== 6. Modal ตั้งค่าโควตา & Modal ตารางสรุปทั้งปีงบประมาณ ==================== */

  openQuotaSettingsModal() {
    this._ensureDataLoaded();
    const cfg = this._data.config;

    const bodyHtml = `
      <form id="ldQuotaForm" class="auth-form">
        <div class="form-group">
          <label for="ldCfgVacQuota">สิทธิ์วันลาพักผ่อนประจำปีงบประมาณ (รวมวันสะสมยกมา)</label>
          <input type="number" id="ldCfgVacQuota" min="0" max="60" step="0.5" value="${Number(cfg.vacationQuota || 20)}" required />
          <span class="form-hint">เช่น ข้าราชการอายุงาน < 10 ปี สะสมได้สูงสุด 20 วัน / 10 ปีขึ้นไปสะสมได้สูงสุด 30 วัน</span>
        </div>

        <div class="form-group">
          <label for="ldCfgHalfLimit">เพดานแจ้งเตือนวันลาป่วย + ลากิจ ต่อรอบประเมิน 6 เดือน (วัน)</label>
          <input type="number" id="ldCfgHalfLimit" min="1" max="60" step="1" value="${Number(cfg.halfYearWarnLimit || 15)}" required />
          <span class="form-hint">แบ่งรอบอัตโนมัติ: รอบ 1 (1 ต.ค.–31 มี.ค.) และ รอบ 2 (1 เม.ย.–30 ก.ย.)</span>
        </div>

        <label class="check-chip" style="padding:8px 12px;">
          <input type="checkbox" id="ldCfgAutoSync" ${cfg.autoSyncCalendar ? 'checked' : ''} />
          <span>ติ๊ก "บันทึกลง Google Calendar ด้วย" เป็นค่าเริ่มต้นทุกครั้งที่เพิ่มรายการ</span>
        </label>
      </form>
    `;

    const footerHtml = `
      <button type="button" class="btn btn-outline" onclick="NEXUS.UI.closeModal()">ยกเลิก</button>
      <button type="button" id="btnLdSaveQuota" class="btn btn-primary">
        <i data-lucide="save"></i> บันทึกการตั้งค่า
      </button>
    `;

    NEXUS.UI.openModal('ตั้งค่าโควตาวันลาและเกณฑ์ประเมิน', bodyHtml, footerHtml);

    const save = async () => {
      this._data.config = {
        vacationQuota: Math.max(0, Math.min(60, Number((document.getElementById('ldCfgVacQuota') || {}).value || 20))),
        halfYearWarnLimit: Math.max(1, Math.min(60, Number((document.getElementById('ldCfgHalfLimit') || {}).value || 15))),
        autoSyncCalendar: Boolean((document.getElementById('ldCfgAutoSync') || {}).checked)
      };
      NEXUS.UI.showLoading('กำลังบันทึกการตั้งค่าโควตา...');
      try {
        await this._saveData();
        NEXUS.UI.closeModal();
        this.renderInsideCalendar(document.getElementById('mainContent'));
        NEXUS.UI.toast('บันทึกการตั้งค่าโควตาวันลาเรียบร้อยแล้ว', 'success');
      } finally {
        NEXUS.UI.hideLoading();
      }
    };

    const form = document.getElementById('ldQuotaForm');
    if (form) form.addEventListener('submit', (e) => { e.preventDefault(); save(); });
    const btn = document.getElementById('btnLdSaveQuota');
    if (btn) btn.addEventListener('click', save);
  },

  openFiscalYearModal(ym) {
    this._ensureDataLoaded();
    const esc = NEXUS.UI.escapeHtml;
    const fy = this._computeFiscalStatsForYm(ym);
    const startCe = fy.fiscalYearBe - 543 - 1; // ต.ค. ของปีก่อนหน้า

    const months = [];
    for (let i = 0; i < 12; i++) {
      const d = new Date(startCe, 9 + i, 1); // 9 = ต.ค.
      const mYm = `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}`;
      const st = this._computeMonthStats(mYm);
      months.push({ ym: mYm, label: this._formatYmShort(mYm), st });
    }

    const totals = { sick: 0, personal: 0, vacation: 0, comp_off: 0, duty: 0, official_trip: 0, meeting: 0, leaveAll: 0 };
    months.forEach(m => {
      Object.keys(totals).forEach(k => {
        if (k === 'leaveAll') totals.leaveAll += m.st.totalLeaveDays;
        else totals[k] += (m.st.byType[k] || 0);
      });
    });

    const cellVal = n => n > 0 ? `<strong>${esc(this._fmtDays(n))}</strong>` : `<span class="text-muted">-</span>`;

    const bodyHtml = `
      <div style="overflow-x:auto;">
        <table class="ld-fy-table">
          <thead>
            <tr>
              <th>เดือน</th>
              <th style="color:#dc2626;">ป่วย</th>
              <th style="color:#ea580c;">กิจ</th>
              <th style="color:#0284c7;">พักผ่อน</th>
              <th style="color:#64748b;">ชดเชย</th>
              <th style="color:#7c3aed;">เวร</th>
              <th style="color:#15803d;">ราชการ</th>
              <th style="color:#1d4ed8;">ประชุม</th>
            </tr>
          </thead>
          <tbody>
            ${months.map(m => `
              <tr>
                <td>
                  <button type="button" class="btn btn-ghost btn-sm" data-ld-fy-jump="${esc(m.ym)}" style="padding:2px 6px;font-size:0.78rem;font-weight:700;">
                    ${esc(m.label)}
                  </button>
                </td>
                <td>${cellVal(m.st.byType.sick)}</td>
                <td>${cellVal(m.st.byType.personal)}</td>
                <td>${cellVal(m.st.byType.vacation)}</td>
                <td>${cellVal(m.st.byType.comp_off)}</td>
                <td>${cellVal(m.st.byType.duty)}</td>
                <td>${cellVal(m.st.byType.official_trip)}</td>
                <td>${cellVal(m.st.byType.meeting)}</td>
              </tr>
            `).join('')}
            <tr class="is-total">
              <td>รวมปีงบ ${fy.fiscalYearBe}</td>
              <td>${esc(this._fmtDays(totals.sick))}</td>
              <td>${esc(this._fmtDays(totals.personal))}</td>
              <td>${esc(this._fmtDays(totals.vacation))}</td>
              <td>${esc(this._fmtDays(totals.comp_off))}</td>
              <td>${esc(this._fmtDays(totals.duty))}</td>
              <td>${esc(this._fmtDays(totals.official_trip))}</td>
              <td>${esc(this._fmtDays(totals.meeting))}</td>
            </tr>
          </tbody>
        </table>
      </div>
      <div class="text-xs text-muted" style="margin-top:10px;">
        🌴 คงเหลือวันลาพักผ่อนปีงบ ${fy.fiscalYearBe}: <strong>${esc(this._fmtDays(fy.vacationRemain))} / ${esc(this._fmtDays(fy.vacationQuota))} วัน</strong> • แตะชื่อเดือนในตารางเพื่อกระโดดไปดูรายละเอียดเดือนนั้นทันที
      </div>
    `;

    NEXUS.UI.openModal(
      `สรุปวันลา & เวรยามทั้งปีงบประมาณ พ.ศ. ${fy.fiscalYearBe}`,
      bodyHtml,
      `<button type="button" class="btn btn-outline" onclick="NEXUS.UI.closeModal()">ปิด</button>`,
      { large: true }
    );

    document.querySelectorAll('#globalModalBody [data-ld-fy-jump]').forEach(btn => {
      btn.addEventListener('click', () => {
        this._selectedYm = btn.getAttribute('data-ld-fy-jump') || this._currentYm();
        this._selectedDayYmd = '';
        NEXUS.UI.closeModal();
        this.renderInsideCalendar(document.getElementById('mainContent'));
      });
    });
  },

  /* ==================== 7. ส่งสรุปเข้า LINE & พิมพ์รายงาน A4 ==================== */

  _copyMonthSummaryForLine(ym) {
    const mStats = this._computeMonthStats(ym);
    const fy = this._computeFiscalStatsForYm(ym);
    const lines = [`📊 สรุปวันลาและการปฏิบัติราชการ — ${this._formatYmFull(ym)}`];

    const buildGroupLines = (groupKey, heading, totalVal, unitLabel) => {
      lines.push('', `${heading}: ${this._fmtDays(totalVal)} ${unitLabel}`);
      const grpTypes = this.TYPES.filter(t => t.group === groupKey);
      let any = false;
      grpTypes.forEach(t => {
        const days = mStats.byType[t.key] || 0;
        if (days <= 0) return;
        any = true;
        const recs = mStats.monthRecords.filter(r => r.type === t.key);
        const dateTexts = recs.map(r => {
          const dStr = r.startDate === r.endDate
            ? this._formatDayMonthShort(r.startDate)
            : `${this._formatDayMonthShort(r.startDate)}–${this._formatDayMonthShort(r.endDate)}`;
          const half = r.startDate === r.endDate && r.portion !== 'full'
            ? (r.portion === 'am' ? ' เช้า' : ' บ่าย')
            : '';
          return `${dStr}${half}`;
        });
        lines.push(`• ${t.label}: ${this._fmtDays(days)} ${t.unit} (${dateTexts.join(', ')})`);
      });
      if (!any) lines.push('• ไม่มีรายการ');
    };

    buildGroupLines('leave', '🏖️ วันลา/หยุดรวม', mStats.totalLeaveDays, 'วัน');
    buildGroupLines('duty', '🚓 เข้าเวร & ปฏิบัติราชการพิเศษรวม', mStats.totalDutyDays, 'วัน/ผลัด');

    lines.push(
      '',
      `📌 คงเหลือวันลาพักผ่อนปีงบ ${fy.fiscalYearBe}: ${this._fmtDays(fy.vacationRemain)} / ${this._fmtDays(fy.vacationQuota)} วัน`,
      `⚖️ ${fy.halfPeriodLabel}: ลาป่วย+ลากิจ ${this._fmtDays(fy.halfEvalUsed)} / ${this._fmtDays(fy.halfYearWarnLimit)} วัน`
    );

    NEXUS.UI.copyText(lines.join('\n'), 'คัดลอกสรุปวันลา & เวรยามพร้อมส่ง LINE แล้ว');
  },

  _printMonthlyReportA4(ym) {
    const esc = NEXUS.UI.escapeHtml;
    const mStats = this._computeMonthStats(ym);
    const fy = this._computeFiscalStatsForYm(ym);
    const user = NEXUS.AUTH && NEXUS.AUTH.getActiveUser ? NEXUS.AUTH.getActiveUser() : null;
    const ownerName = user ? (user.displayName || user.username || '') : '';
    const ownerPos = user ? (user.position || '') : '';

    const html = `<!DOCTYPE html>
<html lang="th">
<head>
  <meta charset="UTF-8" />
  <title>สรุปวันลาและเวรยาม ${esc(this._formatYmFull(ym))} — NEXUS</title>
  <link href="https://fonts.googleapis.com/css2?family=Sarabun:wght@400;600;700&display=swap" rel="stylesheet" />
  <style>
    @page { size: A4 portrait; margin: 14mm 15mm; }
    * { box-sizing: border-box; }
    body { margin: 0; font-family: 'TH Sarabun New', 'Sarabun', sans-serif; font-size: 15pt; background: #e2e8f0; color: #0f172a; -webkit-print-color-adjust: exact; print-color-adjust: exact; }
    .bar { position: sticky; top: 0; background: #0f2544; color: #fff; padding: 10px 16px; display: flex; justify-content: space-between; align-items: center; gap: 8px; font-size: 14px; }
    .bar button { border: none; border-radius: 8px; padding: 7px 14px; font-weight: 700; cursor: pointer; font-family: inherit; }
    .page { width: 210mm; min-height: 280mm; margin: 14px auto; background: #fff; padding: 14mm 15mm; box-shadow: 0 8px 24px rgba(0,0,0,0.14); }
    .head { border-bottom: 3px solid #0f2544; padding-bottom: 8px; margin-bottom: 12px; }
    .head h1 { margin: 0; font-size: 20pt; color: #0f2544; }
    .head p { margin: 2px 0 0; font-size: 14pt; color: #475569; }
    .kpi { display: grid; grid-template-columns: 1fr 1fr; gap: 10px; margin-bottom: 14px; }
    .kpi-box { border: 1px solid #cbd5e1; border-left: 4px solid #0f2544; padding: 8px 12px; border-radius: 6px; background: #f8fafc; }
    table { width: 100%; border-collapse: collapse; font-size: 13.5pt; margin-top: 8px; }
    th, td { border: 1px solid #cbd5e1; padding: 5px 8px; vertical-align: top; text-align: left; }
    thead th { background: #0f2544; color: #fff; text-align: center; }
    .tc { text-align: center; }
    .foot { margin-top: 16px; padding-top: 8px; border-top: 1px dashed #cbd5e1; font-size: 12.5pt; color: #475569; display: flex; justify-content: space-between; }
    @media print { body { background: #fff; } .bar { display: none !important; } .page { width: auto; min-height: auto; margin: 0; padding: 0; box-shadow: none; } }
  </style>
</head>
<body>
  <div class="bar">
    <strong>🖨️ รายงานสรุปวันลาและเวรยาม (${esc(this._formatYmFull(ym))})</strong>
    <div style="display:flex;gap:8px;">
      <button type="button" style="background:#d97706;color:#fff;" onclick="window.print()">พิมพ์ / บันทึก PDF</button>
      <button type="button" style="background:rgba(255,255,255,0.18);color:#fff;" onclick="window.close()">ปิด</button>
    </div>
  </div>
  <main class="page">
    <div class="head">
      <h1>รายงานสรุปวันลา เข้าเวร และปฏิบัติราชการ</h1>
      <p>ประจำเดือน ${esc(this._formatYmFull(ym))} (ปีงบประมาณ พ.ศ. ${fy.fiscalYearBe}) ${ownerName ? `• ${esc(ownerName)}` : ''} ${ownerPos ? `(${esc(ownerPos)})` : ''}</p>
    </div>

    <div class="kpi">
      <div class="kpi-box" style="border-left-color:#dc2626;">
        <div><strong>วันลา / วันหยุดรวม:</strong> ${esc(this._fmtDays(mStats.totalLeaveDays))} วัน</div>
        <div style="font-size:13pt;color:#475569;">ป่วย ${esc(this._fmtDays(mStats.byType.sick))} • กิจ ${esc(this._fmtDays(mStats.byType.personal))} • พักผ่อน ${esc(this._fmtDays(mStats.byType.vacation))} • ชดเชย ${esc(this._fmtDays(mStats.byType.comp_off))}</div>
      </div>
      <div class="kpi-box" style="border-left-color:#7c3aed;">
        <div><strong>เข้าเวร &amp; ปฏิบัติราชการพิเศษ:</strong> ${esc(this._fmtDays(mStats.totalDutyDays))} วัน/ผลัด</div>
        <div style="font-size:13pt;color:#475569;">เข้าเวร ${esc(this._fmtDays(mStats.byType.duty))} • ไปราชการ ${esc(this._fmtDays(mStats.byType.official_trip))} • ประชุม ${esc(this._fmtDays(mStats.byType.meeting))}</div>
      </div>
    </div>

    <table>
      <thead>
        <tr>
          <th style="width:7%;">ที่</th>
          <th style="width:23%;">วันที่</th>
          <th style="width:18%;">ประเภท</th>
          <th style="width:12%;">จำนวน</th>
          <th style="width:40%;">เหตุผล / สถานที่ / คำสั่งอ้างอิง</th>
        </tr>
      </thead>
      <tbody>
        ${mStats.monthRecords.length === 0 ? `
          <tr><td colspan="5" class="tc">ไม่มีรายการบันทึกในเดือนนี้</td></tr>
        ` : mStats.monthRecords.map((r, i) => {
          const tm = this._getTypeMeta(r.type);
          const dt = r.startDate === r.endDate
            ? this._formatShortYmdTH(r.startDate)
            : `${this._formatShortYmdTH(r.startDate)} – ${this._formatShortYmdTH(r.endDate)}`;
          const detail = [r.title, r.location ? `สถานที่: ${r.location}` : '', r.orderRef ? `อ้างอิง: ${r.orderRef}` : ''].filter(Boolean).join(' • ') || '-';
          return `
            <tr>
              <td class="tc">${i + 1}</td>
              <td>${esc(dt)}</td>
              <td><strong>${esc(tm.label)}</strong></td>
              <td class="tc">${esc(this._fmtDays(this._calcRecordDaysInMonth(r, ym)))} ${esc(tm.unit)}</td>
              <td>${esc(detail)}</td>
            </tr>
          `;
        }).join('')}
      </tbody>
    </table>

    <div class="foot">
      <span>คงเหลือวันลาพักผ่อนปีงบ ${fy.fiscalYearBe}: ${esc(this._fmtDays(fy.vacationRemain))}/${esc(this._fmtDays(fy.vacationQuota))} วัน</span>
      <span>จัดพิมพ์จากระบบ NEXUS • ${esc(NEXUS.UI.formatDateTH(new Date().toISOString()))}</span>
    </div>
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
      let ifr = document.getElementById('nxLeavePrintFrame');
      if (ifr) ifr.remove();
      ifr = document.createElement('iframe');
      ifr.id = 'nxLeavePrintFrame';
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

  /* ==================== 8. Calculation Engine (วันทำการ / รายเดือน / ปีงบประมาณ / รอบ 6 เดือน) ==================== */

  _getHolidayName(ymd) {
    if (!ymd) return '';
    if (this.EXTRA_HOLIDAYS_YMD[ymd]) return this.EXTRA_HOLIDAYS_YMD[ymd];
    const md = String(ymd).slice(5, 10);
    return this.FIXED_HOLIDAYS_MD[md] || '';
  },

  _isWorkingDay(ymd) {
    const d = this._parseYmd(ymd);
    const dow = d.getDay();
    if (dow === 0 || dow === 6) return false;
    return !this._getHolidayName(ymd);
  },

  _enumerateActiveDatesForRecord(rec) {
    const out = [];
    const s = this._parseYmd(rec.startDate);
    const e = this._parseYmd(rec.endDate || rec.startDate);
    const cur = new Date(s);
    let safety = 0;

    while (cur <= e && safety < 120) {
      safety++;
      const ymd = this._toYmd(cur);
      if (!rec.excludeWeekends || rec.startDate === rec.endDate || this._isWorkingDay(ymd)) {
        out.push(ymd);
      }
      cur.setDate(cur.getDate() + 1);
    }
    return out;
  },

  _calculateDaysForRange(startYmd, endYmd, portion, excludeWeekends) {
    if (!startYmd) return { days: 1, skippedCount: 0 };
    const end = (endYmd && endYmd >= startYmd) ? endYmd : startYmd;

    if (startYmd === end) {
      return {
        days: (portion === 'am' || portion === 'pm') ? 0.5 : 1,
        skippedCount: 0
      };
    }

    const s = this._parseYmd(startYmd);
    const e = this._parseYmd(end);
    const cur = new Date(s);
    let active = 0;
    let skipped = 0;
    let safety = 0;

    while (cur <= e && safety < 120) {
      safety++;
      const ymd = this._toYmd(cur);
      if (excludeWeekends && !this._isWorkingDay(ymd)) {
        skipped++;
      } else {
        active++;
      }
      cur.setDate(cur.getDate() + 1);
    }

    return { days: Math.max(0.5, active), skippedCount: skipped };
  },

  _calcRecordDaysInRange(rec, rangeStartYmd, rangeEndYmd) {
    if (rec.endDate < rangeStartYmd || rec.startDate > rangeEndYmd) return 0;
    // ถ้ารายการอยู่ภายในช่วงที่ต้องการทั้งก้อน -> ใช้จำนวนวันที่ผู้ใช้ยืนยันไว้ตรงๆ
    if (rec.startDate >= rangeStartYmd && rec.endDate <= rangeEndYmd) {
      return Number(rec.daysCount || 0);
    }
    // ถ้ารายการคร่อมเดือน/คร่อมรอบ -> นับเฉพาะวันที่ตกอยู่ในช่วง
    const activeDates = this._enumerateActiveDatesForRecord(rec);
    const inRange = activeDates.filter(d => d >= rangeStartYmd && d <= rangeEndYmd).length;
    if (activeDates.length === 0) return 0;
    if (inRange === activeDates.length) return Number(rec.daysCount || 0);
    return inRange;
  },

  _calcRecordDaysInMonth(rec, ym) {
    const [yStr, mStr] = ym.split('-');
    const lastDay = new Date(Number(yStr), Number(mStr), 0).getDate();
    return this._calcRecordDaysInRange(rec, `${ym}-01`, `${ym}-${String(lastDay).padStart(2, '0')}`);
  },

  _computeMonthStats(ym) {
    this._ensureDataLoaded();
    const [yStr, mStr] = ym.split('-');
    const lastDay = new Date(Number(yStr), Number(mStr), 0).getDate();
    const mStart = `${ym}-01`;
    const mEnd = `${ym}-${String(lastDay).padStart(2, '0')}`;

    const byType = {};
    this.TYPES.forEach(t => { byType[t.key] = 0; });

    let totalLeaveDays = 0;
    let totalDutyDays = 0;
    let leaveRecordCount = 0;
    let dutyRecordCount = 0;
    const monthRecords = [];
    const dayMap = {};

    (this._data.records || []).forEach(rec => {
      if (rec.endDate < mStart || rec.startDate > mEnd) return;
      const daysInMonth = this._calcRecordDaysInRange(rec, mStart, mEnd);
      if (daysInMonth <= 0) return;

      monthRecords.push(rec);
      const tm = this._getTypeMeta(rec.type);
      byType[rec.type] = (byType[rec.type] || 0) + daysInMonth;

      if (tm.group === 'leave') {
        totalLeaveDays += daysInMonth;
        leaveRecordCount++;
      } else {
        totalDutyDays += daysInMonth;
        dutyRecordCount++;
      }

      const activeDates = this._enumerateActiveDatesForRecord(rec);
      activeDates.forEach(d => {
        if (d >= mStart && d <= mEnd) {
          if (!dayMap[d]) dayMap[d] = [];
          dayMap[d].push(rec);
        }
      });
    });

    return {
      ym,
      byType,
      totalLeaveDays,
      totalDutyDays,
      leaveRecordCount,
      dutyRecordCount,
      monthRecords,
      dayMap
    };
  },

  _computeFiscalStatsForYm(ym) {
    this._ensureDataLoaded();
    const [yStr, mStr] = ym.split('-');
    const ceY = Number(yStr);
    const mon = Number(mStr); // 1..12

    const fyStartCe = mon >= 10 ? ceY : (ceY - 1);
    const fiscalYearBe = fyStartCe + 1 + 543;
    const fyStart = `${fyStartCe}-10-01`;
    const fyEnd = `${fyStartCe + 1}-09-30`;
    const fyRangeLabel = `1 ต.ค. ${String(fyStartCe + 543).slice(-2)} – 30 ก.ย. ${String(fiscalYearBe).slice(-2)}`;

    // รอบประเมิน 6 เดือน: รอบ 1 (ต.ค.–มี.ค.) | รอบ 2 (เม.ย.–ก.ย.)
    const isFirstHalf = mon >= 10 || mon <= 3;
    const halfStart = isFirstHalf ? `${fyStartCe}-10-01` : `${fyStartCe + 1}-04-01`;
    const halfEnd = isFirstHalf ? `${fyStartCe + 1}-03-31` : `${fyStartCe + 1}-09-30`;
    const halfPeriodLabel = isFirstHalf
      ? `รอบประเมินครึ่งปีแรก (ต.ค. ${String(fyStartCe + 543).slice(-2)} – มี.ค. ${String(fiscalYearBe).slice(-2)})`
      : `รอบประเมินครึ่งปีหลัง (เม.ย. – ก.ย. ${String(fiscalYearBe).slice(-2)})`;

    let vacationUsed = 0;
    let compOffUsed = 0;
    let halfSickUsed = 0;
    let halfPersonalUsed = 0;

    (this._data.records || []).forEach(rec => {
      if (rec.type === 'vacation') {
        vacationUsed += this._calcRecordDaysInRange(rec, fyStart, fyEnd);
      } else if (rec.type === 'comp_off') {
        compOffUsed += this._calcRecordDaysInRange(rec, fyStart, fyEnd);
      }
      if (rec.type === 'sick') {
        halfSickUsed += this._calcRecordDaysInRange(rec, halfStart, halfEnd);
      } else if (rec.type === 'personal') {
        halfPersonalUsed += this._calcRecordDaysInRange(rec, halfStart, halfEnd);
      }
    });

    const cfg = this._data.config || { vacationQuota: 20, halfYearWarnLimit: 15 };
    const vacationQuota = Number(cfg.vacationQuota || 20);
    const vacationRemain = Math.max(0, vacationQuota - vacationUsed);
    const vacationPct = vacationQuota > 0 ? Math.min(100, Math.round((vacationUsed / vacationQuota) * 100)) : 0;

    const halfYearWarnLimit = Number(cfg.halfYearWarnLimit || 15);
    const halfEvalUsed = halfSickUsed + halfPersonalUsed;
    const halfEvalPct = halfYearWarnLimit > 0 ? Math.min(100, Math.round((halfEvalUsed / halfYearWarnLimit) * 100)) : 0;

    let evalStatusColor = '#15803d';
    let evalBadgeCls = 'badge-success';
    let evalNote = 'อยู่ในเกณฑ์ปกติ';
    if (halfEvalUsed >= halfYearWarnLimit) {
      evalStatusColor = '#dc2626';
      evalBadgeCls = 'badge-danger';
      evalNote = 'ถึง/เกินเกณฑ์เตือนที่ตั้งไว้แล้ว';
    } else if (halfEvalPct >= 75) {
      evalStatusColor = '#d97706';
      evalBadgeCls = 'badge-warning';
      evalNote = `ใกล้ครบเกณฑ์เตือน (เหลืออีก ${this._fmtDays(halfYearWarnLimit - halfEvalUsed)} วัน)`;
    }

    return {
      fiscalYearBe,
      fyRangeLabel,
      halfPeriodLabel,
      vacationQuota,
      vacationUsed,
      vacationRemain,
      vacationPct,
      compOffUsed,
      halfYearWarnLimit,
      halfSickUsed,
      halfPersonalUsed,
      halfEvalUsed,
      halfEvalPct,
      evalStatusColor,
      evalBadgeCls,
      evalNote
    };
  },

  /* ==================== 9. Shared Helpers ==================== */

  _getTypeMeta(key) {
    return this.TYPES.find(t => t.key === key) || this.TYPES[1];
  },

  _findRecord(id) {
    return (this._data && Array.isArray(this._data.records))
      ? (this._data.records.find(r => r.id === id) || null)
      : null;
  },

  _fmtDays(n) {
    const num = Math.round(Number(n || 0) * 10) / 10;
    return Number.isInteger(num) ? String(num) : num.toFixed(1);
  },

  _todayYmd() {
    return this._toYmd(new Date());
  },

  _currentYm() {
    const d = new Date();
    return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}`;
  },

  _offsetYm(ym, delta) {
    const [yStr, mStr] = ym.split('-');
    const d = new Date(Number(yStr), Number(mStr) - 1 + Number(delta || 0), 1);
    return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}`;
  },

  _toYmd(d) {
    return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
  },

  _parseYmd(ymd) {
    const m = String(ymd || '').match(/^(\d{4})-(\d{2})-(\d{2})/);
    if (!m) return new Date();
    return new Date(Number(m[1]), Number(m[2]) - 1, Number(m[3]));
  },

  _formatYmFull(ym) {
    const [yStr, mStr] = String(ym || this._currentYm()).split('-');
    return `${this.TH_MONTHS_FULL[Math.max(0, Math.min(11, Number(mStr) - 1))]} ${Number(yStr) + 543}`;
  },

  _formatYmShort(ym) {
    const [yStr, mStr] = String(ym || this._currentYm()).split('-');
    return `${this.TH_MONTHS_SHORT[Math.max(0, Math.min(11, Number(mStr) - 1))]} ${String(Number(yStr) + 543).slice(-2)}`;
  },

  _formatShortYmdTH(ymd) {
    const d = this._parseYmd(ymd);
    return `${d.getDate()} ${this.TH_MONTHS_SHORT[d.getMonth()]} ${d.getFullYear() + 543}`;
  },

  _formatFullShortDate(ymd) {
    const d = this._parseYmd(ymd);
    return `${this.TH_DAYS_SHORT[d.getDay()]}. ${d.getDate()} ${this.TH_MONTHS_SHORT[d.getMonth()]} ${String(d.getFullYear() + 543).slice(-2)}`;
  },

  _formatDayMonthShort(ymd) {
    const d = this._parseYmd(ymd);
    return `${d.getDate()} ${this.TH_MONTHS_SHORT[d.getMonth()]}`;
  }
};

// เชื่อมเข้ากับ NEXUS.MOD_CALENDAR อัตโนมัติทันทีที่โหลดไฟล์นี้
NEXUS.MOD_LEAVE_DUTY.hookCalendarModule();
