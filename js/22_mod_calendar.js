/**
 * js/22_mod_calendar.js (v8.0 — Meeting Packet Auto-Attach + Conflict & Buffer Guard + 1-Click Free Slots Generator)
 * โมดูลปฏิทินและตารางงานอัจฉริยะ (Smart Calendar — 2-Way Google Calendar Sync)
 * เชื่อมต่อ API หลังบ้าน 13_Service_Calendar.gs:
 *   cal_list_calendars, cal_create_calendar, cal_link_calendar, cal_save_prefs,
 *   cal_events, cal_today_summary, cal_event_save, cal_event_delete
 * - [ใหม่] Meeting Packet Auto-Attach: กวาดหาไฟล์ Smart Vault และโน้ตที่เกี่ยวข้องกับนัดหมายอัตโนมัติ + ปุ่มสร้างบันทึกการประชุม 1 คลิก
 * - [ใหม่] Conflict & Buffer Guard: เตือนสดเมื่อเวลาทับซ้อน (พร้อมปุ่มเลื่อนไปเวลาว่างถัดไป) และเตือนเผื่อเวลาเดินทาง (< 30 น. ต่างสถานที่)
 * - [ใหม่] 1-Click Free Slots Generator: คำนวณช่วงเวลาว่างตามกรอบงาน (หักนัดและพักเที่ยงได้) สร้างข้อความพร้อมคัดลอกส่ง LINE
 * - รองรับ 4 มุมมอง: วัน (Timeline รายชั่วโมง), สัปดาห์, เดือน, ปี + กราฟ Donut Chart (SVG) + จัดการ/สร้างปฏิทิน Google Calendar
 */
window.NEXUS = window.NEXUS || {};

NEXUS.MOD_CALENDAR = {
  _viewMode: 'day',          // 'day' | 'week' | 'month' | 'year'
  _cursorDate: '',           // 'YYYY-MM-DD'
  _selectedMonthDay: '',     // วันที่ที่เลือกในมุมมองเดือน
  _events: [],
  _stats: null,
  _calendars: [],
  _selectedCalendarIds: [],
  _defaultCalendarId: '',
  _workStart: '08:30',
  _workEnd: '17:00',
  _loadedRangeKey: '',
  _loading: false,
  _errorMsg: '',
  _loadedForUserId: '',

  // แคชรายวันสำหรับ Conflict & Buffer Guard (เมื่อผู้ใช้เปลี่ยนวันที่ใน Modal)
  _dayEventsCache: {},       // { [ymd]: Event[] }
  _dayEventsFetching: {},    // { [ymd]: Promise }
  _packetItemsCache: { vault: [], notes: [] },

  TH_DAYS_FULL: ['อาทิตย์', 'จันทร์', 'อังคาร', 'พุธ', 'พฤหัสบดี', 'ศุกร์', 'เสาร์'],
  TH_DAYS_SHORT: ['อา', 'จ', 'อ', 'พ', 'พฤ', 'ศ', 'ส'],
  TH_MONTHS_FULL: [
    'มกราคม', 'กุมภาพันธ์', 'มีนาคม', 'เมษายน', 'พฤษภาคม', 'มิถุนายน',
    'กรกฎาคม', 'สิงหาคม', 'กันยายน', 'ตุลาคม', 'พฤศจิกายน', 'ธันวาคม'
  ],
  TH_MONTHS_SHORT: ['ม.ค.', 'ก.พ.', 'มี.ค.', 'เม.ย.', 'พ.ค.', 'มิ.ย.', 'ก.ค.', 'ส.ค.', 'ก.ย.', 'ต.ค.', 'พ.ย.', 'ธ.ค.'],

  COLOR_OPTIONS: [
    { key: 'blue',   label: 'น้ำเงิน',      hex: '#2563eb', soft: '#dbeafe', softDark: 'rgba(37, 99, 235, 0.22)' },
    { key: 'purple', label: 'ม่วง',         hex: '#7c3aed', soft: '#ede9fe', softDark: 'rgba(124, 58, 237, 0.22)' },
    { key: 'green',  label: 'เขียว',        hex: '#16a34a', soft: '#dcfce7', softDark: 'rgba(22, 163, 74, 0.22)' },
    { key: 'orange', label: 'ส้ม',          hex: '#ea580c', soft: '#ffedd5', softDark: 'rgba(234, 88, 12, 0.22)' },
    { key: 'red',    label: 'แดง',          hex: '#dc2626', soft: '#fee2e2', softDark: 'rgba(220, 38, 38, 0.22)' },
    { key: 'teal',   label: 'เขียวน้ำทะเล', hex: '#0f766e', soft: '#ccfbf1', softDark: 'rgba(15, 118, 110, 0.22)' }
  ],

  ICON_OPTIONS: [
    { key: 'briefcase',  label: 'งาน' },
    { key: 'users',      label: 'ประชุม' },
    { key: 'file-text',  label: 'เอกสาร' },
    { key: 'utensils',   label: 'อาหาร' },
    { key: 'car',        label: 'เดินทาง' },
    { key: 'shield',     label: 'ภารกิจ' },
    { key: 'heart',      label: 'ส่วนตัว' },
    { key: 'bookmark',   label: 'อื่นๆ' }
  ],

  PACKET_STOPWORDS: new Set([
    'ประชุม', 'นัดหมาย', 'นัด', 'เรื่อง', 'โครงการ', 'งาน', 'ติดตาม', 'สรุป',
    'ประจำ', 'ประจำสัปดาห์', 'ประจำเดือน', 'ครั้งที่', 'ห้องประชุม', 'ห้อง', 'ชั้น',
    'ออนไลน์', 'zoom', 'meet', 'teams', 'google', 'การ', 'ของ', 'และ', 'ที่',
    'ใน', 'กับ', 'เพื่อ', 'ตรวจ', 'รายงาน', 'วัน', 'เวลา', 'กับทีม', 'ทั่วไป'
  ]),

  /* ==================== 0. Scoped Styles สำหรับฟีเจอร์ v8.0 ==================== */

  _injectCalendarV8StylesOnce() {
    if (document.getElementById('nxCalV8Styles')) return;
    const style = document.createElement('style');
    style.id = 'nxCalV8Styles';
    style.textContent = `
      /* Conflict & Buffer Guard Banner */
      .cal-guard-stack {
        display: flex;
        flex-direction: column;
        gap: 8px;
        margin: 2px 0 4px;
      }
      .cal-guard-box {
        display: flex;
        align-items: flex-start;
        gap: 10px;
        padding: 10px 12px;
        border-radius: var(--radius-sm, 10px);
        font-size: 0.8rem;
        line-height: 1.45;
      }
      .cal-guard-box.is-conflict {
        background: rgba(220, 38, 38, 0.1);
        border: 1px solid rgba(220, 38, 38, 0.35);
        border-left: 4px solid #dc2626;
        color: var(--text-primary, #0f172a);
      }
      .cal-guard-box.is-buffer {
        background: rgba(217, 119, 6, 0.1);
        border: 1px solid rgba(217, 119, 6, 0.35);
        border-left: 4px solid #d97706;
        color: var(--text-primary, #0f172a);
      }
      .cal-guard-box.is-ok {
        background: rgba(22, 163, 74, 0.08);
        border: 1px solid rgba(22, 163, 74, 0.25);
        color: #15803d;
        padding: 7px 11px;
        align-items: center;
      }
      [data-theme="dark"] .cal-guard-box.is-ok { color: #4ade80; }
      .cal-guard-title { font-weight: 700; display: block; margin-bottom: 2px; }
      .cal-guard-list { margin: 3px 0 0; padding-left: 16px; }
      .cal-guard-actions { margin-top: 7px; display: flex; gap: 6px; flex-wrap: wrap; }

      /* Meeting Packet Auto-Attach */
      .cal-packet-box {
        padding: 12px 14px;
        border-radius: var(--radius-md, 12px);
        background: var(--bg-subtle, #f8fafc);
        border: 1px solid var(--border-color, #e2e8f0);
        border-left: 4px solid var(--navy-700, #1e3a8a);
        display: flex;
        flex-direction: column;
        gap: 9px;
      }
      .cal-packet-head {
        display: flex;
        align-items: center;
        justify-content: space-between;
        gap: 8px;
        flex-wrap: wrap;
      }
      .cal-packet-list {
        display: flex;
        flex-direction: column;
        gap: 6px;
        max-height: 185px;
        overflow-y: auto;
      }
      .cal-packet-item {
        display: flex;
        align-items: center;
        justify-content: space-between;
        gap: 10px;
        padding: 8px 10px;
        border-radius: var(--radius-sm, 9px);
        background: var(--bg-surface, #ffffff);
        border: 1px solid var(--border-color, #e2e8f0);
        cursor: pointer;
        text-align: left;
        width: 100%;
        transition: border-color 0.15s ease, transform 0.14s ease;
      }
      .cal-packet-item:hover {
        border-color: #2563eb;
        transform: translateY(-1px);
      }
      .cal-packet-ico {
        width: 30px;
        height: 30px;
        border-radius: 8px;
        display: inline-flex;
        align-items: center;
        justify-content: center;
        flex-shrink: 0;
      }
      .cal-packet-ico svg { width: 15px; height: 15px; }
      .cal-packet-meta { flex: 1; min-width: 0; }
      .cal-packet-name {
        font-size: 0.83rem;
        font-weight: 600;
        color: var(--text-primary, #0f172a);
        white-space: nowrap;
        overflow: hidden;
        text-overflow: ellipsis;
      }
      .cal-packet-sub {
        font-size: 0.71rem;
        color: var(--text-muted, #64748b);
        white-space: nowrap;
        overflow: hidden;
        text-overflow: ellipsis;
      }

      /* Free Slots Generator Modal */
      .cal-fslot-pills {
        display: flex;
        flex-wrap: wrap;
        gap: 6px;
      }
      .cal-fslot-pill {
        border: 1px solid var(--border-strong, #cbd5e1);
        background: var(--bg-subtle, #f8fafc);
        color: var(--text-secondary, #475569);
        font-size: 0.78rem;
        font-weight: 600;
        padding: 5px 11px;
        border-radius: 99px;
        cursor: pointer;
        transition: all 0.15s ease;
      }
      .cal-fslot-pill.active {
        background: var(--navy-800, #0f2544);
        border-color: var(--navy-800, #0f2544);
        color: #ffffff;
      }
      .cal-fslot-day-group {
        padding: 10px 12px;
        border-radius: var(--radius-sm, 10px);
        background: var(--bg-subtle, #f8fafc);
        border: 1px solid var(--border-color, #e2e8f0);
      }
      .cal-fslot-chips {
        display: flex;
        flex-wrap: wrap;
        gap: 6px;
        margin-top: 6px;
      }
      .cal-fslot-chip-btn {
        display: inline-flex;
        align-items: center;
        gap: 5px;
        padding: 4px 10px;
        border-radius: 99px;
        font-size: 0.76rem;
        font-weight: 600;
        background: rgba(22, 163, 74, 0.12);
        color: #15803d;
        border: 1px solid rgba(22, 163, 74, 0.28);
        cursor: pointer;
        transition: all 0.14s ease;
      }
      [data-theme="dark"] .cal-fslot-chip-btn { color: #4ade80; }
      .cal-fslot-chip-btn:hover {
        background: #16a34a;
        color: #ffffff;
        border-color: #16a34a;
      }
    `;
    document.head.appendChild(style);
  },

  /* ==================== 1. Render หลัก ==================== */

  render(container) {
    const el = container || document.getElementById('mainContent');
    if (!el) return;

    this._injectCalendarV8StylesOnce();

    const activeUser = NEXUS.AUTH && NEXUS.AUTH.getActiveUser ? NEXUS.AUTH.getActiveUser() : null;
    const uid = activeUser ? activeUser.userId : '';
    if (this._loadedForUserId && this._loadedForUserId !== uid) {
      this._resetState();
    }
    this._loadedForUserId = uid;

    if (!this._cursorDate) {
      this._cursorDate = this.todayYmd();
    }
    if (!this._selectedMonthDay) {
      this._selectedMonthDay = this._cursorDate;
    }

    const range = this._computeCurrentRange();
    const rangeKey = `${this._viewMode}:${range.startDate}:${range.endDate}:${uid}`;

    if (this._loadedRangeKey !== rangeKey && !this._loading) {
      if (this._viewMode === 'day' && this._cursorDate === this.todayYmd() && NEXUS.STATE.calendarToday && Array.isArray(NEXUS.STATE.calendarToday.events)) {
        this._events = NEXUS.STATE.calendarToday.events;
        this._stats = NEXUS.STATE.calendarToday.stats || null;
      }
      this.loadEventsForCurrentView(true);
    }

    this._renderLayout(el);
    if (window.lucide) window.lucide.createIcons({ nodes: [el] });
  },

  _resetState() {
    this._events = [];
    this._stats = null;
    this._calendars = [];
    this._selectedCalendarIds = [];
    this._defaultCalendarId = '';
    this._loadedRangeKey = '';
    this._dayEventsCache = {};
    this._dayEventsFetching = {};
    this._errorMsg = '';
    this._loading = false;
  },

  /* ==================== 2. ดึงข้อมูลจาก Google Calendar ==================== */

  async loadEventsForCurrentView(silent = false) {
    if (this._loading) return;
    const range = this._computeCurrentRange();
    const activeUser = NEXUS.AUTH && NEXUS.AUTH.getActiveUser ? NEXUS.AUTH.getActiveUser() : null;
    const uid = activeUser ? activeUser.userId : '';
    const rangeKey = `${this._viewMode}:${range.startDate}:${range.endDate}:${uid}`;

    this._loading = true;
    this._errorMsg = '';
    if (!silent) NEXUS.UI.showLoading('กำลังซิงก์ข้อมูลจาก Google Calendar...');
    this._updateLoadingPill(true);

    try {
      const res = await NEXUS.API.call('cal_events', {
        startDate: range.startDate,
        endDate: range.endDate
      });

      this._events = Array.isArray(res.events) ? res.events : [];
      this._stats = res.stats || this._computeClientStats(this._events);
      if (Array.isArray(res.calendars)) this._calendars = res.calendars;
      if (Array.isArray(res.selectedCalendarIds)) this._selectedCalendarIds = res.selectedCalendarIds;
      if (res.defaultCalendarId) this._defaultCalendarId = res.defaultCalendarId;
      if (res.workStart) this._workStart = res.workStart;
      if (res.workEnd) this._workEnd = res.workEnd;
      this._loadedRangeKey = rangeKey;

      // อัปเดตแคชรายวันสำหรับ Conflict Guard
      if (range.startDate === range.endDate) {
        this._dayEventsCache[range.startDate] = this._events;
      } else if (this._viewMode === 'week' || this._viewMode === 'month') {
        this._enumerateDays(range.startDate, range.endDate).forEach(ymd => {
          this._dayEventsCache[ymd] = this._events.filter(ev => ev.date <= ymd && ev.endDate >= ymd);
        });
      }

      const today = this.todayYmd();
      if (range.startDate === today && range.endDate === today) {
        NEXUS.STATE.calendarToday = {
          date: today,
          events: this._events,
          count: this._events.length,
          stats: this._stats,
          defaultCalendarId: this._defaultCalendarId,
          workStart: this._workStart,
          workEnd: this._workEnd
        };
        if (NEXUS.APP && NEXUS.APP.saveLocalCache) NEXUS.APP.saveLocalCache();
      }

      if (!silent) NEXUS.UI.toast(`ซิงก์ Google Calendar แล้ว (${this._events.length} รายการ)`, 'success');
    } catch (err) {
      this._errorMsg = err.message || 'ไม่สามารถเชื่อมต่อ Google Calendar ได้';
      this._loadedRangeKey = rangeKey;
      if (!silent) NEXUS.UI.toast(this._errorMsg, 'error');
    } finally {
      this._loading = false;
      if (!silent) NEXUS.UI.hideLoading();
      this._updateLoadingPill(false);
      if (NEXUS.STATE.activeTab === 'calendar') {
        const el = document.getElementById('mainContent');
        if (el) {
          this._renderLayout(el);
          if (window.lucide) window.lucide.createIcons({ nodes: [el] });
        }
      }
    }
  },

  async refreshTodaySummarySilently() {
    try {
      const res = await NEXUS.API.call('cal_today_summary', {});
      if (res && res.ok) {
        NEXUS.STATE.calendarToday = res;
        if (res.date && Array.isArray(res.events)) {
          this._dayEventsCache[res.date] = res.events;
        }
        if (NEXUS.APP && NEXUS.APP.saveLocalCache) NEXUS.APP.saveLocalCache();
      }
    } catch (e) {}
  },

  /* ==================== 3. โครงหน้าหลัก (App Header + Curved Sheet) ==================== */

  _renderLayout(el) {
    const esc = NEXUS.UI.escapeHtml;
    const isImp = NEXUS.AUTH && NEXUS.AUTH.isImpersonating();
    const today = this.todayYmd();
    const rangeLabel = this._getNavHeaderLabel();
    const isNotToday = this._cursorDate !== today;
    const stats = this._stats || this._computeClientStats(this._events);
    const dayConflictCount = this._viewMode === 'day' ? this._countConflictsInDay(this._cursorDate) : 0;

    el.innerHTML = `
      <div class="cal-app-shell">
        <header class="cal-app-header">
          <div class="cal-app-header-left">
            <button type="button" id="btnCalOpenSidebar" class="cal-header-icon-btn" aria-label="เปิดเมนู">
              <i data-lucide="menu"></i>
            </button>
            <div style="min-width:0;">
              <h2 class="cal-app-title">ปฏิทิน</h2>
              <p class="cal-app-subtitle">จัดการตารางงานของคุณอย่างชาญฉลาด</p>
            </div>
          </div>

          <div class="cal-app-header-right">
            <button type="button" id="btnCalRefresh" class="cal-header-icon-btn" title="ซิงก์ Google Calendar ทันที">
              <i data-lucide="refresh-cw" class="${this._loading ? 'cal-spin' : ''}"></i>
            </button>
            <button type="button" id="btnCalManageCalendars" class="cal-gcal-badge-btn" title="จัดการ / สร้างปฏิทิน Google Calendar">
              <span class="cal-gcal-g">G</span>
              <span class="cal-gcal-dot"></span>
            </button>
          </div>
        </header>

        <div class="cal-app-sheet">
          <div class="cal-view-tabs" id="calViewTabs">
            <button type="button" class="cal-view-tab ${this._viewMode === 'day' ? 'active' : ''}" data-cal-view="day">
              <i data-lucide="calendar-days"></i> <span>วัน</span>
            </button>
            <button type="button" class="cal-view-tab ${this._viewMode === 'week' ? 'active' : ''}" data-cal-view="week">
              <i data-lucide="list"></i> <span>สัปดาห์</span>
            </button>
            <button type="button" class="cal-view-tab ${this._viewMode === 'month' ? 'active' : ''}" data-cal-view="month">
              <i data-lucide="grid-3x3"></i> <span>เดือน</span>
            </button>
            <button type="button" class="cal-view-tab ${this._viewMode === 'year' ? 'active' : ''}" data-cal-view="year">
              <i data-lucide="bar-chart-2"></i> <span>ปี</span>
            </button>
          </div>

          <div class="cal-date-nav">
            <button type="button" id="btnCalPrev" class="cal-nav-arrow" aria-label="ก่อนหน้า">
              <i data-lucide="arrow-left"></i>
            </button>

            <div class="cal-date-pill-wrap">
              <button type="button" id="btnCalPickDate" class="cal-date-pill" title="คลิกเพื่อเลือกวันที่หรือกลับวันนี้">
                <i data-lucide="calendar" style="width:16px;height:16px;"></i>
                <span>${esc(rangeLabel)}</span>
              </button>
              <input type="date" id="calHiddenDateInput" value="${esc(this._cursorDate)}" class="cal-hidden-date-input" />
              ${isNotToday ? `
                <button type="button" id="btnCalToday" class="cal-today-chip">วันนี้</button>
              ` : ''}
            </div>

            <button type="button" id="btnCalNext" class="cal-nav-arrow" aria-label="ถัดไป">
              <i data-lucide="arrow-right"></i>
            </button>
          </div>

          ${this._errorMsg ? `
            <div class="bio-alert bio-alert-danger" style="margin-bottom:12px;">
              <i data-lucide="alert-circle" style="width:18px;height:18px;flex-shrink:0;"></i>
              <div style="flex:1;">
                <strong>เชื่อมต่อ Google Calendar ไม่สำเร็จ:</strong> ${esc(this._errorMsg)}
                <div class="text-xs" style="margin-top:4px;">ตรวจสอบว่าติดตั้ง <code>13_Service_Calendar.gs</code>, รัน <code>setupCalendarService</code> เพื่ออนุญาตสิทธิ์ และ Deploy เวอร์ชันใหม่แล้ว</div>
              </div>
              <button type="button" id="btnCalRetryErr" class="btn btn-outline btn-sm">ลองใหม่</button>
            </div>
          ` : ''}

          <div class="cal-toolbar-strip">
            <div style="display:flex;align-items:center;gap:6px;flex-wrap:wrap;min-width:0;">
              <span class="badge badge-navy">
                <i data-lucide="calendar-check-2" style="width:12px;height:12px;"></i>
                ${this._selectedCalendarIds.length || 1} ปฏิทิน
              </span>
              ${dayConflictCount > 0 ? `
                <span class="badge badge-danger" title="มีนัดหมายเวลาทับซ้อนกันในวันนี้">
                  <i data-lucide="alert-triangle" style="width:12px;height:12px;"></i> นัดชน ${dayConflictCount} คู่
                </span>
              ` : ''}
              <span class="text-xs text-muted" id="calLoadingPill">
                ${this._loading ? 'กำลังซิงก์ Google Calendar...' : `พบ ${this._events.length} นัดหมาย • เวลาว่าง ${stats.freeHours} ชม.`}
              </span>
            </div>

            <div style="display:flex;align-items:center;gap:6px;flex-wrap:wrap;">
              <button type="button" id="btnCalFreeSlots" class="btn btn-gold btn-sm" title="สรุปช่วงเวลาว่างพร้อมคัดลอกส่ง LINE">
                <i data-lucide="clock-3"></i> สรุปเวลาว่าง
              </button>
              <button type="button" id="btnCalManageInline" class="btn btn-outline btn-sm">
                <i data-lucide="folder-plus"></i> ปฏิทินของฉัน
              </button>
              <button type="button" id="btnCalAddTop" class="btn btn-primary btn-sm" ${isImp ? 'disabled' : ''}>
                <i data-lucide="plus"></i> เพิ่มนัดหมาย
              </button>
            </div>
          </div>

          <div class="cal-workspace-grid">
            <div class="cal-main-col">
              ${this._renderActiveViewBody()}
            </div>

            <aside class="cal-side-col">
              ${this._renderDonutSummaryCard(stats)}
            </aside>
          </div>
        </div>

        ${!isImp ? `
          <button type="button" id="btnCalFabAdd" class="cal-fab-btn" title="เพิ่มนัดหมายใหม่ลง Google Calendar">
            <i data-lucide="plus"></i>
          </button>
        ` : ''}
      </div>
    `;

    this._bindEvents(el);
  },

  /* ==================== 4. มุมมองที่ 1: รายวัน (Day Timeline) ==================== */

  _renderActiveViewBody() {
    if (this._viewMode === 'week') return this._renderWeekView();
    if (this._viewMode === 'month') return this._renderMonthView();
    if (this._viewMode === 'year') return this._renderYearView();
    return this._renderDayTimelineView();
  },

  _renderDayTimelineView() {
    const esc = NEXUS.UI.escapeHtml;
    const dayEvents = this._events.filter(ev => ev.date <= this._cursorDate && ev.endDate >= this._cursorDate);
    const allDayEvents = dayEvents.filter(ev => ev.allDay);
    const timedEvents = dayEvents.filter(ev => !ev.allDay);

    let startHour = 8;
    let endHour = 18;
    timedEvents.forEach(ev => {
      const sh = this._hmToMinutes(ev.startTime) / 60;
      const eh = this._hmToMinutes(ev.endTime) / 60;
      if (sh < startHour) startHour = Math.max(0, Math.floor(sh));
      if (eh > endHour) endHour = Math.min(24, Math.ceil(eh));
    });

    const hourHeight = 68;
    const totalHours = Math.max(1, endHour - startHour);
    const totalHeight = totalHours * hourHeight;

    const laidOut = this._layoutOverlappingEvents(timedEvents);

    let nowLineHtml = '';
    if (this._cursorDate === this.todayYmd()) {
      const now = new Date();
      const nowMin = now.getHours() * 60 + now.getMinutes();
      const startMin = startHour * 60;
      const endMin = endHour * 60;
      if (nowMin >= startMin && nowMin <= endMin) {
        const topPx = ((nowMin - startMin) / 60) * hourHeight;
        nowLineHtml = `<div class="cal-now-line" style="top:${topPx.toFixed(1)}px;"><span></span></div>`;
      }
    }

    const hoursArr = [];
    for (let h = startHour; h < endHour; h++) {
      hoursArr.push(h);
    }

    return `
      ${allDayEvents.length > 0 ? `
        <div class="cal-allday-bar">
          <span class="cal-allday-label">ทั้งวัน</span>
          <div class="cal-allday-list">
            ${allDayEvents.map(ev => {
              const col = this._getColorMeta(ev.colorKey, ev.colorHex);
              return `
                <button
                  type="button"
                  class="cal-allday-chip"
                  data-cal-ev-id="${esc(ev.id)}"
                  style="background:${col.soft};border-left:3px solid ${col.hex};color:#0f172a;"
                >
                  <i data-lucide="${esc(ev.icon || 'calendar')}" style="width:13px;height:13px;color:${col.hex};"></i>
                  <span>${esc(ev.title)}</span>
                </button>
              `;
            }).join('')}
          </div>
        </div>
      ` : ''}

      <div class="cal-timeline-wrap">
        <div class="cal-timeline-body" style="height:${totalHeight}px;">
          ${hoursArr.map((h, idx) => {
            const hm = `${String(h).padStart(2, '0')}:00`;
            return `
              <div class="cal-hour-row" style="top:${idx * hourHeight}px;height:${hourHeight}px;" data-cal-slot-hour="${hm}">
                <div class="cal-hour-label">${hm}</div>
                <div class="cal-hour-slot" title="คลิกเพื่อเพิ่มนัดหมายเวลา ${hm} น."></div>
              </div>
            `;
          }).join('')}

          ${nowLineHtml}

          <div class="cal-events-layer">
            ${laidOut.map(item => {
              const ev = item.event;
              const col = this._getColorMeta(ev.colorKey, ev.colorHex);
              const sMin = Math.max(startHour * 60, this._hmToMinutes(ev.startTime));
              const eMin = Math.min(endHour * 60, Math.max(sMin + 30, this._hmToMinutes(ev.endTime)));
              const topPx = ((sMin - startHour * 60) / 60) * hourHeight + 2;
              const heightPx = Math.max(46, ((eMin - sMin) / 60) * hourHeight - 4);
              const widthPct = 100 / item.totalCols;
              const leftPct = item.col * widthPct;
              const isCompact = heightPx < 62;

              return `
                <article
                  class="cal-event-card ${isCompact ? 'is-compact' : ''}"
                  data-cal-ev-id="${esc(ev.id)}"
                  style="
                    top:${topPx.toFixed(1)}px;
                    height:${heightPx.toFixed(1)}px;
                    left:calc(${leftPct.toFixed(2)}% + 2px);
                    width:calc(${widthPct.toFixed(2)}% - 6px);
                    --ev-accent:${col.hex};
                    --ev-soft:${col.soft};
                    --ev-soft-dark:${col.softDark};
                  "
                >
                  <div class="cal-event-icon" style="color:${col.hex};">
                    <i data-lucide="${esc(ev.icon || 'briefcase')}"></i>
                  </div>

                  <div class="cal-event-main">
                    <div class="cal-event-time">${esc(ev.startTime)} - ${esc(ev.endTime)}</div>
                    <div class="cal-event-title">${esc(ev.title)}</div>
                    ${ev.location && !isCompact ? `
                      <div class="cal-event-loc">
                        <i data-lucide="map-pin" style="width:12px;height:12px;flex-shrink:0;"></i>
                        <span>${esc(ev.location)}</span>
                      </div>
                    ` : ''}
                  </div>

                  <button type="button" class="cal-event-more-btn" data-cal-ev-menu="${esc(ev.id)}" title="แก้ไขหรือดูแฟ้มประกอบการประชุม">
                    <i data-lucide="more-vertical"></i>
                  </button>
                </article>
              `;
            }).join('')}
          </div>
        </div>

        ${dayEvents.length === 0 && !this._loading ? `
          <div class="cal-empty-hint">
            <i data-lucide="sun" style="color:var(--gold-500);width:22px;height:22px;"></i>
            <span>วันนี้ยังไม่มีนัดหมาย — แตะที่ช่วงเวลาบนตารางหรือกดปุ่ม <strong>+</strong> เพื่อเพิ่มลง Google Calendar</span>
          </div>
        ` : ''}
      </div>
    `;
  },

  /* ==================== 5. มุมมองที่ 2: รายสัปดาห์ (Week View) ==================== */

  _renderWeekView() {
    const esc = NEXUS.UI.escapeHtml;
    const range = this._computeCurrentRange();
    const days = this._enumerateDays(range.startDate, range.endDate);
    const today = this.todayYmd();

    return `
      <div class="cal-week-strip">
        ${days.map(ymd => {
          const d = this._parseYmd(ymd);
          const cnt = this._events.filter(ev => ev.date <= ymd && ev.endDate >= ymd).length;
          const isCur = ymd === this._cursorDate;
          const isToday = ymd === today;
          return `
            <button type="button" class="cal-week-day-pill ${isCur ? 'active' : ''} ${isToday ? 'is-today' : ''}" data-cal-jump-day="${ymd}">
              <span class="cal-wd-name">${this.TH_DAYS_SHORT[d.getDay()]}</span>
              <span class="cal-wd-num">${d.getDate()}</span>
              <span class="cal-wd-dots">${cnt > 0 ? '•'.repeat(Math.min(3, cnt)) : ''}</span>
            </button>
          `;
        }).join('')}
      </div>

      <div class="cal-agenda-list">
        ${days.map(ymd => {
          const list = this._events.filter(ev => ev.date <= ymd && ev.endDate >= ymd);
          const d = this._parseYmd(ymd);
          const isToday = ymd === today;
          return `
            <div class="cal-agenda-day-block ${isToday ? 'is-today' : ''}">
              <div class="cal-agenda-day-head">
                <button type="button" class="cal-agenda-day-link" data-cal-open-day="${ymd}">
                  <strong>${this.TH_DAYS_FULL[d.getDay()]}ที่ ${d.getDate()} ${this.TH_MONTHS_SHORT[d.getMonth()]}</strong>
                  ${isToday ? `<span class="badge badge-gold">วันนี้</span>` : ''}
                </button>
                <span class="text-xs text-muted">${list.length} รายการ</span>
              </div>

              ${list.length === 0 ? `
                <div class="text-xs text-muted" style="padding:6px 4px;">ไม่มีนัดหมาย</div>
              ` : `
                <div style="display:flex;flex-direction:column;gap:8px;margin-top:6px;">
                  ${list.map(ev => this._renderCompactEventRow(ev, esc)).join('')}
                </div>
              `}
            </div>
          `;
        }).join('')}
      </div>
    `;
  },

  /* ==================== 6. มุมมองที่ 3: รายเดือน (Month Grid) ==================== */

  _renderMonthView() {
    const esc = NEXUS.UI.escapeHtml;
    const base = this._parseYmd(this._cursorDate);
    const year = base.getFullYear();
    const month = base.getMonth();
    const firstOfMonth = new Date(year, month, 1);
    const startOffset = firstOfMonth.getDay();
    const daysInMonth = new Date(year, month + 1, 0).getDate();
    const today = this.todayYmd();
    const selected = this._selectedMonthDay && this._selectedMonthDay.startsWith(`${year}-${String(month + 1).padStart(2, '0')}`)
      ? this._selectedMonthDay
      : this._cursorDate;

    const cells = [];
    for (let i = 0; i < startOffset; i++) cells.push(null);
    for (let day = 1; day <= daysInMonth; day++) {
      cells.push(`${year}-${String(month + 1).padStart(2, '0')}-${String(day).padStart(2, '0')}`);
    }
    while (cells.length % 7 !== 0) cells.push(null);

    const selectedEvents = this._events.filter(ev => ev.date <= selected && ev.endDate >= selected);

    return `
      <div class="cal-month-card">
        <div class="cal-month-weekdays">
          ${this.TH_DAYS_SHORT.map((dn, idx) => `
            <div class="cal-month-wd ${idx === 0 || idx === 6 ? 'is-weekend' : ''}">${dn}</div>
          `).join('')}
        </div>

        <div class="cal-month-grid">
          ${cells.map(ymd => {
            if (!ymd) return `<div class="cal-month-cell is-empty"></div>`;
            const dayNum = Number(ymd.slice(8, 10));
            const dayEvs = this._events.filter(ev => ev.date <= ymd && ev.endDate >= ymd);
            const isToday = ymd === today;
            const isSelected = ymd === selected;
            return `
              <button
                type="button"
                class="cal-month-cell ${isToday ? 'is-today' : ''} ${isSelected ? 'is-selected' : ''}"
                data-cal-select-mday="${ymd}"
              >
                <span class="cal-month-daynum">${dayNum}</span>
                <div class="cal-month-dots">
                  ${dayEvs.slice(0, 4).map(ev => {
                    const col = this._getColorMeta(ev.colorKey, ev.colorHex);
                    return `<span style="background:${col.hex};"></span>`;
                  }).join('')}
                </div>
              </button>
            `;
          }).join('')}
        </div>
      </div>

      <div class="cal-month-selected-panel">
        <div style="display:flex;align-items:center;justify-content:space-between;gap:8px;flex-wrap:wrap;margin-bottom:8px;">
          <strong class="text-sm">รายการวันที่ ${esc(this._formatFullThaiDate(selected))} (${selectedEvents.length})</strong>
          <div style="display:flex;gap:6px;">
            <button type="button" class="btn btn-outline btn-sm" data-cal-open-day="${esc(selected)}">ดูแบบ Timeline</button>
            <button type="button" class="btn btn-primary btn-sm" data-cal-add-on-date="${esc(selected)}">
              <i data-lucide="plus"></i> เพิ่มนัดวันนี้
            </button>
          </div>
        </div>

        ${selectedEvents.length === 0 ? `
          <div class="text-xs text-muted" style="padding:10px 4px;">ไม่มีนัดหมายในวันที่เลือก</div>
        ` : `
          <div style="display:flex;flex-direction:column;gap:8px;">
            ${selectedEvents.map(ev => this._renderCompactEventRow(ev, esc)).join('')}
          </div>
        `}
      </div>
    `;
  },

  /* ==================== 7. มุมมองที่ 4: รายปี (Year Overview) ==================== */

  _renderYearView() {
    const base = this._parseYmd(this._cursorDate);
    const year = base.getFullYear();
    const todayYm = this.todayYmd().slice(0, 7);

    return `
      <div class="cal-year-grid">
        ${this.TH_MONTHS_FULL.map((mName, mIdx) => {
          const ym = `${year}-${String(mIdx + 1).padStart(2, '0')}`;
          const mEvs = this._events.filter(ev => ev.date.startsWith(ym));
          const totalMin = mEvs.reduce((acc, ev) => acc + (ev.allDay ? 0 : (Number(ev.durationMinutes) || 0)), 0);
          const hrs = Math.round((totalMin / 60) * 10) / 10;
          const workCnt = mEvs.filter(e => e.category === 'work').length;
          const personalCnt = mEvs.filter(e => e.category === 'personal').length;
          const otherCnt = mEvs.length - workCnt - personalCnt;
          const isCurMonth = ym === todayYm;

          return `
            <button type="button" class="cal-year-month-card ${isCurMonth ? 'is-current' : ''}" data-cal-open-month="${ym}-01">
              <div style="display:flex;align-items:center;justify-content:space-between;gap:6px;width:100%;">
                <strong>${mName}</strong>
                <span class="badge ${mEvs.length > 0 ? 'badge-navy' : 'badge-muted'}">${mEvs.length}</span>
              </div>
              <div class="text-xs text-muted" style="margin-top:4px;text-align:left;">
                รวม ${hrs} ชม.
              </div>
              <div class="cal-year-bar">
                ${mEvs.length > 0 ? `
                  <span style="flex:${workCnt};background:#2563eb;"></span>
                  <span style="flex:${personalCnt};background:#16a34a;"></span>
                  <span style="flex:${otherCnt};background:#7c3aed;"></span>
                ` : `<span style="flex:1;background:var(--border-color);"></span>`}
              </div>
            </button>
          `;
        }).join('')}
      </div>
    `;
  },

  _renderCompactEventRow(ev, esc) {
    const col = this._getColorMeta(ev.colorKey, ev.colorHex);
    return `
      <article
        class="cal-compact-row"
        data-cal-ev-id="${esc(ev.id)}"
        style="--ev-accent:${col.hex};--ev-soft:${col.soft};--ev-soft-dark:${col.softDark};"
      >
        <div class="cal-event-icon" style="color:${col.hex};">
          <i data-lucide="${esc(ev.icon || 'briefcase')}"></i>
        </div>
        <div style="flex:1;min-width:0;">
          <div class="cal-event-time">${ev.allDay ? 'ทั้งวัน' : `${esc(ev.startTime)} - ${esc(ev.endTime)}`}</div>
          <div class="cal-event-title">${esc(ev.title)}</div>
          ${ev.location ? `<div class="cal-event-loc"><i data-lucide="map-pin" style="width:12px;height:12px;"></i> <span>${esc(ev.location)}</span></div>` : ''}
        </div>
        <span class="cal-cat-pill" style="background:${col.soft};color:${col.hex};">${esc(ev.categoryLabel || 'งาน')}</span>
      </article>
    `;
  },

  /* ==================== 8. การ์ดสรุปการใช้งาน + กราฟ Donut Chart (SVG) ==================== */

  _renderDonutSummaryCard(stats) {
    const esc = NEXUS.UI.escapeHtml;
    const cats = (stats && Array.isArray(stats.byCategory)) ? stats.byCategory : [];
    const totalHours = stats ? Number(stats.totalHours || 0) : 0;
    const totalMinutes = stats ? Number(stats.totalMinutes || 0) : 0;
    const freeHours = stats ? Number(stats.freeHours || 0) : 0;

    const titleMap = {
      day: 'สรุปการใช้งานวันนี้',
      week: 'สรุปการใช้งานสัปดาห์นี้',
      month: 'สรุปการใช้งานเดือนนี้',
      year: 'สรุปการใช้งานตลอดปี'
    };
    const subCenterMap = {
      day: 'รวมทั้งวัน',
      week: 'รวมสัปดาห์',
      month: 'รวมเดือนนี้',
      year: 'รวมทั้งปี'
    };

    const r = 44;
    const C = 2 * Math.PI * r;
    let accLen = 0;

    const segmentsHtml = totalMinutes > 0
      ? cats.filter(c => c.minutes > 0).map(c => {
          const segLen = (c.minutes / totalMinutes) * C;
          const offset = -accLen;
          accLen += segLen;
          return `
            <circle
              cx="60"
              cy="60"
              r="${r}"
              fill="none"
              stroke="${c.color}"
              stroke-width="15"
              stroke-dasharray="${segLen.toFixed(2)} ${(C - segLen).toFixed(2)}"
              stroke-dashoffset="${offset.toFixed(2)}"
            />
          `;
        }).join('')
      : `<circle cx="60" cy="60" r="${r}" fill="none" stroke="var(--border-color, #e2e8f0)" stroke-width="15" />`;

    return `
      <section class="cal-summary-card">
        <div class="cal-summary-head">
          <div style="display:flex;align-items:center;gap:8px;">
            <i data-lucide="bar-chart-3" style="width:18px;height:18px;color:#2563eb;"></i>
            <strong>${esc(titleMap[this._viewMode] || 'สรุปการใช้งาน')}</strong>
          </div>
          <button type="button" id="btnCalSummaryMore" class="btn btn-ghost btn-sm" style="color:#2563eb;">
            ดูเพิ่มเติม <i data-lucide="chevron-right" style="width:14px;height:14px;"></i>
          </button>
        </div>

        <div class="cal-donut-layout">
          <div class="cal-donut-wrap">
            <svg viewBox="0 0 120 120" class="cal-donut-svg">
              <circle cx="60" cy="60" r="${r}" fill="none" stroke="var(--bg-hover, #e2e8f0)" stroke-width="15" />
              ${segmentsHtml}
            </svg>
            <div class="cal-donut-center">
              <strong>${totalHours} ชม.</strong>
              <span>${esc(subCenterMap[this._viewMode] || 'รวม')}</span>
            </div>
          </div>

          <div class="cal-donut-legend">
            ${cats.map(c => `
              <div class="cal-legend-row">
                <div style="display:flex;align-items:center;gap:8px;min-width:0;">
                  <span class="cal-legend-dot" style="background:${c.color};"></span>
                  <span class="cal-legend-name">${esc(c.label)}</span>
                </div>
                <div class="cal-legend-val">
                  <strong>${c.hours} ชม.</strong>
                  <span>(${c.pct}%)</span>
                </div>
              </div>
            `).join('')}

            ${this._viewMode === 'day' ? `
              <div class="cal-free-time-pill">
                <i data-lucide="clock" style="width:14px;height:14px;color:#7c3aed;"></i>
                <span>เวลาว่างในกรอบงาน (${esc(this._workStart)}–${esc(this._workEnd)}): <strong>${freeHours} ชม.</strong></span>
              </div>
            ` : ''}

            <button type="button" id="btnCalSideFreeSlots" class="btn btn-outline btn-sm" style="width:100%;justify-content:center;margin-top:6px;">
              <i data-lucide="clipboard-list"></i> สร้างสรุปเวลาว่างส่ง LINE
            </button>
          </div>
        </div>
      </section>
    `;
  },

  /* ==================== 9. Modal เพิ่ม / แก้ไข นัดหมาย + Conflict Guard + Meeting Packet ==================== */

  async openEventModal(editEvent = null, defaults = {}) {
    if (NEXUS.AUTH && NEXUS.AUTH.isImpersonating()) {
      return NEXUS.UI.toast('กรุณาออกจากโหมดจำลองมุมมองก่อนสร้างหรือแก้ไขนัดหมาย', 'error');
    }

    this._injectCalendarV8StylesOnce();

    if (this._calendars.length === 0) {
      try {
        NEXUS.UI.showLoading('กำลังโหลดรายชื่อปฏิทิน Google Calendar...');
        const res = await NEXUS.API.call('cal_list_calendars', {});
        this._calendars = Array.isArray(res.calendars) ? res.calendars : [];
        this._selectedCalendarIds = Array.isArray(res.selectedCalendarIds) ? res.selectedCalendarIds : [];
        this._defaultCalendarId = res.defaultCalendarId || (this._calendars[0] ? this._calendars[0].id : '');
      } catch (err) {
        NEXUS.UI.hideLoading();
        return NEXUS.UI.toast(err.message || 'โหลดรายชื่อปฏิทินไม่สำเร็จ', 'error');
      } finally {
        NEXUS.UI.hideLoading();
      }
    }

    const isEdit = Boolean(editEvent);
    const esc = NEXUS.UI.escapeHtml;
    const initTitle = isEdit ? (editEvent.title || '') : (defaults.title || '');
    const initDate = isEdit ? editEvent.date : (defaults.date || this._cursorDate || this.todayYmd());
    const initEndDate = isEdit ? editEvent.endDate : initDate;
    const initStart = isEdit ? editEvent.startTime : (defaults.startTime || '09:00');
    const initEnd = isEdit ? editEvent.endTime : (defaults.endTime || this._addMinutesToHm(initStart, 60));
    const initAllDay = isEdit ? Boolean(editEvent.allDay) : false;
    const initCat = isEdit ? (editEvent.category || 'work') : (defaults.category || 'work');
    const initColor = isEdit ? (editEvent.colorKey || 'blue') : (initCat === 'personal' ? 'green' : (initCat === 'other' ? 'purple' : 'blue'));
    const initIcon = isEdit ? (editEvent.icon || 'briefcase') : 'briefcase';
    const initCalId = isEdit ? (editEvent.calendarId || this._defaultCalendarId) : this._defaultCalendarId;
    const initLocation = isEdit ? (editEvent.location || '') : (defaults.location || '');
    const initDesc = isEdit ? (editEvent.description || '') : (defaults.description || '');

    const writableCals = this._calendars.filter(c => c.isOwnedByMe);
    const calOptions = writableCals.length > 0 ? writableCals : this._calendars;

    const bodyHtml = `
      <form id="calEventForm" class="auth-form">
        <div class="form-group">
          <label for="cevTitle">หัวข้อนัดหมาย / กิจกรรม <span style="color:var(--danger);">*</span></label>
          <input type="text" id="cevTitle" value="${esc(initTitle)}" placeholder="เช่น ประชุมประจำสัปดาห์ หรือ ตรวจสอบเอกสารราชการ" required />
        </div>

        <div class="form-row">
          <div class="form-group">
            <label for="cevDate">วันที่เริ่มต้น</label>
            <input type="date" id="cevDate" value="${esc(initDate)}" required />
          </div>
          <div class="form-group">
            <label for="cevEndDate">วันที่สิ้นสุด</label>
            <input type="date" id="cevEndDate" value="${esc(initEndDate)}" required />
          </div>
        </div>

        <div style="display:flex;align-items:center;justify-content:space-between;flex-wrap:wrap;gap:8px;">
          <label class="check-chip" style="padding:5px 10px;">
            <input type="checkbox" id="cevAllDay" ${initAllDay ? 'checked' : ''} />
            <span>กิจกรรมทั้งวัน (All Day)</span>
          </label>

          <div id="cevDurChips" class="${initAllDay ? 'hidden' : ''}" style="display:flex;gap:5px;flex-wrap:wrap;">
            <button type="button" class="spotlight-chip" data-cev-dur="30">+30 น.</button>
            <button type="button" class="spotlight-chip" data-cev-dur="60">+1 ชม.</button>
            <button type="button" class="spotlight-chip" data-cev-dur="90">+1.5 ชม.</button>
            <button type="button" class="spotlight-chip" data-cev-dur="120">+2 ชม.</button>
          </div>
        </div>

        <div id="cevTimeRow" class="form-row ${initAllDay ? 'hidden' : ''}">
          <div class="form-group">
            <label for="cevStartTime">เวลาเริ่ม</label>
            <input type="time" id="cevStartTime" value="${esc(initStart)}" />
          </div>
          <div class="form-group">
            <label for="cevEndTime">เวลาสิ้นสุด</label>
            <input type="time" id="cevEndTime" value="${esc(initEnd)}" />
          </div>
        </div>

        <!-- [ใหม่] เรดาร์ตรวจนัดชน + เผื่อเวลาเดินทาง (Conflict & Buffer Guard) -->
        <div id="cevGuardHost" class="cal-guard-stack"></div>

        <div class="form-row">
          <div class="form-group">
            <label for="cevCategory">หมวดหมู่ (สำหรับสรุปกราฟ)</label>
            <select id="cevCategory">
              <option value="work"${initCat === 'work' ? ' selected' : ''}>งาน</option>
              <option value="personal"${initCat === 'personal' ? ' selected' : ''}>ส่วนตัว</option>
              <option value="other"${initCat === 'other' ? ' selected' : ''}>อื่นๆ</option>
            </select>
          </div>
          <div class="form-group">
            <label for="cevCalendarId">บันทึกเข้าปฏิทิน Google Calendar</label>
            <select id="cevCalendarId">
              ${calOptions.map(c => `<option value="${esc(c.id)}"${c.id === initCalId ? ' selected' : ''}>${esc(c.name)}</option>`).join('')}
            </select>
          </div>
        </div>

        <div class="form-row">
          <div class="form-group">
            <label>สีแถบกิจกรรม</label>
            <div class="cal-swatch-row" id="cevColorRow">
              ${this.COLOR_OPTIONS.map(c => `
                <button
                  type="button"
                  class="cal-swatch-btn ${c.key === initColor ? 'active' : ''}"
                  data-cev-color="${c.key}"
                  style="background:${c.hex};"
                  title="${esc(c.label)}"
                ></button>
              `).join('')}
            </div>
            <input type="hidden" id="cevColorKey" value="${esc(initColor)}" />
          </div>

          <div class="form-group">
            <label>ไอคอนกิจกรรม</label>
            <div class="cal-icon-pick-row" id="cevIconRow">
              ${this.ICON_OPTIONS.map(ic => `
                <button
                  type="button"
                  class="cal-icon-pick-btn ${ic.key === initIcon ? 'active' : ''}"
                  data-cev-icon="${ic.key}"
                  title="${esc(ic.label)}"
                >
                  <i data-lucide="${ic.key}"></i>
                </button>
              `).join('')}
            </div>
            <input type="hidden" id="cevIconKey" value="${esc(initIcon)}" />
          </div>
        </div>

        <div class="form-row">
          <div class="form-group">
            <label for="cevLocation">สถานที่ / ลิงก์ประชุม</label>
            <input type="text" id="cevLocation" value="${esc(initLocation)}" placeholder="เช่น ห้องประชุม ชั้น 2 หรือ Zoom" />
          </div>
          <div class="form-group">
            <label for="cevReminder">แจ้งเตือนล่วงหน้า (Google Calendar)</label>
            <select id="cevReminder">
              <option value="0">ตรงเวลา (0 นาที)</option>
              <option value="10">10 นาที</option>
              <option value="15" selected>15 นาที (แนะนำ)</option>
              <option value="30">30 นาที</option>
              <option value="60">1 ชั่วโมง</option>
              <option value="-1">ไม่แจ้งเตือน</option>
            </select>
          </div>
        </div>

        <div class="form-group">
          <label for="cevDesc">รายละเอียดเพิ่มเติม</label>
          <textarea id="cevDesc" rows="3" placeholder="บันทึกวาระการประชุม หรือสิ่งที่ต้องเตรียม...">${esc(initDesc)}</textarea>
        </div>

        <!-- [ใหม่] แฟ้มประกอบการประชุมอัตโนมัติ (Meeting Packet Auto-Attach) -->
        <div id="cevMeetingPacketHost"></div>
      </form>
    `;

    const footerHtml = `
      ${isEdit ? `
        <button type="button" id="btnCevDelete" class="btn btn-danger" style="margin-right:auto;">
          <i data-lucide="trash-2"></i> ลบนัดหมาย
        </button>
      ` : ''}
      <button type="button" class="btn btn-outline" onclick="NEXUS.UI.closeModal()">ยกเลิก</button>
      <button type="button" id="btnCevSave" class="btn btn-primary">
        <i data-lucide="save"></i> ${isEdit ? 'บันทึกการแก้ไข' : 'บันทึกลง Google Calendar'}
      </button>
    `;

    NEXUS.UI.openModal(
      isEdit ? 'รายละเอียด & แก้ไขนัดหมาย' : 'เพิ่มนัดหมายใหม่',
      bodyHtml,
      footerHtml,
      { large: true }
    );

    this._bindEventFormModal(editEvent);
  },

  _bindEventFormModal(editEvent) {
    const isEdit = Boolean(editEvent);
    const titleEl = document.getElementById('cevTitle');
    const allDayChk = document.getElementById('cevAllDay');
    const timeRow = document.getElementById('cevTimeRow');
    const durChips = document.getElementById('cevDurChips');
    const dateEl = document.getElementById('cevDate');
    const endDateEl = document.getElementById('cevEndDate');
    const startTimeEl = document.getElementById('cevStartTime');
    const endTimeEl = document.getElementById('cevEndTime');
    const locEl = document.getElementById('cevLocation');
    const descEl = document.getElementById('cevDesc');
    const catSel = document.getElementById('cevCategory');
    const colorHidden = document.getElementById('cevColorKey');
    const iconHidden = document.getElementById('cevIconKey');

    const runGuard = () => this._refreshEventGuardUi(editEvent);
    const runPacket = () => this._refreshMeetingPacketUi(editEvent);

    if (allDayChk) {
      allDayChk.addEventListener('change', () => {
        if (timeRow) timeRow.classList.toggle('hidden', allDayChk.checked);
        if (durChips) durChips.classList.toggle('hidden', allDayChk.checked);
        runGuard();
      });
    }

    if (dateEl && endDateEl) {
      dateEl.addEventListener('change', () => {
        if (!endDateEl.value || endDateEl.value < dateEl.value) {
          endDateEl.value = dateEl.value;
        }
        runGuard();
      });
    }

    [startTimeEl, endTimeEl, locEl].forEach(el => {
      if (!el) return;
      el.addEventListener('input', runGuard);
      el.addEventListener('change', runGuard);
    });

    [titleEl, locEl, descEl].forEach(el => {
      if (!el) return;
      el.addEventListener('input', runPacket);
    });

    document.querySelectorAll('#cevDurChips [data-cev-dur]').forEach(btn => {
      btn.addEventListener('click', () => {
        const mins = Number(btn.getAttribute('data-cev-dur') || 60);
        if (startTimeEl && endTimeEl) {
          endTimeEl.value = this._addMinutesToHm(startTimeEl.value || '09:00', mins);
          runGuard();
        }
      });
    });

    if (catSel && !isEdit) {
      catSel.addEventListener('change', () => {
        const defColor = catSel.value === 'personal' ? 'green' : (catSel.value === 'other' ? 'purple' : 'blue');
        if (colorHidden) colorHidden.value = defColor;
        document.querySelectorAll('#cevColorRow [data-cev-color]').forEach(b => {
          b.classList.toggle('active', b.getAttribute('data-cev-color') === defColor);
        });
      });
    }

    document.querySelectorAll('#cevColorRow [data-cev-color]').forEach(btn => {
      btn.addEventListener('click', () => {
        const key = btn.getAttribute('data-cev-color');
        if (colorHidden) colorHidden.value = key;
        document.querySelectorAll('#cevColorRow [data-cev-color]').forEach(b => {
          b.classList.toggle('active', b.getAttribute('data-cev-color') === key);
        });
      });
    });

    document.querySelectorAll('#cevIconRow [data-cev-icon]').forEach(btn => {
      btn.addEventListener('click', () => {
        const key = btn.getAttribute('data-cev-icon');
        if (iconHidden) iconHidden.value = key;
        document.querySelectorAll('#cevIconRow [data-cev-icon]').forEach(b => {
          b.classList.toggle('active', b.getAttribute('data-cev-icon') === key);
        });
      });
    });

    const btnSave = document.getElementById('btnCevSave');
    if (btnSave) {
      btnSave.addEventListener('click', async () => {
        const title = (titleEl.value || '').trim();
        if (!title) return NEXUS.UI.toast('กรุณาระบุหัวข้อนัดหมาย', 'error');

        const payload = {
          eventId: isEdit ? editEvent.id : '',
          originalCalendarId: isEdit ? editEvent.calendarId : '',
          originalStartMs: isEdit ? editEvent.startMs : 0,
          calendarId: document.getElementById('cevCalendarId').value || this._defaultCalendarId,
          title,
          date: dateEl.value || this.todayYmd(),
          endDate: endDateEl.value || dateEl.value || this.todayYmd(),
          allDay: Boolean(allDayChk && allDayChk.checked),
          startTime: startTimeEl ? startTimeEl.value : '09:00',
          endTime: endTimeEl ? endTimeEl.value : '10:00',
          category: catSel ? catSel.value : 'work',
          colorKey: colorHidden ? colorHidden.value : 'blue',
          icon: iconHidden ? iconHidden.value : 'briefcase',
          location: (locEl.value || '').trim(),
          description: (descEl.value || '').trim(),
          reminderMinutes: Number(document.getElementById('cevReminder').value || 15)
        };

        try {
          NEXUS.UI.showLoading(isEdit ? 'กำลังอัปเดตใน Google Calendar...' : 'กำลังบันทึกนัดหมายลง Google Calendar...');
          await NEXUS.API.call('cal_event_save', payload);
          NEXUS.UI.closeModal();
          delete this._dayEventsCache[payload.date];
          this._loadedRangeKey = '';
          await this.refreshTodaySummarySilently();
          if (NEXUS.STATE.activeTab === 'calendar') {
            await this.loadEventsForCurrentView(true);
          } else if (NEXUS.STATE.activeTab === 'home' && NEXUS.MOD_HOME) {
            NEXUS.MOD_HOME.render();
          }
          NEXUS.UI.toast(isEdit ? 'อัปเดตนัดหมายใน Google Calendar แล้ว' : 'เพิ่มนัดหมายลง Google Calendar เรียบร้อยแล้ว', 'success');
        } catch (err) {
          NEXUS.UI.toast(err.message || 'บันทึกนัดหมายไม่สำเร็จ', 'error');
        } finally {
          NEXUS.UI.hideLoading();
        }
      });
    }

    const btnDel = document.getElementById('btnCevDelete');
    if (btnDel && isEdit) {
      btnDel.addEventListener('click', async () => {
        if (!window.confirm(`ต้องการลบนัดหมาย "${editEvent.title}" ออกจาก Google Calendar ใช่หรือไม่?`)) return;
        try {
          NEXUS.UI.showLoading('กำลังลบนัดหมายออกจาก Google Calendar...');
          await NEXUS.API.call('cal_event_delete', {
            eventId: editEvent.id,
            calendarId: editEvent.calendarId,
            startMs: editEvent.startMs
          });
          NEXUS.UI.closeModal();
          delete this._dayEventsCache[editEvent.date];
          this._loadedRangeKey = '';
          await this.refreshTodaySummarySilently();
          if (NEXUS.STATE.activeTab === 'calendar') {
            await this.loadEventsForCurrentView(true);
          } else if (NEXUS.STATE.activeTab === 'home' && NEXUS.MOD_HOME) {
            NEXUS.MOD_HOME.render();
          }
          NEXUS.UI.toast('ลบนัดหมายออกจาก Google Calendar เรียบร้อยแล้ว', 'success');
        } catch (err) {
          NEXUS.UI.toast(err.message || 'ลบนัดหมายไม่สำเร็จ', 'error');
        } finally {
          NEXUS.UI.hideLoading();
        }
      });
    }

    // รันเรดาร์กันชน + แฟ้มประกอบการประชุมทันทีตอนเปิด Modal
    runGuard();
    runPacket();
  },

  /* ==================== 9.1 [ใหม่] Conflict & Buffer Guard Engine ==================== */

  _getCachedEventsForDate(ymd) {
    if (!ymd) return null;
    if (Array.isArray(this._dayEventsCache[ymd])) {
      return this._dayEventsCache[ymd];
    }
    const range = this._computeCurrentRange();
    if (this._loadedRangeKey && ymd >= range.startDate && ymd <= range.endDate) {
      return this._events.filter(ev => ev.date <= ymd && ev.endDate >= ymd);
    }
    if (ymd === this.todayYmd() && NEXUS.STATE.calendarToday && NEXUS.STATE.calendarToday.date === ymd && Array.isArray(NEXUS.STATE.calendarToday.events)) {
      return NEXUS.STATE.calendarToday.events;
    }
    return null;
  },

  async _ensureDayEventsForGuard(ymd) {
    if (!ymd || Array.isArray(this._dayEventsCache[ymd])) return;
    if (this._dayEventsFetching[ymd]) return this._dayEventsFetching[ymd];

    const p = NEXUS.API.call('cal_events', { startDate: ymd, endDate: ymd })
      .then(res => {
        this._dayEventsCache[ymd] = Array.isArray(res.events) ? res.events : [];
      })
      .catch(() => {})
      .finally(() => {
        delete this._dayEventsFetching[ymd];
      });

    this._dayEventsFetching[ymd] = p;
    return p;
  },

  _analyzeConflictAndBuffer({ ymd, startTime, endTime, location, excludeId, dayEvents }) {
    const startMin = this._hmToMinutes(startTime);
    const endMin = this._hmToMinutes(endTime);
    const conflicts = [];
    const bufferWarnings = [];

    if (endMin <= startMin) {
      return { invalidTime: true, conflicts, bufferWarnings, suggestedNextSlot: null };
    }

    const normLoc = s => String(s || '').trim().toLowerCase().replace(/\s+/g, ' ');
    const curLoc = normLoc(location);
    const others = (dayEvents || []).filter(ev => !ev.allDay && ev.id !== excludeId);

    others.forEach(ev => {
      const evStart = this._hmToMinutes(ev.startTime);
      const evEnd = this._hmToMinutes(ev.endTime);

      // 1. ทับซ้อนเวลา
      if (startMin < evEnd && endMin > evStart) {
        conflicts.push(ev);
        return;
      }

      // 2. เช็กเวลาเดินทาง (ห่าง < 30 นาที และสถานที่ต่างกันหรือมีนัดนอกสถานที่)
      const gapBefore = startMin - evEnd; // ev จบก่อนเราเริ่ม
      const gapAfter = evStart - endMin;  // เราจบก่อน ev เริ่ม
      const evLoc = normLoc(ev.location);
      const hasLocationDiff = (curLoc || evLoc) && curLoc !== evLoc;

      if (gapBefore >= 0 && gapBefore < 30 && hasLocationDiff) {
        bufferWarnings.push({
          ev,
          gap: gapBefore,
          direction: 'before'
        });
      } else if (gapAfter >= 0 && gapAfter < 30 && hasLocationDiff) {
        bufferWarnings.push({
          ev,
          gap: gapAfter,
          direction: 'after'
        });
      }
    });

    // คำนวณช่วงเวลาว่างถัดไปที่ลงได้พอดีความยาวนัดนี้
    let suggestedNextSlot = null;
    if (conflicts.length > 0) {
      const dur = Math.max(30, endMin - startMin);
      const workEndMin = Math.max(21 * 60, this._hmToMinutes(this._workEnd || '17:00'));
      const intervals = others
        .map(ev => [this._hmToMinutes(ev.startTime), this._hmToMinutes(ev.endTime)])
        .sort((a, b) => a[0] - b[0]);

      let probe = startMin;
      for (const [bs, be] of intervals) {
        if (probe + dur <= bs) break;
        if (probe < be) probe = be;
      }
      if (probe + dur <= workEndMin) {
        suggestedNextSlot = {
          startTime: this._minutesToHm(probe),
          endTime: this._minutesToHm(probe + dur)
        };
      }
    }

    return { invalidTime: false, conflicts, bufferWarnings, suggestedNextSlot };
  },

  async _refreshEventGuardUi(editEvent) {
    const host = document.getElementById('cevGuardHost');
    if (!host) return;

    const allDay = Boolean((document.getElementById('cevAllDay') || {}).checked);
    if (allDay) {
      host.innerHTML = '';
      return;
    }

    const ymd = (document.getElementById('cevDate') || {}).value || this.todayYmd();
    const startTime = (document.getElementById('cevStartTime') || {}).value || '09:00';
    const endTime = (document.getElementById('cevEndTime') || {}).value || '10:00';
    const location = (document.getElementById('cevLocation') || {}).value || '';
    const excludeId = editEvent ? editEvent.id : '';

    let dayEvents = this._getCachedEventsForDate(ymd);
    if (dayEvents === null) {
      host.innerHTML = `<div class="text-xs text-muted" style="padding:4px 2px;">กำลังตรวจตารางวันที่ ${NEXUS.UI.escapeHtml(this._formatShortYmdTH(ymd))} เพื่อกันนัดชน...</div>`;
      await this._ensureDayEventsForGuard(ymd);
      if (!document.getElementById('cevGuardHost')) return;
      const curYmd = (document.getElementById('cevDate') || {}).value;
      if (curYmd !== ymd) return;
      dayEvents = this._getCachedEventsForDate(ymd) || [];
    }

    const esc = NEXUS.UI.escapeHtml;
    const res = this._analyzeConflictAndBuffer({ ymd, startTime, endTime, location, excludeId, dayEvents });

    if (res.invalidTime) {
      host.innerHTML = `
        <div class="cal-guard-box is-conflict">
          <i data-lucide="alert-circle" style="width:17px;height:17px;color:#dc2626;flex-shrink:0;margin-top:1px;"></i>
          <div><span class="cal-guard-title">เวลาสิ้นสุดต้องอยู่หลังเวลาเริ่มต้น</span></div>
        </div>
      `;
      if (window.lucide) window.lucide.createIcons({ nodes: [host] });
      return;
    }

    const blocks = [];

    if (res.conflicts.length > 0) {
      blocks.push(`
        <div class="cal-guard-box is-conflict">
          <i data-lucide="alert-triangle" style="width:18px;height:18px;color:#dc2626;flex-shrink:0;margin-top:2px;"></i>
          <div style="flex:1;min-width:0;">
            <span class="cal-guard-title">⚠️ เวลาทับซ้อนกับนัดอื่น (${res.conflicts.length} รายการ)</span>
            <ul class="cal-guard-list">
              ${res.conflicts.map(ev => `
                <li><strong>${esc(ev.startTime)}–${esc(ev.endTime)} น.</strong> ${esc(ev.title)}${ev.location ? ` (${esc(ev.location)})` : ''}</li>
              `).join('')}
            </ul>
            ${res.suggestedNextSlot ? `
              <div class="cal-guard-actions">
                <button type="button" id="btnCevShiftNextSlot" class="btn btn-outline btn-sm" style="border-color:#dc2626;color:#dc2626;font-size:0.75rem;">
                  <i data-lucide="wand-2"></i> เลื่อนไปเวลาว่าง ${esc(res.suggestedNextSlot.startTime)}–${esc(res.suggestedNextSlot.endTime)} น.
                </button>
              </div>
            ` : ''}
          </div>
        </div>
      `);
    }

    if (res.bufferWarnings.length > 0) {
      blocks.push(`
        <div class="cal-guard-box is-buffer">
          <i data-lucide="car" style="width:18px;height:18px;color:#d97706;flex-shrink:0;margin-top:2px;"></i>
          <div style="flex:1;min-width:0;">
            <span class="cal-guard-title">🚗 เตือนเวลาเดินทางกระชั้นชิด (Buffer Time น้อยกว่า 30 นาที)</span>
            <ul class="cal-guard-list">
              ${res.bufferWarnings.map(w => `
                <li>
                  ${w.direction === 'before'
                    ? `จบก่อนหน้าเพียง <strong>${w.gap} นาที</strong>: ${esc(w.ev.title)} (${esc(w.ev.startTime)}–${esc(w.ev.endTime)}${w.ev.location ? ` • ${esc(w.ev.location)}` : ''})`
                    : `มีนัดต่อในอีก <strong>${w.gap} นาที</strong>: ${esc(w.ev.title)} (${esc(w.ev.startTime)}–${esc(w.ev.endTime)}${w.ev.location ? ` • ${esc(w.ev.location)}` : ''})`
                  }
                </li>
              `).join('')}
            </ul>
          </div>
        </div>
      `);
    }

    if (blocks.length === 0 && dayEvents.length > 0) {
      blocks.push(`
        <div class="cal-guard-box is-ok">
          <i data-lucide="shield-check" style="width:15px;height:15px;flex-shrink:0;"></i>
          <span>ช่วงเวลานี้ว่าง ไม่ชนกับนัดอื่นในวันที่ ${esc(this._formatShortYmdTH(ymd))}</span>
        </div>
      `);
    }

    host.innerHTML = blocks.join('');
    if (window.lucide) window.lucide.createIcons({ nodes: [host] });

    const btnShift = document.getElementById('btnCevShiftNextSlot');
    if (btnShift && res.suggestedNextSlot) {
      btnShift.addEventListener('click', () => {
        const sEl = document.getElementById('cevStartTime');
        const eEl = document.getElementById('cevEndTime');
        if (sEl) sEl.value = res.suggestedNextSlot.startTime;
        if (eEl) eEl.value = res.suggestedNextSlot.endTime;
        this._refreshEventGuardUi(editEvent);
        NEXUS.UI.toast(`ขยับเวลาเป็น ${res.suggestedNextSlot.startTime}–${res.suggestedNextSlot.endTime} น. แล้ว`, 'success');
      });
    }
  },

  _countConflictsInDay(ymd) {
    const timed = this._events
      .filter(ev => !ev.allDay && ev.date <= ymd && ev.endDate >= ymd)
      .map(ev => ({ s: this._hmToMinutes(ev.startTime), e: this._hmToMinutes(ev.endTime) }))
      .sort((a, b) => a.s - b.s);
    let count = 0;
    for (let i = 0; i < timed.length; i++) {
      for (let j = i + 1; j < timed.length; j++) {
        if (timed[j].s < timed[i].e) count++;
        else break;
      }
    }
    return count;
  },

  /* ==================== 9.2 [ใหม่] Meeting Packet Auto-Attach ==================== */

  _extractMeetingKeywords(title, location, description) {
    const combined = `${title || ''} ${location || ''} ${description || ''}`.toLowerCase();
    const rawTokens = combined
      .split(/[\s,.;:!?()[\]{}/\\|–—\-'"@#]+/)
      .map(s => s.trim())
      .filter(s => s.length >= 2 && !this.PACKET_STOPWORDS.has(s));

    return {
      fullText: combined,
      tokens: Array.from(new Set(rawTokens)).slice(0, 12)
    };
  },

  _findMeetingPacketMatches(title, location, description) {
    const { fullText, tokens } = this._extractMeetingKeywords(title, location, description);
    if (!fullText.trim()) return { vault: [], notes: [] };

    const scoreItem = (fields, primaryTitle, tagsArr) => {
      const hay = fields.join(' ').toLowerCase();
      let score = 0;

      // 1. จับคีย์เวิร์ดจากชื่อประชุมไปหาในไฟล์/โน้ต
      tokens.forEach(tk => {
        if (primaryTitle && primaryTitle.toLowerCase().includes(tk)) score += 3;
        else if (hay.includes(tk)) score += 1.5;
      });

      // 2. จับย้อนกลับ (กรณีภาษาไทยพิมพ์ติดกัน): ชื่อเรื่อง/แท็กของไฟล์หรือโน้ตปรากฏในชื่อประชุม
      const pLower = String(primaryTitle || '').trim().toLowerCase();
      if (pLower.length >= 3 && fullText.includes(pLower)) score += 4;
      (tagsArr || []).forEach(tg => {
        const tl = String(tg || '').trim().toLowerCase();
        if (tl.length >= 2 && !this.PACKET_STOPWORDS.has(tl) && fullText.includes(tl)) {
          score += 3;
        }
      });

      return score;
    };

    const vaultMatches = [];
    if (NEXUS.RBAC && NEXUS.RBAC.canAccessApp('vault') && Array.isArray(NEXUS.STATE.vaultItems)) {
      NEXUS.STATE.vaultItems.forEach(v => {
        if (String(v.isPersonal).toLowerCase() === 'true') return;
        const tags = Array.isArray(v.tags) ? v.tags : String(v.tags || '').split(',');
        const sc = scoreItem([v.title, v.category, v.summary, tags.join(' ')], v.title, tags);
        if (sc >= 1.5) vaultMatches.push({ item: v, score: sc });
      });
      vaultMatches.sort((a, b) => b.score - a.score);
    }

    const noteMatches = [];
    if (NEXUS.RBAC && NEXUS.RBAC.canAccessApp('notes') && Array.isArray(NEXUS.STATE.notesItems)) {
      NEXUS.STATE.notesItems.forEach(n => {
        const tags = Array.isArray(n.tags) ? n.tags : String(n.tags || '').split(',');
        const sc = scoreItem([n.title, n.category, n.content, tags.join(' ')], n.title, tags);
        if (sc >= 1.5) noteMatches.push({ item: n, score: sc });
      });
      noteMatches.sort((a, b) => b.score - a.score);
    }

    return {
      vault: vaultMatches.slice(0, 4).map(x => x.item),
      notes: noteMatches.slice(0, 4).map(x => x.item)
    };
  },

  _refreshMeetingPacketUi(editEvent) {
    const host = document.getElementById('cevMeetingPacketHost');
    if (!host) return;

    const canVault = NEXUS.RBAC && NEXUS.RBAC.canAccessApp('vault');
    const canNotes = NEXUS.RBAC && NEXUS.RBAC.canAccessApp('notes');
    if (!canVault && !canNotes) {
      host.innerHTML = '';
      return;
    }

    const title = ((document.getElementById('cevTitle') || {}).value || '').trim();
    const location = ((document.getElementById('cevLocation') || {}).value || '').trim();
    const desc = ((document.getElementById('cevDesc') || {}).value || '').trim();
    const esc = NEXUS.UI.escapeHtml;

    const matches = this._findMeetingPacketMatches(title, location, desc);
    this._packetItemsCache = matches;
    const totalMatches = matches.vault.length + matches.notes.length;

    host.innerHTML = `
      <div class="cal-packet-box">
        <div class="cal-packet-head">
          <div style="display:flex;align-items:center;gap:7px;">
            <i data-lucide="briefcase" style="width:16px;height:16px;color:var(--navy-700);"></i>
            <strong class="text-sm">แฟ้มประกอบการประชุม (Meeting Packet)</strong>
            <span class="badge ${totalMatches > 0 ? 'badge-navy' : 'badge-muted'}">${totalMatches} รายการ</span>
          </div>

          ${canNotes ? `
            <button type="button" id="btnCevCreateMeetingNote" class="btn btn-outline btn-sm" style="font-size:0.75rem;padding:4px 10px;">
              <i data-lucide="notebook-pen"></i> + สร้างบันทึกการประชุม
            </button>
          ` : ''}
        </div>

        ${totalMatches === 0 ? `
          <div class="text-xs text-muted">
            ${title
              ? 'ยังไม่พบไฟล์ในคลังเอกสารหรือสมุดโน้ตที่ชื่อตรงกับนัดนี้ — กด "+ สร้างบันทึกการประชุม" เพื่อเตรียมสมุดจดได้ทันที'
              : 'พิมพ์หัวข้อการประชุมด้านบน ระบบจะดึงไฟล์ใน Smart Vault และบันทึกใน Notes ที่เกี่ยวข้องมาวางให้โดยอัตโนมัติ'}
          </div>
        ` : `
          <div class="cal-packet-list">
            ${matches.notes.map((n, idx) => `
              <button type="button" class="cal-packet-item" data-pkt-note-idx="${idx}">
                <span class="cal-packet-ico" style="background:rgba(15,118,110,0.12);color:#0f766e;">
                  <i data-lucide="notebook-pen"></i>
                </span>
                <div class="cal-packet-meta">
                  <div class="cal-packet-name">${esc(n.title || 'บันทึกไม่มีชื่อ')}</div>
                  <div class="cal-packet-sub">สมุดโน้ต • ${esc(n.category || 'ทั่วไป')} • ${esc(NEXUS.UI.formatDateTH(n.updatedAt))}</div>
                </div>
                <span class="badge badge-muted" style="font-size:0.68rem;">เปิดโน้ต</span>
              </button>
            `).join('')}

            ${matches.vault.map((v, idx) => {
              const isLink = v.type === 'link';
              const isImg = v.type === 'image';
              return `
                <button type="button" class="cal-packet-item" data-pkt-vault-idx="${idx}">
                  <span class="cal-packet-ico" style="background:rgba(29,78,216,0.12);color:#1d4ed8;">
                    <i data-lucide="${isImg ? 'image' : (isLink ? 'link-2' : 'file-text')}"></i>
                  </span>
                  <div class="cal-packet-meta">
                    <div class="cal-packet-name">${esc(v.title || 'เอกสาร')}</div>
                    <div class="cal-packet-sub">คลังเอกสาร • ${esc(v.category || 'ทั่วไป')} • ${esc(NEXUS.UI.formatDateTH(v.updatedAt))}</div>
                  </div>
                  <span class="badge badge-navy" style="font-size:0.68rem;">เปิดดู</span>
                </button>
              `;
            }).join('')}
          </div>
        `}
      </div>
    `;

    if (window.lucide) window.lucide.createIcons({ nodes: [host] });

    // ผูกปุ่มเปิดโน้ต
    host.querySelectorAll('[data-pkt-note-idx]').forEach(btn => {
      btn.addEventListener('click', () => {
        const note = this._packetItemsCache.notes[Number(btn.getAttribute('data-pkt-note-idx'))];
        if (!note) return;
        NEXUS.UI.closeModal();
        NEXUS.APP.navigate('notes');
        setTimeout(() => {
          if (NEXUS.MOD_NOTES && typeof NEXUS.MOD_NOTES.openNoteReader === 'function') {
            NEXUS.MOD_NOTES.openNoteReader(note);
          }
        }, 80);
      });
    });

    // ผูกปุ่มเปิดไฟล์ในคลังเอกสาร
    host.querySelectorAll('[data-pkt-vault-idx]').forEach(btn => {
      btn.addEventListener('click', () => {
        const item = this._packetItemsCache.vault[Number(btn.getAttribute('data-pkt-vault-idx'))];
        if (!item) return;
        NEXUS.UI.closeModal();
        NEXUS.APP.navigate('vault');
        setTimeout(() => {
          if (NEXUS.MOD_VAULT && typeof NEXUS.MOD_VAULT.openItemPreview === 'function') {
            NEXUS.MOD_VAULT.openItemPreview(item);
          }
        }, 80);
      });
    });

    // ผูกปุ่ม "+ สร้างบันทึกการประชุม"
    const btnCreateNote = document.getElementById('btnCevCreateMeetingNote');
    if (btnCreateNote) {
      btnCreateNote.addEventListener('click', () => this._createMeetingNoteFromModal(editEvent));
    }
  },

  async _createMeetingNoteFromModal(editEvent) {
    const title = ((document.getElementById('cevTitle') || {}).value || (editEvent && editEvent.title) || '').trim() || 'บันทึกการประชุม';
    const ymd = (document.getElementById('cevDate') || {}).value || this.todayYmd();
    const allDay = Boolean((document.getElementById('cevAllDay') || {}).checked);
    const startTime = (document.getElementById('cevStartTime') || {}).value || '09:00';
    const endTime = (document.getElementById('cevEndTime') || {}).value || '10:00';
    const location = ((document.getElementById('cevLocation') || {}).value || '').trim();
    const desc = ((document.getElementById('cevDesc') || {}).value || '').trim();

    const dateTH = this._formatFullThaiDate(ymd);
    const timeText = allDay ? 'ทั้งวัน' : `${startTime} – ${endTime} น.`;

    const templateContent = [
      `📅 วัน-เวลา: ${dateTH} (${timeText})`,
      location ? `📍 สถานที่: ${location}` : '',
      '',
      '1. วาระ / ประเด็นสำคัญ:',
      desc ? `- ${desc}` : '- ',
      '',
      '2. สรุปมติที่ประชุม / ข้อสั่งการ:',
      '- ',
      '',
      '3. รายการติดตาม (Action Items):',
      '[ ] '
    ].filter(line => line !== null && line !== undefined).join('\n');

    try {
      NEXUS.UI.showLoading('กำลังสร้างบันทึกการประชุมในสมุดโน้ต...');
      const res = await NEXUS.API.call('notes_save', {
        id: '',
        title: `บันทึกการประชุม: ${title}`,
        content: templateContent,
        category: 'บันทึกการประชุม',
        color: 'navy',
        tags: ['ประชุม', this._formatShortYmdTH(ymd)],
        pinned: false,
        visibility: 'owner'
      });

      if (res && res.item) {
        if (!Array.isArray(NEXUS.STATE.notesItems)) NEXUS.STATE.notesItems = [];
        NEXUS.STATE.notesItems.unshift(res.item);
        if (NEXUS.MOD_NOTES) {
          NEXUS.MOD_NOTES._items = NEXUS.STATE.notesItems;
          NEXUS.MOD_NOTES._loaded = true;
        }
        if (NEXUS.APP && NEXUS.APP.saveLocalCache) NEXUS.APP.saveLocalCache();

        NEXUS.UI.closeModal();
        NEXUS.APP.navigate('notes');
        setTimeout(() => {
          if (NEXUS.MOD_NOTES && typeof NEXUS.MOD_NOTES.openEditorModal === 'function') {
            NEXUS.MOD_NOTES.openEditorModal(res.item);
          } else if (NEXUS.MOD_NOTES && typeof NEXUS.MOD_NOTES.openNoteReader === 'function') {
            NEXUS.MOD_NOTES.openNoteReader(res.item);
          }
        }, 90);
        NEXUS.UI.toast('สร้างบันทึกการประชุมเรียบร้อยแล้ว พร้อมจดต่อได้ทันที', 'success');
      }
    } catch (err) {
      NEXUS.UI.toast(err.message || 'สร้างบันทึกการประชุมไม่สำเร็จ', 'error');
    } finally {
      NEXUS.UI.hideLoading();
    }
  },

  /* ==================== 9.3 [ใหม่] 1-Click Free Slots Generator ==================== */

  openFreeSlotsModal() {
    this._injectCalendarV8StylesOnce();
    const esc = NEXUS.UI.escapeHtml;

    const state = {
      preset: '3days',      // 'today' | '3days' | 'workweek' | '7days'
      minMinutes: 60,       // 30 | 60 | 90 | 120
      skipWeekend: true,
      skipLunch: true,
      workStart: this._workStart || '08:30',
      workEnd: this._workEnd || '17:00',
      events: [],
      slotsByDay: []
    };

    const bodyHtml = `
      <div style="display:flex;flex-direction:column;gap:14px;">
        <section class="cert-panel">
          <div style="margin-bottom:8px;">
            <strong class="text-sm" style="display:block;margin-bottom:6px;">1. เลือกช่วงวันที่ต้องการหาเวลาว่าง</strong>
            <div class="cal-fslot-pills" id="fsPresetPills">
              <button type="button" class="cal-fslot-pill" data-fs-preset="today">วันนี้</button>
              <button type="button" class="cal-fslot-pill active" data-fs-preset="3days">3 วันข้างหน้า</button>
              <button type="button" class="cal-fslot-pill" data-fs-preset="workweek">สัปดาห์ทำงาน (จ.–ศ.)</button>
              <button type="button" class="cal-fslot-pill" data-fs-preset="7days">7 วันข้างหน้า</button>
            </div>
          </div>

          <div class="form-row" style="gap:8px;margin-top:10px;">
            <div class="form-group">
              <label for="fsMinDur">ช่วงว่างขั้นต่ำ</label>
              <select id="fsMinDur">
                <option value="30">30 นาทีขึ้นไป</option>
                <option value="60" selected>1 ชั่วโมงขึ้นไป (แนะนำ)</option>
                <option value="90">1 ชั่วโมง 30 นาทีขึ้นไป</option>
                <option value="120">2 ชั่วโมงขึ้นไป</option>
              </select>
            </div>
            <div class="form-group">
              <label>กรอบเวลาทำงาน</label>
              <div style="display:flex;align-items:center;gap:6px;">
                <input type="time" id="fsWorkStart" value="${esc(state.workStart)}" style="flex:1;" />
                <span class="text-xs text-muted">ถึง</span>
                <input type="time" id="fsWorkEnd" value="${esc(state.workEnd)}" style="flex:1;" />
              </div>
            </div>
          </div>

          <div style="display:flex;flex-wrap:wrap;gap:8px;margin-top:8px;">
            <label class="check-chip" style="padding:4px 10px;">
              <input type="checkbox" id="fsSkipLunch" checked />
              <span>เว้นพักเที่ยง (12:00–13:00 น.)</span>
            </label>
            <label class="check-chip" style="padding:4px 10px;">
              <input type="checkbox" id="fsSkipWeekend" checked />
              <span>ข้ามวันเสาร์–อาทิตย์</span>
            </label>
          </div>
        </section>

        <section class="cert-panel">
          <div style="display:flex;align-items:center;justify-content:space-between;gap:8px;margin-bottom:6px;">
            <strong class="text-sm">2. ข้อความสรุปเวลาว่าง (พร้อมส่ง LINE / แก้ไขได้)</strong>
            <span class="text-xs text-muted" id="fsStatusText">กำลังคำนวณจาก Google Calendar...</span>
          </div>
          <textarea id="fsOutputText" class="font-doc" rows="6" placeholder="ระบบจะสรุปช่วงเวลาที่สะดวกให้อัตโนมัติ..."></textarea>
        </section>

        <section>
          <strong class="text-sm" style="display:block;margin-bottom:6px;">3. แตะช่วงเวลาว่างเพื่อสร้างนัดทันที</strong>
          <div id="fsSlotsVisualHost" style="display:flex;flex-direction:column;gap:8px;max-height:200px;overflow-y:auto;"></div>
        </section>
      </div>
    `;

    const footerHtml = `
      <button type="button" class="btn btn-outline" onclick="NEXUS.UI.closeModal()">ปิด</button>
      <button type="button" id="btnFsCopyLine" class="btn btn-primary">
        <i data-lucide="copy"></i> คัดลอกสรุปส่ง LINE
      </button>
    `;

    NEXUS.UI.openModal('สรุปช่วงเวลาว่าง (1-Click Free Slots Generator)', bodyHtml, footerHtml, { large: true });

    const computeDateRangeForPreset = (preset) => {
      const today = this._parseYmd(this.todayYmd());
      if (preset === 'today') {
        const y = this._toYmd(today);
        return { startDate: y, endDate: y };
      }
      if (preset === '3days') {
        const end = new Date(today);
        end.setDate(today.getDate() + 2);
        return { startDate: this._toYmd(today), endDate: this._toYmd(end) };
      }
      if (preset === 'workweek') {
        const dow = today.getDay(); // 0=Sun..6=Sat
        const start = new Date(today);
        if (dow === 0) start.setDate(today.getDate() + 1);
        else if (dow === 6) start.setDate(today.getDate() + 2);
        const end = new Date(start);
        const daysToFri = Math.max(0, 5 - start.getDay());
        end.setDate(start.getDate() + daysToFri);
        return { startDate: this._toYmd(start), endDate: this._toYmd(end) };
      }
      const end = new Date(today);
      end.setDate(today.getDate() + 6);
      return { startDate: this._toYmd(today), endDate: this._toYmd(end) };
    };

    const renderComputed = () => {
      const range = computeDateRangeForPreset(state.preset);
      const days = this._enumerateDays(range.startDate, range.endDate);
      const todayYmd = this.todayYmd();
      const now = new Date();
      const nowMinRounded = Math.ceil((now.getHours() * 60 + now.getMinutes() + 15) / 15) * 15;

      const wsMin = this._hmToMinutes(state.workStart);
      const weMin = this._hmToMinutes(state.workEnd);
      const slotsByDay = [];

      days.forEach(ymd => {
        const d = this._parseYmd(ymd);
        const dow = d.getDay();
        if (state.skipWeekend && state.preset !== 'today' && (dow === 0 || dow === 6)) return;

        let dayStart = wsMin;
        if (ymd === todayYmd) dayStart = Math.max(dayStart, nowMinRounded);
        if (dayStart >= weMin) return;

        const dayEvs = state.events.filter(ev => ev.date <= ymd && ev.endDate >= ymd);
        const busy = [];

        if (state.skipLunch) {
          busy.push([12 * 60, 13 * 60]);
        }

        dayEvs.forEach(ev => {
          if (ev.allDay) return;
          const s = Math.max(dayStart, this._hmToMinutes(ev.startTime));
          const e = Math.min(weMin, this._hmToMinutes(ev.endTime));
          if (e > s) busy.push([s, e]);
        });

        busy.sort((a, b) => a[0] - b[0]);
        const merged = [];
        busy.forEach(iv => {
          if (merged.length === 0 || iv[0] > merged[merged.length - 1][1]) {
            merged.push([iv[0], iv[1]]);
          } else {
            merged[merged.length - 1][1] = Math.max(merged[merged.length - 1][1], iv[1]);
          }
        });

        const freeSlots = [];
        let cursor = dayStart;
        merged.forEach(([bs, be]) => {
          if (bs - cursor >= state.minMinutes) {
            freeSlots.push({ startMin: cursor, endMin: bs, startTime: this._minutesToHm(cursor), endTime: this._minutesToHm(bs) });
          }
          if (be > cursor) cursor = be;
        });
        if (weMin - cursor >= state.minMinutes) {
          freeSlots.push({ startMin: cursor, endMin: weMin, startTime: this._minutesToHm(cursor), endTime: this._minutesToHm(weMin) });
        }

        if (freeSlots.length > 0) {
          slotsByDay.push({ ymd, d, freeSlots });
        }
      });

      state.slotsByDay = slotsByDay;

      // สร้างข้อความพร้อมส่ง LINE
      const outEl = document.getElementById('fsOutputText');
      const visualEl = document.getElementById('fsSlotsVisualHost');
      const statusEl = document.getElementById('fsStatusText');

      if (slotsByDay.length === 0) {
        if (outEl) outEl.value = 'ช่วงวันที่เลือกยังไม่มีเวลาว่างที่ตรงเงื่อนไขครับ';
        if (statusEl) statusEl.textContent = 'ไม่พบช่วงว่างที่ตรงเงื่อนไข';
        if (visualEl) visualEl.innerHTML = `<div class="text-xs text-muted">ลองปรับลดช่วงว่างขั้นต่ำ หรือขยายช่วงวันที่ด้านบน</div>`;
        return;
      }

      let totalSlotCount = 0;
      const lines = ['📅 ช่วงเวลาที่สะดวกนัดหมาย:'];
      slotsByDay.forEach(g => {
        totalSlotCount += g.freeSlots.length;
        const dayPrefix = `${this.TH_DAYS_SHORT[g.d.getDay()]}. ${g.d.getDate()} ${this.TH_MONTHS_SHORT[g.d.getMonth()]}`;
        const slotStrs = g.freeSlots.map(sl => `${sl.startTime}–${sl.endTime} น.`);
        lines.push(`• ${dayPrefix}: ${slotStrs.join(', ')}`);
      });

      if (outEl) outEl.value = lines.join('\n');
      if (statusEl) statusEl.textContent = `พบ ${totalSlotCount} ช่วงว่าง ใน ${slotsByDay.length} วัน`;

      if (visualEl) {
        visualEl.innerHTML = slotsByDay.map(g => {
          const dayLbl = `${this.TH_DAYS_FULL[g.d.getDay()]}ที่ ${g.d.getDate()} ${this.TH_MONTHS_SHORT[g.d.getMonth()]}`;
          return `
            <div class="cal-fslot-day-group">
              <div style="font-weight:700;font-size:0.8rem;">${esc(dayLbl)}</div>
              <div class="cal-fslot-chips">
                ${g.freeSlots.map(sl => `
                  <button
                    type="button"
                    class="cal-fslot-chip-btn"
                    data-fs-book-date="${esc(g.ymd)}"
                    data-fs-book-start="${esc(sl.startTime)}"
                    data-fs-book-end="${esc(this._addMinutesToHm(sl.startTime, Math.min(state.minMinutes, sl.endMin - sl.startMin)))}"
                    title="แตะเพื่อสร้างนัดหมายในเวลานี้"
                  >
                    <i data-lucide="calendar-plus" style="width:12px;height:12px;"></i>
                    ${esc(sl.startTime)}–${esc(sl.endTime)} น.
                  </button>
                `).join('')}
              </div>
            </div>
          `;
        }).join('');

        visualEl.querySelectorAll('[data-fs-book-date]').forEach(btn => {
          btn.addEventListener('click', () => {
            const d = btn.getAttribute('data-fs-book-date');
            const st = btn.getAttribute('data-fs-book-start');
            const en = btn.getAttribute('data-fs-book-end');
            NEXUS.UI.closeModal();
            this.openEventModal(null, { date: d, startTime: st, endTime: en });
          });
        });

        if (window.lucide) window.lucide.createIcons({ nodes: [visualEl] });
      }
    };

    const fetchAndCompute = async () => {
      const range = computeDateRangeForPreset(state.preset);
      const statusEl = document.getElementById('fsStatusText');
      if (statusEl) statusEl.textContent = 'กำลังดึงตารางจาก Google Calendar...';
      try {
        const res = await NEXUS.API.call('cal_events', {
          startDate: range.startDate,
          endDate: range.endDate
        });
        state.events = Array.isArray(res.events) ? res.events : [];
        if (document.getElementById('fsOutputText')) {
          renderComputed();
        }
      } catch (err) {
        if (statusEl) statusEl.textContent = 'ดึงข้อมูลไม่สำเร็จ';
        NEXUS.UI.toast(err.message || 'ดึงข้อมูลปฏิทินไม่สำเร็จ', 'error');
      }
    };

    document.querySelectorAll('#fsPresetPills [data-fs-preset]').forEach(btn => {
      btn.addEventListener('click', () => {
        state.preset = btn.getAttribute('data-fs-preset') || '3days';
        document.querySelectorAll('#fsPresetPills [data-fs-preset]').forEach(b => {
          b.classList.toggle('active', b.getAttribute('data-fs-preset') === state.preset);
        });
        fetchAndCompute();
      });
    });

    const minDurSel = document.getElementById('fsMinDur');
    const wsInp = document.getElementById('fsWorkStart');
    const weInp = document.getElementById('fsWorkEnd');
    const lunchChk = document.getElementById('fsSkipLunch');
    const wkndChk = document.getElementById('fsSkipWeekend');

    if (minDurSel) minDurSel.addEventListener('change', () => { state.minMinutes = Number(minDurSel.value || 60); renderComputed(); });
    if (wsInp) wsInp.addEventListener('change', () => { state.workStart = wsInp.value || '08:30'; renderComputed(); });
    if (weInp) weInp.addEventListener('change', () => { state.workEnd = weInp.value || '17:00'; renderComputed(); });
    if (lunchChk) lunchChk.addEventListener('change', () => { state.skipLunch = lunchChk.checked; renderComputed(); });
    if (wkndChk) wkndChk.addEventListener('change', () => { state.skipWeekend = wkndChk.checked; renderComputed(); });

    const btnCopy = document.getElementById('btnFsCopyLine');
    if (btnCopy) {
      btnCopy.addEventListener('click', () => {
        const txt = ((document.getElementById('fsOutputText') || {}).value || '').trim();
        if (!txt) return NEXUS.UI.toast('ไม่มีข้อความสำหรับคัดลอก', 'warning');
        NEXUS.UI.copyText(txt, 'คัดลอกสรุปช่วงเวลาว่างพร้อมส่ง LINE แล้ว');
      });
    }

    fetchAndCompute();
  },

  /* ==================== 10. Modal จัดการ & สร้างปฏิทิน Google Calendar ใหม่ ==================== */

  async openCalendarManagerModal() {
    if (NEXUS.AUTH && NEXUS.AUTH.isImpersonating()) {
      return NEXUS.UI.toast('กรุณาออกจากโหมดจำลองมุมมองก่อนจัดการปฏิทิน', 'error');
    }

    try {
      NEXUS.UI.showLoading('กำลังโหลดรายการปฏิทิน Google Calendar...');
      const res = await NEXUS.API.call('cal_list_calendars', {});
      this._calendars = Array.isArray(res.calendars) ? res.calendars : [];
      this._selectedCalendarIds = Array.isArray(res.selectedCalendarIds) ? res.selectedCalendarIds : [];
      this._defaultCalendarId = res.defaultCalendarId || '';
      if (res.workStart) this._workStart = res.workStart;
      if (res.workEnd) this._workEnd = res.workEnd;
    } catch (err) {
      NEXUS.UI.hideLoading();
      return NEXUS.UI.toast(err.message || 'โหลดรายการปฏิทินไม่สำเร็จ', 'error');
    } finally {
      NEXUS.UI.hideLoading();
    }

    const esc = NEXUS.UI.escapeHtml;
    const writableCals = this._calendars.filter(c => c.isOwnedByMe);

    const bodyHtml = `
      <div style="display:flex;flex-direction:column;gap:16px;">
        <section class="cert-panel">
          <strong class="text-sm" style="display:block;margin-bottom:8px;">1. เลือกปฏิทินที่ต้องการแสดงใน NEXUS (${this._calendars.length})</strong>
          <div style="display:flex;flex-direction:column;gap:6px;max-height:190px;overflow-y:auto;">
            ${this._calendars.length === 0 ? `<p class="text-xs text-muted">ยังไม่มีปฏิทินที่เชื่อมต่อ กรุณาสร้างปฏิทินใหม่ด้านล่าง</p>` : this._calendars.map(c => {
              const checked = this._selectedCalendarIds.includes(c.id);
              return `
                <label class="checklist-item" style="padding:8px 10px;cursor:pointer;">
                  <div style="display:flex;align-items:center;gap:9px;min-width:0;">
                    <input type="checkbox" data-cm-sel-cal="${esc(c.id)}" ${checked ? 'checked' : ''} />
                    <span style="width:12px;height:12px;border-radius:99px;background:${esc(c.color || '#2563eb')};flex-shrink:0;"></span>
                    <div style="min-width:0;">
                      <div style="font-weight:600;font-size:0.86rem;white-space:nowrap;overflow:hidden;text-overflow:ellipsis;">${esc(c.name)}</div>
                      <div class="text-xs text-muted">${c.isPrimary ? 'ปฏิทินหลัก Google' : (c.isOwnedByMe ? 'แก้ไข/เพิ่มนัดได้' : 'อ่านอย่างเดียว')}</div>
                    </div>
                  </div>
                </label>
              `;
            }).join('')}
          </div>

          <div class="form-row" style="margin-top:10px;gap:8px;">
            <div class="form-group">
              <label for="cmDefaultCal">ปฏิทินเริ่มต้นเวลาสร้างนัดหมายใหม่</label>
              <select id="cmDefaultCal">
                ${(writableCals.length ? writableCals : this._calendars).map(c => `
                  <option value="${esc(c.id)}"${c.id === this._defaultCalendarId ? ' selected' : ''}>${esc(c.name)}</option>
                `).join('')}
              </select>
            </div>
            <div class="form-group">
              <label>กรอบเวลาทำงาน (ใช้คำนวณเวลาว่างวันนี้)</label>
              <div style="display:flex;align-items:center;gap:6px;">
                <input type="time" id="cmWorkStart" value="${esc(this._workStart)}" style="flex:1;" />
                <span class="text-xs text-muted">ถึง</span>
                <input type="time" id="cmWorkEnd" value="${esc(this._workEnd)}" style="flex:1;" />
              </div>
            </div>
          </div>

          <div style="text-align:right;margin-top:10px;">
            <button type="button" id="btnCmSavePrefs" class="btn btn-primary btn-sm">
              <i data-lucide="save"></i> บันทึกการตั้งค่าปฏิทิน
            </button>
          </div>
        </section>

        <section class="cert-panel" style="border-left:4px solid #2563eb;">
          <strong class="text-sm" style="display:block;margin-bottom:8px;">2. สร้างปฏิทิน Google Calendar ใหม่</strong>
          <div class="form-row" style="gap:8px;">
            <div class="form-group">
              <label for="cmNewCalName">ชื่อปฏิทินใหม่</label>
              <input type="text" id="cmNewCalName" placeholder="เช่น ตารางงานราชการ 2570 หรือ งานคณะทำงาน" />
            </div>
            <div class="form-group">
              <label for="cmNewCalColor">สีประจำปฏิทิน</label>
              <select id="cmNewCalColor">
                ${this.COLOR_OPTIONS.map(c => `<option value="${c.key}">${esc(c.label)}</option>`).join('')}
              </select>
            </div>
          </div>
          <div class="form-group" style="margin-top:8px;">
            <label for="cmNewCalDesc">คำอธิบาย (เว้นว่างได้)</label>
            <input type="text" id="cmNewCalDesc" placeholder="รายละเอียดสั้นๆ ของปฏิทินนี้" />
          </div>
          <div style="text-align:right;margin-top:10px;">
            <button type="button" id="btnCmCreateCal" class="btn btn-gold btn-sm">
              <i data-lucide="calendar-plus"></i> สร้างปฏิทินบน Google Calendar
            </button>
          </div>
        </section>

        <section class="cert-panel">
          <strong class="text-sm" style="display:block;margin-bottom:4px;">3. เชื่อมปฏิทินเพิ่มเติมด้วย Calendar ID / อีเมลทีม</strong>
          <p class="text-xs text-muted" style="margin:0 0 8px;">ใส่ Calendar ID เช่น <code>th.th#holiday@group.v.calendar.google.com</code> (วันหยุดไทย) หรืออีเมลที่แชร์สิทธิ์ให้ระบบแล้ว</p>
          <div class="input-group-inline">
            <input type="text" id="cmLinkCalId" class="form-control" placeholder="วาง Calendar ID หรืออีเมล Google..." />
            <button type="button" id="btnCmLinkCal" class="btn btn-outline btn-sm">
              <i data-lucide="link-2"></i> เชื่อมต่อ
            </button>
          </div>
        </section>
      </div>
    `;

    const footerHtml = `
      <button type="button" class="btn btn-outline" onclick="NEXUS.UI.closeModal()">ปิด</button>
    `;

    NEXUS.UI.openModal('จัดการ & สร้างปฏิทิน Google Calendar', bodyHtml, footerHtml, { large: true });

    const btnSavePrefs = document.getElementById('btnCmSavePrefs');
    if (btnSavePrefs) {
      btnSavePrefs.addEventListener('click', async () => {
        const selected = [];
        document.querySelectorAll('#globalModalBody [data-cm-sel-cal]').forEach(chk => {
          if (chk.checked) selected.push(chk.getAttribute('data-cm-sel-cal'));
        });
        if (selected.length === 0) {
          return NEXUS.UI.toast('กรุณาเลือกปฏิทินอย่างน้อย 1 รายการ', 'warning');
        }
        const defaultCal = (document.getElementById('cmDefaultCal') || {}).value || selected[0];
        const workStart = (document.getElementById('cmWorkStart') || {}).value || '08:30';
        const workEnd = (document.getElementById('cmWorkEnd') || {}).value || '17:00';

        try {
          NEXUS.UI.showLoading('กำลังบันทึกการตั้งค่าปฏิทิน...');
          await NEXUS.API.call('cal_save_prefs', {
            selectedCalendarIds: selected,
            defaultCalendarId: defaultCal,
            workStart,
            workEnd
          });
          this._selectedCalendarIds = selected;
          this._defaultCalendarId = defaultCal;
          this._workStart = workStart;
          this._workEnd = workEnd;
          this._dayEventsCache = {};
          this._loadedRangeKey = '';
          NEXUS.UI.closeModal();
          await this.loadEventsForCurrentView(true);
          NEXUS.UI.toast('บันทึกการตั้งค่าปฏิทินเรียบร้อยแล้ว', 'success');
        } catch (err) {
          NEXUS.UI.toast(err.message || 'บันทึกไม่สำเร็จ', 'error');
        } finally {
          NEXUS.UI.hideLoading();
        }
      });
    }

    const btnCreate = document.getElementById('btnCmCreateCal');
    if (btnCreate) {
      btnCreate.addEventListener('click', async () => {
        const name = (document.getElementById('cmNewCalName').value || '').trim();
        const color = (document.getElementById('cmNewCalColor').value || 'blue').trim();
        const summary = (document.getElementById('cmNewCalDesc').value || '').trim();
        if (!name) return NEXUS.UI.toast('กรุณาระบุชื่อปฏิทินที่ต้องการสร้าง', 'warning');

        try {
          NEXUS.UI.showLoading('กำลังสร้างปฏิทินใหม่บน Google Calendar...');
          await NEXUS.API.call('cal_create_calendar', { name, color, summary });
          this._dayEventsCache = {};
          this._loadedRangeKey = '';
          NEXUS.UI.toast(`สร้างปฏิทิน "${name}" บน Google Calendar เรียบร้อยแล้ว`, 'success');
          this.openCalendarManagerModal();
        } catch (err) {
          NEXUS.UI.toast(err.message || 'สร้างปฏิทินไม่สำเร็จ', 'error');
        } finally {
          NEXUS.UI.hideLoading();
        }
      });
    }

    const btnLink = document.getElementById('btnCmLinkCal');
    if (btnLink) {
      btnLink.addEventListener('click', async () => {
        const calendarId = (document.getElementById('cmLinkCalId').value || '').trim();
        if (!calendarId) return NEXUS.UI.toast('กรุณาระบุ Calendar ID', 'warning');
        try {
          NEXUS.UI.showLoading('กำลังเชื่อมต่อปฏิทิน...');
          const res = await NEXUS.API.call('cal_link_calendar', { calendarId });
          this._dayEventsCache = {};
          this._loadedRangeKey = '';
          NEXUS.UI.toast(`เชื่อมต่อปฏิทิน "${res.calendar ? res.calendar.name : calendarId}" เรียบร้อยแล้ว`, 'success');
          this.openCalendarManagerModal();
        } catch (err) {
          NEXUS.UI.toast(err.message || 'เชื่อมต่อปฏิทินไม่สำเร็จ', 'error');
        } finally {
          NEXUS.UI.hideLoading();
        }
      });
    }
  },

  _openSummaryDetailModal() {
    const esc = NEXUS.UI.escapeHtml;
    const stats = this._stats || this._computeClientStats(this._events);
    const cats = stats.byCategory || [];

    const bodyHtml = `
      <div style="display:flex;flex-direction:column;gap:12px;">
        <div class="form-row" style="gap:10px;">
          <div class="cert-panel" style="text-align:center;">
            <div class="text-xs text-muted">นัดหมายทั้งหมด</div>
            <div style="font-size:1.5rem;font-weight:700;color:#2563eb;">${stats.totalEvents}</div>
          </div>
          <div class="cert-panel" style="text-align:center;">
            <div class="text-xs text-muted">ชั่วโมงที่มีนัดรวม</div>
            <div style="font-size:1.5rem;font-weight:700;color:#16a34a;">${stats.totalHours} ชม.</div>
          </div>
        </div>

        <div class="cert-panel">
          <strong class="text-sm" style="display:block;margin-bottom:8px;">สัดส่วนแยกตามหมวดหมู่</strong>
          ${cats.map(c => `
            <div style="margin-bottom:8px;">
              <div style="display:flex;justify-content:space-between;font-size:0.84rem;margin-bottom:3px;">
                <span><strong style="color:${c.color};">●</strong> ${esc(c.label)} (${c.count} นัด)</span>
                <span><strong>${c.hours} ชม.</strong> (${c.pct}%)</span>
              </div>
              <div style="height:8px;border-radius:99px;background:var(--border-color);overflow:hidden;">
                <div style="height:100%;width:${c.pct}%;background:${c.color};border-radius:99px;"></div>
              </div>
            </div>
          `).join('')}
        </div>

        <div class="text-xs text-muted">
          กรอบเวลาทำงานที่ใช้คำนวณเวลาว่าง: <strong>${esc(this._workStart)} – ${esc(this._workEnd)} น.</strong> (ปรับเปลี่ยนได้ในปุ่ม "ปฏิทินของฉัน")
        </div>
      </div>
    `;

    NEXUS.UI.openModal('รายงานสรุปเวลาและตารางงาน', bodyHtml, `<button type="button" class="btn btn-outline" onclick="NEXUS.UI.closeModal()">ปิด</button>`);
  },

  /* ==================== 11. Event Binding ==================== */

  _bindEvents(el) {
    const btnMenu = el.querySelector('#btnCalOpenSidebar');
    if (btnMenu) {
      btnMenu.addEventListener('click', () => {
        if (NEXUS.APP && typeof NEXUS.APP._toggleMobileSidebar === 'function') {
          NEXUS.APP._toggleMobileSidebar();
        }
      });
    }

    const btnRefresh = el.querySelector('#btnCalRefresh');
    const btnRetryErr = el.querySelector('#btnCalRetryErr');
    [btnRefresh, btnRetryErr].forEach(btn => {
      if (btn) {
        btn.addEventListener('click', () => {
          this._dayEventsCache = {};
          this._loadedRangeKey = '';
          this.loadEventsForCurrentView(false);
        });
      }
    });

    const btnFreeSlots = el.querySelector('#btnCalFreeSlots');
    const btnSideFreeSlots = el.querySelector('#btnCalSideFreeSlots');
    [btnFreeSlots, btnSideFreeSlots].forEach(btn => {
      if (btn) btn.addEventListener('click', () => this.openFreeSlotsModal());
    });

    const btnManage = el.querySelector('#btnCalManageCalendars');
    const btnManageInline = el.querySelector('#btnCalManageInline');
    [btnManage, btnManageInline].forEach(btn => {
      if (btn) btn.addEventListener('click', () => this.openCalendarManagerModal());
    });

    const btnAddTop = el.querySelector('#btnCalAddTop');
    const btnFab = el.querySelector('#btnCalFabAdd');
    [btnAddTop, btnFab].forEach(btn => {
      if (btn) btn.addEventListener('click', () => this.openEventModal(null, { date: this._cursorDate }));
    });

    const btnSummaryMore = el.querySelector('#btnCalSummaryMore');
    if (btnSummaryMore) btnSummaryMore.addEventListener('click', () => this._openSummaryDetailModal());

    el.querySelectorAll('#calViewTabs [data-cal-view]').forEach(btn => {
      btn.addEventListener('click', () => {
        const nextView = btn.getAttribute('data-cal-view') || 'day';
        if (nextView === this._viewMode) return;
        this._viewMode = nextView;
        this._loadedRangeKey = '';
        this.render();
      });
    });

    const btnPrev = el.querySelector('#btnCalPrev');
    const btnNext = el.querySelector('#btnCalNext');
    const btnToday = el.querySelector('#btnCalToday');
    const btnPick = el.querySelector('#btnCalPickDate');
    const hiddenDate = el.querySelector('#calHiddenDateInput');

    if (btnPrev) btnPrev.addEventListener('click', () => this._stepCursor(-1));
    if (btnNext) btnNext.addEventListener('click', () => this._stepCursor(1));
    if (btnToday) {
      btnToday.addEventListener('click', () => {
        this._cursorDate = this.todayYmd();
        this._selectedMonthDay = this._cursorDate;
        this._loadedRangeKey = '';
        this.render();
      });
    }
    if (btnPick && hiddenDate) {
      btnPick.addEventListener('click', () => {
        if (typeof hiddenDate.showPicker === 'function') {
          try { hiddenDate.showPicker(); return; } catch (e) {}
        }
        hiddenDate.focus();
        hiddenDate.click();
      });
      hiddenDate.addEventListener('change', () => {
        if (hiddenDate.value) {
          this._cursorDate = hiddenDate.value;
          this._selectedMonthDay = hiddenDate.value;
          this._loadedRangeKey = '';
          this.render();
        }
      });
    }

    el.querySelectorAll('[data-cal-slot-hour]').forEach(row => {
      row.addEventListener('click', () => {
        const hm = row.getAttribute('data-cal-slot-hour') || '09:00';
        this.openEventModal(null, {
          date: this._cursorDate,
          startTime: hm,
          endTime: this._addMinutesToHm(hm, 60)
        });
      });
    });

    el.querySelectorAll('[data-cal-ev-id]').forEach(card => {
      card.addEventListener('click', (e) => {
        e.stopPropagation();
        const id = card.getAttribute('data-cal-ev-id');
        const ev = this._events.find(x => x.id === id);
        if (ev) this.openEventModal(ev);
      });
    });

    el.querySelectorAll('[data-cal-jump-day]').forEach(btn => {
      btn.addEventListener('click', () => {
        this._cursorDate = btn.getAttribute('data-cal-jump-day');
        this._viewMode = 'day';
        this._loadedRangeKey = '';
        this.render();
      });
    });

    el.querySelectorAll('[data-cal-open-day]').forEach(btn => {
      btn.addEventListener('click', () => {
        this._cursorDate = btn.getAttribute('data-cal-open-day');
        this._viewMode = 'day';
        this._loadedRangeKey = '';
        this.render();
      });
    });

    el.querySelectorAll('[data-cal-select-mday]').forEach(btn => {
      btn.addEventListener('click', () => {
        this._selectedMonthDay = btn.getAttribute('data-cal-select-mday');
        this._cursorDate = this._selectedMonthDay;
        this._renderLayout(el);
        if (window.lucide) window.lucide.createIcons({ nodes: [el] });
      });
    });

    el.querySelectorAll('[data-cal-add-on-date]').forEach(btn => {
      btn.addEventListener('click', () => {
        this.openEventModal(null, { date: btn.getAttribute('data-cal-add-on-date') });
      });
    });

    el.querySelectorAll('[data-cal-open-month]').forEach(btn => {
      btn.addEventListener('click', () => {
        this._cursorDate = btn.getAttribute('data-cal-open-month');
        this._selectedMonthDay = this._cursorDate;
        this._viewMode = 'month';
        this._loadedRangeKey = '';
        this.render();
      });
    });
  },

  /* ==================== 12. Helpers คำนวณวันที่และจัดวาง Timeline ==================== */

  _stepCursor(dir) {
    const d = this._parseYmd(this._cursorDate);
    if (this._viewMode === 'day') {
      d.setDate(d.getDate() + dir);
    } else if (this._viewMode === 'week') {
      d.setDate(d.getDate() + dir * 7);
    } else if (this._viewMode === 'month') {
      d.setDate(1);
      d.setMonth(d.getMonth() + dir);
    } else if (this._viewMode === 'year') {
      d.setFullYear(d.getFullYear() + dir);
    }
    this._cursorDate = this._toYmd(d);
    this._selectedMonthDay = this._cursorDate;
    this._loadedRangeKey = '';
    this.render();
  },

  _computeCurrentRange() {
    const d = this._parseYmd(this._cursorDate || this.todayYmd());
    if (this._viewMode === 'day') {
      const ymd = this._toYmd(d);
      return { startDate: ymd, endDate: ymd };
    }
    if (this._viewMode === 'week') {
      const start = new Date(d);
      start.setDate(d.getDate() - d.getDay());
      const end = new Date(start);
      end.setDate(start.getDate() + 6);
      return { startDate: this._toYmd(start), endDate: this._toYmd(end) };
    }
    if (this._viewMode === 'month') {
      const start = new Date(d.getFullYear(), d.getMonth(), 1);
      const end = new Date(d.getFullYear(), d.getMonth() + 1, 0);
      return { startDate: this._toYmd(start), endDate: this._toYmd(end) };
    }
    return {
      startDate: `${d.getFullYear()}-01-01`,
      endDate: `${d.getFullYear()}-12-31`
    };
  },

  _getNavHeaderLabel() {
    const d = this._parseYmd(this._cursorDate || this.todayYmd());
    const beYear = d.getFullYear() + 543;
    if (this._viewMode === 'day') {
      return `${this.TH_DAYS_FULL[d.getDay()]}ที่ ${d.getDate()} ${this.TH_MONTHS_FULL[d.getMonth()]} ${beYear}`;
    }
    if (this._viewMode === 'week') {
      const r = this._computeCurrentRange();
      const s = this._parseYmd(r.startDate);
      const e = this._parseYmd(r.endDate);
      return `${s.getDate()} ${this.TH_MONTHS_SHORT[s.getMonth()]} – ${e.getDate()} ${this.TH_MONTHS_SHORT[e.getMonth()]} ${e.getFullYear() + 543}`;
    }
    if (this._viewMode === 'month') {
      return `${this.TH_MONTHS_FULL[d.getMonth()]} ${beYear}`;
    }
    return `ปี พ.ศ. ${beYear}`;
  },

  _formatFullThaiDate(ymd) {
    const d = this._parseYmd(ymd);
    return `${this.TH_DAYS_FULL[d.getDay()]}ที่ ${d.getDate()} ${this.TH_MONTHS_FULL[d.getMonth()]} ${d.getFullYear() + 543}`;
  },

  _formatShortYmdTH(ymd) {
    const d = this._parseYmd(ymd);
    return `${d.getDate()} ${this.TH_MONTHS_SHORT[d.getMonth()]} ${d.getFullYear() + 543}`;
  },

  _layoutOverlappingEvents(timedEvents) {
    const sorted = [...timedEvents].sort((a, b) => {
      const diff = this._hmToMinutes(a.startTime) - this._hmToMinutes(b.startTime);
      if (diff !== 0) return diff;
      return this._hmToMinutes(b.endTime) - this._hmToMinutes(a.endTime);
    });

    const clusters = [];
    sorted.forEach(ev => {
      const s = this._hmToMinutes(ev.startTime);
      const e = Math.max(s + 30, this._hmToMinutes(ev.endTime));
      let placed = false;
      for (let i = 0; i < clusters.length; i++) {
        if (s < clusters[i].maxEnd) {
          clusters[i].items.push({ ev, s, e });
          clusters[i].maxEnd = Math.max(clusters[i].maxEnd, e);
          placed = true;
          break;
        }
      }
      if (!placed) clusters.push({ items: [{ ev, s, e }], maxEnd: e });
    });

    const results = [];
    clusters.forEach(cl => {
      const colEnds = [];
      const assigned = cl.items.map(it => {
        let col = colEnds.findIndex(endMin => endMin <= it.s);
        if (col === -1) {
          col = colEnds.length;
          colEnds.push(it.e);
        } else {
          colEnds[col] = it.e;
        }
        return { event: it.ev, col };
      });
      const totalCols = Math.max(1, colEnds.length);
      assigned.forEach(a => results.push({ event: a.event, col: a.col, totalCols }));
    });
    return results;
  },

  _computeClientStats(events) {
    const map = {
      work: { key: 'work', label: 'งาน', minutes: 0, hours: 0, pct: 0, count: 0, color: '#2563eb' },
      personal: { key: 'personal', label: 'ส่วนตัว', minutes: 0, hours: 0, pct: 0, count: 0, color: '#16a34a' },
      other: { key: 'other', label: 'อื่นๆ', minutes: 0, hours: 0, pct: 0, count: 0, color: '#7c3aed' }
    };
    let totalMin = 0;
    (events || []).forEach(ev => {
      const k = map[ev.category] ? ev.category : 'other';
      map[k].count += 1;
      if (!ev.allDay && ev.durationMinutes > 0) {
        map[k].minutes += ev.durationMinutes;
        totalMin += ev.durationMinutes;
      }
    });
    Object.values(map).forEach(c => {
      c.hours = Math.round((c.minutes / 60) * 10) / 10;
      c.pct = totalMin > 0 ? Math.round((c.minutes / totalMin) * 100) : 0;
    });
    return {
      totalEvents: (events || []).length,
      totalMinutes: totalMin,
      totalHours: Math.round((totalMin / 60) * 10) / 10,
      freeHours: Math.max(0, Math.round((8.5 - totalMin / 60) * 10) / 10),
      byCategory: [map.work, map.personal, map.other]
    };
  },

  _updateLoadingPill(isLoading) {
    const el = document.getElementById('calLoadingPill');
    if (el && isLoading) el.textContent = 'กำลังซิงก์ Google Calendar...';
  },

  _getColorMeta(colorKey, fallbackHex) {
    const found = this.COLOR_OPTIONS.find(c => c.key === colorKey);
    if (found) return found;
    return {
      key: 'custom',
      hex: fallbackHex || '#2563eb',
      soft: '#dbeafe',
      softDark: 'rgba(37, 99, 235, 0.22)'
    };
  },

  todayYmd() {
    const d = new Date();
    return this._toYmd(d);
  },

  _toYmd(d) {
    return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
  },

  _parseYmd(ymd) {
    const m = String(ymd || '').match(/^(\d{4})-(\d{2})-(\d{2})/);
    if (!m) return new Date();
    return new Date(Number(m[1]), Number(m[2]) - 1, Number(m[3]));
  },

  _enumerateDays(startYmd, endYmd) {
    const out = [];
    const cur = this._parseYmd(startYmd);
    const end = this._parseYmd(endYmd);
    while (cur <= end && out.length < 40) {
      out.push(this._toYmd(cur));
      cur.setDate(cur.getDate() + 1);
    }
    return out;
  },

  _hmToMinutes(hm) {
    const m = String(hm || '00:00').match(/^(\d{1,2}):(\d{2})/);
    if (!m) return 0;
    return Number(m[1]) * 60 + Number(m[2]);
  },

  _minutesToHm(totalMin) {
    const clamped = Math.max(0, Math.min(23 * 60 + 55, Math.round(totalMin)));
    const hh = String(Math.floor(clamped / 60)).padStart(2, '0');
    const mm = String(clamped % 60).padStart(2, '0');
    return `${hh}:${mm}`;
  },

  _addMinutesToHm(hm, addMin) {
    return this._minutesToHm(this._hmToMinutes(hm) + Number(addMin || 0));
  }
};
