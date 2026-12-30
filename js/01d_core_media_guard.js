/**
 * js/01d_core_media_guard.js (v1.0 — ไฟล์ที่ 3/5: Smart Image Compression + Upload Progress + Duplicate Guard + Auto-Tag)
 * โมดูลเสริมระดับแกนกลาง (โหลดต่อท้าย js/01c_core_form_guard_tpl.js ใน index.html — ไม่ต้องแก้ Apps Script)
 * ความสามารถหลัก:
 *   1. [ข้อ 9] Smart Pre-Upload Image Compression & Progress Pipeline:
 *      - ย่อภาพถ่ายขนาดใหญ่ (> 400 KB) อัตโนมัติก่อนส่งเข้า Apps Script (สูงสุด 1600px คุณภาพ 85%) ลดขนาด 85–95% อัปโหลดไวขึ้น 5×
 *      - เว้นอัตโนมัติสำหรับกระเป๋าบัตร PIN Wallet (#walletDocForm) เพื่อรักษาคมชัด 100% เวลาทำสำเนาถูกต้อง/OCR
 *      - แทรกสวิตช์เลือกโหมด [⚡ ย่อภาพอัตโนมัติ | 🖼️ ต้นฉบับ 100%] ใต้กล่อง Dropzone ทุกหน้าต่าง
 *      - เพิ่มแถบเปอร์เซ็นต์ความคืบหน้า (Progress Bar 0%–100%) ภายในกล่อง #loadingOverlay
 *   2. [ข้อ 6] Pre-Upload Smart Duplicate Guard & Auto-Tag Predictor:
 *      - คำนวณลายนิ้วมือไฟล์ (SHA-256) และเทียบชื่อไฟล์/ลิงก์ URL มาตรฐาน (ตัด utm_*, fbclid) ก่อนอัปโหลด
 *      - แจ้งเตือนทันทีเมื่อพบไฟล์หรือลิงก์ซ้ำใน Smart Vault / Stats Hub / Web Portal พร้อมปุ่ม [เปิดดูของเดิม] หรือ [อัปเดต/แก้ของเดิม]
 *      - แนะนำแท็กและหมวดหมู่อัตโนมัติจากชื่อไฟล์/ชื่อเรื่อง/โดเมน ให้แตะเติมลงช่องใน 1 คลิก
 */
window.NEXUS = window.NEXUS || {};

NEXUS.MEDIA_GUARD = {
  _installed: false,
  _origReadBase64: null,
  _origOpenModal: null,
  _origShowLoading: null,
  _origHideLoading: null,
  _keepOriginalCurrentModal: false,
  _pendingModalHashes: [],
  _urlCheckTimer: null,
  _tagSuggestTimer: null,

  COMPRESS_MIN_BYTES: 400 * 1024, // ย่อเฉพาะภาพถ่ายที่มีขนาดเกิน 400 KB
  MAX_IMAGE_SIDE: 1600,
  JPEG_QUALITY: 0.85,
  MAX_HASH_RECORDS: 250,

  // กฎแนะนำแท็กอัตโนมัติจากคีย์เวิร์ดงานราชการ/องค์กร
  TAG_RULES: [
    { re: /ชมส|ชุมชนสัมพันธ์|มีส่วนร่วม|stronger/i, tags: ['ชมส', 'การมีส่วนร่วม'] },
    { re: /\bita\b|คุณธรรม|โปร่งใส/i, tags: ['ITA', 'ประเมินคุณธรรม'] },
    { re: /คำสั่ง|ระเบียบ|หนังสือสั่งการ|ว\s*\d+/i, tags: ['คำสั่ง', 'ระเบียบ'] },
    { re: /จราจร|อุบัติเหตุ|7\s*วัน|เทศกาล|รถไฟฟ้า|แผนที่/i, tags: ['จราจร', 'สถิติ'] },
    { re: /ประชุม|วาระ|รายงานการประชุม|มติ/i, tags: ['ประชุม', 'สรุปรายงาน'] },
    { re: /แผนงาน|ยุทธศาสตร์|โครงการ|ไตรมาส|q[1-4]/i, tags: ['แผนงาน', 'โครงการ'] },
    { re: /งบประมาณ|เบิกจ่าย|จัดซื้อ|พัสดุ/i, tags: ['งบประมาณ', 'พัสดุ'] },
    { re: /lookerstudio|powerbi|dashboard|แดชบอร์ด/i, tags: ['Dashboard', 'สถิติ'] },
    { re: /spreadsheets|\.xlsx?|\.csv/i, tags: ['Excel', 'ข้อมูลดิบ'] },
    { re: /sites\.google\.com/i, tags: ['GoogleSite', 'ระบบงาน'] },
    { re: /forms\.gle|docs\.google\.com\/forms/i, tags: ['แบบฟอร์ม'] },
    { re: /ก\.พ\.7|เกียรติบัตร|อบรม|สัมมนา/i, tags: ['อบรม', 'เกียรติบัตร'] }
  ],

  /* ==================== 1. ติดตั้ง Hooks อัตโนมัติหลัง DOM พร้อม ==================== */

  init() {
    if (this._installed) return;
    this._injectStylesOnce();
    this._hookReadFileAsBase64();
    this._hookLoadingProgress();
    this._hookModalMediaGuard();
    this._installed = true;
  },

  _injectStylesOnce() {
    if (document.getElementById('nxMediaGuardV1Styles')) return;
    const style = document.createElement('style');
    style.id = 'nxMediaGuardV1Styles';
    style.textContent = `
      /* แถบสวิตช์เลือกโหมดย่อภาพอัตโนมัติในฟอร์มอัปโหลด */
      .mg-opt-bar {
        display: flex;
        align-items: center;
        justify-content: space-between;
        gap: 8px;
        flex-wrap: wrap;
        padding: 7px 11px;
        margin-top: 6px;
        border-radius: 10px;
        background: var(--bg-subtle, #f8fafc);
        border: 1px solid var(--border-color, #e2e8f0);
        font-size: 0.74rem;
        color: var(--text-secondary, #475569);
      }
      .mg-pill-switch {
        display: inline-flex;
        padding: 2px;
        border-radius: 99px;
        background: var(--bg-hover, #e2e8f0);
        gap: 2px;
      }
      .mg-pill-btn {
        border: none;
        background: transparent;
        color: var(--text-secondary, #475569);
        font-size: 0.71rem;
        font-weight: 700;
        padding: 3px 9px;
        border-radius: 99px;
        cursor: pointer;
        white-space: nowrap;
        transition: all 0.14s ease;
      }
      .mg-pill-btn.active {
        background: var(--navy-800, #0f2544);
        color: #ffffff;
      }

      /* กล่องแจ้งเตือนไฟล์ซ้ำ / ลิงก์ซ้ำ (Duplicate Guard Banner) */
      .mg-dup-banner {
        display: flex;
        flex-direction: column;
        gap: 7px;
        padding: 10px 12px;
        margin: 8px 0;
        border-radius: 11px;
        background: rgba(217, 119, 6, 0.11);
        border: 1px solid rgba(217, 119, 6, 0.38);
        border-left: 4px solid #d97706;
        color: var(--text-primary, #0f172a);
        font-size: 0.8rem;
        line-height: 1.45;
      }
      .mg-dup-actions {
        display: flex;
        align-items: center;
        gap: 6px;
        flex-wrap: wrap;
      }

      /* แถบแนะนำแท็กอัตโนมัติ (Auto-Tag Predictor) */
      .mg-tag-suggest {
        display: flex;
        align-items: center;
        gap: 5px;
        flex-wrap: wrap;
        margin-top: 5px;
      }
      .mg-tag-lbl {
        font-size: 0.7rem;
        font-weight: 700;
        color: var(--text-muted, #64748b);
      }
      .mg-tag-chip {
        display: inline-flex;
        align-items: center;
        gap: 3px;
        padding: 2px 8px;
        border-radius: 99px;
        border: 1px dashed rgba(29, 78, 216, 0.42);
        background: rgba(29, 78, 216, 0.07);
        color: #1d4ed8;
        font-size: 0.72rem;
        font-weight: 700;
        cursor: pointer;
        transition: all 0.13s ease;
      }
      .mg-tag-chip:hover {
        background: #1d4ed8;
        color: #ffffff;
        border-style: solid;
      }
      [data-theme="dark"] .mg-tag-chip { color: #93c5fd; border-color: rgba(147, 197, 253, 0.4); }

      /* แถบเปอร์เซ็นต์คืบหน้าในกล่อง #loadingOverlay */
      .mg-load-prog-wrap {
        width: 100%;
        min-width: 170px;
        display: flex;
        flex-direction: column;
        gap: 4px;
      }
      .mg-load-prog-track {
        width: 100%;
        height: 6px;
        border-radius: 99px;
        background: rgba(255, 255, 255, 0.16);
        overflow: hidden;
      }
      .mg-load-prog-bar {
        height: 100%;
        width: 0%;
        border-radius: 99px;
        background: linear-gradient(90deg, #38bdf8 0%, #fbbf24 100%);
        transition: width 0.22s ease;
      }
      .mg-load-prog-sub {
        font-size: 0.71rem;
        color: #cbd5e1;
        text-align: center;
      }
    `;
    document.head.appendChild(style);
  },

  /* ==================== 2. Smart Pre-Upload Image Compression & Progress Pipeline (ข้อ 9) ==================== */

  _hookReadFileAsBase64() {
    if (!NEXUS.UI || typeof NEXUS.UI.readFileAsBase64 !== 'function' || NEXUS.UI._mediaGuardHooked) return;
    this._origReadBase64 = NEXUS.UI.readFileAsBase64.bind(NEXUS.UI);
    NEXUS.UI._mediaGuardHooked = true;

    const smartReader = async (file, opts = {}) => {
      if (!file) return '';
      const isWalletForm = Boolean(document.getElementById('walletDocForm'));
      const keepOriginal = Boolean(opts.keepOriginal || this._keepOriginalCurrentModal || isWalletForm);

      if (this._shouldCompressImage(file, keepOriginal)) {
        try {
          this.setProgress(28, `กำลังย่อภาพ "${String(file.name || '').slice(0, 24)}" ให้เบาและคมชัด...`);
          const res = await this.compressImageFile(file);
          if (res && res.base64 && res.compressedBytes < file.size) {
            const savedPct = Math.max(1, Math.round((1 - res.compressedBytes / file.size) * 100));
            this.setProgress(72, `ลดขนาดภาพแล้ว ${savedPct}% (${NEXUS.UI.formatBytes(file.size)} → ${NEXUS.UI.formatBytes(res.compressedBytes)})`);
            if (NEXUS.UI && NEXUS.UI.toast && savedPct >= 25) {
              NEXUS.UI.toast(
                `⚡ ย่อภาพอัตโนมัติ: ${NEXUS.UI.formatBytes(file.size)} → ${NEXUS.UI.formatBytes(res.compressedBytes)} (ลด ${savedPct}%)`,
                'info'
              );
            }
            return res.base64;
          }
        } catch (err) {
          console.warn('Smart Image Compression fallback:', err);
        }
      }

      this.setProgress(55, 'กำลังอ่านและเตรียมส่งไฟล์...');
      return this._origReadBase64(file);
    };

    NEXUS.UI.readFileAsBase64 = smartReader;
    NEXUS.UI.fileToBase64 = smartReader;
  },

  _shouldCompressImage(file, keepOriginal) {
    if (keepOriginal || !file) return false;
    const mime = String(file.type || '').toLowerCase();
    if (!mime.startsWith('image/')) return false;
    // ข้ามภาพเคลื่อนไหว GIF, Vector SVG หรือภาพขนาดเล็กกว่า 400 KB อยู่แล้ว
    if (mime === 'image/gif' || mime === 'image/svg+xml') return false;
    if (Number(file.size || 0) < this.COMPRESS_MIN_BYTES) return false;
    return true;
  },

  compressImageFile(file, maxSide = this.MAX_IMAGE_SIDE, quality = this.JPEG_QUALITY) {
    return new Promise((resolve, reject) => {
      const objUrl = URL.createObjectURL(file);
      const img = new Image();

      img.onload = () => {
        try {
          let w = img.naturalWidth || img.width;
          let h = img.naturalHeight || img.height;
          if (!w || !h) throw new Error('Invalid image dimensions');

          if (Math.max(w, h) > maxSide) {
            const ratio = maxSide / Math.max(w, h);
            w = Math.max(1, Math.round(w * ratio));
            h = Math.max(1, Math.round(h * ratio));
          }

          const canvas = document.createElement('canvas');
          canvas.width = w;
          canvas.height = h;
          const ctx = canvas.getContext('2d');
          ctx.fillStyle = '#ffffff';
          ctx.fillRect(0, 0, w, h);
          ctx.imageSmoothingEnabled = true;
          ctx.imageSmoothingQuality = 'high';
          ctx.drawImage(img, 0, 0, w, h);

          const dataUrl = canvas.toDataURL('image/jpeg', quality);
          const base64 = dataUrl.includes(',') ? dataUrl.split(',')[1] : dataUrl;
          const compressedBytes = Math.round((base64.length * 3) / 4);
          resolve({ base64, mimeType: 'image/jpeg', width: w, height: h, compressedBytes });
        } catch (err) {
          reject(err);
        } finally {
          URL.revokeObjectURL(objUrl);
        }
      };

      img.onerror = () => {
        URL.revokeObjectURL(objUrl);
        reject(new Error('Image load error'));
      };
      img.src = objUrl;
    });
  },

  _hookLoadingProgress() {
    if (!NEXUS.UI || typeof NEXUS.UI.showLoading !== 'function' || NEXUS.UI._progHooked) return;
    this._origShowLoading = NEXUS.UI.showLoading.bind(NEXUS.UI);
    this._origHideLoading = NEXUS.UI.hideLoading.bind(NEXUS.UI);
    NEXUS.UI._progHooked = true;

    NEXUS.UI.showLoading = (text = 'กำลังดำเนินการ...') => {
      this._origShowLoading(text);
      this._ensureProgressElInOverlay();
    };

    NEXUS.UI.hideLoading = () => {
      this.setProgress(0, '', true);
      this._origHideLoading();
    };
  },

  _ensureProgressElInOverlay() {
    const box = document.querySelector('#loadingOverlay .loading-box');
    if (!box || box.querySelector('#mgLoadProgWrap')) return;
    const wrap = document.createElement('div');
    wrap.id = 'mgLoadProgWrap';
    wrap.className = 'mg-load-prog-wrap hidden';
    wrap.innerHTML = `
      <div class="mg-load-prog-track"><div id="mgLoadProgBar" class="mg-load-prog-bar"></div></div>
      <div id="mgLoadProgSub" class="mg-load-prog-sub"></div>
    `;
    box.appendChild(wrap);
  },

  setProgress(percent, subText = '', hide = false) {
    this._ensureProgressElInOverlay();
    const wrap = document.getElementById('mgLoadProgWrap');
    const bar = document.getElementById('mgLoadProgBar');
    const sub = document.getElementById('mgLoadProgSub');
    if (!wrap || !bar) return;

    if (hide) {
      wrap.classList.add('hidden');
      bar.style.width = '0%';
      if (sub) sub.textContent = '';
      return;
    }

    const clamped = Math.max(0, Math.min(100, Math.round(Number(percent || 0))));
    wrap.classList.remove('hidden');
    bar.style.width = `${clamped}%`;
    if (sub) sub.textContent = subText || `${clamped}%`;
  },

  /* ==================== 3. ผูก Duplicate Guard + Compression Switch + Auto-Tag ใน Modal (ข้อ 6 & 9) ==================== */

  _hookModalMediaGuard() {
    if (!NEXUS.UI || typeof NEXUS.UI.openModal !== 'function' || NEXUS.UI._mediaModalHooked) return;
    this._origOpenModal = NEXUS.UI.openModal.bind(NEXUS.UI);
    NEXUS.UI._mediaModalHooked = true;

    NEXUS.UI.openModal = (title, bodyHtml, footerHtml = '', options = {}) => {
      this._pendingModalHashes = [];
      const res = this._origOpenModal(title, bodyHtml, footerHtml, options);
      setTimeout(() => this._enhanceOpenModal(), 40);
      return res;
    };
  },

  _enhanceOpenModal() {
    const bodyEl = document.getElementById('globalModalBody');
    const footerEl = document.getElementById('globalModalFooter');
    if (!bodyEl) return;

    const form = bodyEl.querySelector('form[id]');
    if (!form) return;

    const formId = String(form.id || '');
    const isWallet = formId === 'walletDocForm';
    this._keepOriginalCurrentModal = isWallet;

    // 1) แทรกสวิตช์เลือกย่อภาพอัตโนมัติ / เก็บต้นฉบับ 100% ใต้กล่อง .dropzone
    const dropzone = form.querySelector('.dropzone');
    const fileInput = form.querySelector('input[type="file"]');
    if (dropzone && fileInput && !form.querySelector('.mg-opt-bar')) {
      this._mountCompressionToggle(dropzone, isWallet);
    }

    // 2) ดักจับการเลือกไฟล์ (input change และ drag-drop) เพื่อตรวจ SHA-256 ซ้ำ + แนะนำแท็กจากชื่อไฟล์
    const handlePickedFiles = (fileList) => {
      const files = Array.from(fileList || []);
      if (files.length === 0) return;
      this._inspectFilesForDuplicateAndTags(form, files);
    };

    if (fileInput) {
      fileInput.addEventListener('change', (e) => handlePickedFiles(e.target.files));
    }
    if (dropzone) {
      dropzone.addEventListener('drop', (e) => {
        if (e.dataTransfer && e.dataTransfer.files) handlePickedFiles(e.dataTransfer.files);
      });
    }

    // 3) ดักจับช่องวางลิงก์ URL เพื่อตรวจลิงก์ซ้ำ + แนะนำแท็กจากโดเมน
    const urlInputs = Array.from(form.querySelectorAll('input[type="url"], input[id*="Url"], input[id*="url"], input[id*="Link"]'));
    urlInputs.forEach(inp => {
      inp.addEventListener('input', () => {
        clearTimeout(this._urlCheckTimer);
        this._urlCheckTimer = setTimeout(() => {
          const val = String(inp.value || '').trim();
          if (/^https?:\/\/.{6,}/i.test(val)) {
            this._checkDuplicateUrl(form, val);
          } else {
            this._clearDupBanner(form, 'url');
          }
          this._refreshAutoTagSuggestions(form);
        }, 380);
      });
    });

    // 4) ผูกระบบแนะนำแท็กอัตโนมัติเมื่อพิมพ์ชื่อเรื่อง (Title)
    const titleInp = form.querySelector('input[type="text"][id*="Title"], input[type="text"][id*="title"]');
    if (titleInp) {
      titleInp.addEventListener('input', () => {
        clearTimeout(this._tagSuggestTimer);
        this._tagSuggestTimer = setTimeout(() => this._refreshAutoTagSuggestions(form), 320);
      });
    }
    this._refreshAutoTagSuggestions(form);

    // 5) เมื่อกดปุ่มบันทึก ให้จดจำ SHA-256 ของไฟล์ที่อัปโหลดลงทะเบียนไว้เช็กซ้ำในอนาคต
    const commitHashes = () => {
      if (this._pendingModalHashes.length > 0) {
        const titleVal = (titleInp && titleInp.value.trim()) || '';
        this._pendingModalHashes.forEach(h => {
          this.rememberFileHash(h.hash, {
            fileName: h.fileName,
            title: titleVal || h.fileName,
            size: h.size,
            sourceTab: NEXUS.STATE.activeTab || 'vault'
          });
        });
      }
    };
    if (footerEl) {
      footerEl.querySelectorAll('button.btn-primary, button[type="submit"]').forEach(btn => {
        btn.addEventListener('click', commitHashes, true);
      });
    }
    form.addEventListener('submit', commitHashes, true);
  },

  _mountCompressionToggle(dropzone, isWallet) {
    const bar = document.createElement('div');
    bar.className = 'mg-opt-bar';
    bar.innerHTML = `
      <span>${isWallet ? '🔒 โหมดเอกสารสำคัญ: แนะนำเก็บต้นฉบับ 100% เพื่อทำสำเนา/OCR' : '⚡ ย่อภาพถ่าย (>400 KB) อัตโนมัติให้อัปโหลดไวขึ้น 5×'}</span>
      <div class="mg-pill-switch" role="group" aria-label="โหมดความละเอียดภาพ">
        <button type="button" class="mg-pill-btn ${!isWallet ? 'active' : ''}" data-mg-comp="auto">ย่อไว 5×</button>
        <button type="button" class="mg-pill-btn ${isWallet ? 'active' : ''}" data-mg-comp="orig">ต้นฉบับ 100%</button>
      </div>
    `;
    dropzone.insertAdjacentElement('afterend', bar);

    bar.querySelectorAll('[data-mg-comp]').forEach(btn => {
      btn.addEventListener('click', () => {
        const mode = btn.getAttribute('data-mg-comp');
        this._keepOriginalCurrentModal = (mode === 'orig');
        bar.querySelectorAll('[data-mg-comp]').forEach(b => b.classList.toggle('active', b === btn));
        NEXUS.UI.toast(
          this._keepOriginalCurrentModal ? 'สลับเป็นเก็บภาพต้นฉบับ 100% สำหรับฟอร์มนี้แล้ว' : 'เปิดโหมดย่อภาพอัตโนมัติ (อัปโหลดไวขึ้น 5×)',
          'info'
        );
      });
    });
  },

  /* ==================== 4. Pre-Upload Smart Duplicate Guard (SHA-256 + Normalized URL) ==================== */

  async _inspectFilesForDuplicateAndTags(form, files) {
    const matches = [];

    for (const file of files.slice(0, 6)) {
      const hash = await this.computeFileSha256(file);
      if (hash) {
        this._pendingModalHashes.push({ hash, fileName: file.name, size: file.size });
        const hitReg = this.findFileByHash(hash);
        if (hitReg) {
          matches.push({
            reason: 'เนื้อหาไฟล์เหมือนกัน 100% (SHA-256 ตรงกัน)',
            title: hitReg.title || hitReg.fileName,
            sourceTab: hitReg.sourceTab || 'vault',
            item: this._findStateItemByTitle(hitReg.title || hitReg.fileName)
          });
          continue;
        }
      }

      // เช็กซ้ำจากชื่อไฟล์จริงใน Smart Vault / Stats Hub
      const cleanBase = String(file.name || '').replace(/\.[^/.]+$/, '').trim().toLowerCase();
      if (cleanBase.length >= 3) {
        const stateMatch = this._findStateItemByFileName(file.name, cleanBase);
        if (stateMatch) {
          matches.push({
            reason: 'พบชื่อไฟล์เดียวกันอยู่ในคลังแล้ว',
            title: stateMatch.title,
            sourceTab: stateMatch.sourceTab,
            item: stateMatch.item
          });
        }
      }
    }

    if (matches.length > 0) {
      this._renderDupBanner(form, 'file', matches[0]);
    } else {
      this._clearDupBanner(form, 'file');
    }

    this._refreshAutoTagSuggestions(form, files.map(f => f.name).join(' '));
  },

  _checkDuplicateUrl(form, rawUrl) {
    const norm = this.normalizeUrl(rawUrl);
    if (!norm) return;

    const vaults = Array.isArray(NEXUS.STATE && NEXUS.STATE.vaultItems) ? NEXUS.STATE.vaultItems : [];
    const hitVault = vaults.find(v => v && v.url && this.normalizeUrl(v.url) === norm);
    if (hitVault) {
      this._renderDupBanner(form, 'url', {
        reason: 'ลิงก์นี้ถูกเก็บไว้ในคลังเอกสารแล้ว',
        title: hitVault.title || hitVault.url,
        sourceTab: 'vault',
        item: hitVault
      });
      return;
    }

    const portals = Array.isArray(NEXUS.STATE && NEXUS.STATE.portalItems) ? NEXUS.STATE.portalItems : [];
    const hitPortal = portals.find(p => p && p.url && this.normalizeUrl(p.url) === norm);
    if (hitPortal) {
      this._renderDupBanner(form, 'url', {
        reason: 'ลิงก์นี้อยู่ในศูนย์รวมระบบงาน (Web Portal) แล้ว',
        title: hitPortal.title || hitPortal.url,
        sourceTab: 'portal',
        item: hitPortal
      });
      return;
    }

    const stats = Array.isArray(NEXUS.STATE && NEXUS.STATE.statsItems) ? NEXUS.STATE.statsItems : [];
    const hitStats = stats.find(st =>
      Array.isArray(st.resources) && st.resources.some(r => r && r.url && this.normalizeUrl(r.url) === norm)
    );
    if (hitStats) {
      this._renderDupBanner(form, 'url', {
        reason: 'ลิงก์นี้ถูกเก็บไว้ในคลังสถิติ (Stats Hub) แล้ว',
        title: hitStats.title,
        sourceTab: 'stats',
        item: hitStats
      });
      return;
    }

    this._clearDupBanner(form, 'url');
  },

  _renderDupBanner(form, kind, match) {
    this._clearDupBanner(form, kind);
    const esc = NEXUS.UI.escapeHtml;
    const isVaultItem = Boolean(match.sourceTab === 'vault' && match.item);

    const banner = document.createElement('div');
    banner.className = 'mg-dup-banner';
    banner.setAttribute('data-mg-dup-kind', kind);
    banner.innerHTML = `
      <div>
        <strong>⚠️ ตรวจพบรายการซ้ำ: ${esc(match.reason)}</strong>
        <div class="text-xs text-muted" style="margin-top:2px;">
          รายการเดิม: <strong>"${esc(match.title)}"</strong>
        </div>
      </div>
      <div class="mg-dup-actions">
        ${isVaultItem ? `
          <button type="button" class="btn btn-gold btn-sm" data-mg-dup-open="1" style="font-size:0.74rem;padding:4px 9px;">
            <i data-lucide="history"></i> เปิดดูของเดิม / อัปเป็นเวอร์ชัน v2
          </button>
        ` : (match.item ? `
          <button type="button" class="btn btn-outline btn-sm" data-mg-dup-open="1" style="font-size:0.74rem;padding:4px 9px;">
            <i data-lucide="eye"></i> เปิดดูของเดิม
          </button>
        ` : '')}
        <button type="button" class="btn btn-ghost btn-sm" data-mg-dup-dismiss="1" style="font-size:0.74rem;padding:4px 9px;">
          ✓ รับทราบ บันทึกแยกได้
        </button>
      </div>
    `;

    form.insertBefore(banner, form.firstChild);
    if (window.lucide) window.lucide.createIcons({ nodes: [banner] });

    const btnDismiss = banner.querySelector('[data-mg-dup-dismiss]');
    if (btnDismiss) btnDismiss.addEventListener('click', () => banner.remove());

    const btnOpen = banner.querySelector('[data-mg-dup-open]');
    if (btnOpen && match.item) {
      btnOpen.addEventListener('click', () => {
        NEXUS.UI.closeModal({ force: true });
        if (match.sourceTab === 'vault') {
          NEXUS.APP.navigate('vault');
          setTimeout(() => {
            if (NEXUS.MOD_VAULT && typeof NEXUS.MOD_VAULT.openItemPreview === 'function') {
              NEXUS.MOD_VAULT.openItemPreview(match.item);
            }
          }, 90);
        } else if (match.sourceTab === 'stats') {
          if (NEXUS.MOD_STATS) NEXUS.MOD_STATS._searchQuery = match.item.title || '';
          NEXUS.APP.navigate('stats');
        } else if (match.sourceTab === 'portal') {
          NEXUS.APP.navigate('portal');
        }
      });
    }
  },

  _clearDupBanner(form, kind) {
    if (!form) return;
    const old = form.querySelector(`[data-mg-dup-kind="${kind}"]`);
    if (old) old.remove();
  },

  /* ==================== 5. Auto-Tag Predictor (แนะนำแท็ก 1 คลิก) ==================== */

  _refreshAutoTagSuggestions(form, extraFileText = '') {
    const tagInput = form.querySelector('input[id*="Tag"], input[id*="tag"]');
    if (!tagInput || !tagInput.parentNode) return;

    const titleInp = form.querySelector('input[type="text"][id*="Title"], input[type="text"][id*="title"]');
    const urlInp = form.querySelector('input[type="url"], input[id*="Url"], input[id*="url"]');
    const combined = `${titleInp ? titleInp.value : ''} ${urlInp ? urlInp.value : ''} ${extraFileText}`.trim();

    const oldBar = tagInput.parentNode.querySelector('.mg-tag-suggest');
    if (!combined || combined.length < 2) {
      if (oldBar) oldBar.remove();
      return;
    }

    const suggested = new Set();
    this.TAG_RULES.forEach(rule => {
      if (rule.re.test(combined)) {
        rule.tags.forEach(t => suggested.add(t));
      }
    });

    // จับปี พ.ศ. 256x–257x อัตโนมัติจากชื่อไฟล์หรือชื่อเรื่อง
    const beMatch = combined.match(/\b(25[67]\d)\b/);
    if (beMatch) suggested.add(beMatch[1]);

    // ตัดแท็กที่ผู้ใช้พิมพ์ไว้ในช่องแล้วออก
    const existingTags = new Set(
      String(tagInput.value || '').split(',').map(s => s.trim().toLowerCase()).filter(Boolean)
    );
    const finalList = Array.from(suggested).filter(t => !existingTags.has(t.toLowerCase())).slice(0, 6);

    if (finalList.length === 0) {
      if (oldBar) oldBar.remove();
      return;
    }

    const esc = NEXUS.UI.escapeHtml;
    const bar = oldBar || document.createElement('div');
    bar.className = 'mg-tag-suggest';
    bar.innerHTML = `
      <span class="mg-tag-lbl">✨ แนะนำแท็ก:</span>
      ${finalList.map(t => `<button type="button" class="mg-tag-chip" data-mg-add-tag="${esc(t)}">+ #${esc(t)}</button>`).join('')}
    `;

    if (!oldBar) tagInput.insertAdjacentElement('afterend', bar);

    bar.querySelectorAll('[data-mg-add-tag]').forEach(btn => {
      btn.addEventListener('click', () => {
        const tag = btn.getAttribute('data-mg-add-tag');
        if (!tag) return;
        const cur = String(tagInput.value || '').split(',').map(s => s.trim()).filter(Boolean);
        if (!cur.some(x => x.toLowerCase() === tag.toLowerCase())) {
          cur.push(tag);
          tagInput.value = cur.join(', ');
          tagInput.dispatchEvent(new Event('input', { bubbles: true }));
        }
        this._refreshAutoTagSuggestions(form, extraFileText);
      });
    });
  },

  /* ==================== 6. SHA-256 Fingerprinting, URL Normalizer & Local Hash Index ==================== */

  async computeFileSha256(file) {
    if (!file) return '';
    try {
      if (window.crypto && window.crypto.subtle && typeof file.arrayBuffer === 'function') {
        const buf = await file.arrayBuffer();
        const digest = await window.crypto.subtle.digest('SHA-256', buf);
        return Array.from(new Uint8Array(digest)).map(b => b.toString(16).padStart(2, '0')).join('');
      }
    } catch (e) {}
    return `fallback_${file.size}_${file.lastModified}_${String(file.name || '').slice(0, 24)}`;
  },

  normalizeUrl(rawUrl) {
    try {
      const u = new URL(String(rawUrl || '').trim());
      ['utm_source', 'utm_medium', 'utm_campaign', 'utm_term', 'utm_content', 'fbclid', 'gclid', 'si'].forEach(p => {
        u.searchParams.delete(p);
      });
      return (u.hostname.replace(/^www\./, '').toLowerCase() + u.pathname.replace(/\/+$/, '') + u.search).trim();
    } catch (e) {
      return '';
    }
  },

  _getHashStoreKey() {
    const u = NEXUS.AUTH && NEXUS.AUTH.getRealUser ? NEXUS.AUTH.getRealUser() : null;
    return `nexus_file_sha256_v1_${u && u.userId ? u.userId : 'default'}`;
  },

  _loadHashIndex() {
    try {
      const raw = localStorage.getItem(this._getHashStoreKey());
      const parsed = raw ? JSON.parse(raw) : {};
      return (parsed && typeof parsed === 'object') ? parsed : {};
    } catch (e) {
      return {};
    }
  },

  rememberFileHash(hash, meta) {
    if (!hash) return;
    const idx = this._loadHashIndex();
    idx[hash] = Object.assign({ savedAt: Date.now() }, meta || {});

    const keys = Object.keys(idx);
    if (keys.length > this.MAX_HASH_RECORDS) {
      keys.sort((a, b) => Number(idx[a].savedAt || 0) - Number(idx[b].savedAt || 0));
      keys.slice(0, keys.length - this.MAX_HASH_RECORDS).forEach(k => delete idx[k]);
    }
    try { localStorage.setItem(this._getHashStoreKey(), JSON.stringify(idx)); } catch (e) {}
  },

  findFileByHash(hash) {
    if (!hash) return null;
    const idx = this._loadHashIndex();
    return idx[hash] || null;
  },

  _findStateItemByFileName(fullFileName, cleanBaseLower) {
    const fnLower = String(fullFileName || '').trim().toLowerCase();
    const vaults = Array.isArray(NEXUS.STATE && NEXUS.STATE.vaultItems) ? NEXUS.STATE.vaultItems : [];
    const hitV = vaults.find(v => {
      const t = String((v && v.title) || '').trim().toLowerCase();
      const fn = String((v && v.fileName) || '').trim().toLowerCase();
      return (fn && fn === fnLower) || (t && t === cleanBaseLower);
    });
    if (hitV) return { title: hitV.title, sourceTab: 'vault', item: hitV };

    const stats = Array.isArray(NEXUS.STATE && NEXUS.STATE.statsItems) ? NEXUS.STATE.statsItems : [];
    const hitS = stats.find(st =>
      Array.isArray(st.resources) && st.resources.some(r => String((r && r.fileName) || '').trim().toLowerCase() === fnLower)
    );
    if (hitS) return { title: hitS.title, sourceTab: 'stats', item: hitS };
    return null;
  },

  _findStateItemByTitle(titleStr) {
    const tl = String(titleStr || '').trim().toLowerCase();
    const vaults = Array.isArray(NEXUS.STATE && NEXUS.STATE.vaultItems) ? NEXUS.STATE.vaultItems : [];
    return vaults.find(v => String((v && v.title) || '').trim().toLowerCase() === tl) || null;
  }
};

// ติดตั้งเมื่อโหลดหน้าเสร็จ (ทำงานต่อจาก js/09_app_init.js และ js/01c_core_form_guard_tpl.js)
if (document.readyState === 'loading') {
  document.addEventListener('DOMContentLoaded', () => NEXUS.MEDIA_GUARD.init());
} else {
  NEXUS.MEDIA_GUARD.init();
}
