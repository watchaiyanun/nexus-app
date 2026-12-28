/**
 * js/07_mod_pin.js (v7.7 — Express Deep-Link Auto-Launch + Full OCR Auto-Fill + Visual Preview Cards + PDPA Blur)
 * โมดูลคลังลับส่วนตัว: กระเป๋าเอกสารส่วนตัว (Personal Document Wallet)
 * เชื่อมต่อ API หลังบ้าน 11_Service_PersonalWallet.gs:
 *   wallet_pin_status, wallet_pin_set, wallet_pin_verify, wallet_list, wallet_save,
 *   wallet_delete, wallet_get_image, wallet_ocr, wallet_share_list, wallet_share_revoke
 * - [ใหม่] รองรับ Express Deep-Link จาก Telegram Bot (/cert): แสดงแถบโหมดด่วนบนหน้า PIN และเด้งเปิดสตูดิโอทำสำเนาถูกต้องพร้อมข้อความคาดลายน้ำทันทีหลังปลดล็อก
 * - ระบบ OCR Auto-Fill เต็มรูปแบบ: เติมข้อมูลลงทุกช่องตามประเภทเอกสาร + สลับประเภทเอกสารอัตโนมัติเมื่อเพิ่มใหม่
 * - แสดงภาพเอกสารจริงบนหน้าการ์ดทันทีแบบ Lazy Load (จำกัดคิวโหลดทีละ 2 ใบ + แคชชั่วคราว)
 * - ปุ่มเบลอ/เปิดดูภาพ (PDPA) ทั้งแบบรวมทั้งหน้าและแยกเฉพาะใบ โดยไม่รีเฟรชทั้งหน้า
 * - ฟอร์มกรอกข้อมูลเปลี่ยนช่องอัตโนมัติตามประเภทเอกสาร (10 ประเภท) + ซ่อนข้อมูลลับรายช่อง
 * - คงการเชื่อมต่อ Biometric (js/21_mod_biometric.js) และ Cert Copy Studio (js/20_tool_cert_copy.js) ครบ 100%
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
  _draftFormValues: {},     // เก็บค่าระหว่างสลับประเภทเอกสารในฟอร์ม
  _cardCopyMap: {},         // เก็บข้อมูลคัดลอกบนการ์ดในหน่วยความจำ

  // ระบบ Lazy Load ภาพหน้าการ์ด & สถานะเบลอภาพ (PDPA)
  _globalBlurImages: false,
  _cardBlurOverrides: {},   // { [docId]: true | false }
  _coverObserver: null,
  _coverLoadQueue: [],
  _coverQueuedSet: new Set(),
  _coverActiveLoads: 0,
  _coverMaxConcurrent: 2,

  META_MARKER: '__NX_META__:',
  STANDARD_KEYS: ['idNumber', 'holderName', 'bankName', 'accountNo', 'issueDate', 'expiryDate', 'address'],

  DOC_TYPES: [
    { key: 'id_card',     label: 'บัตรประชาชน',                 icon: 'credit-card',    color: '#1d4ed8', bg: 'var(--navy-100)' },
    { key: 'gov_card',    label: 'บัตรข้าราชการ',               icon: 'shield',         color: '#0f2544', bg: 'var(--navy-100)' },
    { key: 'license',     label: 'ใบอนุญาตขับขี่',              icon: 'car',            color: '#b45309', bg: 'var(--gold-100)' },
    { key: 'passport',    label: 'หนังสือเดินทาง (Passport)',   icon: 'globe-2',        color: '#0369a1', bg: 'var(--info-bg)' },
    { key: 'bookbank',    label: 'บัญชีธนาคาร / พร้อมเพย์',     icon: 'landmark',       color: '#15803d', bg: 'var(--success-bg)' },
    { key: 'vehicle',     label: 'ทะเบียนรถ / พ.ร.บ. / ประกัน', icon: 'file-badge',     color: '#c2410c', bg: 'var(--gold-100)' },
    { key: 'house_reg',   label: 'ทะเบียนบ้าน',                 icon: 'home',           color: '#0f766e', bg: 'var(--success-bg)' },
    { key: 'name_change', label: 'ใบเปลี่ยนชื่อ-สกุล',          icon: 'file-signature', color: '#7c3aed', bg: 'var(--info-bg)' },
    { key: 'credential',  label: 'รหัสผ่าน / บัญชีระบบ / PIN',  icon: 'key-round',      color: '#991b1b', bg: 'var(--maroon-50, #fef2f2)' },
    { key: 'other',       label: 'เอกสารทั่วไป / อื่นๆ',        icon: 'file-lock-2',    color: '#475569', bg: 'var(--bg-hover)' }
  ],

  /**
   * สคีมาช่องกรอกแยกตามประเภทเอกสาร
   * standard: true = บันทึกลงคอลัมน์เดิมใน Google Sheets
   * standard: false = เก็บเป็น JSON ในส่วนเมทาดาทาของ notes (ไม่ต้องแก้หลังบ้าน)
   */
  DOC_SCHEMAS: {
    id_card: [
      { key: 'idNumber',     label: 'เลขประจำตัวประชาชน 13 หลัก', type: 'text',     standard: true,  placeholder: 'เช่น 1-1000-00000-00-0', copyCleanDigits: true },
      { key: 'laserCode',    label: 'เลขหลังบัตร (Laser ID)',      type: 'secret',   standard: false, placeholder: 'เช่น ME0-1234567-89', masked: true },
      { key: 'holderName',   label: 'ชื่อ-สกุล (ภาษาไทย)',         type: 'text',     standard: true,  placeholder: 'เช่น นายวัชร์ชัยนันท์ บุญไพโรจน์' },
      { key: 'holderNameEn', label: 'ชื่อ-สกุล (ภาษาอังกฤษ)',      type: 'text',     standard: false, placeholder: 'เช่น Mr. Watchaiyanun ...' },
      { key: 'birthDate',    label: 'วันเกิด',                      type: 'date',     standard: false },
      { key: 'issueDate',    label: 'วันออกบัตร',                   type: 'date',     standard: true },
      { key: 'expiryDate',   label: 'วันหมดอายุ (เตือนก่อน 60 วัน)', type: 'date',    standard: true },
      { key: 'address',      label: 'ที่อยู่ตามบัตรประชาชน',        type: 'textarea', standard: true,  fullWidth: true, placeholder: 'ระบุที่อยู่ตามบัตรสำหรับกดคัดลอก 1 คลิก...' }
    ],
    gov_card: [
      { key: 'idNumber',   label: 'เลขบัตรประจำตัวเจ้าหน้าที่รัฐ', type: 'text', standard: true,  placeholder: 'เช่น เลขบัตรข้าราชการ หรือ 13 หลัก' },
      { key: 'holderName', label: 'ยศ / คำนำหน้า และชื่อ-สกุล',    type: 'text', standard: true,  placeholder: 'เช่น ร.ต.อ. วัชร์ชัยนันท์ บุญไพโรจน์' },
      { key: 'position',   label: 'ตำแหน่ง',                        type: 'text', standard: false, placeholder: 'เช่น รองสารวัตร / สารวัตร' },
      { key: 'department', label: 'สังกัด / หน่วยงาน',              type: 'text', standard: false, placeholder: 'เช่น สยศ.ตร. / สำนักงานตำรวจแห่งชาติ' },
      { key: 'issueDate',  label: 'วันออกบัตร',                     type: 'date', standard: true },
      { key: 'expiryDate', label: 'วันหมดอายุ (เตือนก่อน 60 วัน)',  type: 'date', standard: true }
    ],
    license: [
      { key: 'idNumber',    label: 'เลขที่ใบอนุญาตขับขี่', type: 'text',   standard: true,  placeholder: 'เช่น 60001234' },
      {
        key: 'licenseType',
        label: 'ประเภทใบอนุญาต',
        type: 'select',
        standard: false,
        options: [
          'รถยนต์ส่วนบุคคล (5 ปี)',
          'รถยนต์ส่วนบุคคลชั่วคราว (2 ปี)',
          'รถจักรยานยนต์ส่วนบุคคล (5 ปี)',
          'รถจักรยานยนต์ส่วนบุคคลชั่วคราว (2 ปี)',
          'ตลอดชีพ',
          'ใบขับขี่สากล / อื่นๆ'
        ]
      },
      { key: 'holderName',  label: 'ชื่อ-สกุลบนใบอนุญาต',          type: 'text', standard: true,  placeholder: 'ระบุชื่อ-สกุล' },
      { key: 'issueDate',   label: 'วันอนุญาต',                     type: 'date', standard: true },
      {
        key: 'expiryDate',
        label: 'วันสิ้นอายุ (เตือนก่อน 60 วัน)',
        type: 'date',
        standard: true,
        hideWhen: (vals) => vals.licenseType === 'ตลอดชีพ'
      }
    ],
    passport: [
      { key: 'idNumber',   label: 'เลขที่หนังสือเดินทาง (Passport No.)', type: 'text', standard: true,  placeholder: 'เช่น AC1234567' },
      { key: 'holderName', label: 'ชื่อ-สกุล (ภาษาอังกฤษตามเล่ม)',        type: 'text', standard: true,  placeholder: 'เช่น WATCHAIYANUN ...' },
      { key: 'issueDate',  label: 'วันออกเล่ม (Date of Issue)',           type: 'date', standard: true },
      { key: 'expiryDate', label: 'วันหมดอายุ (เตือนพิเศษเมื่อเหลือ < 6 เดือน)', type: 'date', standard: true },
      { key: 'issuePlace', label: 'สถานที่ออกเล่ม / หน่วยงานผู้ออก',      type: 'text', standard: false, fullWidth: true, placeholder: 'เช่น Ministry of Foreign Affairs, Bangkok' }
    ],
    bookbank: [
      { key: 'bankName',    label: 'ธนาคาร',                            type: 'text',   standard: true,  placeholder: 'เช่น ธนาคารกรุงไทย (KTB) / กสิกรไทย (KBANK)' },
      { key: 'accountNo',   label: 'เลขที่บัญชี (คัดลอกตัดขีดอัตโนมัติ)', type: 'text', standard: true,  placeholder: 'เช่น 000-0-00000-0', copyCleanDigits: true },
      { key: 'holderName',  label: 'ชื่อบัญชี',                          type: 'text',   standard: true,  placeholder: 'ระบุชื่อเจ้าของบัญชี' },
      { key: 'branchName',  label: 'สาขา',                               type: 'text',   standard: false, placeholder: 'เช่น สาขาพญาไท / ออนไลน์' },
      {
        key: 'accountType',
        label: 'ประเภทบัญชี',
        type: 'select',
        standard: false,
        options: ['ออมทรัพย์', 'กระแสรายวัน', 'ฝากประจำ', 'บัญชีออนไลน์ / E-Savings', 'อื่นๆ']
      },
      { key: 'promptPay',   label: 'เลขพร้อมเพย์ (PromptPay)',           type: 'text',   standard: false, placeholder: 'เบอร์มือถือ หรือ เลข 13 หลัก', copyCleanDigits: true }
    ],
    vehicle: [
      { key: 'idNumber',        label: 'เลขทะเบียนรถ และจังหวัด',               type: 'text', standard: true,  placeholder: 'เช่น กข 1234 กรุงเทพมหานคร' },
      { key: 'vehicleModel',    label: 'ยี่ห้อ / รุ่น / สีรถ',                   type: 'text', standard: false, placeholder: 'เช่น Honda City 1.0 Turbo (สีขาว)' },
      { key: 'vinNumber',       label: 'เลขตัวถัง / เลขเครื่องยนต์',            type: 'text', standard: false, placeholder: 'ระบุเลขตัวถัง (VIN)' },
      { key: 'insuranceInfo',   label: 'บริษัทประกันภัย / เลขกรมธรรม์',         type: 'text', standard: false, placeholder: 'เช่น วิริยะประกันภัย ชั้น 1 เลขที่ ...' },
      { key: 'expiryDate',      label: 'วันหมดอายุภาษี / พ.ร.บ. (เตือน 60 วัน)', type: 'date', standard: true },
      { key: 'insuranceExpiry', label: 'วันหมดอายุประกันภัย (เตือน 60 วัน)',     type: 'date', standard: false }
    ],
    house_reg: [
      { key: 'idNumber',        label: 'เลขรหัสประจำบ้าน 11 หลัก', type: 'text',     standard: true,  placeholder: 'เช่น 1004-000000-0', copyCleanDigits: true },
      { key: 'holderName',      label: 'ชื่อเจ้าบ้าน',              type: 'text',     standard: true,  placeholder: 'ระบุชื่อ-สกุลเจ้าบ้าน' },
      { key: 'registrarOffice', label: 'สำนักทะเบียน',              type: 'text',     standard: false, fullWidth: true, placeholder: 'เช่น สำนักทะเบียนท้องถิ่นเขตพญาไท' },
      { key: 'address',         label: 'ที่อยู่ตามทะเบียนบ้าน',      type: 'textarea', standard: true,  fullWidth: true, placeholder: 'บ้านเลขที่ หมู่ ซอย ถนน แขวง/ตำบล เขต/อำเภอ จังหวัด รหัสไปรษณีย์' }
    ],
    name_change: [
      { key: 'idNumber',        label: 'เลขที่หนังสือสำคัญ (ช.3 / ช.5)', type: 'text', standard: true,  placeholder: 'เช่น เล่มที่ ... เลขที่ ...' },
      { key: 'holderName',      label: 'ชื่อ-สกุล (ใหม่)',                type: 'text', standard: true,  placeholder: 'ระบุชื่อ-สกุลปัจจุบัน' },
      { key: 'oldName',         label: 'ชื่อ-สกุล (เดิม)',                type: 'text', standard: false, placeholder: 'ระบุชื่อ-สกุลเดิมก่อนเปลี่ยน' },
      { key: 'issueDate',       label: 'วันที่จดทะเบียนเปลี่ยนชื่อ',      type: 'date', standard: true },
      { key: 'registrarOffice', label: 'สำนักทะเบียนที่ออกให้',           type: 'text', standard: false, fullWidth: true, placeholder: 'เช่น สำนักงานเขต / ที่ว่าการอำเภอ' }
    ],
    credential: [
      { key: 'systemName',   label: 'ชื่อระบบ / เว็บไซต์ / URL',        type: 'text',   standard: false, placeholder: 'เช่น POLIS / PRS / อีเมลราชการ / https://...' },
      { key: 'username',     label: 'ชื่อผู้ใช้งาน (Username / Email)', type: 'text',   standard: false, placeholder: 'ระบุ Username หรือ อีเมล' },
      { key: 'secretValue',  label: 'รหัสผ่าน / PIN / รหัสลับ',         type: 'secret', standard: false, placeholder: 'กรอกรหัสผ่านหรือ PIN', masked: true },
      { key: 'recoveryInfo', label: 'อีเมลหรือเบอร์กู้คืน / 2FA',       type: 'text',   standard: false, placeholder: 'เช่น เบอร์มือถือ หรือโค้ดกู้คืน' }
    ],
    other: [
      { key: 'idNumber',   label: 'เลขที่เอกสาร / เลขอ้างอิง',        type: 'text',     standard: true,  placeholder: 'เช่น เลขที่ใบรับรอง / เลขที่สัญญา' },
      { key: 'holderName', label: 'ชื่อผู้ถือเอกสาร / หน่วยงานผู้ออก', type: 'text',     standard: true,  placeholder: 'ระบุชื่อบุคคลหรือหน่วยงาน' },
      { key: 'issueDate',  label: 'วันที่ออกเอกสาร',                   type: 'date',     standard: true },
      { key: 'expiryDate', label: 'วันหมดอายุ (ไม่บังคับ)',            type: 'date',     standard: true },
      { key: 'address',    label: 'รายละเอียดเพิ่มเติม',               type: 'textarea', standard: true,  fullWidth: true, placeholder: 'ระบุรายละเอียดสำคัญสำหรับกดคัดลอก...' }
    ]
  },

  /* ==================== 1. Public API, Express Deep-Link & Security Lock ==================== */

  lock(silent = true) {
    this._disconnectCoverObserver();
    this._pinToken = '';
    this._pinExpiresAt = 0;
    this._pinBuffer = '';
    this._items = [];
    this._shares = [];
    this._imageCache = {};
    this._cardCopyMap = {};
    this._draftFormValues = {};
    this._globalBlurImages = false;
    this._cardBlurOverrides = {};
    this._coverLoadQueue = [];
    this._coverQueuedSet.clear();
    this._coverActiveLoads = 0;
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

  _getPendingCertDeepLink() {
    if (!NEXUS.APP || typeof NEXUS.APP.getPendingDeepLink !== 'function') return null;
    const dl = NEXUS.APP.getPendingDeepLink();
    if (dl && dl.type === 'cert_copy' && dl.docId) return dl;
    return null;
  },

  _consumePendingDeepLink() {
    const dl = this._getPendingCertDeepLink();
    if (!dl || !this.isUnlocked() || !this._loaded) return;

    if (NEXUS.APP && typeof NEXUS.APP.clearPendingDeepLink === 'function') {
      NEXUS.APP.clearPendingDeepLink();
    }

    const doc = this._items.find(x => x.id === dl.docId);
    if (!doc) {
      NEXUS.UI.toast('ไม่พบเอกสารที่ระบุในกระเป๋าเอกสารส่วนตัว', 'warning');
      return;
    }

    setTimeout(() => {
      if (!this.isUnlocked()) return;
      this.openCertCopyStudio(doc, {
        purpose: dl.purpose || '',
        fromDeepLink: true
      });
    }, 120);
  },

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

  openCertCopyStudio(doc, options = {}) {
    if (!doc) return;
    if (!doc.hasFile) {
      return NEXUS.UI.toast('เอกสารนี้ยังไม่มีรูปภาพแนบ กรุณากดแก้ไขเพื่ออัปโหลดรูปก่อน', 'warning');
    }
    if (String(doc.mimeType || '').toLowerCase() === 'application/pdf') {
      return NEXUS.UI.toast('สตูดิโอทำสำเนาถูกต้องรองรับไฟล์รูปภาพ (JPG, PNG, WebP) แนะนำอัปโหลดภาพถ่าย/สแกนของเอกสาร', 'warning');
    }
    if (NEXUS.TOOLS && NEXUS.TOOLS.cert_copy && typeof NEXUS.TOOLS.cert_copy.open === 'function') {
      NEXUS.TOOLS.cert_copy.open(doc, options);
      return;
    }
    NEXUS.UI.toast('พร้อมเชื่อมต่อสตูดิโอทำสำเนาถูกต้อง — ติดตั้งไฟล์ js/20_tool_cert_copy.js เพื่อใช้งานส่วนนี้', 'info');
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

    if (this._hasPin === false) {
      this._renderPinSetupScreen(el);
      if (window.lucide) window.lucide.createIcons({ nodes: [el] });
      return;
    }

    if (!this.isUnlocked()) {
      this._renderPinUnlockScreen(el);
      if (window.lucide) window.lucide.createIcons({ nodes: [el] });
      return;
    }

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
    const esc = NEXUS.UI.escapeHtml;
    const pendingDl = this._getPendingCertDeepLink();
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
        <p class="text-xs text-muted" style="margin-bottom:14px;">
          กรอกรหัส PIN 4–6 หลักเพื่อเข้าถึงเอกสารส่วนบุคคล (กดปุ่มด้านล่างหรือพิมพ์จากคีย์บอร์ด)
        </p>

        ${pendingDl ? `
          <div style="margin-bottom:14px;padding:10px 12px;border-radius:var(--radius-sm);background:var(--gold-50);border:1px solid var(--gold-500);text-align:left;">
            <div style="display:flex;align-items:center;justify-content:space-between;gap:6px;margin-bottom:3px;">
              <span style="font-weight:700;font-size:0.8rem;color:var(--gold-600);display:inline-flex;align-items:center;gap:5px;">
                <i data-lucide="zap" style="width:14px;height:14px;"></i> โหมดทำสำเนาถูกต้องด่วน
              </span>
              <button type="button" id="btnWalletCancelDeepLink" class="btn-icon-sm" title="ยกเลิกคำสั่งด่วน" style="width:22px;height:22px;">
                <i data-lucide="x" style="width:12px;height:12px;"></i>
              </button>
            </div>
            <div class="text-xs text-muted">
              ปลดล็อก PIN เสร็จแล้วจะเปิดสตูดิโอทำสำเนาถูกต้องทันที
              ${pendingDl.purpose ? `<div style="margin-top:4px;color:var(--navy-800);font-weight:600;">ลายน้ำ: "${esc(pendingDl.purpose)}"</div>` : ''}
            </div>
          </div>
        ` : ''}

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

    const btnCancelDl = el.querySelector('#btnWalletCancelDeepLink');
    if (btnCancelDl) {
      btnCancelDl.addEventListener('click', () => {
        if (NEXUS.APP && typeof NEXUS.APP.clearPendingDeepLink === 'function') {
          NEXUS.APP.clearPendingDeepLink();
        }
        this.render();
      });
    }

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
    const hasImageDocs = this._items.some(d => this._isPreviewableImageDoc(d));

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
          ${hasImageDocs ? `
            <button
              type="button"
              id="btnWalletToggleGlobalBlur"
              class="btn ${this._globalBlurImages ? 'btn-gold' : 'btn-outline'} btn-sm"
              title="สลับเบลอหรือแสดงภาพเอกสารทั้งหมดบนหน้านี้ (PDPA)"
            >
              <i data-lucide="${this._globalBlurImages ? 'eye' : 'eye-off'}"></i>
              <span>${this._globalBlurImages ? 'แสดงภาพทั้งหมด' : 'เบลอภาพทั้งหมด'}</span>
            </button>
          ` : ''}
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

      ${expiryAlerts.length > 0 ? `
        <div class="card" style="margin-bottom:14px;padding:12px 14px;border-left:4px solid var(--gold-500);background:var(--gold-50);">
          <div style="font-weight:700;font-size:0.86rem;color:var(--gold-600);margin-bottom:6px;display:flex;align-items:center;gap:6px;">
            <i data-lucide="alert-triangle" style="width:16px;height:16px;"></i>
            <span>แจ้งเตือนวันหมดอายุเอกสาร (${expiryAlerts.length} รายการ)</span>
          </div>
          <div style="display:flex;flex-wrap:wrap;gap:6px;">
            ${expiryAlerts.map(a => `
              <button type="button" class="badge ${a.daysLeft <= 0 ? 'badge-danger' : 'badge-warning'}" data-wd-open="${esc(a.doc.id)}" style="cursor:pointer;border:none;">
                ${esc(a.doc.title)}${a.suffix ? ` ${esc(a.suffix)}` : ''}: ${esc(a.text)}
              </button>
            `).join('')}
          </div>
        </div>
      ` : ''}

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
                placeholder="ค้นหาชื่อเอกสาร, เลข 13 หลัก, ทะเบียนรถ, เลขบัญชี, สังกัด, ชื่อระบบ หรือข้อความ OCR..."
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
    if (this._activeTab === 'docs') {
      this._observeCardCovers(el);
    }

    // หากเปิดมาจาก Deep Link (/cert ใน Telegram) -> เปิดสตูดิโอทำสำเนาถูกต้องให้อัตโนมัติทันที
    this._consumePendingDeepLink();
  },

  /* ==================== 5. การ์ดแสดงภาพเอกสารจริง + ชิปคัดลอก 1 คลิก ==================== */

  _isPreviewableImageDoc(doc) {
    if (!doc || !doc.hasFile) return false;
    const mime = String(doc.mimeType || '').toLowerCase();
    if (mime === 'application/pdf') return false;
    if (mime && !mime.startsWith('image/')) return false;
    return true;
  },

  _isDocBlurred(docId) {
    if (Object.prototype.hasOwnProperty.call(this._cardBlurOverrides, docId)) {
      return Boolean(this._cardBlurOverrides[docId]);
    }
    return Boolean(this._globalBlurImages);
  },

  _renderDocCoverHtml(doc, meta) {
    const esc = NEXUS.UI.escapeHtml;

    if (this._isPreviewableImageDoc(doc)) {
      const cached = this._imageCache[doc.id];
      const hasCachedImg = Boolean(cached && cached.dataUrl);
      const isMasked = this._isDocBlurred(doc.id);

      return `
        <div
          class="nx-card-cover ${hasCachedImg ? '' : 'is-loading'} ${isMasked ? 'is-masked' : ''}"
          data-wd-cover-id="${esc(doc.id)}"
        >
          <div class="nx-cover-fallback" style="--cover-accent:${meta.color};">
            <span class="nx-cover-brand-box">
              <i data-lucide="${meta.icon}"></i>
            </span>
            <span class="nx-cover-host-chip">${hasCachedImg ? esc(meta.label) : 'กำลังโหลดภาพต้นฉบับ...'}</span>
          </div>

          <img
            class="nx-cover-img is-photo ${hasCachedImg ? 'is-loaded' : ''} ${isMasked ? 'is-blurred' : ''}"
            ${hasCachedImg ? `src="${cached.dataUrl}"` : ''}
            alt="${esc(doc.title)}"
            loading="lazy"
          />

          <div class="nx-cover-blur-mask">
            <i data-lucide="eye-off"></i>
            <span>ซ่อนภาพ (PDPA)</span>
          </div>

          <div class="nx-cover-badge-left">
            <span class="nx-cover-pill">
              <i data-lucide="lock"></i> Private
            </span>
          </div>

          <div class="nx-cover-badge-right">
            <button
              type="button"
              class="nx-cover-action-btn"
              data-wd-toggle-blur="${esc(doc.id)}"
              title="${isMasked ? 'แสดงภาพหน้าการ์ด' : 'เบลอภาพหน้าการ์ด (PDPA)'}"
              aria-label="${isMasked ? 'แสดงภาพหน้าการ์ด' : 'เบลอภาพหน้าการ์ด'}"
            >
              <i data-lucide="${isMasked ? 'eye' : 'eye-off'}"></i>
            </button>
          </div>
        </div>
      `;
    }

    if (doc.hasFile) {
      const isPdf = String(doc.mimeType || '').toLowerCase() === 'application/pdf';
      return `
        <div class="nx-card-cover is-compact">
          <div class="nx-cover-fallback" style="--cover-accent:${isPdf ? '#be123c' : meta.color};">
            <span class="nx-cover-brand-box">
              <i data-lucide="${isPdf ? 'file-text' : meta.icon}"></i>
            </span>
            <span class="nx-cover-host-chip">${esc(doc.fileName || meta.label)}</span>
          </div>
          <div class="nx-cover-badge-left">
            <span class="nx-cover-pill ${isPdf ? 'pill-pdf' : ''}">
              <i data-lucide="file-text"></i> ${isPdf ? 'PDF' : 'ไฟล์แนบ'}
            </span>
          </div>
        </div>
      `;
    }

    const parsed = this._parseDocData(doc);
    const subTag =
      (doc.docType === 'credential' && parsed.systemName) ||
      (doc.docType === 'bookbank' && parsed.bankName) ||
      (doc.docType === 'vehicle' && parsed.vehicleModel) ||
      meta.label;

    return `
      <div class="nx-card-cover is-compact">
        <div class="nx-cover-fallback" style="--cover-accent:${meta.color};">
          <span class="nx-cover-brand-box">
            <i data-lucide="${meta.icon}"></i>
          </span>
          <span class="nx-cover-host-chip">${esc(subTag)}</span>
        </div>
        <div class="nx-cover-badge-left">
          <span class="nx-cover-pill">
            <i data-lucide="${doc.docType === 'credential' ? 'key-round' : 'shield'}"></i>
            ${doc.docType === 'credential' ? 'รหัสลับ' : 'ข้อมูลดิจิทัล'}
          </span>
        </div>
      </div>
    `;
  },

  _renderDocsGridHtml() {
    const esc = NEXUS.UI.escapeHtml;
    const list = this._getFilteredDocs();
    this._cardCopyMap = {};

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
              ? 'เก็บเอกสารสำคัญพร้อมภาพตัวอย่างหน้าการ์ด ชุดช่องกรอกตามประเภท คัดลอก 1 คลิก ถอดข้อความ OCR และทำสำเนาถูกต้องพร้อมแชร์ QR หมดอายุอัตโนมัติ'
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

    let copySeq = 0;

    return `
      <div class="vault-grid">
        ${list.map(doc => {
          const meta = this._getTypeMeta(doc.docType);
          const expInfo = this._getDocExpiryBadge(doc);
          const copyChips = this._buildQuickCopyChips(doc);

          return `
            <article class="vault-card card-interactive" data-wd-open="${esc(doc.id)}" style="border-top:4px solid ${meta.color};">
              ${this._renderDocCoverHtml(doc, meta)}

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

              ${copyChips.length > 0 ? `
                <div style="display:flex;flex-wrap:wrap;gap:6px;margin:4px 0;">
                  ${copyChips.map(ch => {
                    const cid = 'cp_' + (++copySeq);
                    this._cardCopyMap[cid] = { value: ch.copyValue, label: ch.toastLabel };
                    return `
                      <button
                        type="button"
                        class="check-chip"
                        data-wd-copy-id="${cid}"
                        title="คลิกเพื่อคัดลอก ${esc(ch.toastLabel)}"
                        style="padding:4px 9px;font-size:0.76rem;cursor:pointer;max-width:100%;"
                      >
                        <i data-lucide="${ch.isSecret ? 'key-round' : 'copy'}" style="width:12px;height:12px;color:${meta.color};flex-shrink:0;"></i>
                        <span style="white-space:nowrap;overflow:hidden;text-overflow:ellipsis;max-width:210px;">
                          <strong>${esc(ch.shortLabel)}:</strong> ${esc(ch.displayValue)}
                        </span>
                      </button>
                    `;
                  }).join('')}
                </div>
              ` : `
                <p class="text-xs text-muted" style="margin:4px 0;">
                  ${doc.ocrText ? 'มีข้อความ OCR ที่ถอดไว้แล้ว — คลิกการ์ดเพื่อเปิดดูหรือคัดลอก' : 'คลิกการ์ดเพื่อดูรายละเอียด รูปต้นฉบับ หรือกดปุ่ม OCR'}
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

  /* ==================== 5.1 ระบบ Lazy Load ภาพ Private & คิวจำกัดงานพร้อมกัน ==================== */

  _disconnectCoverObserver() {
    if (this._coverObserver) {
      try { this._coverObserver.disconnect(); } catch (e) {}
      this._coverObserver = null;
    }
  },

  _observeCardCovers(scope) {
    this._disconnectCoverObserver();
    if (!scope || !this.isUnlocked()) return;

    const covers = scope.querySelectorAll('[data-wd-cover-id]');
    if (!covers || covers.length === 0) return;

    const pendingCovers = [];
    covers.forEach(coverEl => {
      const docId = coverEl.getAttribute('data-wd-cover-id');
      if (!docId) return;
      const cached = this._imageCache[docId];
      if (cached && cached.dataUrl) {
        this._applyCoverImageToEl(coverEl, cached);
      } else {
        pendingCovers.push(coverEl);
      }
    });

    if (pendingCovers.length === 0) return;

    if (typeof window.IntersectionObserver === 'function') {
      this._coverObserver = new IntersectionObserver((entries, obs) => {
        entries.forEach(entry => {
          if (!entry.isIntersecting) return;
          const el = entry.target;
          obs.unobserve(el);
          const docId = el.getAttribute('data-wd-cover-id');
          if (docId) this._enqueueCoverLoad(docId);
        });
      }, { rootMargin: '180px 0px', threshold: 0.01 });

      pendingCovers.forEach(el => this._coverObserver.observe(el));
    } else {
      pendingCovers.forEach(el => {
        const docId = el.getAttribute('data-wd-cover-id');
        if (docId) this._enqueueCoverLoad(docId);
      });
    }
  },

  _enqueueCoverLoad(docId) {
    if (!docId || !this.isUnlocked()) return;
    if (this._imageCache[docId] && this._imageCache[docId].dataUrl) {
      this._applyCoverImageById(docId, this._imageCache[docId]);
      return;
    }
    if (this._coverQueuedSet.has(docId)) return;
    this._coverQueuedSet.add(docId);
    this._coverLoadQueue.push(docId);
    this._drainCoverQueue();
  },

  _drainCoverQueue() {
    while (
      this._coverActiveLoads < this._coverMaxConcurrent &&
      this._coverLoadQueue.length > 0 &&
      this.isUnlocked()
    ) {
      const docId = this._coverLoadQueue.shift();
      this._coverActiveLoads++;

      this.loadDocImage(docId)
        .then(imgObj => {
          if (this.isUnlocked()) {
            this._applyCoverImageById(docId, imgObj);
          }
        })
        .catch(() => {
          const coverEl = this._findCoverElById(docId);
          if (coverEl) {
            coverEl.classList.remove('is-loading');
            const chip = coverEl.querySelector('.nx-cover-host-chip');
            if (chip) chip.textContent = 'แตะเพื่อเปิดดูภาพ';
          }
        })
        .finally(() => {
          this._coverActiveLoads = Math.max(0, this._coverActiveLoads - 1);
          this._coverQueuedSet.delete(docId);
          this._drainCoverQueue();
        });
    }
  },

  _findCoverElById(docId) {
    const covers = document.querySelectorAll('#walletTabBody [data-wd-cover-id]');
    for (let i = 0; i < covers.length; i++) {
      if (covers[i].getAttribute('data-wd-cover-id') === docId) return covers[i];
    }
    return null;
  },

  _applyCoverImageById(docId, imgObj) {
    const coverEl = this._findCoverElById(docId);
    if (coverEl) this._applyCoverImageToEl(coverEl, imgObj);
  },

  _applyCoverImageToEl(coverEl, imgObj) {
    if (!coverEl) return;
    coverEl.classList.remove('is-loading');
    const img = coverEl.querySelector('img.nx-cover-img');
    if (img && imgObj && imgObj.dataUrl && String(imgObj.mimeType || '').startsWith('image/')) {
      if (img.getAttribute('src') !== imgObj.dataUrl) {
        img.src = imgObj.dataUrl;
      }
      img.classList.add('is-loaded');
    } else {
      const chip = coverEl.querySelector('.nx-cover-host-chip');
      if (chip) chip.textContent = (imgObj && imgObj.fileName) ? imgObj.fileName : 'แตะเพื่อเปิดดูไฟล์';
    }
  },

  _updateCoverBlurDom(coverEl, isMasked) {
    if (!coverEl) return;
    coverEl.classList.toggle('is-masked', isMasked);
    const img = coverEl.querySelector('img.nx-cover-img');
    if (img) img.classList.toggle('is-blurred', isMasked);

    const btn = coverEl.querySelector('[data-wd-toggle-blur]');
    if (btn) {
      btn.setAttribute('title', isMasked ? 'แสดงภาพหน้าการ์ด' : 'เบลอภาพหน้าการ์ด (PDPA)');
      btn.setAttribute('aria-label', isMasked ? 'แสดงภาพหน้าการ์ด' : 'เบลอภาพหน้าการ์ด');
      btn.innerHTML = `<i data-lucide="${isMasked ? 'eye' : 'eye-off'}"></i>`;
      if (window.lucide) window.lucide.createIcons({ nodes: [btn] });
    }
  },

  _toggleGlobalBlurInPlace() {
    this._globalBlurImages = !this._globalBlurImages;
    this._cardBlurOverrides = {};

    document.querySelectorAll('#walletTabBody [data-wd-cover-id]').forEach(coverEl => {
      this._updateCoverBlurDom(coverEl, this._globalBlurImages);
    });

    const btn = document.getElementById('btnWalletToggleGlobalBlur');
    if (btn) {
      btn.classList.toggle('btn-gold', this._globalBlurImages);
      btn.classList.toggle('btn-outline', !this._globalBlurImages);
      btn.innerHTML = `<i data-lucide="${this._globalBlurImages ? 'eye' : 'eye-off'}"></i><span>${this._globalBlurImages ? 'แสดงภาพทั้งหมด' : 'เบลอภาพทั้งหมด'}</span>`;
      if (window.lucide) window.lucide.createIcons({ nodes: [btn] });
    }

    NEXUS.UI.toast(
      this._globalBlurImages ? 'เบลอภาพเอกสารทั้งหมดเพื่อความเป็นส่วนตัวแล้ว' : 'แสดงภาพเอกสารทั้งหมดแล้ว',
      'info'
    );
  },

  _buildQuickCopyChips(doc) {
    const d = this._parseDocData(doc);
    const t = doc.docType || 'other';
    const chips = [];
    const cut = (str, n = 26) => (str.length > n ? str.slice(0, n) + '…' : str);

    if (t === 'id_card') {
      if (d.idNumber) chips.push({ shortLabel: '13 หลัก', displayValue: d.idNumber, copyValue: this._cleanDigits(d.idNumber), toastLabel: 'เลขบัตรประชาชน (ตัดขีด)' });
      if (d.holderName) chips.push({ shortLabel: 'ชื่อ', displayValue: cut(d.holderName), copyValue: d.holderName, toastLabel: 'ชื่อ-สกุล' });
      if (d.laserCode) chips.push({ shortLabel: 'Laser ID', displayValue: '••••••••', copyValue: d.laserCode, toastLabel: 'เลขหลังบัตร (Laser ID)', isSecret: true });
      if (d.address) chips.push({ shortLabel: 'ที่อยู่', displayValue: cut(d.address, 24), copyValue: d.address, toastLabel: 'ที่อยู่ตามบัตร' });
    } else if (t === 'gov_card') {
      if (d.idNumber) chips.push({ shortLabel: 'เลขบัตร', displayValue: d.idNumber, copyValue: d.idNumber, toastLabel: 'เลขบัตรข้าราชการ' });
      const combined = [d.holderName, d.position, d.department].filter(Boolean).join(' ');
      if (combined) chips.push({ shortLabel: 'ชื่อ-สังกัด', displayValue: cut(combined, 28), copyValue: combined, toastLabel: 'ชื่อ-ตำแหน่ง-สังกัด' });
    } else if (t === 'license') {
      if (d.idNumber) chips.push({ shortLabel: 'เลขใบอนุญาต', displayValue: d.idNumber, copyValue: d.idNumber, toastLabel: 'เลขที่ใบอนุญาตขับขี่' });
      if (d.licenseType) chips.push({ shortLabel: 'ประเภท', displayValue: cut(d.licenseType, 22), copyValue: d.licenseType, toastLabel: 'ประเภทใบอนุญาต' });
    } else if (t === 'passport') {
      if (d.idNumber) chips.push({ shortLabel: 'Passport', displayValue: d.idNumber, copyValue: d.idNumber, toastLabel: 'เลขที่หนังสือเดินทาง' });
      if (d.holderName) chips.push({ shortLabel: 'Name', displayValue: cut(d.holderName), copyValue: d.holderName, toastLabel: 'ชื่อ-สกุลภาษาอังกฤษ' });
    } else if (t === 'bookbank') {
      if (d.accountNo) {
        const bankShort = d.bankName ? d.bankName.split('(')[0].trim() : 'เลขบัญชี';
        chips.push({ shortLabel: bankShort, displayValue: d.accountNo, copyValue: this._cleanDigits(d.accountNo), toastLabel: 'เลขที่บัญชี (ตัดขีดแล้ว)' });
      }
      if (d.promptPay) chips.push({ shortLabel: 'พร้อมเพย์', displayValue: d.promptPay, copyValue: this._cleanDigits(d.promptPay), toastLabel: 'เลขพร้อมเพย์ (ตัดขีดแล้ว)' });
      if (d.holderName) chips.push({ shortLabel: 'ชื่อบัญชี', displayValue: cut(d.holderName), copyValue: d.holderName, toastLabel: 'ชื่อบัญชี' });
    } else if (t === 'vehicle') {
      if (d.idNumber) chips.push({ shortLabel: 'ทะเบียน', displayValue: d.idNumber, copyValue: d.idNumber, toastLabel: 'เลขทะเบียนรถ' });
      if (d.vehicleModel) chips.push({ shortLabel: 'รุ่นรถ', displayValue: cut(d.vehicleModel, 22), copyValue: d.vehicleModel, toastLabel: 'ยี่ห้อ/รุ่นรถ' });
      if (d.insuranceInfo) chips.push({ shortLabel: 'ประกัน', displayValue: cut(d.insuranceInfo, 22), copyValue: d.insuranceInfo, toastLabel: 'ข้อมูลประกันภัย' });
    } else if (t === 'house_reg') {
      if (d.idNumber) chips.push({ shortLabel: 'รหัสบ้าน', displayValue: d.idNumber, copyValue: this._cleanDigits(d.idNumber), toastLabel: 'เลขรหัสประจำบ้าน 11 หลัก' });
      if (d.address) {
        const fullAddr = d.idNumber ? `${d.address} (รหัสประจำบ้าน ${d.idNumber})` : d.address;
        chips.push({ shortLabel: 'ที่อยู่เต็ม', displayValue: cut(d.address, 24), copyValue: fullAddr, toastLabel: 'ที่อยู่พร้อมรหัสประจำบ้าน' });
      }
    } else if (t === 'name_change') {
      if (d.holderName) chips.push({ shortLabel: 'ชื่อใหม่', displayValue: cut(d.holderName), copyValue: d.holderName, toastLabel: 'ชื่อ-สกุลใหม่' });
      if (d.oldName) chips.push({ shortLabel: 'ชื่อเดิม', displayValue: cut(d.oldName), copyValue: d.oldName, toastLabel: 'ชื่อ-สกุลเดิม' });
      if (d.idNumber) chips.push({ shortLabel: 'เลขหนังสือ', displayValue: d.idNumber, copyValue: d.idNumber, toastLabel: 'เลขที่หนังสือสำคัญ' });
    } else if (t === 'credential') {
      if (d.username) chips.push({ shortLabel: 'User', displayValue: cut(d.username, 22), copyValue: d.username, toastLabel: 'ชื่อผู้ใช้งาน (Username)' });
      if (d.secretValue) chips.push({ shortLabel: 'รหัสผ่าน', displayValue: '••••••••', copyValue: d.secretValue, toastLabel: 'รหัสผ่าน / PIN', isSecret: true });
      if (d.systemName) chips.push({ shortLabel: 'ระบบ', displayValue: cut(d.systemName, 20), copyValue: d.systemName, toastLabel: 'ชื่อระบบ/URL' });
    } else {
      if (d.idNumber) chips.push({ shortLabel: 'เลขที่', displayValue: d.idNumber, copyValue: d.idNumber, toastLabel: 'เลขที่เอกสาร' });
      if (d.holderName) chips.push({ shortLabel: 'ชื่อ/หน่วยงาน', displayValue: cut(d.holderName), copyValue: d.holderName, toastLabel: 'ชื่อ/หน่วยงาน' });
      if (d.accountNo) chips.push({ shortLabel: 'บัญชี', displayValue: d.accountNo, copyValue: this._cleanDigits(d.accountNo), toastLabel: 'เลขที่บัญชี' });
      if (d.address) chips.push({ shortLabel: 'รายละเอียด', displayValue: cut(d.address, 24), copyValue: d.address, toastLabel: 'รายละเอียด' });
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

  /* ==================== 7. หน้าต่างดูเอกสาร & รูป Private (Preview Drawer + Masking + 1-Click Copy) ==================== */

  async openDocPreview(doc) {
    if (!doc) return;
    const esc = NEXUS.UI.escapeHtml;
    const meta = this._getTypeMeta(doc.docType);
    const parsed = this._parseDocData(doc);
    const schema = this._getSchema(doc.docType);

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

    const previewFields = [];
    const usedKeys = new Set();

    schema.forEach(f => {
      usedKeys.add(f.key);
      if (typeof f.hideWhen === 'function' && f.hideWhen(parsed)) return;
      const rawVal = String(parsed[f.key] || '').trim();
      if (!rawVal) return;

      let displayVal = rawVal;
      let copyVal = rawVal;
      let badgeHtml = '';

      if (f.type === 'date') {
        displayVal = NEXUS.UI.formatDateTH(rawVal);
        if (f.key === 'expiryDate' || f.key === 'insuranceExpiry') {
          const threshold = (doc.docType === 'passport' && f.key === 'expiryDate') ? 180 : 60;
          const st = this._getDateExpiryStatus(rawVal, threshold);
          if (st) badgeHtml = ` <span class="badge ${st.cls}" style="font-size:0.68rem;margin-left:4px;">${esc(st.label)}</span>`;
        }
      }

      if (f.copyCleanDigits) {
        copyVal = this._cleanDigits(rawVal);
      }

      previewFields.push({
        key: f.key,
        label: f.label.replace(/\s*\([^)]*เตือน[^)]*\)/g, ''),
        rawVal,
        displayVal,
        copyVal,
        copyHint: f.copyCleanDigits ? 'คัดลอก (ตัดขีดอัตโนมัติ)' : 'คัดลอก',
        masked: Boolean(f.masked),
        badgeHtml
      });
    });

    const legacyFallbacks = [
      { key: 'idNumber',   label: 'เลขประจำตัว' },
      { key: 'holderName', label: 'ชื่อ-สกุลบนเอกสาร' },
      { key: 'bankName',   label: 'ชื่อธนาคาร' },
      { key: 'accountNo',  label: 'เลขที่บัญชีธนาคาร', copyCleanDigits: true },
      { key: 'address',    label: 'ที่อยู่' },
      { key: 'issueDate',  label: 'วันที่ออกเอกสาร', isDate: true },
      { key: 'expiryDate', label: 'วันหมดอายุ', isDate: true }
    ];
    legacyFallbacks.forEach(lf => {
      if (usedKeys.has(lf.key)) return;
      const rawVal = String(parsed[lf.key] || '').trim();
      if (!rawVal) return;
      previewFields.push({
        key: lf.key,
        label: lf.label,
        rawVal,
        displayVal: lf.isDate ? NEXUS.UI.formatDateTH(rawVal) : rawVal,
        copyVal: lf.copyCleanDigits ? this._cleanDigits(rawVal) : rawVal,
        copyHint: 'คัดลอก',
        masked: false,
        badgeHtml: ''
      });
    });

    if (parsed._plainNotes) {
      previewFields.push({
        key: '_plainNotes',
        label: 'หมายเหตุเพิ่มเติม',
        rawVal: parsed._plainNotes,
        displayVal: parsed._plainNotes,
        copyVal: parsed._plainNotes,
        copyHint: 'คัดลอกหมายเหตุ',
        masked: false,
        badgeHtml: ''
      });
    }

    const comboCopy = this._buildComboCopyAction(doc.docType, parsed);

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

      ${previewFields.length > 0 ? `
        <div class="reader-card" style="background:var(--bg-surface);">
          <div style="display:flex;align-items:center;justify-content:space-between;gap:8px;flex-wrap:wrap;margin-bottom:8px;">
            <span style="font-weight:700;font-size:0.9rem;">ข้อมูลสำคัญ (${esc(meta.label)})</span>
            ${comboCopy ? `
              <button type="button" id="wdPvComboCopy" class="btn btn-outline btn-sm" style="font-size:0.75rem;padding:4px 10px;">
                <i data-lucide="clipboard-copy"></i> ${esc(comboCopy.btnLabel)}
              </button>
            ` : ''}
          </div>
          <div style="display:flex;flex-direction:column;gap:8px;">
            ${previewFields.map((f, idx) => `
              <div style="display:flex;align-items:center;justify-content:space-between;gap:10px;padding:9px 11px;border-radius:var(--radius-sm);background:var(--bg-subtle);border:1px solid var(--border-color);">
                <div style="min-width:0;flex:1;">
                  <div class="text-xs text-muted">${esc(f.label)}${f.badgeHtml}</div>
                  <div
                    id="wdPvFieldVal_${idx}"
                    style="font-weight:600;font-size:0.92rem;word-break:break-word;margin-top:2px;${f.masked ? 'letter-spacing:0.12em;' : ''}"
                  >${f.masked ? '••••••••••••' : esc(f.displayVal)}</div>
                </div>
                <div style="display:flex;align-items:center;gap:4px;flex-shrink:0;">
                  ${f.masked ? `
                    <button type="button" class="btn-icon-sm" data-pv-reveal="${idx}" title="กดเพื่อแสดง/ซ่อนข้อมูลลับ" aria-label="แสดงหรือซ่อนข้อมูล">
                      <i data-lucide="eye"></i>
                    </button>
                  ` : ''}
                  <button type="button" class="btn-icon-sm" data-pv-copy-idx="${idx}" title="${esc(f.copyHint)}" aria-label="${esc(f.copyHint)}">
                    <i data-lucide="copy"></i>
                  </button>
                </div>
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

    const btnCert = document.getElementById('wdPvCert');
    if (btnCert) {
      btnCert.addEventListener('click', () => {
        NEXUS.UI.closePreview();
        this.openCertCopyStudio(doc);
      });
    }

    const btnOcr = document.getElementById('wdPvOcr');
    if (btnOcr) btnOcr.addEventListener('click', () => this._runOcrOnSavedDoc(doc));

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

    const btnCombo = document.getElementById('wdPvComboCopy');
    if (btnCombo && comboCopy) {
      btnCombo.addEventListener('click', () => NEXUS.UI.copyText(comboCopy.copyText, comboCopy.toastMsg));
    }

    document.querySelectorAll('#previewDrawerBody [data-pv-copy-idx]').forEach(btn => {
      btn.addEventListener('click', () => {
        const idx = Number(btn.getAttribute('data-pv-copy-idx'));
        const f = previewFields[idx];
        if (!f) return;
        NEXUS.UI.copyText(f.copyVal, `คัดลอก${f.label}แล้ว`);
      });
    });

    document.querySelectorAll('#previewDrawerBody [data-pv-reveal]').forEach(btn => {
      let revealed = false;
      btn.addEventListener('click', () => {
        const idx = Number(btn.getAttribute('data-pv-reveal'));
        const f = previewFields[idx];
        const valEl = document.getElementById(`wdPvFieldVal_${idx}`);
        if (!f || !valEl) return;
        revealed = !revealed;
        valEl.textContent = revealed ? f.displayVal : '••••••••••••';
        valEl.style.letterSpacing = revealed ? 'normal' : '0.12em';
        btn.innerHTML = `<i data-lucide="${revealed ? 'eye-off' : 'eye'}"></i>`;
        if (window.lucide) window.lucide.createIcons({ nodes: [btn] });
      });
    });

    if (doc.hasFile) {
      this._hydratePreviewImage(doc);
    }
  },

  _buildComboCopyAction(docType, parsed) {
    if (docType === 'gov_card') {
      const parts = [parsed.holderName, parsed.position, parsed.department].filter(Boolean);
      if (parts.length >= 2) {
        return {
          btnLabel: 'คัดลอกชื่อ-ตำแหน่ง-สังกัด',
          copyText: parts.join(' '),
          toastMsg: 'คัดลอกชื่อ ตำแหน่ง และสังกัดแล้ว'
        };
      }
    }
    if (docType === 'bookbank' && parsed.accountNo) {
      const lines = [
        parsed.bankName ? `ธนาคาร: ${parsed.bankName}` : '',
        `เลขที่บัญชี: ${this._cleanDigits(parsed.accountNo)}`,
        parsed.holderName ? `ชื่อบัญชี: ${parsed.holderName}` : ''
      ].filter(Boolean);
      return {
        btnLabel: 'คัดลอกข้อมูลโอนเงิน',
        copyText: lines.join('\n'),
        toastMsg: 'คัดลอกข้อมูลบัญชีสำหรับโอนเงินแล้ว'
      };
    }
    if (docType === 'house_reg' && parsed.address) {
      const text = parsed.idNumber
        ? `${parsed.address}\nรหัสประจำบ้าน: ${parsed.idNumber}`
        : parsed.address;
      return {
        btnLabel: 'คัดลอกที่อยู่ + รหัสบ้าน',
        copyText: text,
        toastMsg: 'คัดลอกที่อยู่พร้อมเลขรหัสประจำบ้านแล้ว'
      };
    }
    return null;
  },

  async _hydratePreviewImage(doc) {
    const stage = document.getElementById('wdPvImageStage');
    if (!stage) return;

    try {
      const imgObj = await this.loadDocImage(doc.id);
      const esc = NEXUS.UI.escapeHtml;
      if (!document.getElementById('wdPvImageStage')) return;

      this._applyCoverImageById(doc.id, imgObj);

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

  /* ==================== 8. เพิ่ม / แก้ไขเอกสารส่วนตัว (Dynamic Schema-Driven Form + Full OCR Auto-Fill) ==================== */

  openFormModal(editDoc = null) {
    const isEdit = Boolean(editDoc);
    const esc = NEXUS.UI.escapeHtml;
    this._selectedUploadFile = null;

    const parsed = isEdit ? this._parseDocData(editDoc) : {};
    this._draftFormValues = Object.assign({}, parsed);

    const curType = isEdit ? (editDoc.docType || 'other') : 'id_card';
    const curTitle = isEdit ? (editDoc.title || '') : this._getTypeMeta(curType).label;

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
            <input type="text" id="wdTitle" value="${esc(curTitle)}" placeholder="เช่น บัตรประชาชน (ล่าสุด) หรือ บัญชีกรุงไทย" required />
          </div>
        </div>

        <div class="dropzone" id="wdDropzone" style="padding:14px;">
          <i data-lucide="image-plus"></i>
          <div style="font-weight:600;font-size:0.88rem;" id="wdFileLabel">
            ${isEdit && editDoc.hasFile
              ? `มีรูปต้นฉบับแล้ว (${esc(editDoc.fileName || 'ไฟล์เดิม')}) — คลิกหรือลากวางเพื่อเปลี่ยนรูป`
              : 'คลิกเลือกรูปเอกสาร หรือลากวางที่นี่ (JPG, PNG, WebP, PDF — ไม่บังคับสำหรับรหัสผ่าน/PIN)'}
          </div>
          <div class="text-xs text-muted" style="margin-top:3px;">จัดเก็บในโฟลเดอร์ส่วนตัว (Private) ไม่เปิดแชร์สาธารณะ</div>
          <input type="file" id="wdFileInput" accept="image/*,application/pdf" class="hidden" />
        </div>

        <div style="display:flex;align-items:center;justify-content:space-between;flex-wrap:wrap;gap:8px;padding:9px 12px;border-radius:var(--radius-sm);background:var(--navy-50);border:1px solid var(--border-strong);">
          <span class="text-xs text-muted">ถอดข้อความภาษาไทยและเติมข้อมูลลงทุกช่องอัตโนมัติ (ชื่อ, เลขบัตร, วันที่, ที่อยู่, บัญชี)</span>
          <button
            type="button"
            id="btnWdFormOcr"
            class="btn btn-gold btn-sm"
            ${!(isEdit && editDoc.hasFile) ? 'disabled' : ''}
          >
            <i data-lucide="scan-text"></i> ถอดข้อความ OCR ทันที
          </button>
        </div>

        <div id="wdDynamicSection" style="padding:12px 14px;border-radius:var(--radius-md);background:var(--bg-subtle);border:1px solid var(--border-color);display:flex;flex-direction:column;gap:10px;">
          <div style="display:flex;align-items:center;justify-content:space-between;gap:8px;">
            <span id="wdDynamicHeading" style="font-weight:700;font-size:0.86rem;color:var(--navy-800);display:inline-flex;align-items:center;gap:6px;">
              <i data-lucide="${esc(this._getTypeMeta(curType).icon)}" style="width:15px;height:15px;"></i>
              <span>รายละเอียด: ${esc(this._getTypeMeta(curType).label)}</span>
            </span>
            <span class="text-xs text-muted">ปรับช่องกรอกตามประเภทอัตโนมัติ</span>
          </div>
          <div id="wdDynamicFieldsHost" style="display:flex;flex-direction:column;gap:10px;"></div>
        </div>

        <div class="form-group">
          <label for="wdOcrText">ข้อความที่ถอดจากรูป (OCR Text — แก้ไขเพิ่มเติมได้)</label>
          <textarea id="wdOcrText" class="font-doc" rows="3" placeholder="กดปุ่ม 'ถอดข้อความ OCR ทันที' ด้านบน หรือพิมพ์รายละเอียดเพิ่มเติม...">${isEdit ? esc(editDoc.ocrText) : ''}</textarea>
        </div>

        <div class="form-group">
          <label for="wdNotes">หมายเหตุเพิ่มเติม</label>
          <input type="text" id="wdNotes" value="${esc(parsed._plainNotes || '')}" placeholder="บันทึกช่วยจำเพิ่มเติม..." />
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

    this._renderDynamicFields(curType);
    this._bindFormEvents(editDoc);
  },

  _renderDynamicFields(docType) {
    const host = document.getElementById('wdDynamicFieldsHost');
    const heading = document.getElementById('wdDynamicHeading');
    if (!host) return;

    const esc = NEXUS.UI.escapeHtml;
    const meta = this._getTypeMeta(docType);
    const schema = this._getSchema(docType);
    const vals = this._draftFormValues || {};

    if (heading) {
      heading.innerHTML = `<i data-lucide="${esc(meta.icon)}" style="width:15px;height:15px;color:${meta.color};"></i><span>รายละเอียด: ${esc(meta.label)}</span>`;
      if (window.lucide) window.lucide.createIcons({ nodes: [heading] });
    }

    const renderSingleField = (f) => {
      const rawVal = vals[f.key] != null ? String(vals[f.key]) : '';
      const val = f.type === 'date' ? this._toInputDate(rawVal) : rawVal;
      const isHidden = typeof f.hideWhen === 'function' && f.hideWhen(vals);
      const id = `wdDyn_${f.key}`;

      let controlHtml = '';
      if (f.type === 'textarea') {
        controlHtml = `<textarea id="${id}" data-wd-field="${esc(f.key)}" rows="2" placeholder="${esc(f.placeholder || '')}">${esc(val)}</textarea>`;
      } else if (f.type === 'select') {
        const opts = Array.isArray(f.options) ? f.options : [];
        const hasVal = val && opts.includes(val);
        controlHtml = `
          <select id="${id}" data-wd-field="${esc(f.key)}">
            ${!hasVal && val ? `<option value="${esc(val)}" selected>${esc(val)}</option>` : ''}
            ${opts.map((o, i) => `<option value="${esc(o)}"${(val === o || (!val && i === 0)) ? ' selected' : ''}>${esc(o)}</option>`).join('')}
          </select>
        `;
      } else if (f.type === 'secret') {
        controlHtml = `
          <div style="position:relative;display:flex;align-items:center;">
            <input
              type="password"
              id="${id}"
              data-wd-field="${esc(f.key)}"
              value="${esc(val)}"
              placeholder="${esc(f.placeholder || '')}"
              autocomplete="new-password"
              style="width:100%;padding-right:38px;"
            />
            <button
              type="button"
              class="btn-icon-sm"
              data-wd-toggle-secret="${id}"
              title="แสดง/ซ่อนข้อมูลลับ"
              style="position:absolute;right:5px;width:28px;height:28px;"
            >
              <i data-lucide="eye"></i>
            </button>
          </div>
        `;
      } else if (f.type === 'date') {
        controlHtml = `<input type="date" id="${id}" data-wd-field="${esc(f.key)}" value="${esc(val)}" />`;
      } else {
        controlHtml = `<input type="text" id="${id}" data-wd-field="${esc(f.key)}" value="${esc(val)}" placeholder="${esc(f.placeholder || '')}" autocomplete="off" />`;
      }

      return `
        <div class="form-group wd-dyn-field-wrap${isHidden ? ' hidden' : ''}" data-wd-wrap="${esc(f.key)}" style="margin-bottom:0;">
          <label for="${id}">${esc(f.label)}</label>
          ${controlHtml}
        </div>
      `;
    };

    let html = '';
    let pairBuf = [];

    const flushPair = () => {
      if (pairBuf.length === 0) return;
      if (pairBuf.length === 1) {
        html += renderSingleField(pairBuf[0]);
      } else {
        html += `<div class="form-row">${pairBuf.map(renderSingleField).join('')}</div>`;
      }
      pairBuf = [];
    };

    schema.forEach(f => {
      if (f.fullWidth) {
        flushPair();
        html += renderSingleField(f);
      } else {
        pairBuf.push(f);
        if (pairBuf.length === 2) flushPair();
      }
    });
    flushPair();

    host.innerHTML = html;

    host.querySelectorAll('[data-wd-toggle-secret]').forEach(btn => {
      btn.addEventListener('click', () => {
        const targetId = btn.getAttribute('data-wd-toggle-secret');
        const inputEl = document.getElementById(targetId);
        if (!inputEl) return;
        const nextType = inputEl.type === 'password' ? 'text' : 'password';
        inputEl.type = nextType;
        btn.innerHTML = `<i data-lucide="${nextType === 'text' ? 'eye-off' : 'eye'}"></i>`;
        if (window.lucide) window.lucide.createIcons({ nodes: [btn] });
      });
    });

    const syncConditions = () => {
      this._captureCurrentDynamicValues();
      schema.forEach(f => {
        if (typeof f.hideWhen !== 'function') return;
        const wrap = host.querySelector(`[data-wd-wrap="${f.key}"]`);
        if (wrap) wrap.classList.toggle('hidden', Boolean(f.hideWhen(this._draftFormValues)));
      });
    };

    host.querySelectorAll('[data-wd-field]').forEach(el => {
      el.addEventListener('change', syncConditions);
      el.addEventListener('input', () => {
        const k = el.getAttribute('data-wd-field');
        if (k) this._draftFormValues[k] = el.value;
      });
    });

    if (window.lucide) window.lucide.createIcons({ nodes: [host] });
  },

  _captureCurrentDynamicValues() {
    const host = document.getElementById('wdDynamicFieldsHost');
    if (!host) return;
    host.querySelectorAll('[data-wd-field]').forEach(el => {
      const k = el.getAttribute('data-wd-field');
      if (k) this._draftFormValues[k] = el.value;
    });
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
    if (typeSel) {
      typeSel.addEventListener('change', () => {
        this._captureCurrentDynamicValues();
        const nextType = typeSel.value || 'other';
        this._renderDynamicFields(nextType);

        if (titleEl && !isEdit) {
          const meta = this._getTypeMeta(nextType);
          if (!titleEl.value.trim() || defaultTitleSet.has(titleEl.value.trim())) {
            titleEl.value = meta.label;
          }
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
          const rawText = String(res.text || '').trim();
          const ocrEl = document.getElementById('wdOcrText');
          if (ocrEl && rawText) ocrEl.value = rawText;

          const merged = this._mergeOcrExtractedData(rawText, res.extracted || {});
          const filledCount = this._applyOcrToOpenForm(merged, isEdit, defaultTitleSet);

          if (filledCount > 0) {
            NEXUS.UI.toast(`ถอดข้อความ OCR และเติมข้อมูลอัตโนมัติ ${filledCount} ช่องแล้ว กรุณาตรวจสอบก่อนบันทึก`, 'success');
          } else if (rawText) {
            NEXUS.UI.toast('ถอดข้อความ OCR เสร็จแล้ว (กรุณาตรวจสอบข้อความในช่อง OCR Text)', 'info');
          } else {
            NEXUS.UI.toast('ไม่พบข้อความที่อ่านได้ในรูปภาพนี้', 'warning');
          }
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

  _applyOcrToOpenForm(extracted, isEdit, defaultTitleSet) {
    if (!extracted || typeof extracted !== 'object') return 0;

    this._captureCurrentDynamicValues();
    const typeSel = document.getElementById('wdDocType');
    const titleEl = document.getElementById('wdTitle');

    const hasManualInput = Object.keys(this._draftFormValues || {}).some(k => {
      if (k === '_plainNotes' || k === '_extra') return false;
      const f = this._getSchema(typeSel ? typeSel.value : 'other').find(x => x.key === k);
      if (f && f.type === 'select') return false;
      return Boolean(String(this._draftFormValues[k] || '').trim());
    });

    if (!isEdit && typeSel && extracted.docType && extracted.docType !== typeSel.value && !hasManualInput) {
      typeSel.value = extracted.docType;
      this._renderDynamicFields(extracted.docType);
    }

    const activeType = (typeSel && typeSel.value) || 'other';
    if (!isEdit && titleEl) {
      const curTitle = titleEl.value.trim();
      const suggestedTitle = extracted.title || this._getTypeMeta(activeType).label;
      if (suggestedTitle && (!curTitle || defaultTitleSet.has(curTitle))) {
        titleEl.value = suggestedTitle;
      }
    }

    Object.keys(extracted).forEach(k => {
      if (k === 'docType' || k === 'title') return;
      const v = String(extracted[k] || '').trim();
      if (v && !String(this._draftFormValues[k] || '').trim()) {
        this._draftFormValues[k] = v;
      }
    });

    const schema = this._getSchema(activeType);
    let filledCount = 0;

    schema.forEach(f => {
      const rawVal = String(extracted[f.key] || '').trim();
      if (!rawVal) return;

      const el = document.getElementById(`wdDyn_${f.key}`);
      if (!el) return;

      if (f.type === 'select') {
        const opts = Array.isArray(f.options) ? f.options : [];
        if (opts.includes(rawVal)) {
          el.value = rawVal;
          this._draftFormValues[f.key] = rawVal;
          filledCount++;
        }
        return;
      }

      if (!String(el.value || '').trim()) {
        const formatted = f.type === 'date' ? this._toInputDate(rawVal) : rawVal;
        if (!formatted) return;
        el.value = formatted;
        this._draftFormValues[f.key] = formatted;
        filledCount++;
      }
    });

    const host = document.getElementById('wdDynamicFieldsHost');
    if (host) {
      schema.forEach(f => {
        if (typeof f.hideWhen !== 'function') return;
        const wrap = host.querySelector(`[data-wd-wrap="${f.key}"]`);
        if (wrap) wrap.classList.toggle('hidden', Boolean(f.hideWhen(this._draftFormValues)));
      });
    }

    return filledCount;
  },

  _mergeOcrExtractedData(rawText, serverEx) {
    const out = Object.assign({}, serverEx || {});
    const thMap = { '๐': '0', '๑': '1', '๒': '2', '๓': '3', '๔': '4', '๕': '5', '๖': '6', '๗': '7', '๘': '8', '๙': '9' };
    const text = String(rawText || '')
      .replace(/[๐-๙]/g, ch => thMap[ch] || ch)
      .replace(/\r\n?/g, '\n');

    if (!text.trim()) return out;

    if (!out.docType) {
      if (/บัตรประจำตัวประชาชน|Thai\s+National\s+ID/i.test(text)) out.docType = 'id_card';
      else if (/บัตรประจำตัวเจ้าหน้าที่ของรัฐ|บัตรประจำตัวข้าราชการ/i.test(text)) out.docType = 'gov_card';
      else if (/ใบอนุญาตขับรถ|DRIVING\s+LICEN[CS]E/i.test(text)) out.docType = 'license';
      else if (/หนังสือเดินทาง|PASSPORT/i.test(text)) out.docType = 'passport';
      else if (/สมุดคู่ฝาก|เลขที่บัญชี|ออมทรัพย์|SAVINGS\s+ACCOUNT/i.test(text)) out.docType = 'bookbank';
      else if (/กรมธรรม์|พ\.ร\.บ\.|รายการจดทะเบียน|คู่มือจดทะเบียนรถ/i.test(text)) out.docType = 'vehicle';
      else if (/ทะเบียนบ้าน|ท\.ร\.\s*14|เลขรหัสประจำบ้าน/i.test(text)) out.docType = 'house_reg';
      else if (/ใบสำคัญการเปลี่ยนชื่อ|ช\.3|ช\.5|ชื่อสกุลเดิม/i.test(text)) out.docType = 'name_change';
    }

    if (!out.holderNameEn) {
      const enFirst = text.match(/(?:^|\n)\s*Name\s*[:.]?\s*((?:Mr\.|Mrs\.|Miss|Ms\.)?\s*[A-Za-z][A-Za-z\s.-]{1,40})/i);
      const enLast = text.match(/(?:^|\n)\s*(?:Last\s*name|Surname)\s*[:.]?\s*([A-Za-z][A-Za-z\s-]{1,40})/i);
      if (enFirst && enLast) {
        out.holderNameEn = `${enFirst[1].trim()} ${enLast[1].trim()}`.replace(/\s+/g, ' ');
      } else if (enFirst) {
        out.holderNameEn = enFirst[1].trim().replace(/\s+/g, ' ');
      }
    }

    if (out.docType === 'passport' && !out.holderName && out.holderNameEn) {
      out.holderName = out.holderNameEn.toUpperCase();
    }

    if (!out.laserCode) {
      const lm = text.match(/\b([A-Z]{2}\d[-\s]?\d{7}[-\s]?\d{2})\b/i);
      if (lm) {
        const clean = lm[1].toUpperCase().replace(/[^A-Z0-9]/g, '');
        if (clean.length === 12) {
          out.laserCode = `${clean.slice(0, 3)}-${clean.slice(3, 10)}-${clean.slice(10)}`;
        }
      }
    }

    if (!out.position) {
      const pm = text.match(/ตำแหน่ง\s*[:.]?\s*([^\n]{2,60})/);
      if (pm) out.position = pm[1].replace(/\s*(?:สังกัด|หน่วยงาน|วันออกบัตร).*$/, '').trim();
    }
    if (!out.department) {
      const dm = text.match(/(?:สังกัด|หน่วยงาน)\s*[:.]?\s*([^\n]{2,80})/);
      if (dm) out.department = dm[1].replace(/\s*(?:วันออกบัตร|วันหมดอายุ).*$/, '').trim();
      else if (/สำนักงานตำรวจแห่งชาติ/.test(text)) out.department = 'สำนักงานตำรวจแห่งชาติ';
    }

    if (out.docType === 'license' && !out.licenseType) {
      if (/ตลอดชีพ|LIFELONG/i.test(text)) out.licenseType = 'ตลอดชีพ';
      else if (/จักรยานยนต์/.test(text)) {
        out.licenseType = /ชั่วคราว/.test(text) ? 'รถจักรยานยนต์ส่วนบุคคลชั่วคราว (2 ปี)' : 'รถจักรยานยนต์ส่วนบุคคล (5 ปี)';
      } else if (/รถยนต์/.test(text)) {
        out.licenseType = /ชั่วคราว/.test(text) ? 'รถยนต์ส่วนบุคคลชั่วคราว (2 ปี)' : 'รถยนต์ส่วนบุคคล (5 ปี)';
      }
    }

    if (!out.branchName) {
      const bm = text.match(/(?:สาขา|Branch)\s*[:.]?\s*([^\n]{2,50})/i);
      if (bm) out.branchName = bm[1].replace(/\s*(?:เลขที่บัญชี|ประเภท|Account).*$/i, '').trim();
    }
    if (out.docType === 'bookbank' && !out.accountType) {
      if (/กระแสรายวัน|CURRENT/i.test(text)) out.accountType = 'กระแสรายวัน';
      else if (/ฝากประจำ|FIXED/i.test(text)) out.accountType = 'ฝากประจำ';
      else if (/E-?Savings|ออนไลน์/i.test(text)) out.accountType = 'บัญชีออนไลน์ / E-Savings';
      else if (/ออมทรัพย์|SAVINGS/i.test(text)) out.accountType = 'ออมทรัพย์';
    }

    if (!out.registrarOffice) {
      const rm = text.match(/(?:สำนักทะเบียน[^\n]{2,60}|สำนักงานเขต[^\n]{2,40}|ที่ว่าการอำเภอ[^\n]{2,40})/);
      if (rm) out.registrarOffice = rm[0].trim();
    }
    if (out.docType === 'house_reg' && !out.idNumber) {
      const hm = text.match(/(?:^|\D)(\d{4}[-\s]?\d{6}[-\s]?\d)(?:\D|$)/);
      if (hm) {
        const d = hm[1].replace(/\D/g, '');
        if (d.length === 11) out.idNumber = `${d.slice(0, 4)}-${d.slice(4, 10)}-${d.slice(10)}`;
      }
    }

    if (!out.oldName) {
      const om = text.match(/(?:ชื่อเดิม|ชื่อตัวเดิม|ชื่อสกุลเดิม|เดิมชื่อ)\s*[:.]?\s*([^\n]{2,60})/);
      if (om) out.oldName = om[1].trim();
    }

    if (out.docType === 'vehicle') {
      if (!out.idNumber) {
        const pl = text.match(/(?:เลขทะเบียน|ทะเบียนรถ|ทะเบียน)\s*[:.]?\s*([0-9]?[ก-ฮ]{2}\s*\d{1,4}(?:\s+[ก-ฮ\u0E30-\u0E4E]+)?)/);
        if (pl) out.idNumber = pl[1].replace(/\s+/g, ' ').trim();
      }
      if (!out.vinNumber) {
        const vm = text.match(/(?:เลขตัวรถ|เลขตัวถัง|VIN|Chassis)\s*[:.]?\s*([A-Z0-9-]{8,25})/i);
        if (vm) out.vinNumber = vm[1].toUpperCase();
      }
    }

    if (out.docType === 'passport' && !out.issuePlace) {
      const ip = text.match(/(?:Ministry\s+of\s+Foreign\s+Affairs[^\n]*|กรมการกงสุล[^\n]*)/i);
      if (ip) out.issuePlace = ip[0].trim();
    }

    return out;
  },

  async _submitDocForm(editDoc) {
    const isEdit = Boolean(editDoc);
    const title = (document.getElementById('wdTitle').value || '').trim();
    const docType = document.getElementById('wdDocType').value || 'other';
    if (!title) return NEXUS.UI.toast('กรุณาระบุชื่อเรียกเอกสาร', 'error');

    this._captureCurrentDynamicValues();
    const schema = this._getSchema(docType);
    const vals = this._draftFormValues || {};

    const standardData = {
      idNumber: '',
      holderName: '',
      bankName: '',
      accountNo: '',
      issueDate: '',
      expiryDate: '',
      address: ''
    };
    const extraData = {};

    schema.forEach(f => {
      if (typeof f.hideWhen === 'function' && f.hideWhen(vals)) return;
      const v = String(vals[f.key] != null ? vals[f.key] : '').trim();
      if (f.standard) {
        standardData[f.key] = v;
      } else if (v) {
        extraData[f.key] = v;
      }
    });

    const plainNotes = (document.getElementById('wdNotes').value || '').trim();
    const packedNotes = this._packNotes(plainNotes, extraData);

    const payload = {
      id: isEdit ? editDoc.id : '',
      docType,
      title,
      idNumber: standardData.idNumber,
      holderName: standardData.holderName,
      bankName: standardData.bankName,
      accountNo: standardData.accountNo,
      issueDate: standardData.issueDate,
      expiryDate: standardData.expiryDate,
      address: standardData.address,
      ocrText: (document.getElementById('wdOcrText').value || '').trim(),
      notes: packedNotes
    };

    try {
      let localPreviewObj = null;
      if (this._selectedUploadFile) {
        NEXUS.UI.showLoading('กำลังอัปโหลดรูปเข้าโฟลเดอร์ส่วนตัว (Private)...');
        payload.file = await this._prepareFilePayload(this._selectedUploadFile);
        if (String(payload.file.mimeType || '').startsWith('image/')) {
          localPreviewObj = {
            dataUrl: `data:${payload.file.mimeType};base64,${payload.file.base64}`,
            mimeType: payload.file.mimeType,
            fileName: payload.file.fileName
          };
        }
      } else {
        NEXUS.UI.showLoading(isEdit ? 'กำลังบันทึกการแก้ไข...' : 'กำลังบันทึกเอกสารส่วนตัว...');
      }

      const res = await this.callApi('wallet_save', payload);
      if (res.item) {
        const idx = this._items.findIndex(x => x.id === res.item.id);
        if (idx >= 0) this._items[idx] = res.item;
        else this._items.unshift(res.item);

        if (localPreviewObj) {
          this._imageCache[res.item.id] = Object.assign({ id: res.item.id }, localPreviewObj);
        } else if (this._selectedUploadFile && this._imageCache[res.item.id]) {
          delete this._imageCache[res.item.id];
        }
      }

      this._selectedUploadFile = null;
      this._draftFormValues = {};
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
      const ex = this._mergeOcrExtractedData(text, res.extracted || {});

      if (!text) {
        NEXUS.UI.toast('ไม่พบข้อความที่อ่านได้ในรูปภาพนี้', 'warning');
        return;
      }

      const parsed = this._parseDocData(doc);
      const nextExtra = Object.assign({}, parsed._extra || {});
      const schema = this._getSchema(doc.docType);
      let addedFields = 0;

      schema.forEach(f => {
        if (f.standard) return;
        const val = String(ex[f.key] || '').trim();
        if (val && !String(nextExtra[f.key] || '').trim()) {
          nextExtra[f.key] = f.type === 'date' ? this._toInputDate(val) : val;
          addedFields++;
        }
      });

      const pickStd = (key, isDate = false) => {
        const cur = String(doc[key] || '').trim();
        if (cur) return cur;
        const next = String(ex[key] || '').trim();
        if (!next) return '';
        const formatted = isDate ? this._toInputDate(next) : next;
        if (formatted) addedFields++;
        return formatted;
      };

      const saveRes = await this.callApi('wallet_save', {
        id: doc.id,
        docType: doc.docType,
        title: doc.title,
        idNumber: pickStd('idNumber'),
        holderName: pickStd('holderName'),
        bankName: pickStd('bankName'),
        accountNo: pickStd('accountNo'),
        address: pickStd('address'),
        issueDate: pickStd('issueDate', true),
        expiryDate: pickStd('expiryDate', true),
        ocrText: text,
        notes: this._packNotes(parsed._plainNotes, nextExtra)
      });

      if (saveRes.item) {
        const idx = this._items.findIndex(x => x.id === saveRes.item.id);
        if (idx >= 0) this._items[idx] = saveRes.item;
        this.render();
        this.openDocPreview(saveRes.item);
      }

      NEXUS.UI.toast(
        addedFields > 0
          ? `ถอดข้อความ OCR และเติมข้อมูลเพิ่ม ${addedFields} ช่องเรียบร้อยแล้ว`
          : 'ถอดข้อความ OCR และบันทึกข้อมูลเรียบร้อยแล้ว',
        'success'
      );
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
          delete this._cardBlurOverrides[doc.id];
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
    const btnGlobalBlur = el.querySelector('#btnWalletToggleGlobalBlur');
    const btnSync = el.querySelector('#btnWalletSync');
    const btnChangePin = el.querySelector('#btnWalletChangePin');
    const btnLock = el.querySelector('#btnWalletLockNow');
    const btnAdd = el.querySelector('#btnWalletAddDoc');

    if (btnGlobalBlur) btnGlobalBlur.addEventListener('click', () => this._toggleGlobalBlurInPlace());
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
    if (this._activeTab === 'docs') {
      this._observeCardCovers(wrap);
    }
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

    scope.querySelectorAll('[data-wd-toggle-blur]').forEach(btn => {
      btn.addEventListener('click', (e) => {
        e.stopPropagation();
        const docId = btn.getAttribute('data-wd-toggle-blur');
        if (!docId) return;
        const nextMasked = !this._isDocBlurred(docId);
        this._cardBlurOverrides[docId] = nextMasked;
        const coverEl = btn.closest('.nx-card-cover');
        this._updateCoverBlurDom(coverEl, nextMasked);
      });
    });

    scope.querySelectorAll('[data-wd-copy-id]').forEach(btn => {
      btn.addEventListener('click', (e) => {
        e.stopPropagation();
        const item = this._cardCopyMap[btn.getAttribute('data-wd-copy-id')];
        if (!item) return;
        NEXUS.UI.copyText(item.value, `คัดลอก${item.label}แล้ว`);
      });
    });

    scope.querySelectorAll('[data-wd-open]').forEach(el => {
      el.addEventListener('click', () => {
        const doc = this._items.find(x => x.id === el.getAttribute('data-wd-open'));
        if (doc) this.openDocPreview(doc);
      });
    });

    scope.querySelectorAll('[data-wd-cert]').forEach(btn => {
      btn.addEventListener('click', (e) => {
        e.stopPropagation();
        const doc = this._items.find(x => x.id === btn.getAttribute('data-wd-cert'));
        if (doc) this.openCertCopyStudio(doc);
      });
    });

    scope.querySelectorAll('[data-wd-ocr]').forEach(btn => {
      btn.addEventListener('click', (e) => {
        e.stopPropagation();
        const doc = this._items.find(x => x.id === btn.getAttribute('data-wd-ocr'));
        if (doc) this._runOcrOnSavedDoc(doc);
      });
    });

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

  /* ==================== 11. Schema / Metadata Serializer & Expiry Helpers ==================== */

  _getSchema(typeKey) {
    return this.DOC_SCHEMAS[typeKey] || this.DOC_SCHEMAS.other;
  },

  _parseDocData(doc) {
    if (!doc) return { _plainNotes: '', _extra: {} };
    const rawNotes = String(doc.notes || '');
    const markerIdx = rawNotes.indexOf(this.META_MARKER);
    let plainNotes = rawNotes.trim();
    let extra = {};

    if (markerIdx >= 0) {
      plainNotes = rawNotes.slice(0, markerIdx).trim();
      const jsonStr = rawNotes.slice(markerIdx + this.META_MARKER.length).trim();
      try {
        const parsed = JSON.parse(jsonStr);
        if (parsed && typeof parsed === 'object' && !Array.isArray(parsed)) {
          extra = parsed;
        }
      } catch (e) {
        extra = {};
      }
    }

    return Object.assign(
      {
        idNumber: doc.idNumber || '',
        holderName: doc.holderName || '',
        bankName: doc.bankName || '',
        accountNo: doc.accountNo || '',
        issueDate: doc.issueDate || '',
        expiryDate: doc.expiryDate || '',
        address: doc.address || ''
      },
      extra,
      { _plainNotes: plainNotes, _extra: extra }
    );
  },

  _packNotes(plainNotes, extraObj) {
    const cleanPlain = String(plainNotes || '').trim();
    const cleanExtra = {};
    let hasExtra = false;

    if (extraObj && typeof extraObj === 'object') {
      Object.keys(extraObj).forEach(k => {
        const v = String(extraObj[k] != null ? extraObj[k] : '').trim();
        if (v) {
          cleanExtra[k] = v;
          hasExtra = true;
        }
      });
    }

    if (!hasExtra) return cleanPlain;
    const metaStr = this.META_MARKER + JSON.stringify(cleanExtra);
    return cleanPlain ? `${cleanPlain}\n${metaStr}` : metaStr;
  },

  _cleanDigits(val) {
    return String(val || '').replace(/[\s-]+/g, '');
  },

  _getFilteredDocs() {
    const q = this._searchQuery.toLowerCase();
    return this._items.filter(d => {
      if (this._filterType !== 'all' && d.docType !== this._filterType) return false;
      if (q) {
        const parsed = this._parseDocData(d);
        const searchableExtra = Object.keys(parsed._extra || {})
          .filter(k => k !== 'secretValue' && k !== 'laserCode')
          .map(k => parsed._extra[k]);
        const hay = [
          d.title, d.idNumber, d.holderName, d.bankName, d.accountNo,
          d.address, d.ocrText, parsed._plainNotes, ...searchableExtra
        ].join(' ').toLowerCase();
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
      const parsed = this._parseDocData(doc);

      if (doc.docType === 'license' && parsed.licenseType === 'ตลอดชีพ') return;

      const mainThreshold = doc.docType === 'passport' ? 180 : 60;
      const dMain = this._calcDaysUntil(doc.expiryDate);
      if (dMain !== null && dMain <= mainThreshold) {
        alerts.push({
          doc,
          daysLeft: dMain,
          suffix: doc.docType === 'vehicle' ? '(ภาษี/พ.ร.บ.)' : '',
          text: dMain < 0
            ? `หมดอายุแล้ว ${Math.abs(dMain)} วัน`
            : (dMain === 0 ? 'หมดอายุวันนี้' : (doc.docType === 'passport' && dMain > 60 ? `เหลือ ${dMain} วัน (< 6 เดือน)` : `เหลือ ${dMain} วัน`))
        });
      }

      if (doc.docType === 'vehicle' && parsed.insuranceExpiry) {
        const dIns = this._calcDaysUntil(parsed.insuranceExpiry);
        if (dIns !== null && dIns <= 60) {
          alerts.push({
            doc,
            daysLeft: dIns,
            suffix: '(ประกันภัย)',
            text: dIns < 0 ? `หมดอายุแล้ว ${Math.abs(dIns)} วัน` : (dIns === 0 ? 'หมดอายุวันนี้' : `เหลือ ${dIns} วัน`)
          });
        }
      }
    });

    alerts.sort((a, b) => a.daysLeft - b.daysLeft);
    return alerts;
  },

  _getDocExpiryBadge(doc) {
    const parsed = this._parseDocData(doc);
    if (doc.docType === 'license' && parsed.licenseType === 'ตลอดชีพ') {
      return { label: 'ตลอดชีพ', cls: 'badge-success' };
    }

    const candidates = [];
    const mainThreshold = doc.docType === 'passport' ? 180 : 60;
    const stMain = this._getDateExpiryStatus(doc.expiryDate, mainThreshold, doc.docType === 'vehicle' ? 'ภาษี' : '');
    if (stMain) candidates.push(stMain);

    if (doc.docType === 'vehicle' && parsed.insuranceExpiry) {
      const stIns = this._getDateExpiryStatus(parsed.insuranceExpiry, 60, 'ประกัน');
      if (stIns) candidates.push(stIns);
    }

    if (candidates.length === 0) return null;
    candidates.sort((a, b) => a.days - b.days);
    return candidates[0];
  },

  _getDateExpiryStatus(dateStr, threshold = 60, prefix = '') {
    const days = this._calcDaysUntil(dateStr);
    if (days === null) return null;
    const tag = prefix ? `${prefix} ` : '';
    if (days < 0) return { days, label: `${tag}หมดอายุแล้ว`, cls: 'badge-danger' };
    if (days === 0) return { days, label: `${tag}หมดอายุวันนี้`, cls: 'badge-danger' };
    if (days <= threshold) {
      const lbl = (threshold === 180 && days > 60) ? `เหลือ ${days} วัน (< 6 ด.)` : `${tag}เหลือ ${days} วัน`;
      return { days, label: lbl, cls: 'badge-warning' };
    }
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
    const rawBase64 = await NEXUS.UI.readFileAsBase64(file);
    const cleanBase64 = String(rawBase64 || '').replace(/^data:[^;]+;base64,/, '');
    return {
      name: file.name,
      fileName: file.name,
      mimeType: file.type || 'image/jpeg',
      base64: cleanBase64,
      base64Data: cleanBase64
    };
  }
};
