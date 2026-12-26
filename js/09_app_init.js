/**
 * js/09_app_init.js
 * ตัวควบคุมหลักของแอปพลิเคชัน NEXUS (App Bootstrapper, Router, Preloader, Theme & Global Search)
 * ฉบับอัปเดต: รองรับโมดูลเสริม Multi-Drive Hub (js/10_mod_multidrive.js) และ Deep-Link #multidrive
 */
window.NEXUS = window.NEXUS || {};

NEXUS.APP = {
  _initialized: false,
  _isSyncing: false,
  _ignoreNextHash: false,

  /**
   * จุดเริ่มต้นการทำงานทั้งหมดเมื่อโหลดหน้าเว็บเสร็จ
   */
  async init() {
    if (this._initialized) return;
    this._initialized = true;

    this._initTheme();
    this._bindGlobalControls();
    this._bindModalAndDrawerDismiss();
    this._checkBootDiagnostics();

    if (NEXUS.AUTH && typeof NEXUS.AUTH.init === 'function') {
      NEXUS.AUTH.init();
      const hasSession = await NEXUS.AUTH.checkSession();
      if (hasSession) {
        await this.onLoginSuccess();
      }
    }

    if (window.lucide) window.lucide.createIcons();
  },

  /**
   * ทำงานทันทีหลังล็อกอินผ่านหรือกู้คืนเซสชันเดิมสำเร็จ
   */
  async onLoginSuccess() {
    NEXUS.RBAC.renderUserIdentity();
    NEXUS.RBAC.renderNavigation();

    // โหลดข้อมูลตั้งต้น (Vault, Portfolio, Settings) แบบขนานก่อนเรนเดอร์หน้าแรก
    await this.preloadData(true);

    const startTab = this._getTabFromHash();
    const targetTab = NEXUS.RBAC.canAccessApp(startTab) ? startTab : 'home';
    this.navigate(targetTab, { forceRender: true });
  },

  /* ==================== 1. Data Preloader (โหลดข้อมูลหลักจาก Google Sheets) ==================== */

  async preloadData(silent = false) {
    if (this._isSyncing) return;
    this._isSyncing = true;

    const btnSync = document.getElementById('btnGlobalRefresh') || document.getElementById('btnSyncAll');
    if (btnSync) btnSync.disabled = true;

    try {
      if (!silent && NEXUS.UI && NEXUS.UI.showLoading) {
        NEXUS.UI.showLoading('กำลังซิงก์ข้อมูลล่าสุดจาก Google Sheets...');
      }

      const tasks = [];

      if (NEXUS.RBAC.canAccessApp('vault')) {
        tasks.push(
          NEXUS.API.call('vault_list')
            .then(res => { NEXUS.STATE.vaultItems = res.items || []; })
            .catch(err => { console.warn('vault_list:', err.message); })
        );
      } else {
        NEXUS.STATE.vaultItems = [];
      }

      if (NEXUS.RBAC.canAccessApp('portfolio')) {
        tasks.push(
          NEXUS.API.call('portfolio_list')
            .then(res => { NEXUS.STATE.portfolioItems = res.items || []; })
            .catch(err => { console.warn('portfolio_list:', err.message); })
        );
      } else {
        NEXUS.STATE.portfolioItems = [];
      }

      // โหลดค่าตั้งค่าส่วนตัว (Checklist, หมวดหมู่คลังลับ)
      tasks.push(
        NEXUS.API.call('personal_settings_get')
          .then(res => {
            NEXUS.STATE.settings = Object.assign({}, NEXUS.STATE.settings || {}, res.settings || {});
          })
          .catch(err => { console.warn('personal_settings_get:', err.message); })
      );

      await Promise.allSettled(tasks);

      if (!silent && NEXUS.UI && NEXUS.UI.toast) {
        NEXUS.UI.toast('ซิงก์ข้อมูลล่าสุดเรียบร้อยแล้ว', 'success');
      }
    } finally {
      this._isSyncing = false;
      if (btnSync) btnSync.disabled = false;
      if (!silent && NEXUS.UI && NEXUS.UI.hideLoading) {
        NEXUS.UI.hideLoading();
      }
    }
  },

  /* ==================== 2. SPA Router & Module Renderer ==================== */

  navigate(tab, options = {}) {
    let target = String(tab || 'home').trim();

    if (!NEXUS.RBAC.canAccessApp(target)) {
      if (NEXUS.UI && NEXUS.UI.toast) {
        NEXUS.UI.toast('บัญชีนี้ไม่ได้รับสิทธิ์เข้าใช้งานโมดูลดังกล่าว', 'error');
      }
      target = 'home';
    }

    NEXUS.STATE.activeTab = target;

    // ปิด Drawer ต่างๆ ที่อาจเปิดค้างอยู่เมื่อเปลี่ยนหน้า
    this._closeMobileSidebar();
    if (NEXUS.UI && typeof NEXUS.UI.closePreview === 'function') {
      NEXUS.UI.closePreview();
    }

    // อัปเดต Hash URL สำหรับทำ Bookmark / ปุ่ม Back ของเบราว์เซอร์
    if (!options.skipHashUpdate) {
      const expectedHash = '#' + target;
      if (window.location.hash !== expectedHash) {
        this._ignoreNextHash = true;
        window.location.hash = expectedHash;
      }
    }

    // อัปเดตสถานะปุ่มเมนูและชื่อหัวข้อบน Header
    NEXUS.RBAC.renderNavigation();
    this._updateHeaderTitle(target);

    // เรนเดอร์โมดูลปลายทาง
    this.renderActiveModule();

    // เลื่อนพื้นที่เนื้อหากลับขึ้นด้านบนสุด
    const mainWrap = document.getElementById('mainContent');
    if (mainWrap && typeof mainWrap.scrollTo === 'function') {
      mainWrap.scrollTo({ top: 0, behavior: 'auto' });
    }
    window.scrollTo({ top: 0, behavior: 'auto' });
  },

  renderActiveModule() {
    const container = document.getElementById('mainContent');
    if (!container) return;

    const tab = NEXUS.STATE.activeTab || 'home';

    const moduleMap = {
      home: { obj: NEXUS.MOD_HOME, file: 'js/03_mod_home.js' },
      vault: { obj: NEXUS.MOD_VAULT, file: 'js/04_mod_vault.js' },
      multidrive: { obj: NEXUS.MOD_MULTIDRIVE, file: 'js/10_mod_multidrive.js' },
      portfolio: { obj: NEXUS.MOD_PORTFOLIO, file: 'js/05_mod_portfolio.js' },
      tools: { obj: NEXUS.MOD_TOOLS, file: 'js/06_mod_tools.js' },
      personal_pin: { obj: NEXUS.MOD_PIN, file: 'js/07_mod_pin.js' },
      admin_console: { obj: NEXUS.MOD_ADMIN, file: 'js/08_mod_admin.js' }
    };

    const entry = moduleMap[tab];
    if (!entry) {
      container.innerHTML = `
        <div class="empty-state">
          <i data-lucide="compass"></i>
          <h3 style="margin-bottom:6px;">ไม่พบหน้าโมดูลที่ร้องขอ</h3>
          <button type="button" class="btn btn-primary btn-sm" onclick="NEXUS.APP.navigate('home')">กลับหน้าแรก</button>
        </div>
      `;
      if (window.lucide) window.lucide.createIcons();
      return;
    }

    if (!entry.obj || typeof entry.obj.render !== 'function') {
      const esc = NEXUS.UI && NEXUS.UI.escapeHtml ? NEXUS.UI.escapeHtml : (s => String(s));
      container.innerHTML = `
        <div class="empty-state">
          <i data-lucide="file-warning" style="color:var(--warning);"></i>
          <h3 style="margin-bottom:6px;">ยังไม่ได้โหลดไฟล์โมดูล ${esc(entry.file)}</h3>
          <p class="text-sm text-muted" style="margin-bottom:14px;">
            กรุณาตรวจสอบว่าอัปโหลดไฟล์ <code>${esc(entry.file)}</code> ขึ้น GitHub และเพิ่มแท็ก <code>&lt;script&gt;</code> ใน <code>index.html</code> แล้ว
          </p>
          <button type="button" class="btn btn-outline btn-sm" onclick="location.reload()">
            <i data-lucide="refresh-cw"></i> รีโหลดหน้าเว็บ
          </button>
        </div>
      `;
      if (window.lucide) window.lucide.createIcons();
      return;
    }

    entry.obj.render(container);
  },

  _getTabFromHash() {
    const raw = String(window.location.hash || '').replace(/^#/, '').split('?')[0].trim().toLowerCase();
    const valid = ['home', 'vault', 'multidrive', 'portfolio', 'tools', 'personal_pin', 'admin_console'];
    return valid.includes(raw) ? raw : 'home';
  },

  _updateHeaderTitle(tab) {
    const meta = NEXUS.RBAC.getAppMeta(tab);
    const titleEl = document.getElementById('headerPageTitle') || document.getElementById('pageTitle');
    if (titleEl && meta) {
      titleEl.textContent = meta.label;
    }
  },

  /* ==================== 3. Theme Switcher (Light / Dark War Room) ==================== */

  _initTheme() {
    const saved = localStorage.getItem('nexus_theme') || 'light';
    this._applyTheme(saved);
  },

  toggleTheme() {
    const current = document.documentElement.getAttribute('data-theme') === 'dark' ? 'dark' : 'light';
    const next = current === 'dark' ? 'light' : 'dark';
    this._applyTheme(next);
    localStorage.setItem('nexus_theme', next);
    if (NEXUS.UI && NEXUS.UI.toast) {
      NEXUS.UI.toast(next === 'dark' ? 'เปิดโหมดมืด (War Room Mode)' : 'กลับสู่โหมดสว่าง (Clean Light)', 'info');
    }
  },

  _applyTheme(mode) {
    const isDark = mode === 'dark';
    document.documentElement.setAttribute('data-theme', isDark ? 'dark' : 'light');

    const btn = document.getElementById('btnThemeToggle');
    if (btn) {
      btn.setAttribute('title', isDark ? 'สลับเป็นโหมดสว่าง' : 'สลับเป็นโหมดมืด (War Room)');
      btn.innerHTML = `<i data-lucide="${isDark ? 'sun' : 'moon'}"></i>`;
      if (window.lucide) window.lucide.createIcons({ nodes: [btn] });
    }
  },

  /* ==================== 4. Global Controls, Mobile Sidebar & Global Search ==================== */

  _bindGlobalControls() {
    // ปุ่มสลับธีม Light/Dark
    const btnTheme = document.getElementById('btnThemeToggle');
    if (btnTheme) {
      btnTheme.addEventListener('click', () => this.toggleTheme());
    }

    // ปุ่มซิงก์ข้อมูลทั้งหมด
    const btnSync = document.getElementById('btnGlobalRefresh') || document.getElementById('btnSyncAll');
    if (btnSync) {
      btnSync.addEventListener('click', async () => {
        await this.preloadData(false);
        this.renderActiveModule();
      });
    }

    // ปุ่มเปิด-ปิด Sidebar บนมือถือ
    const btnMenu = document.getElementById('btnMobileMenu') || document.getElementById('btnToggleSidebar');
    const sidebarBackdrop = document.getElementById('sidebarBackdrop');
    if (btnMenu) {
      btnMenu.addEventListener('click', () => this._toggleMobileSidebar());
    }
    if (sidebarBackdrop) {
      sidebarBackdrop.addEventListener('click', () => this._closeMobileSidebar());
    }

    // ช่องค้นหา Global Search บนแถบ Header
    const searchInput = document.getElementById('globalSearchInput');
    if (searchInput) {
      searchInput.addEventListener('keydown', (e) => {
        if (e.key === 'Enter') {
          e.preventDefault();
          const q = searchInput.value.trim();
          if (q) this.openGlobalSearch(q);
        }
      });
    }

    // รองรับปุ่มย้อนกลับ/ไปข้างหน้าของเบราว์เซอร์ตาม Hash
    window.addEventListener('hashchange', () => {
      if (this._ignoreNextHash) {
        this._ignoreNextHash = false;
        return;
      }
      if (!NEXUS.AUTH || !NEXUS.AUTH.getActiveUser()) return;
      const hashTab = this._getTabFromHash();
      if (hashTab !== NEXUS.STATE.activeTab) {
        this.navigate(hashTab, { skipHashUpdate: true });
      }
    });

    // คีย์ลัด Ctrl+K (ค้นหาด่วน) และ Esc (ปิดหน้าต่างที่เปิดอยู่)
    document.addEventListener('keydown', (e) => {
      if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'k') {
        if (!NEXUS.AUTH || !NEXUS.AUTH.getActiveUser()) return;
        e.preventDefault();
        if (searchInput) {
          searchInput.focus();
          searchInput.select();
        } else {
          this.openGlobalSearch('');
        }
      } else if (e.key === 'Escape') {
        this._handleEscapeKey();
      }
    });
  },

  _bindModalAndDrawerDismiss() {
    const modalBackdrop = document.getElementById('globalModalBackdrop');
    if (modalBackdrop) {
      modalBackdrop.addEventListener('click', (e) => {
        if (e.target === modalBackdrop && NEXUS.UI && NEXUS.UI.closeModal) {
          NEXUS.UI.closeModal();
        }
      });
    }

    const previewBackdrop = document.getElementById('previewDrawerBackdrop');
    if (previewBackdrop) {
      previewBackdrop.addEventListener('click', (e) => {
        if (e.target === previewBackdrop && NEXUS.UI && NEXUS.UI.closePreview) {
          NEXUS.UI.closePreview();
        }
      });
    }

    const lightboxBackdrop = document.getElementById('lightboxBackdrop') || document.getElementById('lightboxOverlay');
    if (lightboxBackdrop) {
      lightboxBackdrop.addEventListener('click', (e) => {
        if (e.target === lightboxBackdrop && NEXUS.UI && NEXUS.UI.closeLightbox) {
          NEXUS.UI.closeLightbox();
        }
      });
    }
  },

  _handleEscapeKey() {
    const lb = document.getElementById('lightboxBackdrop') || document.getElementById('lightboxOverlay');
    if (lb && !lb.classList.contains('hidden') && NEXUS.UI && NEXUS.UI.closeLightbox) {
      NEXUS.UI.closeLightbox();
      return;
    }
    const modal = document.getElementById('globalModalBackdrop');
    if (modal && !modal.classList.contains('hidden') && NEXUS.UI && NEXUS.UI.closeModal) {
      NEXUS.UI.closeModal();
      return;
    }
    const drawer = document.getElementById('previewDrawerBackdrop');
    if (drawer && !drawer.classList.contains('hidden') && NEXUS.UI && NEXUS.UI.closePreview) {
      NEXUS.UI.closePreview();
      return;
    }
    this._closeMobileSidebar();
  },

  _toggleMobileSidebar() {
    const sidebar = document.getElementById('sidebar');
    const backdrop = document.getElementById('sidebarBackdrop');
    if (!sidebar) return;
    const isOpen = sidebar.classList.toggle('open');
    if (backdrop) backdrop.classList.toggle('hidden', !isOpen);
  },

  _closeMobileSidebar() {
    const sidebar = document.getElementById('sidebar');
    const backdrop = document.getElementById('sidebarBackdrop');
    if (sidebar) sidebar.classList.remove('open');
    if (backdrop) backdrop.classList.add('hidden');
  },

  /**
   * หน้าต่าง Global Search ค้นหาข้าม Smart Vault, Portfolio และส่งต่อไป Multi-Drive Hub
   */
  openGlobalSearch(query = '') {
    const esc = NEXUS.UI.escapeHtml;
    const q = String(query || '').trim();
    const ql = q.toLowerCase();

    const vaultMatches = NEXUS.RBAC.canAccessApp('vault')
      ? (NEXUS.STATE.vaultItems || []).filter(it => {
          if (!NEXUS.RBAC.canAccessScope(it.scope)) return false;
          if (!ql) return false;
          const hay = [it.title, it.category, it.summary, (it.tags || []).join(' '), it.url].join(' ').toLowerCase();
          return hay.includes(ql);
        }).slice(0, 10)
      : [];

    const portMatches = NEXUS.RBAC.canAccessApp('portfolio')
      ? (NEXUS.STATE.portfolioItems || []).filter(it => {
          if (!ql) return false;
          const hay = [it.title, it.role, it.organization, it.summary, it.fiscalYear].join(' ').toLowerCase();
          return hay.includes(ql);
        }).slice(0, 8)
      : [];

    const bodyHtml = `
      <div class="input-group-inline" style="margin-bottom:14px;">
        <input type="search" id="gsModalInput" class="form-control" value="${esc(q)}" placeholder="พิมพ์คำค้นหาเอกสาร, ผลงาน หรือคำสั่ง..." autofocus />
        <button type="button" id="btnGsRun" class="btn btn-primary btn-sm">ค้นหา</button>
      </div>

      ${!q ? `
        <p class="text-sm text-muted" style="text-align:center;padding:18px 0;">พิมพ์คำค้นหาแล้วกด Enter เพื่อค้นหาข้ามคลังเอกสารและแฟ้มประวัติ</p>
      ` : `
        <div style="display:flex;flex-direction:column;gap:14px;max-height:55vh;overflow-y:auto;">
          <div>
            <div class="text-xs text-muted" style="font-weight:700;margin-bottom:6px;">คลังเอกสาร (${vaultMatches.length} รายการ)</div>
            ${vaultMatches.length === 0 ? `<p class="text-xs text-muted">ไม่พบรายการในคลังเอกสาร</p>` : `
              <div class="checklist-list" style="margin-top:0;">
                ${vaultMatches.map(v => `
                  <div class="checklist-item card-interactive" data-gs-vault="${esc(v.id)}">
                    <div style="min-width:0;">
                      <div style="font-weight:600;font-size:0.9rem;">${esc(v.title)}</div>
                      <div class="text-xs text-muted">${esc(v.category || 'ทั่วไป')}</div>
                    </div>
                    <span class="badge badge-navy">${esc(v.type || 'file')}</span>
                  </div>
                `).join('')}
              </div>
            `}
          </div>

          <div>
            <div class="text-xs text-muted" style="font-weight:700;margin-bottom:6px;">แฟ้มประวัติผลงาน (${portMatches.length} รายการ)</div>
            ${portMatches.length === 0 ? `<p class="text-xs text-muted">ไม่พบรายการในแฟ้มประวัติ</p>` : `
              <div class="checklist-list" style="margin-top:0;">
                ${portMatches.map(p => `
                  <div class="checklist-item card-interactive" data-gs-port="${esc(p.id)}">
                    <div style="min-width:0;">
                      <div style="font-weight:600;font-size:0.9rem;">${esc(p.title)}</div>
                      <div class="text-xs text-muted">ปีงบฯ ${esc(p.fiscalYear || '-')} • ${esc(p.organization || '')}</div>
                    </div>
                    <span class="badge badge-gold">Portfolio</span>
                  </div>
                `).join('')}
              </div>
            `}
          </div>

          ${NEXUS.MOD_MULTIDRIVE ? `
            <div style="padding-top:10px;border-top:1px dashed var(--border-color);display:flex;align-items:center;justify-content:space-between;gap:10px;flex-wrap:wrap;">
              <span class="text-xs text-muted">ต้องการค้นหาคำว่า <strong>"${esc(q)}"</strong> ใน Google Drive ทุกอีเมลด้วยไหม?</span>
              <button type="button" id="btnGsJumpMultiDrive" class="btn btn-gold btn-sm">
                <i data-lucide="hard-drive"></i> ค้นหาใน Multi-Drive Hub
              </button>
            </div>
          ` : ''}
        </div>
      `}
    `;

    NEXUS.UI.openModal('ค้นหาด่วนทั่วระบบ (Global Search)', bodyHtml, `<button type="button" class="btn btn-outline" onclick="NEXUS.UI.closeModal()">ปิด</button>`, { large: true });

    const inp = document.getElementById('gsModalInput');
    const btnRun = document.getElementById('btnGsRun');
    const rerun = () => {
      if (inp) this.openGlobalSearch(inp.value.trim());
    };
    if (btnRun) btnRun.addEventListener('click', rerun);
    if (inp) {
      inp.addEventListener('keydown', (e) => {
        if (e.key === 'Enter') { e.preventDefault(); rerun(); }
      });
    }

    document.querySelectorAll('#globalModalBody [data-gs-vault]').forEach(row => {
      row.addEventListener('click', () => {
        const id = row.getAttribute('data-gs-vault');
        const item = (NEXUS.STATE.vaultItems || []).find(x => x.id === id);
        NEXUS.UI.closeModal();
        if (item) {
          this.navigate('vault');
          if (NEXUS.MOD_VAULT && typeof NEXUS.MOD_VAULT.openItemPreview === 'function') {
            setTimeout(() => NEXUS.MOD_VAULT.openItemPreview(item), 60);
          }
        }
      });
    });

    document.querySelectorAll('#globalModalBody [data-gs-port]').forEach(row => {
      row.addEventListener('click', () => {
        NEXUS.UI.closeModal();
        this.navigate('portfolio');
      });
    });

    const btnJumpMd = document.getElementById('btnGsJumpMultiDrive');
    if (btnJumpMd) {
      btnJumpMd.addEventListener('click', () => {
        NEXUS.UI.closeModal();
        if (NEXUS.MOD_MULTIDRIVE) {
          NEXUS.MOD_MULTIDRIVE._searchQuery = q;
          this.navigate('multidrive');
          if (typeof NEXUS.MOD_MULTIDRIVE._searchAllAccounts === 'function') {
            NEXUS.MOD_MULTIDRIVE._searchAllAccounts();
          }
        }
      });
    }
  },

  /* ==================== 5. Boot Diagnostic Banner ==================== */

  _checkBootDiagnostics() {
    const banner = document.getElementById('bootDiagnosticBanner') || document.getElementById('bootDiagnostic');
    if (!banner) return;

    const failedFiles = Array.isArray(window.__NEXUS_SCRIPT_ERRORS__) ? [...window.__NEXUS_SCRIPT_ERRORS__] : [];
    const checks = [
      { key: 'MOD_HOME', file: 'js/03_mod_home.js' },
      { key: 'MOD_VAULT', file: 'js/04_mod_vault.js' },
      { key: 'MOD_PORTFOLIO', file: 'js/05_mod_portfolio.js' },
      { key: 'MOD_TOOLS', file: 'js/06_mod_tools.js' },
      { key: 'MOD_PIN', file: 'js/07_mod_pin.js' },
      { key: 'MOD_ADMIN', file: 'js/08_mod_admin.js' },
      { key: 'MOD_MULTIDRIVE', file: 'js/10_mod_multidrive.js' }
    ];

    checks.forEach(c => {
      if (!NEXUS[c.key] && !failedFiles.includes(c.file)) {
        failedFiles.push(c.file);
      }
    });

    if (failedFiles.length === 0) {
      banner.classList.add('hidden');
      banner.innerHTML = '';
      return;
    }

    const esc = NEXUS.UI && NEXUS.UI.escapeHtml ? NEXUS.UI.escapeHtml : (s => String(s));
    banner.classList.remove('hidden');
    banner.innerHTML = `⚠️ ตรวจพบไฟล์สคริปต์ยังโหลดไม่ครบ: <strong>${esc(failedFiles.join(', '))}</strong> — ตรวจสอบการอัปโหลดบน GitHub หรือล้างแคชเบราว์เซอร์ (Ctrl+F5)`;
  }
};

/* ==================== เริ่มรันระบบเมื่อ DOM พร้อม ==================== */
document.addEventListener('DOMContentLoaded', () => {
  NEXUS.APP.init();
});
