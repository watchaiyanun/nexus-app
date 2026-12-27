/**
 * js/07_mod_pin.js
 * โมดูลคลังลับส่วนตัว: กระเป๋าเอกสารส่วนตัว (Personal Document Wallet)
 * เชื่อมต่อ API หลังบ้าน 11_Service_PersonalWallet.gs:
 * wallet_pin_status, wallet_pin_set, wallet_pin_verify, wallet_list, wallet_save,
 * wallet_delete, wallet_get_image, wallet_ocr, wallet_share_list, wallet_share_revoke
 * และส่งต่อภาพ/สิทธิ์ไปยังสตูดิโอทำสำเนาถูกต้อง (js/20_tool_cert_copy.js)
 */
window.NEXUS = window.NEXUS || {};

NEXUS.MOD_PIN = {
  _pinToken: '',
  _pinExpiresAt: 0,
  _hasPin: null,            // null = ยังไม่ได้ตรวจ | true | false
  _pinBuffer: '',
  _activeTab: 'docs',       // 'docs' | 'shares'
  _items: [],
  _shares: [],
  _hasSignature: false,
  _loaded: false,
  _loading: false,
  _searchQuery: '',
  _filterType: 'all',
  _imageCache: {},          // { [docId]: { dataUrl, mimeType, fileName } } ล้างทันทีเมื่อล็อก
  _selectedUploadFile: null,
  _loadedForUserId: '',
  _keyBound: false,

  DOC_TYPES: [
    { key: 'id_card', label: 'บัตรประชาชน', icon: 'credit-card', color: '#1d4ed8', bg: 'var(--navy-100)' },
    { key: 'gov_card', label: 'บัตรข้าราชการ', icon: 'shield', color: '#0f2544', bg: 'var(--navy-100)' },
    { key: 'house_reg', label: 'ทะเบียนบ้าน', icon: 'home', color: '#0f766e', bg: 'var(--success-bg)' },
    { key: 'name_change', label: 'ใบเปลี่ยนชื่อ-สกุล', icon: 'file-signature', color: '#7c3aed', bg: 'var(--info-bg)' },
    { key: 'bookbank', label: 'หน้าสมุดบัญชี', icon: 'landmark', color: '#15803d', bg: 'var(--success-bg)' },
    { key: 'license', label: 'ใบขับขี่ / พาสปอร์ต', icon: 'car', color: '#b45309', bg: 'var(--gold-100)' },
    { key: 'other', label: 'เอกสารส่วนตัวอื่น', icon: 'file-lock-2', color: '#475569', bg: 'var(--bg-hover)' }
  ],

  /* ==================== 1. Public API & Security Lock ==================== */

  lock(silent = true) {
    this._pinToken = '';
    this._pinExpiresAt = 0;
    this._pinBuffer = '';
    this._items = [];
    this._shares = [];
    this._imageCache = {};
    this._selectedUploadFile = null;
    this._loaded = false;
    this._loading = false;
    if (!silent && NEXUS.UI && NEXUS.UI.toast) {
      NEXUS.UI.toast('ล็อกกระเป๋าเอกสารส่วนตัวเรียบร้อยแล้ว', 'info');
    }
  },

  isUnlocked() {
    if (!this._pinToken) return false;
    if (this._pinExpiresAt && Date.now() >= this._pinExpiresAt) {
      this.lock(true);
      return false;
    }
    return true;
  },

  getPinToken() {
    return this.isUnlocked() ? this._pinToken : '';
  },

  /**
   * เรียก API กลุ่ม wallet_* พร้อมแนบ pinToken และล็อกอัตโนมัติหากเซสชัน PIN หมดอายุ
   */
  async callApi(action, payload = {}) {
    const token = this.getPinToken();
    if (!token) {
      this.lock(true);
      if (NEXUS.STATE.activeTab === 'personal_pin') this.render();
      throw new Error('กรุณาปลดล็อกด้วยรหัส PIN ก่อนดำเนินการ');
    }

    try {
      return await NEXUS.API.call(action, Object.assign({}, payload, { pinToken: token }));
    } catch (err) {
      const msg = String(err && err.message ? err.message : err);
      if (msg.includes('PIN_REQUIRED')) {
        this.lock(true);
        NEXUS.UI.closeModal();
        NEXUS.UI.closePreview();
        if (NEXUS.STATE.activeTab === 'personal_pin') this.render();
        throw new Error(msg.replace(/^PIN_REQUIRED:\s*/i, '') || 'หมดเวลาปลดล็อก PIN กรุณากรอกรหัสใหม่');
      }
      throw err;
    }
  },

  /**
   * โหลดภาพต้นฉบับจาก Private Drive ผ่าน Proxy Base64 (พร้อมแคชในหน่วยความจำชั่วคราว)
   */
  async loadDocImage(docId, forceRefresh = false) {
    if (!docId) throw new Error('ไม่พบรหัสเอกสาร');
    if (!forceRefresh && this._imageCache[docId]) {
      return this._imageCache[docId];
    }
    const res = await this.callApi('wallet_get_image', { id: docId });
    const imgObj = {
      id: res.id || docId,
      dataUrl: res.dataUrl || '',
      mimeType: res.mimeType || 'image/jpeg',
      fileName: res.fileName || 'document.jpg'
    };
    this._imageCache[docId] = imgObj;
    return imgObj;
  },

  /**
   * เรียกเปิดสตูดิโอทำสำเนาถูกต้อง (เชื่อมต่อกับไฟล์ขั้นที่ 3: js/20_tool_cert_copy.js)
   */
  openCertCopyStudio(doc) {
    if (!doc) return;
    if (!doc.hasFile) {
      return NEXUS.UI.toast('เอกสารนี้ยังไม่มีรูปภาพแนบ กรุณากดแก้ไขเพื่ออัปโหลดรูปก่อน', 'warning');
    }
    if (String(doc.mimeType || '').toLowerCase() === 'application/pdf') {
      return NEXUS.UI.toast('สตูดิโอทำสำเนาถูกต้องรองรับไฟล์รูปภาพ (JPG, PNG, WebP) แนะนำอัปโหลดภาพถ่าย/สแกนของเอกสาร', 'warning');
    }
    if (NEXUS.TOOLS && NEXUS.TOOLS.cert_copy && typeof NEXUS.TOOLS.cert_copy.open === 'function') {
      NEXUS.TOOLS.cert_copy.open(doc);
      return;
    }
    NEXUS.UI.toast('พร้อมเชื่อมต่อสตูดิโอทำสำเนาถูกต้อง — ติดตั้งไฟล์ขั้นที่ 3 (js/20_tool_cert_copy.js) เพื่อใช้งานส่วนนี้', 'info');
  },

  async refreshShares(silent = true) {
    if (!this.isUnlocked()) return;
    try {
      const res = await this.callApi('wallet_share_list');
      this._shares = Array.isArray(res.shares) ? res.shares : [];
      if (NEXUS.STATE.activeTab === 'personal_pin' && this.isUnlocked()) {
        this.render();
      }
    } catch (err) {
      if (!silent) NEXUS.UI.toast(err.message || 'โหลดรายการลิงก์แชร์ไม่สำเร็จ', 'error');
    }
  },

  /* ==================== 2. Render หลัก ==================== */

  render(container) {
    const el = container || document.getElementById('mainContent');
    if (!el) return;

    this._bindKeyboardOnce();

    // ป้องกันการเข้าถึงเอกสารส่วนตัวในโหมดจำลองมุมมองผู้ใช้ (PDPA)
    if (NEXUS.AUTH && NEXUS.AUTH.isImpersonating()) {
      el.innerHTML = `
        <div class="empty-state" style="max-width:520px;margin:24px auto;">
          <i data-lucide="shield-alert" style="color:var(--maroon-700);width:44px;height:44px;"></i>
          <h3 style="margin:10px 0 6px;">ปิดกั้นการเข้าถึงในโหมดจำลองมุมมอง</h3>
          <p class="text-sm text-muted" style="margin-bottom:16px;">
            กระเป๋าเอกสารส่วนตัว (PIN Wallet) อนุญาตให้เปิดดูได้เฉพาะเจ้าของบัญชีตัวจริงเท่านั้น เพื่อความปลอดภัยของข้อมูลส่วนบุคคล (PDPA)
          </p>
          <button type="button" class="btn btn-primary btn-sm" onclick="NEXUS.AUTH.stopImpersonate()">
            <i data-lucide="arrow-left"></i> กลับสู่มุมมองปกติ
          </button>
        </div>
      `;
      if (window.lucide) window.lucide.createIcons({ nodes: [el] });
      return;
    }

    const activeUser = NEXUS.AUTH.getRealUser();
    const uid = activeUser ? activeUser.userId : '';
    if (this._loadedForUserId && this._loadedForUserId !== uid) {
      this.lock(true);
      this._hasPin = null;
    }
    this._loadedForUserId = uid;

    // 1. ยังไม่ได้ตรวจว่าบัญชีนี้ตั้ง PIN แล้วหรือยัง
    if (this._hasPin === null) {
      el.innerHTML = `
        <div class="empty-state">
          <div class="spinner" style="margin:0 auto 12px;"></div>
          <p>กำลังตรวจสอบสถานะความปลอดภัย PIN Wallet...</p>
        </div>
      `;
      this._checkPinStatus();
      return;
    }

    // 2. ยังไม่ได้ตั้ง PIN -> แสดงหน้าตั้งรหัส PIN ครั้งแรก
    if (this._hasPin === false) {
      this._renderPinSetupScreen(el);
      if (window.lucide) window.lucide.createIcons({ nodes: [el] });
      return;
    }

    // 3. ตั้ง PIN แล้ว แต่ยังไม่ได้ปลดล็อก -> แสดงหน้า Keypad กรอก PIN
    if (!this.isUnlocked()) {
      this._renderPinUnlockScreen(el);
      if (window.lucide) window.lucide.createIcons({ nodes: [el] });
      return;
    }

    // 4. ปลดล็อกแล้ว แต่ยังไม่ได้โหลดรายการเอกสาร
    if (!this._loaded && !this._loading) {
      el.innerHTML = `
        <div class="empty-state">
          <div class="spinner" style="margin:0 auto 12px;"></div>
          <p>กำลังเปิดกระเป๋าเอกสารส่วนตัว...</p>
        </div>
      `;
      this.loadWalletData(true);
      return;
    }

    // 5. แสดงหน้ากระเป๋าเอกสารส่วนตัวเต็มรูปแบบ
    this._renderWalletDashboard(el);
    if (window.lucide) window.lucide.createIcons({ nodes: [el] });
  },

  /* ==================== 3. หน้าตั้งรหัส PIN & หน้าปลดล็อก PIN Keypad ==================== */

  async _checkPinStatus() {
    try {
      const res = await NEXUS.API.call('wallet_pin_status');
      this._hasPin = Boolean(res && res.hasPin);
    } catch (err) {
      this._hasPin = null;
      const el = document.getElementById('mainContent');
      if (el && NEXUS.STATE.activeTab === 'personal_pin') {
        el.innerHTML = `
          <div class="empty-state">
            <i data-lucide="alert-triangle" style="color:var(--danger);"></i>
            <h3 style="margin:8px 0 6px;">เชื่อมต่อระบบกระเป๋าเอกสารส่วนตัวไม่สำเร็จ</h3>
            <p class="text-sm text-muted" style="margin-bottom:14px;">${NEXUS.UI.escapeHtml(err.message || 'ตรวจสอบไฟล์ 11_Service_PersonalWallet.gs และการ Deploy')}</p>
            <button type="button" class="btn btn-outline btn-sm" id="btnWalletRetryStatus">
              <i data-lucide="refresh-cw"></i> ลองใหม่
            </button>
          </div>
        `;
        const btn = el.querySelector('#btnWalletRetryStatus');
        if (btn) btn.addEventListener('click', () => this.render());
        if (window.lucide) window.lucide.createIcons({ nodes: [el] });
      }
      return;
    }

    if (NEXUS.STATE.activeTab === 'personal_pin') {
      this.render();
    }
  },

  _renderPinSetupScreen(el) {
    el.innerHTML = `
      <div class="card" style="max-width:440px;margin:20px auto;padding:24px;border-top:4px solid var(--maroon-700);">
        <div style="text-align:center;margin-bottom:18px;">
          <div class="vault-type-icon" style="width:56px;height:56px;border-radius:16px;background:linear-gradient(135deg,#7f1d1d,#450a0a);color:#fff;margin:0 auto 12px;">
            <i data-lucide="lock-keyhole" style="width:26px;height:26px;"></i>
          </div>
          <h3 style="margin:0 0 6px;">ตั้งรหัส PIN กระเป๋าเอกสารส่วนตัว</h3>
          <p class="text-xs text-muted">
            ใช้สำหรับปกป้องบัตรประชาชน บัตรข้าราชการ ทะเบียนบ้าน และหน้าสมุดบัญชี (เก็บไฟล์แบบส่วนตัว 100% บน Google Drive)
          </p>
        </div>

        <form id="walletPinSetupForm" class="auth-form" autocomplete="off">
          <div class="form-group">
            <label for="wpNewPin">กำหนดรหัส PIN (ตัวเลข 4 ถึง 6 หลัก)</label>
            <input
              type="password"
              id="wpNewPin"
              inputmode="numeric"
              maxlength="6"
              pattern="[0-9]{4,6}"
              placeholder="กรอกตัวเลข 4–6 หลัก"
              style="text-align:center;font-size:1.3rem;letter-spacing:0.35em;"
              required
            />
          </div>

          <div class="form-group">
            <label for="wpConfirmPin">ยืนยันรหัส PIN อีกครั้ง</label>
            <input
              type="password"
              id="wpConfirmPin"
              inputmode="numeric"
              maxlength="6"
              pattern="[0-9]{4,6}"
              placeholder="กรอกตัวเลขซ้ำอีกครั้ง"
              style="text-align:center;font-size:1.3rem;letter-spacing:0.35em;"
              required
            />
          </div>

          <button type="submit" class="btn btn-primary" style="width:100%;justify-content:center;margin-top:6px;">
            <i data-lucide="shield-check"></i> บันทึกรหัส PIN และเปิดใช้งาน
          </button>
        </form>
      </div>
    `;

    const form = el.querySelector('#walletPinSetupForm');
    if (form) {
      form.addEventListener('submit', async (e) => {
        e.preventDefault();
        const p1 = (el.querySelector('#wpNewPin').value || '').trim();
        const p2 = (el.querySelector('#wpConfirmPin').value || '').trim();

        if (!/^\d{4,6}$/.test(p1)) {
          return NEXUS.UI.toast('รหัส PIN ต้องเป็นตัวเลข 4 ถึง 6 หลัก', 'error');
        }
        if (p1 !== p2) {
          return NEXUS.UI.toast('รหัส PIN ทั้ง 2 ช่องไม่ตรงกัน', 'error');
        }

        try {
          NEXUS.UI.showLoading('กำลังเข้ารหัสและตั้งค่า PIN...');
          const res = await NEXUS.API.call('wallet_pin_set', { newPin: p1 });
          this._hasPin = true;
          this._pinToken = res.pinToken || '';
          this._pinExpiresAt = Date.now() + ((Number(res.expiresInMin) || 30) * 60 * 1000);
          this._loaded = false;
          NEXUS.UI.toast('ตั้งรหัส PIN เรียบร้อยแล้ว', 'success');
          this.render();
        } catch (err) {
          NEXUS.UI.toast(err.message || 'ตั้งรหัส PIN ไม่สำเร็จ', 'error');
        } finally {
          NEXUS.UI.hideLoading();
        }
      });
    }
  },

  _renderPinUnlockScreen(el) {
    const len = this._pinBuffer.length;
    const dotsHtml = Array.from({ length: 6 }, (_, i) => {
      const filled = i < len;
      return `
        <span style="width:14px;height:14px;border-radius:99px;border:2px solid ${filled ? 'var(--maroon-700)' : 'var(--border-strong)'};background:${filled ? 'var(--maroon-700)' : 'transparent'};transition:all 0.14s ease;"></span>
      `;
    }).join('');

    const keys = ['1', '2', '3', '4', '5', '6', '7', '8', '9', 'clear', '0', 'back'];

    el.innerHTML = `
      <div class="card" style="max-width:400px;margin:16px auto;padding:24px 20px;border-top:4px solid var(--maroon-700);text-align:center;">
        <div class="vault-type-icon" style="width:54px;height:54px;border-radius:16px;background:linear-gradient(135deg,#7f1d1d,#450a0a);color:#fff;margin:0 auto 10px;">
          <i data-lucide="lock-keyhole" style="width:24px;height:24px;"></i>
        </div>
        <h3 style="margin:0 0 4px;">กระเป๋าเอกสารส่วนตัว (PIN Wallet)</h3>
        <p class="text-xs text-muted" style="margin-bottom:16px;">
          กรอกรหัส PIN 4–6 หลักเพื่อเข้าถึงเอกสารส่วนบุคคล (กดปุ่มด้านล่างหรือพิมพ์จากคีย์บอร์ด)
        </p>

        <div id="wpPinDots" style="display:flex;align-items:center;justify-content:center;gap:12px;height:36px;margin-bottom:16px;">
          ${dotsHtml}
        </div>

        <div style="display:grid;grid-template-columns:repeat(3,minmax(0,1fr));gap:10px;max-width:270px;margin:0 auto 16px;">
          ${keys.map(k => {
            if (k === 'clear') {
              return `
                <button type="button" class="btn btn-outline" data-pin-key="clear" style="height:52px;justify-content:center;font-size:0.82rem;border-radius:14px;">
                  ล้าง
                </button>
              `;
            }
            if (k === 'back') {
              return `
                <button type="button" class="btn btn-outline" data-pin-key="back" style="height:52px;justify-content:center;border-radius:14px;" title="ลบทีละหลัก">
                  <i data-lucide="delete"></i>
                </button>
              `;
            }
            return `
              <button type="button" class="btn btn-outline" data-pin-key="${k}" style="height:52px;justify-content:center;font-size:1.25rem;font-weight:700;border-radius:14px;">
                ${k}
              </button>
            `;
          }).join('')}
        </div>

        <button
          type="button"
          id="btnWalletUnlock"
          class="btn btn-primary"
          style="width:100%;max-width:270px;justify-content:center;height:44px;"
          ${len < 4 ? 'disabled' : ''}
        >
          <i data-lucide="unlock"></i> ปลดล็อกกระเป๋าเอกสาร
        </button>

        <p class="text-xs text-muted" style="margin-top:12px;">
          ปลดล็อกครั้งละ 30 นาที • กด Enter เพื่อยืนยันได้ทันที
        </p>
      </div>
    `;

    el.querySelectorAll('[data-pin-key]').forEach(btn => {
      btn.addEventListener('click', () => {
        const k = btn.getAttribute('data-pin-key');
        this._handlePinKeyInput(k);
      });
    });

    const btnUnlock = el.querySelector('#btnWalletUnlock');
    if (btnUnlock) {
      btnUnlock.addEventListener('click', () => this._submitUnlockPin());
    }
  },

  _handlePinKeyInput(key) {
    if (key === 'clear') {
      this._pinBuffer = '';
    } else if (key === 'back') {
      this._pinBuffer = this._pinBuffer.slice(0, -1);
    } else if (/^\d$/.test(key) && this._pinBuffer.length < 6) {
      this._pinBuffer += key;
    }

    const dotsWrap = document.getElementById('wpPinDots');
    if (dotsWrap) {
      const len = this._pinBuffer.length;
      dotsWrap.innerHTML = Array.from({ length: 6 }, (_, i) => {
        const filled = i < len;
        return `<span style="width:14px;height:14px;border-radius:99px;border:2px solid ${filled ? 'var(--maroon-700)' : 'var(--border-strong)'};background:${filled ? 'var(--maroon-700)' : 'transparent'};transition:all 0.14s ease;"></span>`;
      }).join('');
    }

    const btnUnlock = document.getElementById('btnWalletUnlock');
    if (btnUnlock) btnUnlock.disabled = this._pinBuffer.length < 4;
  },

  async _submitUnlockPin() {
    if (this._pinBuffer.length < 4) return;
    const pin = this._pinBuffer;

    try {
      NEXUS.UI.showLoading('กำลังตรวจสอบรหัส PIN...');
      const res = await NEXUS.API.call('wallet_pin_verify', { pin });
      this._pinToken = res.pinToken || '';
      this._pinExpiresAt = Date.now() + ((Number(res.expiresInMin) || 30) * 60 * 1000);
      this._pinBuffer = '';
      this._loaded = false;
      NEXUS.UI.toast('ปลดล็อกกระเป๋าเอกสารส่วนตัวแล้ว', 'success');
      this.render();
    } catch (err) {
      this._pinBuffer = '';
      this._handlePinKeyInput('clear');
      NEXUS.UI.toast(err.message || 'รหัส PIN ไม่ถูกต้อง', 'error');
    } finally {
      NEXUS.UI.hideLoading();
    }
  },

  _bindKeyboardOnce() {
    if (this._keyBound) return;
    this._keyBound = true;

    document.addEventListener('keydown', (e) => {
      if (NEXUS.STATE.activeTab !== 'personal_pin') return;
      if (this._hasPin !== true || this.isUnlocked()) return;

      // ไม่ดักคีย์บอร์ดเมื่อมี Modal / Spotlight เปิดอยู่ หรือกำลังพิมพ์ในช่องอื่น
      const sp = document.getElementById('nexusSpotlightBackdrop');
      const md = document.getElementById('globalModalBackdrop');
      if ((sp && !sp.classList.contains('hidden')) || (md && !md.classList.contains('hidden'))) return;
      const tag = document.activeElement ? document.activeElement.tagName : '';
      if (tag === 'INPUT' || tag === 'TEXTAREA' || tag === 'SELECT') return;

      if (/^\d$/.test(e.key)) {
        e.preventDefault();
        this._handlePinKeyInput(e.key);
      } else if (e.key === 'Backspace') {
        e.preventDefault();
        this._handlePinKeyInput('back');
      } else if (e.key === 'Enter' && this._pinBuffer.length >= 4) {
        e.preventDefault();
        this._submitUnlockPin();
      }
    });
  },

  /* ==================== 4. โหลดข้อมูลและแสดงหน้ากระเป๋าเอกสารส่วนตัว ==================== */

  async loadWalletData(silent = false) {
    if (this._loading || !this.isUnlocked()) return;
    this._loading = true;

    try {
      if (!silent) NEXUS.UI.showLoading('กำลังโหลดเอกสารส่วนตัวและลิงก์แชร์...');
      const [docRes, shareRes] = await Promise.all([
        this.callApi('wallet_list'),
        this.callApi('wallet_share_list').catch(() => ({ shares: [] }))
      ]);

      this._items = Array.isArray(docRes.items) ? docRes.items : [];
      this._hasSignature = Boolean(docRes.hasSignature);
      this._shares = Array.isArray(shareRes.shares) ? shareRes.shares : [];
      this._loaded = true;

      if (!silent) NEXUS.UI.toast(`อัปเดตกระเป๋าเอกสารแล้ว (${this._items.length} รายการ)`, 'success');
    } catch (err) {
      this._loaded = true;
      if (!silent) NEXUS.UI.toast(err.message || 'โหลดกระเป๋าเอกสารไม่สำเร็จ', 'error');
    } finally {
      this._loading = false;
      if (!silent) NEXUS.UI.hideLoading();
      if (NEXUS.STATE.activeTab === 'personal_pin') this.render();
    }
  },

  _renderWalletDashboard(el) {
    const esc = NEXUS.UI.escapeHtml;
    const expiryAlerts = this._getExpiryAlerts();
    const remainMin = Math.max(1, Math.ceil((this._pinExpiresAt - Date.now()) / 60000));

    el.innerHTML = `
      <div class="section-header">
        <div class="section-title">
          <i data-lucide="wallet-cards" style="color:var(--maroon-700);"></i>
          <span>กระเป๋าเอกสารส่วนตัว (PIN Wallet)</span>
          <span class="badge badge-maroon">${this._items.length} เอกสาร</span>
          <span class="badge badge-muted" title="เวลาปลดล็อกคงเหลือ">
            <i data-lucide="shield-check" style="width:12px;height:12px;"></i> ~${remainMin} นาที
          </span>
        </div>

        <div class="section-actions">
          <button type="button" id="btnWalletSync" class="btn btn-outline btn-sm">
            <i data-lucide="refresh-cw"></i> ซิงก์
          </button>
          <button type="button" id="btnWalletChangePin" class="btn btn-outline btn-sm">
            <i data-lucide="key-round"></i> เปลี่ยน PIN
          </button>
          <button type="button" id="btnWalletLockNow" class="btn btn-outline btn-sm" style="color:var(--maroon-700);border-color:var(--maroon-700);">
            <i data-lucide="lock"></i> ล็อกทันที
          </button>
          <button type="button" id="btnWalletAddDoc" class="btn btn-primary btn-sm">
            <i data-lucide="plus"></i> เพิ่มเอกสารส่วนตัว
          </button>
        </div>
      </div>

      <!-- แถบแจ้งเตือนบัตรหมดอายุ / ใกล้หมดอายุ -->
      ${expiryAlerts.length > 0 ? `
        <div class="card" style="margin-bottom:14px;padding:12px 14px;border-left:4px solid var(--gold-500);background:var(--gold-50);">
          <div style="font-weight:700;font-size:0.86rem;color:var(--gold-600);margin-bottom:4px;display:flex;align-items:center;gap:6px;">
            <i data-lucide="alert-triangle" style="width:16px;height:16px;"></i>
            <span>แจ้งเตือนวันหมดอายุเอกสาร (${expiryAlerts.length} รายการ)</span>
          </div>
          <div style="display:flex;flex-wrap:wrap;gap:6px;">
            ${expiryAlerts.map(a => `
              <button type="button" class="badge ${a.daysLeft < 0 ? 'badge-danger' : 'badge-warning'}" data-wd-open="${esc(a.doc.id)}" style="cursor:pointer;border:none;">
                ${esc(a.doc.title)}: ${a.daysLeft < 0 ? 'หมดอายุแล้ว ' + Math.abs(a.daysLeft) + ' วัน' : (a.daysLeft === 0 ? 'หมดอายุวันนี้' : 'เหลือ ' + a.daysLeft + ' วัน')}
              </button>
            `).join('')}
          </div>
        </div>
      ` : ''}

      <!-- แท็บสลับ เอกสารส่วนตัว / ลิงก์แชร์ชั่วคราว -->
      <div class="card" style="padding:12px 14px;margin-bottom:16px;">
        <div style="display:flex;align-items:center;justify-content:space-between;flex-wrap:wrap;gap:10px;">
          <div class="tabs-bar" id="walletSubTabs">
            <button type="button" class="tab-btn ${this._activeTab === 'docs' ? 'active' : ''}" data-w-tab="docs">
              <i data-lucide="credit-card"></i> เอกสารของฉัน (${this._items.length})
            </button>
            <button type="button" class="tab-btn ${this._activeTab === 'shares' ? 'active' : ''}" data-w-tab="shares">
              <i data-lucide="share-2"></i> ลิงก์แชร์ชั่วคราว (${this._shares.length})
            </button>
          </div>

          <span class="text-xs text-muted">
            ไฟล์ต้นฉบับเก็บแบบส่วนตัว (Private) • ${this._hasSignature ? '✅ บันทึกลายเซ็นไว้แล้ว' : 'ยังไม่ได้บันทึกลายเซ็น'}
          </span>
        </div>

        ${this._activeTab === 'docs' ? `
          <div style="margin-top:12px;display:flex;flex-direction:column;gap:10px;">
            <div class="input-with-icon">
              <i data-lucide="search"></i>
              <input
                type="search"
                id="walletSearchInput"
                class="form-control"
                value="${esc(this._searchQuery)}"
                placeholder="ค้นหาชื่อเอกสาร, เลข 13 หลัก, เลขบัญชี, ธนาคาร, ที่อยู่ หรือข้อความ OCR..."
              />
            </div>

            <div class="filter-pills" id="walletTypePills" style="margin-bottom:0;">
              <button type="button" class="filter-pill ${this._filterType === 'all' ? 'active' : ''}" data-w-type="all">
                ทั้งหมด (${this._items.length})
              </button>
              ${this.DOC_TYPES.map(t => {
                const cnt = this._items.filter(x => x.docType === t.key).length;
                return `
                  <button type="button" class="filter-pill ${this._filterType === t.key ? 'active' : ''}" data-w-type="${t.key}">
                    ${esc(t.label)} (${cnt})
                  </button>
                `;
              }).join('')}
            </div>
          </div>
        ` : ''}
      </div>

      <div id="walletTabBody">
        ${this._activeTab === 'docs' ? this._renderDocsGridHtml() : this._renderSharesTabHtml()}
      </div>
    `;

    this._bindDashboardEvents(el);
    this._bindBodyEvents(el);
  },

  /* ==================== 5. การ์ดกระเป๋าเอกสาร + ชิปคัดลอก 1 คลิก ==================== */

  _renderDocsGridHtml() {
    const esc = NEXUS.UI.escapeHtml;
    const list = this._getFilteredDocs();

    if (list.length === 0) {
      const hasFilter = Boolean(this._searchQuery || this._filterType !== 'all');
      return `
        <div class="empty-state">
          <i data-lucide="wallet-cards" style="color:var(--maroon-700);"></i>
          <h3 style="margin-bottom:6px;">
            ${this._items.length === 0 ? 'กระเป๋าเอกสารส่วนตัวของคุณยังว่างอยู่' : 'ไม่พบเอกสารที่ตรงกับคำค้นหา'}
          </h3>
          <p class="text-sm text-muted" style="margin-bottom:16px;">
            ${this._items.length === 0
              ? 'เก็บรูปบัตรประชาชน บัตรข้าราชการ ทะเบียนบ้าน ใบเปลี่ยนชื่อ และหน้าสมุดบัญชี เพื่อคัดลอกข้อมูล 1 คลิก ถอดข้อความ OCR และทำสำเนาถูกต้องพร้อมแชร์ QR หมดอายุอัตโนมัติ'
              : 'ลองล้างตัวกรองหรือเปลี่ยนคำค้นหาใหม่'}
          </p>
          <div style="display:flex;justify-content:center;gap:8px;flex-wrap:wrap;">
            ${hasFilter ? `<button type="button" id="btnWalletResetFilter" class="btn btn-outline btn-sm">ล้างตัวกรอง</button>` : ''}
            <button type="button" id="btnWalletEmptyAdd" class="btn btn-primary btn-sm">
              <i data-lucide="plus"></i> เพิ่มเอกสารส่วนตัวแรก
            </button>
          </div>
        </div>
      `;
    }

    return `
      <div class="vault-grid">
        ${list.map(doc => {
          const meta = this._getTypeMeta(doc.docType);
          const expInfo = this._getExpiryStatus(doc.expiryDate);
          const copyChips = this._buildQuickCopyChips(doc);

          return `
            <article class="vault-card card-interactive" data-wd-open="${esc(doc.id)}" style="border-top:4px solid ${meta.color};">
              <div class="vault-card-head">
                <div class="vault-type-icon" style="background:${meta.bg};color:${meta.color};">
                  <i data-lucide="${meta.icon}"></i>
                </div>
                <div style="flex:1;min-width:0;">
                  <div class="vault-card-title">${esc(doc.title)}</div>
                  <div class="text-xs text-muted" style="margin-top:2px;display:flex;align-items:center;gap:6px;flex-wrap:wrap;">
                    <span>${esc(meta.label)}</span>
                    ${doc.hasFile ? `<span class="badge badge-success" style="font-size:0.68rem;">มีรูปต้นฉบับ</span>` : `<span class="badge badge-muted" style="font-size:0.68rem;">เฉพาะข้อมูล</span>`}
                  </div>
                </div>
                ${expInfo ? `<span class="badge ${expInfo.cls}" style="flex-shrink:0;">${esc(expInfo.label)}</span>` : ''}
              </div>

              <!-- ชิปคัดลอกข้อมูลสำคัญ 1 คลิก -->
              ${copyChips.length > 0 ? `
                <div style="display:flex;flex-wrap:wrap;gap:6px;margin:4px 0;">
                  ${copyChips.map(ch => `
                    <button
                      type="button"
                      class="check-chip"
                      data-wd-copy-val="${esc(ch.copyValue)}"
                      data-wd-copy-lbl="${esc(ch.toastLabel)}"
                      title="คลิกเพื่อคัดลอก ${esc(ch.toastLabel)}"
                      style="padding:4px 9px;font-size:0.76rem;cursor:pointer;max-width:100%;"
                    >
                      <i data-lucide="copy" style="width:12px;height:12px;color:${meta.color};flex-shrink:0;"></i>
                      <span style="white-space:nowrap;overflow:hidden;text-overflow:ellipsis;max-width:210px;">
                        <strong>${esc(ch.shortLabel)}:</strong> ${esc(ch.displayValue)}
                      </span>
                    </button>
                  `).join('')}
                </div>
              ` : `
                <p class="text-xs text-muted" style="margin:4px 0;">
                  ${doc.ocrText ? 'มีข้อความ OCR ที่ถอดไว้แล้ว — คลิกการ์ดเพื่อเปิดดูหรือคัดลอก' : 'คลิกการ์ดเพื่อดูรูปต้นฉบับ หรือกดปุ่ม OCR เพื่อถอดข้อความ'}
                </p>
              `}

              <div class="vault-card-foot" style="gap:6px;flex-wrap:wrap;">
                <button
                  type="button"
                  class="btn btn-primary btn-sm"
                  data-wd-cert="${esc(doc.id)}"
                  ${!doc.hasFile ? 'disabled title="อัปโหลดรูปภาพก่อนทำสำเนาถูกต้อง"' : ''}
                >
                  <i data-lucide="stamp"></i> ทำสำเนาถูกต้อง
                </button>

                <div style="display:flex;align-items:center;gap:4px;">
                  ${doc.hasFile ? `
                    <button type="button" class="btn-icon-sm" data-wd-ocr="${esc(doc.id)}" title="ถอดข้อความจากรูป (Thai OCR)">
                      <i data-lucide="scan-text"></i>
                    </button>
                  ` : ''}
                  <button type="button" class="btn-icon-sm" data-wd-edit="${esc(doc.id)}" title="แก้ไขข้อมูล/เปลี่ยนรูป">
                    <i data-lucide="pencil"></i>
                  </button>
                  <button type="button" class="btn-icon-sm" data-wd-del="${esc(doc.id)}" title="ลบเอกสาร" style="color:var(--danger);">
                    <i data-lucide="trash-2"></i>
                  </button>
                </div>
              </div>
            </article>
          `;
        }).join('')}
      </div>
    `;
  },

  _buildQuickCopyChips(doc) {
    const chips = [];
    if (doc.idNumber) {
      chips.push({
        shortLabel: 'เลขประจำตัว',
        displayValue: doc.idNumber,
        copyValue: doc.idNumber,
        toastLabel: 'เลขประจำตัว'
      });
    }
    if (doc.accountNo) {
      const bankShort = doc.bankName ? doc.bankName.split('(')[0].trim() : 'บัญชี';
      chips.push({
        shortLabel: bankShort,
        displayValue: doc.accountNo,
        copyValue: doc.accountNo,
        toastLabel: 'เลขที่บัญชีธนาคาร'
      });
    }
    if (doc.holderName) {
      chips.push({
        shortLabel: 'ชื่อ',
        displayValue: doc.holderName,
        copyValue: doc.holderName,
        toastLabel: 'ชื่อ-สกุล'
      });
    }
    if (doc.address) {
      chips.push({
        shortLabel: 'ที่อยู่',
        displayValue: doc.address.length > 26 ? doc.address.slice(0, 26) + '…' : doc.address,
        copyValue: doc.address,
        toastLabel: 'ที่อยู่'
      });
    }
    return chips;
  },

  /* ==================== 6. แท็บจัดการลิงก์แชร์ชั่วคราว (Safe Shares) ==================== */

  _renderSharesTabHtml() {
    const esc = NEXUS.UI.escapeHtml;
    if (this._shares.length === 0) {
      return `
        <div class="empty-state">
          <i data-lucide="share-2" style="color:var(--navy-700);"></i>
          <h3 style="margin-bottom:6px;">ไม่มีลิงก์แชร์เอกสารที่กำลังเปิดใช้งานอยู่</h3>
          <p class="text-sm text-muted">
            ลิงก์แชร์จะถูกสร้างจากหน้า <strong>"ทำสำเนาถูกต้อง"</strong> เฉพาะภาพที่คาดลายน้ำระบุวัตถุประสงค์แล้วเท่านั้น และจะลบไฟล์อัตโนมัติเมื่อครบเวลาที่กำหนด
          </p>
        </div>
      `;
    }

    return `
      <div class="vault-grid">
        ${this._shares.map(sh => {
          const remainText = this._formatTimeRemaining(sh.expiresAt);
          return `
            <article class="vault-card" style="border-top:4px solid var(--gold-500);">
              <div class="vault-card-head">
                <div class="vault-type-icon" style="background:var(--gold-100);color:var(--gold-600);">
                  <i data-lucide="link-2"></i>
                </div>
                <div style="flex:1;min-width:0;">
                  <div class="vault-card-title">${esc(sh.docTitle)}</div>
                  <div class="text-xs text-muted" style="margin-top:2px;">วัตถุประสงค์: ${esc(sh.purpose || '-')}</div>
                </div>
                <span class="badge badge-warning" style="flex-shrink:0;">${esc(remainText)}</span>
              </div>

              <div style="padding:8px 10px;border-radius:var(--radius-sm);background:var(--bg-subtle);border:1px solid var(--border-color);font-size:0.76rem;font-family:monospace;word-break:break-all;color:var(--text-secondary);">
                ${esc(sh.previewUrl)}
              </div>

              <div class="text-xs text-muted">
                สร้างเมื่อ: ${esc(NEXUS.UI.formatDateTimeTH(sh.createdAt))} • หมดอายุ: ${esc(NEXUS.UI.formatDateTimeTH(sh.expiresAt))}
              </div>

              <div class="vault-card-foot" style="gap:6px;flex-wrap:wrap;">
                <div style="display:flex;gap:6px;flex-wrap:wrap;">
                  <button type="button" class="btn btn-primary btn-sm" data-sh-copy="${esc(sh.previewUrl)}">
                    <i data-lucide="copy"></i> คัดลอกลิงก์
                  </button>
                  <button type="button" class="btn btn-outline btn-sm" data-sh-qr="${esc(sh.shareId)}">
                    <i data-lucide="qr-code"></i> QR Code
                  </button>
                </div>

                <button type="button" class="btn btn-danger btn-sm" data-sh-revoke="${esc(sh.shareId)}">
                  <i data-lucide="shield-off"></i> ยกเลิกทันที
                </button>
              </div>
            </article>
          `;
        }).join('')}
      </div>
    `;
  },

  openShareQrModal(shareObj) {
    if (!shareObj || !shareObj.previewUrl) return;
    const esc = NEXUS.UI.escapeHtml;
    const remainText = this._formatTimeRemaining(shareObj.expiresAt);

    const bodyHtml = `
      <div style="text-align:center;display:flex;flex-direction:column;align-items:center;gap:12px;">
        <div style="display:flex;gap:6px;flex-wrap:wrap;justify-content:center;">
          <span class="badge badge-navy">${esc(shareObj.docTitle)}</span>
          <span class="badge badge-warning">${esc(remainText)}</span>
        </div>
        <p class="text-xs text-muted" style="margin:0;">ใช้สำหรับ: <strong>${esc(shareObj.purpose)}</strong></p>

        <div id="walletShareQrBox" style="padding:14px;background:#ffffff;border-radius:14px;border:1px solid var(--border-color);display:inline-flex;align-items:center;justify-content:center;min-width:220px;min-height:220px;"></div>

        <div style="width:100%;padding:9px 11px;border-radius:var(--radius-sm);background:var(--bg-subtle);border:1px solid var(--border-color);font-size:0.78rem;font-family:monospace;word-break:break-all;text-align:left;">
          ${esc(shareObj.previewUrl)}
        </div>
      </div>
    `;

    const footerHtml = `
      <button type="button" class="btn btn-outline" onclick="NEXUS.UI.closeModal()">ปิด</button>
      <a href="${esc(shareObj.previewUrl)}" target="_blank" rel="noopener" class="btn btn-outline">
        <i data-lucide="external-link"></i> เปิดดูไฟล์
      </a>
      <button type="button" id="btnWShModalCopy" class="btn btn-primary">
        <i data-lucide="copy"></i> คัดลอกลิงก์แชร์
      </button>
    `;

    NEXUS.UI.openModal('QR Code แชร์สำเนาเอกสารชั่วคราว', bodyHtml, footerHtml);

    const qrBox = document.getElementById('walletShareQrBox');
    if (qrBox) {
      if (typeof window.QRCode === 'function') {
        new window.QRCode(qrBox, {
          text: shareObj.previewUrl,
          width: 210,
          height: 210,
          colorDark: '#0f172a',
          colorLight: '#ffffff',
          correctLevel: window.QRCode.CorrectLevel ? window.QRCode.CorrectLevel.M : 0
        });
      } else {
        qrBox.innerHTML = `<span class="text-xs text-muted">ไม่พบไลบรารี QRCode (ยังคัดลอกลิงก์ด้านล่างได้)</span>`;
      }
    }

    const btnCopy = document.getElementById('btnWShModalCopy');
    if (btnCopy) {
      btnCopy.addEventListener('click', () => NEXUS.UI.copyText(shareObj.previewUrl, 'คัดลอกลิงก์แชร์เอกสารแล้ว'));
    }
  },

  /* ==================== 7. หน้าต่างดูเอกสาร & รูป Private (Preview Drawer) ==================== */

  async openDocPreview(doc) {
    if (!doc) return;
    const esc = NEXUS.UI.escapeHtml;
    const meta = this._getTypeMeta(doc.docType);
    const expInfo = this._getExpiryStatus(doc.expiryDate);

    const toolbarHtml = `
      ${doc.hasFile ? `
        <button type="button" id="wdPvCert" class="btn btn-primary btn-sm">
          <i data-lucide="stamp"></i> ทำสำเนาถูกต้อง &amp; แชร์ QR
        </button>
        <button type="button" id="wdPvOcr" class="btn btn-outline btn-sm">
          <i data-lucide="scan-text"></i> ถอดข้อความ OCR
        </button>
      ` : ''}
      <button type="button" id="wdPvEdit" class="btn btn-outline btn-sm">
        <i data-lucide="pencil"></i> แก้ไข
      </button>
      <button type="button" id="wdPvDel" class="btn btn-danger btn-sm">
        <i data-lucide="trash-2"></i> ลบ
      </button>
    `;

    const fields = [
      { label: 'เลขประจำตัว (13 หลัก / บัตร)', val: doc.idNumber },
      { label: 'ชื่อ-สกุลบนเอกสาร', val: doc.holderName },
      { label: 'ธนาคาร', val: doc.bankName },
      { label: 'เลขที่บัญชีธนาคาร', val: doc.accountNo },
      { label: 'ที่อยู่', val: doc.address },
      { label: 'วันที่ออกบัตร/เอกสาร', val: doc.issueDate ? NEXUS.UI.formatDateTH(doc.issueDate) : '' },
      { label: 'วันหมดอายุ', val: doc.expiryDate ? NEXUS.UI.formatDateTH(doc.expiryDate) + (expInfo ? ` (${expInfo.label})` : '') : '' },
      { label: 'หมายเหตุ', val: doc.notes }
    ].filter(f => f.val);

    const bodyHtml = `
      ${doc.hasFile ? `
        <div id="wdPvImageStage" style="text-align:center;background:var(--bg-subtle);padding:14px;border-radius:var(--radius-md);border:1px solid var(--border-color);min-height:180px;display:flex;flex-direction:column;align-items:center;justify-content:center;gap:8px;">
          <div class="spinner"></div>
          <span class="text-xs text-muted">กำลังดึงไฟล์ต้นฉบับจากพื้นที่ส่วนตัว (Private Drive)...</span>
        </div>
      ` : `
        <div class="card" style="padding:12px;background:var(--bg-subtle);text-align:center;">
          <span class="text-xs text-muted">ยังไม่ได้อัปโหลดรูปภาพแนบสำหรับเอกสารนี้</span>
        </div>
      `}

      ${fields.length > 0 ? `
        <div class="reader-card" style="background:var(--bg-surface);">
          <div style="font-weight:700;font-size:0.9rem;margin-bottom:4px;">ข้อมูลสำคัญ (แตะเพื่อคัดลอก)</div>
          <div style="display:flex;flex-direction:column;gap:8px;">
            ${fields.map(f => `
              <div style="display:flex;align-items:center;justify-content:space-between;gap:10px;padding:8px 10px;border-radius:var(--radius-sm);background:var(--bg-subtle);border:1px solid var(--border-color);">
                <div style="min-width:0;">
                  <div class="text-xs text-muted">${esc(f.label)}</div>
                  <div style="font-weight:600;font-size:0.9rem;word-break:break-word;">${esc(f.val)}</div>
                </div>
                <button type="button" class="btn-icon-sm" data-pv-copy="${esc(f.val)}" title="คัดลอก">
                  <i data-lucide="copy"></i>
                </button>
              </div>
            `).join('')}
          </div>
        </div>
      ` : ''}

      <div class="reader-card" style="background:var(--bg-surface);">
        <div style="display:flex;align-items:center;justify-content:space-between;gap:8px;flex-wrap:wrap;padding-bottom:8px;border-bottom:1px solid var(--border-color);">
          <span style="font-weight:700;font-size:0.9rem;">ข้อความที่ถอดจากเอกสาร (OCR Text)</span>
          ${doc.ocrText ? `
            <button type="button" id="wdPvCopyOcr" class="btn btn-outline btn-sm">
              <i data-lucide="copy"></i> คัดลอกข้อความทั้งหมด
            </button>
          ` : ''}
        </div>
        <div id="wdPvOcrBox" class="font-doc" style="font-size:0.98rem;line-height:1.65;white-space:pre-wrap;word-break:break-word;color:${doc.ocrText ? 'var(--text-primary)' : 'var(--text-muted)'};">
          ${esc(doc.ocrText || 'ยังไม่ได้ถอดข้อความ — กดปุ่ม "ถอดข้อความ OCR" ด้านบนเพื่อให้ Google Drive อ่านข้อความภาษาไทยจากรูปภาพ')}
        </div>
      </div>
    `;

    NEXUS.UI.openPreview(doc.title, `${meta.label} • อัปเดต ${NEXUS.UI.formatDateTH(doc.updatedAt)}`, bodyHtml, toolbarHtml);

    // ผูกปุ่มต่างๆ ใน Preview Drawer
    const btnCert = document.getElementById('wdPvCert');
    if (btnCert) {
      btnCert.addEventListener('click', () => {
        NEXUS.UI.closePreview();
        this.openCertCopyStudio(doc);
      });
    }

    const btnOcr = document.getElementById('wdPvOcr');
    if (btnOcr) {
      btnOcr.addEventListener('click', () => this._runOcrOnSavedDoc(doc));
    }

    const btnEdit = document.getElementById('wdPvEdit');
    if (btnEdit) {
      btnEdit.addEventListener('click', () => {
        NEXUS.UI.closePreview();
        this.openFormModal(doc);
      });
    }

    const btnDel = document.getElementById('wdPvDel');
    if (btnDel) btnDel.addEventListener('click', () => this._confirmDeleteDoc(doc));

    const btnCopyOcr = document.getElementById('wdPvCopyOcr');
    if (btnCopyOcr) {
      btnCopyOcr.addEventListener('click', () => NEXUS.UI.copyText(doc.ocrText, 'คัดลอกข้อความ OCR ทั้งหมดแล้ว'));
    }

    document.querySelectorAll('#previewDrawerBody [data-pv-copy]').forEach(btn => {
      btn.addEventListener('click', () => NEXUS.UI.copyText(btn.getAttribute('data-pv-copy'), 'คัดลอกข้อมูลแล้ว'));
    });

    // โหลดภาพ Private แบบอะซิงโครนัส
    if (doc.hasFile) {
      this._hydratePreviewImage(doc);
    }
  },

  async _hydratePreviewImage(doc) {
    const stage = document.getElementById('wdPvImageStage');
    if (!stage) return;

    try {
      const imgObj = await this.loadDocImage(doc.id);
      const esc = NEXUS.UI.escapeHtml;
      if (!document.getElementById('wdPvImageStage')) return;

      if (String(imgObj.mimeType || '').startsWith('image/')) {
        stage.innerHTML = `
          <img
            id="wdPvRealImg"
            src="${imgObj.dataUrl}"
            alt="${esc(doc.title)}"
            style="max-height:52vh;max-width:100%;border-radius:var(--radius-sm);cursor:zoom-in;box-shadow:var(--shadow-sm);"
          />
          <div style="display:flex;gap:8px;flex-wrap:wrap;justify-content:center;margin-top:4px;">
            <span class="text-xs text-muted">คลิกที่ภาพเพื่อขยายเต็มจอ</span>
            <a href="${imgObj.dataUrl}" download="${esc(imgObj.fileName || doc.title + '.jpg')}" class="btn btn-outline btn-sm" style="padding:3px 10px;font-size:0.75rem;">
              <i data-lucide="download"></i> โหลดต้นฉบับ
            </a>
          </div>
        `;
        const imgEl = document.getElementById('wdPvRealImg');
        if (imgEl) imgEl.addEventListener('click', () => NEXUS.UI.openLightbox(imgObj.dataUrl, doc.title));
      } else {
        stage.innerHTML = `
          <i data-lucide="file-text" style="width:36px;height:36px;color:var(--navy-700);"></i>
          <div style="font-weight:600;font-size:0.9rem;">${esc(imgObj.fileName || doc.fileName || 'ไฟล์แนบ')}</div>
          <a href="${imgObj.dataUrl}" download="${esc(imgObj.fileName || 'document')}" class="btn btn-primary btn-sm">
            <i data-lucide="download"></i> ดาวน์โหลดไฟล์ต้นฉบับ
          </a>
        `;
      }
      if (window.lucide) window.lucide.createIcons({ nodes: [stage] });
    } catch (err) {
      stage.innerHTML = `<span class="text-xs" style="color:var(--danger);">ไม่สามารถโหลดรูปภาพต้นฉบับได้: ${NEXUS.UI.escapeHtml(err.message || err)}</span>`;
    }
  },

  /* ==================== 8. เพิ่ม / แก้ไขเอกสารส่วนตัว + ปุ่ม OCR ทันที ==================== */

  openFormModal(editDoc = null) {
    const isEdit = Boolean(editDoc);
    const esc = NEXUS.UI.escapeHtml;
    this._selectedUploadFile = null;

    const curType = isEdit ? (editDoc.docType || 'other') : 'id_card';
    const curTitle = isEdit ? (editDoc.title || '') : 'บัตรประจำตัวประชาชน';

    const bodyHtml = `
      <form id="walletDocForm" class="auth-form">
        <div class="form-row">
          <div class="form-group">
            <label for="wdDocType">ประเภทเอกสาร <span style="color:var(--danger);">*</span></label>
            <select id="wdDocType">
              ${this.DOC_TYPES.map(t => `<option value="${t.key}"${curType === t.key ? ' selected' : ''}>${esc(t.label)}</option>`).join('')}
            </select>
          </div>
          <div class="form-group">
            <label for="wdTitle">ชื่อเรียกเอกสาร <span style="color:var(--danger);">*</span></label>
            <input type="text" id="wdTitle" value="${esc(curTitle)}" placeholder="เช่น บัตรประชาชน (ปอ) หรือ หน้าสมุดบัญชีกรุงไทย" required />
          </div>
        </div>

        <!-- โซนอัปโหลดรูป + ปุ่มถอดข้อความ OCR ทันที -->
        <div class="dropzone" id="wdDropzone" style="padding:16px;">
          <i data-lucide="image-plus"></i>
          <div style="font-weight:600;font-size:0.9rem;" id="wdFileLabel">
            ${isEdit && editDoc.hasFile
              ? `มีรูปต้นฉบับแล้ว (${esc(editDoc.fileName || 'ไฟล์เดิม')}) — คลิกหรือลากวางเพื่อเปลี่ยนรูป`
              : 'คลิกเลือกรูปเอกสาร หรือลากวางที่นี่ (JPG, PNG, WebP แนะนำสำหรับทำสำเนาและ OCR)'}
          </div>
          <div class="text-xs text-muted" style="margin-top:4px;">จัดเก็บในโฟลเดอร์ส่วนตัว (Private) ไม่เปิดแชร์สาธารณะ</div>
          <input type="file" id="wdFileInput" accept="image/*,application/pdf" class="hidden" />
        </div>

        <div style="display:flex;align-items:center;justify-content:space-between;flex-wrap:wrap;gap:8px;padding:10px 12px;border-radius:var(--radius-sm);background:var(--navy-50);border:1px solid var(--border-strong);">
          <span class="text-xs text-muted">ถอดข้อความภาษาไทยและดึงเลข 13 หลัก / เลขบัญชีจากรูปอัตโนมัติ</span>
          <button
            type="button"
            id="btnWdFormOcr"
            class="btn btn-gold btn-sm"
            ${!(isEdit && editDoc.hasFile) ? 'disabled' : ''}
          >
            <i data-lucide="scan-text"></i> ถอดข้อความ OCR ทันที
          </button>
        </div>

        <div class="form-row">
          <div class="form-group">
            <label for="wdIdNumber">เลขประจำตัว (13 หลัก / เลขบัตรข้าราชการ / พาสปอร์ต)</label>
            <input type="text" id="wdIdNumber" value="${isEdit ? esc(editDoc.idNumber) : ''}" placeholder="เช่น 1-1000-00000-00-0" />
          </div>
          <div class="form-group">
            <label for="wdHolderName">ยศ - ชื่อ - สกุล บนเอกสาร</label>
            <input type="text" id="wdHolderName" value="${isEdit ? esc(editDoc.holderName) : ''}" placeholder="เช่น ร.ต.อ. วัชร์ชัยนันท์ บุญไพโรจน์" />
          </div>
        </div>

        <div class="form-row">
          <div class="form-group">
            <label for="wdBankName">ชื่อธนาคาร (กรณี Bookbank)</label>
            <input type="text" id="wdBankName" value="${isEdit ? esc(editDoc.bankName) : ''}" placeholder="เช่น ธนาคารกรุงไทย (KTB)" />
          </div>
          <div class="form-group">
            <label for="wdAccountNo">เลขที่บัญชีธนาคาร</label>
            <input type="text" id="wdAccountNo" value="${isEdit ? esc(editDoc.accountNo) : ''}" placeholder="เช่น 000-0-00000-0" />
          </div>
        </div>

        <div class="form-row">
          <div class="form-group">
            <label for="wdIssueDate">วันที่ออกบัตร/เอกสาร</label>
            <input type="date" id="wdIssueDate" value="${isEdit ? esc(this._toInputDate(editDoc.issueDate)) : ''}" />
          </div>
          <div class="form-group">
            <label for="wdExpiryDate">วันหมดอายุ (ระบบจะแจ้งเตือนก่อน 60 วัน)</label>
            <input type="date" id="wdExpiryDate" value="${isEdit ? esc(this._toInputDate(editDoc.expiryDate)) : ''}" />
          </div>
        </div>

        <div class="form-group">
          <label for="wdAddress">ที่อยู่ตามเอกสาร (ทะเบียนบ้าน / บัตรประชาชน)</label>
          <textarea id="wdAddress" rows="2" placeholder="ระบุที่อยู่สำหรับกดคัดลอก 1 คลิก...">${isEdit ? esc(editDoc.address) : ''}</textarea>
        </div>

        <div class="form-group">
          <label for="wdOcrText">ข้อความที่ถอดจากรูป (OCR Text — แก้ไขเพิ่มเติมได้)</label>
          <textarea id="wdOcrText" class="font-doc" rows="4" placeholder="กดปุ่ม 'ถอดข้อความ OCR ทันที' ด้านบน หรือพิมพ์รายละเอียดที่ต้องการคัดลอก...">${isEdit ? esc(editDoc.ocrText) : ''}</textarea>
        </div>

        <div class="form-group">
          <label for="wdNotes">หมายเหตุเพิ่มเติม</label>
          <input type="text" id="wdNotes" value="${isEdit ? esc(editDoc.notes) : ''}" placeholder="เช่น สาขาบัญชี, วันที่เปลี่ยนชื่อ ฯลฯ" />
        </div>
      </form>
    `;

    const footerHtml = `
      <button type="button" class="btn btn-outline" onclick="NEXUS.UI.closeModal()">ยกเลิก</button>
      <button type="button" id="btnWdSave" class="btn btn-primary">
        <i data-lucide="save"></i> ${isEdit ? 'บันทึกการแก้ไข' : 'เก็บเข้ากระเป๋าเอกสาร'}
      </button>
    `;

    NEXUS.UI.openModal(
      isEdit ? 'แก้ไขเอกสารส่วนตัว' : 'เพิ่มเอกสารส่วนตัวใหม่',
      bodyHtml,
      footerHtml,
      { large: true }
    );

    this._bindFormEvents(editDoc);
  },

  _bindFormEvents(editDoc) {
    const isEdit = Boolean(editDoc);
    const typeSel = document.getElementById('wdDocType');
    const titleEl = document.getElementById('wdTitle');
    const dz = document.getElementById('wdDropzone');
    const inp = document.getElementById('wdFileInput');
    const lbl = document.getElementById('wdFileLabel');
    const btnOcr = document.getElementById('btnWdFormOcr');

    const defaultTitleSet = new Set(this.DOC_TYPES.map(t => t.label));
    if (typeSel && titleEl && !isEdit) {
      typeSel.addEventListener('change', () => {
        const meta = this._getTypeMeta(typeSel.value);
        if (!titleEl.value.trim() || defaultTitleSet.has(titleEl.value.trim())) {
          titleEl.value = meta.label;
        }
      });
    }

    const pickFile = (file) => {
      if (!file) return;
      const sizeMB = file.size / (1024 * 1024);
      if (sizeMB > 12) {
        return NEXUS.UI.toast(`ไฟล์ขนาด ${sizeMB.toFixed(1)} MB ใหญ่เกินขีดจำกัด 12 MB`, 'error');
      }
      this._selectedUploadFile = file;
      if (lbl) lbl.textContent = `เลือกไฟล์แล้ว: ${file.name} (${sizeMB.toFixed(2)} MB)`;
      if (btnOcr) btnOcr.disabled = false;
    };

    if (dz && inp) {
      dz.addEventListener('click', () => inp.click());
      inp.addEventListener('change', (e) => {
        if (e.target.files && e.target.files[0]) pickFile(e.target.files[0]);
      });
      dz.addEventListener('dragover', (e) => { e.preventDefault(); dz.classList.add('dragover'); });
      dz.addEventListener('dragleave', () => dz.classList.remove('dragover'));
      dz.addEventListener('drop', (e) => {
        e.preventDefault();
        dz.classList.remove('dragover');
        if (e.dataTransfer.files && e.dataTransfer.files[0]) pickFile(e.dataTransfer.files[0]);
      });
    }

    if (btnOcr) {
      btnOcr.addEventListener('click', async () => {
        try {
          NEXUS.UI.showLoading('กำลังส่งรูปให้ Google Drive ถอดข้อความภาษาไทย (OCR)...');
          let payload = {};
          if (this._selectedUploadFile) {
            payload.file = await this._prepareFilePayload(this._selectedUploadFile);
          } else if (isEdit && editDoc.hasFile) {
            payload.id = editDoc.id;
          } else {
            return NEXUS.UI.toast('กรุณาเลือกรูปเอกสารก่อนสั่งถอดข้อความ', 'warning');
          }

          const res = await this.callApi('wallet_ocr', payload);
          const ocrEl = document.getElementById('wdOcrText');
          const idEl = document.getElementById('wdIdNumber');
          const bankEl = document.getElementById('wdBankName');
          const accEl = document.getElementById('wdAccountNo');

          if (ocrEl && res.text) ocrEl.value = res.text;
          if (res.extracted) {
            if (res.extracted.idNumber && idEl && !idEl.value.trim()) idEl.value = res.extracted.idNumber;
            if (res.extracted.bankName && bankEl && !bankEl.value.trim()) bankEl.value = res.extracted.bankName;
            if (res.extracted.accountNo && accEl && !accEl.value.trim()) accEl.value = res.extracted.accountNo;
          }
          NEXUS.UI.toast('ถอดข้อความ OCR เรียบร้อยแล้ว กรุณาตรวจสอบความถูกต้องก่อนบันทึก', 'success');
        } catch (err) {
          NEXUS.UI.toast(err.message || 'ถอดข้อความ OCR ไม่สำเร็จ', 'error');
        } finally {
          NEXUS.UI.hideLoading();
        }
      });
    }

    const btnSave = document.getElementById('btnWdSave');
    if (btnSave) {
      btnSave.addEventListener('click', () => this._submitDocForm(editDoc));
    }
  },

  async _submitDocForm(editDoc) {
    const isEdit = Boolean(editDoc);
    const title = (document.getElementById('wdTitle').value || '').trim();
    const docType = document.getElementById('wdDocType').value || 'other';
    if (!title) return NEXUS.UI.toast('กรุณาระบุชื่อเรียกเอกสาร', 'error');

    const payload = {
      id: isEdit ? editDoc.id : '',
      docType,
      title,
      idNumber: (document.getElementById('wdIdNumber').value || '').trim(),
      holderName: (document.getElementById('wdHolderName').value || '').trim(),
      bankName: (document.getElementById('wdBankName').value || '').trim(),
      accountNo: (document.getElementById('wdAccountNo').value || '').trim(),
      issueDate: document.getElementById('wdIssueDate').value || '',
      expiryDate: document.getElementById('wdExpiryDate').value || '',
      address: (document.getElementById('wdAddress').value || '').trim(),
      ocrText: (document.getElementById('wdOcrText').value || '').trim(),
      notes: (document.getElementById('wdNotes').value || '').trim()
    };

    try {
      if (this._selectedUploadFile) {
        NEXUS.UI.showLoading('กำลังอัปโหลดรูปเข้าโฟลเดอร์ส่วนตัว (Private)...');
        payload.file = await this._prepareFilePayload(this._selectedUploadFile);
      } else {
        NEXUS.UI.showLoading(isEdit ? 'กำลังบันทึกการแก้ไข...' : 'กำลังบันทึกเอกสารส่วนตัว...');
      }

      const res = await this.callApi('wallet_save', payload);
      if (res.item) {
        const idx = this._items.findIndex(x => x.id === res.item.id);
        if (idx >= 0) this._items[idx] = res.item;
        else this._items.unshift(res.item);

        // ล้างแคชภาพเดิมหากมีการเปลี่ยนไฟล์ใหม่
        if (this._selectedUploadFile && this._imageCache[res.item.id]) {
          delete this._imageCache[res.item.id];
        }
      }

      this._selectedUploadFile = null;
      NEXUS.UI.closeModal();
      this.render();
      NEXUS.UI.toast(isEdit ? 'อัปเดตเอกสารส่วนตัวเรียบร้อยแล้ว' : 'เพิ่มเอกสารเข้ากระเป๋าเรียบร้อยแล้ว', 'success');
    } catch (err) {
      NEXUS.UI.toast(err.message || 'บันทึกเอกสารไม่สำเร็จ', 'error');
    } finally {
      NEXUS.UI.hideLoading();
    }
  },

  /* ==================== 9. สั่ง OCR จากเอกสารที่บันทึกไว้, ลบเอกสาร, ยกเลิกลิงก์, เปลี่ยน PIN ==================== */

  async _runOcrOnSavedDoc(doc) {
    if (!doc || !doc.hasFile) {
      return NEXUS.UI.toast('เอกสารนี้ไม่มีรูปภาพสำหรับถอดข้อความ', 'warning');
    }

    try {
      NEXUS.UI.showLoading('กำลังถอดข้อความภาษาไทยด้วย Google Drive OCR...');
      const res = await this.callApi('wallet_ocr', { id: doc.id });
      const text = String(res.text || '').trim();
      const ex = res.extracted || {};

      if (!text) {
        NEXUS.UI.toast('ไม่พบข้อความที่อ่านได้ในรูปภาพนี้', 'warning');
        return;
      }

      // บันทึกข้อความ OCR และข้อมูลที่ดึงได้ (เฉพาะช่องที่ยังว่าง) ลงชีตทันที
      const saveRes = await this.callApi('wallet_save', {
        id: doc.id,
        docType: doc.docType,
        title: doc.title,
        idNumber: doc.idNumber || ex.idNumber || '',
        holderName: doc.holderName || '',
        bankName: doc.bankName || ex.bankName || '',
        accountNo: doc.accountNo || ex.accountNo || '',
        address: doc.address || '',
        issueDate: doc.issueDate || '',
        expiryDate: doc.expiryDate || '',
        ocrText: text,
        notes: doc.notes || ''
      });

      if (saveRes.item) {
        const idx = this._items.findIndex(x => x.id === saveRes.item.id);
        if (idx >= 0) this._items[idx] = saveRes.item;
        this.render();
        this.openDocPreview(saveRes.item);
      }

      NEXUS.UI.toast('ถอดข้อความ OCR และบันทึกข้อมูลเรียบร้อยแล้ว', 'success');
    } catch (err) {
      NEXUS.UI.toast(err.message || 'ถอดข้อความ OCR ไม่สำเร็จ', 'error');
    } finally {
      NEXUS.UI.hideLoading();
    }
  },

  _confirmDeleteDoc(doc) {
    const esc = NEXUS.UI.escapeHtml;
    const bodyHtml = `
      <p>ต้องการลบเอกสาร <strong>"${esc(doc.title)}"</strong> ออกจากกระเป๋าเอกสารส่วนตัวใช่หรือไม่?</p>
      <p class="text-xs text-muted" style="margin-top:6px;">ไฟล์ต้นฉบับในโฟลเดอร์ส่วนตัวบน Google Drive จะถูกย้ายลงถังขยะโดยอัตโนมัติ</p>
    `;
    const footerHtml = `
      <button type="button" class="btn btn-outline" onclick="NEXUS.UI.closeModal()">ยกเลิก</button>
      <button type="button" id="btnWdConfirmDel" class="btn btn-maroon">
        <i data-lucide="trash-2"></i> ยืนยันการลบ
      </button>
    `;

    NEXUS.UI.openModal('ยืนยันการลบเอกสารส่วนตัว', bodyHtml, footerHtml);

    const btn = document.getElementById('btnWdConfirmDel');
    if (btn) {
      btn.addEventListener('click', async () => {
        try {
          NEXUS.UI.showLoading('กำลังลบเอกสารส่วนตัว...');
          await this.callApi('wallet_delete', { id: doc.id });
          this._items = this._items.filter(x => x.id !== doc.id);
          delete this._imageCache[doc.id];
          NEXUS.UI.closeModal();
          NEXUS.UI.closePreview();
          this.render();
          NEXUS.UI.toast('ลบเอกสารส่วนตัวเรียบร้อยแล้ว', 'success');
        } catch (err) {
          NEXUS.UI.toast(err.message || 'ลบเอกสารไม่สำเร็จ', 'error');
        } finally {
          NEXUS.UI.hideLoading();
        }
      });
    }
  },

  async _revokeShare(shareId) {
    try {
      NEXUS.UI.showLoading('กำลังยกเลิกสิทธิ์และลบไฟล์แชร์...');
      await this.callApi('wallet_share_revoke', { shareId });
      this._shares = this._shares.filter(s => s.shareId !== shareId);
      this.render();
      NEXUS.UI.toast('ยกเลิกลิงก์แชร์และลบไฟล์เรียบร้อยแล้ว', 'success');
    } catch (err) {
      NEXUS.UI.toast(err.message || 'ยกเลิกลิงก์แชร์ไม่สำเร็จ', 'error');
    } finally {
      NEXUS.UI.hideLoading();
    }
  },

  openChangePinModal() {
    const bodyHtml = `
      <form id="walletChangePinForm" class="auth-form" autocomplete="off">
        <div class="form-group">
          <label for="wcpOld">รหัส PIN เดิม</label>
          <input type="password" id="wcpOld" inputmode="numeric" maxlength="6" placeholder="กรอก PIN เดิม" required />
        </div>
        <div class="form-group">
          <label for="wcpNew">รหัส PIN ใหม่ (ตัวเลข 4–6 หลัก)</label>
          <input type="password" id="wcpNew" inputmode="numeric" maxlength="6" placeholder="กรอก PIN ใหม่" required />
        </div>
        <div class="form-group">
          <label for="wcpConfirm">ยืนยันรหัส PIN ใหม่</label>
          <input type="password" id="wcpConfirm" inputmode="numeric" maxlength="6" placeholder="กรอก PIN ใหม่อีกครั้ง" required />
        </div>
      </form>
    `;
    const footerHtml = `
      <button type="button" class="btn btn-outline" onclick="NEXUS.UI.closeModal()">ยกเลิก</button>
      <button type="button" id="btnWcpSave" class="btn btn-primary">
        <i data-lucide="key-round"></i> เปลี่ยนรหัส PIN
      </button>
    `;

    NEXUS.UI.openModal('เปลี่ยนรหัส PIN กระเป๋าเอกสารส่วนตัว', bodyHtml, footerHtml);

    const btn = document.getElementById('btnWcpSave');
    if (btn) {
      btn.addEventListener('click', async () => {
        const oldPin = (document.getElementById('wcpOld').value || '').trim();
        const newPin = (document.getElementById('wcpNew').value || '').trim();
        const confirmPin = (document.getElementById('wcpConfirm').value || '').trim();

        if (!/^\d{4,6}$/.test(newPin)) return NEXUS.UI.toast('PIN ใหม่ต้องเป็นตัวเลข 4–6 หลัก', 'error');
        if (newPin !== confirmPin) return NEXUS.UI.toast('PIN ใหม่ทั้ง 2 ช่องไม่ตรงกัน', 'error');

        try {
          NEXUS.UI.showLoading('กำลังเปลี่ยนรหัส PIN...');
          const res = await NEXUS.API.call('wallet_pin_set', { oldPin, newPin });
          this._pinToken = res.pinToken || this._pinToken;
          this._pinExpiresAt = Date.now() + ((Number(res.expiresInMin) || 30) * 60 * 1000);
          NEXUS.UI.closeModal();
          NEXUS.UI.toast('เปลี่ยนรหัส PIN เรียบร้อยแล้ว', 'success');
        } catch (err) {
          NEXUS.UI.toast(err.message || 'เปลี่ยนรหัส PIN ไม่สำเร็จ', 'error');
        } finally {
          NEXUS.UI.hideLoading();
        }
      });
    }
  },

  /* ==================== 10. Event Binding & Helpers ==================== */

  _bindDashboardEvents(el) {
    const btnSync = el.querySelector('#btnWalletSync');
    const btnChangePin = el.querySelector('#btnWalletChangePin');
    const btnLock = el.querySelector('#btnWalletLockNow');
    const btnAdd = el.querySelector('#btnWalletAddDoc');

    if (btnSync) btnSync.addEventListener('click', () => this.loadWalletData(false));
    if (btnChangePin) btnChangePin.addEventListener('click', () => this.openChangePinModal());
    if (btnLock) {
      btnLock.addEventListener('click', () => {
        this.lock(false);
        this.render();
      });
    }
    if (btnAdd) btnAdd.addEventListener('click', () => this.openFormModal(null));

    el.querySelectorAll('#walletSubTabs [data-w-tab]').forEach(btn => {
      btn.addEventListener('click', () => {
        const next = btn.getAttribute('data-w-tab') || 'docs';
        if (next === this._activeTab) return;
        this._activeTab = next;
        this.render();
      });
    });

    const searchInp = el.querySelector('#walletSearchInput');
    if (searchInp) {
      searchInp.addEventListener('input', (e) => {
        this._searchQuery = String(e.target.value || '').trim();
        this._refreshBodyOnly();
      });
    }

    el.querySelectorAll('#walletTypePills [data-w-type]').forEach(pill => {
      pill.addEventListener('click', () => {
        this._filterType = pill.getAttribute('data-w-type') || 'all';
        el.querySelectorAll('#walletTypePills [data-w-type]').forEach(p => {
          p.classList.toggle('active', p.getAttribute('data-w-type') === this._filterType);
        });
        this._refreshBodyOnly();
      });
    });
  },

  _refreshBodyOnly() {
    const wrap = document.getElementById('walletTabBody');
    if (!wrap) return;
    wrap.innerHTML = this._activeTab === 'docs' ? this._renderDocsGridHtml() : this._renderSharesTabHtml();
    this._bindBodyEvents(wrap);
    if (window.lucide) window.lucide.createIcons({ nodes: [wrap] });
  },

  _bindBodyEvents(scope) {
    const btnReset = scope.querySelector('#btnWalletResetFilter');
    if (btnReset) {
      btnReset.addEventListener('click', () => {
        this._searchQuery = '';
        this._filterType = 'all';
        this.render();
      });
    }

    const btnEmptyAdd = scope.querySelector('#btnWalletEmptyAdd');
    if (btnEmptyAdd) btnEmptyAdd.addEventListener('click', () => this.openFormModal(null));

    // คัดลอกชิป 1 คลิก
    scope.querySelectorAll('[data-wd-copy-val]').forEach(btn => {
      btn.addEventListener('click', (e) => {
        e.stopPropagation();
        const val = btn.getAttribute('data-wd-copy-val') || '';
        const lbl = btn.getAttribute('data-wd-copy-lbl') || 'ข้อมูล';
        NEXUS.UI.copyText(val, `คัดลอก${lbl}แล้ว`);
      });
    });

    // เปิดพรีวิวเอกสาร
    scope.querySelectorAll('[data-wd-open]').forEach(el => {
      el.addEventListener('click', () => {
        const doc = this._items.find(x => x.id === el.getAttribute('data-wd-open'));
        if (doc) this.openDocPreview(doc);
      });
    });

    // ปุ่มทำสำเนาถูกต้อง
    scope.querySelectorAll('[data-wd-cert]').forEach(btn => {
      btn.addEventListener('click', (e) => {
        e.stopPropagation();
        const doc = this._items.find(x => x.id === btn.getAttribute('data-wd-cert'));
        if (doc) this.openCertCopyStudio(doc);
      });
    });

    // ปุ่ม OCR
    scope.querySelectorAll('[data-wd-ocr]').forEach(btn => {
      btn.addEventListener('click', (e) => {
        e.stopPropagation();
        const doc = this._items.find(x => x.id === btn.getAttribute('data-wd-ocr'));
        if (doc) this._runOcrOnSavedDoc(doc);
      });
    });

    // แก้ไข / ลบ
    scope.querySelectorAll('[data-wd-edit]').forEach(btn => {
      btn.addEventListener('click', (e) => {
        e.stopPropagation();
        const doc = this._items.find(x => x.id === btn.getAttribute('data-wd-edit'));
        if (doc) this.openFormModal(doc);
      });
    });

    scope.querySelectorAll('[data-wd-del]').forEach(btn => {
      btn.addEventListener('click', (e) => {
        e.stopPropagation();
        const doc = this._items.find(x => x.id === btn.getAttribute('data-wd-del'));
        if (doc) this._confirmDeleteDoc(doc);
      });
    });

    // ปุ่มในแท็บลิงก์แชร์ชั่วคราว
    scope.querySelectorAll('[data-sh-copy]').forEach(btn => {
      btn.addEventListener('click', () => {
        NEXUS.UI.copyText(btn.getAttribute('data-sh-copy'), 'คัดลอกลิงก์แชร์แล้ว');
      });
    });

    scope.querySelectorAll('[data-sh-qr]').forEach(btn => {
      btn.addEventListener('click', () => {
        const sh = this._shares.find(s => s.shareId === btn.getAttribute('data-sh-qr'));
        if (sh) this.openShareQrModal(sh);
      });
    });

    scope.querySelectorAll('[data-sh-revoke]').forEach(btn => {
      btn.addEventListener('click', () => {
        const id = btn.getAttribute('data-sh-revoke');
        if (id) this._revokeShare(id);
      });
    });
  },

  _getFilteredDocs() {
    const q = this._searchQuery.toLowerCase();
    return this._items.filter(d => {
      if (this._filterType !== 'all' && d.docType !== this._filterType) return false;
      if (q) {
        const hay = [d.title, d.idNumber, d.holderName, d.bankName, d.accountNo, d.address, d.ocrText, d.notes].join(' ').toLowerCase();
        if (!hay.includes(q)) return false;
      }
      return true;
    });
  },

  _getTypeMeta(typeKey) {
    return this.DOC_TYPES.find(t => t.key === typeKey) || this.DOC_TYPES[this.DOC_TYPES.length - 1];
  },

  _getExpiryAlerts() {
    const alerts = [];
    this._items.forEach(doc => {
      const daysLeft = this._calcDaysUntil(doc.expiryDate);
      if (daysLeft !== null && daysLeft <= 60) {
        alerts.push({ doc, daysLeft });
      }
    });
    alerts.sort((a, b) => a.daysLeft - b.daysLeft);
    return alerts;
  },

  _getExpiryStatus(dateStr) {
    const days = this._calcDaysUntil(dateStr);
    if (days === null) return null;
    if (days < 0) return { label: 'หมดอายุแล้ว', cls: 'badge-danger' };
    if (days === 0) return { label: 'หมดอายุวันนี้', cls: 'badge-danger' };
    if (days <= 60) return { label: `เหลือ ${days} วัน`, cls: 'badge-warning' };
    return null;
  },

  _calcDaysUntil(dateStr) {
    const m = String(dateStr || '').trim().match(/^(\d{4})-(\d{2})-(\d{2})/);
    if (!m) return null;
    const target = new Date(Number(m[1]), Number(m[2]) - 1, Number(m[3]));
    const now = new Date();
    const today = new Date(now.getFullYear(), now.getMonth(), now.getDate());
    return Math.round((target.getTime() - today.getTime()) / 86400000);
  },

  _formatTimeRemaining(isoStr) {
    const expMs = new Date(isoStr).getTime();
    if (isNaN(expMs)) return 'จำกัดเวลา';
    const diffMin = Math.max(0, Math.ceil((expMs - Date.now()) / 60000));
    if (diffMin <= 0) return 'กำลังหมดอายุ';
    if (diffMin < 60) return `เหลือ ${diffMin} นาที`;
    const hrs = Math.floor(diffMin / 60);
    const mins = diffMin % 60;
    return mins > 0 ? `เหลือ ${hrs} ชม. ${mins} น.` : `เหลือ ${hrs} ชม.`;
  },

  _toInputDate(str) {
    const s = String(str || '').trim();
    if (!s) return '';
    if (/^\d{4}-\d{2}-\d{2}/.test(s)) return s.slice(0, 10);
    const d = new Date(s);
    if (isNaN(d.getTime())) return '';
    return d.toISOString().slice(0, 10);
  },

  async _prepareFilePayload(file) {
    const base64 = await NEXUS.UI.readFileAsBase64(file);
    return {
      name: file.name,
      fileName: file.name,
      mimeType: file.type || 'image/jpeg',
      base64
    };
  }
};
