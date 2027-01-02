/**
 * js/02_auth_rbac.js (v8.1 — Formula A Optimistic Boot User Cache + Background Session Verify)
 * ระบบยืนยันตัวตน (Auth), ตรวจสิทธิ์แบบเลือกเปิด-ปิดรายแอปและรายหน้า (Page Access Control),
 * แก้ไขโปรไฟล์ และโหมดจำลองมุมมองผู้ใช้ (Impersonation)
 */
window.NEXUS = window.NEXUS || {};

/* ==================== 1. RBAC: ทะเบียนแอปหลัก & ทะเบียนหน้าเครื่องมือย่อย ==================== */
NEXUS.RBAC = {
  // ทะเบียนหน้าหลักทั้งหมด (เปิด-ปิดได้รายหน้าในศูนย์แอดมิน ยกเว้น home ที่แสดงตลอด)
  APP_CATALOG: [
    {
      key: 'home',
      label: 'หน้าแรก',
      shortLabel: 'หน้าแรก',
      icon: 'layout-grid',
      gradient: 'linear-gradient(135deg, #0f2544 0%, #1f4878 100%)',
      desc: 'ศูนย์รวมแอปและภาพรวมข้อมูล',
      alwaysVisible: true
    },
    {
      key: 'vault',
      label: 'คลังเอกสาร',
      shortLabel: 'คลังเอกสาร',
      icon: 'folder-kanban',
      gradient: 'linear-gradient(135deg, #1d4ed8 0%, #0f2544 100%)',
      desc: 'เก็บไฟล์-ลิงก์ พร้อมจัดการหมวดหมู่และพรีวิวในแอป'
    },
    {
      key: 'stats',
      label: 'สถิติและข้อมูล',
      shortLabel: 'สถิติ',
      icon: 'bar-chart-3',
      gradient: 'linear-gradient(135deg, #15803d 0%, #0f2544 100%)',
      desc: 'คลังเก็บไฟล์ Excel, ลิงก์ Dashboard และ Site แยกตามปีและหมวดหมู่ พร้อม QR Code'
    },
    {
      key: 'multidrive',
      label: 'Multi-Drive',
      shortLabel: 'Drive',
      icon: 'hard-drive',
      gradient: 'linear-gradient(135deg, #0369a1 0%, #0f2544 100%)',
      desc: 'เปิดดูและค้นหา Google Drive หลายอีเมลในหน้าเดียว'
    },
    {
      key: 'portal',
      label: 'ศูนย์รวมระบบ',
      shortLabel: 'ระบบงาน',
      icon: 'globe',
      gradient: 'linear-gradient(135deg, #4338ca 0%, #0f2544 100%)',
      desc: 'รวมเว็บไซต์และระบบที่พัฒนาเอง พร้อมเปิดซ้อนในแอปและสร้าง QR'
    },
    {
      key: 'notes',
      label: 'สมุดโน้ต',
      shortLabel: 'โน้ต',
      icon: 'notebook-pen',
      gradient: 'linear-gradient(135deg, #0f766e 0%, #0d9488 100%)',
      desc: 'จดบันทึกรายละเอียดงาน ปักหมุด และซิงก์ข้ามทุกเครื่อง'
    },
    {
      key: 'portfolio',
      label: 'แฟ้มประวัติ',
      shortLabel: 'แฟ้มประวัติ',
      icon: 'award',
      gradient: 'linear-gradient(135deg, #b45309 0%, #d4af37 100%)',
      desc: 'บันทึกผลงาน รูปภาพ และพิมพ์ A4'
    },
    {
      key: 'tools',
      label: 'เครื่องมือด่วน',
      shortLabel: 'เครื่องมือ',
      icon: 'wrench',
      gradient: 'linear-gradient(135deg, #0f766e 0%, #115e59 100%)',
      desc: 'ศูนย์รวมเครื่องมือแยกเฉพาะด้าน (PDF, รูปภาพ, Drive, LINE, ZIP)'
    },
    {
      key: 'personal_pin',
      label: 'คลังลับ PIN',
      shortLabel: 'คลังลับ',
      icon: 'lock-keyhole',
      gradient: 'linear-gradient(135deg, #7f1d1d 0%, #450a0a 100%)',
      desc: 'เอกสารสำคัญส่วนตัวล็อกด้วย PIN'
    },
    {
      key: 'admin_console',
      label: 'ศูนย์แอดมิน',
      shortLabel: 'แอดมิน',
      icon: 'shield-check',
      gradient: 'linear-gradient(135deg, #334155 0%, #0f172a 100%)',
      desc: 'จัดการบัญชีผู้ใช้ เปิด-ปิดการเข้าถึงแต่ละหน้า และดู Audit Log'
    }
  ],

  // ทะเบียนหน้าเครื่องมือย่อยภายในโมดูล "เครื่องมือด่วน" (เลือกเปิด-ปิดได้รายเครื่องมือ)
  TOOL_CATALOG: [
    {
      key: 'qr_bridge',
      label: 'QR ↔ Web Bridge',
      icon: 'scan-line',
      color: '#1d4ed8',
      desc: 'สแกน QR จากกล้อง/รูป แสดงลิงก์และพรีวิวหน้าเว็บ 2 ทาง'
    },
    {
      key: 'checklist',
      label: 'Quick Checklist',
      icon: 'check-square',
      color: '#0f766e',
      desc: 'รายการงานประจำวัน ซิงก์ Google Sheets อัตโนมัติ'
    },
    {
      key: 'pdf_studio',
      label: 'Quick PDF Studio',
      icon: 'file-stack',
      color: '#b91c1c',
      desc: 'รวม แยก และหมุนหน้า PDF ด่วนบนเบราว์เซอร์'
    },
    {
      key: 'batch_image',
      label: 'ย่อรูป + ประทับวันที่',
      icon: 'images',
      color: '#b45309',
      desc: 'ย่อขนาดรูปเป็นชุดและประทับวันที่/สถานที่พร้อมโหลด ZIP'
    },
    {
      key: 'drive_links',
      label: 'แปลงลิงก์ Google Drive',
      icon: 'link-2',
      color: '#0369a1',
      desc: 'สร้างลิงก์ดาวน์โหลดตรง, /copy, /preview และส่งออก PDF'
    },
    {
      key: 'line_builder',
      label: 'สร้างข้อความกลุ่ม LINE',
      icon: 'message-square-text',
      color: '#15803d',
      desc: 'เทมเพลตแจ้งนัดประชุม สรุปงาน และแจ้งเดดไลน์ส่งกลุ่ม'
    },
    {
      key: 'batch_renamer',
      label: 'เปลี่ยนชื่อไฟล์ + แพ็ก ZIP',
      icon: 'folder-archive',
      color: '#4338ca',
      desc: 'ตั้งชื่อไฟล์มาตรฐานเรียงลำดับยกชุดแล้วรวมเป็นไฟล์ ZIP'
    },
    {
      key: 'mini_utils',
      label: 'วันที่ • คลิปบอร์ด • แก้แป้นพิมพ์',
      icon: 'calendar-clock',
      color: '#334155',
      desc: 'คำนวณวันทำการ พ.ศ., พักข้อความข้ามเครื่อง และแก้พิมพ์ลืมเปลี่ยนภาษา'
    }
  ],

  ROLE_LABELS: {
    admin: 'ผู้ดูแลระบบ (Admin)',
    staff: 'เจ้าหน้าที่ปฏิบัติการ',
    executive: 'ผู้บังคับบัญชา',
    temp_assistant: 'ผู้ช่วยชั่วคราว',
    custom: 'กำหนดหน้าเอง (Custom)'
  },

  getRoleLabel(preset) {
    return this.ROLE_LABELS[preset] || preset || 'ผู้ใช้งาน';
  },

  getScopeLabel() {
    return 'ทั่วไป';
  },

  getAppMeta(appKey) {
    return this.APP_CATALOG.find(a => a.key === appKey) || this.APP_CATALOG[0];
  },

  getToolMeta(toolKey) {
    return this.TOOL_CATALOG.find(t => t.key === toolKey) || null;
  },

  /**
   * ตรวจสิทธิ์เข้าถึงแต่ละแอป / หน้าหลัก (เปิด = ใช้ได้เต็มที่, ปิด = ซ่อนและห้ามเข้า)
   */
  canAccessApp(appKey) {
    if (appKey === 'home') return true;
    const meta = this.APP_CATALOG.find(a => a.key === appKey);
    if (meta && meta.alwaysVisible) return true;

    const user = NEXUS.AUTH.getActiveUser();
    if (!user) return false;

    const perms = user.permissions || {};
    const perm = perms[appKey];

    // รองรับข้อมูลบัญชีเดิมที่ยังไม่มีคีย์ของหน้าใหม่ (stats / multidrive / portal / notes)
    if (perm === undefined) {
      return user.rolePreset === 'admin';
    }
    return Boolean(perm && perm.enabled);
  },

  /**
   * ตรวจสิทธิ์เข้าถึงเครื่องมือย่อยแต่ละหน้าภายในโมดูล "เครื่องมือด่วน"
   */
  canAccessTool(toolKey) {
    if (!this.canAccessApp('tools')) return false;
    const user = NEXUS.AUTH.getActiveUser();
    if (!user) return false;

    const toolsPerm = user.permissions && user.permissions.tools ? user.permissions.tools : null;
    if (!toolsPerm) return user.rolePreset === 'admin';

    // หากมีการระบุรายชื่อหน้าเครื่องมือไว้ใน pages ให้ยึดตามนั้น
    if (Array.isArray(toolsPerm.pages)) {
      return toolsPerm.pages.includes(toolKey);
    }

    // กรณีบัญชีเดิมที่ยังไม่ได้บันทึก pages ใหม่ -> เปิดทุกเครื่องมือให้ชั่วคราวเมื่อ tools.enabled = true
    return Boolean(toolsPerm.enabled);
  },

  /**
   * คืนค่ารายชื่อเครื่องมือย่อยทั้งหมดที่ผู้ใช้ปัจจุบันเปิดสิทธิ์ไว้
   */
  getVisibleTools() {
    if (!this.canAccessApp('tools')) return [];
    return this.TOOL_CATALOG.filter(t => this.canAccessTool(t.key));
  },

  /**
   * คงเมธอด can(appKey, action) ไว้เพื่อความเข้ากันได้กับโมดูลเดิมทั้งหมด:
   * - หากเป็นหน้า tools และระบุ key เครื่องมือย่อย -> เช็กสิทธิ์หน้าเครื่องมือนั้น
   * - หากเป็นหน้าอื่น -> เปิดสิทธิ์หน้าไหน = ใช้งานฟังก์ชันในหน้านั้นได้ครบ
   */
  can(appKey, action) {
    if (!this.canAccessApp(appKey)) return false;
    if (appKey === 'tools' && action) {
      const isKnownTool = this.TOOL_CATALOG.some(t => t.key === action);
      if (isKnownTool) return this.canAccessTool(action);
    }
    return true;
  },

  /**
   * ยกเลิกระบบขอบเขตข้อมูล (Data Scopes) — หากเข้าหน้าคลังเอกสารได้จะมองเห็นเอกสารทั้งหมด
   */
  getAllowedScopes() {
    return this.canAccessApp('vault') ? ['all'] : [];
  },

  canAccessScope() {
    return this.canAccessApp('vault');
  },

  /**
   * คืนค่ารายชื่อแอปหลักทั้งหมดที่ผู้ใช้ปัจจุบันมีสิทธิ์มองเห็น
   */
  getVisibleApps() {
    return this.APP_CATALOG.filter(app => app.alwaysVisible || this.canAccessApp(app.key));
  },

  /**
   * วาดแถบเมนู Desktop Sidebar และ Mobile Bottom Nav ตามหน้าที่ผู้ใช้ได้รับสิทธิ์
   */
  renderNavigation() {
    const visibleApps = this.getVisibleApps();
    const activeTab = NEXUS.STATE.activeTab || 'home';

    const sidebarNav = document.getElementById('sidebarNav');
    if (sidebarNav) {
      sidebarNav.innerHTML = visibleApps.map(app => {
        const isActive = app.key === activeTab ? ' active' : '';
        return `
          <button type="button" class="nav-item${isActive}" data-nav-tab="${app.key}" title="${app.label}">
            <i data-lucide="${app.icon}"></i>
            <span>${app.label}</span>
          </button>
        `;
      }).join('');

      sidebarNav.querySelectorAll('[data-nav-tab]').forEach(btn => {
        btn.addEventListener('click', () => {
          const tab = btn.getAttribute('data-nav-tab');
          if (NEXUS.APP && typeof NEXUS.APP.navigate === 'function') {
            NEXUS.APP.navigate(tab);
          }
        });
      });
    }

    const bottomNav = document.getElementById('bottomNav');
    if (bottomNav) {
      bottomNav.innerHTML = visibleApps.map(app => {
        const isActive = app.key === activeTab ? ' active' : '';
        return `
          <button type="button" class="bottom-nav-item${isActive}" data-nav-tab="${app.key}">
            <i data-lucide="${app.icon}"></i>
            <span>${app.shortLabel}</span>
          </button>
        `;
      }).join('');

      bottomNav.querySelectorAll('[data-nav-tab]').forEach(btn => {
        btn.addEventListener('click', () => {
          const tab = btn.getAttribute('data-nav-tab');
          if (NEXUS.APP && typeof NEXUS.APP.navigate === 'function') {
            NEXUS.APP.navigate(tab);
          }
        });
      });
    }

    // แสดง/ซ่อนปุ่มสแกน QR บน Topbar ตามสิทธิ์หน้า qr_bridge
    const topbarQrBtn = document.getElementById('btnOpenQrBridge');
    if (topbarQrBtn) {
      topbarQrBtn.classList.toggle('hidden', !this.canAccessTool('qr_bridge'));
    }

    if (window.lucide) window.lucide.createIcons();
  },

  /**
   * อัปเดตชื่อ ตำแหน่ง และตัวอักษรย่อบนการ์ดโปรไฟล์ Sidebar และ Header
   */
  renderUserIdentity() {
    const user = NEXUS.AUTH.getActiveUser();
    const name = user ? (user.displayName || user.username || 'ผู้ใช้งาน') : '-';
    const pos = user ? (user.position || this.getRoleLabel(user.rolePreset)) : '-';
    const initial = this._extractInitial(name);

    const elSidebarName = document.getElementById('sidebarUserName');
    const elSidebarPos = document.getElementById('sidebarUserPos');
    const elSidebarAvatar = document.getElementById('sidebarUserAvatar');
    const elHeaderInitial = document.getElementById('headerUserInitial');

    if (elSidebarName) elSidebarName.textContent = name;
    if (elSidebarPos) elSidebarPos.textContent = pos;
    if (elSidebarAvatar) elSidebarAvatar.textContent = initial;
    if (elHeaderInitial) elHeaderInitial.textContent = initial;
  },

  _extractInitial(name) {
    const clean = String(name || '')
      .replace(/^(ว่าที่\s*)?(พล\.ต\.อ\.|พล\.ต\.ท\.|พล\.ต\.ต\.|พ\.ต\.อ\.|พ\.ต\.ท\.|พ\.ต\.ต\.|ร\.ต\.อ\.|ร\.ต\.ท\.|ร\.ต\.ต\.|ด\.ต\.|จ\.ส\.ต\.|ส\.ต\.อ\.|ส\.ต\.ท\.|ส\.ต\.ต\.|นาย|นางสาว|นาง)(หญิง)?\s*/i, '')
      .trim();
    const firstChar = (clean || String(name || 'N').trim()).charAt(0);
    return firstChar ? firstChar.toUpperCase() : 'N';
  }
};

/* ==================== 2. AUTH: ล็อกอิน, เซสชัน, จำลองมุมมอง และโปรไฟล์ ==================== */
NEXUS.AUTH = {
  _bound: false,
  _bootedOptimistically: false,
  USER_CACHE_KEY: 'nexus_cached_user_v1',

  init() {
    if (this._bound) return;
    this._bound = true;

    const loginForm = document.getElementById('loginForm');
    if (loginForm) {
      loginForm.addEventListener('submit', (e) => this._handleLoginSubmit(e));
    }

    const btnLogout = document.getElementById('btnLogout');
    const btnLockedLogout = document.getElementById('btnLockedLogout');
    if (btnLogout) btnLogout.addEventListener('click', () => this.logout());
    if (btnLockedLogout) btnLockedLogout.addEventListener('click', () => this.logout());

    const btnExitImp = document.getElementById('btnExitImpersonate');
    const btnLockedExit = document.getElementById('btnLockedExitPreview');
    if (btnExitImp) btnExitImp.addEventListener('click', () => this.stopImpersonate());
    if (btnLockedExit) btnLockedExit.addEventListener('click', () => this.stopImpersonate());

    const sidebarUserCard = document.getElementById('sidebarUserCard');
    const btnOpenProfile = document.getElementById('btnOpenProfile');
    if (sidebarUserCard) sidebarUserCard.addEventListener('click', () => this.openProfileModal());
    if (btnOpenProfile) btnOpenProfile.addEventListener('click', () => this.openProfileModal());
  },

  getActiveUser() {
    return NEXUS.STATE.impersonatedUser || NEXUS.STATE.currentUser;
  },

  getRealUser() {
    return NEXUS.STATE.currentUser;
  },

  isImpersonating() {
    return Boolean(NEXUS.STATE.impersonatedUser);
  },

  getCachedUser() {
    try {
      const raw = localStorage.getItem(this.USER_CACHE_KEY);
      if (!raw) return null;
      const parsed = JSON.parse(raw);
      if (parsed && parsed.userId && parsed.username) return parsed;
    } catch (e) {}
    return null;
  },

  saveCachedUser(user) {
    if (!user || !user.userId) return;
    try {
      localStorage.setItem(this.USER_CACHE_KEY, JSON.stringify(user));
    } catch (e) {}
  },

  clearCachedUser() {
    try {
      localStorage.removeItem(this.USER_CACHE_KEY);
    } catch (e) {}
  },

  /**
   * ตรวจสอบสถานะการเชื่อมต่อ Google Apps Script บนหน้าจอล็อกอิน
   */
  async checkApiHealth() {
    const badge = document.getElementById('apiHealthBadge');
    if (!badge) return;

    badge.textContent = 'กำลังตรวจสอบการเชื่อมต่อหลังบ้าน...';
    badge.className = 'status-pill';

    try {
      let ok = false;
      if (NEXUS.API && typeof NEXUS.API.ping === 'function') {
        const res = await NEXUS.API.ping();
        ok = Boolean(res && res.ok !== false);
      } else if (NEXUS.CONFIG && NEXUS.CONFIG.GAS_API_URL) {
        const resp = await fetch(NEXUS.CONFIG.GAS_API_URL, { method: 'GET', cache: 'no-store' });
        const data = await resp.json().catch(() => null);
        ok = Boolean(resp.ok && (!data || data.ok !== false));
      }

      if (ok) {
        badge.textContent = '● เชื่อมต่อหลังบ้านพร้อมใช้งาน';
        badge.className = 'status-pill online';
      } else {
        badge.textContent = '● เชื่อมต่อหลังบ้านไม่ได้';
        badge.className = 'status-pill offline';
      }
    } catch (err) {
      badge.textContent = '● เชื่อมต่อหลังบ้านไม่ได้';
      badge.className = 'status-pill offline';
    }
  },

  async checkSession(options = {}) {
    this._bootedOptimistically = false;
    const token = NEXUS.API.getToken();
    if (!token) {
      this.clearCachedUser();
      this.showLoginModal();
      return false;
    }

    // สูตร A (Optimistic Boot): หากมี Token + ข้อมูลผู้ใช้ใน Cache ให้เปิดหน้าแอปจริงทันทีภายใน ~0.1 วิ
    // แล้วค่อยตรวจสิทธิ์ auth_me เบื้องหลังผ่าน verifySessionInBackground()
    if (options && options.allowOptimistic) {
      const cachedUser = this.getCachedUser();
      if (cachedUser) {
        NEXUS.STATE.currentUser = cachedUser;
        NEXUS.STATE.impersonatedUser = null;
        this._bootedOptimistically = true;
        this.hideLoginModal();
        return true;
      }
    }

    try {
      const res = await NEXUS.API.call('auth_me');
      NEXUS.STATE.currentUser = res.user;
      NEXUS.STATE.impersonatedUser = null;
      this.saveCachedUser(res.user);
      this.hideLoginModal();
      return true;
    } catch (err) {
      NEXUS.API.setToken('');
      this.clearCachedUser();
      this.showLoginModal(err.message);
      return false;
    }
  },

  /**
   * ตรวจสอบสิทธิ์ auth_me เบื้องหลังหลังเปิดหน้าแอปแบบ Optimistic Boot
   * หากเซสชันหมดอายุหรือถูกระงับจริงจะดีดกลับหน้า Login ทันที (แต่ถ้าแค่เน็ตสะดุดชั่วคราวยังใช้งาน Cache ต่อได้)
   */
  async verifySessionInBackground() {
    const token = NEXUS.API.getToken();
    if (!token) return false;

    try {
      const res = await NEXUS.API.call('auth_me');
      if (!res || !res.user) throw new Error('เซสชันหมดอายุหรือไม่มีสิทธิ์เข้าใช้งาน');

      const prevStr = JSON.stringify(NEXUS.STATE.currentUser || {});
      const nextStr = JSON.stringify(res.user);
      NEXUS.STATE.currentUser = res.user;
      this.saveCachedUser(res.user);

      if (prevStr !== nextStr && !this.isImpersonating()) {
        NEXUS.RBAC.renderUserIdentity();
        NEXUS.RBAC.renderNavigation();
      }
      return true;
    } catch (err) {
      const msg = String((err && err.message) || err || '');
      const isAuthFailure = /UNAUTHORIZED|เซสชันหมดอายุ|ไม่มีสิทธิ์|ระงับ|หมดอายุ/i.test(msg);

      if (isAuthFailure) {
        NEXUS.API.setToken('');
        this.clearCachedUser();
        NEXUS.STATE.currentUser = null;
        NEXUS.STATE.impersonatedUser = null;
        if (NEXUS.UI) {
          NEXUS.UI.closeModal();
          NEXUS.UI.closePreview();
        }
        this.showLoginModal(msg || 'เซสชันหมดอายุ กรุณาเข้าสู่ระบบใหม่อีกครั้ง');
        return false;
      }

      // กรณีออฟไลน์หรือเน็ตช้าชั่วคราว คงหน้า Cache ไว้ให้ใช้งานต่อได้
      console.warn('verifySessionInBackground (network):', msg);
      return true;
    }
  },

  async _handleLoginSubmit(e) {
    e.preventDefault();
    const userInput = document.getElementById('loginUsername');
    const passInput = document.getElementById('loginPassword');
    const errBox = document.getElementById('loginErrorMsg');
    const submitBtn = document.getElementById('btnLoginSubmit');

    const username = (userInput ? userInput.value : '').trim();
    const password = passInput ? passInput.value : '';

    if (errBox) {
      errBox.textContent = '';
      errBox.classList.add('hidden');
    }

    if (submitBtn) {
      submitBtn.disabled = true;
      submitBtn.innerHTML = '<i data-lucide="loader-2"></i> กำลังตรวจสอบสิทธิ์...';
      if (window.lucide) window.lucide.createIcons();
    }

    try {
      const res = await NEXUS.API.call('auth_login', { username, password });
      NEXUS.API.setToken(res.token);
      NEXUS.STATE.currentUser = res.user;
      NEXUS.STATE.impersonatedUser = null;
      this.saveCachedUser(res.user);

      if (passInput) passInput.value = '';
      this.hideLoginModal();

      if (NEXUS.APP && typeof NEXUS.APP.onLoginSuccess === 'function') {
        await NEXUS.APP.onLoginSuccess();
      }
    } catch (err) {
      if (errBox) {
        errBox.textContent = err.message || 'ไม่สามารถเข้าสู่ระบบได้';
        errBox.classList.remove('hidden');
      }
    } finally {
      if (submitBtn) {
        submitBtn.disabled = false;
        submitBtn.innerHTML = '<i data-lucide="shield-check"></i> เข้าสู่ระบบ NEXUS';
        if (window.lucide) window.lucide.createIcons();
      }
    }
  },

  showLoginModal(errorText) {
    const loginOverlay = document.getElementById('loginOverlay');
    const lockedOverlay = document.getElementById('lockedOverlay');
    const appShell = document.getElementById('appShell');
    const impBanner = document.getElementById('impersonateBanner');
    const errBox = document.getElementById('loginErrorMsg');

    if (appShell) appShell.classList.add('hidden');
    if (lockedOverlay) lockedOverlay.classList.add('hidden');
    if (impBanner) impBanner.classList.add('hidden');
    if (loginOverlay) loginOverlay.classList.remove('hidden');

    if (errBox) {
      if (errorText) {
        errBox.textContent = errorText;
        errBox.classList.remove('hidden');
      } else {
        errBox.textContent = '';
        errBox.classList.add('hidden');
      }
    }

    this.checkApiHealth();
    if (window.lucide) window.lucide.createIcons();
  },

  hideLoginModal() {
    const loginOverlay = document.getElementById('loginOverlay');
    const lockedOverlay = document.getElementById('lockedOverlay');
    const appShell = document.getElementById('appShell');

    if (loginOverlay) loginOverlay.classList.add('hidden');
    if (lockedOverlay) lockedOverlay.classList.add('hidden');
    if (appShell) appShell.classList.remove('hidden');
  },

  logout() {
    NEXUS.API.setToken('');
    this.clearCachedUser();
    this._bootedOptimistically = false;
    NEXUS.STATE.currentUser = null;
    NEXUS.STATE.impersonatedUser = null;
    NEXUS.STATE.vaultItems = [];
    NEXUS.STATE.statsItems = [];
    NEXUS.STATE.portfolioItems = [];
    NEXUS.STATE.portalItems = [];
    NEXUS.STATE.notesItems = [];
    NEXUS.STATE.usersList = [];

    if (NEXUS.MOD_PIN && typeof NEXUS.MOD_PIN.lock === 'function') {
      NEXUS.MOD_PIN.lock();
    }
    if (NEXUS.APP && typeof NEXUS.APP.clearLocalCache === 'function') {
      NEXUS.APP.clearLocalCache();
    }
    try {
      Object.keys(localStorage).forEach(k => {
        if (k.startsWith('nexus_pin_finance_v1_') || k.startsWith('nexus_pin_career_v1_')) {
          localStorage.removeItem(k);
        }
      });
    } catch (e) {}
    if (NEXUS.MOD_STATS) {
      NEXUS.MOD_STATS._loaded = false;
      NEXUS.MOD_STATS._items = [];
    }
    if (NEXUS.MOD_PORTAL) {
      NEXUS.MOD_PORTAL._loaded = false;
      NEXUS.MOD_PORTAL._items = [];
    }
    if (NEXUS.MOD_NOTES) {
      NEXUS.MOD_NOTES._loaded = false;
      NEXUS.MOD_NOTES._items = [];
    }
    if (NEXUS.MOD_MULTIDRIVE) {
      NEXUS.MOD_MULTIDRIVE._accountsLoaded = false;
      NEXUS.MOD_MULTIDRIVE._accounts = [];
    }

    this.showLoginModal();
    if (NEXUS.UI && NEXUS.UI.toast) {
      NEXUS.UI.toast('ออกจากระบบเรียบร้อยแล้ว', 'info');
    }
  },

  /* -------------------- โหมดจำลองมุมมองผู้ใช้ (Preview as User) -------------------- */

  startImpersonate(targetUser) {
    if (!targetUser) return;
    NEXUS.STATE.impersonatedUser = JSON.parse(JSON.stringify(targetUser));

    const banner = document.getElementById('impersonateBanner');
    const elName = document.getElementById('impersonateTargetName');
    const elRole = document.getElementById('impersonateTargetRole');
    if (elName) elName.textContent = targetUser.displayName || targetUser.username;
    if (elRole) elRole.textContent = NEXUS.RBAC.getRoleLabel(targetUser.rolePreset);
    if (banner) banner.classList.remove('hidden');

    const lockReason = this._getAccountLockReason(targetUser);
    if (lockReason) {
      this._showLockedScreen(lockReason, true);
      return;
    }

    this.hideLoginModal();
    NEXUS.RBAC.renderUserIdentity();
    NEXUS.RBAC.renderNavigation();

    if (NEXUS.APP && typeof NEXUS.APP.navigate === 'function') {
      NEXUS.APP.navigate('home');
    }
    if (NEXUS.UI && NEXUS.UI.toast) {
      NEXUS.UI.toast('สลับเป็นมุมมองของ ' + (targetUser.displayName || targetUser.username), 'info');
    }
  },

  stopImpersonate() {
    NEXUS.STATE.impersonatedUser = null;

    const banner = document.getElementById('impersonateBanner');
    if (banner) banner.classList.add('hidden');

    this.hideLoginModal();
    NEXUS.RBAC.renderUserIdentity();
    NEXUS.RBAC.renderNavigation();

    const targetTab = NEXUS.RBAC.canAccessApp('admin_console') ? 'admin_console' : 'home';
    if (NEXUS.APP && typeof NEXUS.APP.navigate === 'function') {
      NEXUS.APP.navigate(targetTab);
    }
    if (NEXUS.UI && NEXUS.UI.toast) {
      NEXUS.UI.toast('กลับสู่มุมมองผู้ดูแลระบบแล้ว', 'success');
    }
  },

  _getAccountLockReason(user) {
    if (user.active === false || String(user.active).toLowerCase() === 'false') {
      return 'บัญชี "' + (user.displayName || user.username) + '" ถูกระงับการใช้งานชั่วคราวโดยผู้ดูแลระบบ';
    }
    if (user.expiresAt) {
      const exp = new Date(user.expiresAt);
      if (!isNaN(exp.getTime()) && exp < new Date()) {
        return 'สิทธิ์การใช้งานของบัญชีนี้หมดอายุแล้วตั้งแต่ ' + user.expiresAt;
      }
    }
    return '';
  },

  _showLockedScreen(reasonText, isPreviewMode) {
    const appShell = document.getElementById('appShell');
    const lockedOverlay = document.getElementById('lockedOverlay');
    const elReason = document.getElementById('lockedReason');
    const btnExitPreview = document.getElementById('btnLockedExitPreview');

    if (appShell) appShell.classList.add('hidden');
    if (elReason) elReason.textContent = reasonText;
    if (btnExitPreview) {
      btnExitPreview.classList.toggle('hidden', !isPreviewMode);
    }
    if (lockedOverlay) lockedOverlay.classList.remove('hidden');
    if (window.lucide) window.lucide.createIcons();
  },

  /* -------------------- หน้าต่างแก้ไขโปรไฟล์และเปลี่ยนรหัสผ่าน -------------------- */

  openProfileModal() {
    if (this.isImpersonating()) {
      if (NEXUS.UI && NEXUS.UI.toast) {
        NEXUS.UI.toast('กรุณาออกจากโหมดจำลองมุมมองก่อนแก้ไขข้อมูลโปรไฟล์', 'error');
      }
      return;
    }

    const user = this.getRealUser();
    if (!user || !NEXUS.UI || !NEXUS.UI.openModal) return;

    const bodyHtml = `
      <form id="profileUpdateForm" class="auth-form">
        <div class="form-group">
          <label>ชื่อผู้ใช้งาน (Username)</label>
          <input type="text" value="${this._esc(user.username)}" disabled />
          <span class="form-hint">บทบาทปัจจุบัน: ${this._esc(NEXUS.RBAC.getRoleLabel(user.rolePreset))}</span>
        </div>

        <div class="form-group">
          <label for="profDisplayName">ยศ - ชื่อ - สกุล ที่แสดงบนหน้าแอป</label>
          <input type="text" id="profDisplayName" value="${this._esc(user.displayName)}" required />
        </div>

        <div class="form-group">
          <label for="profPosition">ตำแหน่ง / สังกัด</label>
          <input type="text" id="profPosition" value="${this._esc(user.position || '')}" placeholder="เช่น กลุ่มงานการมีส่วนร่วมของประชาชน กผอ. สยศ.ตร." />
        </div>

        <hr style="border:none;border-top:1px dashed var(--border-color);margin:4px 0;" />
        <p class="text-xs text-muted">เปลี่ยนรหัสผ่าน (เว้นว่างไว้หากไม่ต้องการเปลี่ยน)</p>

        <div class="form-row">
          <div class="form-group">
            <label for="profOldPass">รหัสผ่านเดิม</label>
            <input type="password" id="profOldPass" placeholder="กรอกเมื่อต้องการเปลี่ยนรหัส" autocomplete="current-password" />
          </div>
          <div class="form-group">
            <label for="profNewPass">รหัสผ่านใหม่ (4 ตัวขึ้นไป)</label>
            <input type="password" id="profNewPass" placeholder="รหัสผ่านใหม่" autocomplete="new-password" />
          </div>
        </div>
      </form>
    `;

    const footerHtml = `
      <button type="button" class="btn btn-outline" onclick="NEXUS.UI.closeModal()">ยกเลิก</button>
      <button type="button" id="btnSaveProfile" class="btn btn-primary">
        <i data-lucide="save"></i> บันทึกการเปลี่ยนแปลง
      </button>
    `;

    NEXUS.UI.openModal('ตั้งค่าโปรไฟล์และรหัสผ่าน', bodyHtml, footerHtml);

    const btnSave = document.getElementById('btnSaveProfile');
    if (btnSave) {
      btnSave.addEventListener('click', async () => {
        const displayName = (document.getElementById('profDisplayName').value || '').trim();
        const position = (document.getElementById('profPosition').value || '').trim();
        const oldPassword = document.getElementById('profOldPass').value || '';
        const newPassword = document.getElementById('profNewPass').value || '';

        if (!displayName) {
          NEXUS.UI.toast('กรุณาระบุชื่อที่แสดง', 'error');
          return;
        }
        if (newPassword && !oldPassword) {
          NEXUS.UI.toast('กรุณากรอกรหัสผ่านเดิมเพื่อยืนยันการเปลี่ยนรหัสผ่าน', 'error');
          return;
        }

        try {
          NEXUS.UI.showLoading('กำลังบันทึกข้อมูลโปรไฟล์...');
          const res = await NEXUS.API.call('personal_profile_update', {
            displayName,
            position,
            oldPassword,
            newPassword
          });
          NEXUS.STATE.currentUser = res.user;
          this.saveCachedUser(res.user);
          NEXUS.RBAC.renderUserIdentity();
          if (NEXUS.STATE.activeTab === 'home' && NEXUS.MOD_HOME) {
            NEXUS.MOD_HOME.render();
          }
          NEXUS.UI.closeModal();
          NEXUS.UI.toast('อัปเดตข้อมูลโปรไฟล์เรียบร้อยแล้ว', 'success');
        } catch (err) {
          NEXUS.UI.toast(err.message || 'บันทึกโปรไฟล์ไม่สำเร็จ', 'error');
        } finally {
          NEXUS.UI.hideLoading();
        }
      });
    }
  },

  _esc(str) {
    return String(str || '')
      .replace(/&/g, '&amp;')
      .replace(/</g, '&lt;')
      .replace(/>/g, '&gt;')
      .replace(/"/g, '&quot;');
  }
};
