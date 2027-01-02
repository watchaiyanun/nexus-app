/**
 * js/10_mod_multidrive.js
 * โมดูลเสริม Multi-Drive Hub (ฉบับซิงก์ Google Sheets ข้ามเครื่อง + จัดการ System_Config)
 * เชื่อมต่อ API หลังบ้าน: multidrive_list, multidrive_save, multidrive_delete,
 * multidrive_import_batch, multidrive_config_get, multidrive_config_save
 */
window.NEXUS = window.NEXUS || {};

NEXUS.MOD_MULTIDRIVE = {
  LEGACY_STORAGE_KEY: 'nexus_multidrive_accounts_v1',
  _accounts: [],
  _accountsLoaded: false,
  _accountsLoading: false,
  _accountsError: '',
  _loadedForUserId: '',
  _hasDefaultBridgeKey: false,
  _legacyToImport: [],

  _activeAccountId: '',
  _breadcrumbsByAcc: {},   // { [accId]: [{ id, name }] }
  _folders: [],
  _files: [],
  _isLoading: false,
  _errorMsg: '',
  _searchQuery: '',
  _searchMode: false,
  _searchResults: [],      // [{ acc, item, isFolder }]
  _viewMode: 'grid',       // 'grid' | 'list'
  _typeFilter: 'all',      // 'all' | 'folder' | 'pdf' | 'image' | 'doc'

  COLOR_PALETTE: ['#0f2544', '#7f1d1d', '#0f766e', '#b45309', '#1d4ed8', '#4338ca'],

  CONFIG_META: {
    DEFAULT_BRIDGE_KEY: { label: 'รหัสกุญแจกลาง DriveBridge (DEFAULT_BRIDGE_KEY)', secret: true },
    LINE_CHANNEL_ACCESS_TOKEN: { label: 'LINE Bot Channel Access Token', secret: true },
    LINE_ALLOWED_IDS: { label: 'LINE User ID / Group ID ที่อนุญาต (คั่นด้วย ,)', secret: false },
    NEXUS_WEB_URL: { label: 'ลิงก์หน้าเว็บ NEXUS (GitHub Pages)', secret: false },
    RESET_USERNAME: { label: 'รีเซ็ตรหัสผ่าน: ชื่อผู้ใช้ (Username เช่น admin)', secret: false },
    RESET_NEW_PASSWORD: { label: 'รีเซ็ตรหัสผ่าน: รหัสผ่านใหม่ (บันทึกแล้วจะล้างช่องนี้อัตโนมัติ)', secret: true }
  },

  render(container) {
    const el = container || document.getElementById('mainContent');
    if (!el) return;

    const activeUser = NEXUS.AUTH.getActiveUser();
    const uid = activeUser ? activeUser.userId : '';

    // หากเปลี่ยนบัญชีผู้ใช้หรือยังไม่ได้โหลดบัญชีจาก Google Sheets ให้โหลดใหม่ทันที
    if (this._loadedForUserId !== uid) {
      this._accountsLoaded = false;
      this._accounts = [];
      this._activeAccountId = '';
      this._folders = [];
      this._files = [];
      this._breadcrumbsByAcc = {};
      this._errorMsg = '';
    }

    if (!this._accountsLoaded && !this._accountsLoading) {
      el.innerHTML = `
        <div class="empty-state">
          <div class="spinner" style="margin:0 auto 12px;"></div>
          <p>กำลังซิงก์รายชื่อบัญชี Google Drive จาก Google Sheets...</p>
        </div>
      `;
      this.loadAccountsFromCloud(true);
      return;
    }

    if (!this._activeAccountId && this._accounts.length > 0) {
      this._activeAccountId = this._accounts[0].id;
    }

    const esc = NEXUS.UI.escapeHtml;
    const activeAcc = this._getActiveAccount();
    const isAdmin = NEXUS.RBAC.can('admin_console', 'manage_users');
    const isImp = NEXUS.AUTH.isImpersonating();

    el.innerHTML = `
      <div class="section-header">
        <div class="section-title">
          <i data-lucide="hard-drive"></i>
          <span>Multi-Drive Hub</span>
          <span class="badge badge-navy">${this._accounts.length} บัญชี (ซิงก์บน Cloud)</span>
        </div>
        <div class="section-actions">
          ${isAdmin ? `
            <button type="button" id="btnMdSystemConfig" class="btn btn-gold btn-sm" title="จัดการตั้งค่าและรหัสผ่านในชีต System_Config">
              <i data-lucide="sliders-horizontal"></i> ตั้งค่า System_Config
            </button>
          ` : ''}
          <button type="button" id="btnMdSyncAccounts" class="btn btn-outline btn-sm" title="ดึงรายชื่อบัญชีล่าสุดจาก Google Sheets">
            <i data-lucide="cloud-download"></i> ซิงก์บัญชี
          </button>
          <button type="button" id="btnMdManageAccounts" class="btn btn-outline btn-sm">
            <i data-lucide="settings-2"></i> จัดการบัญชี
          </button>
          <button type="button" id="btnMdAddAccount" class="btn btn-primary btn-sm" ${isImp ? 'disabled' : ''}>
            <i data-lucide="plus"></i> เพิ่มบัญชี Drive
          </button>
        </div>
      </div>

      ${this._accountsError ? `
        <div class="card" style="margin-bottom:14px;border-left:4px solid var(--danger);background:var(--maroon-50);">
          <div style="display:flex;align-items:center;justify-content:space-between;gap:10px;flex-wrap:wrap;">
            <p class="text-sm" style="color:var(--danger);font-weight:500;">
              ⚠️ ซิงก์รายชื่อบัญชีจาก Google Sheets ไม่สำเร็จ: ${esc(this._accountsError)}
            </p>
            <button type="button" id="btnMdRetryAccounts" class="btn btn-outline btn-sm">ลองใหม่</button>
          </div>
        </div>
      ` : ''}

      ${this._legacyToImport.length > 0 && !isImp ? `
        <div class="card" style="margin-bottom:14px;border-left:4px solid var(--gold-600);background:var(--gold-50,#fffbeb);">
          <div style="display:flex;align-items:center;justify-content:space-between;gap:12px;flex-wrap:wrap;">
            <div>
              <div style="font-weight:600;font-size:0.9rem;">
                พบบัญชี Drive เดิมในเครื่องนี้ ${this._legacyToImport.length} บัญชีที่ยังไม่ได้ขึ้น Google Sheets
              </div>
              <div class="text-xs text-muted">
                กดนำเข้าเพื่อเก็บลงชีต <code>MultiDrive_Accounts</code> จะได้เปิดใช้งานได้ครบทุกเครื่องทันที
              </div>
            </div>
            <div style="display:flex;gap:8px;">
              <button type="button" id="btnMdImportLegacy" class="btn btn-primary btn-sm">
                <i data-lucide="upload-cloud"></i> นำเข้าขึ้น Google Sheets
              </button>
              <button type="button" id="btnMdDismissLegacy" class="btn btn-ghost btn-sm">ซ่อน</button>
            </div>
          </div>
        </div>
      ` : ''}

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
                <button type="button" class="tab-btn ${this._viewMode === 'grid' ? 'active' : ''}" data-md-view="grid" title="มุมมองการ์ด">
                  <i data-lucide="layout-grid"></i>
                </button>
                <button type="button" class="tab-btn ${this._viewMode === 'list' ? 'active' : ''}" data-md-view="list" title="มุมมองตาราง">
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

    if (activeAcc && !this._searchMode && this._folders.length === 0 && this._files.length === 0 && !this._isLoading && !this._errorMsg) {
      this.loadAccountFolder(activeAcc.id, '');
    }
  },

  /* ==================== 1. Cloud Sync (Google Sheets: MultiDrive_Accounts) ==================== */

  async loadAccountsFromCloud(silent = false) {
    if (this._accountsLoading) return;
    this._accountsLoading = true;
    this._accountsError = '';

    const activeUser = NEXUS.AUTH.getActiveUser();
    const uid = activeUser ? activeUser.userId : '';

    try {
      if (!silent) NEXUS.UI.showLoading('กำลังซิงก์บัญชี Drive จาก Google Sheets...');
      const res = await NEXUS.API.call('multidrive_list');
      this._accounts = Array.isArray(res.accounts) ? res.accounts : [];
      this._hasDefaultBridgeKey = Boolean(res.hasDefaultBridgeKey);
      this._accountsLoaded = true;
      this._loadedForUserId = uid;

      // ตรวจหาบัญชีเดิมใน localStorage ที่ยังไม่ได้ย้ายขึ้นชีต
      this._detectLegacyLocalAccounts();

      if (!this._accounts.some(a => a.id === this._activeAccountId)) {
        this._activeAccountId = this._accounts[0] ? this._accounts[0].id : '';
        this._folders = [];
        this._files = [];
      }

      if (!silent) NEXUS.UI.toast(`ซิงก์บัญชี Drive สำเร็จ (${this._accounts.length} บัญชี)`, 'success');
    } catch (err) {
      this._accountsLoaded = true;
      this._loadedForUserId = uid;
      this._accountsError = err.message || 'ไม่สามารถเชื่อมต่อ 08_Service_MultiDrive.gs ได้';
      if (!silent) NEXUS.UI.toast(this._accountsError, 'error');
    } finally {
      this._accountsLoading = false;
      if (!silent) NEXUS.UI.hideLoading();
      if (NEXUS.STATE.activeTab === 'multidrive') this.render();
    }
  },

  _detectLegacyLocalAccounts() {
    try {
      const raw = localStorage.getItem(this.LEGACY_STORAGE_KEY);
      const localList = raw ? JSON.parse(raw) : [];
      if (!Array.isArray(localList) || localList.length === 0) {
        this._legacyToImport = [];
        return;
      }
      const cloudUrls = new Set(this._accounts.map(a => String(a.url || '').trim()));
      this._legacyToImport = localList.filter(a => a && a.url && !cloudUrls.has(String(a.url).trim()));
    } catch (e) {
      this._legacyToImport = [];
    }
  },

  async _importLegacyAccounts() {
    if (this._legacyToImport.length === 0) return;
    try {
      NEXUS.UI.showLoading('กำลังนำเข้าบัญชี Drive เดิมขึ้น Google Sheets...');
      const res = await NEXUS.API.call('multidrive_import_batch', {
        accounts: this._legacyToImport
      });
      localStorage.removeItem(this.LEGACY_STORAGE_KEY);
      this._legacyToImport = [];
      await this.loadAccountsFromCloud(true);
      NEXUS.UI.toast(`นำเข้าบัญชีขึ้น Google Sheets เรียบร้อย (${res.importedCount || 0} บัญชี)`, 'success');
    } catch (err) {
      NEXUS.UI.toast(err.message || 'นำเข้าบัญชีไม่สำเร็จ', 'error');
    } finally {
      NEXUS.UI.hideLoading();
    }
  },

  /* ==================== 2. Account Cards, Empty State & Breadcrumb ==================== */

  _renderAccountCardsHtml() {
    if (this._accounts.length === 0) return '';
    const esc = NEXUS.UI.escapeHtml;

    return `
      <div class="kpi-grid" style="grid-template-columns:repeat(auto-fill,minmax(248px,1fr));margin-bottom:16px;">
        ${this._accounts.map(acc => {
          const isActive = acc.id === this._activeAccountId && !this._searchMode;
          const quotaText = this._formatQuota(acc);
          const pct = acc.limitGB > 0 ? Math.min(100, Math.round((acc.usedGB / acc.limitGB) * 100)) : 0;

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
                  <div style="display:flex;gap:4px;flex-shrink:0;">
                    ${acc.shared ? `<span class="badge badge-navy" title="แชร์ให้ผู้ใช้คนอื่นใน NEXUS ด้วย">ทีม</span>` : ''}
                    ${isActive ? `<span class="badge badge-gold">กำลังเปิด</span>` : ''}
                  </div>
                </div>
                <div class="text-xs text-muted" style="white-space:nowrap;overflow:hidden;text-overflow:ellipsis;">
                  ${esc(acc.email || 'ยังไม่ได้อัปเดตชื่ออีเมล')}
                </div>
                <div class="text-xs" style="color:${acc.color};font-weight:600;margin-top:2px;">
                  ${esc(quotaText)}
                </div>
                ${acc.limitGB > 0 ? `
                  <div style="height:4px;background:var(--bg-hover,#e2e8f0);border-radius:99px;overflow:hidden;margin-top:5px;">
                    <div style="width:${pct}%;height:100%;background:${pct >= 90 ? 'var(--danger)' : acc.color};"></div>
                  </div>
                ` : ''}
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
        <h3 style="margin-bottom:6px;">ยังไม่มีบัญชี Google Drive ในชีต MultiDrive_Accounts</h3>
        <p class="text-sm text-muted" style="margin-bottom:16px;">
          กดเพิ่มบัญชี Drive จากหน้านี้ หรือกรอกลงในแท็บชีต <code>MultiDrive_Accounts</code> บน Google Sheets ได้โดยตรง แล้วระบบจะซิงก์ให้ทุกเครื่องอัตโนมัติ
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

  /* ==================== 3. Content Rendering (Grid / List / Search) ==================== */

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
                    ${!e.isFolder && e.item.url ? `<a href="${(NEXUS.UI && NEXUS.UI.safeUrl ? NEXUS.UI.safeUrl(e.item.url) : '#')}" target="_blank" rel="noopener noreferrer" class="btn-icon-sm" onclick="event.stopPropagation();" title="เปิดใน Drive"><i data-lucide="external-link"></i></a>` : ''}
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
                <a href="${(NEXUS.UI && NEXUS.UI.safeUrl ? NEXUS.UI.safeUrl(e.item.url) : '#')}" target="_blank" rel="noopener noreferrer" class="btn btn-ghost btn-sm" onclick="event.stopPropagation();">
                  เปิด Drive <i data-lucide="external-link"></i>
                </a>
              ` : `<span class="text-xs text-muted">คลิกเพื่อเปิด</span>`}
            </div>
          </article>
        `).join('')}
      </div>
    `;
  },

  /* ==================== 4. DriveBridge API Calls ==================== */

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
    if (!this._accountsLoaded) {
      await this.loadAccountsFromCloud(true);
    }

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
    if (!acc || !acc.url) throw new Error('ยังไม่ได้ระบุ Web App URL ของ DriveBridge');
    if (!acc.secretKey) throw new Error('ไม่พบ SECRET_KEY (กรุณาตั้งค่า DEFAULT_BRIDGE_KEY ใน System_Config หรือระบุเฉพาะบัญชี)');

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

  /* ==================== 5. Preview, Account Modals & System_Config Modal ==================== */

  openFilePreview(acc, file) {
    const esc = NEXUS.UI.escapeHtml;
    const canSaveVault = NEXUS.RBAC.can('vault', 'create') && !NEXUS.AUTH.isImpersonating();

    const toolbar = `
      ${canSaveVault ? `<button type="button" id="mdSendVaultBtn" class="btn btn-outline btn-sm"><i data-lucide="folder-plus"></i> ส่งเข้าคลัง NEXUS</button>` : ''}
      ${file.downloadUrl ? `<a href="${(NEXUS.UI && NEXUS.UI.safeUrl ? NEXUS.UI.safeUrl(file.downloadUrl) : '#')}" target="_blank" rel="noopener noreferrer" class="btn btn-outline btn-sm"><i data-lucide="download"></i> ดาวน์โหลด</a>` : ''}
      ${file.url ? `<a href="${(NEXUS.UI && NEXUS.UI.safeUrl ? NEXUS.UI.safeUrl(file.url) : '#')}" target="_blank" rel="noopener noreferrer" class="btn btn-primary btn-sm"><i data-lucide="external-link"></i> เปิดใน Drive</a>` : ''}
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
    if (NEXUS.AUTH.isImpersonating()) {
      return NEXUS.UI.toast('กรุณาออกจากโหมดจำลองมุมมองก่อนแก้ไขบัญชี Drive', 'error');
    }

    const esc = NEXUS.UI.escapeHtml;
    const isEdit = Boolean(editAcc);
    const defaultColor = isEdit ? editAcc.color : this.COLOR_PALETTE[this._accounts.length % this.COLOR_PALETTE.length];
    const useDefault = isEdit ? Boolean(editAcc.useDefaultKey) : this._hasDefaultBridgeKey;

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

        <div class="form-group" style="padding:10px 12px;border:1px solid var(--border-color);border-radius:var(--radius-sm);background:var(--bg-subtle);">
          <label style="display:flex;align-items:center;gap:8px;cursor:pointer;margin-bottom:${useDefault ? '0' : '10px'};">
            <input type="checkbox" id="mdAccUseDefaultKey" ${useDefault ? 'checked' : ''} ${!this._hasDefaultBridgeKey ? 'disabled' : ''} />
            <span style="font-weight:600;font-size:0.88rem;">ใช้รหัสกุญแจกลาง (DEFAULT_BRIDGE_KEY) จากชีต System_Config</span>
          </label>
          ${!this._hasDefaultBridgeKey ? `<div class="text-xs text-muted" style="margin-top:4px;">ยังไม่ได้ตั้งค่า DEFAULT_BRIDGE_KEY ในชีต System_Config</div>` : ''}

          <div id="mdCustomKeyWrap" class="${useDefault ? 'hidden' : ''}" style="margin-top:8px;">
            <label for="mdAccKey" class="text-xs">SECRET_KEY เฉพาะบัญชีนี้</label>
            <input type="password" id="mdAccKey" value="${isEdit && !editAcc.useDefaultKey ? esc(editAcc.secretKey) : ''}" placeholder="เช่น NEXUS_DRIVE_2026" />
          </div>
        </div>

        <label style="display:flex;align-items:center;gap:8px;cursor:pointer;font-size:0.88rem;">
          <input type="checkbox" id="mdAccShared" ${isEdit && editAcc.shared ? 'checked' : ''} />
          <span>แชร์บัญชี Drive นี้ให้ผู้ใช้คนอื่นในระบบ NEXUS มองเห็นด้วย</span>
        </label>
      </form>
    `;

    const footerHtml = `
      <button type="button" class="btn btn-outline" onclick="NEXUS.UI.closeModal()">ยกเลิก</button>
      <button type="button" id="btnMdTestAndSave" class="btn btn-primary">
        <i data-lucide="cloud-upload"></i> ทดสอบและบันทึกลง Google Sheets
      </button>
    `;

    NEXUS.UI.openModal(isEdit ? 'แก้ไขบัญชี Google Drive' : 'เพิ่มบัญชี Google Drive (ซิงก์ทุกเครื่อง)', bodyHtml, footerHtml);

    const chkDef = document.getElementById('mdAccUseDefaultKey');
    const keyWrap = document.getElementById('mdCustomKeyWrap');
    if (chkDef && keyWrap) {
      chkDef.addEventListener('change', () => {
        keyWrap.classList.toggle('hidden', chkDef.checked);
      });
    }

    document.getElementById('btnMdTestAndSave').addEventListener('click', async () => {
      const label = (document.getElementById('mdAccLabel').value || '').trim();
      const color = document.getElementById('mdAccColor').value || '#0f2544';
      const url = (document.getElementById('mdAccUrl').value || '').trim();
      const useDefaultKey = Boolean(chkDef && chkDef.checked);
      const customKey = (document.getElementById('mdAccKey').value || '').trim();
      const shared = Boolean(document.getElementById('mdAccShared').checked);

      if (!label || !url) return NEXUS.UI.toast('กรุณากรอกชื่อเรียกและ Web App URL', 'error');
      if (!useDefaultKey && !customKey) return NEXUS.UI.toast('กรุณากรอก SECRET_KEY หรือติ๊กใช้รหัสกุญแจกลาง', 'error');

      const payload = {
        id: isEdit ? editAcc.id : '',
        label,
        color,
        url,
        useDefaultKey,
        secretKey: useDefaultKey ? '' : customKey,
        shared,
        email: isEdit ? (editAcc.email || '') : '',
        usedGB: isEdit ? (editAcc.usedGB || 0) : 0,
        limitGB: isEdit ? (editAcc.limitGB || 0) : 0
      };

      try {
        NEXUS.UI.showLoading('กำลังทดสอบเชื่อมต่อและบันทึกลง Google Sheets...');

        // กรณีกรอก SECRET_KEY เอง: ทดสอบ ping ก่อนเซฟ
        if (!useDefaultKey) {
          const ping = await this._callBridge({ url, secretKey: customKey }, 'ping');
          if (ping.account) {
            payload.email = ping.account.email || '';
            payload.usedGB = ping.account.usedGB || 0;
            payload.limitGB = ping.account.limitGB || 0;
          }
          const savedRes = await NEXUS.API.call('multidrive_save', payload);
          this._upsertLocalAccount(savedRes.account);
        } else {
          // กรณีใช้รหัสกุญแจกลาง: บันทึกลงชีตเพื่อให้หลังบ้านแนบ DEFAULT_BRIDGE_KEY กลับมา แล้ว ping อัปเดตอีเมล/พื้นที่ว่าง
          const savedRes = await NEXUS.API.call('multidrive_save', payload);
          let finalAcc = savedRes.account;
          try {
            const ping = await this._callBridge(finalAcc, 'ping');
            if (ping.account) {
              const updated = await NEXUS.API.call('multidrive_save', {
                ...payload,
                id: finalAcc.id,
                email: ping.account.email || '',
                usedGB: ping.account.usedGB || 0,
                limitGB: ping.account.limitGB || 0
              });
              finalAcc = updated.account;
            }
          } catch (pingErr) {
            NEXUS.UI.toast('บันทึกบัญชีลงชีตแล้ว แต่ทดสอบเชื่อมต่อไม่ผ่าน: ' + pingErr.message, 'warning');
          }
          this._upsertLocalAccount(finalAcc);
        }

        this._folders = [];
        this._files = [];
        this._errorMsg = '';
        NEXUS.UI.closeModal();
        this.render();
        NEXUS.UI.toast('บันทึกบัญชีลง Google Sheets เรียบร้อย (พร้อมใช้ทุกเครื่อง)', 'success');
      } catch (err) {
        NEXUS.UI.toast(err.message || 'บันทึกบัญชีไม่สำเร็จ', 'error');
      } finally {
        NEXUS.UI.hideLoading();
      }
    });
  },

  _upsertLocalAccount(acc) {
    if (!acc) return;
    const idx = this._accounts.findIndex(a => a.id === acc.id);
    if (idx >= 0) this._accounts[idx] = acc;
    else this._accounts.push(acc);
    this._activeAccountId = acc.id;
  },

  openManageAccountsModal() {
    const esc = NEXUS.UI.escapeHtml;
    const isImp = NEXUS.AUTH.isImpersonating();

    const bodyHtml = this._accounts.length === 0
      ? `<p class="text-sm text-muted">ยังไม่มีบัญชีที่ผูกไว้ใน Google Sheets</p>`
      : `<div class="checklist-list" style="margin-top:0;">${this._accounts.map(a => `
          <div class="checklist-item">
            <div style="min-width:0;flex:1;">
              <div style="font-weight:600;display:flex;align-items:center;gap:6px;flex-wrap:wrap;">
                <span style="display:inline-block;width:10px;height:10px;border-radius:99px;background:${esc(a.color)};"></span>
                <span>${esc(a.label)}</span>
                <span class="text-xs text-muted">(${esc(a.email || '-')})</span>
                ${a.useDefaultKey ? `<span class="badge badge-gold">กุญแจกลาง</span>` : ''}
                ${a.shared ? `<span class="badge badge-navy">แชร์ทีม</span>` : ''}
              </div>
              <div class="text-xs text-muted" style="white-space:nowrap;overflow:hidden;text-overflow:ellipsis;">${esc(a.url)}</div>
            </div>
            <div style="display:flex;gap:6px;flex-shrink:0;">
              <button type="button" class="btn-icon-sm" data-md-ping="${esc(a.id)}" title="อัปเดตพื้นที่ว่าง (Ping)" ${isImp ? 'disabled' : ''}>
                <i data-lucide="activity"></i>
              </button>
              <button type="button" class="btn-icon-sm" data-md-edit="${esc(a.id)}" title="แก้ไข" ${isImp ? 'disabled' : ''}>
                <i data-lucide="pencil"></i>
              </button>
              <button type="button" class="btn-icon-sm" data-md-del="${esc(a.id)}" title="ลบออกจากชีต" style="color:var(--danger);" ${isImp ? 'disabled' : ''}>
                <i data-lucide="trash-2"></i>
              </button>
            </div>
          </div>
        `).join('')}</div>`;

    NEXUS.UI.openModal('จัดการบัญชี Google Drive (MultiDrive_Accounts)', bodyHtml, `<button type="button" class="btn btn-outline" onclick="NEXUS.UI.closeModal()">ปิด</button>`, { large: true });

    document.querySelectorAll('#globalModalBody [data-md-ping]').forEach(btn => {
      btn.addEventListener('click', async () => {
        const acc = this._accounts.find(a => a.id === btn.getAttribute('data-md-ping'));
        if (!acc) return;
        try {
          NEXUS.UI.showLoading('กำลังตรวจเช็กพื้นที่ว่างของ ' + acc.label + '...');
          const ping = await this._callBridge(acc, 'ping');
          if (ping.account) {
            const saved = await NEXUS.API.call('multidrive_save', {
              id: acc.id,
              label: acc.label,
              color: acc.color,
              url: acc.url,
              useDefaultKey: acc.useDefaultKey,
              secretKey: acc.useDefaultKey ? '' : acc.secretKey,
              shared: acc.shared,
              email: ping.account.email || acc.email,
              usedGB: ping.account.usedGB || 0,
              limitGB: ping.account.limitGB || 0
            });
            this._upsertLocalAccount(saved.account);
            NEXUS.UI.toast(`อัปเดตพื้นที่ ${acc.label}: ${saved.account.usedGB}/${saved.account.limitGB} GB`, 'success');
            NEXUS.UI.closeModal();
            this.render();
          }
        } catch (err) {
          NEXUS.UI.toast(err.message || 'ตรวจสอบการเชื่อมต่อไม่สำเร็จ', 'error');
        } finally {
          NEXUS.UI.hideLoading();
        }
      });
    });

    document.querySelectorAll('#globalModalBody [data-md-edit]').forEach(btn => {
      btn.addEventListener('click', () => {
        const acc = this._accounts.find(a => a.id === btn.getAttribute('data-md-edit'));
        NEXUS.UI.closeModal();
        if (acc) this.openAccountModal(acc);
      });
    });

    document.querySelectorAll('#globalModalBody [data-md-del]').forEach(btn => {
      btn.addEventListener('click', async () => {
        const id = btn.getAttribute('data-md-del');
        const acc = this._accounts.find(a => a.id === id);
        if (!acc) return;
        try {
          NEXUS.UI.showLoading('กำลังลบบัญชีออกจาก Google Sheets...');
          await NEXUS.API.call('multidrive_delete', { id });
          this._accounts = this._accounts.filter(a => a.id !== id);
          if (this._activeAccountId === id) {
            this._activeAccountId = this._accounts[0] ? this._accounts[0].id : '';
          }
          this._folders = [];
          this._files = [];
          NEXUS.UI.closeModal();
          this.render();
          NEXUS.UI.toast('ลบบัญชี ' + acc.label + ' ออกจาก Google Sheets แล้ว', 'success');
        } catch (err) {
          NEXUS.UI.toast(err.message || 'ลบบัญชีไม่สำเร็จ', 'error');
        } finally {
          NEXUS.UI.hideLoading();
        }
      });
    });
  },

  /**
   * หน้าต่างจัดการชีต System_Config (ตั้งค่าระบบ รหัสกุญแจกลาง LINE Bot และรีเซ็ตรหัสผ่าน)
   */
  async openSystemConfigModal() {
    if (NEXUS.AUTH.isImpersonating()) {
      return NEXUS.UI.toast('กรุณาออกจากโหมดจำลองมุมมองก่อนแก้ไข System_Config', 'error');
    }

    try {
      NEXUS.UI.showLoading('กำลังโหลดค่าตั้งค่าจากชีต System_Config...');
      const res = await NEXUS.API.call('multidrive_config_get');
      const configs = Array.isArray(res.configs) ? res.configs : [];
      NEXUS.UI.hideLoading();

      const esc = NEXUS.UI.escapeHtml;
      const bodyHtml = `
        <p class="text-xs text-muted" style="margin-bottom:14px;">
          ค่าทั้งหมดจะถูกบันทึกลงชีต <strong>System_Config</strong> บน Google Sheets และซิงก์เข้า Script Properties อัตโนมัติ
          (หากกรอก <code>RESET_USERNAME</code> + <code>RESET_NEW_PASSWORD</code> ระบบจะเข้ารหัสลงชีต Users แล้วล้างรหัสผ่านดิบทิ้งทันที)
        </p>

        <form id="mdSysConfigForm" class="auth-form" style="max-height:58vh;overflow-y:auto;padding-right:4px;">
          ${configs.map((c, idx) => {
            const meta = this.CONFIG_META[c.key] || { label: c.key, secret: /KEY|TOKEN|PASS|SECRET/i.test(c.key) };
            return `
              <div class="form-group" data-cfg-row="${idx}" data-cfg-key="${esc(c.key)}">
                <label for="sysCfg_${idx}">${esc(meta.label)}</label>
                <div class="input-group-inline">
                  <input
                    type="${meta.secret ? 'password' : 'text'}"
                    id="sysCfg_${idx}"
                    class="form-control"
                    value="${esc(c.value)}"
                    autocomplete="off"
                    placeholder="${c.key === 'RESET_NEW_PASSWORD' ? 'เว้นว่างหากไม่ต้องการเปลี่ยนรหัสผ่าน' : ''}"
                  />
                  ${meta.secret ? `
                    <button type="button" class="btn btn-outline btn-sm" data-toggle-secret="sysCfg_${idx}" title="แสดง/ซ่อนค่า">
                      <i data-lucide="eye"></i>
                    </button>
                  ` : ''}
                </div>
                ${c.description ? `<span class="form-hint">${esc(c.description)}</span>` : ''}
              </div>
            `;
          }).join('')}
        </form>
      `;

      const footerHtml = `
        <button type="button" class="btn btn-outline" onclick="NEXUS.UI.closeModal()">ยกเลิก</button>
        <button type="button" id="btnMdSaveSysConfig" class="btn btn-primary">
          <i data-lucide="save"></i> บันทึกและใช้งานทันที
        </button>
      `;

      NEXUS.UI.openModal('ตั้งค่าระบบและรหัสผ่านกลาง (System_Config)', bodyHtml, footerHtml, { large: true });

      document.querySelectorAll('#globalModalBody [data-toggle-secret]').forEach(btn => {
        btn.addEventListener('click', () => {
          const inp = document.getElementById(btn.getAttribute('data-toggle-secret'));
          if (!inp) return;
          inp.type = inp.type === 'password' ? 'text' : 'password';
        });
      });

      document.getElementById('btnMdSaveSysConfig').addEventListener('click', async () => {
        const updatedList = [];
        document.querySelectorAll('#mdSysConfigForm [data-cfg-row]').forEach(row => {
          const idx = row.getAttribute('data-cfg-row');
          const key = row.getAttribute('data-cfg-key');
          const inp = document.getElementById('sysCfg_' + idx);
          const orig = configs[Number(idx)];
          updatedList.push({
            key: key,
            value: inp ? inp.value : '',
            description: orig ? orig.description : ''
          });
        });

        try {
          NEXUS.UI.showLoading('กำลังบันทึกค่าลงชีต System_Config...');
          const saveRes = await NEXUS.API.call('multidrive_config_save', { configs: updatedList });
          NEXUS.UI.closeModal();

          const applied = saveRes.applied || {};
          if (applied.passwordResetUser) {
            NEXUS.UI.toast(`บันทึกค่าตั้งค่า และเปลี่ยนรหัสผ่านของ @${applied.passwordResetUser} เรียบร้อย`, 'success');
          } else {
            NEXUS.UI.toast('บันทึกและซิงก์ค่าตั้งค่าระบบเรียบร้อยแล้ว', 'success');
          }

          // โหลดรายชื่อบัญชี Drive ใหม่เผื่อมีการเปลี่ยน DEFAULT_BRIDGE_KEY
          await this.loadAccountsFromCloud(true);
        } catch (err) {
          NEXUS.UI.toast(err.message || 'บันทึก System_Config ไม่สำเร็จ', 'error');
        } finally {
          NEXUS.UI.hideLoading();
        }
      });
    } catch (err) {
      NEXUS.UI.hideLoading();
      NEXUS.UI.toast(err.message || 'โหลด System_Config ไม่สำเร็จ', 'error');
    }
  },

  /* ==================== 6. Event Binding & Helpers ==================== */

  _bindEvents(container) {
    const btnSysCfg = container.querySelector('#btnMdSystemConfig');
    const btnSync = container.querySelector('#btnMdSyncAccounts');
    const btnRetryAcc = container.querySelector('#btnMdRetryAccounts');
    const btnAdd = container.querySelector('#btnMdAddAccount');
    const btnEmptyAdd = container.querySelector('#btnMdEmptyAdd');
    const btnManage = container.querySelector('#btnMdManageAccounts');
    const btnImport = container.querySelector('#btnMdImportLegacy');
    const btnDismiss = container.querySelector('#btnMdDismissLegacy');

    if (btnSysCfg) btnSysCfg.addEventListener('click', () => this.openSystemConfigModal());
    if (btnSync) btnSync.addEventListener('click', () => this.loadAccountsFromCloud(false));
    if (btnRetryAcc) btnRetryAcc.addEventListener('click', () => this.loadAccountsFromCloud(false));
    if (btnAdd) btnAdd.addEventListener('click', () => this.openAccountModal(null));
    if (btnEmptyAdd) btnEmptyAdd.addEventListener('click', () => this.openAccountModal(null));
    if (btnManage) btnManage.addEventListener('click', () => this.openManageAccountsModal());
    if (btnImport) btnImport.addEventListener('click', () => this._importLegacyAccounts());
    if (btnDismiss) btnDismiss.addEventListener('click', () => {
      this._legacyToImport = [];
      this.render();
    });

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
      searchInput.addEventListener('input', e => { this._searchQuery = e.target.value; });
      searchInput.addEventListener('keydown', e => {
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
  }
};
