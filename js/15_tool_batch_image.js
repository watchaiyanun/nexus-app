/**
 * js/15_tool_batch_image.js
 * เครื่องมือแยก: ย่อขนาดรูปภาพเป็นชุด + ประทับวันที่/สถานที่ + แพ็กดาวน์โหลด ZIP (Batch Image Resizer & Stamp)
 * ประมวลผลผ่าน HTML5 Canvas + JSZip บนเบราว์เซอร์ 100% โดยไม่อัปโหลดภาพออกนอกเครื่อง
 * ลงทะเบียนที่ window.NEXUS.TOOLS.batch_image (เรียกใช้อัตโนมัติจาก js/06_mod_tools.js)
 */
window.NEXUS = window.NEXUS || {};
window.NEXUS.TOOLS = window.NEXUS.TOOLS || {};

NEXUS.TOOLS.batch_image = {
  _host: null,
  _items: [],            // [{ id, file, name, size, lastModified, width, height, thumbUrl }]
  _selectedId: '',
  _previewTimer: null,
  _lastPreviewDataUrl: '',
  _lastBatchSummary: null, // { count, origBytes, newBytes, zipName }

  // ค่าตั้งต้นการย่อรูปและประทับตรา
  _cfg: {
    maxDim: 1600,          // 0 = คงขนาดเดิม
    format: 'image/jpeg',  // 'image/jpeg' | 'image/webp' | 'image/png'
    quality: 85,           // 40 - 100
    stampEnabled: true,
    dateSource: 'custom',  // 'custom' | 'file_date' | 'file_datetime' | 'none'
    dateText: '',
    locationText: '',
    position: 'bottom-right', // 'bottom-right' | 'bottom-left' | 'top-right' | 'top-left' | 'bottom-bar'
    textColor: '#ffffff',  // '#ffffff' | '#fde047'
    bgBox: true,
    fontSizeScale: 'md',   // 'sm' | 'md' | 'lg'
    thaiDigits: false,
    renameMode: 'original', // 'original' | 'sequence'
    renamePrefix: '',
    zipName: ''
  },

  /* ==================== 1. Render หลัก ==================== */

  render(container) {
    this._host = container || document.getElementById('toolWorkspaceHost');
    if (!this._host) return;

    if (!this._cfg.dateText) {
      this._cfg.dateText = this._formatDateTH(new Date(), false, false);
    }
    if (!this._cfg.zipName) {
      this._cfg.zipName = `ย่อรูป_${this._makeDateStamp()}.zip`;
    }
    if (this._items.length > 0 && !this._items.some(x => x.id === this._selectedId)) {
      this._selectedId = this._items[0].id;
    }

    const esc = NEXUS.UI.escapeHtml;
    const hasZip = typeof window.JSZip === 'function';
    const totalOrigBytes = this._items.reduce((s, x) => s + (x.size || 0), 0);

    this._host.innerHTML = `
      ${!hasZip ? `
        <div class="card" style="margin-bottom:14px;border-left:4px solid var(--warning);background:var(--gold-50);">
          <p class="text-sm" style="color:var(--gold-600);font-weight:600;margin-bottom:4px;">
            ⚠️ ยังไม่พบไลบรารี JSZip (ยังดาวน์โหลดแยกทีละรูปได้ แต่จะยังแพ็ก ZIP ไม่ได้)
          </p>
          <p class="text-xs text-muted">
            กรุณาตรวจสอบว่าเพิ่ม <code>&lt;script src="https://cdn.jsdelivr.net/npm/jszip@3.10.1/dist/jszip.min.js"&gt;&lt;/script&gt;</code> ใน <code>&lt;head&gt;</code> ของ <code>index.html</code> แล้ว
          </p>
        </div>
      ` : ''}

      <!-- แถบเลือกไฟล์รูปภาพ -->
      <section class="card" style="margin-bottom:16px;display:flex;flex-direction:column;gap:12px;">
        <div class="section-header" style="margin-bottom:0;">
          <div class="section-title" style="font-size:1rem;">
            <i data-lucide="images"></i>
            <span>เลือกรูปภาพที่ต้องการย่อขนาดและประทับตรา</span>
          </div>
          <div style="display:flex;align-items:center;gap:8px;flex-wrap:wrap;">
            ${this._items.length > 0 ? `
              <span class="badge badge-navy">${this._items.length} รูป • ต้นฉบับ ${esc(NEXUS.UI.formatBytes(totalOrigBytes))}</span>
              <button type="button" id="btnBiClearAll" class="btn btn-ghost btn-sm" style="color:var(--danger);">
                <i data-lucide="trash-2"></i> ล้างรูปทั้งหมด
              </button>
            ` : `
              <span class="badge badge-success">
                <i data-lucide="shield-check" style="width:13px;height:13px;"></i> ประมวลผลในเครื่อง 100%
              </span>
            `}
          </div>
        </div>

        <div class="dropzone" id="biDropzone">
          <i data-lucide="image-plus"></i>
          <div style="font-weight:600;font-size:0.94rem;">คลิกเลือกรูปภาพ หรือลากหลายรูปมาวางที่นี่</div>
          <div class="text-xs text-muted" style="margin-top:4px;">รองรับ JPG, PNG, WebP (เลือกเพิ่มหลายรอบได้ เหมาะกับรูปลงพื้นที่และรูปกิจกรรม 10–50 รูป)</div>
          <input type="file" id="biFileInput" accept="image/*" multiple class="hidden" />
        </div>

        ${this._items.length > 0 ? this._renderThumbStripHtml() : ''}
      </section>

      ${this._items.length === 0 ? '' : `
        <div class="tools-grid" style="align-items:start;">
          <!-- ฝั่งซ้าย: แผงตั้งค่าย่อรูปและตราประทับ -->
          <section class="card" style="display:flex;flex-direction:column;gap:14px;">
            <div class="section-title" style="font-size:1rem;">
              <i data-lucide="sliders-horizontal"></i>
              <span>ตั้งค่าขนาดไฟล์และตราประทับ</span>
            </div>

            <!-- กลุ่มที่ 1: ขนาดและคุณภาพ -->
            <div class="form-row">
              <div class="form-group">
                <label for="biMaxDim">ขนาดด้านยาวสุด (พิกเซล)</label>
                <select id="biMaxDim">
                  <option value="1920"${this._cfg.maxDim === 1920 ? ' selected' : ''}>1920 px (Full HD — คมชัดมาก)</option>
                  <option value="1600"${this._cfg.maxDim === 1600 ? ' selected' : ''}>1600 px (แนะนำ — เหมาะกับรายงาน/LINE)</option>
                  <option value="1280"${this._cfg.maxDim === 1280 ? ' selected' : ''}>1280 px (HD — ไฟล์เบา ส่งไว)</option>
                  <option value="1024"${this._cfg.maxDim === 1024 ? ' selected' : ''}>1024 px (ขนาดกะทัดรัด)</option>
                  <option value="800"${this._cfg.maxDim === 800 ? ' selected' : ''}>800 px (ขนาดเล็กมาก)</option>
                  <option value="0"${this._cfg.maxDim === 0 ? ' selected' : ''}>คงขนาดพิกเซลเดิม (ไม่ย่อ)</option>
                </select>
              </div>

              <div class="form-group">
                <label for="biFormat">นามสกุลไฟล์ผลลัพธ์</label>
                <select id="biFormat">
                  <option value="image/jpeg"${this._cfg.format === 'image/jpeg' ? ' selected' : ''}>JPG (ไฟล์เล็ก เปิดได้ทุกอุปกรณ์)</option>
                  <option value="image/webp"${this._cfg.format === 'image/webp' ? ' selected' : ''}>WebP (ไฟล์เล็กที่สุด เหมาะกับเว็บ)</option>
                  <option value="image/png"${this._cfg.format === 'image/png' ? ' selected' : ''}>PNG (ไม่เสียรายละเอียด)</option>
                </select>
              </div>
            </div>

            <div class="form-group" id="biQualityWrap" style="${this._cfg.format === 'image/png' ? 'opacity:0.5;pointer-events:none;' : ''}">
              <div style="display:flex;justify-content:space-between;align-items:center;">
                <label for="biQuality">ระดับคุณภาพการบีบอัด</label>
                <span class="badge badge-navy" id="biQualityLabel">${this._cfg.quality}%</span>
              </div>
              <input type="range" id="biQuality" min="40" max="100" step="5" value="${this._cfg.quality}" />
            </div>

            <hr style="border:none;border-top:1px dashed var(--border-color);margin:2px 0;" />

            <!-- กลุ่มที่ 2: ประทับวันที่ / สถานที่ -->
            <div style="display:flex;align-items:center;justify-content:space-between;gap:10px;">
              <div>
                <div style="font-weight:600;font-size:0.94rem;">ประทับวันที่ / สถานที่บนรูปภาพ</div>
                <div class="text-xs text-muted">ใส่ข้อความกำกับมุมภาพหรือแถบด้านล่างอัตโนมัติ</div>
              </div>
              <label class="switch">
                <input type="checkbox" id="biStampEnabled" ${this._cfg.stampEnabled ? 'checked' : ''} />
                <span class="switch-slider"></span>
              </label>
            </div>

            <div id="biStampOptions" class="${this._cfg.stampEnabled ? '' : 'hidden'}" style="display:flex;flex-direction:column;gap:12px;">
              <div class="form-group">
                <label for="biDateSource">แหล่งที่มาของวันที่</label>
                <select id="biDateSource">
                  <option value="custom"${this._cfg.dateSource === 'custom' ? ' selected' : ''}>กำหนดข้อความวันที่เอง (เหมือนกันทุกรูป)</option>
                  <option value="file_date"${this._cfg.dateSource === 'file_date' ? ' selected' : ''}>ดึงวันที่อัตโนมัติจากแต่ละไฟล์รูป (พ.ศ.)</option>
                  <option value="file_datetime"${this._cfg.dateSource === 'file_datetime' ? ' selected' : ''}>ดึงวันที่ + เวลาอัตโนมัติจากแต่ละไฟล์รูป</option>
                  <option value="none"${this._cfg.dateSource === 'none' ? ' selected' : ''}>ไม่แสดงวันที่ (แสดงเฉพาะสถานที่/ข้อความ)</option>
                </select>
              </div>

              <div class="form-group ${this._cfg.dateSource === 'custom' ? '' : 'hidden'}" id="biCustomDateWrap">
                <div style="display:flex;align-items:center;justify-content:space-between;gap:6px;flex-wrap:wrap;">
                  <label for="biDateText">ข้อความวันที่</label>
                  <div style="display:flex;gap:4px;">
                    <button type="button" id="btnBiTodayDate" class="btn btn-ghost btn-sm" style="padding:2px 8px;font-size:0.74rem;">วันนี้</button>
                    <button type="button" id="btnBiTodayDateTime" class="btn btn-ghost btn-sm" style="padding:2px 8px;font-size:0.74rem;">วันนี้+เวลา</button>
                  </div>
                </div>
                <input type="text" id="biDateText" value="${esc(this._cfg.dateText)}" placeholder="เช่น 27 ธ.ค. 2569 14:30 น." />
              </div>

              <div class="form-group">
                <label for="biLocationText">สถานที่ / ชื่อกิจกรรม (บรรทัดที่ 2 — เว้นว่างได้)</label>
                <input type="text" id="biLocationText" value="${esc(this._cfg.locationText)}" placeholder="เช่น สำนักงานตำรวจแห่งชาติ เขตปทุมวัน กทม." />
              </div>

              <div class="form-row">
                <div class="form-group">
                  <label for="biPosition">ตำแหน่งวางตราประทับ</label>
                  <select id="biPosition">
                    <option value="bottom-right"${this._cfg.position === 'bottom-right' ? ' selected' : ''}>มุมขวาล่าง</option>
                    <option value="bottom-left"${this._cfg.position === 'bottom-left' ? ' selected' : ''}>มุมซ้ายล่าง</option>
                    <option value="bottom-bar"${this._cfg.position === 'bottom-bar' ? ' selected' : ''}>แถบคาดเต็มด้านล่าง</option>
                    <option value="top-right"${this._cfg.position === 'top-right' ? ' selected' : ''}>มุมขวาบน</option>
                    <option value="top-left"${this._cfg.position === 'top-left' ? ' selected' : ''}>มุมซ้ายบน</option>
                  </select>
                </div>

                <div class="form-group">
                  <label for="biFontSizeScale">ขนาดตัวอักษร</label>
                  <select id="biFontSizeScale">
                    <option value="sm"${this._cfg.fontSizeScale === 'sm' ? ' selected' : ''}>เล็ก (เรียบร้อย)</option>
                    <option value="md"${this._cfg.fontSizeScale === 'md' ? ' selected' : ''}>กลาง (มาตรฐาน)</option>
                    <option value="lg"${this._cfg.fontSizeScale === 'lg' ? ' selected' : ''}>ใหญ่ (เด่นชัด)</option>
                  </select>
                </div>
              </div>

              <div style="display:flex;flex-wrap:wrap;gap:8px;align-items:center;">
                <select id="biTextColor" class="form-control" style="width:auto;min-width:140px;">
                  <option value="#ffffff"${this._cfg.textColor === '#ffffff' ? ' selected' : ''}>ตัวอักษรสีขาว</option>
                  <option value="#fde047"${this._cfg.textColor === '#fde047' ? ' selected' : ''}>ตัวอักษรสีเหลืองทอง</option>
                </select>

                <label class="check-chip">
                  <input type="checkbox" id="biBgBox" ${this._cfg.bgBox ? 'checked' : ''} />
                  <span>พื้นหลังดำโปร่งแสง</span>
                </label>

                <label class="check-chip">
                  <input type="checkbox" id="biThaiDigits" ${this._cfg.thaiDigits ? 'checked' : ''} />
                  <span>แปลงเป็นเลขไทย</span>
                </label>
              </div>
            </div>

            <hr style="border:none;border-top:1px dashed var(--border-color);margin:2px 0;" />

            <!-- กลุ่มที่ 3: การตั้งชื่อไฟล์ส่งออก -->
            <div class="form-row">
              <div class="form-group">
                <label for="biRenameMode">การตั้งชื่อไฟล์ในชุด</label>
                <select id="biRenameMode">
                  <option value="original"${this._cfg.renameMode === 'original' ? ' selected' : ''}>ใช้ชื่อไฟล์เดิม</option>
                  <option value="sequence"${this._cfg.renameMode === 'sequence' ? ' selected' : ''}>ตั้งชื่อใหม่เรียงเลข (01, 02...)</option>
                </select>
              </div>

              <div class="form-group ${this._cfg.renameMode === 'sequence' ? '' : 'hidden'}" id="biRenamePrefixWrap">
                <label for="biRenamePrefix">คำนำหน้าชื่อไฟล์</label>
                <input type="text" id="biRenamePrefix" value="${esc(this._cfg.renamePrefix)}" placeholder="เช่น ภาพกิจกรรม" />
              </div>
            </div>

            <div class="form-group">
              <label for="biZipName">ชื่อไฟล์แพ็ก (.zip)</label>
              <input type="text" id="biZipName" value="${esc(this._cfg.zipName)}" placeholder="ย่อรูป_25691227.zip" />
            </div>
          </section>

          <!-- ฝั่งขวา: พรีวิวสด + ปุ่มส่งออก -->
          <section class="card" style="display:flex;flex-direction:column;gap:12px;">
            <div class="section-header" style="margin-bottom:0;">
              <div class="section-title" style="font-size:1rem;">
                <i data-lucide="eye"></i>
                <span>ตัวอย่างผลลัพธ์สด (Live Preview)</span>
              </div>
              <span class="badge badge-muted" id="biPreviewMeta">กำลังเตรียมตัวอย่าง...</span>
            </div>

            <div
              id="biPreviewBox"
              style="min-height:310px;border-radius:var(--radius-md);background:#0f172a;border:1px solid var(--border-color);display:flex;align-items:center;justify-content:center;padding:10px;overflow:hidden;cursor:zoom-in;"
              title="คลิกเพื่อขยายดูเต็มจอ"
            >
              <span class="text-xs" style="color:#94a3b8;">กำลังสร้างภาพตัวอย่าง...</span>
            </div>

            <div id="biSizeCompareBox" style="padding:10px 12px;border-radius:var(--radius-sm);background:var(--bg-subtle);border:1px solid var(--border-color);font-size:0.82rem;"></div>

            ${this._lastBatchSummary ? `
              <div style="padding:10px 12px;border-radius:var(--radius-sm);background:var(--success-bg);border:1px solid var(--success);color:var(--success);font-size:0.82rem;">
                ✅ ล่าสุดประมวลผลแล้ว <strong>${this._lastBatchSummary.count} รูป</strong>: ลดขนาดจาก
                <strong>${esc(NEXUS.UI.formatBytes(this._lastBatchSummary.origBytes))}</strong> เหลือ
                <strong>${esc(NEXUS.UI.formatBytes(this._lastBatchSummary.newBytes))}</strong>
                (ประหยัด ${this._calcSavingsPct(this._lastBatchSummary.origBytes, this._lastBatchSummary.newBytes)}%)
              </div>
            ` : ''}

            <div style="display:flex;gap:8px;flex-wrap:wrap;justify-content:flex-end;padding-top:8px;border-top:1px solid var(--border-color);margin-top:auto;">
              <button type="button" id="btnBiDownloadSingle" class="btn btn-outline">
                <i data-lucide="image-down"></i> โหลดเฉพาะรูปนี้
              </button>
              <button type="button" id="btnBiDownloadZip" class="btn btn-primary" ${!hasZip ? 'disabled' : ''}>
                <i data-lucide="folder-archive"></i> ประมวลผลและโหลดทั้งหมดเป็น ZIP (${this._items.length} รูป)
              </button>
            </div>
          </section>
        </div>
      `}
    `;

    this._bindEvents();
    if (this._items.length > 0) {
      this._schedulePreview(0);
    }
    if (window.lucide) window.lucide.createIcons({ nodes: [this._host] });
  },

  _renderThumbStripHtml() {
    const esc = NEXUS.UI.escapeHtml;
    return `
      <div>
        <div class="text-xs text-muted" style="margin-bottom:6px;">
          คลิกที่รูปเพื่อดูตัวอย่างตราประทับและขนาดไฟล์จริงด้านล่าง:
        </div>
        <div style="display:flex;gap:8px;overflow-x:auto;padding-bottom:6px;">
          ${this._items.map((it, idx) => {
            const active = it.id === this._selectedId;
            return `
              <div
                data-bi-select="${esc(it.id)}"
                style="position:relative;flex:0 0 96px;border-radius:10px;overflow:hidden;border:2px solid ${active ? 'var(--gold-500)' : 'var(--border-color)'};background:var(--bg-subtle);cursor:pointer;box-shadow:${active ? '0 0 0 2px rgba(217,119,6,0.2)' : 'none'};"
              >
                <img src="${esc(it.thumbUrl)}" alt="${esc(it.name)}" style="width:96px;height:74px;object-fit:cover;display:block;" />
                <div style="padding:4px 5px;font-size:0.68rem;white-space:nowrap;overflow:hidden;text-overflow:ellipsis;text-align:center;" title="${esc(it.name)}">
                  ${idx + 1}. ${esc(it.name)}
                </div>
                <button
                  type="button"
                  data-bi-remove="${esc(it.id)}"
                  title="เอารูปนี้ออก"
                  style="position:absolute;top:3px;right:3px;width:20px;height:20px;border-radius:99px;border:none;background:rgba(15,23,42,0.75);color:#fff;display:flex;align-items:center;justify-content:center;padding:0;cursor:pointer;font-size:12px;line-height:1;"
                >×</button>
              </div>
            `;
          }).join('')}
        </div>
      </div>
    `;
  },

  /* ==================== 2. Event Binding ==================== */

  _bindEvents() {
    const root = this._host;
    if (!root) return;

    const dz = root.querySelector('#biDropzone');
    const inp = root.querySelector('#biFileInput');
    if (dz && inp) {
      dz.addEventListener('click', () => inp.click());
      inp.addEventListener('change', (e) => {
        if (e.target.files && e.target.files.length > 0) this._addImageFiles(e.target.files);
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
        if (e.dataTransfer.files && e.dataTransfer.files.length > 0) this._addImageFiles(e.dataTransfer.files);
      });
    }

    const btnClearAll = root.querySelector('#btnBiClearAll');
    if (btnClearAll) {
      btnClearAll.addEventListener('click', () => {
        this._items.forEach(it => {
          if (it.thumbUrl) URL.revokeObjectURL(it.thumbUrl);
        });
        this._items = [];
        this._selectedId = '';
        this._lastBatchSummary = null;
        this.render(this._host);
      });
    }

    root.querySelectorAll('[data-bi-select]').forEach(el => {
      el.addEventListener('click', () => {
        this._selectedId = el.getAttribute('data-bi-select') || '';
        this.render(this._host);
      });
    });

    root.querySelectorAll('[data-bi-remove]').forEach(btn => {
      btn.addEventListener('click', (e) => {
        e.stopPropagation();
        const id = btn.getAttribute('data-bi-remove');
        const target = this._items.find(x => x.id === id);
        if (target && target.thumbUrl) URL.revokeObjectURL(target.thumbUrl);
        this._items = this._items.filter(x => x.id !== id);
        if (this._selectedId === id) {
          this._selectedId = this._items[0] ? this._items[0].id : '';
        }
        this._lastBatchSummary = null;
        this.render(this._host);
      });
    });

    if (this._items.length === 0) return;

    // ควบคุมการตั้งค่าทั้งหมด
    const bindSelect = (id, key, parseNum = false, rerender = false) => {
      const el = root.querySelector('#' + id);
      if (!el) return;
      el.addEventListener('change', () => {
        this._cfg[key] = parseNum ? Number(el.value) : el.value;
        if (rerender) this.render(this._host);
        else this._schedulePreview(60);
      });
    };

    bindSelect('biMaxDim', 'maxDim', true, false);
    bindSelect('biPosition', 'position', false, false);
    bindSelect('biFontSizeScale', 'fontSizeScale', false, false);
    bindSelect('biTextColor', 'textColor', false, false);

    const fmtEl = root.querySelector('#biFormat');
    if (fmtEl) {
      fmtEl.addEventListener('change', () => {
        this._cfg.format = fmtEl.value;
        const qWrap = root.querySelector('#biQualityWrap');
        if (qWrap) {
          qWrap.style.opacity = this._cfg.format === 'image/png' ? '0.5' : '1';
          qWrap.style.pointerEvents = this._cfg.format === 'image/png' ? 'none' : 'auto';
        }
        this._schedulePreview(60);
      });
    }

    const qEl = root.querySelector('#biQuality');
    const qLbl = root.querySelector('#biQualityLabel');
    if (qEl) {
      qEl.addEventListener('input', () => {
        this._cfg.quality = Number(qEl.value || 85);
        if (qLbl) qLbl.textContent = this._cfg.quality + '%';
        this._schedulePreview(160);
      });
    }

    const stampToggle = root.querySelector('#biStampEnabled');
    if (stampToggle) {
      stampToggle.addEventListener('change', () => {
        this._cfg.stampEnabled = stampToggle.checked;
        const optsWrap = root.querySelector('#biStampOptions');
        if (optsWrap) optsWrap.classList.toggle('hidden', !this._cfg.stampEnabled);
        this._schedulePreview(40);
      });
    }

    const dateSrcEl = root.querySelector('#biDateSource');
    if (dateSrcEl) {
      dateSrcEl.addEventListener('change', () => {
        this._cfg.dateSource = dateSrcEl.value;
        const wrap = root.querySelector('#biCustomDateWrap');
        if (wrap) wrap.classList.toggle('hidden', this._cfg.dateSource !== 'custom');
        this._schedulePreview(40);
      });
    }

    const dateTextEl = root.querySelector('#biDateText');
    if (dateTextEl) {
      dateTextEl.addEventListener('input', () => {
        this._cfg.dateText = dateTextEl.value;
        this._schedulePreview(180);
      });
    }

    const btnToday = root.querySelector('#btnBiTodayDate');
    if (btnToday && dateTextEl) {
      btnToday.addEventListener('click', () => {
        this._cfg.dateText = this._formatDateTH(new Date(), false, this._cfg.thaiDigits);
        dateTextEl.value = this._cfg.dateText;
        this._schedulePreview(20);
      });
    }

    const btnTodayTime = root.querySelector('#btnBiTodayDateTime');
    if (btnTodayTime && dateTextEl) {
      btnTodayTime.addEventListener('click', () => {
        this._cfg.dateText = this._formatDateTH(new Date(), true, this._cfg.thaiDigits);
        dateTextEl.value = this._cfg.dateText;
        this._schedulePreview(20);
      });
    }

    const locEl = root.querySelector('#biLocationText');
    if (locEl) {
      locEl.addEventListener('input', () => {
        this._cfg.locationText = locEl.value;
        this._schedulePreview(180);
      });
    }

    const bgChk = root.querySelector('#biBgBox');
    if (bgChk) {
      bgChk.addEventListener('change', () => {
        this._cfg.bgBox = bgChk.checked;
        this._schedulePreview(40);
      });
    }

    const thChk = root.querySelector('#biThaiDigits');
    if (thChk) {
      thChk.addEventListener('change', () => {
        this._cfg.thaiDigits = thChk.checked;
        this._schedulePreview(40);
      });
    }

    const renameModeEl = root.querySelector('#biRenameMode');
    if (renameModeEl) {
      renameModeEl.addEventListener('change', () => {
        this._cfg.renameMode = renameModeEl.value;
        const prefWrap = root.querySelector('#biRenamePrefixWrap');
        if (prefWrap) prefWrap.classList.toggle('hidden', this._cfg.renameMode !== 'sequence');
      });
    }

    const renamePrefixEl = root.querySelector('#biRenamePrefix');
    if (renamePrefixEl) {
      renamePrefixEl.addEventListener('input', () => {
        this._cfg.renamePrefix = renamePrefixEl.value;
      });
    }

    const zipNameEl = root.querySelector('#biZipName');
    if (zipNameEl) {
      zipNameEl.addEventListener('input', () => {
        this._cfg.zipName = zipNameEl.value;
      });
    }

    const previewBox = root.querySelector('#biPreviewBox');
    if (previewBox) {
      previewBox.addEventListener('click', () => {
        if (this._lastPreviewDataUrl) {
          const sel = this._getSelectedItem();
          NEXUS.UI.openLightbox(this._lastPreviewDataUrl, sel ? sel.name : 'ตัวอย่างรูปภาพ');
        }
      });
    }

    const btnSingle = root.querySelector('#btnBiDownloadSingle');
    if (btnSingle) {
      btnSingle.addEventListener('click', () => this._downloadSelectedImage());
    }

    const btnZip = root.querySelector('#btnBiDownloadZip');
    if (btnZip) {
      btnZip.addEventListener('click', () => this._processAndDownloadZip());
    }
  },

  /* ==================== 3. โหลดรูปภาพเข้าคิว ==================== */

  async _addImageFiles(fileList) {
    const files = Array.from(fileList || []).filter(f => f.type.startsWith('image/') || /\.(jpe?g|png|webp|bmp|gif)$/i.test(f.name));
    if (files.length === 0) {
      NEXUS.UI.toast('กรุณาเลือกไฟล์รูปภาพ (JPG, PNG, WebP)', 'warning');
      return;
    }

    NEXUS.UI.showLoading(`กำลังโหลดรูปภาพ (${files.length} รูป)...`);
    let added = 0;

    try {
      for (const file of files) {
        const thumbUrl = URL.createObjectURL(file);
        try {
          const img = await this._loadImage(thumbUrl);
          this._items.push({
            id: 'bi_' + Date.now() + '_' + Math.random().toString(36).slice(2, 7),
            file,
            name: file.name,
            size: file.size,
            lastModified: file.lastModified || Date.now(),
            width: img.naturalWidth || img.width,
            height: img.naturalHeight || img.height,
            thumbUrl
          });
          added++;
        } catch (err) {
          URL.revokeObjectURL(thumbUrl);
        }
      }
    } finally {
      NEXUS.UI.hideLoading();
    }

    if (added > 0) {
      if (!this._selectedId && this._items[0]) this._selectedId = this._items[0].id;
      this._lastBatchSummary = null;
      NEXUS.UI.toast(`เพิ่มรูปภาพแล้ว ${added} รูป`, 'success');
      this.render(this._host);
    } else {
      NEXUS.UI.toast('ไม่สามารถอ่านไฟล์รูปภาพที่เลือกได้', 'error');
    }
  },

  /* ==================== 4. Live Preview & Canvas Processor ==================== */

  _schedulePreview(delayMs = 120) {
    clearTimeout(this._previewTimer);
    this._previewTimer = setTimeout(() => this._renderLivePreview(), delayMs);
  },

  async _renderLivePreview() {
    const item = this._getSelectedItem();
    const box = document.getElementById('biPreviewBox');
    const metaEl = document.getElementById('biPreviewMeta');
    const cmpEl = document.getElementById('biSizeCompareBox');
    if (!item || !box) return;

    try {
      const res = await this._processSingleItem(item);
      const dataUrl = await this._blobToDataUrl(res.blob);
      this._lastPreviewDataUrl = dataUrl;

      box.innerHTML = `<img src="${dataUrl}" alt="${NEXUS.UI.escapeHtml(item.name)}" style="max-width:100%;max-height:360px;border-radius:6px;display:block;margin:0 auto;" />`;

      if (metaEl) {
        metaEl.textContent = `${res.width} × ${res.height} px`;
      }

      if (cmpEl) {
        const pct = this._calcSavingsPct(item.size, res.blob.size);
        const savedText = res.blob.size <= item.size
          ? `<span style="color:var(--success);font-weight:700;">ลดลง ${pct}%</span>`
          : `<span style="color:var(--warning);font-weight:600;">เพิ่มขึ้น (แนะนำเปลี่ยนเป็น JPG/WebP หรือลดคุณภาพ)</span>`;

        cmpEl.innerHTML = `
          <div style="display:flex;justify-content:space-between;flex-wrap:wrap;gap:6px;">
            <span>ต้นฉบับ: <strong>${item.width}×${item.height}</strong> (${NEXUS.UI.formatBytes(item.size)})</span>
            <span>หลังย่อ: <strong>${res.width}×${res.height}</strong> (${NEXUS.UI.formatBytes(res.blob.size)}) • ${savedText}</span>
          </div>
        `;
      }
    } catch (err) {
      box.innerHTML = `<span class="text-xs" style="color:#f87171;">สร้างภาพตัวอย่างไม่สำเร็จ: ${NEXUS.UI.escapeHtml(err.message || err)}</span>`;
    }
  },

  async _processSingleItem(item) {
    const img = await this._loadImage(item.thumbUrl);
    const origW = img.naturalWidth || img.width;
    const origH = img.naturalHeight || img.height;

    let targetW = origW;
    let targetH = origH;
    const maxDim = Number(this._cfg.maxDim || 0);

    if (maxDim > 0 && Math.max(origW, origH) > maxDim) {
      const ratio = maxDim / Math.max(origW, origH);
      targetW = Math.max(1, Math.round(origW * ratio));
      targetH = Math.max(1, Math.round(origH * ratio));
    }

    const canvas = document.createElement('canvas');
    canvas.width = targetW;
    canvas.height = targetH;
    const ctx = canvas.getContext('2d');

    // พื้นหลังสีขาวกรณีแปลง PNG โปร่งใสเป็น JPG
    if (this._cfg.format === 'image/jpeg') {
      ctx.fillStyle = '#ffffff';
      ctx.fillRect(0, 0, targetW, targetH);
    }

    ctx.imageSmoothingEnabled = true;
    ctx.imageSmoothingQuality = 'high';
    ctx.drawImage(img, 0, 0, targetW, targetH);

    if (this._cfg.stampEnabled) {
      this._drawStamp(ctx, targetW, targetH, item);
    }

    const mime = this._cfg.format || 'image/jpeg';
    const quality = Math.min(1, Math.max(0.4, Number(this._cfg.quality || 85) / 100));

    const blob = await new Promise((resolve, reject) => {
      canvas.toBlob(
        (b) => (b ? resolve(b) : reject(new Error('ไม่สามารถสร้างไฟล์ภาพได้'))),
        mime,
        mime === 'image/png' ? undefined : quality
      );
    });

    return { blob, width: targetW, height: targetH };
  },

  _drawStamp(ctx, w, h, item) {
    const lines = [];

    if (this._cfg.dateSource === 'custom') {
      const d = String(this._cfg.dateText || '').trim();
      if (d) lines.push(this._cfg.thaiDigits ? this._toThaiDigits(d) : d);
    } else if (this._cfg.dateSource === 'file_date' || this._cfg.dateSource === 'file_datetime') {
      const includeTime = this._cfg.dateSource === 'file_datetime';
      const dStr = this._formatDateTH(new Date(item.lastModified || Date.now()), includeTime, this._cfg.thaiDigits);
      if (dStr) lines.push(dStr);
    }

    const loc = String(this._cfg.locationText || '').trim();
    if (loc) {
      lines.push(this._cfg.thaiDigits ? this._toThaiDigits(loc) : loc);
    }

    if (lines.length === 0) return;

    const minSide = Math.min(w, h);
    const scaleFactor = this._cfg.fontSizeScale === 'sm' ? 0.025 : (this._cfg.fontSizeScale === 'lg' ? 0.042 : 0.033);
    const fontSize = Math.max(14, Math.min(64, Math.round(minSide * scaleFactor)));
    const lineHeight = Math.round(fontSize * 1.38);
    const padX = Math.round(fontSize * 0.75);
    const padY = Math.round(fontSize * 0.48);
    const margin = Math.round(minSide * 0.026);

    ctx.save();
    ctx.font = `600 ${fontSize}px 'Sarabun', 'Prompt', sans-serif`;
    ctx.textBaseline = 'top';

    const maxTextW = Math.max(...lines.map(l => ctx.measureText(l).width));
    const maxAllowedW = w - margin * 2 - padX * 2;
    const drawW = Math.min(maxTextW, Math.max(120, maxAllowedW));
    const boxW = drawW + padX * 2;
    const boxH = lines.length * lineHeight + padY * 2 - Math.round(fontSize * 0.22);

    const pos = this._cfg.position || 'bottom-right';

    if (pos === 'bottom-bar') {
      const barH = boxH + Math.round(padY * 0.5);
      const barY = h - barH;
      if (this._cfg.bgBox) {
        ctx.fillStyle = 'rgba(15, 23, 42, 0.72)';
        ctx.fillRect(0, barY, w, barH);
      }
      ctx.fillStyle = this._cfg.textColor || '#ffffff';
      ctx.shadowColor = 'rgba(0, 0, 0, 0.75)';
      ctx.shadowBlur = 4;
      ctx.shadowOffsetY = 1;
      ctx.textAlign = 'right';

      lines.forEach((line, idx) => {
        const y = barY + Math.round(padY * 1.15) + idx * lineHeight;
        ctx.fillText(line, w - padX * 1.4, y, w - padX * 2.8);
      });

      ctx.restore();
      return;
    }

    let x = w - margin - boxW;
    let y = h - margin - boxH;
    let align = 'right';

    if (pos === 'bottom-left') {
      x = margin;
      y = h - margin - boxH;
      align = 'left';
    } else if (pos === 'top-right') {
      x = w - margin - boxW;
      y = margin;
      align = 'right';
    } else if (pos === 'top-left') {
      x = margin;
      y = margin;
      align = 'left';
    }

    if (this._cfg.bgBox) {
      ctx.fillStyle = 'rgba(15, 23, 42, 0.68)';
      this._roundRect(ctx, x, y, boxW, boxH, Math.round(fontSize * 0.4));
      ctx.fill();
    }

    ctx.fillStyle = this._cfg.textColor || '#ffffff';
    ctx.shadowColor = 'rgba(0, 0, 0, 0.8)';
    ctx.shadowBlur = 4;
    ctx.shadowOffsetX = 1;
    ctx.shadowOffsetY = 1;
    ctx.textAlign = align;

    lines.forEach((line, idx) => {
      const textX = align === 'right' ? (x + boxW - padX) : (x + padX);
      const textY = y + padY + idx * lineHeight;
      ctx.fillText(line, textX, textY, drawW);
    });

    ctx.restore();
  },

  /* ==================== 5. ดาวน์โหลดรูปเดี่ยว & แพ็ก ZIP ทั้งชุด ==================== */

  async _downloadSelectedImage() {
    const item = this._getSelectedItem();
    if (!item) return;

    try {
      NEXUS.UI.showLoading('กำลังเตรียมไฟล์รูปภาพ...');
      const res = await this._processSingleItem(item);
      const idx = Math.max(0, this._items.findIndex(x => x.id === item.id));
      const outName = this._buildOutputFilename(item.name, idx);
      this._triggerDownload(res.blob, outName);
      NEXUS.UI.toast(`ดาวน์โหลด ${outName} เรียบร้อย`, 'success');
    } catch (err) {
      NEXUS.UI.toast('สร้างรูปภาพไม่สำเร็จ: ' + (err.message || err), 'error');
    } finally {
      NEXUS.UI.hideLoading();
    }
  },

  async _processAndDownloadZip() {
    if (typeof window.JSZip !== 'function') {
      return NEXUS.UI.toast('ไม่พบไลบรารี JSZip กรุณาเพิ่มแท็กสคริปต์ใน index.html', 'error');
    }
    if (this._items.length === 0) return;

    const zip = new window.JSZip();
    const usedNames = new Set();
    let totalOrig = 0;
    let totalNew = 0;

    try {
      for (let i = 0; i < this._items.length; i++) {
        const item = this._items[i];
        NEXUS.UI.showLoading(`กำลังย่อรูปและประทับตรา (${i + 1}/${this._items.length})...`);
        const res = await this._processSingleItem(item);
        totalOrig += item.size || 0;
        totalNew += res.blob.size || 0;

        let outName = this._buildOutputFilename(item.name, i);
        outName = this._dedupeFilename(outName, usedNames);
        zip.file(outName, res.blob);
      }

      NEXUS.UI.showLoading('กำลังบีบอัดเป็นไฟล์ ZIP...');
      const zipBlob = await zip.generateAsync({ type: 'blob' });
      const rawZipName = String(this._cfg.zipName || '').trim() || `ย่อรูป_${this._makeDateStamp()}.zip`;
      const finalZipName = /\.zip$/i.test(rawZipName) ? rawZipName : rawZipName + '.zip';

      this._triggerDownload(zipBlob, finalZipName);

      this._lastBatchSummary = {
        count: this._items.length,
        origBytes: totalOrig,
        newBytes: totalNew,
        zipName: finalZipName
      };

      this.render(this._host);
      NEXUS.UI.toast(`ดาวน์โหลด ${finalZipName} (${this._items.length} รูป) เรียบร้อยแล้ว`, 'success');
    } catch (err) {
      NEXUS.UI.toast('ประมวลผลชุดรูปภาพไม่สำเร็จ: ' + (err.message || err), 'error');
    } finally {
      NEXUS.UI.hideLoading();
    }
  },

  /* ==================== 6. Helpers ==================== */

  _getSelectedItem() {
    return this._items.find(x => x.id === this._selectedId) || this._items[0] || null;
  },

  _loadImage(src) {
    return new Promise((resolve, reject) => {
      const img = new Image();
      img.onload = () => resolve(img);
      img.onerror = () => reject(new Error('ไม่สามารถเปิดไฟล์รูปภาพได้'));
      img.src = src;
    });
  },

  _blobToDataUrl(blob) {
    return new Promise((resolve, reject) => {
      const reader = new FileReader();
      reader.onload = () => resolve(String(reader.result || ''));
      reader.onerror = () => reject(new Error('อ่านตัวอย่างภาพไม่สำเร็จ'));
      reader.readAsDataURL(blob);
    });
  },

  _roundRect(ctx, x, y, width, height, radius) {
    const r = Math.min(radius, width / 2, height / 2);
    ctx.beginPath();
    ctx.moveTo(x + r, y);
    ctx.arcTo(x + width, y, x + width, y + height, r);
    ctx.arcTo(x + width, y + height, x, y + height, r);
    ctx.arcTo(x, y + height, x, y, r);
    ctx.arcTo(x, y, x + width, y, r);
    ctx.closePath();
  },

  _getOutputExt() {
    if (this._cfg.format === 'image/png') return '.png';
    if (this._cfg.format === 'image/webp') return '.webp';
    return '.jpg';
  },

  _buildOutputFilename(origName, idx) {
    const ext = this._getOutputExt();
    if (this._cfg.renameMode === 'sequence') {
      const prefix = String(this._cfg.renamePrefix || '').trim() || `ภาพ_${this._makeDateStamp()}`;
      const padLen = this._items.length >= 100 ? 3 : 2;
      const num = String(idx + 1).padStart(padLen, '0');
      return `${prefix}_${num}${ext}`;
    }
    const base = String(origName || `image_${idx + 1}`).replace(/\.[^/.]+$/, '');
    return `${base}${ext}`;
  },

  _dedupeFilename(name, usedSet) {
    if (!usedSet.has(name)) {
      usedSet.add(name);
      return name;
    }
    const dot = name.lastIndexOf('.');
    const base = dot > 0 ? name.slice(0, dot) : name;
    const ext = dot > 0 ? name.slice(dot) : '';
    let n = 2;
    while (usedSet.has(`${base}_${n}${ext}`)) n++;
    const unique = `${base}_${n}${ext}`;
    usedSet.add(unique);
    return unique;
  },

  _triggerDownload(blob, filename) {
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = filename;
    a.click();
    setTimeout(() => URL.revokeObjectURL(url), 5000);
  },

  _formatDateTH(d, includeTime, useThaiDigits) {
    const datePart = d.toLocaleDateString('th-TH', {
      day: 'numeric',
      month: 'short',
      year: 'numeric'
    });
    const timePart = includeTime
      ? ' ' + d.toLocaleTimeString('th-TH', { hour: '2-digit', minute: '2-digit' }) + ' น.'
      : '';
    const out = datePart + timePart;
    return useThaiDigits ? this._toThaiDigits(out) : out;
  },

  _toThaiDigits(str) {
    const th = ['๐', '๑', '๒', '๓', '๔', '๕', '๖', '๗', '๘', '๙'];
    return String(str || '').replace(/[0-9]/g, d => th[Number(d)]);
  },

  _makeDateStamp() {
    const now = new Date();
    return `${now.getFullYear() + 543}${String(now.getMonth() + 1).padStart(2, '0')}${String(now.getDate()).padStart(2, '0')}`;
  },

  _calcSavingsPct(origBytes, newBytes) {
    if (!origBytes) return 0;
    return Math.max(0, Math.round(((origBytes - newBytes) / origBytes) * 100));
  }
};
