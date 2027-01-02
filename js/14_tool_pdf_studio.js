/**
 * js/14_tool_pdf_studio.js (v2.0 — Visual Page Organizer + Merge + Split ZIP + Rotate)
 * เครื่องมือแยก: Quick PDF Studio บนเบราว์เซอร์ 100% ไม่อัปโหลดเอกสารออกนอกเครื่อง
 * ใช้ PDF.js (window.pdfjsLib) แสดงภาพตัวอย่างทุกหน้าแบบ Lazy Viewport + pdf-lib ประกอบไฟล์ Lossless + JSZip แพ็กแยกไฟล์
 */
window.NEXUS = window.NEXUS || {};
window.NEXUS.TOOLS = window.NEXUS.TOOLS || {};

NEXUS.TOOLS.pdf_studio = {
  _host: null,
  _activeTab: 'split', // 'merge' | 'split' (Visual Organizer) | 'rotate'
  PDFJS_WORKER_URL: 'https://cdn.jsdelivr.net/npm/pdfjs-dist@3.11.174/build/pdf.worker.min.js',

  // State: รวมไฟล์ PDF
  _mergeFiles: [],     // [{ id, name, size, pageCount, bytes: Uint8Array }]
  _mergeOutName: '',

  // State: Visual Page Organizer (แยก / ลบ / สลับ / หมุนหน้าแบบเห็นภาพทุกหน้า)
  _splitFile: null,      // { name, size, pageCount, bytes: Uint8Array, baseAngles: number[] }
  _splitOutName: '',
  _orgPages: [],         // [{ uid, origIndex0, origPageNum, deleted, rotateAdd, splitAfter }]
  _orgUndoStack: [],
  _orgRedoStack: [],
  _orgHideDeleted: false,
  _orgQuickRange: '',
  _orgPdfDoc: null,      // PDF.js document proxy
  _orgThumbCache: {},    // { [origPageNum]: dataUrl }
  _orgThumbPending: {},  // { [origPageNum]: Promise }
  _orgObserver: null,
  _orgDragIdx: -1,
  _orgZoomIdx: -1,

  // State: หมุนหน้า PDF (โหมดด่วน)
  _rotateFile: null,   // { name, size, pageCount, baseAngles: number[], bytes: Uint8Array }
  _rotateAddMap: {},   // { [pageIdx0]: 0 | 90 | 180 | 270 }
  _rotateRangeInput: '',
  _rotateOutName: '',

  /* ==================== 0. Scoped Styles สำหรับ Visual Page Organizer ==================== */

  _injectStyles() {
    if (document.getElementById('nexusPdfOrgStyles')) return;
    const style = document.createElement('style');
    style.id = 'nexusPdfOrgStyles';
    style.textContent = `
      .pdf-org-toolbar {
        display: flex; flex-wrap: wrap; align-items: center; gap: 8px;
        padding: 10px 12px; border-radius: 12px;
        background: var(--bg-soft, #f8fafc); border: 1px solid var(--border-color, #e2e8f0);
      }
      .pdf-org-grid {
        display: grid;
        grid-template-columns: repeat(auto-fill, minmax(172px, 1fr));
        gap: 14px;
        padding: 4px 2px;
      }
      @media (max-width: 520px) {
        .pdf-org-grid { grid-template-columns: repeat(2, minmax(0, 1fr)); gap: 10px; }
      }
      .pdf-org-card {
        position: relative; display: flex; flex-direction: column;
        border-radius: 12px; border: 2px solid var(--border-color, #e2e8f0);
        background: var(--bg-card, #ffffff); overflow: visible;
        transition: transform .15s ease, border-color .15s ease, box-shadow .15s ease, opacity .15s ease;
        user-select: none;
      }
      .pdf-org-card:hover { border-color: var(--navy-600, #1d3d78); box-shadow: 0 6px 18px rgba(15,37,68,.10); }
      .pdf-org-card.is-deleted { opacity: .48; border-color: var(--danger, #dc2626); border-style: dashed; }
      .pdf-org-card.is-dragging { opacity: .4; transform: scale(.97); }
      .pdf-org-card.is-drop-target { border-color: #d97706; box-shadow: 0 0 0 3px rgba(217,119,6,.25); }
      .pdf-org-card.has-split-after::after {
        content: '✂ แบ่งไฟล์';
        position: absolute; top: 50%; right: -14px; transform: translateY(-50%);
        z-index: 5; font-size: 0.65rem; font-weight: 700; white-space: nowrap;
        background: #d97706; color: #fff; padding: 3px 6px; border-radius: 999px;
        box-shadow: 0 2px 8px rgba(217,119,6,.4); pointer-events: none;
      }
      .pdf-org-head {
        display: flex; align-items: center; justify-content: space-between; gap: 4px;
        padding: 6px 8px; border-bottom: 1px solid var(--border-color, #e2e8f0);
        font-size: 0.74rem; font-weight: 700;
      }
      .pdf-org-part-pill {
        font-size: 0.65rem; font-weight: 700; padding: 2px 6px; border-radius: 999px;
        background: rgba(15,37,68,.10); color: var(--navy-700, #0f2544);
      }
      .pdf-org-stage {
        position: relative; width: 100%; aspect-ratio: 1 / 1.38;
        display: flex; align-items: center; justify-content: center;
        background: var(--bg-soft, #f1f5f9); overflow: hidden; cursor: zoom-in;
        padding: 6px;
      }
      .pdf-org-stage img {
        max-width: 100%; max-height: 100%; object-fit: contain;
        border-radius: 4px; box-shadow: 0 2px 8px rgba(0,0,0,.14);
        transition: transform .18s ease;
        background: #ffffff;
      }
      .pdf-org-skeleton {
        display: flex; flex-direction: column; align-items: center; justify-content: center;
        gap: 6px; color: var(--text-muted, #64748b); font-size: 0.72rem; text-align: center;
      }
      .pdf-org-del-stamp {
        position: absolute; inset: 0; display: flex; align-items: center; justify-content: center;
        background: rgba(220,38,38,.12); pointer-events: none;
      }
      .pdf-org-del-stamp span {
        background: #dc2626; color: #fff; font-size: 0.72rem; font-weight: 700;
        padding: 3px 10px; border-radius: 999px; transform: rotate(-10deg);
      }
      .pdf-org-rot-badge {
        position: absolute; bottom: 6px; right: 6px;
        background: rgba(15,37,68,.85); color: #fbbf24;
        font-size: 0.66rem; font-weight: 700; padding: 2px 6px; border-radius: 999px;
      }
      .pdf-org-actions {
        display: flex; align-items: center; justify-content: space-between; gap: 3px;
        padding: 6px 6px; border-top: 1px solid var(--border-color, #e2e8f0);
      }
      .pdf-org-act-btn {
        border: 1px solid var(--border-color, #cbd5e1); background: var(--bg-card, #fff);
        color: var(--text-main, #1e293b); border-radius: 7px;
        padding: 4px 6px; font-size: 0.72rem; cursor: pointer;
        display: inline-flex; align-items: center; justify-content: center; gap: 2px;
        min-width: 26px; height: 26px;
      }
      .pdf-org-act-btn:hover { background: var(--bg-soft, #f1f5f9); border-color: var(--navy-600, #1d3d78); }
      .pdf-org-act-btn.is-active { background: #fef3c7; border-color: #d97706; color: #b45309; }
      .pdf-org-act-btn.is-danger { color: #dc2626; border-color: #fca5a5; }
      .pdf-org-act-btn.is-danger:hover { background: #fef2f2; }
      .pdf-org-act-btn:disabled { opacity: .35; cursor: not-allowed; }
      .pdf-zoom-backdrop {
        position: fixed; inset: 0; z-index: 9999;
        background: rgba(8, 16, 34, 0.84); backdrop-filter: blur(4px);
        display: flex; flex-direction: column; align-items: center; justify-content: center;
        padding: 16px;
      }
      .pdf-zoom-shell {
        width: min(940px, 100%); max-height: 92vh;
        display: flex; flex-direction: column;
        background: var(--bg-card, #fff); border-radius: 14px; overflow: hidden;
        box-shadow: 0 24px 60px rgba(0,0,0,.45);
      }
      .pdf-zoom-bar {
        display: flex; align-items: center; justify-content: space-between; flex-wrap: wrap; gap: 8px;
        padding: 10px 14px; border-bottom: 1px solid var(--border-color, #e2e8f0);
      }
      .pdf-zoom-body {
        flex: 1; overflow: auto; display: flex; align-items: center; justify-content: center;
        background: #0f172a; padding: 16px; min-height: 320px;
      }
      .pdf-zoom-body canvas {
        max-width: 100%; height: auto; border-radius: 4px;
        box-shadow: 0 10px 30px rgba(0,0,0,.5); background: #fff;
      }
      [data-theme="dark"] .pdf-org-part-pill { background: rgba(251,191,36,.16); color: #fbbf24; }
    `;
    document.head.appendChild(style);
  },

  /* ==================== 1. Render หลัก ==================== */

  render(container) {
    this._host = container || document.getElementById('toolWorkspaceHost');
    if (!this._host) return;
    this._injectStyles();

    const hasLib = Boolean(window.PDFLib && window.PDFLib.PDFDocument);
    const keepCount = this._orgPages.filter(p => !p.deleted).length;

    this._host.innerHTML = `
      ${!hasLib ? `
        <div class="card" style="margin-bottom:14px;border-left:4px solid var(--danger);background:var(--maroon-50);">
          <p class="text-sm" style="color:var(--danger);font-weight:600;margin-bottom:4px;">
            ⚠️ ยังไม่พบไลบรารี pdf-lib ในหน้าเว็บ
          </p>
          <p class="text-xs text-muted">
            กรุณาตรวจสอบการเชื่อมต่ออินเทอร์เน็ตแล้วรีเฟรชหน้า (Ctrl+Shift+R)
          </p>
        </div>
      ` : ''}

      <div class="card" style="padding:12px 14px;margin-bottom:16px;">
        <div style="display:flex;align-items:center;justify-content:space-between;flex-wrap:wrap;gap:10px;">
          <div class="tabs-bar" id="pdfStudioTabs">
            <button type="button" class="tab-btn ${this._activeTab === 'split' ? 'active' : ''}" data-pdf-tab="split">
              <i data-lucide="layout-grid"></i> จัดการ / แยกหน้า (Visual)${this._splitFile ? ` (${keepCount}/${this._orgPages.length})` : ''}
            </button>
            <button type="button" class="tab-btn ${this._activeTab === 'merge' ? 'active' : ''}" data-pdf-tab="merge">
              <i data-lucide="files"></i> รวมไฟล์ PDF (${this._mergeFiles.length})
            </button>
            <button type="button" class="tab-btn ${this._activeTab === 'rotate' ? 'active' : ''}" data-pdf-tab="rotate">
              <i data-lucide="rotate-cw"></i> หมุนหน้าด่วน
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
        this._activeTab = btn.getAttribute('data-pdf-tab') || 'split';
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


  /* ==================== 3. แท็บที่ 2: Visual Page Organizer (แยก / ลบ / สลับ / หมุน / ซูม) ==================== */

  _orgSnapshot() {
    return this._orgPages.map(p => ({
      uid: p.uid,
      origIndex0: p.origIndex0,
      origPageNum: p.origPageNum,
      deleted: Boolean(p.deleted),
      rotateAdd: Number(p.rotateAdd || 0),
      splitAfter: Boolean(p.splitAfter)
    }));
  },

  _orgPushUndo() {
    this._orgUndoStack.push(this._orgSnapshot());
    if (this._orgUndoStack.length > 40) this._orgUndoStack.shift();
    this._orgRedoStack = [];
  },

  _orgUndo() {
    if (!this._orgUndoStack.length) return;
    this._orgRedoStack.push(this._orgSnapshot());
    this._orgPages = this._orgUndoStack.pop();
    this.render(this._host);
  },

  _orgRedo() {
    if (!this._orgRedoStack.length) return;
    this._orgUndoStack.push(this._orgSnapshot());
    this._orgPages = this._orgRedoStack.pop();
    this.render(this._host);
  },

  _computeOrgParts() {
    // แบ่งกลุ่มหน้าที่ยังไม่ถูกลบตามจุดตัด splitAfter (✂️)
    const parts = [];
    let current = [];
    for (let i = 0; i < this._orgPages.length; i++) {
      const p = this._orgPages[i];
      if (!p.deleted) current.push(p);
      if (p.splitAfter && current.length > 0) {
        parts.push(current);
        current = [];
      }
    }
    if (current.length > 0) parts.push(current);
    return parts;
  },

  _getPartIndexByUid() {
    const map = {};
    const parts = this._computeOrgParts();
    parts.forEach((group, idx) => {
      group.forEach(p => { map[p.uid] = idx + 1; });
    });
    return { map, totalParts: parts.length };
  },

  _disconnectOrgObserver() {
    if (this._orgObserver) {
      try { this._orgObserver.disconnect(); } catch (e) {}
      this._orgObserver = null;
    }
  },

  async _initPdfJsDoc(bytes) {
    this._orgPdfDoc = null;
    this._orgThumbCache = {};
    this._orgThumbPending = {};

    if (!window.pdfjsLib || typeof window.pdfjsLib.getDocument !== 'function') {
      return null;
    }
    try {
      if (window.pdfjsLib.GlobalWorkerOptions) {
        window.pdfjsLib.GlobalWorkerOptions.workerSrc = this.PDFJS_WORKER_URL;
      }
      // ส่งสำเนา Uint8Array ให้ PDF.js เพื่อไม่ให้ worker detach buffer ต้นฉบับที่ใช้กับ pdf-lib
      const copyBytes = new Uint8Array(bytes.length);
      copyBytes.set(bytes);
      const task = window.pdfjsLib.getDocument({ data: copyBytes });
      this._orgPdfDoc = await task.promise;
      return this._orgPdfDoc;
    } catch (err) {
      this._orgPdfDoc = null;
      return null;
    }
  },

  async _renderThumbDataUrl(origPageNum) {
    if (this._orgThumbCache[origPageNum]) return this._orgThumbCache[origPageNum];
    if (!this._orgPdfDoc) return '';
    if (this._orgThumbPending[origPageNum]) return this._orgThumbPending[origPageNum];

    const p = (async () => {
      try {
        const page = await this._orgPdfDoc.getPage(origPageNum);
        const vp1 = page.getViewport({ scale: 1 });
        const targetW = 300;
        const scale = Math.min(1.5, Math.max(0.35, targetW / Math.max(1, vp1.width)));
        const vp = page.getViewport({ scale });
        const canvas = document.createElement('canvas');
        canvas.width = Math.max(1, Math.round(vp.width));
        canvas.height = Math.max(1, Math.round(vp.height));
        const ctx = canvas.getContext('2d', { alpha: false });
        ctx.fillStyle = '#ffffff';
        ctx.fillRect(0, 0, canvas.width, canvas.height);
        await page.render({ canvasContext: ctx, viewport: vp }).promise;
        const url = canvas.toDataURL('image/jpeg', 0.84);
        this._orgThumbCache[origPageNum] = url;
        return url;
      } catch (e) {
        return '';
      } finally {
        delete this._orgThumbPending[origPageNum];
      }
    })();

    this._orgThumbPending[origPageNum] = p;
    return p;
  },

  _mountOrgThumbObserver(gridEl) {
    this._disconnectOrgObserver();
    if (!gridEl || !this._orgPdfDoc) return;

    const loadStage = async (stage) => {
      const pageNum = Number(stage.getAttribute('data-orig-page'));
      const rot = Number(stage.getAttribute('data-rot') || 0);
      if (!pageNum || stage.dataset.thumbLoaded === '1') return;
      stage.dataset.thumbLoaded = '1';
      const url = await this._renderThumbDataUrl(pageNum);
      if (!url || !stage.isConnected) return;
      const img = document.createElement('img');
      img.src = url;
      img.alt = `หน้า ${pageNum}`;
      img.draggable = false;
      if (rot) img.style.transform = `rotate(${rot}deg)`;
      const sk = stage.querySelector('.pdf-org-skeleton');
      if (sk) sk.replaceWith(img);
      else stage.prepend(img);
    };

    const stages = Array.from(gridEl.querySelectorAll('.pdf-org-stage[data-orig-page]'));
    if (typeof IntersectionObserver === 'function') {
      this._orgObserver = new IntersectionObserver((entries) => {
        entries.forEach(en => {
          if (en.isIntersecting) {
            this._orgObserver && this._orgObserver.unobserve(en.target);
            loadStage(en.target);
          }
        });
      }, { rootMargin: '260px 0px' });
      stages.forEach(st => this._orgObserver.observe(st));
    } else {
      stages.forEach(st => loadStage(st));
    }
  },

  async _loadSplitFile(fileList) {
    if (!this._requirePdfLib()) return;
    const f = Array.from(fileList || []).find(x =>
      x.type === 'application/pdf' || /\.pdf$/i.test(x.name)
    );
    if (!f) {
      NEXUS.UI.toast('กรุณาเลือกไฟล์นามสกุล .pdf', 'warning');
      return;
    }

    NEXUS.UI.showLoading('กำลังเปิดเอกสารและเตรียมภาพตัวอย่างทุกหน้า...');
    try {
      const buf = await f.arrayBuffer();
      const bytes = new Uint8Array(buf);
      const doc = await window.PDFLib.PDFDocument.load(bytes, { ignoreEncryption: true });
      const count = doc.getPageCount();
      const baseAngles = doc.getPages().map(pg => {
        try { return Number(pg.getRotation().angle || 0); } catch (e) { return 0; }
      });

      this._splitFile = { name: f.name, size: f.size, pageCount: count, bytes, baseAngles };
      this._splitOutName = this._makeSplitOutName(f.name);
      this._orgPages = Array.from({ length: count }, (_, idx) => ({
        uid: `pg_${idx + 1}_${Date.now()}`,
        origIndex0: idx,
        origPageNum: idx + 1,
        deleted: false,
        rotateAdd: 0,
        splitAfter: false
      }));
      this._orgUndoStack = [];
      this._orgRedoStack = [];
      this._orgHideDeleted = false;
      this._orgQuickRange = '';

      await this._initPdfJsDoc(bytes);
      NEXUS.UI.toast(`โหลด "${f.name}" (${count} หน้า) เรียบร้อยแล้ว`, 'success');
    } catch (err) {
      NEXUS.UI.toast(`อ่านไฟล์ไม่สำเร็จ: ${err.message || err}`, 'error');
    } finally {
      NEXUS.UI.hideLoading();
      this.render(this._host);
    }
  },

  _renderSplitTab(body) {
    const esc = NEXUS.UI.escapeHtml;
    const f = this._splitFile;
    const keepCount = this._orgPages.filter(p => !p.deleted).length;
    const delCount = this._orgPages.length - keepCount;
    const { map: partMap, totalParts } = this._getPartIndexByUid();
    const hasSplitMarkers = this._orgPages.some(p => p.splitAfter);
    const hasPdfJs = Boolean(this._orgPdfDoc);

    body.innerHTML = `
      <section class="card" style="display:flex;flex-direction:column;gap:14px;">
        <div class="section-header" style="margin-bottom:0;flex-wrap:wrap;gap:8px;">
          <div class="section-title" style="font-size:1rem;">
            <i data-lucide="layout-grid"></i>
            <span>จัดการหน้า PDF แบบเห็นภาพจริง (แยก / ลบ / สลับ / หมุน)</span>
          </div>
          ${f ? `
            <div style="display:flex;align-items:center;gap:6px;flex-wrap:wrap;">
              <span class="badge badge-navy">${esc(f.name)} (${esc(NEXUS.UI.formatBytes(f.size))})</span>
              <span class="badge badge-success">เก็บไว้ ${keepCount} หน้า</span>
              ${delCount > 0 ? `<span class="badge badge-danger">ลบออก ${delCount} หน้า</span>` : ''}
              ${totalParts > 1 ? `<span class="badge badge-gold">แบ่ง ${totalParts} ไฟล์ย่อย</span>` : ''}
            </div>
          ` : ''}
        </div>

        ${!f ? `
          <div class="dropzone" id="pdfSplitDropzone">
            <i data-lucide="file-up"></i>
            <div style="font-weight:600;font-size:0.95rem;">คลิกเลือกไฟล์ PDF หรือลากไฟล์มาวางที่นี่</div>
            <div class="text-xs text-muted" style="margin-top:4px;">
              แสดงรูปตัวอย่างครบทุกหน้าทันที — คลิกลบหน้าเสีย ลากสลับลำดับ หมุนหน้าเอียง ซูมอ่านละเอียด หรือกด ✂️ แบ่งหลายไฟล์เป็น ZIP ได้ในหน้าเดียว
            </div>
            <input type="file" id="pdfSplitInput" accept="application/pdf,.pdf" class="hidden" />
          </div>
        ` : `
          <div style="display:flex;align-items:center;justify-content:space-between;flex-wrap:wrap;gap:8px;">
            <div style="display:flex;flex-wrap:wrap;gap:6px;align-items:center;">
              <button type="button" class="btn btn-outline btn-sm" id="btnOrgUndo" ${this._orgUndoStack.length ? '' : 'disabled'} title="ย้อนกลับ (Undo)">
                <i data-lucide="undo-2"></i> ย้อนกลับ
              </button>
              <button type="button" class="btn btn-outline btn-sm" id="btnOrgRedo" ${this._orgRedoStack.length ? '' : 'disabled'} title="ทำซ้ำ (Redo)">
                <i data-lucide="redo-2"></i> ทำซ้ำ
              </button>
              <button type="button" class="btn btn-outline btn-sm" id="btnOrgReverse" title="กลับลำดับหน้าจากหลังมาหน้า">
                <i data-lucide="arrow-up-down"></i> เรียงย้อนกลับ
              </button>
              <button type="button" class="btn btn-outline btn-sm" id="btnOrgRotateAll" title="หมุนทุกหน้าที่เก็บไว้ +90°">
                <i data-lucide="rotate-cw"></i> หมุนทั้งหมด +90°
              </button>
              ${delCount > 0 ? `
                <button type="button" class="btn btn-outline btn-sm" id="btnOrgRestoreAll">
                  <i data-lucide="rotate-ccw"></i> กู้คืนทั้งหมด (${delCount})
                </button>
                <button type="button" class="btn btn-ghost btn-sm" id="btnOrgToggleDeleted">
                  ${this._orgHideDeleted ? 'แสดงหน้าที่ลบ' : 'ซ่อนหน้าที่ลบ'}
                </button>
              ` : ''}
              ${hasSplitMarkers ? `
                <button type="button" class="btn btn-ghost btn-sm" id="btnOrgClearSplits">
                  ล้างจุดตัด ✂️
                </button>
              ` : ''}
            </div>

            <div style="display:flex;gap:6px;align-items:center;">
              <button type="button" class="btn btn-ghost btn-sm" id="btnOrgReset">
                <i data-lucide="refresh-cw"></i> คืนค่าต้นฉบับ
              </button>
              <button type="button" class="btn btn-outline btn-sm" id="btnSplitChangeFile">
                <i data-lucide="folder-open"></i> เปลี่ยนไฟล์
              </button>
              <input type="file" id="pdfSplitChangeInput" accept="application/pdf,.pdf" class="hidden" />
            </div>
          </div>

          <!-- แถบเลือกช่วงหน้าด่วน (Range Helper) -->
          <div class="pdf-org-toolbar">
            <span class="text-xs" style="font-weight:700;color:var(--navy-700);">เลือกช่วงหน้าด่วน:</span>
            <input type="text" id="orgRangeInput" class="input" style="max-width:210px;padding:6px 10px;font-size:0.82rem;"
              placeholder="เช่น 1-3, 5, 8-10" value="${esc(this._orgQuickRange)}" />
            <button type="button" class="btn btn-outline btn-sm" id="btnOrgKeepRange">เก็บเฉพาะช่วงนี้</button>
            <button type="button" class="btn btn-outline btn-sm" id="btnOrgDelRange" style="color:var(--danger);">ลบช่วงนี้</button>
            <button type="button" class="btn btn-ghost btn-sm" id="btnOrgKeepOdd">เก็บหน้าคี่</button>
            <button type="button" class="btn btn-ghost btn-sm" id="btnOrgKeepEven">เก็บหน้าคู่</button>
            <span class="text-xs text-muted" style="margin-left:auto;">
              💡 แตะภาพเพื่อซูมอ่าน • ลากการ์ดหรือกด ◀ ▶ เพื่อสลับหน้า • กด ✂️ เพื่อแบ่งไฟล์
            </span>
          </div>

          ${!hasPdfJs ? `
            <div class="text-xs" style="padding:8px 12px;border-radius:8px;background:#fef3c7;color:#92400e;">
              ⚠️ โหมดประหยัด (ไม่พบ PDF.js): ยังสามารถสลับ ลบ หมุน และแยกหน้าได้ตามปกติ แต่จะไม่แสดงภาพตัวอย่าง
            </div>
          ` : ''}

          <!-- กระดานการ์ดทุกหน้า (Visual Page Grid) -->
          <div class="pdf-org-grid" id="pdfOrgGrid">
            ${this._orgPages.map((pg, idx) => {
              if (this._orgHideDeleted && pg.deleted) return '';
              const cachedUrl = this._orgThumbCache[pg.origPageNum] || '';
              const partNo = partMap[pg.uid];
              const rotStyle = pg.rotateAdd ? `style="transform:rotate(${pg.rotateAdd}deg)"` : '';
              return `
                <article
                  class="pdf-org-card ${pg.deleted ? 'is-deleted' : ''} ${pg.splitAfter ? 'has-split-after' : ''}"
                  draggable="true"
                  data-org-idx="${idx}"
                >
                  <div class="pdf-org-head">
                    <span>#${idx + 1} <span class="text-muted" style="font-weight:500;">(เดิม ${pg.origPageNum})</span></span>
                    ${!pg.deleted && totalParts > 1 && partNo ? `<span class="pdf-org-part-pill">ชุด ${partNo}</span>` : ''}
                  </div>

                  <div class="pdf-org-stage" data-orig-page="${pg.origPageNum}" data-rot="${pg.rotateAdd}" data-zoom-idx="${idx}" title="คลิกเพื่อขยายดูหน้าเต็ม">
                    ${cachedUrl ? `
                      <img src="${cachedUrl}" alt="หน้า ${pg.origPageNum}" draggable="false" ${rotStyle} />
                    ` : `
                      <div class="pdf-org-skeleton">
                        <i data-lucide="file-text" style="width:24px;height:24px;opacity:.5;"></i>
                        <span>หน้า ${pg.origPageNum}</span>
                      </div>
                    `}
                    ${pg.deleted ? `<div class="pdf-org-del-stamp"><span>จะถูกลบ</span></div>` : ''}
                    ${pg.rotateAdd ? `<span class="pdf-org-rot-badge">+${pg.rotateAdd}°</span>` : ''}
                  </div>

                  <div class="pdf-org-actions">
                    <div style="display:flex;gap:3px;">
                      <button type="button" class="pdf-org-act-btn" data-org-act="left" data-idx="${idx}" ${idx === 0 ? 'disabled' : ''} title="ย้ายไปทางซ้าย">◀</button>
                      <button type="button" class="pdf-org-act-btn" data-org-act="right" data-idx="${idx}" ${idx === this._orgPages.length - 1 ? 'disabled' : ''} title="ย้ายไปทางขวา">▶</button>
                    </div>
                    <div style="display:flex;gap:3px;">
                      <button type="button" class="pdf-org-act-btn" data-org-act="rotate" data-idx="${idx}" title="หมุน +90°">↻</button>
                      <button type="button" class="pdf-org-act-btn ${pg.splitAfter ? 'is-active' : ''}" data-org-act="split" data-idx="${idx}" ${idx === this._orgPages.length - 1 ? 'disabled' : ''} title="ตัดแบ่งไฟล์หลังหน้านี้">✂</button>
                      <button type="button" class="pdf-org-act-btn ${pg.deleted ? '' : 'is-danger'}" data-org-act="toggleDel" data-idx="${idx}" title="${pg.deleted ? 'กู้คืนหน้านี้' : 'ลบหน้านี้'}">
                        ${pg.deleted ? '↩' : '✕'}
                      </button>
                    </div>
                  </div>
                </article>
              `;
            }).join('')}
          </div>

          <!-- แผงส่งออกไฟล์ (Export Bar) -->
          <div style="display:grid;grid-template-columns:repeat(auto-fit,minmax(220px,1fr));gap:12px;align-items:end;padding-top:12px;border-top:1px solid var(--border-color);">
            <div class="form-group" style="margin-bottom:0;">
              <label class="form-label">ชื่อไฟล์ผลลัพธ์ (PDF / ZIP)</label>
              <input type="text" id="pdfSplitOutName" class="input" value="${esc(this._splitOutName || this._makeSplitOutName(f.name))}" />
            </div>

            <div style="display:flex;gap:8px;flex-wrap:wrap;justify-content:flex-end;">
              <button type="button" class="btn btn-outline" id="btnOrgPreviewSingle" ${keepCount === 0 ? 'disabled' : ''}>
                <i data-lucide="eye"></i> พรีวิว PDF
              </button>
              <button type="button" class="btn btn-primary" id="btnOrgExportSingle" ${keepCount === 0 ? 'disabled' : ''}>
                <i data-lucide="download"></i> บันทึกเป็น PDF เดียว (${keepCount} หน้า)
              </button>
              <button type="button" class="btn btn-gold" id="btnOrgExportSplitZip" ${keepCount === 0 ? 'disabled' : ''} title="แยกเป็นหลายไฟล์ตามจุดตัด ✂️ แล้วแพ็กเป็น ZIP">
                <i data-lucide="scissors"></i> แยกตามจุดตัด ✂️ (${totalParts} ไฟล์ ZIP)
              </button>
              <button type="button" class="btn btn-outline" id="btnOrgExportEachZip" ${keepCount === 0 ? 'disabled' : ''} title="แยกทุกหน้าที่เก็บไว้เป็นไฟล์ละ 1 หน้าใน ZIP">
                <i data-lucide="package"></i> แยกทีละหน้า (ZIP)
              </button>
            </div>
          </div>
        `}
      </section>
    `;

    if (!f) {
      this._wireDropzone(
        body.querySelector('#pdfSplitDropzone'),
        body.querySelector('#pdfSplitInput'),
        (files) => this._loadSplitFile(files)
      );
      return;
    }

    // Bind change file
    const btnChange = body.querySelector('#btnSplitChangeFile');
    const inpChange = body.querySelector('#pdfSplitChangeInput');
    if (btnChange && inpChange) {
      btnChange.addEventListener('click', () => inpChange.click());
      inpChange.addEventListener('change', (e) => {
        if (e.target.files && e.target.files.length > 0) this._loadSplitFile(e.target.files);
        inpChange.value = '';
      });
    }

    // Bind outName
    const outInp = body.querySelector('#pdfSplitOutName');
    if (outInp) outInp.addEventListener('input', () => { this._splitOutName = outInp.value; });

    // Bind toolbar buttons
    const bindClick = (id, fn) => {
      const el = body.querySelector(id);
      if (el) el.addEventListener('click', fn);
    };
    bindClick('#btnOrgUndo', () => this._orgUndo());
    bindClick('#btnOrgRedo', () => this._orgRedo());
    bindClick('#btnOrgReverse', () => {
      this._orgPushUndo();
      this._orgPages.reverse();
      this.render(this._host);
    });
    bindClick('#btnOrgRotateAll', () => {
      this._orgPushUndo();
      this._orgPages.forEach(p => { if (!p.deleted) p.rotateAdd = (p.rotateAdd + 90) % 360; });
      this.render(this._host);
    });
    bindClick('#btnOrgRestoreAll', () => {
      this._orgPushUndo();
      this._orgPages.forEach(p => { p.deleted = false; });
      this._orgHideDeleted = false;
      this.render(this._host);
    });
    bindClick('#btnOrgToggleDeleted', () => {
      this._orgHideDeleted = !this._orgHideDeleted;
      this.render(this._host);
    });
    bindClick('#btnOrgClearSplits', () => {
      this._orgPushUndo();
      this._orgPages.forEach(p => { p.splitAfter = false; });
      this.render(this._host);
    });
    bindClick('#btnOrgReset', () => {
      this._orgPushUndo();
      this._orgPages = Array.from({ length: f.pageCount }, (_, idx) => ({
        uid: `pg_${idx + 1}_${Date.now()}`,
        origIndex0: idx,
        origPageNum: idx + 1,
        deleted: false,
        rotateAdd: 0,
        splitAfter: false
      }));
      this._orgHideDeleted = false;
      this.render(this._host);
      NEXUS.UI.toast('คืนค่าลำดับและมุมหมุนตามต้นฉบับแล้ว', 'info');
    });

    // Range helpers
    const rangeInp = body.querySelector('#orgRangeInput');
    if (rangeInp) rangeInp.addEventListener('input', () => { this._orgQuickRange = rangeInp.value; });

    const applyRange = (mode) => {
      const parsed = this._parsePageRanges(this._orgQuickRange, this._orgPages.length);
      if (parsed.error) {
        NEXUS.UI.toast(parsed.error, 'warning');
        return;
      }
      const posSet = new Set(parsed.pages); // 1-based current positions
      this._orgPushUndo();
      this._orgPages.forEach((p, i) => {
        const pos = i + 1;
        if (mode === 'keep') p.deleted = !posSet.has(pos);
        else if (posSet.has(pos)) p.deleted = true;
      });
      this.render(this._host);
    };
    bindClick('#btnOrgKeepRange', () => applyRange('keep'));
    bindClick('#btnOrgDelRange', () => applyRange('delete'));
    bindClick('#btnOrgKeepOdd', () => {
      this._orgPushUndo();
      this._orgPages.forEach((p, i) => { p.deleted = ((i + 1) % 2 === 0); });
      this.render(this._host);
    });
    bindClick('#btnOrgKeepEven', () => {
      this._orgPushUndo();
      this._orgPages.forEach((p, i) => { p.deleted = ((i + 1) % 2 !== 0); });
      this.render(this._host);
    });

    // Card actions & Drag-and-Drop
    const gridEl = body.querySelector('#pdfOrgGrid');
    if (gridEl) {
      gridEl.querySelectorAll('[data-org-act]').forEach(btn => {
        btn.addEventListener('click', (e) => {
          e.stopPropagation();
          const act = btn.getAttribute('data-org-act');
          const idx = Number(btn.getAttribute('data-idx'));
          const pg = this._orgPages[idx];
          if (!pg) return;

          this._orgPushUndo();
          if (act === 'left' && idx > 0) {
            [this._orgPages[idx - 1], this._orgPages[idx]] = [this._orgPages[idx], this._orgPages[idx - 1]];
          } else if (act === 'right' && idx < this._orgPages.length - 1) {
            [this._orgPages[idx + 1], this._orgPages[idx]] = [this._orgPages[idx], this._orgPages[idx + 1]];
          } else if (act === 'rotate') {
            pg.rotateAdd = (pg.rotateAdd + 90) % 360;
          } else if (act === 'split') {
            pg.splitAfter = !pg.splitAfter;
          } else if (act === 'toggleDel') {
            pg.deleted = !pg.deleted;
          }
          this.render(this._host);
        });
      });

      // Zoom click
      gridEl.querySelectorAll('.pdf-org-stage[data-zoom-idx]').forEach(st => {
        st.addEventListener('click', () => {
          const idx = Number(st.getAttribute('data-zoom-idx'));
          if (!isNaN(idx)) this._openOrgZoomModal(idx);
        });
      });

      // Drag & drop reorder
      gridEl.querySelectorAll('.pdf-org-card[data-org-idx]').forEach(card => {
        card.addEventListener('dragstart', (e) => {
          this._orgDragIdx = Number(card.getAttribute('data-org-idx'));
          card.classList.add('is-dragging');
          if (e.dataTransfer) {
            e.dataTransfer.effectAllowed = 'move';
            e.dataTransfer.setData('text/plain', String(this._orgDragIdx));
          }
        });
        card.addEventListener('dragend', () => {
          this._orgDragIdx = -1;
          gridEl.querySelectorAll('.pdf-org-card').forEach(c => c.classList.remove('is-dragging', 'is-drop-target'));
        });
        card.addEventListener('dragover', (e) => {
          e.preventDefault();
          card.classList.add('is-drop-target');
        });
        card.addEventListener('dragleave', () => card.classList.remove('is-drop-target'));
        card.addEventListener('drop', (e) => {
          e.preventDefault();
          card.classList.remove('is-drop-target');
          const fromIdx = this._orgDragIdx;
          const toIdx = Number(card.getAttribute('data-org-idx'));
          if (fromIdx < 0 || toIdx < 0 || fromIdx === toIdx) return;
          this._orgPushUndo();
          const [moved] = this._orgPages.splice(fromIdx, 1);
          this._orgPages.splice(toIdx, 0, moved);
          this._orgDragIdx = -1;
          this.render(this._host);
        });
      });

      this._mountOrgThumbObserver(gridEl);
    }

    // Export bindings
    bindClick('#btnOrgPreviewSingle', () => this._exportOrgSinglePdf(true));
    bindClick('#btnOrgExportSingle', () => this._exportOrgSinglePdf(false));
    bindClick('#btnOrgExportSplitZip', () => this._exportOrgSplitZip(false));
    bindClick('#btnOrgExportEachZip', () => this._exportOrgSplitZip(true));
  },

  async _openOrgZoomModal(idx) {
    const pg = this._orgPages[idx];
    if (!pg) return;
    this._orgZoomIdx = idx;

    const existing = document.getElementById('pdfOrgZoomModal');
    if (existing) existing.remove();

    const esc = NEXUS.UI.escapeHtml;
    const wrap = document.createElement('div');
    wrap.id = 'pdfOrgZoomModal';
    wrap.className = 'pdf-zoom-backdrop';
    wrap.innerHTML = `
      <div class="pdf-zoom-shell">
        <div class="pdf-zoom-bar">
          <div style="font-weight:700;font-size:0.92rem;">
            หน้าลำดับ #${idx + 1} <span class="text-muted">(หน้าต้นฉบับ ${pg.origPageNum})</span>
            ${pg.rotateAdd ? `<span class="badge badge-navy" style="margin-left:6px;">+${pg.rotateAdd}°</span>` : ''}
            ${pg.deleted ? `<span class="badge badge-danger" style="margin-left:6px;">จะถูกลบ</span>` : ''}
          </div>
          <div style="display:flex;gap:6px;flex-wrap:wrap;">
            <button type="button" class="btn btn-outline btn-sm" id="btnZoomPrev" ${idx <= 0 ? 'disabled' : ''}>◀ ก่อนหน้า</button>
            <button type="button" class="btn btn-outline btn-sm" id="btnZoomNext" ${idx >= this._orgPages.length - 1 ? 'disabled' : ''}>ถัดไป ▶</button>
            <button type="button" class="btn btn-outline btn-sm" id="btnZoomRot">↻ หมุน +90°</button>
            <button type="button" class="btn btn-outline btn-sm" id="btnZoomDel" style="color:${pg.deleted ? 'var(--success)' : 'var(--danger)'};">
              ${pg.deleted ? '↩ กู้คืนหน้านี้' : '✕ ลบหน้านี้'}
            </button>
            <button type="button" class="btn btn-primary btn-sm" id="btnZoomClose">ปิด</button>
          </div>
        </div>
        <div class="pdf-zoom-body" id="pdfZoomCanvasHost">
          <div style="color:#cbd5e1;font-size:0.88rem;">กำลังเรนเดอร์ความละเอียดสูง...</div>
        </div>
      </div>
    `;
    document.body.appendChild(wrap);

    const close = () => { wrap.remove(); this._orgZoomIdx = -1; };
    wrap.addEventListener('click', (e) => { if (e.target === wrap) close(); });
    wrap.querySelector('#btnZoomClose').addEventListener('click', close);
    wrap.querySelector('#btnZoomPrev').addEventListener('click', () => this._openOrgZoomModal(idx - 1));
    wrap.querySelector('#btnZoomNext').addEventListener('click', () => this._openOrgZoomModal(idx + 1));
    wrap.querySelector('#btnZoomRot').addEventListener('click', () => {
      this._orgPushUndo();
      pg.rotateAdd = (pg.rotateAdd + 90) % 360;
      this.render(this._host);
      this._openOrgZoomModal(idx);
    });
    wrap.querySelector('#btnZoomDel').addEventListener('click', () => {
      this._orgPushUndo();
      pg.deleted = !pg.deleted;
      this.render(this._host);
      this._openOrgZoomModal(idx);
    });

    const host = wrap.querySelector('#pdfZoomCanvasHost');
    if (this._orgPdfDoc) {
      try {
        const page = await this._orgPdfDoc.getPage(pg.origPageNum);
        const vp = page.getViewport({ scale: 1.8, rotation: (page.rotate + pg.rotateAdd) % 360 });
        const canvas = document.createElement('canvas');
        canvas.width = Math.max(1, Math.round(vp.width));
        canvas.height = Math.max(1, Math.round(vp.height));
        const ctx = canvas.getContext('2d', { alpha: false });
        ctx.fillStyle = '#ffffff';
        ctx.fillRect(0, 0, canvas.width, canvas.height);
        await page.render({ canvasContext: ctx, viewport: vp }).promise;
        if (host && host.isConnected) {
          host.innerHTML = '';
          host.appendChild(canvas);
        }
      } catch (err) {
        if (host && host.isConnected) {
          host.innerHTML = `<div style="color:#fca5a5;">แสดงภาพขยายไม่สำเร็จ: ${esc(err.message || err)}</div>`;
        }
      }
    } else if (host) {
      host.innerHTML = `<div style="color:#cbd5e1;">ไม่พบ PDF.js สำหรับแสดงภาพขยาย</div>`;
    }
  },

  async _buildPdfFromPageEntries(srcDoc, pageEntries) {
    const outDoc = await window.PDFLib.PDFDocument.create();
    const indices = pageEntries.map(p => p.origIndex0);
    const copied = await outDoc.copyPages(srcDoc, indices);
    const baseAngles = (this._splitFile && this._splitFile.baseAngles) || [];

    copied.forEach((pg, i) => {
      const entry = pageEntries[i];
      if (entry && entry.rotateAdd) {
        const baseDeg = Number(baseAngles[entry.origIndex0] || 0);
        pg.setRotation(window.PDFLib.degrees((baseDeg + entry.rotateAdd) % 360));
      }
      outDoc.addPage(pg);
    });
    return outDoc.save();
  },

  async _exportOrgSinglePdf(openInTab) {
    if (!this._requirePdfLib() || !this._splitFile) return;
    const kept = this._orgPages.filter(p => !p.deleted);
    if (kept.length === 0) {
      NEXUS.UI.toast('ไม่มีหน้าที่เหลือสำหรับบันทึก', 'warning');
      return;
    }

    NEXUS.UI.showLoading(`กำลังประกอบไฟล์ PDF (${kept.length} หน้า)...`);
    try {
      const srcDoc = await window.PDFLib.PDFDocument.load(this._splitFile.bytes, { ignoreEncryption: true });
      const outBytes = await this._buildPdfFromPageEntries(srcDoc, kept);
      const outName = this._ensurePdfExt(this._splitOutName || this._makeSplitOutName(this._splitFile.name));
      this._outputPdf(outBytes, outName, openInTab);
    } catch (err) {
      NEXUS.UI.toast(`สร้างไฟล์ไม่สำเร็จ: ${err.message || err}`, 'error');
    } finally {
      NEXUS.UI.hideLoading();
    }
  },

  async _exportOrgSplitZip(onePagePerFile = false) {
    if (!this._requirePdfLib() || !this._splitFile) return;
    if (typeof window.JSZip !== 'function') {
      NEXUS.UI.toast('ไม่พบไลบรารี JSZip สำหรับสร้างไฟล์ ZIP กรุณารีเฟรชหน้า', 'error');
      return;
    }

    const kept = this._orgPages.filter(p => !p.deleted);
    if (kept.length === 0) {
      NEXUS.UI.toast('ไม่มีหน้าที่เหลือสำหรับแยกไฟล์', 'warning');
      return;
    }

    const groups = onePagePerFile ? kept.map(p => [p]) : this._computeOrgParts();
    if (!onePagePerFile && groups.length <= 1) {
      NEXUS.UI.toast('ยังไม่ได้กดปุ่ม ✂️ บนการ์ดเพื่อกำหนดจุดแบ่งไฟล์ (หรือกดปุ่ม "แยกทีละหน้า (ZIP)" แทน)', 'info');
      return;
    }

    NEXUS.UI.showLoading(`กำลังแยกและแพ็กไฟล์ทั้งหมด ${groups.length} ไฟล์เป็น ZIP...`);
    try {
      const srcDoc = await window.PDFLib.PDFDocument.load(this._splitFile.bytes, { ignoreEncryption: true });
      const zip = new window.JSZip();
      const baseName = String(this._splitOutName || this._splitFile.name || 'document').replace(/\.(pdf|zip)$/i, '');

      for (let i = 0; i < groups.length; i++) {
        const grp = groups[i];
        const pdfBytes = await this._buildPdfFromPageEntries(srcDoc, grp);
        const padNo = String(i + 1).padStart(2, '0');
        const fname = onePagePerFile
          ? `${baseName}_หน้า${padNo}.pdf`
          : `${baseName}_ชุดที่${padNo}_${grp.length}หน้า.pdf`;
        zip.file(fname, pdfBytes);
      }

      const zipBlob = await zip.generateAsync({ type: 'blob' });
      const url = URL.createObjectURL(zipBlob);
      const a = document.createElement('a');
      a.href = url;
      a.download = `${baseName}_แยก${groups.length}ไฟล์.zip`;
      a.click();
      NEXUS.UI.toast(`ดาวน์โหลด ZIP (${groups.length} ไฟล์ PDF) เรียบร้อยแล้ว`, 'success');
      setTimeout(() => URL.revokeObjectURL(url), 6000);
    } catch (err) {
      NEXUS.UI.toast(`แยกไฟล์ ZIP ไม่สำเร็จ: ${err.message || err}`, 'error');
    } finally {
      NEXUS.UI.hideLoading();
    }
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
