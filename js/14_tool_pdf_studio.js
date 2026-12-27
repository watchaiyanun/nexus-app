/**
 * js/14_tool_pdf_studio.js
 * เครื่องมือแยก: Quick PDF Studio (รวม / แยก-ลบหน้า / หมุนหน้า PDF บนเบราว์เซอร์ 100%)
 * ใช้ไลบรารี pdf-lib (window.PDFLib) ประมวลผลในเครื่องโดยไม่อัปโหลดไฟล์ออกนอกเบราว์เซอร์
 * ลงทะเบียนที่ window.NEXUS.TOOLS.pdf_studio (เรียกใช้อัตโนมัติจาก js/06_mod_tools.js)
 */
window.NEXUS = window.NEXUS || {};
window.NEXUS.TOOLS = window.NEXUS.TOOLS || {};

NEXUS.TOOLS.pdf_studio = {
  _host: null,
  _activeTab: 'merge', // 'merge' | 'split' | 'rotate'

  // State: รวมไฟล์ PDF
  _mergeFiles: [],     // [{ id, name, size, pageCount, bytes: Uint8Array }]
  _mergeOutName: '',

  // State: แยก / ลบหน้า PDF
  _splitFile: null,    // { name, size, pageCount, bytes: Uint8Array }
  _splitMode: 'extract', // 'extract' | 'remove'
  _splitRange: '',
  _splitOutName: '',

  // State: หมุนหน้า PDF
  _rotateFile: null,   // { name, size, pageCount, baseAngles: number[], bytes: Uint8Array }
  _rotateAddMap: {},   // { [pageIdx0]: 0 | 90 | 180 | 270 }
  _rotateRangeInput: '',
  _rotateOutName: '',

  /* ==================== 1. Render หลัก ==================== */

  render(container) {
    this._host = container || document.getElementById('toolWorkspaceHost');
    if (!this._host) return;

    const hasLib = Boolean(window.PDFLib && window.PDFLib.PDFDocument);

    this._host.innerHTML = `
      ${!hasLib ? `
        <div class="card" style="margin-bottom:14px;border-left:4px solid var(--danger);background:var(--maroon-50);">
          <p class="text-sm" style="color:var(--danger);font-weight:600;margin-bottom:4px;">
            ⚠️ ยังไม่พบไลบรารี pdf-lib ในหน้าเว็บ
          </p>
          <p class="text-xs text-muted">
            กรุณาเพิ่ม <code>&lt;script src="https://cdn.jsdelivr.net/npm/pdf-lib@1.17.1/dist/pdf-lib.min.js"&gt;&lt;/script&gt;</code> ในแท็ก <code>&lt;head&gt;</code> ของไฟล์ <code>index.html</code> แล้วกดรีเฟรช (Ctrl+Shift+R)
          </p>
        </div>
      ` : ''}

      <div class="card" style="padding:12px 14px;margin-bottom:16px;">
        <div style="display:flex;align-items:center;justify-content:space-between;flex-wrap:wrap;gap:10px;">
          <div class="tabs-bar" id="pdfStudioTabs">
            <button type="button" class="tab-btn ${this._activeTab === 'merge' ? 'active' : ''}" data-pdf-tab="merge">
              <i data-lucide="files"></i> รวมไฟล์ PDF (${this._mergeFiles.length})
            </button>
            <button type="button" class="tab-btn ${this._activeTab === 'split' ? 'active' : ''}" data-pdf-tab="split">
              <i data-lucide="scissors"></i> แยก / ลบหน้า PDF
            </button>
            <button type="button" class="tab-btn ${this._activeTab === 'rotate' ? 'active' : ''}" data-pdf-tab="rotate">
              <i data-lucide="rotate-cw"></i> หมุนหน้า PDF
            </button>
          </div>
          <span class="badge badge-success">
            <i data-lucide="shield-check" style="width:13px;height:13px;"></i>
            ประมวลผลในเครื่อง 100% ไม่อัปโหลดไฟล์
          </span>
        </div>
      </div>

      <div id="pdfStudioBody"></div>
    `;

    this._host.querySelectorAll('#pdfStudioTabs [data-pdf-tab]').forEach(btn => {
      btn.addEventListener('click', () => {
        this._activeTab = btn.getAttribute('data-pdf-tab') || 'merge';
        this.render(this._host);
      });
    });

    const body = this._host.querySelector('#pdfStudioBody');
    if (body) {
      if (this._activeTab === 'merge') this._renderMergeTab(body);
      else if (this._activeTab === 'split') this._renderSplitTab(body);
      else this._renderRotateTab(body);
    }

    if (window.lucide) window.lucide.createIcons({ nodes: [this._host] });
  },

  /* ==================== 2. แท็บที่ 1: รวมไฟล์ PDF (Merge) ==================== */

  _renderMergeTab(body) {
    const esc = NEXUS.UI.escapeHtml;
    const totalPages = this._mergeFiles.reduce((sum, f) => sum + (f.pageCount || 0), 0);
    const totalBytes = this._mergeFiles.reduce((sum, f) => sum + (f.size || 0), 0);
    const defaultName = this._mergeOutName || `รวมเอกสาร_${this._makeThaiDateStamp()}.pdf`;

    body.innerHTML = `
      <section class="card" style="display:flex;flex-direction:column;gap:14px;">
        <div class="section-header" style="margin-bottom:0;">
          <div class="section-title" style="font-size:1rem;">
            <i data-lucide="files"></i>
            <span>รวมหลายไฟล์ PDF เป็นไฟล์เดียว</span>
          </div>
          ${this._mergeFiles.length > 0 ? `
            <span class="badge badge-navy">${this._mergeFiles.length} ไฟล์ • รวม ${totalPages} หน้า (${esc(NEXUS.UI.formatBytes(totalBytes))})</span>
          ` : ''}
        </div>

        <div class="dropzone" id="pdfMergeDropzone">
          <i data-lucide="file-plus-2"></i>
          <div style="font-weight:600;font-size:0.94rem;">คลิกเลือกไฟล์ PDF หรือลากหลายไฟล์มาวางที่นี่</div>
          <div class="text-xs text-muted" style="margin-top:4px;">เลือกเพิ่มหลายรอบได้ และสามารถกดจัดลำดับไฟล์ก่อน-หลังได้ด้านล่าง</div>
          <input type="file" id="pdfMergeInput" accept="application/pdf,.pdf" multiple class="hidden" />
        </div>

        ${this._mergeFiles.length === 0 ? `
          <div class="empty-state" style="padding:24px 12px;">
            <p class="text-sm text-muted">ยังไม่มีไฟล์ในคิวรวม — เลือกไฟล์ PDF อย่างน้อย 2 ไฟล์เพื่อเริ่มรวมเอกสาร</p>
          </div>
        ` : `
          <div style="display:flex;align-items:center;justify-content:space-between;flex-wrap:wrap;gap:8px;">
            <span class="text-xs text-muted">ลำดับการรวมเอกสาร (ไฟล์บนสุดจะอยู่หน้าแรก):</span>
            <div style="display:flex;gap:6px;flex-wrap:wrap;">
              <button type="button" id="btnPdfMergeReverse" class="btn btn-outline btn-sm">
                <i data-lucide="arrow-up-down"></i> สลับลำดับกลับหลัง
              </button>
              <button type="button" id="btnPdfMergeClear" class="btn btn-ghost btn-sm" style="color:var(--danger);">
                <i data-lucide="trash-2"></i> ล้างทั้งหมด
              </button>
            </div>
          </div>

          <div class="checklist-list" style="margin-top:0;max-height:360px;overflow-y:auto;">
            ${this._mergeFiles.map((f, idx) => `
              <div class="checklist-item">
                <div style="display:flex;align-items:center;gap:10px;min-width:0;flex:1;">
                  <span class="badge badge-navy" style="flex-shrink:0;">${idx + 1}</span>
                  <div style="min-width:0;">
                    <div style="font-weight:600;font-size:0.9rem;white-space:nowrap;overflow:hidden;text-overflow:ellipsis;">${esc(f.name)}</div>
                    <div class="text-xs text-muted">${f.pageCount} หน้า • ${esc(NEXUS.UI.formatBytes(f.size))}</div>
                  </div>
                </div>

                <div style="display:flex;align-items:center;gap:4px;flex-shrink:0;">
                  <button type="button" class="btn-icon-sm" data-merge-up="${idx}" ${idx === 0 ? 'disabled' : ''} title="เลื่อนขึ้น">
                    <i data-lucide="chevron-up"></i>
                  </button>
                  <button type="button" class="btn-icon-sm" data-merge-down="${idx}" ${idx === this._mergeFiles.length - 1 ? 'disabled' : ''} title="เลื่อนลง">
                    <i data-lucide="chevron-down"></i>
                  </button>
                  <button type="button" class="btn-icon-sm" data-merge-del="${idx}" title="เอาไฟล์นี้ออก" style="color:var(--danger);">
                    <i data-lucide="x"></i>
                  </button>
                </div>
              </div>
            `).join('')}
          </div>

          <div class="form-row" style="align-items:end;padding-top:10px;border-top:1px solid var(--border-color);">
            <div class="form-group">
              <label for="pdfMergeOutName">ชื่อไฟล์ผลลัพธ์ (.pdf)</label>
              <input type="text" id="pdfMergeOutName" value="${esc(defaultName)}" placeholder="merged.pdf" />
            </div>

            <div style="display:flex;gap:8px;justify-content:flex-end;flex-wrap:wrap;">
              <button type="button" id="btnPdfMergePreview" class="btn btn-outline">
                <i data-lucide="eye"></i> พรีวิวแท็บใหม่
              </button>
              <button type="button" id="btnPdfMergeRun" class="btn btn-primary">
                <i data-lucide="download"></i> รวมและดาวน์โหลด PDF (${totalPages} หน้า)
              </button>
            </div>
          </div>
        `}
      </section>
    `;

    this._bindMergeEvents(body);
  },

  _bindMergeEvents(body) {
    const dz = body.querySelector('#pdfMergeDropzone');
    const inp = body.querySelector('#pdfMergeInput');

    const handleFiles = async (fileList) => {
      if (!this._requirePdfLib()) return;
      const files = Array.from(fileList || []).filter(f => f.type === 'application/pdf' || /\.pdf$/i.test(f.name));
      if (files.length === 0) {
        NEXUS.UI.toast('กรุณาเลือกไฟล์นามสกุล .pdf เท่านั้น', 'warning');
        return;
      }

      NEXUS.UI.showLoading(`กำลังอ่านไฟล์ PDF (${files.length} ไฟล์)...`);
      let added = 0;
      const failed = [];

      try {
        for (const f of files) {
          try {
            const bytes = new Uint8Array(await f.arrayBuffer());
            const doc = await window.PDFLib.PDFDocument.load(bytes);
            this._mergeFiles.push({
              id: 'mp_' + Date.now() + '_' + Math.random().toString(36).slice(2, 6),
              name: f.name,
              size: f.size,
              pageCount: doc.getPageCount(),
              bytes
            });
            added++;
          } catch (err) {
            failed.push(f.name);
          }
        }
      } finally {
        NEXUS.UI.hideLoading();
      }

      if (added > 0) NEXUS.UI.toast(`เพิ่มไฟล์ PDF แล้ว ${added} ไฟล์`, 'success');
      if (failed.length > 0) {
        NEXUS.UI.toast(`ไม่สามารถอ่านไฟล์ (อาจติดรหัสผ่าน/เสียหาย): ${failed.join(', ')}`, 'error');
      }
      this.render(this._host);
    };

    this._wireDropzone(dz, inp, handleFiles);

    const outNameEl = body.querySelector('#pdfMergeOutName');
    if (outNameEl) {
      outNameEl.addEventListener('input', () => {
        this._mergeOutName = outNameEl.value;
      });
    }

    body.querySelectorAll('[data-merge-up]').forEach(btn => {
      btn.addEventListener('click', () => {
        const i = Number(btn.getAttribute('data-merge-up'));
        if (i > 0) {
          [this._mergeFiles[i - 1], this._mergeFiles[i]] = [this._mergeFiles[i], this._mergeFiles[i - 1]];
          this.render(this._host);
        }
      });
    });

    body.querySelectorAll('[data-merge-down]').forEach(btn => {
      btn.addEventListener('click', () => {
        const i = Number(btn.getAttribute('data-merge-down'));
        if (i < this._mergeFiles.length - 1) {
          [this._mergeFiles[i], this._mergeFiles[i + 1]] = [this._mergeFiles[i + 1], this._mergeFiles[i]];
          this.render(this._host);
        }
      });
    });

    body.querySelectorAll('[data-merge-del]').forEach(btn => {
      btn.addEventListener('click', () => {
        const i = Number(btn.getAttribute('data-merge-del'));
        this._mergeFiles.splice(i, 1);
        this.render(this._host);
      });
    });

    const btnRev = body.querySelector('#btnPdfMergeReverse');
    if (btnRev) {
      btnRev.addEventListener('click', () => {
        this._mergeFiles.reverse();
        this.render(this._host);
      });
    }

    const btnClear = body.querySelector('#btnPdfMergeClear');
    if (btnClear) {
      btnClear.addEventListener('click', () => {
        this._mergeFiles = [];
        this._mergeOutName = '';
        this.render(this._host);
      });
    }

    const runMerge = async (openInTab) => {
      if (!this._requirePdfLib()) return;
      if (this._mergeFiles.length < 1) return NEXUS.UI.toast('กรุณาเพิ่มไฟล์ PDF อย่างน้อย 1 ไฟล์', 'warning');

      const outName = this._ensurePdfExt((outNameEl && outNameEl.value.trim()) || `รวมเอกสาร_${this._makeThaiDateStamp()}.pdf`);

      try {
        NEXUS.UI.showLoading('กำลังรวมไฟล์ PDF...');
        const merged = await window.PDFLib.PDFDocument.create();

        for (const item of this._mergeFiles) {
          const src = await window.PDFLib.PDFDocument.load(item.bytes);
          const copied = await merged.copyPages(src, src.getPageIndices());
          copied.forEach(p => merged.addPage(p));
        }

        const outBytes = await merged.save();
        this._outputPdf(outBytes, outName, openInTab);
      } catch (err) {
        NEXUS.UI.toast('รวมไฟล์ PDF ไม่สำเร็จ: ' + (err.message || err), 'error');
      } finally {
        NEXUS.UI.hideLoading();
      }
    };

    const btnRun = body.querySelector('#btnPdfMergeRun');
    const btnPreview = body.querySelector('#btnPdfMergePreview');
    if (btnRun) btnRun.addEventListener('click', () => runMerge(false));
    if (btnPreview) btnPreview.addEventListener('click', () => runMerge(true));
  },

  /* ==================== 3. แท็บที่ 2: แยก / ลบหน้า PDF (Split & Remove) ==================== */

  _renderSplitTab(body) {
    const esc = NEXUS.UI.escapeHtml;
    const f = this._splitFile;

    body.innerHTML = `
      <section class="card" style="display:flex;flex-direction:column;gap:14px;">
        <div class="section-header" style="margin-bottom:0;">
          <div class="section-title" style="font-size:1rem;">
            <i data-lucide="scissors"></i>
            <span>แยกดึงเฉพาะหน้าที่ต้องการ หรือลบหน้าส่วนเกินออก</span>
          </div>
          ${f ? `<span class="badge badge-navy">${f.pageCount} หน้า • ${esc(NEXUS.UI.formatBytes(f.size))}</span>` : ''}
        </div>

        <div class="dropzone" id="pdfSplitDropzone">
          <i data-lucide="file-up"></i>
          <div style="font-weight:600;font-size:0.94rem;">
            ${f ? `ไฟล์ปัจจุบัน: ${esc(f.name)} (คลิกหรือลากวางเพื่อเปลี่ยนไฟล์)` : 'คลิกเลือกไฟล์ PDF 1 ไฟล์ หรือลากมาวางที่นี่'}
          </div>
          <div class="text-xs text-muted" style="margin-top:4px;">รองรับระบุช่วงหน้าแบบยืดหยุ่น เช่น 1-3, 5, 8-10</div>
          <input type="file" id="pdfSplitInput" accept="application/pdf,.pdf" class="hidden" />
        </div>

        ${f ? `
          <div style="display:flex;align-items:center;justify-content:space-between;flex-wrap:wrap;gap:10px;">
            <div class="tabs-bar" id="pdfSplitModeTabs">
              <button type="button" class="tab-btn ${this._splitMode === 'extract' ? 'active' : ''}" data-split-mode="extract">
                <i data-lucide="file-output"></i> ดึงเฉพาะหน้าที่ระบุ
              </button>
              <button type="button" class="tab-btn ${this._splitMode === 'remove' ? 'active' : ''}" data-split-mode="remove">
                <i data-lucide="file-minus-2"></i> ลบหน้าที่ระบุออก
              </button>
            </div>

            <button type="button" id="btnPdfSplitClear" class="btn btn-ghost btn-sm" style="color:var(--danger);">
              <i data-lucide="x"></i> ล้างไฟล์
            </button>
          </div>

          <div class="form-group">
            <label for="pdfSplitRangeInput">
              ${this._splitMode === 'extract'
                ? `ระบุเลขหน้าที่ต้องการดึงออกมา (จากทั้งหมด 1 ถึง ${f.pageCount})`
                : `ระบุเลขหน้าที่ต้องการลบทิ้ง (จากทั้งหมด 1 ถึง ${f.pageCount})`}
            </label>
            <input
              type="text"
              id="pdfSplitRangeInput"
              value="${esc(this._splitRange)}"
              placeholder="ตัวอย่าง: 1-3, 5, 7-9"
              autocomplete="off"
            />
          </div>

          <div style="display:flex;flex-wrap:wrap;gap:6px;">
            <button type="button" class="btn btn-outline btn-sm" data-split-preset="first">เฉพาะหน้าแรก (1)</button>
            <button type="button" class="btn btn-outline btn-sm" data-split-preset="half1">ครึ่งแรก (1-${Math.max(1, Math.ceil(f.pageCount / 2))})</button>
            ${f.pageCount > 1 ? `<button type="button" class="btn btn-outline btn-sm" data-split-preset="half2">ครึ่งหลัง (${Math.ceil(f.pageCount / 2) + 1}-${f.pageCount})</button>` : ''}
            <button type="button" class="btn btn-outline btn-sm" data-split-preset="odd">เฉพาะหน้าคี่</button>
            <button type="button" class="btn btn-outline btn-sm" data-split-preset="even">เฉพาะหน้าคู่</button>
            <button type="button" class="btn btn-outline btn-sm" data-split-preset="reverse">กลับลำดับหน้า (${f.pageCount}-1)</button>
          </div>

          <div id="pdfSplitPreviewBox" style="padding:12px 14px;border-radius:var(--radius-sm);background:var(--bg-subtle);border:1px solid var(--border-color);"></div>

          <div class="form-row" style="align-items:end;padding-top:10px;border-top:1px solid var(--border-color);">
            <div class="form-group">
              <label for="pdfSplitOutName">ชื่อไฟล์ผลลัพธ์ (.pdf)</label>
              <input type="text" id="pdfSplitOutName" value="${esc(this._splitOutName || this._makeSplitOutName(f.name))}" />
            </div>

            <div style="display:flex;gap:8px;justify-content:flex-end;flex-wrap:wrap;">
              <button type="button" id="btnPdfSplitPreview" class="btn btn-outline">
                <i data-lucide="eye"></i> พรีวิวแท็บใหม่
              </button>
              <button type="button" id="btnPdfSplitRun" class="btn btn-primary">
                <i data-lucide="download"></i> สร้างและดาวน์โหลด PDF
              </button>
            </div>
          </div>
        ` : ''}
      </section>
    `;

    this._bindSplitEvents(body);
  },

  _bindSplitEvents(body) {
    const dz = body.querySelector('#pdfSplitDropzone');
    const inp = body.querySelector('#pdfSplitInput');

    const handleFile = async (fileList) => {
      if (!this._requirePdfLib()) return;
      const file = Array.from(fileList || []).find(f => f.type === 'application/pdf' || /\.pdf$/i.test(f.name));
      if (!file) return NEXUS.UI.toast('กรุณาเลือกไฟล์นามสกุล .pdf', 'warning');

      try {
        NEXUS.UI.showLoading('กำลังอ่านข้อมูลหน้า PDF...');
        const bytes = new Uint8Array(await file.arrayBuffer());
        const doc = await window.PDFLib.PDFDocument.load(bytes);
        const pageCount = doc.getPageCount();
        this._splitFile = { name: file.name, size: file.size, pageCount, bytes };
        this._splitRange = pageCount > 1 ? `1-${Math.min(3, pageCount)}` : '1';
        this._splitOutName = this._makeSplitOutName(file.name);
        NEXUS.UI.toast(`โหลดไฟล์สำเร็จ (${pageCount} หน้า)`, 'success');
        this.render(this._host);
      } catch (err) {
        NEXUS.UI.toast('ไม่สามารถอ่านไฟล์ PDF นี้ได้ (อาจติดรหัสผ่านหรือไฟล์เสียหาย)', 'error');
      } finally {
        NEXUS.UI.hideLoading();
      }
    };

    this._wireDropzone(dz, inp, handleFile);

    if (!this._splitFile) return;

    const rangeInput = body.querySelector('#pdfSplitRangeInput');
    const outNameEl = body.querySelector('#pdfSplitOutName');
    const previewBox = body.querySelector('#pdfSplitPreviewBox');

    const updateSplitPreview = () => {
      if (!previewBox || !this._splitFile) return;
      const total = this._splitFile.pageCount;
      const parsed = this._parsePageRanges(this._splitRange, total);

      if (parsed.error) {
        previewBox.innerHTML = `<span class="text-xs" style="color:var(--danger);font-weight:600;">⚠️ ${NEXUS.UI.escapeHtml(parsed.error)}</span>`;
        return;
      }

      const finalPages = this._getSplitResultPages(parsed.pages, total, this._splitMode);
      if (finalPages.length === 0) {
        previewBox.innerHTML = `<span class="text-xs" style="color:var(--danger);font-weight:600;">⚠️ ไม่เหลือหน้าเอกสารในไฟล์ผลลัพธ์ กรุณาปรับช่วงหน้าใหม่</span>`;
        return;
      }

      const previewSeq = finalPages.length <= 24
        ? finalPages.join(', ')
        : finalPages.slice(0, 20).join(', ') + ` ... (และอีก ${finalPages.length - 20} หน้า)`;

      previewBox.innerHTML = `
        <div class="text-xs text-muted">
          ไฟล์ผลลัพธ์จะมีทั้งหมด <strong style="color:var(--navy-900);">${finalPages.length} หน้า</strong> (จากต้นฉบับ ${total} หน้า)
        </div>
        <div class="text-xs" style="margin-top:4px;word-break:break-word;">
          ลำดับหน้าที่จะได้: <code>${NEXUS.UI.escapeHtml(previewSeq)}</code>
        </div>
      `;
    };

    body.querySelectorAll('#pdfSplitModeTabs [data-split-mode]').forEach(btn => {
      btn.addEventListener('click', () => {
        this._splitMode = btn.getAttribute('data-split-mode') || 'extract';
        this.render(this._host);
      });
    });

    if (rangeInput) {
      rangeInput.addEventListener('input', () => {
        this._splitRange = rangeInput.value;
        updateSplitPreview();
      });
    }

    if (outNameEl) {
      outNameEl.addEventListener('input', () => {
        this._splitOutName = outNameEl.value;
      });
    }

    body.querySelectorAll('[data-split-preset]').forEach(btn => {
      btn.addEventListener('click', () => {
        const key = btn.getAttribute('data-split-preset');
        const total = this._splitFile.pageCount;
        const half = Math.max(1, Math.ceil(total / 2));
        let expr = '1';

        if (key === 'first') expr = '1';
        else if (key === 'half1') expr = `1-${half}`;
        else if (key === 'half2') expr = `${Math.min(total, half + 1)}-${total}`;
        else if (key === 'odd') {
          const arr = [];
          for (let i = 1; i <= total; i += 2) arr.push(i);
          expr = arr.join(', ');
        } else if (key === 'even') {
          const arr = [];
          for (let i = 2; i <= total; i += 2) arr.push(i);
          expr = arr.length ? arr.join(', ') : '1';
        } else if (key === 'reverse') {
          expr = `${total}-1`;
        }

        this._splitRange = expr;
        if (rangeInput) rangeInput.value = expr;
        updateSplitPreview();
      });
    });

    const btnClear = body.querySelector('#btnPdfSplitClear');
    if (btnClear) {
      btnClear.addEventListener('click', () => {
        this._splitFile = null;
        this._splitRange = '';
        this._splitOutName = '';
        this.render(this._host);
      });
    }

    const runSplit = async (openInTab) => {
      if (!this._requirePdfLib() || !this._splitFile) return;
      const total = this._splitFile.pageCount;
      const parsed = this._parsePageRanges(this._splitRange, total);
      if (parsed.error) return NEXUS.UI.toast(parsed.error, 'error');

      const finalPages = this._getSplitResultPages(parsed.pages, total, this._splitMode);
      if (finalPages.length === 0) return NEXUS.UI.toast('ไม่เหลือหน้าเอกสารให้สร้างไฟล์', 'error');

      const outName = this._ensurePdfExt((outNameEl && outNameEl.value.trim()) || this._makeSplitOutName(this._splitFile.name));

      try {
        NEXUS.UI.showLoading('กำลังแยกหน้าเอกสาร PDF...');
        const src = await window.PDFLib.PDFDocument.load(this._splitFile.bytes);
        const outDoc = await window.PDFLib.PDFDocument.create();
        const indices = finalPages.map(p => p - 1);
        const copied = await outDoc.copyPages(src, indices);
        copied.forEach(p => outDoc.addPage(p));
        const outBytes = await outDoc.save();
        this._outputPdf(outBytes, outName, openInTab);
      } catch (err) {
        NEXUS.UI.toast('แยกหน้า PDF ไม่สำเร็จ: ' + (err.message || err), 'error');
      } finally {
        NEXUS.UI.hideLoading();
      }
    };

    const btnRun = body.querySelector('#btnPdfSplitRun');
    const btnPreview = body.querySelector('#btnPdfSplitPreview');
    if (btnRun) btnRun.addEventListener('click', () => runSplit(false));
    if (btnPreview) btnPreview.addEventListener('click', () => runSplit(true));

    updateSplitPreview();
  },

  /* ==================== 4. แท็บที่ 3: หมุนหน้า PDF (Rotate) ==================== */

  _renderRotateTab(body) {
    const esc = NEXUS.UI.escapeHtml;
    const f = this._rotateFile;
    const changedCount = f ? Object.values(this._rotateAddMap).filter(v => (v % 360) !== 0).length : 0;

    body.innerHTML = `
      <section class="card" style="display:flex;flex-direction:column;gap:14px;">
        <div class="section-header" style="margin-bottom:0;">
          <div class="section-title" style="font-size:1rem;">
            <i data-lucide="rotate-cw"></i>
            <span>หมุนหน้าเอกสาร PDF ที่สแกนเอียงหรือกลับหัว</span>
          </div>
          ${f ? `<span class="badge ${changedCount > 0 ? 'badge-gold' : 'badge-navy'}">${f.pageCount} หน้า • ปรับหมุนแล้ว ${changedCount} หน้า</span>` : ''}
        </div>

        <div class="dropzone" id="pdfRotateDropzone">
          <i data-lucide="file-up"></i>
          <div style="font-weight:600;font-size:0.94rem;">
            ${f ? `ไฟล์ปัจจุบัน: ${esc(f.name)} (คลิกหรือลากวางเพื่อเปลี่ยนไฟล์)` : 'คลิกเลือกไฟล์ PDF 1 ไฟล์ หรือลากมาวางที่นี่'}
          </div>
          <div class="text-xs text-muted" style="margin-top:4px;">เลือกหมุนทั้งหมดพร้อมกัน หรือคลิกหมุนเฉพาะหน้าที่เอียงทีละหน้าได้ทันที</div>
          <input type="file" id="pdfRotateInput" accept="application/pdf,.pdf" class="hidden" />
        </div>

        ${f ? `
          <!-- แถบสั่งหมุนแบบกลุ่มหรือระบุช่วงหน้า -->
          <div style="display:flex;align-items:center;justify-content:space-between;flex-wrap:wrap;gap:10px;padding:12px;border-radius:var(--radius-sm);background:var(--bg-subtle);border:1px solid var(--border-color);">
            <div style="display:flex;align-items:center;gap:8px;flex-wrap:wrap;flex:1;min-width:240px;">
              <input
                type="text"
                id="pdfRotateRangeInput"
                class="form-control"
                style="max-width:220px;"
                value="${esc(this._rotateRangeInput)}"
                placeholder="เว้นว่าง = ทุกหน้า (หรือ 2, 4-6)"
              />
              <button type="button" class="btn btn-outline btn-sm" data-rot-apply="90">
                <i data-lucide="rotate-cw"></i> หมุนขวา 90°
              </button>
              <button type="button" class="btn btn-outline btn-sm" data-rot-apply="270">
                <i data-lucide="rotate-ccw"></i> หมุนซ้าย 90°
              </button>
              <button type="button" class="btn btn-outline btn-sm" data-rot-apply="180">
                กลับหัว 180°
              </button>
            </div>

            <div style="display:flex;gap:6px;">
              <button type="button" id="btnPdfRotateReset" class="btn btn-outline btn-sm">รีเซ็ตมุมหมุน</button>
              <button type="button" id="btnPdfRotateClear" class="btn btn-ghost btn-sm" style="color:var(--danger);">ล้างไฟล์</button>
            </div>
          </div>

          <!-- ตารางคลิกหมุนทีละหน้า (รองรับสูงสุด 80 หน้าแบบการ์ด หากเกินให้ใช้ช่องระบุช่วงหน้าด้านบน) -->
          ${f.pageCount <= 80 ? `
            <div>
              <div class="text-xs text-muted" style="margin-bottom:8px;">
                คลิกที่การ์ดแต่ละหน้าเพื่อหมุนเพิ่มทีละ +90° ตามเข็มนาฬิกา:
              </div>
              <div style="display:grid;grid-template-columns:repeat(auto-fill,minmax(98px,1fr));gap:8px;max-height:320px;overflow-y:auto;padding:2px;">
                ${Array.from({ length: f.pageCount }, (_, idx) => {
                  const added = (this._rotateAddMap[idx] || 0) % 360;
                  const isChanged = added !== 0;
                  return `
                    <button
                      type="button"
                      class="card-interactive"
                      data-rot-page="${idx}"
                      style="display:flex;flex-direction:column;align-items:center;justify-content:center;gap:6px;padding:12px 8px;border-radius:var(--radius-sm);border:1px solid ${isChanged ? 'var(--gold-500)' : 'var(--border-color)'};background:${isChanged ? 'var(--gold-50)' : 'var(--bg-surface)'};"
                    >
                      <div style="width:32px;height:40px;border:2px solid ${isChanged ? 'var(--gold-600)' : 'var(--navy-700)'};border-radius:5px;display:flex;align-items:center;justify-content:center;font-size:0.75rem;font-weight:700;transform:rotate(${added}deg);transition:transform 0.2s ease;">
                        A
                      </div>
                      <div style="font-size:0.8rem;font-weight:600;">หน้า ${idx + 1}</div>
                      <span class="badge ${isChanged ? 'badge-gold' : 'badge-muted'}" style="font-size:0.7rem;">
                        ${isChanged ? '+' + added + '°' : 'ปกติ'}
                      </span>
                    </button>
                  `;
                }).join('')}
              </div>
            </div>
          ` : `
            <p class="text-xs text-muted">
              เอกสารนี้มีทั้งหมด ${f.pageCount} หน้า — กรุณาระบุเลขหน้าในช่องด้านบน (เช่น <code>2, 5-10</code>) หรือเว้นว่างเพื่อหมุนทุกหน้า
            </p>
          `}

          <div class="form-row" style="align-items:end;padding-top:10px;border-top:1px solid var(--border-color);">
            <div class="form-group">
              <label for="pdfRotateOutName">ชื่อไฟล์ผลลัพธ์ (.pdf)</label>
              <input type="text" id="pdfRotateOutName" value="${esc(this._rotateOutName || this._makeRotateOutName(f.name))}" />
            </div>

            <div style="display:flex;gap:8px;justify-content:flex-end;flex-wrap:wrap;">
              <button type="button" id="btnPdfRotatePreview" class="btn btn-outline">
                <i data-lucide="eye"></i> พรีวิวแท็บใหม่
              </button>
              <button type="button" id="btnPdfRotateRun" class="btn btn-primary">
                <i data-lucide="download"></i> บันทึกและดาวน์โหลด PDF
              </button>
            </div>
          </div>
        ` : ''}
      </section>
    `;

    this._bindRotateEvents(body);
  },

  _bindRotateEvents(body) {
    const dz = body.querySelector('#pdfRotateDropzone');
    const inp = body.querySelector('#pdfRotateInput');

    const handleFile = async (fileList) => {
      if (!this._requirePdfLib()) return;
      const file = Array.from(fileList || []).find(f => f.type === 'application/pdf' || /\.pdf$/i.test(f.name));
      if (!file) return NEXUS.UI.toast('กรุณาเลือกไฟล์นามสกุล .pdf', 'warning');

      try {
        NEXUS.UI.showLoading('กำลังอ่านข้อมูลหน้า PDF...');
        const bytes = new Uint8Array(await file.arrayBuffer());
        const doc = await window.PDFLib.PDFDocument.load(bytes);
        const pageCount = doc.getPageCount();
        this._rotateFile = { name: file.name, size: file.size, pageCount, bytes };
        this._rotateAddMap = {};
        this._rotateRangeInput = '';
        this._rotateOutName = this._makeRotateOutName(file.name);
        NEXUS.UI.toast(`โหลดไฟล์สำเร็จ (${pageCount} หน้า)`, 'success');
        this.render(this._host);
      } catch (err) {
        NEXUS.UI.toast('ไม่สามารถอ่านไฟล์ PDF นี้ได้ (อาจติดรหัสผ่านหรือไฟล์เสียหาย)', 'error');
      } finally {
        NEXUS.UI.hideLoading();
      }
    };

    this._wireDropzone(dz, inp, handleFile);

    if (!this._rotateFile) return;

    const rangeEl = body.querySelector('#pdfRotateRangeInput');
    const outNameEl = body.querySelector('#pdfRotateOutName');

    if (rangeEl) {
      rangeEl.addEventListener('input', () => {
        this._rotateRangeInput = rangeEl.value;
      });
    }
    if (outNameEl) {
      outNameEl.addEventListener('input', () => {
        this._rotateOutName = outNameEl.value;
      });
    }

    body.querySelectorAll('[data-rot-apply]').forEach(btn => {
      btn.addEventListener('click', () => {
        const delta = Number(btn.getAttribute('data-rot-apply') || 90);
        const total = this._rotateFile.pageCount;
        let targetIndices = [];

        const expr = String(this._rotateRangeInput || '').trim();
        if (!expr) {
          for (let i = 0; i < total; i++) targetIndices.push(i);
        } else {
          const parsed = this._parsePageRanges(expr, total);
          if (parsed.error) return NEXUS.UI.toast(parsed.error, 'error');
          targetIndices = Array.from(new Set(parsed.pages.map(p => p - 1)));
        }

        targetIndices.forEach(idx => {
          this._rotateAddMap[idx] = ((this._rotateAddMap[idx] || 0) + delta) % 360;
        });
        this.render(this._host);
      });
    });

    body.querySelectorAll('[data-rot-page]').forEach(btn => {
      btn.addEventListener('click', () => {
        const idx = Number(btn.getAttribute('data-rot-page'));
        this._rotateAddMap[idx] = ((this._rotateAddMap[idx] || 0) + 90) % 360;
        this.render(this._host);
      });
    });

    const btnReset = body.querySelector('#btnPdfRotateReset');
    if (btnReset) {
      btnReset.addEventListener('click', () => {
        this._rotateAddMap = {};
        this.render(this._host);
      });
    }

    const btnClear = body.querySelector('#btnPdfRotateClear');
    if (btnClear) {
      btnClear.addEventListener('click', () => {
        this._rotateFile = null;
        this._rotateAddMap = {};
        this._rotateRangeInput = '';
        this._rotateOutName = '';
        this.render(this._host);
      });
    }

    const runRotate = async (openInTab) => {
      if (!this._requirePdfLib() || !this._rotateFile) return;
      const outName = this._ensurePdfExt((outNameEl && outNameEl.value.trim()) || this._makeRotateOutName(this._rotateFile.name));

      try {
        NEXUS.UI.showLoading('กำลังบันทึกมุมหมุนหน้า PDF...');
        const doc = await window.PDFLib.PDFDocument.load(this._rotateFile.bytes);
        const pages = doc.getPages();
        const degFn = window.PDFLib.degrees;

        pages.forEach((page, idx) => {
          const add = (this._rotateAddMap[idx] || 0) % 360;
          if (add !== 0) {
            const current = page.getRotation().angle || 0;
            page.setRotation(degFn((current + add) % 360));
          }
        });

        const outBytes = await doc.save();
        this._outputPdf(outBytes, outName, openInTab);
      } catch (err) {
        NEXUS.UI.toast('หมุนหน้า PDF ไม่สำเร็จ: ' + (err.message || err), 'error');
      } finally {
        NEXUS.UI.hideLoading();
      }
    };

    const btnRun = body.querySelector('#btnPdfRotateRun');
    const btnPreview = body.querySelector('#btnPdfRotatePreview');
    if (btnRun) btnRun.addEventListener('click', () => runRotate(false));
    if (btnPreview) btnPreview.addEventListener('click', () => runRotate(true));
  },

  /* ==================== 5. Helpers ==================== */

  _requirePdfLib() {
    if (window.PDFLib && window.PDFLib.PDFDocument) return true;
    NEXUS.UI.toast('ไม่พบไลบรารี pdf-lib กรุณาเพิ่มแท็กสคริปต์ pdf-lib ใน index.html ก่อนใช้งาน', 'error');
    return false;
  },

  _wireDropzone(dz, inp, onFiles) {
    if (!dz || !inp) return;
    dz.addEventListener('click', () => inp.click());
    inp.addEventListener('change', (e) => {
      if (e.target.files && e.target.files.length > 0) onFiles(e.target.files);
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
      if (e.dataTransfer.files && e.dataTransfer.files.length > 0) onFiles(e.dataTransfer.files);
    });
  },

  _parsePageRanges(expr, maxPage) {
    const raw = String(expr || '').trim();
    if (!raw) return { pages: [], error: 'กรุณาระบุเลขหน้าหรือช่วงหน้า เช่น 1-3, 5' };

    const tokens = raw.split(',').map(s => s.trim()).filter(Boolean);
    const pages = [];

    for (const token of tokens) {
      if (/^\d+$/.test(token)) {
        const n = Number(token);
        if (n < 1 || n > maxPage) {
          return { pages: [], error: `เลขหน้า ${n} อยู่นอกช่วงของเอกสาร (1–${maxPage})` };
        }
        pages.push(n);
      } else if (/^\d+\s*-\s*\d+$/.test(token)) {
        const [aStr, bStr] = token.split('-').map(s => s.trim());
        const a = Number(aStr);
        const b = Number(bStr);
        if (a < 1 || a > maxPage || b < 1 || b > maxPage) {
          return { pages: [], error: `ช่วงหน้า ${token} อยู่นอกช่วงของเอกสาร (1–${maxPage})` };
        }
        const step = a <= b ? 1 : -1;
        for (let i = a; step > 0 ? i <= b : i >= b; i += step) {
          pages.push(i);
        }
      } else {
        return { pages: [], error: `รูปแบบช่วงหน้าไม่ถูกต้อง: "${token}" (ใช้ตัวเลขหรือขีด เช่น 1-3, 5)` };
      }
    }

    return { pages, error: '' };
  },

  _getSplitResultPages(selectedPages, totalPages, mode) {
    if (mode === 'remove') {
      const rmSet = new Set(selectedPages);
      const keep = [];
      for (let i = 1; i <= totalPages; i++) {
        if (!rmSet.has(i)) keep.push(i);
      }
      return keep;
    }
    return selectedPages;
  },

  _outputPdf(uint8Array, filename, openInTab) {
    const blob = new Blob([uint8Array], { type: 'application/pdf' });
    const url = URL.createObjectURL(blob);

    if (openInTab) {
      window.open(url, '_blank', 'noopener');
      NEXUS.UI.toast('เปิดพรีวิวไฟล์ PDF ในแท็บใหม่แล้ว', 'success');
      setTimeout(() => URL.revokeObjectURL(url), 60000);
    } else {
      const a = document.createElement('a');
      a.href = url;
      a.download = filename;
      a.click();
      NEXUS.UI.toast(`ดาวน์โหลด ${filename} เรียบร้อยแล้ว`, 'success');
      setTimeout(() => URL.revokeObjectURL(url), 5000);
    }
  },

  _ensurePdfExt(name) {
    const clean = String(name || 'document.pdf').trim();
    return /\.pdf$/i.test(clean) ? clean : clean + '.pdf';
  },

  _makeThaiDateStamp() {
    const now = new Date();
    const y = now.getFullYear() + 543;
    const m = String(now.getMonth() + 1).padStart(2, '0');
    const d = String(now.getDate()).padStart(2, '0');
    return `${y}${m}${d}`;
  },

  _makeSplitOutName(origName) {
    const base = String(origName || 'document').replace(/\.pdf$/i, '');
    return `${base}_แยกหน้า.pdf`;
  },

  _makeRotateOutName(origName) {
    const base = String(origName || 'document').replace(/\.pdf$/i, '');
    return `${base}_หมุนหน้า.pdf`;
  }
};
