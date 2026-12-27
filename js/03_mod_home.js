/**
 * js/03_mod_home.js (v6.2 — In-Place DOM Updates / Anti-Flicker)
 * หน้าแรกโฉมแอปพลิเคชัน NEXUS (Smart Life, Smart Work)
 * - ส่วนหัวกรมท่าไล่เฉด + โลโก้ NEXUS + ปุ่มแจ้งเตือน + ปุ่มตั้งค่าด่วน + แบนเนอร์ทักทาย
 * - การ์ดวันที่ พ.ศ. + พยากรณ์อากาศสดกรุงเทพฯ (Open-Meteo + แคช 30 นาที)
 * - การ์ดสถิติ 4 สี: นัดหมายวันนี้ / งานที่ต้องทำ / เวลาว่างวันนี้ / รายการโปรด
 * - วิดเจ็ต "ปฏิทินวันนี้" เชื่อม Google Calendar 2 ทาง + อัปเดตเฉพาะจุดไม่กระพริบทั้งหน้า
 * - ตาราง "เครื่องมือโปรด" 4x2 (8 รายการหลัก) ปรับแต่งได้ + Quick Capture + Checklist สด
 */
window.NEXUS = window.NEXUS || {};

NEXUS.MOD_HOME = {
  _searchQuery: '',
  _captureTarget: 'checklist',
  _captureText: '',
  _captureTitle: '',
  _captureExpanded: false,
  _checklistFilter: 'pending',
  _isSavingChecklist: false,
  _weather: null,
  _weatherFetching: false,
  _calTodayFetching: false,
  _calTodayFetchedKey: '',

  WEATHER_CACHE_KEY: 'nexus_bkk_weather_v1',
  WEATHER_TTL_MS: 30 * 60 * 1000, // แคชสภาพอากาศ 30 นาที

  TH_DAYS_FULL: ['อาทิตย์', 'จันทร์', 'อังคาร', 'พุธ', 'พฤหัสบดี', 'ศุกร์', 'เสาร์'],
  TH_MONTHS_FULL: [
    'มกราคม', 'กุมภาพันธ์', 'มีนาคม', 'เมษายน', 'พฤษภาคม', 'มิถุนายน',
    'กรกฎาคม', 'สิงหาคม', 'กันยายน', 'ตุลาคม', 'พฤศจิกายน', 'ธันวาคม'
  ],

  // 8 เครื่องมือโปรดเริ่มต้นเรียงแบบ 4x2 ตามหน้าจอแอป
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
    const user = NEXUS.AUTH.getActiveUser();
    const isImp = NEXUS.AUTH.isImpersonating();
    const q = String(this._searchQuery || NEXUS.STATE.globalSearchQuery || '').trim();
    const ql = q.toLowerCase();

    const canCalendar = NEXUS.RBAC.canAccessApp('calendar');
    const canNotes = NEXUS.RBAC.canAccessApp('notes');
    const canVault = NEXUS.RBAC.canAccessApp('vault');
    const canPortal = NEXUS.RBAC.canAccessApp('portal');
    const canChecklist = NEXUS.RBAC.canAccessTool('checklist');
    const canMiniUtils = NEXUS.RBAC.canAccessTool('mini_utils');

    // โหลดสภาพอากาศกรุงเทพฯ และปฏิทินวันนี้แบบเบื้องหลัง (อัปเดตเฉพาะจุด ไม่วาดหน้าซ้ำ)
    this._ensureWeatherLoaded();
    if (canCalendar) {
      this._ensureTodayCalendarLoaded();
    }

    const allNotes = canNotes ? this._getNotes() : [];
    const allVault = canVault ? this._getVaultItems() : [];
    const allPortal = canPortal ? this._getPortalItems() : [];
    const allChecklist = canChecklist ? this._getChecklist() : [];
    const pendingTasksCount = allChecklist.filter(x => !x.done).length;

    const calToday = this._getTodayCalendarData();
    const todayEvents = Array.isArray(calToday.events) ? calToday.events : [];
    const todayStats = calToday.stats || { freeHours: 0, totalHours: 0 };

    const dockItems = this._resolveDockItems();
    const captureTargets = this._getAvailableCaptureTargets({ canChecklist, canNotes, canVault, canMiniUtils });
    if (captureTargets.length > 0 && !captureTargets.some(t => t.key === this._captureTarget)) {
      this._captureTarget = captureTargets[0].key;
    }

    const filteredEvents = ql
      ? todayEvents.filter(ev => [ev.title, ev.location, ev.categoryLabel, ev.description].join(' ').toLowerCase().includes(ql))
      : todayEvents;

    const filteredNotes = ql
      ? allNotes.filter(n => [n.title, n.content, n.category, (n.tags || []).join(' ')].join(' ').toLowerCase().includes(ql))
      : allNotes;

    const filteredVault = ql
      ? allVault.filter(v => [v.title, v.category, v.summary, this._normalizeTags(v.tags).join(' '), v.url].join(' ').toLowerCase().includes(ql))
      : allVault;

    const filteredPortal = ql
      ? allPortal.filter(p => [p.title, p.category, p.desc, p.url].join(' ').toLowerCase().includes(ql))
      : allPortal;

    const greeting = this._getGreetingMeta();
    const fullThaiDate = this._formatFullThaiDate(new Date());
    const weather = this._weather || this._readWeatherCache() || { temp: '--', icon: 'cloud-sun', label: 'กรุงเทพฯ' };
    const notifCount = pendingTasksCount + todayEvents.length;
    const syncLabel = this._getSyncStatusLabel();
    const displayName = user ? (user.displayName || user.username || '') : '';

    el.innerHTML = `
      <div class="home-native-shell">
        <!-- ==================== 1. ส่วนหัวกรมท่าไล่เฉด + โลโก้ + แบนเนอร์ทักทาย ==================== -->
        <header class="home-native-header">
          <div class="home-native-topbar">
            <div class="home-native-brand">
              <div class="home-brand-n">N</div>
              <div style="min-width:0;">
                <div class="home-brand-title">NEXUS</div>
                <div class="home-brand-sub">Smart Life, Smart Work</div>
              </div>
            </div>

            <div class="home-native-actions">
              <button type="button" id="btnHomeSyncTop" class="home-icon-btn" title="ซิงก์ข้อมูลล่าสุด (${esc(syncLabel)})">
                <i data-lucide="refresh-cw"></i>
              </button>
              <button type="button" id="btnHomeNotif" class="home-icon-btn" title="แจ้งเตือนวันนี้">
                <i data-lucide="bell"></i>
                <span id="homeNotifBadge" class="home-notif-badge ${notifCount > 0 ? '' : 'hidden'}">${notifCount > 99 ? '99+' : notifCount}</span>
              </button>
              <button type="button" id="btnHomeSettings" class="home-icon-btn" title="ตั้งค่า & สแกนนิ้ว/ใบหน้า">
                <i data-lucide="settings"></i>
              </button>
            </div>
          </div>

          <!-- การ์ดแบนเนอร์ทักทาย -->
          <div class="home-greeting-banner">
            <div class="home-greeting-icon">
              <i data-lucide="calendar-check-2"></i>
            </div>
            <div style="flex:1;min-width:0;">
              <div class="home-greeting-title">
                ${esc(greeting.text)}ครับ${displayName ? `, ${esc(displayName)}` : ''}
              </div>
              <div class="home-greeting-sub">
                ${isImp ? 'กำลังใช้งานในโหมดจำลองมุมมองผู้ใช้' : esc(greeting.sub)}
              </div>
            </div>
            <button type="button" class="home-greeting-cmd-btn" data-open-spotlight="1" title="ค้นหาด่วนและคำสั่ง (Ctrl+K)">
              <i data-lucide="search"></i>
            </button>
          </div>
        </header>

        <!-- ==================== 2. แผ่นเนื้อหามุมโค้งสไตล์แอปมือถือ ==================== -->
        <div class="home-native-sheet">
          ${q ? `
            <div class="card" style="padding:10px 14px;border-left:4px solid var(--gold-500);display:flex;align-items:center;justify-content:space-between;flex-wrap:wrap;gap:8px;">
              <span class="text-sm">กำลังกรองด้วย: <strong>"${esc(q)}"</strong></span>
              <div style="display:flex;gap:6px;">
                <button type="button" class="btn btn-primary btn-sm" data-open-spotlight="1" data-spotlight-query="${esc(q)}">
                  <i data-lucide="sparkles"></i> ค้นหาใน Spotlight
                </button>
                <button type="button" id="btnHomeClearSearch" class="btn btn-outline btn-sm">
                  <i data-lucide="x"></i> ล้าง
                </button>
              </div>
            </div>
          ` : ''}

          <!-- แถววันที่ พ.ศ. + สภาพอากาศสดกรุงเทพฯ -->
          <div class="home-meta-row">
            <button type="button" class="home-date-card" id="btnHomeDateCard" ${!canCalendar ? 'disabled' : ''}>
              <span class="home-date-icon">
                <i data-lucide="calendar-days"></i>
              </span>
              <div style="min-width:0;text-align:left;">
                <div class="home-date-main">${esc(fullThaiDate)}</div>
                <div class="home-date-sub">วันนี้ • <span id="homeSyncStatusText">${esc(syncLabel)}</span></div>
              </div>
            </button>

            <button type="button" class="home-weather-card" id="btnHomeWeatherCard" title="คลิกเพื่ออัปเดตสภาพอากาศกรุงเทพฯ">
              <span class="home-weather-icon" id="homeWeatherIconWrap">
                <i data-lucide="${esc(weather.icon || 'cloud-sun')}"></i>
              </span>
              <div style="min-width:0;text-align:left;">
                <div class="home-weather-temp" id="homeWeatherTemp">${esc(String(weather.temp))}°C</div>
                <div class="home-weather-loc" id="homeWeatherLoc">${esc(weather.label || 'กรุงเทพฯ')}</div>
              </div>
            </button>
          </div>

          <!-- แถวการ์ดสถิติพาสเทล 4 สี -->
          <div class="home-kpi-grid">
            <button type="button" class="home-kpi-card kpi-blue" id="btnKpiEvents" ${!canCalendar ? 'disabled' : ''}>
              <span class="home-kpi-icon"><i data-lucide="calendar"></i></span>
              <strong class="home-kpi-num">${canCalendar ? todayEvents.length : '-'}</strong>
              <span class="home-kpi-lbl">นัดหมายวันนี้</span>
            </button>

            <button type="button" class="home-kpi-card kpi-green" id="btnKpiTasks">
              <span class="home-kpi-icon"><i data-lucide="check-circle-2"></i></span>
              <strong class="home-kpi-num">${pendingTasksCount}</strong>
              <span class="home-kpi-lbl">งานที่ต้องทำ</span>
            </button>

            <button type="button" class="home-kpi-card kpi-purple" id="btnKpiFree" ${!canCalendar ? 'disabled' : ''}>
              <span class="home-kpi-icon"><i data-lucide="clock"></i></span>
              <strong class="home-kpi-num">${canCalendar ? `${todayStats.freeHours} ชม.` : '-'}</strong>
              <span class="home-kpi-lbl">เวลาว่างวันนี้</span>
            </button>

            <button type="button" class="home-kpi-card kpi-orange" id="btnKpiFavs" ${isImp ? 'disabled' : ''}>
              <span class="home-kpi-icon"><i data-lucide="star"></i></span>
              <strong class="home-kpi-num">${dockItems.length}</strong>
              <span class="home-kpi-lbl">รายการโปรด</span>
            </button>
          </div>

          <!-- ==================== 3. วิดเจ็ต "ปฏิทินวันนี้" ==================== -->
          ${canCalendar ? this._renderTodayCalendarCard(filteredEvents, isImp, q) : ''}

          <!-- ==================== 4. วิดเจ็ต "เครื่องมือโปรด" (4x2 Squircle Grid) ==================== -->
          <section class="home-section-card">
            <div class="home-section-head">
              <div class="home-section-title">
                <span class="home-title-badge badge-blue-ico"><i data-lucide="layout-grid"></i></span>
                <span>เครื่องมือโปรด</span>
              </div>
              <button type="button" id="btnHomeCustomizeDock" class="home-section-link" ${isImp ? 'disabled' : ''}>
                ปรับแต่ง <i data-lucide="chevron-right" style="width:15px;height:15px;"></i>
              </button>
            </div>

            <div class="home-fav-grid">
              ${dockItems.map(item => `
                <button type="button" class="home-fav-item" data-dock-launch="${esc(item.dockKey)}" title="${esc(item.desc || item.label)}">
                  <span class="home-fav-squircle" style="background:${esc(item.bg)};box-shadow:0 8px 16px -6px ${esc(item.shadowColor || 'rgba(15,37,68,0.42)')};">
                    <i data-lucide="${esc(item.icon)}"></i>
                  </span>
                  <span class="home-fav-label">${esc(item.label)}</span>
                </button>
              `).join('')}
            </div>
          </section>

          <!-- ==================== 5. โซนจัดการงานด่วน (Quick Capture + Checklist สด) ==================== -->
          ${(captureTargets.length > 0 || canChecklist) ? `
            <div class="home-bento-grid">
              ${captureTargets.length > 0 ? this._renderQuickCaptureWidget(captureTargets, isImp) : ''}
              ${canChecklist ? this._renderInteractiveChecklistWidget(allChecklist, isImp) : ''}
            </div>
          ` : ''}

          <!-- ==================== 6. สมุดโน้ตล่าสุด + คลังเอกสารล่าสุด ==================== -->
          ${(canNotes || canVault) ? `
            <div class="home-bento-grid">
              ${canNotes ? this._renderNotesHomeCard(filteredNotes, allNotes.length, isImp, q) : ''}
              ${canVault ? this._renderVaultHomeCard(filteredVault, allVault.length, isImp, q) : ''}
            </div>
          ` : ''}

          <!-- ==================== 7. ศูนย์รวมระบบงานด่วน ==================== -->
          ${canPortal && (filteredPortal.length > 0 || !q) ? this._renderPortalHomeCard(filteredPortal, allPortal.length, q) : ''}
        </div>
      </div>
    `;

    this._bindEvents(el, captureTargets, todayEvents);
    if (window.lucide) window.lucide.createIcons({ nodes: [el] });
  },

  /* ==================== 2. วิดเจ็ต "ปฏิทินวันนี้" + อัปเดตเฉพาะจุด ==================== */

  _renderTodayCalendarCard(events, isImp, query) {
    return `
      <section class="home-section-card" id="homeTodayCalSection">
        ${this._renderTodayCalendarInnerHtml(events, isImp, query)}
      </section>
    `;
  },

  _renderTodayCalendarInnerHtml(events, isImp, query) {
    const esc = NEXUS.UI.escapeHtml;
    const list = events.slice(0, 5);

    const catPillStyle = (cat, colorKey) => {
      if (cat === 'personal' || colorKey === 'green') {
        return { bg: '#dcfce7', color: '#15803d', dot: '#16a34a' };
      }
      if (colorKey === 'orange') {
        return { bg: '#ffedd5', color: '#c2410c', dot: '#ea580c' };
      }
      if (cat === 'other' || colorKey === 'purple') {
        return { bg: '#ede9fe', color: '#6d28d9', dot: '#7c3aed' };
      }
      if (colorKey === 'red') {
        return { bg: '#fee2e2', color: '#b91c1c', dot: '#dc2626' };
      }
      return { bg: '#dbeafe', color: '#1d4ed8', dot: '#2563eb' };
    };

    return `
      <div class="home-section-head">
        <div class="home-section-title">
          <span class="home-title-badge badge-gold-ico"><i data-lucide="star"></i></span>
          <span>ปฏิทินวันนี้</span>
          ${this._calTodayFetching ? `<span class="text-xs text-muted">(กำลังซิงก์...)</span>` : ''}
        </div>
        <div style="display:flex;align-items:center;gap:8px;">
          ${!isImp ? `
            <button type="button" id="btnHomeQuickAddEvent" class="btn btn-outline btn-sm" style="padding:3px 9px;font-size:0.76rem;">
              <i data-lucide="plus"></i> นัดใหม่
            </button>
          ` : ''}
          <button type="button" class="home-section-link" data-home-nav="calendar">
            ดูทั้งหมด <i data-lucide="chevron-right" style="width:15px;height:15px;"></i>
          </button>
        </div>
      </div>

      ${list.length === 0 ? `
        <div class="home-cal-empty">
          <span class="text-xs text-muted">
            ${query
              ? 'ไม่พบนัดหมายที่ตรงกับคำค้นหา'
              : (this._calTodayFetching ? 'กำลังดึงตารางนัดหมายจาก Google Calendar...' : 'วันนี้ยังไม่มีนัดหมายใน Google Calendar')}
          </span>
          ${!isImp && !query ? `
            <button type="button" id="btnHomeEmptyAddEvent" class="btn btn-primary btn-sm">
              <i data-lucide="calendar-plus"></i> เพิ่มนัดหมายวันนี้
            </button>
          ` : ''}
        </div>
      ` : `
        <div class="home-cal-list">
          ${list.map(ev => {
            const st = catPillStyle(ev.category, ev.colorKey);
            const timeStr = ev.allDay ? 'ทั้งวัน' : `${ev.startTime} – ${ev.endTime}`;
            return `
              <button type="button" class="home-cal-row" data-home-cal-ev="${esc(ev.id)}">
                <span class="home-cal-dot" style="background:${st.dot};"></span>
                <span class="home-cal-time">${esc(timeStr)}</span>
                <span class="home-cal-title">${esc(ev.title)}</span>
                <span class="home-cal-tag" style="background:${st.bg};color:${st.color};">${esc(ev.categoryLabel || 'งาน')}</span>
              </button>
            `;
          }).join('')}

          ${events.length > 5 ? `
            <button type="button" class="home-cal-more-btn" data-home-nav="calendar">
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

  /**
   * อัปเดตเฉพาะการ์ดปฏิทินวันนี้, ตัวเลข KPI และป้ายแจ้งเตือน โดยไม่เขียนทับทั้งหน้า
   */
  _updateTodayCalendarDom() {
    if (NEXUS.STATE.activeTab !== 'home') return;

    const calToday = this._getTodayCalendarData();
    const todayEvents = Array.isArray(calToday.events) ? calToday.events : [];
    const todayStats = calToday.stats || { freeHours: 0, totalHours: 0 };
    const q = String(this._searchQuery || NEXUS.STATE.globalSearchQuery || '').trim();
    const ql = q.toLowerCase();
    const filteredEvents = ql
      ? todayEvents.filter(ev => [ev.title, ev.location, ev.categoryLabel, ev.description].join(' ').toLowerCase().includes(ql))
      : todayEvents;

    // 1. อัปเดต KPI นัดหมายวันนี้ + เวลาว่างวันนี้
    const kpiEvNum = document.querySelector('#btnKpiEvents .home-kpi-num');
    if (kpiEvNum) kpiEvNum.textContent = String(todayEvents.length);

    const kpiFreeNum = document.querySelector('#btnKpiFree .home-kpi-num');
    if (kpiFreeNum) kpiFreeNum.textContent = `${todayStats.freeHours} ชม.`;

    // 2. อัปเดตป้ายแจ้งเตือนมุมขวาบน
    this._updateNotifBadgeDom();

    // 3. อัปเดตเฉพาะการ์ดปฏิทินวันนี้
    const sec = document.getElementById('homeTodayCalSection');
    if (sec) {
      const isImp = NEXUS.AUTH && NEXUS.AUTH.isImpersonating();
      sec.innerHTML = this._renderTodayCalendarInnerHtml(filteredEvents, isImp, q);
      this._bindTodayCalendarEvents(sec, todayEvents);
      if (window.lucide) window.lucide.createIcons({ nodes: [sec] });
    }
  },

  _updateNotifBadgeDom() {
    const badge = document.getElementById('homeNotifBadge');
    if (!badge) return;
    const pendingTasksCount = this._getChecklist().filter(x => !x.done).length;
    const calToday = this._getTodayCalendarData();
    const evCount = Array.isArray(calToday.events) ? calToday.events.length : 0;
    const total = pendingTasksCount + evCount;
    badge.textContent = total > 99 ? '99+' : String(total);
    badge.classList.toggle('hidden', total <= 0);
  },

  /* ==================== 3. Quick Capture Bar ==================== */

  _renderQuickCaptureWidget(targets, isImp) {
    const esc = NEXUS.UI.escapeHtml;
    const active = targets.find(t => t.key === this._captureTarget) || targets[0];
    const isDesktop = typeof window !== 'undefined' && window.innerWidth > 900;
    const isExpanded = isDesktop || this._captureExpanded || Boolean(this._captureText.trim());
    const showTitleInput = isExpanded && (active.key === 'note' || active.key === 'vault');
    const isUrl = /^https?:\/\//i.test(this._captureText.trim());

    return `
      <section class="card home-widget-card" id="homeQuickCaptureCard" style="border-top:4px solid var(--navy-800);">
        <div class="section-header" style="margin-bottom:0;">
          <div class="section-title" style="font-size:0.96rem;">
            <i data-lucide="zap" style="color:var(--gold-600);"></i>
            <span>บันทึกด่วน (Quick Capture)</span>
          </div>
          <div style="display:flex;align-items:center;gap:6px;">
            <span class="badge badge-navy" id="qcTargetBadge">${esc(active.label)}</span>
            ${!isDesktop ? `
              <button type="button" id="btnQcToggleExpand" class="btn-icon-sm" title="${isExpanded ? 'พับเก็บ' : 'ขยายช่องพิมพ์'}">
                <i data-lucide="${isExpanded ? 'chevron-up' : 'chevron-down'}"></i>
              </button>
            ` : ''}
          </div>
        </div>

        <div class="qc-target-pills" id="qcTargetPills">
          ${targets.map(t => `
            <button type="button" class="qc-pill ${t.key === active.key ? 'active' : ''}" data-qc-target="${t.key}">
              <i data-lucide="${t.icon}" style="width:13px;height:13px;"></i>
              <span>${esc(t.label)}</span>
            </button>
          `).join('')}
        </div>

        <form id="qcCaptureForm" style="display:flex;flex-direction:column;gap:8px;flex:1;">
          ${!isExpanded ? `
            <div class="input-group-inline" id="qcCompactRow">
              <input
                type="text"
                id="qcCompactTriggerInput"
                class="form-control"
                placeholder="${esc(active.placeholder)}"
                readonly
                style="cursor:text;"
              />
            </div>
          ` : `
            <div id="qcTitleWrap" class="${showTitleInput ? '' : 'hidden'}">
              <input
                type="text"
                id="qcTitleInput"
                class="form-control"
                value="${esc(this._captureTitle)}"
                placeholder="${active.key === 'vault' ? 'ชื่อลิงก์/เอกสาร (เว้นว่าง = อัตโนมัติ)' : 'หัวข้อโน้ต (เว้นว่าง = ดึงจากบรรทัดแรก)'}"
                autocomplete="off"
              />
            </div>

            <textarea
              id="qcBodyInput"
              class="form-control font-doc"
              rows="3"
              style="font-size:0.96rem;line-height:1.55;resize:vertical;min-height:82px;"
              placeholder="${esc(active.placeholder)}"
            >${esc(this._captureText)}</textarea>

            <div style="display:flex;align-items:center;justify-content:space-between;flex-wrap:wrap;gap:6px;margin-top:auto;">
              <div style="display:flex;align-items:center;gap:6px;">
                ${isUrl && NEXUS.RBAC.canAccessTool('qr_bridge') ? `
                  <button type="button" id="btnQcOpenQr" class="btn btn-outline btn-sm" style="padding:3px 8px;font-size:0.74rem;">
                    <i data-lucide="qr-code"></i> QR Bridge
                  </button>
                ` : `<span class="text-xs text-muted">Ctrl+Enter ส่งทันที</span>`}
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

  /* ==================== 4. Interactive Quick Checklist Widget ==================== */

  _renderInteractiveChecklistWidget(items, isImp) {
    const total = items.length;
    const doneCount = items.filter(x => x.done).length;
    const pendingCount = total - doneCount;
    const pct = total > 0 ? Math.round((doneCount / total) * 100) : 0;
    const radius = 24;
    const circumference = 2 * Math.PI * radius;
    const dashOffset = circumference - (pct / 100) * circumference;
    const isComplete = total > 0 && pendingCount === 0;

    return `
      <section class="card home-widget-card" id="homeChecklistCard" style="border-top:4px solid var(--gold-500);">
        <div style="display:flex;align-items:center;justify-content:space-between;gap:10px;">
          <div style="display:flex;align-items:center;gap:10px;min-width:0;">
            <div class="activity-ring-wrap" style="width:54px;height:54px;">
              <svg class="activity-ring-svg" viewBox="0 0 60 60" style="width:54px;height:54px;">
                <circle class="activity-ring-track" cx="30" cy="30" r="${radius}" />
                <circle
                  id="homeClRingCircle"
                  class="activity-ring-progress ${isComplete ? 'is-complete' : ''}"
                  cx="30"
                  cy="30"
                  r="${radius}"
                  stroke-dasharray="${circumference.toFixed(2)}"
                  stroke-dashoffset="${dashOffset.toFixed(2)}"
                />
              </svg>
              <span class="activity-ring-text" id="homeClRingPct">${pct}%</span>
            </div>

            <div style="min-width:0;">
              <div class="section-title" style="font-size:0.96rem;">
                <span>งานที่ต้องทำ (Checklist)</span>
              </div>
              <div class="text-xs text-muted" id="homeClSubtitle" style="margin-top:1px;">
                ${this._isSavingChecklist
                  ? 'กำลังซิงก์ขึ้น Google Sheets...'
                  : (isComplete ? '🎉 เคลียร์ครบทุกงานแล้ว!' : `ค้าง ${pendingCount} • เสร็จ ${doneCount}/${total}`)}
              </div>
            </div>
          </div>

          <button type="button" class="btn btn-ghost btn-sm" data-home-tool="checklist">
            เต็มจอ <i data-lucide="chevron-right"></i>
          </button>
        </div>

        <form id="homeClAddForm" class="input-group-inline" autocomplete="off">
          <input
            type="text"
            id="homeClNewInput"
            class="form-control"
            placeholder="พิมพ์งานใหม่แล้วกด Enter..."
            ${isImp ? 'disabled' : ''}
          />
          <button type="submit" class="btn btn-primary btn-sm" ${isImp ? 'disabled' : ''}>
            <i data-lucide="plus"></i> เพิ่ม
          </button>
        </form>

        <div style="display:flex;align-items:center;justify-content:space-between;flex-wrap:wrap;gap:6px;">
          <div class="tabs-bar" id="homeClFilterTabs">
            <button type="button" class="tab-btn ${this._checklistFilter === 'pending' ? 'active' : ''}" data-hcl-filter="pending">ค้างทำ (${pendingCount})</button>
            <button type="button" class="tab-btn ${this._checklistFilter === 'all' ? 'active' : ''}" data-hcl-filter="all">ทั้งหมด (${total})</button>
          </div>
          <button
            type="button"
            id="btnHomeClClearDone"
            class="btn btn-ghost btn-sm ${doneCount > 0 && !isImp ? '' : 'hidden'}"
            style="color:var(--danger);font-size:0.74rem;"
          >
            ล้างที่เสร็จ (${doneCount})
          </button>
        </div>

        <div id="homeClListWrap" class="checklist-list" style="margin-top:0;max-height:190px;overflow-y:auto;">
          ${this._renderChecklistRowsHtml(items, isImp)}
        </div>
      </section>
    `;
  },

  _renderChecklistRowsHtml(allItems, isImp) {
    const esc = NEXUS.UI.escapeHtml;
    const filtered = this._checklistFilter === 'pending'
      ? allItems.filter(x => !x.done)
      : allItems;

    if (filtered.length === 0) {
      return `
        <div class="empty-state" style="padding:14px 10px;">
          <p class="text-xs text-muted">
            ${allItems.length === 0 ? 'ยังไม่มีรายการงานวันนี้' : '🎉 ไม่มีงานค้างทำแล้ว'}
          </p>
        </div>
      `;
    }

    return filtered.slice(0, 10).map(it => `
      <div class="checklist-item ${it.done ? 'done' : ''}">
        <label class="checklist-left" style="display:flex;align-items:center;gap:9px;flex:1;min-width:0;cursor:pointer;">
          <input type="checkbox" data-hcl-toggle="${esc(it.id)}" ${it.done ? 'checked' : ''} ${isImp ? 'disabled' : ''} />
          <span class="checklist-text text-sm" style="word-break:break-word;">${esc(it.text)}</span>
        </label>
        ${!isImp ? `
          <button type="button" class="btn-icon-sm" data-hcl-del="${esc(it.id)}" title="ลบรายการนี้" style="color:var(--danger);">
            <i data-lucide="trash-2"></i>
          </button>
        ` : ''}
      </div>
    `).join('');
  },

  /* ==================== 5. สมุดโน้ตล่าสุด, คลังเอกสาร, ศูนย์รวมระบบ ==================== */

  _renderNotesHomeCard(filteredNotes, totalCount, isImp, query) {
    const esc = NEXUS.UI.escapeHtml;
    const list = filteredNotes.slice(0, 4);
    const colorMeta = (NEXUS.MOD_NOTES && NEXUS.MOD_NOTES.COLOR_META) ? NEXUS.MOD_NOTES.COLOR_META : {};

    return `
      <section class="card home-widget-card" style="border-top:4px solid #0f766e;">
        <div class="section-header" style="margin-bottom:0;">
          <div class="section-title" style="font-size:0.96rem;">
            <i data-lucide="notebook-pen" style="color:#0f766e;"></i>
            <span>สมุดโน้ตล่าสุด</span>
            <span class="badge badge-navy">${totalCount}</span>
          </div>
          <div style="display:flex;gap:4px;">
            ${!isImp ? `<button type="button" id="btnHomeCardAddNote" class="btn btn-outline btn-sm"><i data-lucide="plus"></i></button>` : ''}
            <button type="button" class="btn btn-ghost btn-sm" data-home-nav="notes">ทั้งหมด <i data-lucide="chevron-right"></i></button>
          </div>
        </div>

        ${list.length === 0 ? `
          <div class="empty-state" style="padding:14px 10px;">
            <p class="text-xs text-muted">${query ? 'ไม่พบโน้ตที่ตรงกัน' : 'ยังไม่มีบันทึกในสมุดโน้ต'}</p>
          </div>
        ` : `
          <div class="checklist-list" style="margin-top:0;">
            ${list.map(n => {
              const dot = (colorMeta[n.color] && colorMeta[n.color].dot) ? colorMeta[n.color].dot : '#0f766e';
              const isShared = n.visibility === 'shared';
              return `
                <div class="checklist-item card-interactive" data-home-note="${esc(n.id)}" style="align-items:flex-start;">
                  <div style="display:flex;align-items:flex-start;gap:9px;min-width:0;flex:1;">
                    <span style="width:8px;height:8px;border-radius:99px;background:${dot};margin-top:6px;flex-shrink:0;"></span>
                    <div style="min-width:0;flex:1;">
                      <div style="font-weight:600;font-size:0.88rem;white-space:nowrap;overflow:hidden;text-overflow:ellipsis;">
                        ${n.pinned ? '📌 ' : ''}${esc(n.title || 'บันทึกไม่มีชื่อ')}
                      </div>
                      <div class="text-xs text-muted" style="margin-top:2px;">${esc(n.category || 'ทั่วไป')} • ${esc(NEXUS.UI.formatDateTH(n.updatedAt))}</div>
                    </div>
                  </div>
                  <span class="badge ${isShared ? 'badge-info' : 'badge-muted'}" style="flex-shrink:0;">${isShared ? 'แชร์' : 'ส่วนตัว'}</span>
                </div>
              `;
            }).join('')}
          </div>
        `}
      </section>
    `;
  },

  _renderVaultHomeCard(filteredVault, totalCount, isImp, query) {
    const esc = NEXUS.UI.escapeHtml;
    const list = filteredVault.slice(0, 4);

    return `
      <section class="card home-widget-card" style="border-top:4px solid #1d4ed8;">
        <div class="section-header" style="margin-bottom:0;">
          <div class="section-title" style="font-size:0.96rem;">
            <i data-lucide="folder-kanban" style="color:#1d4ed8;"></i>
            <span>คลังเอกสารล่าสุด</span>
            <span class="badge badge-navy">${totalCount}</span>
          </div>
          <div style="display:flex;gap:4px;">
            ${!isImp ? `<button type="button" id="btnHomeCardAddVault" class="btn btn-outline btn-sm"><i data-lucide="plus"></i></button>` : ''}
            <button type="button" class="btn btn-ghost btn-sm" data-home-nav="vault">ทั้งหมด <i data-lucide="chevron-right"></i></button>
          </div>
        </div>

        ${list.length === 0 ? `
          <div class="empty-state" style="padding:14px 10px;">
            <p class="text-xs text-muted">${query ? 'ไม่พบเอกสารที่ตรงกัน' : 'ยังไม่มีรายการในคลังเอกสาร'}</p>
          </div>
        ` : `
          <div class="checklist-list" style="margin-top:0;">
            ${list.map(v => {
              const typeBadge = v.type === 'image' ? 'รูป' : (v.type === 'link' ? 'ลิงก์' : 'ไฟล์');
              return `
                <div class="checklist-item card-interactive" data-home-vault="${esc(v.id)}">
                  <div style="min-width:0;flex:1;">
                    <div style="font-weight:600;font-size:0.88rem;white-space:nowrap;overflow:hidden;text-overflow:ellipsis;">
                      ${v.pinned ? '📌 ' : ''}${esc(v.title || 'ไม่มีชื่อ')}
                    </div>
                    <div class="text-xs text-muted" style="margin-top:2px;">${esc(v.category || 'ทั่วไป')} • ${esc(NEXUS.UI.formatDateTH(v.updatedAt))}</div>
                  </div>
                  <span class="badge badge-muted" style="flex-shrink:0;">${typeBadge}</span>
                </div>
              `;
            }).join('')}
          </div>
        `}
      </section>
    `;
  },

  _renderPortalHomeCard(filteredPortal, totalCount, query) {
    const esc = NEXUS.UI.escapeHtml;
    const list = filteredPortal.slice(0, 6);

    return `
      <section class="card" style="display:flex;flex-direction:column;gap:10px;border-top:4px solid #4338ca;">
        <div class="section-header" style="margin-bottom:0;">
          <div class="section-title" style="font-size:0.96rem;">
            <i data-lucide="globe" style="color:#4338ca;"></i>
            <span>ศูนย์รวมระบบงานด่วน</span>
            <span class="badge badge-navy">${totalCount}</span>
          </div>
          <button type="button" class="btn btn-ghost btn-sm" data-home-nav="portal">ทั้งหมด <i data-lucide="chevron-right"></i></button>
        </div>

        ${list.length === 0 ? `
          <div class="empty-state" style="padding:14px 10px;">
            <p class="text-xs text-muted">${query ? 'ไม่พบเว็บไซต์ที่ตรงกัน' : 'ยังไม่มีเว็บไซต์ในศูนย์รวมระบบ'}</p>
          </div>
        ` : `
          <div style="display:grid;grid-template-columns:repeat(auto-fill,minmax(170px,1fr));gap:8px;">
            ${list.map(pt => `
              <button
                type="button"
                class="card-interactive"
                data-home-portal="${esc(pt.id)}"
                style="text-align:left;padding:9px 10px;border-radius:var(--radius-sm);border:1px solid var(--border-color);background:var(--bg-subtle);display:flex;align-items:center;gap:8px;min-width:0;"
              >
                <span style="width:30px;height:30px;border-radius:8px;background:${esc(pt.color || '#0f2544')};color:#ffffff;display:inline-flex;align-items:center;justify-content:center;flex-shrink:0;">
                  <i data-lucide="${esc(pt.icon || 'globe')}" style="width:15px;height:15px;"></i>
                </span>
                <div style="min-width:0;flex:1;">
                  <div style="font-weight:600;font-size:0.84rem;color:var(--text-primary);white-space:nowrap;overflow:hidden;text-overflow:ellipsis;">
                    ${pt.pinned ? '📌 ' : ''}${esc(pt.title)}
                  </div>
                  <div class="text-xs text-muted" style="white-space:nowrap;overflow:hidden;text-overflow:ellipsis;">${esc(pt.category || 'ระบบงาน')}</div>
                </div>
              </button>
            `).join('')}
          </div>
        `}
      </section>
    `;
  },

  /* ==================== 6. โหลดสภาพอากาศสดกรุงเทพฯ & ปฏิทินวันนี้ ==================== */

  _readWeatherCache() {
    try {
      const raw = localStorage.getItem(this.WEATHER_CACHE_KEY);
      if (!raw) return null;
      const obj = JSON.parse(raw);
      if (obj && (Date.now() - Number(obj.savedAt || 0)) < this.WEATHER_TTL_MS) {
        return obj;
      }
    } catch (e) {}
    return null;
  },

  async _ensureWeatherLoaded(force = false) {
    if (this._weatherFetching) return;
    if (!force) {
      const cached = this._readWeatherCache();
      if (cached) {
        this._weather = cached;
        return;
      }
    }

    this._weatherFetching = true;
    try {
      const url = 'https://api.open-meteo.com/v1/forecast?latitude=13.7563&longitude=100.5018&current=temperature_2m,weather_code&timezone=Asia%2FBangkok';
      const resp = await fetch(url);
      if (!resp.ok) throw new Error('weather fetch failed');
      const data = await resp.json();
      const cur = data && data.current ? data.current : null;
      if (!cur || typeof cur.temperature_2m !== 'number') return;

      const temp = Math.round(cur.temperature_2m);
      const code = Number(cur.weather_code || 0);
      const icon = this._mapWeatherCodeToIcon(code);
      const obj = { temp, icon, label: 'กรุงเทพฯ', savedAt: Date.now() };

      this._weather = obj;
      try { localStorage.setItem(this.WEATHER_CACHE_KEY, JSON.stringify(obj)); } catch (e) {}

      const tempEl = document.getElementById('homeWeatherTemp');
      const iconWrap = document.getElementById('homeWeatherIconWrap');
      if (tempEl) tempEl.textContent = `${temp}°C`;
      if (iconWrap) {
        iconWrap.innerHTML = `<i data-lucide="${icon}"></i>`;
        if (window.lucide) window.lucide.createIcons({ nodes: [iconWrap] });
      }
    } catch (e) {
      // ไม่ต้องแจ้ง Error รบกวนหากออฟไลน์
    } finally {
      this._weatherFetching = false;
    }
  },

  _mapWeatherCodeToIcon(code) {
    if (code === 0) return 'sun';
    if (code >= 1 && code <= 3) return 'cloud-sun';
    if (code >= 45 && code <= 48) return 'cloud';
    if (code >= 51 && code <= 82) return 'cloud-rain';
    if (code >= 95) return 'cloud-lightning';
    return 'cloud-sun';
  },

  _getTodayCalendarData() {
    const today = this._todayYmd();
    const cached = NEXUS.STATE && NEXUS.STATE.calendarToday;
    if (cached && cached.date === today) return cached;
    return { date: today, events: [], count: 0, stats: { freeHours: 8.5, totalHours: 0 } };
  },

  async _ensureTodayCalendarLoaded(force = false) {
    if (this._calTodayFetching) return;
    // หากระบบหลักกำลัง preloadData อยู่แล้ว ไม่ต้องยิงซ้ำซ้อน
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
        // อัปเดตเฉพาะจุด (KPI + การ์ดปฏิทินวันนี้) ไม่วาดทั้งหน้าใหม่
        this._updateTodayCalendarDom();
        return;
      }
    } catch (e) {
      // กรณียังไม่ติดตั้ง 13_Service_Calendar.gs จะไม่ทำให้หน้าแรกค้าง
    } finally {
      this._calTodayFetching = false;
    }
  },

  /* ==================== 7. Modal แจ้งเตือนวันนี้ & Modal ตั้งค่าด่วน ==================== */

  openNotificationsModal() {
    const esc = NEXUS.UI.escapeHtml;
    const calToday = this._getTodayCalendarData();
    const events = Array.isArray(calToday.events) ? calToday.events : [];
    const pendingTasks = this._getChecklist().filter(x => !x.done);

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
              ${pendingTasks.slice(0, 8).map(t => `
                <div class="checklist-item">
                  <span class="text-sm">${esc(t.text)}</span>
                </div>
              `).join('')}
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
                <div class="text-xs text-muted">เลือกและเรียงลำดับ 8–10 ปุ่มลัดที่ใช้บ่อยที่สุด</div>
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

  setSearch(query) {
    this._searchQuery = String(query || '').trim();
    if (NEXUS.STATE.activeTab === 'home') this.render();
  },

  _bindEvents(container, captureTargets, todayEvents) {
    const btnSyncTop = container.querySelector('#btnHomeSyncTop');
    if (btnSyncTop) {
      btnSyncTop.addEventListener('click', async () => {
        this._ensureWeatherLoaded(true);
        if (NEXUS.APP && typeof NEXUS.APP.syncAllData === 'function') {
          await NEXUS.APP.syncAllData(false);
        }
        if (NEXUS.RBAC.canAccessApp('calendar')) {
          await this._ensureTodayCalendarLoaded(true);
        }
      });
    }

    const btnNotif = container.querySelector('#btnHomeNotif');
    if (btnNotif) btnNotif.addEventListener('click', () => this.openNotificationsModal());

    const btnSettings = container.querySelector('#btnHomeSettings');
    if (btnSettings) btnSettings.addEventListener('click', () => this.openQuickSettingsModal());

    const btnDateCard = container.querySelector('#btnHomeDateCard');
    if (btnDateCard) btnDateCard.addEventListener('click', () => NEXUS.APP.navigate('calendar'));

    const btnWeather = container.querySelector('#btnHomeWeatherCard');
    if (btnWeather) {
      btnWeather.addEventListener('click', () => {
        this._ensureWeatherLoaded(true);
        NEXUS.UI.toast('กำลังอัปเดตสภาพอากาศกรุงเทพฯ...', 'info');
      });
    }

    // ปุ่มการ์ด KPI 4 สี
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

    // ผูกเหตุการณ์การ์ดปฏิทินวันนี้
    const calSec = container.querySelector('#homeTodayCalSection');
    if (calSec) this._bindTodayCalendarEvents(calSec, todayEvents);

    const btnClearSearch = container.querySelector('#btnHomeClearSearch');
    if (btnClearSearch) {
      btnClearSearch.addEventListener('click', () => {
        this._searchQuery = '';
        NEXUS.STATE.globalSearchQuery = '';
        const inp = document.getElementById('globalSearchInput');
        if (inp) inp.value = '';
        this.render();
      });
    }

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
          if (NEXUS.MOD_QR_BRIDGE) NEXUS.MOD_QR_BRIDGE.open({ url: '', autoCamera: false });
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
        list.unshift({
          id: 'cl_' + Date.now() + '_' + idx + '_' + Math.floor(Math.random() * 999),
          text: line,
          done: false,
          createdAt: new Date().toISOString()
        });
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

  /* ==================== 10. Interactive Checklist Logic ==================== */

  _bindInteractiveChecklistEvents(container) {
    const card = container.querySelector('#homeChecklistCard');
    if (!card) return;

    const form = card.querySelector('#homeClAddForm');
    const inp = card.querySelector('#homeClNewInput');
    const listWrap = card.querySelector('#homeClListWrap');
    const btnClearDone = card.querySelector('#btnHomeClClearDone');

    if (form && inp) {
      form.addEventListener('submit', (e) => {
        e.preventDefault();
        const text = String(inp.value || '').trim();
        if (!text) {
          NEXUS.UI.toast('กรุณาพิมพ์รายการงานก่อนกดเพิ่ม', 'warning');
          inp.focus();
          return;
        }
        const list = [...this._getChecklist()];
        list.unshift({
          id: 'cl_' + Date.now() + '_' + Math.floor(Math.random() * 1000),
          text,
          done: false,
          createdAt: new Date().toISOString()
        });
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
        this._saveChecklist(this._getChecklist().filter(x => !x.done));
      });
    }

    if (listWrap) {
      listWrap.addEventListener('change', (e) => {
        const chk = e.target.closest('[data-hcl-toggle]');
        if (!chk) return;
        const id = chk.getAttribute('data-hcl-toggle');
        const list = this._getChecklist().map(it => it.id === id ? { ...it, done: chk.checked } : it);
        this._haptic();
        this._saveChecklist(list);
      });

      listWrap.addEventListener('click', (e) => {
        const delBtn = e.target.closest('[data-hcl-del]');
        if (!delBtn) return;
        const id = delBtn.getAttribute('data-hcl-del');
        this._saveChecklist(this._getChecklist().filter(it => it.id !== id));
      });
    }
  },

  async _saveChecklist(nextList) {
    if (NEXUS.AUTH && NEXUS.AUTH.isImpersonating()) {
      NEXUS.UI.toast('อยู่ในโหมดจำลองมุมมอง ไม่สามารถบันทึก Checklist จริงได้', 'error');
      this._updateChecklistWidgetDom();
      return;
    }

    if (!NEXUS.STATE.settings) NEXUS.STATE.settings = {};
    NEXUS.STATE.settings.checklist = nextList;
    this._saveLocalCache('checklist', nextList);
    if (NEXUS.APP && NEXUS.APP.saveLocalCache) NEXUS.APP.saveLocalCache();

    this._isSavingChecklist = true;
    this._updateChecklistWidgetDom();

    try {
      await NEXUS.API.call('personal_settings_save', { key: 'checklist', value: nextList });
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
    const pct = total > 0 ? Math.round((doneCount / total) * 100) : 0;
    const isComplete = total > 0 && pendingCount === 0;
    const isImp = NEXUS.AUTH.isImpersonating();

    // อัปเดตตัวเลขบนการ์ด KPI "งานที่ต้องทำ" และป้ายแจ้งเตือนด้านบน
    const kpiTaskNum = document.querySelector('#btnKpiTasks .home-kpi-num');
    if (kpiTaskNum) kpiTaskNum.textContent = String(pendingCount);
    this._updateNotifBadgeDom();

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
        : (isComplete ? '🎉 เคลียร์ครบทุกงานแล้ว!' : `ค้าง ${pendingCount} • เสร็จ ${doneCount}/${total}`);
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

  /* ==================== 11. App Dock / Favorites Customizer ==================== */

  _getAllDockCandidates() {
    const list = [];
    if (NEXUS.RBAC.canAccessApp('tools')) {
      NEXUS.RBAC.getVisibleTools().forEach(t => {
        list.push({
          dockKey: 'tool:' + t.key,
          group: 'เครื่องมือด่วน (Quick Tools)',
          label: t.label,
          desc: t.desc,
          icon: t.icon,
          bg: t.color || '#0f2544',
          shadowColor: t.color || '#0f2544'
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
          bg: a.gradient || 'linear-gradient(135deg, #0f2544 0%, #1f4878 100%)',
          shadowColor: 'rgba(15,37,68,0.45)'
        });
      });

    if (NEXUS.RBAC.canAccessApp('portal')) {
      this._getPortalItems().forEach(p => {
        list.push({
          dockKey: 'portal:' + p.id,
          group: 'ศูนย์รวมระบบ (Web Portal)',
          label: p.title,
          desc: p.category || p.url,
          icon: p.icon || 'globe',
          bg: p.color || '#4338ca',
          shadowColor: p.color || '#4338ca'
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
        placeholder: 'พิมพ์งานที่ต้องทำ (ขึ้นบรรทัดใหม่ = เพิ่มหลายข้อ)...'
      });
    }
    if (canNotes) {
      arr.push({
        key: 'note',
        label: 'สมุดโน้ต',
        icon: 'notebook-pen',
        actionLabel: 'บันทึกโน้ต',
        placeholder: 'จดบันทึกงานหรือไอเดียลงสมุดโน้ตทันที...'
      });
    }
    if (canVault) {
      arr.push({
        key: 'vault',
        label: 'คลังเอกสาร',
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

  _getGreetingMeta() {
    const h = new Date().getHours();
    if (h < 12) return { text: 'สวัสดีตอนเช้า', sub: 'ขอให้วันนี้เป็นวันที่ราบรื่นและสำเร็จทุกภารกิจครับ' };
    if (h < 17) return { text: 'สวัสดีตอนบ่าย', sub: 'ขอให้มีพลังทำงานและจัดการตารางได้อย่างลงตัวครับ' };
    return { text: 'สวัสดีตอนเย็น', sub: 'ขอให้วันนี้เป็นวันที่ดี มีความสุขครับ' };
  },

  _formatFullThaiDate(d) {
    return `${this.TH_DAYS_FULL[d.getDay()]}ที่ ${d.getDate()} ${this.TH_MONTHS_FULL[d.getMonth()]} ${d.getFullYear() + 543}`;
  },

  _todayYmd() {
    const d = new Date();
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
    const raw = NEXUS.STATE && NEXUS.STATE.settings ? NEXUS.STATE.settings.checklist : null;
    if (Array.isArray(raw)) return raw;
    if (typeof raw === 'string' && raw.trim()) {
      try {
        const parsed = JSON.parse(raw);
        if (Array.isArray(parsed)) return parsed;
      } catch (e) {}
    }
    try {
      const cached = localStorage.getItem(this._getCacheKey('checklist'));
      if (cached) {
        const parsed = JSON.parse(cached);
        if (Array.isArray(parsed)) return parsed;
      }
    } catch (e) {}
    return [];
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

  _normalizeTags(tags) {
    if (Array.isArray(tags)) return tags.map(t => String(t || '').trim()).filter(Boolean);
    if (typeof tags === 'string') return tags.split(',').map(t => t.trim()).filter(Boolean);
    return [];
  },

  _extractHost(rawUrl) {
    try { return new URL(rawUrl).hostname; } catch (e) { return String(rawUrl || '').slice(0, 48); }
  }
};
