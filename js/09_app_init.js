/**
 * js/09_app_init.js (v8.6 — Formula A Instant Optimistic Boot + 3D Gyroscope Dismiss + Header Sync Light Ring)
 * ศูนย์รวมตัวช่วยส่วนติดต่อผู้ใช้ (NEXUS.UI) + ตัวควบคุมหลักของแอป (NEXUS.APP)
 * - [ใหม่ v8.6] เชื่อมสูตร A (Optimistic Boot 0.1 วิ): เปิดหน้าแรกจาก Cache ทันที -> จางฉาก 3D Gyroscope ออกนุ่มๆ
 *   -> เปิดวงแสงไฟวิ่งรอบโลโก้ N มุมซ้ายบน (#nxHeroLogoShell) + เส้นแสงใต้หัวแอป (#nxHeroSyncBeam) ระหว่างตรวจสิทธิ์และซิงก์เบื้องหลัง
 * - คงความสามารถเดิมครบ 100%:
 *   • ระบบ Express Deep-Link จาก Telegram (/cert -> PIN Wallet -> Cert Copy Studio)
 *   • ตรวจสุขภาพไฟล์ครบทุกโมดูล (03b, 03c, 07b, 07c, 07d, 07e, 12b, 22, 23)
 *   • ผูกคลิก/คีย์บอร์ดโลโก้ NEXUS มุมซ้ายบน (#btnHeroBrandHome) กลับหน้าแรกหรือเลื่อนขึ้นบนสุด
 *   • แถบค้นหากลางล็อกติดด้านบนทุกหน้า + Live Dropdown + ปุ่มสแกน QR ทันที + แถบเมนูล่างมือถือ 5 ช่องพร้อมปุ่ม (+)
 */
window.NEXUS = window.NEXUS || {};

NEXUS.STATE = Object.assign(
  {
    currentUser: null,
    impersonatedUser: null,
    activeTab: 'home',
    globalSearchQuery: '',
    pendingDeepLink: null,
    vaultItems: [],
    statsItems: [],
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

    safeUrl(url, fallback = '#') {
      const raw = String(url == null ? '' : url).trim();
      if (!raw) return fallback;
      // ลบอักขระควบคุมที่อาจใช้หลบเลี่ยงการตรวจโปรโตคอล (เช่น NULL, LF, TAB)
      const cleaned = raw.replace(/[\u0000-\u001F\u007F]+/g, '');
      if (!cleaned) return fallback;
      // อนุญาตเฉพาะ http:, https:, mailto:, tel:
      if (/^(https?:|mailto:|tel:)/i.test(cleaned)) {
        return this.escapeHtml(cleaned);
      }
      return fallback;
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
      // หยุดตัวจับเวลานาฬิกาสดของหน้าต่าง Smart Date Hub ทันทีเมื่อปิด Modal
      if (NEXUS.MOD_HOME && typeof NEXUS.MOD_HOME._stopDateHubClock === 'function') {
        NEXUS.MOD_HOME._stopDateHubClock();
      }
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

  // สถานะกล่องค้นหาสดแบบลอย (Global Sticky Live Search)
  _searchResults: [],
  _searchActiveIdx: -1,
  _searchDropdownOpen: false,

  CACHE_VERSION: 3,
  CACHE_MAX_AGE_HOURS: 72,
  DEEP_LINK_KEY: 'nexus_pending_deeplink_v1',
  DEEP_LINK_TTL_MS: 15 * 60 * 1000,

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
    stats: 'สถิติ',
    notes: 'โน้ต',
    tools: 'เครื่องมือ',
    portal: 'ระบบงาน',
    multidrive: 'ไดรฟ์',
    portfolio: 'ประวัติ',
    personal_pin: 'คลังลับ',
    admin_console: 'แอดมิน'
  },

  // ชื่อรองกระชับสำหรับแสดงใต้โลโก้ NEXUS บนหัวแอป Navy & Gold (#heroPageSubtitle) ตามหน้าที่เปิดอยู่
  HERO_SUBTITLES: {
    home: 'Executive Command Center',
    calendar: 'ปฏิทิน • Google Calendar',
    vault: 'คลังเอกสาร • Smart Vault',
    stats: 'คลังสถิติ • Stats Hub',
    multidrive: 'Multi-Drive',
    portal: 'ศูนย์รวมระบบ • Web Portal',
    notes: 'สมุดโน้ต • Smart Notes',
    portfolio: 'แฟ้มประวัติผลงาน',
    tools: 'เครื่องมือด่วน',
    personal_pin: 'คลังลับ PIN • บัตร การเงิน & ก.พ.7',
    admin_console: 'ศูนย์ผู้ดูแลระบบ'
  },

  async init() {
    if (this._initialized) return;
    this._initialized = true;

    this._initTelegramMiniApp();
    this._captureDeepLinkFromUrl();
    this._initTheme();
    this._patchRbacForCalendar();
    this._patchMobileBottomNav();
    this._hookSpotlightForCalendar();
    this._bindGlobalControls();
    this._bindGlobalStickySearch();
    this._bindStickyScrollState();
    this._bindModalAndDrawerDismiss();
    this._checkBootDiagnostics();

    try {
      if (NEXUS.AUTH && typeof NEXUS.AUTH.init === 'function') {
        NEXUS.AUTH.init();
        this._setBootStatusText('กำลังเตรียมหน้าแรก NEXUS...');
        const hasSession = await NEXUS.AUTH.checkSession({ allowOptimistic: true });
        if (hasSession) {
          await this.onLoginSuccess({ optimistic: Boolean(NEXUS.AUTH._bootedOptimistically) });
        } else {
          this._releaseBootAuthGuard(true);
        }
      }
    } finally {
      this._releaseBootAuthGuard();
    }

    if (window.lucide) window.lucide.createIcons();
  },

  _initTelegramMiniApp() {
    try {
      const tgWebApp = window.Telegram && window.Telegram.WebApp;
      if (tgWebApp) {
        if (typeof tgWebApp.ready === 'function') tgWebApp.ready();
        if (typeof tgWebApp.expand === 'function') tgWebApp.expand();
      }
    } catch (e) {}
  },

  /* ==================== 1.1 Express Deep-Link Manager (Telegram -> PIN Wallet -> Cert Copy) ==================== */

  _captureDeepLinkFromUrl() {
    let params = null;

    const hash = String(window.location.hash || '');
    const qIdx = hash.indexOf('?');
    if (qIdx >= 0) {
      params = new URLSearchParams(hash.slice(qIdx + 1));
    } else if (window.location.search && window.location.search.length > 1) {
      params = new URLSearchParams(window.location.search.slice(1));
    }

    if (!params) return null;

    const certDoc = String(params.get('certDoc') || '').trim();
    if (!certDoc) return null;

    const purpose = String(params.get('purpose') || '').trim();
    const dl = {
      type: 'cert_copy',
      tab: 'personal_pin',
      docId: certDoc,
      purpose,
      savedAtMs: Date.now()
    };

    NEXUS.STATE.pendingDeepLink = dl;
    try {
      sessionStorage.setItem(this.DEEP_LINK_KEY, JSON.stringify(dl));
    } catch (e) {}

    // ล้างพารามิเตอร์ออกจาก URL เพื่อไม่ให้ค้างซ้ำตอนรีเฟรช
    try {
      if (window.history && typeof window.history.replaceState === 'function') {
        const cleanUrl = window.location.pathname + '#personal_pin';
        window.history.replaceState(null, '', cleanUrl);
      }
    } catch (e) {}

    return dl;
  },

  getPendingDeepLink() {
    let dl = NEXUS.STATE.pendingDeepLink;
    if (!dl) {
      try {
        const raw = sessionStorage.getItem(this.DEEP_LINK_KEY);
        if (raw) dl = JSON.parse(raw);
      } catch (e) {
        dl = null;
      }
    }

    if (!dl || typeof dl !== 'object') return null;

    const ageMs = Date.now() - Number(dl.savedAtMs || 0);
    if (ageMs > this.DEEP_LINK_TTL_MS) {
      this.clearPendingDeepLink();
      return null;
    }

    NEXUS.STATE.pendingDeepLink = dl;
    return dl;
  },

  clearPendingDeepLink() {
    NEXUS.STATE.pendingDeepLink = null;
    try {
      sessionStorage.removeItem(this.DEEP_LINK_KEY);
    } catch (e) {}
  },

  /* ==================== 1.2 Formula A Boot Overlay & Header Sync Light Ring ==================== */

  _setBootStatusText(msg) {
    const el = document.getElementById('nxBootStatusText');
    if (el && msg) el.textContent = msg;
  },

  _setHeaderSyncVisual(isActive) {
    const logoShell = document.getElementById('nxHeroLogoShell');
    const beam = document.getElementById('nxHeroSyncBeam');
    if (logoShell) logoShell.classList.toggle('is-syncing', Boolean(isActive));
    if (beam) beam.classList.toggle('active', Boolean(isActive));
  },

  _releaseBootAuthGuard(instant = false) {
    if (window.__NEXUS_BOOT_GUARD__) {
      clearTimeout(window.__NEXUS_BOOT_GUARD__);
      window.__NEXUS_BOOT_GUARD__ = null;
    }
    const docEl = document.documentElement;
    docEl.classList.remove('nexus-boot-auth');

    const overlay = document.getElementById('nexusBootOverlay');
    if (!overlay || !docEl.classList.contains('nexus-boot-active')) {
      docEl.classList.remove('nexus-boot-active');
      return;
    }

    if (instant) {
      docEl.classList.remove('nexus-boot-active');
      overlay.classList.remove('is-exiting');
      return;
    }

    if (!overlay.classList.contains('is-exiting')) {
      overlay.classList.add('is-exiting');
      setTimeout(() => {
        docEl.classList.remove('nexus-boot-active');
        overlay.classList.remove('is-exiting');
      }, 330);
    }
  },

  async onLoginSuccess(options = {}) {
    const isOptimistic = Boolean(options && options.optimistic);

    if (NEXUS.AUTH && typeof NEXUS.AUTH.saveCachedUser === 'function' && NEXUS.STATE.currentUser) {
      NEXUS.AUTH.saveCachedUser(NEXUS.STATE.currentUser);
    }

    this._captureDeepLinkFromUrl();
    this._patchRbacForCalendar();
    NEXUS.RBAC.renderUserIdentity();
    NEXUS.RBAC.renderNavigation();

    // 1. กู้ข้อมูลจาก Local Cache ทันที (< 10ms)
    this.hydrateFromLocalCache();
    this.updateGlobalNotifBadge();

    // 2. เก็บ Snapshot ก่อนซิงก์เบื้องหลัง เพื่อเทียบว่ามีข้อมูลเปลี่ยนจริงหรือไม่
    const beforeSnap = this._computeDataSnapshot();

    // 3. เปิดหน้าจอจริงทันที (ให้ความสำคัญกับ Deep Link ที่ค้างอยู่ก่อน)
    const pendingDl = this.getPendingDeepLink();
    const startTab = (pendingDl && pendingDl.tab) ? pendingDl.tab : this._getTabFromHash();
    const targetTab = NEXUS.RBAC.canAccessApp(startTab) ? startTab : 'home';
    this.navigate(targetTab, { forceRender: true });

    // 4. จางฉาก Boot 3D ออกอย่างนุ่มนวลเพื่อให้ผู้ใช้เริ่มกดใช้งานหน้าแรกได้ทันที (~0.1–0.2 วิ)
    requestAnimationFrame(() => this._releaseBootAuthGuard(false));

    // 5. เปิดวงล้อแสงไฟรอบโลโก้ N มุมซ้ายบน + เส้นแสงด้านบน แล้วตรวจสิทธิ์ + ซิงก์ข้อมูลสดเบื้องหลัง (SWR)
    this._setHeaderSyncVisual(true);
    try {
      if (isOptimistic && NEXUS.AUTH && typeof NEXUS.AUTH.verifySessionInBackground === 'function') {
        const sessionStillValid = await NEXUS.AUTH.verifySessionInBackground();
        if (!sessionStillValid) return;
      }

      await this.preloadData(true);
      this.updateGlobalNotifBadge();

      // 6. อัปเดตหน้าจอเฉพาะเมื่อข้อมูลเปลี่ยนแปลงจริง (ป้องกันการเขียนทับ DOM ซ้ำโดยไม่จำเป็น)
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

      if (['home', 'vault', 'stats', 'portfolio', 'portal', 'notes', 'calendar'].includes(currentTab)) {
        if (!this._isUserBusyEditing()) {
          this.renderActiveModule();
        } else {
          this._updateSyncIndicatorOnly();
        }
      }
    } finally {
      this._setHeaderSyncVisual(false);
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
        st: NEXUS.STATE.statsItems || [],
        pf: NEXUS.STATE.portfolioItems || [],
        pt: NEXUS.STATE.portalItems || [],
        n: NEXUS.STATE.notesItems || [],
        s: NEXUS.STATE.settings || {}
      }),
      cal: safeStr(NEXUS.STATE.calendarToday || null)
    };
  },

  /* ==================== 2. Global Sticky Search Bar + Live Dropdown + Instant QR ==================== */

  _bindGlobalStickySearch() {
    const inp = document.getElementById('globalSearchInput');
    const clearBtn = document.getElementById('btnGlobalSearchClear');
    const qrBtn = document.getElementById('btnGlobalQrScan');
    const dropdown = document.getElementById('globalSearchDropdown');
    const stickyBar = document.getElementById('globalStickyBar');

    if (qrBtn) {
      qrBtn.addEventListener('click', (e) => {
        e.preventDefault();
        this.closeSearchDropdown();
        this.openInstantQrScanner();
      });
    }

    if (!inp || !dropdown) return;

    const syncClearBtn = () => {
      if (clearBtn) {
        clearBtn.classList.toggle('hidden', !String(inp.value || '').trim());
      }
    };

    inp.addEventListener('focus', () => {
      syncClearBtn();
      this._renderLiveSearchDropdown(inp.value);
    });

    inp.addEventListener('input', () => {
      const val = inp.value;
      NEXUS.STATE.globalSearchQuery = val;
      syncClearBtn();
      this._renderLiveSearchDropdown(val);
    });

    inp.addEventListener('keydown', (e) => {
      if (e.key === 'ArrowDown') {
        if (!this._searchDropdownOpen) this._renderLiveSearchDropdown(inp.value);
        if (this._searchResults.length > 0) {
          e.preventDefault();
          this._searchActiveIdx = (this._searchActiveIdx + 1) % this._searchResults.length;
          this._highlightSearchItem();
        }
        return;
      }

      if (e.key === 'ArrowUp') {
        if (this._searchDropdownOpen && this._searchResults.length > 0) {
          e.preventDefault();
          this._searchActiveIdx = (this._searchActiveIdx - 1 + this._searchResults.length) % this._searchResults.length;
          this._highlightSearchItem();
        }
        return;
      }

      if (e.key === 'Enter') {
        e.preventDefault();
        if (this._searchDropdownOpen && this._searchResults.length > 0) {
          const idx = this._searchActiveIdx >= 0 ? this._searchActiveIdx : 0;
          const chosen = this._searchResults[idx];
          if (chosen) {
            this._executeSearchResult(chosen);
            return;
          }
        }
        const q = String(inp.value || '').trim();
        if (q) this.openGlobalSearch(q);
        return;
      }

      if (e.key === 'Escape') {
        if (this._searchDropdownOpen) {
          e.preventDefault();
          this.closeSearchDropdown();
          inp.blur();
        }
      }
    });

    if (clearBtn) {
      clearBtn.addEventListener('click', () => {
        inp.value = '';
        NEXUS.STATE.globalSearchQuery = '';
        syncClearBtn();
        this._renderLiveSearchDropdown('');
        inp.focus();
      });
    }

    dropdown.addEventListener('mousedown', (e) => {
      if (e.target.closest('button')) e.preventDefault();
    });

    dropdown.addEventListener('click', (e) => {
      const row = e.target.closest('[data-gsearch-idx]');
      if (row) {
        const idx = Number(row.getAttribute('data-gsearch-idx'));
        const item = this._searchResults[idx];
        if (item) this._executeSearchResult(item);
        return;
      }

      const qrQuick = e.target.closest('[data-gsearch-qr]');
      if (qrQuick) {
        this.closeSearchDropdown();
        this.openInstantQrScanner();
        return;
      }

      const spotBtn = e.target.closest('[data-gsearch-spotlight]');
      if (spotBtn) {
        const q = String(inp.value || '').trim();
        this.closeSearchDropdown();
        this.openGlobalSearch(q);
      }
    });

    document.addEventListener('click', (e) => {
      if (!this._searchDropdownOpen) return;
      if (stickyBar && stickyBar.contains(e.target)) return;
      this.closeSearchDropdown();
    });
  },

  openInstantQrScanner() {
    if (NEXUS.MOD_QR_BRIDGE && typeof NEXUS.MOD_QR_BRIDGE.open === 'function') {
      NEXUS.MOD_QR_BRIDGE.open({ url: '', autoCamera: true });
      return;
    }
    NEXUS.UI.toast('ยังไม่พบโมดูลสแกน QR (js/12_mod_qr_bridge.js)', 'warning');
  },

  closeSearchDropdown() {
    const dropdown = document.getElementById('globalSearchDropdown');
    const wrap = document.getElementById('globalSearchFieldWrap');
    if (dropdown) dropdown.classList.add('hidden');
    if (wrap) wrap.classList.remove('is-open');
    this._searchDropdownOpen = false;
    this._searchActiveIdx = -1;
  },

  _highlightSearchItem() {
    const dropdown = document.getElementById('globalSearchDropdown');
    if (!dropdown) return;
    dropdown.querySelectorAll('[data-gsearch-idx]').forEach(el => {
      const isAct = Number(el.getAttribute('data-gsearch-idx')) === this._searchActiveIdx;
      el.classList.toggle('is-active', isAct);
      if (isAct && typeof el.scrollIntoView === 'function') {
        el.scrollIntoView({ block: 'nearest' });
      }
    });
  },

  _executeSearchResult(item) {
    this.closeSearchDropdown();
    const inp = document.getElementById('globalSearchInput');
    const clearBtn = document.getElementById('btnGlobalSearchClear');
    if (inp) {
      inp.value = '';
      inp.blur();
    }
    if (clearBtn) clearBtn.classList.add('hidden');
    NEXUS.STATE.globalSearchQuery = '';

    if (item && typeof item.run === 'function') {
      item.run();
    }
  },

  _buildLiveSearchItems(rawQuery) {
    const q = String(rawQuery || '').trim();
    const ql = q.toLowerCase();
    const isSlash = ql.startsWith('/');
    const items = [];

    const canPortal = NEXUS.RBAC && NEXUS.RBAC.canAccessApp('portal');
    const canTools = NEXUS.RBAC && NEXUS.RBAC.canAccessApp('tools');
    const canCalendar = NEXUS.RBAC && NEXUS.RBAC.canAccessApp('calendar');
    const canNotes = NEXUS.RBAC && NEXUS.RBAC.canAccessApp('notes');
    const canVault = NEXUS.RBAC && NEXUS.RBAC.canAccessApp('vault');
    const canStats = NEXUS.RBAC && NEXUS.RBAC.canAccessApp('stats');
    const canPin = NEXUS.RBAC && NEXUS.RBAC.canAccessApp('personal_pin');

    const slashCommands = [];
    if (canCalendar) {
      slashCommands.push({
        group: 'คำสั่งด่วน',
        title: '/cal — เปิดปฏิทิน Google Calendar',
        sub: 'ตารางงาน วัน / สัปดาห์ / เดือน / ปี',
        icon: 'calendar-days',
        bg: '#1d4ed8',
        badge: 'คำสั่ง',
        keywords: '/cal /calendar ปฏิทิน ตารางงาน นัดหมาย',
        run: () => this.navigate('calendar')
      });
      slashCommands.push({
        group: 'คำสั่งด่วน',
        title: '/event — เพิ่มนัดหมายใหม่วันนี้',
        sub: 'บันทึกตรงลง Google Calendar ทันที',
        icon: 'calendar-plus',
        bg: '#2563eb',
        badge: 'คำสั่ง',
        keywords: '/event /addcal เพิ่มนัด นัดหมาย ประชุม',
        run: () => {
          if (NEXUS.MOD_CALENDAR) NEXUS.MOD_CALENDAR.openEventModal(null, { date: NEXUS.MOD_CALENDAR.todayYmd() });
          else this.navigate('calendar');
        }
      });
    }
    if (canStats) {
      slashCommands.push({
        group: 'คำสั่งด่วน',
        title: '/stats — เปิดคลังสถิติและข้อมูล (Stats Hub)',
        sub: 'ค้นหาไฟล์ Excel, Dashboard, Site และ QR Code',
        icon: 'bar-chart-3',
        bg: '#15803d',
        badge: 'สถิติ',
        keywords: '/stats /data สถิติ excel dashboard site ข้อมูล',
        run: () => this.navigate('stats')
      });
    }
    if (canPin && !(NEXUS.AUTH && NEXUS.AUTH.isImpersonating())) {
      slashCommands.push({
        group: 'คำสั่งด่วน',
        title: '/finance — เปิดแท็บการเงิน & บิลในคลังลับ PIN',
        sub: 'เช็กเงินเดือนเข้าอัตโนมัติ บิลประจำเดือน และรายการผ่อน (ต้องปลดล็อก PIN)',
        icon: 'banknote',
        bg: '#0f766e',
        badge: 'คลังลับ',
        keywords: '/finance /bill /salary การเงิน เงินเดือน บิล ผ่อน',
        run: () => {
          if (NEXUS.MOD_PIN) NEXUS.MOD_PIN._activeMainTab = 'finance';
          this.navigate('personal_pin');
        }
      });
      slashCommands.push({
        group: 'คำสั่งด่วน',
        title: '/gp7 — เปิดแท็บประวัติ ก.พ.7 • อบรม • เกียรติบัตร (A4)',
        sub: 'ดูอายุราชการ วันเกษียณ ฝึกอบรม เกียรติบัตร และจัดเล่มพิมพ์ A4 (ต้องปลดล็อก PIN)',
        icon: 'award',
        bg: '#b45309',
        badge: 'คลังลับ',
        keywords: '/gp7 /career /cv ก.พ.7 กพ7 ประวัติรับราชการ ฝึกอบรม เกียรติบัตร เครื่องราช พิมพ์ a4',
        run: () => {
          if (NEXUS.MOD_PIN) NEXUS.MOD_PIN._activeMainTab = 'career';
          this.navigate('personal_pin');
        }
      });
    }
    slashCommands.push({
      group: 'คำสั่งด่วน',
      title: '/qr — สแกน Multi-QR APEX (เต็มจอ 60 FPS + จับหลายโค้ด AR)',
      sub: 'เปิดกล้องเต็มจอสแกนพร้อมกัน 3–16 QR โปสเตอร์ / ครอบจุดสแกน / แผ่นรวม A4',
      icon: 'scan-line',
      bg: '#c2410c',
      badge: 'QR APEX',
      keywords: '/qr /scan สแกน คิวอาร์โค้ด กล้อง โปสเตอร์ multi บาร์โค้ด',
      run: () => this.openInstantQrScanner()
    });
    slashCommands.push({
      group: 'คำสั่งด่วน',
      title: '/bio — ตั้งค่าสแกนลายนิ้วมือ / ใบหน้า',
      sub: 'จัดการอุปกรณ์และล็อกอินด่วน',
      icon: 'fingerprint',
      bg: '#0f766e',
      badge: 'ตั้งค่า',
      keywords: '/bio /biometric สแกนนิ้ว ใบหน้า ลายนิ้วมือ',
      run: () => {
        if (NEXUS.MOD_BIOMETRIC) NEXUS.MOD_BIOMETRIC.openManageModal();
        else NEXUS.UI.toast('ยังไม่พบโมดูล js/21_mod_biometric.js', 'warning');
      }
    });
    slashCommands.push({
      group: 'คำสั่งด่วน',
      title: '/theme — สลับโหมดสว่าง / War Room',
      sub: 'เปลี่ยนธีมสีหน้าจอทันที',
      icon: 'moon',
      bg: '#0f2544',
      badge: 'ธีม',
      keywords: '/theme /dark /light โหมดมืด โหมดสว่าง ธีม',
      run: () => this.toggleTheme()
    });
    slashCommands.push({
      group: 'คำสั่งด่วน',
      title: '/sync — ซิงก์ข้อมูลทั้งหมดใหม่',
      sub: 'ดึงข้อมูลล่าสุดจาก Google Sheets & Calendar',
      icon: 'refresh-cw',
      bg: '#0369a1',
      badge: 'ซิงก์',
      keywords: '/sync /refresh ซิงก์ รีเฟรช อัปเดต',
      run: () => this.syncAllData(false)
    });

    if (!ql) {
      if (canPortal) {
        const portals = (Array.isArray(NEXUS.STATE.portalItems) ? [...NEXUS.STATE.portalItems] : [])
          .sort((a, b) => (Boolean(b.pinned) - Boolean(a.pinned)) || String(a.title || '').localeCompare(String(b.title || ''), 'th'))
          .slice(0, 5);

        portals.forEach(pt => {
          items.push({
            group: 'ระบบงานที่เข้าใช้บ่อย (Web Portal)',
            title: (pt.pinned ? '📌 ' : '') + (pt.title || 'ระบบงาน'),
            sub: pt.category || pt.url || 'เปิดเว็บไซต์ระบบงาน',
            icon: pt.icon || 'globe',
            bg: pt.color || '#0f2544',
            badge: 'ระบบงาน',
            external: true,
            run: () => {
              if (NEXUS.MOD_PORTAL && typeof NEXUS.MOD_PORTAL.openPortalItem === 'function') {
                NEXUS.MOD_PORTAL.openPortalItem(pt);
              } else if (pt.url) {
                window.open(pt.url, '_blank', 'noopener,noreferrer');
              }
            }
          });
        });
      }

      if (NEXUS.RBAC && typeof NEXUS.RBAC.getVisibleApps === 'function') {
        NEXUS.RBAC.getVisibleApps()
          .filter(a => a.key !== 'home')
          .slice(0, 4)
          .forEach(app => {
            items.push({
              group: 'เมนูหลักและเครื่องมือ',
              title: app.label,
              sub: app.desc || 'เปิดโมดูลใน NEXUS',
              icon: app.icon || 'grid',
              bg: app.gradient || '#1e3a8a',
              badge: 'แอป',
              run: () => {
                if (app.key === 'tools' && NEXUS.MOD_TOOLS) NEXUS.MOD_TOOLS._activeTool = null;
                this.navigate(app.key);
              }
            });
          });
      }

      return items;
    }

    if (isSlash) {
      slashCommands
        .filter(c => c.keywords.toLowerCase().includes(ql) || c.title.toLowerCase().includes(ql))
        .forEach(c => items.push(c));
    }

    if (canPortal) {
      const portals = (Array.isArray(NEXUS.STATE.portalItems) ? NEXUS.STATE.portalItems : [])
        .filter(pt => [pt.title, pt.category, pt.desc, pt.url].join(' ').toLowerCase().includes(ql))
        .sort((a, b) => {
          const aStarts = String(a.title || '').toLowerCase().startsWith(ql) ? 1 : 0;
          const bStarts = String(b.title || '').toLowerCase().startsWith(ql) ? 1 : 0;
          if (aStarts !== bStarts) return bStarts - aStarts;
          return (Boolean(b.pinned) - Boolean(a.pinned));
        })
        .slice(0, 7);

      portals.forEach(pt => {
        items.push({
          group: 'ระบบงาน (Web Portal)',
          title: (pt.pinned ? '📌 ' : '') + (pt.title || 'ระบบงาน'),
          sub: pt.category ? `${pt.category}${pt.desc ? ' • ' + pt.desc : ''}` : (pt.url || ''),
          icon: pt.icon || 'globe',
          bg: pt.color || '#0f2544',
          badge: 'ระบบงาน',
          external: true,
          run: () => {
            if (NEXUS.MOD_PORTAL && typeof NEXUS.MOD_PORTAL.openPortalItem === 'function') {
              NEXUS.MOD_PORTAL.openPortalItem(pt);
            } else if (pt.url) {
              window.open(pt.url, '_blank', 'noopener,noreferrer');
            }
          }
        });
      });
    }

    if (NEXUS.RBAC && typeof NEXUS.RBAC.getVisibleApps === 'function') {
      NEXUS.RBAC.getVisibleApps()
        .filter(app => [app.label, app.shortLabel, app.key, app.desc].join(' ').toLowerCase().includes(ql))
        .slice(0, 5)
        .forEach(app => {
          items.push({
            group: 'แอปหลักและเครื่องมือด่วน',
            title: app.label,
            sub: app.desc || 'โมดูลใน NEXUS',
            icon: app.icon || 'layout-grid',
            bg: app.gradient || '#1e3a8a',
            badge: 'แอป',
            run: () => {
              if (app.key === 'tools' && NEXUS.MOD_TOOLS) NEXUS.MOD_TOOLS._activeTool = null;
              this.navigate(app.key);
            }
          });
        });
    }

    if (canTools && NEXUS.RBAC && typeof NEXUS.RBAC.getVisibleTools === 'function') {
      NEXUS.RBAC.getVisibleTools()
        .filter(t => [t.label, t.key, t.desc].join(' ').toLowerCase().includes(ql))
        .slice(0, 6)
        .forEach(t => {
          items.push({
            group: 'แอปหลักและเครื่องมือด่วน',
            title: t.label,
            sub: t.desc || 'เครื่องมือด่วน',
            icon: t.icon || 'wrench',
            bg: t.color || '#0f2544',
            badge: 'เครื่องมือ',
            run: () => {
              if (t.key === 'qr_bridge') {
                this.openInstantQrScanner();
                return;
              }
              if (NEXUS.MOD_TOOLS) NEXUS.MOD_TOOLS._activeTool = t.key;
              this.navigate('tools');
            }
          });
        });
    }

    if (!isSlash) {
      slashCommands
        .filter(c => c.keywords.toLowerCase().includes(ql))
        .slice(0, 3)
        .forEach(c => items.push(c));
    }

    if (canCalendar && NEXUS.STATE.calendarToday && Array.isArray(NEXUS.STATE.calendarToday.events)) {
      NEXUS.STATE.calendarToday.events
        .filter(ev => [ev.title, ev.location, ev.categoryLabel, ev.description].join(' ').toLowerCase().includes(ql))
        .slice(0, 4)
        .forEach(ev => {
          items.push({
            group: 'นัดหมายวันนี้',
            title: ev.title || 'นัดหมาย',
            sub: `${ev.allDay ? 'ทั้งวัน' : `${ev.startTime} – ${ev.endTime}`}${ev.location ? ' • ' + ev.location : ''}`,
            icon: 'calendar-clock',
            bg: '#2563eb',
            badge: ev.categoryLabel || 'ปฏิทิน',
            run: () => {
              if (NEXUS.MOD_CALENDAR) NEXUS.MOD_CALENDAR.openEventModal(ev);
              else this.navigate('calendar');
            }
          });
        });
    }

    if (canVault && Array.isArray(NEXUS.STATE.vaultItems)) {
      NEXUS.STATE.vaultItems
        .filter(v => [v.title, v.category, v.summary, Array.isArray(v.tags) ? v.tags.join(' ') : v.tags, v.url].join(' ').toLowerCase().includes(ql))
        .slice(0, 4)
        .forEach(v => {
          const ico = v.type === 'image' ? 'image' : (v.type === 'link' ? 'link' : 'file-text');
          items.push({
            group: 'คลังเอกสาร & สมุดโน้ต',
            title: (v.pinned ? '📌 ' : '') + (v.title || 'เอกสาร'),
            sub: `${v.category || 'คลังเอกสาร'} • ${NEXUS.UI.formatDateTH(v.updatedAt)}`,
            icon: ico,
            bg: '#1d4ed8',
            badge: v.type === 'image' ? 'รูป' : (v.type === 'link' ? 'ลิงก์' : 'ไฟล์'),
            run: () => {
              this.navigate('vault');
              setTimeout(() => { if (NEXUS.MOD_VAULT) NEXUS.MOD_VAULT.openItemPreview(v); }, 70);
            }
          });
        });
    }

    if (canStats && Array.isArray(NEXUS.STATE.statsItems)) {
      NEXUS.STATE.statsItems
        .filter(st => {
          const resTxt = (Array.isArray(st.resources) ? st.resources : []).map(r => `${r.label || ''} ${r.fileName || ''}`).join(' ');
          return [st.title, st.category, st.periodYear, st.periodLabel, st.summary, (st.tags || []).join(' '), resTxt].join(' ').toLowerCase().includes(ql);
        })
        .slice(0, 4)
        .forEach(st => {
          items.push({
            group: 'คลังสถิติและข้อมูล (Stats Hub)',
            title: (st.pinned ? '📌 ' : '') + (st.title || 'ชุดข้อมูลสถิติ'),
            sub: `${st.category || 'สถิติ'}${st.periodYear ? ' • ปี ' + st.periodYear : ''} • ${(st.resources || []).length} รายการ`,
            icon: 'bar-chart-3',
            bg: '#15803d',
            badge: 'สถิติ',
            run: () => {
              if (NEXUS.MOD_STATS) NEXUS.MOD_STATS._searchQuery = st.title || '';
              this.navigate('stats');
            }
          });
        });
    }

    if (canNotes && Array.isArray(NEXUS.STATE.notesItems)) {
      NEXUS.STATE.notesItems
        .filter(n => [n.title, n.content, n.category, Array.isArray(n.tags) ? n.tags.join(' ') : ''].join(' ').toLowerCase().includes(ql))
        .slice(0, 4)
        .forEach(n => {
          items.push({
            group: 'คลังเอกสาร & สมุดโน้ต',
            title: (n.pinned ? '📌 ' : '') + (n.title || 'บันทึกไม่มีชื่อ'),
            sub: `${n.category || 'สมุดโน้ต'} • ${NEXUS.UI.formatDateTH(n.updatedAt)}`,
            icon: 'notebook-pen',
            bg: '#0f766e',
            badge: 'โน้ต',
            run: () => {
              this.navigate('notes');
              setTimeout(() => { if (NEXUS.MOD_NOTES) NEXUS.MOD_NOTES.openNoteReader(n); }, 70);
            }
          });
        });
    }

    return items.slice(0, 18);
  },

  _renderLiveSearchDropdown(rawQuery) {
    const dropdown = document.getElementById('globalSearchDropdown');
    const wrap = document.getElementById('globalSearchFieldWrap');
    if (!dropdown) return;

    const esc = NEXUS.UI.escapeHtml;
    const q = String(rawQuery || '').trim();
    const list = this._buildLiveSearchItems(q);

    this._searchResults = list;
    this._searchActiveIdx = list.length > 0 ? 0 : -1;
    this._searchDropdownOpen = true;
    if (wrap) wrap.classList.add('is-open');

    let bodyHtml = '';
    if (list.length === 0) {
      bodyHtml = `
        <div class="nx-search-empty">
          <i data-lucide="search-x" style="width:22px;height:22px;color:var(--text-muted);"></i>
          <div>
            <div style="font-weight:600;font-size:0.88rem;color:var(--text-primary);">ไม่พบรายการที่ตรงกับ "${esc(q)}"</div>
            <div class="text-xs text-muted">ลองพิมพ์ชื่อระบบงาน, เครื่องมือ หรือพิมพ์ <code>/</code> เพื่อดูคำสั่งด่วน</div>
          </div>
        </div>
      `;
    } else {
      let lastGroup = '';
      bodyHtml = list.map((it, idx) => {
        const groupHead = it.group !== lastGroup
          ? `<div class="nx-search-group-lbl">${esc(it.group)}</div>`
          : '';
        lastGroup = it.group;

        return `
          ${groupHead}
          <button type="button" class="nx-search-row ${idx === 0 ? 'is-active' : ''}" data-gsearch-idx="${idx}" role="option">
            <span class="nx-search-row-ico" style="background:${esc(it.bg || '#0f2544')};">
              <i data-lucide="${esc(it.icon || 'globe')}"></i>
            </span>
            <span class="nx-search-row-body">
              <span class="nx-search-row-title">${esc(it.title)}</span>
              <span class="nx-search-row-sub">${esc(it.sub || '')}</span>
            </span>
            <span class="nx-search-row-badge">
              ${esc(it.badge || '')}
              ${it.external ? `<i data-lucide="arrow-up-right" style="width:12px;height:12px;"></i>` : ''}
            </span>
          </button>
        `;
      }).join('');
    }

    dropdown.innerHTML = `
      <div class="nx-search-results-scroll">
        ${bodyHtml}
      </div>
      <div class="nx-search-drop-footer">
        <button type="button" class="nx-search-foot-btn" data-gsearch-qr="1">
          <i data-lucide="scan-line" style="width:14px;height:14px;"></i> สแกน QR Code ด้วยกล้อง
        </button>
        <button type="button" class="nx-search-foot-btn" data-gsearch-spotlight="1">
          <i data-lucide="sparkles" style="width:14px;height:14px;"></i> เปิด Spotlight เต็มจอ
        </button>
      </div>
    `;

    dropdown.classList.remove('hidden');
    if (window.lucide) window.lucide.createIcons({ nodes: [dropdown] });
  },

  _bindStickyScrollState() {
    const updateScroll = () => {
      const bar = document.getElementById('globalStickyBar');
      if (!bar) return;
      const y = window.scrollY || document.documentElement.scrollTop || 0;
      bar.classList.toggle('is-scrolled', y > 24);
    };
    window.addEventListener('scroll', updateScroll, { passive: true });
    updateScroll();
  },

  updateGlobalNotifBadge() {
    const badge = document.getElementById('homeNotifBadge');
    if (!badge) return;

    let checklist = [];
    const rawCl = NEXUS.STATE && NEXUS.STATE.settings ? NEXUS.STATE.settings.checklist : null;
    if (Array.isArray(rawCl)) {
      checklist = rawCl;
    } else if (typeof rawCl === 'string' && rawCl.trim()) {
      try {
        const parsed = JSON.parse(rawCl);
        if (Array.isArray(parsed)) checklist = parsed;
      } catch (e) {}
    } else {
      try {
        const u = NEXUS.AUTH && NEXUS.AUTH.getActiveUser ? NEXUS.AUTH.getActiveUser() : null;
        const cached = localStorage.getItem('nexus_checklist_' + (u && u.userId ? u.userId : 'default'));
        if (cached) {
          const parsed = JSON.parse(cached);
          if (Array.isArray(parsed)) checklist = parsed;
        }
      } catch (e) {}
    }

    const pendingTasks = checklist.filter(x => x && !x.done).length;
    const d = new Date();
    const todayYmd = `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
    const calToday = NEXUS.STATE && NEXUS.STATE.calendarToday;
    const todayEventsCount = (calToday && calToday.date === todayYmd && Array.isArray(calToday.events))
      ? calToday.events.length
      : 0;

    const total = pendingTasks + todayEventsCount;
    badge.textContent = total > 99 ? '99+' : String(total);
    badge.classList.toggle('hidden', total <= 0);
  },

  /* ==================== 3. ผูกโมดูลปฏิทินเข้า RBAC อัตโนมัติ (ไม่แตะ 02_auth_rbac.js) ==================== */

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

  /* ==================== 4. Local Cache (Stale-While-Revalidate) ==================== */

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
      if (NEXUS.RBAC.canAccessApp('stats') && Array.isArray(cached.statsItems)) {
        NEXUS.STATE.statsItems = cached.statsItems;
        if (NEXUS.MOD_STATS) {
          NEXUS.MOD_STATS._items = cached.statsItems;
          NEXUS.MOD_STATS._loaded = true;
          NEXUS.MOD_STATS._loadedForUserId = uid;
        }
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
      statsItems: Array.isArray(NEXUS.STATE.statsItems) ? NEXUS.STATE.statsItems : [],
      portfolioItems: Array.isArray(NEXUS.STATE.portfolioItems) ? NEXUS.STATE.portfolioItems : [],
      portalItems: Array.isArray(NEXUS.STATE.portalItems) ? NEXUS.STATE.portalItems : [],
      notesItems: Array.isArray(NEXUS.STATE.notesItems) ? NEXUS.STATE.notesItems : [],
      calendarToday: NEXUS.STATE.calendarToday || null,
      settings: (() => {
        const src = NEXUS.STATE.settings && typeof NEXUS.STATE.settings === 'object' ? NEXUS.STATE.settings : {};
        const safeSettings = {};
        Object.keys(src).forEach(k => {
          // ไม่เก็บข้อมูลลับหลัง PIN (การเงินและประวัติ ก.พ.7) ลง localStorage SWR cache
          if (k === 'pin_finance_v1' || k === 'pin_career_v1' || /^pin_finance_v1_y\d{4}$/.test(k)) return;
          safeSettings[k] = src[k];
        });
        return safeSettings;
      })()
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

    if (this._searchDropdownOpen) return true;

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

  /* ==================== 5. แถบเมนูล่างมือถือ 5 ช่อง + ปุ่ม (+) ลอยตรงกลาง (Quick Action Sheet) ==================== */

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
      appMap.get('stats') ||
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
          <span class="bnav-ico-pill">
            <i data-lucide="${esc(app.icon || 'grid')}"></i>
          </span>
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
        <span class="bnav-ico-pill">
          <i data-lucide="menu"></i>
        </span>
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
    if (NEXUS.RBAC.canAccessApp('stats') && !isImp) {
      items.push({
        key: 'new_stats',
        label: 'เพิ่มชุดสถิติ',
        sub: 'Excel / Dash / QR',
        icon: 'bar-chart-3',
        bg: 'linear-gradient(135deg,#15803d,#0f2544)'
      });
    }
    if (NEXUS.RBAC.canAccessTool('qr_bridge')) {
      items.push({
        key: 'open_qr',
        label: 'สแกน QR',
        sub: 'เปิดกล้องทันที',
        icon: 'scan-line',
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
    if (key === 'new_stats') {
      this.navigate('stats');
      setTimeout(() => {
        if (NEXUS.MOD_STATS && typeof NEXUS.MOD_STATS.openFormModal === 'function') {
          NEXUS.MOD_STATS.openFormModal(null);
        }
      }, 90);
      return;
    }
    if (key === 'open_qr') {
      this.openInstantQrScanner();
      return;
    }
    if (key === 'open_pin') {
      this.navigate('personal_pin');
    }
  },

  /* ==================== 6. Spotlight Hook สำหรับปฏิทิน ==================== */

  _hookSpotlightForCalendar() {
    if (this._spotlightCalHooked || !NEXUS.MOD_SPOTLIGHT || typeof NEXUS.MOD_SPOTLIGHT._buildCommandCatalog !== 'function') return;
    this._spotlightCalHooked = true;

    const origBuild = NEXUS.MOD_SPOTLIGHT._buildCommandCatalog.bind(NEXUS.MOD_SPOTLIGHT);
    NEXUS.MOD_SPOTLIGHT._buildCommandCatalog = () => {
      const cmds = origBuild();
      if (NEXUS.RBAC && NEXUS.RBAC.canAccessApp('personal_pin') && !(NEXUS.AUTH && NEXUS.AUTH.isImpersonating())) {
        cmds.unshift(
          {
            group: 'คลังลับส่วนตัว (PIN Wallet)',
            cmd: '/gp7',
            title: 'เปิดแท็บประวัติ ก.พ.7 • อบรม • เกียรติบัตร (จัดเล่ม A4)',
            subtitle: 'คำนวณอายุราชการ วันเกษียณ เก็บเกียรติบัตร และพิมพ์ CV / แฟ้มผลงาน A4',
            keywords: '/gp7 /career /cv ก.พ.7 กพ7 ประวัติรับราชการ ฝึกอบรม เกียรติบัตร เครื่องราช a4',
            icon: 'award',
            color: '#b45309',
            badge: '/gp7',
            run: () => {
              if (NEXUS.MOD_PIN) NEXUS.MOD_PIN._activeMainTab = 'career';
              this.navigate('personal_pin');
            }
          },
          {
            group: 'คลังลับส่วนตัว (PIN Wallet)',
            cmd: '/finance',
            title: 'เปิดแท็บการเงินตำรวจ & บิลผ่อนชำระ',
            subtitle: 'เช็กเงินเดือนเข้าอัตโนมัติ บิลประจำเดือน รายการผ่อน และตั้งค่าบอทเตือน',
            keywords: '/finance /bill /salary การเงิน เงินเดือน บิล ผ่อน',
            icon: 'banknote',
            color: '#0f766e',
            badge: '/finance',
            run: () => {
              if (NEXUS.MOD_PIN) NEXUS.MOD_PIN._activeMainTab = 'finance';
              this.navigate('personal_pin');
            }
          }
        );
      }
      if (NEXUS.RBAC && NEXUS.RBAC.canAccessApp('stats')) {
        cmds.unshift({
          group: 'คลังสถิติและข้อมูล (Stats Hub)',
          cmd: '/stats',
          title: 'เปิดคลังสถิติและข้อมูล (Stats Hub)',
          subtitle: 'รวมไฟล์ Excel, Google Sheets, Dashboard, Site และ QR Code',
          keywords: '/stats /data สถิติ excel dashboard site ข้อมูล qr',
          icon: 'bar-chart-3',
          color: '#15803d',
          badge: '/stats',
          run: () => this.navigate('stats')
        });
      }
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

  /* ==================== 7. Data Preloader & Sync ==================== */

  _withTimeout(promise, ms = 15000) {
    return Promise.race([
      promise,
      new Promise((_, reject) => setTimeout(() => reject(new Error('หมดเวลาเชื่อมต่อ API (Timeout)')), ms))
    ]);
  },

  async preloadData(silent = false) {
    if (this._isSyncing) return;
    this._isSyncing = true;
    this._setHeaderSyncVisual(true);

    const syncBtns = [
      document.getElementById('btnGlobalRefresh'),
      document.getElementById('btnHeroSync'),
      document.getElementById('btnSyncAll')
    ].filter(Boolean);
    syncBtns.forEach(b => {
      b.disabled = true;
      b.classList.add('is-spinning');
    });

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

      if (NEXUS.RBAC.canAccessApp('stats')) {
        tasks.push(
          this._withTimeout(NEXUS.API.call('stats_list'))
            .then(res => {
              const items = Array.isArray(res.items) ? res.items : [];
              NEXUS.STATE.statsItems = items;
              anySuccess = true;
              if (NEXUS.MOD_STATS) {
                NEXUS.MOD_STATS._items = items;
                if (typeof NEXUS.MOD_STATS._sortItems === 'function') NEXUS.MOD_STATS._sortItems();
                NEXUS.MOD_STATS._loaded = true;
                NEXUS.MOD_STATS._errorMsg = '';
                const activeU = NEXUS.AUTH && NEXUS.AUTH.getActiveUser ? NEXUS.AUTH.getActiveUser() : null;
                NEXUS.MOD_STATS._loadedForUserId = activeU ? activeU.userId : '';
              }
            })
            .catch(err => { console.warn('stats_list:', err.message); })
        );
      } else {
        NEXUS.STATE.statsItems = [];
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
        this.updateGlobalNotifBadge();
      }

      if (!silent) NEXUS.UI.toast('ซิงก์ข้อมูลล่าสุดเรียบร้อยแล้ว', 'success');
    } finally {
      this._isSyncing = false;
      this._setHeaderSyncVisual(false);
      syncBtns.forEach(b => {
        b.disabled = false;
        b.classList.remove('is-spinning');
      });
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

  /* ==================== 8. SPA Router & Auto Container Resolver ==================== */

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

    const isHome = target === 'home';
    const isCal = target === 'calendar';
    const isNativeHero = isHome || isCal;

    [document.documentElement, document.body].forEach(node => {
      if (!node) return;
      node.classList.toggle('nexus-page-home', isHome);
      node.classList.toggle('nexus-page-calendar', isCal);
      node.classList.toggle('nexus-native-hero-active', isNativeHero);
    });

    this._closeMobileSidebar();
    this.closeQuickActionSheet();
    this.closeSearchDropdown();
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
    this.updateGlobalNotifBadge();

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

    // โหลดโมดูลแบบ On-Demand (Lazy Load) หากแท็บนี้ยังไม่เคยถูกโหลดเข้าหน่วยความจำ
    if (NEXUS.LAZY && NEXUS.LAZY.hasBundle(tab) && !NEXUS.LAZY.isLoaded(tab)) {
      container.innerHTML = `
        <div class="empty-state" style="padding:48px 16px;">
          <div class="spinner" style="margin:0 auto 14px;"></div>
          <p class="text-sm text-muted">กำลังโหลดโมดูล...</p>
        </div>
      `;
      NEXUS.LAZY.loadBundle(tab).then(() => {
        if ((NEXUS.STATE.activeTab || 'home') === tab) {
          this.renderActiveModule();
        }
      }).catch(err => {
        if ((NEXUS.STATE.activeTab || 'home') !== tab) return;
        container.innerHTML = `
          <div class="empty-state">
            <i data-lucide="wifi-off" style="color:var(--danger);"></i>
            <h3 style="margin-bottom:6px;">ไม่สามารถโหลดโมดูลได้ในขณะนี้</h3>
            <p class="text-sm text-muted" style="margin-bottom:14px;">${NEXUS.UI.escapeHtml((err && err.message) || 'กรุณาตรวจสอบการเชื่อมต่ออินเทอร์เน็ตแล้วลองใหม่')}</p>
            <button type="button" class="btn btn-primary btn-sm" onclick="NEXUS.APP.renderActiveModule()">ลองใหม่อีกครั้ง</button>
          </div>
        `;
        if (window.lucide) window.lucide.createIcons();
      });
      return;
    }

    const moduleMap = {
      home: { obj: NEXUS.MOD_HOME, file: 'js/03_mod_home.js' },
      calendar: { obj: NEXUS.MOD_CALENDAR, file: 'js/22_mod_calendar.js' },
      vault: { obj: NEXUS.MOD_VAULT, file: 'js/04_mod_vault.js' },
      stats: { obj: NEXUS.MOD_STATS, file: 'js/23_mod_stats.js' },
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
    const valid = ['home', 'calendar', 'vault', 'stats', 'multidrive', 'portal', 'notes', 'portfolio', 'tools', 'personal_pin', 'admin_console'];
    return valid.includes(raw) ? raw : 'home';
  },

  _updateHeaderTitle(tab) {
    const key = String(tab || 'home').trim();
    const meta = NEXUS.RBAC && typeof NEXUS.RBAC.getAppMeta === 'function'
      ? NEXUS.RBAC.getAppMeta(key)
      : null;

    const titleEl = document.getElementById('headerPageTitle') || document.getElementById('pageTitle');
    if (titleEl && meta) titleEl.textContent = meta.label;

    const heroSubEl = document.getElementById('heroPageSubtitle');
    if (heroSubEl) {
      heroSubEl.textContent =
        (this.HERO_SUBTITLES && this.HERO_SUBTITLES[key]) ||
        (meta && meta.label) ||
        'Executive Command Center';
    }
  },

  /* ==================== 9. Theme Switcher ==================== */

  _getThemeStorageKey() {
    return (NEXUS.CONFIG && NEXUS.CONFIG.STORAGE_KEY_THEME) || 'nexus_theme_mode';
  },

  _initTheme() {
    const key = this._getThemeStorageKey();
    let saved = localStorage.getItem(key);
    if (!saved) {
      const legacy = localStorage.getItem('nexus_theme');
      if (legacy) {
        saved = legacy;
        try {
          localStorage.setItem(key, legacy);
          localStorage.removeItem('nexus_theme');
        } catch (e) {}
      }
    }
    this._applyTheme(saved || 'light');
  },

  toggleTheme() {
    const current = document.documentElement.getAttribute('data-theme') === 'dark' ? 'dark' : 'light';
    const next = current === 'dark' ? 'light' : 'dark';
    this._applyTheme(next);
    try {
      localStorage.setItem(this._getThemeStorageKey(), next);
      localStorage.removeItem('nexus_theme');
    } catch (e) {}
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

  /* ==================== 10. Global Controls & Modal Dismiss ==================== */

  _bindGlobalControls() {
    document.querySelectorAll('#btnThemeToggle, #btnSidebarTheme, #btnThemeToggleSidebar').forEach(btn => {
      btn.addEventListener('click', () => this.toggleTheme());
    });

    document.querySelectorAll('#btnGlobalRefresh, #btnHeroSync, #btnSyncAll').forEach(btn => {
      btn.addEventListener('click', () => this.syncAllData(false));
    });

    const btnHeroBrandHome = document.getElementById('btnHeroBrandHome');
    if (btnHeroBrandHome) {
      btnHeroBrandHome.setAttribute('role', 'button');
      btnHeroBrandHome.setAttribute('tabindex', '0');

      const goHomeOrTop = () => {
        try {
          if (!NEXUS.AUTH || !NEXUS.AUTH.getActiveUser()) return;
          if (NEXUS.STATE.activeTab === 'home') {
            this._closeMobileSidebar();
            this.closeSearchDropdown();
            const mainWrap = this._getMainContainer();
            if (mainWrap && typeof mainWrap.scrollTo === 'function') {
              mainWrap.scrollTo({ top: 0, behavior: 'smooth' });
            }
            window.scrollTo({ top: 0, behavior: 'smooth' });
          } else {
            this.navigate('home');
          }
        } catch (err) {
          console.warn('btnHeroBrandHome:', err);
        }
      };

      btnHeroBrandHome.addEventListener('click', goHomeOrTop);
      btnHeroBrandHome.addEventListener('keydown', e => {
        if (e.key === 'Enter' || e.key === ' ') {
          e.preventDefault();
          goHomeOrTop();
        }
      });
    }

    const btnHeroNotif = document.getElementById('btnHeroNotif');
    if (btnHeroNotif) {
      btnHeroNotif.addEventListener('click', () => {
        if (NEXUS.MOD_HOME && typeof NEXUS.MOD_HOME.openNotificationsModal === 'function') {
          NEXUS.MOD_HOME.openNotificationsModal();
        }
      });
    }

    const btnHeroSettings = document.getElementById('btnHeroSettings');
    if (btnHeroSettings) {
      btnHeroSettings.addEventListener('click', () => {
        if (NEXUS.MOD_HOME && typeof NEXUS.MOD_HOME.openQuickSettingsModal === 'function') {
          NEXUS.MOD_HOME.openQuickSettingsModal();
        }
      });
    }

    const btnOpenQrBridge = document.getElementById('btnOpenQrBridge');
    if (btnOpenQrBridge) {
      btnOpenQrBridge.addEventListener('click', () => this.openInstantQrScanner());
    }

    const btnMenu = document.getElementById('btnMobileMenu') || document.getElementById('btnToggleSidebar');
    const sidebarBackdrop = document.getElementById('sidebarBackdrop');
    if (btnMenu) btnMenu.addEventListener('click', () => this._toggleMobileSidebar());
    if (sidebarBackdrop) sidebarBackdrop.addEventListener('click', () => this._closeMobileSidebar());

    window.addEventListener('pagehide', () => {
      if (NEXUS.AUTH && NEXUS.AUTH.getActiveUser()) this.saveLocalCache();
    });

    window.addEventListener('hashchange', () => {
      if (this._ignoreNextHash) {
        this._ignoreNextHash = false;
        return;
      }
      const newDeepLink = this._captureDeepLinkFromUrl();
      if (!NEXUS.AUTH || !NEXUS.AUTH.getActiveUser()) return;
      const hashTab = this._getTabFromHash();
      if (newDeepLink) {
        this.navigate(hashTab, { forceRender: true });
      } else if (hashTab !== NEXUS.STATE.activeTab) {
        this.navigate(hashTab, { skipHashUpdate: true });
      }
    });

    document.addEventListener('keydown', e => {
      if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'k') {
        if (!NEXUS.AUTH || !NEXUS.AUTH.getActiveUser()) return;
        e.preventDefault();
        const inp = document.getElementById('globalSearchInput');
        if (inp) {
          inp.focus();
          inp.select();
          this._renderLiveSearchDropdown(inp.value);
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
    if (this._searchDropdownOpen) {
      this.closeSearchDropdown();
      return;
    }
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

  /* ==================== 11. Boot Diagnostic Banner ==================== */

  _checkBootDiagnostics() {
    const banner = document.getElementById('bootDiagnosticBanner') || document.getElementById('bootDiagnostic');
    if (!banner) return;

    const failedFiles = Array.isArray(window.__NEXUS_SCRIPT_ERRORS__) ? [...window.__NEXUS_SCRIPT_ERRORS__] : [];
    const hasLazy = bundle => Boolean(NEXUS.LAZY && typeof NEXUS.LAZY.hasBundle === 'function' && NEXUS.LAZY.hasBundle(bundle));

    // ตรวจเฉพาะโมดูลแกนหลักที่ต้องโหลดตั้งแต่เปิดหน้าแรก (ข้ามโมดูลที่ตั้งค่า Lazy Load ไว้ใน 01e_core_lazy_loader.js)
    const checks = [
      { key: 'MOD_HOME', file: 'js/03_mod_home.js' },
      { key: 'MOD_VAULT', file: 'js/04_mod_vault.js' },
      { key: 'MOD_PORTFOLIO', file: 'js/05_mod_portfolio.js', lazyBundle: 'portfolio' },
      { key: 'MOD_TOOLS', file: 'js/06_mod_tools.js' },
      { key: 'MOD_PIN', file: 'js/07_mod_pin.js' },
      { key: 'MOD_ADMIN', file: 'js/08_mod_admin.js', lazyBundle: 'admin_console' },
      { key: 'MOD_MULTIDRIVE', file: 'js/10_mod_multidrive.js', lazyBundle: 'multidrive' },
      { key: 'MOD_PORTAL', file: 'js/11_mod_portal.js' },
      { key: 'MOD_QR_BRIDGE', file: 'js/12_mod_qr_bridge.js', lazyBundle: 'qr_bridge' },
      { key: 'MOD_NOTES', file: 'js/13_mod_notes.js' },
      { key: 'MOD_SPOTLIGHT', file: 'js/19_mod_spotlight.js' },
      { key: 'MOD_BIOMETRIC', file: 'js/21_mod_biometric.js' },
      { key: 'MOD_CALENDAR', file: 'js/22_mod_calendar.js' },
      { key: 'MOD_STATS', file: 'js/23_mod_stats.js' }
    ];

    checks.forEach(c => {
      if (c.lazyBundle && hasLazy(c.lazyBundle)) return;
      if (!NEXUS[c.key] && !failedFiles.includes(c.file)) {
        failedFiles.push(c.file);
      }
    });

    if ((!NEXUS.MOD_HOME || typeof NEXUS.MOD_HOME._renderPortalHomeCard !== 'function') && !failedFiles.includes('js/03b_mod_home_widgets.js')) {
      failedFiles.push('js/03b_mod_home_widgets.js');
    }
    if ((!NEXUS.MOD_HOME || typeof NEXUS.MOD_HOME.openDateHubModal !== 'function') && !failedFiles.includes('js/03c_mod_home_datehub.js')) {
      failedFiles.push('js/03c_mod_home_datehub.js');
    }
    if (!hasLazy('personal_pin')) {
      if ((!NEXUS.MOD_PIN || typeof NEXUS.MOD_PIN.openDocPreview !== 'function' || typeof NEXUS.MOD_PIN.openFormModal !== 'function') && !failedFiles.includes('js/07b_mod_pin_forms.js')) {
        failedFiles.push('js/07b_mod_pin_forms.js');
      }
      if ((!NEXUS.MOD_PIN || typeof NEXUS.MOD_PIN._renderFinanceTabHtml !== 'function') && !failedFiles.includes('js/07c_mod_pin_finance.js')) {
        failedFiles.push('js/07c_mod_pin_finance.js');
      }
      if ((!NEXUS.MOD_PIN || typeof NEXUS.MOD_PIN._renderCareerTabHtml !== 'function') && !failedFiles.includes('js/07d_mod_pin_career.js')) {
        failedFiles.push('js/07d_mod_pin_career.js');
      }
      if ((!NEXUS.MOD_PIN || typeof NEXUS.MOD_PIN.openCareerA4BuilderModal !== 'function') && !failedFiles.includes('js/07e_mod_pin_career_a4.js')) {
        failedFiles.push('js/07e_mod_pin_career_a4.js');
      }
    }
    if (!hasLazy('qr_bridge')) {
      if ((!NEXUS.QR_ENGINE || typeof NEXUS.QR_ENGINE.scanCanvas !== 'function') && !failedFiles.includes('js/12b_qr_engine_pro.js')) {
        failedFiles.push('js/12b_qr_engine_pro.js');
      }
    }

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
