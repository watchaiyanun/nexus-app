/**
 * js/03_mod_home.js
 * หน้าแรกโฉมแอปพลิเคชันฉบับกระชับ (Streamlined NEXUS Super-App Home)
 * - ตัดโซน "แอปทั้งหมด" ที่ซ้ำซ้อนออก เพื่อให้หน้าจอสะอาดและไม่ต้องเลื่อนยาวบนมือถือ
 * - Quick Capture แบบกะทัดรัด (พับได้บนมือถือ กางออกอัตโนมัติเมื่อแตะพิมพ์หรือเลือกปลายทาง)
 * - แสดงสถานะ Local Cache / เวลาซิงก์ล่าสุด + นาฬิกาสด + Spotlight Trigger + App Dock + Checklist สด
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
  _clockTimer: null,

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

    this._stopClock();

    const esc = NEXUS.UI.escapeHtml;
    const user = NEXUS.AUTH.getActiveUser();
    const isImp = NEXUS.AUTH.isImpersonating();
    const q = String(this._searchQuery || NEXUS.STATE.globalSearchQuery || '').trim();
    const ql = q.toLowerCase();

    const canNotes = NEXUS.RBAC.canAccessApp('notes');
    const canVault = NEXUS.RBAC.canAccessApp('vault');
    const canPortal = NEXUS.RBAC.canAccessApp('portal');
    const canChecklist = NEXUS.RBAC.canAccessTool('checklist');
    const canMiniUtils = NEXUS.RBAC.canAccessTool('mini_utils');

    const allNotes = canNotes ? this._getNotes() : [];
    const allVault = canVault ? this._getVaultItems() : [];
    const allPortal = canPortal ? this._getPortalItems() : [];
    const allChecklist = canChecklist ? this._getChecklist() : [];

    const captureTargets = this._getAvailableCaptureTargets({ canChecklist, canNotes, canVault, canMiniUtils });
    if (captureTargets.length > 0 && !captureTargets.some(t => t.key === this._captureTarget)) {
      this._captureTarget = captureTargets[0].key;
    }

    const dockItems = this._resolveDockItems();

    const filteredNotes = ql
      ? allNotes.filter(n => [n.title, n.content, n.category, (n.tags || []).join(' ')].join(' ').toLowerCase().includes(ql))
      : allNotes;

    const filteredVault = ql
      ? allVault.filter(v => [v.title, v.category, v.summary, this._normalizeTags(v.tags).join(' '), v.url].join(' ').toLowerCase().includes(ql))
      : allVault;

    const filteredPortal = ql
      ? allPortal.filter(p => [p.title, p.category, p.desc, p.url].join(' ').toLowerCase().includes(ql))
      : allPortal;

    const greetingMeta = this._getGreetingMeta();
    const todayTH = this._formatTodayTH();
    const nowTime = this._formatLiveClock(new Date());
    const displayName = user ? (user.displayName || user.username || 'ผู้ใช้งาน') : 'ผู้ใช้งาน';
    const syncStatusLabel = this._getSyncStatusLabel();

    el.innerHTML = `
      <div class="home-app-wrap">
        <!-- ==================== 1. Compact App Header + Live Clock + Spotlight ==================== -->
        <section class="home-hero-app home-hero-compact" style="--hero-accent:${greetingMeta.accent};">
          <div class="home-hero-top">
            <div style="min-width:0;">
              <div style="display:flex;align-items:center;gap:6px;flex-wrap:wrap;margin-bottom:5px;">
                <span class="home-clock-badge">
                  <i data-lucide="clock" style="width:12px;height:12px;"></i>
                  <strong id="homeLiveClock">${esc(nowTime)}</strong>
                </span>
                <span class="badge badge-gold">${esc(todayTH)}</span>
                <span class="badge badge-muted" id="homeSyncStatusText">${esc(syncStatusLabel)}</span>
                ${isImp ? `<span class="badge badge-maroon">โหมดจำลอง</span>` : ''}
              </div>
              <h2 class="home-hero-title">
                ${esc(greetingMeta.text)}ครับ, ${esc(displayName)}
              </h2>
            </div>

            <div style="display:flex;align-items:center;gap:6px;flex-wrap:wrap;">
              <button type="button" id="btnHomeSyncAll" class="btn btn-outline btn-sm" title="ซิงก์ข้อมูลล่าสุดจาก Google Sheets">
                <i data-lucide="refresh-cw"></i> ซิงก์
              </button>
              <button type="button" class="btn btn-primary btn-sm" data-open-spotlight="1">
                <i data-lucide="sparkles"></i> คำสั่งด่วน
              </button>
            </div>
          </div>

          <!-- แถบ Spotlight Command Trigger -->
          <button type="button" class="home-spotlight-trigger" data-open-spotlight="1">
            <i data-lucide="search" style="width:17px;height:17px;color:var(--navy-700);flex-shrink:0;"></i>
            <span class="home-spotlight-placeholder">
              ค้นหาโน้ต เอกสาร เว็บ หรือพิมพ์คำสั่ง <code>/note</code> <code>/pdf</code> <code>/qr</code> <code>/dark</code>
            </span>
            <span class="spotlight-kbd">Ctrl+K</span>
          </button>
        </section>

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

        <!-- ==================== 2. App Dock / Favorites Bar ==================== -->
        <section class="card home-dock-card">
          <div class="section-header" style="margin-bottom:10px;">
            <div class="section-title" style="font-size:0.95rem;">
              <i data-lucide="star" style="color:var(--gold-500);"></i>
              <span>แอปและเครื่องมือโปรด</span>
            </div>
            <button type="button" id="btnHomeCustomizeDock" class="btn btn-ghost btn-sm" ${isImp ? 'disabled' : ''}>
              <i data-lucide="sliders-horizontal"></i> ปรับแต่ง
            </button>
          </div>

          <div class="app-dock-grid">
            ${dockItems.map(item => `
              <button type="button" class="app-dock-item" data-dock-launch="${esc(item.dockKey)}" title="${esc(item.desc || item.label)}">
                <span class="squircle-icon" style="background:${esc(item.bg)};box-shadow:0 8px 16px -6px ${esc(item.shadowColor || 'rgba(15,37,68,0.42)')};">
                  <i data-lucide="${esc(item.icon)}"></i>
                </span>
                <span class="app-dock-label">${esc(item.label)}</span>
              </button>
            `).join('')}

            ${!isImp ? `
              <button type="button" class="app-dock-item app-dock-add" id="btnHomeDockPlus" title="เพิ่มหรือแก้ไขรายการใน Dock">
                <span class="squircle-icon squircle-dashed">
                  <i data-lucide="plus"></i>
                </span>
                <span class="app-dock-label">ปรับแต่ง</span>
              </button>
            ` : ''}
          </div>
        </section>

        <!-- ==================== 3. Bento Row: Quick Capture (กระชับ) + Interactive Checklist ==================== -->
        ${(captureTargets.length > 0 || canChecklist) ? `
          <div class="home-bento-grid">
            ${captureTargets.length > 0 ? this._renderQuickCaptureWidget(captureTargets, isImp) : ''}
            ${canChecklist ? this._renderInteractiveChecklistWidget(allChecklist, isImp) : ''}
          </div>
        ` : ''}

        <!-- ==================== 4. Bento Row: สมุดโน้ตล่าสุด + คลังเอกสาร ==================== -->
        ${(canNotes || canVault) ? `
          <div class="home-bento-grid">
            ${canNotes ? this._renderNotesHomeCard(filteredNotes, allNotes.length, isImp, q) : ''}
            ${canVault ? this._renderVaultHomeCard(filteredVault, allVault.length, isImp, q) : ''}
          </div>
        ` : ''}

        <!-- ==================== 5. ศูนย์รวมระบบงานด่วน ==================== -->
        ${canPortal && (filteredPortal.length > 0 || !q) ? this._renderPortalHomeCard(filteredPortal, allPortal.length, q) : ''}
      </div>
    `;

    this._bindEvents(el, captureTargets);
    this._startClock();
    if (window.lucide) window.lucide.createIcons({ nodes: [el] });
  },

  /* ==================== 2. Quick Capture Bar (แบบกะทัดรัด กางออกเมื่อแตะ) ==================== */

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
          <div class="section-title" style="font-size:0.98rem;">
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
            <!-- โหมดกะทัดรัด 1 แถวบนมือถือ (แตะแล้วกางเต็มทันที) -->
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
              style="font-size:0.96rem;line-height:1.55;resize:vertical;min-height:84px;"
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

  /* ==================== 3. Interactive Quick Checklist Widget ==================== */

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
              <div class="section-title" style="font-size:0.98rem;">
                <span>Quick Checklist</span>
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

        <div id="homeClListWrap" class="checklist-list" style="margin-top:0;max-height:195px;overflow-y:auto;">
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

  /* ==================== 4. การ์ดสมุดโน้ต, คลังเอกสาร, ศูนย์รวมระบบ ==================== */

  _renderNotesHomeCard(filteredNotes, totalCount, isImp, query) {
    const esc = NEXUS.UI.escapeHtml;
    const list = filteredNotes.slice(0, 4);
    const colorMeta = (NEXUS.MOD_NOTES && NEXUS.MOD_NOTES.COLOR_META) ? NEXUS.MOD_NOTES.COLOR_META : {};

    return `
      <section class="card home-widget-card" style="border-top:4px solid #0f766e;">
        <div class="section-header" style="margin-bottom:0;">
          <div class="section-title" style="font-size:0.98rem;">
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
          <div class="empty-state" style="padding:16px 10px;">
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
          <div class="section-title" style="font-size:0.98rem;">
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
          <div class="empty-state" style="padding:16px 10px;">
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
          <div class="section-title" style="font-size:0.98rem;">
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
          <div style="display:grid;grid-template-columns:repeat(auto-fill,minmax(175px,1fr));gap:8px;">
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

  /* ==================== 5. Event Binding ==================== */

  setSearch(query) {
    this._searchQuery = String(query || '').trim();
    if (NEXUS.STATE.activeTab === 'home') this.render();
  },

  _bindEvents(container, captureTargets) {
    const btnSync = container.querySelector('#btnHomeSyncAll');
    if (btnSync) {
      btnSync.addEventListener('click', () => {
        if (NEXUS.APP && typeof NEXUS.APP.syncAllData === 'function') NEXUS.APP.syncAllData(false);
      });
    }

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

    ['#btnHomeCustomizeDock', '#btnHomeDockPlus'].forEach(sel => {
      const btn = container.querySelector(sel);
      if (btn) btn.addEventListener('click', () => this.openDockCustomizerModal());
    });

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

  /* ==================== 6. Quick Capture Logic ==================== */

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
      compactInp.addEventListener('focus', () => {
        this._captureExpanded = true;
        this.render();
        setTimeout(() => {
          const ta = document.getElementById('qcBodyInput');
          if (ta) ta.focus();
        }, 30);
      });
      compactInp.addEventListener('click', () => {
        this._captureExpanded = true;
        this.render();
        setTimeout(() => {
          const ta = document.getElementById('qcBodyInput');
          if (ta) ta.focus();
        }, 30);
      });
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

  /* ==================== 7. Interactive Checklist Logic ==================== */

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

  /* ==================== 8. App Dock / Favorites Customizer ==================== */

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
      return NEXUS.UI.toast('กรุณาออกจากโหมดจำลองมุมมองก่อนปรับแต่ง Dock', 'error');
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
            <span class="text-xs text-muted" style="font-weight:700;">ลำดับใน App Dock (<span id="dkSelCount">${selectedKeys.length}</span>/10 รายการ):</span>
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
        <i data-lucide="save"></i> บันทึก App Dock
      </button>
    `;

    NEXUS.UI.openModal('ปรับแต่งแถบแอปและเครื่องมือโปรด (App Dock)', bodyHtml, footerHtml, { large: true });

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
          if (selectedKeys.length >= 10) {
            chk.checked = false;
            NEXUS.UI.toast('ปักหมุดใน App Dock ได้สูงสุด 10 รายการ', 'warning');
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
          NEXUS.UI.showLoading('กำลังบันทึก App Dock ลง Google Sheets...');
          await NEXUS.API.call('personal_settings_save', { key: 'home_favorites', value: finalKeys });
          NEXUS.UI.closeModal();
          this.render();
          NEXUS.UI.toast('อัปเดต App Dock เรียบร้อยแล้ว', 'success');
        } catch (err) {
          NEXUS.UI.closeModal();
          this.render();
          NEXUS.UI.toast('บันทึก App Dock ในเครื่องแล้ว (ซิงก์ Sheets ไม่สำเร็จ)', 'warning');
        } finally {
          NEXUS.UI.hideLoading();
        }
      });
    }

    syncUi();
  },

  /* ==================== 9. Helpers ==================== */

  _getSyncStatusLabel() {
    if (NEXUS.APP && NEXUS.APP._isSyncing) {
      return NEXUS.STATE.isCacheHydrated ? 'กำลังอัปเดตล่าสุด...' : 'กำลังซิงก์...';
    }
    if (NEXUS.STATE.lastSyncAt) {
      const t = new Date(NEXUS.STATE.lastSyncAt).toLocaleTimeString('th-TH', { hour: '2-digit', minute: '2-digit' });
      return NEXUS.STATE.isCacheHydrated ? `แคช • ${t} น.` : `ซิงก์ ${t} น.`;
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

  _startClock() {
    this._stopClock();
    this._clockTimer = setInterval(() => {
      const clockEl = document.getElementById('homeLiveClock');
      if (!clockEl || NEXUS.STATE.activeTab !== 'home') {
        this._stopClock();
        return;
      }
      clockEl.textContent = this._formatLiveClock(new Date());
    }, 1000);
  },

  _stopClock() {
    if (this._clockTimer) {
      clearInterval(this._clockTimer);
      this._clockTimer = null;
    }
  },

  _formatLiveClock(d) {
    return d.toLocaleTimeString('th-TH', {
      hour: '2-digit',
      minute: '2-digit',
      hour12: false
    }) + ' น.';
  },

  _getGreetingMeta() {
    const h = new Date().getHours();
    if (h < 12) return { text: 'สวัสดีตอนเช้า', accent: '#0284c7' };
    if (h < 17) return { text: 'สวัสดีตอนบ่าย', accent: '#1e3a8a' };
    return { text: 'สวัสดีตอนเย็น', accent: '#b45309' };
  },

  _formatTodayTH() {
    return new Date().toLocaleDateString('th-TH', {
      day: 'numeric',
      month: 'short',
      year: 'numeric'
    });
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
