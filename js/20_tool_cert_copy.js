/**
 * js/20_tool_cert_copy.js (v7.6 — Express Deep-Link Pre-fill Support)
 * สตูดิโอทำสำเนาถูกต้อง (Certified Copy Studio) สำหรับกระเป๋าเอกสารส่วนตัว (PIN Wallet)
 * - รองรับเปิดด่วนจาก Telegram Deep Link พร้อมเติมข้อความวัตถุประสงค์คาดลายน้ำอัตโนมัติ
 * - ขีดคร่อม 2 เส้นขนาน + ข้อความวัตถุประสงค์ + วันที่
 * - วาด/อัปโหลดและเก็บลายเซ็นพื้นใสส่วนตัว (ซิงก์ผ่าน wallet_signature_get / wallet_signature_save)
 * - ฟิลเตอร์ขาว-ดำเหมือนถ่ายเอกสาร (Pixel-level รองรับทุกเบราว์เซอร์รวมถึง iOS Safari)
 * - ลากกล่องสีดำปิดข้อมูลลับ PDPA (รองรับทั้งเมาส์และนิ้วสัมผัส + Undo)
 * - ส่งออก JPG, PDF ขนาด A4 (pdf-lib), แชร์เข้าแอปบนมือถือ และสร้างลิงก์แชร์ + QR หมดอายุอัตโนมัติ
 */
window.NEXUS = window.NEXUS || {};
window.NEXUS.TOOLS = window.NEXUS.TOOLS || {};

NEXUS.TOOLS.cert_copy = {
  _doc: null,
  _srcImg: null,          // HTMLImageElement ของรูปต้นฉบับ
  _bwCanvas: null,        // แคชภาพขาว-ดำเพื่อให้พรีวิวเร็ว 60fps
  _sigImg: null,          // HTMLImageElement ของลายเซ็นพื้นใส
  _sigDataUrl: '',
  _sigPadOpen: false,
  _sigDrawing: false,
  _sigHasInk: false,
  _isExpressLaunch: false,

  // โหมดลากกล่องปิดข้อมูลลับ (PDPA)
  _redactMode: false,
  _redactBoxes: [],       // [{ x, y, w, h }] พิกัดสัดส่วน 0..1 เทียบกับตัวรูปเอกสารต้นฉบับ
  _redactDragStart: null,
  _redactDraftBox: null,

  // ค่าตั้งต้นของสตูดิโอ
  _cfg: {
    bwMode: true,
    watermarkEnabled: true,
    purpose: '',
    includeDateInWatermark: true,
    inkColor: '#1e3a8a',     // '#1e3a8a' (น้ำเงินปากกา) | '#0f172a' (ดำ) | '#b91c1c' (แดง)
    watermarkAngle: -28,     // องศา
    watermarkOpacity: 82,    // 35 - 100
    certBlockEnabled: true,
    signerName: '',
    certPosition: 'below',   // 'below' (เพิ่มขอบขาวด้านล่าง) | 'bottom-right' | 'bottom-center' | 'bottom-left'
    thaiDigits: false,
    a4ScaleMode: 'auto',     // 'auto' (บัตร=ขนาดจริง / เอกสาร=เต็มหน้า) | 'card' | 'full'
    shareTtlMinutes: 60,
    shareFormat: 'jpg'       // 'jpg' | 'pdf'
  },

  PURPOSE_PRESETS: [
    'ใช้สำหรับติดต่อราชการเท่านั้น',
    'ใช้สำหรับทำธุรกรรมธนาคารเท่านั้น',
    'ใช้สำหรับยื่นขอสินเชื่อเท่านั้น',
    'ใช้สำหรับสมัครงานเท่านั้น',
    'ใช้สำหรับทำสัญญาเช่า/ซื้อขายเท่านั้น'
  ],

  /* ==================== 1. เปิดสตูดิโอจากหน้ากระเป๋าเอกสาร (07_mod_pin.js) หรือ Deep Link ==================== */

  async open(doc, options = {}) {
    if (!doc || !doc.id) return;
    if (!NEXUS.MOD_PIN || !NEXUS.MOD_PIN.isUnlocked()) {
      return NEXUS.UI.toast('กรุณาปลดล็อกกระเป๋าเอกสารด้วยรหัส PIN ก่อนใช้งาน', 'warning');
    }

    const opts = (options && typeof options === 'object') ? options : {};
    const prefillPurpose = String(opts.purpose || '').trim();

    this._doc = doc;
    this._srcImg = null;
    this._bwCanvas = null;
    this._redactMode = false;
    this._redactBoxes = [];
    this._redactDragStart = null;
    this._redactDraftBox = null;
    this._sigPadOpen = false;
    this._isExpressLaunch = Boolean(opts.fromDeepLink || prefillPurpose);

    // เติมชื่อผู้รับรองสำเนาเริ่มต้นจากชื่อบนบัตรหรือชื่อโปรไฟล์
    const u = NEXUS.AUTH && NEXUS.AUTH.getActiveUser ? NEXUS.AUTH.getActiveUser() : null;
    const defaultName = (doc.holderName || (u ? u.displayName : '') || '').trim();
    this._cfg.signerName = defaultName;
    this._cfg.purpose = prefillPurpose;
    if (prefillPurpose) {
      this._cfg.watermarkEnabled = true;
    }
    this._cfg.a4ScaleMode = ['id_card', 'gov_card', 'license'].includes(doc.docType) ? 'card' : 'full';

    try {
      NEXUS.UI.showLoading('กำลังโหลดภาพต้นฉบับและลายเซ็นส่วนตัว...');
      const [imgObj, sigRes] = await Promise.all([
        NEXUS.MOD_PIN.loadDocImage(doc.id),
        NEXUS.MOD_PIN.callApi('wallet_signature_get').catch(() => ({ dataUrl: '' }))
      ]);

      if (!imgObj || !imgObj.dataUrl || !String(imgObj.mimeType || '').startsWith('image/')) {
        throw new Error('ไฟล์เอกสารนี้ไม่ใช่รูปภาพ ไม่สามารถนำเข้าสตูดิโอทำสำเนาถูกต้องได้');
      }

      this._srcImg = await this._loadImage(imgObj.dataUrl);
      this._bwCanvas = this._buildBwCacheCanvas(this._srcImg);

      this._sigDataUrl = (sigRes && sigRes.dataUrl) ? String(sigRes.dataUrl) : '';
      this._sigImg = this._sigDataUrl ? await this._loadImage(this._sigDataUrl).catch(() => null) : null;

      this._renderModal();

      if (this._isExpressLaunch) {
        if (prefillPurpose) {
          NEXUS.UI.toast('เติมข้อความคาดลายน้ำจากคำสั่งด่วนแล้ว — ตรวจพรีวิวและกดแชร์/ดาวน์โหลดได้ทันที', 'success');
        } else {
          setTimeout(() => {
            const inp = document.getElementById('certPurposeInput');
            if (inp) inp.focus();
          }, 120);
        }
      }
    } catch (err) {
      NEXUS.UI.toast(err.message || 'เปิดสตูดิโอทำสำเนาถูกต้องไม่สำเร็จ', 'error');
    } finally {
      NEXUS.UI.hideLoading();
    }
  },

  /* ==================== 2. Render หน้าต่างสตูดิโอ ==================== */

  _renderModal() {
    const esc = NEXUS.UI.escapeHtml;
    const c = this._cfg;
    const canWebShare = typeof navigator !== 'undefined' && typeof navigator.share === 'function' && typeof navigator.canShare === 'function';
    const hasPdfLib = Boolean(window.PDFLib && window.PDFLib.PDFDocument);

    const bodyHtml = `
      <div class="cert-studio-grid">
        <!-- ==================== ฝั่งซ้าย: กระดานพรีวิวสด + เครื่องมือ PDPA ==================== -->
        <div class="cert-stage-col">
          <div class="cert-stage-toolbar">
            <div style="display:flex;align-items:center;gap:6px;flex-wrap:wrap;">
              <button
                type="button"
                id="btnCertRedactToggle"
                class="btn ${this._redactMode ? 'btn-maroon' : 'btn-outline'} btn-sm"
              >
                <i data-lucide="eraser"></i>
                ${this._redactMode ? 'กำลังเปิดโหมดปิดข้อมูลลับ (ลากบนภาพ)' : 'ลากปิดข้อมูลลับ (PDPA)'}
              </button>
              <button type="button" id="btnCertRedactUndo" class="btn btn-outline btn-sm" ${this._redactBoxes.length === 0 ? 'disabled' : ''}>
                <i data-lucide="undo-2"></i> ย้อนกลับ
              </button>
              <button type="button" id="btnCertRedactClear" class="btn btn-ghost btn-sm" style="color:var(--danger);" ${this._redactBoxes.length === 0 ? 'disabled' : ''}>
                ล้างจุดปิด (<span id="certRedactCount">${this._redactBoxes.length}</span>)
              </button>
            </div>

            <label class="check-chip" style="padding:4px 10px;">
              <input type="checkbox" id="certBwMode" ${c.bwMode ? 'checked' : ''} />
              <span>ขาว-ดำ (ถ่ายเอกสาร)</span>
            </label>
          </div>

          <div class="cert-canvas-wrap ${this._redactMode ? 'is-redacting' : ''}" id="certCanvasWrap">
            <canvas id="certPreviewCanvas"></canvas>
          </div>

          <div class="text-xs text-muted" style="display:flex;align-items:center;justify-content:space-between;flex-wrap:wrap;gap:6px;">
            <span id="certHintText">
              ${this._redactMode
                ? '🖍️ กดค้างแล้วลากบนภาพเพื่อปิดบังศาสนา กรุ๊ปเลือด หรือเลขหลังบัตร'
                : '💡 พรีวิวสดตามจริง — สามารถกดปุ่ม "ลากปิดข้อมูลลับ (PDPA)" เพื่อขีดดำบังข้อมูลที่ไม่จำเป็นได้'}
            </span>
            <span class="badge badge-success">ประมวลผลในเครื่อง 100%</span>
          </div>
        </div>

        <!-- ==================== ฝั่งขวา: แผงตั้งค่าลายน้ำ ลายเซ็น และการส่งออก ==================== -->
        <div class="cert-controls-col">
          <!-- 1. ข้อความขีดคร่อมวัตถุประสงค์ -->
          <section class="cert-panel">
            <div style="display:flex;align-items:center;justify-content:space-between;gap:8px;margin-bottom:8px;">
              <strong class="text-sm">1. ขีดคร่อม 2 เส้น &amp; ระบุวัตถุประสงค์</strong>
              <label class="switch">
                <input type="checkbox" id="certWmEnabled" ${c.watermarkEnabled ? 'checked' : ''} />
                <span class="switch-slider"></span>
              </label>
            </div>

            ${this._isExpressLaunch && c.purpose ? `
              <div style="padding:6px 10px;margin-bottom:8px;border-radius:var(--radius-sm);background:var(--gold-50);border:1px solid var(--gold-500);font-size:0.76rem;color:var(--gold-600);display:flex;align-items:center;gap:6px;">
                <i data-lucide="zap" style="width:14px;height:14px;flex-shrink:0;"></i>
                <span>เติมข้อความจากคำสั่งด่วนอัตโนมัติแล้ว — ตรวจพรีวิวแล้วกดส่งออกได้ทันที</span>
              </div>
            ` : ''}

            <div id="certWmOptions" class="${c.watermarkEnabled ? '' : 'hidden'}" style="display:flex;flex-direction:column;gap:8px;">
              <input
                type="text"
                id="certPurposeInput"
                class="form-control"
                value="${esc(c.purpose)}"
                placeholder="เช่น ใช้สำหรับสมัครสินเชื่อธนาคารกรุงไทย เท่านั้น"
              />

              <div style="display:flex;flex-wrap:wrap;gap:5px;">
                ${this.PURPOSE_PRESETS.map(p => `
                  <button type="button" class="spotlight-chip" data-cert-preset="${esc(p)}">${esc(p.replace('ใช้สำหรับ', ''))}</button>
                `).join('')}
              </div>

              <div class="form-row" style="gap:8px;">
                <div class="form-group">
                  <label for="certInkColor">สีหมึกขีดคร่อม/ลายเซ็น</label>
                  <select id="certInkColor">
                    <option value="#1e3a8a"${c.inkColor === '#1e3a8a' ? ' selected' : ''}>น้ำเงินปากกาลูกลื่น (แนะนำ)</option>
                    <option value="#0f172a"${c.inkColor === '#0f172a' ? ' selected' : ''}>ดำมาตรฐาน</option>
                    <option value="#b91c1c"${c.inkColor === '#b91c1c' ? ' selected' : ''}>แดงเข้ม</option>
                  </select>
                </div>

                <div class="form-group">
                  <label for="certWmAngle">มุมเอียงเส้นขีดคร่อม</label>
                  <select id="certWmAngle">
                    <option value="-28"${c.watermarkAngle === -28 ? ' selected' : ''}>เอียงเฉียงมาตรฐาน (-28°)</option>
                    <option value="-18"${c.watermarkAngle === -18 ? ' selected' : ''}>เอียงน้อย (-18°)</option>
                    <option value="-38"${c.watermarkAngle === -38 ? ' selected' : ''}>เอียงมาก (-38°)</option>
                    <option value="0"${c.watermarkAngle === 0 ? ' selected' : ''}>แนวนอนตรง (0°)</option>
                  </select>
                </div>
              </div>

              <div style="display:flex;align-items:center;justify-content:space-between;flex-wrap:wrap;gap:8px;">
                <label class="check-chip" style="padding:4px 9px;">
                  <input type="checkbox" id="certWmDate" ${c.includeDateInWatermark ? 'checked' : ''} />
                  <span>ใส่วันที่ใต้เส้นขีดคร่อม</span>
                </label>

                <div style="display:flex;align-items:center;gap:6px;flex:1;min-width:130px;justify-content:flex-end;">
                  <span class="text-xs text-muted">ความเข้ม:</span>
                  <input type="range" id="certWmOpacity" min="35" max="100" step="5" value="${c.watermarkOpacity}" style="width:90px;" />
                  <span class="text-xs" id="certWmOpLbl">${c.watermarkOpacity}%</span>
                </div>
              </div>
            </div>
          </section>

          <!-- 2. คำรับรองสำเนาถูกต้องและลายเซ็น -->
          <section class="cert-panel">
            <div style="display:flex;align-items:center;justify-content:space-between;gap:8px;margin-bottom:8px;">
              <strong class="text-sm">2. คำรับรอง "สำเนาถูกต้อง" &amp; ลายเซ็น</strong>
              <label class="switch">
                <input type="checkbox" id="certBlockEnabled" ${c.certBlockEnabled ? 'checked' : ''} />
                <span class="switch-slider"></span>
              </label>
            </div>

            <div id="certBlockOptions" class="${c.certBlockEnabled ? '' : 'hidden'}" style="display:flex;flex-direction:column;gap:8px;">
              <div class="form-row" style="gap:8px;">
                <div class="form-group">
                  <label for="certSignerName">ชื่อผู้รับรอง (ใส่ในวงเล็บ)</label>
                  <input type="text" id="certSignerName" value="${esc(c.signerName)}" placeholder="เช่น ร.ต.อ. วัชร์ชัยนันท์ บุญไพโรจน์" />
                </div>

                <div class="form-group">
                  <label for="certPosition">ตำแหน่งวางคำรับรอง</label>
                  <select id="certPosition">
                    <option value="below"${c.certPosition === 'below' ? ' selected' : ''}>เพิ่มขอบขาวใต้เอกสาร (ไม่บังรูป)</option>
                    <option value="bottom-right"${c.certPosition === 'bottom-right' ? ' selected' : ''}>มุมขวาล่างบนเอกสาร</option>
                    <option value="bottom-center"${c.certPosition === 'bottom-center' ? ' selected' : ''}>กึ่งกลางล่างบนเอกสาร</option>
                    <option value="bottom-left"${c.certPosition === 'bottom-left' ? ' selected' : ''}>มุมซ้ายล่างบนเอกสาร</option>
                  </select>
                </div>
              </div>

              <div style="display:flex;align-items:center;justify-content:space-between;flex-wrap:wrap;gap:6px;">
                <label class="check-chip" style="padding:4px 9px;">
                  <input type="checkbox" id="certThaiDigits" ${c.thaiDigits ? 'checked' : ''} />
                  <span>แปลงวันที่เป็นเลขไทย</span>
                </label>

                <button type="button" id="btnCertToggleSigPad" class="btn btn-outline btn-sm">
                  <i data-lucide="pen-tool"></i>
                  ${this._sigImg ? 'เปลี่ยน/วาดลายเซ็นใหม่' : 'วาดลายเซ็นเก็บไว้ใช้'}
                </button>
              </div>

              <!-- กระดานวาดลายเซ็นแบบพับเปิดในตัว -->
              <div id="certSigPadPanel" class="cert-sigpad-panel ${this._sigPadOpen ? '' : 'hidden'}">
                <div class="text-xs text-muted" style="margin-bottom:6px;display:flex;justify-content:space-between;align-items:center;">
                  <span>เซ็นชื่อในกรอบด้านล่าง (ใช้เมาส์หรือนิ้วสัมผัส)</span>
                  <label style="cursor:pointer;color:var(--navy-700);font-weight:600;">
                    <input type="file" id="certSigUploadInput" accept="image/png,image/webp,image/jpeg" class="hidden" />
                    อัปโหลดภาพลายเซ็น
                  </label>
                </div>
                <canvas id="certSigCanvas" width="560" height="170" class="cert-sig-canvas"></canvas>
                <div style="display:flex;align-items:center;justify-content:space-between;flex-wrap:wrap;gap:6px;margin-top:8px;">
                  <div style="display:flex;gap:6px;">
                    <button type="button" id="btnSigClearCanvas" class="btn btn-outline btn-sm">ล้างกระดาน</button>
                    ${this._sigImg ? `<button type="button" id="btnSigRemoveSaved" class="btn btn-ghost btn-sm" style="color:var(--danger);">ลบลายเซ็นเดิม</button>` : ''}
                  </div>
                  <div style="display:flex;gap:6px;">
                    <button type="button" id="btnSigUseOnce" class="btn btn-outline btn-sm">ใช้เฉพาะครั้งนี้</button>
                    <button type="button" id="btnSigSaveCloud" class="btn btn-primary btn-sm">
                      <i data-lucide="save"></i> บันทึกไว้ใช้ตลอด
                    </button>
                  </div>
                </div>
              </div>
            </div>
          </section>

          <!-- 3. ส่งออกไฟล์ (JPG / A4 PDF / แชร์ตรง) -->
          <section class="cert-panel">
            <strong class="text-sm" style="display:block;margin-bottom:8px;">3. ดาวน์โหลดสำเนาถูกต้อง</strong>

            <div class="form-group" style="margin-bottom:8px;">
              <label for="certA4Scale">สัดส่วนเมื่อสร้างไฟล์ PDF ขนาด A4</label>
              <select id="certA4Scale">
                <option value="card"${c.a4ScaleMode === 'card' ? ' selected' : ''}>ขนาดบัตรจริง (~54% ความกว้าง A4 วางกลางบน)</option>
                <option value="full"${c.a4ScaleMode === 'full' ? ' selected' : ''}>เต็มหน้ากระดาษ A4 (เหมาะกับทะเบียนบ้าน/ใบเปลี่ยนชื่อ)</option>
              </select>
            </div>

            <div style="display:flex;flex-wrap:wrap;gap:6px;">
              <button type="button" id="btnCertDlJpg" class="btn btn-primary btn-sm" style="flex:1;justify-content:center;">
                <i data-lucide="image-down"></i> โหลด JPG
              </button>
              <button type="button" id="btnCertDlPdf" class="btn btn-gold btn-sm" style="flex:1;justify-content:center;" ${!hasPdfLib ? 'disabled' : ''}>
                <i data-lucide="file-down"></i> โหลด PDF A4
              </button>
              ${canWebShare ? `
                <button type="button" id="btnCertNativeShare" class="btn btn-outline btn-sm" style="width:100%;justify-content:center;color:#06c755;border-color:#06c755;">
                  <i data-lucide="send"></i> แชร์ภาพตรงเข้า LINE / แอปอื่น
                </button>
              ` : ''}
            </div>
          </section>

          <!-- 4. แชร์เป็นลิงก์ & QR Code หมดอายุอัตโนมัติ -->
          <section class="cert-panel" style="border-left:4px solid var(--maroon-700);">
            <strong class="text-sm" style="display:block;margin-bottom:4px;">4. แชร์ลิงก์ &amp; QR Code หมดอายุอัตโนมัติ</strong>
            <p class="text-xs text-muted" style="margin:0 0 8px;">
              อัปโหลดเฉพาะภาพสำเนาที่คาดลายน้ำแล้ว และลบไฟล์ทิ้งอัตโนมัติเมื่อครบเวลา
            </p>

            <div class="form-row" style="gap:8px;margin-bottom:8px;">
              <div class="form-group">
                <label for="certShareTtl">อายุลิงก์แชร์</label>
                <select id="certShareTtl">
                  <option value="15"${c.shareTtlMinutes === 15 ? ' selected' : ''}>15 นาที</option>
                  <option value="60"${c.shareTtlMinutes === 60 ? ' selected' : ''}>1 ชั่วโมง (แนะนำ)</option>
                  <option value="360"${c.shareTtlMinutes === 360 ? ' selected' : ''}>6 ชั่วโมง</option>
                  <option value="1440"${c.shareTtlMinutes === 1440 ? ' selected' : ''}>24 ชั่วโมง</option>
                </select>
              </div>

              <div class="form-group">
                <label for="certShareFmt">รูปแบบไฟล์ที่แชร์</label>
                <select id="certShareFmt">
                  <option value="jpg"${c.shareFormat === 'jpg' ? ' selected' : ''}>รูปภาพ JPG</option>
                  <option value="pdf"${c.shareFormat === 'pdf' ? ' selected' : ''} ${!hasPdfLib ? 'disabled' : ''}>ไฟล์ PDF ขนาด A4</option>
                </select>
              </div>
            </div>

            <button type="button" id="btnCertCreateShare" class="btn btn-maroon btn-sm" style="width:100%;justify-content:center;">
              <i data-lucide="qr-code"></i> สร้างลิงก์แชร์ชั่วคราว &amp; QR Code
            </button>
          </section>
        </div>
      </div>
    `;

    const footerHtml = `
      <button type="button" class="btn btn-outline" onclick="NEXUS.UI.closeModal()">ปิดสตูดิโอ</button>
    `;

    NEXUS.UI.openModal(
      `สตูดิโอทำสำเนาถูกต้อง: ${this._doc.title}`,
      bodyHtml,
      footerHtml,
      { xl: true }
    );

    this._bindStudioEvents();
    this._redrawMainCanvas();
  },

  /* ==================== 3. ผูกเหตุการณ์ทั้งหมดในสตูดิโอ ==================== */

  _bindStudioEvents() {
    const redraw = () => this._redrawMainCanvas();

    const bwChk = document.getElementById('certBwMode');
    if (bwChk) {
      bwChk.addEventListener('change', () => {
        this._cfg.bwMode = bwChk.checked;
        redraw();
      });
    }

    const btnRedact = document.getElementById('btnCertRedactToggle');
    const btnUndo = document.getElementById('btnCertRedactUndo');
    const btnClearRedact = document.getElementById('btnCertRedactClear');
    const canvasWrap = document.getElementById('certCanvasWrap');
    const hintEl = document.getElementById('certHintText');

    const updateRedactUi = () => {
      if (btnRedact) {
        btnRedact.className = `btn ${this._redactMode ? 'btn-maroon' : 'btn-outline'} btn-sm`;
        btnRedact.innerHTML = `<i data-lucide="eraser"></i> ${this._redactMode ? 'กำลังเปิดโหมดปิดข้อมูลลับ (ลากบนภาพ)' : 'ลากปิดข้อมูลลับ (PDPA)'}`;
        if (window.lucide) window.lucide.createIcons({ nodes: [btnRedact] });
      }
      if (canvasWrap) canvasWrap.classList.toggle('is-redacting', this._redactMode);
      if (btnUndo) btnUndo.disabled = this._redactBoxes.length === 0;
      if (btnClearRedact) btnClearRedact.disabled = this._redactBoxes.length === 0;
      const cntEl = document.getElementById('certRedactCount');
      if (cntEl) cntEl.textContent = String(this._redactBoxes.length);
      if (hintEl) {
        hintEl.textContent = this._redactMode
          ? '🖍️ กดค้างแล้วลากบนภาพเพื่อปิดบังศาสนา กรุ๊ปเลือด หรือเลขหลังบัตร'
          : '💡 พรีวิวสดตามจริง — สามารถกดปุ่ม "ลากปิดข้อมูลลับ (PDPA)" เพื่อขีดดำบังข้อมูลที่ไม่จำเป็นได้';
      }
    };

    if (btnRedact) {
      btnRedact.addEventListener('click', () => {
        this._redactMode = !this._redactMode;
        updateRedactUi();
      });
    }

    if (btnUndo) {
      btnUndo.addEventListener('click', () => {
        this._redactBoxes.pop();
        updateRedactUi();
        redraw();
      });
    }

    if (btnClearRedact) {
      btnClearRedact.addEventListener('click', () => {
        this._redactBoxes = [];
        updateRedactUi();
        redraw();
      });
    }

    this._bindRedactCanvasPointers(updateRedactUi);

    const wmToggle = document.getElementById('certWmEnabled');
    const wmOpts = document.getElementById('certWmOptions');
    if (wmToggle) {
      wmToggle.addEventListener('change', () => {
        this._cfg.watermarkEnabled = wmToggle.checked;
        if (wmOpts) wmOpts.classList.toggle('hidden', !wmToggle.checked);
        redraw();
      });
    }

    const purposeInp = document.getElementById('certPurposeInput');
    if (purposeInp) {
      purposeInp.addEventListener('input', () => {
        this._cfg.purpose = purposeInp.value;
        redraw();
      });
    }

    document.querySelectorAll('#globalModalBody [data-cert-preset]').forEach(btn => {
      btn.addEventListener('click', () => {
        const val = btn.getAttribute('data-cert-preset') || '';
        this._cfg.purpose = val;
        if (purposeInp) purposeInp.value = val;
        redraw();
      });
    });

    const colorSel = document.getElementById('certInkColor');
    if (colorSel) {
      colorSel.addEventListener('change', () => {
        this._cfg.inkColor = colorSel.value;
        redraw();
      });
    }

    const angleSel = document.getElementById('certWmAngle');
    if (angleSel) {
      angleSel.addEventListener('change', () => {
        this._cfg.watermarkAngle = Number(angleSel.value || 0);
        redraw();
      });
    }

    const wmDateChk = document.getElementById('certWmDate');
    if (wmDateChk) {
      wmDateChk.addEventListener('change', () => {
        this._cfg.includeDateInWatermark = wmDateChk.checked;
        redraw();
      });
    }

    const opSlider = document.getElementById('certWmOpacity');
    const opLbl = document.getElementById('certWmOpLbl');
    if (opSlider) {
      opSlider.addEventListener('input', () => {
        this._cfg.watermarkOpacity = Number(opSlider.value || 80);
        if (opLbl) opLbl.textContent = this._cfg.watermarkOpacity + '%';
        redraw();
      });
    }

    const blockToggle = document.getElementById('certBlockEnabled');
    const blockOpts = document.getElementById('certBlockOptions');
    if (blockToggle) {
      blockToggle.addEventListener('change', () => {
        this._cfg.certBlockEnabled = blockToggle.checked;
        if (blockOpts) blockOpts.classList.toggle('hidden', !blockToggle.checked);
        redraw();
      });
    }

    const signerInp = document.getElementById('certSignerName');
    if (signerInp) {
      signerInp.addEventListener('input', () => {
        this._cfg.signerName = signerInp.value;
        redraw();
      });
    }

    const posSel = document.getElementById('certPosition');
    if (posSel) {
      posSel.addEventListener('change', () => {
        this._cfg.certPosition = posSel.value || 'below';
        redraw();
      });
    }

    const thChk = document.getElementById('certThaiDigits');
    if (thChk) {
      thChk.addEventListener('change', () => {
        this._cfg.thaiDigits = thChk.checked;
        redraw();
      });
    }

    this._bindSignaturePadEvents();

    const a4ScaleSel = document.getElementById('certA4Scale');
    if (a4ScaleSel) {
      a4ScaleSel.addEventListener('change', () => {
        this._cfg.a4ScaleMode = a4ScaleSel.value || 'card';
      });
    }

    const ttlSel = document.getElementById('certShareTtl');
    if (ttlSel) {
      ttlSel.addEventListener('change', () => {
        this._cfg.shareTtlMinutes = Number(ttlSel.value || 60);
      });
    }

    const shareFmtSel = document.getElementById('certShareFmt');
    if (shareFmtSel) {
      shareFmtSel.addEventListener('change', () => {
        this._cfg.shareFormat = shareFmtSel.value || 'jpg';
      });
    }

    const btnJpg = document.getElementById('btnCertDlJpg');
    if (btnJpg) btnJpg.addEventListener('click', () => this._downloadJpg());

    const btnPdf = document.getElementById('btnCertDlPdf');
    if (btnPdf) btnPdf.addEventListener('click', () => this._downloadA4Pdf());

    const btnNativeShare = document.getElementById('btnCertNativeShare');
    if (btnNativeShare) btnNativeShare.addEventListener('click', () => this._nativeMobileShare());

    const btnCreateShare = document.getElementById('btnCertCreateShare');
    if (btnCreateShare) btnCreateShare.addEventListener('click', () => this._createExpiringShare());
  },

  /* ==================== 4. ระบบลากกล่องปิดข้อมูลลับ (PDPA Redaction) ==================== */

  _bindRedactCanvasPointers(updateRedactUi) {
    const canvas = document.getElementById('certPreviewCanvas');
    if (!canvas) return;

    const getNormPoint = (e) => {
      const rect = canvas.getBoundingClientRect();
      const docHeightRatio = this._getDocAreaHeightRatio();
      const px = (e.clientX - rect.left) / rect.width;
      const pyFull = (e.clientY - rect.top) / rect.height;
      const py = pyFull / docHeightRatio;
      return {
        x: Math.min(1, Math.max(0, px)),
        y: Math.min(1, Math.max(0, py))
      };
    };

    canvas.addEventListener('pointerdown', (e) => {
      if (!this._redactMode) return;
      e.preventDefault();
      canvas.setPointerCapture(e.pointerId);
      const pt = getNormPoint(e);
      this._redactDragStart = pt;
      this._redactDraftBox = { x: pt.x, y: pt.y, w: 0, h: 0 };
    });

    canvas.addEventListener('pointermove', (e) => {
      if (!this._redactMode || !this._redactDragStart) return;
      e.preventDefault();
      const pt = getNormPoint(e);
      this._redactDraftBox = {
        x: Math.min(this._redactDragStart.x, pt.x),
        y: Math.min(this._redactDragStart.y, pt.y),
        w: Math.abs(pt.x - this._redactDragStart.x),
        h: Math.abs(pt.y - this._redactDragStart.y)
      };
      this._redrawMainCanvas();
    });

    const finishDrag = (e) => {
      if (!this._redactMode || !this._redactDragStart) return;
      if (canvas.hasPointerCapture && canvas.hasPointerCapture(e.pointerId)) {
        canvas.releasePointerCapture(e.pointerId);
      }
      if (this._redactDraftBox && this._redactDraftBox.w > 0.012 && this._redactDraftBox.h > 0.012) {
        this._redactBoxes.push(this._redactDraftBox);
        updateRedactUi();
      }
      this._redactDragStart = null;
      this._redactDraftBox = null;
      this._redrawMainCanvas();
    };

    canvas.addEventListener('pointerup', finishDrag);
    canvas.addEventListener('pointercancel', finishDrag);
  },

  /* ==================== 5. กระดานวาดและเก็บลายเซ็นส่วนตัว ==================== */

  _bindSignaturePadEvents() {
    const btnToggle = document.getElementById('btnCertToggleSigPad');
    const panel = document.getElementById('certSigPadPanel');
    const sigCanvas = document.getElementById('certSigCanvas');
    const btnClear = document.getElementById('btnSigClearCanvas');
    const btnRemove = document.getElementById('btnSigRemoveSaved');
    const btnUseOnce = document.getElementById('btnSigUseOnce');
    const btnSaveCloud = document.getElementById('btnSigSaveCloud');
    const uploadInp = document.getElementById('certSigUploadInput');

    if (btnToggle && panel) {
      btnToggle.addEventListener('click', () => {
        this._sigPadOpen = !this._sigPadOpen;
        panel.classList.toggle('hidden', !this._sigPadOpen);
      });
    }

    if (sigCanvas) {
      const ctx = sigCanvas.getContext('2d');
      ctx.lineCap = 'round';
      ctx.lineJoin = 'round';

      const getPos = (e) => {
        const rect = sigCanvas.getBoundingClientRect();
        return {
          x: ((e.clientX - rect.left) / rect.width) * sigCanvas.width,
          y: ((e.clientY - rect.top) / rect.height) * sigCanvas.height
        };
      };

      sigCanvas.addEventListener('pointerdown', (e) => {
        e.preventDefault();
        sigCanvas.setPointerCapture(e.pointerId);
        this._sigDrawing = true;
        this._sigHasInk = true;
        const p = getPos(e);
        ctx.strokeStyle = this._cfg.inkColor || '#1e3a8a';
        ctx.lineWidth = 4.2;
        ctx.beginPath();
        ctx.moveTo(p.x, p.y);
      });

      sigCanvas.addEventListener('pointermove', (e) => {
        if (!this._sigDrawing) return;
        e.preventDefault();
        const p = getPos(e);
        ctx.lineTo(p.x, p.y);
        ctx.stroke();
      });

      const stopDraw = (e) => {
        if (!this._sigDrawing) return;
        this._sigDrawing = false;
        if (sigCanvas.hasPointerCapture && sigCanvas.hasPointerCapture(e.pointerId)) {
          sigCanvas.releasePointerCapture(e.pointerId);
        }
      };

      sigCanvas.addEventListener('pointerup', stopDraw);
      sigCanvas.addEventListener('pointercancel', stopDraw);

      if (btnClear) {
        btnClear.addEventListener('click', () => {
          ctx.clearRect(0, 0, sigCanvas.width, sigCanvas.height);
          this._sigHasInk = false;
        });
      }
    }

    const extractTrimmedSigDataUrl = () => {
      if (!sigCanvas || !this._sigHasInk) return '';
      return sigCanvas.toDataURL('image/png');
    };

    if (btnUseOnce) {
      btnUseOnce.addEventListener('click', async () => {
        const dataUrl = extractTrimmedSigDataUrl();
        if (!dataUrl) return NEXUS.UI.toast('กรุณาวาดลายเซ็นในกรอบก่อน', 'warning');
        this._sigDataUrl = dataUrl;
        this._sigImg = await this._loadImage(dataUrl);
        this._sigPadOpen = false;
        if (panel) panel.classList.add('hidden');
        this._redrawMainCanvas();
        NEXUS.UI.toast('นำลายเซ็นมาวางบนสำเนาแล้ว', 'success');
      });
    }

    if (btnSaveCloud) {
      btnSaveCloud.addEventListener('click', async () => {
        const dataUrl = extractTrimmedSigDataUrl();
        if (!dataUrl) return NEXUS.UI.toast('กรุณาวาดลายเซ็นในกรอบก่อนบันทึก', 'warning');
        try {
          NEXUS.UI.showLoading('กำลังบันทึกลายเซ็นส่วนตัวลงพื้นที่ Private...');
          await NEXUS.MOD_PIN.callApi('wallet_signature_save', { dataUrl });
          this._sigDataUrl = dataUrl;
          this._sigImg = await this._loadImage(dataUrl);
          NEXUS.MOD_PIN._hasSignature = true;
          this._sigPadOpen = false;
          if (panel) panel.classList.add('hidden');
          this._redrawMainCanvas();
          NEXUS.UI.toast('บันทึกลายเซ็นส่วนตัวเรียบร้อยแล้ว (ครั้งต่อไปจะโหลดให้อัตโนมัติ)', 'success');
        } catch (err) {
          NEXUS.UI.toast(err.message || 'บันทึกลายเซ็นไม่สำเร็จ', 'error');
        } finally {
          NEXUS.UI.hideLoading();
        }
      });
    }

    if (btnRemove) {
      btnRemove.addEventListener('click', async () => {
        try {
          NEXUS.UI.showLoading('กำลังลบลายเซ็นเดิม...');
          await NEXUS.MOD_PIN.callApi('wallet_signature_save', { dataUrl: '' });
          this._sigDataUrl = '';
          this._sigImg = null;
          NEXUS.MOD_PIN._hasSignature = false;
          this._redrawMainCanvas();
          NEXUS.UI.toast('ลบลายเซ็นเดิมเรียบร้อยแล้ว', 'info');
        } catch (err) {
          NEXUS.UI.toast(err.message || 'ลบลายเซ็นไม่สำเร็จ', 'error');
        } finally {
          NEXUS.UI.hideLoading();
        }
      });
    }

    if (uploadInp) {
      uploadInp.addEventListener('change', async (e) => {
        const file = e.target.files && e.target.files[0];
        if (!file) return;
        try {
          const dataUrl = await this._readFileAsDataUrl(file);
          const img = await this._loadImage(dataUrl);
          if (sigCanvas) {
            const ctx = sigCanvas.getContext('2d');
            ctx.clearRect(0, 0, sigCanvas.width, sigCanvas.height);
            const ratio = Math.min((sigCanvas.width - 20) / img.width, (sigCanvas.height - 20) / img.height);
            const dw = img.width * ratio;
            const dh = img.height * ratio;
            ctx.drawImage(img, (sigCanvas.width - dw) / 2, (sigCanvas.height - dh) / 2, dw, dh);
            this._sigHasInk = true;
            NEXUS.UI.toast('นำเข้ารูปลายเซ็นลงกระดานแล้ว กด "บันทึกไว้ใช้ตลอด" หรือ "ใช้เฉพาะครั้งนี้"', 'success');
          }
        } catch (err) {
          NEXUS.UI.toast('ไม่สามารถอ่านรูปลายเซ็นนี้ได้', 'error');
        }
        uploadInp.value = '';
      });
    }
  },

  /* ==================== 6. Canvas Renderer (ความคมชัดสูง + ขีดคร่อม + ลายเซ็น) ==================== */

  _getDocAreaHeightRatio() {
    if (!this._srcImg) return 1;
    const { docH, totalH } = this._computeCanvasMetrics();
    return totalH > 0 ? (docH / totalH) : 1;
  },

  _computeCanvasMetrics() {
    const img = this._srcImg;
    const maxW = 1650;
    const scale = img.naturalWidth > maxW ? (maxW / img.naturalWidth) : 1;
    const docW = Math.max(400, Math.round(img.naturalWidth * scale));
    const docH = Math.max(260, Math.round(img.naturalHeight * scale));
    const extraH = (this._cfg.certBlockEnabled && this._cfg.certPosition === 'below')
      ? Math.max(190, Math.round(docW * 0.25))
      : 0;
    return { docW, docH, extraH, totalH: docH + extraH };
  },

  _redrawMainCanvas() {
    const canvas = document.getElementById('certPreviewCanvas');
    if (!canvas || !this._srcImg) return;
    this._renderToCanvas(canvas, true);
  },

  _renderToCanvas(canvas, includeDraftBox = false) {
    const { docW, docH, extraH, totalH } = this._computeCanvasMetrics();
    canvas.width = docW;
    canvas.height = totalH;

    const ctx = canvas.getContext('2d');
    ctx.fillStyle = '#ffffff';
    ctx.fillRect(0, 0, docW, totalH);

    // 1. วาดรูปเอกสารต้นฉบับ (หรือฉบับขาว-ดำ)
    const source = (this._cfg.bwMode && this._bwCanvas) ? this._bwCanvas : this._srcImg;
    ctx.drawImage(source, 0, 0, docW, docH);

    // เส้นขอบบางๆ รอบบัตรกรณีเพิ่มขอบขาวด้านล่าง
    if (extraH > 0) {
      ctx.strokeStyle = 'rgba(15, 23, 42, 0.14)';
      ctx.lineWidth = Math.max(1, Math.round(docW * 0.0015));
      ctx.strokeRect(0, 0, docW, docH);
    }

    // 2. วาดกล่องสีดำปิดข้อมูลลับ (PDPA Redaction)
    ctx.save();
    ctx.fillStyle = '#090d16';
    this._redactBoxes.forEach(b => {
      ctx.fillRect(b.x * docW, b.y * docH, b.w * docW, b.h * docH);
    });
    if (includeDraftBox && this._redactDraftBox) {
      const d = this._redactDraftBox;
      ctx.fillStyle = 'rgba(190, 18, 60, 0.45)';
      ctx.fillRect(d.x * docW, d.y * docH, d.w * docW, d.h * docH);
      ctx.strokeStyle = '#be123c';
      ctx.lineWidth = 3;
      ctx.strokeRect(d.x * docW, d.y * docH, d.w * docW, d.h * docH);
    }
    ctx.restore();

    // 3. วาดขีดคร่อม 2 เส้นขนาน + ข้อความวัตถุประสงค์
    if (this._cfg.watermarkEnabled) {
      this._drawWatermark(ctx, docW, docH);
    }

    // 4. วาดบล็อก "สำเนาถูกต้อง" + ลายเซ็น + ชื่อวงเล็บ + วันที่
    if (this._cfg.certBlockEnabled) {
      this._drawCertifiedBlock(ctx, docW, docH, extraH, totalH);
    }
  },

  _drawWatermark(ctx, docW, docH) {
    const rawPurpose = String(this._cfg.purpose || '').trim() || 'ใช้สำหรับประกอบธุรกรรมที่ระบุเท่านั้น';
    const purposeText = this._cfg.thaiDigits ? this._toThaiDigits(rawPurpose) : rawPurpose;
    const todayStr = this._formatTodayTH(this._cfg.thaiDigits);
    const ink = this._cfg.inkColor || '#1e3a8a';
    const alpha = Math.min(1, Math.max(0.25, Number(this._cfg.watermarkOpacity || 82) / 100));
    const angleRad = (Number(this._cfg.watermarkAngle || -28) * Math.PI) / 180;

    const diag = Math.sqrt(docW * docW + docH * docH);
    const fontSize = Math.max(20, Math.min(54, Math.round(docW * 0.036)));
    const subFontSize = Math.max(15, Math.round(fontSize * 0.72));
    const bandHalf = Math.round(fontSize * (this._cfg.includeDateInWatermark ? 1.55 : 1.05));
    const lineWidth = Math.max(2.5, Math.round(docW * 0.0032));

    ctx.save();
    ctx.beginPath();
    ctx.rect(0, 0, docW, docH);
    ctx.clip();

    ctx.translate(docW / 2, docH / 2);
    ctx.rotate(angleRad);
    ctx.globalAlpha = alpha;
    ctx.strokeStyle = ink;
    ctx.fillStyle = ink;

    ctx.fillStyle = 'rgba(255, 255, 255, 0.52)';
    ctx.fillRect(-diag, -bandHalf, diag * 2, bandHalf * 2);

    ctx.lineWidth = lineWidth;
    ctx.beginPath();
    ctx.moveTo(-diag, -bandHalf);
    ctx.lineTo(diag, -bandHalf);
    ctx.moveTo(-diag, bandHalf);
    ctx.lineTo(diag, bandHalf);
    ctx.stroke();

    ctx.fillStyle = ink;
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.font = `700 ${fontSize}px 'Sarabun', 'Prompt', sans-serif`;

    const maxTextW = docW * 0.96;
    if (this._cfg.includeDateInWatermark) {
      ctx.fillText(purposeText, 0, -Math.round(fontSize * 0.38), maxTextW);
      ctx.font = `600 ${subFontSize}px 'Sarabun', 'Prompt', sans-serif`;
      ctx.fillText(`วันที่ ${todayStr}`, 0, Math.round(fontSize * 0.62), maxTextW);
    } else {
      ctx.fillText(purposeText, 0, 0, maxTextW);
    }

    ctx.restore();
  },

  _drawCertifiedBlock(ctx, docW, docH, extraH, totalH) {
    const ink = this._cfg.inkColor || '#1e3a8a';
    const pos = this._cfg.certPosition || 'below';
    const rawSigner = String(this._cfg.signerName || '').trim();
    const signerLine = rawSigner ? `(${this._cfg.thaiDigits ? this._toThaiDigits(rawSigner) : rawSigner})` : '';
    const dateLine = `วันที่ ${this._formatTodayTH(this._cfg.thaiDigits)}`;

    const baseFont = Math.max(17, Math.min(36, Math.round(docW * 0.025)));
    const smallFont = Math.max(14, Math.round(baseFont * 0.86));
    const sigH = Math.round(baseFont * 2.25);
    const sigMaxW = Math.round(docW * 0.28);

    const blockW = Math.round(Math.max(docW * 0.36, baseFont * 12));
    const blockH = Math.round(baseFont * 1.45 + sigH + (signerLine ? baseFont * 1.3 : 0) + smallFont * 1.45);

    let centerX = docW - Math.round(blockW * 0.56);
    let topY = docH + Math.max(12, Math.round((extraH - blockH) / 2));

    if (pos === 'below') {
      centerX = docW * 0.68;
      topY = docH + Math.max(12, Math.round((extraH - blockH) / 2));
    } else if (pos === 'bottom-right') {
      centerX = docW - Math.round(blockW * 0.54);
      topY = docH - blockH - Math.round(docH * 0.03);
    } else if (pos === 'bottom-center') {
      centerX = docW * 0.5;
      topY = docH - blockH - Math.round(docH * 0.03);
    } else if (pos === 'bottom-left') {
      centerX = Math.round(blockW * 0.54);
      topY = docH - blockH - Math.round(docH * 0.03);
    }

    ctx.save();

    if (pos !== 'below') {
      const pad = Math.round(baseFont * 0.55);
      ctx.fillStyle = 'rgba(255, 255, 255, 0.82)';
      this._roundRect(ctx, centerX - blockW / 2 - pad, topY - pad, blockW + pad * 2, blockH + pad * 2, 10);
      ctx.fill();
    }

    ctx.fillStyle = ink;
    ctx.textAlign = 'center';
    ctx.textBaseline = 'top';

    let y = topY;
    ctx.font = `700 ${baseFont}px 'Sarabun', 'Prompt', sans-serif`;
    ctx.fillText('สำเนาถูกต้อง', centerX, y);
    y += Math.round(baseFont * 1.38);

    if (this._sigImg) {
      const ratio = Math.min(sigMaxW / this._sigImg.width, sigH / this._sigImg.height);
      const dw = this._sigImg.width * ratio;
      const dh = this._sigImg.height * ratio;
      ctx.drawImage(this._sigImg, centerX - dw / 2, y + (sigH - dh) / 2, dw, dh);
    } else {
      ctx.strokeStyle = ink;
      ctx.lineWidth = Math.max(1.5, Math.round(docW * 0.0014));
      ctx.setLineDash([4, 4]);
      ctx.beginPath();
      ctx.moveTo(centerX - blockW * 0.34, y + sigH * 0.72);
      ctx.lineTo(centerX + blockW * 0.34, y + sigH * 0.72);
      ctx.stroke();
      ctx.setLineDash([]);
    }
    y += sigH + Math.round(baseFont * 0.15);

    if (signerLine) {
      ctx.font = `600 ${smallFont}px 'Sarabun', 'Prompt', sans-serif`;
      ctx.fillText(signerLine, centerX, y, blockW);
      y += Math.round(smallFont * 1.35);
    }

    ctx.font = `500 ${Math.round(smallFont * 0.92)}px 'Sarabun', 'Prompt', sans-serif`;
    ctx.fillText(dateLine, centerX, y, blockW);

    ctx.restore();
  },

  /* ==================== 7. ส่งออก JPG, PDF A4, แชร์มือถือ และสร้างลิงก์แชร์+QR หมดอายุ ==================== */

  _buildExportCanvas() {
    const c = document.createElement('canvas');
    this._renderToCanvas(c, false);
    return c;
  },

  async _exportJpgBlob() {
    const canvas = this._buildExportCanvas();
    return await new Promise((resolve, reject) => {
      canvas.toBlob(
        (b) => (b ? resolve(b) : reject(new Error('ไม่สามารถสร้างไฟล์รูปสำเนาได้'))),
        'image/jpeg',
        0.92
      );
    });
  },

  async _exportA4PdfBytes() {
    if (!window.PDFLib || !window.PDFLib.PDFDocument) {
      throw new Error('ไม่พบไลบรารี pdf-lib กรุณาตรวจสอบ index.html');
    }
    const jpgBlob = await this._exportJpgBlob();
    const jpgBytes = new Uint8Array(await jpgBlob.arrayBuffer());

    const pdfDoc = await window.PDFLib.PDFDocument.create();
    const a4W = 595.28;
    const a4H = 841.89;
    const margin = 42;
    const page = pdfDoc.addPage([a4W, a4H]);

    const jpgImg = await pdfDoc.embedJpg(jpgBytes);
    const imgW = jpgImg.width;
    const imgH = jpgImg.height;

    const maxDrawW = this._cfg.a4ScaleMode === 'card'
      ? Math.round(a4W * 0.56)
      : (a4W - margin * 2);
    const maxDrawH = a4H - margin * 2;
    const ratio = Math.min(maxDrawW / imgW, maxDrawH / imgH);
    const drawW = imgW * ratio;
    const drawH = imgH * ratio;

    const x = (a4W - drawW) / 2;
    const y = this._cfg.a4ScaleMode === 'card'
      ? Math.max(margin, a4H - drawH - 120)
      : (a4H - drawH) / 2;

    page.drawImage(jpgImg, { x, y, width: drawW, height: drawH });
    return await pdfDoc.save();
  },

  async _downloadJpg() {
    try {
      NEXUS.UI.showLoading('กำลังสร้างภาพสำเนาถูกต้อง (JPG)...');
      const blob = await this._exportJpgBlob();
      const name = this._makeOutFilename('jpg');
      this._triggerDownload(blob, name);
      NEXUS.UI.toast(`ดาวน์โหลด ${name} เรียบร้อยแล้ว`, 'success');
    } catch (err) {
      NEXUS.UI.toast(err.message || 'ดาวน์โหลด JPG ไม่สำเร็จ', 'error');
    } finally {
      NEXUS.UI.hideLoading();
    }
  },

  async _downloadA4Pdf() {
    try {
      NEXUS.UI.showLoading('กำลังจัดหน้า A4 และสร้างไฟล์ PDF...');
      const pdfBytes = await this._exportA4PdfBytes();
      const blob = new Blob([pdfBytes], { type: 'application/pdf' });
      const name = this._makeOutFilename('pdf');
      this._triggerDownload(blob, name);
      NEXUS.UI.toast(`ดาวน์โหลด ${name} เรียบร้อยแล้ว`, 'success');
    } catch (err) {
      NEXUS.UI.toast(err.message || 'สร้างไฟล์ PDF ไม่สำเร็จ', 'error');
    } finally {
      NEXUS.UI.hideLoading();
    }
  },

  async _nativeMobileShare() {
    try {
      NEXUS.UI.showLoading('กำลังเตรียมไฟล์สำหรับแชร์...');
      const blob = await this._exportJpgBlob();
      const file = new File([blob], this._makeOutFilename('jpg'), { type: 'image/jpeg' });
      NEXUS.UI.hideLoading();

      if (navigator.canShare && navigator.canShare({ files: [file] })) {
        await navigator.share({
          title: `สำเนาถูกต้อง: ${this._doc.title}`,
          text: this._cfg.purpose || `สำเนาถูกต้อง ${this._doc.title}`,
          files: [file]
        });
      } else {
        NEXUS.UI.toast('เบราว์เซอร์นี้ไม่รองรับแชร์ไฟล์ตรง แนะนำใช้ปุ่ม "โหลด JPG" หรือ "สร้างลิงก์แชร์ชั่วคราว"', 'info');
      }
    } catch (err) {
      NEXUS.UI.hideLoading();
      if (err && err.name !== 'AbortError') {
        NEXUS.UI.toast('ไม่สามารถเปิดเมนูแชร์ของเครื่องได้', 'warning');
      }
    }
  },

  async _createExpiringShare() {
    const purpose = String(this._cfg.purpose || '').trim();
    if (!purpose) {
      const inp = document.getElementById('certPurposeInput');
      if (inp) inp.focus();
      return NEXUS.UI.toast('เพื่อความปลอดภัย กรุณาระบุข้อความ "ใช้สำหรับ...เท่านั้น" ก่อนสร้างลิงก์แชร์', 'warning');
    }

    if (!this._cfg.watermarkEnabled) {
      this._cfg.watermarkEnabled = true;
      const chk = document.getElementById('certWmEnabled');
      if (chk) chk.checked = true;
      const wmOpts = document.getElementById('certWmOptions');
      if (wmOpts) wmOpts.classList.remove('hidden');
      this._redrawMainCanvas();
    }

    const fmt = this._cfg.shareFormat === 'pdf' ? 'pdf' : 'jpg';
    const ttlMinutes = Number(this._cfg.shareTtlMinutes || 60);

    try {
      NEXUS.UI.showLoading('กำลังสร้างไฟล์สำเนาและออกลิงก์แชร์หมดอายุอัตโนมัติ...');

      let base64 = '';
      let mimeType = 'image/jpeg';
      let fileName = this._makeOutFilename('jpg');

      if (fmt === 'pdf') {
        const pdfBytes = await this._exportA4PdfBytes();
        base64 = this._uint8ToBase64(pdfBytes);
        mimeType = 'application/pdf';
        fileName = this._makeOutFilename('pdf');
      } else {
        const jpgBlob = await this._exportJpgBlob();
        const dataUrl = await this._readFileAsDataUrl(jpgBlob);
        base64 = dataUrl.includes(',') ? dataUrl.split(',')[1] : dataUrl;
      }

      const res = await NEXUS.MOD_PIN.callApi('wallet_share_create', {
        docId: this._doc.id,
        docTitle: this._doc.title,
        purpose,
        ttlMinutes,
        file: { base64, base64Data: base64, mimeType, fileName }
      });

      NEXUS.UI.hideLoading();

      if (res && res.share) {
        NEXUS.MOD_PIN.refreshShares(true);
        NEXUS.UI.toast('สร้างลิงก์แชร์ชั่วคราวและ QR Code เรียบร้อยแล้ว', 'success');
        NEXUS.MOD_PIN.openShareQrModal(res.share);
      }
    } catch (err) {
      NEXUS.UI.hideLoading();
      NEXUS.UI.toast(err.message || 'สร้างลิงก์แชร์ไม่สำเร็จ', 'error');
    }
  },

  /* ==================== 8. Helpers ==================== */

  _buildBwCacheCanvas(img) {
    const maxW = 1650;
    const scale = img.naturalWidth > maxW ? (maxW / img.naturalWidth) : 1;
    const w = Math.max(1, Math.round(img.naturalWidth * scale));
    const h = Math.max(1, Math.round(img.naturalHeight * scale));

    const c = document.createElement('canvas');
    c.width = w;
    c.height = h;
    const ctx = c.getContext('2d');
    ctx.drawImage(img, 0, 0, w, h);

    const imgData = ctx.getImageData(0, 0, w, h);
    const data = imgData.data;
    const contrast = 1.16;

    for (let i = 0; i < data.length; i += 4) {
      const gray = 0.299 * data[i] + 0.587 * data[i + 1] + 0.114 * data[i + 2];
      let adj = (gray - 128) * contrast + 132;
      if (adj < 0) adj = 0;
      else if (adj > 255) adj = 255;
      data[i] = adj;
      data[i + 1] = adj;
      data[i + 2] = adj;
    }

    ctx.putImageData(imgData, 0, 0);
    return c;
  },

  _loadImage(src) {
    return new Promise((resolve, reject) => {
      const img = new Image();
      img.onload = () => resolve(img);
      img.onerror = () => reject(new Error('ไม่สามารถเปิดไฟล์ภาพได้'));
      img.src = src;
    });
  },

  _readFileAsDataUrl(blobOrFile) {
    return new Promise((resolve, reject) => {
      const reader = new FileReader();
      reader.onload = () => resolve(String(reader.result || ''));
      reader.onerror = () => reject(new Error('ไม่สามารถอ่านข้อมูลไฟล์ได้'));
      reader.readAsDataURL(blobOrFile);
    });
  },

  _uint8ToBase64(bytes) {
    let binary = '';
    const chunk = 0x8000;
    for (let i = 0; i < bytes.length; i += chunk) {
      const sub = bytes.subarray(i, i + chunk);
      binary += String.fromCharCode.apply(null, sub);
    }
    return btoa(binary);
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

  _formatTodayTH(useThaiDigits) {
    const str = new Date().toLocaleDateString('th-TH', {
      day: 'numeric',
      month: 'short',
      year: 'numeric'
    });
    return useThaiDigits ? this._toThaiDigits(str) : str;
  },

  _toThaiDigits(str) {
    const th = ['๐', '๑', '๒', '๓', '๔', '๕', '๖', '๗', '๘', '๙'];
    return String(str || '').replace(/[0-9]/g, d => th[Number(d)]);
  },

  _makeOutFilename(ext) {
    const now = new Date();
    const stamp = `${now.getFullYear() + 543}${String(now.getMonth() + 1).padStart(2, '0')}${String(now.getDate()).padStart(2, '0')}`;
    const safeTitle = String((this._doc && this._doc.title) || 'document').replace(/[\\/:*?"<>|\s]+/g, '_').slice(0, 36);
    return `สำเนาถูกต้อง_${safeTitle}_${stamp}.${ext}`;
  },

  _triggerDownload(blob, filename) {
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = filename;
    a.click();
    setTimeout(() => URL.revokeObjectURL(url), 5000);
  }
};
