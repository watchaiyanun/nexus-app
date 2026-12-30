/**
 * js/01c_core_form_guard_tpl.js (v1.0 — ไฟล์ที่ 2/5: Auto-Draft Recovery + Unsaved-Changes Guard + Smart Templates)
 * โมดูลเสริมระดับแกนกลาง (โหลดต่อท้าย js/01b_core_sync_pro.js ใน index.html — ไม่ต้องแก้ Apps Script)
 * ความสามารถหลัก:
 *   1. [ข้อ 2] Auto-Draft Recovery & Unsaved-Changes Guard:
 *      - บันทึกฉบับร่างลง localStorage อัตโนมัติทุก 0.5 วินาทีขณะพิมพ์ในฟอร์ม Modal และกล่องบันทึกด่วนหน้าแรก
 *      - เว้นช่องรหัสผ่าน/PIN/ข้อมูลลับ (type="password", secret, laserCode) เพื่อความปลอดภัย PDPA 100%
 *      - กันเผลอแตะนอกกรอบ, กดปุ่ม X หรือกด Esc ตอนพิมพ์ค้างอยู่ ด้วยแถบยืนยันในตัว (ไม่ใช้ confirm/alert ของเบราว์เซอร์)
 *      - เมื่อเปิดฟอร์มเดิมกลับมาหลังเบราว์เซอร์เด้ง/รีเฟรช จะขึ้นแถบสีทองให้กด [กู้คืนฉบับร่าง] ทันที
 *   2. [ข้อ 7] Smart Templates & Quick Snippets:
 *      - แทรกแถบชิป "📋 แม่แบบ" อัตโนมัติในช่องเนื้อหาของ สมุดโน้ต, ปฏิทิน, แฟ้มผลงาน, คลังเอกสาร และบันทึกด่วนหน้าแรก
 *      - แทนตัวแปรสดอัตโนมัติ: {{วันนี้}}, {{วันที่ย่อ}}, {{วันที่เลขไทย}}, {{เวลา}}, {{ยศชื่อ}}, {{ตำแหน่ง}}, {{ปีงบ}}
 *      - รองรับสร้าง/ลบแม่แบบส่วนตัว ซิงก์เก็บลง Google Sheets ผ่าน user_templates_v1 (รองรับออฟไลน์ผ่าน 01b)
 */
window.NEXUS = window.NEXUS || {};

NEXUS.FORM_GUARD = {
  _installed: false,
  _activeFormKey: '',
  _isModalDirty: false,
  _bypassGuardUntil: 0,
  _draftTimer: null,
  _mainObs: null,
  _homeObsTimer: null,
  _origOpenModal: null,
  _origCloseModal: null,

  DRAFT_TTL_MS: 48 * 60 * 60 * 1000, // เก็บฉบับร่างไว้ 48 ชั่วโมง
  TPL_SETTINGS_KEY: 'user_templates_v1',

  // ฟอร์มที่ยกเว้นไม่บันทึกฉบับร่าง (รหัสผ่าน / PIN / ล็อกอิน / ฟอร์มค้นหา)
  EXCLUDED_FORM_IDS: new Set([
    'loginForm',
    'walletPinSetupForm',
    'walletChangePinForm',
    'profileUpdateForm'
  ]),

  // แม่แบบงานราชการ/บริหารสำเร็จรูป 5 แบบ (รองรับตัวแปรอัตโนมัติ)
  BUILTIN_TEMPLATES: [
    {
      id: 'tpl_meeting',
      label: '📝 บันทึกประชุม',
      title: 'บันทึกการประชุม ({{วันที่ย่อ}})',
      body: [
        '📅 วันที่: {{วันนี้}} เวลา {{เวลา}}',
        '📍 สถานที่ / ช่องทาง: ',
        '👥 ผู้เข้าร่วม: ',
        '',
        '1. วาระ / ประเด็นสำคัญ:',
        '- ',
        '',
        '2. มติที่ประชุม / ข้อสั่งการ:',
        '- ',
        '',
        '3. รายการติดตาม (Action Items):',
        '[ ] '
      ].join('\n')
    },
    {
      id: 'tpl_duty',
      label: '🚓 รายงานเข้าเวร',
      title: 'รายงานการปฏิบัติหน้าที่เวร ({{วันที่ย่อ}})',
      body: [
        '🚓 รายงานการเข้าเวร / ตรวจพื้นที่',
        '📅 วันที่: {{วันนี้}} ({{เวลา}})',
        '👤 ผู้รายงาน: {{ยศชื่อ}} {{ตำแหน่ง}}',
        '',
        '• เหตุการณ์ทั่วไป: ปกติ',
        '• ข้อสั่งการ / เหตุสำคัญที่ต้องส่งต่อผลัดถัดไป:',
        '- '
      ].join('\n')
    },
    {
      id: 'tpl_field',
      label: '📸 ลงพื้นที่ A4',
      title: 'การปฏิบัติภารกิจลงพื้นที่ ({{วันที่ย่อ}})',
      body: [
        'วันที่ {{วันที่เลขไทย}} เวลา {{เวลา}}',
        '{{ยศชื่อ}} {{ตำแหน่ง}} ได้ร่วมปฏิบัติภารกิจ...',
        '',
        'ผลการดำเนินการ:',
        '1. ',
        '2. ',
        'ปัญหาอุปสรรค / ข้อเสนอแนะ: ไม่มี'
      ].join('\n')
    },
    {
      id: 'tpl_memo',
      label: '📄 บันทึกข้อความ',
      title: 'บันทึกข้อความ ({{วันที่ย่อ}})',
      body: [
        'เรื่อง: ',
        'เรียน: ',
        'วันที่: {{วันที่เลขไทย}} (ปีงบประมาณ {{ปีงบ}})',
        '',
        '1. เรื่องเดิม / ความเป็นมา:',
        '   ',
        '2. ข้อเท็จจริง / พิจารณา:',
        '   ',
        '3. ข้อเสนอเพื่อโปรดพิจารณา:',
        '   จึงเรียนมาเพื่อโปรดพิจารณาอนุมัติ',
        '',
        '{{ยศชื่อ}}',
        '{{ตำแหน่ง}}'
      ].join('\n')
    },
    {
      id: 'tpl_line',
      label: '📤 สรุปส่ง LINE',
      title: 'สรุปผลการปฏิบัติงาน {{วันที่ย่อ}}',
      body: [
        '📋 สรุปผลการปฏิบัติงานประจำวัน',
        '📅 {{วันนี้}}',
        '',
        '✅ ดำเนินการแล้ว:',
        '1. ',
        '',
        '⏳ อยู่ระหว่างดำเนินการ:',
        '1. ',
        '',
        'ผู้รายงาน: {{ยศชื่อ}}'
      ].join('\n')
    }
  ],

  /* ==================== 1. ติดตั้ง Hooks อัตโนมัติหลัง DOM พร้อม ==================== */

  init() {
    if (this._installed) return;
    this._injectStylesOnce();
    this._hookUiModals();
    this._observeMainContentForQuickCapture();
    this._pruneExpiredDrafts();
    this._installed = true;
  },

  _injectStylesOnce() {
    if (document.getElementById('nxFormGuardTplV1Styles')) return;
    const style = document.createElement('style');
    style.id = 'nxFormGuardTplV1Styles';
    style.textContent = `
      /* แถบกู้คืนฉบับร่าง (Auto-Draft Recovery Banner) */
      .fg-banner {
        display: flex;
        align-items: center;
        justify-content: space-between;
        gap: 10px;
        flex-wrap: wrap;
        padding: 9px 12px;
        border-radius: 11px;
        margin-bottom: 12px;
        font-size: 0.8rem;
        line-height: 1.4;
      }
      .fg-banner.is-draft {
        background: rgba(217, 119, 6, 0.11);
        border: 1px solid rgba(217, 119, 6, 0.36);
        border-left: 4px solid #d97706;
        color: var(--text-primary, #0f172a);
      }
      .fg-banner.is-warn {
        background: rgba(220, 38, 38, 0.10);
        border: 1px solid rgba(220, 38, 38, 0.38);
        border-left: 4px solid #dc2626;
        color: var(--text-primary, #0f172a);
        animation: fgPop 0.16s ease-out;
      }
      @keyframes fgPop {
        from { opacity: 0; transform: translateY(-4px); }
        to { opacity: 1; transform: translateY(0); }
      }
      .fg-banner-acts {
        display: inline-flex;
        align-items: center;
        gap: 6px;
        flex-wrap: wrap;
      }
      .fg-draft-status {
        display: inline-flex;
        align-items: center;
        gap: 5px;
        font-size: 0.71rem;
        font-weight: 700;
        color: #15803d;
        margin-bottom: 6px;
      }
      [data-theme="dark"] .fg-draft-status { color: #4ade80; }

      /* แถบชิปแม่แบบอัจฉริยะ (Smart Templates Strip) */
      .fg-tpl-strip {
        display: flex;
        align-items: center;
        gap: 5px;
        overflow-x: auto;
        flex-wrap: nowrap;
        padding: 2px 0 6px;
        margin-bottom: 4px;
        scrollbar-width: none;
        -webkit-overflow-scrolling: touch;
      }
      .fg-tpl-strip::-webkit-scrollbar { display: none; }
      .fg-tpl-lbl {
        font-size: 0.71rem;
        font-weight: 700;
        color: var(--text-muted, #64748b);
        white-space: nowrap;
        flex-shrink: 0;
        margin-right: 2px;
      }
      .fg-tpl-chip {
        display: inline-flex;
        align-items: center;
        gap: 4px;
        padding: 4px 10px;
        border-radius: 99px;
        border: 1px solid var(--border-strong, #cbd5e1);
        background: var(--bg-subtle, #f8fafc);
        color: var(--text-secondary, #475569);
        font-size: 0.73rem;
        font-weight: 600;
        cursor: pointer;
        white-space: nowrap;
        flex-shrink: 0;
        transition: all 0.14s ease;
      }
      .fg-tpl-chip:hover {
        border-color: var(--navy-700, #1e3a8a);
        background: var(--bg-surface, #ffffff);
        color: var(--navy-800, #0f2544);
      }
      .fg-tpl-chip.is-custom {
        border-color: rgba(15, 118, 110, 0.38);
        color: #0f766e;
      }
      [data-theme="dark"] .fg-tpl-chip.is-custom { color: #5eead4; }
      .fg-tpl-chip.is-manage {
        border-style: dashed;
        border-color: var(--gold-500, #d97706);
        color: #b45309;
        background: rgba(217, 119, 6, 0.08);
      }
      [data-theme="dark"] .fg-tpl-chip.is-manage { color: #fbbf24; }

      /* หน้าต่างจัดการแม่แบบส่วนตัว */
      .fg-tpl-item {
        display: flex;
        align-items: flex-start;
        justify-content: space-between;
        gap: 10px;
        padding: 10px 12px;
        border-radius: 11px;
        background: var(--bg-subtle, #f8fafc);
        border: 1px solid var(--border-color, #e2e8f0);
      }
    `;
    document.head.appendChild(style);
  },

  _hookUiModals() {
    if (!NEXUS.UI || typeof NEXUS.UI.openModal !== 'function' || NEXUS.UI._formGuardHooked) return;
    this._origOpenModal = NEXUS.UI.openModal.bind(NEXUS.UI);
    this._origCloseModal = NEXUS.UI.closeModal.bind(NEXUS.UI);
    NEXUS.UI._formGuardHooked = true;

    NEXUS.UI.openModal = (title, bodyHtml, footerHtml = '', options = {}) => {
      // รีเซ็ตสถานะการแก้ไขของหน้าต่างก่อนหน้าเมื่อเปิด Modal ใหม่
      this._isModalDirty = false;
      this._activeFormKey = '';
      clearTimeout(this._draftTimer);

      const res = this._origOpenModal(title, bodyHtml, footerHtml, options);
      // หน่วง 1 เฟรมให้โมดูลต้นทางผูก Event และเรนเดอร์ Dynamic Fields เสร็จก่อน
      setTimeout(() => this._attachToOpenModal(), 25);
      return res;
    };

    NEXUS.UI.closeModal = (opts = {}) => {
      const force = Boolean(opts && opts.force);
      const isBypass = force || Date.now() < this._bypassGuardUntil;

      if (!isBypass && this._isModalDirty && this._activeFormKey && this._isModalVisible()) {
        this._showUnsavedGuardBanner();
        return false;
      }

      // หากปิดจากการกดบันทึกสำเร็จ -> ล้างฉบับร่างของฟอร์มนี้ทิ้งทันที
      if (Date.now() < this._bypassGuardUntil && this._activeFormKey) {
        this.clearDraft(this._activeFormKey);
      }

      this._isModalDirty = false;
      this._activeFormKey = '';
      clearTimeout(this._draftTimer);
      return this._origCloseModal();
    };
  },

  _isModalVisible() {
    const bd = document.getElementById('globalModalBackdrop');
    return Boolean(bd && !bd.classList.contains('hidden'));
  },

  /* ==================== 2. ผูก Auto-Draft + Guard + Templates เข้ากับ Modal ที่เปิดอยู่ ==================== */

  _attachToOpenModal() {
    const bodyEl = document.getElementById('globalModalBody');
    const footerEl = document.getElementById('globalModalFooter');
    if (!bodyEl || !this._isModalVisible()) return;

    const form = bodyEl.querySelector('form[id]');
    if (!form) return;

    const formId = String(form.id || '').trim();
    if (!formId || this.EXCLUDED_FORM_IDS.has(formId) || formId === 'fgCustomTplForm') return;

    // ระบุคีย์ฉบับร่างเฉพาะตัว (แยกฟอร์มสร้างใหม่ vs แก้ไขเดิม เพื่อไม่ให้ทับกัน)
    const modalTitle = String((document.getElementById('globalModalTitle') || {}).textContent || '').trim();
    const isEditMode = /แก้ไข|รายละเอียด/i.test(modalTitle);
    const formKey = `modal:${formId}:${isEditMode ? 'edit' : 'new'}`;
    this._activeFormKey = formKey;
    this._isModalDirty = false;

    // 1) แทรกแถบแม่แบบอัจฉริยะ (Smart Templates) เหนือ textarea หลักในฟอร์ม
    this._mountTemplatesInModal(form);

    // 2) ตรวจว่ามีฉบับร่างค้างจากรอบก่อนหรือไม่ -> ถ้ามีให้โชว์แถบกู้คืนสีทอง
    const existingDraft = this.getDraft(formKey);
    if (existingDraft && this._draftHasMeaningfulContent(existingDraft.fields)) {
      this._showDraftRecoveryBanner(bodyEl, form, formKey, existingDraft);
    }

    // 3) เฝ้าฟังการพิมพ์และบันทึกฉบับร่างอัตโนมัติทุก 0.5 วินาที
    const onFormChange = (e) => {
      const target = e.target;
      if (!target || !this._isSafeDraftField(target)) return;
      this._isModalDirty = true;
      const warnEl = bodyEl.querySelector('#fgUnsavedGuardBanner');
      if (warnEl) warnEl.remove();

      clearTimeout(this._draftTimer);
      this._draftTimer = setTimeout(() => {
        const snap = this._serializeFormFields(form);
        if (this._draftHasMeaningfulContent(snap)) {
          this.saveDraft(formKey, snap);
          this._renderDraftSavedBadge(bodyEl);
        }
      }, 500);
    };

    form.addEventListener('input', onFormChange);
    form.addEventListener('change', onFormChange);

    // 4) ตรวจจับการกดปุ่มบันทึกจริง (Submit / Save) เพื่ออนุญาตให้ปิด Modal โดยไม่ขึ้นถามซ้ำ
    const markSubmitting = () => {
      this._bypassGuardUntil = Date.now() + 12000;
    };
    form.addEventListener('submit', markSubmitting);

    const bindSaveBtns = (scope) => {
      if (!scope) return;
      scope.querySelectorAll('button').forEach(btn => {
        const id = String(btn.id || '').toLowerCase();
        const txt = String(btn.textContent || '');
        const isSaveLike =
          btn.type === 'submit' ||
          btn.classList.contains('btn-primary') ||
          /(save|submit|confirm|create|add|generate|send|pay)/.test(id) ||
          /บันทึก|ยืนยัน|เก็บเข้า|เพิ่ม|สร้าง|ส่ง/.test(txt);
        if (isSaveLike && !/ยกเลิก|ปิด|ลบ/.test(txt)) {
          btn.addEventListener('click', markSubmitting, true);
        }
      });
    };
    bindSaveBtns(footerEl);
    bindSaveBtns(form);
  },

  _showDraftRecoveryBanner(bodyEl, form, formKey, draftObj) {
    const old = bodyEl.querySelector('#fgDraftRecoveryBanner');
    if (old) old.remove();

    const esc = NEXUS.UI.escapeHtml;
    const savedTime = draftObj.savedAt ? NEXUS.UI.formatDateTimeTH(draftObj.savedAt) : 'เมื่อสักครู่';
    const banner = document.createElement('div');
    banner.id = 'fgDraftRecoveryBanner';
    banner.className = 'fg-banner is-draft';
    banner.innerHTML = `
      <div style="flex:1;min-width:190px;">
        <strong>📝 พบฉบับร่างที่ยังไม่ได้บันทึก</strong>
        <div class="text-xs text-muted">เก็บอัตโนมัติเมื่อ ${esc(savedTime)}</div>
      </div>
      <div class="fg-banner-acts">
        <button type="button" id="btnFgRestoreDraft" class="btn btn-gold btn-sm" style="font-size:0.76rem;padding:4px 10px;">
          <i data-lucide="rotate-ccw"></i> กู้คืนข้อความ
        </button>
        <button type="button" id="btnFgDiscardDraft" class="btn btn-outline btn-sm" style="font-size:0.76rem;padding:4px 9px;">
          ลบทิ้ง
        </button>
      </div>
    `;

    bodyEl.insertBefore(banner, bodyEl.firstChild);
    if (window.lucide) window.lucide.createIcons({ nodes: [banner] });

    const btnRestore = banner.querySelector('#btnFgRestoreDraft');
    if (btnRestore) {
      btnRestore.addEventListener('click', () => {
        const count = this._applyDraftFieldsToForm(form, draftObj.fields);
        this._isModalDirty = true;
        banner.remove();
        NEXUS.UI.toast(`กู้คืนฉบับร่างเรียบร้อยแล้ว (${count} ช่อง)`, 'success');
      });
    }

    const btnDiscard = banner.querySelector('#btnFgDiscardDraft');
    if (btnDiscard) {
      btnDiscard.addEventListener('click', () => {
        this.clearDraft(formKey);
        banner.remove();
        NEXUS.UI.toast('ลบฉบับร่างเดิมแล้ว', 'info');
      });
    }
  },

  _showUnsavedGuardBanner() {
    const bodyEl = document.getElementById('globalModalBody');
    if (!bodyEl) return;

    let warn = bodyEl.querySelector('#fgUnsavedGuardBanner');
    if (!warn) {
      warn = document.createElement('div');
      warn.id = 'fgUnsavedGuardBanner';
      warn.className = 'fg-banner is-warn';
      warn.innerHTML = `
        <div style="flex:1;min-width:190px;">
          <strong>⚠️ คุณยังมีข้อมูลที่พิมพ์ค้างไว้ยังไม่ได้กดบันทึก</strong>
          <div class="text-xs text-muted">ต้องการกลับไปพิมพ์ต่อ หรือเก็บฉบับร่างไว้กู้คืนภายหลัง?</div>
        </div>
        <div class="fg-banner-acts">
          <button type="button" id="btnFgKeepEditing" class="btn btn-primary btn-sm" style="font-size:0.75rem;padding:4px 10px;">
            กลับไปพิมพ์ต่อ
          </button>
          <button type="button" id="btnFgCloseKeepDraft" class="btn btn-outline btn-sm" style="font-size:0.75rem;padding:4px 9px;">
            เก็บฉบับร่าง &amp; ปิด
          </button>
          <button type="button" id="btnFgCloseDiscard" class="btn btn-danger btn-sm" style="font-size:0.75rem;padding:4px 9px;">
            ทิ้ง &amp; ปิด
          </button>
        </div>
      `;
      bodyEl.insertBefore(warn, bodyEl.firstChild);

      warn.querySelector('#btnFgKeepEditing').addEventListener('click', () => warn.remove());
      warn.querySelector('#btnFgCloseKeepDraft').addEventListener('click', () => {
        const form = bodyEl.querySelector('form[id]');
        if (form && this._activeFormKey) {
          this.saveDraft(this._activeFormKey, this._serializeFormFields(form));
        }
        NEXUS.UI.closeModal({ force: true });
        NEXUS.UI.toast('เก็บฉบับร่างไว้ในเครื่องแล้ว เปิดฟอร์มเดิมเพื่อกู้คืนได้ทันที', 'info');
      });
      warn.querySelector('#btnFgCloseDiscard').addEventListener('click', () => {
        if (this._activeFormKey) this.clearDraft(this._activeFormKey);
        NEXUS.UI.closeModal({ force: true });
      });
    }

    bodyEl.scrollTop = 0;
  },

  _renderDraftSavedBadge(bodyEl) {
    let badge = bodyEl.querySelector('#fgDraftSavedIndicator');
    if (!badge) {
      badge = document.createElement('div');
      badge.id = 'fgDraftSavedIndicator';
      badge.className = 'fg-draft-status';
      bodyEl.insertBefore(badge, bodyEl.firstChild);
    }
    const t = new Date().toLocaleTimeString('th-TH', { hour: '2-digit', minute: '2-digit', second: '2-digit' });
    badge.textContent = `● บันทึกฉบับร่างอัตโนมัติในเครื่องเมื่อ ${t} น.`;
  },

  /* ==================== 3. เฝ้ากล่องบันทึกด่วน (Quick Capture) บนหน้าแรก ==================== */

  _observeMainContentForQuickCapture() {
    const mount = () => {
      const card = document.getElementById('homeQuickCaptureCard');
      const form = document.getElementById('homeQuickCaptureForm');
      const ta = document.getElementById('homeCaptureInput');
      if (!card || !form || !ta || form.dataset.fgBound === '1') return;
      form.dataset.fgBound = '1';

      // แทรกแถบแม่แบบอัจฉริยะเหนือช่อง textarea ของบันทึกด่วน
      this._mountTemplateBarAbove(ta, document.getElementById('homeCaptureTitle'), 'quick_capture');

      // กู้คืนฉบับร่างบันทึกด่วนหากหน้าเว็บถูกรีเฟรชตอนพิมพ์ค้าง
      const draftKey = 'home:quick_capture';
      const draft = this.getDraft(draftKey);
      if (draft && !ta.value.trim() && draft.fields && draft.fields.homeCaptureInput) {
        this._showDraftRecoveryBanner(card, form, draftKey, draft);
      }

      const saveHomeDraft = () => {
        clearTimeout(this._homeObsTimer);
        this._homeObsTimer = setTimeout(() => {
          const snap = this._serializeFormFields(form);
          if (this._draftHasMeaningfulContent(snap)) this.saveDraft(draftKey, snap);
          else this.clearDraft(draftKey);
        }, 500);
      };

      form.addEventListener('input', saveHomeDraft);
      form.addEventListener('submit', () => this.clearDraft(draftKey));
    };

    mount();
    const main = document.getElementById('mainContent');
    if (main && typeof MutationObserver !== 'undefined') {
      this._mainObs = new MutationObserver(() => {
        if (document.getElementById('homeQuickCaptureForm') && document.getElementById('homeQuickCaptureForm').dataset.fgBound !== '1') {
          mount();
        }
      });
      this._mainObs.observe(main, { childList: true, subtree: true });
    }
  },

  /* ==================== 4. Smart Templates & Quick Snippets (ข้อ 7) ==================== */

  _mountTemplatesInModal(form) {
    // หา textarea แรกที่เหมาะสม (ข้ามช่อง OCR และช่องสั้นเฉพาะข้อมูลบัตร)
    const textareas = Array.from(form.querySelectorAll('textarea'));
    const targetTa = textareas.find(ta => {
      const id = String(ta.id || '').toLowerCase();
      return id !== 'wdocrtext' && !id.includes('addr') && !ta.readOnly && !ta.disabled;
    });
    if (!targetTa) return;

    // หาช่องหัวข้อ (Title Input) ในฟอร์มเดียวกันเพื่อเติมชื่อเรื่องให้พร้อมกันหากยังว่างอยู่
    const titleInp = form.querySelector('input[type="text"][id*="Title"], input[type="text"][id*="title"], input[type="text"][id*="Name"]');
    this._mountTemplateBarAbove(targetTa, titleInp, form.id || 'modal');
  },

  _mountTemplateBarAbove(textarea, titleInput, scopeKey) {
    if (!textarea || !textarea.parentNode) return;
    const oldBar = textarea.parentNode.querySelector('.fg-tpl-strip');
    if (oldBar) oldBar.remove();

    const esc = NEXUS.UI.escapeHtml;
    const allTpls = this.getAllTemplates();

    const bar = document.createElement('div');
    bar.className = 'fg-tpl-strip';
    bar.setAttribute('data-fg-tpl-scope', scopeKey);
    bar.innerHTML = `
      <span class="fg-tpl-lbl">📋 แม่แบบ:</span>
      ${allTpls.map(t => `
        <button
          type="button"
          class="fg-tpl-chip ${t.isCustom ? 'is-custom' : ''}"
          data-fg-tpl-id="${esc(t.id)}"
          title="แตะเพื่อแทรกแม่แบบ (แทนวันที่และชื่ออัตโนมัติ)"
        >${esc(t.label)}</button>
      `).join('')}
      <button type="button" class="fg-tpl-chip is-manage" data-fg-tpl-manage="1" title="สร้างหรือจัดการแม่แบบส่วนตัว">
        + สร้างแม่แบบ
      </button>
    `;

    textarea.parentNode.insertBefore(bar, textarea);

    bar.addEventListener('click', (e) => {
      const manageBtn = e.target.closest('[data-fg-tpl-manage]');
      if (manageBtn) {
        this.openTemplateManagerModal();
        return;
      }

      const tplBtn = e.target.closest('[data-fg-tpl-id]');
      if (!tplBtn) return;
      const tpl = this.getAllTemplates().find(x => x.id === tplBtn.getAttribute('data-fg-tpl-id'));
      if (!tpl) return;

      const resolvedBody = this.resolveVariables(tpl.body);
      const resolvedTitle = tpl.title ? this.resolveVariables(tpl.title) : '';

      if (titleInput && !String(titleInput.value || '').trim() && resolvedTitle) {
        titleInput.value = resolvedTitle;
        titleInput.dispatchEvent(new Event('input', { bubbles: true }));
      }

      const cur = String(textarea.value || '');
      textarea.value = cur.trim() ? `${cur.trimEnd()}\n\n${resolvedBody}` : resolvedBody;
      textarea.dispatchEvent(new Event('input', { bubbles: true }));
      textarea.focus();

      if (NEXUS.UI && NEXUS.UI.toast) {
        NEXUS.UI.toast(`แทรกแม่แบบ "${tpl.label}" เรียบร้อยแล้ว`, 'success');
      }
    });
  },

  resolveVariables(rawText) {
    const now = new Date();
    const thMonthsFull = ['มกราคม', 'กุมภาพันธ์', 'มีนาคม', 'เมษายน', 'พฤษภาคม', 'มิถุนายน', 'กรกฎาคม', 'สิงหาคม', 'กันยายน', 'ตุลาคม', 'พฤศจิกายน', 'ธันวาคม'];
    const thMonthsShort = ['ม.ค.', 'ก.พ.', 'มี.ค.', 'เม.ย.', 'พ.ค.', 'มิ.ย.', 'ก.ค.', 'ส.ค.', 'ก.ย.', 'ต.ค.', 'พ.ย.', 'ธ.ค.'];
    const thDigits = ['๐', '๑', '๒', '๓', '๔', '๕', '๖', '๗', '๘', '๙'];
    const toThai = s => String(s).replace(/\d/g, d => thDigits[Number(d)]);

    const d = now.getDate();
    const m = now.getMonth();
    const beY = now.getFullYear() + 543;
    const fyBe = (m >= 9 ? now.getFullYear() + 1 : now.getFullYear()) + 543;
    const hh = String(now.getHours()).padStart(2, '0');
    const mm = String(now.getMinutes()).padStart(2, '0');

    const u = NEXUS.AUTH && NEXUS.AUTH.getActiveUser ? NEXUS.AUTH.getActiveUser() : null;
    const fullName = (u && (u.displayName || u.username)) || '';
    const position = (u && u.position) || '';

    const vars = {
      '{{วันนี้}}': `${d} ${thMonthsFull[m]} ${beY}`,
      '{{วันที่ย่อ}}': `${d} ${thMonthsShort[m]} ${String(beY).slice(-2)}`,
      '{{วันที่เลขไทย}}': `${toThai(d)} ${thMonthsFull[m]} พ.ศ. ${toThai(beY)}`,
      '{{เวลา}}': `${hh}:${mm} น.`,
      '{{ยศชื่อ}}': fullName,
      '{{ตำแหน่ง}}': position,
      '{{ปีงบ}}': String(fyBe)
    };

    let out = String(rawText || '');
    Object.keys(vars).forEach(k => {
      out = out.split(k).join(vars[k]);
    });
    return out;
  },

  /* ==================== 5. จัดการแม่แบบส่วนตัว (User Templates) ==================== */

  _getTplCacheKey() {
    const u = NEXUS.AUTH && NEXUS.AUTH.getRealUser ? NEXUS.AUTH.getRealUser() : null;
    return `nexus_user_templates_v1_${u && u.userId ? u.userId : 'default'}`;
  },

  getCustomTemplates() {
    const st = (NEXUS.STATE && NEXUS.STATE.settings) ? NEXUS.STATE.settings : {};
    const fromState = st[this.TPL_SETTINGS_KEY];
    if (Array.isArray(fromState)) return fromState;
    if (typeof fromState === 'string' && fromState.trim()) {
      try {
        const parsed = JSON.parse(fromState);
        if (Array.isArray(parsed)) return parsed;
      } catch (e) {}
    }
    try {
      const raw = localStorage.getItem(this._getTplCacheKey());
      if (raw) {
        const parsed = JSON.parse(raw);
        if (Array.isArray(parsed)) return parsed;
      }
    } catch (e) {}
    return [];
  },

  getAllTemplates() {
    const custom = this.getCustomTemplates().map(t => Object.assign({}, t, { isCustom: true }));
    return [...custom, ...this.BUILTIN_TEMPLATES];
  },

  async saveCustomTemplates(list) {
    const clean = (Array.isArray(list) ? list : []).slice(0, 20);
    if (!NEXUS.STATE.settings) NEXUS.STATE.settings = {};
    NEXUS.STATE.settings[this.TPL_SETTINGS_KEY] = clean;
    try { localStorage.setItem(this._getTplCacheKey(), JSON.stringify(clean)); } catch (e) {}
    if (NEXUS.APP && NEXUS.APP.saveLocalCache) NEXUS.APP.saveLocalCache();

    try {
      await NEXUS.API.call('personal_settings_save', { key: this.TPL_SETTINGS_KEY, value: clean });
    } catch (e) {}
  },

  openTemplateManagerModal() {
    if (!NEXUS.UI || typeof NEXUS.UI.openModal !== 'function') return;
    const esc = NEXUS.UI.escapeHtml;
    const customs = this.getCustomTemplates();

    const bodyHtml = `
      <div style="display:flex;flex-direction:column;gap:14px;">
        <form id="fgCustomTplForm" class="auth-form" style="padding:12px 14px;border-radius:12px;background:var(--bg-subtle);border:1px solid var(--border-color);">
          <strong class="text-sm" style="display:block;margin-bottom:4px;">➕ สร้างแม่แบบข้อความส่วนตัวใหม่</strong>
          <div class="form-row">
            <div class="form-group" style="margin-bottom:0;">
              <label for="fgTplLabel">ชื่อปุ่มสั้นๆ <span style="color:var(--danger);">*</span></label>
              <input type="text" id="fgTplLabel" placeholder="เช่น 📌 รายงานด่วน ชมส." required />
            </div>
            <div class="form-group" style="margin-bottom:0;">
              <label for="fgTplTitle">หัวข้อเรื่องอัตโนมัติ (เว้นว่างได้)</label>
              <input type="text" id="fgTplTitle" placeholder="เช่น รายงาน ชมส. ({{วันที่ย่อ}})" />
            </div>
          </div>

          <div class="form-group" style="margin-bottom:0;">
            <label for="fgTplBody">เนื้อหาแม่แบบ <span style="color:var(--danger);">*</span></label>
            <textarea id="fgTplBody" rows="4" placeholder="พิมพ์โครงสร้างข้อความที่ต้องใช้ซ้ำ... ใช้ตัวแปร {{วันนี้}}, {{วันที่เลขไทย}}, {{เวลา}}, {{ยศชื่อ}}, {{ตำแหน่ง}}, {{ปีงบ}} ได้" required></textarea>
          </div>

          <div style="display:flex;align-items:center;justify-content:space-between;gap:8px;flex-wrap:wrap;">
            <span class="text-xs text-muted">ตัวแปร: <code>{{วันนี้}}</code> <code>{{วันที่เลขไทย}}</code> <code>{{เวลา}}</code> <code>{{ยศชื่อ}}</code> <code>{{ปีงบ}}</code></span>
            <button type="submit" class="btn btn-primary btn-sm">
              <i data-lucide="plus"></i> บันทึกแม่แบบ
            </button>
          </div>
        </form>

        <div>
          <strong class="text-sm" style="display:block;margin-bottom:7px;">แม่แบบส่วนตัวของคุณ (${customs.length})</strong>
          ${customs.length === 0 ? `
            <div class="text-xs text-muted">ยังไม่มีแม่แบบส่วนตัว (ปัจจุบันใช้งานแม่แบบมาตรฐาน 5 แบบของ NEXUS ได้ทันที)</div>
          ` : `
            <div style="display:flex;flex-direction:column;gap:7px;max-height:200px;overflow-y:auto;">
              ${customs.map(t => `
                <div class="fg-tpl-item">
                  <div style="min-width:0;flex:1;">
                    <div style="font-weight:700;font-size:0.84rem;">${esc(t.label)}</div>
                    <div class="text-xs text-muted" style="white-space:nowrap;overflow:hidden;text-overflow:ellipsis;">${esc(String(t.body || '').replace(/\s+/g, ' ').slice(0, 90))}</div>
                  </div>
                  <button type="button" class="btn-icon-sm" data-fg-del-tpl="${esc(t.id)}" style="color:var(--danger);" title="ลบแม่แบบ">
                    <i data-lucide="trash-2"></i>
                  </button>
                </div>
              `).join('')}
            </div>
          `}
        </div>
      </div>
    `;

    NEXUS.UI.openModal(
      'จัดการแม่แบบข้อความด่วน (Smart Templates)',
      bodyHtml,
      `<button type="button" class="btn btn-outline" onclick="NEXUS.UI.closeModal({force:true})">ปิด</button>`,
      { large: true }
    );

    const form = document.getElementById('fgCustomTplForm');
    if (form) {
      form.addEventListener('submit', async (e) => {
        e.preventDefault();
        const label = String((document.getElementById('fgTplLabel') || {}).value || '').trim();
        const title = String((document.getElementById('fgTplTitle') || {}).value || '').trim();
        const body = String((document.getElementById('fgTplBody') || {}).value || '').trim();
        if (!label || !body) return NEXUS.UI.toast('กรุณาระบุชื่อปุ่มและเนื้อหาแม่แบบ', 'warning');

        const next = [{ id: 'utpl_' + Date.now(), label, title, body }, ...this.getCustomTemplates()];
        await this.saveCustomTemplates(next);
        NEXUS.UI.toast(`บันทึกแม่แบบ "${label}" เรียบร้อยแล้ว`, 'success');
        this.openTemplateManagerModal();
      });
    }

    document.querySelectorAll('#globalModalBody [data-fg-del-tpl]').forEach(btn => {
      btn.addEventListener('click', async () => {
        const id = btn.getAttribute('data-fg-del-tpl');
        const next = this.getCustomTemplates().filter(x => x.id !== id);
        await this.saveCustomTemplates(next);
        NEXUS.UI.toast('ลบแม่แบบแล้ว', 'info');
        this.openTemplateManagerModal();
      });
    });
  },

  /* ==================== 6. Draft Serialization & LocalStorage Helpers ==================== */

  _getDraftStoragePrefix() {
    const u = NEXUS.AUTH && NEXUS.AUTH.getRealUser ? NEXUS.AUTH.getRealUser() : null;
    return `nexus_draft_v1_${u && u.userId ? u.userId : 'default'}_`;
  },

  _isSafeDraftField(el) {
    if (!el || !el.id || el.disabled || el.readOnly) return false;
    const tag = el.tagName;
    if (tag !== 'INPUT' && tag !== 'TEXTAREA' && tag !== 'SELECT') return false;
    const type = String(el.type || '').toLowerCase();
    if (['password', 'file', 'hidden', 'button', 'submit', 'reset'].includes(type)) return false;
    // ห้ามบันทึกข้อมูลลับหรือรหัสผ่านลงฉบับร่าง
    if (/pass|pin|secret|laser|token/i.test(el.id)) return false;
    return true;
  },

  _serializeFormFields(form) {
    const fields = {};
    if (!form) return fields;
    form.querySelectorAll('input, textarea, select').forEach(el => {
      if (!this._isSafeDraftField(el)) return;
      const type = String(el.type || '').toLowerCase();
      fields[el.id] = (type === 'checkbox' || type === 'radio') ? Boolean(el.checked) : String(el.value || '');
    });
    return fields;
  },

  _applyDraftFieldsToForm(form, fields) {
    if (!form || !fields || typeof fields !== 'object') return 0;
    let count = 0;
    Object.keys(fields).forEach(id => {
      const el = form.querySelector(`#${CSS.escape ? CSS.escape(id) : id}`);
      if (!el || !this._isSafeDraftField(el)) return;
      const type = String(el.type || '').toLowerCase();
      if (type === 'checkbox' || type === 'radio') {
        el.checked = Boolean(fields[id]);
        el.dispatchEvent(new Event('change', { bubbles: true }));
      } else {
        el.value = String(fields[id] == null ? '' : fields[id]);
        el.dispatchEvent(new Event('input', { bubbles: true }));
        el.dispatchEvent(new Event('change', { bubbles: true }));
      }
      count++;
    });
    return count;
  },

  _draftHasMeaningfulContent(fields) {
    if (!fields || typeof fields !== 'object') return false;
    return Object.keys(fields).some(k => {
      const v = fields[k];
      return typeof v === 'string' && v.trim().length >= 3;
    });
  },

  saveDraft(formKey, fields) {
    try {
      const payload = { savedAt: new Date().toISOString(), savedAtMs: Date.now(), fields };
      localStorage.setItem(this._getDraftStoragePrefix() + formKey, JSON.stringify(payload));
    } catch (e) {}
  },

  getDraft(formKey) {
    try {
      const raw = localStorage.getItem(this._getDraftStoragePrefix() + formKey);
      if (!raw) return null;
      const parsed = JSON.parse(raw);
      if (!parsed || (Date.now() - Number(parsed.savedAtMs || 0)) > this.DRAFT_TTL_MS) {
        this.clearDraft(formKey);
        return null;
      }
      return parsed;
    } catch (e) {
      return null;
    }
  },

  clearDraft(formKey) {
    try {
      localStorage.removeItem(this._getDraftStoragePrefix() + formKey);
    } catch (e) {}
  },

  _pruneExpiredDrafts() {
    try {
      const now = Date.now();
      for (let i = localStorage.length - 1; i >= 0; i--) {
        const k = localStorage.key(i);
        if (!k || !k.startsWith('nexus_draft_v1_')) continue;
        const parsed = JSON.parse(localStorage.getItem(k) || 'null');
        if (!parsed || (now - Number(parsed.savedAtMs || 0)) > this.DRAFT_TTL_MS) {
          localStorage.removeItem(k);
        }
      }
    } catch (e) {}
  }
};

// ติดตั้งเมื่อโหลดหน้าเสร็จ (ทำงานหลัง js/09_app_init.js นิยาม NEXUS.UI เรียบร้อยแล้ว)
if (document.readyState === 'loading') {
  document.addEventListener('DOMContentLoaded', () => NEXUS.FORM_GUARD.init());
} else {
  NEXUS.FORM_GUARD.init();
}
