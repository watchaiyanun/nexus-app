/**
 * js/09_app_init.js (v6.2 — Anti-Flicker Boot Guard + Smart SWR Diff)
 * ศูนย์รวมตัวช่วยส่วนติดต่อผู้ใช้ (NEXUS.UI) + ตัวควบคุมหลักของแอป (NEXUS.APP)
 * - ทำงานร่วมกับ Pre-Paint Script ใน index.html ป้องกันหน้า Login / Topbar / ธีมขาวกระพริบ
 * - ลงทะเบียนโมดูลปฏิทิน (calendar) เข้า RBAC, Sidebar, Router, Spotlight และ Local Cache อัตโนมัติ
 * - แถบเมนูล่างมือถือ 5 ช่องพร้อมปุ่มบวก (+) ลอยตรงกลาง (Quick Action Sheet)
 * - Smart Local Cache (SWR Diff): ข้ามการวาดหน้าซ้ำหากข้อมูลสดตรงกับแคชเดิม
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
    calendarToday: null,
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
  _spotlightCalHooked: false,

  CACHE_VERSION: 3,
  CACHE_MAX_AGE_HOURS: 72,

  CALENDAR_APP_META: {
    key: 'calendar',
    label: 'ปฏิทิน',
    shortLabel: 'ปฏิทิน',
    icon: 'calendar-days',
    desc: 'ตารางงานและนัดหมายเชื่อม Google Calendar 2 ทาง',
    gradient: 'linear-gradient(135deg, #2563eb 0%, #1e3a8a 100%)'
  },

  MOBILE_NAV_SHORT_LABELS: {
    home: 'หน้าแรก',
    calendar: 'ปฏิทิน',
    vault: 'คลัง',
    notes: 'โน้ต',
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
    this._patchRbacForCalendar();
    this._patchMobileBottomNav();
    this._hookSpotlightForCalendar();
    this._bindGlobalControls();
    this._bindModalAndDrawerDismiss();
    this._checkBootDiagnostics();

    try {
      if (NEXUS.AUTH && typeof NEXUS.AUTH.init === 'function') {
        NEXUS.AUTH.init();
        const hasSession = await NEXUS.AUTH.checkSession();
        if (hasSession) {
          await this.onLoginSuccess();
        }
      }
    } finally {
      // คลายล็อก Pre-Paint หลังตรวจเซสชันเสร็จ (หากเซสชันผ่าน #loginOverlay ถูกซ่อนแล้ว หากหมดอายุจะแสดงขึ้นมานิ่งๆ)
      this._releaseBootAuthGuard();
    }

    if (window.lucide) window.lucide.createIcons();
  },

  _releaseBootAuthGuard() {
    if (window.__NEXUS_BOOT_GUARD__) {
      clearTimeout(window.__NEXUS_BOOT_GUARD__);
      window.__NEXUS_BOOT_GUARD__ = null;
    }
    document.documentElement.classList.remove('nexus-boot-auth');
  },

  async onLoginSuccess() {
    this._releaseBootAuthGuard();
    this._patchRbacForCalendar();
    NEXUS.RBAC.renderUserIdentity();
    NEXUS.RBAC.renderNavigation();

    // 1. กู้ข้อมูลจาก Local Cache ทันที (< 10ms)
    this.hydrateFromLocalCache();

    // 2. เก็บ Snapshot ก่อนซิงก์เบื้องหลัง เพื่อเทียบว่ามีข้อมูลเปลี่ยนจริงหรือไม่
    const beforeSnap = this._computeDataSnapshot();

    // 3. เปิดหน้าจอทันทีโดยไม่ต้องรอค้าง
    const startTab = this._getTabFromHash();
    const targetTab = NEXUS.RBAC.canAccessApp(startTab) ? startTab : 'home';
    this.navigate(targetTab, { forceRender: true });

    // 4. ซิงก์ข้อมูลสดจาก Google Sheets และ Google Calendar เบื้องหลัง (SWR)
    await this.preloadData(true);

    // 5. อัปเดตหน้าจอเฉพาะเมื่อข้อมูลเปลี่ยนแปลงจริง (ป้องกันการเขียนทับ DOM ซ้ำโดยไม่จำเป็น)
    const afterSnap = this._computeDataSnapshot();
    const nonCalChanged = beforeSnap.core !== afterSnap.core;
    const calChanged = beforeSnap.cal !== afterSnap.cal;
    const currentTab = NEXUS.STATE.activeTab || 'home';

    if (!nonCalChanged && !calChanged) {
      this._updateSyncIndicatorOnly();
      return;
    }

    if (currentTab === 'home' && !nonCalChanged && calChanged && NEXUS.MOD_HOME && typeof NEXUS.MOD_HOME._updateTodayCalendarDom === 'function') {
      NEXUS.MOD_HOME._updateTodayCalendarDom();
      this._updateSyncIndicatorOnly();
      return;
    }

    if (['home', 'vault', 'portfolio', 'portal', 'notes', 'calendar'].includes(currentTab)) {
      if (!this._isUserBusyEditing()) {
        this.renderActiveModule();
      } else {
        this._updateSyncIndicatorOnly();
      }
    }
  },

  _computeDataSnapshot() {
    const safeStr = (val) => {
      try {
        return JSON.stringify(val);
      } catch (e) {
        return String(Date.now());
      }
    };

    return {
      core: safeStr({
        v: NEXUS.STATE.vaultItems || [],
        pf: NEXUS.STATE.portfolioItems || [],
        pt: NEXUS.STATE.portalItems || [],
        n: NEXUS.STATE.notesItems || [],
        s: NEXUS.STATE.settings || {}
      }),
      cal: safeStr(NEXUS.STATE.calendarToday || null)
    };
  },

  /* ==================== 2. ผูกโมดูลปฏิทินเข้า RBAC อัตโนมัติ (ไม่แตะ 02_auth_rbac.js) ==================== */

  _patchRbacForCalendar() {
    if (!NEXUS.RBAC || NEXUS.RBAC._calendarPatched) return;
    NEXUS.RBAC._calendarPatched = true;

    const calMeta = this.CALENDAR_APP_META;

    if (Array.isArray(NEXUS.RBAC.APPS) && !NEXUS.RBAC.APPS.some(a => a.key === 'calendar')) {
      const homeIdx = NEXUS.RBAC.APPS.findIndex(a => a.key === 'home');
      if (homeIdx >= 0) NEXUS.RBAC.APPS.splice(homeIdx + 1, 0, calMeta);
      else NEXUS.RBAC.APPS.unshift(calMeta);
    } else if (NEXUS.RBAC.APPS && typeof NEXUS.RBAC.APPS === 'object' && !Array.isArray(NEXUS.RBAC.APPS) && !NEXUS.RBAC.APPS.calendar) {
      NEXUS.RBAC.APPS.calendar = calMeta;
    }

    if (typeof NEXUS.RBAC.canAccessApp === 'function') {
      const origCanAccess = NEXUS.RBAC.canAccessApp.bind(NEXUS.RBAC);
      NEXUS.RBAC.canAccessApp = (appKey) => {
        if (appKey === 'calendar') {
          const u = NEXUS.AUTH && NEXUS.AUTH.getActiveUser ? NEXUS.AUTH.getActiveUser() : null;
          if (!u) return false;
          const perms = u.permissions || {};
          if (perms.calendar && typeof perms.calendar.enabled === 'boolean') {
            return perms.calendar.enabled;
          }
          return String(u.rolePreset || '').trim().toLowerCase() === 'admin';
        }
        return origCanAccess(appKey);
      };
    }

    if (typeof NEXUS.RBAC.getAppMeta === 'function') {
      const origGetMeta = NEXUS.RBAC.getAppMeta.bind(NEXUS.RBAC);
      NEXUS.RBAC.getAppMeta = (appKey) => {
        if (appKey === 'calendar') return calMeta;
        return origGetMeta(appKey);
      };
    }

    if (typeof NEXUS.RBAC.getVisibleApps === 'function') {
      const origGetVisible = NEXUS.RBAC.getVisibleApps.bind(NEXUS.RBAC);
      NEXUS.RBAC.getVisibleApps = () => {
        const list = origGetVisible() || [];
        if (NEXUS.RBAC.canAccessApp('calendar') && !list.some(a => a.key === 'calendar')) {
          const next = [...list];
          const homeIdx = next.findIndex(a => a.key === 'home');
          if (homeIdx >= 0) next.splice(homeIdx + 1, 0, calMeta);
          else next.unshift(calMeta);
          return next;
        }
        return list;
      };
    }
  },

  /* ==================== 3. Local Cache (Stale-While-Revalidate) ==================== */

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
      if (NEXUS.RBAC.canAccessApp('calendar') && cached.calendarToday && typeof cached.calendarToday === 'object') {
        NEXUS.STATE.calendarToday = cached.calendarToday;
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
      calendarToday: NEXUS.STATE.calendarToday || null,
      settings: NEXUS.STATE.settings && typeof NEXUS.STATE.settings === 'object' ? NEXUS.STATE.settings : {}
    };

    try {
      localStorage.setItem(key, JSON.stringify(payload));
    } catch (err) {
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

    const sheet = document.getElementById('nexusQuickActionBackdrop');
    if (sheet && !sheet.classList.contains('hidden')) return true;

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
      el.textContent = `ซิงก์ ${t} น.`;
    }
  },

  /* ==================== 4. แถบเมนูล่างมือถือ 5 ช่อง + ปุ่ม (+) ลอยตรงกลาง (Quick Action Sheet) ==================== */

  _patchMobileBottomNav() {
    if (!NEXUS.RBAC || typeof NEXUS.RBAC.renderNavigation !== 'function' || NEXUS.RBAC._mobileNavFabPatched) return;
    const origRenderNav = NEXUS.RBAC.renderNavigation.bind(NEXUS.RBAC);
    NEXUS.RBAC._mobileNavFabPatched = true;
    NEXUS.RBAC.renderNavigation = () => {
      origRenderNav();
      this._renderNativeBottomNav();
    };
  },

  _renderNativeBottomNav() {
    const nav = document.getElementById('bottomNav') || document.querySelector('.bottom-nav');
    if (!nav || !NEXUS.RBAC || typeof NEXUS.RBAC.getVisibleApps !== 'function') return;

    const visibleApps = NEXUS.RBAC.getVisibleApps();
    if (visibleApps.length === 0) return;

    const esc = NEXUS.UI.escapeHtml;
    const activeTab = NEXUS.STATE.activeTab || 'home';
    const appMap = new Map(visibleApps.map(a => [a.key, a]));

    const slot1 = appMap.get('home') || visibleApps[0];
    const slot2 = appMap.get('calendar') || appMap.get('notes') || appMap.get('tools') || visibleApps.find(a => a.key !== slot1.key);
    const slot4 =
      appMap.get('vault') ||
      appMap.get('notes') ||
      appMap.get('tools') ||
      visibleApps.find(a => a.key !== slot1.key && (!slot2 || a.key !== slot2.key));

    const pinnedKeys = new Set([slot1 && slot1.key, slot2 && slot2.key, slot4 && slot4.key].filter(Boolean));
    const isMenuTabActive = !pinnedKeys.has(activeTab);

    const renderNavBtn = (app) => {
      if (!app) return '<div></div>';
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
    };

    nav.classList.add('bottom-nav-5', 'bottom-nav-native');
    nav.innerHTML = `
      ${renderNavBtn(slot1)}
      ${renderNavBtn(slot2)}
      <div class="bottom-nav-fab-slot">
        <button type="button" id="btnBottomNavQuickAdd" class="bottom-nav-fab" aria-label="สร้างรายการด่วน">
          <i data-lucide="plus"></i>
        </button>
      </div>
      ${renderNavBtn(slot4)}
      <button
        type="button"
        class="bottom-nav-item ${isMenuTabActive ? 'active' : ''}"
        id="btnBottomNavMore"
        aria-label="เปิดเมนูทั้งหมดและตั้งค่า"
      >
        <i data-lucide="menu"></i>
        <span>เมนู</span>
      </button>
    `;

    nav.querySelectorAll('[data-bnav-tab]').forEach(btn => {
      btn.addEventListener('click', () => {
        const target = btn.getAttribute('data-bnav-tab');
        if (!target) return;
        if (target === 'tools' && NEXUS.MOD_TOOLS) NEXUS.MOD_TOOLS._activeTool = null;
        this.navigate(target);
      });
    });

    const btnFab = nav.querySelector('#btnBottomNavQuickAdd');
    if (btnFab) btnFab.addEventListener('click', () => this.openQuickActionSheet());

    const btnMore = nav.querySelector('#btnBottomNavMore');
    if (btnMore) btnMore.addEventListener('click', () => this._toggleMobileSidebar());

    if (window.lucide) window.lucide.createIcons({ nodes: [nav] });
  },

  openQuickActionSheet() {
    let backdrop = document.getElementById('nexusQuickActionBackdrop');
    if (!backdrop) {
      backdrop = document.createElement('div');
      backdrop.id = 'nexusQuickActionBackdrop';
      backdrop.className = 'qa-sheet-backdrop hidden';
      backdrop.addEventListener('click', (e) => {
        if (e.target === backdrop) this.closeQuickActionSheet();
      });
      document.body.appendChild(backdrop);
    }

    const esc = NEXUS.UI.escapeHtml;
    const isImp = NEXUS.AUTH && NEXUS.AUTH.isImpersonating();
    const items = [];

    if (NEXUS.RBAC.canAccessApp('calendar') && !isImp) {
      items.push({
        key: 'new_event',
        label: 'เพิ่มนัดหมาย',
        sub: 'Google Calendar',
        icon: 'calendar-plus',
        bg: 'linear-gradient(135deg,#2563eb,#1d4ed8)'
      });
    }
    if (NEXUS.RBAC.canAccessTool('checklist') && !isImp) {
      items.push({
        key: 'new_task',
        label: 'เพิ่มงานใหม่',
        sub: 'Checklist',
        icon: 'check-square',
        bg: 'linear-gradient(135deg,#16a34a,#15803d)'
      });
    }
    if (NEXUS.RBAC.canAccessApp('notes') && !isImp) {
      items.push({
        key: 'new_note',
        label: 'จดสมุดโน้ต',
        sub: 'บันทึกด่วน',
        icon: 'notebook-pen',
        bg: 'linear-gradient(135deg,#0f766e,#0d9488)'
      });
    }
    if (NEXUS.RBAC.canAccessApp('vault') && !isImp) {
      items.push({
        key: 'new_vault',
        label: 'เก็บไฟล์ / ลิงก์',
        sub: 'คลังเอกสาร',
        icon: 'file-up',
        bg: 'linear-gradient(135deg,#4338ca,#3730a3)'
      });
    }
    if (NEXUS.RBAC.canAccessTool('qr_bridge')) {
      items.push({
        key: 'open_qr',
        label: 'QR ↔ Web',
        sub: 'สแกน/โยนลิงก์',
        icon: 'qr-code',
        bg: 'linear-gradient(135deg,#ea580c,#c2410c)'
      });
    }
    if (NEXUS.RBAC.canAccessApp('personal_pin') && !isImp) {
      items.push({
        key: 'open_pin',
        label: 'คลังลับ PIN',
        sub: 'ทำสำเนา + OCR',
        icon: 'wallet-cards',
        bg: 'linear-gradient(135deg,#991b1b,#7f1d1d)'
      });
    }

    backdrop.innerHTML = `
      <div class="qa-sheet-panel">
        <div class="qa-sheet-handle"></div>
        <div class="qa-sheet-head">
          <div>
            <strong>สร้างรายการด่วน</strong>
            <div class="text-xs text-muted">เลือกสิ่งที่ต้องการทำทันที</div>
          </div>
          <button type="button" id="btnCloseQaSheet" class="btn-icon-sm" aria-label="ปิด">
            <i data-lucide="x"></i>
          </button>
        </div>

        <div class="qa-sheet-grid">
          ${items.map(it => `
            <button type="button" class="qa-sheet-item" data-qa-key="${esc(it.key)}">
              <span class="qa-sheet-icon" style="background:${esc(it.bg)};">
                <i data-lucide="${esc(it.icon)}"></i>
              </span>
              <span class="qa-sheet-lbl">${esc(it.label)}</span>
              <span class="qa-sheet-sub">${esc(it.sub)}</span>
            </button>
          `).join('')}
        </div>
      </div>
    `;

    backdrop.classList.remove('hidden');
    if (window.lucide) window.lucide.createIcons({ nodes: [backdrop] });

    const btnClose = backdrop.querySelector('#btnCloseQaSheet');
    if (btnClose) btnClose.addEventListener('click', () => this.closeQuickActionSheet());

    backdrop.querySelectorAll('[data-qa-key]').forEach(btn => {
      btn.addEventListener('click', () => {
        const key = btn.getAttribute('data-qa-key');
        this.closeQuickActionSheet();
        this._runQuickAction(key);
      });
    });
  },

  closeQuickActionSheet() {
    const backdrop = document.getElementById('nexusQuickActionBackdrop');
    if (backdrop) backdrop.classList.add('hidden');
  },

  _runQuickAction(key) {
    if (key === 'new_event') {
      if (NEXUS.MOD_CALENDAR && typeof NEXUS.MOD_CALENDAR.openEventModal === 'function') {
        NEXUS.MOD_CALENDAR.openEventModal(null, { date: NEXUS.MOD_CALENDAR.todayYmd() });
      } else {
        this.navigate('calendar');
      }
      return;
    }
    if (key === 'new_task') {
      this.navigate('home');
      setTimeout(() => {
        const inp = document.getElementById('homeClNewInput');
        if (inp) {
          inp.scrollIntoView({ behavior: 'smooth', block: 'center' });
          inp.focus();
        }
      }, 90);
      return;
    }
    if (key === 'new_note') {
      this.navigate('notes');
      setTimeout(() => {
        if (NEXUS.MOD_NOTES && typeof NEXUS.MOD_NOTES.openEditorModal === 'function') {
          NEXUS.MOD_NOTES.openEditorModal(null);
        }
      }, 90);
      return;
    }
    if (key === 'new_vault') {
      this.navigate('vault');
      setTimeout(() => {
        if (NEXUS.MOD_VAULT && typeof NEXUS.MOD_VAULT.openFormModal === 'function') {
          NEXUS.MOD_VAULT.openFormModal(null);
        }
      }, 90);
      return;
    }
    if (key === 'open_qr') {
      if (NEXUS.MOD_QR_BRIDGE) NEXUS.MOD_QR_BRIDGE.open({ url: '', autoCamera: false });
      return;
    }
    if (key === 'open_pin') {
      this.navigate('personal_pin');
    }
  },

  /* ==================== 5. Spotlight Hook สำหรับปฏิทิน ==================== */

  _hookSpotlightForCalendar() {
    if (this._spotlightCalHooked || !NEXUS.MOD_SPOTLIGHT || typeof NEXUS.MOD_SPOTLIGHT._buildCommandCatalog !== 'function') return;
    this._spotlightCalHooked = true;

    const origBuild = NEXUS.MOD_SPOTLIGHT._buildCommandCatalog.bind(NEXUS.MOD_SPOTLIGHT);
    NEXUS.MOD_SPOTLIGHT._buildCommandCatalog = () => {
      const cmds = origBuild();
      if (NEXUS.RBAC && NEXUS.RBAC.canAccessApp('calendar')) {
        cmds.unshift(
          {
            group: 'คำสั่งด่วนปฏิทิน (Calendar)',
            cmd: '/cal',
            title: 'เปิดหน้าปฏิทิน Google Calendar',
            subtitle: 'ดูตารางงาน วัน / สัปดาห์ / เดือน / ปี และกราฟสรุปชั่วโมง',
            keywords: '/cal /calendar ปฏิทิน นัดหมาย ตารางงาน google calendar',
            icon: 'calendar-days',
            color: '#2563eb',
            badge: '/cal',
            run: () => this.navigate('calendar')
          },
          {
            group: 'คำสั่งด่วนปฏิทิน (Calendar)',
            cmd: '/event',
            title: 'เพิ่มนัดหมายใหม่ลง Google Calendar',
            subtitle: 'สร้างกิจกรรมและซิงก์แจ้งเตือนเข้ามือถือทันที',
            keywords: '/event /addcal เพิ่มนัดหมาย สร้างนัด ประชุม',
            icon: 'calendar-plus',
            color: '#1d4ed8',
            badge: '/event',
            run: () => {
              if (NEXUS.MOD_CALENDAR) NEXUS.MOD_CALENDAR.openEventModal(null, { date: NEXUS.MOD_CALENDAR.todayYmd() });
              else this.navigate('calendar');
            }
          }
        );
      }
      return cmds;
    };
  },

  /* ==================== 6. Data Preloader & Sync ==================== */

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
      if (!silent) NEXUS.UI.showLoading('กำลังซิงก์ข้อมูลล่าสุดจาก Google Sheets & Calendar...');

      const tasks = [];

      if (NEXUS.RBAC.canAccessApp('calendar')) {
        tasks.push(
          this._withTimeout(NEXUS.API.call('cal_today_summary'))
            .then(res => {
              if (res && res.ok) {
                NEXUS.STATE.calendarToday = res;
                anySuccess = true;
                if (NEXUS.MOD_HOME) {
                  const u = NEXUS.AUTH && NEXUS.AUTH.getActiveUser ? NEXUS.AUTH.getActiveUser() : null;
                  NEXUS.MOD_HOME._calTodayFetchedKey = `${u ? u.userId : ''}:${res.date || ''}`;
                }
              }
            })
            .catch(err => { console.warn('cal_today_summary:', err.message); })
        );
      }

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
    const beforeSnap = this._computeDataSnapshot();
    await this.preloadData(silent);

    if (NEXUS.STATE.activeTab === 'calendar' && NEXUS.MOD_CALENDAR) {
      NEXUS.MOD_CALENDAR._loadedRangeKey = '';
      this.renderActiveModule();
      return;
    }

    const afterSnap = this._computeDataSnapshot();
    const nonCalChanged = beforeSnap.core !== afterSnap.core;
    const calChanged = beforeSnap.cal !== afterSnap.cal;

    if (!nonCalChanged && !calChanged) {
      this._updateSyncIndicatorOnly();
      return;
    }

    if (NEXUS.STATE.activeTab === 'home' && !nonCalChanged && calChanged && NEXUS.MOD_HOME && typeof NEXUS.MOD_HOME._updateTodayCalendarDom === 'function') {
      NEXUS.MOD_HOME._updateTodayCalendarDom();
      this._updateSyncIndicatorOnly();
      return;
    }

    this.renderActiveModule();
  },

  /* ==================== 7. SPA Router & Auto Container Resolver ==================== */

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
    const prevTab = NEXUS.STATE.activeTab;

    if (!NEXUS.RBAC.canAccessApp(target)) {
      NEXUS.UI.toast('บัญชีนี้ไม่ได้รับสิทธิ์เข้าใช้งานโมดูลดังกล่าว', 'error');
      target = 'home';
    }

    NEXUS.STATE.activeTab = target;

    // ซิงก์คลาสทั้ง <html> และ <body> เพื่อให้ทำงานต่อเนื่องกับ Pre-Paint Script ใน index.html
    const isNativeHero = target === 'home' || target === 'calendar';
    document.documentElement.classList.toggle('nexus-native-hero-active', isNativeHero);
    document.body.classList.toggle('nexus-native-hero-active', isNativeHero);

    this._closeMobileSidebar();
    this.closeQuickActionSheet();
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

    if (prevTab !== target || options.forceRender) {
      const mainWrap = this._getMainContainer();
      if (mainWrap && typeof mainWrap.scrollTo === 'function') {
        mainWrap.scrollTo({ top: 0, behavior: 'auto' });
      }
      window.scrollTo({ top: 0, behavior: 'auto' });
    }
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
      calendar: { obj: NEXUS.MOD_CALENDAR, file: 'js/22_mod_calendar.js' },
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
    const valid = ['home', 'calendar', 'vault', 'multidrive', 'portal', 'notes', 'portfolio', 'tools', 'personal_pin', 'admin_console'];
    return valid.includes(raw) ? raw : 'home';
  },

  _updateHeaderTitle(tab) {
    const meta = NEXUS.RBAC.getAppMeta(tab);
    const titleEl = document.getElementById('headerPageTitle') || document.getElementById('pageTitle');
    if (titleEl && meta) titleEl.textContent = meta.label;
  },

  /* ==================== 8. Theme Switcher ==================== */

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

  /* ==================== 9. Global Controls, Search & Modal Dismiss ==================== */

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
    const qa = document.getElementById('nexusQuickActionBackdrop');
    if (qa && !qa.classList.contains('hidden')) {
      this.closeQuickActionSheet();
      return;
    }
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

  /* ==================== 10. Boot Diagnostic Banner ==================== */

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
      { key: 'MOD_SPOTLIGHT', file: 'js/19_mod_spotlight.js' },
      { key: 'MOD_BIOMETRIC', file: 'js/21_mod_biometric.js' },
      { key: 'MOD_CALENDAR', file: 'js/22_mod_calendar.js' }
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

if (document.readyState === 'loading') {
  document.addEventListener('DOMContentLoaded', () => NEXUS.APP.init());
} else {
  NEXUS.APP.init();
}
