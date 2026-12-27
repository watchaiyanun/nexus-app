/**
 * js/18_tool_batch_renamer.js
 * เครื่องมือแยก: เปลี่ยนชื่อไฟล์มาตรฐานยกชุดพร้อมแพ็ก ZIP (Batch Standard Renamer)
 * ประมวลผลผ่าน JSZip บนเบราว์เซอร์ 100% โดยไม่อัปโหลดไฟล์ออกนอกเครื่อง
 * ลงทะเบียนที่ window.NEXUS.TOOLS.batch_renamer (เรียกใช้อัตโนมัติจาก js/06_mod_tools.js)
 */
window.NEXUS = window.NEXUS || {};
window.NEXUS.TOOLS = window.NEXUS.TOOLS || {};

NEXUS.TOOLS.batch_renamer = {
  _host: null,
  _files: [],          // [{ id, file, origName, size, lastModified, customName }]
  _lastSummary: null,  // { count, totalBytes, zipName }

  _cfg: {
    mode: 'pattern',         // 'pattern' | 'replace'
    dateMode: 'today_be',    // 'today_be' | 'today_ad' | 'today_iso' | 'file_be' | 'none'
    baseTitle: 'เอกสาร',
    suffix: '',
    separator: '_',          // '_' | '-' | ' ' | ''
    includeOriginal: false,  // แนบชื่อเดิมต่อท้ายหัวข้อในโหมด pattern
    seqPosition: 'end',      // 'end' | 'start' | 'none'
    startNum: 1,
    padDigits: 2,            // 2 -> 01, 3 -> 001, 4 -> 0001
    findText: '',
    replaceText: '',
    replacePrefix: '',
    replaceSuffix: '',
    lowercaseExt: true,
    sanitizeSpaces: true,
    wrapInFolder: false,
    zipName: ''
  },

  /* ==================== 1. Render หลัก ==================== */

  render(container) {
    this._host = container || document.getElementById('toolWorkspaceHost');
    if (!this._host) return;

    if (!this._cfg.zipName) {
      this._cfg.zipName = `ชุดไฟล์_${this._formatDateStamp(new Date(), 'today_be')}.zip`;
    }

    const esc = NEXUS.UI.escapeHtml;
    const hasZip = typeof window.JSZip === 'function';
    const totalBytes = this._files.reduce((s, f) => s + (f.size || 0), 0);
    const previewRows = this._buildPreviewList();

    this._host.innerHTML = `
      ${!hasZip ? `
        <div class="card" style="margin-bottom:14px;border-left:4px solid var(--danger);background:var(--maroon-50);">
          <p class="text-sm" style="color:var(--danger);font-weight:600;margin-bottom:4px;">
            ⚠️ ยังไม่พบไลบรารี JSZip ในหน้าเว็บ
          </p>
          <p class="text-xs text-muted">
            กรุณาตรวจสอบแท็ก <code>&lt;script src="https://cdn.jsdelivr.net/npm/jszip@3.10.1/dist/jszip.min.js"&gt;&lt;/script&gt;</code> ใน <code>&lt;head&gt;</code> ของ <code>index.html</code>
          </p>
        </div>
      ` : ''}

      <!-- โซนลากวางไฟล์ -->
      <section class="card" style="margin-bottom:16px;display:flex;flex-direction:column;gap:12px;">
        <div class="section-header" style="margin-bottom:0;">
          <div class="section-title" style="font-size:1rem;">
            <i data-lucide="folder-archive"></i>
            <span>เลือกไฟล์ที่ต้องการเปลี่ยนชื่อมาตรฐานยกชุด</span>
          </div>
          <div style="display:flex;align-items:center;gap:8px;flex-wrap:wrap;">
            ${this._files.length > 0 ? `
              <span class="badge badge-navy">${this._files.length} ไฟล์ • ${esc(NEXUS.UI.formatBytes(totalBytes))}</span>
              <button type="button" id="btnBrClearAll" class="btn btn-ghost btn-sm" style="color:var(--danger);">
                <i data-lucide="trash-2"></i> ล้างไฟล์ทั้งหมด
              </button>
            ` : `
              <span class="badge badge-success">
                <i data-lucide="shield-check" style="width:13px;height:13px;"></i> ประมวลผลในเครื่อง 100%
              </span>
            `}
          </div>
        </div>

        <div class="dropzone" id="brDropzone">
          <i data-lucide="files"></i>
          <div style="font-weight:600;font-size:0.94rem;">คลิกเลือกไฟล์หลายไฟล์ หรือลากมาวางที่นี่</div>
          <div class="text-xs text-muted" style="margin-top:4px;">รองรับทุกนามสกุล (PDF, JPG, PNG, DOCX, XLSX ฯลฯ) เลือกเพิ่มหลายรอบได้</div>
          <input type="file" id="brFileInput" multiple class="hidden" />
        </div>
      </section>

      ${this._files.length === 0 ? '' : `
        <!-- แผงตั้งค่ารูปแบบชื่อไฟล์ -->
        <section class="card" style="margin-bottom:16px;display:flex;flex-direction:column;gap:14px;">
          <div style="display:flex;align-items:center;justify-content:space-between;flex-wrap:wrap;gap:10px;">
            <div class="tabs-bar" id="brModeTabs">
              <button type="button" class="tab-btn ${this._cfg.mode === 'pattern' ? 'active' : ''}" data-br-mode="pattern">
                <i data-lucide="sparkles"></i> ตั้งชื่อตามแพตเทิร์นมาตรฐาน
              </button>
              <button type="button" class="tab-btn ${this._cfg.mode === 'replace' ? 'active' : ''}" data-br-mode="replace">
                <i data-lucide="replace"></i> ค้นหาและแทนที่คำในชื่อเดิม
              </button>
            </div>

            ${this._cfg.mode === 'pattern' ? `
              <div style="display:flex;gap:6px;flex-wrap:wrap;">
                <button type="button" class="btn btn-outline btn-sm" data-br-preset="official">วันที่ พ.ศ. + เรื่อง + เลข</button>
                <button type="button" class="btn btn-outline btn-sm" data-br-preset="simple">เรื่อง + เลขลำดับ</button>
                <button type="button" class="btn btn-outline btn-sm" data-br-preset="num_orig">เลขลำดับ + ชื่อเดิม</button>
                <button type="button" class="btn btn-outline btn-sm" data-br-preset="file_date">วันแก้ไขไฟล์ + เรื่อง + เลข</button>
              </div>
            ` : ''}
          </div>

          ${this._cfg.mode === 'pattern' ? this._renderPatternControlsHtml() : this._renderReplaceControlsHtml()}

          <div style="display:flex;align-items:center;justify-content:space-between;flex-wrap:wrap;gap:10px;padding-top:10px;border-top:1px dashed var(--border-color);">
            <div style="display:flex;gap:8px;flex-wrap:wrap;">
              <label class="check-chip">
                <input type="checkbox" id="brLowercaseExt" ${this._cfg.lowercaseExt ? 'checked' : ''} />
                <span>นามสกุลไฟล์พิมพ์เล็ก (.jpg, .pdf)</span>
              </label>
              <label class="check-chip">
                <input type="checkbox" id="brSanitizeSpaces" ${this._cfg.sanitizeSpaces ? 'checked' : ''} />
                <span>แทนที่เว้นวรรคด้วย "_"</span>
              </label>
              <label class="check-chip">
                <input type="checkbox" id="brWrapFolder" ${this._cfg.wrapInFolder ? 'checked' : ''} />
                <span>จัดลงโฟลเดอร์ย่อยใน ZIP</span>
              </label>
            </div>

            <div style="display:flex;align-items:center;gap:8px;flex-wrap:wrap;">
              <label for="brZipName" class="text-xs text-muted" style="font-weight:600;">ชื่อไฟล์ ZIP:</label>
              <input
                type="text"
                id="brZipName"
                class="form-control"
                style="width:230px;"
                value="${esc(this._cfg.zipName)}"
                placeholder="ชุดไฟล์_25691227.zip"
              />
            </div>
          </div>
        </section>

        <!-- ตารางพรีวิวเทียบชื่อเดิม -> ชื่อใหม่ -->
        <section class="card" style="display:flex;flex-direction:column;gap:12px;">
          <div style="display:flex;align-items:center;justify-content:space-between;flex-wrap:wrap;gap:10px;">
            <div class="section-title" style="font-size:1rem;">
              <i data-lucide="list-checks"></i>
              <span>ตัวอย่างชื่อไฟล์ใหม่ (แก้ชื่อรายไฟล์ในช่องด้านขวาได้โดยตรง)</span>
            </div>

            <div style="display:flex;align-items:center;gap:6px;flex-wrap:wrap;">
              <select id="brSortSelect" class="form-control" style="width:auto;min-width:170px;min-height:34px;font-size:0.82rem;padding:4px 8px;">
                <option value="">↕ เรียงลำดับไฟล์...</option>
                <option value="name_asc">ชื่อเดิม (ก-ฮ / A-Z)</option>
                <option value="name_desc">ชื่อเดิม (ฮ-ก / Z-A)</option>
                <option value="date_asc">เวลาแก้ไขไฟล์ (เก่า → ใหม่)</option>
                <option value="date_desc">เวลาแก้ไขไฟล์ (ใหม่ → เก่า)</option>
                <option value="size_desc">ขนาดไฟล์ (ใหญ่ → เล็ก)</option>
              </select>
              <button type="button" id="btnBrResetCustom" class="btn btn-outline btn-sm" title="ล้างชื่อที่พิมพ์แก้เองรายไฟล์">
                รีเซ็ตชื่อแก้เอง
              </button>
              <button type="button" id="btnBrCopyList" class="btn btn-outline btn-sm" title="คัดลอกรายชื่อไฟล์ใหม่ทั้งหมด">
                <i data-lucide="copy"></i> คัดลอกรายชื่อ
              </button>
            </div>
          </div>

          <div id="brPreviewTableWrap">
            ${this._renderPreviewTableHtml(previewRows)}
          </div>

          ${this._lastSummary ? `
            <div style="padding:10px 12px;border-radius:var(--radius-sm);background:var(--success-bg);border:1px solid var(--success);color:var(--success);font-size:0.82rem;">
              ✅ แพ็กและดาวน์โหลด <strong>${esc(this._lastSummary.zipName)}</strong> แล้ว (${this._lastSummary.count} ไฟล์ • รวม ${esc(NEXUS.UI.formatBytes(this._lastSummary.totalBytes))})
            </div>
          ` : ''}

          <div style="display:flex;align-items:center;justify-content:space-between;flex-wrap:wrap;gap:10px;padding-top:10px;border-top:1px solid var(--border-color);">
            <span class="text-xs text-muted">
              ระบบล้างอักขระต้องห้าม (<code>/ \ : * ? " &lt; &gt; |</code>) และกันชื่อไฟล์ซ้ำให้อัตโนมัติ
            </span>
            <button type="button" id="btnBrBuildZip" class="btn btn-primary" ${!hasZip ? 'disabled' : ''}>
              <i data-lucide="download"></i> เปลี่ยนชื่อและดาวน์โหลด ZIP (${this._files.length} ไฟล์)
            </button>
          </div>
        </section>
      `}
    `;

    this._bindEvents();
    if (window.lucide) window.lucide.createIcons({ nodes: [this._host] });
  },

  _renderPatternControlsHtml() {
    const esc = NEXUS.UI.escapeHtml;
    const c = this._cfg;
    return `
      <div class="form-row">
        <div class="form-group">
          <label for="brDateMode">รหัสวันที่นำหน้า</label>
          <select id="brDateMode">
            <option value="today_be"${c.dateMode === 'today_be' ? ' selected' : ''}>วันนี้ พ.ศ. (${this._formatDateStamp(new Date(), 'today_be')})</option>
            <option value="today_ad"${c.dateMode === 'today_ad' ? ' selected' : ''}>วันนี้ ค.ศ. (${this._formatDateStamp(new Date(), 'today_ad')})</option>
            <option value="today_iso"${c.dateMode === 'today_iso' ? ' selected' : ''}>วันนี้ YYYY-MM-DD (${this._formatDateStamp(new Date(), 'today_iso')})</option>
            <option value="file_be"${c.dateMode === 'file_be' ? ' selected' : ''}>ดึงวันแก้ไขของแต่ละไฟล์ (พ.ศ.)</option>
            <option value="none"${c.dateMode === 'none' ? ' selected' : ''}>ไม่ใส่วันที่</option>
          </select>
        </div>

        <div class="form-group">
          <label for="brBaseTitle">ชื่อเรื่อง / หัวข้อหลัก (เว้นว่างได้)</label>
          <input type="text" id="brBaseTitle" value="${esc(c.baseTitle)}" placeholder="เช่น ประชุมคณะทำงาน หรือ ภาพกิจกรรม" />
        </div>

        <div class="form-group">
          <label for="brSuffix">คำต่อท้าย (เว้นว่างได้)</label>
          <input type="text" id="brSuffix" value="${esc(c.suffix)}" placeholder="เช่น ฉบับจริง หรือ สยศ" />
        </div>
      </div>

      <div class="form-row" style="align-items:end;">
        <div class="form-group">
          <label for="brSeqPosition">ตำแหน่งเลขลำดับ</label>
          <select id="brSeqPosition">
            <option value="end"${c.seqPosition === 'end' ? ' selected' : ''}>ต่อท้ายชื่อ (..._01)</option>
            <option value="start"${c.seqPosition === 'start' ? ' selected' : ''}>นำหน้าชื่อ (01_...)</option>
            <option value="none"${c.seqPosition === 'none' ? ' selected' : ''}>ไม่ใส่เลขลำดับ</option>
          </select>
        </div>

        <div class="form-group">
          <label for="brStartNum">เลขเริ่มต้น</label>
          <input type="number" id="brStartNum" min="0" value="${c.startNum}" />
        </div>

        <div class="form-group">
          <label for="brPadDigits">จำนวนหลักตัวเลข</label>
          <select id="brPadDigits">
            <option value="1"${c.padDigits === 1 ? ' selected' : ''}>1 หลัก (1, 2, 3)</option>
            <option value="2"${c.padDigits === 2 ? ' selected' : ''}>2 หลัก (01, 02, 03)</option>
            <option value="3"${c.padDigits === 3 ? ' selected' : ''}>3 หลัก (001, 002, 003)</option>
            <option value="4"${c.padDigits === 4 ? ' selected' : ''}>4 หลัก (0001, 0002)</option>
          </select>
        </div>

        <div class="form-group">
          <label for="brSeparator">ตัวคั่นระหว่างส่วน</label>
          <select id="brSeparator">
            <option value="_"${c.separator === '_' ? ' selected' : ''}>ขีดล่าง ( _ )</option>
            <option value="-"${c.separator === '-' ? ' selected' : ''}>ขีดกลาง ( - )</option>
            <option value=" "${c.separator === ' ' ? ' selected' : ''}>เว้นวรรค</option>
            <option value=""${c.separator === '' ? ' selected' : ''}>ติดกัน (ไม่มีตัวคั่น)</option>
          </select>
        </div>
      </div>

      <div>
        <label class="check-chip">
          <input type="checkbox" id="brIncludeOrig" ${c.includeOriginal ? 'checked' : ''} />
          <span>คงชื่อไฟล์เดิมไว้ในรูปแบบใหม่ด้วย (เช่น 25691227_เรื่อง_ชื่อเดิม_01.pdf)</span>
        </label>
      </div>
    `;
  },

  _renderReplaceControlsHtml() {
    const esc = NEXUS.UI.escapeHtml;
    const c = this._cfg;
    return `
      <div class="form-row">
        <div class="form-group">
          <label for="brFindText">คำที่ต้องการค้นหาในชื่อไฟล์เดิม (เช่น LINE_ALBUM_ หรือ Scan)</label>
          <input type="text" id="brFindText" value="${esc(c.findText)}" placeholder="พิมพ์คำที่ต้องการเปลี่ยนหรือลบทิ้ง" />
        </div>

        <div class="form-group">
          <label for="brReplaceText">แทนที่ด้วย (เว้นว่าง = ลบคำนั้นออก)</label>
          <input type="text" id="brReplaceText" value="${esc(c.replaceText)}" placeholder="เว้นว่างเพื่อลบ หรือพิมพ์คำใหม่" />
        </div>
      </div>

      <div class="form-row">
        <div class="form-group">
          <label for="brReplacePrefix">เติมคำนำหน้าเพิ่ม (เว้นว่างได้)</label>
          <input type="text" id="brReplacePrefix" value="${esc(c.replacePrefix)}" placeholder="เช่น 25691227_" />
        </div>

        <div class="form-group">
          <label for="brReplaceSuffix">เติมคำต่อท้ายก่อนนามสกุล (เว้นว่างได้)</label>
          <input type="text" id="brReplaceSuffix" value="${esc(c.replaceSuffix)}" placeholder="เช่น _แก้ไขแล้ว" />
        </div>
      </div>
    `;
  },

  _renderPreviewTableHtml(rows) {
    const esc = NEXUS.UI.escapeHtml;
    return `
      <div class="table-wrap" style="max-height:420px;overflow-y:auto;">
        <table class="data-table">
          <thead>
            <tr>
              <th style="width:46px;">#</th>
              <th>ชื่อไฟล์เดิม</th>
              <th>ชื่อไฟล์ใหม่ที่จะได้</th>
              <th style="text-align:right;width:140px;">จัดการ</th>
            </tr>
          </thead>
          <tbody>
            ${rows.map((r, idx) => `
              <tr>
                <td><span class="badge badge-navy">${idx + 1}</span></td>
                <td>
                  <div style="font-weight:500;font-size:0.86rem;word-break:break-all;">${esc(r.origName)}</div>
                  <div class="text-xs text-muted">${esc(NEXUS.UI.formatBytes(r.size))}</div>
                </td>
                <td>
                  <div style="display:flex;align-items:center;gap:6px;">
                    <input
                      type="text"
                      class="form-control"
                      data-br-custom="${esc(r.id)}"
                      value="${esc(r.finalName)}"
                      style="font-size:0.84rem;min-height:34px;padding:4px 8px;font-family:monospace;${r.isCustom ? 'border-color:var(--gold-500);background:var(--gold-50);' : ''}"
                    />
                    ${r.deduped ? `<span class="badge badge-warning" title="เติมเลขกันชื่อซ้ำอัตโนมัติ">กันซ้ำ</span>` : ''}
                  </div>
                </td>
                <td style="text-align:right;white-space:nowrap;">
                  <div style="display:inline-flex;gap:3px;">
                    <button type="button" class="btn-icon-sm" data-br-dl-one="${idx}" title="ดาวน์โหลดเฉพาะไฟล์นี้ด้วยชื่อใหม่">
                      <i data-lucide="download"></i>
                    </button>
                    <button type="button" class="btn-icon-sm" data-br-up="${idx}" ${idx === 0 ? 'disabled' : ''} title="เลื่อนขึ้น">
                      <i data-lucide="chevron-up"></i>
                    </button>
                    <button type="button" class="btn-icon-sm" data-br-down="${idx}" ${idx === rows.length - 1 ? 'disabled' : ''} title="เลื่อนลง">
                      <i data-lucide="chevron-down"></i>
                    </button>
                    <button type="button" class="btn-icon-sm" data-br-del="${idx}" title="เอาไฟล์นี้ออก" style="color:var(--danger);">
                      <i data-lucide="x"></i>
                    </button>
                  </div>
                </td>
              </tr>
            `).join('')}
          </tbody>
        </table>
      </div>
    `;
  },

  /* ==================== 2. Event Binding ==================== */

  _bindEvents() {
    const root = this._host;
    if (!root) return;

    const dz = root.querySelector('#brDropzone');
    const inp = root.querySelector('#brFileInput');
    if (dz && inp) {
      dz.addEventListener('click', () => inp.click());
      inp.addEventListener('change', (e) => {
        if (e.target.files && e.target.files.length > 0) this._addFiles(e.target.files);
        inp.value = '';
      });
      dz.addEventListener('dragover', (e) => {
        e.preventDefault();
        dz.classList.add('dragover');
      });
      dz.addEventListener('dragleave', () => dz.classList.remove('dragover'));
      dz.addEventListener('drop', (e) => {
        e.preventDefault();
        dz.classList.remove('dragover');
        if (e.dataTransfer.files && e.dataTransfer.files.length > 0) this._addFiles(e.dataTransfer.files);
      });
    }

    const btnClearAll = root.querySelector('#btnBrClearAll');
    if (btnClearAll) {
      btnClearAll.addEventListener('click', () => {
        this._files = [];
        this._lastSummary = null;
        this.render(this._host);
      });
    }

    if (this._files.length === 0) return;

    // สลับโหมด Pattern / Find & Replace
    root.querySelectorAll('#brModeTabs [data-br-mode]').forEach(btn => {
      btn.addEventListener('click', () => {
        const nextMode = btn.getAttribute('data-br-mode') || 'pattern';
        if (nextMode !== this._cfg.mode) {
          this._cfg.mode = nextMode;
          this.render(this._host);
        }
      });
    });

    // สูตรลัดแพตเทิร์น
    root.querySelectorAll('[data-br-preset]').forEach(btn => {
      btn.addEventListener('click', () => {
        const key = btn.getAttribute('data-br-preset');
        if (key === 'official') {
          Object.assign(this._cfg, { dateMode: 'today_be', includeOriginal: false, seqPosition: 'end', separator: '_', padDigits: 2 });
        } else if (key === 'simple') {
          Object.assign(this._cfg, { dateMode: 'none', includeOriginal: false, seqPosition: 'end', separator: '_', padDigits: 2 });
        } else if (key === 'num_orig') {
          Object.assign(this._cfg, { dateMode: 'none', baseTitle: '', suffix: '', includeOriginal: true, seqPosition: 'start', separator: '_', padDigits: 2 });
        } else if (key === 'file_date') {
          Object.assign(this._cfg, { dateMode: 'file_be', includeOriginal: false, seqPosition: 'end', separator: '_', padDigits: 2 });
        }
        this.render(this._host);
      });
    });

    // ผูกช่องตั้งค่าต่างๆ ให้อัปเดตเฉพาะตารางพรีวิวโดยไม่ทำให้เคอร์เซอร์หลุด
    const bindInput = (id, key, parser = null) => {
      const el = root.querySelector('#' + id);
      if (!el) return;
      const ev = (el.tagName === 'SELECT' || el.type === 'checkbox') ? 'change' : 'input';
      el.addEventListener(ev, () => {
        let val = el.type === 'checkbox' ? el.checked : el.value;
        if (parser) val = parser(val);
        this._cfg[key] = val;
        this._refreshPreviewTableOnly();
      });
    };

    bindInput('brDateMode', 'dateMode');
    bindInput('brBaseTitle', 'baseTitle');
    bindInput('brSuffix', 'suffix');
    bindInput('brSeqPosition', 'seqPosition');
    bindInput('brStartNum', 'startNum', v => Math.max(0, parseInt(v, 10) || 0));
    bindInput('brPadDigits', 'padDigits', v => Math.max(1, parseInt(v, 10) || 2));
    bindInput('brSeparator', 'separator');
    bindInput('brIncludeOrig', 'includeOriginal');

    bindInput('brFindText', 'findText');
    bindInput('brReplaceText', 'replaceText');
    bindInput('brReplacePrefix', 'replacePrefix');
    bindInput('brReplaceSuffix', 'replaceSuffix');

    bindInput('brLowercaseExt', 'lowercaseExt');
    bindInput('brSanitizeSpaces', 'sanitizeSpaces');
    bindInput('brWrapFolder', 'wrapInFolder');

    const zipNameEl = root.querySelector('#brZipName');
    if (zipNameEl) {
      zipNameEl.addEventListener('input', () => {
        this._cfg.zipName = zipNameEl.value;
      });
    }

    // ตัวเรียงลำดับไฟล์
    const sortSel = root.querySelector('#brSortSelect');
    if (sortSel) {
      sortSel.addEventListener('change', () => {
        const v = sortSel.value;
        if (!v) return;
        if (v === 'name_asc') this._files.sort((a, b) => a.origName.localeCompare(b.origName, 'th', { numeric: true }));
        else if (v === 'name_desc') this._files.sort((a, b) => b.origName.localeCompare(a.origName, 'th', { numeric: true }));
        else if (v === 'date_asc') this._files.sort((a, b) => a.lastModified - b.lastModified);
        else if (v === 'date_desc') this._files.sort((a, b) => b.lastModified - a.lastModified);
        else if (v === 'size_desc') this._files.sort((a, b) => b.size - a.size);
        sortSel.value = '';
        this._refreshPreviewTableOnly();
        NEXUS.UI.toast('จัดเรียงลำดับไฟล์เรียบร้อย', 'info');
      });
    }

    const btnResetCustom = root.querySelector('#btnBrResetCustom');
    if (btnResetCustom) {
      btnResetCustom.addEventListener('click', () => {
        this._files.forEach(f => { f.customName = ''; });
        this._refreshPreviewTableOnly();
        NEXUS.UI.toast('คืนค่าชื่อไฟล์ทั้งหมดตามสูตรตั้งต้นแล้ว', 'info');
      });
    }

    const btnCopyList = root.querySelector('#btnBrCopyList');
    if (btnCopyList) {
      btnCopyList.addEventListener('click', () => {
        const rows = this._buildPreviewList();
        const text = rows.map((r, i) => `${i + 1}. ${r.finalName}`).join('\n');
        NEXUS.UI.copyText(text, `คัดลอกรายชื่อไฟล์ใหม่ทั้งหมด (${rows.length} รายการ) แล้ว`);
      });
    }

    const btnBuildZip = root.querySelector('#btnBrBuildZip');
    if (btnBuildZip) {
      btnBuildZip.addEventListener('click', () => this._buildAndDownloadZip());
    }

    this._bindTableRowEvents(root);
  },

  _refreshPreviewTableOnly() {
    const wrap = document.getElementById('brPreviewTableWrap');
    if (!wrap) return;
    const rows = this._buildPreviewList();
    wrap.innerHTML = this._renderPreviewTableHtml(rows);
    this._bindTableRowEvents(wrap);
    if (window.lucide) window.lucide.createIcons({ nodes: [wrap] });
  },

  _bindTableRowEvents(scope) {
    scope.querySelectorAll('[data-br-custom]').forEach(inp => {
      inp.addEventListener('change', () => {
        const id = inp.getAttribute('data-br-custom');
        const target = this._files.find(f => f.id === id);
        if (!target) return;
        target.customName = this._sanitizeFilename(inp.value.trim(), false);
        this._refreshPreviewTableOnly();
      });
    });

    scope.querySelectorAll('[data-br-dl-one]').forEach(btn => {
      btn.addEventListener('click', () => {
        const idx = Number(btn.getAttribute('data-br-dl-one'));
        const rows = this._buildPreviewList();
        const row = rows[idx];
        const fileObj = this._files[idx];
        if (!row || !fileObj) return;
        this._triggerDownload(fileObj.file, row.finalName);
        NEXUS.UI.toast(`ดาวน์โหลด ${row.finalName} แล้ว`, 'success');
      });
    });

    scope.querySelectorAll('[data-br-up]').forEach(btn => {
      btn.addEventListener('click', () => {
        const i = Number(btn.getAttribute('data-br-up'));
        if (i > 0) {
          [this._files[i - 1], this._files[i]] = [this._files[i], this._files[i - 1]];
          this._refreshPreviewTableOnly();
        }
      });
    });

    scope.querySelectorAll('[data-br-down]').forEach(btn => {
      btn.addEventListener('click', () => {
        const i = Number(btn.getAttribute('data-br-down'));
        if (i < this._files.length - 1) {
          [this._files[i], this._files[i + 1]] = [this._files[i + 1], this._files[i]];
          this._refreshPreviewTableOnly();
        }
      });
    });

    scope.querySelectorAll('[data-br-del]').forEach(btn => {
      btn.addEventListener('click', () => {
        const i = Number(btn.getAttribute('data-br-del'));
        this._files.splice(i, 1);
        this._lastSummary = null;
        this.render(this._host);
      });
    });
  },

  /* ==================== 3. จัดการไฟล์และการสร้างชื่อใหม่ ==================== */

  _addFiles(fileList) {
    const incoming = Array.from(fileList || []);
    if (incoming.length === 0) return;

    incoming.forEach(file => {
      this._files.push({
        id: 'br_' + Date.now() + '_' + Math.random().toString(36).slice(2, 7),
        file,
        origName: file.name,
        size: file.size || 0,
        lastModified: file.lastModified || Date.now(),
        customName: ''
      });
    });

    this._lastSummary = null;
    NEXUS.UI.toast(`เพิ่มไฟล์เข้าคิวแล้ว ${incoming.length} ไฟล์`, 'success');
    this.render(this._host);
  },

  _buildPreviewList() {
    const usedLower = new Set();
    const c = this._cfg;

    return this._files.map((item, idx) => {
      const { stem, ext } = this._splitNameExt(item.origName);
      const finalExt = c.lowercaseExt ? ext.toLowerCase() : ext;
      let candidate = '';
      let isCustom = false;

      if (item.customName) {
        candidate = item.customName;
        isCustom = true;
      } else if (c.mode === 'replace') {
        let nextStem = stem;
        if (c.findText) {
          nextStem = nextStem.split(c.findText).join(c.replaceText || '');
        }
        nextStem = `${c.replacePrefix || ''}${nextStem}${c.replaceSuffix || ''}`;
        nextStem = this._sanitizeFilename(nextStem, c.sanitizeSpaces) || `file_${idx + 1}`;
        candidate = nextStem + finalExt;
      } else {
        const parts = [];
        const seqNum = String((Number(c.startNum) || 0) + idx).padStart(Number(c.padDigits) || 2, '0');
        const sep = c.separator == null ? '_' : c.separator;

        if (c.seqPosition === 'start') parts.push(seqNum);

        if (c.dateMode !== 'none') {
          const refDate = c.dateMode === 'file_be' ? new Date(item.lastModified) : new Date();
          const dateStr = this._formatDateStamp(refDate, c.dateMode);
          if (dateStr) parts.push(dateStr);
        }

        const baseClean = String(c.baseTitle || '').trim();
        if (baseClean) parts.push(baseClean);

        if (c.includeOriginal && stem) parts.push(stem);

        const suffixClean = String(c.suffix || '').trim();
        if (suffixClean) parts.push(suffixClean);

        if (c.seqPosition === 'end') parts.push(seqNum);

        const joined = this._sanitizeFilename(parts.filter(Boolean).join(sep), c.sanitizeSpaces) || `file_${seqNum}`;
        candidate = joined + finalExt;
      }

      // ป้องกันชื่อซ้ำกันภายใน ZIP
      let finalName = candidate;
      let deduped = false;
      if (usedLower.has(finalName.toLowerCase())) {
        deduped = true;
        const split = this._splitNameExt(candidate);
        let n = 2;
        while (usedLower.has(`${split.stem}_${n}${split.ext}`.toLowerCase())) {
          n++;
        }
        finalName = `${split.stem}_${n}${split.ext}`;
      }
      usedLower.add(finalName.toLowerCase());

      return {
        id: item.id,
        origName: item.origName,
        size: item.size,
        finalName,
        isCustom,
        deduped
      };
    });
  },

  /* ==================== 4. แพ็กและดาวน์โหลด ZIP ==================== */

  async _buildAndDownloadZip() {
    if (typeof window.JSZip !== 'function') {
      return NEXUS.UI.toast('ไม่พบไลบรารี JSZip กรุณาตรวจสอบแท็กใน index.html', 'error');
    }
    if (this._files.length === 0) return;

    const rows = this._buildPreviewList();
    const rawZip = String(this._cfg.zipName || '').trim() || `ชุดไฟล์_${this._formatDateStamp(new Date(), 'today_be')}.zip`;
    const zipFilename = /\.zip$/i.test(rawZip) ? rawZip : rawZip + '.zip';
    const folderName = this._sanitizeFilename(zipFilename.replace(/\.zip$/i, ''), true) || 'files';

    const zip = new window.JSZip();
    const targetFolder = this._cfg.wrapInFolder ? zip.folder(folderName) : zip;
    let totalBytes = 0;

    try {
      NEXUS.UI.showLoading(`กำลังเตรียมไฟล์ทั้ง ${this._files.length} รายการ...`);

      for (let i = 0; i < this._files.length; i++) {
        const item = this._files[i];
        const row = rows[i];
        totalBytes += item.size || 0;
        const buf = await item.file.arrayBuffer();
        targetFolder.file(row.finalName, buf);
      }

      NEXUS.UI.showLoading('กำลังบีบอัดเป็นไฟล์ ZIP...');
      const blob = await zip.generateAsync({
        type: 'blob',
        compression: 'DEFLATE',
        compressionOptions: { level: 6 }
      });

      this._triggerDownload(blob, zipFilename);

      this._lastSummary = {
        count: this._files.length,
        totalBytes,
        zipName: zipFilename
      };

      this.render(this._host);
      NEXUS.UI.toast(`ดาวน์โหลด ${zipFilename} (${this._files.length} ไฟล์) เรียบร้อยแล้ว`, 'success');
    } catch (err) {
      NEXUS.UI.toast('สร้างไฟล์ ZIP ไม่สำเร็จ: ' + (err.message || err), 'error');
    } finally {
      NEXUS.UI.hideLoading();
    }
  },

  /* ==================== 5. Helpers ==================== */

  _splitNameExt(filename) {
    const str = String(filename || '');
    const dot = str.lastIndexOf('.');
    if (dot <= 0) return { stem: str, ext: '' };
    return {
      stem: str.slice(0, dot),
      ext: str.slice(dot)
    };
  },

  _sanitizeFilename(str, replaceSpaces) {
    let s = String(str || '')
      .replace(/[\\/:*?"<>|]/g, '')
      .replace(/\s+/g, ' ')
      .trim();
    if (replaceSpaces) {
      s = s.replace(/ /g, '_').replace(/_{2,}/g, '_');
    }
    return s.replace(/^[._-]+|[._-]+$/g, '');
  },

  _formatDateStamp(d, mode) {
    const yAD = d.getFullYear();
    const yBE = yAD + 543;
    const m = String(d.getMonth() + 1).padStart(2, '0');
    const day = String(d.getDate()).padStart(2, '0');

    if (mode === 'today_ad') return `${yAD}${m}${day}`;
    if (mode === 'today_iso') return `${yAD}-${m}-${day}`;
    return `${yBE}${m}${day}`; // today_be | file_be
  },

  _triggerDownload(blobOrFile, filename) {
    const url = URL.createObjectURL(blobOrFile);
    const a = document.createElement('a');
    a.href = url;
    a.download = filename;
    a.click();
    setTimeout(() => URL.revokeObjectURL(url), 5000);
  }
};
