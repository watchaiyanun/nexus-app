/**
 * js/21_mod_biometric.js
 * โมดูลยืนยันตัวตนด้วยลายนิ้วมือ / ใบหน้า / Windows Hello (WebAuthn Device-Bound)
 * เชื่อมต่อ API หลังบ้าน 12_Service_Biometric.gs:
 * bio_challenge, bio_login, bio_register, bio_list, bio_revoke,
 * bio_enable_pin, bio_disable_pin, bio_unlock_pin
 * - แทรกปุ่มสแกนบนหน้า Login, หน้าปลดล็อก PIN Wallet และแถบเมนู Sidebar อัตโนมัติ
 */
window.NEXUS = window.NEXUS || {};

NEXUS.MOD_BIOMETRIC = {
  STORAGE_KEY: 'nexus_bio_devices_v1',
  _initialized: false,
  _pinHooked: false,
  _navHooked: false,
  _spotlightHooked: false,
  _isSupported: null,
  _isBusy: false,

  /* ==================== 1. เริ่มต้นระบบและผูกจุดเชื่อมต่ออัตโนมัติ ==================== */

  async init() {
    if (this._initialized) return;
    this._initialized = true;

    this._isSupported = await this.checkSupport();

    this._bindGlobalTriggers();
    this._hookPinWallet();
    this._hookNavigation();
    this._hookSpotlight();
    this._hookAuthLogout();

    // แทรกปุ่มบนหน้า Login และแถบ Sidebar หาก DOM พร้อมแล้ว
    this.mountLoginButton();
    this.mountSidebarButton();

    // เผื่อหน้า Login หรือโมดูลอื่นโหลดช้ากว่าเล็กน้อย
    setTimeout(() => {
      this._hookPinWallet();
      this._hookNavigation();
      this._hookSpotlight();
      this.mountLoginButton();
      this.mountSidebarButton();
    }, 350);
  },

  async checkSupport() {
    try {
      if (!window.PublicKeyCredential || !navigator.credentials) return false;
      if (typeof window.PublicKeyCredential.isUserVerifyingPlatformAuthenticatorAvailable === 'function') {
        return await window.PublicKeyCredential.isUserVerifyingPlatformAuthenticatorAvailable();
      }
      return true;
    } catch (e) {
      return false;
    }
  },

  isInAppBrowser() {
    const ua = String(navigator.userAgent || '');
    return /Line\/|FBAN|FBAV|Instagram|MicroMessenger/i.test(ua);
  },

  /* ==================== 2. จัดเก็บข้อมูลผูกเครื่องใน localStorage ==================== */

  _readLocalStore() {
    try {
      const raw = localStorage.getItem(this.STORAGE_KEY);
      if (!raw) return { activeUserId: '', records: {} };
      const parsed = JSON.parse(raw);
      if (parsed && typeof parsed === 'object' && parsed.records) {
        return parsed;
      }
    } catch (e) {}
    return { activeUserId: '', records: {} };
  },

  _writeLocalStore(store) {
    try {
      localStorage.setItem(this.STORAGE_KEY, JSON.stringify(store));
    } catch (e) {}
  },

  getLocalRecord(userId = '') {
    const store = this._readLocalStore();
    if (userId) {
      return store.records[userId] || null;
    }
    if (store.activeUserId && store.records[store.activeUserId]) {
      return store.records[store.activeUserId];
    }
    const keys = Object.keys(store.records);
    return keys.length > 0 ? store.records[keys[0]] : null;
  },

  getAllLocalRecords() {
    const store = this._readLocalStore();
    return Object.values(store.records || {});
  },

  saveLocalRecord(record) {
    if (!record || !record.userId) return;
    const store = this._readLocalStore();
    store.records[record.userId] = record;
    store.activeUserId = record.userId;
    this._writeLocalStore(store);
  },

  removeLocalRecord(userId) {
    if (!userId) return;
    const store = this._readLocalStore();
    delete store.records[userId];
    if (store.activeUserId === userId) {
      const rest = Object.keys(store.records);
      store.activeUserId = rest[0] || '';
    }
    this._writeLocalStore(store);
  },

  /* ==================== 3. แทรกปุ่มบนหน้า Login (ไม่ต้องแก้ไฟล์ Login) ==================== */

  mountLoginButton() {
    const form =
      document.getElementById('loginForm') ||
      document.getElementById('authForm') ||
      document.querySelector('#loginScreen form, #authScreen form, #loginView form, .login-card form, .auth-card form');

    if (!form) return;

    let box = document.getElementById('nexusBioLoginBox');
    const records = this.getAllLocalRecords();
    const activeRec = this.getLocalRecord();

    if (!activeRec || records.length === 0) {
      if (box) box.remove();
      return;
    }

    if (!box) {
      box = document.createElement('div');
      box.id = 'nexusBioLoginBox';
      box.className = 'bio-login-box';
      form.insertAdjacentElement('afterend', box);
    }

    const esc = NEXUS.UI ? NEXUS.UI.escapeHtml : (s => String(s || ''));
    const multiAccount = records.length > 1;

    box.innerHTML = `
      <div class="bio-divider"><span>หรือเข้าสู่ระบบอย่างรวดเร็ว</span></div>

      ${multiAccount ? `
        <div class="form-group" style="margin-bottom:8px;">
          <select id="bioLoginAccountSelect" class="form-control" style="font-size:0.86rem;">
            ${records.map(r => `
              <option value="${esc(r.userId)}" ${r.userId === activeRec.userId ? 'selected' : ''}>
                ${esc(r.displayName || r.username)} (${esc(r.username)})
              </option>
            `).join('')}
          </select>
        </div>
      ` : ''}

      <button type="button" id="btnBioLoginTrigger" class="btn bio-action-btn">
        <i data-lucide="fingerprint"></i>
        <span>เข้าสู่ระบบด้วยลายนิ้วมือ / ใบหน้า</span>
      </button>

      <div class="bio-login-meta">
        <span>บัญชี: <strong>${esc(activeRec.displayName || activeRec.username)}</strong></span>
        <button type="button" id="btnBioLoginForget" class="bio-link-btn">ล้างเครื่องนี้</button>
      </div>
    `;

    const sel = box.querySelector('#bioLoginAccountSelect');
    const btnLogin = box.querySelector('#btnBioLoginTrigger');
    const btnForget = box.querySelector('#btnBioLoginForget');

    if (sel) {
      sel.addEventListener('change', () => {
        const store = this._readLocalStore();
        store.activeUserId = sel.value;
        this._writeLocalStore(store);
        this.mountLoginButton();
      });
    }

    if (btnLogin) {
      btnLogin.addEventListener('click', () => {
        const targetUid = sel ? sel.value : activeRec.userId;
        this.loginWithBiometric(targetUid);
      });
    }

    if (btnForget) {
      btnForget.addEventListener('click', () => {
        const targetUid = sel ? sel.value : activeRec.userId;
        this.removeLocalRecord(targetUid);
        this.mountLoginButton();
        if (NEXUS.UI) NEXUS.UI.toast('ล้างข้อมูลสแกนนิ้วบนเบราว์เซอร์นี้แล้ว', 'info');
      });
    }

    if (window.lucide) window.lucide.createIcons({ nodes: [box] });
  },

  /* ==================== 4. แทรกปุ่มในหน้า PIN Wallet และ Sidebar ==================== */

  _hookPinWallet() {
    if (this._pinHooked || !NEXUS.MOD_PIN) return;
    this._pinHooked = true;

    // 4.1 แทรกปุ่มสแกนนิ้วปลดล็อกใต้แป้นกด PIN
    if (typeof NEXUS.MOD_PIN._renderPinUnlockScreen === 'function') {
      const origUnlock = NEXUS.MOD_PIN._renderPinUnlockScreen.bind(NEXUS.MOD_PIN);
      NEXUS.MOD_PIN._renderPinUnlockScreen = (el) => {
        origUnlock(el);
        this._injectPinUnlockButton(el);
      };
    }

    // 4.2 แทรกปุ่มตั้งค่าสแกนนิ้วบนแถบหัวหน้ากระเป๋าเอกสารส่วนตัว
    if (typeof NEXUS.MOD_PIN._renderWalletDashboard === 'function') {
      const origDash = NEXUS.MOD_PIN._renderWalletDashboard.bind(NEXUS.MOD_PIN);
      NEXUS.MOD_PIN._renderWalletDashboard = (el) => {
        origDash(el);
        this._injectPinDashboardButton(el);
      };
    }
  },

  _injectPinUnlockButton(el) {
    if (!el || (NEXUS.AUTH && NEXUS.AUTH.isImpersonating())) return;
    const realUser = NEXUS.AUTH && NEXUS.AUTH.getRealUser ? NEXUS.AUTH.getRealUser() : null;
    if (!realUser) return;

    const btnUnlock = el.querySelector('#btnWalletUnlock');
    if (!btnUnlock) return;

    const old = el.querySelector('#walletBioUnlockWrap');
    if (old) old.remove();

    const rec = this.getLocalRecord(realUser.userId);
    const wrap = document.createElement('div');
    wrap.id = 'walletBioUnlockWrap';
    wrap.className = 'bio-pin-unlock-wrap';

    if (rec && rec.allowPinUnlock) {
      wrap.innerHTML = `
        <button type="button" id="btnWalletBioUnlock" class="btn bio-action-btn bio-action-maroon">
          <i data-lucide="fingerprint"></i>
          <span>สแกนลายนิ้วมือ / ใบหน้า ปลดล็อก</span>
        </button>
      `;
      btnUnlock.insertAdjacentElement('afterend', wrap);

      const btn = wrap.querySelector('#btnWalletBioUnlock');
      if (btn) btn.addEventListener('click', () => this.unlockPinWalletWithBiometric());
      if (window.lucide) window.lucide.createIcons({ nodes: [wrap] });
    } else if (this._isSupported) {
      wrap.innerHTML = `
        <p class="text-xs text-muted" style="margin:8px 0 0;">
          💡 ปลดล็อกด้วย PIN แล้วเปิดใช้ <strong>สแกนลายนิ้วมือ / ใบหน้า</strong> เพื่อเข้าคลังลับในคลิกเดียวได้
        </p>
      `;
      btnUnlock.insertAdjacentElement('afterend', wrap);
    }
  },

  _injectPinDashboardButton(el) {
    if (!el || (NEXUS.AUTH && NEXUS.AUTH.isImpersonating())) return;
    const actions = el.querySelector('.section-actions');
    if (!actions || actions.querySelector('#btnWalletBioManage')) return;

    const realUser = NEXUS.AUTH && NEXUS.AUTH.getRealUser ? NEXUS.AUTH.getRealUser() : null;
    const rec = realUser ? this.getLocalRecord(realUser.userId) : null;
    const isPinBioOn = Boolean(rec && rec.allowPinUnlock);

    const btn = document.createElement('button');
    btn.type = 'button';
    btn.id = 'btnWalletBioManage';
    btn.className = 'btn btn-outline btn-sm';
    btn.title = 'ตั้งค่าสแกนลายนิ้วมือ / ใบหน้า สำหรับล็อกอินและคลังลับ PIN';
    btn.innerHTML = `<i data-lucide="fingerprint"></i> <span>${isPinBioOn ? 'สแกนนิ้ว: เปิด' : 'สแกนนิ้ว/ใบหน้า'}</span>`;
    if (isPinBioOn) {
      btn.style.borderColor = 'var(--success, #15803d)';
      btn.style.color = 'var(--success, #15803d)';
    }
    btn.addEventListener('click', () => this.openManageModal());

    const changePinBtn = actions.querySelector('#btnWalletChangePin');
    if (changePinBtn) changePinBtn.insertAdjacentElement('beforebegin', btn);
    else actions.prepend(btn);

    if (window.lucide) window.lucide.createIcons({ nodes: [btn] });
  },

  _hookNavigation() {
    if (this._navHooked || !NEXUS.RBAC || typeof NEXUS.RBAC.renderNavigation !== 'function') return;
    this._navHooked = true;
    const origNav = NEXUS.RBAC.renderNavigation.bind(NEXUS.RBAC);
    NEXUS.RBAC.renderNavigation = () => {
      origNav();
      this.mountSidebarButton();
    };
  },

  mountSidebarButton() {
    const sidebar = document.getElementById('sidebar');
    if (!sidebar) return;
    if (sidebar.querySelector('#btnSidebarBiometric')) return;

    const anchor =
      sidebar.querySelector('#btnSidebarTheme') ||
      sidebar.querySelector('#btnThemeToggleSidebar') ||
      sidebar.querySelector('#btnLogout') ||
      sidebar.querySelector('.sidebar-footer button');

    if (!anchor || !anchor.parentElement) return;

    const btn = document.createElement('button');
    btn.type = 'button';
    btn.id = 'btnSidebarBiometric';
    btn.className = anchor.className || 'sidebar-footer-btn';
    btn.innerHTML = `<i data-lucide="fingerprint"></i><span>สแกนนิ้ว / ใบหน้า</span>`;
    btn.addEventListener('click', () => {
      if (NEXUS.APP && typeof NEXUS.APP._closeMobileSidebar === 'function') {
        NEXUS.APP._closeMobileSidebar();
      }
      this.openManageModal();
    });

    anchor.insertAdjacentElement('beforebegin', btn);
    if (window.lucide) window.lucide.createIcons({ nodes: [btn] });
  },

  _hookSpotlight() {
    if (this._spotlightHooked || !NEXUS.MOD_SPOTLIGHT || typeof NEXUS.MOD_SPOTLIGHT._buildCommandCatalog !== 'function') return;
    this._spotlightHooked = true;

    const origBuild = NEXUS.MOD_SPOTLIGHT._buildCommandCatalog.bind(NEXUS.MOD_SPOTLIGHT);
    NEXUS.MOD_SPOTLIGHT._buildCommandCatalog = () => {
      const cmds = origBuild();
      cmds.push({
        group: 'คำสั่งระบบ (System)',
        cmd: '/bio',
        title: 'จัดการสแกนลายนิ้วมือ / ใบหน้า & อุปกรณ์',
        subtitle: 'ลงทะเบียนเครื่องนี้ เปิดปลดล็อก PIN Wallet หรือถอนสิทธิ์เครื่องหาย',
        keywords: '/bio /passkey /faceid /fingerprint สแกนนิ้ว ใบหน้า ลายนิ้วมือ อุปกรณ์',
        icon: 'fingerprint',
        color: '#0f766e',
        badge: '/bio',
        run: () => this.openManageModal()
      });
      return cmds;
    };
  },

  _hookAuthLogout() {
    if (!NEXUS.AUTH || typeof NEXUS.AUTH.logout !== 'function' || NEXUS.AUTH._bioLogoutHooked) return;
    NEXUS.AUTH._bioLogoutHooked = true;
    const origLogout = NEXUS.AUTH.logout.bind(NEXUS.AUTH);
    NEXUS.AUTH.logout = (...args) => {
      const result = origLogout(...args);
      setTimeout(() => this.mountLoginButton(), 120);
      return result;
    };
  },

  _bindGlobalTriggers() {
    document.addEventListener('click', (e) => {
      const el = e.target.closest('[data-open-biometric]');
      if (!el) return;
      e.preventDefault();
      this.openManageModal();
    });
  },

  /* ==================== 5. ขั้นตอน WebAuthn หลัก (ลงทะเบียน / ล็อกอิน / ปลดล็อก PIN) ==================== */

  async registerCurrentDevice({ deviceName = '', enablePin = false } = {}) {
    if (this._isBusy) return;
    if (NEXUS.AUTH && NEXUS.AUTH.isImpersonating()) {
      return NEXUS.UI.toast('กรุณาออกจากโหมดจำลองมุมมองก่อนลงทะเบียนอุปกรณ์', 'error');
    }

    const user = NEXUS.AUTH && NEXUS.AUTH.getRealUser ? NEXUS.AUTH.getRealUser() : null;
    if (!user) return NEXUS.UI.toast('กรุณาเข้าสู่ระบบก่อนลงทะเบียนอุปกรณ์', 'error');

    const supported = await this.checkSupport();
    if (!supported) {
      const extra = this.isInAppBrowser()
        ? ' (กรุณาเปิดลิงก์ใน Chrome หรือ Safari แทนเบราว์เซอร์ในแอป LINE)'
        : '';
      return NEXUS.UI.toast('อุปกรณ์หรือเบราว์เซอร์นี้ยังไม่รองรับการสแกนลายนิ้วมือ/ใบหน้า' + extra, 'error');
    }

    this._isBusy = true;
    try {
      // หากเลือกเปิดปลดล็อก PIN Wallet ด้วย แต่ยังไม่ได้ปลดล็อก PIN ให้ขอ pinToken ก่อน
      let pinToken = '';
      if (enablePin && NEXUS.MOD_PIN) {
        pinToken = NEXUS.MOD_PIN.getPinToken();
        if (!pinToken) {
          pinToken = await this._promptPinForToken();
          if (!pinToken) {
            this._isBusy = false;
            return;
          }
        }
      }

      NEXUS.UI.showLoading('กำลังเตรียมรหัสท้าทายความปลอดภัย...');
      const chalRes = await NEXUS.API.call('bio_challenge', {});
      if (!chalRes || !chalRes.challengeId || !chalRes.challenge) {
        throw new Error('ไม่สามารถขอรหัสท้าทายจากเซิร์ฟเวอร์ได้');
      }

      NEXUS.UI.showLoading('กรุณาสแกนลายนิ้วมือ ใบหน้า หรือ Windows Hello บนเครื่องนี้...');
      const publicKeyOptions = {
        challenge: this._base64ToUint8Array(chalRes.challenge),
        rp: {
          name: 'NEXUS Command Center',
          id: window.location.hostname
        },
        user: {
          id: new TextEncoder().encode(String(user.userId)),
          name: String(user.username || user.userId),
          displayName: String(user.displayName || user.username || 'NEXUS User')
        },
        pubKeyCredParams: [
          { type: 'public-key', alg: -7 },   // ES256
          { type: 'public-key', alg: -257 }  // RS256
        ],
        authenticatorSelection: {
          authenticatorAttachment: 'platform',
          userVerification: 'required',
          residentKey: 'preferred'
        },
        timeout: 60000,
        attestation: 'none'
      };

      const credential = await navigator.credentials.create({ publicKey: publicKeyOptions });
      if (!credential || !credential.rawId) {
        throw new Error('ไม่ได้รับข้อมูลยืนยันจากอุปกรณ์');
      }

      const credentialId = this._arrayBufferToBase64Url(credential.rawId);
      const finalName = String(deviceName || '').trim() || this.detectDeviceLabel();
      const platform = this.detectPlatformLabel();

      NEXUS.UI.showLoading('กำลังบันทึกอุปกรณ์ลง Google Sheets...');
      const regRes = await NEXUS.API.call('bio_register', {
        credentialId,
        challengeId: chalRes.challengeId,
        deviceName: finalName,
        platform,
        pinToken
      });

      this.saveLocalRecord({
        deviceId: regRes.deviceId,
        userId: user.userId,
        username: user.username || '',
        displayName: user.displayName || user.username || '',
        credentialId,
        deviceSecret: regRes.deviceSecret,
        deviceName: regRes.deviceName || finalName,
        platform: regRes.platform || platform,
        allowPinUnlock: Boolean(regRes.allowPinUnlock),
        registeredAt: new Date().toISOString()
      });

      this._haptic();
      NEXUS.UI.toast(
        regRes.allowPinUnlock
          ? 'ลงทะเบียนสแกนนิ้ว/ใบหน้า (+ปลดล็อกคลังลับ PIN) เรียบร้อยแล้ว'
          : 'ลงทะเบียนสแกนลายนิ้วมือ/ใบหน้าสำหรับเครื่องนี้เรียบร้อยแล้ว',
        'success'
      );

      this.openManageModal();
      if (NEXUS.STATE.activeTab === 'personal_pin' && NEXUS.MOD_PIN) {
        NEXUS.MOD_PIN.render();
      }
    } catch (err) {
      NEXUS.UI.toast(this._friendlyError(err), 'error');
    } finally {
      this._isBusy = false;
      NEXUS.UI.hideLoading();
    }
  },

  async loginWithBiometric(userId = '') {
    if (this._isBusy) return;
    const rec = this.getLocalRecord(userId);
    if (!rec || !rec.credentialId || !rec.deviceSecret) {
      return NEXUS.UI.toast('เครื่องนี้ยังไม่ได้ลงทะเบียนสแกนลายนิ้วมือ/ใบหน้า', 'warning');
    }

    this._isBusy = true;
    try {
      NEXUS.UI.showLoading('กำลังเชื่อมต่อระบบยืนยันตัวตน...');
      const chalRes = await NEXUS.API.call('bio_challenge', {});
      if (!chalRes || !chalRes.challengeId || !chalRes.challenge) {
        throw new Error('ไม่สามารถขอรหัสท้าทายจากเซิร์ฟเวอร์ได้');
      }

      NEXUS.UI.showLoading('กรุณาสแกนลายนิ้วมือ ใบหน้า หรือ Windows Hello...');
      const assertion = await navigator.credentials.get({
        publicKey: {
          challenge: this._base64ToUint8Array(chalRes.challenge),
          rpId: window.location.hostname,
          allowCredentials: [
            {
              type: 'public-key',
              id: this._base64ToUint8Array(rec.credentialId)
            }
          ],
          userVerification: 'required',
          timeout: 60000
        }
      });

      if (!assertion) {
        throw new Error('การยืนยันตัวตนไม่สมบูรณ์');
      }

      NEXUS.UI.showLoading('กำลังเข้าสู่ระบบ NEXUS...');
      const loginRes = await NEXUS.API.call('bio_login', {
        credentialId: rec.credentialId,
        deviceSecret: rec.deviceSecret,
        challengeId: chalRes.challengeId
      });

      if (!loginRes || !loginRes.token || !loginRes.user) {
        throw new Error('ไม่ได้รับโทเคนเข้าสู่ระบบจากเซิร์ฟเวอร์');
      }

      // อัปเดตสถานะล่าสุดลงแคชอุปกรณ์ในเครื่อง
      rec.allowPinUnlock = Boolean(loginRes.allowPinUnlock);
      rec.displayName = loginRes.user.displayName || rec.displayName;
      rec.username = loginRes.user.username || rec.username;
      this.saveLocalRecord(rec);

      this._haptic();
      await this._applyLoginSession(loginRes);
      NEXUS.UI.toast(`ยินดีต้อนรับกลับครับ, ${loginRes.user.displayName || loginRes.user.username}`, 'success');
    } catch (err) {
      const msg = this._friendlyError(err);
      if (msg.includes('ถูกถอนสิทธิ์')) {
        this.removeLocalRecord(rec.userId);
        this.mountLoginButton();
      }
      NEXUS.UI.toast(msg, 'error');
    } finally {
      this._isBusy = false;
      NEXUS.UI.hideLoading();
    }
  },

  async unlockPinWalletWithBiometric() {
    if (this._isBusy || !NEXUS.MOD_PIN) return;
    if (NEXUS.AUTH && NEXUS.AUTH.isImpersonating()) {
      return NEXUS.UI.toast('ไม่สามารถใช้งานในโหมดจำลองมุมมองได้', 'error');
    }

    const user = NEXUS.AUTH && NEXUS.AUTH.getRealUser ? NEXUS.AUTH.getRealUser() : null;
    if (!user) return;

    const rec = this.getLocalRecord(user.userId);
    if (!rec || !rec.credentialId || !rec.deviceSecret || !rec.allowPinUnlock) {
      return NEXUS.UI.toast('เครื่องนี้ยังไม่ได้เปิดสิทธิ์สแกนนิ้วปลดล็อก PIN Wallet', 'warning');
    }

    this._isBusy = true;
    try {
      NEXUS.UI.showLoading('กำลังเตรียมการปลดล็อกกระเป๋าเอกสาร...');
      const chalRes = await NEXUS.API.call('bio_challenge', {});
      if (!chalRes || !chalRes.challengeId || !chalRes.challenge) {
        throw new Error('ไม่สามารถขอรหัสท้าทายได้');
      }

      NEXUS.UI.showLoading('กรุณาสแกนลายนิ้วมือ / ใบหน้า เพื่อปลดล็อกคลังลับ...');
      const assertion = await navigator.credentials.get({
        publicKey: {
          challenge: this._base64ToUint8Array(chalRes.challenge),
          rpId: window.location.hostname,
          allowCredentials: [
            {
              type: 'public-key',
              id: this._base64ToUint8Array(rec.credentialId)
            }
          ],
          userVerification: 'required',
          timeout: 60000
        }
      });

      if (!assertion) throw new Error('การยืนยันตัวตนไม่สมบูรณ์');

      NEXUS.UI.showLoading('กำลังเปิดกระเป๋าเอกสารส่วนตัว...');
      const res = await NEXUS.API.call('bio_unlock_pin', {
        credentialId: rec.credentialId,
        deviceSecret: rec.deviceSecret,
        challengeId: chalRes.challengeId
      });

      NEXUS.MOD_PIN._pinToken = res.pinToken || '';
      NEXUS.MOD_PIN._pinExpiresAt = Date.now() + ((Number(res.expiresInMin) || 30) * 60 * 1000);
      NEXUS.MOD_PIN._pinBuffer = '';
      NEXUS.MOD_PIN._loaded = false;

      this._haptic();
      NEXUS.UI.toast('ปลดล็อกกระเป๋าเอกสารด้วยลายนิ้วมือ/ใบหน้าแล้ว', 'success');
      NEXUS.MOD_PIN.render();
    } catch (err) {
      const msg = this._friendlyError(err);
      if (msg.includes('ยังไม่ได้เปิดสิทธิ์') || msg.includes('ไม่ได้รับอนุญาต')) {
        rec.allowPinUnlock = false;
        this.saveLocalRecord(rec);
        NEXUS.MOD_PIN.render();
      }
      NEXUS.UI.toast(msg, 'error');
    } finally {
      this._isBusy = false;
      NEXUS.UI.hideLoading();
    }
  },

  /* ==================== 6. หน้าต่างจัดการสแกนนิ้ว / ใบหน้า & อุปกรณ์ ==================== */

  async openManageModal() {
    if (NEXUS.AUTH && NEXUS.AUTH.isImpersonating()) {
      return NEXUS.UI.toast('กรุณาออกจากโหมดจำลองมุมมองก่อนจัดการอุปกรณ์', 'error');
    }

    const user = NEXUS.AUTH && NEXUS.AUTH.getRealUser ? NEXUS.AUTH.getRealUser() : null;
    if (!user) return;

    this._isSupported = await this.checkSupport();
    let serverDevices = [];
    let fetchError = '';

    try {
      NEXUS.UI.showLoading('กำลังโหลดรายชื่ออุปกรณ์ที่ลงทะเบียน...');
      const res = await NEXUS.API.call('bio_list', {});
      serverDevices = Array.isArray(res.devices) ? res.devices : [];
    } catch (err) {
      fetchError = err.message || 'โหลดรายชื่ออุปกรณ์ไม่สำเร็จ';
    } finally {
      NEXUS.UI.hideLoading();
    }

    // ซิงก์สถานะของเครื่องปัจจุบันกับข้อมูลจริงจาก Google Sheets
    let localRec = this.getLocalRecord(user.userId);
    let matchedServerDev = null;
    if (localRec) {
      matchedServerDev = serverDevices.find(d => d.credentialId === localRec.credentialId) || null;
      if (!matchedServerDev && !fetchError) {
        // เครื่องนี้ถูกถอนสิทธิ์จากอีกเครื่องไปแล้ว -> ล้างแคชท้องถิ่น
        this.removeLocalRecord(user.userId);
        localRec = null;
      } else if (matchedServerDev) {
        localRec.allowPinUnlock = Boolean(matchedServerDev.allowPinUnlock);
        localRec.deviceName = matchedServerDev.deviceName || localRec.deviceName;
        this.saveLocalRecord(localRec);
      }
    }

    const esc = NEXUS.UI.escapeHtml;
    const canPin = NEXUS.RBAC && NEXUS.RBAC.canAccessApp('personal_pin');
    const inApp = this.isInAppBrowser();
    const defaultDevName = this.detectDeviceLabel();

    const bodyHtml = `
      <div style="display:flex;flex-direction:column;gap:14px;">
        ${inApp ? `
          <div class="bio-alert bio-alert-warn">
            <i data-lucide="alert-triangle" style="width:18px;height:18px;flex-shrink:0;"></i>
            <div>
              <strong>ตรวจพบเบราว์เซอร์ภายในแอป (เช่น LINE)</strong><br />
              <span class="text-xs">เบราว์เซอร์ในแอปมักบล็อกการสแกนนิ้ว/ใบหน้า แนะนำกดเมนูมุมขวาบนเลือก <strong>"เปิดในเบราว์เซอร์เริ่มต้น (Chrome / Safari)"</strong> ก่อนลงทะเบียนครับ</span>
            </div>
          </div>
        ` : ''}

        ${fetchError ? `
          <div class="bio-alert bio-alert-danger">
            <i data-lucide="alert-circle" style="width:18px;height:18px;flex-shrink:0;"></i>
            <span class="text-xs">${esc(fetchError)}</span>
          </div>
        ` : ''}

        <!-- การ์ดสถานะของเครื่องที่กำลังเปิดใช้งานอยู่ -->
        <section class="bio-device-hero ${localRec ? 'is-registered' : ''}">
          <div style="display:flex;align-items:flex-start;gap:12px;">
            <div class="bio-hero-icon ${localRec ? 'is-on' : ''}">
              <i data-lucide="fingerprint"></i>
            </div>
            <div style="flex:1;min-width:0;">
              <div style="display:flex;align-items:center;gap:8px;flex-wrap:wrap;">
                <strong style="font-size:0.98rem;">อุปกรณ์นี้ (${esc(this.detectPlatformLabel())})</strong>
                ${localRec
                  ? `<span class="badge badge-success">เปิดใช้งานแล้ว</span>`
                  : (this._isSupported
                    ? `<span class="badge badge-navy">พร้อมลงทะเบียน</span>`
                    : `<span class="badge badge-danger">ไม่รองรับเซ็นเซอร์</span>`)}
              </div>
              <p class="text-xs text-muted" style="margin:4px 0 0;line-height:1.45;">
                ${localRec
                  ? `ลงทะเบียนชื่อ "${esc(localRec.deviceName)}" — ใช้สแกนนิ้ว/ใบหน้า/Windows Hello เข้าแอป NEXUS ได้ทันทีโดยไม่ต้องพิมพ์รหัสผ่าน`
                  : 'ระบบใช้ WebAuthn ของตัวเครื่อง ไม่เคยส่งหรือเก็บรูปลายนิ้วมือ/ใบหน้าของคุณขึ้นคลาวด์ และยังคงรหัสผ่านเดิมไว้เป็นตัวสำรองเสมอ'}
              </p>
            </div>
          </div>

          ${!localRec ? `
            <div style="display:flex;flex-direction:column;gap:10px;margin-top:12px;padding-top:12px;border-top:1px dashed var(--border-color);">
              <div class="form-group">
                <label for="bioNewDeviceName">ตั้งชื่อเรียกอุปกรณ์นี้ (ช่วยแยกเครื่องเวลาจัดการ)</label>
                <input type="text" id="bioNewDeviceName" class="form-control" value="${esc(defaultDevName)}" maxlength="80" placeholder="เช่น มือถือหลัก หรือ โน้ตบุ๊กทำงาน" />
              </div>

              ${canPin ? `
                <label class="check-chip" style="justify-content:flex-start;">
                  <input type="checkbox" id="bioChkEnablePinOnReg" checked />
                  <span>เปิดใช้สแกนนิ้ว / ใบหน้า ปลดล็อก <strong>กระเป๋าเอกสารส่วนตัว (PIN Wallet)</strong> ด้วย</span>
                </label>
              ` : ''}

              <button type="button" id="btnBioRegisterNow" class="btn btn-primary" style="width:100%;justify-content:center;" ${!this._isSupported ? 'disabled' : ''}>
                <i data-lucide="fingerprint"></i> ลงทะเบียนสแกนลายนิ้วมือ / ใบหน้า บนเครื่องนี้
              </button>
            </div>
          ` : `
            <div style="display:flex;flex-direction:column;gap:10px;margin-top:12px;padding-top:12px;border-top:1px dashed var(--border-color);">
              ${canPin ? `
                <div style="display:flex;align-items:center;justify-content:space-between;gap:10px;padding:8px 10px;border-radius:var(--radius-sm);background:var(--bg-surface);border:1px solid var(--border-color);">
                  <div style="min-width:0;">
                    <div style="font-weight:600;font-size:0.86rem;">สแกนนิ้ว / ใบหน้า ปลดล็อกคลังลับ PIN</div>
                    <div class="text-xs text-muted">เปิดกระเป๋าเอกสารส่วนตัวบนเครื่องนี้แทนการกดรหัส 6 หลัก</div>
                  </div>
                  <label class="switch">
                    <input type="checkbox" id="bioTogglePinUnlock" ${localRec.allowPinUnlock ? 'checked' : ''} />
                    <span class="switch-slider"></span>
                  </label>
                </div>
              ` : ''}

              <div style="display:flex;justify-content:flex-end;gap:8px;flex-wrap:wrap;">
                <button type="button" id="btnBioTestScan" class="btn btn-outline btn-sm">
                  <i data-lucide="shield-check"></i> ทดสอบสแกนเครื่องนี้
                </button>
                <button type="button" id="btnBioRevokeCurrent" class="btn btn-danger btn-sm">
                  <i data-lucide="trash-2"></i> ยกเลิกบนเครื่องนี้
                </button>
              </div>
            </div>
          `}
        </section>

        <!-- รายการอุปกรณ์ทั้งหมดที่ลงทะเบียนในบัญชีนี้ (ถอนสิทธิ์เครื่องหายได้จากที่นี่) -->
        <section>
          <div style="display:flex;align-items:center;justify-content:space-between;margin-bottom:8px;">
            <strong class="text-sm">อุปกรณ์ทั้งหมดที่ผูกกับบัญชีนี้ (${serverDevices.length}/10)</strong>
            <span class="text-xs text-muted">หากเครื่องหาย กด "ถอนสิทธิ์" ได้ทันที</span>
          </div>

          ${serverDevices.length === 0 ? `
            <div class="empty-state" style="padding:18px 12px;">
              <p class="text-xs text-muted">ยังไม่มีอุปกรณ์ที่ลงทะเบียนสแกนลายนิ้วมือ/ใบหน้า</p>
            </div>
          ` : `
            <div class="checklist-list" style="margin-top:0;max-height:240px;overflow-y:auto;">
              ${serverDevices.map(dev => {
                const isCurrent = Boolean(localRec && localRec.credentialId === dev.credentialId);
                return `
                  <div class="checklist-item" style="align-items:center;gap:10px;">
                    <div style="min-width:0;flex:1;">
                      <div style="display:flex;align-items:center;gap:6px;flex-wrap:wrap;">
                        <span style="font-weight:600;font-size:0.88rem;">${esc(dev.deviceName)}</span>
                        ${isCurrent ? `<span class="badge badge-success" style="font-size:0.68rem;">เครื่องนี้</span>` : ''}
                        ${dev.allowPinUnlock ? `<span class="badge badge-maroon" style="font-size:0.68rem;">+PIN Wallet</span>` : ''}
                      </div>
                      <div class="text-xs text-muted" style="margin-top:2px;">
                        ${esc(dev.platform || 'Web')} • ใช้ล่าสุด: ${esc(NEXUS.UI.formatDateTimeTH(dev.lastUsedAt || dev.createdAt))}
                      </div>
                    </div>
                    <button
                      type="button"
                      class="btn btn-outline btn-sm"
                      data-bio-revoke="${esc(dev.deviceId)}"
                      data-bio-is-current="${isCurrent ? '1' : '0'}"
                      style="color:var(--danger);border-color:var(--border-strong);flex-shrink:0;"
                    >
                      ถอนสิทธิ์
                    </button>
                  </div>
                `;
              }).join('')}
            </div>
          `}
        </section>
      </div>
    `;

    const footerHtml = `
      <button type="button" class="btn btn-outline" onclick="NEXUS.UI.closeModal()">ปิดหน้าต่าง</button>
    `;

    NEXUS.UI.openModal('สแกนลายนิ้วมือ / ใบหน้า & อุปกรณ์', bodyHtml, footerHtml, { large: true });

    // ผูกเหตุการณ์ภายใน Modal
    const btnReg = document.getElementById('btnBioRegisterNow');
    if (btnReg) {
      btnReg.addEventListener('click', () => {
        const nameEl = document.getElementById('bioNewDeviceName');
        const pinChk = document.getElementById('bioChkEnablePinOnReg');
        this.registerCurrentDevice({
          deviceName: nameEl ? nameEl.value : '',
          enablePin: Boolean(pinChk && pinChk.checked)
        });
      });
    }

    const pinToggle = document.getElementById('bioTogglePinUnlock');
    if (pinToggle && localRec) {
      pinToggle.addEventListener('change', async () => {
        const wantEnable = pinToggle.checked;
        await this._togglePinUnlockForCurrentDevice(localRec, wantEnable, pinToggle);
      });
    }

    const btnTest = document.getElementById('btnBioTestScan');
    if (btnTest && localRec) {
      btnTest.addEventListener('click', () => this._testLocalScan(localRec));
    }

    const btnRevokeCur = document.getElementById('btnBioRevokeCurrent');
    if (btnRevokeCur && localRec) {
      btnRevokeCur.addEventListener('click', () => this._revokeDevice(localRec.deviceId, true, user.userId));
    }

    document.querySelectorAll('#globalModalBody [data-bio-revoke]').forEach(btn => {
      btn.addEventListener('click', () => {
        const devId = btn.getAttribute('data-bio-revoke');
        const isCur = btn.getAttribute('data-bio-is-current') === '1';
        this._revokeDevice(devId, isCur, user.userId);
      });
    });
  },

  async _togglePinUnlockForCurrentDevice(localRec, wantEnable, toggleEl) {
    try {
      if (wantEnable) {
        let pinToken = NEXUS.MOD_PIN ? NEXUS.MOD_PIN.getPinToken() : '';
        if (!pinToken) {
          pinToken = await this._promptPinForToken();
          if (!pinToken) {
            toggleEl.checked = false;
            return;
          }
        }
        NEXUS.UI.showLoading('กำลังเปิดสิทธิ์สแกนนิ้วปลดล็อก PIN Wallet...');
        await NEXUS.API.call('bio_enable_pin', {
          deviceId: localRec.deviceId,
          credentialId: localRec.credentialId,
          pinToken
        });
      } else {
        NEXUS.UI.showLoading('กำลังปิดสิทธิ์สแกนนิ้วปลดล็อก PIN Wallet...');
        await NEXUS.API.call('bio_disable_pin', {
          deviceId: localRec.deviceId,
          credentialId: localRec.credentialId
        });
      }

      localRec.allowPinUnlock = wantEnable;
      this.saveLocalRecord(localRec);
      this._haptic();
      NEXUS.UI.toast(
        wantEnable ? 'เปิดสแกนนิ้ว/ใบหน้าปลดล็อกคลังลับ PIN แล้ว' : 'ปิดสแกนนิ้ว/ใบหน้าปลดล็อกคลังลับ PIN แล้ว',
        'success'
      );
      if (NEXUS.STATE.activeTab === 'personal_pin' && NEXUS.MOD_PIN) {
        NEXUS.MOD_PIN.render();
      }
    } catch (err) {
      toggleEl.checked = !wantEnable;
      NEXUS.UI.toast(err.message || 'ปรับตั้งค่าสิทธิ์ปลดล็อก PIN ไม่สำเร็จ', 'error');
    } finally {
      NEXUS.UI.hideLoading();
    }
  },

  async _testLocalScan(localRec) {
    try {
      NEXUS.UI.showLoading('กรุณาสแกนลายนิ้วมือ / ใบหน้า เพื่อทดสอบ...');
      const chalRes = await NEXUS.API.call('bio_challenge', {});
      await navigator.credentials.get({
        publicKey: {
          challenge: this._base64ToUint8Array(chalRes.challenge),
          rpId: window.location.hostname,
          allowCredentials: [{ type: 'public-key', id: this._base64ToUint8Array(localRec.credentialId) }],
          userVerification: 'required',
          timeout: 60000
        }
      });
      this._haptic();
      NEXUS.UI.toast('ทดสอบสแกนลายนิ้วมือ/ใบหน้าผ่านเรียบร้อย พร้อมใช้งานครับ', 'success');
    } catch (err) {
      NEXUS.UI.toast(this._friendlyError(err), 'error');
    } finally {
      NEXUS.UI.hideLoading();
    }
  },

  async _revokeDevice(deviceId, isCurrent, userId) {
    if (!deviceId) return;
    try {
      NEXUS.UI.showLoading('กำลังถอนสิทธิ์อุปกรณ์...');
      await NEXUS.API.call('bio_revoke', { deviceId });
      if (isCurrent) {
        this.removeLocalRecord(userId);
        this.mountLoginButton();
      }
      NEXUS.UI.toast('ถอนสิทธิ์อุปกรณ์เรียบร้อยแล้ว', 'success');
      this.openManageModal();
      if (NEXUS.STATE.activeTab === 'personal_pin' && NEXUS.MOD_PIN) {
        NEXUS.MOD_PIN.render();
      }
    } catch (err) {
      NEXUS.UI.toast(err.message || 'ถอนสิทธิ์อุปกรณ์ไม่สำเร็จ', 'error');
    } finally {
      NEXUS.UI.hideLoading();
    }
  },

  async _promptPinForToken() {
    const raw = window.prompt('กรุณากรอกรหัส PIN คลังลับ (4–6 หลัก) เพื่อยืนยันการเปิดใช้สแกนนิ้วปลดล็อก:');
    const pin = String(raw || '').trim();
    if (!pin) return '';
    if (!/^\d{4,6}$/.test(pin)) {
      NEXUS.UI.toast('รหัส PIN ต้องเป็นตัวเลข 4–6 หลัก', 'error');
      return '';
    }

    NEXUS.UI.showLoading('กำลังตรวจสอบรหัส PIN...');
    try {
      const res = await NEXUS.API.call('wallet_pin_verify', { pin });
      if (NEXUS.MOD_PIN && res.pinToken) {
        NEXUS.MOD_PIN._pinToken = res.pinToken;
        NEXUS.MOD_PIN._pinExpiresAt = Date.now() + ((Number(res.expiresInMin) || 30) * 60 * 1000);
        NEXUS.MOD_PIN._hasPin = true;
      }
      return res.pinToken || '';
    } finally {
      NEXUS.UI.hideLoading();
    }
  },

  /* ==================== 7. เชื่อมเซสชันเข้าสู่แอปหลักหลังสแกนผ่าน ==================== */

  async _applyLoginSession(loginRes) {
    // 1. บันทึก Session Token ให้ตรงกับที่ 01_config_api.js ใช้งาน
    if (NEXUS.API && typeof NEXUS.API.setToken === 'function') {
      NEXUS.API.setToken(loginRes.token);
    } else {
      const cfgKey = (NEXUS.CONFIG && (NEXUS.CONFIG.TOKEN_KEY || (NEXUS.CONFIG.STORAGE && NEXUS.CONFIG.STORAGE.TOKEN))) || '';
      try {
        if (cfgKey) localStorage.setItem(cfgKey, loginRes.token);
        localStorage.setItem('nexus_token', loginRes.token);
        localStorage.setItem('nexus_auth_token', loginRes.token);
      } catch (e) {}
    }

    // 2. อัปเดตผู้ใช้ปัจจุบันใน State
    NEXUS.STATE.currentUser = loginRes.user;
    NEXUS.STATE.impersonatedUser = null;

    // 3. ปิดหน้า Login และแสดงโครงแอปหลัก
    if (NEXUS.AUTH && typeof NEXUS.AUTH._showApp === 'function') {
      NEXUS.AUTH._showApp();
    } else if (NEXUS.AUTH && typeof NEXUS.AUTH.showApp === 'function') {
      NEXUS.AUTH.showApp();
    } else {
      ['loginScreen', 'loginView', 'authScreen', 'authView', 'loginOverlay'].forEach(id => {
        const el = document.getElementById(id);
        if (el) el.classList.add('hidden');
      });
      ['appShell', 'appContainer', 'mainApp'].forEach(id => {
        const el = document.getElementById(id);
        if (el) el.classList.remove('hidden');
      });
    }

    // 4. เข้าสู่หน้าแรกพร้อม Local Cache + ซิงก์ข้อมูลเบื้องหลัง
    if (NEXUS.APP && typeof NEXUS.APP.onLoginSuccess === 'function') {
      await NEXUS.APP.onLoginSuccess();
    }
  },

  /* ==================== 8. Helpers (Base64 / ตรวจอุปกรณ์ / ข้อความแจ้งเตือน) ==================== */

  detectPlatformLabel() {
    const ua = String(navigator.userAgent || '');
    if (/Android/i.test(ua)) return 'Android';
    if (/iPhone/i.test(ua)) return 'iPhone';
    if (/iPad/i.test(ua)) return 'iPad';
    if (/Macintosh|Mac OS X/i.test(ua)) return 'macOS';
    if (/Windows/i.test(ua)) return 'Windows';
    if (/Linux/i.test(ua)) return 'Linux';
    return 'Web Browser';
  },

  detectDeviceLabel() {
    const ua = String(navigator.userAgent || '');
    const plat = this.detectPlatformLabel();
    let browser = 'Browser';
    if (/Edg\//i.test(ua)) browser = 'Edge';
    else if (/SamsungBrowser/i.test(ua)) browser = 'Samsung Internet';
    else if (/Chrome\//i.test(ua) && !/Edg\//i.test(ua)) browser = 'Chrome';
    else if (/Safari\//i.test(ua) && !/Chrome\//i.test(ua)) browser = 'Safari';
    else if (/Firefox\//i.test(ua)) browser = 'Firefox';
    return `${plat} (${browser})`;
  },

  _base64ToUint8Array(base64Str) {
    let b64 = String(base64Str || '').replace(/-/g, '+').replace(/_/g, '/');
    while (b64.length % 4 !== 0) b64 += '=';
    const bin = atob(b64);
    const bytes = new Uint8Array(bin.length);
    for (let i = 0; i < bin.length; i++) {
      bytes[i] = bin.charCodeAt(i);
    }
    return bytes;
  },

  _arrayBufferToBase64Url(buffer) {
    const bytes = new Uint8Array(buffer);
    let bin = '';
    for (let i = 0; i < bytes.length; i++) {
      bin += String.fromCharCode(bytes[i]);
    }
    return btoa(bin).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
  },

  _friendlyError(err) {
    const name = err && err.name ? String(err.name) : '';
    const msg = err && err.message ? String(err.message) : String(err || '');

    if (name === 'NotAllowedError') {
      return 'ยกเลิกการสแกน หรือหมดเวลายืนยันตัวตนบนอุปกรณ์';
    }
    if (name === 'InvalidStateError') {
      return 'อุปกรณ์นี้เคยลงทะเบียนไว้แล้ว กรุณาลองใหม่อีกครั้ง';
    }
    if (name === 'SecurityError') {
      return 'การสแกนนิ้ว/ใบหน้าต้องใช้งานบน HTTPS ผ่านเบราว์เซอร์หลัก (Chrome / Safari / Edge)';
    }
    if (name === 'NotSupportedError') {
      return 'อุปกรณ์หรือเบราว์เซอร์นี้ไม่รองรับการสแกนลายนิ้วมือ/ใบหน้า';
    }
    return msg || 'ยืนยันตัวตนด้วยอุปกรณ์ไม่สำเร็จ';
  },

  _haptic() {
    try { if (navigator.vibrate) navigator.vibrate(14); } catch (e) {}
  }
};

// เริ่มทำงานอัตโนมัติทันทีที่หน้าเว็บพร้อม
if (document.readyState === 'loading') {
  document.addEventListener('DOMContentLoaded', () => NEXUS.MOD_BIOMETRIC.init());
} else {
  NEXUS.MOD_BIOMETRIC.init();
}
