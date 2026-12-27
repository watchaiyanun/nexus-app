/**
 * js/09_app_init.js
 * ศูนย์รวมตัวช่วยส่วนติดต่อผู้ใช้ (NEXUS.UI) + ตัวควบคุมหลักของแอป (NEXUS.APP)
 * เวอร์ชันอัปเกรดประสิทธิภาพ:
 * - Local Cache (Stale-While-Revalidate): เปิดแอปแสดงข้อมูลทันทีแล้วซิงก์ Google Sheets เบื้องหลัง
 * - แถบเมนูล่างมือถือ 5 ปุ่มหลัก (หน้าแรก / โน้ต / คลัง / เครื่องมือ / เมนู) แบบ Native App
 * - เชื่อม Spotlight Command Palette, QR Bridge, Smart Notes และ Personal Wallet ครบทุกโมดูล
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
    settings: {},
    lastSyncAt: '',
    isCacheHydrated: false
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

  CACHE_VERSION: 2,
  CACHE_MAX_AGE_HOURS: 72,

  // ลำดับความสำคัญ 4 ปุ่มหลักบนแถบเมนูล่างมือถือ (ปุ่มที่ 5 คือ "เมนู")
  MOBILE_NAV_PRIORITY: ['home', 'notes', 'vault', 'tools', 'portal', 'multidrive', 'portfolio', 'personal_pin', 'admin_console'],
  MOBILE_NAV_SHORT_LABELS: {
    home: 'หน้าแรก',
    notes: 'โน้ต',
    vault: 'คลัง',
    tools: 'เครื่องมือ',
    portal: 'ระบบงาน',
    multidrive: 'ไดรฟ์',
    portfolio: 'ประวัติ',
    personal_pin: 'คลังลับ',
    admin_console: 'แอดมิน'
  },

  async init() {
    if (this._initialized) return;
    this._initialized = true;

    this._initTheme();
    this._patchMobileBottomNav();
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

    // 1. กู้ข้อมูลจาก Local Cache ทันที (< 10ms) เพื่อให้หน้าเว็บแสดงผลไวเหมือนแอป Native
    this.hydrateFromLocalCache();

    // 2. เปิดหน้าจอทันทีโดยไม่ต้องรอค้าง
    const startTab = this._getTabFromHash();
    const targetTab = NEXUS.RBAC.canAccessApp(startTab) ? startTab : 'home';
    this.navigate(targetTab, { forceRender: true });

    // 3. ซิงก์ข้อมูลสดจาก Google Sheets แบบเบื้องหลัง (Stale-While-Revalidate)
    await this.preloadData(true);

    // 4. รีเฟรชหน้าปัจจุบันอย่างนุ่มนวลเฉพาะเมื่อผู้ใช้ไม่ได้กำลังพิมพ์ข้อความหรือเปิด Modal ค้างอยู่
    const currentTab = NEXUS.STATE.activeTab || 'home';
    if (['home', 'vault', 'portfolio', 'portal', 'notes'].includes(currentTab)) {
      if (!this._isUserBusyEditing()) {
        this.renderActiveModule();
      } else {
        this._updateSyncIndicatorOnly();
      }
    }
  },

  /* ==================== 2. Local Cache (Stale-While-Revalidate) ==================== */

  _getSwrCacheKey() {
    const u = NEXUS.AUTH && NEXUS.AUTH.getActiveUser ? NEXUS.AUTH.getActiveUser() : null;
    if (!u || !u.userId) return '';
    return `nexus_swr_v${this.CACHE_VERSION}_${u.userId}`;
  },

  hydrateFromLocalCache() {
    NEXUS.STATE.isCacheHydrated = false;
    if (NEXUS.AUTH && NEXUS.AUTH.isImpersonating()) return false;

    const key = this._getSwrCacheKey();
    if (!key) return false;

    try {
      const raw = localStorage.getItem(key);
      if (!raw) return false;
      const cached = JSON.parse(raw);
      if (!cached || cached.v !== this.CACHE_VERSION) return false;

      const ageHours = (Date.now() - Number(cached.savedAtMs || 0)) / 3600000;
      if (ageHours > this.CACHE_MAX_AGE_HOURS) {
        localStorage.removeItem(key);
        return false;
      }

      const activeU = NEXUS.AUTH.getActiveUser();
      const uid = activeU ? activeU.userId : '';

      if (NEXUS.RBAC.canAccessApp('vault') && Array.isArray(cached.vaultItems)) {
        NEXUS.STATE.vaultItems = cached.vaultItems;
      }
      if (NEXUS.RBAC.canAccessApp('portfolio') && Array.isArray(cached.portfolioItems)) {
        NEXUS.STATE.portfolioItems = cached.portfolioItems;
      }
      if (NEXUS.RBAC.canAccessApp('portal') && Array.isArray(cached.portalItems)) {
        NEXUS.STATE.portalItems = cached.portalItems;
        if (NEXUS.MOD_PORTAL) {
          NEXUS.MOD_PORTAL._items = cached.portalItems;
          NEXUS.MOD_PORTAL._loaded = true;
          NEXUS.MOD_PORTAL._loadedForUserId = uid;
        }
      }
      if (NEXUS.RBAC.canAccessApp('notes') && Array.isArray(cached.notesItems)) {
        NEXUS.STATE.notesItems = cached.notesItems;
        if (NEXUS.MOD_NOTES) {
          NEXUS.MOD_NOTES._items = cached.notesItems;
          NEXUS.MOD_NOTES._loaded = true;
          NEXUS.MOD_NOTES._loadedForUserId = uid;
        }
      }
      if (cached.settings && typeof cached.settings === 'object') {
        NEXUS.STATE.settings = Object.assign({}, NEXUS.STATE.settings || {}, cached.settings);
      }

      NEXUS.STATE.lastSyncAt = cached.savedAtIso || '';
      NEXUS.STATE.isCacheHydrated = true;
      return true;
    } catch (e) {
      return false;
    }
  },

  saveLocalCache() {
    // ไม่บันทึกแคชในโหมดจำลองมุมมองผู้ใช้ และไม่แคชเอกสารส่วนตัวใน PIN Wallet
    if (NEXUS.AUTH && NEXUS.AUTH.isImpersonating()) return;
    const key = this._getSwrCacheKey();
    if (!key) return;

    const now = new Date();
    const payload = {
      v: this.CACHE_VERSION,
      savedAtMs: now.getTime(),
      savedAtIso: now.toISOString(),
      vaultItems: Array.isArray(NEXUS.STATE.vaultItems) ? NEXUS.STATE.vaultItems : [],
      portfolioItems: Array.isArray(NEXUS.STATE.portfolioItems) ? NEXUS.STATE.portfolioItems : [],
      portalItems: Array.isArray(NEXUS.STATE.portalItems) ? NEXUS.STATE.portalItems : [],
      notesItems: Array.isArray(NEXUS.STATE.notesItems) ? NEXUS.STATE.notesItems : [],
      settings: NEXUS.STATE.settings && typeof NEXUS.STATE.settings === 'object' ? NEXUS.STATE.settings : {}
    };

    try {
      localStorage.setItem(key, JSON.stringify(payload));
    } catch (err) {
      // กรณีพื้นที่เต็ม ให้ลองล้างแคชเก่าแล้วบันทึกเฉพาะข้อมูลหลัก
      try {
        localStorage.removeItem(key);
        payload.portfolioItems = [];
        localStorage.setItem(key, JSON.stringify(payload));
      } catch (e) {}
    }
  },

  clearLocalCache() {
    const key = this._getSwrCacheKey();
    if (key) {
      try { localStorage.removeItem(key); } catch (e) {}
    }
  },

  _isUserBusyEditing() {
    const modal = document.getElementById('globalModalBackdrop');
    if (modal && !modal.classList.contains('hidden')) return true;

    const drawer = document.getElementById('previewDrawerBackdrop');
    if (drawer && !drawer.classList.contains('hidden')) return true;

    const active = document.activeElement;
    if (active && active.closest('#mainContent')) {
      const tag = active.tagName;
      if (tag === 'INPUT' || tag === 'TEXTAREA' || tag === 'SELECT') return true;
    }
    return false;
  },

  _updateSyncIndicatorOnly() {
    const el = document.getElementById('homeSyncStatusText');
    if (el && NEXUS.STATE.lastSyncAt) {
      const t = new Date(NEXUS.STATE.lastSyncAt).toLocaleTimeString('th-TH', { hour: '2-digit', minute: '2-digit' });
      el.textContent = `ซิงก์ล่าสุด ${t} น.`;
    }
  },

  /* ==================== 3. แถบเมนูล่างมือถือ 5 ปุ่มหลัก (Native App Bar) ==================== */

  _patchMobileBottomNav() {
    if (!NEXUS.RBAC || typeof NEXUS.RBAC.renderNavigation !== 'function' || NEXUS.RBAC._mobileNav5Patched) return;
    const origRenderNav = NEXUS.RBAC.renderNavigation.bind(NEXUS.RBAC);
    NEXUS.RBAC._mobileNav5Patched = true;
    NEXUS.RBAC.renderNavigation = () => {
      origRenderNav();
      this._renderCompactMobileBottomNav();
    };
  },

  _renderCompactMobileBottomNav() {
    const nav = document.getElementById('bottomNav') || document.querySelector('.bottom-nav');
    if (!nav || !NEXUS.RBAC || typeof NEXUS.RBAC.getVisibleApps !== 'function') return;

    const visibleApps = NEXUS.RBAC.getVisibleApps();
    if (visibleApps.length === 0) return;

    const esc = NEXUS.UI.escapeHtml;
    const activeTab = NEXUS.STATE.activeTab || 'home';
    const appMap = new Map(visibleApps.map(a => [a.key, a]));

    // เรียงตามลำดับความสำคัญที่ใช้งานบ่อยที่สุดบนมือถือ
    const ordered = [];
    this.MOBILE_NAV_PRIORITY.forEach(k => {
      if (appMap.has(k)) ordered.push(appMap.get(k));
    });
    visibleApps.forEach(a => {
      if (!ordered.some(x => x.key === a.key)) ordered.push(a);
    });

    // หากมีไม่เกิน 4 หน้า แสดงตามจริง + ปุ่มเมนู (เพื่อเข้าโปรไฟล์/ธีม/ออกจากระบบได้เสมอ)
    const primaryApps = ordered.slice(0, 4);
    const hiddenApps = ordered.slice(4);
    const isHiddenActive = hiddenApps.some(a => a.key === activeTab);

    nav.classList.add('bottom-nav-5');
    nav.innerHTML = `
      ${primaryApps.map(app => {
        const isActive = activeTab === app.key;
        const shortLabel = this.MOBILE_NAV_SHORT_LABELS[app.key] || app.shortLabel || app.label;
        return `
          <button
            type="button"
            class="bottom-nav-item ${isActive ? 'active' : ''}"
            data-bnav-tab="${esc(app.key)}"
            aria-label="${esc(app.label)}"
          >
            <i data-lucide="${esc(app.icon || 'grid')}"></i>
            <span>${esc(shortLabel)}</span>
          </button>
        `;
      }).join('')}
      <button
        type="button"
        class="bottom-nav-item ${isHiddenActive ? 'active' : ''}"
        id="btnBottomNavMore"
        aria-label="เปิดเมนูทั้งหมด"
      >
        <i data-lucide="menu"></i>
        <span>เมนู</span>
      </button>
    `;

    nav.querySelectorAll('[data-bnav-tab]').forEach(btn => {
      btn.addEventListener('click', () => {
        const target = btn.getAttribute('data-bnav-tab');
        if (!target) return;
        // แตะปุ่ม "เครื่องมือ" ซ้ำขณะอยู่ในหน้าเครื่องมือย่อย ให้กลับหน้าศูนย์รวมเครื่องมือ
        if (target === 'tools' && NEXUS.MOD_TOOLS) {
          NEXUS.MOD_TOOLS._activeTool = null;
        }
        this.navigate(target);
      });
    });

    const btnMore = nav.querySelector('#btnBottomNavMore');
    if (btnMore) {
      btnMore.addEventListener('click', () => this._toggleMobileSidebar());
    }

    if (window.lucide) window.lucide.createIcons({ nodes: [nav] });
  },

  /* ==================== 4. Data Preloader & Sync ==================== */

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

    let anySuccess = false;

    try {
      if (!silent) NEXUS.UI.showLoading('กำลังซิงก์ข้อมูลล่าสุดจาก Google Sheets...');

      const tasks = [];

      if (NEXUS.RBAC.canAccessApp('vault')) {
        tasks.push(
          this._withTimeout(NEXUS.API.call('vault_list'))
            .then(res => {
              NEXUS.STATE.vaultItems = res.items || [];
              anySuccess = true;
            })
            .catch(err => { console.warn('vault_list:', err.message); })
        );
      } else {
        NEXUS.STATE.vaultItems = [];
      }

      if (NEXUS.RBAC.canAccessApp('portfolio')) {
        tasks.push(
          this._withTimeout(NEXUS.API.call('portfolio_list'))
            .then(res => {
              NEXUS.STATE.portfolioItems = res.items || [];
              anySuccess = true;
            })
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
              anySuccess = true;
              if (NEXUS.MOD_PORTAL) {
                NEXUS.MOD_PORTAL._items = items;
                if (typeof NEXUS.MOD_PORTAL._sortItems === 'function') NEXUS.MOD_PORTAL._sortItems();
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
              anySuccess = true;
              if (NEXUS.MOD_NOTES) {
                NEXUS.MOD_NOTES._items = items;
                if (typeof NEXUS.MOD_NOTES._sortItems === 'function') NEXUS.MOD_NOTES._sortItems();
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
            anySuccess = true;
          })
          .catch(err => { console.warn('personal_settings_get:', err.message); })
      );

      await Promise.allSettled(tasks);

      if (anySuccess) {
        NEXUS.STATE.lastSyncAt = new Date().toISOString();
        NEXUS.STATE.isCacheHydrated = false;
        this.saveLocalCache();
      }

      if (!silent) NEXUS.UI.toast('ซิงก์ข้อมูลล่าสุดเรียบร้อยแล้ว', 'success');
    } finally {
      this._isSyncing = false;
      if (btnSync) btnSync.disabled = false;
      if (!silent) NEXUS.UI.hideLoading();
    }
  },

  async syncAllData(silent = false) {
    await this.preloadData(silent);
    this.renderActiveModule();
  },

  /* ==================== 5. SPA Router & Auto Container Resolver ==================== */

  _getMainContainer() {
    const exact = document.getElementById('mainContent');
    if (exact) return exact;

    const candidateIds = [
      'pageContent', 'viewContainer', 'appContent', 'contentArea',
      'moduleContainer', 'mainViewport', 'mainView', 'appBody',
      'contentBody', 'workspaceContent'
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

  /* ==================== 6. Theme Switcher ==================== */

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

  /* ==================== 7. Global Controls, Search & Modal Dismiss ==================== */

  _bindGlobalControls() {
    document.querySelectorAll('#btnThemeToggle, #btnSidebarTheme, #btnThemeToggleSidebar').forEach(btn => {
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

    // บันทึกแคชล่าสุดลงเครื่องก่อนปิดแท็บหรือสลับแอปบนมือถือ
    window.addEventListener('pagehide', () => {
      if (NEXUS.AUTH && NEXUS.AUTH.getActiveUser()) this.saveLocalCache();
    });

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
        this.openGlobalSearch('');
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
    if (NEXUS.MOD_SPOTLIGHT && typeof NEXUS.MOD_SPOTLIGHT.open === 'function') {
      NEXUS.MOD_SPOTLIGHT.open(query);
      return;
    }

    const esc = NEXUS.UI.escapeHtml;
    const q = String(query || '').trim();
    NEXUS.UI.openModal(
      'ค้นหาด่วนทั่วระบบ',
      `<p class="text-sm text-muted">ไม่พบไฟล์ <code>js/19_mod_spotlight.js</code> (คำค้น: ${esc(q)})</p>`,
      `<button type="button" class="btn btn-outline" onclick="NEXUS.UI.closeModal()">ปิด</button>`
    );
  },

  /* ==================== 8. Boot Diagnostic Banner ==================== */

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
      { key: 'MOD_NOTES', file: 'js/13_mod_notes.js' },
      { key: 'MOD_SPOTLIGHT', file: 'js/19_mod_spotlight.js' }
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

document.addEventListener('DOMContentLoaded', () => {
  NEXUS.APP.init();
});
