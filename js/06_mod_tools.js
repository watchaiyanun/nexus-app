/**
 * js/06_mod_tools.js
 * โมดูลเครื่องมือช่วยงานด่วน (Quick Doc Tools)
 * - เชื่อมต่อ QR <-> Web Bridge (12_mod_qr_bridge.js) ทั้งแถบเปิดด่วนและในเครื่องมือ QR
 * 1. แปลงเลขไทย-อารบิก & จัดข้อความสารบรรณ (thai_num)
 * 2. Smart Paste ยศ-ชื่อ-ตำแหน่ง-สังกัด (smart_paste)
 * 3. สร้าง QR Code มาตรฐานสารบรรณ + ดาวน์โหลด PNG (qr_gen)
 * 4. Quick Checklist ซิงก์ Google Sheets (checklist)
 */
window.NEXUS = window.NEXUS || {};

NEXUS.MOD_TOOLS = {
  // เก็บค่าชั่วคราวระหว่างสลับหน้าไปมาในเซสชันเดียวกัน
  _docText: '',
  _smartInput: '',
  _smartMode: 'inline',      // 'inline' | 'numbered' | 'signature'
  _smartThaiDigits: true,
  _qrText: '',
  _qrCaption: '',
  _qrSize: 400,
  _checklistFilter: 'all',   // 'all' | 'pending' | 'done'
  _isSavingChecklist: false,

  /**
   * เรนเดอร์หน้าเครื่องมือทั้งหมดตามสิทธิ์ย่อยใน RBAC
   */
  render(container) {
    const el = container || document.getElementById('mainContent');
    if (!el) return;

    const canThaiNum = NEXUS.RBAC.can('tools', 'thai_num');
    const canSmartPaste = NEXUS.RBAC.can('tools', 'smart_paste');
    const canQr = NEXUS.RBAC.can('tools', 'qr_gen');
    const canChecklist = NEXUS.RBAC.can('tools', 'checklist');

    const activeCount = [canThaiNum, canSmartPaste, canQr, canChecklist].filter(Boolean).length;

    el.innerHTML = `
      <div class="section-header">
        <div class="section-title">
          <i data-lucide="wrench"></i>
          <span>เครื่องมือช่วยงานด่วน (Quick Doc Tools)</span>
          <span class="badge badge-navy">${activeCount} เครื่องมือ</span>
        </div>
        <div class="section-actions">
          <button type="button" class="btn btn-primary btn-sm" data-open-qr-bridge="1" data-qr-autocam="1">
            <i data-lucide="scan-line"></i> สแกน QR ↔ พรีวิวเว็บ
          </button>
        </div>
      </div>

      ${this._renderQrBridgeBanner()}

      ${activeCount === 0 ? `
        <div class="empty-state">
          <i data-lucide="lock"></i>
          <h3 style="margin-bottom:6px;">ยังไม่ได้เปิดใช้งานเครื่องมือย่อยในโมดูลนี้</h3>
          <p class="text-sm text-muted">ติดต่อผู้ดูแลระบบเพื่อเปิดสิทธิ์เครื่องมือที่ต้องการใช้งาน</p>
        </div>
      ` : `
        <div class="tools-grid">
          ${canThaiNum ? this._renderThaiNumCard() : ''}
          ${canSmartPaste ? this._renderSmartPasteCard() : ''}
          ${canQr ? this._renderQrCard() : ''}
          ${canChecklist ? this._renderChecklistCard() : ''}
        </div>
      `}
    `;

    this._bindQrBridgeBannerEvents(el);

    if (activeCount > 0) {
      if (canThaiNum) this._bindThaiNumEvents(el);
      if (canSmartPaste) this._bindSmartPasteEvents(el);
      if (canQr) this._bindQrEvents(el);
      if (canChecklist) this._bindChecklistEvents(el);
    }

    if (window.lucide) window.lucide.createIcons();
  },

  /* ==================== 0. แถบทางเข้าด่วน QR <-> Web Bridge ==================== */

  _renderQrBridgeBanner() {
    return `
      <section class="card" style="margin-bottom:16px;padding:16px 18px;border-left:4px solid var(--navy-800);display:flex;flex-direction:column;gap:12px;">
        <div style="display:flex;align-items:center;justify-content:space-between;gap:12px;flex-wrap:wrap;">
          <div style="display:flex;align-items:center;gap:12px;min-width:0;">
            <div class="vault-type-icon" style="width:44px;height:44px;border-radius:13px;background:linear-gradient(135deg, #0f2544 0%, #1d4ed8 100%);color:#ffffff;">
              <i data-lucide="scan-line"></i>
            </div>
            <div style="min-width:0;">
              <div style="font-family:var(--font-heading);font-weight:700;font-size:1rem;color:var(--text-primary);">
                QR ↔ Web Bridge (สแกน QR • แปลงลิงก์ • พรีวิวหน้าเว็บ 2 ทาง)
              </div>
              <div class="text-xs text-muted">
                สแกน QR จากกล้อง/รูป/Ctrl+V เพื่อแสดงลิงก์พร้อมหน้าเว็บจริง หรือวางลิงก์เว็บเพื่อรับ QR Code และพรีวิวคู่กัน
              </div>
            </div>
          </div>

          <div style="display:flex;gap:8px;flex-wrap:wrap;">
            <button type="button" class="btn btn-primary btn-sm" data-open-qr-bridge="1" data-qr-autocam="1">
              <i data-lucide="camera"></i> เปิดกล้องสแกน
            </button>
            <button type="button" class="btn btn-outline btn-sm" data-open-qr-bridge="1">
              <i data-lucide="panel-right-open"></i> เปิดหน้าต่างเต็ม
            </button>
          </div>
        </div>

        <div class="input-group-inline">
          <div class="input-with-icon" style="flex:1;">
            <i data-lucide="link-2"></i>
            <input
              type="url"
              id="toolQrbQuickInput"
              class="form-control"
              placeholder="วางลิงก์ https://... แล้วกด Enter เพื่อเปิดหน้าเว็บคู่กับ QR Code ทันที"
              autocomplete="off"
            />
          </div>
          <button type="button" id="btnToolQrbOpen" class="btn btn-gold btn-sm">
            <i data-lucide="qr-code"></i> เปิดพรีวิว + QR
          </button>
        </div>
      </section>
    `;
  },

  _bindQrBridgeBannerEvents(container) {
    const quickInput = container.querySelector('#toolQrbQuickInput');
    const btnOpen = container.querySelector('#btnToolQrbOpen');

    const launchWithInput = () => {
      const urlVal = quickInput ? quickInput.value.trim() : '';
      if (NEXUS.MOD_QR_BRIDGE && typeof NEXUS.MOD_QR_BRIDGE.open === 'function') {
        NEXUS.MOD_QR_BRIDGE.open({ url: urlVal, autoCamera: false });
      } else {
        NEXUS.UI.toast('ยังไม่พบไฟล์โมดูล js/12_mod_qr_bridge.js', 'error');
      }
    };

    if (btnOpen) btnOpen.addEventListener('click', launchWithInput);
    if (quickInput) {
      quickInput.addEventListener('keydown', (e) => {
        if (e.key === 'Enter') {
          e.preventDefault();
          launchWithInput();
        }
      });
    }
  },

  /* ==================== 1. การ์ดแปลงเลขไทย-อารบิก & จัดข้อความสารบรรณ ==================== */

  _renderThaiNumCard() {
    const esc = NEXUS.UI.escapeHtml;
    const stats = this._getTextStats(this._docText);

    return `
      <section class="card" id="toolCardThaiNum" style="display:flex;flex-direction:column;gap:12px;">
        <div class="section-header" style="margin-bottom:0;">
          <div class="section-title" style="font-size:1rem;">
            <i data-lucide="languages"></i>
            <span>จัดข้อความสารบรรณ &amp; เลขไทย</span>
          </div>
          <span class="badge badge-muted" id="toolDocStats">${stats}</span>
        </div>

        <div class="form-group">
          <textarea
            id="toolDocTextarea"
            class="font-doc"
            rows="6"
            style="font-size:1.05rem;line-height:1.65;"
            placeholder="วางข้อความหนังสือราชการ เลขที่หนังสือ หรือข้อความจาก PDF ที่ต้องการจัดระเบียบ..."
          >${esc(this._docText)}</textarea>
        </div>

        <div style="display:flex;flex-wrap:wrap;gap:8px;">
          <button type="button" id="btnToThaiNum" class="btn btn-primary btn-sm">
            <i data-lucide="arrow-right-left"></i> อารบิก → เลขไทย (๑๒๓)
          </button>
          <button type="button" id="btnToArabicNum" class="btn btn-outline btn-sm">
            เลขไทย → อารบิก (123)
          </button>
          <button type="button" id="btnCleanSpaces" class="btn btn-outline btn-sm" title="ลบเว้นวรรคซ้อนและจัดบรรทัดใหม่">
            <i data-lucide="sparkles"></i> ลบช่องว่างเกิน
          </button>
          <button type="button" id="btnInsertThaiDate" class="btn btn-outline btn-sm" title="แทรกวันที่ปัจจุบันเป็นเลขไทย">
            <i data-lucide="calendar"></i> วันที่วันนี้ (พ.ศ.)
          </button>
        </div>

        <div style="display:flex;align-items:center;justify-content:space-between;gap:8px;padding-top:10px;border-top:1px solid var(--border-color);margin-top:auto;">
          <button type="button" id="btnDocClear" class="btn btn-ghost btn-sm" style="color:var(--danger);">
            <i data-lucide="eraser"></i> ล้างข้อความ
          </button>
          <button type="button" id="btnDocCopy" class="btn btn-gold btn-sm">
            <i data-lucide="copy"></i> คัดลอกข้อความ
          </button>
        </div>
      </section>
    `;
  },

  _bindThaiNumEvents(container) {
    const ta = container.querySelector('#toolDocTextarea');
    const statsEl = container.querySelector('#toolDocStats');
    if (!ta) return;

    const updateState = () => {
      this._docText = ta.value;
      if (statsEl) statsEl.textContent = this._getTextStats(ta.value);
    };

    ta.addEventListener('input', updateState);

    const btnToThai = container.querySelector('#btnToThaiNum');
    if (btnToThai) {
      btnToThai.addEventListener('click', () => {
        if (!ta.value.trim()) return NEXUS.UI.toast('กรุณาวางข้อความก่อนแปลง', 'error');
        ta.value = this.toThaiDigits(ta.value);
        updateState();
        NEXUS.UI.toast('แปลงเป็นเลขไทยเรียบร้อย', 'success');
      });
    }

    const btnToArabic = container.querySelector('#btnToArabicNum');
    if (btnToArabic) {
      btnToArabic.addEventListener('click', () => {
        if (!ta.value.trim()) return NEXUS.UI.toast('กรุณาวางข้อความก่อนแปลง', 'error');
        ta.value = this.toArabicDigits(ta.value);
        updateState();
        NEXUS.UI.toast('แปลงเป็นเลขอารบิกเรียบร้อย', 'success');
      });
    }

    const btnClean = container.querySelector('#btnCleanSpaces');
    if (btnClean) {
      btnClean.addEventListener('click', () => {
        if (!ta.value.trim()) return NEXUS.UI.toast('ยังไม่มีข้อความสำหรับจัดระเบียบ', 'error');
        ta.value = this.cleanOfficialText(ta.value);
        updateState();
        NEXUS.UI.toast('ลบช่องว่างเกินและจัดบรรทัดเรียบร้อย', 'success');
      });
    }

    const btnDate = container.querySelector('#btnInsertThaiDate');
    if (btnDate) {
      btnDate.addEventListener('click', () => {
        const now = new Date();
        const thDate = now.toLocaleDateString('th-TH', {
          day: 'numeric',
          month: 'long',
          year: 'numeric'
        });
        const formatted = this.toThaiDigits(thDate);
        const start = ta.selectionStart || ta.value.length;
        const end = ta.selectionEnd || ta.value.length;
        ta.value = ta.value.slice(0, start) + formatted + ta.value.slice(end);
        ta.focus();
        updateState();
      });
    }

    const btnClear = container.querySelector('#btnDocClear');
    if (btnClear) {
      btnClear.addEventListener('click', () => {
        ta.value = '';
        updateState();
      });
    }

    const btnCopy = container.querySelector('#btnDocCopy');
    if (btnCopy) {
      btnCopy.addEventListener('click', () => {
        if (!ta.value.trim()) return NEXUS.UI.toast('ไม่มีข้อความสำหรับคัดลอก', 'error');
        NEXUS.UI.copyText(ta.value, 'คัดลอกข้อความสารบรรณแล้ว');
      });
    }
  },

  /* ==================== 2. การ์ด Smart Paste ยศ-ชื่อ-ตำแหน่ง-สังกัด ==================== */

  _renderSmartPasteCard() {
    const esc = NEXUS.UI.escapeHtml;
    const output = this._formatSmartPaste(this._smartInput, this._smartMode, this._smartThaiDigits);

    return `
      <section class="card" id="toolCardSmartPaste" style="display:flex;flex-direction:column;gap:12px;">
        <div class="section-header" style="margin-bottom:0;">
          <div class="section-title" style="font-size:1rem;">
            <i data-lucide="user-check"></i>
            <span>Smart Paste ยศ-ชื่อ-ตำแหน่ง</span>
          </div>
          <span class="badge badge-gold">จัดช่องไฟอัตโนมัติ</span>
        </div>

        <div class="form-group">
          <label for="spRawInput">วางรายชื่อดิบ (1 คนต่อ 1 บรรทัด หรือก๊อปจาก Excel/LINE)</label>
          <textarea
            id="spRawInput"
            rows="3"
            placeholder="ตัวอย่าง:&#10;ร.ต.อ.  วัชร์ชัยนันท์   บุญไพโรจน์   รอง สว.กลุ่มงานการมีส่วนร่วมฯ กผอ. สยศ.ตร."
          >${esc(this._smartInput)}</textarea>
        </div>

        <div style="display:flex;align-items:center;justify-content:space-between;flex-wrap:wrap;gap:8px;">
          <div class="tabs-bar" id="spModeTabs">
            <button type="button" class="tab-btn ${this._smartMode === 'inline' ? 'active' : ''}" data-sp-mode="inline">บรรทัดเดียว</button>
            <button type="button" class="tab-btn ${this._smartMode === 'numbered' ? 'active' : ''}" data-sp-mode="numbered">เรียงลำดับข้อ</button>
            <button type="button" class="tab-btn ${this._smartMode === 'signature' ? 'active' : ''}" data-sp-mode="signature">บล็อกลงนาม</button>
          </div>

          <label class="check-chip" style="padding:4px 10px;">
            <input type="checkbox" id="spThaiDigitsChk" ${this._smartThaiDigits ? 'checked' : ''} />
            <span>ใช้เลขไทย</span>
          </label>
        </div>

        <div class="form-group" style="flex:1;">
          <label for="spOutput">ผลลัพธ์พร้อมวางลงเอกสาร (ฟอนต์ Sarabun)</label>
          <textarea
            id="spOutput"
            class="font-doc"
            rows="4"
            readonly
            style="background:var(--bg-subtle);font-size:1.05rem;line-height:1.65;"
            placeholder="ผลลัพธ์จะแสดงที่นี่อัตโนมัติเมื่อวางรายชื่อด้านบน..."
          >${esc(output)}</textarea>
        </div>

        <div style="display:flex;align-items:center;justify-content:space-between;gap:8px;padding-top:10px;border-top:1px solid var(--border-color);margin-top:auto;">
          <button type="button" id="btnSpSample" class="btn btn-outline btn-sm">
            <i data-lucide="flask-conical"></i> ลองใส่ตัวอย่าง
          </button>
          <button type="button" id="btnSpCopy" class="btn btn-primary btn-sm">
            <i data-lucide="copy"></i> คัดลอกผลลัพธ์
          </button>
        </div>
      </section>
    `;
  },

  _bindSmartPasteEvents(container) {
    const rawEl = container.querySelector('#spRawInput');
    const outEl = container.querySelector('#spOutput');
    const chkThai = container.querySelector('#spThaiDigitsChk');
    if (!rawEl || !outEl) return;

    const refreshOutput = () => {
      this._smartInput = rawEl.value;
      outEl.value = this._formatSmartPaste(this._smartInput, this._smartMode, this._smartThaiDigits);
    };

    rawEl.addEventListener('input', refreshOutput);

    if (chkThai) {
      chkThai.addEventListener('change', () => {
        this._smartThaiDigits = chkThai.checked;
        refreshOutput();
      });
    }

    container.querySelectorAll('#spModeTabs [data-sp-mode]').forEach(btn => {
      btn.addEventListener('click', () => {
        this._smartMode = btn.getAttribute('data-sp-mode') || 'inline';
        container.querySelectorAll('#spModeTabs [data-sp-mode]').forEach(b => {
          b.classList.toggle('active', b.getAttribute('data-sp-mode') === this._smartMode);
        });
        refreshOutput();
      });
    });

    const btnSample = container.querySelector('#btnSpSample');
    if (btnSample) {
      btnSample.addEventListener('click', () => {
        const user = NEXUS.AUTH.getActiveUser();
        const myName = user ? user.displayName : 'ร.ต.อ. วัชร์ชัยนันท์ บุญไพโรจน์';
        const myPos = user && user.position ? user.position : 'กลุ่มงานการมีส่วนร่วมของประชาชน กผอ. สยศ.ตร.';
        rawEl.value = `${myName}   \t  ${myPos}\nพ.ต.อ.  สมชาย   ใจดี   ผกก.ฝอ. สยศ.ตร.`;
        refreshOutput();
      });
    }

    const btnCopy = container.querySelector('#btnSpCopy');
    if (btnCopy) {
      btnCopy.addEventListener('click', () => {
        if (!outEl.value.trim()) return NEXUS.UI.toast('ยังไม่มีผลลัพธ์สำหรับคัดลอก', 'error');
        NEXUS.UI.copyText(outEl.value, 'คัดลอกรายชื่อที่จัดรูปแบบแล้ว');
      });
    }
  },

  /* ==================== 3. การ์ดสร้าง QR Code ด่วนมาตรฐานสารบรรณ ==================== */

  _renderQrCard() {
    const esc = NEXUS.UI.escapeHtml;
    const vaultLinks = this._getVaultLinkSuggestions();

    return `
      <section class="card" id="toolCardQr" style="display:flex;flex-direction:column;gap:12px;">
        <div class="section-header" style="margin-bottom:0;">
          <div class="section-title" style="font-size:1rem;">
            <i data-lucide="qr-code"></i>
            <span>สร้าง QR Code ด่วน (สีดำ-พื้นขาว)</span>
          </div>
          <span class="badge badge-navy">พร้อมแปะเอกสาร</span>
        </div>

        <div class="form-group">
          <label for="qrInputText">ลิงก์ (URL) หรือข้อความที่ต้องการสร้าง QR Code</label>
          <div class="input-group-inline">
            <input
              type="text"
              id="qrInputText"
              value="${esc(this._qrText)}"
              placeholder="วาง URL เช่น https://... หรือข้อความสั้น"
            />
            <button type="button" id="btnQrGenerate" class="btn btn-primary btn-sm">
              สร้าง QR
            </button>
          </div>
        </div>

        ${vaultLinks.length > 0 ? `
          <div class="form-group">
            <label for="qrVaultPicker" class="text-xs text-muted">หรือเลือกดึงลิงก์จากคลังเอกสาร (Smart Vault)</label>
            <select id="qrVaultPicker" class="form-control">
              <option value="">-- เลือกเอกสาร/ลิงก์จากคลังเพื่อสร้าง QR ทันที --</option>
              ${vaultLinks.map(it => `
                <option value="${esc(it.url)}" data-title="${esc(it.title)}">${esc(it.title)}</option>
              `).join('')}
            </select>
          </div>
        ` : ''}

        <div class="form-row">
          <div class="form-group">
            <label for="qrCaptionInput">ข้อความใต้ QR (เว้นว่างได้)</label>
            <input
              type="text"
              id="qrCaptionInput"
              value="${esc(this._qrCaption)}"
              placeholder="เช่น แบบสำรวจ / หนังสือที่ ตช ๐๐๐๕..."
            />
          </div>
          <div class="form-group">
            <label for="qrSizeSelect">ความละเอียดไฟล์ PNG</label>
            <select id="qrSizeSelect">
              <option value="300"${this._qrSize === 300 ? ' selected' : ''}>มาตรฐาน (300 px)</option>
              <option value="400"${this._qrSize === 400 ? ' selected' : ''}>คมชัดงานเอกสาร (400 px)</option>
              <option value="600"${this._qrSize === 600 ? ' selected' : ''}>ความละเอียดสูง (600 px)</option>
            </select>
          </div>
        </div>

        <!-- กล่องพรีวิว QR พื้นขาวเสมอเพื่อให้สแกนได้แม้เปิด War Room Mode -->
        <div
          class="qr-preview-box"
          id="qrPreviewBox"
          style="display:flex;flex-direction:column;align-items:center;justify-content:center;gap:10px;min-height:220px;padding:18px;border-radius:var(--radius-md);background:#ffffff;border:1px solid var(--border-color);"
        >
          <div id="qrCanvasMount"></div>
          <div id="qrCaptionPreview" class="font-doc" style="color:#0f172a;font-weight:600;font-size:0.95rem;text-align:center;"></div>
          <p id="qrPlaceholderText" class="text-xs" style="color:#64748b;">วางลิงก์แล้วกด "สร้าง QR" เพื่อดูตัวอย่าง</p>
        </div>

        <div style="display:flex;align-items:center;justify-content:space-between;flex-wrap:wrap;gap:8px;padding-top:10px;border-top:1px solid var(--border-color);margin-top:auto;">
          <div style="display:flex;gap:6px;flex-wrap:wrap;">
            <button type="button" id="btnQrClear" class="btn btn-ghost btn-sm" style="color:var(--danger);">
              <i data-lucide="x"></i> ล้างค่า
            </button>
            <button type="button" id="btnQrOpenBridge" class="btn btn-outline btn-sm" title="ส่งลิงก์นี้ไปดูหน้าเว็บคู่กับ QR หรือสแกน QR">
              <i data-lucide="scan-line"></i> พรีวิวเว็บ / สแกน
            </button>
          </div>
          <div style="display:flex;gap:8px;flex-wrap:wrap;">
            <button type="button" id="btnQrCopyImg" class="btn btn-outline btn-sm" disabled>
              <i data-lucide="clipboard"></i> คัดลอกรูป
            </button>
            <button type="button" id="btnQrDownload" class="btn btn-gold btn-sm" disabled>
              <i data-lucide="download"></i> ดาวน์โหลด PNG
            </button>
          </div>
        </div>
      </section>
    `;
  },

  _bindQrEvents(container) {
    const inputEl = container.querySelector('#qrInputText');
    const captionEl = container.querySelector('#qrCaptionInput');
    const sizeEl = container.querySelector('#qrSizeSelect');
    const pickerEl = container.querySelector('#qrVaultPicker');
    const btnGen = container.querySelector('#btnQrGenerate');
    const btnClear = container.querySelector('#btnQrClear');
    const btnOpenBridge = container.querySelector('#btnQrOpenBridge');
    const btnDown = container.querySelector('#btnQrDownload');
    const btnCopyImg = container.querySelector('#btnQrCopyImg');

    if (!inputEl) return;

    const triggerRender = () => {
      this._qrText = (inputEl.value || '').trim();
      this._qrCaption = captionEl ? captionEl.value.trim() : '';
      this._qrSize = sizeEl ? Number(sizeEl.value || 400) : 400;
      this._renderQrPreview();
    };

    if (btnGen) btnGen.addEventListener('click', triggerRender);
    inputEl.addEventListener('keydown', (e) => {
      if (e.key === 'Enter') {
        e.preventDefault();
        triggerRender();
      }
    });

    if (captionEl) {
      captionEl.addEventListener('input', () => {
        this._qrCaption = captionEl.value.trim();
        const capEl = document.getElementById('qrCaptionPreview');
        if (capEl) capEl.textContent = this._qrCaption;
      });
    }

    if (sizeEl) {
      sizeEl.addEventListener('change', () => {
        this._qrSize = Number(sizeEl.value || 400);
      });
    }

    if (pickerEl) {
      pickerEl.addEventListener('change', () => {
        const url = pickerEl.value;
        if (!url) return;
        const opt = pickerEl.options[pickerEl.selectedIndex];
        inputEl.value = url;
        if (captionEl && opt && opt.getAttribute('data-title')) {
          captionEl.value = opt.getAttribute('data-title');
        }
        triggerRender();
      });
    }

    if (btnClear) {
      btnClear.addEventListener('click', () => {
        inputEl.value = '';
        if (captionEl) captionEl.value = '';
        if (pickerEl) pickerEl.value = '';
        this._qrText = '';
        this._qrCaption = '';
        this._renderQrPreview();
      });
    }

    if (btnOpenBridge) {
      btnOpenBridge.addEventListener('click', () => {
        const val = (inputEl.value || this._qrText || '').trim();
        if (NEXUS.MOD_QR_BRIDGE && typeof NEXUS.MOD_QR_BRIDGE.open === 'function') {
          NEXUS.MOD_QR_BRIDGE.open({ url: val, autoCamera: false });
        } else {
          NEXUS.UI.toast('ยังไม่พบไฟล์โมดูล js/12_mod_qr_bridge.js', 'error');
        }
      });
    }

    if (btnDown) {
      btnDown.addEventListener('click', () => this._exportQrPng('download'));
    }

    if (btnCopyImg) {
      btnCopyImg.addEventListener('click', () => this._exportQrPng('copy'));
    }

    // วาด QR เดิมค้างไว้หากผู้ใช้สลับหน้าไปแล้วกลับมา
    if (this._qrText) {
      this._renderQrPreview();
    }
  },

  _renderQrPreview() {
    const mount = document.getElementById('qrCanvasMount');
    const capEl = document.getElementById('qrCaptionPreview');
    const placeholder = document.getElementById('qrPlaceholderText');
    const btnDown = document.getElementById('btnQrDownload');
    const btnCopyImg = document.getElementById('btnQrCopyImg');
    if (!mount) return;

    mount.innerHTML = '';
    if (capEl) capEl.textContent = this._qrCaption || '';

    if (!this._qrText) {
      if (placeholder) placeholder.classList.remove('hidden');
      if (btnDown) btnDown.disabled = true;
      if (btnCopyImg) btnCopyImg.disabled = true;
      return;
    }

    if (typeof window.QRCode !== 'function') {
      NEXUS.UI.toast('ยังโหลดไลบรารี QR Code ไม่สำเร็จ กรุณารีเฟรชหน้าเว็บ', 'error');
      return;
    }

    try {
      const encodedPayload = this._encodeUtf8ForQr(this._qrText);
      new window.QRCode(mount, {
        text: encodedPayload,
        width: 184,
        height: 184,
        colorDark: '#000000',
        colorLight: '#ffffff',
        correctLevel: window.QRCode.CorrectLevel.M
      });
      if (placeholder) placeholder.classList.add('hidden');
      if (btnDown) btnDown.disabled = false;
      if (btnCopyImg) btnCopyImg.disabled = false;
    } catch (err) {
      NEXUS.UI.toast('ข้อความยาวเกินไปสำหรับการสร้าง QR Code', 'error');
      if (placeholder) placeholder.classList.remove('hidden');
      if (btnDown) btnDown.disabled = true;
      if (btnCopyImg) btnCopyImg.disabled = true;
    }
  },

  /**
   * ประกอบภาพ QR ความละเอียดสูง + Quiet Zone ขาว 4 โมดูล + ข้อความ Sarabun เพื่อดาวน์โหลดหรือคัดลอก
   */
  _exportQrPng(actionType) {
    if (!this._qrText || typeof window.QRCode !== 'function') return;

    const qrSize = this._qrSize || 400;
    const quietZone = Math.round(qrSize * 0.12); // ขอบขาวกันตกมาตรฐานงานสารบรรณ
    const hasCaption = Boolean(this._qrCaption);
    const captionHeight = hasCaption ? Math.round(qrSize * 0.16) : 0;

    // สร้าง QR ชั่วคราวที่ความละเอียดสูงเพื่อให้ภาพคมกริบไม่แตก
    const tempDiv = document.createElement('div');
    tempDiv.style.position = 'fixed';
    tempDiv.style.left = '-9999px';
    document.body.appendChild(tempDiv);

    try {
      new window.QRCode(tempDiv, {
        text: this._encodeUtf8ForQr(this._qrText),
        width: qrSize,
        height: qrSize,
        colorDark: '#000000',
        colorLight: '#ffffff',
        correctLevel: window.QRCode.CorrectLevel.M
      });

      const srcCanvas = tempDiv.querySelector('canvas');
      const srcImg = tempDiv.querySelector('img');

      const finalize = (drawable) => {
        const outCanvas = document.createElement('canvas');
        outCanvas.width = qrSize + quietZone * 2;
        outCanvas.height = qrSize + quietZone * 2 + captionHeight;

        const ctx = outCanvas.getContext('2d');
        ctx.fillStyle = '#ffffff';
        ctx.fillRect(0, 0, outCanvas.width, outCanvas.height);
        ctx.imageSmoothingEnabled = false;
        ctx.drawImage(drawable, quietZone, quietZone, qrSize, qrSize);

        if (hasCaption) {
          const fontSize = Math.max(16, Math.round(qrSize * 0.055));
          ctx.fillStyle = '#000000';
          ctx.font = `600 ${fontSize}px Sarabun, sans-serif`;
          ctx.textAlign = 'center';
          ctx.textBaseline = 'middle';
          const textY = quietZone + qrSize + Math.round(captionHeight * 0.52);
          ctx.fillText(this._qrCaption, outCanvas.width / 2, textY, qrSize + quietZone);
        }

        tempDiv.remove();

        if (actionType === 'copy') {
          if (!navigator.clipboard || typeof window.ClipboardItem === 'undefined') {
            NEXUS.UI.toast('เบราว์เซอร์นี้ไม่รองรับคัดลอกรูปภาพ กรุณากดดาวน์โหลด PNG แทน', 'error');
            return;
          }
          outCanvas.toBlob(async (blob) => {
            try {
              await navigator.clipboard.write([new window.ClipboardItem({ 'image/png': blob })]);
              NEXUS.UI.toast('คัดลอกรูป QR Code แล้ว (กด Ctrl+V วางใน Word/LINE ได้เลย)', 'success');
            } catch (e) {
              NEXUS.UI.toast('ไม่สามารถคัดลอกรูปภาพได้ กรุณากดดาวน์โหลด PNG', 'error');
            }
          }, 'image/png');
        } else {
          const safeName = (this._qrCaption || 'nexus_qr')
            .replace(/[^a-zA-Z0-9ก-๙_-]+/g, '_')
            .slice(0, 40);
          const link = document.createElement('a');
          link.download = `${safeName}.png`;
          link.href = outCanvas.toDataURL('image/png');
          link.click();
          NEXUS.UI.toast('ดาวน์โหลดไฟล์ QR Code (PNG) เรียบร้อย', 'success');
        }
      };

      if (srcCanvas) {
        finalize(srcCanvas);
      } else if (srcImg) {
        if (srcImg.complete) finalize(srcImg);
        else srcImg.onload = () => finalize(srcImg);
      } else {
        tempDiv.remove();
        NEXUS.UI.toast('ไม่สามารถสร้างไฟล์ภาพ QR ได้', 'error');
      }
    } catch (err) {
      tempDiv.remove();
      NEXUS.UI.toast('สร้างไฟล์ภาพ QR ไม่สำเร็จ: ' + err.message, 'error');
    }
  },

  /* ==================== 4. การ์ด Quick Checklist ประจำวัน (ซิงก์ Google Sheets) ==================== */

  _renderChecklistCard() {
    const items = this._getChecklist();
    const total = items.length;
    const doneCount = items.filter(x => x.done).length;
    const pendingCount = total - doneCount;
    const percent = total > 0 ? Math.round((doneCount / total) * 100) : 0;

    return `
      <section class="card" id="toolCardChecklist" style="display:flex;flex-direction:column;gap:12px;">
        <div class="section-header" style="margin-bottom:0;">
          <div class="section-title" style="font-size:1rem;">
            <i data-lucide="check-square"></i>
            <span>Quick Checklist ประจำวัน</span>
          </div>
          <span class="badge ${pendingCount === 0 && total > 0 ? 'badge-success' : 'badge-gold'}" id="clStatusBadge">
            ค้าง ${pendingCount} / ${total}
          </span>
        </div>

        <!-- แถบความคืบหน้า -->
        <div>
          <div style="display:flex;justify-content:space-between;font-size:0.78rem;color:var(--text-muted);margin-bottom:5px;">
            <span id="clSyncLabel">${this._isSavingChecklist ? 'กำลังบันทึกลง Google Sheets...' : 'ซิงก์ข้อมูลกับ Google Sheets อัตโนมัติ'}</span>
            <span id="clPercentLabel">${percent}%</span>
          </div>
          <div style="height:7px;border-radius:var(--radius-pill);background:var(--bg-subtle);overflow:hidden;">
            <div id="clProgressBar" style="height:100%;width:${percent}%;background:linear-gradient(90deg, var(--navy-700), var(--gold-500));transition:width 0.25s ease;"></div>
          </div>
        </div>

        <!-- ช่องเพิ่มรายการใหม่ -->
        <div class="input-group-inline">
          <input
            type="text"
            id="clNewInput"
            class="form-control"
            placeholder="พิมพ์งานที่ต้องทำวันนี้ แล้วกด Enter..."
          />
          <button type="button" id="btnClAdd" class="btn btn-primary btn-sm">
            <i data-lucide="plus"></i> เพิ่ม
          </button>
        </div>

        <!-- ตัวกรองย่อย -->
        <div style="display:flex;align-items:center;justify-content:space-between;flex-wrap:wrap;gap:8px;">
          <div class="tabs-bar" id="clFilterTabs">
            <button type="button" class="tab-btn ${this._checklistFilter === 'all' ? 'active' : ''}" data-cl-filter="all">ทั้งหมด</button>
            <button type="button" class="tab-btn ${this._checklistFilter === 'pending' ? 'active' : ''}" data-cl-filter="pending">ค้างทำ</button>
            <button type="button" class="tab-btn ${this._checklistFilter === 'done' ? 'active' : ''}" data-cl-filter="done">เสร็จแล้ว</button>
          </div>
          ${doneCount > 0 ? `
            <button type="button" id="btnClClearDone" class="btn btn-ghost btn-sm" style="color:var(--danger);">
              ล้างรายการที่เสร็จ (${doneCount})
            </button>
          ` : ''}
        </div>

        <!-- รายการ Checklist -->
        <div id="clListWrap" class="checklist-list" style="margin-top:0;max-height:300px;overflow-y:auto;">
          ${this._renderChecklistItemsHtml()}
        </div>
      </section>
    `;
  },

  _renderChecklistItemsHtml() {
    const esc = NEXUS.UI.escapeHtml;
    const all = this._getChecklist();
    const list = all.filter(it => {
      if (this._checklistFilter === 'pending') return !it.done;
      if (this._checklistFilter === 'done') return it.done;
      return true;
    });

    if (list.length === 0) {
      return `
        <div class="empty-state" style="padding:24px 12px;">
          <p class="text-sm text-muted">
            ${all.length === 0 ? 'ยังไม่มีรายการงานประจำวัน ลองเพิ่มรายการแรกด้านบน' : 'ไม่มีรายการในหมวดนี้'}
          </p>
        </div>
      `;
    }

    return list.map(it => `
      <div class="checklist-item ${it.done ? 'done' : ''}">
        <label class="checklist-left" style="display:flex;align-items:center;gap:10px;flex:1;min-width:0;cursor:pointer;">
          <input type="checkbox" data-cl-toggle="${esc(it.id)}" ${it.done ? 'checked' : ''} />
          <span class="checklist-text text-sm" style="word-break:break-word;">${esc(it.text)}</span>
        </label>
        <button type="button" class="btn-icon-sm" data-cl-del="${esc(it.id)}" title="ลบรายการนี้" style="color:var(--danger);">
          <i data-lucide="trash-2"></i>
        </button>
      </div>
    `).join('');
  },

  _bindChecklistEvents(container) {
    const inputEl = container.querySelector('#clNewInput');
    const btnAdd = container.querySelector('#btnClAdd');
    const btnClearDone = container.querySelector('#btnClClearDone');

    const handleAdd = () => {
      if (!inputEl) return;
      const text = inputEl.value.trim();
      if (!text) return;
      const list = [...this._getChecklist()];
      list.unshift({
        id: 'cl_' + Date.now() + '_' + Math.floor(Math.random() * 100),
        text: text,
        done: false,
        createdAt: new Date().toISOString()
      });
      inputEl.value = '';
      this._saveChecklist(list);
    };

    if (btnAdd) btnAdd.addEventListener('click', handleAdd);
    if (inputEl) {
      inputEl.addEventListener('keydown', (e) => {
        if (e.key === 'Enter') {
          e.preventDefault();
          handleAdd();
        }
      });
    }

    container.querySelectorAll('#clFilterTabs [data-cl-filter]').forEach(btn => {
      btn.addEventListener('click', () => {
        this._checklistFilter = btn.getAttribute('data-cl-filter') || 'all';
        this._refreshChecklistCard();
      });
    });

    if (btnClearDone) {
      btnClearDone.addEventListener('click', () => {
        const remaining = this._getChecklist().filter(x => !x.done);
        this._saveChecklist(remaining);
      });
    }

    this._bindChecklistItemButtons(container);
  },

  _bindChecklistItemButtons(scopeEl) {
    scopeEl.querySelectorAll('[data-cl-toggle]').forEach(chk => {
      chk.addEventListener('change', () => {
        const id = chk.getAttribute('data-cl-toggle');
        const list = this._getChecklist().map(it => it.id === id ? { ...it, done: chk.checked } : it);
        this._saveChecklist(list);
      });
    });

    scopeEl.querySelectorAll('[data-cl-del]').forEach(btn => {
      btn.addEventListener('click', () => {
        const id = btn.getAttribute('data-cl-del');
        const list = this._getChecklist().filter(it => it.id !== id);
        this._saveChecklist(list);
      });
    });
  },

  async _saveChecklist(nextList) {
    if (NEXUS.AUTH.isImpersonating()) {
      NEXUS.UI.toast('อยู่ในโหมดจำลองมุมมอง ไม่สามารถบันทึก Checklist จริงได้', 'error');
      this._refreshChecklistCard();
      return;
    }

    if (!NEXUS.STATE.settings) NEXUS.STATE.settings = {};
    NEXUS.STATE.settings.checklist = nextList;
    this._isSavingChecklist = true;
    this._refreshChecklistCard();

    try {
      await NEXUS.API.call('personal_settings_save', {
        key: 'checklist',
        value: nextList
      });
      this._isSavingChecklist = false;
      const syncLbl = document.getElementById('clSyncLabel');
      if (syncLbl) syncLbl.textContent = 'บันทึกขึ้น Google Sheets แล้ว';
    } catch (err) {
      this._isSavingChecklist = false;
      NEXUS.UI.toast(err.message || 'บันทึก Checklist ไม่สำเร็จ', 'error');
      this._refreshChecklistCard();
    }
  },

  _refreshChecklistCard() {
    const oldCard = document.getElementById('toolCardChecklist');
    if (!oldCard) return;
    const temp = document.createElement('div');
    temp.innerHTML = this._renderChecklistCard().trim();
    const newCard = temp.firstElementChild;
    oldCard.replaceWith(newCard);
    this._bindChecklistEvents(newCard);
    if (window.lucide) window.lucide.createIcons({ nodes: [newCard] });
  },

  /* ==================== 5. Text Processing & Helper Functions ==================== */

  toThaiDigits(str) {
    const th = ['๐', '๑', '๒', '๓', '๔', '๕', '๖', '๗', '๘', '๙'];
    return String(str || '').replace(/[0-9]/g, d => th[Number(d)]);
  },

  toArabicDigits(str) {
    const map = { '๐': '0', '๑': '1', '๒': '2', '๓': '3', '๔': '4', '๕': '5', '๖': '6', '๗': '7', '๘': '8', '๙': '9' };
    return String(str || '').replace(/[๐-๙]/g, d => map[d] || d);
  },

  cleanOfficialText(str) {
    return String(str || '')
      .replace(/\r\n/g, '\n')
      .replace(/\t+/g, ' ')
      .split('\n')
      .map(line => line.replace(/[ ]{2,}/g, ' ').trim())
      .join('\n')
      .replace(/\n{3,}/g, '\n\n')
      .trim();
  },

  /**
   * จัดรูปแบบรายชื่อ ยศ-ชื่อ-ตำแหน่ง-สังกัด (รองรับหลายบรรทัด)
   */
  _formatSmartPaste(raw, mode, useThaiDigits) {
    const lines = String(raw || '')
      .replace(/\r\n/g, '\n')
      .split('\n')
      .map(l => l.trim())
      .filter(Boolean);

    if (lines.length === 0) return '';

    const formattedLines = lines.map((line, idx) => {
      // แยกคอลัมน์กรณีคัดลอกจาก Excel (Tab) หรือเว้นวรรคกว้าง 2 ช่องขึ้นไป
      let clean = line.replace(/\t+/g, '  ').replace(/[ ]{2,}/g, '  ').trim();

      // จัดช่องไฟหลังยศตำรวจ/คำนำหน้าให้ติดพอดี 1 เคาะ
      clean = clean.replace(
        /^((?:ว่าที่\s+)?(?:พล\.ต\.อ\.|พล\.ต\.ท\.|พล\.ต\.ต\.|พ\.ต\.อ\.|พ\.ต\.ท\.|พ\.ต\.ต\.|ร\.ต\.อ\.|ร\.ต\.ท\.|ร\.ต\.ต\.|ด\.ต\.|จ\.ส\.ต\.|ส\.ต\.อ\.|ส\.ต\.ท\.|ส\.ต\.ต\.|นาย|นางสาว|นาง)(?:หญิง)?)\s*/i,
        (_, rank) => rank.replace(/\s+/g, ' ') + ' '
      );

      // แยกส่วนชื่อกับตำแหน่งถ้าคั่นด้วย 2 เคาะขึ้นไป
      const parts = clean.split(/[ ]{2,}/).map(p => p.trim()).filter(Boolean);
      const namePart = parts[0] || clean;
      const posPart = parts.slice(1).join(' ');

      if (mode === 'signature') {
        const block = [
          `(${namePart})`,
          posPart || 'ตำแหน่ง ........................................'
        ].join('\n');
        return useThaiDigits ? this.toThaiDigits(block) : block;
      }

      const combined = posPart ? `${namePart} ${posPart}` : namePart;
      const withPrefix = mode === 'numbered' ? `${idx + 1}. ${combined}` : combined;
      return useThaiDigits ? this.toThaiDigits(withPrefix) : withPrefix;
    });

    return formattedLines.join(mode === 'signature' ? '\n\n' : '\n');
  },

  _encodeUtf8ForQr(str) {
    if (typeof TextEncoder === 'function') {
      const bytes = new TextEncoder().encode(String(str));
      let binary = '';
      for (let i = 0; i < bytes.length; i++) {
        binary += String.fromCharCode(bytes[i]);
      }
      return binary;
    }
    return String(str);
  },

  _getTextStats(text) {
    const str = String(text || '');
    const chars = str.length;
    const lines = str.trim() ? str.split(/\r?\n/).length : 0;
    return `${chars} ตัวอักษร • ${lines} บรรทัด`;
  },

  _getChecklist() {
    return (NEXUS.STATE.settings && Array.isArray(NEXUS.STATE.settings.checklist))
      ? NEXUS.STATE.settings.checklist
      : [];
  },

  _getVaultLinkSuggestions() {
    if (!NEXUS.RBAC.canAccessApp('vault')) return [];
    const items = Array.isArray(NEXUS.STATE.vaultItems) ? NEXUS.STATE.vaultItems : [];
    return items
      .filter(it => it && it.url && NEXUS.RBAC.canAccessScope(it.scope))
      .slice(0, 30);
  }
};
