/**
 * js/07c_mod_pin_finance.js (v8.1 — Police Salary Auto-Credit, Smart Bills & Finance Bot Test)
 * ส่วนขยายของ NEXUS.MOD_PIN (ต้องโหลดต่อจาก js/07_mod_pin.js ใน index.html)
 * ประกอบด้วย:
 *   1. โครงสร้างสลิปเงินเดือนตำรวจ (รายรับประจำ + รายการหักหน้าสลิป -> คำนวณรับสุทธิอัตโนมัติ)
 *   2. กลไกบวกเงินเดือนเข้าอัตโนมัติเมื่อถึงวันจ่ายตามประกาศกรมบัญชีกลาง (เชื่อม NEXUS.PAYDAY)
 *   3. ระบบจัดการบิลและผ่อนชำระ 3 ประเภท: ผ่อนเป็นงวด (นับงวด+คำนวณเดือนที่หมดอัตโนมัติ), บิลประจำเดือน และรายจ่ายด่วน
 *   4. โหมดปิดตาซ่อนตัวเลข (Privacy Masking), ตัวกรองช่องทางแบบ Dynamic, คำนวณงบใช้จ่ายเฉลี่ยต่อวัน
 *   5. หน้าตั้งค่าบอทแจ้งเตือนการเงินส่วนตัว (Telegram / LINE DM) พร้อมปุ่มทดสอบส่งแจ้งเตือนทันที (เชื่อม 16_Service_FinanceBot.gs)
 */
window.NEXUS = window.NEXUS || {};
NEXUS.MOD_PIN = NEXUS.MOD_PIN || {};

Object.assign(NEXUS.MOD_PIN, {
  _finData: null,
  _finSelectedYm: '',       // รูปแบบ 'YYYY-MM' (ค.ศ.) เช่น '2026-12'
  _finHideNumbers: false,   // โหมดปิดตาซ่อนตัวเลข (Privacy Mode)
  _finChannelFilter: 'all', // ตัวกรองช่องทางชำระเงินแบบ Dynamic
  _finSaving: false,
  _finTestingBot: false,
  _finAutoCreditedYm: '',   // กันการแจ้งเตือนซ้ำในเซสชันเดียวกัน

  FIN_SETTINGS_KEY: 'pin_finance_v1',

  FIN_CHANNEL_PRESETS: [
    { key: 'SPayLater',    icon: 'shopping-bag', color: '#ea580c', bg: 'rgba(234, 88, 12, 0.12)' },
    { key: 'บัตรเครดิต',   icon: 'credit-card',  color: '#1d4ed8', bg: 'rgba(29, 78, 216, 0.12)' },
    { key: 'Shopee',       icon: 'package',      color: '#f97316', bg: 'rgba(249, 115, 22, 0.12)' },
    { key: 'ค่าไฟ / ค่าน้ำ', icon: 'zap',         color: '#d97706', bg: 'rgba(217, 119, 6, 0.12)' },
    { key: 'ค่ามือถือ / เน็ต', icon: 'smartphone', color: '#0f766e', bg: 'rgba(15, 118, 110, 0.12)' },
    { key: 'ผ่อนรถ / บ้าน', icon: 'car',          color: '#4338ca', bg: 'rgba(67, 56, 202, 0.12)' },
    { key: 'ค่าใช้จ่ายทั่วไป', icon: 'wallet',     color: '#475569', bg: 'rgba(71, 85, 105, 0.12)' }
  ],

  FIN_TH_MONTHS_FULL: [
    'มกราคม', 'กุมภาพันธ์', 'มีนาคม', 'เมษายน', 'พฤษภาคม', 'มิถุนายน',
    'กรกฎาคม', 'สิงหาคม', 'กันยายน', 'ตุลาคม', 'พฤศจิกายน', 'ธันวาคม'
  ],
  FIN_TH_MONTHS_SHORT: ['ม.ค.', 'ก.พ.', 'มี.ค.', 'เม.ย.', 'พ.ค.', 'มิ.ย.', 'ก.ค.', 'ส.ค.', 'ก.ย.', 'ต.ค.', 'พ.ย.', 'ธ.ค.'],

  /* ==================== 0. Scoped CSS ==================== */

  _injectFinanceStylesOnce() {
    if (document.getElementById('nxPinFinanceV81Styles')) return;
    const oldStyle = document.getElementById('nxPinFinanceV80Styles');
    if (oldStyle) oldStyle.remove();
    const style = document.createElement('style');
    style.id = 'nxPinFinanceV81Styles';
    style.textContent = `
      .fin-wrap { display: flex; flex-direction: column; gap: 14px; }

      /* Top Month & Privacy Bar */
      .fin-topbar {
        display: flex;
        align-items: center;
        justify-content: space-between;
        gap: 10px;
        flex-wrap: wrap;
        padding: 12px 14px;
        border-radius: 14px;
        background: var(--bg-surface, #ffffff);
        border: 1px solid var(--border-color, #e2e8f0);
      }
      .fin-month-nav {
        display: inline-flex;
        align-items: center;
        gap: 6px;
      }
      .fin-month-label {
        font-size: 0.98rem;
        font-weight: 700;
        color: var(--text-primary, #0f172a);
        min-width: 132px;
        text-align: center;
      }
      .fin-top-actions {
        display: flex;
        align-items: center;
        gap: 6px;
        flex-wrap: wrap;
      }

      /* 3 KPI Summary Cards */
      .fin-kpi-grid {
        display: grid;
        grid-template-columns: repeat(3, minmax(0, 1fr));
        gap: 12px;
      }
      .fin-kpi-card {
        padding: 14px 16px;
        border-radius: 15px;
        background: var(--bg-surface, #ffffff);
        border: 1px solid var(--border-color, #e2e8f0);
        border-top: 4px solid var(--fin-accent, #0f2544);
        box-shadow: var(--shadow-xs, 0 2px 8px rgba(15, 23, 42, 0.04));
        display: flex;
        flex-direction: column;
        gap: 5px;
      }
      .fin-kpi-head {
        display: flex;
        align-items: center;
        justify-content: space-between;
        gap: 6px;
        font-size: 0.78rem;
        font-weight: 700;
        color: var(--text-secondary, #475569);
      }
      .fin-kpi-head svg { width: 15px; height: 15px; color: var(--fin-accent, #0f2544); }
      .fin-kpi-amount {
        font-family: 'Prompt', sans-serif;
        font-size: 1.5rem;
        font-weight: 800;
        color: var(--text-primary, #0f172a);
        line-height: 1.2;
        letter-spacing: -0.01em;
      }
      .fin-kpi-amount.is-positive { color: #15803d; }
      .fin-kpi-amount.is-danger { color: #be123c; }
      [data-theme="dark"] .fin-kpi-amount.is-positive { color: #4ade80; }
      [data-theme="dark"] .fin-kpi-amount.is-danger { color: #fda4af; }
      .fin-kpi-sub {
        font-size: 0.75rem;
        color: var(--text-muted, #64748b);
        line-height: 1.45;
      }
      .fin-kpi-pill {
        display: inline-flex;
        align-items: center;
        gap: 5px;
        font-size: 0.72rem;
        font-weight: 700;
        padding: 3px 9px;
        border-radius: 99px;
        width: fit-content;
        margin-top: 2px;
      }
      .fin-kpi-pill.is-ok { background: rgba(22, 163, 74, 0.12); color: #15803d; }
      .fin-kpi-pill.is-wait { background: rgba(217, 119, 6, 0.14); color: #b45309; }
      [data-theme="dark"] .fin-kpi-pill.is-ok { color: #4ade80; }
      [data-theme="dark"] .fin-kpi-pill.is-wait { color: #fbbf24; }

      /* Action Strip */
      .fin-action-strip {
        display: flex;
        align-items: center;
        gap: 8px;
        flex-wrap: wrap;
      }

      /* Onboarding Banner when Salary = 0 */
      .fin-onboard {
        padding: 14px 16px;
        border-radius: 14px;
        background: linear-gradient(135deg, rgba(15, 37, 68, 0.06), rgba(217, 119, 6, 0.10));
        border: 1.5px dashed var(--gold-500, #d97706);
        display: flex;
        align-items: center;
        justify-content: space-between;
        gap: 12px;
        flex-wrap: wrap;
      }

      /* Bill / Installment Cards */
      .fin-section-card {
        padding: 15px 16px;
        border-radius: 15px;
        background: var(--bg-surface, #ffffff);
        border: 1px solid var(--border-color, #e2e8f0);
      }
      .fin-sec-head {
        display: flex;
        align-items: center;
        justify-content: space-between;
        gap: 8px;
        flex-wrap: wrap;
        margin-bottom: 11px;
      }
      .fin-sec-title {
        display: inline-flex;
        align-items: center;
        gap: 7px;
        font-size: 0.94rem;
        font-weight: 700;
        color: var(--text-primary, #0f172a);
      }
      .fin-bill-list {
        display: flex;
        flex-direction: column;
        gap: 9px;
      }
      .fin-bill-row {
        display: flex;
        align-items: center;
        gap: 12px;
        padding: 11px 13px;
        border-radius: 12px;
        background: var(--bg-subtle, #f8fafc);
        border: 1px solid var(--border-color, #e2e8f0);
        border-left: 4px solid var(--bill-color, #1d4ed8);
        transition: border-color 0.15s ease, box-shadow 0.15s ease;
      }
      .fin-bill-row.is-overdue {
        border-left-color: #dc2626;
        background: rgba(220, 38, 38, 0.04);
      }
      .fin-bill-row.is-soon {
        border-left-color: #d97706;
      }
      .fin-bill-row.is-paid {
        opacity: 0.88;
        border-left-color: #16a34a;
      }
      .fin-bill-ico {
        width: 38px;
        height: 38px;
        border-radius: 11px;
        display: inline-flex;
        align-items: center;
        justify-content: center;
        flex-shrink: 0;
      }
      .fin-bill-ico svg { width: 18px; height: 18px; }
      .fin-bill-body { flex: 1; min-width: 0; }
      .fin-bill-title-row {
        display: flex;
        align-items: center;
        gap: 6px;
        flex-wrap: wrap;
      }
      .fin-bill-title {
        font-weight: 700;
        font-size: 0.92rem;
        color: var(--text-primary, #0f172a);
        word-break: break-word;
      }
      .fin-bill-meta {
        display: flex;
        align-items: center;
        gap: 8px;
        flex-wrap: wrap;
        font-size: 0.75rem;
        color: var(--text-muted, #64748b);
        margin-top: 3px;
      }
      .fin-term-bar-wrap {
        display: flex;
        align-items: center;
        gap: 8px;
        margin-top: 6px;
      }
      .fin-term-track {
        flex: 1;
        max-width: 190px;
        height: 6px;
        border-radius: 99px;
        background: var(--bg-hover, #e2e8f0);
        overflow: hidden;
      }
      .fin-term-fill {
        height: 100%;
        border-radius: 99px;
        background: linear-gradient(90deg, #1d4ed8 0%, #d97706 100%);
      }
      .fin-bill-right {
        display: flex;
        flex-direction: column;
        align-items: flex-end;
        gap: 6px;
        flex-shrink: 0;
      }
      .fin-bill-amt {
        font-family: 'Prompt', sans-serif;
        font-size: 1rem;
        font-weight: 700;
        color: var(--text-primary, #0f172a);
        white-space: nowrap;
      }
      .fin-bill-amt.is-inc { color: #15803d; }
      .fin-bill-amt.is-exp { color: #be123c; }
      [data-theme="dark"] .fin-bill-amt.is-inc { color: #4ade80; }
      [data-theme="dark"] .fin-bill-amt.is-exp { color: #fda4af; }
      .fin-bill-btns {
        display: inline-flex;
        align-items: center;
        gap: 5px;
      }

      /* Dynamic Slip Rows in Settings Modal */
      .fin-slip-list {
        display: flex;
        flex-direction: column;
        gap: 7px;
        margin-top: 6px;
      }
      .fin-slip-row {
        display: flex;
        align-items: center;
        gap: 6px;
      }
      .fin-slip-row input[type="text"] { flex: 1; min-width: 120px; }
      .fin-slip-row input[type="number"] { width: 126px; text-align: right; font-weight: 600; }

      /* Channel Picker Chips */
      .fin-ch-chips {
        display: flex;
        flex-wrap: wrap;
        gap: 6px;
        margin-top: 4px;
      }
      .fin-ch-chip {
        display: inline-flex;
        align-items: center;
        gap: 5px;
        padding: 5px 11px;
        border-radius: 99px;
        font-size: 0.78rem;
        font-weight: 600;
        background: var(--bg-subtle, #f8fafc);
        color: var(--text-secondary, #475569);
        border: 1.5px solid var(--border-color, #cbd5e1);
        cursor: pointer;
        transition: all 0.14s ease;
      }
      .fin-ch-chip.active {
        background: var(--navy-800, #0f2544);
        border-color: var(--navy-800, #0f2544);
        color: #ffffff;
      }
      .fin-ch-chip.is-add {
        border-style: dashed;
        border-color: var(--gold-500, #d97706);
        color: var(--gold-600, #b45309);
      }
      .fin-ch-chip.is-add.active {
        border-style: solid;
        background: var(--gold-500, #d97706);
        color: #ffffff;
      }

      /* ปุ่มทดสอบส่งแจ้งเตือนเข้าบอทส่วนตัว & กล่องสถานะ */
      .fin-inline-test-btn {
        border: 1px solid var(--border-strong, #cbd5e1);
        background: var(--bg-subtle, #f8fafc);
        color: var(--navy-800, #0f2544);
        font-size: 0.7rem;
        font-weight: 700;
        padding: 2px 8px;
        border-radius: 99px;
        cursor: pointer;
        display: inline-flex;
        align-items: center;
        gap: 4px;
        margin-left: 4px;
        vertical-align: middle;
        transition: all 0.14s ease;
      }
      .fin-inline-test-btn:hover:not(:disabled) {
        border-color: var(--gold-500, #d97706);
        background: var(--gold-50, #fffbeb);
        color: var(--gold-600, #b45309);
      }
      .fin-inline-test-btn:disabled { opacity: 0.6; cursor: not-allowed; }
      [data-theme="dark"] .fin-inline-test-btn { color: #fde68a; border-color: rgba(251, 191, 36, 0.35); }

      .fin-bot-test-bar {
        display: flex;
        align-items: center;
        justify-content: space-between;
        gap: 10px;
        flex-wrap: wrap;
        padding-top: 8px;
        border-top: 1px dashed var(--border-color, #cbd5e1);
      }
      .fin-bot-test-status {
        font-size: 0.78rem;
        line-height: 1.45;
        padding: 8px 11px;
        border-radius: 9px;
        border: 1px solid var(--border-color, #e2e8f0);
        background: var(--bg-surface, #ffffff);
      }
      .fin-bot-test-status.is-ok {
        border-color: rgba(22, 163, 74, 0.38);
        background: rgba(22, 163, 74, 0.09);
        color: #15803d;
      }
      .fin-bot-test-status.is-warn {
        border-color: rgba(217, 119, 6, 0.42);
        background: rgba(217, 119, 6, 0.10);
        color: #b45309;
      }
      .fin-bot-test-status.is-err {
        border-color: rgba(220, 38, 38, 0.38);
        background: rgba(220, 38, 38, 0.09);
        color: #b91c1c;
      }
      [data-theme="dark"] .fin-bot-test-status.is-ok { color: #4ade80; }
      [data-theme="dark"] .fin-bot-test-status.is-warn { color: #fbbf24; }
      [data-theme="dark"] .fin-bot-test-status.is-err { color: #fda4af; }

      @media (max-width: 760px) {
        .fin-kpi-grid { grid-template-columns: 1fr; }
        .fin-bill-row { flex-direction: column; align-items: stretch; gap: 9px; }
        .fin-bill-right { flex-direction: row; align-items: center; justify-content: space-between; border-top: 1px dashed var(--border-color, #e2e8f0); padding-top: 8px; }
      }
    `;
    document.head.appendChild(style);
  },

  /* ==================== 1. Data Lifecycle, Auto-Credit & Cloud Sync ==================== */

  _purgeSensitiveFinanceStorage() {
    try { localStorage.removeItem(this._getFinanceCacheKey()); } catch (e) {}
    if (NEXUS.STATE && NEXUS.STATE.settings) {
      delete NEXUS.STATE.settings[this.FIN_SETTINGS_KEY];
      Object.keys(NEXUS.STATE.settings).forEach(k => {
        if (/^pin_finance_v1_y\d{4}$/.test(k)) delete NEXUS.STATE.settings[k];
      });
    }
  },

  _resetFinanceSession() {
    this._finData = null;
    this._finSelectedYm = '';
    this._finChannelFilter = 'all';
    this._finHideNumbers = false;
    this._finAutoCreditedYm = '';
    this._purgeSensitiveFinanceStorage();
  },

  _defaultFinanceData() {
    return {
      version: 1,
      salaryConfig: {
        autoCreditEnabled: true,
        incomes: [
          { id: 'inc_base', label: 'เงินเดือนพื้นฐาน', amount: 0 },
          { id: 'inc_pos',  label: 'เงินประจำตำแหน่ง / พ.ต.ก.', amount: 0 }
        ],
        deductions: [
          { id: 'ded_gpf',  label: 'กบข.', amount: 0 },
          { id: 'ded_coop', label: 'สหกรณ์ออมทรัพย์ตำรวจ', amount: 0 }
        ]
      },
      botPrefs: {
        enabled: true,
        channel: 'telegram',
        notifyPayday: true,
        notifyPreDueDays: 3,
        notifyDueToday: true
      },
      bills: [],
      months: {},
      updatedAt: ''
    };
  },

  _normalizeFinanceData(raw) {
    const def = this._defaultFinanceData();
    if (!raw || typeof raw !== 'object') return def;

    const sc = raw.salaryConfig && typeof raw.salaryConfig === 'object' ? raw.salaryConfig : {};
    const bp = raw.botPrefs && typeof raw.botPrefs === 'object' ? raw.botPrefs : {};

    return {
      version: 1,
      salaryConfig: {
        autoCreditEnabled: sc.autoCreditEnabled !== false,
        incomes: Array.isArray(sc.incomes) && sc.incomes.length > 0
          ? sc.incomes.map((x, i) => ({ id: String(x.id || ('inc_' + i)), label: String(x.label || '').trim() || 'รายรับ', amount: Math.max(0, Number(x.amount || 0)) }))
          : def.salaryConfig.incomes,
        deductions: Array.isArray(sc.deductions)
          ? sc.deductions.map((x, i) => ({ id: String(x.id || ('ded_' + i)), label: String(x.label || '').trim() || 'รายการหัก', amount: Math.max(0, Number(x.amount || 0)) }))
          : def.salaryConfig.deductions
      },
      botPrefs: {
        enabled: bp.enabled !== false,
        channel: ['telegram', 'line', 'both'].includes(bp.channel) ? bp.channel : 'telegram',
        notifyPayday: bp.notifyPayday !== false,
        notifyPreDueDays: [0, 1, 3, 5].includes(Number(bp.notifyPreDueDays)) ? Number(bp.notifyPreDueDays) : 3,
        notifyDueToday: bp.notifyDueToday !== false
      },
      bills: Array.isArray(raw.bills) ? raw.bills.map(b => ({
        id: String(b.id || ('bill_' + Date.now() + '_' + Math.random().toString(36).slice(2, 6))),
        type: b.type === 'installment' ? 'installment' : 'recurring',
        title: String(b.title || '').trim(),
        channel: String(b.channel || 'ค่าใช้จ่ายทั่วไป').trim(),
        amount: Math.max(0, Number(b.amount || 0)),
        variableAmount: Boolean(b.variableAmount),
        dueDay: Math.max(1, Math.min(31, Number(b.dueDay || 1))),
        refCode: String(b.refCode || '').trim(),
        note: String(b.note || '').trim(),
        totalTerms: Math.max(1, Number(b.totalTerms || 1)),
        paidTerms: Math.max(0, Number(b.paidTerms || 0)),
        active: b.active !== false,
        createdAt: String(b.createdAt || '')
      })) : [],
      months: raw.months && typeof raw.months === 'object' ? raw.months : {},
      updatedAt: String(raw.updatedAt || '')
    };
  },

  _getFinanceCacheKey() {
    const u = NEXUS.AUTH && NEXUS.AUTH.getRealUser ? NEXUS.AUTH.getRealUser() : null;
    return `nexus_pin_finance_v1_${u && u.userId ? u.userId : 'default'}`;
  },

  _initFinanceData() {
    if (!this._finSelectedYm) {
      this._finSelectedYm = this._finCurrentYm();
    }

    let raw = null;
    const settings = NEXUS.STATE && NEXUS.STATE.settings ? NEXUS.STATE.settings : {};
    const fromState = settings[this.FIN_SETTINGS_KEY];

    if (fromState && typeof fromState === 'object') {
      raw = fromState;
    } else if (typeof fromState === 'string' && fromState.trim()) {
      try { raw = JSON.parse(fromState); } catch (e) {}
    }

    // ล้าง plaintext cache เก่าใน localStorage เพื่อไม่ให้ข้อมูลการเงินค้างไว้ตอนล็อก PIN
    try { localStorage.removeItem(this._getFinanceCacheKey()); } catch (e) {}

    this._finData = this._normalizeFinanceData(raw);
    this._checkAutoCreditCurrentSalary();
  },

  async syncFinanceFromCloud(silent = false) {
    try {
      if (!silent) NEXUS.UI.showLoading('กำลังซิงก์ข้อมูลการเงินและบิลล่าสุด...');
      const res = await NEXUS.API.call('personal_settings_get');
      if (res && res.settings) {
        NEXUS.STATE.settings = Object.assign({}, NEXUS.STATE.settings || {}, res.settings);
      }
      this._initFinanceData();
      if (NEXUS.APP && NEXUS.APP.saveLocalCache) NEXUS.APP.saveLocalCache();
      if (NEXUS.STATE.activeTab === 'personal_pin') this.render();
      if (!silent) NEXUS.UI.toast('ซิงก์ข้อมูลการเงินเรียบร้อยแล้ว', 'success');
    } catch (err) {
      if (!silent) NEXUS.UI.toast(err.message || 'ซิงก์ข้อมูลการเงินไม่สำเร็จ', 'error');
    } finally {
      if (!silent) NEXUS.UI.hideLoading();
    }
  },

  async _saveFinanceData(silent = false) {
    if (!this._finData) return;
    this._finData.updatedAt = new Date().toISOString();

    if (!NEXUS.STATE.settings) NEXUS.STATE.settings = {};
    NEXUS.STATE.settings[this.FIN_SETTINGS_KEY] = this._finData;

    // ไม่เขียนข้อมูลการเงินหลัง PIN ลง localStorage แบบ plaintext
    if (NEXUS.APP && NEXUS.APP.saveLocalCache) NEXUS.APP.saveLocalCache();

    this._finSaving = true;
    try {
      await NEXUS.API.call('personal_settings_save', {
        key: this.FIN_SETTINGS_KEY,
        value: this._finData
      });
    } catch (err) {
      if (!silent) NEXUS.UI.toast(err.message || 'บันทึกการเงินลง Google Sheets ไม่สำเร็จ (เก็บไว้ในเครื่องแล้ว)', 'warning');
    } finally {
      this._finSaving = false;
    }
  },

  /**
   * ตรวจว่าวันนี้ถึงวันเงินเดือนข้าราชการตำรวจออกของเดือนปัจจุบันแล้วหรือยัง
   * หากเปิด Auto-Credit และตั้งค่าเงินเดือนไว้แล้ว -> บวกเงินเดือนเข้าบัญชีเดือนนี้อัตโนมัติ 1 ครั้ง
   */
  _checkAutoCreditCurrentSalary() {
    if (!this._finData || !this._finData.salaryConfig.autoCreditEnabled) return;

    const slip = this._calcSalarySlipTotals();
    if (slip.net <= 0) return;

    const curYm = this._finCurrentYm();
    const todayYmd = this._finTodayYmd();
    const payday = this._finGetPaydayForYm(curYm);
    const mRec = this._finEnsureMonthRecord(curYm);

    if (todayYmd >= payday.ymd && !mRec.salaryCredited && !mRec.salarySkipped) {
      mRec.salaryCredited = true;
      mRec.salaryAmount = slip.net;
      mRec.salaryCreditedAt = new Date().toISOString();
      mRec.salaryPaydayYmd = payday.ymd;
      this._saveFinanceData(true);

      if (this._finAutoCreditedYm !== curYm && NEXUS.UI && NEXUS.UI.toast) {
        this._finAutoCreditedYm = curYm;
        NEXUS.UI.toast(`บวกเงินเดือนรอบ ${this._finFormatYmShort(curYm)} (+฿${this._finNum(slip.net)}) เข้าบัญชีอัตโนมัติแล้ว`, 'success');
      }
    }
  },

  _getFinanceQuickBadge() {
    if (!this._finData) this._initFinanceData();
    const curYm = this._finCurrentYm();
    const calc = this._computeMonthMetrics(curYm);
    if (calc.pendingBills.length > 0) return `ค้าง ${calc.pendingBills.length}`;
    return '';
  },

  /* ==================== 2. Render หน้าหลักของแท็บ "การเงิน & บิล" ==================== */

  _renderFinanceTabHtml() {
    this._injectFinanceStylesOnce();
    if (!this._finData) this._initFinanceData();

    const esc = NEXUS.UI.escapeHtml;
    const ym = this._finSelectedYm || this._finCurrentYm();
    const calc = this._computeMonthMetrics(ym);
    const slip = this._calcSalarySlipTotals();
    const hide = this._finHideNumbers;
    const fmt = (n, showSign = false) => this._finFmtMoney(n, hide, showSign);

    // รวบรวมเฉพาะช่องทางที่มีรายการจริง (Dynamic — ไม่มีช่องทางว่าง)
    const chCounts = new Map();
    const allTrackable = [...calc.pendingBills, ...calc.paidBills, ...calc.oneTimeExpenses];
    allTrackable.forEach(item => {
      const ch = String(item.channel || 'ค่าใช้จ่ายทั่วไป').trim();
      chCounts.set(ch, (chCounts.get(ch) || 0) + 1);
    });
    const channels = Array.from(chCounts.keys()).sort((a, b) => a.localeCompare(b, 'th'));
    if (this._finChannelFilter !== 'all' && !chCounts.has(this._finChannelFilter)) {
      this._finChannelFilter = 'all';
    }

    const filterByCh = (arr) => this._finChannelFilter === 'all'
      ? arr
      : arr.filter(x => String(x.channel || 'ค่าใช้จ่ายทั่วไป').trim() === this._finChannelFilter);

    const visiblePending = filterByCh(calc.pendingBills);
    const visiblePaidBills = filterByCh(calc.paidBills);
    const visibleExpenses = filterByCh(calc.oneTimeExpenses);
    const botOn = Boolean(this._finData.botPrefs && this._finData.botPrefs.enabled);

    return `
      <div class="fin-wrap">
        <!-- 1. แถบเลือกเดือน + ปิดตาซ่อนตัวเลข + ตั้งค่าสลิป/บอท + สรุป LINE -->
        <div class="fin-topbar">
          <div class="fin-month-nav">
            <button type="button" id="btnFinPrevMonth" class="btn-icon-sm" title="เดือนก่อนหน้า"><i data-lucide="chevron-left"></i></button>
            <div class="fin-month-label">${esc(this._finFormatYmFull(ym))}</div>
            <button type="button" id="btnFinNextMonth" class="btn-icon-sm" title="เดือนถัดไป"><i data-lucide="chevron-right"></i></button>
            ${ym !== this._finCurrentYm() ? `
              <button type="button" id="btnFinThisMonth" class="btn btn-outline btn-sm" style="font-size:0.75rem;padding:4px 9px;">เดือนนี้</button>
            ` : ''}
          </div>

          <div class="fin-top-actions">
            <button type="button" id="btnFinToggleHide" class="btn ${hide ? 'btn-gold' : 'btn-outline'} btn-sm" title="ซ่อนหรือแสดงตัวเลขเงิน">
              <i data-lucide="${hide ? 'eye' : 'eye-off'}"></i>
              <span>${hide ? 'แสดงตัวเลข' : 'ซ่อนตัวเลข'}</span>
            </button>
            <button type="button" id="btnFinCopySummary" class="btn btn-outline btn-sm" title="คัดลอกสรุปการเงินเดือนนี้ส่ง LINE/แชต">
              <i data-lucide="clipboard-list"></i> สรุปยอด
            </button>
            <button type="button" id="btnFinSettings" class="btn btn-outline btn-sm" title="ตั้งค่าสลิปเงินเดือนและบอทแจ้งเตือน">
              <i data-lucide="sliders-horizontal"></i> สลิป &amp; บอท
            </button>
          </div>
        </div>

        <!-- กรณียังไม่ได้ตั้งค่าสลิปเงินเดือน -->
        ${slip.net <= 0 ? `
          <div class="fin-onboard">
            <div style="flex:1;min-width:220px;">
              <div style="font-weight:700;font-size:0.94rem;color:var(--text-primary);">
                เริ่มต้นตั้งค่า "สลิปเงินเดือนตำรวจ" เพื่อเปิดระบบบวกเงินเข้าอัตโนมัติ
              </div>
              <div class="text-xs text-muted" style="margin-top:3px;">
                ใส่เงินเดือนพื้นฐาน เงินประจำตำแหน่ง และรายการหักหน้าสลิป (กบข./สหกรณ์) ครั้งเดียว ระบบจะบวกยอดสุทธิให้อัตโนมัติทุกวันเงินเดือนออกของกรมบัญชีกลาง
              </div>
            </div>
            <button type="button" id="btnFinOnboardSetup" class="btn btn-primary btn-sm">
              <i data-lucide="banknote"></i> ตั้งค่าสลิปเงินเดือนทันที
            </button>
          </div>
        ` : ''}

        <!-- 2. การ์ดสรุป KPI 3 ช่อง -->
        <div class="fin-kpi-grid">
          <!-- KPI 1: เงินเข้าเดือนนี้ -->
          <div class="fin-kpi-card" style="--fin-accent:#15803d;">
            <div class="fin-kpi-head">
              <span>💰 เงินเข้าเดือนนี้</span>
              <i data-lucide="arrow-down-left"></i>
            </div>
            <div class="fin-kpi-amount is-positive">${esc(fmt(calc.effectiveIncomeTotal))}</div>
            <div class="fin-kpi-sub">
              ${calc.salaryCredited
                ? `เงินเดือนสุทธิ ${esc(fmt(calc.salaryCreditedAmount))}`
                : (slip.net > 0 ? `ประมาณการเงินเดือน ${esc(fmt(slip.net))}` : 'ยังไม่ได้ตั้งค่าสลิปเงินเดือน')}
              ${calc.extraIncomeTotal > 0 ? ` + รายรับอื่น ${esc(fmt(calc.extraIncomeTotal))}` : ''}
            </div>
            ${calc.salaryCredited ? `
              <span class="fin-kpi-pill is-ok">
                <i data-lucide="check-circle-2" style="width:12px;height:12px;"></i>
                บวกแล้ว (${esc(calc.payday.shortLabel)})
              </span>
            ` : `
              <div style="display:flex;align-items:center;gap:6px;flex-wrap:wrap;margin-top:2px;">
                <span class="fin-kpi-pill is-wait">
                  <i data-lucide="clock" style="width:12px;height:12px;"></i>
                  ${calc.daysToPayday > 0 ? `เข้า ${esc(calc.payday.shortLabel)} (อีก ${calc.daysToPayday} วัน)` : `รอบจ่าย ${esc(calc.payday.shortLabel)}`}
                </span>
                ${slip.net > 0 ? `
                  <button type="button" id="btnFinCreditSalaryNow" class="btn btn-ghost btn-sm" style="padding:2px 7px;font-size:0.72rem;color:#15803d;">
                    + บวกเข้าเลย
                  </button>
                ` : ''}
              </div>
            `}
          </div>

          <!-- KPI 2: ภาระบิล & รายจ่าย -->
          <div class="fin-kpi-card" style="--fin-accent:#be123c;">
            <div class="fin-kpi-head">
              <span>🧾 ภาระบิล &amp; รายจ่าย</span>
              <i data-lucide="receipt"></i>
            </div>
            <div class="fin-kpi-amount is-danger">${esc(fmt(calc.totalObligation))}</div>
            <div class="fin-kpi-sub">
              จ่ายแล้ว <strong>${esc(fmt(calc.totalPaidOut))}</strong> • รอจ่ายอีก <strong>${esc(fmt(calc.pendingBillsTotal))}</strong>
            </div>
            <div class="fin-kpi-sub">
              บิล/ผ่อน ${calc.pendingBills.length + calc.paidBills.length} รายการ • จ่ายด่วน ${calc.oneTimeExpenses.length} รายการ
            </div>
          </div>

          <!-- KPI 3: เงินเหลือใช้จริงสุทธิ -->
          <div class="fin-kpi-card" style="--fin-accent:${calc.netRemaining >= 0 ? '#1d4ed8' : '#dc2626'};">
            <div class="fin-kpi-head">
              <span>💵 ${calc.salaryCredited ? 'เงินเหลือใช้จริงสุทธิ' : 'คาดการณ์เหลือใช้สุทธิ'}</span>
              <i data-lucide="wallet"></i>
            </div>
            <div class="fin-kpi-amount ${calc.netRemaining >= 0 ? '' : 'is-danger'}">${esc(fmt(calc.netRemaining))}</div>
            <div class="fin-kpi-sub">
              ${calc.netRemaining > 0 && calc.daysToNextPayday > 0
                ? `เฉลี่ยใช้ได้วันละ <strong>${esc(fmt(Math.floor(calc.netRemaining / calc.daysToNextPayday)))}</strong> (อีก ${calc.daysToNextPayday} วันถึงรอบหน้า)`
                : (calc.netRemaining < 0 ? '⚠️ รายจ่ายเกินรายรับของเดือนนี้แล้ว' : 'หลังหักบิลและรายจ่ายทั้งหมดของเดือนนี้')}
            </div>
            <div class="fin-kpi-sub">
              🤖 บอทเตือนส่วนตัว: <strong>${botOn ? `เปิด (${esc(this._finBotChannelLabel(this._finData.botPrefs.channel))})` : 'ปิดอยู่'}</strong>
              <button type="button" id="btnFinQuickTestBot" class="fin-inline-test-btn" title="ทดสอบส่งสรุปการเงินเข้าแชตส่วนตัวทันที">
                <i data-lucide="send" style="width:11px;height:11px;"></i> ทดสอบส่ง
              </button>
            </div>
          </div>
        </div>

        <!-- 3. แถบปุ่มเพิ่มรายการด่วน -->
        <div class="fin-action-strip">
          <button type="button" id="btnFinAddBill" class="btn btn-primary btn-sm">
            <i data-lucide="plus"></i> เพิ่มบิล / ผ่อนของ
          </button>
          <button type="button" id="btnFinAddExpense" class="btn btn-outline btn-sm" style="color:#be123c;border-color:rgba(190,18,60,0.35);">
            <i data-lucide="minus-circle"></i> บันทึกจ่ายด่วน
          </button>
          <button type="button" id="btnFinAddIncome" class="btn btn-outline btn-sm" style="color:#15803d;border-color:rgba(21,128,61,0.35);">
            <i data-lucide="plus-circle"></i> เพิ่มรายรับพิเศษ
          </button>
          ${calc.salaryCredited ? `
            <button type="button" id="btnFinAdjustMonthSalary" class="btn btn-ghost btn-sm" style="margin-left:auto;font-size:0.78rem;">
              <i data-lucide="pencil"></i> ปรับยอดเงินเดือนรอบนี้
            </button>
          ` : ''}
        </div>

        <!-- ตัวกรองช่องทางชำระเงินแบบ Dynamic (แสดงเฉพาะช่องทางที่มีรายการจริง) -->
        ${channels.length > 1 ? `
          <div class="filter-pills" id="finChannelPills" style="margin:0;">
            <button type="button" class="filter-pill ${this._finChannelFilter === 'all' ? 'active' : ''}" data-fin-ch="all">
              ทุกช่องทาง (${allTrackable.length})
            </button>
            ${channels.map(ch => `
              <button type="button" class="filter-pill ${this._finChannelFilter === ch ? 'active' : ''}" data-fin-ch="${esc(ch)}">
                ${esc(ch)} (${chCounts.get(ch)})
              </button>
            `).join('')}
          </div>
        ` : ''}

        <!-- 4. โซนรายการบิลและผ่อนชำระที่ "รอจ่ายเดือนนี้" -->
        <section class="fin-section-card">
          <div class="fin-sec-head">
            <span class="fin-sec-title">
              <i data-lucide="clock-alert" style="color:#d97706;"></i>
              รอจ่ายเดือนนี้ (${visiblePending.length} รายการ)
            </span>
            <span class="badge badge-warning">รวม ${esc(fmt(visiblePending.reduce((s, b) => s + b.amount, 0)))}</span>
          </div>

          ${visiblePending.length === 0 ? `
            <div class="text-xs text-muted" style="text-align:center;padding:16px 8px;">
              ${this._finData.bills.length === 0
                ? 'ยังไม่มีรายการผ่อนของหรือบิลประจำเดือน — กด "+ เพิ่มบิล / ผ่อนของ" เพื่อเริ่มต้นได้เลย'
                : '🎉 เคลียร์รายการรอจ่ายของเดือนนี้ครบหมดแล้ว!'}
            </div>
          ` : `
            <div class="fin-bill-list">
              ${visiblePending.map(b => this._renderPendingBillRowHtml(b, ym, hide, esc)).join('')}
            </div>
          `}
        </section>

        <!-- 5. โซน "จ่ายและหักยอดแล้ว" + รายจ่ายด่วน + รายรับพิเศษ -->
        <section class="fin-section-card">
          <div class="fin-sec-head">
            <span class="fin-sec-title">
              <i data-lucide="check-circle-2" style="color:#15803d;"></i>
              รายการเคลื่อนไหวเดือนนี้ (จ่ายแล้ว ${visiblePaidBills.length + visibleExpenses.length} • รายรับพิเศษ ${calc.extraIncomes.length})
            </span>
            <span class="badge badge-success">จ่ายออกแล้ว ${esc(fmt(calc.totalPaidOut))}</span>
          </div>

          ${(visiblePaidBills.length === 0 && visibleExpenses.length === 0 && calc.extraIncomes.length === 0) ? `
            <div class="text-xs text-muted" style="text-align:center;padding:12px 8px;">
              ยังไม่มีรายการที่กดจ่ายหรือรายรับ-รายจ่ายเพิ่มเติมในเดือนนี้
            </div>
          ` : `
            <div class="fin-bill-list">
              ${calc.extraIncomes.map(inc => `
                <div class="fin-bill-row is-paid" style="--bill-color:#16a34a;">
                  <span class="fin-bill-ico" style="background:rgba(22,163,74,0.12);color:#15803d;">
                    <i data-lucide="plus-circle"></i>
                  </span>
                  <div class="fin-bill-body">
                    <div class="fin-bill-title-row">
                      <span class="fin-bill-title">${esc(inc.title)}</span>
                      <span class="badge badge-success" style="font-size:0.68rem;">รายรับพิเศษ</span>
                    </div>
                    <div class="fin-bill-meta">
                      <span>วันที่ ${esc(NEXUS.UI.formatDateTH(inc.dateYmd))}</span>
                      ${inc.note ? `<span>• ${esc(inc.note)}</span>` : ''}
                    </div>
                  </div>
                  <div class="fin-bill-right">
                    <div class="fin-bill-amt is-inc">${esc(fmt(inc.amount, true))}</div>
                    <button type="button" class="btn-icon-sm" data-fin-del-exinc="${esc(inc.id)}" title="ลบรายรับนี้" style="color:var(--danger);">
                      <i data-lucide="trash-2"></i>
                    </button>
                  </div>
                </div>
              `).join('')}

              ${visiblePaidBills.map(pb => this._renderPaidBillRowHtml(pb, hide, esc)).join('')}

              ${visibleExpenses.map(exp => {
                const chMeta = this._finGetChannelMeta(exp.channel);
                return `
                  <div class="fin-bill-row is-paid" style="--bill-color:#94a3b8;">
                    <span class="fin-bill-ico" style="background:${chMeta.bg};color:${chMeta.color};">
                      <i data-lucide="${chMeta.icon}"></i>
                    </span>
                    <div class="fin-bill-body">
                      <div class="fin-bill-title-row">
                        <span class="fin-bill-title">${esc(exp.title)}</span>
                        <span class="badge badge-muted" style="font-size:0.68rem;">${esc(exp.channel)}</span>
                      </div>
                      <div class="fin-bill-meta">
                        <span>จ่ายด่วนวันที่ ${esc(NEXUS.UI.formatDateTH(exp.dateYmd))}</span>
                        ${exp.note ? `<span>• ${esc(exp.note)}</span>` : ''}
                      </div>
                    </div>
                    <div class="fin-bill-right">
                      <div class="fin-bill-amt is-exp">-${esc(fmt(exp.amount))}</div>
                      <button type="button" class="btn-icon-sm" data-fin-del-exp="${esc(exp.id)}" title="ลบรายจ่ายนี้" style="color:var(--danger);">
                        <i data-lucide="trash-2"></i>
                      </button>
                    </div>
                  </div>
                `;
              }).join('')}
            </div>
          `}
        </section>

        <!-- 6. รายการที่ผ่อนครบจบแล้ว (แสดงเฉพาะเมื่อมี) -->
        ${calc.completedInstallments.length > 0 ? `
          <section class="fin-section-card" style="background:var(--bg-subtle);">
            <div class="fin-sec-head" style="margin-bottom:8px;">
              <span class="fin-sec-title" style="font-size:0.86rem;">
                <i data-lucide="party-popper" style="color:#15803d;"></i>
                รายการที่ผ่อนครบจบแล้ว (${calc.completedInstallments.length})
              </span>
            </div>
            <div style="display:flex;flex-wrap:wrap;gap:7px;">
              ${calc.completedInstallments.map(b => `
                <div class="check-chip" style="padding:5px 10px;font-size:0.78rem;">
                  <span>✅ ${esc(b.title)} (${b.totalTerms}/${b.totalTerms} งวด)</span>
                  <button type="button" class="btn-icon-sm" data-fin-edit-bill="${esc(b.id)}" style="width:22px;height:22px;" title="แก้ไข"><i data-lucide="pencil" style="width:12px;height:12px;"></i></button>
                  <button type="button" class="btn-icon-sm" data-fin-del-bill="${esc(b.id)}" style="width:22px;height:22px;color:var(--danger);" title="ลบ"><i data-lucide="trash-2" style="width:12px;height:12px;"></i></button>
                </div>
              `).join('')}
            </div>
          </section>
        ` : ''}
      </div>
    `;
  },

  _renderPendingBillRowHtml(b, ym, hide, esc) {
    const chMeta = this._finGetChannelMeta(b.channel);
    const dueInfo = this._finGetDueStatus(ym, b.dueDay);
    const rowCls = dueInfo.daysLeft < 0 ? 'is-overdue' : (dueInfo.daysLeft <= 3 ? 'is-soon' : '');
    const isInst = b.type === 'installment';

    let instHtml = '';
    if (isInst) {
      const nextTerm = Math.min(b.totalTerms, b.paidTerms + 1);
      const pct = Math.min(100, Math.round((b.paidTerms / Math.max(1, b.totalTerms)) * 100));
      const remAfterThis = Math.max(0, b.totalTerms - nextTerm);
      const finishYm = this._finOffsetYm(ym, remAfterThis);
      const finishTxt = remAfterThis === 0 ? 'งวดสุดท้าย!' : `หมด ${this._finFormatYmShort(finishYm)}`;

      instHtml = `
        <div class="fin-term-bar-wrap">
          <div class="fin-term-track"><div class="fin-term-fill" style="width:${pct}%;"></div></div>
          <span class="text-xs text-muted" style="font-weight:600;">งวด ${nextTerm}/${b.totalTerms} • ${esc(finishTxt)}</span>
        </div>
      `;
    }

    return `
      <div class="fin-bill-row ${rowCls}" style="--bill-color:${chMeta.color};">
        <span class="fin-bill-ico" style="background:${chMeta.bg};color:${chMeta.color};">
          <i data-lucide="${chMeta.icon}"></i>
        </span>

        <div class="fin-bill-body">
          <div class="fin-bill-title-row">
            <span class="fin-bill-title">${esc(b.title)}</span>
            <span class="badge badge-muted" style="font-size:0.68rem;">${esc(b.channel)}</span>
            ${dueInfo.badgeText ? `<span class="badge ${dueInfo.badgeCls}" style="font-size:0.68rem;">${esc(dueInfo.badgeText)}</span>` : ''}
          </div>
          <div class="fin-bill-meta">
            <span>ครบกำหนด ${esc(dueInfo.dueLabel)}</span>
            ${b.variableAmount ? `<span>• ยอดปรับตามบิลจริง</span>` : ''}
            ${b.refCode ? `
              <button type="button" class="spotlight-chip" data-fin-copy-ref="${esc(b.refCode)}" style="padding:1px 7px;font-size:0.7rem;" title="คลิกเพื่อคัดลอก Ref">
                Ref: ${esc(b.refCode)} 📋
              </button>
            ` : ''}
            ${b.note ? `<span>• ${esc(b.note)}</span>` : ''}
          </div>
          ${instHtml}
        </div>

        <div class="fin-bill-right">
          <div class="fin-bill-amt">${esc(this._finFmtMoney(b.amount, hide))}</div>
          <div class="fin-bill-btns">
            <button type="button" class="btn btn-primary btn-sm" data-fin-pay-bill="${esc(b.id)}" style="font-size:0.76rem;padding:5px 10px;">
              <i data-lucide="check"></i> จ่าย &amp; หักยอด
            </button>
            <button type="button" class="btn-icon-sm" data-fin-edit-bill="${esc(b.id)}" title="แก้ไขรายการ"><i data-lucide="pencil"></i></button>
            <button type="button" class="btn-icon-sm" data-fin-del-bill="${esc(b.id)}" title="ลบรายการ" style="color:var(--danger);"><i data-lucide="trash-2"></i></button>
          </div>
        </div>
      </div>
    `;
  },

  _renderPaidBillRowHtml(pb, hide, esc) {
    const chMeta = this._finGetChannelMeta(pb.channel);
    const termBadge = pb.type === 'installment' && pb.termNo
      ? `<span class="badge badge-navy" style="font-size:0.68rem;">งวด ${pb.termNo}/${pb.totalTerms}</span>`
      : '';

    return `
      <div class="fin-bill-row is-paid" style="--bill-color:#16a34a;">
        <span class="fin-bill-ico" style="background:rgba(22,163,74,0.12);color:#15803d;">
          <i data-lucide="check-circle-2"></i>
        </span>

        <div class="fin-bill-body">
          <div class="fin-bill-title-row">
            <span class="fin-bill-title">${esc(pb.title)}</span>
            <span class="badge badge-muted" style="font-size:0.68rem;">${esc(pb.channel)}</span>
            ${termBadge}
          </div>
          <div class="fin-bill-meta">
            <span>จ่ายแล้วเมื่อ ${esc(NEXUS.UI.formatDateTH(pb.paidAt))}</span>
          </div>
        </div>

        <div class="fin-bill-right">
          <div class="fin-bill-amt is-exp">-${esc(this._finFmtMoney(pb.paidAmount, hide))}</div>
          <div class="fin-bill-btns">
            <button type="button" class="btn btn-outline btn-sm" data-fin-unpay-bill="${esc(pb.id)}" style="font-size:0.72rem;padding:3px 8px;" title="ยกเลิกสถานะจ่ายแล้ว">
              <i data-lucide="rotate-ccw"></i> เลิกจ่าย
            </button>
            <button type="button" class="btn-icon-sm" data-fin-edit-bill="${esc(pb.id)}" title="แก้ไขรายการ"><i data-lucide="pencil"></i></button>
          </div>
        </div>
      </div>
    `;
  },

  /* ==================== 3. Event Binding ของแท็บการเงิน ==================== */

  _bindFinanceTabEvents(el) {
    const ym = this._finSelectedYm || this._finCurrentYm();

    const bind = (sel, fn) => {
      const node = el.querySelector(sel);
      if (node) node.addEventListener('click', fn);
    };

    bind('#btnFinPrevMonth', () => {
      this._finSelectedYm = this._finOffsetYm(ym, -1);
      this.render();
    });
    bind('#btnFinNextMonth', () => {
      this._finSelectedYm = this._finOffsetYm(ym, 1);
      this.render();
    });
    bind('#btnFinThisMonth', () => {
      this._finSelectedYm = this._finCurrentYm();
      this.render();
    });
    bind('#btnFinToggleHide', () => {
      this._finHideNumbers = !this._finHideNumbers;
      this.render();
    });
    bind('#btnFinCopySummary', () => this._copyFinanceSummary(ym));
    bind('#btnFinSettings', () => this.openFinanceSettingsModal());
    bind('#btnFinOnboardSetup', () => this.openFinanceSettingsModal());
    bind('#btnFinAddBill', () => this.openFinanceBillModal(null));
    bind('#btnFinAddExpense', () => this.openFinanceQuickEntryModal('expense'));
    bind('#btnFinAddIncome', () => this.openFinanceQuickEntryModal('income'));
    bind('#btnFinCreditSalaryNow', () => this._creditSalaryManually(ym));
    bind('#btnFinAdjustMonthSalary', () => this._openAdjustMonthSalaryModal(ym));
    bind('#btnFinQuickTestBot', () => {
      const btn = el.querySelector('#btnFinQuickTestBot');
      const ch = (this._finData && this._finData.botPrefs && this._finData.botPrefs.channel) || 'telegram';
      this._testSendFinanceBotAlert(ch, btn, null);
    });

    // ตัวกรองช่องทางชำระเงินแบบ Dynamic
    el.querySelectorAll('#finChannelPills [data-fin-ch]').forEach(pill => {
      pill.addEventListener('click', () => {
        this._finChannelFilter = pill.getAttribute('data-fin-ch') || 'all';
        this.render();
      });
    });

    // คัดลอกเลข Ref บิล
    el.querySelectorAll('[data-fin-copy-ref]').forEach(btn => {
      btn.addEventListener('click', () => {
        const ref = btn.getAttribute('data-fin-copy-ref') || '';
        NEXUS.UI.copyText(ref, `คัดลอก Ref: ${ref} แล้ว`);
      });
    });

    // จ่ายบิล & หักยอด
    el.querySelectorAll('[data-fin-pay-bill]').forEach(btn => {
      btn.addEventListener('click', () => {
        const bill = this._finData.bills.find(b => b.id === btn.getAttribute('data-fin-pay-bill'));
        if (!bill) return;
        if (bill.variableAmount) {
          this._openPayVariableBillModal(bill, ym);
        } else {
          this._markBillPaid(bill, ym, bill.amount);
        }
      });
    });

    // ยกเลิกจ่ายบิล
    el.querySelectorAll('[data-fin-unpay-bill]').forEach(btn => {
      btn.addEventListener('click', () => {
        const billId = btn.getAttribute('data-fin-unpay-bill');
        this._unmarkBillPaid(billId, ym);
      });
    });

    // แก้ไข / ลบบิล
    el.querySelectorAll('[data-fin-edit-bill]').forEach(btn => {
      btn.addEventListener('click', () => {
        const bill = this._finData.bills.find(b => b.id === btn.getAttribute('data-fin-edit-bill'));
        if (bill) this.openFinanceBillModal(bill);
      });
    });

    el.querySelectorAll('[data-fin-del-bill]').forEach(btn => {
      btn.addEventListener('click', () => {
        const bill = this._finData.bills.find(b => b.id === btn.getAttribute('data-fin-del-bill'));
        if (bill) this._confirmDeleteFinanceBill(bill);
      });
    });

    // ลบรายจ่ายด่วน / รายรับพิเศษ
    el.querySelectorAll('[data-fin-del-exp]').forEach(btn => {
      btn.addEventListener('click', async () => {
        const expId = btn.getAttribute('data-fin-del-exp');
        const mRec = this._finEnsureMonthRecord(ym);
        mRec.oneTimeExpenses = (mRec.oneTimeExpenses || []).filter(x => x.id !== expId);
        await this._saveFinanceData();
        this.render();
        NEXUS.UI.toast('ลบรายจ่ายแล้ว', 'info');
      });
    });

    el.querySelectorAll('[data-fin-del-exinc]').forEach(btn => {
      btn.addEventListener('click', async () => {
        const incId = btn.getAttribute('data-fin-del-exinc');
        const mRec = this._finEnsureMonthRecord(ym);
        mRec.extraIncomes = (mRec.extraIncomes || []).filter(x => x.id !== incId);
        await this._saveFinanceData();
        this.render();
        NEXUS.UI.toast('ลบรายรับพิเศษแล้ว', 'info');
      });
    });
  },

  /* ==================== 4. Actions: จ่ายบิล, เลิกจ่าย, บวกเงินเดือน ==================== */

  async _markBillPaid(bill, ym, actualAmount) {
    const amt = Math.max(0, Number(actualAmount || 0));
    const mRec = this._finEnsureMonthRecord(ym);
    if (!mRec.paidBills) mRec.paidBills = {};
    if (mRec.paidBills[bill.id]) return;

    let termNo = 0;
    if (bill.type === 'installment') {
      bill.paidTerms = Math.min(bill.totalTerms, Number(bill.paidTerms || 0) + 1);
      termNo = bill.paidTerms;
    }

    mRec.paidBills[bill.id] = {
      paidAt: new Date().toISOString(),
      amount: amt,
      termNo
    };

    await this._saveFinanceData();
    this.render();
    NEXUS.UI.toast(
      bill.type === 'installment'
        ? `จ่าย "${bill.title}" งวด ${termNo}/${bill.totalTerms} (-฿${this._finNum(amt)}) แล้ว`
        : `จ่าย "${bill.title}" (-฿${this._finNum(amt)}) แล้ว`,
      'success'
    );
  },

  async _unmarkBillPaid(billId, ym) {
    const mRec = this._finEnsureMonthRecord(ym);
    if (!mRec.paidBills || !mRec.paidBills[billId]) return;

    const bill = this._finData.bills.find(b => b.id === billId);
    if (bill && bill.type === 'installment' && bill.paidTerms > 0) {
      bill.paidTerms = Math.max(0, Number(bill.paidTerms) - 1);
    }

    delete mRec.paidBills[billId];
    await this._saveFinanceData();
    this.render();
    NEXUS.UI.toast('ย้ายกลับไปเป็นรายการรอจ่ายแล้ว', 'info');
  },

  _openPayVariableBillModal(bill, ym) {
    const esc = NEXUS.UI.escapeHtml;
    const bodyHtml = `
      <form id="finVarPayForm" class="auth-form">
        <div class="form-group">
          <label for="finVarPayAmt">ระบุยอดจริงที่ชำระสำหรับ "${esc(bill.title)}" (${esc(this._finFormatYmShort(ym))})</label>
          <input type="number" id="finVarPayAmt" step="0.01" min="0" value="${Number(bill.amount || 0)}" required />
          <span class="form-hint">ยอดประมาณการเดิม: ฿${esc(this._finNum(bill.amount))}</span>
        </div>
      </form>
    `;
    const footerHtml = `
      <button type="button" class="btn btn-outline" onclick="NEXUS.UI.closeModal()">ยกเลิก</button>
      <button type="button" id="btnFinConfirmVarPay" class="btn btn-primary">
        <i data-lucide="check"></i> ยืนยันจ่าย &amp; หักยอด
      </button>
    `;

    NEXUS.UI.openModal('ยืนยันยอดชำระบิล', bodyHtml, footerHtml);

    const submit = async () => {
      const val = Number((document.getElementById('finVarPayAmt') || {}).value || 0);
      NEXUS.UI.closeModal();
      await this._markBillPaid(bill, ym, val);
    };

    const form = document.getElementById('finVarPayForm');
    if (form) form.addEventListener('submit', (e) => { e.preventDefault(); submit(); });
    const btn = document.getElementById('btnFinConfirmVarPay');
    if (btn) btn.addEventListener('click', submit);
  },

  async _creditSalaryManually(ym) {
    const slip = this._calcSalarySlipTotals();
    if (slip.net <= 0) {
      this.openFinanceSettingsModal();
      return;
    }
    const payday = this._finGetPaydayForYm(ym);
    const mRec = this._finEnsureMonthRecord(ym);
    mRec.salaryCredited = true;
    mRec.salarySkipped = false;
    mRec.salaryAmount = slip.net;
    mRec.salaryCreditedAt = new Date().toISOString();
    mRec.salaryPaydayYmd = payday.ymd;

    await this._saveFinanceData();
    this.render();
    NEXUS.UI.toast(`บวกเงินเดือนรอบ ${this._finFormatYmShort(ym)} (+฿${this._finNum(slip.net)}) แล้ว`, 'success');
  },

  _openAdjustMonthSalaryModal(ym) {
    const esc = NEXUS.UI.escapeHtml;
    const mRec = this._finEnsureMonthRecord(ym);
    const slip = this._calcSalarySlipTotals();
    const curAmt = Number(mRec.salaryAmount != null ? mRec.salaryAmount : slip.net);

    const bodyHtml = `
      <form id="finAdjSalForm" class="auth-form">
        <div class="form-group">
          <label for="finAdjSalAmt">ยอดเงินเดือนรับจริงเฉพาะรอบ ${esc(this._finFormatYmFull(ym))} (บาท)</label>
          <input type="number" id="finAdjSalAmt" step="0.01" min="0" value="${curAmt}" required />
          <span class="form-hint">การปรับที่นี่มีผลเฉพาะเดือนนี้เท่านั้น ไม่เปลี่ยนฐานสลิปเงินเดือนมาตรฐาน (฿${esc(this._finNum(slip.net))})</span>
        </div>
      </form>
    `;
    const footerHtml = `
      <button type="button" id="btnFinResetMonthSal" class="btn btn-danger btn-sm" style="margin-right:auto;">ยกเลิกการบวกเดือนนี้</button>
      <button type="button" class="btn btn-outline" onclick="NEXUS.UI.closeModal()">ปิด</button>
      <button type="button" id="btnFinSaveMonthSal" class="btn btn-primary"><i data-lucide="save"></i> บันทึกยอด</button>
    `;

    NEXUS.UI.openModal('ปรับยอดเงินเดือนรับจริงประจำเดือน', bodyHtml, footerHtml);

    const save = async () => {
      const val = Math.max(0, Number((document.getElementById('finAdjSalAmt') || {}).value || 0));
      mRec.salaryCredited = true;
      mRec.salarySkipped = false;
      mRec.salaryAmount = val;
      await this._saveFinanceData();
      NEXUS.UI.closeModal();
      this.render();
      NEXUS.UI.toast('อัปเดตยอดเงินเดือนรอบนี้แล้ว', 'success');
    };

    const form = document.getElementById('finAdjSalForm');
    if (form) form.addEventListener('submit', (e) => { e.preventDefault(); save(); });
    const btnSave = document.getElementById('btnFinSaveMonthSal');
    if (btnSave) btnSave.addEventListener('click', save);

    const btnReset = document.getElementById('btnFinResetMonthSal');
    if (btnReset) {
      btnReset.addEventListener('click', async () => {
        mRec.salaryCredited = false;
        mRec.salarySkipped = true;
        await this._saveFinanceData();
        NEXUS.UI.closeModal();
        this.render();
        NEXUS.UI.toast('ยกเลิกการบวกเงินเดือนรอบนี้แล้ว', 'info');
      });
    }
  },

  /* ==================== 5. Modal ตั้งค่าสลิปเงินเดือนตำรวจ & บอทแจ้งเตือน ==================== */

  openFinanceSettingsModal() {
    if (!this._finData) this._initFinanceData();
    const esc = NEXUS.UI.escapeHtml;
    const sc = this._finData.salaryConfig;
    const bp = this._finData.botPrefs;

    let draftIncomes = sc.incomes.map(x => Object.assign({}, x));
    let draftDeductions = sc.deductions.map(x => Object.assign({}, x));

    const bodyHtml = `
      <form id="finSettingsForm" class="auth-form">
        <!-- โซน 1: รายรับประจำเดือน -->
        <div class="card" style="padding:12px 14px;background:var(--bg-subtle);">
          <div style="display:flex;align-items:center;justify-content:space-between;gap:8px;margin-bottom:6px;">
            <strong class="text-sm" style="color:#15803d;">➕ รายรับประจำหน้าสลิป (บาท/เดือน)</strong>
            <button type="button" id="btnFinAddSlipInc" class="btn btn-outline btn-sm" style="font-size:0.74rem;padding:3px 9px;">+ เพิ่มรายการรับ</button>
          </div>
          <div id="finSlipIncHost" class="fin-slip-list"></div>
        </div>

        <!-- โซน 2: รายการหักหน้าสลิป -->
        <div class="card" style="padding:12px 14px;background:var(--bg-subtle);">
          <div style="display:flex;align-items:center;justify-content:space-between;gap:8px;margin-bottom:6px;">
            <strong class="text-sm" style="color:#be123c;">➖ รายการหักหน้าสลิป (กบข. / สหกรณ์ / ภาษี / ฌาปนกิจ)</strong>
            <button type="button" id="btnFinAddSlipDed" class="btn btn-outline btn-sm" style="font-size:0.74rem;padding:3px 9px;">+ เพิ่มรายการหัก</button>
          </div>
          <div id="finSlipDedHost" class="fin-slip-list"></div>
        </div>

        <!-- สรุปยอดรับสุทธิ Live -->
        <div id="finSlipLiveSummary" style="padding:11px 14px;border-radius:11px;background:linear-gradient(135deg,#091733,#0f2544);color:#fff;display:flex;align-items:center;justify-content:space-between;flex-wrap:wrap;gap:8px;"></div>

        <label class="check-chip" style="padding:8px 12px;">
          <input type="checkbox" id="finAutoCreditChk" ${sc.autoCreditEnabled ? 'checked' : ''} />
          <span><strong>บวกเงินเดือนรับสุทธิเข้าอัตโนมัติ</strong> เมื่อถึงวันเงินเดือนออกของกรมบัญชีกลาง (รับ 1 รอบ/เดือน)</span>
        </label>

        <hr style="border:none;border-top:1px dashed var(--border-color);margin:2px 0;" />

        <!-- โซน 3: ตั้งค่าบอทแจ้งเตือนส่วนตัว (เชื่อมต่อกับเฟส 3) -->
        <div class="card" style="padding:12px 14px;background:var(--bg-subtle);display:flex;flex-direction:column;gap:10px;">
          <div style="display:flex;align-items:center;justify-content:space-between;gap:8px;flex-wrap:wrap;">
            <strong class="text-sm">🤖 ตั้งค่าบอทแจ้งเตือนการเงินส่วนตัว (DM เท่านั้น)</strong>
            <label class="check-chip" style="padding:3px 9px;font-size:0.76rem;">
              <input type="checkbox" id="finBotEnabled" ${bp.enabled ? 'checked' : ''} />
              <span>เปิดใช้งานบอทแจ้งเตือน</span>
            </label>
          </div>

          <div class="form-row">
            <div class="form-group" style="margin-bottom:0;">
              <label for="finBotChannel">ช่องทางรับแจ้งเตือนส่วนตัว</label>
              <select id="finBotChannel">
                <option value="telegram"${bp.channel === 'telegram' ? ' selected' : ''}>Telegram (แชตส่วนตัว)</option>
                <option value="line"${bp.channel === 'line' ? ' selected' : ''}>LINE OA (แชตส่วนตัว)</option>
                <option value="both"${bp.channel === 'both' ? ' selected' : ''}>ทั้ง Telegram และ LINE</option>
              </select>
            </div>

            <div class="form-group" style="margin-bottom:0;">
              <label for="finBotPreDays">เตือนก่อนครบกำหนดบิล</label>
              <select id="finBotPreDays">
                <option value="3"${bp.notifyPreDueDays === 3 ? ' selected' : ''}>ล่วงหน้า 3 วัน (แนะนำ)</option>
                <option value="1"${bp.notifyPreDueDays === 1 ? ' selected' : ''}>ล่วงหน้า 1 วัน</option>
                <option value="5"${bp.notifyPreDueDays === 5 ? ' selected' : ''}>ล่วงหน้า 5 วัน</option>
                <option value="0"${bp.notifyPreDueDays === 0 ? ' selected' : ''}>ไม่เตือนล่วงหน้า</option>
              </select>
            </div>
          </div>

          <div style="display:flex;gap:8px;flex-wrap:wrap;">
            <label class="check-chip" style="padding:4px 10px;font-size:0.78rem;">
              <input type="checkbox" id="finBotPayday" ${bp.notifyPayday ? 'checked' : ''} />
              <span>สรุปยอดเช้าวันเงินเดือนออก (08:00 น.)</span>
            </label>
            <label class="check-chip" style="padding:4px 10px;font-size:0.78rem;">
              <input type="checkbox" id="finBotDueToday" ${bp.notifyDueToday ? 'checked' : ''} />
              <span>เตือนซ้ำเช้าวันครบกำหนดบิล</span>
            </label>
          </div>

          <div class="fin-bot-test-bar">
            <span class="text-xs text-muted" style="flex:1;min-width:190px;">
              บันทึกค่าล่าสุดลง Google Sheets และส่งสรุปเข้าแชตส่วนตัว (DM เท่านั้น ไม่ส่งเข้ากลุ่ม)
            </span>
            <button type="button" id="btnFinTestBotAlert" class="btn btn-gold btn-sm" style="white-space:nowrap;">
              <i data-lucide="send"></i> ทดสอบส่งแจ้งเตือนเข้าบอทตอนนี้
            </button>
          </div>
          <div id="finBotTestStatus" class="fin-bot-test-status hidden" role="status"></div>
        </div>
      </form>
    `;

    const footerHtml = `
      <button type="button" class="btn btn-outline" onclick="NEXUS.UI.closeModal()">ยกเลิก</button>
      <button type="button" id="btnFinSaveSettings" class="btn btn-primary">
        <i data-lucide="save"></i> บันทึกสลิปและการตั้งค่า
      </button>
    `;

    NEXUS.UI.openModal('ตั้งค่าสลิปเงินเดือนตำรวจ & บอทแจ้งเตือน', bodyHtml, footerHtml, { large: true });

    const renderSlipRows = () => {
      const incHost = document.getElementById('finSlipIncHost');
      const dedHost = document.getElementById('finSlipDedHost');

      if (incHost) {
        incHost.innerHTML = draftIncomes.map((it, idx) => `
          <div class="fin-slip-row">
            <input type="text" data-slip-inc-lbl="${idx}" value="${esc(it.label)}" placeholder="เช่น เงินเดือน, ค่าเช่าบ้าน" />
            <input type="number" data-slip-inc-amt="${idx}" step="0.01" min="0" value="${Number(it.amount || 0)}" placeholder="0" />
            <button type="button" class="btn-icon-sm" data-slip-inc-rm="${idx}" ${draftIncomes.length <= 1 ? 'disabled' : ''} style="color:var(--danger);"><i data-lucide="x"></i></button>
          </div>
        `).join('');
      }

      if (dedHost) {
        dedHost.innerHTML = draftDeductions.length === 0
          ? `<div class="text-xs text-muted">ไม่มีรายการหักหน้าสลิป</div>`
          : draftDeductions.map((it, idx) => `
              <div class="fin-slip-row">
                <input type="text" data-slip-ded-lbl="${idx}" value="${esc(it.label)}" placeholder="เช่น กบข., สหกรณ์, ภาษี" />
                <input type="number" data-slip-ded-amt="${idx}" step="0.01" min="0" value="${Number(it.amount || 0)}" placeholder="0" />
                <button type="button" class="btn-icon-sm" data-slip-ded-rm="${idx}" style="color:var(--danger);"><i data-lucide="x"></i></button>
              </div>
            `).join('');
      }

      // ผูก event อัปเดตตัวเลข Live
      const bindRowList = (host, arr, prefix) => {
        if (!host) return;
        host.querySelectorAll(`[data-slip-${prefix}-lbl]`).forEach(inp => {
          inp.addEventListener('input', () => {
            const i = Number(inp.getAttribute(`data-slip-${prefix}-lbl`));
            if (arr[i]) arr[i].label = inp.value;
          });
        });
        host.querySelectorAll(`[data-slip-${prefix}-amt]`).forEach(inp => {
          inp.addEventListener('input', () => {
            const i = Number(inp.getAttribute(`data-slip-${prefix}-amt`));
            if (arr[i]) arr[i].amount = Math.max(0, Number(inp.value || 0));
            updateLiveSummary();
          });
        });
        host.querySelectorAll(`[data-slip-${prefix}-rm]`).forEach(btn => {
          btn.addEventListener('click', () => {
            arr.splice(Number(btn.getAttribute(`data-slip-${prefix}-rm`)), 1);
            renderSlipRows();
          });
        });
        if (window.lucide) window.lucide.createIcons({ nodes: [host] });
      };

      bindRowList(incHost, draftIncomes, 'inc');
      bindRowList(dedHost, draftDeductions, 'ded');
      updateLiveSummary();
    };

    const updateLiveSummary = () => {
      const box = document.getElementById('finSlipLiveSummary');
      if (!box) return;
      const totInc = draftIncomes.reduce((s, x) => s + Math.max(0, Number(x.amount || 0)), 0);
      const totDed = draftDeductions.reduce((s, x) => s + Math.max(0, Number(x.amount || 0)), 0);
      const net = Math.max(0, totInc - totDed);

      box.innerHTML = `
        <div class="text-xs" style="color:#cbd5e1;">
          รายรับรวม ฿${this._finNum(totInc)} &nbsp;−&nbsp; หักหน้าสลิป ฿${this._finNum(totDed)}
        </div>
        <div style="font-size:1.08rem;font-weight:800;color:#fde68a;">
          รับสุทธิเข้าบัญชี: ฿${this._finNum(net)} / เดือน
        </div>
      `;
    };

    const btnAddInc = document.getElementById('btnFinAddSlipInc');
    if (btnAddInc) {
      btnAddInc.addEventListener('click', () => {
        draftIncomes.push({ id: 'inc_' + Date.now(), label: '', amount: 0 });
        renderSlipRows();
      });
    }

    const btnAddDed = document.getElementById('btnFinAddSlipDed');
    if (btnAddDed) {
      btnAddDed.addEventListener('click', () => {
        draftDeductions.push({ id: 'ded_' + Date.now(), label: '', amount: 0 });
        renderSlipRows();
      });
    }

    renderSlipRows();

    const applyDraftToFinanceData = () => {
      this._finData.salaryConfig = {
        autoCreditEnabled: Boolean((document.getElementById('finAutoCreditChk') || {}).checked),
        incomes: draftIncomes
          .filter(x => String(x.label || '').trim() || Number(x.amount || 0) > 0)
          .map((x, i) => ({ id: x.id || ('inc_' + i), label: String(x.label || '').trim() || 'รายรับ', amount: Math.max(0, Number(x.amount || 0)) })),
        deductions: draftDeductions
          .filter(x => String(x.label || '').trim() || Number(x.amount || 0) > 0)
          .map((x, i) => ({ id: x.id || ('ded_' + i), label: String(x.label || '').trim() || 'รายการหัก', amount: Math.max(0, Number(x.amount || 0)) }))
      };

      if (this._finData.salaryConfig.incomes.length === 0) {
        this._finData.salaryConfig.incomes = [{ id: 'inc_base', label: 'เงินเดือนพื้นฐาน', amount: 0 }];
      }

      const preDaysEl = document.getElementById('finBotPreDays');
      const rawPreDays = preDaysEl ? Number(preDaysEl.value) : 3;

      this._finData.botPrefs = {
        enabled: Boolean((document.getElementById('finBotEnabled') || {}).checked),
        channel: (document.getElementById('finBotChannel') || {}).value || 'telegram',
        notifyPayday: Boolean((document.getElementById('finBotPayday') || {}).checked),
        notifyPreDueDays: Number.isFinite(rawPreDays) ? rawPreDays : 3,
        notifyDueToday: Boolean((document.getElementById('finBotDueToday') || {}).checked)
      };

      this._checkAutoCreditCurrentSalary();
    };

    const saveSettings = async () => {
      applyDraftToFinanceData();
      NEXUS.UI.showLoading('กำลังบันทึกสลิปเงินเดือนและการตั้งค่า...');
      try {
        await this._saveFinanceData();
        NEXUS.UI.closeModal();
        this.render();
        NEXUS.UI.toast('บันทึกสลิปเงินเดือนและการตั้งค่าบอทเรียบร้อยแล้ว', 'success');
      } finally {
        NEXUS.UI.hideLoading();
      }
    };

    const btnTestBot = document.getElementById('btnFinTestBotAlert');
    if (btnTestBot) {
      btnTestBot.addEventListener('click', async () => {
        if (this._finTestingBot) return;
        const statusEl = document.getElementById('finBotTestStatus');
        applyDraftToFinanceData();
        const selectedChannel = (this._finData.botPrefs && this._finData.botPrefs.channel) || 'telegram';

        if (statusEl) {
          statusEl.className = 'fin-bot-test-status';
          statusEl.textContent = 'กำลังบันทึกค่าล่าสุดและส่งข้อความทดสอบเข้าบอท...';
          statusEl.classList.remove('hidden');
        }

        // บันทึกค่าสลิปและการตั้งค่าบอทล่าสุดขึ้น Google Sheets ก่อน เพื่อให้ฝั่ง Apps Script คำนวณจากยอดปัจจุบันทันที
        await this._saveFinanceData(true);
        await this._testSendFinanceBotAlert(selectedChannel, btnTestBot, statusEl);
      });
    }

    const form = document.getElementById('finSettingsForm');
    if (form) form.addEventListener('submit', (e) => { e.preventDefault(); saveSettings(); });
    const btnSave = document.getElementById('btnFinSaveSettings');
    if (btnSave) btnSave.addEventListener('click', saveSettings);
  },

  /**
   * เรียก API finance_test_alert (16_Service_FinanceBot.gs) เพื่อทดสอบส่งข้อความการเงินเข้าแชตส่วนตัว
   */
  async _testSendFinanceBotAlert(channel, btnEl = null, statusEl = null) {
    if (this._finTestingBot) return;
    if (NEXUS.AUTH && typeof NEXUS.AUTH.isImpersonating === 'function' && NEXUS.AUTH.isImpersonating()) {
      return NEXUS.UI.toast('ไม่สามารถทดสอบส่งแจ้งเตือนการเงินในโหมดจำลองมุมมองได้', 'error');
    }

    const esc = NEXUS.UI.escapeHtml;
    const origHtml = btnEl ? btnEl.innerHTML : '';
    const targetChannel = ['telegram', 'line', 'both'].includes(channel) ? channel : 'telegram';
    this._finTestingBot = true;

    if (btnEl) {
      btnEl.disabled = true;
      btnEl.innerHTML = `<i data-lucide="loader-2"></i> กำลังส่งทดสอบ...`;
      if (window.lucide) window.lucide.createIcons({ nodes: [btnEl] });
    }

    try {
      NEXUS.UI.showLoading(`กำลังส่งข้อความทดสอบเข้า ${this._finBotChannelLabel(targetChannel)}...`);
      const res = await this.callApi('finance_test_alert', { channel: targetChannel });
      const sentList = Array.isArray(res && res.sentChannels) ? res.sentChannels : [];
      const warnings = Array.isArray(res && res.warnings) ? res.warnings : [];
      const sentLabel = sentList.length > 0 ? sentList.join(' + ') : this._finBotChannelLabel(targetChannel);

      if (warnings.length > 0) {
        if (statusEl) {
          statusEl.className = 'fin-bot-test-status is-warn';
          statusEl.innerHTML = `✅ ส่งสำเร็จทาง <strong>${esc(sentLabel)}</strong> แล้ว • ⚠️ บางช่องทางแจ้งเตือน: ${esc(warnings.join(' | '))}`;
          statusEl.classList.remove('hidden');
        }
        NEXUS.UI.toast(`ส่งทดสอบเข้า ${sentLabel} สำเร็จ (มีคำเตือนบางช่องทาง)`, 'warning');
      } else {
        if (statusEl) {
          statusEl.className = 'fin-bot-test-status is-ok';
          statusEl.innerHTML = `✅ ส่งข้อความทดสอบเข้า <strong>${esc(sentLabel)} (แชตส่วนตัว)</strong> เรียบร้อยแล้ว กรุณาตรวจสอบแชตของคุณ`;
          statusEl.classList.remove('hidden');
        }
        NEXUS.UI.toast(`ส่งสรุปการเงินทดสอบเข้า ${sentLabel} แล้ว`, 'success');
      }
    } catch (err) {
      const msg = String(err && err.message ? err.message : err);
      if (statusEl) {
        statusEl.className = 'fin-bot-test-status is-err';
        statusEl.innerHTML = `❌ ส่งทดสอบไม่สำเร็จ: ${esc(msg)}`;
        statusEl.classList.remove('hidden');
      }
      NEXUS.UI.toast(msg || 'ทดสอบส่งแจ้งเตือนไม่สำเร็จ', 'error');
    } finally {
      this._finTestingBot = false;
      if (btnEl) {
        btnEl.disabled = false;
        btnEl.innerHTML = origHtml;
        if (window.lucide) window.lucide.createIcons({ nodes: [btnEl] });
      }
      NEXUS.UI.hideLoading();
    }
  },

  /* ==================== 6. Modal เพิ่ม / แก้ไข บิลประจำเดือน & รายการผ่อนชำระ ==================== */

  openFinanceBillModal(editBill = null) {
    if (!this._finData) this._initFinanceData();
    const isEdit = Boolean(editBill);
    const esc = NEXUS.UI.escapeHtml;

    const initType = isEdit ? editBill.type : 'installment';
    const initCh = isEdit ? editBill.channel : 'SPayLater';

    // รวมช่องทางแนะนำ + ช่องทางเดิมที่ผู้ใช้เคยสร้างไว้
    const chSet = new Set(this.FIN_CHANNEL_PRESETS.map(p => p.key));
    this._finData.bills.forEach(b => { if (b.channel) chSet.add(b.channel); });
    const allChannels = Array.from(chSet);
    const isNewCh = Boolean(initCh) && !allChannels.includes(initCh);

    const bodyHtml = `
      <form id="finBillForm" class="auth-form">
        <div class="tabs-bar" id="finBillTypeTabs" style="margin-bottom:4px;">
          <button type="button" class="tab-btn ${initType === 'installment' ? 'active' : ''}" data-fb-type="installment">
            <i data-lucide="layers"></i> ผ่อนเป็นงวด (Installment)
          </button>
          <button type="button" class="tab-btn ${initType === 'recurring' ? 'active' : ''}" data-fb-type="recurring">
            <i data-lucide="repeat"></i> บิลประจำเดือน (Recurring)
          </button>
        </div>
        <input type="hidden" id="fbTypeVal" value="${initType}" />

        <div class="form-group">
          <label for="fbTitle">ชื่อรายการ <span style="color:var(--danger);">*</span></label>
          <input type="text" id="fbTitle" value="${isEdit ? esc(editBill.title) : ''}" placeholder="เช่น ผ่อน iPad, ผ่อนของใช้ SPayLater, ค่าไฟฟ้าบ้าน, ค่ามือถือ AIS" required />
        </div>

        <!-- ช่องทางชำระเงิน (แตะเลือก 1 คลิก หรือกด + พิมพ์เพิ่มเอง) -->
        <div class="form-group">
          <label>ช่องทางชำระเงิน</label>
          <div class="fin-ch-chips" id="fbChannelChips">
            ${allChannels.map(ch => `
              <button type="button" class="fin-ch-chip ${!isNewCh && initCh === ch ? 'active' : ''}" data-fb-ch="${esc(ch)}">${esc(ch)}</button>
            `).join('')}
            <button type="button" id="btnFbNewCh" class="fin-ch-chip is-add ${isNewCh ? 'active' : ''}">+ ช่องทางอื่น</button>
          </div>
          <div id="fbNewChWrap" class="${isNewCh ? '' : 'hidden'}" style="margin-top:7px;">
            <input type="text" id="fbNewChInp" value="${isNewCh ? esc(initCh) : ''}" placeholder="พิมพ์ชื่อช่องทาง เช่น บัตรเครดิต SCB, Lazada PayLater, TrueMoney..." />
          </div>
          <input type="hidden" id="fbChannelVal" value="${esc(initCh)}" />
        </div>

        <div class="form-row">
          <div class="form-group">
            <label for="fbAmount">ยอดชำระต่อเดือน / ต่องวด (บาท) <span style="color:var(--danger);">*</span></label>
            <input type="number" id="fbAmount" step="0.01" min="0" value="${isEdit ? Number(editBill.amount || 0) : ''}" placeholder="เช่น 2150" required />
          </div>
          <div class="form-group">
            <label for="fbDueDay">วันครบกำหนดของทุกเดือน (วันที่ 1–31)</label>
            <input type="number" id="fbDueDay" min="1" max="31" value="${isEdit ? Number(editBill.dueDay || 1) : 1}" required />
          </div>
        </div>

        <!-- โซนเฉพาะ "ผ่อนเป็นงวด" -->
        <div id="fbInstFields" class="${initType === 'installment' ? '' : 'hidden'}" style="padding:11px 13px;border-radius:11px;background:var(--bg-subtle);border:1px solid var(--border-color);">
          <div class="form-row">
            <div class="form-group" style="margin-bottom:0;">
              <label for="fbTotalTerms">จำนวนงวดทั้งหมด (เดือน)</label>
              <input type="number" id="fbTotalTerms" min="1" max="120" value="${isEdit ? Number(editBill.totalTerms || 6) : 6}" />
            </div>
            <div class="form-group" style="margin-bottom:0;">
              <label for="fbPaidTerms">จ่ายไปแล้วกี่งวด (ก่อนหน้านี้)</label>
              <input type="number" id="fbPaidTerms" min="0" max="120" value="${isEdit ? Number(editBill.paidTerms || 0) : 0}" />
            </div>
          </div>
          <div id="fbInstHint" class="text-xs text-muted" style="margin-top:7px;"></div>
        </div>

        <!-- โซนเฉพาะ "บิลประจำเดือน" -->
        <div id="fbRecFields" class="${initType === 'recurring' ? '' : 'hidden'}">
          <label class="check-chip" style="padding:7px 11px;">
            <input type="checkbox" id="fbVarAmt" ${isEdit && editBill.variableAmount ? 'checked' : ''} />
            <span>ยอดเปลี่ยนทุกเดือน (เช่น ค่าไฟ/ค่าน้ำ — ให้ถามยอดจริงก่อนกดจ่ายทุกครั้ง)</span>
          </label>
        </div>

        <div class="form-row">
          <div class="form-group">
            <label for="fbRefCode">เลข Ref / รหัสผู้ใช้ไฟ / เบอร์โทร (เว้นว่างได้)</label>
            <input type="text" id="fbRefCode" value="${isEdit ? esc(editBill.refCode) : ''}" placeholder="ใส่ไว้กดคัดลอก 1 คลิกตอนจ่ายบิล" />
          </div>
          <div class="form-group">
            <label for="fbNote">หมายเหตุสั้น (เว้นว่างได้)</label>
            <input type="text" id="fbNote" value="${isEdit ? esc(editBill.note) : ''}" placeholder="เช่น หักบัญชีอัตโนมัติ / จ่ายผ่านแอป" />
          </div>
        </div>
      </form>
    `;

    const footerHtml = `
      <button type="button" class="btn btn-outline" onclick="NEXUS.UI.closeModal()">ยกเลิก</button>
      <button type="button" id="btnFbSave" class="btn btn-primary">
        <i data-lucide="save"></i> ${isEdit ? 'บันทึกการแก้ไข' : 'เพิ่มรายการบิล'}
      </button>
    `;

    NEXUS.UI.openModal(
      isEdit ? 'แก้ไขรายการบิล / ผ่อนชำระ' : 'เพิ่มรายการบิล / ผ่อนชำระใหม่',
      bodyHtml,
      footerHtml,
      { large: true }
    );

    const typeVal = document.getElementById('fbTypeVal');
    const instBox = document.getElementById('fbInstFields');
    const recBox = document.getElementById('fbRecFields');
    const totInp = document.getElementById('fbTotalTerms');
    const paidInp = document.getElementById('fbPaidTerms');
    const instHint = document.getElementById('fbInstHint');

    const updateInstHint = () => {
      if (!instHint) return;
      const tot = Math.max(1, Number((totInp && totInp.value) || 1));
      const paid = Math.max(0, Math.min(tot, Number((paidInp && paidInp.value) || 0)));
      const rem = tot - paid;
      if (rem <= 0) {
        instHint.textContent = '✅ สถานะ: ผ่อนครบทุกงวดแล้ว';
      } else {
        const curYm = this._finSelectedYm || this._finCurrentYm();
        const finishYm = this._finOffsetYm(curYm, rem - 1);
        instHint.textContent = `📊 เหลืออีก ${rem} งวด (งวดถัดไปคืองวดที่ ${paid + 1}/${tot} • คาดว่าจะผ่อนหมดเดือน ${this._finFormatYmFull(finishYm)})`;
      }
    };

    if (totInp) totInp.addEventListener('input', updateInstHint);
    if (paidInp) paidInp.addEventListener('input', updateInstHint);
    updateInstHint();

    document.querySelectorAll('#finBillTypeTabs [data-fb-type]').forEach(btn => {
      btn.addEventListener('click', () => {
        const nextType = btn.getAttribute('data-fb-type') || 'installment';
        if (typeVal) typeVal.value = nextType;
        document.querySelectorAll('#finBillTypeTabs [data-fb-type]').forEach(b => b.classList.toggle('active', b === btn));
        if (instBox) instBox.classList.toggle('hidden', nextType !== 'installment');
        if (recBox) recBox.classList.toggle('hidden', nextType !== 'recurring');
      });
    });

    // ชิปเลือกช่องทาง
    const chChips = document.querySelectorAll('#fbChannelChips [data-fb-ch]');
    const btnNewCh = document.getElementById('btnFbNewCh');
    const newChWrap = document.getElementById('fbNewChWrap');
    const newChInp = document.getElementById('fbNewChInp');
    const chVal = document.getElementById('fbChannelVal');

    chChips.forEach(chip => {
      chip.addEventListener('click', () => {
        const v = chip.getAttribute('data-fb-ch') || '';
        if (chVal) chVal.value = v;
        chChips.forEach(c => c.classList.toggle('active', c === chip));
        if (btnNewCh) btnNewCh.classList.remove('active');
        if (newChWrap) newChWrap.classList.add('hidden');
      });
    });

    if (btnNewCh) {
      btnNewCh.addEventListener('click', () => {
        chChips.forEach(c => c.classList.remove('active'));
        btnNewCh.classList.add('active');
        if (newChWrap) newChWrap.classList.remove('hidden');
        if (chVal && newChInp) chVal.value = newChInp.value.trim();
        if (newChInp) newChInp.focus();
      });
    }

    if (newChInp) {
      newChInp.addEventListener('input', () => {
        if (chVal) chVal.value = newChInp.value.trim();
      });
    }

    const saveBill = async () => {
      const title = String((document.getElementById('fbTitle') || {}).value || '').trim();
      const amount = Math.max(0, Number((document.getElementById('fbAmount') || {}).value || 0));
      const dueDay = Math.max(1, Math.min(31, Number((document.getElementById('fbDueDay') || {}).value || 1)));
      const type = (typeVal ? typeVal.value : 'installment') === 'recurring' ? 'recurring' : 'installment';

      const isUsingNew = Boolean(newChWrap && !newChWrap.classList.contains('hidden'));
      const channel = (isUsingNew && newChInp ? newChInp.value.trim() : (chVal ? chVal.value.trim() : '')) || 'ค่าใช้จ่ายทั่วไป';

      if (!title) return NEXUS.UI.toast('กรุณาระบุชื่อรายการ', 'error');

      const totalTerms = type === 'installment' ? Math.max(1, Number((totInp && totInp.value) || 1)) : 1;
      const paidTerms = type === 'installment' ? Math.max(0, Math.min(totalTerms, Number((paidInp && paidInp.value) || 0))) : 0;

      const obj = {
        id: isEdit ? editBill.id : ('bill_' + Date.now() + '_' + Math.floor(Math.random() * 1000)),
        type,
        title,
        channel,
        amount,
        variableAmount: type === 'recurring' && Boolean((document.getElementById('fbVarAmt') || {}).checked),
        dueDay,
        refCode: String((document.getElementById('fbRefCode') || {}).value || '').trim(),
        note: String((document.getElementById('fbNote') || {}).value || '').trim(),
        totalTerms,
        paidTerms,
        active: true,
        createdAt: isEdit ? (editBill.createdAt || new Date().toISOString()) : new Date().toISOString()
      };

      if (isEdit) {
        const idx = this._finData.bills.findIndex(b => b.id === editBill.id);
        if (idx >= 0) this._finData.bills[idx] = obj;
      } else {
        this._finData.bills.push(obj);
      }

      NEXUS.UI.showLoading('กำลังบันทึกรายการบิล...');
      try {
        await this._saveFinanceData();
        NEXUS.UI.closeModal();
        this.render();
        NEXUS.UI.toast(isEdit ? 'อัปเดตรายการบิลแล้ว' : 'เพิ่มรายการบิลเรียบร้อยแล้ว', 'success');
      } finally {
        NEXUS.UI.hideLoading();
      }
    };

    const form = document.getElementById('finBillForm');
    if (form) form.addEventListener('submit', (e) => { e.preventDefault(); saveBill(); });
    const btnSave = document.getElementById('btnFbSave');
    if (btnSave) btnSave.addEventListener('click', saveBill);
  },

  /* ==================== 7. Modal บันทึกจ่ายด่วน / เพิ่มรายรับพิเศษ ==================== */

  openFinanceQuickEntryModal(kind = 'expense') {
    const isInc = kind === 'income';
    const esc = NEXUS.UI.escapeHtml;
    const ym = this._finSelectedYm || this._finCurrentYm();
    const defaultDate = ym === this._finCurrentYm() ? this._finTodayYmd() : `${ym}-01`;

    const bodyHtml = `
      <form id="finQuickEntryForm" class="auth-form">
        <div class="form-group">
          <label for="fqeTitle">${isInc ? 'ชื่อรายรับพิเศษ' : 'ชื่อรายการค่าใช้จ่าย'} <span style="color:var(--danger);">*</span></label>
          <input type="text" id="fqeTitle" placeholder="${isInc ? 'เช่น เบี้ยเลี้ยง, เงินตกเบิก, รายได้พิเศษ' : 'เช่น เติมน้ำมัน, ซ่อมรถ, ซื้อของใช้, ค่าอาหาร'}" required />
        </div>

        <div class="form-row">
          <div class="form-group">
            <label for="fqeAmount">จำนวนเงิน (บาท) <span style="color:var(--danger);">*</span></label>
            <input type="number" id="fqeAmount" step="0.01" min="0.01" placeholder="0" required />
          </div>
          <div class="form-group">
            <label for="fqeDate">วันที่ทำรายการ</label>
            <input type="date" id="fqeDate" value="${defaultDate}" required />
          </div>
        </div>

        ${!isInc ? `
          <div class="form-group">
            <label for="fqeChannel">ช่องทางชำระเงิน</label>
            <input type="text" id="fqeChannel" value="ค่าใช้จ่ายทั่วไป" placeholder="เช่น เงินสด / โอน, บัตรเครดิต, SPayLater" />
          </div>
        ` : ''}

        <div class="form-group">
          <label for="fqeNote">หมายเหตุ (เว้นว่างได้)</label>
          <input type="text" id="fqeNote" placeholder="รายละเอียดเพิ่มเติม..." />
        </div>
      </form>
    `;

    const footerHtml = `
      <button type="button" class="btn btn-outline" onclick="NEXUS.UI.closeModal()">ยกเลิก</button>
      <button type="button" id="btnFqeSave" class="btn btn-primary">
        <i data-lucide="save"></i> ${isInc ? 'บันทึกรายรับพิเศษ' : 'บันทึกและหักยอด'}
      </button>
    `;

    NEXUS.UI.openModal(
      isInc ? `เพิ่มรายรับพิเศษ (${this._finFormatYmShort(ym)})` : `บันทึกค่าใช้จ่ายด่วน (${this._finFormatYmShort(ym)})`,
      bodyHtml,
      footerHtml
    );

    const save = async () => {
      const title = String((document.getElementById('fqeTitle') || {}).value || '').trim();
      const amount = Math.max(0, Number((document.getElementById('fqeAmount') || {}).value || 0));
      const dateYmd = String((document.getElementById('fqeDate') || {}).value || defaultDate);
      const note = String((document.getElementById('fqeNote') || {}).value || '').trim();

      if (!title) return NEXUS.UI.toast('กรุณาระบุชื่อรายการ', 'error');
      if (amount <= 0) return NEXUS.UI.toast('กรุณาระบุจำนวนเงินที่มากกว่า 0', 'error');

      const mRec = this._finEnsureMonthRecord(ym);
      if (isInc) {
        if (!Array.isArray(mRec.extraIncomes)) mRec.extraIncomes = [];
        mRec.extraIncomes.unshift({ id: 'exi_' + Date.now(), title, amount, dateYmd, note });
      } else {
        const channel = String((document.getElementById('fqeChannel') || {}).value || '').trim() || 'ค่าใช้จ่ายทั่วไป';
        if (!Array.isArray(mRec.oneTimeExpenses)) mRec.oneTimeExpenses = [];
        mRec.oneTimeExpenses.unshift({ id: 'exp_' + Date.now(), title, channel, amount, dateYmd, note });
      }

      await this._saveFinanceData();
      NEXUS.UI.closeModal();
      this.render();
      NEXUS.UI.toast(
        isInc ? `เพิ่มรายรับพิเศษ +฿${this._finNum(amount)} แล้ว` : `หักค่าใช้จ่าย -฿${this._finNum(amount)} แล้ว`,
        'success'
      );
    };

    const form = document.getElementById('finQuickEntryForm');
    if (form) form.addEventListener('submit', (e) => { e.preventDefault(); save(); });
    const btn = document.getElementById('btnFqeSave');
    if (btn) btn.addEventListener('click', save);
  },

  _confirmDeleteFinanceBill(bill) {
    const esc = NEXUS.UI.escapeHtml;
    const bodyHtml = `
      <p>ต้องการลบรายการ <strong>"${esc(bill.title)}"</strong> ออกจากแผนบิลประจำใช่หรือไม่?</p>
      <p class="text-xs text-muted" style="margin-top:6px;">รายการที่เคยกดจ่ายไปแล้วในเดือนก่อนๆ จะไม่ถูกลบย้อนหลัง</p>
    `;
    const footerHtml = `
      <button type="button" class="btn btn-outline" onclick="NEXUS.UI.closeModal()">ยกเลิก</button>
      <button type="button" id="btnFinConfirmDelBill" class="btn btn-maroon">
        <i data-lucide="trash-2"></i> ยืนยันการลบ
      </button>
    `;

    NEXUS.UI.openModal('ยืนยันการลบรายการบิล', bodyHtml, footerHtml);
    const btn = document.getElementById('btnFinConfirmDelBill');
    if (btn) {
      btn.addEventListener('click', async () => {
        this._finData.bills = this._finData.bills.filter(b => b.id !== bill.id);
        await this._saveFinanceData();
        NEXUS.UI.closeModal();
        this.render();
        NEXUS.UI.toast('ลบรายการบิลแล้ว', 'info');
      });
    }
  },

  /* ==================== 8. Copy Summary & Calculation Engine ==================== */

  _copyFinanceSummary(ym) {
    const calc = this._computeMonthMetrics(ym);
    const lines = [
      `💰 สรุปการเงินรอบ ${this._finFormatYmFull(ym)}`,
      `💵 ${calc.salaryCredited ? 'เงินเดือนเข้าแล้ว' : 'คาดการณ์เงินเข้า'}: +${this._finNum(calc.effectiveIncomeTotal)} บาท (รอบจ่าย ${calc.payday.shortLabel})`
    ];

    if (calc.pendingBills.length > 0) {
      lines.push('', `⏳ รอจ่ายอีก ${calc.pendingBills.length} รายการ (รวม ${this._finNum(calc.pendingBillsTotal)} บาท):`);
      calc.pendingBills.forEach((b, i) => {
        const termStr = b.type === 'installment' ? ` [งวด ${Math.min(b.totalTerms, b.paidTerms + 1)}/${b.totalTerms}]` : '';
        lines.push(`${i + 1}. ${b.title}${termStr} — ${this._finNum(b.amount)} บาท (ครบวันที่ ${b.dueDay})`);
      });
    } else {
      lines.push('', '✅ ไม่มีรายการบิลค้างจ่ายในเดือนนี้');
    }

    lines.push(
      '',
      `🧾 จ่ายออกแล้ว: ${this._finNum(calc.totalPaidOut)} บาท`,
      `✅ เงินเหลือใช้สุทธิหลังหักบิลทั้งหมด: ${this._finNum(calc.netRemaining)} บาท`
    );

    if (calc.netRemaining > 0 && calc.daysToNextPayday > 0) {
      lines.push(`📊 เฉลี่ยวันละ ~${this._finNum(Math.floor(calc.netRemaining / calc.daysToNextPayday))} บาท (อีก ${calc.daysToNextPayday} วันถึงรอบหน้า)`);
    }

    NEXUS.UI.copyText(lines.join('\n'), 'คัดลอกสรุปการเงินเรียบร้อยแล้ว');
  },

  _calcSalarySlipTotals() {
    const sc = (this._finData && this._finData.salaryConfig) || { incomes: [], deductions: [] };
    const gross = (sc.incomes || []).reduce((s, x) => s + Math.max(0, Number(x.amount || 0)), 0);
    const deduct = (sc.deductions || []).reduce((s, x) => s + Math.max(0, Number(x.amount || 0)), 0);
    return { gross, deduct, net: Math.max(0, gross - deduct) };
  },

  _finEnsureMonthRecord(ym) {
    if (!this._finData.months) this._finData.months = {};
    if (!this._finData.months[ym]) {
      this._finData.months[ym] = {
        salaryCredited: false,
        salarySkipped: false,
        salaryAmount: 0,
        salaryCreditedAt: '',
        salaryPaydayYmd: '',
        extraIncomes: [],
        paidBills: {},
        oneTimeExpenses: []
      };
    }
    return this._finData.months[ym];
  },

  _computeMonthMetrics(ym) {
    const mRec = this._finEnsureMonthRecord(ym);
    const slip = this._calcSalarySlipTotals();
    const payday = this._finGetPaydayForYm(ym);
    const today = this._finTodayDate();

    const daysToPayday = Math.round((payday.date.getTime() - today.getTime()) / 86400000);
    const nextYm = this._finOffsetYm(ym, 1);
    const nextPayday = this._finGetPaydayForYm(nextYm);
    const daysToNextPayday = Math.max(1, Math.round((nextPayday.date.getTime() - today.getTime()) / 86400000));

    const salaryCredited = Boolean(mRec.salaryCredited);
    const salaryCreditedAmount = salaryCredited ? Number(mRec.salaryAmount || 0) : 0;
    const extraIncomes = Array.isArray(mRec.extraIncomes) ? mRec.extraIncomes : [];
    const extraIncomeTotal = extraIncomes.reduce((s, x) => s + Number(x.amount || 0), 0);

    // หากเงินเดือนยังไม่ออก ใช้ยอดรับสุทธิตามสลิปเพื่อจำลองยอดเหลือใช้ล่วงหน้าให้วางแผนได้ทันที
    const effectiveIncomeTotal = (salaryCredited ? salaryCreditedAmount : slip.net) + extraIncomeTotal;

    const paidMap = mRec.paidBills && typeof mRec.paidBills === 'object' ? mRec.paidBills : {};
    const pendingBills = [];
    const paidBills = [];
    const completedInstallments = [];

    (this._finData.bills || []).forEach(b => {
      if (b.active === false) return;
      const paidInfo = paidMap[b.id];
      if (paidInfo) {
        paidBills.push(Object.assign({}, b, {
          paidAt: paidInfo.paidAt,
          paidAmount: Number(paidInfo.amount != null ? paidInfo.amount : b.amount),
          termNo: paidInfo.termNo || 0
        }));
      } else if (b.type === 'installment' && Number(b.paidTerms || 0) >= Number(b.totalTerms || 1)) {
        completedInstallments.push(b);
      } else {
        pendingBills.push(b);
      }
    });

    pendingBills.sort((a, b) => Number(a.dueDay || 1) - Number(b.dueDay || 1));

    const oneTimeExpenses = Array.isArray(mRec.oneTimeExpenses) ? mRec.oneTimeExpenses : [];
    const pendingBillsTotal = pendingBills.reduce((s, b) => s + Number(b.amount || 0), 0);
    const paidBillsTotal = paidBills.reduce((s, b) => s + Number(b.paidAmount || 0), 0);
    const oneTimeTotal = oneTimeExpenses.reduce((s, e) => s + Number(e.amount || 0), 0);

    const totalPaidOut = paidBillsTotal + oneTimeTotal;
    const totalObligation = totalPaidOut + pendingBillsTotal;
    const netRemaining = effectiveIncomeTotal - totalObligation;

    return {
      ym,
      payday,
      daysToPayday,
      daysToNextPayday,
      salaryCredited,
      salaryCreditedAmount,
      extraIncomes,
      extraIncomeTotal,
      effectiveIncomeTotal,
      pendingBills,
      paidBills,
      completedInstallments,
      oneTimeExpenses,
      pendingBillsTotal,
      totalPaidOut,
      totalObligation,
      netRemaining
    };
  },

  /* ==================== 9. Date, Payday & Formatting Helpers ==================== */

  _finGetPaydayForYm(ym) {
    const [yStr, mStr] = String(ym || this._finCurrentYm()).split('-');
    const ceYear = Number(yStr);
    const monthIdx = Math.max(0, Math.min(11, Number(mStr) - 1));

    if (NEXUS.PAYDAY && typeof NEXUS.PAYDAY.getYearSchedule === 'function') {
      return NEXUS.PAYDAY.getYearSchedule(ceYear).months[monthIdx];
    }

    // Fallback กรณีไม่ได้โหลด 03c_mod_home_datehub.js
    const d = new Date(ceYear, monthIdx, 25);
    return {
      date: d,
      ymd: `${ceYear}-${String(monthIdx + 1).padStart(2, '0')}-25`,
      shortLabel: `25 ${this.FIN_TH_MONTHS_SHORT[monthIdx]} ${ceYear + 543}`
    };
  },

  _finGetDueStatus(ym, dueDay) {
    const [yStr, mStr] = String(ym || this._finCurrentYm()).split('-');
    const ceYear = Number(yStr);
    const monthIdx = Math.max(0, Math.min(11, Number(mStr) - 1));
    const maxDay = new Date(ceYear, monthIdx + 1, 0).getDate();
    const clampedDay = Math.min(maxDay, Math.max(1, Number(dueDay || 1)));
    const dueDate = new Date(ceYear, monthIdx, clampedDay);
    const today = this._finTodayDate();
    const daysLeft = Math.round((dueDate.getTime() - today.getTime()) / 86400000);
    const dueLabel = `${clampedDay} ${this.FIN_TH_MONTHS_SHORT[monthIdx]} ${ceYear + 543}`;

    let badgeText = '';
    let badgeCls = 'badge-muted';
    if (daysLeft < 0) {
      badgeText = `เลยกำหนด ${Math.abs(daysLeft)} วัน`;
      badgeCls = 'badge-danger';
    } else if (daysLeft === 0) {
      badgeText = 'ครบกำหนดวันนี้!';
      badgeCls = 'badge-danger';
    } else if (daysLeft <= 3) {
      badgeText = `อีก ${daysLeft} วัน`;
      badgeCls = 'badge-warning';
    }

    return { dueDate, daysLeft, dueLabel, badgeText, badgeCls };
  },

  _finGetChannelMeta(chName) {
    const raw = String(chName || '').toLowerCase();
    const exact = this.FIN_CHANNEL_PRESETS.find(p => p.key.toLowerCase() === raw);
    if (exact) return exact;
    if (raw.includes('spay') || raw.includes('shopee')) return this.FIN_CHANNEL_PRESETS[0];
    if (raw.includes('บัตร') || raw.includes('credit') || raw.includes('ktc') || raw.includes('scb') || raw.includes('kbank')) return this.FIN_CHANNEL_PRESETS[1];
    if (raw.includes('ไฟ') || raw.includes('น้ำ')) return this.FIN_CHANNEL_PRESETS[3];
    if (raw.includes('มือถือ') || raw.includes('เน็ต') || raw.includes('ais') || raw.includes('true')) return this.FIN_CHANNEL_PRESETS[4];
    if (raw.includes('รถ') || raw.includes('บ้าน')) return this.FIN_CHANNEL_PRESETS[5];
    return this.FIN_CHANNEL_PRESETS[6];
  },

  _finBotChannelLabel(ch) {
    if (ch === 'both') return 'Telegram + LINE';
    if (ch === 'line') return 'LINE DM';
    return 'Telegram DM';
  },

  _finTodayDate() {
    const d = new Date();
    return new Date(d.getFullYear(), d.getMonth(), d.getDate());
  },

  _finTodayYmd() {
    const d = new Date();
    return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
  },

  _finCurrentYm() {
    const d = new Date();
    return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}`;
  },

  _finOffsetYm(ym, deltaMonths) {
    const [yStr, mStr] = String(ym || this._finCurrentYm()).split('-');
    const d = new Date(Number(yStr), Number(mStr) - 1 + Number(deltaMonths || 0), 1);
    return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}`;
  },

  _finFormatYmFull(ym) {
    const [yStr, mStr] = String(ym || this._finCurrentYm()).split('-');
    const mIdx = Math.max(0, Math.min(11, Number(mStr) - 1));
    return `${this.FIN_TH_MONTHS_FULL[mIdx]} ${Number(yStr) + 543}`;
  },

  _finFormatYmShort(ym) {
    const [yStr, mStr] = String(ym || this._finCurrentYm()).split('-');
    const mIdx = Math.max(0, Math.min(11, Number(mStr) - 1));
    return `${this.FIN_TH_MONTHS_SHORT[mIdx]} ${String(Number(yStr) + 543).slice(-2)}`;
  },

  _finNum(val) {
    const n = Number(val || 0);
    return Math.round(n).toLocaleString('th-TH');
  },

  _finFmtMoney(val, hide = false, showPlus = false) {
    if (hide) return '฿•••••';
    const n = Number(val || 0);
    const absStr = Math.abs(Math.round(n)).toLocaleString('th-TH');
    if (n < 0) return `-฿${absStr}`;
    return `${showPlus && n > 0 ? '+' : ''}฿${absStr}`;
  }
});
