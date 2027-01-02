/**
 * js/05_mod_portfolio.js
 * โมดูลแฟ้มประวัติและผลงาน (Portfolio / Career Dossier)
 * เชื่อมต่อ API หลังบ้าน: portfolio_list, portfolio_upload, portfolio_create, portfolio_update, portfolio_delete
 */
window.NEXUS = window.NEXUS || {};

NEXUS.MOD_PORTFOLIO = {
  _searchQuery: '',
  _filterCategory: 'all',
  _viewMode: 'card', // 'card' | 'timeline'

  // สถานะสื่อชั่วคราวขณะเปิดฟอร์มเพิ่ม/แก้ไข
  _draftImages: [],  // [{ isNew: false, ...driveObj } | { isNew: true, file, previewBlobUrl }]
  _draftFiles: [],   // [{ isNew: false, ...driveObj } | { isNew: true, file }]
  _draftLinks: [],   // [{ label, url }]

  DEFAULT_CATEGORIES: [
    'ภารกิจ/โครงการ',
    'อบรม/สัมมนา',
    'วิทยากร/นำเสนอ',
    'พัฒนาระบบ/นวัตกรรม',
    'รางวัล/คำชมเชย',
    'คำสั่งแต่งตั้ง/คณะทำงาน'
  ],

  /**
   * เรนเดอร์หน้าแฟ้มประวัติทั้งหมดลงใน container
   */
  render(container) {
    const el = container || document.getElementById('mainContent');
    if (!el) return;

    this._searchQuery = String(NEXUS.STATE.globalSearchQuery || '').trim();
    const esc = NEXUS.UI.escapeHtml;
    const allItems = this._getItems();
    const filtered = this._getFilteredItems();
    const canCreate = NEXUS.RBAC.can('portfolio', 'create');
    const canPrint = NEXUS.RBAC.can('portfolio', 'print_a4');

    el.innerHTML = `
      <div class="section-header">
        <div class="section-title">
          <i data-lucide="award"></i>
          <span>แฟ้มประวัติและผลงาน (Career Dossier)</span>
          <span class="badge badge-gold" id="portfolioCountBadge">${filtered.length} รายการ</span>
        </div>
        <div class="section-actions">
          ${canPrint ? `
            <button type="button" id="btnPortPrintAll" class="btn btn-outline btn-sm" ${filtered.length === 0 ? 'disabled' : ''}>
              <i data-lucide="printer"></i> พิมพ์ A4 (${filtered.length})
            </button>
          ` : ''}
          ${canCreate ? `
            <button type="button" id="btnPortAdd" class="btn btn-primary btn-sm">
              <i data-lucide="plus"></i> บันทึกผลงานใหม่
            </button>
          ` : ''}
        </div>
      </div>

      <!-- แถบค้นหา + ปุ่มสลับมุมมอง การ์ด / ไทม์ไลน์ + แคปซูลหมวดหมู่ -->
      <div class="card" style="padding:14px 16px;margin-bottom:16px;">
        <div class="vault-toolbar" style="margin-bottom:12px;">
          <div class="input-with-icon" style="flex:1;min-width:220px;">
            <i data-lucide="search"></i>
            <input
              type="search"
              id="portSearchInput"
              class="form-control"
              value="${esc(this._searchQuery)}"
              placeholder="ค้นหาชื่อเรื่อง, วันที่ พ.ศ., สถานที่ หรือรายละเอียดผลงาน..."
            />
          </div>

          <div class="tabs-bar" id="portViewTabs">
            <button type="button" class="tab-btn ${this._viewMode === 'card' ? 'active' : ''}" data-view="card">
              <i data-lucide="layout-grid"></i> การ์ด
            </button>
            <button type="button" class="tab-btn ${this._viewMode === 'timeline' ? 'active' : ''}" data-view="timeline">
              <i data-lucide="git-commit-vertical"></i> ไทม์ไลน์
            </button>
          </div>
        </div>

        <div class="filter-pills" id="portCategoryPills" style="margin-bottom:0;">
          ${this._renderCategoryPillsHtml(allItems)}
        </div>
      </div>

      <!-- พื้นที่แสดงรายการแฟ้มประวัติ -->
      <div id="portfolioListWrap">${this._renderListHtml()}</div>
    `;

    this._bindMainEvents(el);
    this._bindListEvents(el);
    if (window.lucide) window.lucide.createIcons();
  },

  /**
   * รับคำค้นหาจากช่อง Global Search ด้านบนหรือช่องค้นหาในโมดูลโดยไม่เสียโฟกัส
   */
  setSearch(query) {
    this._searchQuery = String(query || '').trim();
    NEXUS.STATE.globalSearchQuery = this._searchQuery;

    const localInput = document.getElementById('portSearchInput');
    if (localInput && document.activeElement !== localInput) {
      localInput.value = this._searchQuery;
    }

    const headerInput = document.getElementById('globalSearchInput');
    if (headerInput && document.activeElement !== headerInput) {
      headerInput.value = this._searchQuery;
    }

    this._refreshListOnly();
  },

  /* ==================== 1. Rendering: Pills, Card View & Timeline View ==================== */

  _renderCategoryPillsHtml(allItems) {
    const esc = NEXUS.UI.escapeHtml;
    const catMap = new Map();
    this.DEFAULT_CATEGORIES.forEach(c => catMap.set(c, 0));
    allItems.forEach(it => {
      const c = it.category || 'ภารกิจ/โครงการ';
      catMap.set(c, (catMap.get(c) || 0) + 1);
    });

    const pills = [
      `<button type="button" class="filter-pill ${this._filterCategory === 'all' ? 'active' : ''}" data-port-cat="all">ทั้งหมด (${allItems.length})</button>`
    ];

    catMap.forEach((count, cat) => {
      if (count > 0 || this.DEFAULT_CATEGORIES.includes(cat)) {
        pills.push(`
          <button type="button" class="filter-pill ${this._filterCategory === cat ? 'active' : ''}" data-port-cat="${esc(cat)}">
            ${esc(cat)} (${count})
          </button>
        `);
      }
    });

    return pills.join('');
  },

  _renderListHtml() {
    const esc = NEXUS.UI.escapeHtml;
    const filtered = this._getFilteredItems();
    const canCreate = NEXUS.RBAC.can('portfolio', 'create');

    const countBadge = document.getElementById('portfolioCountBadge');
    if (countBadge) countBadge.textContent = filtered.length + ' รายการ';

    const btnPrintAll = document.getElementById('btnPortPrintAll');
    if (btnPrintAll) {
      btnPrintAll.disabled = filtered.length === 0;
      btnPrintAll.innerHTML = `<i data-lucide="printer"></i> พิมพ์ A4 (${filtered.length})`;
      if (window.lucide) window.lucide.createIcons({ nodes: [btnPrintAll] });
    }

    if (filtered.length === 0) {
      return `
        <div class="empty-state">
          <i data-lucide="book-open"></i>
          <h3 style="margin-bottom:6px;">ยังไม่มีรายการแฟ้มประวัติที่ตรงกับเงื่อนไข</h3>
          <p class="text-sm text-muted" style="margin-bottom:14px;">เก็บประวัติภารกิจ การอบรม คำสั่งแต่งตั้ง พร้อมรูปภาพ ลิงก์ และไฟล์แนบเพื่อสั่งพิมพ์เป็นเล่ม A4 ได้ทันที</p>
          <div style="display:flex;justify-content:center;gap:8px;flex-wrap:wrap;">
            ${(this._searchQuery || this._filterCategory !== 'all') ? `
              <button type="button" id="btnPortResetFilters" class="btn btn-outline btn-sm">
                <i data-lucide="rotate-ccw"></i> ล้างตัวกรอง
              </button>
            ` : ''}
            ${canCreate ? `
              <button type="button" id="btnPortEmptyAdd" class="btn btn-primary btn-sm">
                <i data-lucide="plus"></i> บันทึกผลงานแรก
              </button>
            ` : ''}
          </div>
        </div>
      `;
    }

    if (this._viewMode === 'timeline') {
      return this._renderTimelineHtml(filtered, esc);
    }
    return this._renderCardsHtml(filtered, esc);
  },

  _renderCardsHtml(items, esc) {
    const canEdit = NEXUS.RBAC.can('portfolio', 'edit');
    const canDelete = NEXUS.RBAC.can('portfolio', 'delete');
    const canPrint = NEXUS.RBAC.can('portfolio', 'print_a4');

    return `
      <div class="portfolio-grid">
        ${items.map(it => {
          const imgs = Array.isArray(it.images) ? it.images : [];
          const links = Array.isArray(it.links) ? it.links : [];
          const files = Array.isArray(it.files) ? it.files : [];
          const cover = imgs.length > 0 ? (imgs[0].thumbUrl || imgs[0].previewUrl) : '';

          return `
            <article class="portfolio-card card-interactive" data-port-open="${esc(it.id)}">
              <div class="portfolio-cover">
                ${cover
                  ? `<img src="${esc(cover)}" alt="${esc(it.title)}" loading="lazy" />`
                  : `<i data-lucide="award" style="width:42px;height:42px;opacity:0.32;"></i>`
                }
                <span class="badge badge-gold portfolio-cover-badge">${esc(it.category || 'ผลงาน')}</span>
                ${imgs.length > 1 ? `
                  <span class="badge" style="position:absolute;bottom:10px;right:10px;background:rgba(8,21,41,0.78);color:#fff;">
                    <i data-lucide="images" style="width:12px;height:12px;"></i> ${imgs.length} รูป
                  </span>
                ` : ''}
              </div>

              <div class="portfolio-body">
                <h3 class="vault-card-title">${esc(it.title)}</h3>

                <div class="portfolio-meta">
                  <span><i data-lucide="calendar"></i> ${esc(it.eventDateTH || 'ไม่ระบุวันที่')}</span>
                  ${it.location ? `<span><i data-lucide="map-pin"></i> ${esc(it.location)}</span>` : ''}
                </div>

                ${it.detail ? `<p class="vault-card-summary" style="margin-top:2px;">${esc(it.detail)}</p>` : ''}

                <div class="vault-card-foot">
                  <div style="display:flex;align-items:center;gap:6px;flex-wrap:wrap;">
                    ${imgs.length > 0 ? `<span class="tag-chip">รูป ${imgs.length}</span>` : ''}
                    ${files.length > 0 ? `<span class="tag-chip">ไฟล์ ${files.length}</span>` : ''}
                    ${links.length > 0 ? `<span class="tag-chip">ลิงก์ ${links.length}</span>` : ''}
                    ${imgs.length === 0 && files.length === 0 && links.length === 0 ? `<span class="text-xs text-muted">บันทึกข้อความ</span>` : ''}
                  </div>

                  <div style="display:flex;align-items:center;gap:4px;">
                    ${canPrint ? `
                      <button type="button" class="btn-icon-sm" data-port-print="${esc(it.id)}" title="พิมพ์หน้านี้เป็น A4">
                        <i data-lucide="printer"></i>
                      </button>
                    ` : ''}
                    ${canEdit ? `
                      <button type="button" class="btn-icon-sm" data-port-edit="${esc(it.id)}" title="แก้ไขรายการ">
                        <i data-lucide="pencil"></i>
                      </button>
                    ` : ''}
                    ${canDelete ? `
                      <button type="button" class="btn-icon-sm" data-port-delete="${esc(it.id)}" title="ลบรายการ" style="color:var(--danger);">
                        <i data-lucide="trash-2"></i>
                      </button>
                    ` : ''}
                  </div>
                </div>
              </div>
            </article>
          `;
        }).join('')}
      </div>
    `;
  },

  _renderTimelineHtml(items, esc) {
    const canEdit = NEXUS.RBAC.can('portfolio', 'edit');
    const canDelete = NEXUS.RBAC.can('portfolio', 'delete');
    const canPrint = NEXUS.RBAC.can('portfolio', 'print_a4');

    return `
      <div class="timeline-list">
        ${items.map(it => {
          const imgs = Array.isArray(it.images) ? it.images : [];
          const links = Array.isArray(it.links) ? it.links : [];
          const files = Array.isArray(it.files) ? it.files : [];

          return `
            <article class="card card-interactive timeline-item" data-port-open="${esc(it.id)}">
              <div style="display:flex;align-items:flex-start;justify-content:space-between;gap:12px;flex-wrap:wrap;margin-bottom:8px;">
                <div style="display:flex;align-items:center;gap:8px;flex-wrap:wrap;">
                  <span class="badge badge-navy">${esc(it.eventDateTH || 'ไม่ระบุวันที่')}</span>
                  <span class="badge badge-gold">${esc(it.category || 'ผลงาน')}</span>
                  ${it.location ? `<span class="text-xs text-muted">📍 ${esc(it.location)}</span>` : ''}
                </div>

                <div style="display:flex;align-items:center;gap:4px;">
                  ${canPrint ? `
                    <button type="button" class="btn-icon-sm" data-port-print="${esc(it.id)}" title="พิมพ์ A4">
                      <i data-lucide="printer"></i>
                    </button>
                  ` : ''}
                  ${canEdit ? `
                    <button type="button" class="btn-icon-sm" data-port-edit="${esc(it.id)}" title="แก้ไข">
                      <i data-lucide="pencil"></i>
                    </button>
                  ` : ''}
                  ${canDelete ? `
                    <button type="button" class="btn-icon-sm" data-port-delete="${esc(it.id)}" title="ลบ" style="color:var(--danger);">
                      <i data-lucide="trash-2"></i>
                    </button>
                  ` : ''}
                </div>
              </div>

              <h3 style="font-size:1.04rem;margin-bottom:6px;">${esc(it.title)}</h3>
              ${it.detail ? `<p class="text-sm text-muted" style="white-space:pre-line;margin-bottom:10px;">${esc(it.detail.length > 220 ? it.detail.slice(0, 220) + '...' : it.detail)}</p>` : ''}

              ${imgs.length > 0 ? `
                <div class="media-gallery-grid" style="grid-template-columns:repeat(auto-fill,minmax(88px,1fr));max-width:460px;margin-bottom:10px;">
                  ${imgs.slice(0, 4).map(img => `
                    <div class="media-thumb">
                      <img src="${esc(img.thumbUrl || img.previewUrl)}" alt="${esc(it.title)}" loading="lazy" />
                    </div>
                  `).join('')}
                </div>
              ` : ''}

              <div class="tag-list">
                <span class="tag-chip">รูปภาพ ${imgs.length}</span>
                <span class="tag-chip">ไฟล์แนบ ${files.length}</span>
                <span class="tag-chip">ลิงก์ ${links.length}</span>
              </div>
            </article>
          `;
        }).join('')}
      </div>
    `;
  },

  _refreshListOnly() {
    const wrap = document.getElementById('portfolioListWrap');
    if (!wrap) return;
    wrap.innerHTML = this._renderListHtml();
    this._bindListEvents(wrap);
    if (window.lucide) window.lucide.createIcons({ nodes: [wrap] });
  },

  /* ==================== 2. Event Binding ==================== */

  _bindMainEvents(container) {
    const btnAdd = container.querySelector('#btnPortAdd');
    if (btnAdd) btnAdd.addEventListener('click', () => this.openFormModal(null));

    const btnPrintAll = container.querySelector('#btnPortPrintAll');
    if (btnPrintAll) {
      btnPrintAll.addEventListener('click', () => {
        const list = this._getFilteredItems();
        const suffix = this._filterCategory !== 'all' ? `หมวดหมู่: ${this._filterCategory}` : 'รวมผลงานทั้งหมด';
        this.printPortfolio(list, suffix);
      });
    }

    const searchInput = container.querySelector('#portSearchInput');
    if (searchInput) {
      searchInput.addEventListener('input', (e) => this.setSearch(e.target.value));
    }

    container.querySelectorAll('#portViewTabs [data-view]').forEach(btn => {
      btn.addEventListener('click', () => {
        this._viewMode = btn.getAttribute('data-view') || 'card';
        container.querySelectorAll('#portViewTabs [data-view]').forEach(b => {
          b.classList.toggle('active', b.getAttribute('data-view') === this._viewMode);
        });
        this._refreshListOnly();
      });
    });

    container.querySelectorAll('[data-port-cat]').forEach(pill => {
      pill.addEventListener('click', () => {
        this._filterCategory = pill.getAttribute('data-port-cat') || 'all';
        container.querySelectorAll('[data-port-cat]').forEach(p => {
          p.classList.toggle('active', p.getAttribute('data-port-cat') === this._filterCategory);
        });
        this._refreshListOnly();
      });
    });
  },

  _bindListEvents(scopeEl) {
    const btnReset = scopeEl.querySelector('#btnPortResetFilters');
    if (btnReset) {
      btnReset.addEventListener('click', () => {
        this._searchQuery = '';
        NEXUS.STATE.globalSearchQuery = '';
        this._filterCategory = 'all';
        const headerInput = document.getElementById('globalSearchInput');
        if (headerInput) headerInput.value = '';
        this.render();
      });
    }

    const btnEmptyAdd = scopeEl.querySelector('#btnPortEmptyAdd');
    if (btnEmptyAdd) btnEmptyAdd.addEventListener('click', () => this.openFormModal(null));

    scopeEl.querySelectorAll('[data-port-open]').forEach(card => {
      card.addEventListener('click', () => {
        const item = this._findById(card.getAttribute('data-port-open'));
        if (item) this.openDetailModal(item);
      });
    });

    scopeEl.querySelectorAll('[data-port-print]').forEach(btn => {
      btn.addEventListener('click', (e) => {
        e.stopPropagation();
        const item = this._findById(btn.getAttribute('data-port-print'));
        if (item) this.printPortfolio([item], item.title);
      });
    });

    scopeEl.querySelectorAll('[data-port-edit]').forEach(btn => {
      btn.addEventListener('click', (e) => {
        e.stopPropagation();
        const item = this._findById(btn.getAttribute('data-port-edit'));
        if (item) this.openFormModal(item);
      });
    });

    scopeEl.querySelectorAll('[data-port-delete]').forEach(btn => {
      btn.addEventListener('click', (e) => {
        e.stopPropagation();
        const item = this._findById(btn.getAttribute('data-port-delete'));
        if (item) this._confirmDelete(item);
      });
    });
  },

  /* ==================== 3. Detail Modal (รูปภาพซูมได้ + ลิงก์ + พรีวิวไฟล์แนบ) ==================== */

  openDetailModal(item) {
    if (!item) return;
    const esc = NEXUS.UI.escapeHtml;
    const imgs = Array.isArray(item.images) ? item.images : [];
    const links = Array.isArray(item.links) ? item.links : [];
    const files = Array.isArray(item.files) ? item.files : [];

    const canEdit = NEXUS.RBAC.can('portfolio', 'edit');
    const canDelete = NEXUS.RBAC.can('portfolio', 'delete');
    const canPrint = NEXUS.RBAC.can('portfolio', 'print_a4');

    const bodyHtml = `
      <div style="display:flex;align-items:center;gap:8px;flex-wrap:wrap;">
        <span class="badge badge-gold">${esc(item.category || 'ผลงาน')}</span>
        <span class="badge badge-navy"><i data-lucide="calendar" style="width:13px;height:13px;"></i> ${esc(item.eventDateTH || 'ไม่ระบุวันที่')}</span>
        ${item.location ? `<span class="badge badge-muted"><i data-lucide="map-pin" style="width:13px;height:13px;"></i> ${esc(item.location)}</span>` : ''}
      </div>

      <!-- รายละเอียด -->
      <div class="reader-card" style="background:var(--bg-surface);">
        <strong class="text-sm" style="color:var(--text-muted);">รายละเอียดการปฏิบัติงาน / ผลงาน</strong>
        <div class="font-doc" style="font-size:1.05rem;line-height:1.7;white-space:pre-wrap;">${esc(item.detail || 'ไม่มีรายละเอียดเพิ่มเติม')}</div>
      </div>

      <!-- แกลเลอรีรูปภาพ -->
      ${imgs.length > 0 ? `
        <div>
          <div class="text-sm" style="font-weight:600;margin-bottom:8px;">ภาพประกอบ (${imgs.length} รูป — คลิกเพื่อซูมเต็มจอ)</div>
          <div class="media-gallery-grid">
            ${imgs.map((img, i) => `
              <div class="media-thumb" data-port-zoom="${i}">
                <img src="${esc(img.thumbUrl || img.previewUrl)}" alt="${esc(img.fileName || item.title)}" loading="lazy" />
              </div>
            `).join('')}
          </div>
        </div>
      ` : ''}

      <!-- ลิงก์อ้างอิง -->
      ${links.length > 0 ? `
        <div>
          <div class="text-sm" style="font-weight:600;margin-bottom:8px;">ลิงก์อ้างอิง (${links.length} รายการ)</div>
          <div class="checklist-list" style="margin-top:0;">
            ${links.map((lk, i) => `
              <div class="checklist-item">
                <a href="${(NEXUS.UI && NEXUS.UI.safeUrl ? NEXUS.UI.safeUrl(lk.url) : '#')}" target="_blank" rel="noopener noreferrer" style="flex:1;min-width:0;overflow:hidden;text-overflow:ellipsis;white-space:nowrap;font-weight:500;">
                  🔗 ${esc(lk.label || lk.url)}
                </a>
                <button type="button" class="btn-icon-sm" data-port-copy-link="${i}" title="คัดลอกลิงก์">
                  <i data-lucide="copy"></i>
                </button>
              </div>
            `).join('')}
          </div>
        </div>
      ` : ''}

      <!-- ไฟล์แนบ -->
      ${files.length > 0 ? `
        <div>
          <div class="text-sm" style="font-weight:600;margin-bottom:8px;">ไฟล์เอกสารแนบ (${files.length} ไฟล์)</div>
          <div class="checklist-list" style="margin-top:0;">
            ${files.map((f, i) => `
              <div class="checklist-item">
                <div style="display:flex;align-items:center;gap:8px;min-width:0;flex:1;">
                  <i data-lucide="file-text" style="width:18px;height:18px;color:var(--navy-700);flex-shrink:0;"></i>
                  <span style="white-space:nowrap;overflow:hidden;text-overflow:ellipsis;font-weight:500;">${esc(f.fileName || 'เอกสารแนบ')}</span>
                </div>
                <div style="display:flex;gap:6px;flex-shrink:0;">
                  ${f.previewUrl ? `
                    <button type="button" class="btn btn-outline btn-sm" data-port-preview-file="${i}">
                      <i data-lucide="eye"></i> พรีวิว
                    </button>
                  ` : ''}
                  ${f.downloadUrl ? `
                    <a href="${(NEXUS.UI && NEXUS.UI.safeUrl ? NEXUS.UI.safeUrl(f.downloadUrl) : '#')}" target="_blank" rel="noopener noreferrer" class="btn-icon-sm" title="ดาวน์โหลดไฟล์">
                      <i data-lucide="download"></i>
                    </a>
                  ` : ''}
                </div>
              </div>
            `).join('')}
          </div>
        </div>
      ` : ''}
    `;

    const footerHtml = `
      ${canDelete ? `
        <button type="button" id="dtPortDelete" class="btn btn-danger btn-sm" style="margin-right:auto;">
          <i data-lucide="trash-2"></i> ลบ
        </button>
      ` : ''}
      ${canPrint ? `
        <button type="button" id="dtPortPrint" class="btn btn-gold btn-sm">
          <i data-lucide="printer"></i> พิมพ์ A4
        </button>
      ` : ''}
      ${canEdit ? `
        <button type="button" id="dtPortEdit" class="btn btn-primary btn-sm">
          <i data-lucide="pencil"></i> แก้ไข
        </button>
      ` : ''}
      <button type="button" class="btn btn-outline btn-sm" onclick="NEXUS.UI.closeModal()">ปิด</button>
    `;

    NEXUS.UI.openModal(item.title, bodyHtml, footerHtml, { large: true });

    // ผูก Event ซูมรูป Lightbox
    document.querySelectorAll('#globalModalBody [data-port-zoom]').forEach(el => {
      el.addEventListener('click', () => {
        const img = imgs[Number(el.getAttribute('data-port-zoom'))];
        if (img) NEXUS.UI.openLightbox(img.thumbUrl || img.previewUrl, img.fileName || item.title);
      });
    });

    // คัดลอกลิงก์
    document.querySelectorAll('#globalModalBody [data-port-copy-link]').forEach(btn => {
      btn.addEventListener('click', () => {
        const lk = links[Number(btn.getAttribute('data-port-copy-link'))];
        if (lk) NEXUS.UI.copyText(lk.url, 'คัดลอกลิงก์อ้างอิงแล้ว');
      });
    });

    // เปิดพรีวิวไฟล์แนบใน Preview Drawer
    document.querySelectorAll('#globalModalBody [data-port-preview-file]').forEach(btn => {
      btn.addEventListener('click', () => {
        const f = files[Number(btn.getAttribute('data-port-preview-file'))];
        if (!f || !f.previewUrl) return;
        const toolbar = `
          <a href="${(NEXUS.UI && NEXUS.UI.safeUrl ? NEXUS.UI.safeUrl(f.previewUrl) : '#')}" target="_blank" rel="noopener noreferrer" class="btn btn-outline btn-sm">
            <i data-lucide="external-link"></i> เปิดแท็บใหม่
          </a>
          ${f.downloadUrl ? `<a href="${(NEXUS.UI && NEXUS.UI.safeUrl ? NEXUS.UI.safeUrl(f.downloadUrl) : '#')}" target="_blank" rel="noopener noreferrer" class="btn btn-outline btn-sm"><i data-lucide="download"></i> ดาวน์โหลด</a>` : ''}
        `;
        const iframeBody = `<div class="preview-iframe-wrap"><iframe src="${esc(f.previewUrl)}" allow="autoplay" title="${esc(f.fileName || 'เอกสารแนบ')}"></iframe></div>`;
        NEXUS.UI.closeModal();
        NEXUS.UI.openPreview(f.fileName || 'เอกสารแนบ', `แนบอยู่ในแฟ้มประวัติ: ${item.title}`, iframeBody, toolbar);
      });
    });

    const btnPrint = document.getElementById('dtPortPrint');
    if (btnPrint) btnPrint.addEventListener('click', () => this.printPortfolio([item], item.title));

    const btnEdit = document.getElementById('dtPortEdit');
    if (btnEdit) {
      btnEdit.addEventListener('click', () => {
        NEXUS.UI.closeModal();
        this.openFormModal(item);
      });
    }

    const btnDel = document.getElementById('dtPortDelete');
    if (btnDel) btnDel.addEventListener('click', () => this._confirmDelete(item));
  },

  /* ==================== 4. Add / Edit Form Modal (8 องค์ประกอบครบชุด) ==================== */

  openFormModal(editItem = null) {
    if (NEXUS.AUTH.isImpersonating()) {
      NEXUS.UI.toast('อยู่ในโหมดจำลองมุมมอง ไม่สามารถเพิ่มหรือแก้ไขข้อมูลจริงได้', 'error');
      return;
    }

    this._cleanupDraftObjectUrls();
    const isEdit = Boolean(editItem);
    const esc = NEXUS.UI.escapeHtml;

    this._draftImages = isEdit && Array.isArray(editItem.images)
      ? editItem.images.map(img => ({ isNew: false, ...img }))
      : [];
    this._draftFiles = isEdit && Array.isArray(editItem.files)
      ? editItem.files.map(f => ({ isNew: false, ...f }))
      : [];
    this._draftLinks = isEdit && Array.isArray(editItem.links)
      ? editItem.links.map(l => ({ label: l.label || '', url: l.url || '' }))
      : [];

    const bodyHtml = `
      <form id="portfolioForm" class="auth-form">
        <div class="form-group">
          <label for="pfTitle">ชื่อเรื่อง / ชื่อโครงการ / ผลงาน <span style="color:var(--danger);">*</span></label>
          <input type="text" id="pfTitle" value="${isEdit ? esc(editItem.title) : ''}" placeholder="เช่น โครงการขับเคลื่อนเครือข่ายการมีส่วนร่วมของประชาชน..." required />
        </div>

        <div class="form-row">
          <div class="form-group">
            <label for="pfCategory">หมวดหมู่ผลงาน</label>
            <input type="text" id="pfCategory" list="portCatDatalist" value="${isEdit ? esc(editItem.category) : this.DEFAULT_CATEGORIES[0]}" placeholder="เลือกหรือพิมพ์หมวดหมู่" />
            <datalist id="portCatDatalist">
              ${this.DEFAULT_CATEGORIES.map(c => `<option value="${esc(c)}"></option>`).join('')}
            </datalist>
          </div>

          <div class="form-group">
            <label for="pfDateTH">วันที่ดำเนินการ (พ.ศ.)</label>
            <div class="input-group-inline">
              <input type="text" id="pfDateTH" value="${isEdit ? esc(editItem.eventDateTH) : this._getTodayTH()}" placeholder="เช่น 26 ธ.ค. 2569" />
              <button type="button" id="btnPfToday" class="btn btn-outline btn-sm" title="ใส่วันที่วันนี้">วันนี้</button>
            </div>
          </div>
        </div>

        <div class="form-group">
          <label for="pfLocation">สถานที่ดำเนินการ / หน่วยงาน</label>
          <input type="text" id="pfLocation" value="${isEdit ? esc(editItem.location) : ''}" placeholder="เช่น สำนักงานตำรวจแห่งชาติ / ห้องประชุม ศปก.ตร." />
        </div>

        <div class="form-group">
          <label for="pfDetail">รายละเอียด / บทบาทหน้าที่ / ผลลัพธ์ที่ได้</label>
          <textarea id="pfDetail" rows="4" placeholder="บรรยายสรุปภารกิจ ผลสัมฤทธิ์ หรือเลขคำสั่งอ้างอิง...">${isEdit ? esc(editItem.detail) : ''}</textarea>
        </div>

        <!-- ส่วนแนบรูปภาพหลายรูป -->
        <div class="form-group">
          <label>รูปภาพประกอบ (เลือกได้หลายรูปพร้อมกัน)</label>
          <div class="dropzone" id="pfImgDropzone" style="padding:14px;">
            <i data-lucide="image-plus"></i>
            <div class="text-sm" style="font-weight:600;">คลิกเลือกรูปภาพ หรือลากหลายรูปมาวางที่นี่</div>
            <div class="text-xs text-muted">รองรับ JPG, PNG, WebP (ไม่เกินรูปละ ${NEXUS.CONFIG.MAX_UPLOAD_MB} MB)</div>
            <input type="file" id="pfImgInput" accept="image/*" multiple class="hidden" />
          </div>
          <div id="pfImgList" class="media-gallery-grid" style="margin-top:8px;"></div>
        </div>

        <!-- ส่วนเพิ่มลิงก์อ้างอิงหลายรายการ -->
        <div class="form-group">
          <label>ลิงก์อ้างอิง (ข่าวประชาสัมพันธ์, เว็บแอป, ไดรฟ์ หรือรายงาน)</label>
          <div class="form-row" style="grid-template-columns:1fr 1.4fr auto;gap:8px;align-items:center;">
            <input type="text" id="pfLinkLabel" placeholder="ชื่อลิงก์ (เช่น สไลด์นำเสนอ)" />
            <input type="url" id="pfLinkUrl" placeholder="https://..." />
            <button type="button" id="btnPfAddLink" class="btn btn-outline btn-sm" style="height:40px;">
              <i data-lucide="plus"></i> เพิ่มลิงก์
            </button>
          </div>
          <div id="pfLinksList" class="checklist-list" style="margin-top:6px;"></div>
        </div>

        <!-- ส่วนแนบไฟล์เอกสารหลายไฟล์ -->
        <div class="form-group">
          <label>ไฟล์เอกสารแนบ (คำสั่ง, เกียรติบัตร, PDF, สไลด์)</label>
          <div style="display:flex;align-items:center;gap:10px;flex-wrap:wrap;">
            <button type="button" id="btnPfPickFiles" class="btn btn-outline btn-sm">
              <i data-lucide="paperclip"></i> เลือกไฟล์แนบ (ได้หลายไฟล์)
            </button>
            <span class="text-xs text-muted">อัปโหลดเก็บอัตโนมัติในโฟลเดอร์ 02_Portfolio_Media</span>
            <input type="file" id="pfFileInput" multiple class="hidden" />
          </div>
          <div id="pfFilesList" class="checklist-list" style="margin-top:6px;"></div>
        </div>
      </form>
    `;

    const footerHtml = `
      <button type="button" id="btnPfCancel" class="btn btn-outline">ยกเลิก</button>
      <button type="button" id="btnPfSave" class="btn btn-primary">
        <i data-lucide="save"></i> ${isEdit ? 'บันทึกการแก้ไข' : 'บันทึกลงแฟ้มประวัติ'}
      </button>
    `;

    NEXUS.UI.openModal(
      isEdit ? 'แก้ไขรายการในแฟ้มประวัติ' : 'บันทึกผลงานลงแฟ้มประวัติ (Career Dossier)',
      bodyHtml,
      footerHtml,
      { large: true }
    );

    this._renderDraftImages();
    this._renderDraftLinks();
    this._renderDraftFiles();
    this._bindFormEvents(editItem);
  },

  _bindFormEvents(editItem) {
    // ปุ่มใส่วันที่วันนี้ พ.ศ.
    const btnToday = document.getElementById('btnPfToday');
    const dateInput = document.getElementById('pfDateTH');
    if (btnToday && dateInput) {
      btnToday.addEventListener('click', () => {
        dateInput.value = this._getTodayTH();
      });
    }

    // อัปโหลดหลายรูป (คลิก + ลากวาง)
    const imgDropzone = document.getElementById('pfImgDropzone');
    const imgInput = document.getElementById('pfImgInput');
    const addPickedImages = (fileList) => {
      Array.from(fileList || []).forEach(file => {
        if (!file.type.startsWith('image/')) return;
        if (file.size / (1024 * 1024) > NEXUS.CONFIG.MAX_UPLOAD_MB) {
          NEXUS.UI.toast(`รูป "${file.name}" มีขนาดเกิน ${NEXUS.CONFIG.MAX_UPLOAD_MB} MB`, 'error');
          return;
        }
        this._draftImages.push({
          isNew: true,
          file: file,
          fileName: file.name,
          previewBlobUrl: URL.createObjectURL(file)
        });
      });
      this._renderDraftImages();
    };

    if (imgDropzone && imgInput) {
      imgDropzone.addEventListener('click', () => imgInput.click());
      imgInput.addEventListener('change', (e) => {
        addPickedImages(e.target.files);
        imgInput.value = '';
      });
      imgDropzone.addEventListener('dragover', (e) => {
        e.preventDefault();
        imgDropzone.classList.add('dragover');
      });
      imgDropzone.addEventListener('dragleave', () => imgDropzone.classList.remove('dragover'));
      imgDropzone.addEventListener('drop', (e) => {
        e.preventDefault();
        imgDropzone.classList.remove('dragover');
        addPickedImages(e.dataTransfer.files);
      });
    }

    // เพิ่มลิงก์อ้างอิง
    const btnAddLink = document.getElementById('btnPfAddLink');
    const lblInput = document.getElementById('pfLinkLabel');
    const urlInput = document.getElementById('pfLinkUrl');
    if (btnAddLink && urlInput) {
      btnAddLink.addEventListener('click', () => {
        const url = (urlInput.value || '').trim();
        const label = (lblInput ? lblInput.value : '').trim();
        if (!/^https?:\/\//i.test(url)) {
          NEXUS.UI.toast('กรุณากรอก URL ที่ขึ้นต้นด้วย http:// หรือ https://', 'error');
          return;
        }
        this._draftLinks.push({ label: label || url, url: url });
        if (lblInput) lblInput.value = '';
        urlInput.value = '';
        this._renderDraftLinks();
      });
    }

    // เลือกไฟล์แนบหลายไฟล์
    const btnPickFiles = document.getElementById('btnPfPickFiles');
    const fileInput = document.getElementById('pfFileInput');
    if (btnPickFiles && fileInput) {
      btnPickFiles.addEventListener('click', () => fileInput.click());
      fileInput.addEventListener('change', (e) => {
        Array.from(e.target.files || []).forEach(file => {
          if (file.size / (1024 * 1024) > NEXUS.CONFIG.MAX_UPLOAD_MB) {
            NEXUS.UI.toast(`ไฟล์ "${file.name}" มีขนาดเกิน ${NEXUS.CONFIG.MAX_UPLOAD_MB} MB`, 'error');
            return;
          }
          this._draftFiles.push({ isNew: true, file: file, fileName: file.name });
        });
        fileInput.value = '';
        this._renderDraftFiles();
      });
    }

    // ปุ่มยกเลิกและบันทึก
    const btnCancel = document.getElementById('btnPfCancel');
    if (btnCancel) {
      btnCancel.addEventListener('click', () => {
        this._cleanupDraftObjectUrls();
        NEXUS.UI.closeModal();
      });
    }

    const btnSave = document.getElementById('btnPfSave');
    if (btnSave) {
      btnSave.addEventListener('click', () => this._submitForm(editItem));
    }
  },

  _renderDraftImages() {
    const box = document.getElementById('pfImgList');
    if (!box) return;
    const esc = NEXUS.UI.escapeHtml;

    if (this._draftImages.length === 0) {
      box.innerHTML = '';
      return;
    }

    box.innerHTML = this._draftImages.map((img, i) => {
      const src = img.isNew ? img.previewBlobUrl : (img.thumbUrl || img.previewUrl);
      return `
        <div class="media-thumb">
          <img src="${esc(src)}" alt="${esc(img.fileName || 'รูปภาพ')}" />
          <button type="button" class="media-thumb-remove" data-rm-img="${i}" title="ลบรูปนี้">
            <i data-lucide="x" style="width:14px;height:14px;"></i>
          </button>
        </div>
      `;
    }).join('');

    box.querySelectorAll('[data-rm-img]').forEach(btn => {
      btn.addEventListener('click', (e) => {
        e.stopPropagation();
        const idx = Number(btn.getAttribute('data-rm-img'));
        const removed = this._draftImages.splice(idx, 1)[0];
        if (removed && removed.previewBlobUrl) URL.revokeObjectURL(removed.previewBlobUrl);
        this._renderDraftImages();
      });
    });

    if (window.lucide) window.lucide.createIcons({ nodes: [box] });
  },

  _renderDraftLinks() {
    const box = document.getElementById('pfLinksList');
    if (!box) return;
    const esc = NEXUS.UI.escapeHtml;

    if (this._draftLinks.length === 0) {
      box.innerHTML = '';
      return;
    }

    box.innerHTML = this._draftLinks.map((lk, i) => `
      <div class="checklist-item">
        <div style="min-width:0;flex:1;">
          <div class="text-sm" style="font-weight:600;white-space:nowrap;overflow:hidden;text-overflow:ellipsis;">${esc(lk.label || lk.url)}</div>
          <div class="text-xs text-muted" style="white-space:nowrap;overflow:hidden;text-overflow:ellipsis;">${esc(lk.url)}</div>
        </div>
        <button type="button" class="btn-icon-sm" data-rm-link="${i}" title="ลบลิงก์นี้" style="color:var(--danger);">
          <i data-lucide="x"></i>
        </button>
      </div>
    `).join('');

    box.querySelectorAll('[data-rm-link]').forEach(btn => {
      btn.addEventListener('click', () => {
        this._draftLinks.splice(Number(btn.getAttribute('data-rm-link')), 1);
        this._renderDraftLinks();
      });
    });

    if (window.lucide) window.lucide.createIcons({ nodes: [box] });
  },

  _renderDraftFiles() {
    const box = document.getElementById('pfFilesList');
    if (!box) return;
    const esc = NEXUS.UI.escapeHtml;

    if (this._draftFiles.length === 0) {
      box.innerHTML = '';
      return;
    }

    box.innerHTML = this._draftFiles.map((f, i) => `
      <div class="checklist-item">
        <div style="display:flex;align-items:center;gap:8px;min-width:0;flex:1;">
          <i data-lucide="file-text" style="width:16px;height:16px;flex-shrink:0;"></i>
          <span class="text-sm" style="white-space:nowrap;overflow:hidden;text-overflow:ellipsis;">${esc(f.fileName || 'ไฟล์แนบ')}</span>
          ${f.isNew ? `<span class="badge badge-navy">รออัปโหลด</span>` : `<span class="badge badge-success">บน Drive</span>`}
        </div>
        <button type="button" class="btn-icon-sm" data-rm-file="${i}" title="นำไฟล์ออก" style="color:var(--danger);">
          <i data-lucide="x"></i>
        </button>
      </div>
    `).join('');

    box.querySelectorAll('[data-rm-file]').forEach(btn => {
      btn.addEventListener('click', () => {
        this._draftFiles.splice(Number(btn.getAttribute('data-rm-file')), 1);
        this._renderDraftFiles();
      });
    });

    if (window.lucide) window.lucide.createIcons({ nodes: [box] });
  },

  async _submitForm(editItem) {
    const isEdit = Boolean(editItem);
    const title = (document.getElementById('pfTitle').value || '').trim();
    const category = (document.getElementById('pfCategory').value || 'ภารกิจ/โครงการ').trim();
    const eventDateTH = (document.getElementById('pfDateTH').value || '').trim();
    const location = (document.getElementById('pfLocation').value || '').trim();
    const detail = (document.getElementById('pfDetail').value || '').trim();

    if (!title) {
      NEXUS.UI.toast('กรุณาระบุชื่อเรื่องในแฟ้มประวัติ', 'error');
      return;
    }

    // เก็บลิงก์ที่ผู้ใช้พิมพ์ค้างไว้ในช่องแต่ลืมกดปุ่ม "+ เพิ่มลิงก์"
    const pendingUrl = (document.getElementById('pfLinkUrl').value || '').trim();
    const pendingLabel = (document.getElementById('pfLinkLabel').value || '').trim();
    if (/^https?:\/\//i.test(pendingUrl)) {
      this._draftLinks.push({ label: pendingLabel || pendingUrl, url: pendingUrl });
    }

    try {
      const canUseUploadApi = NEXUS.RBAC.can('portfolio', 'create');

      // 1. ทยอยอัปโหลดรูปภาพใหม่ทีละรูปขึ้น Google Drive (02_Portfolio_Media)
      const finalImages = [];
      const newImgTotal = this._draftImages.filter(x => x.isNew).length;
      let imgSeq = 0;

      for (const img of this._draftImages) {
        if (!img.isNew) {
          finalImages.push({
            driveFileId: img.driveFileId || '',
            fileName: img.fileName || '',
            mimeType: img.mimeType || '',
            previewUrl: img.previewUrl || '',
            thumbUrl: img.thumbUrl || '',
            downloadUrl: img.downloadUrl || ''
          });
          continue;
        }
        imgSeq++;
        NEXUS.UI.showLoading(`กำลังอัปโหลดรูปภาพ (${imgSeq}/${newImgTotal})...`);
        const base64Obj = await NEXUS.API.fileToBase64(img.file);
        if (canUseUploadApi) {
          const upRes = await NEXUS.API.call('portfolio_upload', { file: base64Obj });
          finalImages.push(upRes.file);
        } else {
          finalImages.push(base64Obj);
        }
      }

      // 2. ทยอยอัปโหลดไฟล์แนบใหม่ทีละไฟล์ขึ้น Google Drive
      const finalFiles = [];
      const newFileTotal = this._draftFiles.filter(x => x.isNew).length;
      let fileSeq = 0;

      for (const f of this._draftFiles) {
        if (!f.isNew) {
          finalFiles.push({
            driveFileId: f.driveFileId || '',
            fileName: f.fileName || '',
            mimeType: f.mimeType || '',
            previewUrl: f.previewUrl || '',
            thumbUrl: f.thumbUrl || '',
            downloadUrl: f.downloadUrl || ''
          });
          continue;
        }
        fileSeq++;
        NEXUS.UI.showLoading(`กำลังอัปโหลดไฟล์แนบ (${fileSeq}/${newFileTotal})...`);
        const base64Obj = await NEXUS.API.fileToBase64(f.file);
        if (canUseUploadApi) {
          const upRes = await NEXUS.API.call('portfolio_upload', { file: base64Obj });
          finalFiles.push(upRes.file);
        } else {
          finalFiles.push(base64Obj);
        }
      }

      // 3. บันทึกลงชีต Portfolio
      NEXUS.UI.showLoading(isEdit ? 'กำลังบันทึกการแก้ไขแฟ้มประวัติ...' : 'กำลังบันทึกข้อมูลลง Google Sheets...');
      const payload = {
        title,
        category,
        eventDateTH,
        location,
        detail,
        images: finalImages,
        links: this._draftLinks,
        files: finalFiles
      };
      if (isEdit) payload.id = editItem.id;

      const res = await NEXUS.API.call(isEdit ? 'portfolio_update' : 'portfolio_create', payload);
      if (res.item) {
        if (isEdit) {
          const idx = NEXUS.STATE.portfolioItems.findIndex(x => x.id === res.item.id);
          if (idx >= 0) NEXUS.STATE.portfolioItems[idx] = res.item;
        } else {
          NEXUS.STATE.portfolioItems.unshift(res.item);
        }
      }

      this._cleanupDraftObjectUrls();
      NEXUS.UI.closeModal();
      this.render();
      NEXUS.UI.toast(isEdit ? 'อัปเดตแฟ้มประวัติเรียบร้อยแล้ว' : 'บันทึกลงแฟ้มประวัติเรียบร้อยแล้ว', 'success');
    } catch (err) {
      NEXUS.UI.toast(err.message || 'บันทึกแฟ้มประวัติไม่สำเร็จ', 'error');
    } finally {
      NEXUS.UI.hideLoading();
    }
  },

  /* ==================== 5. Delete Confirmation ==================== */

  _confirmDelete(item) {
    if (NEXUS.AUTH.isImpersonating()) {
      NEXUS.UI.toast('อยู่ในโหมดจำลองมุมมอง ไม่สามารถลบข้อมูลจริงได้', 'error');
      return;
    }

    const esc = NEXUS.UI.escapeHtml;
    const mediaCount = (item.images ? item.images.length : 0) + (item.files ? item.files.length : 0);
    const bodyHtml = `
      <p>ต้องการลบรายการ <strong>"${esc(item.title)}"</strong> ออกจากแฟ้มประวัติใช่หรือไม่?</p>
      ${mediaCount > 0 ? `<p class="text-sm text-muted">รูปภาพและไฟล์แนบทั้ง ${mediaCount} รายการบน Google Drive จะถูกย้ายไปยังถังขยะโดยอัตโนมัติ</p>` : ''}
    `;
    const footerHtml = `
      <button type="button" class="btn btn-outline" onclick="NEXUS.UI.closeModal()">ยกเลิก</button>
      <button type="button" id="btnConfirmPortDel" class="btn btn-maroon">
        <i data-lucide="trash-2"></i> ยืนยันการลบ
      </button>
    `;

    NEXUS.UI.openModal('ยืนยันการลบรายการแฟ้มประวัติ', bodyHtml, footerHtml);

    const btn = document.getElementById('btnConfirmPortDel');
    if (btn) {
      btn.addEventListener('click', async () => {
        try {
          NEXUS.UI.showLoading('กำลังลบรายการและจัดเก็บไฟล์ลงถังขยะ...');
          await NEXUS.API.call('portfolio_delete', { id: item.id });
          NEXUS.STATE.portfolioItems = NEXUS.STATE.portfolioItems.filter(x => x.id !== item.id);
          NEXUS.UI.closeModal();
          this.render();
          NEXUS.UI.toast('ลบรายการแฟ้มประวัติเรียบร้อยแล้ว', 'success');
        } catch (err) {
          NEXUS.UI.toast(err.message || 'ลบรายการไม่สำเร็จ', 'error');
        } finally {
          NEXUS.UI.hideLoading();
        }
      });
    }
  },

  /* ==================== 6. Official A4 Portfolio Print (Sarabun) ==================== */

  printPortfolio(items, subtitle = 'รวมผลงานทั้งหมด') {
    if (!NEXUS.RBAC.can('portfolio', 'print_a4')) {
      NEXUS.UI.toast('บัญชีนี้ไม่ได้รับสิทธิ์สั่งพิมพ์แฟ้มประวัติ A4', 'error');
      return;
    }
    if (!Array.isArray(items) || items.length === 0) {
      NEXUS.UI.toast('ไม่มีรายการสำหรับสั่งพิมพ์', 'error');
      return;
    }

    const printArea = document.getElementById('printArea');
    if (!printArea) return;

    const esc = NEXUS.UI.escapeHtml;
    const user = NEXUS.AUTH.getActiveUser();
    const ownerName = user ? (user.displayName || user.username) : '-';
    const ownerPos = user ? (user.position || '') : '';
    const printedAt = new Date().toLocaleDateString('th-TH', {
      day: 'numeric',
      month: 'long',
      year: 'numeric'
    });

    printArea.innerHTML = `
      <div class="print-doc-header">
        <div>
          <div class="print-doc-title">แฟ้มประวัติและผลงาน (Career Dossier)</div>
          <div class="print-doc-sub">
            <strong>${esc(ownerName)}</strong>${ownerPos ? ' — ' + esc(ownerPos) : ''}
          </div>
          <div class="print-doc-sub">${esc(subtitle)} (จำนวน ${items.length} รายการ)</div>
        </div>
        <div class="print-doc-sub" style="text-align:right;">
          <div>ระบบ NEXUS Command Center</div>
          <div>พิมพ์เมื่อ: ${esc(printedAt)}</div>
        </div>
      </div>

      ${items.map((it, idx) => {
        const imgs = Array.isArray(it.images) ? it.images : [];
        const links = Array.isArray(it.links) ? it.links : [];
        const files = Array.isArray(it.files) ? it.files : [];

        return `
          <article class="print-entry">
            <div class="print-entry-title">${idx + 1}. ${esc(it.title)}</div>
            <div class="print-entry-meta">
              <strong>หมวดหมู่:</strong> ${esc(it.category || '-')}
              &nbsp;|&nbsp; <strong>วันที่:</strong> ${esc(it.eventDateTH || '-')}
              ${it.location ? `&nbsp;|&nbsp; <strong>สถานที่:</strong> ${esc(it.location)}` : ''}
            </div>
            ${it.detail ? `<div class="print-entry-detail">${esc(it.detail)}</div>` : ''}

            ${imgs.length > 0 ? `
              <div class="print-photos">
                ${imgs.map(img => `
                  <img src="${esc(img.thumbUrl || img.previewUrl)}" alt="${esc(img.fileName || it.title)}" />
                `).join('')}
              </div>
            ` : ''}

            ${links.length > 0 ? `
              <div class="print-links">
                <strong>ลิงก์อ้างอิง:</strong>
                ${links.map(l => `<div>• ${esc(l.label || l.url)} (${esc(l.url)})</div>`).join('')}
              </div>
            ` : ''}

            ${files.length > 0 ? `
              <div class="print-links">
                <strong>เอกสารแนบ:</strong>
                ${files.map(f => `<div>• ${esc(f.fileName || 'ไฟล์แนบ')}</div>`).join('')}
              </div>
            ` : ''}
          </article>
        `;
      }).join('')}
    `;

    // หน่วงเวลาเล็กน้อยเพื่อให้รูปใน #printArea โหลดก่อนเรียกหน้าต่างพิมพ์
    setTimeout(() => {
      window.print();
    }, 280);
  },

  /* ==================== 7. Internal Helpers ==================== */

  _getItems() {
    return Array.isArray(NEXUS.STATE.portfolioItems) ? NEXUS.STATE.portfolioItems : [];
  },

  _getFilteredItems() {
    const q = this._searchQuery.toLowerCase();
    return this._getItems().filter(it => {
      if (this._filterCategory !== 'all' && (it.category || 'ภารกิจ/โครงการ') !== this._filterCategory) {
        return false;
      }
      if (q) {
        const linkText = (Array.isArray(it.links) ? it.links : []).map(l => (l.label || '') + ' ' + (l.url || '')).join(' ');
        const hay = [it.title, it.category, it.eventDateTH, it.location, it.detail, linkText].join(' ').toLowerCase();
        if (!hay.includes(q)) return false;
      }
      return true;
    });
  },

  _findById(id) {
    return this._getItems().find(x => x.id === id) || null;
  },

  _getTodayTH() {
    return new Date().toLocaleDateString('th-TH', {
      day: 'numeric',
      month: 'short',
      year: 'numeric'
    });
  },

  _cleanupDraftObjectUrls() {
    (this._draftImages || []).forEach(img => {
      if (img && img.previewBlobUrl) {
        try { URL.revokeObjectURL(img.previewBlobUrl); } catch (e) {}
      }
    });
    this._draftImages = [];
    this._draftFiles = [];
    this._draftLinks = [];
  }
};
