/**
 * js/04_mod_vault.js
 * โมดูลคลังเอกสารและลิงก์ (Smart Vault)
 * เชื่อมต่อ API หลังบ้าน: vault_list, vault_create, vault_update, vault_delete, vault_fetch_meta
 */
window.NEXUS = window.NEXUS || {};

NEXUS.MOD_VAULT = {
  _searchQuery: '',
  _filterType: 'all',     // 'all' | 'pinned' | 'file' | 'image' | 'link' | 'note'
  _filterScope: 'all',
  _filterCategory: 'all',
  _selectedFile: null,

  DEFAULT_CATEGORIES: [
    'Stronger Together',
    'ชุมชนสัมพันธ์ / กต.ตร.',
    'Smart Safety Zone / ตาสับปะรด',
    'เกณฑ์ประเมิน ITA',
    'หนังสือสั่งการและระเบียบ',
    'แบบฟอร์มและลิงก์ประสานงาน'
  ],

  WORK_SCOPES: [
    { key: 'work_public_participation', label: 'งานกลุ่มงานการมีส่วนร่วมฯ' },
    { key: 'work_ita', label: 'งานประเมิน ITA / คู่มือ' },
    { key: 'work_orders', label: 'หนังสือสั่งการและระเบียบ' }
  ],

  /**
   * เรนเดอร์หน้าคลังเอกสารทั้งหมดลงใน container
   */
  render(container) {
    const el = container || document.getElementById('mainContent');
    if (!el) return;

    this._searchQuery = String(NEXUS.STATE.globalSearchQuery || '').trim();
    const esc = NEXUS.UI.escapeHtml;
    const canCreate = NEXUS.RBAC.can('vault', 'create');
    const canManageCat = NEXUS.RBAC.can('admin_console', 'manage_users') && !NEXUS.AUTH.isImpersonating();
    const accessible = this._getAccessibleItems();
    const scopeOptions = this._getAvailableScopeOptions();
    const categories = this._getAllCategories(accessible);

    // รีเซ็ตตัวกรองขอบเขตหากผู้ใช้ที่จำลองมุมมองไม่มีสิทธิ์ในขอบเขตเดิม
    if (this._filterScope !== 'all' && !scopeOptions.some(s => s.key === this._filterScope)) {
      this._filterScope = 'all';
    }

    el.innerHTML = `
      <div class="section-header">
        <div class="section-title">
          <i data-lucide="folder-kanban"></i>
          <span>คลังเอกสารและลิงก์ (Smart Vault)</span>
          <span class="badge badge-navy" id="vaultCountBadge">${accessible.length} รายการ</span>
        </div>
        <div class="section-actions">
          ${canManageCat ? `
            <button type="button" id="btnVaultManageCat" class="btn btn-outline btn-sm">
              <i data-lucide="tags"></i> จัดการหมวดหมู่
            </button>
          ` : ''}
          ${canCreate ? `
            <button type="button" id="btnVaultAdd" class="btn btn-primary btn-sm">
              <i data-lucide="plus"></i> เพิ่มเอกสาร / ลิงก์
            </button>
          ` : ''}
        </div>
      </div>

      <!-- แถบค้นหาและตัวกรองขอบเขต/หมวดหมู่ -->
      <div class="card" style="padding:14px 16px;margin-bottom:14px;">
        <div class="vault-toolbar" style="margin-bottom:12px;">
          <div class="input-with-icon" style="flex:1;min-width:220px;">
            <i data-lucide="search"></i>
            <input
              type="search"
              id="vaultSearchInput"
              class="form-control"
              value="${esc(this._searchQuery)}"
              placeholder="ค้นหาชื่อเรื่อง, คำอธิบาย, แท็ก หรือ URL..."
            />
          </div>

          <div style="display:flex;gap:8px;flex-wrap:wrap;">
            <select id="vaultScopeSelect" class="form-control" style="width:auto;min-width:170px;" aria-label="กรองตามขอบเขตข้อมูล">
              <option value="all"${this._filterScope === 'all' ? ' selected' : ''}>ทุกขอบเขตที่มีสิทธิ์</option>
              ${scopeOptions.map(s => `
                <option value="${esc(s.key)}"${this._filterScope === s.key ? ' selected' : ''}>${esc(s.label)}</option>
              `).join('')}
            </select>

            <select id="vaultCategorySelect" class="form-control" style="width:auto;min-width:170px;" aria-label="กรองตามหมวดหมู่">
              <option value="all"${this._filterCategory === 'all' ? ' selected' : ''}>ทุกหมวดหมู่</option>
              ${categories.map(cat => `
                <option value="${esc(cat)}"${this._filterCategory === cat ? ' selected' : ''}>${esc(cat)}</option>
              `).join('')}
            </select>
          </div>
        </div>

        <!-- แถบกรองตามประเภทแบบแคปซูล -->
        <div class="filter-pills" id="vaultTypePills" style="margin-bottom:0;">
          ${this._renderTypePillsHtml(accessible)}
        </div>
      </div>

      <!-- พื้นที่รายการการ์ดเอกสาร -->
      <div id="vaultListWrap">${this._renderGridHtml()}</div>
    `;

    this._bindMainEvents(el);
    this._bindGridEvents(el);
    if (window.lucide) window.lucide.createIcons();
  },

  /**
   * รับคำค้นหาจากช่อง Global Search ด้านบนหรือช่องค้นหาในโมดูลโดยไม่รีเฟรชทั้งหน้า
   */
  setSearch(query) {
    this._searchQuery = String(query || '').trim();
    NEXUS.STATE.globalSearchQuery = this._searchQuery;

    const localInput = document.getElementById('vaultSearchInput');
    if (localInput && document.activeElement !== localInput) {
      localInput.value = this._searchQuery;
    }

    const headerInput = document.getElementById('globalSearchInput');
    if (headerInput && document.activeElement !== headerInput) {
      headerInput.value = this._searchQuery;
    }

    this._refreshListOnly();
  },

  /* ==================== 1. Rendering Helpers ==================== */

  _renderTypePillsHtml(accessible) {
    const counts = {
      all: accessible.length,
      pinned: accessible.filter(i => i.pinned).length,
      file: accessible.filter(i => i.type === 'file').length,
      image: accessible.filter(i => i.type === 'image').length,
      link: accessible.filter(i => i.type === 'link').length,
      note: accessible.filter(i => i.type === 'note').length
    };

    const defs = [
      { key: 'all', label: 'ทั้งหมด' },
      { key: 'pinned', label: 'ปักหมุด' },
      { key: 'file', label: 'ไฟล์เอกสาร' },
      { key: 'image', label: 'รูปภาพ' },
      { key: 'link', label: 'ลิงก์เว็บ' },
      { key: 'note', label: 'บันทึกย่อ' }
    ];

    return defs.map(d => `
      <button type="button" class="filter-pill ${this._filterType === d.key ? 'active' : ''}" data-vault-type="${d.key}">
        ${d.label} (${counts[d.key] || 0})
      </button>
    `).join('');
  },

  _renderGridHtml() {
    const esc = NEXUS.UI.escapeHtml;
    const filtered = this._getFilteredItems();
    const canEdit = NEXUS.RBAC.can('vault', 'edit');
    const canDelete = NEXUS.RBAC.can('vault', 'delete');
    const canCreate = NEXUS.RBAC.can('vault', 'create');

    const countBadge = document.getElementById('vaultCountBadge');
    if (countBadge) countBadge.textContent = filtered.length + ' รายการ';

    if (filtered.length === 0) {
      return `
        <div class="empty-state">
          <i data-lucide="folder-search"></i>
          <h3 style="margin-bottom:6px;">ไม่พบเอกสารหรือลิงก์ตามเงื่อนไข</h3>
          <p class="text-sm text-muted" style="margin-bottom:14px;">ลองเปลี่ยนคำค้นหา ล้างตัวกรอง หรือเพิ่มรายการใหม่เข้าคลัง</p>
          <div style="display:flex;justify-content:center;gap:8px;flex-wrap:wrap;">
            ${(this._searchQuery || this._filterType !== 'all' || this._filterScope !== 'all' || this._filterCategory !== 'all') ? `
              <button type="button" id="btnVaultResetFilters" class="btn btn-outline btn-sm">
                <i data-lucide="rotate-ccw"></i> ล้างตัวกรองทั้งหมด
              </button>
            ` : ''}
            ${canCreate ? `
              <button type="button" id="btnVaultEmptyAdd" class="btn btn-primary btn-sm">
                <i data-lucide="plus"></i> เพิ่มเอกสาร / ลิงก์แรก
              </button>
            ` : ''}
          </div>
        </div>
      `;
    }

    return `
      <div class="vault-grid">
        ${filtered.map(it => {
          const meta = this._getTypeMeta(it.type);
          const tags = Array.isArray(it.tags) ? it.tags : [];
          return `
            <article class="vault-card card-interactive ${it.pinned ? 'is-pinned' : ''}" data-vault-open="${esc(it.id)}">
              <div class="vault-card-head">
                <div class="vault-type-icon" style="background:${meta.bg};color:${meta.color};">
                  <i data-lucide="${meta.icon}"></i>
                </div>
                <div style="flex:1;min-width:0;">
                  <div class="vault-card-title">${esc(it.title)}</div>
                  <div class="text-xs text-muted" style="margin-top:2px;">
                    ${esc(it.category || 'เอกสารทั่วไป')} • ${esc(NEXUS.RBAC.getScopeLabel(it.scope))}
                  </div>
                </div>
                ${canEdit ? `
                  <button
                    type="button"
                    class="btn-icon-sm"
                    data-vault-pin="${esc(it.id)}"
                    title="${it.pinned ? 'เลิกปักหมุด' : 'ปักหมุดไว้ด้านบน'}"
                    style="${it.pinned ? 'color:var(--gold-600);border-color:var(--gold-400);background:var(--gold-50);' : ''}"
                  >
                    <i data-lucide="pin"></i>
                  </button>
                ` : (it.pinned ? `<span class="badge badge-gold">ปักหมุด</span>` : '')}
              </div>

              ${it.summary ? `<p class="vault-card-summary">${esc(it.summary)}</p>` : ''}

              ${tags.length > 0 ? `
                <div class="tag-list">
                  ${tags.slice(0, 5).map(t => `<span class="tag-chip">#${esc(t)}</span>`).join('')}
                </div>
              ` : ''}

              <div class="vault-card-foot">
                <div style="display:flex;align-items:center;gap:6px;">
                  <span class="badge badge-muted">${esc(meta.label)}</span>
                  <span class="text-xs text-muted">${esc(NEXUS.UI.formatDateTH(it.updatedAt))}</span>
                </div>
                <div style="display:flex;align-items:center;gap:4px;">
                  ${canEdit ? `
                    <button type="button" class="btn-icon-sm" data-vault-edit="${esc(it.id)}" title="แก้ไขรายการ">
                      <i data-lucide="pencil"></i>
                    </button>
                  ` : ''}
                  ${canDelete ? `
                    <button type="button" class="btn-icon-sm" data-vault-delete="${esc(it.id)}" title="ลบรายการ" style="color:var(--danger);">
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

  _refreshListOnly() {
    const wrap = document.getElementById('vaultListWrap');
    if (!wrap) return;
    wrap.innerHTML = this._renderGridHtml();
    this._bindGridEvents(wrap);
    if (window.lucide) window.lucide.createIcons({ nodes: [wrap] });
  },

  /* ==================== 2. Event Binding ==================== */

  _bindMainEvents(container) {
    const btnAdd = container.querySelector('#btnVaultAdd');
    if (btnAdd) btnAdd.addEventListener('click', () => this.openFormModal(null));

    const btnCat = container.querySelector('#btnVaultManageCat');
    if (btnCat) btnCat.addEventListener('click', () => this.openCategoryManagerModal());

    const searchInput = container.querySelector('#vaultSearchInput');
    if (searchInput) {
      searchInput.addEventListener('input', (e) => {
        this.setSearch(e.target.value);
      });
    }

    const scopeSelect = container.querySelector('#vaultScopeSelect');
    if (scopeSelect) {
      scopeSelect.addEventListener('change', (e) => {
        this._filterScope = e.target.value || 'all';
        this._refreshListOnly();
      });
    }

    const catSelect = container.querySelector('#vaultCategorySelect');
    if (catSelect) {
      catSelect.addEventListener('change', (e) => {
        this._filterCategory = e.target.value || 'all';
        this._refreshListOnly();
      });
    }

    container.querySelectorAll('[data-vault-type]').forEach(pill => {
      pill.addEventListener('click', () => {
        this._filterType = pill.getAttribute('data-vault-type') || 'all';
        container.querySelectorAll('[data-vault-type]').forEach(p => {
          p.classList.toggle('active', p.getAttribute('data-vault-type') === this._filterType);
        });
        this._refreshListOnly();
      });
    });
  },

  _bindGridEvents(scopeEl) {
    const btnReset = scopeEl.querySelector('#btnVaultResetFilters');
    if (btnReset) {
      btnReset.addEventListener('click', () => {
        this._searchQuery = '';
        NEXUS.STATE.globalSearchQuery = '';
        this._filterType = 'all';
        this._filterScope = 'all';
        this._filterCategory = 'all';
        const headerInput = document.getElementById('globalSearchInput');
        if (headerInput) headerInput.value = '';
        this.render();
      });
    }

    const btnEmptyAdd = scopeEl.querySelector('#btnVaultEmptyAdd');
    if (btnEmptyAdd) btnEmptyAdd.addEventListener('click', () => this.openFormModal(null));

    scopeEl.querySelectorAll('[data-vault-open]').forEach(card => {
      card.addEventListener('click', () => {
        const id = card.getAttribute('data-vault-open');
        const item = this._findById(id);
        if (item) this.openItemPreview(item);
      });
    });

    scopeEl.querySelectorAll('[data-vault-pin]').forEach(btn => {
      btn.addEventListener('click', (e) => {
        e.stopPropagation();
        const item = this._findById(btn.getAttribute('data-vault-pin'));
        if (item) this._togglePin(item);
      });
    });

    scopeEl.querySelectorAll('[data-vault-edit]').forEach(btn => {
      btn.addEventListener('click', (e) => {
        e.stopPropagation();
        const item = this._findById(btn.getAttribute('data-vault-edit'));
        if (item) this.openFormModal(item);
      });
    });

    scopeEl.querySelectorAll('[data-vault-delete]').forEach(btn => {
      btn.addEventListener('click', (e) => {
        e.stopPropagation();
        const item = this._findById(btn.getAttribute('data-vault-delete'));
        if (item) this._confirmDelete(item);
      });
    });
  },

  /* ==================== 3. In-App Preview Drawer (Split-Screen / Slide-up) ==================== */

  openItemPreview(item, linkMode = 'reader') {
    if (!item) return;
    const esc = NEXUS.UI.escapeHtml;
    const canEdit = NEXUS.RBAC.can('vault', 'edit');
    const canDelete = NEXUS.RBAC.can('vault', 'delete');
    const metaText = `${item.category || 'เอกสารทั่วไป'} • ${NEXUS.RBAC.getScopeLabel(item.scope)} • อัปเดต ${NEXUS.UI.formatDateTH(item.updatedAt)}`;

    // ปุ่มบนแถบหัวหน้าต่างพรีวิว
    const toolbarHtml = `
      ${item.url ? `
        <button type="button" id="pvCopyBtn" class="btn btn-outline btn-sm" title="คัดลอกลิงก์">
          <i data-lucide="copy"></i> คัดลอก
        </button>
        <a href="${esc(item.driveFileId ? item.previewUrl : item.url)}" target="_blank" rel="noopener" class="btn btn-outline btn-sm">
          <i data-lucide="external-link"></i> เปิดแท็บใหม่
        </a>
      ` : ''}
      ${item.driveFileId && item.downloadUrl ? `
        <a href="${esc(item.downloadUrl)}" target="_blank" rel="noopener" class="btn btn-outline btn-sm">
          <i data-lucide="download"></i> ดาวน์โหลด
        </a>
      ` : ''}
      ${canEdit ? `
        <button type="button" id="pvEditBtn" class="btn btn-outline btn-sm">
          <i data-lucide="pencil"></i> แก้ไข
        </button>
      ` : ''}
      ${canDelete ? `
        <button type="button" id="pvDeleteBtn" class="btn btn-danger btn-sm">
          <i data-lucide="trash-2"></i> ลบ
        </button>
      ` : ''}
    `;

    const tagsHtml = (item.tags && item.tags.length > 0)
      ? `<div class="tag-list">${item.tags.map(t => `<span class="tag-chip">#${esc(t)}</span>`).join('')}</div>`
      : '';

    let bodyHtml = '';

    if (item.type === 'image') {
      const imgSrc = item.thumbUrl || item.url || '';
      bodyHtml = `
        <div style="text-align:center;background:var(--bg-subtle);padding:14px;border-radius:var(--radius-md);border:1px solid var(--border-color);">
          <img
            id="pvZoomImage"
            src="${esc(imgSrc)}"
            alt="${esc(item.title)}"
            style="max-height:62vh;margin:0 auto;border-radius:var(--radius-sm);cursor:zoom-in;"
          />
          <p class="text-xs text-muted" style="margin-top:8px;">คลิกที่รูปภาพเพื่อซูมเต็มหน้าจอ</p>
        </div>
        ${item.summary ? `<div class="reader-card"><p class="text-sm" style="white-space:pre-wrap;">${esc(item.summary)}</p></div>` : ''}
        ${tagsHtml}
      `;
    } else if (item.type === 'file' && item.previewUrl) {
      bodyHtml = `
        <div class="preview-iframe-wrap">
          <iframe src="${esc(item.previewUrl)}" allow="autoplay" title="${esc(item.title)}"></iframe>
        </div>
        ${item.summary ? `<div class="reader-card"><strong>หมายเหตุ / สรุปย่อ</strong><p class="text-sm" style="white-space:pre-wrap;">${esc(item.summary)}</p></div>` : ''}
        ${tagsHtml}
      `;
    } else if (item.type === 'note') {
      bodyHtml = `
        <div class="reader-card" style="background:var(--bg-surface);">
          <div style="display:flex;align-items:center;justify-content:space-between;gap:10px;border-bottom:1px solid var(--border-color);padding-bottom:10px;">
            <span class="badge badge-success">บันทึกย่อ / ระเบียบข้อความ</span>
            <button type="button" id="pvCopyNoteBtn" class="btn btn-primary btn-sm">
              <i data-lucide="clipboard-copy"></i> คัดลอกข้อความทั้งหมด
            </button>
          </div>
          <div class="font-doc" style="font-size:1.05rem;line-height:1.7;white-space:pre-wrap;">${esc(item.summary || 'ไม่มีเนื้อหา')}</div>
        </div>
        ${tagsHtml}
      `;
    } else {
      // โหมดลิงก์เว็บ: สลับดูได้ทั้ง Reader Card และ Live Embed (iframe)
      const embedUrl = this._convertEmbedUrl(item.url);
      bodyHtml = `
        <div style="display:flex;align-items:center;justify-content:space-between;flex-wrap:wrap;gap:10px;">
          <div class="tabs-bar">
            <button type="button" class="tab-btn ${linkMode === 'reader' ? 'active' : ''}" id="pvTabReader">
              <i data-lucide="file-text"></i> Reader Card
            </button>
            <button type="button" class="tab-btn ${linkMode === 'embed' ? 'active' : ''}" id="pvTabEmbed">
              <i data-lucide="globe"></i> Live Embed
            </button>
          </div>
          <span class="text-xs text-muted">หากเว็บปลายทางบล็อกการฝังหน้าจอ ให้กด "เปิดแท็บใหม่"</span>
        </div>

        ${linkMode === 'embed' ? `
          <div class="preview-iframe-wrap">
            <iframe src="${esc(embedUrl)}" allowfullscreen title="${esc(item.title)}"></iframe>
          </div>
        ` : `
          <div class="reader-card">
            <div style="display:flex;align-items:center;gap:8px;">
              <span class="badge badge-navy">${esc(item.category || 'ลิงก์เว็บ')}</span>
              ${item.pinned ? `<span class="badge badge-gold">ปักหมุด</span>` : ''}
            </div>
            <h4 style="font-size:1.1rem;">${esc(item.title)}</h4>
            <p class="text-sm" style="white-space:pre-wrap;color:var(--text-secondary);">${esc(item.summary || 'ไม่มีคำอธิบายย่อเพิ่มเติม')}</p>
            <div style="padding:10px 12px;border-radius:var(--radius-sm);background:var(--bg-surface);border:1px solid var(--border-color);word-break:break-all;font-size:0.84rem;">
              <a href="${esc(item.url)}" target="_blank" rel="noopener">${esc(item.url)}</a>
            </div>
            <div style="display:flex;gap:8px;flex-wrap:wrap;margin-top:4px;">
              <a href="${esc(item.url)}" target="_blank" rel="noopener" class="btn btn-primary btn-sm">
                <i data-lucide="external-link"></i> เปิดเว็บไซต์ต้นฉบับ
              </a>
              <button type="button" id="pvSwitchEmbedBtn" class="btn btn-outline btn-sm">
                <i data-lucide="monitor-play"></i> ลองแสดงผลในหน้าต่างนี้
              </button>
            </div>
          </div>
        `}
        ${tagsHtml}
      `;
    }

    NEXUS.UI.openPreview(item.title, metaText, bodyHtml, toolbarHtml);

    // ผูกปุ่มภายในหน้าต่างพรีวิว
    const btnCopy = document.getElementById('pvCopyBtn');
    if (btnCopy) btnCopy.addEventListener('click', () => NEXUS.UI.copyText(item.url, 'คัดลอกลิงก์แล้ว'));

    const btnCopyNote = document.getElementById('pvCopyNoteBtn');
    if (btnCopyNote) btnCopyNote.addEventListener('click', () => NEXUS.UI.copyText(item.summary || item.title, 'คัดลอกข้อความบันทึกแล้ว'));

    const zoomImg = document.getElementById('pvZoomImage');
    if (zoomImg) zoomImg.addEventListener('click', () => NEXUS.UI.openLightbox(item.thumbUrl || item.url, item.title));

    const tabReader = document.getElementById('pvTabReader');
    if (tabReader) tabReader.addEventListener('click', () => this.openItemPreview(item, 'reader'));

    const tabEmbed = document.getElementById('pvTabEmbed');
    if (tabEmbed) tabEmbed.addEventListener('click', () => this.openItemPreview(item, 'embed'));

    const switchEmbedBtn = document.getElementById('pvSwitchEmbedBtn');
    if (switchEmbedBtn) switchEmbedBtn.addEventListener('click', () => this.openItemPreview(item, 'embed'));

    const btnEdit = document.getElementById('pvEditBtn');
    if (btnEdit) {
      btnEdit.addEventListener('click', () => {
        NEXUS.UI.closePreview();
        this.openFormModal(item);
      });
    }

    const btnDelete = document.getElementById('pvDeleteBtn');
    if (btnDelete) {
      btnDelete.addEventListener('click', () => this._confirmDelete(item));
    }
  },

  /* ==================== 4. Add / Edit Form Modal ==================== */

  openFormModal(editItem = null) {
    if (NEXUS.AUTH.isImpersonating()) {
      NEXUS.UI.toast('อยู่ในโหมดจำลองมุมมอง ไม่สามารถเพิ่มหรือแก้ไขข้อมูลจริงได้', 'error');
      return;
    }

    const isEdit = Boolean(editItem);
    const esc = NEXUS.UI.escapeHtml;
    this._selectedFile = null;

    const initialMode = isEdit
      ? (editItem.type === 'image' || editItem.type === 'file' ? 'file' : (editItem.type === 'note' ? 'note' : 'link'))
      : 'file';

    const scopeOptions = this._getAvailableScopeOptions();
    const categories = this._getWorkCategories();
    const currentCat = isEdit ? (editItem.category || categories[0] || 'เอกสารทั่วไป') : (categories[0] || 'เอกสารทั่วไป');
    const currentScope = isEdit ? editItem.scope : (scopeOptions[0] ? scopeOptions[0].key : 'work_public_participation');

    const bodyHtml = `
      <form id="vaultForm" class="auth-form">
        <!-- แถบเลือกประเภทแหล่งข้อมูล -->
        <div class="form-group">
          <label>รูปแบบข้อมูลที่ต้องการเก็บ</label>
          <div class="tabs-bar" id="vaultModeTabs" style="width:100%;justify-content:space-between;">
            <button type="button" class="tab-btn ${initialMode === 'file' ? 'active' : ''}" data-mode="file" style="flex:1;justify-content:center;">
              <i data-lucide="upload-cloud"></i> อัปโหลดไฟล์/รูป
            </button>
            <button type="button" class="tab-btn ${initialMode === 'link' ? 'active' : ''}" data-mode="link" style="flex:1;justify-content:center;">
              <i data-lucide="link-2"></i> เก็บลิงก์เว็บ
            </button>
            <button type="button" class="tab-btn ${initialMode === 'note' ? 'active' : ''}" data-mode="note" style="flex:1;justify-content:center;">
              <i data-lucide="sticky-note"></i> บันทึกข้อความ
            </button>
          </div>
          <input type="hidden" id="vfMode" value="${initialMode}" />
        </div>

        <!-- โซน 1: อัปโหลดไฟล์เข้า Google Drive -->
        <div id="vfFileZone" class="${initialMode === 'file' ? '' : 'hidden'}">
          <div class="dropzone" id="vfDropzone">
            <i data-lucide="cloud-upload"></i>
            <div style="font-weight:600;font-size:0.92rem;" id="vfFileLabel">
              ${isEdit && editItem.driveFileId
                ? 'มีไฟล์เดิมบน Google Drive แล้ว (คลิกหรือลากวางเพื่อเปลี่ยนไฟล์ใหม่)'
                : 'คลิกเลือกไฟล์ หรือลากไฟล์มาวางที่นี่'}
            </div>
            <div class="text-xs text-muted" style="margin-top:4px;">
              รองรับ PDF, Word, Excel, PowerPoint, รูปภาพ และ TXT (ไม่เกิน ${NEXUS.CONFIG.MAX_UPLOAD_MB} MB)
            </div>
            <input type="file" id="vfFileInput" class="hidden" />
          </div>
        </div>

        <!-- โซน 2: เก็บลิงก์ + Smart Link Fetcher -->
        <div id="vfLinkZone" class="form-group ${initialMode === 'link' ? '' : 'hidden'}">
          <label for="vfUrl">URL เว็บไซต์ / ลิงก์ Google Workspace</label>
          <div class="input-group-inline">
            <input type="url" id="vfUrl" value="${isEdit ? esc(editItem.url) : ''}" placeholder="https://..." />
            <button type="button" id="btnFetchLinkMeta" class="btn btn-outline btn-sm">
              <i data-lucide="wand-2"></i> ดึงชื่อเว็บอัตโนมัติ
            </button>
          </div>
        </div>

        <!-- ฟิลด์กลางของทุกประเภท -->
        <div class="form-group">
          <label for="vfTitle">ชื่อเรื่องเอกสาร / ลิงก์ <span style="color:var(--danger);">*</span></label>
          <input type="text" id="vfTitle" value="${isEdit ? esc(editItem.title) : ''}" placeholder="เช่น แนวทางประเมิน ITA ประจำปี 2570" required />
        </div>

        <div class="form-row">
          <div class="form-group">
            <label for="vfCategory">หมวดหมู่เอกสาร</label>
            <input type="text" id="vfCategory" list="vaultCategoryDatalist" value="${esc(currentCat)}" placeholder="เลือกหรือพิมพ์หมวดหมู่ใหม่" />
            <datalist id="vaultCategoryDatalist">
              ${categories.map(c => `<option value="${esc(c)}"></option>`).join('')}
            </datalist>
          </div>

          <div class="form-group">
            <label for="vfScope">ขอบเขตสิทธิ์การมองเห็น (Scope)</label>
            <select id="vfScope">
              ${scopeOptions.map(s => `
                <option value="${esc(s.key)}"${currentScope === s.key ? ' selected' : ''}>${esc(s.label)}</option>
              `).join('')}
            </select>
          </div>
        </div>

        <div class="form-group">
          <label for="vfSummary" id="vfSummaryLabel">${initialMode === 'note' ? 'เนื้อหาบันทึก / ระเบียบย่อ' : 'คำอธิบายย่อ / เลขที่หนังสือ / หมายเหตุ'}</label>
          <textarea id="vfSummary" rows="${initialMode === 'note' ? 6 : 3}" placeholder="สรุปใจความสำคัญเพื่อให้ค้นหาเจอง่ายในภายหลัง...">${isEdit ? esc(editItem.summary) : ''}</textarea>
        </div>

        <div class="form-row" style="align-items:end;">
          <div class="form-group">
            <label for="vfTags">แท็กค้นหา (คั่นด้วยเครื่องหมายลูกน้ำ ,)</label>
            <input type="text" id="vfTags" value="${isEdit && Array.isArray(editItem.tags) ? esc(editItem.tags.join(', ')) : ''}" placeholder="เช่น ITA, หนังสือสั่งการ, ด่วน" />
          </div>

          <div class="form-group">
            <label class="check-chip" style="height:42px;justify-content:center;">
              <input type="checkbox" id="vfPinned" ${isEdit && editItem.pinned ? 'checked' : ''} />
              <span>ปักหมุดไว้บนหน้าแรกและด้านบนสุด</span>
            </label>
          </div>
        </div>
      </form>
    `;

    const footerHtml = `
      <button type="button" class="btn btn-outline" onclick="NEXUS.UI.closeModal()">ยกเลิก</button>
      <button type="button" id="btnVaultSave" class="btn btn-primary">
        <i data-lucide="save"></i> ${isEdit ? 'บันทึกการแก้ไข' : 'บันทึกเข้าคลังเอกสาร'}
      </button>
    `;

    NEXUS.UI.openModal(
      isEdit ? 'แก้ไขรายการในคลังเอกสาร' : 'เพิ่มเอกสาร / ลิงก์เข้าคลัง (Smart Vault)',
      bodyHtml,
      footerHtml,
      { large: true }
    );

    this._bindFormModalEvents(editItem);
  },

  _bindFormModalEvents(editItem) {
    const modeInput = document.getElementById('vfMode');
    const fileZone = document.getElementById('vfFileZone');
    const linkZone = document.getElementById('vfLinkZone');
    const summaryLabel = document.getElementById('vfSummaryLabel');
    const summaryInput = document.getElementById('vfSummary');

    // สลับโหมดไฟล์ / ลิงก์ / บันทึกย่อ
    document.querySelectorAll('#vaultModeTabs [data-mode]').forEach(btn => {
      btn.addEventListener('click', () => {
        const mode = btn.getAttribute('data-mode');
        if (modeInput) modeInput.value = mode;

        document.querySelectorAll('#vaultModeTabs [data-mode]').forEach(b => {
          b.classList.toggle('active', b.getAttribute('data-mode') === mode);
        });

        if (fileZone) fileZone.classList.toggle('hidden', mode !== 'file');
        if (linkZone) linkZone.classList.toggle('hidden', mode !== 'link');
        if (summaryLabel) {
          summaryLabel.textContent = mode === 'note'
            ? 'เนื้อหาบันทึก / ระเบียบย่อ'
            : 'คำอธิบายย่อ / เลขที่หนังสือ / หมายเหตุ';
        }
        if (summaryInput) summaryInput.rows = mode === 'note' ? 6 : 3;
      });
    });

    // Dropzone & File Picker
    const dropzone = document.getElementById('vfDropzone');
    const fileInput = document.getElementById('vfFileInput');
    const fileLabel = document.getElementById('vfFileLabel');
    const titleInput = document.getElementById('vfTitle');

    const handlePickedFile = (file) => {
      if (!file) return;
      const sizeMB = file.size / (1024 * 1024);
      if (sizeMB > NEXUS.CONFIG.MAX_UPLOAD_MB) {
        NEXUS.UI.toast(`ไฟล์ขนาด ${sizeMB.toFixed(1)} MB เกินขีดจำกัด ${NEXUS.CONFIG.MAX_UPLOAD_MB} MB`, 'error');
        return;
      }
      this._selectedFile = file;
      if (fileLabel) {
        fileLabel.textContent = `เลือกไฟล์แล้ว: ${file.name} (${sizeMB.toFixed(2)} MB)`;
      }
      // เติมชื่อเรื่องอัตโนมัติจากชื่อไฟล์ (ตัดนามสกุลออก) หากยังว่างอยู่
      if (titleInput && !titleInput.value.trim()) {
        titleInput.value = file.name.replace(/\.[^/.]+$/, '');
      }
    };

    if (dropzone && fileInput) {
      dropzone.addEventListener('click', () => fileInput.click());
      fileInput.addEventListener('change', (e) => {
        if (e.target.files && e.target.files[0]) handlePickedFile(e.target.files[0]);
      });
      dropzone.addEventListener('dragover', (e) => {
        e.preventDefault();
        dropzone.classList.add('dragover');
      });
      dropzone.addEventListener('dragleave', () => dropzone.classList.remove('dragover'));
      dropzone.addEventListener('drop', (e) => {
        e.preventDefault();
        dropzone.classList.remove('dragover');
        if (e.dataTransfer.files && e.dataTransfer.files[0]) {
          handlePickedFile(e.dataTransfer.files[0]);
        }
      });
    }

    // ปุ่มดึงหัวข้อเว็บอัตโนมัติ (Smart Link Fetcher)
    const btnFetch = document.getElementById('btnFetchLinkMeta');
    if (btnFetch) {
      btnFetch.addEventListener('click', async () => {
        const urlVal = (document.getElementById('vfUrl').value || '').trim();
        if (!/^https?:\/\//i.test(urlVal)) {
          NEXUS.UI.toast('กรุณาวาง URL ที่ขึ้นต้นด้วย https:// หรือ http://', 'error');
          return;
        }
        try {
          btnFetch.disabled = true;
          NEXUS.UI.showLoading('กำลังดึงชื่อเรื่องจากเว็บไซต์ปลายทาง...');
          const res = await NEXUS.API.call('vault_fetch_meta', { url: urlVal });
          if (res.meta) {
            if (res.meta.title && titleInput) titleInput.value = res.meta.title;
            if (res.meta.summary && summaryInput && !summaryInput.value.trim()) {
              summaryInput.value = res.meta.summary;
            }
          }
          NEXUS.UI.toast(res.warning || 'ดึงชื่อเรื่องและคำอธิบายเรียบร้อย', res.warning ? 'info' : 'success');
        } catch (err) {
          NEXUS.UI.toast(err.message || 'ไม่สามารถดึงข้อมูลจากลิงก์ได้', 'error');
        } finally {
          btnFetch.disabled = false;
          NEXUS.UI.hideLoading();
        }
      });
    }

    // ปุ่มบันทึกข้อมูลส่งไปยัง Google Sheets + Drive
    const btnSave = document.getElementById('btnVaultSave');
    if (btnSave) {
      btnSave.addEventListener('click', () => this._submitVaultForm(editItem));
    }
  },

  async _submitVaultForm(editItem) {
    const isEdit = Boolean(editItem);
    const mode = (document.getElementById('vfMode').value || 'link').trim();
    const title = (document.getElementById('vfTitle').value || '').trim();
    const category = (document.getElementById('vfCategory').value || 'เอกสารทั่วไป').trim();
    const scope = (document.getElementById('vfScope').value || 'work_public_participation').trim();
    const summary = (document.getElementById('vfSummary').value || '').trim();
    const url = (document.getElementById('vfUrl').value || '').trim();
    const tagsRaw = (document.getElementById('vfTags').value || '').trim();
    const pinned = Boolean(document.getElementById('vfPinned').checked);

    if (!title) {
      NEXUS.UI.toast('กรุณาระบุชื่อเรื่องเอกสารหรือลิงก์', 'error');
      return;
    }
    if (mode === 'link' && !url) {
      NEXUS.UI.toast('กรุณาวาง URL ลิงก์ที่ต้องการจัดเก็บ', 'error');
      return;
    }
    if (mode === 'file' && !isEdit && !this._selectedFile) {
      NEXUS.UI.toast('กรุณาเลือกไฟล์หรือลากวางไฟล์ที่ต้องการอัปโหลด', 'error');
      return;
    }

    const tags = tagsRaw.split(',').map(t => t.trim()).filter(Boolean);
    const payload = {
      title,
      category,
      scope,
      summary,
      tags,
      pinned,
      type: mode === 'file' ? (isEdit ? editItem.type : 'file') : mode,
      url: mode === 'link' ? url : (isEdit ? editItem.url : '')
    };

    if (isEdit) payload.id = editItem.id;

    try {
      if (mode === 'file' && this._selectedFile) {
        NEXUS.UI.showLoading('กำลังอัปโหลดไฟล์ขึ้น Google Drive และบันทึกข้อมูล...');
        const fileObj = await NEXUS.API.fileToBase64(this._selectedFile);
        payload.file = fileObj;
        payload.type = fileObj.mimeType.startsWith('image/') ? 'image' : 'file';
      } else {
        NEXUS.UI.showLoading(isEdit ? 'กำลังบันทึกการแก้ไข...' : 'กำลังบันทึกข้อมูลลง Google Sheets...');
      }

      const action = isEdit ? 'vault_update' : 'vault_create';
      const res = await NEXUS.API.call(action, payload);

      if (res.item) {
        if (isEdit) {
          const idx = NEXUS.STATE.vaultItems.findIndex(x => x.id === res.item.id);
          if (idx >= 0) NEXUS.STATE.vaultItems[idx] = res.item;
        } else {
          NEXUS.STATE.vaultItems.unshift(res.item);
        }
        this._sortVaultState();
      }

      this._selectedFile = null;
      NEXUS.UI.closeModal();
      this.render();
      NEXUS.UI.toast(isEdit ? 'อัปเดตรายการในคลังเอกสารเรียบร้อย' : 'เพิ่มรายการเข้าคลังเอกสารเรียบร้อย', 'success');
    } catch (err) {
      NEXUS.UI.toast(err.message || 'บันทึกข้อมูลไม่สำเร็จ', 'error');
    } finally {
      NEXUS.UI.hideLoading();
    }
  },

  /* ==================== 5. Quick Pin & Delete Actions ==================== */

  async _togglePin(item) {
    if (NEXUS.AUTH.isImpersonating()) {
      NEXUS.UI.toast('อยู่ในโหมดจำลองมุมมอง ไม่สามารถแก้ไขข้อมูลจริงได้', 'error');
      return;
    }
    try {
      NEXUS.UI.showLoading('กำลังอัปเดตสถานะปักหมุด...');
      const res = await NEXUS.API.call('vault_update', {
        id: item.id,
        pinned: !item.pinned
      });
      if (res.item) {
        const idx = NEXUS.STATE.vaultItems.findIndex(x => x.id === item.id);
        if (idx >= 0) NEXUS.STATE.vaultItems[idx] = res.item;
        this._sortVaultState();
      }
      this.render();
      NEXUS.UI.toast(item.pinned ? 'ยกเลิกปักหมุดแล้ว' : 'ปักหมุดรายการนี้แล้ว', 'success');
    } catch (err) {
      NEXUS.UI.toast(err.message || 'อัปเดตสถานะปักหมุดไม่สำเร็จ', 'error');
    } finally {
      NEXUS.UI.hideLoading();
    }
  },

  _confirmDelete(item) {
    if (NEXUS.AUTH.isImpersonating()) {
      NEXUS.UI.toast('อยู่ในโหมดจำลองมุมมอง ไม่สามารถลบข้อมูลจริงได้', 'error');
      return;
    }

    const esc = NEXUS.UI.escapeHtml;
    const bodyHtml = `
      <p>ต้องการลบรายการ <strong>"${esc(item.title)}"</strong> ออกจากคลังเอกสารใช่หรือไม่?</p>
      ${item.driveFileId
        ? `<p class="text-sm text-muted">ไฟล์ที่แนบบน Google Drive จะถูกย้ายไปยังถังขยะโดยอัตโนมัติ</p>`
        : ''}
    `;
    const footerHtml = `
      <button type="button" class="btn btn-outline" onclick="NEXUS.UI.closeModal()">ยกเลิก</button>
      <button type="button" id="btnConfirmVaultDelete" class="btn btn-maroon">
        <i data-lucide="trash-2"></i> ยืนยันการลบ
      </button>
    `;

    NEXUS.UI.openModal('ยืนยันการลบรายการเอกสาร', bodyHtml, footerHtml);

    const btnConfirm = document.getElementById('btnConfirmVaultDelete');
    if (btnConfirm) {
      btnConfirm.addEventListener('click', async () => {
        try {
          NEXUS.UI.showLoading('กำลังลบรายการและจัดการไฟล์...');
          await NEXUS.API.call('vault_delete', { id: item.id });
          NEXUS.STATE.vaultItems = NEXUS.STATE.vaultItems.filter(x => x.id !== item.id);
          NEXUS.UI.closeModal();
          NEXUS.UI.closePreview();
          this.render();
          NEXUS.UI.toast('ลบรายการเรียบร้อยแล้ว', 'success');
        } catch (err) {
          NEXUS.UI.toast(err.message || 'ลบรายการไม่สำเร็จ', 'error');
        } finally {
          NEXUS.UI.hideLoading();
        }
      });
    }
  },

  /* ==================== 6. Admin Work Categories Manager ==================== */

  openCategoryManagerModal() {
    const esc = NEXUS.UI.escapeHtml;
    let workingList = [...this._getWorkCategories()];

    const renderListHtml = () => workingList.map((cat, idx) => `
      <div class="checklist-item">
        <span style="font-weight:500;">${esc(cat)}</span>
        <button type="button" class="btn-icon-sm" data-remove-cat="${idx}" title="ลบหมวดหมู่นี้" style="color:var(--danger);">
          <i data-lucide="trash-2"></i>
        </button>
      </div>
    `).join('');

    const bodyHtml = `
      <div class="form-group">
        <label for="newCatInput">เพิ่มหมวดหมู่เอกสารกลางของหน่วยงาน</label>
        <div class="input-group-inline">
          <input type="text" id="newCatInput" placeholder="เช่น โครงการชุมชนยั่งยืน" />
          <button type="button" id="btnAddNewCat" class="btn btn-primary btn-sm">
            <i data-lucide="plus"></i> เพิ่ม
          </button>
        </div>
      </div>
      <div id="catManagerList" class="checklist-list">${renderListHtml()}</div>
    `;

    const footerHtml = `
      <button type="button" class="btn btn-outline" onclick="NEXUS.UI.closeModal()">ปิด</button>
      <button type="button" id="btnSaveCategories" class="btn btn-primary">
        <i data-lucide="save"></i> บันทึกลง Google Sheets
      </button>
    `;

    NEXUS.UI.openModal('จัดการหมวดหมู่คลังเอกสารกลาง', bodyHtml, footerHtml);

    const refreshCatDom = () => {
      const box = document.getElementById('catManagerList');
      if (!box) return;
      box.innerHTML = renderListHtml();
      box.querySelectorAll('[data-remove-cat]').forEach(btn => {
        btn.addEventListener('click', () => {
          const i = Number(btn.getAttribute('data-remove-cat'));
          workingList.splice(i, 1);
          refreshCatDom();
        });
      });
      if (window.lucide) window.lucide.createIcons({ nodes: [box] });
    };

    refreshCatDom();

    const btnAdd = document.getElementById('btnAddNewCat');
    const inputEl = document.getElementById('newCatInput');
    if (btnAdd && inputEl) {
      btnAdd.addEventListener('click', () => {
        const val = inputEl.value.trim();
        if (!val) return;
        if (!workingList.includes(val)) {
          workingList.push(val);
          inputEl.value = '';
          refreshCatDom();
        }
      });
    }

    const btnSave = document.getElementById('btnSaveCategories');
    if (btnSave) {
      btnSave.addEventListener('click', async () => {
        try {
          NEXUS.UI.showLoading('กำลังบันทึกหมวดหมู่เอกสาร...');
          await NEXUS.API.call('personal_settings_save', {
            key: 'work_categories',
            value: workingList
          });
          if (!NEXUS.STATE.settings) NEXUS.STATE.settings = {};
          NEXUS.STATE.settings.workCategories = workingList;
          NEXUS.UI.closeModal();
          this.render();
          NEXUS.UI.toast('อัปเดตหมวดหมู่คลังเอกสารเรียบร้อย', 'success');
        } catch (err) {
          NEXUS.UI.toast(err.message || 'บันทึกหมวดหมู่ไม่สำเร็จ', 'error');
        } finally {
          NEXUS.UI.hideLoading();
        }
      });
    }
  },

  /* ==================== 7. Internal Data & URL Helpers ==================== */

  _getAccessibleItems() {
    const all = Array.isArray(NEXUS.STATE.vaultItems) ? NEXUS.STATE.vaultItems : [];
    const user = NEXUS.AUTH.getActiveUser();
    const uid = user ? user.userId : '';
    return all.filter(it => NEXUS.RBAC.canAccessScope(it.scope) || it.createdBy === uid);
  },

  _getFilteredItems() {
    const q = this._searchQuery.toLowerCase();
    return this._getAccessibleItems().filter(it => {
      if (this._filterType === 'pinned' && !it.pinned) return false;
      if (this._filterType !== 'all' && this._filterType !== 'pinned' && it.type !== this._filterType) return false;
      if (this._filterScope !== 'all' && it.scope !== this._filterScope) return false;
      if (this._filterCategory !== 'all' && it.category !== this._filterCategory) return false;

      if (q) {
        const hay = [it.title, it.category, it.summary, (it.tags || []).join(' '), it.url].join(' ').toLowerCase();
        if (!hay.includes(q)) return false;
      }
      return true;
    });
  },

  _getAvailableScopeOptions() {
    const allowed = NEXUS.RBAC.getAllowedScopes();
    if (allowed.includes('all')) return this.WORK_SCOPES;
    const matched = this.WORK_SCOPES.filter(s => allowed.includes(s.key));
    return matched.length > 0 ? matched : [this.WORK_SCOPES[0]];
  },

  _getWorkCategories() {
    const saved = NEXUS.STATE.settings && Array.isArray(NEXUS.STATE.settings.workCategories)
      ? NEXUS.STATE.settings.workCategories
      : [];
    return saved.length > 0 ? saved : this.DEFAULT_CATEGORIES;
  },

  _getAllCategories(items) {
    const set = new Set(this._getWorkCategories());
    items.forEach(it => {
      if (it.category) set.add(it.category);
    });
    return Array.from(set);
  },

  _findById(id) {
    return (NEXUS.STATE.vaultItems || []).find(x => x.id === id) || null;
  },

  _sortVaultState() {
    NEXUS.STATE.vaultItems.sort((a, b) => {
      if (a.pinned !== b.pinned) return a.pinned ? -1 : 1;
      return String(b.updatedAt || '').localeCompare(String(a.updatedAt || ''));
    });
  },

  /**
   * แปลงลิงก์ Google Workspace และ YouTube ให้พร้อมฝังใน Live Embed iframe
   */
  _convertEmbedUrl(rawUrl) {
    const url = String(rawUrl || '').trim();
    if (!url) return '';

    // Google Drive file link -> /preview
    const driveMatch = url.match(/drive\.google\.com\/file\/d\/([^/]+)/i);
    if (driveMatch) return `https://drive.google.com/file/d/${driveMatch[1]}/preview`;

    // Google Docs / Sheets / Slides -> /preview
    const gdocMatch = url.match(/(docs\.google\.com\/(?:document|spreadsheets|presentation)\/d\/[^/]+)/i);
    if (gdocMatch) return `https://${gdocMatch[1]}/preview`;

    // YouTube watch / youtu.be -> /embed/
    const ytWatch = url.match(/(?:youtube\.com\/watch\?v=|youtu\.be\/)([A-Za-z0-9_-]{6,})/i);
    if (ytWatch) return `https://www.youtube.com/embed/${ytWatch[1]}`;

    return url;
  },

  _getTypeMeta(type) {
    if (type === 'file') return { icon: 'file-text', label: 'ไฟล์เอกสาร', bg: 'var(--navy-100)', color: 'var(--navy-800)' };
    if (type === 'image') return { icon: 'image', label: 'รูปภาพ', bg: 'var(--gold-100)', color: 'var(--gold-600)' };
    if (type === 'note') return { icon: 'sticky-note', label: 'บันทึกย่อ', bg: 'var(--success-bg)', color: 'var(--success)' };
    return { icon: 'link-2', label: 'ลิงก์เว็บ', bg: 'var(--info-bg)', color: 'var(--info)' };
  }
};
