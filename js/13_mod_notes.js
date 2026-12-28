/**
 * js/13_mod_notes.js (v8.0 — Cross-Module Backlinks [[...]] + Action-Item Extractor [ ] -> Checklist/Calendar)
 * โมดูลสมุดโน้ตอัจฉริยะ (Smart Notes — Second Brain)
 * เชื่อมต่อ API หลังบ้าน 10_Service_Notes.gs:
 *   notes_list, notes_save, notes_toggle_pin, notes_delete
 * - [ใหม่] Cross-Module Backlinks: พิมพ์ [[ เปิดเมนูลอยค้นหาข้าม Notes + Smart Vault, แปลงชิปคลิกกระโดดข้ามโมดูล และกล่อง Backlinks สองทาง
 * - [ใหม่] Action-Item Extractor: สแกนรายการ [ ] ในโน้ต ติ๊กเสร็จสดซิงก์ลงโน้ต, โยนเข้า Checklist (กันซ้ำ + รองรับ !ด่วน @วันนี้) และลงนัด Google Calendar
 */
window.NEXUS = window.NEXUS || {};

NEXUS.MOD_NOTES = {
  _items: [],
  _loaded: false,
  _loading: false,
  _errorMsg: '',
  _loadedForUserId: '',

  _searchQuery: '',
  _filterCategory: 'all',
  _filterScope: 'all', // 'all' | 'pinned' | 'owner' | 'shared'
  _viewMode: 'grid',   // 'grid' | 'list'

  // แคชชั่วคราวสำหรับหน้าอ่านโน้ตและเมนูลอย [[
  _readerLinkTargets: [],
  _readerActionItems: [],
  _wikiSuggestItems: [],
  _wikiSuggestActiveIdx: 0,
  _wikiTriggerRange: null,

  DEFAULT_CATEGORIES: [
    'บันทึกงานประจำวัน',
    'สรุปการประชุม',
    'บันทึกการประชุม',
    'ไอเดียและแผนงาน',
    'ข้อมูลสำคัญ/อ้างอิง',
    'ทั่วไป'
  ],

  COLOR_META: {
    default: { label: 'ปกติ', border: 'var(--border-strong)', dot: '#94a3b8' },
    navy:    { label: 'กรมท่า', border: 'var(--navy-800)', dot: '#1e3a8a' },
    gold:    { label: 'ทอง', border: 'var(--gold-500)', dot: '#d97706' },
    maroon:  { label: 'เลือดหมู', border: 'var(--maroon-700)', dot: '#9f1239' },
    teal:    { label: 'เขียวอมฟ้า', border: '#0f766e', dot: '#0f766e' },
    slate:   { label: 'เทาเข้ม', border: '#475569', dot: '#475569' }
  },

  TH_MONTHS_SHORT: ['ม.ค.', 'ก.พ.', 'มี.ค.', 'เม.ย.', 'พ.ค.', 'มิ.ย.', 'ก.ค.', 'ส.ค.', 'ก.ย.', 'ต.ค.', 'พ.ย.', 'ธ.ค.'],

  /* ==================== 0. Scoped Styles (v8.0 Backlinks & Action Items) ==================== */

  _injectNotesV8StylesOnce() {
    if (document.getElementById('nxNotesV8Styles')) return;
    const style = document.createElement('style');
    style.id = 'nxNotesV8Styles';
    style.textContent = `
      /* Inline Wiki-Link Chips in Reader */
      .nt-wikilink-chip {
        display: inline-flex;
        align-items: center;
        gap: 4px;
        padding: 1px 8px;
        margin: 0 2px;
        border-radius: 99px;
        font-family: inherit;
        font-size: 0.9em;
        font-weight: 600;
        line-height: 1.45;
        vertical-align: baseline;
        cursor: pointer;
        border: 1px solid transparent;
        transition: transform 0.14s ease, filter 0.14s ease, border-color 0.14s ease;
      }
      .nt-wikilink-chip svg { width: 13px; height: 13px; flex-shrink: 0; }
      .nt-wikilink-chip:hover { transform: translateY(-1px); filter: brightness(0.96); }
      .nt-wikilink-chip.kind-note {
        background: rgba(15, 118, 110, 0.12);
        color: #0f766e;
        border-color: rgba(15, 118, 110, 0.28);
      }
      .nt-wikilink-chip.kind-vault {
        background: rgba(29, 78, 216, 0.12);
        color: #1d4ed8;
        border-color: rgba(29, 78, 216, 0.28);
      }
      .nt-wikilink-chip.kind-missing {
        background: rgba(217, 119, 6, 0.1);
        color: #b45309;
        border: 1px dashed rgba(217, 119, 6, 0.55);
      }
      [data-theme="dark"] .nt-wikilink-chip.kind-note { color: #5eead4; }
      [data-theme="dark"] .nt-wikilink-chip.kind-vault { color: #93c5fd; }
      [data-theme="dark"] .nt-wikilink-chip.kind-missing { color: #fbbf24; }

      /* Floating [[ Autocomplete Popup in Editor */
      .nt-editor-wrap { position: relative; }
      .nt-wiki-popup {
        position: absolute;
        left: 0;
        right: 0;
        top: calc(100% + 6px);
        z-index: 60;
        background: var(--bg-surface, #ffffff);
        border: 1px solid var(--border-strong, #cbd5e1);
        border-radius: var(--radius-md, 12px);
        box-shadow: 0 14px 34px rgba(15, 23, 42, 0.18);
        overflow: hidden;
      }
      .nt-wiki-popup-head {
        display: flex;
        align-items: center;
        justify-content: space-between;
        padding: 7px 11px;
        background: var(--bg-subtle, #f8fafc);
        border-bottom: 1px solid var(--border-color, #e2e8f0);
        font-size: 0.72rem;
        color: var(--text-muted, #64748b);
      }
      .nt-wiki-popup-list {
        max-height: 220px;
        overflow-y: auto;
        padding: 4px;
      }
      .nt-wiki-opt {
        width: 100%;
        display: flex;
        align-items: center;
        gap: 9px;
        padding: 7px 9px;
        border: none;
        border-radius: 8px;
        background: transparent;
        text-align: left;
        cursor: pointer;
        color: var(--text-primary, #0f172a);
        transition: background 0.12s ease;
      }
      .nt-wiki-opt:hover,
      .nt-wiki-opt.is-active {
        background: var(--bg-hover, #f1f5f9);
      }
      .nt-wiki-opt-ico {
        width: 28px;
        height: 28px;
        border-radius: 8px;
        display: inline-flex;
        align-items: center;
        justify-content: center;
        flex-shrink: 0;
      }
      .nt-wiki-opt-ico svg { width: 14px; height: 14px; }
      .nt-wiki-opt-body { flex: 1; min-width: 0; }
      .nt-wiki-opt-title {
        font-size: 0.84rem;
        font-weight: 600;
        white-space: nowrap;
        overflow: hidden;
        text-overflow: ellipsis;
      }
      .nt-wiki-opt-sub {
        font-size: 0.71rem;
        color: var(--text-muted, #64748b);
        white-space: nowrap;
        overflow: hidden;
        text-overflow: ellipsis;
      }

      /* Action-Item Extractor Card in Reader */
      .nt-reader-panel {
        margin-top: 14px;
        padding: 13px 15px;
        border-radius: var(--radius-md, 12px);
        background: var(--bg-surface, #ffffff);
        border: 1px solid var(--border-color, #e2e8f0);
        display: flex;
        flex-direction: column;
        gap: 10px;
      }
      .nt-reader-panel.panel-action { border-left: 4px solid #d97706; }
      .nt-reader-panel.panel-backlinks { border-left: 4px solid #0f766e; }
      .nt-panel-head {
        display: flex;
        align-items: center;
        justify-content: space-between;
        gap: 8px;
        flex-wrap: wrap;
      }
      .nt-act-list {
        display: flex;
        flex-direction: column;
        gap: 7px;
      }
      .nt-act-row {
        display: flex;
        align-items: flex-start;
        justify-content: space-between;
        gap: 10px;
        padding: 9px 11px;
        border-radius: var(--radius-sm, 9px);
        background: var(--bg-subtle, #f8fafc);
        border: 1px solid var(--border-color, #e2e8f0);
      }
      .nt-act-row.is-done { opacity: 0.68; }
      .nt-act-row.is-done .nt-act-text { text-decoration: line-through; color: var(--text-muted, #64748b); }
      .nt-act-left {
        display: flex;
        align-items: flex-start;
        gap: 9px;
        flex: 1;
        min-width: 0;
      }
      .nt-act-chk {
        width: 17px;
        height: 17px;
        margin-top: 2px;
        accent-color: #16a34a;
        cursor: pointer;
        flex-shrink: 0;
      }
      .nt-act-text {
        font-size: 0.88rem;
        font-weight: 500;
        color: var(--text-primary, #0f172a);
        word-break: break-word;
        line-height: 1.45;
      }
      .nt-act-tags {
        display: flex;
        flex-wrap: wrap;
        gap: 5px;
        margin-top: 4px;
      }
      .nt-act-btns {
        display: flex;
        align-items: center;
        gap: 4px;
        flex-shrink: 0;
      }

      /* Backlinks Cards */
      .nt-bl-group-title {
        font-size: 0.74rem;
        font-weight: 700;
        color: var(--text-muted, #64748b);
        margin-bottom: 5px;
      }
      .nt-bl-list {
        display: flex;
        flex-direction: column;
        gap: 6px;
      }
      .nt-bl-item {
        width: 100%;
        display: flex;
        align-items: flex-start;
        gap: 9px;
        padding: 8px 10px;
        border-radius: var(--radius-sm, 9px);
        background: var(--bg-subtle, #f8fafc);
        border: 1px solid var(--border-color, #e2e8f0);
        text-align: left;
        cursor: pointer;
        transition: border-color 0.14s ease, transform 0.14s ease;
      }
      .nt-bl-item:hover {
        border-color: #0f766e;
        transform: translateY(-1px);
      }
      .nt-bl-title {
        font-size: 0.84rem;
        font-weight: 600;
        color: var(--text-primary, #0f172a);
      }
      .nt-bl-snippet {
        font-size: 0.74rem;
        color: var(--text-secondary, #475569);
        margin-top: 2px;
        line-height: 1.4;
        display: -webkit-box;
        -webkit-line-clamp: 2;
        -webkit-box-orient: vertical;
        overflow: hidden;
      }
    `;
    document.head.appendChild(style);
  },

  /* ==================== 1. Render หลัก ==================== */

  render(container) {
    const el = container || document.getElementById('mainContent');
    if (!el) return;

    this._injectNotesV8StylesOnce();

    const activeUser = NEXUS.AUTH.getActiveUser();
    const uid = activeUser ? activeUser.userId : '';

    if (this._loadedForUserId !== uid) {
      this._loaded = false;
      this._items = [];
      this._errorMsg = '';
    }

    if (!this._loaded && !this._loading) {
      el.innerHTML = `
        <div class="empty-state">
          <div class="spinner" style="margin:0 auto 12px;"></div>
          <p>กำลังโหลดรายการสมุดโน้ตจาก Google Sheets...</p>
        </div>
      `;
      this.loadNotes(true);
      return;
    }

    const esc = NEXUS.UI.escapeHtml;
    const isImp = NEXUS.AUTH.isImpersonating();
    const categories = this._getAllCategories();
    const pinnedCount = this._items.filter(i => i.pinned).length;

    el.innerHTML = `
      <div class="section-header">
        <div class="section-title">
          <i data-lucide="notebook-pen"></i>
          <span>สมุดโน้ต (Smart Notes)</span>
          <span class="badge badge-navy" id="ntCountBadge">${this._items.length} บันทึก</span>
          ${pinnedCount > 0 ? `<span class="badge badge-gold">ปักหมุด ${pinnedCount}</span>` : ''}
        </div>

        <div class="section-actions">
          <button type="button" id="btnNtSync" class="btn btn-outline btn-sm" title="ดึงข้อมูลล่าสุดจากชีต Smart_Notes">
            <i data-lucide="refresh-cw"></i> ซิงก์ข้อมูล
          </button>
          <button type="button" id="btnNtAdd" class="btn btn-primary btn-sm" ${isImp ? 'disabled' : ''}>
            <i data-lucide="plus"></i> จดโน้ตใหม่
          </button>
        </div>
      </div>

      ${this._errorMsg ? `
        <div class="card" style="margin-bottom:14px;border-left:4px solid var(--danger);background:var(--maroon-50);">
          <div style="display:flex;align-items:center;justify-content:space-between;gap:10px;flex-wrap:wrap;">
            <p class="text-sm" style="color:var(--danger);font-weight:500;">
              ⚠️ โหลดข้อมูลสมุดโน้ตไม่สำเร็จ: ${esc(this._errorMsg)}
            </p>
            <button type="button" id="btnNtRetry" class="btn btn-outline btn-sm">ลองใหม่</button>
          </div>
        </div>
      ` : ''}

      <div class="card" style="padding:14px 16px;margin-bottom:16px;">
        <div class="vault-toolbar" style="margin-bottom:10px;">
          <div class="input-with-icon" style="flex:1;min-width:220px;">
            <i data-lucide="search"></i>
            <input
              type="search"
              id="ntSearchInput"
              class="form-control"
              value="${esc(this._searchQuery)}"
              placeholder="ค้นหาหัวข้อ, เนื้อหาในโน้ต, ลิงก์ [[...]], หมวดหมู่ หรือแท็ก..."
            />
          </div>

          <div style="display:flex;gap:8px;flex-wrap:wrap;align-items:center;">
            <div class="tabs-bar">
              <button type="button" class="tab-btn ${this._filterScope === 'all' ? 'active' : ''}" data-nt-scope="all">ทั้งหมด</button>
              <button type="button" class="tab-btn ${this._filterScope === 'pinned' ? 'active' : ''}" data-nt-scope="pinned">ปักหมุด</button>
              <button type="button" class="tab-btn ${this._filterScope === 'owner' ? 'active' : ''}" data-nt-scope="owner">ส่วนตัว</button>
              <button type="button" class="tab-btn ${this._filterScope === 'shared' ? 'active' : ''}" data-nt-scope="shared">แชร์ทีม</button>
            </div>

            <div class="tabs-bar">
              <button type="button" class="tab-btn ${this._viewMode === 'grid' ? 'active' : ''}" data-nt-view="grid" title="มุมมองการ์ด">
                <i data-lucide="layout-grid"></i>
              </button>
              <button type="button" class="tab-btn ${this._viewMode === 'list' ? 'active' : ''}" data-nt-view="list" title="มุมมองรายการ">
                <i data-lucide="list"></i>
              </button>
            </div>
          </div>
        </div>

        <div class="filter-pills" id="ntCatPills" style="margin-bottom:0;">
          <button type="button" class="filter-pill ${this._filterCategory === 'all' ? 'active' : ''}" data-nt-cat="all">
            ทุกหมวดหมู่ (${this._items.length})
          </button>
          ${categories.map(cat => {
            const count = this._items.filter(i => (i.category || 'ทั่วไป') === cat).length;
            return `
              <button type="button" class="filter-pill ${this._filterCategory === cat ? 'active' : ''}" data-nt-cat="${esc(cat)}">
                ${esc(cat)} (${count})
              </button>
            `;
          }).join('')}
        </div>
      </div>

      <div id="ntContentWrap">${this._renderCollectionHtml()}</div>
    `;

    this._bindEvents(el);
    this._bindCollectionEvents(el);
    if (window.lucide) window.lucide.createIcons();
  },

  /* ==================== 2. Cloud Sync (Google Sheets: Smart_Notes) ==================== */

  async loadNotes(silent = false) {
    if (this._loading) return;
    this._loading = true;
    this._errorMsg = '';

    const activeUser = NEXUS.AUTH.getActiveUser();
    const uid = activeUser ? activeUser.userId : '';

    try {
      if (!silent) NEXUS.UI.showLoading('กำลังซิงก์สมุดโน้ตจาก Google Sheets...');
      const res = await NEXUS.API.call('notes_list');
      this._items = Array.isArray(res.items) ? res.items : [];
      this._sortItems();
      NEXUS.STATE.notesItems = this._items;
      if (NEXUS.APP && NEXUS.APP.saveLocalCache) NEXUS.APP.saveLocalCache();
      this._loaded = true;
      this._loadedForUserId = uid;
      if (!silent) NEXUS.UI.toast(`ซิงก์สมุดโน้ตแล้ว (${this._items.length} บันทึก)`, 'success');
    } catch (err) {
      this._loaded = true;
      this._loadedForUserId = uid;
      this._errorMsg = err.message || 'ไม่สามารถเชื่อมต่อ 10_Service_Notes.gs ได้';
      if (!silent) NEXUS.UI.toast(this._errorMsg, 'error');
    } finally {
      this._loading = false;
      if (!silent) NEXUS.UI.hideLoading();
      if (NEXUS.STATE.activeTab === 'notes') this.render();
    }
  },

  /* ==================== 3. Collection Rendering (Grid / List) ==================== */

  _renderCollectionHtml() {
    const esc = NEXUS.UI.escapeHtml;
    const filtered = this._getFilteredItems();
    const isImp = NEXUS.AUTH.isImpersonating();

    const badge = document.getElementById('ntCountBadge');
    if (badge) badge.textContent = filtered.length + ' บันทึก';

    if (filtered.length === 0) {
      const hasFilter = Boolean(this._searchQuery || this._filterCategory !== 'all' || this._filterScope !== 'all');
      return `
        <div class="empty-state">
          <i data-lucide="notebook-pen"></i>
          <h3 style="margin-bottom:6px;">
            ${this._items.length === 0 ? 'สมุดโน้ตของคุณยังว่างอยู่' : 'ไม่พบบันทึกที่ตรงกับเงื่อนไข'}
          </h3>
          <p class="text-sm text-muted" style="margin-bottom:16px;">
            ${this._items.length === 0
              ? 'จดรายละเอียดงาน สรุปประชุม ลิงก์ข้ามเอกสารด้วย [[ชื่อเรื่อง]] และดึงรายการ [ ] เข้า Checklist ได้ทันที'
              : 'ลองล้างตัวกรองหรือเปลี่ยนคำค้นหาใหม่อีกครั้ง'}
          </p>
          <div style="display:flex;justify-content:center;gap:8px;flex-wrap:wrap;">
            ${hasFilter ? `
              <button type="button" id="btnNtResetFilter" class="btn btn-outline btn-sm">
                <i data-lucide="rotate-ccw"></i> ล้างตัวกรอง
              </button>
            ` : ''}
            ${!isImp ? `
              <button type="button" id="btnNtEmptyAdd" class="btn btn-primary btn-sm">
                <i data-lucide="plus"></i> จดโน้ตแรก
              </button>
            ` : ''}
          </div>
        </div>
      `;
    }

    if (this._viewMode === 'list') {
      return this._renderTableViewHtml(filtered, esc, isImp);
    }

    return `
      <div class="vault-grid">
        ${filtered.map(it => {
          const cm = this.COLOR_META[it.color] || this.COLOR_META.default;
          const tags = Array.isArray(it.tags) ? it.tags : [];
          const canManage = this._canManageNote(it) && !isImp;
          const previewText = this._makeExcerpt(it.content, 190);
          const isShared = it.visibility === 'shared';

          const actions = this._extractActionItems(it.content);
          const doneAct = actions.filter(a => a.done).length;
          const outLinks = this._extractWikiLinkNames(it.content);
          const inLinks = this._findIncomingBacklinks(it);
          const totalLinkCnt = outLinks.length + inLinks.length;

          return `
            <article
              class="vault-card card-interactive ${it.pinned ? 'is-pinned' : ''}"
              data-nt-open="${esc(it.id)}"
              style="border-top:4px solid ${cm.border};"
            >
              <div class="vault-card-head">
                <div style="flex:1;min-width:0;">
                  <div class="vault-card-title">${esc(it.title || 'บันทึกไม่มีชื่อ')}</div>
                  <div class="text-xs text-muted" style="margin-top:3px;display:flex;align-items:center;gap:6px;flex-wrap:wrap;">
                    <span>${esc(it.category || 'ทั่วไป')}</span>
                    <span>•</span>
                    <span>${isShared ? 'แชร์ทีม' : 'ส่วนตัว'}</span>
                  </div>
                </div>

                ${canManage ? `
                  <button
                    type="button"
                    class="btn-icon-sm"
                    data-nt-pin="${esc(it.id)}"
                    title="${it.pinned ? 'เลิกปักหมุด' : 'ปักหมุดไว้ด้านบน'}"
                    style="${it.pinned ? 'color:var(--gold-600);border-color:var(--gold-500);background:var(--gold-50);' : ''}"
                  >
                    <i data-lucide="pin"></i>
                  </button>
                ` : (it.pinned ? `<span class="badge badge-gold">ปักหมุด</span>` : '')}
              </div>

              <p class="vault-card-summary font-doc" style="white-space:pre-line;font-size:0.95rem;line-height:1.55;min-height:46px;">
                ${esc(previewText || 'ไม่มีเนื้อหาเพิ่มเติม')}
              </p>

              ${(actions.length > 0 || totalLinkCnt > 0 || tags.length > 0) ? `
                <div class="tag-list">
                  ${actions.length > 0 ? `
                    <span class="badge ${doneAct === actions.length ? 'badge-success' : 'badge-warning'}" style="font-size:0.68rem;">
                      ✓ งาน ${doneAct}/${actions.length}
                    </span>
                  ` : ''}
                  ${totalLinkCnt > 0 ? `
                    <span class="badge badge-info" style="font-size:0.68rem;">
                      🔗 เชื่อมโยง ${totalLinkCnt}
                    </span>
                  ` : ''}
                  ${tags.slice(0, 4).map(t => `<span class="tag-chip">#${esc(t)}</span>`).join('')}
                </div>
              ` : ''}

              <div class="vault-card-foot">
                <div style="display:flex;align-items:center;gap:6px;min-width:0;">
                  <span class="badge ${isShared ? 'badge-info' : 'badge-muted'}">${isShared ? 'แชร์ทีม' : 'ส่วนตัว'}</span>
                  <span class="text-xs text-muted">${esc(NEXUS.UI.formatDateTH(it.updatedAt))}</span>
                </div>

                <div style="display:flex;align-items:center;gap:4px;">
                  <button type="button" class="btn-icon-sm" data-nt-copy="${esc(it.id)}" title="คัดลอกเนื้อหา">
                    <i data-lucide="copy"></i>
                  </button>
                  ${canManage ? `
                    <button type="button" class="btn-icon-sm" data-nt-edit="${esc(it.id)}" title="แก้ไขโน้ต">
                      <i data-lucide="pencil"></i>
                    </button>
                    <button type="button" class="btn-icon-sm" data-nt-del="${esc(it.id)}" title="ลบโน้ต" style="color:var(--danger);">
                      <i data-lucide="trash-2"></i>
                    </button>
                  ` : ''}
                </div>
              </div>
            </article>
          `;
        }).join('')}
      </div>
    `;
  },

  _renderTableViewHtml(items, esc, isImp) {
    return `
      <div class="table-wrap">
        <table class="data-table">
          <thead>
            <tr>
              <th>หัวข้อและตัวอย่างเนื้อหา</th>
              <th>หมวดหมู่</th>
              <th>การมองเห็น</th>
              <th>อัปเดตล่าสุด</th>
              <th style="text-align:right;">จัดการ</th>
            </tr>
          </thead>
          <tbody>
            ${items.map(it => {
              const cm = this.COLOR_META[it.color] || this.COLOR_META.default;
              const canManage = this._canManageNote(it) && !isImp;
              const isShared = it.visibility === 'shared';
              const actions = this._extractActionItems(it.content);
              const doneAct = actions.filter(a => a.done).length;
              return `
                <tr class="card-interactive" data-nt-open="${esc(it.id)}">
                  <td>
                    <div style="display:flex;align-items:flex-start;gap:10px;min-width:210px;">
                      <span style="width:10px;height:10px;border-radius:99px;background:${cm.dot};margin-top:6px;flex-shrink:0;"></span>
                      <div style="min-width:0;">
                        <div style="font-weight:600;display:flex;align-items:center;gap:6px;flex-wrap:wrap;">
                          <span>${it.pinned ? '📌 ' : ''}${esc(it.title || 'บันทึกไม่มีชื่อ')}</span>
                          ${actions.length > 0 ? `<span class="badge ${doneAct === actions.length ? 'badge-success' : 'badge-warning'}" style="font-size:0.66rem;">✓ ${doneAct}/${actions.length}</span>` : ''}
                        </div>
                        <div class="text-xs text-muted" style="max-width:380px;white-space:nowrap;overflow:hidden;text-overflow:ellipsis;">
                          ${esc(this._makeExcerpt(it.content, 95))}
                        </div>
                      </div>
                    </div>
                  </td>
                  <td><span class="badge badge-muted">${esc(it.category || 'ทั่วไป')}</span></td>
                  <td><span class="badge ${isShared ? 'badge-info' : 'badge-navy'}">${isShared ? 'แชร์ทีม' : 'ส่วนตัว'}</span></td>
                  <td class="text-xs text-muted" style="white-space:nowrap;">${esc(NEXUS.UI.formatDateTimeTH(it.updatedAt))}</td>
                  <td style="text-align:right;white-space:nowrap;">
                    <div style="display:inline-flex;gap:4px;">
                      <button type="button" class="btn-icon-sm" data-nt-copy="${esc(it.id)}" title="คัดลอก"><i data-lucide="copy"></i></button>
                      ${canManage ? `
                        <button type="button" class="btn-icon-sm" data-nt-pin="${esc(it.id)}" title="${it.pinned ? 'เลิกปักหมุด' : 'ปักหมุด'}"><i data-lucide="pin"></i></button>
                        <button type="button" class="btn-icon-sm" data-nt-edit="${esc(it.id)}" title="แก้ไข"><i data-lucide="pencil"></i></button>
                        <button type="button" class="btn-icon-sm" data-nt-del="${esc(it.id)}" title="ลบ" style="color:var(--danger);"><i data-lucide="trash-2"></i></button>
                      ` : ''}
                    </div>
                  </td>
                </tr>
              `;
            }).join('')}
          </tbody>
        </table>
      </div>
    `;
  },

  _refreshCollectionOnly() {
    const wrap = document.getElementById('ntContentWrap');
    if (!wrap) return;
    wrap.innerHTML = this._renderCollectionHtml();
    this._bindCollectionEvents(wrap);
    if (window.lucide) window.lucide.createIcons({ nodes: [wrap] });
  },

  /* ==================== 4. หน้าต่างอ่านโน้ต (Interactive [[Backlinks]] + Action-Item Extractor) ==================== */

  openNoteReader(item) {
    if (!item) return;
    this._injectNotesV8StylesOnce();

    const esc = NEXUS.UI.escapeHtml;
    const isImp = NEXUS.AUTH.isImpersonating();
    const canManage = this._canManageNote(item) && !isImp;
    const canChecklist = NEXUS.RBAC && NEXUS.RBAC.canAccessTool('checklist') && !isImp;
    const canCalendar = NEXUS.RBAC && NEXUS.RBAC.canAccessApp('calendar') && !isImp;
    const isShared = item.visibility === 'shared';
    const tags = Array.isArray(item.tags) ? item.tags : [];
    const cm = this.COLOR_META[item.color] || this.COLOR_META.default;

    // 1. แปลง [[ชื่อเรื่อง]] ในเนื้อหาเป็นปุ่มชิปคลิกได้
    this._readerLinkTargets = [];
    const richContentHtml = this._renderRichContentWithWikiLinks(item.content || 'ไม่มีเนื้อหา');

    // 2. สแกนรายการ Action Items [ ] / [x]
    const actionItems = this._extractActionItems(item.content || '');
    this._readerActionItems = actionItems;

    // 3. สแกน Outbound Links และ Incoming Backlinks
    const outboundRefs = this._resolveOutboundReferences(item);
    const incomingRefs = this._findIncomingBacklinks(item);

    const metaText = `${item.category || 'ทั่วไป'} • ${isShared ? 'แชร์ทีม' : 'ส่วนตัว'} • อัปเดต ${NEXUS.UI.formatDateTimeTH(item.updatedAt)}`;

    const toolbarHtml = `
      <button type="button" id="ntRdCopy" class="btn btn-primary btn-sm">
        <i data-lucide="copy"></i> คัดลอกเนื้อหา
      </button>
      <button type="button" id="ntRdDownload" class="btn btn-outline btn-sm">
        <i data-lucide="download"></i> โหลดเป็น .TXT
      </button>
      ${canManage ? `
        <button type="button" id="ntRdPin" class="btn btn-outline btn-sm">
          <i data-lucide="pin"></i> ${item.pinned ? 'เลิกปักหมุด' : 'ปักหมุด'}
        </button>
        <button type="button" id="ntRdEdit" class="btn btn-outline btn-sm">
          <i data-lucide="pencil"></i> แก้ไข
        </button>
        <button type="button" id="ntRdDelete" class="btn btn-danger btn-sm">
          <i data-lucide="trash-2"></i> ลบ
        </button>
      ` : ''}
    `;

    const bodyHtml = `
      <div class="reader-card" style="background:var(--bg-surface);border-top:4px solid ${cm.border};">
        <div style="display:flex;align-items:center;justify-content:space-between;flex-wrap:wrap;gap:8px;padding-bottom:10px;border-bottom:1px solid var(--border-color);">
          <div style="display:flex;align-items:center;gap:6px;flex-wrap:wrap;">
            <span class="badge badge-navy">${esc(item.category || 'ทั่วไป')}</span>
            <span class="badge ${isShared ? 'badge-info' : 'badge-muted'}">${isShared ? 'แชร์ทีม' : 'ส่วนตัว'}</span>
            ${item.pinned ? `<span class="badge badge-gold">ปักหมุด</span>` : ''}
          </div>
          <span class="text-xs text-muted">โดย ${esc(item.ownerName || 'ผู้ใช้งาน')}</span>
        </div>

        <div id="ntReaderContentBody" class="font-doc" style="font-size:1.08rem;line-height:1.78;white-space:pre-wrap;word-break:break-word;min-height:150px;">${richContentHtml}</div>

        ${tags.length > 0 ? `
          <div class="tag-list" style="padding-top:10px;border-top:1px dashed var(--border-color);">
            ${tags.map(t => `<span class="tag-chip">#${esc(t)}</span>`).join('')}
          </div>
        ` : ''}
      </div>

      <!-- [ใหม่] Action-Item Extractor Panel -->
      ${actionItems.length > 0 ? this._renderActionItemsPanelHtml(actionItems, { canManage, canChecklist, canCalendar }) : ''}

      <!-- [ใหม่] Cross-Module Backlinks & Linked References Panel -->
      ${(outboundRefs.length > 0 || incomingRefs.length > 0) ? this._renderBacklinksPanelHtml(outboundRefs, incomingRefs) : ''}
    `;

    NEXUS.UI.openPreview(item.title || 'บันทึกไม่มีชื่อ', metaText, bodyHtml, toolbarHtml);

    // ผูกปุ่ม Toolbar เดิม
    const btnCopy = document.getElementById('ntRdCopy');
    if (btnCopy) {
      btnCopy.addEventListener('click', () => {
        const fullText = `${item.title}\n\n${item.content || ''}`.trim();
        NEXUS.UI.copyText(fullText, 'คัดลอกหัวข้อและเนื้อหาโน้ตแล้ว');
      });
    }

    const btnDl = document.getElementById('ntRdDownload');
    if (btnDl) btnDl.addEventListener('click', () => this._downloadNoteTxt(item));

    const btnPin = document.getElementById('ntRdPin');
    if (btnPin) {
      btnPin.addEventListener('click', async () => {
        await this._togglePin(item);
        const updated = this._findById(item.id);
        if (updated) this.openNoteReader(updated);
      });
    }

    const btnEdit = document.getElementById('ntRdEdit');
    if (btnEdit) {
      btnEdit.addEventListener('click', () => {
        NEXUS.UI.closePreview();
        this.openEditorModal(item);
      });
    }

    const btnDel = document.getElementById('ntRdDelete');
    if (btnDel) btnDel.addEventListener('click', () => this._confirmDelete(item));

    // ผูกเหตุการณ์ปุ่มชิป [[Backlinks]] และ Action-Item Extractor
    this._bindReaderInteractiveEvents(item, outboundRefs, incomingRefs);
  },

  /* ==================== 4.1 Action-Item Extractor Engine ==================== */

  _extractActionItems(content) {
    const lines = String(content || '').split(/\r?\n/);
    const existingSet = new Set(
      this._getCurrentChecklist().map(t => this._normalizeComparableText(t.text))
    );
    const items = [];

    lines.forEach((rawLine, lineIdx) => {
      const m = rawLine.match(/^(\s*(?:[-*•]\s*)?)\[( |x|X)\]\s+(.+?)\s*$/);
      if (!m) return;
      const done = m[2].toLowerCase() === 'x';
      const rawTask = m[3].trim();
      if (!rawTask) return;

      const parsed = this._parseTaskShortcuts(rawTask);
      const inChecklist = existingSet.has(this._normalizeComparableText(parsed.text));

      items.push({
        lineIdx,
        prefix: m[1],
        done,
        rawText: rawTask,
        text: parsed.text,
        priority: parsed.priority,
        dueDate: parsed.dueDate,
        inChecklist
      });
    });

    return items;
  },

  _renderActionItemsPanelHtml(actionItems, { canManage, canChecklist, canCalendar }) {
    const esc = NEXUS.UI.escapeHtml;
    const total = actionItems.length;
    const doneCnt = actionItems.filter(a => a.done).length;
    const pendingToPush = actionItems.filter(a => !a.done && !a.inChecklist);

    return `
      <section class="nt-reader-panel panel-action" id="ntActionItemsPanel">
        <div class="nt-panel-head">
          <div style="display:flex;align-items:center;gap:7px;flex-wrap:wrap;">
            <i data-lucide="list-checks" style="width:17px;height:17px;color:#d97706;"></i>
            <strong class="text-sm">รายการติดตาม (Action Items)</strong>
            <span class="badge ${doneCnt === total ? 'badge-success' : 'badge-warning'}">${doneCnt}/${total} เสร็จ</span>
          </div>

          <div style="display:flex;align-items:center;gap:6px;flex-wrap:wrap;">
            <button type="button" id="btnNtActCopyLine" class="btn btn-outline btn-sm" style="font-size:0.75rem;padding:4px 9px;">
              <i data-lucide="clipboard-list"></i> สรุป LINE
            </button>
            ${canChecklist && pendingToPush.length > 0 ? `
              <button type="button" id="btnNtActPushAll" class="btn btn-primary btn-sm" style="font-size:0.75rem;padding:4px 10px;">
                <i data-lucide="send"></i> โยนทั้งหมดเข้า Checklist (${pendingToPush.length})
              </button>
            ` : ''}
          </div>
        </div>

        <div class="nt-act-list">
          ${actionItems.map((act, idx) => `
            <div class="nt-act-row ${act.done ? 'is-done' : ''}">
              <div class="nt-act-left">
                <input
                  type="checkbox"
                  class="nt-act-chk"
                  data-nt-act-toggle="${idx}"
                  ${act.done ? 'checked' : ''}
                  ${!canManage ? 'disabled' : ''}
                  title="${canManage ? 'ติ๊กเพื่ออัปเดตลงเนื้อหาโน้ต' : 'อ่านอย่างเดียว'}"
                />
                <div style="flex:1;min-width:0;">
                  <div class="nt-act-text">${esc(act.text)}</div>
                  ${(act.priority !== 'normal' || act.dueDate || act.inChecklist) ? `
                    <div class="nt-act-tags">
                      ${act.priority === 'urgent' ? `<span class="badge badge-danger" style="font-size:0.66rem;">ด่วนมาก</span>` : ''}
                      ${act.priority === 'high' ? `<span class="badge badge-warning" style="font-size:0.66rem;">สำคัญ</span>` : ''}
                      ${act.dueDate ? `<span class="badge badge-navy" style="font-size:0.66rem;">📅 ${esc(this._formatShortYmdTH(act.dueDate))}</span>` : ''}
                      ${act.inChecklist ? `<span class="badge badge-success" style="font-size:0.66rem;">อยู่ใน Checklist แล้ว</span>` : ''}
                    </div>
                  ` : ''}
                </div>
              </div>

              <div class="nt-act-btns">
                ${canChecklist && !act.done ? `
                  <button
                    type="button"
                    class="btn-icon-sm"
                    data-nt-act-push="${idx}"
                    title="${act.inChecklist ? 'มีอยู่ใน Checklist แล้ว (คลิกเพื่อเพิ่มซ้ำได้)' : 'โยนเข้า Checklist'}"
                    style="${act.inChecklist ? 'color:#16a34a;border-color:#16a34a;' : ''}"
                  >
                    <i data-lucide="check-square"></i>
                  </button>
                ` : ''}
                ${canCalendar && !act.done ? `
                  <button type="button" class="btn-icon-sm" data-nt-act-cal="${idx}" title="ลงนัดใน Google Calendar">
                    <i data-lucide="calendar-plus"></i>
                  </button>
                ` : ''}
              </div>
            </div>
          `).join('')}
        </div>
      </section>
    `;
  },

  async _toggleActionItemInNote(item, actIdx, nextDone) {
    const act = this._readerActionItems[actIdx];
    if (!act || !item) return;

    const lines = String(item.content || '').split(/\r?\n/);
    if (act.lineIdx < 0 || act.lineIdx >= lines.length) return;

    const mark = nextDone ? 'x' : ' ';
    lines[act.lineIdx] = lines[act.lineIdx].replace(/^(\s*(?:[-*•]\s*)?)\[(?: |x|X)\]/, `$1[${mark}]`);
    const nextContent = lines.join('\n');

    try {
      NEXUS.UI.showLoading('กำลังอัปเดตสถานะงานในโน้ต...');
      const res = await NEXUS.API.call('notes_save', {
        id: item.id,
        title: item.title,
        content: nextContent,
        category: item.category || 'ทั่วไป',
        color: item.color || 'default',
        tags: Array.isArray(item.tags) ? item.tags : [],
        pinned: Boolean(item.pinned),
        visibility: item.visibility || 'owner'
      });

      const updated = (res && res.item) ? res.item : Object.assign({}, item, { content: nextContent, updatedAt: new Date().toISOString() });
      const idx = this._items.findIndex(x => x.id === updated.id);
      if (idx >= 0) this._items[idx] = updated;
      this._sortItems();
      NEXUS.STATE.notesItems = this._items;
      if (NEXUS.APP && NEXUS.APP.saveLocalCache) NEXUS.APP.saveLocalCache();
      if (NEXUS.STATE.activeTab === 'notes') this._refreshCollectionOnly();
      this.openNoteReader(updated);
      NEXUS.UI.toast(nextDone ? 'ติ๊กเสร็จแล้ว 1 รายการในโน้ต' : 'เปลี่ยนกลับเป็นค้างทำแล้ว', 'success');
    } catch (err) {
      NEXUS.UI.toast(err.message || 'อัปเดตสถานะไม่สำเร็จ', 'error');
      this.openNoteReader(item);
    } finally {
      NEXUS.UI.hideLoading();
    }
  },

  async _pushActionItemsToChecklist(item, indices, skipDuplicates = true) {
    if (NEXUS.AUTH.isImpersonating()) {
      return NEXUS.UI.toast('อยู่ในโหมดจำลองมุมมอง ไม่สามารถเพิ่มลง Checklist ได้', 'error');
    }

    const targets = indices
      .map(i => this._readerActionItems[i])
      .filter(Boolean);
    if (targets.length === 0) return;

    const currentList = this._getCurrentChecklist();
    const existingSet = new Set(currentList.map(t => this._normalizeComparableText(t.text)));
    const toAdd = [];

    targets.forEach((act, seq) => {
      const norm = this._normalizeComparableText(act.text);
      if (skipDuplicates && existingSet.has(norm)) return;
      existingSet.add(norm);
      toAdd.push({
        id: 'cl_' + Date.now() + '_' + seq + '_' + Math.floor(Math.random() * 1000),
        text: act.text,
        done: false,
        priority: act.priority || 'normal',
        dueDate: act.dueDate || '',
        createdAt: new Date().toISOString()
      });
    });

    if (toAdd.length === 0) {
      return NEXUS.UI.toast('รายการงานทั้งหมดนี้มีอยู่ใน Checklist แล้ว', 'info');
    }

    const nextList = [...toAdd.reverse(), ...currentList];
    if (!NEXUS.STATE.settings) NEXUS.STATE.settings = {};
    NEXUS.STATE.settings.checklist = nextList;

    try {
      const u = NEXUS.AUTH && NEXUS.AUTH.getActiveUser ? NEXUS.AUTH.getActiveUser() : null;
      localStorage.setItem('nexus_checklist_' + (u && u.userId ? u.userId : 'default'), JSON.stringify(nextList));
    } catch (e) {}

    try {
      NEXUS.UI.showLoading(`กำลังส่ง ${toAdd.length} รายการเข้า Checklist...`);
      await NEXUS.API.call('personal_settings_save', { key: 'checklist', value: nextList });
      if (NEXUS.APP && NEXUS.APP.saveLocalCache) NEXUS.APP.saveLocalCache();
      if (NEXUS.APP && typeof NEXUS.APP.updateGlobalNotifBadge === 'function') {
        NEXUS.APP.updateGlobalNotifBadge();
      }
      this.openNoteReader(item);
      NEXUS.UI.toast(`ส่งเข้า Checklist แล้ว ${toAdd.length} รายการ`, 'success');
    } catch (err) {
      NEXUS.UI.toast(err.message || 'ซิงก์เข้า Checklist ไม่สำเร็จ', 'error');
    } finally {
      NEXUS.UI.hideLoading();
    }
  },

  _copyActionItemsForLine(item) {
    const acts = this._readerActionItems || [];
    if (acts.length === 0) return;
    const pending = acts.filter(a => !a.done);
    const done = acts.filter(a => a.done);

    const lines = [`📌 สรุปรายการติดตาม: ${item.title || 'สมุดโน้ต'}`];
    if (pending.length > 0) {
      lines.push('', `⏳ ค้างดำเนินการ (${pending.length}):`);
      pending.forEach((a, i) => {
        const pTag = a.priority === 'urgent' ? '[ด่วนมาก] ' : (a.priority === 'high' ? '[สำคัญ] ' : '');
        const dTag = a.dueDate ? ` (กำหนด ${this._formatShortYmdTH(a.dueDate)})` : '';
        lines.push(`${i + 1}. ${pTag}${a.text}${dTag}`);
      });
    }
    if (done.length > 0) {
      lines.push('', `✅ เสร็จแล้ว (${done.length}):`);
      done.forEach(a => lines.push(`• ${a.text}`));
    }

    NEXUS.UI.copyText(lines.join('\n'), 'คัดลอกสรุปรายการติดตามพร้อมส่ง LINE แล้ว');
  },

  /* ==================== 4.2 Cross-Module Backlinks [[...]] Engine ==================== */

  _extractWikiLinkNames(text) {
    const names = [];
    const seen = new Set();
    const re = /\[\[([^\[\]\r\n]{1,120})\]\]/g;
    let m;
    while ((m = re.exec(String(text || ''))) !== null) {
      const name = m[1].trim();
      const key = name.toLowerCase();
      if (name && !seen.has(key)) {
        seen.add(key);
        names.push(name);
      }
    }
    return names;
  },

  _resolveWikiTarget(rawName) {
    const targetName = String(rawName || '').trim();
    const lower = targetName.toLowerCase();
    if (!lower) return { kind: 'missing', name: targetName, item: null };

    // 1. ค้นหาใน Smart Notes ก่อน (ตรงชื่อเป๊ะ)
    const noteExact = this._items.find(n => String(n.title || '').trim().toLowerCase() === lower);
    if (noteExact) return { kind: 'note', name: targetName, item: noteExact };

    // 2. ค้นหาใน Smart Vault (ถ้ามีสิทธิ์เข้าถึง)
    if (NEXUS.RBAC && NEXUS.RBAC.canAccessApp('vault') && Array.isArray(NEXUS.STATE.vaultItems)) {
      const vaultPool = NEXUS.STATE.vaultItems.filter(v => String(v.isPersonal).toLowerCase() !== 'true');
      const vaultExact = vaultPool.find(v => String(v.title || '').trim().toLowerCase() === lower);
      if (vaultExact) return { kind: 'vault', name: targetName, item: vaultExact };
    }

    return { kind: 'missing', name: targetName, item: null };
  },

  _renderRichContentWithWikiLinks(rawText) {
    const esc = NEXUS.UI.escapeHtml;
    const text = String(rawText || '');
    const re = /\[\[([^\[\]\r\n]{1,120})\]\]/g;
    let lastIdx = 0;
    let html = '';
    let m;

    while ((m = re.exec(text)) !== null) {
      html += esc(text.slice(lastIdx, m.index));
      const linkName = m[1].trim();
      const resolved = this._resolveWikiTarget(linkName);
      const refIdx = this._readerLinkTargets.length;
      this._readerLinkTargets.push(resolved);

      let icon = 'plus-circle';
      let cls = 'kind-missing';
      let tip = 'ยังไม่มีโน้ตนี้ — คลิกเพื่อสร้างโน้ตใหม่ทันที';

      if (resolved.kind === 'note') {
        icon = 'notebook-pen';
        cls = 'kind-note';
        tip = `เปิดโน้ต: ${resolved.item.title}`;
      } else if (resolved.kind === 'vault') {
        icon = resolved.item.type === 'image' ? 'image' : (resolved.item.type === 'link' ? 'link-2' : 'file-text');
        cls = 'kind-vault';
        tip = `เปิดไฟล์ใน Smart Vault: ${resolved.item.title}`;
      }

      html += `<button type="button" class="nt-wikilink-chip ${cls}" data-nt-wikilink-idx="${refIdx}" title="${esc(tip)}"><i data-lucide="${icon}"></i><span>${esc(linkName)}</span></button>`;
      lastIdx = re.lastIndex;
    }

    html += esc(text.slice(lastIdx));
    return html;
  },

  _resolveOutboundReferences(item) {
    const names = this._extractWikiLinkNames(item.content || '');
    return names.map(name => this._resolveWikiTarget(name));
  },

  _findIncomingBacklinks(currentNote) {
    const curTitle = String((currentNote && currentNote.title) || '').trim().toLowerCase();
    if (!curTitle || curTitle.length < 2) return [];

    const results = [];
    const re = /\[\[([^\[\]\r\n]{1,120})\]\]/g;

    this._items.forEach(other => {
      if (!other || other.id === currentNote.id) return;
      const body = String(other.content || '');
      let m;
      re.lastIndex = 0;
      while ((m = re.exec(body)) !== null) {
        if (m[1].trim().toLowerCase() === curTitle) {
          const start = Math.max(0, m.index - 45);
          const end = Math.min(body.length, re.lastIndex + 65);
          const snippet = (start > 0 ? '…' : '') + body.slice(start, end).replace(/\s+/g, ' ').trim() + (end < body.length ? '…' : '');
          results.push({ note: other, snippet });
          break;
        }
      }
    });

    return results;
  },

  _renderBacklinksPanelHtml(outboundRefs, incomingRefs) {
    const esc = NEXUS.UI.escapeHtml;
    const total = outboundRefs.length + incomingRefs.length;

    return `
      <section class="nt-reader-panel panel-backlinks" id="ntBacklinksPanel">
        <div class="nt-panel-head">
          <div style="display:flex;align-items:center;gap:7px;">
            <i data-lucide="network" style="width:17px;height:17px;color:#0f766e;"></i>
            <strong class="text-sm">เอกสารและโน้ตที่เชื่อมโยงถึงกัน (Backlinks)</strong>
            <span class="badge badge-info">${total} จุดเชื่อม</span>
          </div>
        </div>

        ${outboundRefs.length > 0 ? `
          <div>
            <div class="nt-bl-group-title">อ้างถึงจากโน้ตนี้ (Outbound • ${outboundRefs.length})</div>
            <div class="nt-bl-list">
              ${outboundRefs.map((ref, idx) => {
                const isNote = ref.kind === 'note';
                const isVault = ref.kind === 'vault';
                const ico = isNote ? 'notebook-pen' : (isVault ? (ref.item.type === 'image' ? 'image' : (ref.item.type === 'link' ? 'link-2' : 'file-text')) : 'file-plus-2');
                const bg = isNote ? 'rgba(15,118,110,0.12)' : (isVault ? 'rgba(29,78,216,0.12)' : 'rgba(217,119,6,0.12)');
                const col = isNote ? '#0f766e' : (isVault ? '#1d4ed8' : '#b45309');
                const sub = isNote
                  ? `สมุดโน้ต • ${ref.item.category || 'ทั่วไป'}`
                  : (isVault ? `Smart Vault • ${ref.item.category || 'คลังเอกสาร'}` : 'ยังไม่พบโน้ตนี้ — คลิกเพื่อสร้างโน้ตใหม่ทันที');

                return `
                  <button type="button" class="nt-bl-item" data-nt-out-idx="${idx}">
                    <span class="nt-wiki-opt-ico" style="background:${bg};color:${col};">
                      <i data-lucide="${ico}"></i>
                    </span>
                    <div class="nt-wiki-opt-body">
                      <div class="nt-bl-title">${esc(ref.item ? ref.item.title : ref.name)}</div>
                      <div class="nt-bl-snippet">${esc(sub)}</div>
                    </div>
                    <span class="badge ${isNote ? 'badge-muted' : (isVault ? 'badge-navy' : 'badge-warning')}" style="font-size:0.66rem;flex-shrink:0;">
                      ${isNote ? 'เปิดโน้ต' : (isVault ? 'เปิดคลัง' : '+ สร้างใหม่')}
                    </span>
                  </button>
                `;
              }).join('')}
            </div>
          </div>
        ` : ''}

        ${incomingRefs.length > 0 ? `
          <div>
            <div class="nt-bl-group-title">โน้ตอื่นที่อ้างถึงหน้านี้ (Backlinks • ${incomingRefs.length})</div>
            <div class="nt-bl-list">
              ${incomingRefs.map((ref, idx) => `
                <button type="button" class="nt-bl-item" data-nt-in-idx="${idx}">
                  <span class="nt-wiki-opt-ico" style="background:rgba(15,118,110,0.12);color:#0f766e;">
                    <i data-lucide="corner-down-right"></i>
                  </span>
                  <div class="nt-wiki-opt-body">
                    <div class="nt-bl-title">${esc(ref.note.title || 'บันทึกไม่มีชื่อ')}</div>
                    <div class="nt-bl-snippet">${esc(ref.snippet)}</div>
                  </div>
                  <span class="badge badge-muted" style="font-size:0.66rem;flex-shrink:0;">เปิดอ่าน</span>
                </button>
              `).join('')}
            </div>
          </div>
        ` : ''}
      </section>
    `;
  },

  _openWikiResolvedTarget(ref) {
    if (!ref) return;
    if (ref.kind === 'note' && ref.item) {
      this.openNoteReader(ref.item);
      return;
    }
    if (ref.kind === 'vault' && ref.item) {
      NEXUS.UI.closePreview();
      NEXUS.APP.navigate('vault');
      setTimeout(() => {
        if (NEXUS.MOD_VAULT && typeof NEXUS.MOD_VAULT.openItemPreview === 'function') {
          NEXUS.MOD_VAULT.openItemPreview(ref.item);
        }
      }, 80);
      return;
    }
    if (ref.kind === 'missing') {
      if (NEXUS.AUTH.isImpersonating()) {
        return NEXUS.UI.toast(`ยังไม่พบโน้ตหรือเอกสารชื่อ "${ref.name}"`, 'info');
      }
      NEXUS.UI.closePreview();
      this.openEditorModal(null, { prefillTitle: ref.name });
    }
  },

  _bindReaderInteractiveEvents(item, outboundRefs, incomingRefs) {
    const bodyEl = document.getElementById('previewDrawerBody');
    if (!bodyEl) return;

    // 1. ชิป [[...]] กลางเนื้อหา
    bodyEl.querySelectorAll('[data-nt-wikilink-idx]').forEach(btn => {
      btn.addEventListener('click', () => {
        const ref = this._readerLinkTargets[Number(btn.getAttribute('data-nt-wikilink-idx'))];
        this._openWikiResolvedTarget(ref);
      });
    });

    // 2. รายการในกล่อง Backlinks (Outbound & Incoming)
    bodyEl.querySelectorAll('[data-nt-out-idx]').forEach(btn => {
      btn.addEventListener('click', () => {
        const ref = outboundRefs[Number(btn.getAttribute('data-nt-out-idx'))];
        this._openWikiResolvedTarget(ref);
      });
    });

    bodyEl.querySelectorAll('[data-nt-in-idx]').forEach(btn => {
      btn.addEventListener('click', () => {
        const ref = incomingRefs[Number(btn.getAttribute('data-nt-in-idx'))];
        if (ref && ref.note) this.openNoteReader(ref.note);
      });
    });

    // 3. Action Items: ติ๊กถูกซิงก์กลับลงโน้ต
    bodyEl.querySelectorAll('[data-nt-act-toggle]').forEach(chk => {
      chk.addEventListener('change', () => {
        const idx = Number(chk.getAttribute('data-nt-act-toggle'));
        this._toggleActionItemInNote(item, idx, chk.checked);
      });
    });

    // 4. Action Items: โยนรายข้อเข้า Checklist
    bodyEl.querySelectorAll('[data-nt-act-push]').forEach(btn => {
      btn.addEventListener('click', () => {
        const idx = Number(btn.getAttribute('data-nt-act-push'));
        this._pushActionItemsToChecklist(item, [idx], false);
      });
    });

    // 5. Action Items: โยนทั้งหมดเข้า Checklist
    const btnPushAll = document.getElementById('btnNtActPushAll');
    if (btnPushAll) {
      btnPushAll.addEventListener('click', () => {
        const indices = this._readerActionItems
          .map((a, i) => (!a.done && !a.inChecklist ? i : -1))
          .filter(i => i >= 0);
        this._pushActionItemsToChecklist(item, indices, true);
      });
    }

    // 6. Action Items: คัดลอกสรุปส่ง LINE
    const btnCopyLine = document.getElementById('btnNtActCopyLine');
    if (btnCopyLine) {
      btnCopyLine.addEventListener('click', () => this._copyActionItemsForLine(item));
    }

    // 7. Action Items: โยนรายข้อลงนัด Google Calendar
    bodyEl.querySelectorAll('[data-nt-act-cal]').forEach(btn => {
      btn.addEventListener('click', () => {
        const act = this._readerActionItems[Number(btn.getAttribute('data-nt-act-cal'))];
        if (!act) return;
        const targetDate = act.dueDate || this._todayYmd();
        NEXUS.UI.closePreview();
        if (NEXUS.MOD_CALENDAR && typeof NEXUS.MOD_CALENDAR.openEventModal === 'function') {
          NEXUS.MOD_CALENDAR.openEventModal(null, {
            date: targetDate,
            title: act.text,
            description: `รายการติดตามจากสมุดโน้ต: ${item.title || ''}`
          });
        } else {
          NEXUS.APP.navigate('calendar');
        }
      });
    });
  },

  /* ==================== 5. ฟอร์มจด / แก้ไขโน้ต (พร้อมเมนูลอย [[ Backlinks & ปุ่มแทรก [ ]) ==================== */

  openEditorModal(editItem = null, options = {}) {
    if (NEXUS.AUTH.isImpersonating()) {
      return NEXUS.UI.toast('กรุณาออกจากโหมดจำลองมุมมองก่อนจดหรือแก้ไขโน้ต', 'error');
    }

    this._injectNotesV8StylesOnce();

    const isEdit = Boolean(editItem && editItem.id);
    const opts = (options && typeof options === 'object') ? options : {};
    const esc = NEXUS.UI.escapeHtml;
    const categories = this._getAllCategories();

    const curTitle = isEdit ? (editItem.title || '') : (opts.prefillTitle || '');
    const curContent = isEdit ? (editItem.content || '') : (opts.prefillContent || '');
    const curCat = isEdit ? (editItem.category || 'ทั่วไป') : (categories[0] || 'บันทึกงานประจำวัน');
    const curColor = isEdit ? (editItem.color || 'default') : 'navy';
    const curVis = isEdit ? (editItem.visibility || 'owner') : 'owner';
    const curTags = isEdit && Array.isArray(editItem.tags) ? editItem.tags.join(', ') : '';
    const curPinned = isEdit ? Boolean(editItem.pinned) : false;

    const bodyHtml = `
      <form id="ntEditorForm" class="auth-form">
        <div class="form-group">
          <label for="ntTitle">หัวข้อโน้ต</label>
          <input
            type="text"
            id="ntTitle"
            value="${esc(curTitle)}"
            placeholder="เช่น สรุปประชุมคณะทำงาน / รายละเอียดงานที่ต้องติดตาม"
          />
        </div>

        <div class="form-row">
          <div class="form-group">
            <label for="ntCategory">หมวดหมู่ (เลือกเดิมหรือพิมพ์สร้างใหม่ได้)</label>
            <input type="text" id="ntCategory" list="ntCatDatalist" value="${esc(curCat)}" placeholder="เลือกหรือพิมพ์หมวดหมู่" />
            <datalist id="ntCatDatalist">
              ${categories.map(c => `<option value="${esc(c)}"></option>`).join('')}
            </datalist>
          </div>

          <div class="form-group">
            <label for="ntVisibility">การมองเห็น</label>
            <select id="ntVisibility">
              <option value="owner"${curVis === 'owner' ? ' selected' : ''}>ส่วนตัว (เห็นเฉพาะบัญชีของฉัน)</option>
              <option value="shared"${curVis === 'shared' ? ' selected' : ''}>แชร์ทีม (ทุกคนที่เปิดหน้าสมุดโน้ตเห็นได้)</option>
            </select>
          </div>
        </div>

        <!-- แถบเครื่องมือช่วยจด -->
        <div style="display:flex;align-items:center;justify-content:space-between;flex-wrap:wrap;gap:8px;">
          <div style="display:flex;align-items:center;gap:6px;flex-wrap:wrap;">
            <button type="button" id="btnNtInsertWiki" class="btn btn-gold btn-sm" title="พิมพ์ [[ เพื่อเชื่อมโยงโน้ตหรือไฟล์ใน Smart Vault">
              <i data-lucide="link-2"></i> [[ แทรกลิงก์
            </button>
            <button type="button" id="btnNtInsertAction" class="btn btn-outline btn-sm" title="แทรกรายการ [ ] เพื่อดึงเข้า Checklist ได้">
              <i data-lucide="check-square"></i> [ ] แทรกงาน
            </button>
            <button type="button" id="btnNtInsertDate" class="btn btn-outline btn-sm">
              <i data-lucide="calendar"></i> วันที่วันนี้
            </button>
            <button type="button" id="btnNtInsertBullet" class="btn btn-outline btn-sm">
              <i data-lucide="list"></i> ข้อย่อย
            </button>
            <button type="button" id="btnNtInsertMeeting" class="btn btn-outline btn-sm">
              <i data-lucide="file-text"></i> โครงสรุปประชุม
            </button>
          </div>
          <span class="text-xs text-muted" id="ntCharStats">${this._formatContentStats(curContent)}</span>
        </div>

        <div class="form-group nt-editor-wrap">
          <textarea
            id="ntContent"
            class="font-doc"
            rows="11"
            style="font-size:1.05rem;line-height:1.7;min-height:240px;"
            placeholder="พิมพ์รายละเอียดที่นี่... พิมพ์ [[ เพื่อลิงก์โน้ต/ไฟล์ในคลัง หรือขึ้นต้นบรรทัดด้วย [ ] เพื่อดึงเข้า Checklist (กด Ctrl+S บันทึก)"
          >${esc(curContent)}</textarea>

          <!-- เมนูลอยค้นหา [[ Cross-Module Backlinks -->
          <div id="ntWikiPopup" class="nt-wiki-popup hidden">
            <div class="nt-wiki-popup-head">
              <span>เชื่อมโยงข้ามระบบ (สมุดโน้ต + Smart Vault)</span>
              <span>↑↓ เลือก • Enter แทรก • Esc ปิด</span>
            </div>
            <div id="ntWikiPopupList" class="nt-wiki-popup-list"></div>
          </div>
        </div>

        <div class="form-row">
          <div class="form-group">
            <label for="ntTags">แท็กค้นหา (คั่นด้วยเครื่องหมาย ,)</label>
            <input type="text" id="ntTags" value="${esc(curTags)}" placeholder="เช่น ประชุม, เร่งด่วน, ไอเดีย" />
          </div>

          <div class="form-group">
            <label>แถบสีประจำโน้ต</label>
            <div style="display:flex;align-items:center;gap:8px;flex-wrap:wrap;padding-top:4px;" id="ntColorPicker">
              ${Object.keys(this.COLOR_META).map(k => {
                const m = this.COLOR_META[k];
                const active = curColor === k;
                return `
                  <button
                    type="button"
                    data-nt-color="${k}"
                    title="${esc(m.label)}"
                    style="width:28px;height:28px;border-radius:99px;background:${m.dot};border:3px solid ${active ? 'var(--text-primary)' : 'transparent'};padding:0;"
                  ></button>
                `;
              }).join('')}
              <input type="hidden" id="ntColor" value="${esc(curColor)}" />
            </div>
          </div>
        </div>

        <label class="check-chip" style="justify-content:center;">
          <input type="checkbox" id="ntPinned" ${curPinned ? 'checked' : ''} />
          <span>ปักหมุดโน้ตนี้ไว้ด้านบนสุด</span>
        </label>
      </form>
    `;

    const footerHtml = `
      <button type="button" class="btn btn-outline" onclick="NEXUS.UI.closeModal()">ยกเลิก</button>
      <button type="button" id="btnNtSaveForm" class="btn btn-primary">
        <i data-lucide="save"></i> ${isEdit ? 'บันทึกการแก้ไข' : 'บันทึกลง Google Sheets'}
      </button>
    `;

    NEXUS.UI.openModal(
      isEdit ? 'แก้ไขบันทึกในสมุดโน้ต' : 'จดบันทึกใหม่ (Smart Notes)',
      bodyHtml,
      footerHtml,
      { large: true }
    );

    this._bindEditorEvents(isEdit ? editItem : null);
  },

  _bindEditorEvents(editItem) {
    const contentEl = document.getElementById('ntContent');
    const statsEl = document.getElementById('ntCharStats');
    const colorInput = document.getElementById('ntColor');
    const popupEl = document.getElementById('ntWikiPopup');
    const popupListEl = document.getElementById('ntWikiPopupList');
    const excludeNoteId = editItem ? editItem.id : '';

    this._wikiSuggestItems = [];
    this._wikiSuggestActiveIdx = 0;
    this._wikiTriggerRange = null;

    const updateStats = () => {
      if (statsEl && contentEl) statsEl.textContent = this._formatContentStats(contentEl.value);
    };

    const closeWikiPopup = () => {
      if (popupEl) popupEl.classList.add('hidden');
      this._wikiSuggestItems = [];
      this._wikiTriggerRange = null;
    };

    const highlightWikiOption = () => {
      if (!popupListEl) return;
      popupListEl.querySelectorAll('[data-wiki-opt-idx]').forEach(el => {
        const isAct = Number(el.getAttribute('data-wiki-opt-idx')) === this._wikiSuggestActiveIdx;
        el.classList.toggle('is-active', isAct);
        if (isAct && typeof el.scrollIntoView === 'function') {
          el.scrollIntoView({ block: 'nearest' });
        }
      });
    };

    const applyWikiSelection = (item) => {
      if (!contentEl || !this._wikiTriggerRange || !item) return;
      const { start, end } = this._wikiTriggerRange;
      const inserted = `[[${item.title}]]`;
      const before = contentEl.value.slice(0, start);
      let after = contentEl.value.slice(end);
      if (after.startsWith(']]')) after = after.slice(2);

      contentEl.value = before + inserted + after;
      const nextPos = start + inserted.length;
      contentEl.focus();
      contentEl.setSelectionRange(nextPos, nextPos);
      closeWikiPopup();
      updateStats();
    };

    const evaluateWikiTrigger = () => {
      if (!contentEl || !popupEl || !popupListEl) return;
      const pos = contentEl.selectionStart || 0;
      const before = contentEl.value.slice(0, pos);
      const m = before.match(/\[\[([^\[\]\r\n]{0,60})$/);

      if (!m) {
        closeWikiPopup();
        return;
      }

      const query = m[1].trim();
      this._wikiTriggerRange = { start: m.index, end: pos };
      const candidates = this._searchWikiCandidates(query, excludeNoteId);

      this._wikiSuggestItems = candidates;
      this._wikiSuggestActiveIdx = 0;

      const esc = NEXUS.UI.escapeHtml;
      if (candidates.length === 0) {
        popupListEl.innerHTML = `
          <div style="padding:10px 12px;font-size:0.78rem;color:var(--text-muted);">
            ไม่พบโน้ตหรือไฟล์ที่ตรงกับ "<strong>${esc(query)}</strong>" — พิมพ์ปิดด้วย <code>]]</code> เพื่อสร้างลิงก์โน้ตใหม่ได้ทันที
          </div>
        `;
      } else {
        popupListEl.innerHTML = candidates.map((c, idx) => `
          <button type="button" class="nt-wiki-opt ${idx === 0 ? 'is-active' : ''}" data-wiki-opt-idx="${idx}">
            <span class="nt-wiki-opt-ico" style="background:${c.bg};color:${c.color};">
              <i data-lucide="${c.icon}"></i>
            </span>
            <span class="nt-wiki-opt-body">
              <span class="nt-wiki-opt-title">${esc(c.title)}</span>
              <span class="nt-wiki-opt-sub">${esc(c.sub)}</span>
            </span>
            <span class="badge ${c.kind === 'vault' ? 'badge-navy' : 'badge-muted'}" style="font-size:0.66rem;flex-shrink:0;">
              ${c.kind === 'vault' ? 'Smart Vault' : 'สมุดโน้ต'}
            </span>
          </button>
        `).join('');
        if (window.lucide) window.lucide.createIcons({ nodes: [popupListEl] });
      }

      popupEl.classList.remove('hidden');
    };

    const insertAtCursor = (snippet) => {
      if (!contentEl) return;
      const start = contentEl.selectionStart || 0;
      const end = contentEl.selectionEnd || 0;
      contentEl.value = contentEl.value.slice(0, start) + snippet + contentEl.value.slice(end);
      const nextPos = start + snippet.length;
      contentEl.focus();
      contentEl.setSelectionRange(nextPos, nextPos);
      updateStats();
      evaluateWikiTrigger();
    };

    if (popupListEl) {
      popupListEl.addEventListener('mousedown', (e) => {
        if (e.target.closest('[data-wiki-opt-idx]')) e.preventDefault();
      });
      popupListEl.addEventListener('click', (e) => {
        const btn = e.target.closest('[data-wiki-opt-idx]');
        if (!btn) return;
        const chosen = this._wikiSuggestItems[Number(btn.getAttribute('data-wiki-opt-idx'))];
        if (chosen) applyWikiSelection(chosen);
      });
    }

    if (contentEl) {
      contentEl.addEventListener('input', () => {
        updateStats();
        evaluateWikiTrigger();
      });
      contentEl.addEventListener('click', evaluateWikiTrigger);
      contentEl.addEventListener('blur', () => {
        setTimeout(closeWikiPopup, 180);
      });
      contentEl.addEventListener('keydown', (e) => {
        const isPopupOpen = popupEl && !popupEl.classList.contains('hidden');
        if (isPopupOpen) {
          if (e.key === 'ArrowDown' && this._wikiSuggestItems.length > 0) {
            e.preventDefault();
            this._wikiSuggestActiveIdx = (this._wikiSuggestActiveIdx + 1) % this._wikiSuggestItems.length;
            highlightWikiOption();
            return;
          }
          if (e.key === 'ArrowUp' && this._wikiSuggestItems.length > 0) {
            e.preventDefault();
            this._wikiSuggestActiveIdx = (this._wikiSuggestActiveIdx - 1 + this._wikiSuggestItems.length) % this._wikiSuggestItems.length;
            highlightWikiOption();
            return;
          }
          if ((e.key === 'Enter' || e.key === 'Tab') && this._wikiSuggestItems.length > 0) {
            e.preventDefault();
            applyWikiSelection(this._wikiSuggestItems[this._wikiSuggestActiveIdx]);
            return;
          }
          if (e.key === 'Escape') {
            e.preventDefault();
            e.stopPropagation();
            closeWikiPopup();
            return;
          }
        }

        if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 's') {
          e.preventDefault();
          this._submitNoteForm(editItem);
        }
      });
    }

    const btnWiki = document.getElementById('btnNtInsertWiki');
    if (btnWiki) btnWiki.addEventListener('click', () => insertAtCursor('[['));

    const btnAction = document.getElementById('btnNtInsertAction');
    if (btnAction) {
      btnAction.addEventListener('click', () => {
        const prefix = contentEl && contentEl.value && !contentEl.value.slice(0, contentEl.selectionStart).endsWith('\n') ? '\n' : '';
        insertAtCursor(`${prefix}- [ ] `);
      });
    }

    const btnDate = document.getElementById('btnNtInsertDate');
    if (btnDate) {
      btnDate.addEventListener('click', () => {
        const now = new Date();
        const th = now.toLocaleDateString('th-TH', {
          weekday: 'long',
          day: 'numeric',
          month: 'long',
          year: 'numeric'
        });
        insertAtCursor(`📅 ${th}\n`);
      });
    }

    const btnBullet = document.getElementById('btnNtInsertBullet');
    if (btnBullet) {
      btnBullet.addEventListener('click', () => insertAtCursor('\n- '));
    }

    const btnMeeting = document.getElementById('btnNtInsertMeeting');
    if (btnMeeting) {
      btnMeeting.addEventListener('click', () => {
        const today = new Date().toLocaleDateString('th-TH', { day: 'numeric', month: 'long', year: 'numeric' });
        const tpl = [
          `📌 หัวข้อประชุม: `,
          `📅 วันที่: ${today} เวลา:  น.`,
          `👥 ผู้เข้าร่วม: `,
          ``,
          `1. ประเด็นสำคัญ`,
          `- `,
          ``,
          `2. มติที่ประชุม / สิ่งที่ต้องดำเนินการต่อ`,
          `- [ ] `
        ].join('\n');
        insertAtCursor((contentEl && contentEl.value.trim() ? '\n\n' : '') + tpl);
      });
    }

    document.querySelectorAll('#ntColorPicker [data-nt-color]').forEach(btn => {
      btn.addEventListener('click', () => {
        const c = btn.getAttribute('data-nt-color') || 'default';
        if (colorInput) colorInput.value = c;
        document.querySelectorAll('#ntColorPicker [data-nt-color]').forEach(b => {
          b.style.borderColor = b === btn ? 'var(--text-primary)' : 'transparent';
        });
      });
    });

    const btnSave = document.getElementById('btnNtSaveForm');
    if (btnSave) {
      btnSave.addEventListener('click', () => this._submitNoteForm(editItem));
    }
  },

  _searchWikiCandidates(rawQuery, excludeNoteId) {
    const q = String(rawQuery || '').trim().toLowerCase();
    const out = [];

    // 1. ค้นใน Smart Notes
    this._items.forEach(n => {
      if (!n || n.id === excludeNoteId) return;
      const title = String(n.title || '').trim();
      if (!title) return;
      const hay = [title, n.category, Array.isArray(n.tags) ? n.tags.join(' ') : ''].join(' ').toLowerCase();
      if (!q || hay.includes(q)) {
        out.push({
          kind: 'note',
          title,
          sub: `${n.category || 'สมุดโน้ต'} • อัปเดต ${NEXUS.UI.formatDateTH(n.updatedAt)}`,
          icon: 'notebook-pen',
          bg: 'rgba(15, 118, 110, 0.12)',
          color: '#0f766e',
          score: q && title.toLowerCase().startsWith(q) ? 3 : 2
        });
      }
    });

    // 2. ค้นใน Smart Vault
    if (NEXUS.RBAC && NEXUS.RBAC.canAccessApp('vault') && Array.isArray(NEXUS.STATE.vaultItems)) {
      NEXUS.STATE.vaultItems.forEach(v => {
        if (!v || String(v.isPersonal).toLowerCase() === 'true') return;
        const title = String(v.title || '').trim();
        if (!title) return;
        const hay = [title, v.category, v.summary, Array.isArray(v.tags) ? v.tags.join(' ') : v.tags].join(' ').toLowerCase();
        if (!q || hay.includes(q)) {
          const ico = v.type === 'image' ? 'image' : (v.type === 'link' ? 'link-2' : 'file-text');
          out.push({
            kind: 'vault',
            title,
            sub: `${v.category || 'คลังเอกสาร'} • ${v.type === 'link' ? 'ลิงก์' : (v.type === 'image' ? 'รูปภาพ' : 'เอกสาร')}`,
            icon: ico,
            bg: 'rgba(29, 78, 216, 0.12)',
            color: '#1d4ed8',
            score: q && title.toLowerCase().startsWith(q) ? 2.5 : 1.5
          });
        }
      });
    }

    out.sort((a, b) => b.score - a.score);
    return out.slice(0, 12);
  },

  async _submitNoteForm(editItem) {
    const isEdit = Boolean(editItem && editItem.id);
    const title = (document.getElementById('ntTitle').value || '').trim();
    const content = document.getElementById('ntContent').value || '';
    const category = (document.getElementById('ntCategory').value || 'ทั่วไป').trim() || 'ทั่วไป';
    const visibility = document.getElementById('ntVisibility').value || 'owner';
    const color = document.getElementById('ntColor').value || 'default';
    const tagsRaw = (document.getElementById('ntTags').value || '').trim();
    const pinned = Boolean(document.getElementById('ntPinned').checked);

    if (!title && !content.trim()) {
      return NEXUS.UI.toast('กรุณากรอกหัวข้อหรือเนื้อหาอย่างน้อย 1 ช่อง', 'error');
    }

    try {
      NEXUS.UI.showLoading(isEdit ? 'กำลังบันทึกการแก้ไขโน้ต...' : 'กำลังบันทึกโน้ตลง Google Sheets...');
      const res = await NEXUS.API.call('notes_save', {
        id: isEdit ? editItem.id : '',
        title,
        content,
        category,
        color,
        tags: tagsRaw.split(',').map(t => t.trim()).filter(Boolean),
        pinned,
        visibility
      });

      if (res.item) {
        const idx = this._items.findIndex(x => x.id === res.item.id);
        if (idx >= 0) this._items[idx] = res.item;
        else this._items.unshift(res.item);
        this._sortItems();
        NEXUS.STATE.notesItems = this._items;
        if (NEXUS.APP && NEXUS.APP.saveLocalCache) NEXUS.APP.saveLocalCache();
      }

      NEXUS.UI.closeModal();
      this.render();
      NEXUS.UI.toast(isEdit ? 'บันทึกการแก้ไขเรียบร้อยแล้ว' : 'บันทึกโน้ตใหม่เรียบร้อยแล้ว', 'success');
    } catch (err) {
      NEXUS.UI.toast(err.message || 'บันทึกโน้ตไม่สำเร็จ', 'error');
    } finally {
      NEXUS.UI.hideLoading();
    }
  },

  /* ==================== 6. Toggle Pin, Delete & Export ==================== */

  async _togglePin(item) {
    try {
      NEXUS.UI.showLoading('กำลังอัปเดตสถานะปักหมุด...');
      const nextPinned = !item.pinned;
      const res = await NEXUS.API.call('notes_toggle_pin', { id: item.id, pinned: nextPinned });
      item.pinned = nextPinned;
      if (res.updatedAt) item.updatedAt = res.updatedAt;
      this._sortItems();
      NEXUS.STATE.notesItems = this._items;
      if (NEXUS.APP && NEXUS.APP.saveLocalCache) NEXUS.APP.saveLocalCache();
      if (NEXUS.STATE.activeTab === 'notes') this.render();
      NEXUS.UI.toast(nextPinned ? 'ปักหมุดโน้ตไว้ด้านบนแล้ว' : 'ยกเลิกปักหมุดแล้ว', 'success');
    } catch (err) {
      NEXUS.UI.toast(err.message || 'อัปเดตปักหมุดไม่สำเร็จ', 'error');
    } finally {
      NEXUS.UI.hideLoading();
    }
  },

  _confirmDelete(item) {
    const esc = NEXUS.UI.escapeHtml;
    const bodyHtml = `
      <p>ต้องการลบโน้ต <strong>"${esc(item.title || 'บันทึกไม่มีชื่อ')}"</strong> ออกจากสมุดโน้ตใช่หรือไม่?</p>
      <p class="text-xs text-muted" style="margin-top:6px;">ข้อมูลจะถูกลบออกจากแท็บ Smart_Notes ใน Google Sheets ถาวร</p>
    `;
    const footerHtml = `
      <button type="button" class="btn btn-outline" onclick="NEXUS.UI.closeModal()">ยกเลิก</button>
      <button type="button" id="btnNtConfirmDel" class="btn btn-maroon">
        <i data-lucide="trash-2"></i> ยืนยันการลบ
      </button>
    `;

    NEXUS.UI.openModal('ยืนยันการลบโน้ต', bodyHtml, footerHtml);

    const btn = document.getElementById('btnNtConfirmDel');
    if (btn) {
      btn.addEventListener('click', async () => {
        try {
          NEXUS.UI.showLoading('กำลังลบโน้ต...');
          await NEXUS.API.call('notes_delete', { id: item.id });
          this._items = this._items.filter(x => x.id !== item.id);
          NEXUS.STATE.notesItems = this._items;
          if (NEXUS.APP && NEXUS.APP.saveLocalCache) NEXUS.APP.saveLocalCache();
          NEXUS.UI.closeModal();
          NEXUS.UI.closePreview();
          this.render();
          NEXUS.UI.toast('ลบโน้ตเรียบร้อยแล้ว', 'success');
        } catch (err) {
          NEXUS.UI.toast(err.message || 'ลบโน้ตไม่สำเร็จ', 'error');
        } finally {
          NEXUS.UI.hideLoading();
        }
      });
    }
  },

  _downloadNoteTxt(item) {
    const content = [
      item.title || 'บันทึกไม่มีชื่อ',
      `หมวดหมู่: ${item.category || 'ทั่วไป'} | อัปเดต: ${NEXUS.UI.formatDateTimeTH(item.updatedAt)}`,
      '----------------------------------------',
      item.content || ''
    ].join('\n');

    const blob = new Blob(['\uFEFF' + content], { type: 'text/plain;charset=utf-8;' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `${(item.title || 'note').replace(/[^\wก-๙-]+/g, '_').slice(0, 40)}.txt`;
    a.click();
    setTimeout(() => URL.revokeObjectURL(url), 1000);
    NEXUS.UI.toast('ดาวน์โหลดไฟล์โน้ต (.txt) เรียบร้อย', 'success');
  },

  /* ==================== 7. Event Binding & Helpers ==================== */

  _bindEvents(container) {
    const btnSync = container.querySelector('#btnNtSync');
    const btnRetry = container.querySelector('#btnNtRetry');
    const btnAdd = container.querySelector('#btnNtAdd');

    if (btnSync) btnSync.addEventListener('click', () => this.loadNotes(false));
    if (btnRetry) btnRetry.addEventListener('click', () => this.loadNotes(false));
    if (btnAdd) btnAdd.addEventListener('click', () => this.openEditorModal(null));

    const searchInput = container.querySelector('#ntSearchInput');
    if (searchInput) {
      searchInput.addEventListener('input', e => {
        this._searchQuery = String(e.target.value || '').trim();
        this._refreshCollectionOnly();
      });
    }

    container.querySelectorAll('[data-nt-scope]').forEach(btn => {
      btn.addEventListener('click', () => {
        this._filterScope = btn.getAttribute('data-nt-scope') || 'all';
        container.querySelectorAll('[data-nt-scope]').forEach(b => {
          b.classList.toggle('active', b.getAttribute('data-nt-scope') === this._filterScope);
        });
        this._refreshCollectionOnly();
      });
    });

    container.querySelectorAll('[data-nt-view]').forEach(btn => {
      btn.addEventListener('click', () => {
        this._viewMode = btn.getAttribute('data-nt-view') || 'grid';
        container.querySelectorAll('[data-nt-view]').forEach(b => {
          b.classList.toggle('active', b.getAttribute('data-nt-view') === this._viewMode);
        });
        this._refreshCollectionOnly();
      });
    });

    container.querySelectorAll('[data-nt-cat]').forEach(pill => {
      pill.addEventListener('click', () => {
        this._filterCategory = pill.getAttribute('data-nt-cat') || 'all';
        container.querySelectorAll('[data-nt-cat]').forEach(p => {
          p.classList.toggle('active', p.getAttribute('data-nt-cat') === this._filterCategory);
        });
        this._refreshCollectionOnly();
      });
    });
  },

  _bindCollectionEvents(scopeEl) {
    const btnReset = scopeEl.querySelector('#btnNtResetFilter');
    if (btnReset) {
      btnReset.addEventListener('click', () => {
        this._searchQuery = '';
        this._filterCategory = 'all';
        this._filterScope = 'all';
        this.render();
      });
    }

    const btnEmptyAdd = scopeEl.querySelector('#btnNtEmptyAdd');
    if (btnEmptyAdd) btnEmptyAdd.addEventListener('click', () => this.openEditorModal(null));

    scopeEl.querySelectorAll('[data-nt-open]').forEach(el => {
      el.addEventListener('click', () => {
        const item = this._findById(el.getAttribute('data-nt-open'));
        if (item) this.openNoteReader(item);
      });
    });

    scopeEl.querySelectorAll('[data-nt-copy]').forEach(btn => {
      btn.addEventListener('click', e => {
        e.stopPropagation();
        const item = this._findById(btn.getAttribute('data-nt-copy'));
        if (item) NEXUS.UI.copyText(`${item.title}\n\n${item.content || ''}`.trim(), 'คัดลอกเนื้อหาโน้ตแล้ว');
      });
    });

    scopeEl.querySelectorAll('[data-nt-pin]').forEach(btn => {
      btn.addEventListener('click', e => {
        e.stopPropagation();
        const item = this._findById(btn.getAttribute('data-nt-pin'));
        if (item) this._togglePin(item);
      });
    });

    scopeEl.querySelectorAll('[data-nt-edit]').forEach(btn => {
      btn.addEventListener('click', e => {
        e.stopPropagation();
        const item = this._findById(btn.getAttribute('data-nt-edit'));
        if (item) this.openEditorModal(item);
      });
    });

    scopeEl.querySelectorAll('[data-nt-del]').forEach(btn => {
      btn.addEventListener('click', e => {
        e.stopPropagation();
        const item = this._findById(btn.getAttribute('data-nt-del'));
        if (item) this._confirmDelete(item);
      });
    });
  },

  _parseTaskShortcuts(rawInput) {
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
    return { text, priority, dueDate };
  },

  _getCurrentChecklist() {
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
        const u = NEXUS.AUTH && NEXUS.AUTH.getActiveUser ? NEXUS.AUTH.getActiveUser() : null;
        const cached = localStorage.getItem('nexus_checklist_' + (u && u.userId ? u.userId : 'default'));
        if (cached) {
          const parsed = JSON.parse(cached);
          if (Array.isArray(parsed)) arr = parsed;
        }
      } catch (e) {}
    }
    return arr;
  },

  _normalizeComparableText(str) {
    return String(str || '').trim().toLowerCase().replace(/\s+/g, ' ');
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

  _formatShortYmdTH(ymd) {
    const m = String(ymd || '').match(/^(\d{4})-(\d{2})-(\d{2})/);
    if (!m) return ymd;
    return `${Number(m[3])} ${this.TH_MONTHS_SHORT[Number(m[2]) - 1]} ${Number(m[1]) + 543}`;
  },

  _getFilteredItems() {
    const q = this._searchQuery.toLowerCase();
    return this._items.filter(it => {
      if (this._filterCategory !== 'all' && (it.category || 'ทั่วไป') !== this._filterCategory) return false;
      if (this._filterScope === 'pinned' && !it.pinned) return false;
      if (this._filterScope === 'owner' && it.visibility === 'shared') return false;
      if (this._filterScope === 'shared' && it.visibility !== 'shared') return false;
      if (q) {
        const hay = [it.title, it.content, it.category, (it.tags || []).join(' '), it.ownerName].join(' ').toLowerCase();
        if (!hay.includes(q)) return false;
      }
      return true;
    });
  },

  _getAllCategories() {
    const set = new Set(this.DEFAULT_CATEGORIES);
    this._items.forEach(it => {
      if (it && it.category) set.add(it.category);
    });
    return Array.from(set);
  },

  _canManageNote(item) {
    const u = NEXUS.AUTH.getActiveUser();
    if (!u || !item) return false;
    if (!item.ownerId || item.ownerId === u.userId) return true;
    return u.rolePreset === 'admin' && item.visibility === 'shared';
  },

  _findById(id) {
    return this._items.find(x => x.id === id) || null;
  },

  _sortItems() {
    this._items.sort((a, b) => {
      if (Boolean(a.pinned) !== Boolean(b.pinned)) return a.pinned ? -1 : 1;
      return String(b.updatedAt || '').localeCompare(String(a.updatedAt || ''));
    });
  },

  _makeExcerpt(text, maxLen = 180) {
    const clean = String(text || '').trim();
    if (clean.length <= maxLen) return clean;
    return clean.slice(0, maxLen).trim() + '…';
  },

  _formatContentStats(text) {
    const s = String(text || '');
    const lines = s.trim() ? s.split(/\r?\n/).length : 0;
    return `${s.length.toLocaleString('th-TH')} ตัวอักษร • ${lines} บรรทัด`;
  }
};
