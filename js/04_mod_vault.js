/**
 * js/04_mod_vault.js
 * โมดูลคลังเอกสารและลิงก์ (Smart Vault)
 * - ตัดระบบขอบเขตการมองเห็น (Data Scopes) ออกทั้งหมด
 * - รองรับจัดการ/เพิ่มหมวดหมู่เอกสารเองได้ (ซิงก์ Google Sheets + แคชสำรองในเครื่อง)
 * - รองรับสลับมุมมองการ์ด/ตาราง, พรีวิวเอกสารในแอป และส่งลิงก์เปิดใน QR <-> Web Bridge
 * เชื่อมต่อ API หลังบ้าน: vault_list, vault_create, vault_update, vault_delete,
 * vault_fetch_meta, personal_settings_save
 */
window.NEXUS = window.NEXUS || {};

NEXUS.MOD_VAULT = {
  _searchQuery: '',
  _filterType: 'all',       // 'all' | 'pinned' | 'file' | 'image' | 'link' | 'note'
  _filterCategory: 'all',
  _viewMode: 'grid',        // 'grid' | 'list'
  _selectedFile: null,
  _loading: false,

  DEFAULT_CATEGORIES: [
    'หนังสือสั่งการและระเบียบ',
    'แบบฟอร์มและคู่มือ',
    'เอกสารประชุมและรายงาน',
    'ลิงก์และแหล่งข้อมูล',
    'ทั่วไป'
  ],

  /* ==================== 1. Render หลัก ==================== */

  render(container) {
    const el = container || document.getElementById('mainContent');
    if (!el) return;

    const esc = NEXUS.UI.escapeHtml;
    const items = this._getItems();
    const categories = this._getAllCategories(items);
    const isImp = NEXUS.AUTH.isImpersonating();

    el.innerHTML = `
      <div class="section-header">
        <div class="section-title">
          <i data-lucide="folder-kanban"></i>
          <span>คลังเอกสารและลิงก์ (Smart Vault)</span>
          <span class="badge badge-navy" id="vaultCountBadge">${items.length} รายการ</span>
        </div>

        <div class="section-actions">
          <button type="button" id="btnVaultSync" class="btn btn-outline btn-sm" title="โหลดข้อมูลล่าสุดจาก Google Sheets">
            <i data-lucide="refresh-cw"></i> ซิงก์ข้อมูล
          </button>
          <button type="button" id="btnVaultManageCat" class="btn btn-outline btn-sm" ${isImp ? 'disabled' : ''}>
            <i data-lucide="tags"></i> จัดการหมวดหมู่
          </button>
          <button type="button" id="btnVaultAdd" class="btn btn-primary btn-sm" ${isImp ? 'disabled' : ''}>
            <i data-lucide="plus"></i> เพิ่มเอกสาร/ลิงก์
          </button>
        </div>
      </div>

      <!-- แถบค้นหา + เลือกหมวดหมู่ + สลับมุมมอง + กรองประเภท -->
      <div class="card" style="padding:14px 16px;margin-bottom:16px;">
        <div class="vault-toolbar" style="margin-bottom:12px;">
          <div class="input-with-icon" style="flex:1;min-width:220px;">
            <i data-lucide="search"></i>
            <input
              type="search"
              id="vaultSearchInput"
              class="form-control"
              value="${esc(this._searchQuery)}"
              placeholder="ค้นหาชื่อเอกสาร, หมวดหมู่, แท็ก, คำอธิบาย หรือ URL..."
            />
          </div>

          <div style="display:flex;gap:8px;flex-wrap:wrap;align-items:center;">
            <select id="vaultCategorySelect" class="form-control" style="width:auto;min-width:190px;" aria-label="กรองตามหมวดหมู่เอกสาร">
              <option value="all"${this._filterCategory === 'all' ? ' selected' : ''}>ทุกหมวดหมู่ (${items.length})</option>
              ${categories.map(cat => {
                const count = items.filter(i => (i.category || 'ทั่วไป') === cat).length;
                return `<option value="${esc(cat)}"${this._filterCategory === cat ? ' selected' : ''}>${esc(cat)} (${count})</option>`;
              }).join('')}
            </select>

            <div class="tabs-bar">
              <button type="button" class="tab-btn ${this._viewMode === 'grid' ? 'active' : ''}" data-vault-view="grid" title="มุมมองการ์ด">
                <i data-lucide="layout-grid"></i>
              </button>
              <button type="button" class="tab-btn ${this._viewMode === 'list' ? 'active' : ''}" data-vault-view="list" title="มุมมองตาราง">
                <i data-lucide="list"></i>
              </button>
            </div>
          </div>
        </div>

        <div class="filter-pills" id="vaultTypePills" style="margin-bottom:0;">
          ${this._renderTypePillsHtml(items)}
        </div>
      </div>

      <!-- พื้นที่แสดงรายการเอกสาร -->
      <div id="vaultListWrap">${this._renderCollectionHtml()}</div>
    `;

    this._bindEvents(el);
    this._bindCollectionEvents(el);
    if (window.lucide) window.lucide.createIcons();
  },

  _renderTypePillsHtml(items) {
    const counts = {
      all: items.length,
      pinned: items.filter(i => i.pinned).length,
      file: items.filter(i => i.type === 'file').length,
      image: items.filter(i => i.type === 'image').length,
      link: items.filter(i => i.type === 'link').length,
      note: items.filter(i => i.type === 'note').length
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

  /* ==================== 2. Sync & Collection Rendering ==================== */

  async loadVault(silent = false) {
    if (this._loading) return;
    this._loading = true;
    try {
      if (!silent) NEXUS.UI.showLoading('กำลังซิงก์ข้อมูลคลังเอกสาร...');
      const res = await NEXUS.API.call('vault_list');
      NEXUS.STATE.vaultItems = Array.isArray(res.items) ? res.items : [];
      this._sortItems();
      if (NEXUS.STATE.activeTab === 'vault') this.render();
      if (!silent) NEXUS.UI.toast(`ซิงก์คลังเอกสารแล้ว (${NEXUS.STATE.vaultItems.length} รายการ)`, 'success');
    } catch (err) {
      if (!silent) NEXUS.UI.toast(err.message || 'ซิงก์คลังเอกสารไม่สำเร็จ', 'error');
    } finally {
      this._loading = false;
      if (!silent) NEXUS.UI.hideLoading();
    }
  },

  _renderCollectionHtml() {
    const esc = NEXUS.UI.escapeHtml;
    const allItems = this._getItems();
    const filtered = this._getFilteredItems();
    const isImp = NEXUS.AUTH.isImpersonating();

    const countBadge = document.getElementById('vaultCountBadge');
    if (countBadge) countBadge.textContent = filtered.length + ' รายการ';

    if (filtered.length === 0) {
      const hasFilter = Boolean(this._searchQuery || this._filterType !== 'all' || this._filterCategory !== 'all');
      return `
        <div class="empty-state">
          <i data-lucide="folder-open"></i>
          <h3 style="margin-bottom:6px;">
            ${allItems.length === 0 ? 'คลังเอกสารยังไม่มีรายการ' : 'ไม่พบเอกสารที่ตรงกับเงื่อนไข'}
          </h3>
          <p class="text-sm text-muted" style="margin-bottom:16px;">
            ${allItems.length === 0
              ? 'เริ่มเก็บไฟล์ PDF, รูปภาพ, ลิงก์เว็บ หรือบันทึกข้อความ พร้อมจัดหมวดหมู่เองได้ตามต้องการ'
              : 'ลองล้างตัวกรองหรือเปลี่ยนคำค้นหาใหม่อีกครั้ง'}
          </p>
          <div style="display:flex;justify-content:center;gap:8px;flex-wrap:wrap;">
            ${hasFilter ? `
              <button type="button" id="btnVaultResetFilters" class="btn btn-outline btn-sm">
                <i data-lucide="rotate-ccw"></i> ล้างตัวกรอง
              </button>
            ` : ''}
            ${!isImp ? `
              <button type="button" id="btnVaultEmptyAdd" class="btn btn-primary btn-sm">
                <i data-lucide="plus"></i> เพิ่มเอกสาร/ลิงก์แรก
              </button>
            ` : ''}
          </div>
        </div>
      `;
    }

    if (this._viewMode === 'list') {
      return this._renderTableHtml(filtered, esc, isImp);
    }

    return `
      <div class="vault-grid">
        ${filtered.map(it => {
          const meta = this._getTypeMeta(it.type);
          const tags = this._normalizeTags(it.tags);
          const hasUrl = Boolean(it.url || it.previewUrl);
          return `
            <article class="vault-card card-interactive ${it.pinned ? 'is-pinned' : ''}" data-vault-open="${esc(it.id)}">
              <div class="vault-card-head">
                <div class="vault-type-icon" style="background:${meta.bg};color:${meta.color};">
                  <i data-lucide="${meta.icon}"></i>
                </div>
                <div style="flex:1;min-width:0;">
                  <div class="vault-card-title">${esc(it.title)}</div>
                  <div class="text-xs text-muted" style="margin-top:2px;">${esc(it.category || 'ทั่วไป')}</div>
                </div>
                ${!isImp ? `
                  <button
                    type="button"
                    class="btn-icon-sm"
                    data-vault-pin="${esc(it.id)}"
                    title="${it.pinned ? 'เลิกปักหมุด' : 'ปักหมุด'}"
                    style="${it.pinned ? 'color:var(--gold-600);border-color:var(--gold-500);background:var(--gold-50);' : ''}"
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
                <div style="display:flex;align-items:center;gap:6px;min-width:0;">
                  <span class="badge badge-muted">${esc(meta.label)}</span>
                  <span class="text-xs text-muted">${esc(NEXUS.UI.formatDateTH(it.updatedAt))}</span>
                </div>

                <div style="display:flex;align-items:center;gap:4px;">
                  ${hasUrl ? `
                    <button type="button" class="btn-icon-sm" data-vault-qr="${esc(it.id)}" title="เปิดใน QR ↔ Web Bridge">
                      <i data-lucide="qr-code"></i>
                    </button>
                  ` : ''}
                  ${!isImp ? `
                    <button type="button" class="btn-icon-sm" data-vault-edit="${esc(it.id)}" title="แก้ไข">
                      <i data-lucide="pencil"></i>
                    </button>
                    <button type="button" class="btn-icon-sm" data-vault-delete="${esc(it.id)}" title="ลบ" style="color:var(--danger);">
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

  _renderTableHtml(items, esc, isImp) {
    return `
      <div class="table-wrap">
        <table class="data-table">
          <thead>
            <tr>
              <th>ชื่อเอกสาร / ลิงก์</th>
              <th>หมวดหมู่</th>
              <th>ประเภท</th>
              <th>อัปเดตล่าสุด</th>
              <th style="text-align:right;">จัดการ</th>
            </tr>
          </thead>
          <tbody>
            ${items.map(it => {
              const meta = this._getTypeMeta(it.type);
              const hasUrl = Boolean(it.url || it.previewUrl);
              return `
                <tr class="card-interactive" data-vault-open="${esc(it.id)}">
                  <td>
                    <div style="display:flex;align-items:center;gap:10px;min-width:190px;">
                      <span class="vault-type-icon" style="width:32px;height:32px;border-radius:8px;background:${meta.bg};color:${meta.color};flex-shrink:0;">
                        <i data-lucide="${meta.icon}" style="width:16px;height:16px;"></i>
                      </span>
                      <div style="min-width:0;">
                        <div style="font-weight:600;">${it.pinned ? '📌 ' : ''}${esc(it.title)}</div>
                        ${it.summary ? `<div class="text-xs text-muted" style="max-width:340px;white-space:nowrap;overflow:hidden;text-overflow:ellipsis;">${esc(it.summary)}</div>` : ''}
                      </div>
                    </div>
                  </td>
                  <td><span class="badge badge-muted">${esc(it.category || 'ทั่วไป')}</span></td>
                  <td><span class="badge badge-navy">${esc(meta.label)}</span></td>
                  <td class="text-xs text-muted" style="white-space:nowrap;">${esc(NEXUS.UI.formatDateTH(it.updatedAt))}</td>
                  <td style="text-align:right;white-space:nowrap;">
                    <div style="display:inline-flex;gap:4px;">
                      ${hasUrl ? `
                        <button type="button" class="btn-icon-sm" data-vault-qr="${esc(it.id)}" title="QR / พรีวิว">
                          <i data-lucide="qr-code"></i>
                        </button>
                      ` : ''}
                      ${!isImp ? `
                        <button type="button" class="btn-icon-sm" data-vault-pin="${esc(it.id)}" title="${it.pinned ? 'เลิกปักหมุด' : 'ปักหมุด'}">
                          <i data-lucide="pin"></i>
                        </button>
                        <button type="button" class="btn-icon-sm" data-vault-edit="${esc(it.id)}" title="แก้ไข">
                          <i data-lucide="pencil"></i>
                        </button>
                        <button type="button" class="btn-icon-sm" data-vault-delete="${esc(it.id)}" title="ลบ" style="color:var(--danger);">
                          <i data-lucide="trash-2"></i>
                        </button>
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

  _refreshListOnly() {
    const wrap = document.getElementById('vaultListWrap');
    if (!wrap) return;
    wrap.innerHTML = this._renderCollectionHtml();
    this._bindCollectionEvents(wrap);
    if (window.lucide) window.lucide.createIcons({ nodes: [wrap] });
  },

  /* ==================== 3. Event Binding ==================== */

  _bindEvents(container) {
    const btnSync = container.querySelector('#btnVaultSync');
    if (btnSync) btnSync.addEventListener('click', () => this.loadVault(false));

    const btnManageCat = container.querySelector('#btnVaultManageCat');
    if (btnManageCat) btnManageCat.addEventListener('click', () => this.openCategoryManagerModal());

    const btnAdd = container.querySelector('#btnVaultAdd');
    if (btnAdd) btnAdd.addEventListener('click', () => this.openFormModal(null));

    const searchInput = container.querySelector('#vaultSearchInput');
    if (searchInput) {
      searchInput.addEventListener('input', (e) => {
        this._searchQuery = String(e.target.value || '').trim();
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

    container.querySelectorAll('[data-vault-view]').forEach(btn => {
      btn.addEventListener('click', () => {
        this._viewMode = btn.getAttribute('data-vault-view') || 'grid';
        container.querySelectorAll('[data-vault-view]').forEach(b => {
          b.classList.toggle('active', b.getAttribute('data-vault-view') === this._viewMode);
        });
        this._refreshListOnly();
      });
    });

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

  _bindCollectionEvents(scopeEl) {
    const btnReset = scopeEl.querySelector('#btnVaultResetFilters');
    if (btnReset) {
      btnReset.addEventListener('click', () => {
        this._searchQuery = '';
        this._filterType = 'all';
        this._filterCategory = 'all';
        this.render();
      });
    }

    const btnEmptyAdd = scopeEl.querySelector('#btnVaultEmptyAdd');
    if (btnEmptyAdd) btnEmptyAdd.addEventListener('click', () => this.openFormModal(null));

    scopeEl.querySelectorAll('[data-vault-open]').forEach(el => {
      el.addEventListener('click', () => {
        const item = this._findById(el.getAttribute('data-vault-open'));
        if (item) this.openItemPreview(item);
      });
    });

    scopeEl.querySelectorAll('[data-vault-qr]').forEach(btn => {
      btn.addEventListener('click', (e) => {
        e.stopPropagation();
        const item = this._findById(btn.getAttribute('data-vault-qr'));
        if (!item) return;
        const targetUrl = item.driveFileId ? (item.previewUrl || item.url) : item.url;
        if (NEXUS.MOD_QR_BRIDGE && typeof NEXUS.MOD_QR_BRIDGE.open === 'function') {
          NEXUS.MOD_QR_BRIDGE.open({ url: targetUrl, autoCamera: false });
        } else if (targetUrl) {
          NEXUS.UI.copyText(targetUrl, 'คัดลอกลิงก์แล้ว');
        }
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

  /* ==================== 4. In-App Preview Drawer ==================== */

  openItemPreview(item, linkMode = 'reader') {
    if (!item) return;
    const esc = NEXUS.UI.escapeHtml;
    const isImp = NEXUS.AUTH.isImpersonating();
    const tags = this._normalizeTags(item.tags);
    const openUrl = item.driveFileId ? (item.previewUrl || item.url) : item.url;
    const metaText = `${item.category || 'ทั่วไป'} • อัปเดต ${NEXUS.UI.formatDateTH(item.updatedAt)}`;

    const toolbarHtml = `
      ${openUrl ? `
        <button type="button" id="vPvQr" class="btn btn-outline btn-sm">
          <i data-lucide="qr-code"></i> QR Bridge
        </button>
        <button type="button" id="vPvCopy" class="btn btn-outline btn-sm">
          <i data-lucide="copy"></i> คัดลอกลิงก์
        </button>
        <a href="${esc(openUrl)}" target="_blank" rel="noopener" class="btn btn-outline btn-sm">
          <i data-lucide="external-link"></i> เปิดแท็บใหม่
        </a>
      ` : ''}
      ${item.driveFileId && item.downloadUrl ? `
        <a href="${esc(item.downloadUrl)}" target="_blank" rel="noopener" class="btn btn-outline btn-sm">
          <i data-lucide="download"></i> ดาวน์โหลด
        </a>
      ` : ''}
      ${!isImp ? `
        <button type="button" id="vPvEdit" class="btn btn-outline btn-sm">
          <i data-lucide="pencil"></i> แก้ไข
        </button>
        <button type="button" id="vPvDelete" class="btn btn-danger btn-sm">
          <i data-lucide="trash-2"></i> ลบ
        </button>
      ` : ''}
    `;

    const tagsHtml = tags.length > 0
      ? `<div class="tag-list">${tags.map(t => `<span class="tag-chip">#${esc(t)}</span>`).join('')}</div>`
      : '';

    let bodyHtml = '';

    if (item.type === 'image') {
      const imgSrc = item.thumbUrl || item.url || '';
      bodyHtml = `
        <div style="text-align:center;background:var(--bg-subtle);padding:14px;border-radius:var(--radius-md);border:1px solid var(--border-color);">
          <img
            id="vPvZoomImg"
            src="${esc(imgSrc)}"
            alt="${esc(item.title)}"
            style="max-height:62vh;margin:0 auto;border-radius:var(--radius-sm);cursor:zoom-in;"
          />
          <p class="text-xs text-muted" style="margin-top:8px;">คลิกที่รูปภาพเพื่อซูมเต็มจอ</p>
        </div>
        ${item.summary ? `<div class="reader-card"><p class="text-sm" style="white-space:pre-wrap;">${esc(item.summary)}</p></div>` : ''}
        ${tagsHtml}
      `;
    } else if (item.type === 'file' && item.previewUrl) {
      bodyHtml = `
        <div class="preview-iframe-wrap">
          <iframe src="${esc(item.previewUrl)}" allow="autoplay" title="${esc(item.title)}"></iframe>
        </div>
        ${item.summary ? `<div class="reader-card"><strong>รายละเอียดเพิ่มเติม</strong><p class="text-sm" style="white-space:pre-wrap;">${esc(item.summary)}</p></div>` : ''}
        ${tagsHtml}
      `;
    } else if (item.type === 'note') {
      bodyHtml = `
        <div class="reader-card" style="background:var(--bg-surface);">
          <div style="display:flex;align-items:center;justify-content:space-between;gap:10px;border-bottom:1px solid var(--border-color);padding-bottom:10px;">
            <span class="badge badge-navy">${esc(item.category || 'บันทึกย่อ')}</span>
            <button type="button" id="vPvCopyNote" class="btn btn-primary btn-sm">
              <i data-lucide="clipboard-copy"></i> คัดลอกข้อความ
            </button>
          </div>
          <div class="font-doc" style="font-size:1.05rem;line-height:1.7;white-space:pre-wrap;">${esc(item.summary || 'ไม่มีเนื้อหา')}</div>
        </div>
        ${tagsHtml}
      `;
    } else {
      const embedUrl = this._convertEmbedUrl(item.url);
      bodyHtml = `
        <div style="display:flex;align-items:center;justify-content:space-between;flex-wrap:wrap;gap:10px;">
          <div class="tabs-bar">
            <button type="button" class="tab-btn ${linkMode === 'reader' ? 'active' : ''}" id="vPvTabReader">
              <i data-lucide="file-text"></i> Reader Card
            </button>
            <button type="button" class="tab-btn ${linkMode === 'embed' ? 'active' : ''}" id="vPvTabEmbed">
              <i data-lucide="globe"></i> Live Embed
            </button>
          </div>
          <span class="text-xs text-muted">หากเว็บปลายทางไม่แสดง ให้กด "เปิดแท็บใหม่"</span>
        </div>

        ${linkMode === 'embed' ? `
          <div class="preview-iframe-wrap">
            <iframe src="${esc(embedUrl)}" allowfullscreen title="${esc(item.title)}"></iframe>
          </div>
        ` : `
          <div class="reader-card">
            <span class="badge badge-navy" style="align-self:flex-start;">${esc(item.category || 'ลิงก์เว็บ')}</span>
            <h4 style="font-size:1.08rem;">${esc(item.title)}</h4>
            <p class="text-sm" style="white-space:pre-wrap;color:var(--text-secondary);">${esc(item.summary || 'ไม่มีคำอธิบายเพิ่มเติม')}</p>
            ${item.url ? `
              <div style="padding:10px 12px;border-radius:var(--radius-sm);background:var(--bg-surface);border:1px solid var(--border-color);word-break:break-all;font-size:0.84rem;">
                <a href="${esc(item.url)}" target="_blank" rel="noopener">${esc(item.url)}</a>
              </div>
              <div style="display:flex;gap:8px;flex-wrap:wrap;margin-top:4px;">
                <a href="${esc(item.url)}" target="_blank" rel="noopener" class="btn btn-primary btn-sm">
                  <i data-lucide="external-link"></i> เปิดลิงก์ต้นฉบับ
                </a>
                <button type="button" id="vPvSwitchEmbed" class="btn btn-outline btn-sm">
                  <i data-lucide="monitor-play"></i> ลองแสดงผลในหน้านี้
                </button>
              </div>
            ` : ''}
          </div>
        `}
        ${tagsHtml}
      `;
    }

    NEXUS.UI.openPreview(item.title, metaText, bodyHtml, toolbarHtml);

    const btnQr = document.getElementById('vPvQr');
    if (btnQr) {
      btnQr.addEventListener('click', () => {
        if (NEXUS.MOD_QR_BRIDGE && typeof NEXUS.MOD_QR_BRIDGE.open === 'function') {
          NEXUS.MOD_QR_BRIDGE.open({ url: openUrl, autoCamera: false });
        }
      });
    }

    const btnCopy = document.getElementById('vPvCopy');
    if (btnCopy) btnCopy.addEventListener('click', () => NEXUS.UI.copyText(openUrl, 'คัดลอกลิงก์แล้ว'));

    const btnCopyNote = document.getElementById('vPvCopyNote');
    if (btnCopyNote) btnCopyNote.addEventListener('click', () => NEXUS.UI.copyText(item.summary || item.title, 'คัดลอกบันทึกข้อความแล้ว'));

    const zoomImg = document.getElementById('vPvZoomImg');
    if (zoomImg) zoomImg.addEventListener('click', () => NEXUS.UI.openLightbox(item.thumbUrl || item.url, item.title));

    const tabReader = document.getElementById('vPvTabReader');
    if (tabReader) tabReader.addEventListener('click', () => this.openItemPreview(item, 'reader'));

    const tabEmbed = document.getElementById('vPvTabEmbed');
    if (tabEmbed) tabEmbed.addEventListener('click', () => this.openItemPreview(item, 'embed'));

    const btnSwitchEmbed = document.getElementById('vPvSwitchEmbed');
    if (btnSwitchEmbed) btnSwitchEmbed.addEventListener('click', () => this.openItemPreview(item, 'embed'));

    const btnEdit = document.getElementById('vPvEdit');
    if (btnEdit) {
      btnEdit.addEventListener('click', () => {
        NEXUS.UI.closePreview();
        this.openFormModal(item);
      });
    }

    const btnDelete = document.getElementById('vPvDelete');
    if (btnDelete) btnDelete.addEventListener('click', () => this._confirmDelete(item));
  },

  /* ==================== 5. Add / Edit Document Modal ==================== */

  openFormModal(editItem = null) {
    if (NEXUS.AUTH.isImpersonating()) {
      return NEXUS.UI.toast('กรุณาออกจากโหมดจำลองมุมมองก่อนเพิ่มหรือแก้ไขเอกสาร', 'error');
    }

    const isEdit = Boolean(editItem);
    const esc = NEXUS.UI.escapeHtml;
    this._selectedFile = null;

    const initialMode = isEdit
      ? (editItem.type === 'image' || editItem.type === 'file' ? 'file' : (editItem.type === 'note' ? 'note' : 'link'))
      : 'file';

    const categories = this._getAllCategories(this._getItems());
    const currentCat = isEdit ? (editItem.category || categories[0] || 'ทั่วไป') : (categories[0] || 'ทั่วไป');
    const maxMB = (NEXUS.CONFIG && NEXUS.CONFIG.MAX_UPLOAD_MB) ? NEXUS.CONFIG.MAX_UPLOAD_MB : 15;
    const tagsList = isEdit ? this._normalizeTags(editItem.tags) : [];

    const bodyHtml = `
      <form id="vaultItemForm" class="auth-form">
        <div class="form-group">
          <label>รูปแบบเอกสาร</label>
          <div class="tabs-bar" id="vaultModeTabs" style="width:100%;justify-content:space-between;">
            <button type="button" class="tab-btn ${initialMode === 'file' ? 'active' : ''}" data-vf-mode="file" style="flex:1;justify-content:center;">
              <i data-lucide="upload-cloud"></i> อัปโหลดไฟล์/รูป
            </button>
            <button type="button" class="tab-btn ${initialMode === 'link' ? 'active' : ''}" data-vf-mode="link" style="flex:1;justify-content:center;">
              <i data-lucide="link-2"></i> เก็บลิงก์เว็บ
            </button>
            <button type="button" class="tab-btn ${initialMode === 'note' ? 'active' : ''}" data-vf-mode="note" style="flex:1;justify-content:center;">
              <i data-lucide="sticky-note"></i> บันทึกข้อความ
            </button>
          </div>
          <input type="hidden" id="vfMode" value="${initialMode}" />
        </div>

        <div id="vfFileZone" class="${initialMode === 'file' ? '' : 'hidden'}">
          <div class="dropzone" id="vfDropzone">
            <i data-lucide="cloud-upload"></i>
            <div style="font-weight:600;font-size:0.92rem;" id="vfFileLabel">
              ${isEdit && editItem.driveFileId
                ? 'มีไฟล์เดิมบน Google Drive แล้ว (คลิกหรือลากวางเพื่อเปลี่ยนไฟล์ใหม่)'
                : 'คลิกเลือกไฟล์ หรือลากไฟล์มาวางที่นี่'}
            </div>
            <div class="text-xs text-muted" style="margin-top:4px;">
              รองรับ PDF, Word, Excel, PowerPoint และรูปภาพ (ขนาดไม่เกิน ${maxMB} MB)
            </div>
            <input type="file" id="vfFileInput" class="hidden" />
          </div>
        </div>

        <div id="vfLinkZone" class="form-group ${initialMode === 'link' ? '' : 'hidden'}">
          <label for="vfUrl">ลิงก์ URL</label>
          <div class="input-group-inline">
            <input type="url" id="vfUrl" value="${isEdit ? esc(editItem.url) : ''}" placeholder="https://..." />
            <button type="button" id="btnVfFetchMeta" class="btn btn-outline btn-sm">
              <i data-lucide="wand-2"></i> ดึงชื่อเว็บ
            </button>
          </div>
        </div>

        <div class="form-group">
          <label for="vfTitle">ชื่อเอกสาร / หัวข้อ <span style="color:var(--danger);">*</span></label>
          <input type="text" id="vfTitle" value="${isEdit ? esc(editItem.title) : ''}" placeholder="เช่น คู่มือแนวทางปฏิบัติงาน ประจำปี 2569" required />
        </div>

        <div class="form-row">
          <div class="form-group">
            <label for="vfCategory">หมวดหมู่เอกสาร (เลือกเดิมหรือพิมพ์สร้างใหม่ได้เลย)</label>
            <div class="input-group-inline">
              <input
                type="text"
                id="vfCategory"
                list="vfCatDatalist"
                value="${esc(currentCat)}"
                placeholder="เลือกหรือพิมพ์หมวดหมู่ใหม่"
              />
              <button type="button" id="btnVfQuickAddCat" class="btn btn-outline btn-sm" title="เพิ่มหมวดหมู่ใหม่เข้าสู่รายการทันที">
                <i data-lucide="plus"></i> เพิ่มหมวด
              </button>
            </div>
            <datalist id="vfCatDatalist">
              ${categories.map(c => `<option value="${esc(c)}"></option>`).join('')}
            </datalist>
          </div>

          <div class="form-group">
            <label for="vfTags">แท็กค้นหา (คั่นด้วยเครื่องหมาย ,)</label>
            <input type="text" id="vfTags" value="${esc(tagsList.join(', '))}" placeholder="เช่น คู่มือ, ด่วน, 2569" />
          </div>
        </div>

        <div class="form-group">
          <label for="vfSummary" id="vfSummaryLabel">${initialMode === 'note' ? 'เนื้อหาบันทึกข้อความ' : 'คำอธิบายย่อ / เลขที่หนังสือ / หมายเหตุ'}</label>
          <textarea id="vfSummary" rows="${initialMode === 'note' ? 6 : 3}" placeholder="ระบุรายละเอียดสำคัญเพื่อให้ค้นหาเจอง่ายในภายหลัง...">${isEdit ? esc(editItem.summary) : ''}</textarea>
        </div>

        <label class="check-chip" style="justify-content:center;">
          <input type="checkbox" id="vfPinned" ${isEdit && editItem.pinned ? 'checked' : ''} />
          <span>ปักหมุดเอกสารนี้ไว้ด้านบนสุด (และแสดงบนหน้าแรก)</span>
        </label>
      </form>
    `;

    const footerHtml = `
      <button type="button" class="btn btn-outline" onclick="NEXUS.UI.closeModal()">ยกเลิก</button>
      <button type="button" id="btnVfSave" class="btn btn-primary">
        <i data-lucide="save"></i> ${isEdit ? 'บันทึกการแก้ไข' : 'บันทึกลงคลังเอกสาร'}
      </button>
    `;

    NEXUS.UI.openModal(
      isEdit ? 'แก้ไขเอกสารในคลัง' : 'เพิ่มเอกสาร / ลิงก์ลงคลัง',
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
    const titleInput = document.getElementById('vfTitle');
    const catInput = document.getElementById('vfCategory');
    const maxMB = (NEXUS.CONFIG && NEXUS.CONFIG.MAX_UPLOAD_MB) ? NEXUS.CONFIG.MAX_UPLOAD_MB : 15;

    document.querySelectorAll('#vaultModeTabs [data-vf-mode]').forEach(btn => {
      btn.addEventListener('click', () => {
        const mode = btn.getAttribute('data-vf-mode');
        if (modeInput) modeInput.value = mode;

        document.querySelectorAll('#vaultModeTabs [data-vf-mode]').forEach(b => {
          b.classList.toggle('active', b.getAttribute('data-vf-mode') === mode);
        });

        if (fileZone) fileZone.classList.toggle('hidden', mode !== 'file');
        if (linkZone) linkZone.classList.toggle('hidden', mode !== 'link');
        if (summaryLabel) {
          summaryLabel.textContent = mode === 'note'
            ? 'เนื้อหาบันทึกข้อความ'
            : 'คำอธิบายย่อ / เลขที่หนังสือ / หมายเหตุ';
        }
        if (summaryInput) summaryInput.rows = mode === 'note' ? 6 : 3;
      });
    });

    // ปุ่มเพิ่มหมวดหมู่ใหม่ด่วนจากในฟอร์ม
    const btnQuickCat = document.getElementById('btnVfQuickAddCat');
    if (btnQuickCat && catInput) {
      btnQuickCat.addEventListener('click', async () => {
        const newCat = window.prompt('พิมพ์ชื่อหมวดหมู่เอกสารใหม่ที่ต้องการเพิ่ม:', catInput.value.trim());
        const clean = String(newCat || '').trim();
        if (!clean) return;
        catInput.value = clean;

        const datalist = document.getElementById('vfCatDatalist');
        if (datalist && !Array.from(datalist.options).some(o => o.value === clean)) {
          const opt = document.createElement('option');
          opt.value = clean;
          datalist.appendChild(opt);
        }

        await this._ensureCategorySaved(clean, false);
        NEXUS.UI.toast(`เพิ่มหมวดหมู่ "${clean}" แล้ว`, 'success');
      });
    }

    const dropzone = document.getElementById('vfDropzone');
    const fileInput = document.getElementById('vfFileInput');
    const fileLabel = document.getElementById('vfFileLabel');

    const handlePickedFile = (file) => {
      if (!file) return;
      const sizeMB = file.size / (1024 * 1024);
      if (sizeMB > maxMB) {
        NEXUS.UI.toast(`ไฟล์ขนาด ${sizeMB.toFixed(1)} MB เกินขีดจำกัด ${maxMB} MB`, 'error');
        return;
      }
      this._selectedFile = file;
      if (fileLabel) fileLabel.textContent = `เลือกไฟล์แล้ว: ${file.name} (${sizeMB.toFixed(2)} MB)`;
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
        if (e.dataTransfer.files && e.dataTransfer.files[0]) handlePickedFile(e.dataTransfer.files[0]);
      });
    }

    const btnFetch = document.getElementById('btnVfFetchMeta');
    if (btnFetch) {
      btnFetch.addEventListener('click', async () => {
        const urlVal = (document.getElementById('vfUrl').value || '').trim();
        if (!/^https?:\/\//i.test(urlVal)) {
          NEXUS.UI.toast('กรุณาวาง URL ที่ขึ้นต้นด้วย http:// หรือ https://', 'error');
          return;
        }
        try {
          btnFetch.disabled = true;
          NEXUS.UI.showLoading('กำลังดึงชื่อเรื่องจากลิงก์...');
          const res = await NEXUS.API.call('vault_fetch_meta', { url: urlVal });
          if (res.meta) {
            if (res.meta.title && titleInput) titleInput.value = res.meta.title;
            if (res.meta.summary && summaryInput && !summaryInput.value.trim()) {
              summaryInput.value = res.meta.summary;
            }
          }
          NEXUS.UI.toast(res.warning || 'ดึงข้อมูลเว็บเรียบร้อย', res.warning ? 'info' : 'success');
        } catch (err) {
          NEXUS.UI.toast(err.message || 'ดึงชื่อเว็บไม่สำเร็จ', 'error');
        } finally {
          btnFetch.disabled = false;
          NEXUS.UI.hideLoading();
        }
      });
    }

    const btnSave = document.getElementById('btnVfSave');
    if (btnSave) {
      btnSave.addEventListener('click', () => this._submitForm(editItem));
    }
  },

  async _submitForm(editItem) {
    const isEdit = Boolean(editItem);
    const mode = (document.getElementById('vfMode').value || 'link').trim();
    const title = (document.getElementById('vfTitle').value || '').trim();
    const category = (document.getElementById('vfCategory').value || 'ทั่วไป').trim() || 'ทั่วไป';
    const summary = (document.getElementById('vfSummary').value || '').trim();
    const url = (document.getElementById('vfUrl').value || '').trim();
    const tagsRaw = (document.getElementById('vfTags').value || '').trim();
    const pinned = Boolean(document.getElementById('vfPinned').checked);

    if (!title) return NEXUS.UI.toast('กรุณาระบุชื่อเอกสารหรือหัวข้อ', 'error');
    if (mode === 'link' && !url) return NEXUS.UI.toast('กรุณาวางลิงก์ URL', 'error');
    if (mode === 'file' && !isEdit && !this._selectedFile) {
      return NEXUS.UI.toast('กรุณาเลือกไฟล์หรือลากวางไฟล์ที่ต้องการอัปโหลด', 'error');
    }

    const payload = {
      title,
      category,
      summary,
      scope: 'all', // คงค่าไว้เบื้องหลังเพื่อความเข้ากันได้กับหลังบ้านเดิม โดยไม่แสดงให้ผู้ใช้ตั้งค่า
      tags: tagsRaw.split(',').map(t => t.trim()).filter(Boolean),
      pinned,
      type: mode === 'file' ? (isEdit ? editItem.type : 'file') : mode,
      url: mode === 'link' ? url : (isEdit ? editItem.url : '')
    };
    if (isEdit) payload.id = editItem.id;

    try {
      if (mode === 'file' && this._selectedFile) {
        NEXUS.UI.showLoading('กำลังอัปโหลดไฟล์เข้า Google Drive และบันทึก...');
        const fileObj = await this._prepareFilePayload(this._selectedFile);
        payload.file = fileObj;
        payload.type = String(fileObj.mimeType || '').startsWith('image/') ? 'image' : 'file';
      } else {
        NEXUS.UI.showLoading(isEdit ? 'กำลังบันทึกการแก้ไข...' : 'กำลังบันทึกลงคลังเอกสาร...');
      }

      const action = isEdit ? 'vault_update' : 'vault_create';
      const res = await NEXUS.API.call(action, payload);

      if (!Array.isArray(NEXUS.STATE.vaultItems)) NEXUS.STATE.vaultItems = [];
      if (res.item) {
        if (isEdit) {
          const idx = NEXUS.STATE.vaultItems.findIndex(x => x.id === res.item.id);
          if (idx >= 0) NEXUS.STATE.vaultItems[idx] = res.item;
        } else {
          NEXUS.STATE.vaultItems.unshift(res.item);
        }
        this._sortItems();
      }

      // หากพิมพ์หมวดหมู่ใหม่ ให้บันทึกลงรายการหมวดหมู่โดยอัตโนมัติ
      this._ensureCategorySaved(category, true);

      this._selectedFile = null;
      NEXUS.UI.closeModal();
      this.render();
      NEXUS.UI.toast(isEdit ? 'อัปเดตเอกสารเรียบร้อยแล้ว' : 'บันทึกลงคลังเอกสารเรียบร้อยแล้ว', 'success');
    } catch (err) {
      NEXUS.UI.toast(err.message || 'บันทึกเอกสารไม่สำเร็จ', 'error');
    } finally {
      NEXUS.UI.hideLoading();
    }
  },

  async _prepareFilePayload(file) {
    if (NEXUS.API && typeof NEXUS.API.fileToBase64 === 'function') {
      const res = await NEXUS.API.fileToBase64(file);
      if (res && typeof res === 'object') return res;
      return {
        name: file.name,
        fileName: file.name,
        mimeType: file.type || 'application/octet-stream',
        base64: String(res || '')
      };
    }
    const b64 = await NEXUS.UI.readFileAsBase64(file);
    return {
      name: file.name,
      fileName: file.name,
      mimeType: file.type || 'application/octet-stream',
      base64: b64
    };
  },

  /* ==================== 6. จัดการหมวดหมู่เอกสารเอง (Category Manager) ==================== */

  openCategoryManagerModal() {
    if (NEXUS.AUTH.isImpersonating()) {
      return NEXUS.UI.toast('กรุณาออกจากโหมดจำลองมุมมองก่อนจัดการหมวดหมู่', 'error');
    }

    const esc = NEXUS.UI.escapeHtml;
    let workingList = [...this._getSavedCategories()];

    const renderListHtml = () => {
      if (workingList.length === 0) {
        return `<p class="text-xs text-muted" style="text-align:center;padding:14px;">ยังไม่มีหมวดหมู่ที่กำหนดไว้</p>`;
      }
      return workingList.map((cat, idx) => `
        <div class="checklist-item">
          <span style="font-weight:500;">${esc(cat)}</span>
          <button type="button" class="btn-icon-sm" data-rm-vcat="${idx}" title="ลบหมวดหมู่" style="color:var(--danger);">
            <i data-lucide="trash-2"></i>
          </button>
        </div>
      `).join('');
    };

    const bodyHtml = `
      <form id="vCatAddForm" class="form-group" autocomplete="off">
        <label for="newVaultCatInput">เพิ่มหมวดหมู่เอกสารใหม่</label>
        <div class="input-group-inline">
          <input type="text" id="newVaultCatInput" placeholder="เช่น คำสั่งแต่งตั้ง, โครงการ 2569, คู่มือระบบ..." />
          <button type="submit" id="btnAddVaultCat" class="btn btn-primary btn-sm">
            <i data-lucide="plus"></i> เพิ่ม
          </button>
        </div>
      </form>
      <div id="vaultCatManagerList" class="checklist-list" style="max-height:320px;overflow-y:auto;">${renderListHtml()}</div>
      <p class="text-xs text-muted" style="margin-top:10px;">
        หมายเหตุ: การลบหมวดหมู่จะไม่ลบเอกสารเดิมที่บันทึกไว้ในคลัง
      </p>
    `;

    const footerHtml = `
      <button type="button" class="btn btn-outline" onclick="NEXUS.UI.closeModal()">ปิด</button>
      <button type="button" id="btnSaveVaultCats" class="btn btn-primary">
        <i data-lucide="save"></i> บันทึกหมวดหมู่
      </button>
    `;

    NEXUS.UI.openModal('จัดการหมวดหมู่เอกสาร (Smart Vault)', bodyHtml, footerHtml);

    const refreshDom = () => {
      const box = document.getElementById('vaultCatManagerList');
      if (!box) return;
      box.innerHTML = renderListHtml();
      box.querySelectorAll('[data-rm-vcat]').forEach(btn => {
        btn.addEventListener('click', () => {
          workingList.splice(Number(btn.getAttribute('data-rm-vcat')), 1);
          refreshDom();
        });
      });
      if (window.lucide) window.lucide.createIcons({ nodes: [box] });
    };

    refreshDom();

    const addForm = document.getElementById('vCatAddForm');
    const inputEl = document.getElementById('newVaultCatInput');
    if (addForm && inputEl) {
      addForm.addEventListener('submit', (e) => {
        e.preventDefault();
        const val = inputEl.value.trim();
        if (!val) return;
        if (workingList.includes(val)) {
          NEXUS.UI.toast('มีหมวดหมู่นี้อยู่แล้ว', 'warning');
          return;
        }
        workingList.push(val);
        inputEl.value = '';
        inputEl.focus();
        refreshDom();
      });
    }

    const btnSave = document.getElementById('btnSaveVaultCats');
    if (btnSave) {
      btnSave.addEventListener('click', async () => {
        const finalList = workingList.length > 0 ? workingList : [...this.DEFAULT_CATEGORIES];
        try {
          NEXUS.UI.showLoading('กำลังบันทึกหมวดหมู่เอกสาร...');
          await this._persistCategories(finalList);
          NEXUS.UI.closeModal();
          this.render();
          NEXUS.UI.toast('บันทึกหมวดหมู่เอกสารเรียบร้อยแล้ว', 'success');
        } catch (err) {
          NEXUS.UI.toast(err.message || 'บันทึกหมวดหมู่ไม่สำเร็จ', 'error');
        } finally {
          NEXUS.UI.hideLoading();
        }
      });
    }
  },

  async _ensureCategorySaved(categoryName, silent = true) {
    const clean = String(categoryName || '').trim();
    if (!clean) return;
    const list = [...this._getSavedCategories()];
    if (list.includes(clean)) return;
    list.push(clean);
    try {
      await this._persistCategories(list);
    } catch (err) {
      if (!silent) NEXUS.UI.toast('เก็บหมวดหมู่ไว้ในเครื่องแล้ว (ซิงก์ Sheets ไม่สำเร็จ)', 'warning');
    }
  },

  async _persistCategories(list) {
    if (!NEXUS.STATE.settings) NEXUS.STATE.settings = {};
    NEXUS.STATE.settings.vaultCategories = list;
    NEXUS.STATE.settings.vault_categories = list;
    try {
      localStorage.setItem('nexus_vault_categories', JSON.stringify(list));
    } catch (e) {}

    if (NEXUS.AUTH && !NEXUS.AUTH.isImpersonating()) {
      await NEXUS.API.call('personal_settings_save', {
        key: 'vault_categories',
        value: list
      });
    }
  },

  /* ==================== 7. Toggle Pin & Delete ==================== */

  async _togglePin(item) {
    try {
      NEXUS.UI.showLoading('กำลังอัปเดตสถานะปักหมุด...');
      const res = await NEXUS.API.call('vault_update', {
        id: item.id,
        pinned: !item.pinned
      });
      if (res.item) {
        const idx = NEXUS.STATE.vaultItems.findIndex(x => x.id === item.id);
        if (idx >= 0) NEXUS.STATE.vaultItems[idx] = res.item;
        this._sortItems();
      }
      this.render();
      NEXUS.UI.toast(item.pinned ? 'ยกเลิกปักหมุดแล้ว' : 'ปักหมุดเอกสารเรียบร้อย', 'success');
    } catch (err) {
      NEXUS.UI.toast(err.message || 'อัปเดตปักหมุดไม่สำเร็จ', 'error');
    } finally {
      NEXUS.UI.hideLoading();
    }
  },

  _confirmDelete(item) {
    const esc = NEXUS.UI.escapeHtml;
    const bodyHtml = `
      <p>ต้องการลบเอกสาร <strong>"${esc(item.title)}"</strong> ออกจากคลังใช่หรือไม่?</p>
      ${item.driveFileId ? `<p class="text-sm text-muted">ไฟล์ที่อัปโหลดบน Google Drive จะถูกย้ายไปยังถังขยะโดยอัตโนมัติ</p>` : ''}
    `;
    const footerHtml = `
      <button type="button" class="btn btn-outline" onclick="NEXUS.UI.closeModal()">ยกเลิก</button>
      <button type="button" id="btnConfirmVaultDel" class="btn btn-maroon">
        <i data-lucide="trash-2"></i> ยืนยันการลบ
      </button>
    `;

    NEXUS.UI.openModal('ยืนยันการลบเอกสาร', bodyHtml, footerHtml);

    const btn = document.getElementById('btnConfirmVaultDel');
    if (btn) {
      btn.addEventListener('click', async () => {
        try {
          NEXUS.UI.showLoading('กำลังลบรายการ...');
          await NEXUS.API.call('vault_delete', { id: item.id });
          NEXUS.STATE.vaultItems = this._getItems().filter(x => x.id !== item.id);
          NEXUS.UI.closeModal();
          NEXUS.UI.closePreview();
          this.render();
          NEXUS.UI.toast('ลบเอกสารเรียบร้อยแล้ว', 'success');
        } catch (err) {
          NEXUS.UI.toast(err.message || 'ลบเอกสารไม่สำเร็จ', 'error');
        } finally {
          NEXUS.UI.hideLoading();
        }
      });
    }
  },

  /* ==================== 8. Internal Helpers ==================== */

  _getItems() {
    return Array.isArray(NEXUS.STATE.vaultItems) ? NEXUS.STATE.vaultItems : [];
  },

  _getFilteredItems() {
    const q = this._searchQuery.toLowerCase();
    return this._getItems().filter(it => {
      if (this._filterType === 'pinned' && !it.pinned) return false;
      if (this._filterType !== 'all' && this._filterType !== 'pinned' && it.type !== this._filterType) return false;
      if (this._filterCategory !== 'all' && (it.category || 'ทั่วไป') !== this._filterCategory) return false;
      if (q) {
        const hay = [
          it.title,
          it.category,
          it.summary,
          this._normalizeTags(it.tags).join(' '),
          it.url
        ].join(' ').toLowerCase();
        if (!hay.includes(q)) return false;
      }
      return true;
    });
  },

  _getSavedCategories() {
    const st = NEXUS.STATE && NEXUS.STATE.settings ? NEXUS.STATE.settings : {};
    const candidates = [st.vaultCategories, st.vault_categories];
    for (const raw of candidates) {
      if (Array.isArray(raw) && raw.length > 0) return raw;
      if (typeof raw === 'string' && raw.trim()) {
        try {
          const parsed = JSON.parse(raw);
          if (Array.isArray(parsed) && parsed.length > 0) return parsed;
        } catch (e) {}
      }
    }

    try {
      const cached = localStorage.getItem('nexus_vault_categories');
      if (cached) {
        const parsed = JSON.parse(cached);
        if (Array.isArray(parsed) && parsed.length > 0) return parsed;
      }
    } catch (e) {}

    return [...this.DEFAULT_CATEGORIES];
  },

  _getAllCategories(items) {
    const set = new Set(this._getSavedCategories());
    (items || []).forEach(it => {
      if (it && it.category) set.add(String(it.category).trim());
    });
    return Array.from(set).filter(Boolean);
  },

  _normalizeTags(tags) {
    if (Array.isArray(tags)) return tags.map(t => String(t || '').trim()).filter(Boolean);
    if (typeof tags === 'string') return tags.split(',').map(t => t.trim()).filter(Boolean);
    return [];
  },

  _findById(id) {
    return this._getItems().find(x => x.id === id) || null;
  },

  _sortItems() {
    if (!Array.isArray(NEXUS.STATE.vaultItems)) return;
    NEXUS.STATE.vaultItems.sort((a, b) => {
      if (Boolean(a.pinned) !== Boolean(b.pinned)) return a.pinned ? -1 : 1;
      return String(b.updatedAt || '').localeCompare(String(a.updatedAt || ''));
    });
  },

  _convertEmbedUrl(rawUrl) {
    const url = String(rawUrl || '').trim();
    if (!url) return '';
    const driveMatch = url.match(/drive\.google\.com\/file\/d\/([^/]+)/i);
    if (driveMatch) return `https://drive.google.com/file/d/${driveMatch[1]}/preview`;
    const gdocMatch = url.match(/(docs\.google\.com\/(?:document|spreadsheets|presentation)\/d\/[^/]+)/i);
    if (gdocMatch) return `https://${gdocMatch[1]}/preview`;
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
