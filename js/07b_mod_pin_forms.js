/**
 * js/07b_mod_pin_forms.js (v8.0 — Modular Split 2/3: Preview Drawer, Dynamic 10-Type Forms, OCR & PIN Security Modals)
 * ส่วนขยายของ NEXUS.MOD_PIN (ต้องโหลดต่อจาก js/07_mod_pin.js ใน index.html)
 * ประกอบด้วย:
 *   1. หน้าต่าง QR Code แชร์สำเนาเอกสารชั่วคราว (openShareQrModal)
 *   2. หน้าต่างพรีวิวเอกสาร Private + ซ่อน/เปิดดูข้อมูลลับรายช่อง + คัดลอก 1 คลิก + คัดลอกชุดข้อมูล (openDocPreview)
 *   3. ฟอร์มเพิ่ม/แก้ไขเอกสาร 10 ประเภทแบบ Dynamic + ระบบ OCR Auto-Fill เต็มรูปแบบ (openFormModal)
 *   4. สั่ง OCR จากเอกสารที่บันทึกไว้, ยืนยันลบเอกสาร, ยกเลิกลิงก์แชร์ และหน้าต่างเปลี่ยนรหัส PIN
 */
window.NEXUS = window.NEXUS || {};
NEXUS.MOD_PIN = NEXUS.MOD_PIN || {};

Object.assign(NEXUS.MOD_PIN, {

  /* ==================== 1. หน้าต่าง QR Code แชร์สำเนาเอกสารชั่วคราว ==================== */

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
      <a href="${(NEXUS.UI && NEXUS.UI.safeUrl ? NEXUS.UI.safeUrl(shareObj.previewUrl) : '#')}" target="_blank" rel="noopener noreferrer" class="btn btn-outline">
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

  /* ==================== 2. หน้าต่างดูเอกสาร & รูป Private (Preview Drawer + Masking + 1-Click Copy) ==================== */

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

  /* ==================== 3. เพิ่ม / แก้ไขเอกสารส่วนตัว (Dynamic Schema-Driven Form + Full OCR Auto-Fill) ==================== */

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
    const formEl = document.getElementById('walletDocForm');
    const typeSel = document.getElementById('wdDocType');
    const titleEl = document.getElementById('wdTitle');
    const dz = document.getElementById('wdDropzone');
    const inp = document.getElementById('wdFileInput');
    const lbl = document.getElementById('wdFileLabel');
    const btnOcr = document.getElementById('btnWdFormOcr');

    // ป้องกันการกด Enter ในช่องกรอกแล้วทำให้หน้าเว็บรีโหลด
    if (formEl) {
      formEl.addEventListener('submit', (e) => {
        e.preventDefault();
        this._submitDocForm(editDoc);
      });
    }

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
          const payload = {};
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
    if (this._submittingDoc) return;
    const isEdit = Boolean(editDoc);
    const titleEl = document.getElementById('wdTitle');
    const docTypeEl = document.getElementById('wdDocType');
    const title = (titleEl ? titleEl.value : '').trim();
    const docType = (docTypeEl ? docTypeEl.value : '') || 'other';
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

    const notesEl = document.getElementById('wdNotes');
    const ocrEl = document.getElementById('wdOcrText');
    const plainNotes = (notesEl ? notesEl.value : '').trim();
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
      ocrText: (ocrEl ? ocrEl.value : '').trim(),
      notes: packedNotes
    };

    const btnSave = document.getElementById('btnWdSave');
    this._submittingDoc = true;
    if (btnSave) btnSave.disabled = true;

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
      this._submittingDoc = false;
      if (btnSave) btnSave.disabled = false;
      NEXUS.UI.hideLoading();
    }
  },

  /* ==================== 4. OCR เอกสารเดิม, ลบเอกสาร, ยกเลิกลิงก์แชร์ และเปลี่ยน PIN ==================== */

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

    NEXUS.UI.openModal('เปลี่ยนรหัส PIN คลังลับส่วนตัว', bodyHtml, footerHtml);

    const savePin = async () => {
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
    };

    const form = document.getElementById('walletChangePinForm');
    if (form) {
      form.addEventListener('submit', (e) => {
        e.preventDefault();
        savePin();
      });
    }

    const btn = document.getElementById('btnWcpSave');
    if (btn) btn.addEventListener('click', savePin);
  },

  /* ==================== 5. Helpers สำหรับฟอร์มและอัปโหลดไฟล์ ==================== */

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
});
