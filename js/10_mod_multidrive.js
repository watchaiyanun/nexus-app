/**
 * js/10_mod_multidrive.js
 * โมดูลเสริม Multi-Drive Hub (แบบที่ 1: Multi-Bridge)
 * เปิดดู ค้นหา และเช็กพื้นที่ Google Drive จากหลายอีเมลในหน้าเดียว
 */
window.NEXUS = window.NEXUS || {};

NEXUS.MOD_MULTIDRIVE = {
  STORAGE_KEY: 'nexus_multidrive_accounts_v1',
  _accounts: [],
  _activeAccountId: '',
  _breadcrumbsByAcc: {},   // { [accId]: [{ id, name }] }
  _folders: [],
  _files: [],
  _isLoading: false,
  _errorMsg: '',
  _searchQuery: '',
  _searchMode: false,
  _searchResults: [],      // [{ account, folder, file }]
  _viewMode: 'grid',       // 'grid' | 'list'
  _typeFilter: 'all',      // 'all' | 'folder' | 'pdf' | 'image' | 'doc' | 'other'

  COLOR_PALETTE: ['#0f2544', '#7f1d1d', '#0f766e', '#b45309', '#1d4ed8', '#4338ca'],

  render(container) {
    const el = container || document.getElementById('mainContent');
    if (!el) return;

    this._loadAccountsFromStorage();
    if (!this._activeAccountId && this._accounts.length > 0) {
      this._activeAccountId = this._accounts[0].id;
    }

    const esc = NEXUS.UI.escapeHtml;
    const activeAcc = this._getActiveAccount();

    el.innerHTML = `
      <div class="section-header">
        <div class="section-title">
          <i data-lucide="hard-drive"></i>
          <span>Multi-Drive Hub (หลายอีเมลในหน้าเดียว)</span>
          <span class="badge badge-navy">${this._accounts.length} บัญชี</span>
        </div>
        <div class="section-actions">
          <button type="button" id="btnMdManageAccounts" class="btn btn-outline btn-sm">
            <i data-lucide="settings-2"></i> จัดการบัญชี Drive
          </button>
          <button type="button" id="btnMdAddAccount" class="btn btn-primary btn-sm">
            <i data-lucide="plus"></i> เพิ่มบัญชี Drive
          </button>
        </div>
      </div>

      ${this._renderAccountCardsHtml()}

      ${this._accounts.length === 0 ? this._renderEmptyAccountsHtml() : `
        <div class="card" style="padding:14px 16px;margin-bottom:14px;">
          <div class="vault-toolbar" style="margin-bottom:10px;">
            <div class="input-with-icon" style="flex:1;min-width:220px;">
              <i data-lucide="search"></i>
              <input
                type="search"
                id="mdSearchInput"
                class="form-control"
                value="${esc(this._searchQuery)}"
                placeholder="ค้นหาชื่อไฟล์หรือโฟลเดอร์ข้ามทุก Drive พร้อมกัน..."
              />
            </div>

            <div style="display:flex;gap:8px;flex-wrap:wrap;align-items:center;">
              <button type="button" id="btnMdSearchAll" class="btn btn-gold btn-sm">
                <i data-lucide="radar"></i> ค้นหาทุกบัญชี
              </button>
              <button type="button" id="btnMdRefresh" class="btn btn-outline btn-sm" ${this._isLoading ? 'disabled' : ''}>
                <i data-lucide="refresh-cw"></i> รีเฟรช
              </button>
              <div class="tabs-bar">
                <button type="button" class="tab-btn ${this._viewMode === 'grid' ? 'active' : ''}" data-md-view="grid">
                  <i data-lucide="layout-grid"></i>
                </button>
                <button type="button" class="tab-btn ${this._viewMode === 'list' ? 'active' : ''}" data-md-view="list">
                  <i data-lucide="list"></i>
                </button>
              </div>
            </div>
          </div>

          <div style="display:flex;align-items:center;justify-content:space-between;flex-wrap:wrap;gap:10px;">
            <div id="mdBreadcrumbBar" style="display:flex;align-items:center;gap:6px;flex-wrap:wrap;font-size:0.86rem;">
              ${this._renderBreadcrumbHtml(activeAcc)}
            </div>

            <div class="filter-pills" style="margin-bottom:0;">
              ${[
                { k: 'all', l: 'ทั้งหมด' },
                { k: 'folder', l: 'โฟลเดอร์' },
                { k: 'pdf', l: 'PDF' },
                { k: 'image', l: 'รูปภาพ' },
                { k: 'doc', l: 'Docs/Sheets' }
              ].map(t => `
                <button type="button" class="filter-pill ${this._typeFilter === t.k ? 'active' : ''}" data-md-type="${t.k}">
                  ${t.l}
                </button>
              `).join('')}
            </div>
          </div>
        </div>

        <div id="mdContentWrap">${this._renderContentHtml()}</div>
      `}
    `;

    this._bindEvents(el);
    if (window.lucide) window.lucide.createIcons();

    // โหลดโฟลเดอร์ของบัญชีที่เลือกครั้งแรกหากยังไม่มีข้อมูล
    if (activeAcc && !this._searchMode && this._folders.length === 0 && this._files.length === 0 && !this._isLoading && !this._errorMsg) {
      this.loadAccountFolder(activeAcc.id, '');
    }
  },

  /* ==================== 1. Account Cards & Empty State ==================== */

  _renderAccountCardsHtml() {
    if (this._accounts.length === 0) return '';
    const esc = NEXUS.UI.escapeHtml;

    return `
      <div class="kpi-grid" style="grid-template-columns:repeat(auto-fill,minmax(240px,1fr));margin-bottom:16px;">
        ${this._accounts.map(acc => {
          const isActive = acc.id === this._activeAccountId && !this._searchMode;
          const quotaText = this._formatQuota(acc);
          return `
            <div
              class="kpi-card card-interactive"
              data-md-select-acc="${esc(acc.id)}"
              style="border-color:${isActive ? acc.color : 'var(--border-color)'};box-shadow:${isActive ? '0 0 0 2px ' + acc.color + '26' : 'var(--shadow-xs)'};"
            >
              <div class="kpi-icon" style="background:${acc.color};color:#fff;">
                <i data-lucide="mail"></i>
              </div>
              <div style="min-width:0;flex:1;">
                <div style="display:flex;align-items:center;justify-content:space-between;gap:6px;">
                  <div style="font-weight:700;font-size:0.92rem;white-space:nowrap;overflow:hidden;text-overflow:ellipsis;">
                    ${esc(acc.label)}
                  </div>
                  ${isActive ? `<span class="badge badge-gold">กำลังเปิด</span>` : ''}
                </div>
                <div class="text-xs text-muted" style="white-space:nowrap;overflow:hidden;text-overflow:ellipsis;">
                  ${esc(acc.email || 'ยังไม่ได้ทดสอบการเชื่อมต่อ')}
                </div>
                <div class="text-xs" style="color:${acc.color};font-weight:600;margin-top:2px;">
                  ${esc(quotaText)}
                </div>
              </div>
            </div>
          `;
        }).join('')}
      </div>
    `;
  },

  _renderEmptyAccountsHtml() {
    return `
      <div class="empty-state">
        <i data-lucide="hard-drive-upload"></i>
        <h3 style="margin-bottom:6px;">ยังไม่ได้ผูกบัญชี Google Drive</h3>
        <p class="text-sm text-muted" style="margin-bottom:16px;">
          นำ URL (<code>/exec</code>) และ <code>SECRET_KEY</code> จากสคริปต์ <strong>DriveBridge.gs</strong> ของแต่ละอีเมลมาเพิ่ม เพื่อเปิดดูทุก Drive ในหน้าเดียว
        </p>
        <button type="button" id="btnMdEmptyAdd" class="btn btn-primary btn-sm">
          <i data-lucide="plus"></i> เพิ่มบัญชี Google Drive แรก
        </button>
      </div>
    `;
  },

  _renderBreadcrumbHtml(acc) {
    if (this._searchMode) {
      return `
        <span class="badge badge-gold">โหมดค้นหาข้ามทุกบัญชี: "${NEXUS.UI.escapeHtml(this._searchQuery)}"</span>
        <button type="button" id="btnMdExitSearch" class="btn btn-ghost btn-sm">กลับสู่โฟลเดอร์</button>
      `;
    }
    if (!acc) return '';
    const crumbs = this._breadcrumbsByAcc[acc.id] || [{ id: '', name: 'My Drive' }];
    const esc = NEXUS.UI.escapeHtml;

    return `
      <span class="badge" style="background:${acc.color};color:#fff;">${esc(acc.label)}</span>
      ${crumbs.map((c, idx) => `
        ${idx > 0 ? `<span class="text-muted">/</span>` : ''}
        <button type="button" class="btn btn-ghost btn-sm" data-md-crumb-id="${esc(c.id)}" style="padding:3px 7px;font-weight:${idx === crumbs.length - 1 ? '700' : '500'};">
          ${esc(c.name)}
        </button>
      `).join('')}
    `;
  },

  /* ==================== 2. Content Rendering (Grid / List / Search) ==================== */

  _renderContentHtml() {
    if (this._isLoading) {
      return `<div class="empty-state"><div class="spinner" style="margin:0 auto 12px;"></div><p>กำลังโหลดข้อมูลจาก Google Drive...</p></div>`;
    }
    if (this._errorMsg && !this._searchMode) {
      return `
        <div class="empty-state">
          <i data-lucide="alert-triangle" style="color:var(--danger);"></i>
          <h3 style="margin-bottom:6px;">เชื่อมต่อบัญชี Drive ไม่สำเร็จ</h3>
          <p class="text-sm text-muted" style="margin-bottom:14px;">${NEXUS.UI.escapeHtml(this._errorMsg)}</p>
          <button type="button" id="btnMdRetry" class="btn btn-outline btn-sm">
            <i data-lucide="refresh-cw"></i> ลองใหม่อีกครั้ง
          </button>
        </div>
      `;
    }

    if (this._searchMode) {
      return this._renderSearchResultsHtml();
    }

    const activeAcc = this._getActiveAccount();
    const folders = this._typeFilter === 'all' || this._typeFilter === 'folder' ? this._folders : [];
    const files = this._typeFilter === 'folder' ? [] : this._files.filter(f => this._matchTypeFilter(f));

    if (folders.length === 0 && files.length === 0) {
      return `<div class="empty-state"><i data-lucide="folder-open"></i><p class="text-sm">ไม่พบโฟลเดอร์หรือไฟล์ในมุมมองนี้</p></div>`;
    }

    const esc = NEXUS.UI.escapeHtml;
    const entries = [
      ...folders.map(f => ({ acc: activeAcc, item: f, isFolder: true })),
      ...files.map(f => ({ acc: activeAcc, item: f, isFolder: false }))
    ];

    return this._renderEntriesCollection(entries, esc);
  },

  _renderSearchResultsHtml() {
    const esc = NEXUS.UI.escapeHtml;
    const filtered = this._searchResults.filter(row => {
      if (this._typeFilter === 'folder') return row.isFolder;
      if (this._typeFilter === 'all') return true;
      return !row.isFolder && this._matchTypeFilter(row.item);
    });

    if (filtered.length === 0) {
      return `<div class="empty-state"><i data-lucide="search-x"></i><p class="text-sm">ไม่พบไฟล์หรือโฟลเดอร์ที่ตรงกับคำค้นหาในทุกบัญชี</p></div>`;
    }

    return this._renderEntriesCollection(filtered, esc);
  },

  _renderEntriesCollection(entries, esc) {
    if (this._viewMode === 'list') {
      return `
        <div class="table-wrap">
          <table class="data-table">
            <thead>
              <tr>
                <th>ชื่อรายการ</th>
                <th>บัญชี</th>
                <th>ขนาด</th>
                <th>แก้ไขล่าสุด</th>
                <th style="text-align:right;">จัดการ</th>
              </tr>
            </thead>
            <tbody>
              ${entries.map((e, idx) => `
                <tr class="card-interactive" data-md-entry-idx="${idx}">
                  <td style="font-weight:600;">
                    <span style="display:inline-flex;align-items:center;gap:8px;">
                      <i data-lucide="${e.isFolder ? 'folder' : this._getFileIcon(e.item.mimeType)}" style="width:17px;height:17px;color:${e.isFolder ? 'var(--gold-600)' : 'var(--navy-700)'};"></i>
                      <span>${esc(e.item.name)}</span>
                    </span>
                  </td>
                  <td><span class="badge" style="background:${e.acc.color};color:#fff;">${esc(e.acc.label)}</span></td>
                  <td class="text-xs text-muted">${e.isFolder ? '-' : esc(this._formatBytes(e.item.size))}</td>
                  <td class="text-xs text-muted" style="white-space:nowrap;">${esc(NEXUS.UI.formatDateTH(e.item.updatedAt))}</td>
                  <td style="text-align:right;white-space:nowrap;">
                    ${!e.isFolder && e.item.url ? `<a href="${esc(e.item.url)}" target="_blank" rel="noopener" class="btn-icon-sm" onclick="event.stopPropagation();" title="เปิดใน Drive"><i data-lucide="external-link"></i></a>` : ''}
                  </td>
                </tr>
              `).join('')}
            </tbody>
          </table>
        </div>
      `;
    }

    return `
      <div class="vault-grid">
        ${entries.map((e, idx) => `
          <article class="vault-card card-interactive" data-md-entry-idx="${idx}">
            <div class="vault-card-head">
              <div class="vault-type-icon" style="background:${e.isFolder ? 'var(--gold-100)' : 'var(--navy-100)'};color:${e.isFolder ? 'var(--gold-600)' : 'var(--navy-800)'};">
                <i data-lucide="${e.isFolder ? 'folder' : this._getFileIcon(e.item.mimeType)}"></i>
              </div>
              <div style="flex:1;min-width:0;">
                <div class="vault-card-title">${esc(e.item.name)}</div>
                <div class="text-xs text-muted">${e.isFolder ? 'โฟลเดอร์' : esc(this._formatBytes(e.item.size))}</div>
              </div>
              <span class="badge" style="background:${e.acc.color};color:#fff;">${esc(e.acc.label)}</span>
            </div>
            <div class="vault-card-foot">
              <span class="text-xs text-muted">${esc(NEXUS.UI.formatDateTH(e.item.updatedAt))}</span>
              ${!e.isFolder && e.item.url ? `
                <a href="${esc(e.item.url)}" target="_blank" rel="noopener" class="btn btn-ghost btn-sm" onclick="event.stopPropagation();">
                  เปิด Drive <i data-lucide="external-link"></i>
                </a>
              ` : `<span class="text-xs text-muted">คลิกเพื่อเปิด</span>`}
            </div>
          </article>
        `).join('')}
      </div>
    `;
  },

  /* ==================== 3. Bridge API Calls ==================== */

  async loadAccountFolder(accId, folderId = '', crumbTrail = null) {
    const acc = this._accounts.find(a => a.id === accId);
    if (!acc) return;

    this._activeAccountId = accId;
    this._searchMode = false;
    this._isLoading = true;
    this._errorMsg = '';
    this.render();

    try {
      const data = await this._callBridge(acc, 'list', { folderId: folderId, limit: 60 });
      this._folders = data.folders || [];
      this._files = data.files || [];

      if (crumbTrail) {
        this._breadcrumbsByAcc[accId] = crumbTrail;
      } else if (!this._breadcrumbsByAcc[accId]) {
        this._breadcrumbsByAcc[accId] = [{ id: '', name: data.currentFolder ? data.currentFolder.name : 'My Drive' }];
      }
    } catch (err) {
      this._folders = [];
      this._files = [];
      this._errorMsg = err.message || 'ไม่สามารถเชื่อมต่อ Bridge ได้';
    } finally {
      this._isLoading = false;
      this.render();
    }
  },

  async _searchAllAccounts() {
    const q = (this._searchQuery || '').trim();
    if (!q) {
      this._searchMode = false;
      this.render();
      return;
    }

    this._searchMode = true;
    this._isLoading = true;
    this._searchResults = [];
    this.render();

    const tasks = this._accounts.map(async acc => {
      try {
        const res = await this._callBridge(acc, 'search', { query: q, limit: 25 });
        const rows = [];
        (res.folders || []).forEach(f => rows.push({ acc, item: f, isFolder: true }));
        (res.files || []).forEach(f => rows.push({ acc, item: f, isFolder: false }));
        return rows;
      } catch (e) {
        return [];
      }
    });

    const settled = await Promise.all(tasks);
    this._searchResults = settled.flat();
    this._isLoading = false;
    this.render();
  },

  async _callBridge(acc, action, payload = {}) {
    const res = await fetch(acc.url, {
      method: 'POST',
      redirect: 'follow',
      headers: { 'Content-Type': 'text/plain;charset=utf-8' },
      body: JSON.stringify({
        key: acc.secretKey,
        action: action,
        payload: payload
      })
    });
    const data = await res.json();
    if (!data || !data.ok) {
      throw new Error((data && data.error) || 'Bridge ตอบกลับไม่สำเร็จ');
    }
    return data;
  },

  /* ==================== 4. Preview & Account Modals ==================== */

  openFilePreview(acc, file) {
    const esc = NEXUS.UI.escapeHtml;
    const canSaveVault = NEXUS.RBAC.can('vault', 'create') && !NEXUS.AUTH.isImpersonating();

    const toolbar = `
      ${canSaveVault ? `<button type="button" id="mdSendVaultBtn" class="btn btn-outline btn-sm"><i data-lucide="folder-plus"></i> ส่งเข้าคลัง NEXUS</button>` : ''}
      ${file.downloadUrl ? `<a href="${esc(file.downloadUrl)}" target="_blank" rel="noopener" class="btn btn-outline btn-sm"><i data-lucide="download"></i> ดาวน์โหลด</a>` : ''}
      ${file.url ? `<a href="${esc(file.url)}" target="_blank" rel="noopener" class="btn btn-primary btn-sm"><i data-lucide="external-link"></i> เปิดใน Drive</a>` : ''}
    `;

    const isImg = String(file.mimeType || '').startsWith('image/');
    const bodyHtml = isImg && file.thumbUrl
      ? `<div style="text-align:center;"><img src="${esc(file.thumbUrl)}" alt="${esc(file.name)}" style="max-height:68vh;margin:0 auto;border-radius:var(--radius-sm);cursor:zoom-in;" id="mdZoomImg" /></div>`
      : `<div class="preview-iframe-wrap"><iframe src="${esc(file.previewUrl || file.url)}" allow="autoplay"></iframe></div>`;

    NEXUS.UI.openPreview(file.name, `บัญชี: ${acc.label} (${acc.email || ''}) • ${this._formatBytes(file.size)}`, bodyHtml, toolbar);

    const zoomImg = document.getElementById('mdZoomImg');
    if (zoomImg) zoomImg.addEventListener('click', () => NEXUS.UI.openLightbox(file.thumbUrl, file.name));

    const sendBtn = document.getElementById('mdSendVaultBtn');
    if (sendBtn) {
      sendBtn.addEventListener('click', async () => {
        try {
          NEXUS.UI.showLoading('กำลังบันทึกไฟล์เข้า Smart Vault...');
          const res = await NEXUS.API.call('vault_create', {
            title: file.name.replace(/\.[^/.]+$/, ''),
            type: isImg ? 'image' : 'file',
            category: 'Multi-Drive (' + acc.label + ')',
            scope: 'work_public_participation',
            url: file.previewUrl || file.url,
            summary: 'นำเข้าจากบัญชี ' + (acc.email || acc.label),
            tags: ['MultiDrive', acc.label],
            pinned: false
          });
          if (res.item) NEXUS.STATE.vaultItems.unshift(res.item);
          NEXUS.UI.toast('บันทึกลิงก์เข้าคลังเอกสาร NEXUS เรียบร้อย', 'success');
        } catch (err) {
          NEXUS.UI.toast(err.message || 'บันทึกเข้าคลังไม่สำเร็จ', 'error');
        } finally {
          NEXUS.UI.hideLoading();
        }
      });
    }
  },

  openAccountModal(editAcc = null) {
    const esc = NEXUS.UI.escapeHtml;
    const isEdit = Boolean(editAcc);
    const defaultColor = isEdit ? editAcc.color : this.COLOR_PALETTE[this._accounts.length % this.COLOR_PALETTE.length];

    const bodyHtml = `
      <form id="mdAccountForm" class="auth-form">
        <div class="form-row">
          <div class="form-group">
            <label for="mdAccLabel">ชื่อเรียกบัญชี (บนป้ายกำกับ)</label>
            <input type="text" id="mdAccLabel" value="${isEdit ? esc(editAcc.label) : ''}" placeholder="เช่น เมลหลัก / เมลกลุ่มงานฯ" required />
          </div>
          <div class="form-group">
            <label for="mdAccColor">สีป้ายกำกับ</label>
            <input type="color" id="mdAccColor" value="${esc(defaultColor)}" style="height:42px;padding:4px;" />
          </div>
        </div>
        <div class="form-group">
          <label for="mdAccUrl">Web App URL (/exec) ของ DriveBridge.gs</label>
          <input type="url" id="mdAccUrl" value="${isEdit ? esc(editAcc.url) : ''}" placeholder="https://script.google.com/macros/s/.../exec" required />
        </div>
        <div class="form-group">
          <label for="mdAccKey">SECRET_KEY ที่ตั้งไว้ใน DriveBridge.gs</label>
          <input type="password" id="mdAccKey" value="${isEdit ? esc(editAcc.secretKey) : ''}" placeholder="เช่น NEXUS_DRIVE_2026" required />
        </div>
      </form>
    `;

    const footerHtml = `
      <button type="button" class="btn btn-outline" onclick="NEXUS.UI.closeModal()">ยกเลิก</button>
      <button type="button" id="btnMdTestAndSave" class="btn btn-primary">
        <i data-lucide="plug-zap"></i> ทดสอบเชื่อมต่อและบันทึก
      </button>
    `;

    NEXUS.UI.openModal(isEdit ? 'แก้ไขบัญชี Google Drive' : 'เพิ่มบัญชี Google Drive', bodyHtml, footerHtml);

    document.getElementById('btnMdTestAndSave').addEventListener('click', async () => {
      const label = (document.getElementById('mdAccLabel').value || '').trim();
      const color = document.getElementById('mdAccColor').value || '#0f2544';
      const url = (document.getElementById('mdAccUrl').value || '').trim();
      const secretKey = (document.getElementById('mdAccKey').value || '').trim();

      if (!label || !url || !secretKey) return NEXUS.UI.toast('กรุณากรอกข้อมูลให้ครบถ้วน', 'error');

      const draft = {
        id: isEdit ? editAcc.id : 'md_' + Date.now(),
        label,
        color,
        url,
        secretKey,
        email: isEdit ? (editAcc.email || '') : '',
        usedGB: isEdit ? (editAcc.usedGB || 0) : 0,
        limitGB: isEdit ? (editAcc.limitGB || 0) : 0
      };

      try {
        NEXUS.UI.showLoading('กำลังทดสอบเชื่อมต่อ DriveBridge...');
        const ping = await this._callBridge(draft, 'ping');
        if (ping.account) {
          draft.email = ping.account.email || '';
          draft.usedGB = ping.account.usedGB || 0;
          draft.limitGB = ping.account.limitGB || 0;
        }

        if (isEdit) {
          const idx = this._accounts.findIndex(a => a.id === draft.id);
          if (idx >= 0) this._accounts[idx] = draft;
        } else {
          this._accounts.push(draft);
        }
        this._saveAccountsToStorage();
        this._activeAccountId = draft.id;
        this._folders = [];
        this._files = [];
        this._errorMsg = '';
        NEXUS.UI.closeModal();
        this.render();
        NEXUS.UI.toast('เชื่อมต่อ ' + (draft.email || draft.label) + ' สำเร็จ', 'success');
      } catch (err) {
        NEXUS.UI.toast(err.message || 'เชื่อมต่อไม่สำเร็จ', 'error');
      } finally {
        NEXUS.UI.hideLoading();
      }
    });
  },

  openManageAccountsModal() {
    const esc = NEXUS.UI.escapeHtml;
    const bodyHtml = this._accounts.length === 0
      ? `<p class="text-sm text-muted">ยังไม่มีบัญชีที่ผูกไว้</p>`
      : `<div class="checklist-list" style="margin-top:0;">${this._accounts.map(a => `
          <div class="checklist-item">
            <div style="min-width:0;flex:1;">
              <div style="font-weight:600;">${esc(a.label)} <span class="text-xs text-muted">(${esc(a.email || '-')})</span></div>
              <div class="text-xs text-muted" style="white-space:nowrap;overflow:hidden;text-overflow:ellipsis;">${esc(a.url)}</div>
            </div>
            <div style="display:flex;gap:6px;">
              <button type="button" class="btn-icon-sm" data-md-edit="${esc(a.id)}" title="แก้ไข"><i data-lucide="pencil"></i></button>
              <button type="button" class="btn-icon-sm" data-md-del="${esc(a.id)}" title="ลบ" style="color:var(--danger);"><i data-lucide="trash-2"></i></button>
            </div>
          </div>
        `).join('')}</div>`;

    NEXUS.UI.openModal('จัดการบัญชี Google Drive', bodyHtml, `<button type="button" class="btn btn-outline" onclick="NEXUS.UI.closeModal()">ปิด</button>`);

    document.querySelectorAll('#globalModalBody [data-md-edit]').forEach(btn => {
      btn.addEventListener('click', () => {
        const acc = this._accounts.find(a => a.id === btn.getAttribute('data-md-edit'));
        NEXUS.UI.closeModal();
        if (acc) this.openAccountModal(acc);
      });
    });

    document.querySelectorAll('#globalModalBody [data-md-del]').forEach(btn => {
      btn.addEventListener('click', () => {
        const id = btn.getAttribute('data-md-del');
        this._accounts = this._accounts.filter(a => a.id !== id);
        if (this._activeAccountId === id) this._activeAccountId = this._accounts[0] ? this._accounts[0].id : '';
        this._saveAccountsToStorage();
        NEXUS.UI.closeModal();
        this._folders = [];
        this._files = [];
        this.render();
      });
    });
  },

  /* ==================== 5. Event Binding & Helpers ==================== */

  _bindEvents(container) {
    const btnAdd = container.querySelector('#btnMdAddAccount');
    const btnEmptyAdd = container.querySelector('#btnMdEmptyAdd');
    const btnManage = container.querySelector('#btnMdManageAccounts');
    if (btnAdd) btnAdd.addEventListener('click', () => this.openAccountModal(null));
    if (btnEmptyAdd) btnEmptyAdd.addEventListener('click', () => this.openAccountModal(null));
    if (btnManage) btnManage.addEventListener('click', () => this.openManageAccountsModal());

    container.querySelectorAll('[data-md-select-acc]').forEach(card => {
      card.addEventListener('click', () => {
        const id = card.getAttribute('data-md-select-acc');
        this._folders = [];
        this._files = [];
        this.loadAccountFolder(id, this._getCurrentFolderId(id));
      });
    });

    const searchInput = container.querySelector('#mdSearchInput');
    if (searchInput) {
      searchInput.addEventListener('input', (e) => { this._searchQuery = e.target.value; });
      searchInput.addEventListener('keydown', (e) => {
        if (e.key === 'Enter') { e.preventDefault(); this._searchAllAccounts(); }
      });
    }

    const btnSearchAll = container.querySelector('#btnMdSearchAll');
    if (btnSearchAll) btnSearchAll.addEventListener('click', () => this._searchAllAccounts());

    const btnExitSearch = container.querySelector('#btnMdExitSearch');
    if (btnExitSearch) btnExitSearch.addEventListener('click', () => {
      this._searchMode = false;
      this._searchQuery = '';
      this.render();
    });

    const btnRefresh = container.querySelector('#btnMdRefresh');
    const btnRetry = container.querySelector('#btnMdRetry');
    const doRefresh = () => {
      const acc = this._getActiveAccount();
      if (this._searchMode) this._searchAllAccounts();
      else if (acc) this.loadAccountFolder(acc.id, this._getCurrentFolderId(acc.id));
    };
    if (btnRefresh) btnRefresh.addEventListener('click', doRefresh);
    if (btnRetry) btnRetry.addEventListener('click', doRefresh);

    container.querySelectorAll('[data-md-view]').forEach(btn => {
      btn.addEventListener('click', () => {
        this._viewMode = btn.getAttribute('data-md-view');
        this.render();
      });
    });

    container.querySelectorAll('[data-md-type]').forEach(pill => {
      pill.addEventListener('click', () => {
        this._typeFilter = pill.getAttribute('data-md-type');
        this.render();
      });
    });

    container.querySelectorAll('[data-md-crumb-id]').forEach(btn => {
      btn.addEventListener('click', () => {
        const acc = this._getActiveAccount();
        if (!acc) return;
        const targetId = btn.getAttribute('data-md-crumb-id');
        const crumbs = this._breadcrumbsByAcc[acc.id] || [{ id: '', name: 'My Drive' }];
        const idx = crumbs.findIndex(c => c.id === targetId);
        const nextCrumbs = idx >= 0 ? crumbs.slice(0, idx + 1) : [{ id: '', name: 'My Drive' }];
        this.loadAccountFolder(acc.id, targetId, nextCrumbs);
      });
    });

    const entries = this._getRenderedEntries();
    container.querySelectorAll('[data-md-entry-idx]').forEach(el => {
      el.addEventListener('click', () => {
        const entry = entries[Number(el.getAttribute('data-md-entry-idx'))];
        if (!entry) return;
        if (entry.isFolder) {
          const prev = this._breadcrumbsByAcc[entry.acc.id] || [{ id: '', name: 'My Drive' }];
          const nextCrumbs = [...prev, { id: entry.item.id, name: entry.item.name }];
          this.loadAccountFolder(entry.acc.id, entry.item.id, nextCrumbs);
        } else {
          this.openFilePreview(entry.acc, entry.item);
        }
      });
    });
  },

  _getRenderedEntries() {
    const activeAcc = this._getActiveAccount();
    if (this._searchMode) {
      return this._searchResults.filter(row => {
        if (this._typeFilter === 'folder') return row.isFolder;
        if (this._typeFilter === 'all') return true;
        return !row.isFolder && this._matchTypeFilter(row.item);
      });
    }
    const folders = this._typeFilter === 'all' || this._typeFilter === 'folder' ? this._folders : [];
    const files = this._typeFilter === 'folder' ? [] : this._files.filter(f => this._matchTypeFilter(f));
    return [
      ...folders.map(f => ({ acc: activeAcc, item: f, isFolder: true })),
      ...files.map(f => ({ acc: activeAcc, item: f, isFolder: false }))
    ];
  },

  _matchTypeFilter(f) {
    const m = String(f.mimeType || '').toLowerCase();
    if (this._typeFilter === 'pdf') return m.includes('pdf');
    if (this._typeFilter === 'image') return m.startsWith('image/');
    if (this._typeFilter === 'doc') return m.includes('document') || m.includes('spreadsheet') || m.includes('presentation');
    return true;
  },

  _getFileIcon(mime) {
    const m = String(mime || '').toLowerCase();
    if (m.startsWith('image/')) return 'image';
    if (m.includes('pdf')) return 'file-text';
    if (m.includes('spreadsheet') || m.includes('excel')) return 'sheet';
    return 'file';
  },

  _formatBytes(bytes) {
    const n = Number(bytes || 0);
    if (!n) return '0 B';
    if (n < 1024 * 1024) return (n / 1024).toFixed(1) + ' KB';
    return (n / (1024 * 1024)).toFixed(1) + ' MB';
  },

  _formatQuota(acc) {
    if (!acc.limitGB) return 'พร้อมเชื่อมต่อ';
    return `ใช้ไป ${acc.usedGB} / ${acc.limitGB} GB`;
  },

  _getActiveAccount() {
    return this._accounts.find(a => a.id === this._activeAccountId) || null;
  },

  _getCurrentFolderId(accId) {
    const crumbs = this._breadcrumbsByAcc[accId];
    if (!crumbs || crumbs.length === 0) return '';
    return crumbs[crumbs.length - 1].id || '';
  },

  _loadAccountsFromStorage() {
    try {
      const raw = localStorage.getItem(this.STORAGE_KEY);
      this._accounts = raw ? JSON.parse(raw) : [];
    } catch (e) {
      this._accounts = [];
    }
  },

  _saveAccountsToStorage() {
    localStorage.setItem(this.STORAGE_KEY, JSON.stringify(this._accounts));
  }
};
