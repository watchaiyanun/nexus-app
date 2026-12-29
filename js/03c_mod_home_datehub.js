/**
 * js/03c_mod_home_datehub.js (v8.5 — Modular Split 3/3: Smart Date Hub, Police Payday & BE/CE Converter)
 * ส่วนขยายของ NEXUS.MOD_HOME (ต้องโหลดต่อจาก js/03_mod_home.js ใน index.html)
 * ประกอบด้วย:
 *   1. NEXUS.PAYDAY: เครื่องยนต์คำนวณวันเงินเดือนข้าราชการตำรวจ (รับ 1 รอบ/เดือน) อ้างอิงประกาศกรมบัญชีกลาง ปี 2569–2570
 *      และสูตรหลักเกณฑ์ 3 วันทำการก่อนวันทำการสุดท้ายของเดือนสำหรับปี 2571+ (พร้อมให้เฟส 2 คลังลับ PIN เรียกใช้ร่วมกัน)
 *   2. หน้าต่าง Smart Date Hub (openDateHubModal):
 *      - นาฬิกาดิจิทัลเดินสด + ปีงบประมาณ/ไตรมาส + ปุ่มคัดลอกวันที่วันนี้ 1 คลิก
 *      - การ์ดนับถอยหลังวันเงินเดือนตำรวจออก + แถบความคืบหน้ารอบเดือน + ตารางวันจ่ายครบ 12 เดือนสลับปีได้
 *      - ตัวแปลงปี พ.ศ. ↔ ค.ศ. แบบ Real-time (รองรับเลขไทย) พร้อมคำนวณอายุและปีเกษียณอายุราชการ (60 ปี)
 *      - ทางลัดเปิดคลังลับ PIN (PDPA-Safe ไม่แสดงตัวเลขเงินบนหน้าแรก) และเปิดปฏิทินเต็ม
 */
window.NEXUS = window.NEXUS || {};
NEXUS.MOD_HOME = NEXUS.MOD_HOME || {};

/* ==================== 1. NEXUS.PAYDAY: ตารางและสูตรคำนวณวันเงินเดือนตำรวจ (รับ 1 รอบ) ==================== */
NEXUS.PAYDAY = {
  // ปฏิทินทางการจากกรมบัญชีกลาง (รับเดือนละ 1 รอบ = วันโอนรอบที่ 2 ปลายเดือน)
  // อ้างอิง: ประกาศกรมบัญชีกลาง ปี 2569 และหนังสือ กค 0411.4/ว 988 (ลงวันที่ 3 ธ.ค. 2569) สำหรับปี 2570
  OFFICIAL_SINGLE_ROUND_BY_CE: {
    2026: [27, 24, 26, 27, 26, 25, 23, 26, 25, 27, 25, 25], // พ.ศ. 2569
    2027: [26, 23, 26, 27, 26, 25, 26, 26, 27, 26, 25, 27]  // พ.ศ. 2570
  },

  // วันหยุดราชการไทยแบบคงที่รายปี (เดือน-วัน) สำหรับใช้ประมาณการปี 2571+
  FIXED_TH_HOLIDAYS_MD: [
    '01-01', '04-06', '04-13', '04-14', '04-15', '05-04',
    '06-03', '07-28', '08-12', '10-13', '10-23', '12-05', '12-10', '12-31'
  ],

  TH_DAYS_FULL: ['อาทิตย์', 'จันทร์', 'อังคาร', 'พุธ', 'พฤหัสบดี', 'ศุกร์', 'เสาร์'],
  TH_DAYS_SHORT: ['อา.', 'จ.', 'อ.', 'พ.', 'พฤ.', 'ศ.', 'ส.'],
  TH_MONTHS_FULL: [
    'มกราคม', 'กุมภาพันธ์', 'มีนาคม', 'เมษายน', 'พฤษภาคม', 'มิถุนายน',
    'กรกฎาคม', 'สิงหาคม', 'กันยายน', 'ตุลาคม', 'พฤศจิกายน', 'ธันวาคม'
  ],
  TH_MONTHS_SHORT: ['ม.ค.', 'ก.พ.', 'มี.ค.', 'เม.ย.', 'พ.ค.', 'มิ.ย.', 'ก.ค.', 'ส.ค.', 'ก.ย.', 'ต.ค.', 'พ.ย.', 'ธ.ค.'],

  /**
   * ตรวจว่าวันที่กำหนดเป็นวันทำการราชการหรือไม่ (จันทร์-ศุกร์ และไม่ตรงวันหยุดคงที่)
   */
  _isApproxBusinessDay(dateObj) {
    const dow = dateObj.getDay();
    if (dow === 0 || dow === 6) return false;
    const md = `${String(dateObj.getMonth() + 1).padStart(2, '0')}-${String(dateObj.getDate()).padStart(2, '0')}`;
    return !this.FIXED_TH_HOLIDAYS_MD.includes(md);
  },

  /**
   * คำนวณวันจ่ายเงินเดือนของเดือน (monthIdx 0-11) ในปี ค.ศ. ceYear
   * หากมีในตารางประกาศกรมบัญชีกลางใช้ค่าจริงทันที หากเป็นปีอื่นคำนวณก่อนวันทำการสุดท้าย 3 วันทำการ
   */
  getPaydayDate(ceYear, monthIdx) {
    const y = Number(ceYear);
    const m = Number(monthIdx);
    const officialArr = this.OFFICIAL_SINGLE_ROUND_BY_CE[y];
    if (Array.isArray(officialArr) && officialArr[m]) {
      return {
        date: new Date(y, m, officialArr[m]),
        isOfficial: true
      };
    }

    // สูตรหลักเกณฑ์กรมบัญชีกลาง: ก่อนวันทำการสุดท้ายของเดือน 3 วันทำการ (นับถอยหลังวันทำการที่ 4 จากสิ้นเดือน)
    const lastDay = new Date(y, m + 1, 0).getDate();
    let bizCount = 0;
    let chosenDay = Math.max(23, lastDay - 4);
    for (let d = lastDay; d >= 1; d--) {
      const probe = new Date(y, m, d);
      if (this._isApproxBusinessDay(probe)) {
        bizCount++;
        if (bizCount === 4) {
          chosenDay = d;
          break;
        }
      }
    }
    return {
      date: new Date(y, m, chosenDay),
      isOfficial: false
    };
  },

  /**
   * สร้างตารางวันจ่ายเงินเดือนครบ 12 เดือนสำหรับปี ค.ศ. ที่ระบุ
   */
  getYearSchedule(ceYear) {
    const y = Number(ceYear);
    const isOfficialYear = Boolean(this.OFFICIAL_SINGLE_ROUND_BY_CE[y]);
    const list = [];
    for (let m = 0; m < 12; m++) {
      const { date, isOfficial } = this.getPaydayDate(y, m);
      list.push({
        ceYear: y,
        beYear: y + 543,
        monthIdx: m,
        monthName: this.TH_MONTHS_FULL[m],
        monthShort: this.TH_MONTHS_SHORT[m],
        day: date.getDate(),
        dowFull: this.TH_DAYS_FULL[date.getDay()],
        dowShort: this.TH_DAYS_SHORT[date.getDay()],
        date,
        ymd: this._toYmd(date),
        fullLabel: `วัน${this.TH_DAYS_FULL[date.getDay()]}ที่ ${date.getDate()} ${this.TH_MONTHS_FULL[m]} ${y + 543}`,
        shortLabel: `${this.TH_DAYS_SHORT[date.getDay()]} ${date.getDate()} ${this.TH_MONTHS_SHORT[m]} ${y + 543}`,
        isOfficial
      });
    }
    return { ceYear: y, beYear: y + 543, isOfficialYear, months: list };
  },

  /**
   * คำนวณสถานะวันเงินเดือนรอบปัจจุบัน รอบก่อนหน้า และรอบถัดไปเทียบจากวันที่อ้างอิง (ค่าเริ่มต้นคือวันนี้)
   */
  getPaydaySummary(refDate = new Date()) {
    const today = new Date(refDate.getFullYear(), refDate.getMonth(), refDate.getDate());
    const todayMs = today.getTime();
    const curY = today.getFullYear();
    const curM = today.getMonth();

    const curMonthSched = this.getYearSchedule(curY).months[curM];
    const prevMonthDate = new Date(curY, curM - 1, 1);
    const nextMonthDate = new Date(curY, curM + 1, 1);
    const prevMonthSched = this.getYearSchedule(prevMonthDate.getFullYear()).months[prevMonthDate.getMonth()];
    const nextMonthSched = this.getYearSchedule(nextMonthDate.getFullYear()).months[nextMonthDate.getMonth()];

    const curPayMs = curMonthSched.date.getTime();
    const isPaydayToday = curPayMs === todayMs;

    let prevPay = prevMonthSched;
    let nextPay = curMonthSched;
    let paidThisMonth = false;

    if (todayMs > curPayMs) {
      // รอบเดือนนี้จ่ายผ่านไปแล้ว -> รอบถัดไปคือเดือนหน้า
      prevPay = curMonthSched;
      nextPay = nextMonthSched;
      paidThisMonth = true;
    } else if (isPaydayToday) {
      prevPay = prevMonthSched;
      nextPay = curMonthSched;
      paidThisMonth = true;
    }

    const daysUntilNext = Math.max(0, Math.round((nextPay.date.getTime() - todayMs) / 86400000));
    const cycleTotalDays = Math.max(1, Math.round((nextPay.date.getTime() - prevPay.date.getTime()) / 86400000));
    const cycleElapsedDays = Math.max(0, Math.min(cycleTotalDays, Math.round((todayMs - prevPay.date.getTime()) / 86400000)));
    const cyclePct = isPaydayToday ? 100 : Math.round((cycleElapsedDays / cycleTotalDays) * 100);

    return {
      today,
      todayYmd: this._toYmd(today),
      isPaydayToday,
      paidThisMonth,
      currentMonthPay: curMonthSched,
      prevPay,
      nextPay,
      daysUntilNext,
      cycleTotalDays,
      cycleElapsedDays,
      cyclePct,
      estimatedTimeNote: 'ประมาณ 01:00 – 03:00 น. (โอนอัตโนมัติผ่านธนาคารกรุงไทย / กรมบัญชีกลาง)'
    };
  },

  _toYmd(d) {
    return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
  }
};

/* ==================== 2. ส่วนขยาย NEXUS.MOD_HOME: Smart Date Hub Modal ==================== */
Object.assign(NEXUS.MOD_HOME, {
  _dateHubClockTimer: null,
  _dateHubTableYearCe: null,
  _dateHubShowTable: false,

  _injectDateHubStylesOnce() {
    if (document.getElementById('nxHomeDateHubV85Styles')) return;
    const style = document.createElement('style');
    style.id = 'nxHomeDateHubV85Styles';
    style.textContent = `
      .dh-wrap {
        display: flex;
        flex-direction: column;
        gap: 14px;
      }

      /* Top Hero Date Banner */
      .dh-hero {
        border-radius: 14px;
        padding: 14px 16px;
        background: linear-gradient(135deg, #091733 0%, #0f2544 65%, #1e3a8a 100%);
        color: #ffffff;
        border-bottom: 3px solid #d97706;
        display: flex;
        align-items: center;
        justify-content: space-between;
        gap: 12px;
        flex-wrap: wrap;
      }
      .dh-hero-th {
        font-size: 1.08rem;
        font-weight: 700;
        line-height: 1.35;
      }
      .dh-hero-en {
        font-size: 0.8rem;
        color: #cbd5e1;
        margin-top: 2px;
      }
      .dh-hero-badges {
        display: flex;
        flex-wrap: wrap;
        gap: 6px;
        margin-top: 8px;
      }
      .dh-hero-pill {
        display: inline-flex;
        align-items: center;
        gap: 5px;
        padding: 3px 9px;
        border-radius: 99px;
        font-size: 0.72rem;
        font-weight: 600;
        background: rgba(255, 255, 255, 0.14);
        color: #f8fafc;
        border: 1px solid rgba(255, 255, 255, 0.18);
      }
      .dh-hero-pill.gold {
        background: rgba(217, 119, 6, 0.28);
        color: #fde68a;
        border-color: rgba(251, 191, 36, 0.48);
      }
      .dh-clock-box {
        text-align: right;
        flex-shrink: 0;
      }
      .dh-clock-time {
        font-family: 'Prompt', monospace;
        font-size: 1.45rem;
        font-weight: 700;
        letter-spacing: 0.03em;
        color: #fde68a;
        line-height: 1.1;
      }
      .dh-clock-sub {
        font-size: 0.72rem;
        color: #cbd5e1;
        margin-top: 3px;
      }

      /* Quick Copy Strip */
      .dh-copy-strip {
        display: flex;
        align-items: center;
        gap: 6px;
        flex-wrap: wrap;
      }
      .dh-copy-chip {
        display: inline-flex;
        align-items: center;
        gap: 5px;
        padding: 4px 10px;
        border-radius: 99px;
        border: 1px solid var(--border-color, #e2e8f0);
        background: var(--bg-subtle, #f8fafc);
        color: var(--text-secondary, #475569);
        font-size: 0.75rem;
        font-weight: 600;
        cursor: pointer;
        transition: all 0.14s ease;
      }
      .dh-copy-chip:hover {
        border-color: var(--navy-700, #1e3a8a);
        color: var(--text-primary, #0f172a);
        background: var(--bg-surface, #ffffff);
      }
      .dh-copy-chip svg { width: 12px; height: 12px; }

      /* Section Cards */
      .dh-section {
        border-radius: 14px;
        padding: 14px 15px;
        background: var(--bg-surface, #ffffff);
        border: 1px solid var(--border-color, #e2e8f0);
      }
      .dh-section.is-payday {
        border-left: 4px solid #d97706;
      }
      .dh-section.is-converter {
        border-left: 4px solid #1d4ed8;
      }
      .dh-sec-head {
        display: flex;
        align-items: center;
        justify-content: space-between;
        gap: 8px;
        flex-wrap: wrap;
        margin-bottom: 10px;
      }
      .dh-sec-title {
        display: inline-flex;
        align-items: center;
        gap: 7px;
        font-size: 0.94rem;
        font-weight: 700;
        color: var(--text-primary, #0f172a);
      }
      .dh-sec-title svg { width: 17px; height: 17px; }

      /* Payday Highlight Box */
      .dh-pay-main {
        display: flex;
        align-items: center;
        justify-content: space-between;
        gap: 12px;
        flex-wrap: wrap;
        padding: 12px 13px;
        border-radius: 12px;
        background: var(--bg-subtle, #f8fafc);
        border: 1px solid var(--border-color, #e2e8f0);
      }
      .dh-pay-main.is-today {
        background: rgba(22, 163, 74, 0.10);
        border-color: rgba(22, 163, 74, 0.35);
      }
      .dh-pay-date {
        font-size: 1.06rem;
        font-weight: 700;
        color: var(--text-primary, #0f172a);
      }
      .dh-pay-sub {
        font-size: 0.77rem;
        color: var(--text-muted, #64748b);
        margin-top: 3px;
      }
      .dh-pay-countdown {
        display: flex;
        flex-direction: column;
        align-items: center;
        justify-content: center;
        min-width: 84px;
        padding: 8px 12px;
        border-radius: 12px;
        background: linear-gradient(135deg, #d97706, #b45309);
        color: #ffffff;
        text-align: center;
        flex-shrink: 0;
      }
      .dh-pay-countdown.is-today {
        background: linear-gradient(135deg, #16a34a, #15803d);
      }
      .dh-pay-countdown strong {
        font-size: 1.35rem;
        line-height: 1.1;
      }
      .dh-pay-countdown span {
        font-size: 0.7rem;
        opacity: 0.92;
      }

      /* Cycle Progress Bar */
      .dh-prog-wrap {
        margin-top: 10px;
      }
      .dh-prog-meta {
        display: flex;
        justify-content: space-between;
        font-size: 0.73rem;
        color: var(--text-muted, #64748b);
        margin-bottom: 5px;
        gap: 8px;
        flex-wrap: wrap;
      }
      .dh-prog-track {
        height: 7px;
        border-radius: 99px;
        background: var(--bg-hover, #e2e8f0);
        overflow: hidden;
      }
      .dh-prog-bar {
        height: 100%;
        border-radius: 99px;
        background: linear-gradient(90deg, #1d4ed8 0%, #d97706 100%);
        transition: width 0.3s ease;
      }

      /* Full Year Payday Schedule Grid */
      .dh-year-toolbar {
        display: flex;
        align-items: center;
        justify-content: space-between;
        gap: 8px;
        flex-wrap: wrap;
        margin-top: 12px;
        padding-top: 10px;
        border-top: 1px dashed var(--border-color, #e2e8f0);
      }
      .dh-year-grid {
        display: grid;
        grid-template-columns: repeat(auto-fill, minmax(150px, 1fr));
        gap: 7px;
        margin-top: 10px;
      }
      .dh-month-cell {
        padding: 8px 10px;
        border-radius: 10px;
        background: var(--bg-subtle, #f8fafc);
        border: 1px solid var(--border-color, #e2e8f0);
        display: flex;
        flex-direction: column;
        gap: 2px;
      }
      .dh-month-cell.is-past {
        opacity: 0.62;
      }
      .dh-month-cell.is-next {
        background: rgba(217, 119, 6, 0.10);
        border-color: #d97706;
        box-shadow: 0 2px 10px rgba(217, 119, 6, 0.14);
      }
      .dh-month-cell.is-today {
        background: rgba(22, 163, 74, 0.12);
        border-color: #16a34a;
      }
      .dh-month-top {
        display: flex;
        align-items: center;
        justify-content: space-between;
        font-size: 0.72rem;
        color: var(--text-muted, #64748b);
      }
      .dh-month-val {
        font-size: 0.88rem;
        font-weight: 700;
        color: var(--text-primary, #0f172a);
      }

      /* BE <-> CE Converter */
      .dh-conv-row {
        display: grid;
        grid-template-columns: 1fr auto 1fr;
        align-items: end;
        gap: 10px;
      }
      .dh-conv-field label {
        display: block;
        font-size: 0.76rem;
        font-weight: 700;
        color: var(--text-secondary, #475569);
        margin-bottom: 4px;
      }
      .dh-conv-input {
        width: 100%;
        padding: 9px 12px;
        border-radius: 10px;
        border: 1.5px solid var(--border-strong, #cbd5e1);
        background: var(--bg-subtle, #f8fafc);
        color: var(--text-primary, #0f172a);
        font-size: 1.08rem;
        font-weight: 700;
        text-align: center;
        font-family: 'Prompt', sans-serif;
        transition: border-color 0.15s ease, box-shadow 0.15s ease;
      }
      .dh-conv-input:focus {
        outline: none;
        border-color: #1d4ed8;
        background: var(--bg-surface, #ffffff);
        box-shadow: 0 0 0 3px rgba(29, 78, 216, 0.14);
      }
      .dh-conv-swap {
        width: 36px;
        height: 42px;
        display: inline-flex;
        align-items: center;
        justify-content: center;
        color: var(--navy-700, #1e3a8a);
        font-weight: 700;
      }
      .dh-conv-presets {
        display: flex;
        align-items: center;
        gap: 6px;
        flex-wrap: wrap;
        margin-top: 9px;
      }
      .dh-conv-insight {
        margin-top: 10px;
        padding: 10px 12px;
        border-radius: 10px;
        background: var(--bg-subtle, #f8fafc);
        border: 1px solid var(--border-color, #e2e8f0);
        font-size: 0.82rem;
        color: var(--text-primary, #0f172a);
        display: flex;
        flex-direction: column;
        gap: 6px;
      }
      .dh-conv-insight-row {
        display: flex;
        align-items: center;
        justify-content: space-between;
        gap: 8px;
        flex-wrap: wrap;
      }

      @media (max-width: 560px) {
        .dh-hero { flex-direction: column; align-items: flex-start; }
        .dh-clock-box { text-align: left; }
        .dh-conv-row { grid-template-columns: 1fr; gap: 6px; }
        .dh-conv-swap { width: 100%; height: 22px; }
      }
    `;
    document.head.appendChild(style);
  },

  /**
   * แปลงตัวเลขอารบิกเป็นเลขไทย (0-9 -> ๐-๙)
   */
  _toThaiDigits(input) {
    const map = ['๐', '๑', '๒', '๓', '๔', '๕', '๖', '๗', '๘', '๙'];
    return String(input == null ? '' : input).replace(/\d/g, d => map[Number(d)]);
  },

  /**
   * แปลงเลขไทยเป็นเลขอารบิก (๐-๙ -> 0-9)
   */
  _fromThaiDigits(input) {
    const map = { '๐': '0', '๑': '1', '๒': '2', '๓': '3', '๔': '4', '๕': '5', '๖': '6', '๗': '7', '๘': '8', '๙': '9' };
    return String(input == null ? '' : input).replace(/[๐-๙]/g, c => map[c] || c);
  },

  /**
   * คำนวณปีงบประมาณไทยและไตรมาส (1 ต.ค. – 30 ก.ย.)
   */
  _getThaiFiscalInfo(d) {
    const m = d.getMonth() + 1; // 1..12
    const beYear = d.getFullYear() + 543;
    const fiscalYear = m >= 10 ? beYear + 1 : beYear;
    let quarter = 1;
    if (m >= 10) quarter = 1;
    else if (m <= 3) quarter = 2;
    else if (m <= 6) quarter = 3;
    else quarter = 4;
    return { fiscalYear, quarter };
  },

  /**
   * เปิดหน้าต่างศูนย์ข้อมูลวันที่ (วันเงินเดือนตำรวจ 1 รอบ + ตารางทั้งปี + ตัวแปลง พ.ศ. ↔ ค.ศ.)
   */
  openDateHubModal() {
    this._injectDateHubStylesOnce();
    this._stopDateHubClock();

    const esc = NEXUS.UI.escapeHtml;
    const now = new Date();
    const curCe = now.getFullYear();
    const curBe = curCe + 543;
    const fiscal = this._getThaiFiscalInfo(now);
    const payInfo = NEXUS.PAYDAY.getPaydaySummary(now);

    // ตั้งค่าปีเริ่มต้นสำหรับตาราง 12 เดือนให้ตรงกับรอบเงินเดือนถัดไป (เช่น 29 ธ.ค. 69 -> แสดงตารางปี 2570)
    this._dateHubTableYearCe = payInfo.nextPay.ceYear;
    this._dateHubShowTable = false;

    const fullThai = this._formatFullThaiDate(now);
    const fullEng = this._formatFullEngDate(now);
    const copyThaiNum = `${this._toThaiDigits(now.getDate())} ${this.TH_MONTHS_FULL[now.getMonth()]} ${this._toThaiDigits(curBe)}`;
    const copyShort = `${now.getDate()} ${this.TH_MONTHS_SHORT[now.getMonth()]} ${String(curBe).slice(-2)}`;
    const copyPrefix = `${curBe}${String(now.getMonth() + 1).padStart(2, '0')}${String(now.getDate()).padStart(2, '0')}_`;
    const copyIso = NEXUS.PAYDAY._toYmd(now);

    const canPin = NEXUS.RBAC && NEXUS.RBAC.canAccessApp('personal_pin');
    const canCalendar = NEXUS.RBAC && NEXUS.RBAC.canAccessApp('calendar');

    const bodyHtml = `
      <div class="dh-wrap">
        <!-- 1. แถบวันที่ 2 ภาษา + นาฬิกาสด + ปีงบประมาณ -->
        <div class="dh-hero">
          <div style="min-width:0;flex:1;">
            <div class="dh-hero-th">${esc(fullThai)}</div>
            <div class="dh-hero-en">${esc(fullEng)}</div>
            <div class="dh-hero-badges">
              <span class="dh-hero-pill gold">ปีงบประมาณ พ.ศ. ${fiscal.fiscalYear} • ไตรมาส ${fiscal.quarter}</span>
              <span class="dh-hero-pill">ค.ศ. ${curCe}</span>
            </div>
          </div>

          <div class="dh-clock-box">
            <div class="dh-clock-time" id="dhLiveClock">--:--:--</div>
            <div class="dh-clock-sub">เวลาประเทศไทย (UTC+7)</div>
          </div>
        </div>

        <!-- ปุ่มคัดลอกวันที่วันนี้ 1 คลิก -->
        <div class="dh-copy-strip">
          <span class="text-xs text-muted" style="font-weight:700;">คัดลอกวันนี้:</span>
          <button type="button" class="dh-copy-chip" data-dh-copy="${esc(copyThaiNum)}"><i data-lucide="copy"></i> ${esc(copyThaiNum)}</button>
          <button type="button" class="dh-copy-chip" data-dh-copy="${esc(copyShort)}"><i data-lucide="copy"></i> ${esc(copyShort)}</button>
          <button type="button" class="dh-copy-chip" data-dh-copy="${esc(copyPrefix)}"><i data-lucide="copy"></i> ${esc(copyPrefix)}</button>
          <button type="button" class="dh-copy-chip" data-dh-copy="${esc(copyIso)}"><i data-lucide="copy"></i> ${esc(copyIso)}</button>
        </div>

        <!-- 2. เรดาร์วันเงินเดือนข้าราชการตำรวจ (รับ 1 รอบ/เดือน) -->
        <section class="dh-section is-payday">
          <div class="dh-sec-head">
            <span class="dh-sec-title">
              <i data-lucide="banknote" style="color:#d97706;"></i>
              วันเงินเดือนตำรวจออก (รับ 1 รอบ/เดือน)
            </span>
            <span class="badge ${payInfo.nextPay.isOfficial ? 'badge-navy' : 'badge-muted'}" style="font-size:0.7rem;">
              ${payInfo.nextPay.isOfficial ? 'ประกาศกรมบัญชีกลาง' : 'ประมาณการหลักเกณฑ์'}
            </span>
          </div>

          <div class="dh-pay-main ${payInfo.isPaydayToday ? 'is-today' : ''}">
            <div style="flex:1;min-width:190px;">
              <div class="text-xs text-muted" style="font-weight:700;margin-bottom:2px;">
                ${payInfo.isPaydayToday
                  ? '🎉 วันนี้เป็นวันเงินเดือนออก!'
                  : `รอบถัดไป (ประจำเดือน${payInfo.nextPay.monthName} ${payInfo.nextPay.beYear})`}
              </div>
              <div class="dh-pay-date">${esc(payInfo.nextPay.fullLabel)}</div>
              <div class="dh-pay-sub">
                ⏱️ ${esc(payInfo.estimatedTimeNote)}
              </div>
              ${payInfo.paidThisMonth && !payInfo.isPaydayToday ? `
                <div class="dh-pay-sub" style="color:#15803d;font-weight:600;margin-top:4px;">
                  ✓ รอบเดือน${esc(payInfo.currentMonthPay.monthName)} ${payInfo.currentMonthPay.beYear} จ่ายแล้วเมื่อ ${esc(payInfo.currentMonthPay.shortLabel)}
                </div>
              ` : ''}
            </div>

            <div class="dh-pay-countdown ${payInfo.isPaydayToday ? 'is-today' : ''}">
              ${payInfo.isPaydayToday
                ? `<strong>วันนี้!</strong><span>เงินเข้าบัญชี</span>`
                : `<strong>${payInfo.daysUntilNext}</strong><span>วันข้างหน้า</span>`}
            </div>
          </div>

          <div class="dh-prog-wrap">
            <div class="dh-prog-meta">
              <span>รอบก่อน: ${esc(payInfo.prevPay.shortLabel)}</span>
              <span>ผ่านไปแล้ว ${payInfo.cycleElapsedDays}/${payInfo.cycleTotalDays} วัน (${payInfo.cyclePct}%)</span>
              <span>รอบหน้า: ${esc(payInfo.nextPay.shortLabel)}</span>
            </div>
            <div class="dh-prog-track">
              <div class="dh-prog-bar" style="width:${payInfo.cyclePct}%;"></div>
            </div>
          </div>

          <div class="dh-year-toolbar">
            <button type="button" id="btnDhToggleYearTable" class="btn btn-outline btn-sm" style="font-size:0.78rem;">
              <i data-lucide="calendar-range"></i>
              <span id="dhToggleYearTableLbl">ดูตารางวันเงินเดือนออกทั้งปี ${this._dateHubTableYearCe + 543}</span>
            </button>

            <div id="dhYearNavWrap" class="hidden" style="display:inline-flex;align-items:center;gap:5px;">
              <button type="button" id="btnDhPrevYear" class="btn-icon-sm" title="ปีก่อนหน้า"><i data-lucide="chevron-left"></i></button>
              <span id="dhTableYearBadge" class="badge badge-navy" style="min-width:74px;justify-content:center;">พ.ศ. ${this._dateHubTableYearCe + 543}</span>
              <button type="button" id="btnDhNextYear" class="btn-icon-sm" title="ปีถัดไป"><i data-lucide="chevron-right"></i></button>
            </div>
          </div>

          <div id="dhYearScheduleHost" class="hidden"></div>
        </section>

        <!-- 3. ตัวแปลงปี พ.ศ. ↔ ค.ศ. (Real-time Bidirectional) -->
        <section class="dh-section is-converter">
          <div class="dh-sec-head">
            <span class="dh-sec-title">
              <i data-lucide="arrow-left-right" style="color:#1d4ed8;"></i>
              แปลงปี พ.ศ. ↔ ค.ศ. (พิมพ์ฝั่งไหนก็ได้)
            </span>
            <span class="text-xs text-muted">ส่วนต่าง 543 ปี • รองรับเลขไทย</span>
          </div>

          <div class="dh-conv-row">
            <div class="dh-conv-field">
              <label for="dhInputBe">พุทธศักราช (พ.ศ.)</label>
              <input type="text" inputmode="numeric" id="dhInputBe" class="dh-conv-input" value="${curBe}" placeholder="เช่น 2569" autocomplete="off" />
            </div>

            <div class="dh-conv-swap" aria-hidden="true">⇄</div>

            <div class="dh-conv-field">
              <label for="dhInputCe">คริสต์ศักราช (ค.ศ.)</label>
              <input type="text" inputmode="numeric" id="dhInputCe" class="dh-conv-input" value="${curCe}" placeholder="เช่น 2026" autocomplete="off" />
            </div>
          </div>

          <div class="dh-conv-presets">
            <button type="button" class="spotlight-chip" data-dh-set-be="${curBe}">ปีนี้ (${curBe})</button>
            <button type="button" class="spotlight-chip" data-dh-set-be="${curBe + 1}">ปีหน้า (${curBe + 1})</button>
            <button type="button" class="spotlight-chip" data-dh-set-be="${fiscal.fiscalYear}">ปีงบฯ ${fiscal.fiscalYear}</button>
            <button type="button" class="spotlight-chip" data-dh-step-be="-1">-1 ปี</button>
            <button type="button" class="spotlight-chip" data-dh-step-be="1">+1 ปี</button>
          </div>

          <div id="dhConvInsightHost" class="dh-conv-insight"></div>
        </section>
      </div>
    `;

    const footerHtml = `
      ${canPin ? `
        <button type="button" id="btnDhOpenPin" class="btn btn-outline btn-sm" style="margin-right:auto;" title="เปิดคลังลับ PIN (กระเป๋าบัตรและข้อมูลส่วนตัว)">
          <i data-lucide="lock-keyhole"></i> คลังลับ PIN
        </button>
      ` : ''}
      ${canCalendar ? `
        <button type="button" id="btnDhOpenCal" class="btn btn-outline btn-sm">
          <i data-lucide="calendar-days"></i> เปิดปฏิทินเต็ม
        </button>
      ` : ''}
      <button type="button" class="btn btn-primary btn-sm" onclick="NEXUS.UI.closeModal()">ปิด</button>
    `;

    NEXUS.UI.openModal('ศูนย์ข้อมูลวันที่ & เงินเดือนตำรวจ', bodyHtml, footerHtml, { large: true });
    this._bindDateHubEvents(payInfo, curBe);
  },

  _renderDateHubYearGridHtml(ceYear, payInfo) {
    const esc = NEXUS.UI.escapeHtml;
    const sched = NEXUS.PAYDAY.getYearSchedule(ceYear);
    const todayYmd = payInfo.todayYmd;
    const nextYmd = payInfo.nextPay.ymd;

    return `
      <div style="display:flex;align-items:center;justify-content:space-between;gap:6px;flex-wrap:wrap;margin-top:8px;">
        <span class="text-xs text-muted">
          ${sched.isOfficialYear
            ? `อ้างอิงปฏิทินประกาศกรมบัญชีกลาง ปี พ.ศ. ${sched.beYear} (รับ 1 รอบ = วันจ่ายรอบ 2 ปลายเดือน)`
            : `ประมาณการตามหลักเกณฑ์กรมบัญชีกลาง (ก่อนวันทำการสุดท้ายของเดือน 3 วันทำการ)`}
        </span>
      </div>
      <div class="dh-year-grid">
        ${sched.months.map(m => {
          const isToday = m.ymd === todayYmd;
          const isNext = !isToday && m.ymd === nextYmd;
          const isPast = m.ymd < todayYmd;
          const cls = isToday ? 'is-today' : (isNext ? 'is-next' : (isPast ? 'is-past' : ''));
          const tag = isToday ? 'วันนี้!' : (isNext ? 'รอบถัดไป' : (isPast ? 'จ่ายแล้ว' : ''));

          return `
            <div class="dh-month-cell ${cls}">
              <div class="dh-month-top">
                <span>${esc(m.monthName)}</span>
                ${tag ? `<strong style="color:${isToday ? '#15803d' : (isNext ? '#b45309' : 'inherit')};">${tag}</strong>` : ''}
              </div>
              <div class="dh-month-val">${esc(m.dowShort)} ${m.day} ${esc(m.monthShort)} ${m.beYear}</div>
            </div>
          `;
        }).join('')}
      </div>
    `;
  },

  _renderConverterInsightHtml(beYear, curBe) {
    const esc = NEXUS.UI.escapeHtml;
    if (!Number.isFinite(beYear) || beYear < 544 || beYear > 9999) {
      return `<div class="text-xs text-muted">กรุณาพิมพ์ตัวเลขปี พ.ศ. (เช่น 2569) หรือ ค.ศ. (เช่น 2026) เพื่อแปลงค่าทันที</div>`;
    }

    const ceYear = beYear - 543;
    const beThai = this._toThaiDigits(beYear);
    const diff = curBe - beYear;

    let extraLine = '';
    if (diff === 0) {
      extraLine = `📌 <strong>ปีปัจจุบัน</strong> (พ.ศ. ${beYear} / ค.ศ. ${ceYear})`;
    } else if (diff < 0) {
      extraLine = `🗓️ อนาคตอีก <strong>${Math.abs(diff)} ปี</strong> ข้างหน้าจากปีปัจจุบัน`;
    } else if (diff > 0 && diff <= 100) {
      const retireBe = beYear + 60;
      const retireCe = retireBe - 543;
      const yearsToRetire = retireBe - curBe;
      const retireNote = yearsToRetire > 0
        ? `เหลืออีก ${yearsToRetire} ปี`
        : (yearsToRetire === 0 ? 'ครบเกษียณปีงบประมาณนี้' : `ผ่านวัยเกษียณมาแล้ว ${Math.abs(yearsToRetire)} ปี`);

      extraLine = `👤 หากเป็นปีเกิด: อายุ <strong>${diff} ปี</strong> • เกษียณอายุราชการ (60 ปี): <strong>30 ก.ย. พ.ศ. ${retireBe}</strong> (ค.ศ. ${retireCe} • ${retireNote}) <span class="text-xs text-muted">*เกิด ต.ค.–ธ.ค. เกษียณ พ.ศ. ${retireBe + 1}</span>`;
    } else {
      extraLine = `🕰️ ย้อนหลังไป <strong>${diff} ปี</strong> จากปีปัจจุบัน`;
    }

    return `
      <div class="dh-conv-insight-row">
        <span>พ.ศ. <strong>${beYear}</strong> (${esc(beThai)}) &nbsp;=&nbsp; ค.ศ. <strong>${ceYear}</strong></span>
        <div style="display:inline-flex;gap:5px;flex-wrap:wrap;">
          <button type="button" class="dh-copy-chip" data-dh-copy="พ.ศ. ${beYear}"><i data-lucide="copy"></i> พ.ศ. ${beYear}</button>
          <button type="button" class="dh-copy-chip" data-dh-copy="พ.ศ. ${esc(beThai)}"><i data-lucide="copy"></i> ${esc(beThai)}</button>
          <button type="button" class="dh-copy-chip" data-dh-copy="${ceYear}"><i data-lucide="copy"></i> ${ceYear}</button>
        </div>
      </div>
      <div class="text-xs" style="color:var(--text-secondary);line-height:1.5;">${extraLine}</div>
    `;
  },

  _bindDateHubEvents(payInfo, curBe) {
    // 1. นาฬิกาดิจิทัลเดินสด (หยุดอัตโนมัติทันทีเมื่อปิด Modal)
    const tickClock = () => {
      const clockEl = document.getElementById('dhLiveClock');
      const backdrop = document.getElementById('globalModalBackdrop');
      if (!clockEl || !backdrop || backdrop.classList.contains('hidden')) {
        this._stopDateHubClock();
        return;
      }
      const d = new Date();
      clockEl.textContent = `${String(d.getHours()).padStart(2, '0')}:${String(d.getMinutes()).padStart(2, '0')}:${String(d.getSeconds()).padStart(2, '0')}`;
    };
    tickClock();
    this._dateHubClockTimer = setInterval(tickClock, 1000);

    // 2. Event Delegation สำหรับปุ่มคัดลอกทั้งหมดใน Modal
    const modalBody = document.getElementById('globalModalBody');
    if (modalBody) {
      modalBody.addEventListener('click', (e) => {
        const copyBtn = e.target.closest('[data-dh-copy]');
        if (copyBtn) {
          const val = copyBtn.getAttribute('data-dh-copy') || '';
          if (val) NEXUS.UI.copyText(val, `คัดลอก "${val}" แล้ว`);
        }
      });
    }

    // 3. ตารางวันเงินเดือนออกทั้งปี (พับ/ขยาย + สลับปี)
    const btnToggleTbl = document.getElementById('btnDhToggleYearTable');
    const lblToggleTbl = document.getElementById('dhToggleYearTableLbl');
    const navWrap = document.getElementById('dhYearNavWrap');
    const yearBadge = document.getElementById('dhTableYearBadge');
    const hostTbl = document.getElementById('dhYearScheduleHost');
    const btnPrevY = document.getElementById('btnDhPrevYear');
    const btnNextY = document.getElementById('btnDhNextYear');

    const syncYearTable = () => {
      const beY = this._dateHubTableYearCe + 543;
      if (yearBadge) yearBadge.textContent = `พ.ศ. ${beY}`;
      if (lblToggleTbl) {
        lblToggleTbl.textContent = this._dateHubShowTable
          ? `ซ่อนตารางทั้งปี ${beY}`
          : `ดูตารางวันเงินเดือนออกทั้งปี ${beY}`;
      }
      if (navWrap) navWrap.classList.toggle('hidden', !this._dateHubShowTable);
      if (hostTbl) {
        hostTbl.classList.toggle('hidden', !this._dateHubShowTable);
        if (this._dateHubShowTable) {
          hostTbl.innerHTML = this._renderDateHubYearGridHtml(this._dateHubTableYearCe, payInfo);
        }
      }
    };

    if (btnToggleTbl) {
      btnToggleTbl.addEventListener('click', () => {
        this._dateHubShowTable = !this._dateHubShowTable;
        syncYearTable();
      });
    }
    if (btnPrevY) {
      btnPrevY.addEventListener('click', () => {
        this._dateHubTableYearCe = Math.max(2020, this._dateHubTableYearCe - 1);
        syncYearTable();
      });
    }
    if (btnNextY) {
      btnNextY.addEventListener('click', () => {
        this._dateHubTableYearCe = Math.min(2100, this._dateHubTableYearCe + 1);
        syncYearTable();
      });
    }

    // 4. ตัวแปลงปี พ.ศ. ↔ ค.ศ. แบบ Real-time
    const inpBe = document.getElementById('dhInputBe');
    const inpCe = document.getElementById('dhInputCe');
    const insightHost = document.getElementById('dhConvInsightHost');

    const updateInsight = (beVal) => {
      if (!insightHost) return;
      insightHost.innerHTML = this._renderConverterInsightHtml(beVal, curBe);
      if (window.lucide) window.lucide.createIcons({ nodes: [insightHost] });
    };

    const setFromBe = (rawBe) => {
      const clean = this._fromThaiDigits(rawBe).replace(/[^\d]/g, '').slice(0, 4);
      const n = Number(clean);
      if (clean && Number.isFinite(n) && n >= 544) {
        if (inpCe) inpCe.value = String(n - 543);
        updateInsight(n);
      } else {
        if (inpCe && !clean) inpCe.value = '';
        updateInsight(NaN);
      }
    };

    const setFromCe = (rawCe) => {
      const clean = this._fromThaiDigits(rawCe).replace(/[^\d]/g, '').slice(0, 4);
      const n = Number(clean);
      if (clean && Number.isFinite(n) && n >= 1) {
        const be = n + 543;
        if (inpBe) inpBe.value = String(be);
        updateInsight(be);
      } else {
        if (inpBe && !clean) inpBe.value = '';
        updateInsight(NaN);
      }
    };

    if (inpBe) {
      inpBe.addEventListener('input', () => setFromBe(inpBe.value));
    }
    if (inpCe) {
      inpCe.addEventListener('input', () => setFromCe(inpCe.value));
    }

    document.querySelectorAll('#globalModalBody [data-dh-set-be]').forEach(btn => {
      btn.addEventListener('click', () => {
        const targetBe = Number(btn.getAttribute('data-dh-set-be'));
        if (inpBe) inpBe.value = String(targetBe);
        setFromBe(targetBe);
      });
    });

    document.querySelectorAll('#globalModalBody [data-dh-step-be]').forEach(btn => {
      btn.addEventListener('click', () => {
        const delta = Number(btn.getAttribute('data-dh-step-be') || 0);
        const current = Number(this._fromThaiDigits(inpBe ? inpBe.value : curBe).replace(/[^\d]/g, '')) || curBe;
        const nextBe = Math.max(544, Math.min(9999, current + delta));
        if (inpBe) inpBe.value = String(nextBe);
        setFromBe(nextBe);
      });
    });

    updateInsight(curBe);

    // 5. ปุ่มทางลัดท้ายหน้าต่าง
    const btnPin = document.getElementById('btnDhOpenPin');
    if (btnPin) {
      btnPin.addEventListener('click', () => {
        this._stopDateHubClock();
        NEXUS.UI.closeModal();
        NEXUS.APP.navigate('personal_pin');
      });
    }

    const btnCal = document.getElementById('btnDhOpenCal');
    if (btnCal) {
      btnCal.addEventListener('click', () => {
        this._stopDateHubClock();
        NEXUS.UI.closeModal();
        NEXUS.APP.navigate('calendar');
      });
    }
  },

  _stopDateHubClock() {
    if (this._dateHubClockTimer) {
      clearInterval(this._dateHubClockTimer);
      this._dateHubClockTimer = null;
    }
  }
});
