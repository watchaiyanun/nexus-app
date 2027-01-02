/**
 * js/16_tool_drive_links.js
 * เครื่องมือแยก: ตัวแปลงลิงก์ Google Drive / Docs / Sheets / Slides / Folder ด่วน
 * (Drive Direct & Copy Link Builder) — รองรับทั้งแปลงทีละลิงก์แบบละเอียดและแปลงหลายลิงก์พร้อมกัน (Batch)
 * ลงทะเบียนที่ window.NEXUS.TOOLS.drive_links (เรียกใช้อัตโนมัติจาก js/06_mod_tools.js)
 */
window.NEXUS = window.NEXUS || {};
window.NEXUS.TOOLS = window.NEXUS.TOOLS || {};

NEXUS.TOOLS.drive_links = {
  _host: null,
  _mode: 'single',          // 'single' | 'batch'
  _rawInput: '',
  _overrideType: 'auto',    // 'auto' | 'file' | 'doc' | 'sheet' | 'slide' | 'folder' | 'form'
  _sheetGid: '',
  _history: [],             // [{ raw, type, id, label }]

  // State สำหรับโหมดแปลงหลายลิงก์พร้อมกัน (Batch)
  _batchInput: '',
  _batchTarget: 'download', // 'download' | 'preview' | 'copy' | 'pdf' | 'image' | 'template'
  _batchResults: [],

  TYPE_LABELS: {
    file: 'ไฟล์ Google Drive',
    doc: 'Google Docs',
    sheet: 'Google Sheets',
    slide: 'Google Slides',
    folder: 'โฟลเดอร์ Google Drive',
    form: 'Google Forms',
    form_pub: 'Google Forms (ลิงก์สาธารณะ /d/e/)'
  },

  /* ==================== 1. Render หลัก ==================== */

  render(container) {
    this._host = container || document.getElementById('toolWorkspaceHost');
    if (!this._host) return;

    this._host.innerHTML = `
      <div class="card" style="padding:12px 14px;margin-bottom:16px;">
        <div style="display:flex;align-items:center;justify-content:space-between;flex-wrap:wrap;gap:10px;">
          <div class="tabs-bar" id="dlModeTabs">
            <button type="button" class="tab-btn ${this._mode === 'single' ? 'active' : ''}" data-dl-mode="single">
              <i data-lucide="link-2"></i> แปลงทีละลิงก์ (ครบทุกรูปแบบ)
            </button>
            <button type="button" class="tab-btn ${this._mode === 'batch' ? 'active' : ''}" data-dl-mode="batch">
              <i data-lucide="layers"></i> แปลงหลายลิงก์พร้อมกัน (Batch)
            </button>
          </div>
          <span class="badge badge-info">
            รองรับ Drive • Docs • Sheets • Slides • Forms • Folder
          </span>
        </div>
      </div>

      <div id="dlBodyWrap"></div>
    `;

    this._host.querySelectorAll('#dlModeTabs [data-dl-mode]').forEach(btn => {
      btn.addEventListener('click', () => {
        this._mode = btn.getAttribute('data-dl-mode') || 'single';
        this.render(this._host);
      });
    });

    const body = this._host.querySelector('#dlBodyWrap');
    if (body) {
      if (this._mode === 'single') this._renderSingleMode(body);
      else this._renderBatchMode(body);
    }

    if (window.lucide) window.lucide.createIcons({ nodes: [this._host] });
  },

  /* ==================== 2. โหมดแปลงทีละลิงก์ (Single) ==================== */

  _renderSingleMode(body) {
    const esc = NEXUS.UI.escapeHtml;
    const vaultDriveLinks = this._getVaultGoogleLinks();
    const parsed = this._parseGoogleUrl(this._rawInput, this._overrideType);
    const activeType = parsed ? parsed.type : '';
    const effectiveGid = this._sheetGid || (parsed && parsed.gid ? parsed.gid : '');
    const links = parsed ? this._buildLinks(parsed.id, activeType, effectiveGid) : [];

    body.innerHTML = `
      <section class="card" style="margin-bottom:16px;display:flex;flex-direction:column;gap:12px;">
        <div class="section-header" style="margin-bottom:0;">
          <div class="section-title" style="font-size:1rem;">
            <i data-lucide="wand-2"></i>
            <span>วางลิงก์ Google Drive / Docs / Sheets หรือรหัส File ID</span>
          </div>
          ${parsed ? `<span class="badge badge-success">${esc(this.TYPE_LABELS[activeType] || activeType)}</span>` : ''}
        </div>

        <div class="input-group-inline">
          <div class="input-with-icon" style="flex:1;">
            <i data-lucide="link"></i>
            <input
              type="text"
              id="dlSingleInput"
              class="form-control"
              value="${esc(this._rawInput)}"
              placeholder="วางลิงก์ เช่น https://drive.google.com/file/d/... หรือ https://docs.google.com/spreadsheets/d/..."
              autocomplete="off"
            />
          </div>
          <button type="button" id="btnDlPaste" class="btn btn-outline btn-sm" title="วางจากคลิปบอร์ด">
            <i data-lucide="clipboard-paste"></i> วางลิงก์
          </button>
          <button type="button" id="btnDlClear" class="btn btn-ghost btn-sm" style="color:var(--danger);" title="ล้างข้อความ">
            <i data-lucide="eraser"></i> ล้าง
          </button>
        </div>

        <div class="form-row" style="align-items:end;">
          <div class="form-group">
            <label for="dlOverrideType">ชนิดไฟล์ (ตรวจจับอัตโนมัติ หรือเปลี่ยนเองกรณีวางเฉพาะ File ID)</label>
            <select id="dlOverrideType">
              <option value="auto"${this._overrideType === 'auto' ? ' selected' : ''}>ตรวจจับอัตโนมัติ (แนะนำ)</option>
              <option value="file"${this._overrideType === 'file' ? ' selected' : ''}>ไฟล์ Google Drive ทั่วไป (PDF / รูป / ZIP)</option>
              <option value="doc"${this._overrideType === 'doc' ? ' selected' : ''}>Google Docs (เอกสาร)</option>
              <option value="sheet"${this._overrideType === 'sheet' ? ' selected' : ''}>Google Sheets (ตารางคำนวณ)</option>
              <option value="slide"${this._overrideType === 'slide' ? ' selected' : ''}>Google Slides (งานนำเสนอ)</option>
              <option value="folder"${this._overrideType === 'folder' ? ' selected' : ''}>โฟลเดอร์ Google Drive</option>
              <option value="form"${this._overrideType === 'form' ? ' selected' : ''}>Google Forms</option>
            </select>
          </div>

          ${vaultDriveLinks.length > 0 ? `
            <div class="form-group">
              <label for="dlVaultPicker">หรือเลือกดึงจากคลังเอกสาร (Smart Vault)</label>
              <select id="dlVaultPicker">
                <option value="">-- เลือกลิงก์ Google Drive/Docs จากคลัง --</option>
                ${vaultDriveLinks.map(v => `<option value="${esc(v.url)}">${esc(v.title)}</option>`).join('')}
              </select>
            </div>
          ` : `
            <div class="form-group">
              <label for="dlSheetGidInput">รหัสชีตย่อย gid (เฉพาะ Google Sheets — เว้นว่างได้)</label>
              <input type="text" id="dlSheetGidInput" value="${esc(effectiveGid)}" placeholder="ดึงอัตโนมัติจาก #gid=... หรือกรอกตัวเลข" />
            </div>
          `}
        </div>

        ${vaultDriveLinks.length > 0 && activeType === 'sheet' ? `
          <div class="form-group">
            <label for="dlSheetGidInput">รหัสชีตย่อย gid (สำหรับส่งออก PDF/CSV เฉพาะแท็บที่ต้องการ — เว้นว่าง = ทั้งไฟล์)</label>
            <input type="text" id="dlSheetGidInput" value="${esc(effectiveGid)}" placeholder="เช่น 0 หรือ 123456789" />
          </div>
        ` : ''}

        ${this._history.length > 0 ? `
          <div style="display:flex;align-items:center;gap:6px;flex-wrap:wrap;padding-top:4px;border-top:1px dashed var(--border-color);">
            <span class="text-xs text-muted">ล่าสุด:</span>
            ${this._history.map((h, idx) => `
              <button type="button" class="filter-pill" data-dl-hist="${idx}" style="font-size:0.74rem;padding:3px 9px;">
                ${esc(h.label)}
              </button>
            `).join('')}
          </div>
        ` : ''}
      </section>

      <!-- ส่วนแสดงผลลัพธ์ลิงก์ที่แปลงแล้ว -->
      <div id="dlResultArea">
        ${this._renderSingleResultHtml(parsed, links, effectiveGid)}
      </div>
    `;

    this._bindSingleEvents(body);
  },

  _renderSingleResultHtml(parsed, links, gid) {
    const esc = NEXUS.UI.escapeHtml;

    if (!this._rawInput.trim()) {
      return `
        <div class="empty-state">
          <i data-lucide="link-2" style="color:var(--navy-700);"></i>
          <h3 style="margin-bottom:6px;">พร้อมแปลงลิงก์ Google Drive / Docs / Sheets</h3>
          <p class="text-sm text-muted" style="max-width:480px;margin:0 auto;">
            วางลิงก์แชร์จาก Google Drive, Google Docs, Google Sheets, Google Slides หรือโฟลเดอร์ด้านบน เพื่อสร้างลิงก์ดาวน์โหลดตรง ลิงก์บังคับทำสำเนา (/copy) และลิงก์ส่งออก PDF ในคลิกเดียว
          </p>
        </div>
      `;
    }

    if (!parsed) {
      return `
        <div class="card" style="border-left:4px solid var(--danger);background:var(--maroon-50);">
          <p class="text-sm" style="color:var(--danger);font-weight:600;margin-bottom:4px;">
            ไม่พบรหัสไฟล์ (File ID) ในลิงก์ที่วาง
          </p>
          <p class="text-xs text-muted">
            กรุณาตรวจสอบว่าลิงก์มีรูปแบบเช่น <code>drive.google.com/file/d/รหัสไฟล์/...</code>, <code>docs.google.com/document/d/รหัสไฟล์/...</code> หรือวางเฉพาะรหัส File ID ความยาวอย่างน้อย 20 ตัวอักษร
          </p>
        </div>
      `;
    }

    return `
      <div class="card" style="margin-bottom:14px;padding:12px 16px;background:var(--navy-50);border-color:var(--border-strong);display:flex;align-items:center;justify-content:space-between;flex-wrap:wrap;gap:10px;">
        <div style="display:flex;align-items:center;gap:10px;flex-wrap:wrap;min-width:0;">
          <span class="badge badge-navy">${esc(this.TYPE_LABELS[parsed.type] || parsed.type)}</span>
          <span class="text-xs text-muted">File ID: <code style="user-select:all;">${esc(parsed.id)}</code></span>
          ${gid ? `<span class="badge badge-gold">gid: ${esc(gid)}</span>` : ''}
        </div>
        <div style="display:flex;gap:6px;flex-wrap:wrap;">
          <button type="button" id="btnDlCopyId" class="btn btn-outline btn-sm" data-copy-val="${esc(parsed.id)}">
            <i data-lucide="hash"></i> คัดลอก File ID
          </button>
          <button type="button" id="btnDlCopyAllLinks" class="btn btn-gold btn-sm">
            <i data-lucide="copy"></i> คัดลอกลิงก์ทั้งหมด
          </button>
        </div>
      </div>

      <div class="vault-grid">
        ${links.map((lk, idx) => `
          <article class="vault-card" style="border-top:4px solid ${esc(lk.color || '#0f2544')};">
            <div class="vault-card-head">
              <div class="vault-type-icon" style="background:${esc(lk.bg || 'var(--navy-100)')};color:${esc(lk.color || 'var(--navy-800)')};">
                <i data-lucide="${esc(lk.icon || 'link-2')}"></i>
              </div>
              <div style="flex:1;min-width:0;">
                <div class="vault-card-title">${esc(lk.title)}</div>
                <div class="text-xs text-muted">${esc(lk.desc)}</div>
              </div>
              ${lk.badge ? `<span class="badge badge-gold">${esc(lk.badge)}</span>` : ''}
            </div>

            <div
              style="padding:9px 11px;border-radius:var(--radius-sm);background:var(--bg-subtle);border:1px solid var(--border-color);font-size:0.78rem;word-break:break-all;font-family:monospace;color:var(--text-secondary);max-height:76px;overflow-y:auto;"
            >${esc(lk.url)}</div>

            <div class="vault-card-foot">
              <button type="button" class="btn btn-primary btn-sm" data-dl-copy-idx="${idx}">
                <i data-lucide="copy"></i> คัดลอก
              </button>

              <div style="display:flex;gap:4px;align-items:center;">
                ${!lk.isCode ? `
                  <button type="button" class="btn-icon-sm" data-dl-qr-idx="${idx}" title="เปิดใน QR ↔ Web Bridge">
                    <i data-lucide="qr-code"></i>
                  </button>
                  <a href="${(NEXUS.UI && NEXUS.UI.safeUrl ? NEXUS.UI.safeUrl(lk.url) : '#')}" target="_blank" rel="noopener noreferrer" class="btn-icon-sm" title="ทดสอบเปิดลิงก์ในแท็บใหม่">
                    <i data-lucide="external-link"></i>
                  </a>
                ` : `<span class="badge badge-muted">HTML Embed</span>`}
              </div>
            </div>
          </article>
        `).join('')}
      </div>

      <p class="text-xs text-muted" style="margin-top:12px;">
        💡 หมายเหตุ: หากส่งลิงก์ให้ผู้อื่นใช้งาน (เช่น ดาวน์โหลดตรง, /copy หรือฝังภาพ) อย่าลืมตั้งสิทธิ์แชร์ไฟล์ใน Google Drive เป็น <strong>"ทุกคนที่มีลิงก์ (Anyone with the link — Viewer)"</strong> ก่อนนะครับ
      </p>
    `;
  },

  _bindSingleEvents(body) {
    const inputEl = body.querySelector('#dlSingleInput');
    const overrideEl = body.querySelector('#dlOverrideType');
    const vaultPick = body.querySelector('#dlVaultPicker');
    const gidEl = body.querySelector('#dlSheetGidInput');
    const btnPaste = body.querySelector('#btnDlPaste');
    const btnClear = body.querySelector('#btnDlClear');

    const updateSingle = (pushHist = false) => {
      if (inputEl) this._rawInput = inputEl.value;
      const parsed = this._parseGoogleUrl(this._rawInput, this._overrideType);
      if (parsed && parsed.gid && !this._sheetGid) {
        this._sheetGid = parsed.gid;
      }
      if (parsed && pushHist) {
        this._pushHistory(this._rawInput.trim(), parsed);
      }
      this._refreshSingleResultOnly();
    };

    if (inputEl) {
      inputEl.addEventListener('input', () => {
        this._sheetGid = '';
        updateSingle(false);
      });
      inputEl.addEventListener('change', () => updateSingle(true));
      inputEl.addEventListener('keydown', (e) => {
        if (e.key === 'Enter') {
          e.preventDefault();
          updateSingle(true);
        }
      });
    }

    if (overrideEl) {
      overrideEl.addEventListener('change', () => {
        this._overrideType = overrideEl.value || 'auto';
        this.render(this._host);
      });
    }

    if (vaultPick) {
      vaultPick.addEventListener('change', () => {
        const u = vaultPick.value;
        if (!u) return;
        this._rawInput = u;
        this._overrideType = 'auto';
        this._sheetGid = '';
        const parsed = this._parseGoogleUrl(u, 'auto');
        if (parsed) this._pushHistory(u, parsed);
        this.render(this._host);
      });
    }

    if (gidEl) {
      gidEl.addEventListener('input', () => {
        this._sheetGid = gidEl.value.replace(/[^\d]/g, '');
        this._refreshSingleResultOnly();
      });
    }

    if (btnPaste) {
      btnPaste.addEventListener('click', async () => {
        try {
          if (!navigator.clipboard || !navigator.clipboard.readText) {
            throw new Error('unsupported');
          }
          const txt = await navigator.clipboard.readText();
          if (!txt || !txt.trim()) return NEXUS.UI.toast('คลิปบอร์ดว่างอยู่', 'warning');
          this._rawInput = txt.trim();
          this._sheetGid = '';
          const parsed = this._parseGoogleUrl(this._rawInput, this._overrideType);
          if (parsed) this._pushHistory(this._rawInput, parsed);
          this.render(this._host);
          NEXUS.UI.toast('วางลิงก์จากคลิปบอร์ดแล้ว', 'success');
        } catch (err) {
          if (inputEl) inputEl.focus();
          NEXUS.UI.toast('กรุณากด Ctrl+V วางลิงก์ในช่องข้อความโดยตรง', 'info');
        }
      });
    }

    if (btnClear) {
      btnClear.addEventListener('click', () => {
        this._rawInput = '';
        this._sheetGid = '';
        this._overrideType = 'auto';
        this.render(this._host);
      });
    }

    body.querySelectorAll('[data-dl-hist]').forEach(btn => {
      btn.addEventListener('click', () => {
        const h = this._history[Number(btn.getAttribute('data-dl-hist'))];
        if (!h) return;
        this._rawInput = h.raw;
        this._overrideType = 'auto';
        this._sheetGid = '';
        this.render(this._host);
      });
    });

    this._bindSingleResultButtons(body);
  },

  _refreshSingleResultOnly() {
    const area = document.getElementById('dlResultArea');
    if (!area) return;
    const parsed = this._parseGoogleUrl(this._rawInput, this._overrideType);
    const effectiveGid = this._sheetGid || (parsed && parsed.gid ? parsed.gid : '');
    const links = parsed ? this._buildLinks(parsed.id, parsed.type, effectiveGid) : [];

    area.innerHTML = this._renderSingleResultHtml(parsed, links, effectiveGid);
    this._bindSingleResultButtons(area);
    if (window.lucide) window.lucide.createIcons({ nodes: [area] });
  },

  _bindSingleResultButtons(scope) {
    const parsed = this._parseGoogleUrl(this._rawInput, this._overrideType);
    const effectiveGid = this._sheetGid || (parsed && parsed.gid ? parsed.gid : '');
    const links = parsed ? this._buildLinks(parsed.id, parsed.type, effectiveGid) : [];

    const btnCopyId = scope.querySelector('#btnDlCopyId');
    if (btnCopyId) {
      btnCopyId.addEventListener('click', () => {
        NEXUS.UI.copyText(btnCopyId.getAttribute('data-copy-val'), 'คัดลอก File ID แล้ว');
      });
    }

    const btnCopyAll = scope.querySelector('#btnDlCopyAllLinks');
    if (btnCopyAll && links.length > 0) {
      btnCopyAll.addEventListener('click', () => {
        const text = links
          .filter(l => !l.isCode)
          .map(l => `${l.title}:\n${l.url}`)
          .join('\n\n');
        NEXUS.UI.copyText(text, 'คัดลอกลิงก์ที่แปลงทั้งหมดแล้ว');
      });
    }

    scope.querySelectorAll('[data-dl-copy-idx]').forEach(btn => {
      btn.addEventListener('click', () => {
        const lk = links[Number(btn.getAttribute('data-dl-copy-idx'))];
        if (lk) NEXUS.UI.copyText(lk.url, `คัดลอก "${lk.title}" แล้ว`);
      });
    });

    scope.querySelectorAll('[data-dl-qr-idx]').forEach(btn => {
      btn.addEventListener('click', () => {
        const lk = links[Number(btn.getAttribute('data-dl-qr-idx'))];
        if (!lk) return;
        if (NEXUS.MOD_QR_BRIDGE && typeof NEXUS.MOD_QR_BRIDGE.open === 'function') {
          NEXUS.MOD_QR_BRIDGE.open({ url: lk.url, autoCamera: false });
        } else {
          NEXUS.UI.copyText(lk.url, 'คัดลอกลิงก์แล้ว');
        }
      });
    });
  },

  /* ==================== 3. โหมดแปลงหลายลิงก์พร้อมกัน (Batch) ==================== */

  _renderBatchMode(body) {
    const esc = NEXUS.UI.escapeHtml;
    const outputText = this._batchResults
      .filter(r => r.ok)
      .map(r => r.converted)
      .join('\n');
    const okCount = this._batchResults.filter(r => r.ok).length;
    const failCount = this._batchResults.length - okCount;

    body.innerHTML = `
      <section class="card" style="display:flex;flex-direction:column;gap:14px;">
        <div class="section-header" style="margin-bottom:0;">
          <div class="section-title" style="font-size:1rem;">
            <i data-lucide="layers"></i>
            <span>แปลงหลายลิงก์ Google Drive / Docs / Sheets พร้อมกัน</span>
          </div>
          ${this._batchResults.length > 0 ? `
            <span class="badge ${failCount > 0 ? 'badge-warning' : 'badge-success'}">
              สำเร็จ ${okCount}${failCount > 0 ? ' • ไม่ถูกต้อง ' + failCount : ''} รายการ
            </span>
          ` : ''}
        </div>

        <div class="form-row">
          <div class="form-group">
            <label for="dlBatchInput">วางลิงก์ต้นทาง (1 ลิงก์ต่อ 1 บรรทัด)</label>
            <textarea
              id="dlBatchInput"
              rows="8"
              placeholder="วางลิงก์ Google Drive หรือ Docs/Sheets หลายๆ บรรทัดที่นี่..."
            >${esc(this._batchInput)}</textarea>
          </div>

          <div class="form-group">
            <label for="dlBatchOutput">ผลลัพธ์หลังแปลง (คัดลอกวางลง Google Sheets / LINE ได้ทันที)</label>
            <textarea
              id="dlBatchOutput"
              rows="8"
              readonly
              style="background:var(--bg-subtle);font-family:monospace;font-size:0.84rem;"
              placeholder="เลือกเป้าหมายแล้วกดปุ่ม แปลงทั้งหมด..."
            >${esc(outputText)}</textarea>
          </div>
        </div>

        <div style="display:flex;align-items:center;justify-content:space-between;flex-wrap:wrap;gap:10px;padding-top:8px;border-top:1px solid var(--border-color);">
          <div style="display:flex;align-items:center;gap:8px;flex-wrap:wrap;">
            <select id="dlBatchTarget" class="form-control" style="width:auto;min-width:220px;">
              <option value="download"${this._batchTarget === 'download' ? ' selected' : ''}>ดาวน์โหลดตรง / Export PDF</option>
              <option value="preview"${this._batchTarget === 'preview' ? ' selected' : ''}>โหมดพรีวิวเต็มจอ (/preview)</option>
              <option value="copy"${this._batchTarget === 'copy' ? ' selected' : ''}>บังคับทำสำเนา (/copy)</option>
              <option value="template"${this._batchTarget === 'template' ? ' selected' : ''}>พรีวิวเทมเพลต (/template/preview)</option>
              <option value="pdf"${this._batchTarget === 'pdf' ? ' selected' : ''}>ส่งออกเป็น PDF (Docs/Sheets/Slides)</option>
              <option value="image"${this._batchTarget === 'image' ? ' selected' : ''}>ลิงก์รูปภาพฝังเว็บ (lh3)</option>
            </select>

            <button type="button" id="btnDlBatchRun" class="btn btn-primary btn-sm">
              <i data-lucide="wand-2"></i> แปลงทั้งหมด
            </button>

            <button type="button" id="btnDlBatchClear" class="btn btn-ghost btn-sm" style="color:var(--danger);">
              ล้างทั้งหมด
            </button>
          </div>

          <button type="button" id="btnDlBatchCopy" class="btn btn-gold btn-sm" ${okCount === 0 ? 'disabled' : ''}>
            <i data-lucide="copy"></i> คัดลอกผลลัพธ์ทั้งหมด (${okCount})
          </button>
        </div>

        ${failCount > 0 ? `
          <div style="padding:10px 12px;border-radius:var(--radius-sm);background:var(--maroon-50);border:1px solid var(--danger);font-size:0.8rem;color:var(--danger);">
            ⚠️ พบ ${failCount} บรรทัดที่ไม่สามารถดึง File ID ได้:
            <ul style="margin:6px 0 0 18px;">
              ${this._batchResults.filter(r => !r.ok).slice(0, 6).map(r => `<li><code>${esc(r.raw.slice(0, 80))}</code></li>`).join('')}
            </ul>
          </div>
        ` : ''}
      </section>
    `;

    const inEl = body.querySelector('#dlBatchInput');
    const targetEl = body.querySelector('#dlBatchTarget');
    const btnRun = body.querySelector('#btnDlBatchRun');
    const btnClear = body.querySelector('#btnDlBatchClear');
    const btnCopy = body.querySelector('#btnDlBatchCopy');

    const runBatch = () => {
      this._batchInput = inEl ? inEl.value : '';
      this._batchTarget = targetEl ? targetEl.value : 'download';
      const lines = this._batchInput.split(/\r?\n/).map(s => s.trim()).filter(Boolean);
      if (lines.length === 0) {
        this._batchResults = [];
        return NEXUS.UI.toast('กรุณาวางลิงก์อย่างน้อย 1 บรรทัด', 'warning');
      }

      this._batchResults = lines.map(line => {
        const parsed = this._parseGoogleUrl(line, 'auto');
        if (!parsed) return { ok: false, raw: line, converted: '' };
        const converted = this._pickBatchUrl(parsed, this._batchTarget);
        return { ok: Boolean(converted), raw: line, converted };
      });

      this.render(this._host);
      const successNum = this._batchResults.filter(r => r.ok).length;
      NEXUS.UI.toast(`แปลงลิงก์สำเร็จ ${successNum}/${lines.length} รายการ`, successNum > 0 ? 'success' : 'warning');
    };

    if (inEl) inEl.addEventListener('input', () => { this._batchInput = inEl.value; });
    if (targetEl) targetEl.addEventListener('change', () => { this._batchTarget = targetEl.value; });
    if (btnRun) btnRun.addEventListener('click', runBatch);
    if (btnClear) {
      btnClear.addEventListener('click', () => {
        this._batchInput = '';
        this._batchResults = [];
        this.render(this._host);
      });
    }
    if (btnCopy) {
      btnCopy.addEventListener('click', () => {
        if (!outputText) return;
        NEXUS.UI.copyText(outputText, `คัดลอก ${okCount} ลิงก์เรียบร้อย`);
      });
    }
  },

  /* ==================== 4. URL Parser & Link Builders ==================== */

  _parseGoogleUrl(raw, overrideType = 'auto') {
    const str = String(raw || '').trim();
    if (!str) return null;

    let id = '';
    let detectedType = '';
    let gid = '';

    // ดึง gid ของ Google Sheets (ถ้ามี)
    const gidMatch = str.match(/[?#&]gid=(\d+)/i);
    if (gidMatch) gid = gidMatch[1];

    // 1. Google Forms แบบลิงก์สาธารณะ (/forms/d/e/1FAIpQL...)
    const formPub = str.match(/docs\.google\.com\/forms\/(?:u\/\d+\/|a\/[^/]+\/)?d\/e\/([A-Za-z0-9_-]{15,})/i);
    if (formPub) {
      id = formPub[1];
      detectedType = 'form_pub';
    }

    // 2. Google Docs / Sheets / Slides / Forms ปกติ
    if (!id) {
      const workspaceMatch = str.match(/docs\.google\.com\/(document|spreadsheets|presentation|forms)\/(?:u\/\d+\/|a\/[^/]+\/)?d\/([A-Za-z0-9_-]{15,})/i);
      if (workspaceMatch) {
        const kind = workspaceMatch[1].toLowerCase();
        id = workspaceMatch[2];
        if (kind === 'document') detectedType = 'doc';
        else if (kind === 'spreadsheets') detectedType = 'sheet';
        else if (kind === 'presentation') detectedType = 'slide';
        else if (kind === 'forms') detectedType = 'form';
      }
    }

    // 3. Google Drive Folder
    if (!id) {
      const folderMatch = str.match(/drive\.google\.com\/(?:drive\/)?(?:u\/\d+\/|a\/[^/]+\/)?folders\/([A-Za-z0-9_-]{15,})/i);
      if (folderMatch) {
        id = folderMatch[1];
        detectedType = 'folder';
      }
    }

    // 4. Google Drive File (/file/d/ID)
    if (!id) {
      const fileMatch = str.match(/drive\.google\.com\/(?:u\/\d+\/|a\/[^/]+\/)?file\/d\/([A-Za-z0-9_-]{15,})/i);
      if (fileMatch) {
        id = fileMatch[1];
        detectedType = 'file';
      }
    }

    // 5. ลิงก์รูป lh3.googleusercontent.com/d/ID หรือ query ?id=ID
    if (!id) {
      const lh3Match = str.match(/googleusercontent\.com\/d\/([A-Za-z0-9_-]{15,})/i);
      const qIdMatch = str.match(/[?&]id=([A-Za-z0-9_-]{15,})/i);
      if (lh3Match) {
        id = lh3Match[1];
        detectedType = 'file';
      } else if (qIdMatch) {
        id = qIdMatch[1];
        detectedType = 'file';
      }
    }

    // 6. กรณีผู้ใช้กรอกเฉพาะรหัส File ID ล้วนๆ
    if (!id && /^[A-Za-z0-9_-]{20,80}$/.test(str)) {
      id = str;
      detectedType = 'file';
    }

    if (!id) return null;

    const finalType = (overrideType && overrideType !== 'auto' && detectedType !== 'form_pub')
      ? overrideType
      : (detectedType || 'file');

    return { id, type: finalType, gid };
  },

  _buildLinks(id, type, gid = '') {
    if (type === 'doc') {
      return [
        {
          title: 'บังคับทำสำเนา (Force Copy)',
          desc: 'ผู้รับกดแล้วสร้างไฟล์สำเนาของตัวเองทันที ไม่ทับต้นฉบับ',
          url: `https://docs.google.com/document/d/${id}/copy`,
          icon: 'copy-plus',
          color: '#1d4ed8',
          bg: 'var(--navy-100)',
          badge: 'แจกเทมเพลต'
        },
        {
          title: 'ส่งออกเป็น PDF ทันที',
          desc: 'กดลิงก์แล้วดาวน์โหลดเอกสารฉบับ PDF อัตโนมัติ',
          url: `https://docs.google.com/document/d/${id}/export?format=pdf`,
          icon: 'file-down',
          color: '#b91c1c',
          bg: 'var(--maroon-100)',
          badge: 'PDF'
        },
        {
          title: 'ส่งออกเป็น Word (.docx)',
          desc: 'ดาวน์โหลดเป็นไฟล์ Microsoft Word ทันที',
          url: `https://docs.google.com/document/d/${id}/export?format=docx`,
          icon: 'file-text',
          color: '#0369a1',
          bg: 'var(--info-bg)'
        },
        {
          title: 'หน้าพรีวิวเทมเพลต (Template Preview)',
          desc: 'ให้ผู้รับดูหน้าตาเอกสารก่อนกดปุ่ม "ใช้เทมเพลต"',
          url: `https://docs.google.com/document/d/${id}/template/preview`,
          icon: 'layout-template',
          color: '#b45309',
          bg: 'var(--gold-100)'
        },
        {
          title: 'โหมดพรีวิวอ่านอย่างเดียว (/preview)',
          desc: 'ซ่อนแถบเครื่องมือ เหมาะสำหรับเปิดอ่านหรือฝังในเว็บ',
          url: `https://docs.google.com/document/d/${id}/preview`,
          icon: 'eye',
          color: '#0f766e',
          bg: 'var(--success-bg)'
        }
      ];
    }

    if (type === 'sheet') {
      const gidParam = gid ? `&gid=${gid}` : '';
      return [
        {
          title: 'บังคับทำสำเนา (Force Copy)',
          desc: 'แจกแบบฟอร์มตารางให้แต่ละหน่วยกดทำสำเนาแยกของตัวเอง',
          url: `https://docs.google.com/spreadsheets/d/${id}/copy`,
          icon: 'copy-plus',
          color: '#15803d',
          bg: 'var(--success-bg)',
          badge: 'แจกเทมเพลต'
        },
        {
          title: 'ส่งออกเป็น Excel (.xlsx)',
          desc: 'กดลิงก์แล้วดาวน์โหลดไฟล์ Excel ทันที',
          url: `https://docs.google.com/spreadsheets/d/${id}/export?format=xlsx`,
          icon: 'file-spreadsheet',
          color: '#0f766e',
          bg: 'var(--success-bg)',
          badge: 'XLSX'
        },
        {
          title: gid ? `ส่งออกเป็น PDF (เฉพาะชีต gid=${gid})` : 'ส่งออกเป็น PDF (ทั้งไฟล์)',
          desc: 'ดาวน์โหลดตารางเป็นไฟล์ PDF อัตโนมัติ',
          url: `https://docs.google.com/spreadsheets/d/${id}/export?format=pdf${gidParam}`,
          icon: 'file-down',
          color: '#b91c1c',
          bg: 'var(--maroon-100)',
          badge: 'PDF'
        },
        {
          title: gid ? `ส่งออกเป็น CSV (ชีต gid=${gid})` : 'ส่งออกเป็น CSV (ชีตแรก)',
          desc: 'เหมาะสำหรับนำข้อมูลเข้าเว็บแดชบอร์ดหรือ Python',
          url: `https://docs.google.com/spreadsheets/d/${id}/export?format=csv${gidParam}`,
          icon: 'table',
          color: '#0369a1',
          bg: 'var(--info-bg)'
        },
        {
          title: 'หน้าพรีวิวเทมเพลต (Template Preview)',
          desc: 'แสดงตัวอย่างตารางพร้อมปุ่ม "ใช้เทมเพลต" มุมขวาบน',
          url: `https://docs.google.com/spreadsheets/d/${id}/template/preview`,
          icon: 'layout-template',
          color: '#b45309',
          bg: 'var(--gold-100)'
        },
        {
          title: 'โหมดพรีวิวอ่านอย่างเดียว (/preview)',
          desc: 'ซ่อนแถบเมนู Google Sheets สำหรับฝังหน้าเว็บ',
          url: `https://docs.google.com/spreadsheets/d/${id}/preview`,
          icon: 'eye',
          color: '#334155',
          bg: 'var(--navy-100)'
        }
      ];
    }

    if (type === 'slide') {
      return [
        {
          title: 'เปิดนำเสนอเต็มจอทันที (/present)',
          desc: 'กดลิงก์แล้วเข้าสู่โหมดสไลด์โชว์เต็มจอทันที',
          url: `https://docs.google.com/presentation/d/${id}/present`,
          icon: 'presentation',
          color: '#b45309',
          bg: 'var(--gold-100)',
          badge: 'Present'
        },
        {
          title: 'ส่งออกเป็น PDF ทันที',
          desc: 'ดาวน์โหลดสไลด์ฉบับ PDF สำหรับแจกผู้เข้าประชุม',
          url: `https://docs.google.com/presentation/d/${id}/export/pdf`,
          icon: 'file-down',
          color: '#b91c1c',
          bg: 'var(--maroon-100)',
          badge: 'PDF'
        },
        {
          title: 'ส่งออกเป็น PowerPoint (.pptx)',
          desc: 'ดาวน์โหลดไฟล์ไปเปิดใน Microsoft PowerPoint',
          url: `https://docs.google.com/presentation/d/${id}/export/pptx`,
          icon: 'file-sliders',
          color: '#c2410c',
          bg: 'var(--gold-100)'
        },
        {
          title: 'บังคับทำสำเนา (Force Copy)',
          desc: 'ให้ผู้รับคัดลอกไฟล์สไลด์ไปปรับแก้ต่อในไดรฟ์ตัวเอง',
          url: `https://docs.google.com/presentation/d/${id}/copy`,
          icon: 'copy-plus',
          color: '#1d4ed8',
          bg: 'var(--navy-100)'
        },
        {
          title: 'โหมดพรีวิวฝังเว็บ (/preview)',
          desc: 'เหมาะสำหรับเปิดซ้อนในแอป NEXUS หรือสร้าง QR',
          url: `https://docs.google.com/presentation/d/${id}/preview`,
          icon: 'eye',
          color: '#0f766e',
          bg: 'var(--success-bg)'
        }
      ];
    }

    if (type === 'folder') {
      return [
        {
          title: 'ลิงก์เปิดโฟลเดอร์มาตรฐาน',
          desc: 'เปิดดูและดาวน์โหลดไฟล์ทั้งหมดในโฟลเดอร์',
          url: `https://drive.google.com/drive/folders/${id}?usp=sharing`,
          icon: 'folder-open',
          color: '#1d4ed8',
          bg: 'var(--navy-100)'
        },
        {
          title: 'ลิงก์ฝังรายการไฟล์แบบตาราง (List View)',
          desc: 'แสดงรายชื่อไฟล์ทั้งหมดแบบสะอาดตา เปิดซ้อนในเว็บได้',
          url: `https://drive.google.com/embeddedfolderview?id=${id}#list`,
          icon: 'list',
          color: '#0f766e',
          bg: 'var(--success-bg)',
          badge: 'Embed'
        },
        {
          title: 'ลิงก์ฝังรายการไฟล์แบบการ์ด (Grid View)',
          desc: 'เหมาะกับโฟลเดอร์รูปภาพหรือเอกสารที่ต้องการเห็นภาพย่อ',
          url: `https://drive.google.com/embeddedfolderview?id=${id}#grid`,
          icon: 'layout-grid',
          color: '#b45309',
          bg: 'var(--gold-100)'
        },
        {
          title: 'โค้ด HTML Iframe (ฝังโฟลเดอร์บนเว็บ)',
          desc: 'คัดลอกไปวางในไฟล์ HTML ได้ทันที',
          url: `<iframe src="https://drive.google.com/embeddedfolderview?id=${id}#list" width="100%" height="520" frameborder="0"></iframe>`,
          icon: 'code-2',
          color: '#334155',
          bg: 'var(--navy-100)',
          isCode: true
        }
      ];
    }

    if (type === 'form' || type === 'form_pub') {
      const base = type === 'form_pub'
        ? `https://docs.google.com/forms/d/e/${id}`
        : `https://docs.google.com/forms/d/${id}`;
      const arr = [
        {
          title: 'ลิงก์ตอบแบบฟอร์ม (View Form)',
          desc: 'ลิงก์สะอาดพร้อมแชร์หรือทำ QR Code ให้ผู้ตอบแบบสอบถาม',
          url: `${base}/viewform`,
          icon: 'clipboard-list',
          color: '#6d28d9',
          bg: 'var(--navy-100)',
          badge: 'แชร์ผู้ตอบ'
        },
        {
          title: 'ลิงก์ฝังแบบฟอร์มในหน้าเว็บ (Embedded)',
          desc: 'เปิดกรอกแบบฟอร์มภายใน Iframe โดยตัดขอบส่วนเกิน',
          url: `${base}/viewform?embedded=true`,
          icon: 'panel-right-open',
          color: '#0369a1',
          bg: 'var(--info-bg)'
        }
      ];
      if (type === 'form') {
        arr.push({
          title: 'บังคับทำสำเนาแบบฟอร์ม (/copy)',
          desc: 'ให้หน่วยงานอื่นคัดลอกต้นแบบ Google Form ไปใช้งานต่อ',
          url: `${base}/copy`,
          icon: 'copy-plus',
          color: '#15803d',
          bg: 'var(--success-bg)'
        });
      }
      return arr;
    }

    // ค่าเริ่มต้น: ไฟล์ Google Drive ทั่วไป (PDF, รูปภาพ, ZIP, Office)
    return [
      {
        title: 'ลิงก์ดาวน์โหลดตรง (Direct Download)',
        desc: 'กดแล้วเริ่มดาวน์โหลดไฟล์ทันทีโดยไม่ผ่านหน้าพรีวิว',
        url: `https://drive.google.com/uc?export=download&id=${id}`,
        icon: 'download',
        color: '#15803d',
        bg: 'var(--success-bg)',
        badge: 'แนะนำ'
      },
      {
        title: 'ลิงก์พรีวิวเต็มจอ (/preview)',
        desc: 'เปิดอ่าน PDF/วิดีโอเต็มจอ ตัดแถบเมนู Google Drive ออก',
        url: `https://drive.google.com/file/d/${id}/preview`,
        icon: 'eye',
        color: '#1d4ed8',
        bg: 'var(--navy-100)',
        badge: 'Embed'
      },
      {
        title: 'ลิงก์แสดงรูปภาพตรง (Direct Image — lh3)',
        desc: 'ใช้ใส่ใน <img src="..."> หรือรูปโปรไฟล์/แดชบอร์ดโดยไม่ติดแคช',
        url: `https://lh3.googleusercontent.com/d/${id}`,
        icon: 'image',
        color: '#b45309',
        bg: 'var(--gold-100)'
      },
      {
        title: 'ลิงก์ภาพย่อความละเอียดสูง (Thumbnail 1600px)',
        desc: 'ทางเลือกสำหรับแสดงรูปภาพหรือปกเอกสาร PDF บนหน้าเว็บ',
        url: `https://drive.google.com/thumbnail?id=${id}&sz=w1600`,
        icon: 'image-down',
        color: '#0369a1',
        bg: 'var(--info-bg)'
      },
      {
        title: 'ลิงก์แชร์เปิดดูมาตรฐาน (/view)',
        desc: 'ลิงก์สะอาดแบบไม่มีพารามิเตอร์ส่วนเกิน',
        url: `https://drive.google.com/file/d/${id}/view?usp=sharing`,
        icon: 'external-link',
        color: '#475569',
        bg: 'var(--navy-100)'
      },
      {
        title: 'โค้ด HTML Iframe (ฝังเอกสารในหน้าเว็บ)',
        desc: 'วางในหน้าเว็บเพื่อแสดงเอกสาร PDF หรือไฟล์ได้ทันที',
        url: `<iframe src="https://drive.google.com/file/d/${id}/preview" width="100%" height="600" allow="autoplay"></iframe>`,
        icon: 'code-2',
        color: '#334155',
        bg: 'var(--navy-100)',
        isCode: true
      }
    ];
  },

  _pickBatchUrl(parsed, target) {
    const { id, type, gid } = parsed;
    const gidParam = gid ? `&gid=${gid}` : '';

    if (target === 'image') {
      return `https://lh3.googleusercontent.com/d/${id}`;
    }

    if (target === 'preview') {
      if (type === 'doc') return `https://docs.google.com/document/d/${id}/preview`;
      if (type === 'sheet') return `https://docs.google.com/spreadsheets/d/${id}/preview`;
      if (type === 'slide') return `https://docs.google.com/presentation/d/${id}/preview`;
      if (type === 'folder') return `https://drive.google.com/embeddedfolderview?id=${id}#list`;
      if (type === 'form_pub') return `https://docs.google.com/forms/d/e/${id}/viewform?embedded=true`;
      if (type === 'form') return `https://docs.google.com/forms/d/${id}/viewform?embedded=true`;
      return `https://drive.google.com/file/d/${id}/preview`;
    }

    if (target === 'copy') {
      if (type === 'doc') return `https://docs.google.com/document/d/${id}/copy`;
      if (type === 'sheet') return `https://docs.google.com/spreadsheets/d/${id}/copy`;
      if (type === 'slide') return `https://docs.google.com/presentation/d/${id}/copy`;
      if (type === 'form') return `https://docs.google.com/forms/d/${id}/copy`;
      return `https://drive.google.com/uc?export=download&id=${id}`;
    }

    if (target === 'template') {
      if (type === 'doc') return `https://docs.google.com/document/d/${id}/template/preview`;
      if (type === 'sheet') return `https://docs.google.com/spreadsheets/d/${id}/template/preview`;
      if (type === 'slide') return `https://docs.google.com/presentation/d/${id}/template/preview`;
      return `https://drive.google.com/file/d/${id}/preview`;
    }

    if (target === 'pdf') {
      if (type === 'doc') return `https://docs.google.com/document/d/${id}/export?format=pdf`;
      if (type === 'sheet') return `https://docs.google.com/spreadsheets/d/${id}/export?format=pdf${gidParam}`;
      if (type === 'slide') return `https://docs.google.com/presentation/d/${id}/export/pdf`;
      return `https://drive.google.com/uc?export=download&id=${id}`;
    }

    // ค่าเริ่มต้น: download
    if (type === 'doc') return `https://docs.google.com/document/d/${id}/export?format=pdf`;
    if (type === 'sheet') return `https://docs.google.com/spreadsheets/d/${id}/export?format=xlsx`;
    if (type === 'slide') return `https://docs.google.com/presentation/d/${id}/export/pdf`;
    if (type === 'folder') return `https://drive.google.com/drive/folders/${id}?usp=sharing`;
    return `https://drive.google.com/uc?export=download&id=${id}`;
  },

  /* ==================== 5. Helpers ==================== */

  _pushHistory(raw, parsed) {
    const label = `${this.TYPE_LABELS[parsed.type] || parsed.type}: ${parsed.id.slice(0, 10)}…`;
    this._history = [
      { raw, type: parsed.type, id: parsed.id, label },
      ...this._history.filter(x => x.id !== parsed.id)
    ].slice(0, 5);
  },

  _getVaultGoogleLinks() {
    if (!NEXUS.RBAC || !NEXUS.RBAC.canAccessApp('vault')) return [];
    const items = Array.isArray(NEXUS.STATE.vaultItems) ? NEXUS.STATE.vaultItems : [];
    return items
      .filter(it => it && it.url && /(drive|docs)\.google\.com/i.test(it.url))
      .slice(0, 30);
  }
};
