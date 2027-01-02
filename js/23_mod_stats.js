/**
 * js/23_mod_stats.js (v1.0 — Stats & Data Hub)
 * โมดูลคลังสถิติและข้อมูล (Excel, Google Sheets, Dashboard, Site และไฟล์ข้อมูล)
 * เชื่อมต่อ API หลังบ้าน 15_Service_Stats.gs:
 *   stats_list, stats_save, stats_toggle_pin, stats_delete
 * - การ์ดชุดทรัพยากร (Resource Pack Cards): 1 การ์ดรวมครบทุกไฟล์/ลิงก์ของชุดสถิตินั้น
 * - QR Code พร้อมดาวน์โหลดภาพ .PNG ความละเอียดสูง (ใส่ชื่อเรื่องใต้ภาพได้) + สลับโหมดลิงก์โหลดตรง/ดูออนไลน์
 * - หมวดหมู่และปีแบบ Dynamic: แสดงเฉพาะหมวดและปีที่มีข้อมูลจริง + ปุ่มชิปแตะเลือก 1 คลิก และพิมพ์เพิ่มหมวดใหม่ได้ทันที
 * - เพิ่มไฟล์ได้ทีละหลายไฟล์พร้อมกัน (Drag & Drop) + วางลิงก์ตรวจจับประเภท Dashboard / Site / Sheet อัตโนมัติ
 */
window.NEXUS = window.NEXUS || {};

NEXUS.MOD_STATS = {
  _items: [],
  _loaded: false,
  _loading: false,
  _errorMsg: '',
  _loadedForUserId: '',

  _searchQuery: '',
  _filterKind: 'all',     // 'all' | 'pinned' | 'excel' | 'dashboard' | 'site'
  _filterYear: 'all',     // 'all' | '2569' | ...
  _filterCategory: 'all', // 'all' | '<existing category>'

  KIND_META: {
    excel:     { key: 'excel',     label: 'Excel / CSV',   short: 'Excel',     icon: 'file-spreadsheet', color: '#15803d', bg: 'rgba(21, 128, 61, 0.12)' },
    sheet:     { key: 'sheet',     label: 'Google Sheets', short: 'Sheet',     icon: 'table-2',          color: '#0f766e', bg: 'rgba(15, 118, 110, 0.12)' },
    dashboard: { key: 'dashboard', label: 'Dashboard',     short: 'Dashboard', icon: 'bar-chart-3',      color: '#1d4ed8', bg: 'rgba(29, 78, 216, 0.12)' },
    site:      { key: 'site',      label: 'Site / เว็บ',    short: 'Site',      icon: 'globe',            color: '#4338ca', bg: 'rgba(67, 56, 202, 0.12)' },
    pdf:       { key: 'pdf',       label: 'เอกสาร PDF',     short: 'PDF',       icon: 'file-text',        color: '#be123c', bg: 'rgba(190, 18, 60, 0.12)' },
    file:      { key: 'file',      label: 'ไฟล์ข้อมูล',     short: 'ไฟล์',      icon: 'file-archive',     color: '#b45309', bg: 'rgba(180, 83, 9, 0.12)' },
    link:      { key: 'link',      label: 'ลิงก์ข้อมูล',     short: 'ลิงก์',     icon: 'link-2',           color: '#0369a1', bg: 'rgba(3, 105, 161, 0.12)' }
  },

  /* ==================== 0. Scoped CSS ==================== */

  _injectStylesOnce() {
    if (document.getElementById('nxStatsV1Styles')) return;
    const style = document.createElement('style');
    style.id = 'nxStatsV1Styles';
    style.textContent = `
      /* Filter Bars */
      .st-filter-row {
        display: flex;
        align-items: center;
        gap: 8px;
        flex-wrap: wrap;
        margin-top: 10px;
      }
      .st-filter-label {
        font-size: 0.74rem;
        font-weight: 700;
        color: var(--text-muted, #64748b);
        white-space: nowrap;
      }

      /* Resource Pack Grid & Card */
      .st-pack-grid {
        display: grid;
        grid-template-columns: repeat(auto-fill, minmax(340px, 1fr));
        gap: 14px;
      }
      .st-pack-card {
        display: flex;
        flex-direction: column;
        gap: 10px;
        padding: 15px 16px;
        border-radius: var(--radius-md, 14px);
        background: var(--bg-surface, #ffffff);
        border: 1px solid var(--border-color, #e2e8f0);
        border-top: 4px solid var(--navy-800, #0f2544);
        box-shadow: var(--shadow-xs, 0 2px 8px rgba(15, 23, 42, 0.04));
        transition: box-shadow 0.16s ease, transform 0.16s ease, border-color 0.16s ease;
      }
      .st-pack-card.is-pinned {
        border-top-color: var(--gold-500, #d97706);
      }
      .st-pack-card:hover {
        box-shadow: var(--shadow-sm, 0 8px 22px rgba(15, 23, 42, 0.08));
      }
      .st-pack-head {
        display: flex;
        align-items: flex-start;
        justify-content: space-between;
        gap: 10px;
      }
      .st-pack-title {
        font-size: 1rem;
        font-weight: 700;
        color: var(--text-primary, #0f172a);
        line-height: 1.35;
        word-break: break-word;
      }
      .st-pack-meta {
        display: flex;
        align-items: center;
        flex-wrap: wrap;
        gap: 6px;
        margin-top: 5px;
      }
      .st-pack-summary {
        font-size: 0.84rem;
        color: var(--text-secondary, #475569);
        line-height: 1.5;
        margin: 0;
        white-space: pre-line;
      }

      /* Resource Rows inside Card */
      .st-res-list {
        display: flex;
        flex-direction: column;
        gap: 7px;
        padding: 8px 0;
        border-top: 1px dashed var(--border-color, #e2e8f0);
        border-bottom: 1px dashed var(--border-color, #e2e8f0);
      }
      .st-res-row {
        display: flex;
        align-items: center;
        gap: 9px;
        padding: 7px 9px;
        border-radius: var(--radius-sm, 10px);
        background: var(--bg-subtle, #f8fafc);
        border: 1px solid var(--border-color, #e2e8f0);
        transition: border-color 0.14s ease, background 0.14s ease;
      }
      .st-res-row:hover {
        border-color: var(--border-strong, #cbd5e1);
      }
      .st-res-ico {
        width: 30px;
        height: 30px;
        border-radius: 8px;
        display: inline-flex;
        align-items: center;
        justify-content: center;
        flex-shrink: 0;
      }
      .st-res-ico svg { width: 15px; height: 15px; }
      .st-res-info {
        flex: 1;
        min-width: 0;
      }
      .st-res-label {
        font-size: 0.85rem;
        font-weight: 600;
        color: var(--text-primary, #0f172a);
        white-space: nowrap;
        overflow: hidden;
        text-overflow: ellipsis;
      }
      .st-res-kind {
        font-size: 0.7rem;
        color: var(--text-muted, #64748b);
      }
      .st-res-actions {
        display: flex;
        align-items: center;
        gap: 4px;
        flex-shrink: 0;
      }

      /* Card Footer */
      .st-pack-foot {
        display: flex;
        align-items: center;
        justify-content: space-between;
        gap: 8px;
        flex-wrap: wrap;
        margin-top: auto;
      }
      .st-pack-foot-left,
      .st-pack-foot-right {
        display: flex;
        align-items: center;
        gap: 6px;
        flex-wrap: wrap;
      }

      /* Dynamic Category Picker in Form Modal */
      .st-cat-chips {
        display: flex;
        flex-wrap: wrap;
        gap: 6px;
        margin-top: 4px;
      }
      .st-cat-chip {
        display: inline-flex;
        align-items: center;
        gap: 5px;
        padding: 5px 12px;
        border-radius: 99px;
        font-size: 0.8rem;
        font-weight: 600;
        background: var(--bg-subtle, #f8fafc);
        color: var(--text-secondary, #475569);
        border: 1.5px solid var(--border-color, #cbd5e1);
        cursor: pointer;
        transition: all 0.14s ease;
      }
      .st-cat-chip:hover {
        border-color: var(--navy-700, #1e3a8a);
        color: var(--text-primary, #0f172a);
      }
      .st-cat-chip.active {
        background: var(--navy-800, #0f2544);
        border-color: var(--navy-800, #0f2544);
        color: #ffffff;
      }
      .st-cat-chip.is-add-btn {
        border-style: dashed;
        border-color: var(--gold-500, #d97706);
        color: var(--gold-600, #b45309);
        background: rgba(217, 119, 6, 0.08);
      }
      .st-cat-chip.is-add-btn.active {
        background: var(--gold-500, #d97706);
        border-style: solid;
        color: #ffffff;
      }
      [data-theme="dark"] .st-cat-chip.is-add-btn:not(.active) { color: #fbbf24; }

      /* Draft Resources Builder in Form Modal */
      .st-draft-box {
        padding: 12px 14px;
        border-radius: var(--radius-md, 12px);
        background: var(--bg-subtle, #f8fafc);
        border: 1px solid var(--border-color, #e2e8f0);
        display: flex;
        flex-direction: column;
        gap: 10px;
      }
      .st-draft-list {
        display: flex;
        flex-direction: column;
        gap: 7px;
        max-height: 230px;
        overflow-y: auto;
      }
      .st-draft-item {
        display: flex;
        align-items: center;
        gap: 7px;
        padding: 8px 9px;
        border-radius: var(--radius-sm, 9px);
        background: var(--bg-surface, #ffffff);
        border: 1px solid var(--border-color, #e2e8f0);
        flex-wrap: wrap;
      }
      .st-draft-kind-sel {
        width: 128px;
        padding: 5px 8px;
        border-radius: 7px;
        border: 1px solid var(--border-strong, #cbd5e1);
        background: var(--bg-subtle, #f8fafc);
        color: var(--text-primary, #0f172a);
        font-size: 0.78rem;
        font-weight: 600;
        flex-shrink: 0;
      }
      .st-draft-label-inp {
        flex: 1;
        min-width: 150px;
        padding: 5px 9px;
        border-radius: 7px;
        border: 1px solid var(--border-color, #e2e8f0);
        background: var(--bg-surface, #ffffff);
        color: var(--text-primary, #0f172a);
        font-size: 0.82rem;
      }

      /* QR Modal Styling */
      .st-qr-stage {
        display: flex;
        flex-direction: column;
        align-items: center;
        gap: 12px;
        text-align: center;
      }
      .st-qr-card-frame {
        padding: 16px 18px 14px;
        background: #ffffff;
        border-radius: 16px;
        border: 1.5px solid #cbd5e1;
        box-shadow: 0 8px 24px rgba(15, 23, 42, 0.08);
        display: inline-flex;
        flex-direction: column;
        align-items: center;
        gap: 10px;
        max-width: 100%;
      }
      .st-qr-caption-title {
        font-size: 0.9rem;
        font-weight: 700;
        color: #0f2544;
        max-width: 240px;
        line-height: 1.35;
      }
      .st-qr-caption-sub {
        font-size: 0.75rem;
        color: #475569;
        max-width: 240px;
        word-break: break-word;
      }
      .st-qr-mode-pills {
        display: inline-flex;
        gap: 4px;
        padding: 3px;
        border-radius: 99px;
        background: var(--bg-subtle, #f1f5f9);
        border: 1px solid var(--border-color, #e2e8f0);
      }
      .st-qr-mode-btn {
        border: none;
        background: transparent;
        color: var(--text-secondary, #475569);
        font-size: 0.76rem;
        font-weight: 600;
        padding: 5px 12px;
        border-radius: 99px;
        cursor: pointer;
        display: inline-flex;
        align-items: center;
        gap: 5px;
      }
      .st-qr-mode-btn.active {
        background: var(--navy-800, #0f2544);
        color: #ffffff;
      }
      .st-qr-url-box {
        width: 100%;
        padding: 8px 10px;
        border-radius: var(--radius-sm, 9px);
        background: var(--bg-subtle, #f8fafc);
        border: 1px solid var(--border-color, #e2e8f0);
        font-size: 0.76rem;
        font-family: monospace;
        word-break: break-all;
        text-align: left;
        color: var(--text-secondary, #475569);
      }

      @media (max-width: 640px) {
        .st-pack-grid { grid-template-columns: 1fr; }
      }
    `;
    document.head.appendChild(style);
  },

  /* ==================== 1. Render หลัก ==================== */

  render(container) {
    const el = container || document.getElementById('mainContent');
    if (!el) return;

    this._injectStylesOnce();
    NEXUS.STATE = NEXUS.STATE || {};

    const activeUser = NEXUS.AUTH && typeof NEXUS.AUTH.getActiveUser === 'function'
      ? NEXUS.AUTH.getActiveUser()
      : null;
    const uid = activeUser ? activeUser.userId : '';

    if (this._loadedForUserId !== uid) {
      this._loaded = false;
      this._items = [];
      this._errorMsg = '';
    }

    // หากมีข้อมูลใน STATE (จาก Local Cache หรือ Preload) ให้แสดงทันที
    if (!this._loaded && Array.isArray(NEXUS.STATE.statsItems) && NEXUS.STATE.statsItems.length > 0) {
      this._items = [...NEXUS.STATE.statsItems];
      this._sortItems();
      this._loaded = true;
      this._loadedForUserId = uid;
    }

    if (!this._loaded && !this._loading) {
      el.innerHTML = `
        <div class="empty-state">
          <div class="spinner" style="margin:0 auto 12px;"></div>
          <p>กำลังโหลดคลังสถิติและข้อมูลจาก Google Sheets...</p>
        </div>
      `;
      this.loadStats(true);
      return;
    }

    const esc = NEXUS.UI.escapeHtml;
    const isImp = Boolean(NEXUS.AUTH && typeof NEXUS.AUTH.isImpersonating === 'function' && NEXUS.AUTH.isImpersonating());
    const existingYears = this._getExistingYears();
    const existingCats = this._getExistingCategories();
    const pinnedCount = this._items.filter(i => i.pinned).length;

    // ป้องกันค้างตัวกรองหากปี/หมวดนั้นถูกลบออกหมดแล้ว
    if (this._filterYear !== 'all' && !existingYears.includes(this._filterYear)) {
      this._filterYear = 'all';
    }
    if (this._filterCategory !== 'all' && !existingCats.includes(this._filterCategory)) {
      this._filterCategory = 'all';
    }

    el.innerHTML = `
      <div class="section-header">
        <div class="section-title">
          <i data-lucide="bar-chart-3"></i>
          <span>คลังสถิติและข้อมูล (Stats Hub)</span>
          <span class="badge badge-navy" id="stCountBadge">${this._items.length} ชุด</span>
          ${pinnedCount > 0 ? `<span class="badge badge-gold">ปักหมุด ${pinnedCount}</span>` : ''}
        </div>

        <div class="section-actions">
          <button type="button" id="btnStSync" class="btn btn-outline btn-sm" title="ดึงข้อมูลล่าสุดจากชีต Stats_Hub">
            <i data-lucide="refresh-cw"></i> ซิงก์ข้อมูล
          </button>
          <button type="button" id="btnStAdd" class="btn btn-primary btn-sm" ${isImp ? 'disabled' : ''}>
            <i data-lucide="plus"></i> เพิ่มชุดสถิติ
          </button>
        </div>
      </div>

      ${this._errorMsg ? `
        <div class="card" style="margin-bottom:14px;border-left:4px solid var(--danger);background:var(--maroon-50);">
          <div style="display:flex;align-items:center;justify-content:space-between;gap:10px;flex-wrap:wrap;">
            <p class="text-sm" style="color:var(--danger);font-weight:500;">
              ⚠️ โหลดข้อมูลคลังสถิติไม่สำเร็จ: ${esc(this._errorMsg)}
            </p>
            <button type="button" id="btnStRetry" class="btn btn-outline btn-sm">ลองใหม่</button>
          </div>
        </div>
      ` : ''}

      <div class="card" style="padding:14px 16px;margin-bottom:16px;">
        <div class="vault-toolbar" style="margin-bottom:0;">
          <div class="input-with-icon" style="flex:1;min-width:220px;">
            <i data-lucide="search"></i>
            <input
              type="search"
              id="stSearchInput"
              class="form-control"
              value="${esc(this._searchQuery)}"
              placeholder="ค้นหาชื่อสถิติ, ชื่อไฟล์ Excel, ลิงก์ Dashboard / Site, หมวดหมู่ หรือแท็ก..."
            />
          </div>

          <div class="tabs-bar">
            <button type="button" class="tab-btn ${this._filterKind === 'all' ? 'active' : ''}" data-st-kind="all">ทั้งหมด</button>
            <button type="button" class="tab-btn ${this._filterKind === 'pinned' ? 'active' : ''}" data-st-kind="pinned">ปักหมุด</button>
            <button type="button" class="tab-btn ${this._filterKind === 'excel' ? 'active' : ''}" data-st-kind="excel">Excel/Sheet</button>
            <button type="button" class="tab-btn ${this._filterKind === 'dashboard' ? 'active' : ''}" data-st-kind="dashboard">Dashboard</button>
            <button type="button" class="tab-btn ${this._filterKind === 'site' ? 'active' : ''}" data-st-kind="site">Site</button>
          </div>
        </div>

        <!-- แสดงเฉพาะปีที่มีข้อมูลอยู่จริง -->
        ${existingYears.length > 0 ? `
          <div class="st-filter-row" id="stYearPills">
            <span class="st-filter-label">ปี พ.ศ.:</span>
            <button type="button" class="filter-pill ${this._filterYear === 'all' ? 'active' : ''}" data-st-year="all">ทุกปี</button>
            ${existingYears.map(yr => `
              <button type="button" class="filter-pill ${this._filterYear === yr ? 'active' : ''}" data-st-year="${esc(yr)}">
                ${esc(yr)}
              </button>
            `).join('')}
          </div>
        ` : ''}

        <!-- แสดงเฉพาะหมวดหมู่ที่มีข้อมูลอยู่จริง (ไม่มีหมวดเปล่า) -->
        ${existingCats.length > 0 ? `
          <div class="st-filter-row" id="stCatPills">
            <span class="st-filter-label">หมวดหมู่:</span>
            <button type="button" class="filter-pill ${this._filterCategory === 'all' ? 'active' : ''}" data-st-cat="all">
              ทั้งหมด (${this._items.length})
            </button>
            ${existingCats.map(cat => {
              const cnt = this._items.filter(i => i.category === cat).length;
              return `
                <button type="button" class="filter-pill ${this._filterCategory === cat ? 'active' : ''}" data-st-cat="${esc(cat)}">
                  ${esc(cat)} (${cnt})
                </button>
              `;
            }).join('')}
          </div>
        ` : ''}
      </div>

      <div id="stContentWrap">${this._renderCollectionHtml()}</div>
    `;

    this._bindEvents(el);
    this._bindCollectionEvents(el);
    if (window.lucide) window.lucide.createIcons({ nodes: [el] });
  },

  /* ==================== 2. Cloud Sync (Google Sheets: Stats_Hub) ==================== */

  async loadStats(silent = false) {
    if (this._loading) return;
    this._loading = true;
    this._errorMsg = '';

    const activeUser = NEXUS.AUTH && typeof NEXUS.AUTH.getActiveUser === 'function'
      ? NEXUS.AUTH.getActiveUser()
      : null;
    const uid = activeUser ? activeUser.userId : '';

    try {
      if (!silent) NEXUS.UI.showLoading('กำลังซิงก์คลังสถิติและข้อมูล...');
      const res = await NEXUS.API.call('stats_list');
      this._items = Array.isArray(res.items) ? res.items : [];
      this._sortItems();
      NEXUS.STATE.statsItems = this._items;
      if (NEXUS.APP && NEXUS.APP.saveLocalCache) NEXUS.APP.saveLocalCache();
      this._loaded = true;
      this._loadedForUserId = uid;
      if (!silent) NEXUS.UI.toast(`ซิงก์คลังสถิติแล้ว (${this._items.length} ชุด)`, 'success');
    } catch (err) {
      this._loaded = true;
      this._loadedForUserId = uid;
      this._errorMsg = err.message || 'ไม่สามารถเชื่อมต่อ 15_Service_Stats.gs ได้';
      if (!silent) NEXUS.UI.toast(this._errorMsg, 'error');
    } finally {
      this._loading = false;
      if (!silent) NEXUS.UI.hideLoading();
      if (NEXUS.STATE.activeTab === 'stats') this.render();
    }
  },

  /* ==================== 3. Resource Pack Cards Rendering ==================== */

  _renderCollectionHtml() {
    const esc = NEXUS.UI.escapeHtml;
    const filtered = this._getFilteredItems();
    const isImp = Boolean(NEXUS.AUTH && typeof NEXUS.AUTH.isImpersonating === 'function' && NEXUS.AUTH.isImpersonating());

    const badge = document.getElementById('stCountBadge');
    if (badge) badge.textContent = `${filtered.length} ชุด`;

    if (filtered.length === 0) {
      const hasFilter = Boolean(
        this._searchQuery ||
        this._filterKind !== 'all' ||
        this._filterYear !== 'all' ||
        this._filterCategory !== 'all'
      );
      return `
        <div class="empty-state">
          <i data-lucide="bar-chart-3"></i>
          <h3 style="margin-bottom:6px;">
            ${this._items.length === 0 ? 'คลังสถิติและข้อมูลยังว่างอยู่' : 'ไม่พบชุดสถิติที่ตรงกับเงื่อนไข'}
          </h3>
          <p class="text-sm text-muted" style="margin-bottom:16px;">
            ${this._items.length === 0
              ? 'รวมไฟล์ Excel, ลิงก์ Google Sheets, Dashboard และ Site ไว้ในการ์ดเดียว พร้อม QR Code ดาวน์โหลดไปใช้งานต่อได้ทันที'
              : 'ลองล้างตัวกรองหรือเปลี่ยนคำค้นหาใหม่อีกครั้ง'}
          </p>
          <div style="display:flex;justify-content:center;gap:8px;flex-wrap:wrap;">
            ${hasFilter ? `
              <button type="button" id="btnStResetFilter" class="btn btn-outline btn-sm">
                <i data-lucide="rotate-ccw"></i> ล้างตัวกรอง
              </button>
            ` : ''}
            ${!isImp ? `
              <button type="button" id="btnStEmptyAdd" class="btn btn-primary btn-sm">
                <i data-lucide="plus"></i> เพิ่มชุดสถิติแรก
              </button>
            ` : ''}
          </div>
        </div>
      `;
    }

    return `
      <div class="st-pack-grid">
        ${filtered.map(item => this._renderPackCardHtml(item, esc, isImp)).join('')}
      </div>
    `;
  },

  _renderPackCardHtml(item, esc, isImp) {
    const resources = Array.isArray(item.resources) ? item.resources : [];
    const tags = Array.isArray(item.tags) ? item.tags : [];

    return `
      <article class="st-pack-card ${item.pinned ? 'is-pinned' : ''}">
        <div class="st-pack-head">
          <div style="flex:1;min-width:0;">
            <div class="st-pack-title">${item.pinned ? '📌 ' : ''}${esc(item.title || 'ชุดข้อมูลสถิติ')}</div>
            <div class="st-pack-meta">
              ${item.periodYear ? `<span class="badge badge-navy">${esc(item.periodYear)}</span>` : ''}
              ${item.periodLabel ? `<span class="badge badge-gold">${esc(item.periodLabel)}</span>` : ''}
              ${item.category ? `<span class="badge badge-muted">${esc(item.category)}</span>` : ''}
              <span class="text-xs text-muted">อัปเดต ${esc(NEXUS.UI.formatDateTH(item.updatedAt))}</span>
            </div>
          </div>

          ${!isImp ? `
            <button
              type="button"
              class="btn-icon-sm"
              data-st-pin="${esc(item.id)}"
              title="${item.pinned ? 'เลิกปักหมุด' : 'ปักหมุดไว้ด้านบน'}"
              style="${item.pinned ? 'color:var(--gold-600);border-color:var(--gold-500);background:var(--gold-50);' : ''}"
            >
              <i data-lucide="pin"></i>
            </button>
          ` : ''}
        </div>

        ${item.summary ? `<p class="st-pack-summary">${esc(item.summary)}</p>` : ''}

        <!-- รายการไฟล์และลิงก์ทั้งหมดในชุดนี้ -->
        <div class="st-res-list">
          ${resources.map((res, rIdx) => {
            const km = this.KIND_META[res.kind] || this.KIND_META.link;
            const openUrl = res.url || '';
            const dlUrl = res.downloadUrl || '';
            const copyUrl = dlUrl || openUrl;
            const hasQr = Boolean(openUrl || dlUrl);

            return `
              <div class="st-res-row">
                <span class="st-res-ico" style="background:${km.bg};color:${km.color};" title="${esc(km.label)}">
                  <i data-lucide="${km.icon}"></i>
                </span>

                <div class="st-res-info">
                  <div class="st-res-label" title="${esc(res.label || res.fileName)}">${esc(res.label || res.fileName || 'รายการข้อมูล')}</div>
                  <div class="st-res-kind">${esc(km.label)}</div>
                </div>

                <div class="st-res-actions">
                  ${openUrl ? `
                    <a href="${(NEXUS.UI && NEXUS.UI.safeUrl ? NEXUS.UI.safeUrl(openUrl) : '#')}" target="_blank" rel="noopener noreferrer" class="btn-icon-sm" title="เปิดดูออนไลน์">
                      <i data-lucide="external-link"></i>
                    </a>
                  ` : ''}
                  ${dlUrl ? `
                    <a href="${(NEXUS.UI && NEXUS.UI.safeUrl ? NEXUS.UI.safeUrl(dlUrl) : '#')}" target="_blank" rel="noopener noreferrer" class="btn-icon-sm" style="color:#15803d;" title="ดาวน์โหลดไฟล์ตรง">
                      <i data-lucide="download"></i>
                    </a>
                  ` : ''}
                  ${hasQr ? `
                    <button type="button" class="btn-icon-sm" data-st-res-qr="${esc(item.id)}:${rIdx}" title="แสดงและโหลดภาพ QR Code">
                      <i data-lucide="qr-code"></i>
                    </button>
                  ` : ''}
                  ${copyUrl ? `
                    <button type="button" class="btn-icon-sm" data-st-copy-url="${esc(copyUrl)}" title="คัดลอกลิงก์">
                      <i data-lucide="copy"></i>
                    </button>
                  ` : ''}
                </div>
              </div>
            `;
          }).join('')}
        </div>

        ${tags.length > 0 ? `
          <div class="tag-list">
            ${tags.slice(0, 5).map(t => `<span class="tag-chip">#${esc(t)}</span>`).join('')}
          </div>
        ` : ''}

        <div class="st-pack-foot">
          <div class="st-pack-foot-left">
            <button type="button" class="btn btn-gold btn-sm" data-st-pack-qr="${esc(item.id)}" style="font-size:0.75rem;padding:5px 10px;" title="แสดง QR Code รวมทั้งชุดนี้ (พร้อมโหลดภาพ .PNG)">
              <i data-lucide="qr-code"></i> QR ชุดนี้
            </button>
            <button type="button" class="btn btn-outline btn-sm" data-st-copy-line="${esc(item.id)}" style="font-size:0.75rem;padding:5px 10px;" title="คัดลอกลิงก์ครบชุดส่ง LINE">
              <i data-lucide="send"></i> ส่ง LINE
            </button>
          </div>

          ${!isImp ? `
            <div class="st-pack-foot-right">
              <button type="button" class="btn-icon-sm" data-st-edit="${esc(item.id)}" title="แก้ไขชุดสถิติ">
                <i data-lucide="pencil"></i>
              </button>
              <button type="button" class="btn-icon-sm" data-st-del="${esc(item.id)}" title="ลบชุดสถิติ" style="color:var(--danger);">
                <i data-lucide="trash-2"></i>
              </button>
            </div>
          ` : ''}
        </div>
      </article>
    `;
  },

  _refreshCollectionOnly() {
    const wrap = document.getElementById('stContentWrap');
    if (!wrap) return;
    wrap.innerHTML = this._renderCollectionHtml();
    this._bindCollectionEvents(wrap);
    if (window.lucide) window.lucide.createIcons({ nodes: [wrap] });
  },

  /* ==================== 4. หน้าต่างแสดง QR Code + โหลดภาพ .PNG ความละเอียดสูง ==================== */

  openQrModal({ title, subtitle, openUrl, downloadUrl, defaultMode }) {
    this._injectStylesOnce();
    const esc = NEXUS.UI.escapeHtml;

    const hasOpen = Boolean(openUrl && /^https?:\/\//i.test(openUrl));
    const hasDl = Boolean(downloadUrl && /^https?:\/\//i.test(downloadUrl) && downloadUrl !== openUrl);
    let activeMode = defaultMode || (hasDl ? 'download' : 'open');
    if (activeMode === 'download' && !hasDl) activeMode = 'open';
    if (activeMode === 'open' && !hasOpen && hasDl) activeMode = 'download';

    const getCurrentUrl = () => (activeMode === 'download' && hasDl ? downloadUrl : (openUrl || downloadUrl || ''));
    const initUrl = getCurrentUrl();

    if (!initUrl) {
      return NEXUS.UI.toast('ไม่พบลิงก์สำหรับสร้าง QR Code', 'warning');
    }

    const bodyHtml = `
      <div class="st-qr-stage">
        ${(hasOpen && hasDl) ? `
          <div class="st-qr-mode-pills" id="stQrModePills">
            <button type="button" class="st-qr-mode-btn ${activeMode === 'download' ? 'active' : ''}" data-st-qrmode="download">
              <i data-lucide="download" style="width:13px;height:13px;"></i> สแกนแล้วโหลดไฟล์ทันที
            </button>
            <button type="button" class="st-qr-mode-btn ${activeMode === 'open' ? 'active' : ''}" data-st-qrmode="open">
              <i data-lucide="external-link" style="width:13px;height:13px;"></i> เปิดดูออนไลน์
            </button>
          </div>
        ` : ''}

        <div class="st-qr-card-frame">
          <div id="stQrCanvasBox" style="width:220px;height:220px;display:flex;align-items:center;justify-content:center;"></div>
          <div id="stQrCaptionWrap" style="text-align:center;">
            <div class="st-qr-caption-title">${esc(title || 'NEXUS Stats Hub')}</div>
            ${subtitle ? `<div class="st-qr-caption-sub">${esc(subtitle)}</div>` : ''}
          </div>
        </div>

        <label class="check-chip" style="padding:5px 11px;">
          <input type="checkbox" id="stQrIncludeCaption" checked />
          <span>ใส่ชื่อหัวข้อใต้ภาพเวลาดาวน์โหลด QR (.PNG)</span>
        </label>

        <div class="st-qr-url-box" id="stQrUrlDisplay">${esc(initUrl)}</div>
      </div>
    `;

    const footerHtml = `
      <button type="button" class="btn btn-outline" onclick="NEXUS.UI.closeModal()">ปิด</button>
      <a href="${(NEXUS.UI && NEXUS.UI.safeUrl ? NEXUS.UI.safeUrl(initUrl) : '#')}" id="btnStQrOpenUrl" target="_blank" rel="noopener noreferrer" class="btn btn-outline">
        <i data-lucide="external-link"></i> เปิดลิงก์
      </a>
      <button type="button" id="btnStQrCopyUrl" class="btn btn-outline">
        <i data-lucide="copy"></i> คัดลอกลิงก์
      </button>
      <button type="button" id="btnStQrDownloadPng" class="btn btn-primary">
        <i data-lucide="download"></i> โหลดภาพ QR (.PNG)
      </button>
    `;

    NEXUS.UI.openModal('QR Code สำหรับนำไปใช้งานต่อ', bodyHtml, footerHtml);

    const drawQr = () => {
      const url = getCurrentUrl();
      const box = document.getElementById('stQrCanvasBox');
      const urlDisp = document.getElementById('stQrUrlDisplay');
      const openLink = document.getElementById('btnStQrOpenUrl');
      if (urlDisp) urlDisp.textContent = url;
      if (openLink) openLink.setAttribute('href', url);

      if (!box) return;
      box.innerHTML = '';
      if (typeof window.QRCode === 'function') {
        new window.QRCode(box, {
          text: url,
          width: 220,
          height: 220,
          colorDark: '#0f172a',
          colorLight: '#ffffff',
          correctLevel: window.QRCode.CorrectLevel ? window.QRCode.CorrectLevel.M : 0
        });
      } else {
        box.innerHTML = `<span class="text-xs text-muted">ไม่พบไลบรารี QRCode</span>`;
      }
    };

    const chkCaption = document.getElementById('stQrIncludeCaption');
    const capWrap = document.getElementById('stQrCaptionWrap');
    if (chkCaption && capWrap) {
      chkCaption.addEventListener('change', () => {
        capWrap.classList.toggle('hidden', !chkCaption.checked);
      });
    }

    document.querySelectorAll('#stQrModePills [data-st-qrmode]').forEach(btn => {
      btn.addEventListener('click', () => {
        activeMode = btn.getAttribute('data-st-qrmode') || 'open';
        document.querySelectorAll('#stQrModePills [data-st-qrmode]').forEach(b => {
          b.classList.toggle('active', b.getAttribute('data-st-qrmode') === activeMode);
        });
        drawQr();
      });
    });

    const btnCopy = document.getElementById('btnStQrCopyUrl');
    if (btnCopy) {
      btnCopy.addEventListener('click', () => {
        NEXUS.UI.copyText(getCurrentUrl(), 'คัดลอกลิงก์จาก QR Code แล้ว');
      });
    }

    const btnDlPng = document.getElementById('btnStQrDownloadPng');
    if (btnDlPng) {
      btnDlPng.addEventListener('click', () => {
        const includeCaption = Boolean(chkCaption && chkCaption.checked);
        const modeTag = activeMode === 'download' ? 'download' : 'open';
        this._downloadQrAsPng({
          title: title || 'NEXUS_Stats',
          subtitle: subtitle || '',
          includeCaption,
          modeTag
        });
      });
    }

    drawQr();
  },

  _downloadQrAsPng({ title, subtitle, includeCaption, modeTag }) {
    const box = document.getElementById('stQrCanvasBox');
    if (!box) return NEXUS.UI.toast('ไม่พบภาพ QR Code', 'error');

    const srcCanvas = box.querySelector('canvas');
    const srcImg = box.querySelector('img');
    const hasValidCanvas = Boolean(srcCanvas && srcCanvas.width > 0 && srcCanvas.height > 0);
    const hasValidImg = Boolean(srcImg && srcImg.complete && srcImg.naturalWidth > 0);
    const source = hasValidCanvas ? srcCanvas : (hasValidImg ? srcImg : null);
    if (!source) return NEXUS.UI.toast('กำลังสร้างภาพ QR Code กรุณารอสักครู่แล้วกดโหลดอีกครั้ง', 'warning');

    try {
      const qrSize = 560;
      const padX = 64;
      const padTop = 64;
      const captionLines = [];

      const outCanvas = document.createElement('canvas');
      const ctx = outCanvas.getContext('2d');
      if (!ctx) throw new Error('เบราว์เซอร์ไม่รองรับการสร้างภาพ Canvas');
      const totalWidth = qrSize + padX * 2;

      // วัดข้อความเพื่อตัดบรรทัดพอดีกรอบ
      if (includeCaption) {
        ctx.font = '700 28px "Prompt", "Sarabun", sans-serif';
        this._wrapCanvasText(ctx, title, qrSize).slice(0, 2).forEach(l => captionLines.push({ text: l, isTitle: true }));
        if (subtitle) {
          ctx.font = '500 22px "Sarabun", sans-serif';
          this._wrapCanvasText(ctx, subtitle, qrSize).slice(0, 2).forEach(l => captionLines.push({ text: l, isTitle: false }));
        }
      }

      const captionHeight = captionLines.length > 0 ? (26 + captionLines.length * 36 + 24) : 54;
      const totalHeight = padTop + qrSize + captionHeight;

      outCanvas.width = totalWidth;
      outCanvas.height = totalHeight;

      // พื้นหลังสีขาว + แถบสีกรมท่า/ทองด้านบนเล็กๆ ให้ดูเป็นทางการ
      ctx.fillStyle = '#ffffff';
      ctx.fillRect(0, 0, totalWidth, totalHeight);

      ctx.fillStyle = '#0f2544';
      ctx.fillRect(0, 0, totalWidth, 12);
      ctx.fillStyle = '#d97706';
      ctx.fillRect(0, 12, totalWidth, 4);

      // วาดภาพ QR คมชัด (ปิด smoothing ไม่ให้เบลอ)
      ctx.imageSmoothingEnabled = false;
      ctx.drawImage(source, padX, padTop, qrSize, qrSize);
      ctx.imageSmoothingEnabled = true;

      // วาดข้อความชื่อเรื่องใต้ QR
      if (captionLines.length > 0) {
        ctx.textAlign = 'center';
        ctx.textBaseline = 'top';
        let y = padTop + qrSize + 24;
        captionLines.forEach(line => {
          ctx.font = line.isTitle ? '700 28px "Prompt", "Sarabun", sans-serif' : '500 22px "Sarabun", sans-serif';
          ctx.fillStyle = line.isTitle ? '#0f2544' : '#475569';
          ctx.fillText(line.text, totalWidth / 2, y);
          y += 36;
        });
      }

      const safeName = String(subtitle || title || 'stats_qr')
        .replace(/[^\wก-๙-]+/g, '_')
        .replace(/^_+|_+$/g, '')
        .slice(0, 48);

      const a = document.createElement('a');
      a.href = outCanvas.toDataURL('image/png');
      a.download = `QR_${safeName}_${modeTag}.png`;
      document.body.appendChild(a);
      a.click();
      document.body.removeChild(a);
      NEXUS.UI.toast('ดาวน์โหลดภาพ QR Code (.PNG) เรียบร้อยแล้ว', 'success');
    } catch (err) {
      NEXUS.UI.toast('ไม่สามารถสร้างไฟล์ภาพ PNG ได้: ' + (err.message || err), 'error');
    }
  },

  _wrapCanvasText(ctx, text, maxWidth) {
    const raw = String(text || '').trim();
    if (!raw) return [];
    const lines = [];
    let current = '';

    for (const ch of raw) {
      const test = current + ch;
      if (ctx.measureText(test).width > maxWidth && current) {
        lines.push(current.trim());
        current = ch;
      } else {
        current = test;
      }
    }
    if (current.trim()) lines.push(current.trim());
    return lines;
  },

  /* ==================== 5. ฟอร์มเพิ่ม / แก้ไขชุดสถิติ (หมวดหมู่ Dynamic + หลายไฟล์/ลิงก์ง่าย) ==================== */

  openFormModal(editItem = null) {
    if (NEXUS.AUTH && typeof NEXUS.AUTH.isImpersonating === 'function' && NEXUS.AUTH.isImpersonating()) {
      return NEXUS.UI.toast('กรุณาออกจากโหมดจำลองมุมมองก่อนเพิ่มหรือแก้ไขชุดสถิติ', 'error');
    }

    this._injectStylesOnce();
    const isEdit = Boolean(editItem && editItem.id);
    const esc = NEXUS.UI.escapeHtml;
    const existingCats = this._getExistingCategories();
    const curBeYear = String(new Date().getFullYear() + 543);
    const maxUploadMb = (NEXUS.CONFIG && NEXUS.CONFIG.MAX_UPLOAD_MB) || 15;
    const initTitle = isEdit ? (editItem.title || '') : '';
    const initYear = isEdit ? (editItem.periodYear || '') : curBeYear;
    const initPeriod = isEdit ? (editItem.periodLabel || '') : '';
    const initCat = isEdit ? (editItem.category || '') : (existingCats[0] || '');
    const initSummary = isEdit ? (editItem.summary || '') : '';
    const initTags = isEdit && Array.isArray(editItem.tags) ? editItem.tags.join(', ') : '';
    const initPinned = isEdit ? Boolean(editItem.pinned) : false;

    const isUsingNewCat = existingCats.length === 0 || (Boolean(initCat) && !existingCats.includes(initCat));

    // เตรียมรายการไฟล์/ลิงก์เริ่มต้นสำหรับฟอร์ม
    let draftResources = isEdit && Array.isArray(editItem.resources)
      ? editItem.resources.map(r => Object.assign({}, r))
      : [];

    const yearQuickChips = [
      String(Number(curBeYear) + 1),
      curBeYear,
      String(Number(curBeYear) - 1),
      String(Number(curBeYear) - 2)
    ];

    const bodyHtml = `
      <form id="stPackForm" class="auth-form">
        <div class="form-group">
          <label for="stTitle">ชื่อชุดสถิติ / ชุดข้อมูล <span style="color:var(--danger);">*</span></label>
          <input
            type="text"
            id="stTitle"
            value="${esc(initTitle)}"
            placeholder="เช่น สถิติอุบัติเหตุทางถนนประจำปี / รายงานผลโครงการ ชมส."
            required
          />
        </div>

        <div class="form-row">
          <div class="form-group">
            <label for="stPeriodYear">ปี พ.ศ. (เลือกหรือพิมพ์เอง)</label>
            <input type="text" id="stPeriodYear" value="${esc(initYear)}" placeholder="เช่น ${curBeYear}" />
            <div style="display:flex;gap:5px;flex-wrap:wrap;margin-top:5px;">
              ${yearQuickChips.map(y => `
                <button type="button" class="spotlight-chip" data-st-quick-year="${y}">${y}</button>
              `).join('')}
            </div>
          </div>

          <div class="form-group">
            <label for="stPeriodLabel">ห้วงเวลา / รอบ (เว้นว่างได้)</label>
            <input type="text" id="stPeriodLabel" value="${esc(initPeriod)}" placeholder="เช่น ทั้งปี, Q1, 7 วันอันตราย, รายเดือน" />
            <div style="display:flex;gap:5px;flex-wrap:wrap;margin-top:5px;">
              ${['ทั้งปี', 'Q1', 'Q2', 'Q3', 'Q4', 'รายเดือน'].map(p => `
                <button type="button" class="spotlight-chip" data-st-quick-period="${p}">${p}</button>
              `).join('')}
            </div>
          </div>
        </div>

        <!-- หมวดหมู่แบบ Dynamic: แสดงเฉพาะที่มีอยู่จริง + กด + หมวดหมู่ใหม่พิมพ์เพิ่มได้ทันที -->
        <div class="form-group">
          <label>หมวดหมู่ <span class="text-xs text-muted">(เลือกจากที่มีอยู่ หรือกด "+ หมวดหมู่ใหม่" เพื่อพิมพ์เพิ่ม)</span></label>
          <div class="st-cat-chips" id="stCatChipGroup">
            ${existingCats.map(cat => `
              <button type="button" class="st-cat-chip ${!isUsingNewCat && initCat === cat ? 'active' : ''}" data-st-cat-chip="${esc(cat)}">
                ${esc(cat)}
              </button>
            `).join('')}
            <button type="button" id="btnStCatNew" class="st-cat-chip is-add-btn ${isUsingNewCat ? 'active' : ''}">
              <i data-lucide="plus" style="width:13px;height:13px;"></i> หมวดหมู่ใหม่
            </button>
          </div>

          <div id="stCatNewWrap" class="${isUsingNewCat ? '' : 'hidden'}" style="margin-top:8px;">
            <input
              type="text"
              id="stCatNewInput"
              value="${isUsingNewCat ? esc(initCat) : ''}"
              placeholder="พิมพ์ชื่อหมวดหมู่ใหม่ เช่น จราจร, แผนงาน, กำลังพล, งบประมาณ..."
            />
          </div>
          <input type="hidden" id="stCatValue" value="${esc(initCat)}" />
        </div>

        <!-- กล่องเพิ่มไฟล์ (หลายไฟล์พร้อมกัน) และวางลิงก์ (ตรวจจับประเภทอัตโนมัติ) -->
        <div class="st-draft-box">
          <div style="display:flex;align-items:center;justify-content:space-between;gap:8px;flex-wrap:wrap;">
            <strong class="text-sm">ไฟล์ Excel / ลิงก์ Dashboard / Site ในชุดนี้ (<span id="stDraftCount">${draftResources.length}</span>)</strong>
            <span class="text-xs text-muted">เพิ่มได้หลายไฟล์และหลายลิงก์ในชุดเดียว</span>
          </div>

          <!-- ลากวางหรือเลือกอัปโหลดหลายไฟล์พร้อมกัน -->
          <div class="dropzone" id="stMultiDropzone" style="padding:13px;">
            <i data-lucide="file-spreadsheet" style="width:24px;height:24px;"></i>
            <div style="font-weight:600;font-size:0.86rem;">คลิกเลือกไฟล์อัปโหลด (เลือกได้ทีละหลายไฟล์) หรือลากมาวางที่นี่</div>
            <div class="text-xs text-muted" style="margin-top:2px;">รองรับ .xlsx, .xls, .csv, .pdf, .zip, รูปภาพ (ไฟล์ละไม่เกิน ${maxUploadMb} MB)</div>
            <input type="file" id="stMultiFileInput" class="hidden" multiple />
          </div>

          <!-- ช่องวางลิงก์ด่วน -->
          <div class="input-group-inline">
            <input
              type="url"
              id="stQuickLinkUrl"
              class="form-control"
              placeholder="วางลิงก์ Dashboard / Google Site / Google Sheets (https://...) แล้วกดเพิ่ม"
            />
            <button type="button" id="btnStAddQuickLink" class="btn btn-outline btn-sm" style="white-space:nowrap;">
              <i data-lucide="link-2"></i> เพิ่มลิงก์
            </button>
          </div>

          <!-- รายการไฟล์และลิงก์ที่เพิ่มเข้าชุดแล้ว -->
          <div id="stDraftListHost" class="st-draft-list"></div>
        </div>

        <div class="form-group">
          <label for="stSummary">บันทึกช่วยจำ / คำอธิบายสั้น (เว้นว่างได้)</label>
          <textarea id="stSummary" rows="2" placeholder="เช่น แหล่งที่มาข้อมูล หรือหมายเหตุการใช้งาน...">${esc(initSummary)}</textarea>
        </div>

        <div class="form-row">
          <div class="form-group">
            <label for="stTags">แท็กค้นหา (คั่นด้วยเครื่องหมาย ,)</label>
            <input type="text" id="stTags" value="${esc(initTags)}" placeholder="เช่น อุบัติเหตุ, 2569, รายงานประจำปี" />
          </div>

          <div class="form-group" style="display:flex;align-items:flex-end;">
            <label class="check-chip" style="width:100%;justify-content:center;">
              <input type="checkbox" id="stPinned" ${initPinned ? 'checked' : ''} />
              <span>ปักหมุดชุดสถิตินี้ไว้ด้านบนสุด</span>
            </label>
          </div>
        </div>
      </form>
    `;

    const footerHtml = `
      <button type="button" class="btn btn-outline" onclick="NEXUS.UI.closeModal()">ยกเลิก</button>
      <button type="button" id="btnStSaveForm" class="btn btn-primary">
        <i data-lucide="save"></i> ${isEdit ? 'บันทึกการแก้ไข' : 'บันทึกชุดสถิติ'}
      </button>
    `;

    NEXUS.UI.openModal(
      isEdit ? 'แก้ไขชุดสถิติและข้อมูล' : 'เพิ่มชุดสถิติและข้อมูลใหม่',
      bodyHtml,
      footerHtml,
      { large: true }
    );

    this._bindFormModalEvents({ isEdit, editItem, draftResources });
  },

  _bindFormModalEvents({ isEdit, editItem, draftResources }) {
    const esc = NEXUS.UI.escapeHtml;
    const formEl = document.getElementById('stPackForm');
    const titleInp = document.getElementById('stTitle');
    const yearInp = document.getElementById('stPeriodYear');
    const periodInp = document.getElementById('stPeriodLabel');
    const catValInp = document.getElementById('stCatValue');
    const catNewWrap = document.getElementById('stCatNewWrap');
    const catNewInp = document.getElementById('stCatNewInput');
    const btnCatNew = document.getElementById('btnStCatNew');
    const dz = document.getElementById('stMultiDropzone');
    const fileInp = document.getElementById('stMultiFileInput');
    const linkUrlInp = document.getElementById('stQuickLinkUrl');
    const btnAddLink = document.getElementById('btnStAddQuickLink');
    const draftHost = document.getElementById('stDraftListHost');
    const draftCountEl = document.getElementById('stDraftCount');
    let isSubmitting = false;

    // ป้องกันการกด Enter ในช่องกรอกแล้วทำให้หน้าเว็บรีโหลด
    if (formEl) {
      formEl.addEventListener('submit', (e) => {
        e.preventDefault();
      });
    }

    // ผูกปุ่มเลือกปี พ.ศ. และห้วงเวลาด่วน
    document.querySelectorAll('#globalModalBody [data-st-quick-year]').forEach(btn => {
      btn.addEventListener('click', () => {
        if (yearInp) yearInp.value = btn.getAttribute('data-st-quick-year') || '';
      });
    });

    document.querySelectorAll('#globalModalBody [data-st-quick-period]').forEach(btn => {
      btn.addEventListener('click', () => {
        if (periodInp) periodInp.value = btn.getAttribute('data-st-quick-period') || '';
      });
    });

    // ผูกปุ่มเลือกหมวดหมู่แบบ Dynamic (แตะเลือก 1 คลิก หรือกด "+ หมวดหมู่ใหม่" พิมพ์เพิ่ม)
    const catChips = document.querySelectorAll('#stCatChipGroup [data-st-cat-chip]');
    catChips.forEach(btn => {
      btn.addEventListener('click', () => {
        const selected = btn.getAttribute('data-st-cat-chip') || '';
        if (catValInp) catValInp.value = selected;
        catChips.forEach(b => b.classList.toggle('active', b === btn));
        if (btnCatNew) btnCatNew.classList.remove('active');
        if (catNewWrap) catNewWrap.classList.add('hidden');
      });
    });

    if (btnCatNew) {
      btnCatNew.addEventListener('click', () => {
        catChips.forEach(b => b.classList.remove('active'));
        btnCatNew.classList.add('active');
        if (catNewWrap) catNewWrap.classList.remove('hidden');
        if (catValInp && catNewInp) catValInp.value = catNewInp.value.trim();
        if (catNewInp) catNewInp.focus();
      });
    }

    if (catNewInp) {
      catNewInp.addEventListener('input', () => {
        if (catValInp) catValInp.value = catNewInp.value.trim();
      });
    }

    // วาดรายการ Draft Resources
    const renderDraftList = () => {
      if (draftCountEl) draftCountEl.textContent = String(draftResources.length);
      if (!draftHost) return;

      if (draftResources.length === 0) {
        draftHost.innerHTML = `<div class="text-xs text-muted" style="text-align:center;padding:8px;">ยังไม่มีไฟล์หรือลิงก์ — เลือกไฟล์ด้านบนหรือวางลิงก์แล้วกด "เพิ่มลิงก์"</div>`;
        return;
      }

      const kindKeys = Object.keys(this.KIND_META);

      draftHost.innerHTML = draftResources.map((r, idx) => `
        <div class="st-draft-item" data-st-draft-idx="${idx}">
          <span class="badge badge-navy" style="flex-shrink:0;">${idx + 1}</span>
          <select class="st-draft-kind-sel" data-st-draft-kind="${idx}">
            ${kindKeys.map(k => `<option value="${k}"${r.kind === k ? ' selected' : ''}>${esc(this.KIND_META[k].label)}</option>`).join('')}
          </select>
          <input
            type="text"
            class="st-draft-label-inp"
            data-st-draft-label="${idx}"
            value="${esc(r.label || r.fileName || '')}"
            placeholder="ชื่อแสดงบนการ์ด..."
          />
          <span class="text-xs text-muted" style="white-space:nowrap;">
            ${r.isNewFile ? `อัปโหลดใหม่ (${NEXUS.UI.formatBytes(r.size)})` : (r.driveFileId ? 'ไฟล์ใน Drive' : 'ลิงก์')}
          </span>
          <div style="display:flex;gap:3px;margin-left:auto;">
            <button type="button" class="btn-icon-sm" data-st-draft-up="${idx}" ${idx === 0 ? 'disabled' : ''} title="เลื่อนขึ้น"><i data-lucide="chevron-up"></i></button>
            <button type="button" class="btn-icon-sm" data-st-draft-down="${idx}" ${idx === draftResources.length - 1 ? 'disabled' : ''} title="เลื่อนลง"><i data-lucide="chevron-down"></i></button>
            <button type="button" class="btn-icon-sm" data-st-draft-rm="${idx}" style="color:var(--danger);" title="ลบรายการนี้"><i data-lucide="x"></i></button>
          </div>
        </div>
      `).join('');

      draftHost.querySelectorAll('[data-st-draft-kind]').forEach(sel => {
        sel.addEventListener('change', () => {
          const i = Number(sel.getAttribute('data-st-draft-kind'));
          if (draftResources[i]) draftResources[i].kind = sel.value;
        });
      });

      draftHost.querySelectorAll('[data-st-draft-label]').forEach(inp => {
        inp.addEventListener('input', () => {
          const i = Number(inp.getAttribute('data-st-draft-label'));
          if (draftResources[i]) draftResources[i].label = inp.value;
        });
      });

      draftHost.querySelectorAll('[data-st-draft-up]').forEach(btn => {
        btn.addEventListener('click', () => {
          const i = Number(btn.getAttribute('data-st-draft-up'));
          if (i > 0) {
            [draftResources[i - 1], draftResources[i]] = [draftResources[i], draftResources[i - 1]];
            renderDraftList();
          }
        });
      });

      draftHost.querySelectorAll('[data-st-draft-down]').forEach(btn => {
        btn.addEventListener('click', () => {
          const i = Number(btn.getAttribute('data-st-draft-down'));
          if (i < draftResources.length - 1) {
            [draftResources[i], draftResources[i + 1]] = [draftResources[i + 1], draftResources[i]];
            renderDraftList();
          }
        });
      });

      draftHost.querySelectorAll('[data-st-draft-rm]').forEach(btn => {
        btn.addEventListener('click', () => {
          draftResources.splice(Number(btn.getAttribute('data-st-draft-rm')), 1);
          renderDraftList();
        });
      });

      if (window.lucide) window.lucide.createIcons({ nodes: [draftHost] });
    };

    // เพิ่มไฟล์หลายไฟล์พร้อมกัน
    const addLocalFiles = (fileList) => {
      const files = Array.from(fileList || []);
      if (files.length === 0) return;
      const maxMb = Number((NEXUS.CONFIG && NEXUS.CONFIG.MAX_UPLOAD_MB) || 15);
      let added = 0;

      files.forEach(file => {
        const mb = file.size / (1024 * 1024);
        if (mb > maxMb) {
          NEXUS.UI.toast(`ไฟล์ "${file.name}" ขนาด ${mb.toFixed(1)} MB เกินขีดจำกัด ${maxMb} MB`, 'error');
          return;
        }
        const kind = this._detectKind('', file.name, file.type);
        draftResources.push({
          id: 'tmp_' + Date.now() + '_' + Math.floor(Math.random() * 10000),
          kind,
          label: file.name,
          fileName: file.name,
          mimeType: file.type || 'application/octet-stream',
          size: file.size,
          fileObj: file,
          isNewFile: true
        });
        added++;

        if (titleInp && !titleInp.value.trim()) {
          titleInp.value = file.name.replace(/\.[^/.]+$/, '');
        }
      });

      if (added > 0) {
        renderDraftList();
        NEXUS.UI.toast(`เพิ่มไฟล์เข้าชุดแล้ว ${added} ไฟล์`, 'success');
      }
    };

    if (dz && fileInp) {
      dz.addEventListener('click', () => fileInp.click());
      fileInp.addEventListener('change', (e) => {
        addLocalFiles(e.target.files);
        fileInp.value = '';
      });
      dz.addEventListener('dragover', (e) => { e.preventDefault(); dz.classList.add('dragover'); });
      dz.addEventListener('dragleave', () => dz.classList.remove('dragover'));
      dz.addEventListener('drop', (e) => {
        e.preventDefault();
        dz.classList.remove('dragover');
        addLocalFiles(e.dataTransfer.files);
      });
    }

    // เพิ่มลิงก์ด่วน + ตรวจจับประเภทอัตโนมัติ
    const addQuickLink = () => {
      if (!linkUrlInp) return;
      const rawUrl = String(linkUrlInp.value || '').trim();
      if (!rawUrl) return NEXUS.UI.toast('กรุณาวางลิงก์ URL ก่อนกดเพิ่ม', 'warning');
      if (!/^https?:\/\//i.test(rawUrl)) {
        return NEXUS.UI.toast('ลิงก์ต้องขึ้นต้นด้วย http:// หรือ https://', 'warning');
      }

      const kind = this._detectKind(rawUrl, '', '');
      const label = this._suggestLabelForUrl(rawUrl, kind);
      draftResources.push({
        id: 'tmp_' + Date.now() + '_' + Math.floor(Math.random() * 10000),
        kind,
        label,
        url: rawUrl,
        isNewLink: true
      });
      linkUrlInp.value = '';
      renderDraftList();
      NEXUS.UI.toast(`เพิ่มลิงก์ (${this.KIND_META[kind].label}) เข้าชุดแล้ว`, 'success');
    };

    if (btnAddLink) btnAddLink.addEventListener('click', addQuickLink);
    if (linkUrlInp) {
      linkUrlInp.addEventListener('keydown', (e) => {
        if (e.key === 'Enter') {
          e.preventDefault();
          addQuickLink();
        }
      });
    }

    renderDraftList();

    // บันทึกชุดสถิติ
    const btnSave = document.getElementById('btnStSaveForm');
    if (btnSave) {
      btnSave.addEventListener('click', async () => {
        if (isSubmitting) return;

        // กรณีผู้ใช้พิมพ์ลิงก์ค้างไว้ในช่องแต่ลืมกดปุ่ม "เพิ่มลิงก์" -> ดึงเพิ่มให้เลยอัตโนมัติ
        if (linkUrlInp && /^https?:\/\//i.test(linkUrlInp.value.trim())) {
          addQuickLink();
        }

        const title = (titleInp ? titleInp.value : '').trim();
        if (!title) return NEXUS.UI.toast('กรุณาระบุชื่อชุดสถิติ', 'error');
        if (draftResources.length === 0) {
          return NEXUS.UI.toast('กรุณาเพิ่มไฟล์หรือลิงก์อย่างน้อย 1 รายการ', 'warning');
        }

        // เช็กขนาดไฟล์อัปโหลดรวมในครั้งเดียวไม่ให้เกินเพดาน GAS
        const totalNewBytes = draftResources.reduce((acc, r) => acc + (r.isNewFile ? Number(r.size || 0) : 0), 0);
        if (totalNewBytes > 22 * 1024 * 1024) {
          return NEXUS.UI.toast('ขนาดไฟล์อัปโหลดรวมในรอบเดียวเกิน 22 MB กรุณาบันทึกชุดแรกก่อนแล้วค่อยกดแก้ไขเพิ่มไฟล์ถัดไป', 'error');
        }

        const isNewCatOpen = Boolean(catNewWrap && !catNewWrap.classList.contains('hidden'));
        const rawCat = isNewCatOpen && catNewInp
          ? catNewInp.value.trim()
          : (catValInp ? catValInp.value.trim() : '');
        const category = rawCat || 'ทั่วไป';
        const periodYear = (yearInp ? yearInp.value : '').trim();
        const periodLabel = (periodInp ? periodInp.value : '').trim();
        const summary = ((document.getElementById('stSummary') || {}).value || '').trim();
        const tagsRaw = ((document.getElementById('stTags') || {}).value || '').trim();
        const pinned = Boolean((document.getElementById('stPinned') || {}).checked);

        isSubmitting = true;
        btnSave.disabled = true;

        try {
          const newFilesCount = draftResources.filter(r => r.isNewFile).length;
          NEXUS.UI.showLoading(
            newFilesCount > 0
              ? `กำลังอัปโหลดไฟล์ (${newFilesCount} ไฟล์) และบันทึกชุดสถิติ...`
              : (isEdit ? 'กำลังบันทึกการแก้ไขชุดสถิติ...' : 'กำลังบันทึกชุดสถิติลง Google Sheets...')
          );

          const preparedResources = [];
          for (const r of draftResources) {
            if (r.isNewFile && r.fileObj) {
              const rawB64 = await this._readFileBase64Safe(r.fileObj);
              const cleanB64 = String(rawB64 || '').replace(/^data:[^;]+;base64,/, '');
              preparedResources.push({
                id: '',
                kind: r.kind || 'file',
                label: (r.label || r.fileName || '').trim(),
                file: {
                  name: r.fileObj.name,
                  fileName: r.fileObj.name,
                  mimeType: r.fileObj.type || 'application/octet-stream',
                  base64: cleanB64,
                  base64Data: cleanB64
                }
              });
            } else {
              preparedResources.push({
                id: r.isNewLink ? '' : (r.id || ''),
                kind: r.kind || 'link',
                label: (r.label || r.fileName || '').trim(),
                url: r.url || '',
                driveFileId: r.driveFileId || '',
                fileName: r.fileName || '',
                mimeType: r.mimeType || ''
              });
            }
          }

          const res = await NEXUS.API.call('stats_save', {
            id: isEdit ? editItem.id : '',
            title,
            category,
            periodYear,
            periodLabel,
            summary,
            tags: tagsRaw.split(',').map(t => t.trim()).filter(Boolean),
            pinned,
            resources: preparedResources
          });

          if (res && res.item) {
            const idx = this._items.findIndex(x => x.id === res.item.id);
            if (idx >= 0) this._items[idx] = res.item;
            else this._items.unshift(res.item);
            this._sortItems();
            NEXUS.STATE.statsItems = this._items;
            if (NEXUS.APP && NEXUS.APP.saveLocalCache) NEXUS.APP.saveLocalCache();
          }

          NEXUS.UI.closeModal();
          this.render();
          NEXUS.UI.toast(isEdit ? 'บันทึกการแก้ไขชุดสถิติแล้ว' : 'บันทึกชุดสถิติเรียบร้อยแล้ว', 'success');
        } catch (err) {
          NEXUS.UI.toast(err.message || 'บันทึกชุดสถิติไม่สำเร็จ', 'error');
        } finally {
          isSubmitting = false;
          btnSave.disabled = false;
          NEXUS.UI.hideLoading();
        }
      });
    }
  },

  _readFileBase64Safe(file) {
    if (NEXUS.UI && typeof NEXUS.UI.readFileAsBase64 === 'function') {
      return NEXUS.UI.readFileAsBase64(file);
    }
    return new Promise((resolve, reject) => {
      const reader = new FileReader();
      reader.onload = () => {
        const res = String(reader.result || '');
        resolve(res.includes(',') ? res.split(',')[1] : res);
      };
      reader.onerror = () => reject(new Error('ไม่สามารถอ่านไฟล์ที่เลือกได้'));
      reader.readAsDataURL(file);
    });
  },

  /* ==================== 6. ปักหมุด, ลบ และคัดลอกชุดข้อมูลส่ง LINE ==================== */

  async _togglePin(item) {
    try {
      NEXUS.UI.showLoading('กำลังอัปเดตสถานะปักหมุด...');
      const nextPinned = !item.pinned;
      const res = await NEXUS.API.call('stats_toggle_pin', { id: item.id, pinned: nextPinned });
      item.pinned = nextPinned;
      if (res && res.updatedAt) item.updatedAt = res.updatedAt;
      this._sortItems();
      NEXUS.STATE.statsItems = this._items;
      if (NEXUS.APP && NEXUS.APP.saveLocalCache) NEXUS.APP.saveLocalCache();
      if (NEXUS.STATE.activeTab === 'stats') this.render();
      NEXUS.UI.toast(nextPinned ? 'ปักหมุดชุดสถิติไว้ด้านบนแล้ว' : 'ยกเลิกปักหมุดแล้ว', 'success');
    } catch (err) {
      NEXUS.UI.toast(err.message || 'อัปเดตปักหมุดไม่สำเร็จ', 'error');
    } finally {
      NEXUS.UI.hideLoading();
    }
  },

  _confirmDelete(item) {
    const esc = NEXUS.UI.escapeHtml;
    const resCnt = Array.isArray(item.resources) ? item.resources.length : 0;
    const bodyHtml = `
      <p>ต้องการลบชุดสถิติ <strong>"${esc(item.title || 'ชุดข้อมูลสถิติ')}"</strong> ออกจากคลังใช่หรือไม่?</p>
      <p class="text-xs text-muted" style="margin-top:6px;">
        ข้อมูลจะถูกลบออกจากชีต Stats_Hub ถาวร${resCnt > 0 ? ' (และไฟล์ที่อัปโหลดในชุดนี้จะถูกย้ายลงถังขยะ Drive)' : ''}
      </p>
    `;
    const footerHtml = `
      <button type="button" class="btn btn-outline" onclick="NEXUS.UI.closeModal()">ยกเลิก</button>
      <button type="button" id="btnStConfirmDel" class="btn btn-maroon">
        <i data-lucide="trash-2"></i> ยืนยันการลบ
      </button>
    `;

    NEXUS.UI.openModal('ยืนยันการลบชุดสถิติ', bodyHtml, footerHtml);

    const btn = document.getElementById('btnStConfirmDel');
    if (btn) {
      btn.addEventListener('click', async () => {
        try {
          NEXUS.UI.showLoading('กำลังลบชุดสถิติ...');
          await NEXUS.API.call('stats_delete', { id: item.id });
          this._items = this._items.filter(x => x.id !== item.id);
          NEXUS.STATE.statsItems = this._items;
          if (NEXUS.APP && NEXUS.APP.saveLocalCache) NEXUS.APP.saveLocalCache();
          NEXUS.UI.closeModal();
          this.render();
          NEXUS.UI.toast('ลบชุดสถิติเรียบร้อยแล้ว', 'success');
        } catch (err) {
          NEXUS.UI.toast(err.message || 'ลบชุดสถิติไม่สำเร็จ', 'error');
        } finally {
          NEXUS.UI.hideLoading();
        }
      });
    }
  },

  _copyPackForLine(item) {
    if (!item) return;
    const resources = Array.isArray(item.resources) ? item.resources : [];
    const periodParts = [item.periodYear ? `ปี ${item.periodYear}` : '', item.periodLabel || ''].filter(Boolean);
    const header = `📊 ${item.title || 'ชุดข้อมูลสถิติ'}${periodParts.length ? ` (${periodParts.join(' • ')})` : ''}`;
    const lines = [header];

    if (item.category) lines.push(`หมวดหมู่: ${item.category}`);
    if (item.summary) lines.push(item.summary);

    const shareUrl = this._resolvePackShareUrl(item);
    if (shareUrl) {
      lines.push('', '🔗 ลิงก์รวมทั้งชุด:', shareUrl);
    }

    if (resources.length > 0) {
      lines.push('', `รายการไฟล์และลิงก์ (${resources.length}):`);
      resources.forEach((r, idx) => {
        const km = this.KIND_META[r.kind] || this.KIND_META.link;
        lines.push(`${idx + 1}. [${km.short}] ${r.label || r.fileName || 'รายการข้อมูล'}`);
        if (r.downloadUrl) lines.push(`   ⬇ โหลดไฟล์: ${r.downloadUrl}`);
        else if (r.url) lines.push(`   🔗 เปิดดู: ${r.url}`);
      });
    }

    NEXUS.UI.copyText(lines.join('\n'), 'คัดลอกชุดข้อมูลพร้อมส่ง LINE แล้ว');
  },

  /* ==================== 7. Event Binding & Helpers ==================== */

  _bindEvents(el) {
    const btnSync = el.querySelector('#btnStSync');
    const btnRetry = el.querySelector('#btnStRetry');
    const btnAdd = el.querySelector('#btnStAdd');

    if (btnSync) btnSync.addEventListener('click', () => this.loadStats(false));
    if (btnRetry) btnRetry.addEventListener('click', () => this.loadStats(false));
    if (btnAdd) btnAdd.addEventListener('click', () => this.openFormModal(null));

    const searchInp = el.querySelector('#stSearchInput');
    if (searchInp) {
      searchInp.addEventListener('input', (e) => {
        this._searchQuery = String(e.target.value || '').trim();
        this._refreshCollectionOnly();
      });
    }

    el.querySelectorAll('[data-st-kind]').forEach(btn => {
      btn.addEventListener('click', () => {
        this._filterKind = btn.getAttribute('data-st-kind') || 'all';
        el.querySelectorAll('[data-st-kind]').forEach(b => {
          b.classList.toggle('active', b.getAttribute('data-st-kind') === this._filterKind);
        });
        this._refreshCollectionOnly();
      });
    });

    el.querySelectorAll('#stYearPills [data-st-year]').forEach(pill => {
      pill.addEventListener('click', () => {
        this._filterYear = pill.getAttribute('data-st-year') || 'all';
        el.querySelectorAll('#stYearPills [data-st-year]').forEach(p => {
          p.classList.toggle('active', p.getAttribute('data-st-year') === this._filterYear);
        });
        this._refreshCollectionOnly();
      });
    });

    el.querySelectorAll('#stCatPills [data-st-cat]').forEach(pill => {
      pill.addEventListener('click', () => {
        this._filterCategory = pill.getAttribute('data-st-cat') || 'all';
        el.querySelectorAll('#stCatPills [data-st-cat]').forEach(p => {
          p.classList.toggle('active', p.getAttribute('data-st-cat') === this._filterCategory);
        });
        this._refreshCollectionOnly();
      });
    });
  },

  _bindCollectionEvents(scope) {
    const btnReset = scope.querySelector('#btnStResetFilter');
    if (btnReset) {
      btnReset.addEventListener('click', () => {
        this._searchQuery = '';
        this._filterKind = 'all';
        this._filterYear = 'all';
        this._filterCategory = 'all';
        this.render();
      });
    }

    const btnEmptyAdd = scope.querySelector('#btnStEmptyAdd');
    if (btnEmptyAdd) btnEmptyAdd.addEventListener('click', () => this.openFormModal(null));

    scope.querySelectorAll('[data-st-pin]').forEach(btn => {
      btn.addEventListener('click', () => {
        const item = this._findById(btn.getAttribute('data-st-pin'));
        if (item) this._togglePin(item);
      });
    });

    scope.querySelectorAll('[data-st-edit]').forEach(btn => {
      btn.addEventListener('click', () => {
        const item = this._findById(btn.getAttribute('data-st-edit'));
        if (item) this.openFormModal(item);
      });
    });

    scope.querySelectorAll('[data-st-del]').forEach(btn => {
      btn.addEventListener('click', () => {
        const item = this._findById(btn.getAttribute('data-st-del'));
        if (item) this._confirmDelete(item);
      });
    });

    scope.querySelectorAll('[data-st-copy-url]').forEach(btn => {
      btn.addEventListener('click', () => {
        NEXUS.UI.copyText(btn.getAttribute('data-st-copy-url'), 'คัดลอกลิงก์แล้ว');
      });
    });

    scope.querySelectorAll('[data-st-copy-line]').forEach(btn => {
      btn.addEventListener('click', () => {
        const item = this._findById(btn.getAttribute('data-st-copy-line'));
        if (item) this._copyPackForLine(item);
      });
    });

    // QR Code เฉพาะรายไฟล์ / รายลิงก์
    scope.querySelectorAll('[data-st-res-qr]').forEach(btn => {
      btn.addEventListener('click', () => {
        const [itemId, rIdxStr] = String(btn.getAttribute('data-st-res-qr') || '').split(':');
        const item = this._findById(itemId);
        const res = item && Array.isArray(item.resources) ? item.resources[Number(rIdxStr)] : null;
        if (!item || !res) return;

        const preferDl = res.kind === 'excel' || res.kind === 'sheet' || res.kind === 'file';
        this.openQrModal({
          title: item.title + (item.periodYear ? ` (${item.periodYear})` : ''),
          subtitle: res.label || res.fileName || '',
          openUrl: res.url || '',
          downloadUrl: res.downloadUrl || '',
          defaultMode: preferDl && res.downloadUrl ? 'download' : 'open'
        });
      });
    });

    // QR Code รวมทั้งชุดการ์ด (?stats=<id>)
    scope.querySelectorAll('[data-st-pack-qr]').forEach(btn => {
      btn.addEventListener('click', () => {
        const item = this._findById(btn.getAttribute('data-st-pack-qr'));
        if (!item) return;
        const shareUrl = this._resolvePackShareUrl(item);
        const period = [item.periodYear ? `ปี ${item.periodYear}` : '', item.periodLabel || ''].filter(Boolean).join(' • ');
        this.openQrModal({
          title: item.title,
          subtitle: `${period ? period + ' • ' : ''}รวม ${(item.resources || []).length} รายการ`,
          openUrl: shareUrl,
          downloadUrl: '',
          defaultMode: 'open'
        });
      });
    });
  },

  _resolvePackShareUrl(item) {
    if (item && item.shareUrl && /^https?:\/\//i.test(item.shareUrl)) {
      return item.shareUrl;
    }
    const base = (NEXUS.CONFIG && NEXUS.CONFIG.GAS_API_URL) ? String(NEXUS.CONFIG.GAS_API_URL).split('?')[0] : '';
    if (base && item && item.id) {
      return `${base}?stats=${encodeURIComponent(item.id)}`;
    }
    return '';
  },

  _getExistingCategories() {
    const set = new Set();
    this._items.forEach(it => {
      const c = String((it && it.category) || '').trim();
      if (c) set.add(c);
    });
    return Array.from(set).sort((a, b) => a.localeCompare(b, 'th'));
  },

  _getExistingYears() {
    const set = new Set();
    this._items.forEach(it => {
      const y = String((it && it.periodYear) || '').trim();
      if (y) set.add(y);
    });
    return Array.from(set).sort((a, b) => Number(b) - Number(a));
  },

  _getFilteredItems() {
    const q = this._searchQuery.toLowerCase();
    return this._items.filter(it => {
      if (this._filterYear !== 'all' && String(it.periodYear || '') !== this._filterYear) return false;
      if (this._filterCategory !== 'all' && String(it.category || '') !== this._filterCategory) return false;
      if (this._filterKind === 'pinned' && !it.pinned) return false;

      const resources = Array.isArray(it.resources) ? it.resources : [];
      if (this._filterKind === 'excel' && !resources.some(r => r.kind === 'excel' || r.kind === 'sheet')) return false;
      if (this._filterKind === 'dashboard' && !resources.some(r => r.kind === 'dashboard')) return false;
      if (this._filterKind === 'site' && !resources.some(r => r.kind === 'site')) return false;

      if (q) {
        const resHay = resources.map(r => `${r.label || ''} ${r.fileName || ''} ${r.url || ''}`).join(' ');
        const hay = [
          it.title,
          it.category,
          it.periodYear,
          it.periodLabel,
          it.summary,
          (it.tags || []).join(' '),
          resHay
        ].join(' ').toLowerCase();
        if (!hay.includes(q)) return false;
      }
      return true;
    });
  },

  _detectKind(url, fileName, mimeType) {
    const u = String(url || '').toLowerCase();
    const f = String(fileName || '').toLowerCase();
    const m = String(mimeType || '').toLowerCase();

    if (u.includes('docs.google.com/spreadsheets')) return 'sheet';
    if (u.includes('lookerstudio.google.com') || u.includes('datastudio.google.com') || u.includes('powerbi.com') || u.includes('tableau.com') || u.includes('dashboard')) return 'dashboard';
    if (u.includes('sites.google.com')) return 'site';
    if (/\.(xlsx|xls|xlsm|csv)$/i.test(f) || m.includes('spreadsheet') || m.includes('excel') || m === 'text/csv') return 'excel';
    if (/\.pdf$/i.test(f) || m === 'application/pdf') return 'pdf';
    if (u && /^https?:\/\//i.test(u) && !u.includes('drive.google.com/file/')) return 'link';
    return 'file';
  },

  _suggestLabelForUrl(url, kind) {
    try {
      const u = new URL(url);
      const host = String(u.hostname || '').replace(/^www\./, '');
      if (kind === 'sheet') return 'Google Sheets ข้อมูลสถิติ';
      if (kind === 'dashboard') return `Dashboard (${host})`;
      if (kind === 'site') return `Google Site (${host})`;
      return host || 'ลิงก์ข้อมูล';
    } catch (e) {
      return 'ลิงก์ข้อมูล';
    }
  },

  _findById(id) {
    return this._items.find(x => x.id === id) || null;
  },

  _sortItems() {
    this._items.sort((a, b) => {
      if (Boolean(a.pinned) !== Boolean(b.pinned)) return a.pinned ? -1 : 1;
      const yDiff = Number(b.periodYear || 0) - Number(a.periodYear || 0);
      if (yDiff !== 0) return yDiff;
      return String(b.updatedAt || '').localeCompare(String(a.updatedAt || ''));
    });
  }
};
