/**
 * js/09_app_init.js
 * ศูนย์รวมตัวช่วยส่วนติดต่อผู้ใช้ (NEXUS.UI) + ตัวควบคุมหลักของแอป (NEXUS.APP)
 * ฉบับสมบูรณ์: รวม NEXUS.UI, Multi-Drive Hub, Web Portal, Smart Notes, QR Bridge,
 * syncAllData(), ปุ่มกากบาทปิดทุกหน้าต่าง และค้นหาข้ามทุกโมดูลใน Global Search
 */
window.NEXUS = window.NEXUS || {};

NEXUS.STATE = Object.assign(
  {
    currentUser: null,
    impersonatedUser: null,
    activeTab: 'home',
    globalSearchQuery: '',
    vaultItems: [],
    portfolioItems: [],
    portalItems: [],
    notesItems: [],
    usersList: [],
    settings: {}
  },
  NEXUS.STATE || {}
);

/* ==================== 0. NEXUS.UI: ชุดคำสั่งกลางสำหรับทุกโมดูล ==================== */
NEXUS.UI = Object.assign(
  {
    escapeHtml(str) {
      return String(str == null ? '' : str)
        .replace(/&/g, '&amp;')
        .replace(/</g, '&lt;')
        .replace(/>/g, '&gt;')
        .replace(/"/g, '&quot;')
        .replace(/'/g, '&#39;');
    },

    formatDateTH(value) {
      if (!value) return '-';
      const d = new Date(value);
      if (isNaN(d.getTime())) return String(value);
      try {
        return d.toLocaleDateString('th-TH', {
          day: 'numeric',
          month: 'short',
          year: 'numeric'
        });
      } catch (e) {
        return d.toISOString().slice(0, 10);
      }
    },

    formatDateTimeTH(value) {
      if (!value) return '-';
      const d = new Date(value);
      if (isNaN(d.getTime())) return String(value);
      try {
        return (
          d.toLocaleDateString('th-TH', {
            day: 'numeric',
            month: 'short',
            year: 'numeric'
          }) +
          ' ' +
          d.toLocaleTimeString('th-TH', {
            hour: '2-digit',
            minute: '2-digit'
          }) +
          ' น.'
        );
      } catch (e) {
        return d.toISOString().replace('T', ' ').slice(0, 16);
      }
    },

    formatBytes(bytes) {
      const n = Number(bytes || 0);
      if (!n) return '0 B';
      if (n < 1024) return n + ' B';
      if (n < 1024 * 1024) return (n / 1024).toFixed(1) + ' KB';
      if (n < 1024 * 1024 * 1024) return (n / (1024 * 1024)).toFixed(2) + ' MB';
      return (n / (1024 * 1024 * 1024)).toFixed(2) + ' GB';
    },

    formatFileSize(bytes) {
      return this.formatBytes(bytes);
    },

    readFileAsBase64(file) {
      return new Promise((resolve, reject) => {
        const reader = new FileReader();
        reader.onload = () => {
          const result = String(reader.result || '');
          const base64 = result.includes(',') ? result.split(',')[1] : result;
          resolve(base64);
        };
        reader.onerror = () => reject(new Error('ไม่สามารถอ่านไฟล์ที่เลือกได้'));
        reader.readAsDataURL(file);
      });
    },

    fileToBase64(file) {
      return this.readFileAsBase64(file);
    },

    async copyText(text, successMsg = 'คัดลอกข้อความเรียบร้อยแล้ว') {
      const str = String(text == null ? '' : text);
      try {
        if (navigator.clipboard && navigator.clipboard.writeText) {
          await navigator.clipboard.writeText(str);
        } else {
          throw new Error('fallback');
        }
      } catch (e) {
        const ta = document.createElement('textarea');
        ta.value = str;
        ta.style.position = 'fixed';
        ta.style.opacity = '0';
        document.body.appendChild(ta);
        ta.select();
        document.execCommand('copy');
        document.body.removeChild(ta);
      }
      if (successMsg) this.toast(successMsg, 'success');
    },

    toast(message, type = 'info') {
      let wrap = document.getElementById('toastContainer');
      if (!wrap) {
        wrap = document.createElement('div');
        wrap.id = 'toastContainer';
        wrap.className = 'toast-container';
        document.body.appendChild(wrap);
      }

      const iconMap = {
        success: 'check-circle-2',
        error: 'alert-circle',
        warning: 'alert-triangle',
        info: 'info'
      };
      const colorMap = {
        success: '#15803d',
        error: '#be123c',
        warning: '#b45309',
        info: '#0f2544'
      };

      const item = document.createElement('div');
      item.className = 'toast toast-' + type;
      item.style.borderLeft = '4px solid ' + (colorMap[type] || colorMap.info);
      item.innerHTML = `<i data-lucide="${iconMap[type] || 'info'}" style="width:18px;height:18px;flex-shrink:0;color:${colorMap[type] || colorMap.info};"></i><span>${this.escapeHtml(message)}</span>`;
      wrap.appendChild(item);

      if (window.lucide) window.lucide.createIcons({ nodes: [item] });

      setTimeout(() => {
        item.style.opacity = '0';
        item.style.transition = 'opacity 0.25s ease';
        setTimeout(() => item.remove(), 260);
      }, 3400);
    },

    showLoading(text = 'กำลังดำเนินการ...') {
      let overlay =
        document.getElementById('loadingOverlay') ||
        document.getElementById('globalLoading') ||
        document.getElementById('appLoadingOverlay');

      if (!overlay) {
        overlay = document.createElement('div');
        overlay.id = 'loadingOverlay';
        overlay.className = 'loading-overlay';
        overlay.innerHTML =
          '<div class="loading-box"><div class="spinner"></div><span id="loadingText"></span></div>';
        document.body.appendChild(overlay);
      }

      const txtEl =
        overlay.querySelector('#loadingText') ||
        overlay.querySelector('#globalLoadingText') ||
        overlay.querySelector('.loading-text') ||
        overlay.querySelector('p') ||
        overlay.querySelector('span');
      if (txtEl) txtEl.textContent = text;
      overlay.classList.remove('hidden');
    },

    hideLoading() {
      const ids = ['loadingOverlay', 'globalLoading', 'appLoadingOverlay'];
      ids.forEach(id => {
        const el = document.getElementById(id);
        if (el) el.classList.add('hidden');
      });
    },

    openModal(title, bodyHtml, footerHtml = '', options = {}) {
      let backdrop = document.getElementById('globalModalBackdrop');
      if (!backdrop) {
        backdrop = document.createElement('div');
        backdrop.id = 'globalModalBackdrop';
        backdrop.className = 'modal-backdrop hidden';
        backdrop.innerHTML = `
          <div id="globalModalDialog" class="modal-dialog">
            <div class="modal-header">
              <h3 id="globalModalTitle"></h3>
              <button type="button" id="btnCloseModal" class="btn-icon-sm modal-close" onclick="NEXUS.UI.closeModal()" aria-label="ปิด"><i data-lucide="x"></i></button>
            </div>
            <div id="globalModalBody" class="modal-body"></div>
            <div id="globalModalFooter" class="modal-footer"></div>
          </div>
        `;
        document.body.appendChild(backdrop);
        backdrop.addEventListener('click', e => {
          if (e.target === backdrop) this.closeModal();
        });
      }

      const dialog =
        document.getElementById('globalModalDialog') ||
        backdrop.querySelector('.modal-dialog') ||
        backdrop.querySelector('.modal');
      const titleEl =
        document.getElementById('globalModalTitle') ||
        document.getElementById('modalTitle') ||
        backdrop.querySelector('.modal-header h3, .modal-header h2');
      const bodyEl =
        document.getElementById('globalModalBody') ||
        document.getElementById('modalBody') ||
        backdrop.querySelector('.modal-body');
      const footerEl =
        document.getElementById('globalModalFooter') ||
        document.getElementById('modalFooter') ||
        backdrop.querySelector('.modal-footer');

      if (dialog) {
        dialog.classList.toggle('modal-lg', Boolean(options && options.large));
        dialog.classList.toggle('modal-xl', Boolean(options && options.xl));
      }
      if (titleEl) titleEl.textContent = title || '';
      if (bodyEl) bodyEl.innerHTML = bodyHtml || '';
      if (footerEl) {
        footerEl.innerHTML = footerHtml || '';
        footerEl.classList.toggle('hidden', !footerHtml);
      }

      backdrop.classList.remove('hidden');
      if (window.lucide) window.lucide.createIcons({ nodes: [backdrop] });
    },

    closeModal() {
      const backdrop = document.getElementById('globalModalBackdrop');
      if (backdrop) {
        backdrop.classList.add('hidden');
        backdrop.classList.remove('open', 'show', 'active');
      }
      const dialog = document.getElementById('globalModalDialog');
      if (dialog) dialog.classList.remove('modal-xl');
    },

    openPreview(title, subtitle, bodyHtml, toolbarHtml = '') {
      let backdrop = document.getElementById('previewDrawerBackdrop');
      if (!backdrop) {
        backdrop = document.createElement('div');
        backdrop.id = 'previewDrawerBackdrop';
        backdrop.className = 'drawer-backdrop hidden';
        backdrop.innerHTML = `
          <div class="preview-drawer">
            <div class="preview-header">
              <div style="min-width:0;flex:1;">
                <h3 id="previewDrawerTitle" style="font-size:1.02rem;"></h3>
                <div id="previewDrawerSubtitle" class="text-xs text-muted"></div>
              </div>
              <button type="button" id="btnClosePreview" class="btn-icon-sm preview-close" onclick="NEXUS.UI.closePreview()" aria-label="ปิด"><i data-lucide="x"></i></button>
            </div>
            <div id="previewDrawerToolbar" class="preview-toolbar"></div>
            <div id="previewDrawerBody" class="preview-body"></div>
          </div>
        `;
        document.body.appendChild(backdrop);
        backdrop.addEventListener('click', e => {
          if (e.target === backdrop) this.closePreview();
        });
      }

      const titleEl =
        document.getElementById('previewDrawerTitle') ||
        document.getElementById('previewTitle') ||
        backdrop.querySelector('h3, h2');
      const subEl =
        document.getElementById('previewDrawerSubtitle') ||
        document.getElementById('previewSubtitle') ||
        document.getElementById('previewDrawerMeta');
      const toolbarEl =
        document.getElementById('previewDrawerToolbar') ||
        document.getElementById('previewToolbar') ||
        document.getElementById('previewDrawerActions') ||
        document.getElementById('previewActions');
      const bodyEl =
        document.getElementById('previewDrawerBody') ||
        document.getElementById('previewBody') ||
        backdrop.querySelector('.drawer-body, .preview-body');

      if (titleEl) titleEl.textContent = title || '';
      if (subEl) subEl.textContent = subtitle || '';
      if (toolbarEl) {
        toolbarEl.innerHTML = toolbarHtml || '';
        toolbarEl.classList.toggle('hidden', !toolbarHtml);
      }
      if (bodyEl) {
        bodyEl.innerHTML = !toolbarEl && toolbarHtml
          ? `<div style="display:flex;gap:8px;flex-wrap:wrap;margin-bottom:12px;">${toolbarHtml}</div>${bodyHtml || ''}`
          : (bodyHtml || '');
      }

      backdrop.classList.remove('hidden');
      if (window.lucide) window.lucide.createIcons({ nodes: [backdrop] });
    },

    closePreview() {
      const backdrop = document.getElementById('previewDrawerBackdrop');
      if (backdrop) {
        backdrop.classList.add('hidden');
        backdrop.classList.remove('open', 'show', 'active');
      }
    },

    openLightbox(imgUrl, caption = '') {
      let lb = document.getElementById('lightboxBackdrop') || document.getElementById('lightboxOverlay');
      if (!lb) {
        lb = document.createElement('div');
        lb.id = 'lightboxBackdrop';
        lb.className = 'lightbox-backdrop hidden';
        lb.innerHTML = `
          <button type="button" id="btnCloseLightbox" class="btn-icon-sm lightbox-close" onclick="NEXUS.UI.closeLightbox()" aria-label="ปิด"><i data-lucide="x"></i></button>
          <img id="lightboxImg" src="" alt="" />
          <div id="lightboxCaption" class="lightbox-caption"></div>
        `;
        document.body.appendChild(lb);
        lb.addEventListener('click', e => {
          if (e.target === lb) this.closeLightbox();
        });
      }

      const imgEl = lb.querySelector('img');
      const capEl =
        document.getElementById('lightboxCaption') ||
        lb.querySelector('.lightbox-caption, p, div');

      if (imgEl) {
        imgEl.src = imgUrl || '';
        imgEl.alt = caption || '';
      }
      if (capEl && capEl !== imgEl) capEl.textContent = caption || '';
      lb.classList.remove('hidden');
      if (window.lucide) window.lucide.createIcons({ nodes: [lb] });
    },

    closeLightbox() {
      const lb = document.getElementById('lightboxBackdrop') || document.getElementById('lightboxOverlay');
      if (lb) {
        lb.classList.add('hidden');
        lb.classList.remove('open', 'show', 'active');
      }
    }
  },
  NEXUS.UI || {}
);

/* ==================== 1. NEXUS.APP: ตัวควบคุมหลักของแอปพลิเคชัน ==================== */
NEXUS.APP = {
  _initialized: false,
  _isSyncing: false,
  _ignoreNextHash: false,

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

  async onLoginSuccess() {
    NEXUS.RBAC.renderUserIdentity();
    NEXUS.RBAC.renderNavigation();

    // เปิดหน้าจอทันที ไม่ต้องรอค้างหน้าโหลด
    const startTab = this._getTabFromHash();
    const targetTab = NEXUS.RBAC.canAccessApp(startTab) ? startTab : 'home';
    this.navigate(targetTab, { forceRender: true });

    // ซิงก์ข้อมูลหลักจาก Google Sheets แบบเบื้องหลัง แล้วรีเฟรชหน้าปัจจุบันเมื่อข้อมูลมาครบ
    await this.preloadData(true);
    const currentTab = NEXUS.STATE.activeTab || 'home';
    if (['home', 'vault', 'portfolio', 'portal', 'notes'].includes(currentTab)) {
      this.renderActiveModule();
    }
  },

  /* -------------------- Data Preloader & Sync -------------------- */

  _withTimeout(promise, ms = 15000) {
    return Promise.race([
      promise,
      new Promise((_, reject) => setTimeout(() => reject(new Error('หมดเวลาเชื่อมต่อ API (Timeout)')), ms))
    ]);
  },

  async preloadData(silent = false) {
    if (this._isSyncing) return;
    this._isSyncing = true;

    const btnSync = document.getElementById('btnGlobalRefresh') || document.getElementById('btnSyncAll');
    if (btnSync) btnSync.disabled = true;

    try {
      if (!silent) NEXUS.UI.showLoading('กำลังซิงก์ข้อมูลล่าสุดจาก Google Sheets...');

      const tasks = [];

      if (NEXUS.RBAC.canAccessApp('vault')) {
        tasks.push(
          this._withTimeout(NEXUS.API.call('vault_list'))
            .then(res => { NEXUS.STATE.vaultItems = res.items || []; })
            .catch(err => { console.warn('vault_list:', err.message); })
        );
      } else {
        NEXUS.STATE.vaultItems = [];
      }

      if (NEXUS.RBAC.canAccessApp('portfolio')) {
        tasks.push(
          this._withTimeout(NEXUS.API.call('portfolio_list'))
            .then(res => { NEXUS.STATE.portfolioItems = res.items || []; })
            .catch(err => { console.warn('portfolio_list:', err.message); })
        );
      } else {
        NEXUS.STATE.portfolioItems = [];
      }

      if (NEXUS.RBAC.canAccessApp('portal')) {
        tasks.push(
          this._withTimeout(NEXUS.API.call('portal_list'))
            .then(res => {
              const items = Array.isArray(res.items) ? res.items : [];
              NEXUS.STATE.portalItems = items;
              if (NEXUS.MOD_PORTAL) {
                NEXUS.MOD_PORTAL._items = items;
                if (typeof NEXUS.MOD_PORTAL._sortItems === 'function') {
                  NEXUS.MOD_PORTAL._sortItems();
                }
                NEXUS.MOD_PORTAL._loaded = true;
                NEXUS.MOD_PORTAL._errorMsg = '';
                const activeU = NEXUS.AUTH && NEXUS.AUTH.getActiveUser ? NEXUS.AUTH.getActiveUser() : null;
                NEXUS.MOD_PORTAL._loadedForUserId = activeU ? activeU.userId : '';
              }
            })
            .catch(err => { console.warn('portal_list:', err.message); })
        );
      } else {
        NEXUS.STATE.portalItems = [];
      }

      if (NEXUS.RBAC.canAccessApp('notes')) {
        tasks.push(
          this._withTimeout(NEXUS.API.call('notes_list'))
            .then(res => {
              const items = Array.isArray(res.items) ? res.items : [];
              NEXUS.STATE.notesItems = items;
              if (NEXUS.MOD_NOTES) {
                NEXUS.MOD_NOTES._items = items;
                if (typeof NEXUS.MOD_NOTES._sortItems === 'function') {
                  NEXUS.MOD_NOTES._sortItems();
                }
                NEXUS.MOD_NOTES._loaded = true;
                NEXUS.MOD_NOTES._errorMsg = '';
                const activeU = NEXUS.AUTH && NEXUS.AUTH.getActiveUser ? NEXUS.AUTH.getActiveUser() : null;
                NEXUS.MOD_NOTES._loadedForUserId = activeU ? activeU.userId : '';
              }
            })
            .catch(err => { console.warn('notes_list:', err.message); })
        );
      } else {
        NEXUS.STATE.notesItems = [];
      }

      tasks.push(
        this._withTimeout(NEXUS.API.call('personal_settings_get'))
          .then(res => {
            NEXUS.STATE.settings = Object.assign({}, NEXUS.STATE.settings || {}, res.settings || {});
          })
          .catch(err => { console.warn('personal_settings_get:', err.message); })
      );

      await Promise.allSettled(tasks);

      if (!silent) NEXUS.UI.toast('ซิงก์ข้อมูลล่าสุดเรียบร้อยแล้ว', 'success');
    } finally {
      this._isSyncing = false;
      if (btnSync) btnSync.disabled = false;
      if (!silent) NEXUS.UI.hideLoading();
    }
  },

  /**
   * เมธอดสำหรับปุ่มทางลัด "ซิงก์ Sheets" ใน 03_mod_home.js และปุ่มรีเฟรชกลาง
   */
  async syncAllData(silent = false) {
    await this.preloadData(silent);
    this.renderActiveModule();
  },

  /* -------------------- SPA Router & Auto Container Resolver -------------------- */

  _getMainContainer() {
    const exact = document.getElementById('mainContent');
    if (exact) return exact;

    const candidateIds = [
      'pageContent',
      'viewContainer',
      'appContent',
      'contentArea',
      'moduleContainer',
      'mainViewport',
      'mainView',
      'appBody',
      'contentBody',
      'workspaceContent'
    ];

    let host = null;
    for (const id of candidateIds) {
      const el = document.getElementById(id);
      if (el && !el.querySelector('header') && !el.querySelector('#globalSearchInput')) {
        host = el;
        break;
      }
    }

    if (!host) {
      const selectors = ['.content-body', '.main-content', '.page-content', '.app-content', '#appShell main', 'main'];
      for (const sel of selectors) {
        const el = document.querySelector(sel);
        if (el && !el.querySelector('header') && !el.querySelector('#globalSearchInput')) {
          host = el;
          break;
        }
      }
    }

    if (!host) return null;

    host.innerHTML = '<div id="mainContent"></div>';
    return document.getElementById('mainContent');
  },

  navigate(tab, options = {}) {
    let target = String(tab || 'home').trim();

    if (!NEXUS.RBAC.canAccessApp(target)) {
      NEXUS.UI.toast('บัญชีนี้ไม่ได้รับสิทธิ์เข้าใช้งานโมดูลดังกล่าว', 'error');
      target = 'home';
    }

    NEXUS.STATE.activeTab = target;

    this._closeMobileSidebar();
    NEXUS.UI.closePreview();

    if (!options.skipHashUpdate) {
      const expectedHash = '#' + target;
      if (window.location.hash !== expectedHash) {
        this._ignoreNextHash = true;
        window.location.hash = expectedHash;
      }
    }

    NEXUS.RBAC.renderNavigation();
    this._updateHeaderTitle(target);
    this.renderActiveModule();

    const mainWrap = this._getMainContainer();
    if (mainWrap && typeof mainWrap.scrollTo === 'function') {
      mainWrap.scrollTo({ top: 0, behavior: 'auto' });
    }
    window.scrollTo({ top: 0, behavior: 'auto' });
  },

  renderActiveModule() {
    const container = this._getMainContainer();
    if (!container) {
      console.error('NEXUS Error: ไม่พบกล่องเนื้อหาหลัก (#mainContent) ใน index.html');
      return;
    }

    const tab = NEXUS.STATE.activeTab || 'home';

    const moduleMap = {
      home: { obj: NEXUS.MOD_HOME, file: 'js/03_mod_home.js' },
      vault: { obj: NEXUS.MOD_VAULT, file: 'js/04_mod_vault.js' },
      multidrive: { obj: NEXUS.MOD_MULTIDRIVE, file: 'js/10_mod_multidrive.js' },
      portal: { obj: NEXUS.MOD_PORTAL, file: 'js/11_mod_portal.js' },
      notes: { obj: NEXUS.MOD_NOTES, file: 'js/13_mod_notes.js' },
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
      const esc = NEXUS.UI.escapeHtml;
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

    try {
      entry.obj.render(container);
    } catch (err) {
      console.error('Module Render Error (' + tab + '):', err);
      const esc = NEXUS.UI.escapeHtml;
      container.innerHTML = `
        <div class="empty-state">
          <i data-lucide="alert-triangle" style="color:var(--danger);"></i>
          <h3 style="margin-bottom:6px;">เกิดข้อผิดพลาดขณะเปิดโมดูล ${esc(tab)}</h3>
          <p class="text-sm text-muted" style="margin-bottom:14px;">${esc(err.message || String(err))}</p>
          <button type="button" class="btn btn-outline btn-sm" onclick="location.reload()">
            <i data-lucide="refresh-cw"></i> รีโหลดหน้าเว็บ
          </button>
        </div>
      `;
      if (window.lucide) window.lucide.createIcons();
    }
  },

  _getTabFromHash() {
    const raw = String(window.location.hash || '').replace(/^#/, '').split('?')[0].trim().toLowerCase();
    const valid = ['home', 'vault', 'multidrive', 'portal', 'notes', 'portfolio', 'tools', 'personal_pin', 'admin_console'];
    return valid.includes(raw) ? raw : 'home';
  },

  _updateHeaderTitle(tab) {
    const meta = NEXUS.RBAC.getAppMeta(tab);
    const titleEl = document.getElementById('headerPageTitle') || document.getElementById('pageTitle');
    if (titleEl && meta) titleEl.textContent = meta.label;
  },

  /* -------------------- Theme Switcher -------------------- */

  _initTheme() {
    const saved = localStorage.getItem('nexus_theme') || 'light';
    this._applyTheme(saved);
  },

  toggleTheme() {
    const current = document.documentElement.getAttribute('data-theme') === 'dark' ? 'dark' : 'light';
    const next = current === 'dark' ? 'light' : 'dark';
    this._applyTheme(next);
    localStorage.setItem('nexus_theme', next);
    NEXUS.UI.toast(next === 'dark' ? 'เปิดโหมดมืด (War Room Mode)' : 'กลับสู่โหมดสว่าง (Clean Light)', 'info');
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

    const sideBtn = document.getElementById('btnSidebarTheme') || document.getElementById('btnThemeToggleSidebar');
    if (sideBtn) {
      sideBtn.innerHTML = `<i data-lucide="${isDark ? 'sun' : 'moon'}"></i><span>${isDark ? 'โหมดสว่าง (Light)' : 'โหมด War Room'}</span>`;
      if (window.lucide) window.lucide.createIcons({ nodes: [sideBtn] });
    }
  },

  /* -------------------- Global Controls & Global Search -------------------- */

  _bindGlobalControls() {
    const themeBtns = document.querySelectorAll('#btnThemeToggle, #btnSidebarTheme, #btnThemeToggleSidebar');
    themeBtns.forEach(btn => {
      btn.addEventListener('click', () => this.toggleTheme());
    });

    const btnSync = document.getElementById('btnGlobalRefresh') || document.getElementById('btnSyncAll');
    if (btnSync) {
      btnSync.addEventListener('click', () => this.syncAllData(false));
    }

    const btnMenu = document.getElementById('btnMobileMenu') || document.getElementById('btnToggleSidebar');
    const sidebarBackdrop = document.getElementById('sidebarBackdrop');
    if (btnMenu) btnMenu.addEventListener('click', () => this._toggleMobileSidebar());
    if (sidebarBackdrop) sidebarBackdrop.addEventListener('click', () => this._closeMobileSidebar());

    const searchInput = document.getElementById('globalSearchInput');
    if (searchInput) {
      searchInput.addEventListener('input', e => {
        const val = e.target.value;
        NEXUS.STATE.globalSearchQuery = val;
        if (NEXUS.STATE.activeTab === 'home' && NEXUS.MOD_HOME && typeof NEXUS.MOD_HOME.setSearch === 'function') {
          NEXUS.MOD_HOME.setSearch(val);
        }
      });

      searchInput.addEventListener('keydown', e => {
        if (e.key === 'Enter') {
          e.preventDefault();
          const q = searchInput.value.trim();
          if (q) this.openGlobalSearch(q);
        }
      });
    }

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

    document.addEventListener('keydown', e => {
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

  _isCloseIconButton(btn) {
    if (!btn) return false;
    if (btn.matches('.modal-close, .drawer-close, .preview-close, .lightbox-close, .btn-close, [data-close], [data-dismiss]')) {
      return true;
    }
    if (btn.querySelector('[data-lucide="x"], .lucide-x')) return true;
    const text = (btn.getAttribute('aria-label') || btn.getAttribute('title') || btn.textContent || '').trim().toLowerCase();
    return text === '×' || text === '✕' || text === 'x' || text === 'ปิด' || text === 'close';
  },

  _bindModalAndDrawerDismiss() {
    const modalBackdrop = document.getElementById('globalModalBackdrop');
    if (modalBackdrop) {
      modalBackdrop.addEventListener('click', e => {
        if (e.target === modalBackdrop) {
          NEXUS.UI.closeModal();
          return;
        }
        const btn = e.target.closest('button');
        if (!btn) return;
        const isExplicitClose = btn.matches('#btnCloseModal, #closeModalBtn, #modalCloseBtn, #globalModalClose, #btnModalClose, [data-close-modal]');
        const isHeaderClose = Boolean(btn.closest('.modal-header, .modal-head')) && this._isCloseIconButton(btn);
        if (isExplicitClose || isHeaderClose || btn.matches('.modal-close, .btn-close')) {
          NEXUS.UI.closeModal();
        }
      });
    }

    const previewBackdrop = document.getElementById('previewDrawerBackdrop');
    if (previewBackdrop) {
      previewBackdrop.addEventListener('click', e => {
        if (e.target === previewBackdrop) {
          NEXUS.UI.closePreview();
          return;
        }
        const btn = e.target.closest('button');
        if (!btn) return;
        const isExplicitClose = btn.matches('#btnClosePreview, #closePreviewBtn, #previewCloseBtn, #previewDrawerClose, #btnPreviewClose, [data-close-preview]');
        const isHeaderClose = Boolean(btn.closest('.preview-header, .preview-head, .drawer-header, .drawer-head')) && this._isCloseIconButton(btn);
        if (isExplicitClose || isHeaderClose || btn.matches('.drawer-close, .preview-close, .btn-close')) {
          NEXUS.UI.closePreview();
        }
      });
    }

    const lightboxBackdrop = document.getElementById('lightboxBackdrop') || document.getElementById('lightboxOverlay');
    if (lightboxBackdrop) {
      lightboxBackdrop.addEventListener('click', e => {
        if (e.target === lightboxBackdrop) {
          NEXUS.UI.closeLightbox();
          return;
        }
        const btn = e.target.closest('button');
        if (btn && (btn.matches('#btnCloseLightbox, #closeLightboxBtn, #lightboxCloseBtn, #lightboxClose, #btnLightboxClose') || this._isCloseIconButton(btn))) {
          NEXUS.UI.closeLightbox();
        }
      });
    }
  },

  _handleEscapeKey() {
    const lb = document.getElementById('lightboxBackdrop') || document.getElementById('lightboxOverlay');
    if (lb && !lb.classList.contains('hidden')) {
      NEXUS.UI.closeLightbox();
      return;
    }
    const modal = document.getElementById('globalModalBackdrop');
    if (modal && !modal.classList.contains('hidden')) {
      NEXUS.UI.closeModal();
      return;
    }
    const drawer = document.getElementById('previewDrawerBackdrop');
    if (drawer && !drawer.classList.contains('hidden')) {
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

  openGlobalSearch(query = '') {
    const esc = NEXUS.UI.escapeHtml;
    const q = String(query || '').trim();
    const ql = q.toLowerCase();

    const portalMatches = NEXUS.RBAC.canAccessApp('portal')
      ? (NEXUS.STATE.portalItems || []).filter(it => {
          if (!ql) return false;
          const hay = [it.title, it.desc, it.category, it.url].join(' ').toLowerCase();
          return hay.includes(ql);
        }).slice(0, 8)
      : [];

    const notesMatches = NEXUS.RBAC.canAccessApp('notes')
      ? (NEXUS.STATE.notesItems || []).filter(it => {
          if (!ql) return false;
          const hay = [
            it.title,
            it.content,
            it.category,
            (Array.isArray(it.tags) ? it.tags.join(' ') : it.tags),
            it.ownerName
          ].join(' ').toLowerCase();
          return hay.includes(ql);
        }).slice(0, 8)
      : [];

    const vaultMatches = NEXUS.RBAC.canAccessApp('vault')
      ? (NEXUS.STATE.vaultItems || []).filter(it => {
          if (!NEXUS.RBAC.canAccessScope(it.scope)) return false;
          if (!ql) return false;
          const hay = [
            it.title,
            it.category,
            it.summary,
            (Array.isArray(it.tags) ? it.tags.join(' ') : it.tags),
            it.url
          ].join(' ').toLowerCase();
          return hay.includes(ql);
        }).slice(0, 10)
      : [];

    const portMatches = NEXUS.RBAC.canAccessApp('portfolio')
      ? (NEXUS.STATE.portfolioItems || []).filter(it => {
          if (!ql) return false;
          const hay = [it.title, it.category, it.location, it.eventDateTH, it.detail].join(' ').toLowerCase();
          return hay.includes(ql);
        }).slice(0, 8)
      : [];

    const noteColorMeta = (NEXUS.MOD_NOTES && NEXUS.MOD_NOTES.COLOR_META) ? NEXUS.MOD_NOTES.COLOR_META : {};

    const bodyHtml = `
      <div class="input-group-inline" style="margin-bottom:14px;">
        <input type="search" id="gsModalInput" class="form-control" value="${esc(q)}" placeholder="พิมพ์คำค้นหาเว็บไซต์/ระบบ, สมุดโน้ต, เอกสาร หรือแฟ้มประวัติ..." autofocus />
        <button type="button" id="btnGsRun" class="btn btn-primary btn-sm">ค้นหา</button>
      </div>

      ${!q ? `
        <p class="text-sm text-muted" style="text-align:center;padding:18px 0;">พิมพ์คำค้นหาแล้วกด Enter เพื่อค้นหาข้ามศูนย์รวมระบบ สมุดโน้ต คลังเอกสาร และแฟ้มประวัติ</p>
      ` : `
        <div style="display:flex;flex-direction:column;gap:14px;max-height:58vh;overflow-y:auto;">
          ${NEXUS.RBAC.canAccessApp('portal') ? `
            <div>
              <div class="text-xs text-muted" style="font-weight:700;margin-bottom:6px;">ศูนย์รวมระบบงาน (${portalMatches.length} รายการ)</div>
              ${portalMatches.length === 0 ? `<p class="text-xs text-muted">ไม่พบเว็บไซต์/ระบบที่ตรงกัน</p>` : `
                <div class="checklist-list" style="margin-top:0;">
                  ${portalMatches.map(pt => `
                    <div class="checklist-item card-interactive" data-gs-portal="${esc(pt.id)}">
                      <div style="display:flex;align-items:center;gap:10px;min-width:0;">
                        <span style="width:28px;height:28px;border-radius:8px;background:${esc(pt.color || '#0f2544')};color:#fff;display:inline-flex;align-items:center;justify-content:center;flex-shrink:0;">
                          <i data-lucide="${esc(pt.icon || 'globe')}" style="width:15px;height:15px;"></i>
                        </span>
                        <div style="min-width:0;">
                          <div style="font-weight:600;font-size:0.9rem;">${esc(pt.title)}</div>
                          <div class="text-xs text-muted">${esc(pt.category || 'Web Portal')}</div>
                        </div>
                      </div>
                      <span class="badge badge-info">${pt.openMode === 'iframe' ? 'เปิดในแอป' : 'แท็บใหม่'}</span>
                    </div>
                  `).join('')}
                </div>
              `}
            </div>
          ` : ''}

          ${NEXUS.RBAC.canAccessApp('notes') ? `
            <div>
              <div class="text-xs text-muted" style="font-weight:700;margin-bottom:6px;">สมุดโน้ต (${notesMatches.length} รายการ)</div>
              ${notesMatches.length === 0 ? `<p class="text-xs text-muted">ไม่พบบันทึกในสมุดโน้ต</p>` : `
                <div class="checklist-list" style="margin-top:0;">
                  ${notesMatches.map(n => {
                    const dotColor = (noteColorMeta[n.color] && noteColorMeta[n.color].dot) ? noteColorMeta[n.color].dot : '#0f766e';
                    const isShared = n.visibility === 'shared';
                    const snippet = String(n.content || '').replace(/\s+/g, ' ').trim().slice(0, 72);
                    return `
                      <div class="checklist-item card-interactive" data-gs-note="${esc(n.id)}">
                        <div style="display:flex;align-items:flex-start;gap:10px;min-width:0;">
                          <span style="width:10px;height:10px;border-radius:99px;background:${dotColor};margin-top:6px;flex-shrink:0;"></span>
                          <div style="min-width:0;">
                            <div style="font-weight:600;font-size:0.9rem;">${n.pinned ? '📌 ' : ''}${esc(n.title || 'บันทึกไม่มีชื่อ')}</div>
                            <div class="text-xs text-muted" style="white-space:nowrap;overflow:hidden;text-overflow:ellipsis;max-width:440px;">
                              ${esc(n.category || 'ทั่วไป')}${snippet ? ' • ' + esc(snippet) : ''}
                            </div>
                          </div>
                        </div>
                        <span class="badge ${isShared ? 'badge-info' : 'badge-muted'}">${isShared ? 'แชร์ทีม' : 'ส่วนตัว'}</span>
                      </div>
                    `;
                  }).join('')}
                </div>
              `}
            </div>
          ` : ''}

          ${NEXUS.RBAC.canAccessApp('vault') ? `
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
          ` : ''}

          ${NEXUS.RBAC.canAccessApp('portfolio') ? `
            <div>
              <div class="text-xs text-muted" style="font-weight:700;margin-bottom:6px;">แฟ้มประวัติผลงาน (${portMatches.length} รายการ)</div>
              ${portMatches.length === 0 ? `<p class="text-xs text-muted">ไม่พบรายการในแฟ้มประวัติ</p>` : `
                <div class="checklist-list" style="margin-top:0;">
                  ${portMatches.map(p => `
                    <div class="checklist-item card-interactive" data-gs-port="${esc(p.id)}">
                      <div style="min-width:0;">
                        <div style="font-weight:600;font-size:0.9rem;">${esc(p.title)}</div>
                        <div class="text-xs text-muted">${esc(p.eventDateTH || '-')} • ${esc(p.location || p.category || '')}</div>
                      </div>
                      <span class="badge badge-gold">Portfolio</span>
                    </div>
                  `).join('')}
                </div>
              `}
            </div>
          ` : ''}

          ${NEXUS.MOD_MULTIDRIVE && NEXUS.RBAC.canAccessApp('multidrive') ? `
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
      inp.addEventListener('keydown', e => {
        if (e.key === 'Enter') { e.preventDefault(); rerun(); }
      });
    }

    document.querySelectorAll('#globalModalBody [data-gs-portal]').forEach(row => {
      row.addEventListener('click', () => {
        const id = row.getAttribute('data-gs-portal');
        const item = (NEXUS.STATE.portalItems || []).find(x => x.id === id);
        NEXUS.UI.closeModal();
        if (item) {
          if (NEXUS.MOD_PORTAL && typeof NEXUS.MOD_PORTAL.openPortalItem === 'function') {
            NEXUS.MOD_PORTAL.openPortalItem(item);
          } else if (item.url) {
            window.open(item.url, '_blank', 'noopener,noreferrer');
          }
        }
      });
    });

    document.querySelectorAll('#globalModalBody [data-gs-note]').forEach(row => {
      row.addEventListener('click', () => {
        const id = row.getAttribute('data-gs-note');
        const item = (NEXUS.STATE.notesItems || []).find(x => x.id === id);
        NEXUS.UI.closeModal();
        if (item) {
          this.navigate('notes');
          if (NEXUS.MOD_NOTES && typeof NEXUS.MOD_NOTES.openNoteReader === 'function') {
            setTimeout(() => NEXUS.MOD_NOTES.openNoteReader(item), 60);
          }
        }
      });
    });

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

  /* -------------------- Boot Diagnostic Banner -------------------- */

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
      { key: 'MOD_MULTIDRIVE', file: 'js/10_mod_multidrive.js' },
      { key: 'MOD_PORTAL', file: 'js/11_mod_portal.js' },
      { key: 'MOD_QR_BRIDGE', file: 'js/12_mod_qr_bridge.js' },
      { key: 'MOD_NOTES', file: 'js/13_mod_notes.js' }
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

    const esc = NEXUS.UI.escapeHtml;
    banner.classList.remove('hidden');
    banner.innerHTML = `⚠️ ตรวจพบไฟล์สคริปต์ยังโหลดไม่ครบ: <strong>${esc(failedFiles.join(', '))}</strong> — ตรวจสอบการอัปโหลดบน GitHub หรือล้างแคชเบราว์เซอร์ (Ctrl+F5)`;
  }
};

/* ==================== เริ่มรันระบบเมื่อ DOM พร้อม ==================== */
document.addEventListener('DOMContentLoaded', () => {
  NEXUS.APP.init();
});
