/**
 * js/07f_mod_pin_slip_scanner.js (v1.0 — ไฟล์ที่ 4/5: Slip-to-Expense Auto-Logger)
 * ส่วนขยายของ NEXUS.MOD_PIN (โหลดต่อท้าย js/07c_mod_pin_finance.js ใน index.html — ไม่ต้องแก้ 07c และไม่ต้องแก้ Apps Script)
 * ความสามารถหลัก [ข้อ 3]:
 *   1. แทรกปุ่ม "📷 สแกนสลิปลงรายจ่าย" เข้าในแท็บ "การเงิน & บิล" ของคลังลับ PIN อัตโนมัติ
 *   2. อ่านสลิป 2 ชั้นความแม่นยำสูง:
 *      - ชั้นที่ 1 (0.1 วิ บนเครื่อง): อ่าน BOT Mini-QR ผ่าน NEXUS.QR_ENGINE -> ได้ธนาคารต้นทาง + เลขอ้างอิงสลิป (Ref ID)
 *      - ชั้นที่ 2 (Thai OCR): เรียก wallet_ocr (ใช้ PIN Token ที่ปลดล็อกอยู่แล้ว) แกะยอดเงินบาท, วันที่โอน และผู้รับเงิน
 *   3. Duplicate Slip Guard: ตรวจเช็ก Ref ID ของสลิป ป้องกันการเผลอโยนสลิปใบเดิมลงรายจ่ายซ้ำ
 *   4. Smart Bill Matcher: จับคู่ยอดโอนและชื่อผู้รับกับรายการ "บิลรอจ่ายเดือนนี้" อัตโนมัติ
 *      กด [✓ ใช้สลิปนี้ตัดยอดบิล] หรือ [บันทึกเป็นรายจ่ายด่วน] ได้ในคลิกเดียว (รองรับวางภาพ Ctrl+V ด้วย)
 */
window.NEXUS = window.NEXUS || {};
NEXUS.MOD_PIN = NEXUS.MOD_PIN || {};

NEXUS.SLIP_SCANNER = {
  _hooked: false,
  _pasteBound: false,
  _scanning: false,
  _lastScanResult: null,

  REF_STORE_MAX: 250,

  // รหัสธนาคารผู้โอนมาตรฐาน BOT Mini-QR (Tag 00 -> Subtag 01)
  BOT_BANK_CODES: {
    '002': 'ธนาคารกรุงเทพ (BBL)',
    '004': 'ธนาคารกสิกรไทย (KBANK)',
    '006': 'ธนาคารกรุงไทย (KTB)',
    '011': 'ธนาคารทหารไทยธนชาต (ttb)',
    '014': 'ธนาคารไทยพาณิชย์ (SCB)',
    '022': 'ธนาคารซีไอเอ็มบี (CIMB)',
    '024': 'ธนาคารยูโอบี (UOB)',
    '025': 'ธนาคารกรุงศรีอยุธยา (BAY)',
    '030': 'ธนาคารออมสิน (GSB)',
    '033': 'ธนาคารอาคารสงเคราะห์ (GHB)',
    '034': 'ธนาคารเพื่อการเกษตรฯ (BAAC)',
    '067': 'ธนาคารทิสโก้ (TISCO)',
    '069': 'ธนาคารเกียรตินาคินภัทร (KKP)',
    '070': 'ธนาคารไอซีบีซี (ICBC)',
    '073': 'ธนาคารแลนด์ แอนด์ เฮ้าส์ (LH)'
  },

  TH_MONTHS_MAP: {
    'ม.ค.': 1, 'มกราคม': 1, 'jan': 1,
    'ก.พ.': 2, 'กุมภาพันธ์': 2, 'feb': 2,
    'มี.ค.': 3, 'มีนาคม': 3, 'mar': 3,
    'เม.ย.': 4, 'เมษายน': 4, 'apr': 4,
    'พ.ค.': 5, 'พฤษภาคม': 5, 'may': 5,
    'มิ.ย.': 6, 'มิถุนายน': 6, 'jun': 6,
    'ก.ค.': 7, 'กรกฎาคม': 7, 'jul': 7,
    'ส.ค.': 8, 'สิงหาคม': 8, 'aug': 8,
    'ก.ย.': 9, 'กันยายน': 9, 'sep': 9,
    'ต.ค.': 10, 'ตุลาคม': 10, 'oct': 10,
    'พ.ย.': 11, 'พฤศจิกายน': 11, 'nov': 11,
    'ธ.ค.': 12, 'ธันวาคม': 12, 'dec': 12
  },

  // คีย์เวิร์ดช่วยจับคู่ชื่อผู้รับบนสลิปเข้ากับบิลประจำเดือน
  BILLER_ALIASES: [
    { billRe: /ค่าไฟ|ไฟฟ้า|pea|mea/i, slipRe: /ไฟฟ้า|การไฟฟ้า|pea|mea|electricity/i },
    { billRe: /ค่าน้ำ|ประปา|pwa|mwa/i, slipRe: /ประปา|การประปา|pwa|mwa|waterworks/i },
    { billRe: /spay|shopee/i, slipRe: /spaylater|shopee|seamoney|ช้อปปี้/i },
    { billRe: /ais|เอไอเอส|มือถือ|เน็ต/i, slipRe: /\bais\b|awn|แอดวานซ์|เอไอเอส/i },
    { billRe: /true|ทรู|dtac|ดีแทค/i, slipRe: /true|ทรู|dtac|ดีแทค|tuc/i },
    { billRe: /ktc|บัตรเครดิต/i, slipRe: /\bktc\b|บัตรกรุงไทย|credit\s*card|บัตรเครดิต/i },
    { billRe: /สหกรณ์/i, slipRe: /สหกรณ์/i },
    { billRe: /ประกัน/i, slipRe: /ประกันภัย|ประกันชีวิต|วิริยะ|ทิพย|เมืองไทย|เอไอเอ/i }
  ],

  /* ==================== 1. ติดตั้ง Zero-Touch Hook เข้ากับแท็บการเงิน ==================== */

  init() {
    if (this._hooked) return;
    this._injectStylesOnce();
    this._hookFinanceTab();
    this._bindPasteOnce();
    this._hooked = true;
  },

  _injectStylesOnce() {
    if (document.getElementById('nxPinSlipScannerV1Styles')) return;
    const style = document.createElement('style');
    style.id = 'nxPinSlipScannerV1Styles';
    style.textContent = `
      .slp-wrap { display: flex; flex-direction: column; gap: 12px; }
      .slp-stage {
        display: grid;
        grid-template-columns: minmax(0, 175px) minmax(0, 1fr);
        gap: 12px;
        align-items: start;
      }
      .slp-thumb-box {
        border-radius: 12px;
        border: 1px solid var(--border-color, #e2e8f0);
        background: var(--bg-subtle, #f8fafc);
        overflow: hidden;
        display: flex;
        flex-direction: column;
        align-items: center;
        justify-content: center;
        min-height: 185px;
        padding: 6px;
        text-align: center;
      }
      .slp-thumb-box img {
        max-width: 100%;
        max-height: 230px;
        border-radius: 8px;
        object-fit: contain;
        cursor: zoom-in;
      }
      .slp-chip-row {
        display: flex;
        flex-wrap: wrap;
        gap: 6px;
        margin-bottom: 6px;
      }
      .slp-match-card {
        padding: 11px 13px;
        border-radius: 12px;
        background: rgba(22, 163, 74, 0.09);
        border: 1.5px solid rgba(22, 163, 74, 0.38);
        border-left: 4px solid #16a34a;
        display: flex;
        flex-direction: column;
        gap: 8px;
      }
      .slp-dup-card {
        padding: 10px 12px;
        border-radius: 11px;
        background: rgba(217, 119, 6, 0.12);
        border: 1px solid rgba(217, 119, 6, 0.4);
        border-left: 4px solid #d97706;
        font-size: 0.8rem;
        line-height: 1.45;
      }
      .slp-mode-tabs {
        display: grid;
        grid-template-columns: repeat(2, minmax(0, 1fr));
        gap: 6px;
        padding: 3px;
        border-radius: 11px;
        background: var(--bg-subtle, #f1f5f9);
        border: 1px solid var(--border-color, #e2e8f0);
      }
      .slp-mode-btn {
        border: none;
        background: transparent;
        color: var(--text-secondary, #475569);
        font-size: 0.79rem;
        font-weight: 700;
        padding: 7px 8px;
        border-radius: 8px;
        cursor: pointer;
        transition: all 0.14s ease;
      }
      .slp-mode-btn.active {
        background: var(--navy-800, #0f2544);
        color: #ffffff;
      }
      @media (max-width: 640px) {
        .slp-stage { grid-template-columns: 1fr; }
        .slp-thumb-box { min-height: 120px; }
        .slp-thumb-box img { max-height: 165px; }
      }
    `;
    document.head.appendChild(style);
  },

  _hookFinanceTab() {
    if (!NEXUS.MOD_PIN || typeof NEXUS.MOD_PIN._bindFinanceTabEvents !== 'function') return;
    if (NEXUS.MOD_PIN._slipScannerHooked) return;
    NEXUS.MOD_PIN._slipScannerHooked = true;

    const origBind = NEXUS.MOD_PIN._bindFinanceTabEvents.bind(NEXUS.MOD_PIN);
    NEXUS.MOD_PIN._bindFinanceTabEvents = (el) => {
      origBind(el);
      this._injectSlipButton(el);
    };

    // เพิ่มเมธอดสาธารณะบน NEXUS.MOD_PIN เพื่อเรียกเปิดจากที่อื่นได้
    NEXUS.MOD_PIN.openFinanceSlipScannerModal = () => this.openModal();
  },

  _injectSlipButton(el) {
    if (!el) return;
    const strip = el.querySelector('.fin-action-strip');
    if (!strip || strip.querySelector('#btnFinScanSlip')) return;

    const btn = document.createElement('button');
    btn.type = 'button';
    btn.id = 'btnFinScanSlip';
    btn.className = 'btn btn-gold btn-sm';
    btn.title = 'อัปโหลดหรือวางภาพสลิปโอนเงิน เพื่อแกะยอดเงินและตัดยอดบิลอัตโนมัติ';
    btn.innerHTML = '<i data-lucide="scan-line"></i> สแกนสลิปลงรายจ่าย';
    btn.addEventListener('click', () => this.openModal());

    const refNode = strip.querySelector('#btnFinAddExpense');
    if (refNode && refNode.nextSibling) {
      strip.insertBefore(btn, refNode.nextSibling);
    } else {
      strip.appendChild(btn);
    }
    if (window.lucide) window.lucide.createIcons({ nodes: [btn] });
  },

  _bindPasteOnce() {
    if (this._pasteBound) return;
    this._pasteBound = true;

    document.addEventListener('paste', (e) => {
      if (!document.getElementById('finSlipScannerModalRoot')) return;
      const items = (e.clipboardData && e.clipboardData.items) ? Array.from(e.clipboardData.items) : [];
      const imgItem = items.find(it => it.type && it.type.startsWith('image/'));
      if (!imgItem) return;
      const file = imgItem.getAsFile();
      if (file) {
        e.preventDefault();
        this._processSlipFile(file);
      }
    });
  },

  /* ==================== 2. หน้าต่างสแกนสลิปโอนเงิน (Modal) ==================== */

  openModal() {
    if (!NEXUS.MOD_PIN || !NEXUS.MOD_PIN.isUnlocked()) {
      return NEXUS.UI.toast('กรุณาปลดล็อกคลังลับ PIN ก่อนสแกนสลิป', 'warning');
    }
    if (!NEXUS.MOD_PIN._finData && typeof NEXUS.MOD_PIN._initFinanceData === 'function') {
      NEXUS.MOD_PIN._initFinanceData();
    }

    this._lastScanResult = null;
    const bodyHtml = `
      <div id="finSlipScannerModalRoot" class="slp-wrap">
        <div class="dropzone" id="slpDropzone" style="padding:18px 14px;">
          <i data-lucide="receipt" style="width:28px;height:28px;color:var(--gold-500);"></i>
          <div style="font-weight:700;font-size:0.9rem;">คลิกเลือกรูปสลิปโอนเงิน หรือลากมาวางที่นี่</div>
          <div class="text-xs text-muted" style="margin-top:3px;">
            รองรับสลิปธนาคารไทยทุกค่าย (KTB, KBANK, SCB, BBL, GSB, BAY, ttb) • วางภาพด้วย <code>Ctrl+V</code> ได้ทันที
          </div>
          <input type="file" id="slpFileInput" accept="image/*" class="hidden" />
        </div>

        <div id="slpResultHost">
          <div class="text-xs text-muted" style="text-align:center;padding:6px;">
            ⚡ ระบบจะอ่าน <strong>Mini-QR ธปท.</strong> + <strong>Thai OCR</strong> เพื่อดึงยอดเงิน, วันที่, ผู้รับ และจับคู่ตัดยอดบิลรอจ่ายให้อัตโนมัติ
          </div>
        </div>
      </div>
    `;

    const footerHtml = `
      <button type="button" class="btn btn-outline" onclick="NEXUS.UI.closeModal({force:true})">ปิด</button>
    `;

    NEXUS.UI.openModal('สแกนสลิปโอนเงินลงรายจ่ายอัตโนมัติ', bodyHtml, footerHtml, { large: true });

    const dz = document.getElementById('slpDropzone');
    const finp = document.getElementById('slpFileInput');

    if (dz && finp) {
      dz.addEventListener('click', () => finp.click());
      finp.addEventListener('change', (e) => {
        const f = e.target.files && e.target.files[0];
        if (f) this._processSlipFile(f);
        finp.value = '';
      });
      dz.addEventListener('dragover', (e) => { e.preventDefault(); dz.classList.add('dragover'); });
      dz.addEventListener('dragleave', () => dz.classList.remove('dragover'));
      dz.addEventListener('drop', (e) => {
        e.preventDefault();
        dz.classList.remove('dragover');
        const f = e.dataTransfer && e.dataTransfer.files && e.dataTransfer.files[0];
        if (f && f.type && f.type.startsWith('image/')) this._processSlipFile(f);
      });
    }
  },

  /* ==================== 3. เครื่องยนต์อ่านสลิป 2 ชั้น (BOT Mini-QR + Thai OCR) ==================== */

  async _processSlipFile(file) {
    if (this._scanning || !file) return;
    this._scanning = true;

    const previewUrl = URL.createObjectURL(file);
    try {
      NEXUS.UI.showLoading('กำลังอ่าน Mini-QR และถอดข้อความบนสลิป (Thai OCR)...');
      if (NEXUS.MEDIA_GUARD) NEXUS.MEDIA_GUARD.setProgress(22, 'ชั้นที่ 1: กำลังตรวจ Mini-QR มาตรฐาน ธปท. ...');

      // ชั้นที่ 1: สแกน Mini-QR บนสลิป (0.1 วิ บนเครื่อง)
      let qrInfo = { raw: '', bankCode: '', bankName: '', refId: '', promptPayAmount: 0, promptPayMerchant: '' };
      if (NEXUS.QR_ENGINE && typeof NEXUS.QR_ENGINE.scanImageFile === 'function') {
        try {
          const qrRes = await NEXUS.QR_ENGINE.scanImageFile(file);
          const hits = Array.isArray(qrRes && qrRes.items) ? qrRes.items : [];
          for (const h of hits) {
            const parsedBot = this._parseBotSlipQr(h.data);
            if (parsedBot.refId || parsedBot.bankCode) {
              qrInfo = Object.assign(qrInfo, parsedBot);
              break;
            }
            if (h.analysis && h.analysis.kind === 'promptpay' && h.analysis.parsed) {
              qrInfo.promptPayAmount = Number(h.analysis.parsed.amount || 0);
              qrInfo.promptPayMerchant = String(h.analysis.parsed.merchantName || '');
            }
          }
        } catch (e) {}
      }

      // ชั้นที่ 2: ย่อภาพพอดีอ่าน (1400px) แล้วส่งให้ wallet_ocr ของ NEXUS แกะยอดเงิน/วันที่/ผู้รับ
      if (NEXUS.MEDIA_GUARD) NEXUS.MEDIA_GUARD.setProgress(55, 'ชั้นที่ 2: กำลังถอดยอดเงินและชื่อผู้รับด้วย Thai OCR...');
      const b64Payload = await this._prepareSlipForOcr(file);
      let ocrText = '';
      try {
        const ocrRes = await NEXUS.MOD_PIN.callApi('wallet_ocr', { file: b64Payload });
        ocrText = String((ocrRes && ocrRes.text) || '').trim();
      } catch (ocrErr) {
        NEXUS.UI.toast(`อ่าน OCR ไม่สำเร็จ (${ocrErr.message || ocrErr}) — สามารถกรอกยอดเงินเองด้านล่างได้`, 'warning');
      }

      if (NEXUS.MEDIA_GUARD) NEXUS.MEDIA_GUARD.setProgress(92, 'กำลังจับคู่กับบิลรอจ่ายในเดือนนี้...');
      const parsedOcr = this._parseThaiSlipOcr(ocrText);

      // ผสานข้อมูลจากทั้ง 2 ชั้น (ให้ความสำคัญกับข้อมูลที่แม่นที่สุดของแต่ละชั้น)
      const pin = NEXUS.MOD_PIN;
      const defaultDate = pin._finSelectedYm === pin._finCurrentYm()
        ? pin._finTodayYmd()
        : (pin._finTodayYmd());

      const finalAmount = parsedOcr.amount || qrInfo.promptPayAmount || 0;
      const finalDate = parsedOcr.dateYmd || defaultDate;
      const finalBank = qrInfo.bankName || parsedOcr.bankName || 'โอนผ่านแอปธนาคาร';
      const finalRef = qrInfo.refId || parsedOcr.refId || '';
      const finalRecipient = parsedOcr.recipient || qrInfo.promptPayMerchant || '';
      const suggestedTitle = finalRecipient
        ? `โอน: ${finalRecipient}`
        : `โอนเงิน (${finalBank})`;

      const dupHit = finalRef ? this._findLoggedSlipRef(finalRef) : null;
      const billMatch = this._matchPendingBill({
        dateYmd: finalDate,
        amount: finalAmount,
        recipient: finalRecipient,
        ocrText
      });

      this._lastScanResult = {
        previewUrl,
        amount: finalAmount,
        dateYmd: finalDate,
        bankName: finalBank,
        refId: finalRef,
        recipient: finalRecipient,
        title: suggestedTitle,
        ocrText,
        dupHit,
        billMatch,
        qrDetected: Boolean(qrInfo.refId || qrInfo.bankCode)
      };

      this._renderParsedResultForm(this._lastScanResult);
    } finally {
      this._scanning = false;
      NEXUS.UI.hideLoading();
    }
  },

  async _prepareSlipForOcr(file) {
    let base64 = '';
    let mimeType = file.type || 'image/jpeg';
    if (NEXUS.MEDIA_GUARD && typeof NEXUS.MEDIA_GUARD.compressImageFile === 'function' && file.size > 350 * 1024) {
      try {
        const c = await NEXUS.MEDIA_GUARD.compressImageFile(file, 1400, 0.86);
        if (c && c.base64) {
          base64 = c.base64;
          mimeType = c.mimeType || 'image/jpeg';
        }
      } catch (e) {}
    }
    if (!base64) {
      base64 = await NEXUS.UI.readFileAsBase64(file, { keepOriginal: true });
    }
    const clean = String(base64 || '').replace(/^data:[^;]+;base64,/, '');
    return {
      name: file.name || 'slip.jpg',
      fileName: file.name || 'slip.jpg',
      mimeType,
      base64: clean,
      base64Data: clean
    };
  },

  /**
   * แกะ Mini-QR มาตรฐานธนาคารแห่งประเทศไทย (BOT Verify Slip TLV)
   */
  _parseBotSlipQr(raw) {
    const out = { raw: String(raw || ''), bankCode: '', bankName: '', refId: '' };
    const s = String(raw || '').trim();
    if (s.length < 24 || !s.startsWith('00')) return out;

    const readTlv = (str) => {
      const map = {};
      let i = 0;
      while (i + 4 <= str.length) {
        const tag = str.slice(i, i + 2);
        const len = Number(str.slice(i + 2, i + 4));
        if (!Number.isFinite(len) || len < 0 || i + 4 + len > str.length) break;
        map[tag] = str.slice(i + 4, i + 4 + len);
        i += 4 + len;
      }
      return map;
    };

    const outer = readTlv(s);
    if (!outer['00']) return out;
    const inner = readTlv(outer['00']);
    if (inner['01'] && /^\d{3}$/.test(inner['01'])) {
      out.bankCode = inner['01'];
      out.bankName = this.BOT_BANK_CODES[inner['01']] || `ธนาคารรหัส ${inner['01']}`;
    }
    if (inner['02'] && inner['02'].length >= 8) {
      out.refId = inner['02'].trim();
    }
    return out;
  },

  /**
   * แกะยอดเงิน, วันที่โอน, ชื่อผู้รับ และธนาคาร จากข้อความ OCR ของสลิปธนาคารไทยทุกค่าย
   */
  _parseThaiSlipOcr(rawText) {
    const thDigits = { '๐': '0', '๑': '1', '๒': '2', '๓': '3', '๔': '4', '๕': '5', '๖': '6', '๗': '7', '๘': '8', '๙': '9' };
    const text = String(rawText || '')
      .replace(/[๐-๙]/g, ch => thDigits[ch] || ch)
      .replace(/\r\n?/g, '\n');

    const lines = text.split('\n').map(l => l.trim()).filter(Boolean);

    // 1) แกะยอดเงินบาท (หลีกเลี่ยงบรรทัดค่าธรรมเนียม 0.00)
    let amount = 0;
    const amtPatterns = [
      /(?:จำนวนเงิน|จำนวน|ยอดโอน|ยอดชำระ|Amount)\s*[:：]?\s*(?:฿|THB)?\s*([\d,]+\.\d{2})/i,
      /(?:฿|THB)\s*([\d,]+\.\d{2})/i,
      /([\d,]+\.\d{2})\s*(?:บาท|THB)/i
    ];
    for (const re of amtPatterns) {
      const m = text.match(re);
      if (m) {
        const val = Number(m[1].replace(/,/g, ''));
        if (Number.isFinite(val) && val > 0) {
          amount = val;
          break;
        }
      }
    }
    if (!amount) {
      const candidates = [];
      lines.forEach(line => {
        if (/ค่าธรรมเนียม|fee/i.test(line)) return;
        const ms = line.match(/\b(\d{1,3}(?:,\d{3})*\.\d{2}|\d+\.\d{2})\b/g);
        if (ms) {
          ms.forEach(tok => {
            const v = Number(tok.replace(/,/g, ''));
            if (Number.isFinite(v) && v > 0 && v < 10000000) candidates.push(v);
          });
        }
      });
      if (candidates.length > 0) amount = Math.max(...candidates);
    }

    // 2) แกะวันที่โอน -> YYYY-MM-DD
    let dateYmd = '';
    const mThaiDate = text.match(/(\d{1,2})\s*(ม\.ค\.|ก\.พ\.|มี\.ค\.|เม\.ย\.|พ\.ค\.|มิ\.ย\.|ก\.ค\.|ส\.ค\.|ก\.ย\.|ต\.ค\.|พ\.ย\.|ธ\.ค\.|มกราคม|กุมภาพันธ์|มีนาคม|เมษายน|พฤษภาคม|มิถุนายน|กรกฎาคม|สิงหาคม|กันยายน|ตุลาคม|พฤศจิกายน|ธันวาคม|Jan|Feb|Mar|Apr|May|Jun|Jul|Aug|Sep|Oct|Nov|Dec)[a-z.]*\s*(\d{2,4})/i);
    if (mThaiDate) {
      const dd = Number(mThaiDate[1]);
      const monKey = mThaiDate[2].toLowerCase().slice(0, 4);
      const mm = this.TH_MONTHS_MAP[mThaiDate[2]] || this.TH_MONTHS_MAP[monKey] || this.TH_MONTHS_MAP[mThaiDate[2].toLowerCase().slice(0, 3)] || 0;
      let yy = Number(mThaiDate[3]);
      if (yy < 100) yy += (yy >= 60 ? 2500 : 2000);
      if (yy > 2400) yy -= 543;
      if (dd >= 1 && dd <= 31 && mm >= 1 && mm <= 12 && yy >= 2020 && yy <= 2040) {
        dateYmd = `${yy}-${String(mm).padStart(2, '0')}-${String(dd).padStart(2, '0')}`;
      }
    }
    if (!dateYmd) {
      const mSlash = text.match(/\b(\d{1,2})\/(\d{1,2})\/(\d{2,4})\b/);
      if (mSlash) {
        const dd = Number(mSlash[1]);
        const mm = Number(mSlash[2]);
        let yy = Number(mSlash[3]);
        if (yy < 100) yy += (yy >= 60 ? 2500 : 2000);
        if (yy > 2400) yy -= 543;
        if (dd >= 1 && dd <= 31 && mm >= 1 && mm <= 12) {
          dateYmd = `${yy}-${String(mm).padStart(2, '0')}-${String(dd).padStart(2, '0')}`;
        }
      }
    }

    // 3) แกะชื่อผู้รับเงิน / ร้านค้า / บิลเลอร์
    let recipient = '';
    for (let i = 0; i < lines.length; i++) {
      const line = lines[i];
      const mInline = line.match(/^(?:ไปยัง|ผู้รับเงิน|ชื่อผู้รับ|โอนไปยัง|ชำระให้|To)\s*[:：]?\s*(.+)$/i);
      if (mInline && mInline[1].trim().length >= 2 && !/^xxx|^[\d-]+$/i.test(mInline[1].trim())) {
        recipient = mInline[1].trim().slice(0, 64);
        break;
      }
      if (/^(?:ไปยัง|ผู้รับเงิน|โอนไปยัง|To)$/i.test(line) && lines[i + 1]) {
        recipient = lines[i + 1].trim().slice(0, 64);
        break;
      }
    }

    // 4) แกะรหัสอ้างอิงจาก OCR (เผื่อไม่มี Mini-QR)
    let refId = '';
    const mRef = text.match(/(?:รหัสอ้างอิง|เลขที่รายการ|เลขที่อ้างอิง|Ref(?:\.| No\.?)?)\s*[:：]?\s*([A-Za-z0-9]{10,32})/i);
    if (mRef) refId = mRef[1].trim();

    // 5) เดาธนาคารจาก OCR
    let bankName = '';
    if (/กรุงไทย|KTB|NEXT/i.test(text)) bankName = 'ธนาคารกรุงไทย (KTB)';
    else if (/กสิกร|K\s*PLUS|KBANK/i.test(text)) bankName = 'ธนาคารกสิกรไทย (KBANK)';
    else if (/ไทยพาณิชย์|SCB/i.test(text)) bankName = 'ธนาคารไทยพาณิชย์ (SCB)';
    else if (/กรุงเทพ|BBL|Bualuang/i.test(text)) bankName = 'ธนาคารกรุงเทพ (BBL)';
    else if (/ออมสิน|MyMo|GSB/i.test(text)) bankName = 'ธนาคารออมสิน (GSB)';
    else if (/กรุงศรี|KMA|Krungsri/i.test(text)) bankName = 'ธนาคารกรุงศรีอยุธยา (BAY)';
    else if (/ทีทีบี|ttb|ทหารไทยธนชาต/i.test(text)) bankName = 'ธนาคารทหารไทยธนชาต (ttb)';
    else if (/TrueMoney|ทรูมันนี่/i.test(text)) bankName = 'TrueMoney Wallet';

    return { amount, dateYmd, recipient, refId, bankName };
  },

  /* ==================== 4. Smart Bill Matcher & Duplicate Slip Guard ==================== */

  _matchPendingBill({ dateYmd, amount, recipient, ocrText }) {
    const pin = NEXUS.MOD_PIN;
    if (!pin || typeof pin._computeMonthMetrics !== 'function') return null;

    const ym = String(dateYmd || pin._finCurrentYm()).slice(0, 7);
    const calc = pin._computeMonthMetrics(ym);
    const pending = Array.isArray(calc && calc.pendingBills) ? calc.pendingBills : [];
    if (pending.length === 0) return null;

    const slipHay = `${recipient || ''} ${ocrText || ''}`.toLowerCase();
    let best = null;

    pending.forEach(bill => {
      let score = 0;
      const reasons = [];

      // เทียบยอดเงิน (ตรงเป๊ะหรือต่างไม่เกิน 1 บาท)
      if (amount > 0 && bill.amount > 0) {
        const diff = Math.abs(amount - Number(bill.amount));
        if (diff <= 0.01) {
          score += 5;
          reasons.push('ยอดเงินตรงกัน 100%');
        } else if (diff <= 5) {
          score += 3;
          reasons.push('ยอดเงินใกล้เคียงมาก');
        }
      }

      // เทียบชื่อบิล/ช่องทางกับข้อความบนสลิป
      const billHay = `${bill.title || ''} ${bill.channel || ''} ${bill.refCode || ''}`.toLowerCase();
      if (bill.refCode && slipHay.includes(String(bill.refCode).toLowerCase())) {
        score += 6;
        reasons.push('เลข Ref ตรงกัน');
      }
      this.BILLER_ALIASES.forEach(pair => {
        if (pair.billRe.test(billHay) && pair.slipRe.test(slipHay)) {
          score += 4;
          reasons.push(`ตรงกับหมวด ${bill.channel || bill.title}`);
        }
      });

      if (score >= 4 && (!best || score > best.score)) {
        best = { bill, ym, score, reason: reasons.join(' • ') };
      }
    });

    return best;
  },

  _getRefStoreKey() {
    const u = NEXUS.AUTH && NEXUS.AUTH.getRealUser ? NEXUS.AUTH.getRealUser() : null;
    return `nexus_slip_refs_v1_${u && u.userId ? u.userId : 'default'}`;
  },

  _loadLoggedRefs() {
    try {
      const raw = localStorage.getItem(this._getRefStoreKey());
      const parsed = raw ? JSON.parse(raw) : {};
      return (parsed && typeof parsed === 'object') ? parsed : {};
    } catch (e) {
      return {};
    }
  },

  _findLoggedSlipRef(refId) {
    if (!refId) return null;
    const map = this._loadLoggedRefs();
    return map[refId] || null;
  },

  _rememberSlipRef(refId, meta) {
    if (!refId) return;
    const map = this._loadLoggedRefs();
    map[refId] = Object.assign({ loggedAt: new Date().toISOString() }, meta || {});
    const keys = Object.keys(map);
    if (keys.length > this.REF_STORE_MAX) {
      keys.sort((a, b) => String(map[a].loggedAt || '').localeCompare(String(map[b].loggedAt || '')));
      keys.slice(0, keys.length - this.REF_STORE_MAX).forEach(k => delete map[k]);
    }
    try { localStorage.setItem(this._getRefStoreKey(), JSON.stringify(map)); } catch (e) {}
  },

  /* ==================== 5. วาดฟอร์มตรวจสอบผลและยืนยันบันทึกลงแท็บการเงิน ==================== */

  _renderParsedResultForm(res) {
    const host = document.getElementById('slpResultHost');
    const footerEl = document.getElementById('globalModalFooter');
    if (!host) return;

    const esc = NEXUS.UI.escapeHtml;
    const pin = NEXUS.MOD_PIN;
    const ym = String(res.dateYmd || pin._finCurrentYm()).slice(0, 7);
    const calc = pin._computeMonthMetrics(ym);
    const pendingBills = Array.isArray(calc && calc.pendingBills) ? calc.pendingBills : [];

    const hasMatchedBill = Boolean(res.billMatch && res.billMatch.bill);
    let saveMode = hasMatchedBill ? 'bill' : 'expense'; // 'bill' | 'expense'
    const initBillId = hasMatchedBill ? res.billMatch.bill.id : (pendingBills[0] ? pendingBills[0].id : '');

    host.innerHTML = `
      ${res.dupHit ? `
        <div class="slp-dup-card">
          <strong>⚠️ แจ้งเตือนสลิปซ้ำ:</strong> เลขอ้างอิง <code>${esc(res.refId)}</code> เคยถูกบันทึกไว้แล้วเมื่อ
          <strong>${esc(NEXUS.UI.formatDateTimeTH(res.dupHit.loggedAt))}</strong>
          (${esc(res.dupHit.title || '')} • ฿${esc(pin._finNum(res.dupHit.amount || 0))})
        </div>
      ` : ''}

      <div class="slp-stage">
        <div class="slp-thumb-box">
          <img id="slpPreviewImg" src="${res.previewUrl}" alt="ภาพสลิป" title="คลิกเพื่อขยายดูภาพเต็ม" />
          <div class="text-xs text-muted" style="margin-top:5px;">
            ${res.qrDetected ? '✅ อ่าน BOT Mini-QR สำเร็จ' : '🔍 อ่านจาก Thai OCR'}
          </div>
        </div>

        <form id="slpConfirmForm" class="auth-form" style="gap:10px;">
          <div class="slp-chip-row">
            <span class="badge badge-navy">${esc(res.bankName)}</span>
            ${res.refId ? `<span class="badge badge-muted">Ref: ${esc(res.refId.slice(0, 18))}</span>` : ''}
          </div>

          ${hasMatchedBill ? `
            <div class="slp-match-card">
              <div style="font-size:0.82rem;font-weight:700;color:#15803d;">
                🎯 จับคู่บิลรอจ่ายอัตโนมัติ: "${esc(res.billMatch.bill.title)}"
              </div>
              <div class="text-xs text-muted">${esc(res.billMatch.reason)} • รอบ ${esc(pin._finFormatYmShort(ym))}</div>
            </div>
          ` : ''}

          <div class="slp-mode-tabs" id="slpSaveModeTabs">
            <button type="button" class="slp-mode-btn ${saveMode === 'expense' ? 'active' : ''}" data-slp-mode="expense">
              💸 บันทึกเป็นรายจ่ายด่วน
            </button>
            <button type="button" class="slp-mode-btn ${saveMode === 'bill' ? 'active' : ''}" data-slp-mode="bill" ${pendingBills.length === 0 ? 'disabled' : ''}>
              ✅ ใช้ตัดยอดบิลรอจ่าย (${pendingBills.length})
            </button>
          </div>

          <div id="slpBillPickWrap" class="form-group ${saveMode === 'bill' ? '' : 'hidden'}" style="margin-bottom:0;">
            <label for="slpBillSelect">เลือกบิลรอจ่ายในเดือน ${esc(pin._finFormatYmShort(ym))}</label>
            <select id="slpBillSelect">
              ${pendingBills.map(b => `
                <option value="${esc(b.id)}"${b.id === initBillId ? ' selected' : ''}>
                  ${esc(b.title)} (${esc(b.channel)} • ฿${esc(pin._finNum(b.amount))})
                </option>
              `).join('')}
            </select>
          </div>

          <div id="slpExpFieldsWrap" class="${saveMode === 'expense' ? '' : 'hidden'}" style="display:flex;flex-direction:column;gap:9px;">
            <div class="form-group" style="margin-bottom:0;">
              <label for="slpTitleInp">ชื่อรายการจ่าย <span style="color:var(--danger);">*</span></label>
              <input type="text" id="slpTitleInp" value="${esc(res.title)}" placeholder="เช่น โอนค่าอาหาร, จ่ายค่าน้ำมัน..." required />
            </div>

            <div class="form-group" style="margin-bottom:0;">
              <label for="slpChannelInp">ช่องทางชำระเงิน</label>
              <input type="text" id="slpChannelInp" value="${esc(res.bankName)}" placeholder="เช่น ธนาคารกรุงไทย (KTB)" />
            </div>
          </div>

          <div class="form-row">
            <div class="form-group" style="margin-bottom:0;">
              <label for="slpAmtInp">ยอดเงินจริง (บาท) <span style="color:var(--danger);">*</span></label>
              <input type="number" id="slpAmtInp" step="0.01" min="0.01" value="${res.amount > 0 ? res.amount : ''}" placeholder="0.00" required />
            </div>
            <div class="form-group" style="margin-bottom:0;">
              <label for="slpDateInp">วันที่โอน</label>
              <input type="date" id="slpDateInp" value="${esc(res.dateYmd)}" required />
            </div>
          </div>

          <div class="form-group" style="margin-bottom:0;">
            <label for="slpNoteInp">หมายเหตุ / เลขอ้างอิงสลิป</label>
            <input type="text" id="slpNoteInp" value="${esc(res.refId ? `Ref: ${res.refId}` : '')}" placeholder="บันทึกเพิ่มเติม..." />
          </div>
        </form>
      </div>
    `;

    if (footerEl) {
      footerEl.classList.remove('hidden');
      footerEl.innerHTML = `
        <button type="button" class="btn btn-outline" onclick="NEXUS.UI.closeModal({force:true})">ยกเลิก</button>
        <button type="button" id="btnSlpCommitSave" class="btn btn-primary">
          <i data-lucide="check-circle-2"></i>
          <span id="slpCommitLbl">${saveMode === 'bill' ? 'ยืนยันตัดยอดบิล & หักเงิน' : 'บันทึกรายจ่าย & หักเงิน'}</span>
        </button>
      `;
    }

    if (window.lucide) window.lucide.createIcons({ nodes: [host, footerEl].filter(Boolean) });

    const imgEl = document.getElementById('slpPreviewImg');
    if (imgEl) imgEl.addEventListener('click', () => NEXUS.UI.openLightbox(res.previewUrl, 'ภาพสลิปโอนเงิน'));

    const billWrap = document.getElementById('slpBillPickWrap');
    const expWrap = document.getElementById('slpExpFieldsWrap');
    const commitLbl = document.getElementById('slpCommitLbl');

    document.querySelectorAll('#slpSaveModeTabs [data-slp-mode]').forEach(btn => {
      btn.addEventListener('click', () => {
        saveMode = btn.getAttribute('data-slp-mode') || 'expense';
        document.querySelectorAll('#slpSaveModeTabs [data-slp-mode]').forEach(b => b.classList.toggle('active', b === btn));
        if (billWrap) billWrap.classList.toggle('hidden', saveMode !== 'bill');
        if (expWrap) expWrap.classList.toggle('hidden', saveMode !== 'expense');
        if (commitLbl) commitLbl.textContent = saveMode === 'bill' ? 'ยืนยันตัดยอดบิล & หักเงิน' : 'บันทึกรายจ่าย & หักเงิน';
      });
    });

    const commitSave = async () => {
      const amount = Math.max(0, Number((document.getElementById('slpAmtInp') || {}).value || 0));
      const dateYmd = String((document.getElementById('slpDateInp') || {}).value || res.dateYmd);
      const note = String((document.getElementById('slpNoteInp') || {}).value || '').trim();
      const targetYm = dateYmd.slice(0, 7);

      if (amount <= 0) return NEXUS.UI.toast('กรุณาระบุยอดเงินที่มากกว่า 0 บาท', 'error');

      pin._finSelectedYm = targetYm;

      if (saveMode === 'bill') {
        const billId = String((document.getElementById('slpBillSelect') || {}).value || '');
        const bill = (pin._finData.bills || []).find(b => b.id === billId);
        if (!bill) return NEXUS.UI.toast('กรุณาเลือกบิลที่ต้องการตัดยอด', 'warning');

        if (res.refId) this._rememberSlipRef(res.refId, { title: bill.title, amount });
        NEXUS.UI.closeModal({ force: true });
        await pin._markBillPaid(bill, targetYm, amount);
        return;
      }

      const title = String((document.getElementById('slpTitleInp') || {}).value || '').trim() || 'รายจ่ายจากสลิป';
      const channel = String((document.getElementById('slpChannelInp') || {}).value || '').trim() || res.bankName;

      const mRec = pin._finEnsureMonthRecord(targetYm);
      if (!Array.isArray(mRec.oneTimeExpenses)) mRec.oneTimeExpenses = [];
      mRec.oneTimeExpenses.unshift({
        id: 'exp_' + Date.now(),
        title,
        channel,
        amount,
        dateYmd,
        note
      });

      if (res.refId) this._rememberSlipRef(res.refId, { title, amount });
      await pin._saveFinanceData();
      NEXUS.UI.closeModal({ force: true });
      pin.render();
      NEXUS.UI.toast(`บันทึกสลิป "${title}" (-฿${pin._finNum(amount)}) เรียบร้อยแล้ว`, 'success');
    };

    const form = document.getElementById('slpConfirmForm');
    if (form) form.addEventListener('submit', (e) => { e.preventDefault(); commitSave(); });
    const btnCommit = document.getElementById('btnSlpCommitSave');
    if (btnCommit) btnCommit.addEventListener('click', commitSave);
  }
};

// ติดตั้งทันทีหลังไฟล์ js/07c_mod_pin_finance.js โหลดเสร็จ
NEXUS.SLIP_SCANNER.init();
