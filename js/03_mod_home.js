/**
 * js/03_mod_home.js (v7.5 — Executive Navy & Gold + Agile Checklist Suite)
 * หน้าแรกโฉมผู้บริหาร NEXUS (Command Center)
 * - การ์ดวันที่ 2 ภาษาเต็มความกว้าง (Signature Calendar Plaque: ไทย + อังกฤษ + Live Sync Pill)
 * - การ์ด KPI 4 ช่องพร้อมมิติข้อมูลเสริม (นัดถัดไป / Mini Progress Bar / Capacity Meter / Pin Dots)
 * - ปฏิทินวันนี้แบบ Vertical Time-Rail พร้อมไฮไลต์นัดปัจจุบัน/ถัดไป + อัปเดตเฉพาะจุดไม่กระพริบ
 * - เครื่องมือโปรดแบบ Floating 2.5D Glossy Squircles (4x2 ปรับแต่งได้สูงสุด 12 รายการ)
 * - Quick Capture (Segmented Control) + Agile Checklist (แก้ด่วนในบรรทัด, ระดับความสำคัญ, วันส่ง/เตือนเลยกำหนด, โยนเข้า Calendar, คัดลอกสรุป LINE, Undo ลบงาน)
 * - สมุดโน้ตล่าสุด, คลังเอกสารล่าสุด (แสดงภาพตัวอย่างจิ๋ว) และศูนย์รวมระบบงานด่วน (แสดงโลโก้จริงของเว็บ)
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

  // 8 เครื่องมือโปรดเริ่มต้นเรียงแบบ 4x2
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

  /* ==================== 1. Render หลัก ==================== */

  render(container) {
    const el = container || document.getElementById('mainContent');
    if (!el) return;

    const esc = NEXUS.UI.escapeHtml;
    const isImp = NEXUS.AUTH.isImpersonating();

    const canCalendar = NEXUS.RBAC.canAccessApp('calendar');
    const canNotes = NEXUS.RBAC.canAccessApp('notes');
    const canVault = NEXUS.RBAC.canAccessApp('vault');
    const canPortal = NEXUS.RBAC.canAccessApp('portal');
    const canChecklist = NEXUS.RBAC.canAccessTool('checklist');
    const canMiniUtils = NEXUS.RBAC.canAccessTool('mini_utils');

    // ซิงก์ปฏิทินวันนี้แบบเบื้องหลัง (อัปเดตเฉพาะจุด ไม่วาดหน้าซ้ำ)
    if (canCalendar) {
      this._ensureTodayCalendarLoaded();
    }

    const allNotes = canNotes ? this._getNotes() : [];
    const allVault = canVault ? this._getVaultItems() : [];
    const allPortal = canPortal ? this._getPortalItems() : [];
    const allChecklist = canChecklist ? this._getChecklist() : [];

    const totalTasks = allChecklist.length;
    const doneTasks = allChecklist.filter(x => x.done).length;
    const pendingTasks = totalTasks - doneTasks;
    const taskPct = totalTasks > 0 ? Math.round((doneTasks / totalTasks) * 100) : 0;

    const calToday = this._getTodayCalendarData();
    const todayEvents = Array.isArray(calToday.events) ? calToday.events : [];
    const todayStats = calToday.stats || { freeHours: 8.5, totalHours: 0 };
    const nextEventMeta = this._getNextEventMeta(todayEvents);
    const freeCapacityPct = this._calcFreeCapacityPct(todayStats);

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

          <!-- ==================== 2. แถวการ์ดสถิติ 4 ช่องพร้อมมิติข้อมูลเสริม (Precision KPI Metrics) ==================== -->
          <div class="nx-kpi-grid">
            <!-- 2.1 นัดหมายวันนี้ -->
            <button type="button" class="nx-kpi-card kpi-navy" id="btnKpiEvents" ${!canCalendar ? 'disabled' : ''}>
              <div class="nx-kpi-top">
                <span class="nx-kpi-ico"><i data-lucide="calendar-clock"></i></span>
                <span class="nx-kpi-lbl">นัดหมายวันนี้</span>
              </div>
              <div class="nx-kpi-val-row">
                <strong class="nx-kpi-num" id="kpiEventsNum">${canCalendar ? todayEvents.length : '-'}</strong>
                <span class="nx-kpi-unit">${canCalendar ? 'รายการ' : ''}</span>
              </div>
              <div class="nx-kpi-micro" id="kpiEventsMicro">
                <span class="nx-kpi-dot ${nextEventMeta.stateClass}"></span>
                <span>${canCalendar ? esc(nextEventMeta.text) : 'ไม่มีสิทธิ์ใช้งาน'}</span>
              </div>
            </button>

            <!-- 2.2 งานที่ต้องทำ -->
            <button type="button" class="nx-kpi-card kpi-emerald" id="btnKpiTasks">
              <div class="nx-kpi-top">
                <span class="nx-kpi-ico"><i data-lucide="check-circle-2"></i></span>
                <span class="nx-kpi-lbl">งานที่ต้องทำ</span>
              </div>
              <div class="nx-kpi-val-row">
                <strong class="nx-kpi-num" id="kpiTasksNum">${pendingTasks}</strong>
                <span class="nx-kpi-unit">ค้างทำ</span>
              </div>
              <div class="nx-kpi-meter-wrap">
                <div class="nx-kpi-meter-track">
                  <div class="nx-kpi-meter-fill" id="kpiTasksBar" style="width:${taskPct}%;"></div>
                </div>
                <span class="nx-kpi-meter-txt" id="kpiTasksMeta">เสร็จ ${doneTasks}/${totalTasks}</span>
              </div>
            </button>

            <!-- 2.3 เวลาว่างวันนี้ -->
            <button type="button" class="nx-kpi-card kpi-indigo" id="btnKpiFree" ${!canCalendar ? 'disabled' : ''}>
              <div class="nx-kpi-top">
                <span class="nx-kpi-ico"><i data-lucide="clock-3"></i></span>
                <span class="nx-kpi-lbl">เวลาว่างวันนี้</span>
              </div>
              <div class="nx-kpi-val-row">
                <strong class="nx-kpi-num" id="kpiFreeNum">${canCalendar ? todayStats.freeHours : '-'}</strong>
                <span class="nx-kpi-unit">${canCalendar ? 'ชม.' : ''}</span>
              </div>
              <div class="nx-kpi-meter-wrap">
                <div class="nx-kpi-meter-track">
                  <div class="nx-kpi-meter-fill" id="kpiFreeBar" style="width:${canCalendar ? freeCapacityPct : 0}%;"></div>
                </div>
                <span class="nx-kpi-meter-txt" id="kpiFreeMeta">${canCalendar ? `ว่าง ${freeCapacityPct}%` : '-'}</span>
              </div>
            </button>

            <!-- 2.4 รายการโปรด -->
            <button type="button" class="nx-kpi-card kpi-gold" id="btnKpiFavs" ${isImp ? 'disabled' : ''}>
              <div class="nx-kpi-top">
                <span class="nx-kpi-ico"><i data-lucide="sparkles"></i></span>
                <span class="nx-kpi-lbl">เครื่องมือโปรด</span>
              </div>
              <div class="nx-kpi-val-row">
                <strong class="nx-kpi-num">${dockItems.length}</strong>
                <span class="nx-kpi-unit">ทางลัด</span>
              </div>
              <div class="nx-kpi-dots-row" aria-hidden="true">
                ${dockItems.slice(0, 6).map(d => `<span class="nx-kpi-pin-dot" style="background:${esc(d.shadowColor || '#0f2544')};"></span>`).join('')}
                ${dockItems.length > 6 ? `<span class="nx-kpi-pin-more">+${dockItems.length - 6}</span>` : ''}
              </div>
            </button>
          </div>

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

          <!-- ==================== 7. ศูนย์รวมระบบงานด่วน (App Chips + Real Favicons) ==================== -->
          ${canPortal ? this._renderPortalHomeCard(allPortal) : ''}
        </div>
      </div>
    `;

    this._bindEvents(el, captureTargets, todayEvents);
    this._hydrateHomePreviewImages(el);
    if (NEXUS.APP && typeof NEXUS.APP.updateGlobalNotifBadge === 'function') {
      NEXUS.APP.updateGlobalNotifBadge();
    }
    if (window.lucide) window.lucide.createIcons({ nodes: [el] });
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
    const todayStats = calToday.stats || { freeHours: 8.5, totalHours: 0 };
    const nextEventMeta = this._getNextEventMeta(todayEvents);
    const freePct = this._calcFreeCapacityPct(todayStats);

    const kpiEvNum = document.getElementById('kpiEventsNum');
    if (kpiEvNum) kpiEvNum.textContent = String(todayEvents.length);

    const kpiEvMicro = document.getElementById('kpiEventsMicro');
    if (kpiEvMicro) {
      kpiEvMicro.innerHTML = `<span class="nx-kpi-dot ${nextEventMeta.stateClass}"></span><span>${NEXUS.UI.escapeHtml(nextEventMeta.text)}</span>`;
    }

    const kpiFreeNum = document.getElementById('kpiFreeNum');
    if (kpiFreeNum) kpiFreeNum.textContent = String(todayStats.freeHours);

    const kpiFreeBar = document.getElementById('kpiFreeBar');
    if (kpiFreeBar) kpiFreeBar.style.width = `${freePct}%`;

    const kpiFreeMeta = document.getElementById('kpiFreeMeta');
    if (kpiFreeMeta) kpiFreeMeta.textContent = `ว่าง ${freePct}%`;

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

  /* ==================== 4. Agile Interactive Checklist (ชุดคล่องตัว 6 ฟีเจอร์) ==================== */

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
      // โหมดแก้ไขด่วนในบรรทัด (Inline Edit)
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

  /* ==================== 5. สมุดโน้ตล่าสุด, คลังเอกสารล่าสุด (Mini Thumbnails), ศูนย์รวมระบบ (Real Favicons) ==================== */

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

  _renderPortalHomeCard(allPortal) {
    const esc = NEXUS.UI.escapeHtml;
    const list = allPortal.slice(0, 6);

    return `
      <section class="nx-card">
        <div class="nx-card-head">
          <div class="nx-card-title-group">
            <span class="nx-title-ico ico-indigo"><i data-lucide="globe"></i></span>
            <h3 class="nx-card-title">ศูนย์รวมระบบงานด่วน</h3>
            <span class="nx-count-pill">${allPortal.length}</span>
          </div>
          <button type="button" class="nx-link-btn" data-home-nav="portal">ทั้งหมด <i data-lucide="chevron-right"></i></button>
        </div>

        ${list.length === 0 ? `
          <div class="nx-empty-mini">ยังไม่มีเว็บไซต์ในศูนย์รวมระบบ</div>
        ` : `
          <div class="nx-portal-grid">
            ${list.map(pt => {
              const favUrl = this._resolveFaviconUrl(pt.faviconUrl || pt.logoUrl, pt.url);
              return `
                <button type="button" class="nx-portal-chip" data-home-portal="${esc(pt.id)}">
                  <span class="nx-portal-ico ${favUrl ? 'has-favicon' : ''}" style="background:${esc(pt.color || '#0f2544')};">
                    <i data-lucide="${esc(pt.icon || 'globe')}"></i>
                    ${favUrl ? `
                      <img
                        class="nx-portal-fav-img"
                        src="${esc(favUrl)}"
                        alt=""
                        loading="lazy"
                        referrerpolicy="no-referrer"
                        data-nx-preview-img="1"
                      />
                    ` : ''}
                  </span>
                  <div class="nx-portal-body">
                    <div class="nx-portal-title">${pt.pinned ? '📌 ' : ''}${esc(pt.title)}</div>
                    <div class="nx-portal-cat">${esc(pt.category || 'ระบบงาน')}</div>
                  </div>
                  <i data-lucide="arrow-up-right" class="nx-portal-arrow"></i>
                </button>
              `;
            }).join('')}
          </div>
        `}
      </section>
    `;
  },

  _hydrateHomePreviewImages(scope) {
    if (!scope) return;
    scope.querySelectorAll('img[data-nx-preview-img]').forEach(img => {
      const markOk = () => {
        if (img.naturalWidth > 1 && img.naturalHeight > 1) {
          img.classList.add('is-loaded');
        } else {
          img.remove();
        }
      };

      if (img.complete) {
        markOk();
      } else {
        img.addEventListener('load', markOk, { once: true });
        img.addEventListener('error', () => img.remove(), { once: true });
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
      // กรณียังไม่ได้เปิดสิทธิ์หรือติดตั้ง Calendar Service
    } finally {
      this._calTodayFetching = false;
    }
  },

  _getNextEventMeta(events) {
    if (!Array.isArray(events) || events.length === 0) {
      return { text: 'ว่างทั้งวัน', stateClass: 'dot-muted' };
    }
    const nowMin = this._getNowMinutes();
    let nextTimed = null;

    for (const ev of events) {
      if (ev.allDay) continue;
      const st = this._parseHmToMin(ev.startTime);
      const en = this._parseHmToMin(ev.endTime);
      if (st != null && en != null && nowMin >= st && nowMin < en) {
        return { text: 'กำลังดำเนินการ', stateClass: 'dot-live' };
      }
      if (st != null && st > nowMin && !nextTimed) {
        nextTimed = ev;
      }
    }

    if (nextTimed) {
      return { text: `ถัดไป ${nextTimed.startTime} น.`, stateClass: 'dot-navy' };
    }
    if (events.some(e => e.allDay)) {
      return { text: 'กิจกรรมทั้งวัน', stateClass: 'dot-navy' };
    }
    return { text: 'ผ่านครบทุกนัดแล้ว', stateClass: 'dot-done' };
  },

  _calcFreeCapacityPct(stats) {
    const free = Number(stats && stats.freeHours != null ? stats.freeHours : 8.5);
    const busy = Number(stats && stats.totalHours != null ? stats.totalHours : 0);
    const base = Math.max(8.5, free + busy);
    return Math.max(0, Math.min(100, Math.round((free / base) * 100)));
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

  _bindEvents(container, captureTargets, todayEvents) {
    const btnDateCard = container.querySelector('#btnHomeDateCard');
    if (btnDateCard) btnDateCard.addEventListener('click', () => NEXUS.APP.navigate('calendar'));

    const btnKpiEvents = container.querySelector('#btnKpiEvents');
    const btnKpiTasks = container.querySelector('#btnKpiTasks');
    const btnKpiFree = container.querySelector('#btnKpiFree');
    const btnKpiFavs = container.querySelector('#btnKpiFavs');

    if (btnKpiEvents) btnKpiEvents.addEventListener('click', () => NEXUS.APP.navigate('calendar'));
    if (btnKpiFree) btnKpiFree.addEventListener('click', () => NEXUS.APP.navigate('calendar'));
    if (btnKpiFavs) btnKpiFavs.addEventListener('click', () => this.openDockCustomizerModal());
    if (btnKpiTasks) {
      btnKpiTasks.addEventListener('click', () => {
        const clCard = document.getElementById('homeChecklistCard');
        if (clCard) {
          clCard.scrollIntoView({ behavior: 'smooth', block: 'center' });
        } else {
          if (NEXUS.MOD_TOOLS) NEXUS.MOD_TOOLS._activeTool = 'checklist';
          NEXUS.APP.navigate('tools');
        }
      });
    }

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
      if (el.closest('#homeTodayCalSection')) return;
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

    container.querySelectorAll('[data-home-portal]').forEach(el => {
      el.addEventListener('click', () => {
        const item = this._getPortalItems().find(p => p.id === el.getAttribute('data-home-portal'));
        if (!item) return;
        if (NEXUS.MOD_PORTAL && typeof NEXUS.MOD_PORTAL.openPortalItem === 'function') {
          NEXUS.MOD_PORTAL.openPortalItem(item);
        } else if (item.url) {
          window.open(item.url, '_blank', 'noopener,noreferrer');
        }
      });
    });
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

  /* ==================== 10. Agile Checklist Logic (Edit, Priority, Due, Calendar, LINE, Undo) ==================== */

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
      // ติ๊กถูกเสร็จงาน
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

      // ดับเบิลคลิกข้อความเพื่อแก้ด่วนบนคอม
      listWrap.addEventListener('dblclick', (e) => {
        const dbl = e.target.closest('[data-hcl-dbl-edit]');
        if (!dbl) return;
        this._startInlineEditTask(dbl.getAttribute('data-hcl-dbl-edit'));
      });

      // Enter บันทึก / Esc ยกเลิก ในช่องแก้ด่วน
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

      // รวมปุ่มกดภายในรายการงาน
      listWrap.addEventListener('click', (e) => {
        // 1. สลับระดับความสำคัญใน 1 คลิก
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

        // 2. เปิดโหมดแก้ด่วนในบรรทัด
        const editBtn = e.target.closest('[data-hcl-edit]');
        if (editBtn) {
          this._startInlineEditTask(editBtn.getAttribute('data-hcl-edit'));
          return;
        }

        // 3. เลือกระดับความสำคัญในโหมดแก้ไข
        const editPrioBtn = e.target.closest('[data-hcl-edit-prio]');
        if (editPrioBtn) {
          this._editDraftPriority = editPrioBtn.getAttribute('data-hcl-edit-prio') || 'normal';
          listWrap.querySelectorAll('[data-hcl-edit-prio]').forEach(b => {
            b.classList.toggle('active', b.getAttribute('data-hcl-edit-prio') === this._editDraftPriority);
          });
          return;
        }

        // 4. เลือกวันครบกำหนดด่วนในโหมดแก้ไข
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

        // 5. บันทึก / ยกเลิกการแก้ไข
        if (e.target.closest('#btnHomeClEditSave')) {
          this._commitInlineEditTask();
          return;
        }
        if (e.target.closest('#btnHomeClEditCancel')) {
          this._cancelInlineEditTask();
          return;
        }

        // 6. โยนงานเข้า Google Calendar
        const calBtn = e.target.closest('[data-hcl-cal]');
        if (calBtn) {
          const id = calBtn.getAttribute('data-hcl-cal');
          const task = this._getChecklist().find(x => x.id === id);
          if (task) this._pushTaskToCalendar(task);
          return;
        }

        // 7. ลบรายการพร้อม Undo Toast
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

        // 8. ปุ่มดูเพิ่มเติมในหน้าเต็มจอ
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

    // ตรวจจับคำสั่งลัดความสำคัญ (!ด่วนมาก, !ด่วน, !1, !สำคัญ, !2)
    if (/(?:^|\s)(?:!ด่วนมาก|!ด่วน|!urgent|!1)(?=\s|$)/i.test(text)) {
      priority = 'urgent';
      text = text.replace(/(?:^|\s)(?:!ด่วนมาก|!ด่วน|!urgent|!1)(?=\s|$)/gi, ' ');
    } else if (/(?:^|\s)(?:!สำคัญ|!high|!2)(?=\s|$)/i.test(text)) {
      priority = 'high';
      text = text.replace(/(?:^|\s)(?:!สำคัญ|!high|!2)(?=\s|$)/gi, ' ');
    }

    // ตรวจจับคำสั่งลัดวันส่ง (@วันนี้, @พรุ่งนี้, @YYYY-MM-DD)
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
      // เผื่อ Modal ปฏิทินไม่ได้รับพารามิเตอร์ title โดยตรง ให้เติมชื่องานลงช่องหัวข้อให้อัตโนมัติ
      setTimeout(() => {
        const titleInput =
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
    if (!card) return;

    const items = this._getChecklist();
    const total = items.length;
    const doneCount = items.filter(x => x.done).length;
    const pendingCount = total - doneCount;
    const urgentPending = items.filter(x => !x.done && x.priority === 'urgent').length;
    const pct = total > 0 ? Math.round((doneCount / total) * 100) : 0;
    const isComplete = total > 0 && pendingCount === 0;
    const isImp = NEXUS.AUTH.isImpersonating();

    const kpiTaskNum = document.getElementById('kpiTasksNum');
    if (kpiTaskNum) kpiTaskNum.textContent = String(pendingCount);

    const kpiTaskBar = document.getElementById('kpiTasksBar');
    if (kpiTaskBar) kpiTaskBar.style.width = `${pct}%`;

    const kpiTaskMeta = document.getElementById('kpiTasksMeta');
    if (kpiTaskMeta) kpiTaskMeta.textContent = `เสร็จ ${doneCount}/${total}`;

    if (NEXUS.APP && typeof NEXUS.APP.updateGlobalNotifBadge === 'function') {
      NEXUS.APP.updateGlobalNotifBadge();
    }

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
    if (tabPending) tabPending.textContent = `ค้างทำ (${pendingCount})`;
    if (tabAll) tabAll.textContent = `ทั้งหมด (${total})`;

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
