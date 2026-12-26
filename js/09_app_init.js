/**
 * js/09_app_init.js
 * ศูนย์รวมเครื่องมือ UI ส่วนกลาง (NEXUS.UI) และตัวบูตระบบ/สลับหน้า/ซิงก์ข้อมูล (NEXUS.APP)
 * โหลดเป็นไฟล์สุดท้ายใน index.html เพื่อผูกทุกโมดูลเข้าด้วยกัน
 */
window.NEXUS = window.NEXUS || {};

/* ==================== 1. NEXUS.UI: เครื่องมือหน้าต่างและตัวช่วยกลาง ==================== */
NEXUS.UI = {
  _boundGlobalEsc: false,

  init() {
    if (this._boundGlobalEsc) return;
    this._boundGlobalEsc = true;

    // ปุ่มปิด Preview Drawer
    const btnClosePreview = document.getElementById('btnClosePreview');
    const previewBackdrop = document.getElementById('previewDrawerBackdrop');
    if (btnClosePreview) btnClosePreview.addEventListener('click', () => this.closePreview());
    if (previewBackdrop) {
      previewBackdrop.addEventListener('click', (e) => {
        if (e.target === previewBackdrop) this.closePreview();
      });
    }

    // ปุ่มปิด Global Modal
    const btnCloseModal = document.getElementById('btnCloseModal');
    const modalBackdrop = document.getElementById('globalModalBackdrop');
    if (btnCloseModal) btnCloseModal.addEventListener('click', () => this.closeModal());
    if (modalBackdrop) {
      modalBackdrop.addEventListener('click', (e) => {
        if (e.target === modalBackdrop) this.closeModal();
      });
    }

    // ปุ่มปิด Lightbox ซูมรูป
    const btnCloseLightbox = document.getElementById('btnCloseLightbox');
    const lightboxOverlay = document.getElementById('lightboxOverlay');
    if (btnCloseLightbox) btnCloseLightbox.addEventListener('click', () => this.closeLightbox());
    if (lightboxOverlay) {
      lightboxOverlay.addEventListener('click', (e) => {
        if (e.target === lightboxOverlay) this.closeLightbox();
      });
    }

    // กด Esc ปิดเลเยอร์บนสุดตามลำดับ (Lightbox -> Modal -> Preview Drawer)
    document.addEventListener('keydown', (e) => {
      if (e.key !== 'Escape') return;
      if (lightboxOverlay && !lightboxOverlay.classList.contains('hidden')) {
        this.closeLightbox();
      } else if (modalBackdrop && !modalBackdrop.classList.contains('hidden')) {
        this.closeModal();
      } else if (previewBackdrop && !previewBackdrop.classList.contains('hidden')) {
        this.closePreview();
      }
    });
  },

  /**
   * แจ้งเตือนมุมจอ (type: 'info' | 'success' | 'error')
   */
  toast(message, type = 'info', durationMs = 3400) {
    const container = document.getElementById('toastContainer');
    if (!container) return;

    const iconMap = {
      success: 'check-circle-2',
      error: 'alert-circle',
      info: 'info'
    };

    const el = document.createElement('div');
    el.className = 'toast toast-' + type;
    el.innerHTML = `
      <i data-lucide="${iconMap[type] || 'info'}"></i>
      <span>${this.escapeHtml(message)}</span>
    `;
    container.appendChild(el);
    if (window.lucide) window.lucide.createIcons({ nodes: [el] });

    setTimeout(() => {
      el.style.opacity = '0';
      el.style.transform = 'translateY(10px)';
      el.style.transition = 'opacity 0.2s ease, transform 0.2s ease';
      setTimeout(() => el.remove(), 220);
    }, durationMs);
  },

  showLoading(text = 'กำลังประมวลผล...') {
    const overlay = document.getElementById('loadingOverlay');
    const label = document.getElementById('loadingText');
    if (label) label.textContent = text;
    if (overlay) overlay.classList.remove('hidden');
  },

  hideLoading() {
    const overlay = document.getElementById('loadingOverlay');
    if (overlay) overlay.classList.add('hidden');
  },

  /**
   * เปิดหน้าต่าง Modal ส่วนกลาง (opts.large = true สำหรับฟอร์มขนาดใหญ่)
   */
  openModal(title, bodyHtml, footerHtml = '', opts = {}) {
    const backdrop = document.getElementById('globalModalBackdrop');
    const dialog = document.getElementById('globalModalDialog');
    const elTitle = document.getElementById('globalModalTitle');
    const elBody = document.getElementById('globalModalBody');
    const elFooter = document.getElementById('globalModalFooter');
    if (!backdrop || !elBody) return;

    if (dialog) dialog.classList.toggle('modal-lg', Boolean(opts.large));
    if (elTitle) elTitle.textContent = title || 'หน้าต่างระบบ';
    elBody.innerHTML = bodyHtml || '';

    if (elFooter) {
      if (footerHtml) {
        elFooter.innerHTML = footerHtml;
        elFooter.classList.remove('hidden');
      } else {
        elFooter.innerHTML = '';
        elFooter.classList.add('hidden');
      }
    }

    backdrop.classList.remove('hidden');
    if (window.lucide) window.lucide.createIcons();
  },

  closeModal() {
    const backdrop = document.getElementById('globalModalBackdrop');
    if (backdrop) backdrop.classList.add('hidden');
  },

  /**
   * เปิดหน้าต่างพรีวิวเอกสาร/ลิงก์ (Split-Screen บนคอม / Slide-up บนมือถือ)
   */
  openPreview(title, metaText, bodyHtml, toolbarHtml = '') {
    const backdrop = document.getElementById('previewDrawerBackdrop');
    const elTitle = document.getElementById('previewTitle');
    const elMeta = document.getElementById('previewMeta');
    const elToolbar = document.getElementById('previewToolbar');
    const elBody = document.getElementById('previewBody');
    if (!backdrop || !elBody) return;

    if (elTitle) elTitle.textContent = title || 'ตัวอย่างเอกสาร';
    if (elMeta) elMeta.textContent = metaText || '';
    if (elToolbar) elToolbar.innerHTML = toolbarHtml || '';
    elBody.innerHTML = bodyHtml || '';

    backdrop.classList.remove('hidden');
    if (window.lucide) window.lucide.createIcons();
  },

  closePreview() {
    const backdrop = document.getElementById('previewDrawerBackdrop');
    const elBody = document.getElementById('previewBody');
    if (backdrop) backdrop.classList.add('hidden');
    if (elBody) elBody.innerHTML = ''; // หยุดโหลด iframe/media เบื้องหลัง
  },

  /**
   * เปิดตัวซูมรูปภาพเต็มจอ (Lightbox)
   */
  openLightbox(imgUrl, caption = '') {
    const overlay = document.getElementById('lightboxOverlay');
    const img = document.getElementById('lightboxImg');
    const cap = document.getElementById('lightboxCaption');
    if (!overlay || !img || !imgUrl) return;

    img.src = imgUrl;
    if (cap) cap.textContent = caption || '';
    overlay.classList.remove('hidden');
    if (window.lucide) window.lucide.createIcons();
  },

  closeLightbox() {
    const overlay = document.getElementById('lightboxOverlay');
    const img = document.getElementById('lightboxImg');
    if (overlay) overlay.classList.add('hidden');
    if (img) img.src = '';
  },

  /**
   * คัดลอกข้อความลงคลิปบอร์ดพร้อมแจ้ง Toast
   */
  async copyText(text, successMsg = 'คัดลอกข้อความแล้ว') {
    const val = String(text || '');
    if (!val) return;
    try {
      await navigator.clipboard.writeText(val);
      this.toast(successMsg, 'success');
    } catch (e) {
      const ta = document.createElement('textarea');
      ta.value = val;
      ta.style.position = 'fixed';
      ta.style.opacity = '0';
      document.body.appendChild(ta);
      ta.select();
      document.execCommand('copy');
      ta.remove();
      this.toast(successMsg, 'success');
    }
  },

  escapeHtml(str) {
    return String(str || '')
      .replace(/&/g, '&amp;')
      .replace(/</g, '&lt;')
      .replace(/>/g, '&gt;')
      .replace(/"/g, '&quot;')
      .replace(/'/g, '&#39;');
  },

  formatDateTH(isoStr) {
    if (!isoStr) return '-';
    const d = new Date(isoStr);
    if (isNaN(d.getTime())) return String(isoStr);
    return d.toLocaleDateString('th-TH', {
      day: 'numeric',
      month: 'short',
      year: 'numeric'
    });
  },

  formatDateTimeTH(isoStr) {
    if (!isoStr) return '-';
    const d = new Date(isoStr);
    if (isNaN(d.getTime())) return String(isoStr);
    return d.toLocaleString('th-TH', {
      day: 'numeric',
      month: 'short',
      year: '2-digit',
      hour: '2-digit',
      minute: '2-digit'
    }) + ' น.';
  }
};

/* ==================== 2. NEXUS.APP: ตัวบูตระบบ, ธีม, Router และซิงก์ข้อมูล ==================== */
NEXUS.APP = {
  _searchTimer: null,
  _isSyncing: false,

  /**
   * จุดเริ่มต้นการทำงานทั้งหมดเมื่อโหลด DOM เสร็จ
   */
  async boot() {
    NEXUS.UI.init();
    this.initTheme();
    this.bindShellEvents();
    this.checkBootDiagnostics();

    if (NEXUS.AUTH && typeof NEXUS.AUTH.init === 'function') {
      NEXUS.AUTH.init();
      const loggedIn = await NEXUS.AUTH.checkSession();
      if (loggedIn) {
        await this.onLoginSuccess();
      }
    }

    if (window.lucide) window.lucide.createIcons();
  },

  /**
   * แสดงแถบ Boot Diagnostic หากมีไฟล์โมดูลที่โหลดไม่สำเร็จ
   */
  checkBootDiagnostics() {
    const errors = Array.isArray(window.__NEXUS_LOAD_ERRORS) ? window.__NEXUS_LOAD_ERRORS : [];
    const bar = document.getElementById('bootDiagnosticBar');
    const txt = document.getElementById('bootDiagnosticText');
    if (!bar || !txt) return;

    if (errors.length > 0) {
      txt.textContent = 'ยังโหลดไฟล์โมดูลไม่ครบ (' + errors.length + ' ไฟล์): ' + errors.join(', ');
      bar.classList.remove('hidden');
    } else {
      bar.classList.add('hidden');
    }
  },

  /**
   * ผูกปุ่มควบคุมโครงแอปหลัก (พับ Sidebar, สลับธีม, ปุ่มซิงก์, ค้นหาด่วน, Hash Router)
   */
  bindShellEvents() {
    // 1. พับ/กาง Sidebar บนคอมพิวเตอร์
    const btnCollapse = document.getElementById('btnCollapseSidebar');
    const sidebar = document.getElementById('appSidebar');
    if (btnCollapse && sidebar) {
      if (localStorage.getItem('nexus_sidebar_collapsed') === '1') {
        sidebar.classList.add('collapsed');
      }
      btnCollapse.addEventListener('click', () => {
        const collapsed = sidebar.classList.toggle('collapsed');
        localStorage.setItem('nexus_sidebar_collapsed', collapsed ? '1' : '0');
        btnCollapse.innerHTML = collapsed
          ? '<i data-lucide="panel-left-open"></i>'
          : '<i data-lucide="panel-left-close"></i>';
        if (window.lucide) window.lucide.createIcons();
      });
    }

    // 2. สลับโหมดสว่าง / War Room (Dark Mode)
    const btnThemeHeader = document.getElementById('btnThemeToggle');
    const btnThemeSidebar = document.getElementById('btnSidebarTheme');
    if (btnThemeHeader) btnThemeHeader.addEventListener('click', () => this.toggleTheme());
    if (btnThemeSidebar) btnThemeSidebar.addEventListener('click', () => this.toggleTheme());

    // 3. ปุ่มซิงก์ข้อมูลล่าสุดจาก Google Sheets
    const btnSync = document.getElementById('btnSyncAll');
    if (btnSync) {
      btnSync.addEventListener('click', () => this.syncAllData(false));
    }

    // 4. ช่องค้นหาด่วน (Global Search)
    const searchInput = document.getElementById('globalSearchInput');
    if (searchInput) {
      searchInput.addEventListener('input', (e) => {
        clearTimeout(this._searchTimer);
        const q = String(e.target.value || '').trim();
        this._searchTimer = setTimeout(() => this.handleGlobalSearch(q), 220);
      });
    }

    // 5. รองรับการสลับแท็บจาก URL Hash (เช่น ทางลัดไอคอน PWA: #vault, #portfolio, #tools)
    window.addEventListener('hashchange', () => {
      if (!NEXUS.AUTH.getActiveUser()) return;
      const hashTab = this._getTabFromHash();
      if (hashTab && hashTab !== NEXUS.STATE.activeTab) {
        this.navigate(hashTab, { skipHashUpdate: true });
      }
    });
  },

  /* -------------------- ระบบธีมสี (Light / Dark War Room) -------------------- */

  initTheme() {
    const saved = localStorage.getItem(NEXUS.CONFIG.STORAGE_KEY_THEME) || 'light';
    this.applyTheme(saved, false);
  },

  toggleTheme() {
    const current = document.documentElement.getAttribute('data-theme') || 'light';
    const next = current === 'dark' ? 'light' : 'dark';
    this.applyTheme(next, true);
  },

  applyTheme(theme, persist = false) {
    const mode = theme === 'dark' ? 'dark' : 'light';
    document.documentElement.setAttribute('data-theme', mode);
    localStorage.setItem(NEXUS.CONFIG.STORAGE_KEY_THEME, mode);

    const iconName = mode === 'dark' ? 'sun' : 'moon';
    const labelText = mode === 'dark' ? 'โหมดสว่าง' : 'โหมด War Room';

    const btnHeader = document.getElementById('btnThemeToggle');
    const btnSidebar = document.getElementById('btnSidebarTheme');
    if (btnHeader) btnHeader.innerHTML = `<i data-lucide="${iconName}"></i>`;
    if (btnSidebar) btnSidebar.innerHTML = `<i data-lucide="${iconName}"></i><span>${labelText}</span>`;

    const metaTheme = document.querySelector('meta[name="theme-color"]');
    if (metaTheme) metaTheme.setAttribute('content', mode === 'dark' ? '#09101d' : '#0f2544');

    if (window.lucide) window.lucide.createIcons();

    // บันทึกค่าธีมลง Google Sheets เบื้องหลัง (เฉพาะตอนล็อกอินแล้วและไม่ได้จำลองมุมมอง)
    if (persist && NEXUS.AUTH.getRealUser() && !NEXUS.AUTH.isImpersonating()) {
      NEXUS.API.call('personal_settings_save', {
        key: 'ui_prefs',
        value: { theme: mode }
      }).catch(() => {});
    }
  },

  /* -------------------- หลังล็อกอินสำเร็จ + ซิงก์ข้อมูลจาก Google Sheets -------------------- */

  async onLoginSuccess() {
    NEXUS.RBAC.renderUserIdentity();
    NEXUS.RBAC.renderNavigation();

    // แสดงหน้าหลักก่อนทันที แล้วดึงข้อมูลจาก Sheets มาอัปเดต
    const initialTab = this._getTabFromHash() || 'home';
    this.navigate(initialTab, { skipHashUpdate: false });

    await this.syncAllData(true);
  },

  /**
   * ดึงข้อมูลล่าสุดจาก Google Sheets (เฉพาะโมดูลที่มีสิทธิ์เข้าถึง)
   */
  async syncAllData(silent = false) {
    if (this._isSyncing || !NEXUS.AUTH.getRealUser()) return;
    this._isSyncing = true;

    const btnSync = document.getElementById('btnSyncAll');
    if (btnSync) btnSync.classList.add('spinning');

    try {
      const realPerms = (NEXUS.AUTH.getRealUser() && NEXUS.AUTH.getRealUser().permissions) || {};
      const tasks = [];

      // 1. คลังเอกสาร
      if (realPerms.vault && realPerms.vault.enabled) {
        tasks.push(
          NEXUS.API.call('vault_list').then(res => {
            NEXUS.STATE.vaultItems = res.items || [];
          })
        );
      }

      // 2. แฟ้มประวัติ
      if (realPerms.portfolio && realPerms.portfolio.enabled) {
        tasks.push(
          NEXUS.API.call('portfolio_list').then(res => {
            NEXUS.STATE.portfolioItems = res.items || [];
          })
        );
      }

      // 3. ตั้งค่าส่วนตัว หมวดหมู่ และ Checklist
      tasks.push(
        NEXUS.API.call('personal_settings_get').then(res => {
          if (res.settings) {
            NEXUS.STATE.settings = res.settings;
            if (res.settings.uiPrefs && res.settings.uiPrefs.theme) {
              this.applyTheme(res.settings.uiPrefs.theme, false);
            }
          }
        })
      );

      const results = await Promise.allSettled(tasks);
      const failed = results.filter(r => r.status === 'rejected');

      // วาดหน้าปัจจุบันใหม่ด้วยข้อมูลที่เพิ่งซิงก์มา
      this.renderActiveModule();

      if (!silent) {
        if (failed.length === 0) {
          NEXUS.UI.toast('ซิงก์ข้อมูลล่าสุดจาก Google Sheets เรียบร้อย', 'success');
        } else {
          NEXUS.UI.toast('ซิงก์ข้อมูลเสร็จสิ้น (มีบางส่วนโหลดไม่สำเร็จ)', 'error');
        }
      }
    } catch (err) {
      if (!silent) NEXUS.UI.toast(err.message || 'ซิงก์ข้อมูลไม่สำเร็จ', 'error');
    } finally {
      this._isSyncing = false;
      if (btnSync) btnSync.classList.remove('spinning');
    }
  },

  /* -------------------- ตัวสลับหน้า (Router) และ Global Search -------------------- */

  navigate(tabKey, opts = {}) {
    let target = tabKey || 'home';

    // เช็กสิทธิ์ก่อนเข้าทุกโมดูล หากไม่มีสิทธิ์ให้เด้งกลับหน้าแรก
    if (!NEXUS.RBAC.canAccessApp(target)) {
      if (target !== 'home') {
        NEXUS.UI.toast('บัญชีนี้ไม่ได้รับสิทธิ์เข้าใช้งานโมดูลดังกล่าว', 'error');
      }
      target = 'home';
    }

    NEXUS.STATE.activeTab = target;
    if (!opts.skipHashUpdate && window.location.hash !== '#' + target) {
      window.history.replaceState(null, '', '#' + target);
    }

    // อัปเดตชื่อหน้าบน Header และแถบเมนู Active
    const meta = NEXUS.RBAC.getAppMeta(target);
    const elTitle = document.getElementById('headerPageTitle');
    if (elTitle) elTitle.textContent = meta.label;

    NEXUS.RBAC.renderNavigation();
    this.renderActiveModule();

    const mainEl = document.getElementById('mainContent');
    if (mainEl) mainEl.scrollTop = 0;
  },

  renderActiveModule() {
    const tab = NEXUS.STATE.activeTab || 'home';
    const container = document.getElementById('mainContent');
    if (!container) return;

    const moduleMap = {
      home: { obj: NEXUS.MOD_HOME, file: 'js/03_mod_home.js' },
      vault: { obj: NEXUS.MOD_VAULT, file: 'js/04_mod_vault.js' },
      portfolio: { obj: NEXUS.MOD_PORTFOLIO, file: 'js/05_mod_portfolio.js' },
      tools: { obj: NEXUS.MOD_TOOLS, file: 'js/06_mod_tools.js' },
      personal_pin: { obj: NEXUS.MOD_PIN, file: 'js/07_mod_pin.js' },
      admin_console: { obj: NEXUS.MOD_ADMIN, file: 'js/08_mod_admin.js' }
    };

    const target = moduleMap[tab];
    if (target && target.obj && typeof target.obj.render === 'function') {
      target.obj.render(container);
    } else {
      this._renderModulePlaceholder(container, tab, target ? target.file : '');
    }

    if (window.lucide) window.lucide.createIcons();
  },

  /**
   * แสดงหน้าจอสำรองเมื่อยังไม่ได้อัปโหลดไฟล์โมดูลย่อย (03-08) เพื่อให้ระบบไม่ค้าง
   */
  _renderModulePlaceholder(container, tabKey, filePath) {
    const meta = NEXUS.RBAC.getAppMeta(tabKey);
    const user = NEXUS.AUTH.getActiveUser();
    const vaultCount = (NEXUS.STATE.vaultItems || []).length;
    const portCount = (NEXUS.STATE.portfolioItems || []).length;

    container.innerHTML = `
      <div class="hero-card">
        <div class="hero-top">
          <div>
            <div class="hero-greeting">เชื่อมต่อหลังบ้าน Google Sheets สำเร็จแล้ว</div>
            <div class="hero-name">${NEXUS.UI.escapeHtml(user ? user.displayName : 'ผู้ใช้งาน')}</div>
            <div class="hero-pos">${NEXUS.UI.escapeHtml(user ? (user.position || '') : '')}</div>
          </div>
          <span class="badge badge-gold">ชุดที่ 1 พร้อมใช้งาน</span>
        </div>
      </div>

      <div class="empty-state">
        <i data-lucide="${meta.icon}"></i>
        <h3 style="margin-bottom:6px;">โมดูล "${NEXUS.UI.escapeHtml(meta.label)}" รอติดตั้งไฟล์โค้ด</h3>
        <p class="text-sm text-muted" style="margin-bottom:14px;">
          โครงหลัก ล็อกอิน และ API ทำงานปกติแล้ว (ข้อมูลในคลัง: ${vaultCount} รายการ | แฟ้มประวัติ: ${portCount} รายการ)<br />
          กรุณาสร้างไฟล์ <strong><code>${NEXUS.UI.escapeHtml(filePath)}</code></strong> ในโฟลเดอร์ <code>js/</code> บน GitHub เพื่อเปิดใช้งานโมดูลนี้
        </p>
        <button type="button" class="btn btn-primary btn-sm" onclick="NEXUS.APP.syncAllData(false)">
          <i data-lucide="refresh-cw"></i> ทดสอบซิงก์ข้อมูลจาก Google Sheets
        </button>
      </div>
    `;
  },

  handleGlobalSearch(query) {
    const tab = NEXUS.STATE.activeTab || 'home';
    NEXUS.STATE.globalSearchQuery = query;

    if (tab === 'vault' && NEXUS.MOD_VAULT && typeof NEXUS.MOD_VAULT.setSearch === 'function') {
      NEXUS.MOD_VAULT.setSearch(query);
    } else if (tab === 'portfolio' && NEXUS.MOD_PORTFOLIO && typeof NEXUS.MOD_PORTFOLIO.setSearch === 'function') {
      NEXUS.MOD_PORTFOLIO.setSearch(query);
    } else if (tab === 'home' && NEXUS.MOD_HOME && typeof NEXUS.MOD_HOME.setSearch === 'function') {
      NEXUS.MOD_HOME.setSearch(query);
    }
  },

  _getTabFromHash() {
    const clean = String(window.location.hash || '').replace(/^#/, '').trim();
    const valid = ['home', 'vault', 'portfolio', 'tools', 'personal_pin', 'admin_console'];
    return valid.includes(clean) ? clean : '';
  }
};

/* ==================== 3. สั่งบูตระบบเมื่อโหลดหน้าเว็บเสร็จ ==================== */
document.addEventListener('DOMContentLoaded', () => {
  NEXUS.APP.boot();
});
