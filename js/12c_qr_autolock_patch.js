/**
 * js/12c_qr_autolock_patch.js (v1.2 — Zero-Flicker Smart Auto-Lock + Persistent AR Tracking)
 * ไฟล์เสริมของ NEXUS QR Studio (โหลดต่อท้าย js/12_mod_qr_bridge.js ใน index.html — ไม่ต้องแก้ไฟล์เดิม)
 * ปรับแก้ปัญหาการกระพริบและการจับรัวๆ แบบถอนรากถอนโคน:
 *   1. ปิดแอนิเมชันเด้งซ้ำของป้ายลอย (.qru-float-pill) + อัปเดตข้อความแบบ In-Place DOM (ไม่ล้างเขียนใหม่) ป้ายจึงนิ่งสนิท 100%
 *   2. Persistent AR Box Map (700ms): จำกรอบสีเขียวของทุก QR ที่เจอในรอบสแกน แม้เฟรมถัดไปมือสั่นหลุด 1 ตัว กรอบก็ยังนิ่งไม่กระพริบ
 *   3. ปิดการครอปภาพป้ายชื่อระหว่างส่องสด (ไปครอปทีเดียวตอนล็อก) ทำให้เฟรมกล้องลื่นขึ้น 3 เท่า
 *   4. หยุดกล้องทันทีแบบฉับไว + แถบความคืบหน้าการล็อก:
 *      - เจอ 1 จุด -> ยืนยันนิ่ง ~0.32 วิ -> แช่วิดีโอหยุดกล้องทันที + Deep Scan เผื่อเจอตัวข้างเคียง -> แสดงการ์ดพร้อมใช้งาน
 *      - เจอหลายจุด -> รวบรวมให้ครบ (~0.68 วิ หลังจุดล่าสุด) -> แช่วิดีโอหยุดกล้อง + Deep Scan เก็บตก -> แยกการ์ด #1, #2, #3 ครบทุกอัน
 *   5. แสดงป้าย "⚡ Auto-Lock v1.2" บนแถบหัวกล้อง เพื่อให้ยืนยันได้ทันทีว่ามือถือโหลดแพตช์ใหม่แล้ว (ไม่ติดแคชเก่า)
 */
window.NEXUS = window.NEXUS || {};

NEXUS.QR_AUTOLOCK = {
  _installed: false,

  // ระยะเวลาปรับจูน Smart Auto-Lock (มิลลิวินาที)
  SINGLE_LOCK_MS: 320,     // เจอ 1 จุด -> ล็อกหยุดไวมาก (~0.32 วิ)
  MULTI_SETTLE_MS: 680,    // เจอหลายจุด -> รอรวบรวมเพิ่ม ~0.68 วิ หลังจุดล่าสุด แล้วหยุดแยกการ์ดทั้งหมด
  MAX_COLLECT_MS: 1900,    // เวลารวบรวมสูงสุดไม่เกิน 1.9 วิ
  BOX_PERSIST_MS: 700,     // ค้างกรอบ AR สีเขียวของแต่ละ QR ไว้อย่างน้อย 0.7 วิ ไม่กระพริบหาย

  init() {
    if (this._installed || !NEXUS.MOD_QR_BRIDGE) return;
    const qr = NEXUS.MOD_QR_BRIDGE;
    if (qr._autoLockV11Patched) return;
    qr._autoLockV11Patched = true;
    this._installed = true;

    this._injectZeroFlickerCss();

    // เปิด Auto-Lock เป็นค่าเริ่มต้น
    qr._autoFreeze = true;

    // ตัวแปรติดตามสถานะ Smart Auto-Lock
    qr._alFirstHitAt = 0;
    qr._alLastNewHitAt = 0;
    qr._alLastAnyHitAt = 0;
    qr._alObservedUids = new Set();
    qr._alTrackedMap = new Map(); // { [uid]: { item, lastSeenAt } } กันกรอบ AR กระพริบ
    qr._alBestCount = 0;
    qr._alBestSnapCanvas = null;
    qr._alLocking = false;
    let scanSession = 0;
    let deepLoading = false;

    const origStartCamera = qr.startCamera.bind(qr);
    const origStopCamera = qr.stopCamera.bind(qr);
    const origRenderScanTab = qr._renderScanTab.bind(qr);

    // 1. แทรกป้ายสถานะ "⚡ Auto-Lock v1.2" บนแถบหัวกล้อง (ยืนยันได้ทันทีว่าไม่ได้ติดแคชเก่า)
    qr._renderScanTab = function (stage) {
      origRenderScanTab(stage);
      if (this._scanning && !this._frozen && stage) {
        const topHud = stage.querySelector('.qru-hud-top');
        if (topHud && !topHud.querySelector('#qruAlBadge')) {
          const badge = document.createElement('span');
          badge.id = 'qruAlBadge';
          badge.className = 'qru-al-status-badge';
          badge.textContent = this._autoFreeze ? '⚡ Auto-Lock v1.2' : 'โหมดส่องต่อเนื่อง';
          const exitBtn = topHud.querySelector('#qruBtnExitCam');
          if (exitBtn && exitBtn.nextSibling) {
            topHud.insertBefore(badge, exitBtn.nextSibling);
          } else {
            topHud.appendChild(badge);
          }
        }
        // อัปเดตข้อความป้ายเมื่อผู้ใช้กดสลับปุ่ม ⚡ มุมขวาบน
        const toggleBtn = stage.querySelector('#qruBtnAutoFreeze');
        if (toggleBtn && !toggleBtn.dataset.alBadgeBound) {
          toggleBtn.dataset.alBadgeBound = '1';
          toggleBtn.addEventListener('click', () => {
            const b = document.getElementById('qruAlBadge');
            if (b) b.textContent = this._autoFreeze ? '⚡ Auto-Lock v1.2' : 'โหมดส่องต่อเนื่อง';
          });
        }
      }
    };

    // 2. ครอบ startCamera: รีเซ็ตสถานะทุกตัวให้สะอาดก่อนเริ่มจับรอบใหม่
    qr.startCamera = async function (preferredDeviceId = '') {
      this._alFirstHitAt = 0;
      this._alLastNewHitAt = 0;
      this._alLastAnyHitAt = 0;
      this._alObservedUids = new Set();
      this._alTrackedMap = new Map();
      this._alBestCount = 0;
      this._alBestSnapCanvas = null;
      this._alLocking = false;

      if (!this._sweepMode) {
        this._detectedItems = [];
        this._selectedUids.clear();
        this._seenBeepUids.clear();
        this._activeHighlightUid = '';
      }

      return origStartCamera(preferredDeviceId);
    };

    // 3. ครอบ stopCamera
    qr.stopCamera = function () {
      this._alLocking = false;
      // Invalidate pending live and deep decodes before another scan starts.
      scanSession++;
      if (deepLoading) {
        deepLoading = false;
        NEXUS.UI.hideLoading();
      }
      return origStopCamera();
    };

    // 4. เก็บเฟรมกล้องที่คมและจับได้จำนวน QR สูงสุด (Best-Frame Snap)
    qr._saveBestSnapFrame = function (srcCanvas, hitCount) {
      if (!srcCanvas || !srcCanvas.width || !srcCanvas.height) return;
      if (hitCount < this._alBestCount && this._alBestSnapCanvas) return;

      if (!this._alBestSnapCanvas) {
        this._alBestSnapCanvas = document.createElement('canvas');
      }
      if (this._alBestSnapCanvas.width !== srcCanvas.width || this._alBestSnapCanvas.height !== srcCanvas.height) {
        this._alBestSnapCanvas.width = srcCanvas.width;
        this._alBestSnapCanvas.height = srcCanvas.height;
      }
      const ctx = this._alBestSnapCanvas.getContext('2d');
      ctx.drawImage(srcCanvas, 0, 0);
      this._alBestCount = Math.max(this._alBestCount, hitCount);
    };

    // 5. อัปเดตป้ายลอยแบบ In-Place DOM (ห้ามล้างเขียน innerHTML ซ้ำ = นิ่ง 100% ไร้การกระพริบ!)
    qr._refreshLiveHudDom = function (progressPct = 0) {
      const host = document.getElementById('qruFloatPillHost');
      const totalUnique = this._alObservedUids ? this._alObservedUids.size : 0;
      const totalCnt = this._detectedItems.length;
      const guide = document.getElementById('qruGuideCorners');

      if (guide) guide.classList.toggle('is-faded', totalUnique > 0);

      const dockBtn = document.getElementById('qruBtnViewHits');
      const dockLbl = document.getElementById('qruDockHitsLabel');
      if (dockBtn) dockBtn.classList.toggle('has-hits', totalCnt > 0);
      if (dockLbl) dockLbl.textContent = totalCnt > 0 ? `พบ ${totalCnt}` : 'ปิด';

      if (!host) return;

      if (totalUnique === 0) {
        if (host.firstElementChild) host.innerHTML = '';
        return;
      }

      const isAutoLock = Boolean(this._autoFreeze && !this._sweepMode);
      const firstItem = this._detectedItems[0] || this._liveFrameItems[0];
      let titleTxt = '';
      let subTxt = '';
      let btnTxt = '';
      let btnCls = 'qru-float-pill-btn';
      let isDanger = false;

      if (totalUnique === 1 && firstItem) {
        const an = firstItem.analysis || {};
        const sec = an.security || { level: 'info', badge: 'ปกติ' };
        isDanger = sec.level === 'danger';
        const isUrl = an.kind === 'url';
        titleTxt = firstItem.fetchedTitle || an.displayTitle || firstItem.data;
        subTxt = isAutoLock
          ? '🎯 จับได้ 1 จุด — กำลังล็อกและหยุดกล้อง...'
          : `${sec.badge} • ${isUrl ? this._extractHost(firstItem.data) : (an.subtitle || '')}`;
        btnTxt = isDanger ? 'ตรวจสอบ' : (isUrl ? 'เปิดเลย' : 'ดู/ก๊อป');
        if (isDanger) btnCls += ' is-danger';
      } else {
        titleTxt = `🎯 ตรวจพบ ${totalUnique} QR Code พร้อมกัน`;
        subTxt = isAutoLock
          ? 'กำลังรวบรวมให้ครบทุกจุดแล้วหยุดแยกการ์ด...'
          : 'แตะกรอบสีเขียวบนภาพ หรือกดปุ่มเพื่อแยกดูทั้งหมด';
        btnTxt = `แยกดู (${totalUnique})`;
        btnCls += ' is-gold';
      }

      // สร้าง DOM ป้ายลอยแค่ครั้งแรกครั้งเดียว จากนั้นแก้เฉพาะข้อความและความกว้างแถบโหลด (Zero Flicker)
      let pill = host.querySelector('#qruAlSteadyPill');
      if (!pill) {
        host.innerHTML = `
          <div id="qruAlSteadyPill" class="qru-float-pill qru-al-steady">
            <div class="qru-float-pill-info">
              <div id="qruAlPillTitle" class="qru-float-pill-title"></div>
              <div id="qruAlPillSub" class="qru-float-pill-sub"></div>
              <div id="qruAlProgTrack" class="qru-al-prog-track"><div id="qruAlProgBar" class="qru-al-prog-bar"></div></div>
            </div>
            <button type="button" id="qruAlPillBtn" class="qru-float-pill-btn"></button>
          </div>
        `;
        pill = host.querySelector('#qruAlSteadyPill');
        const actionBtn = pill.querySelector('#qruAlPillBtn');
        actionBtn.addEventListener('click', (e) => {
          e.stopPropagation();
          if (this._alObservedUids.size <= 1 && this._detectedItems[0]) {
            this._openLiveItemImmediately(this._detectedItems[0]);
          } else {
            this._smartAutoLockFinish();
          }
        });
      }

      pill.classList.toggle('is-danger', isDanger);
      const tEl = pill.querySelector('#qruAlPillTitle');
      const sEl = pill.querySelector('#qruAlPillSub');
      const bEl = pill.querySelector('#qruAlPillBtn');
      const pTrack = pill.querySelector('#qruAlProgTrack');
      const pBar = pill.querySelector('#qruAlProgBar');

      if (tEl && tEl.textContent !== titleTxt) tEl.textContent = titleTxt;
      if (sEl && sEl.textContent !== subTxt) sEl.textContent = subTxt;
      if (bEl) {
        if (bEl.textContent !== btnTxt) bEl.textContent = btnTxt;
        if (bEl.className !== btnCls) bEl.className = btnCls;
      }
      if (pTrack && pBar) {
        pTrack.classList.toggle('hidden', !isAutoLock);
        pBar.style.width = `${Math.max(8, Math.min(100, Math.round(progressPct)))}%`;
      }
    };

    // 6. หยุดกล้องทันที + Deep Rescue Scan เก็บตกให้ครบทุกจุด -> แยกการ์ด #1, #2, #3
    qr._smartAutoLockFinish = async function () {
      if (!this._scanning || this._alLocking) return;
      this._alLocking = true;

      // แช่วิดีโอทันที ณ เสี้ยววินาทีที่ล็อก เพื่อให้ภาพนิ่งสนิทไม่ขยับต่อ
      const video = document.getElementById('qruVideo');
      let snap = this._alBestSnapCanvas;
      if (!snap && this._scanning && video && video.readyState >= 2) {
        snap = document.createElement('canvas');
        this._captureVideoToCanvas(video, snap);
      }
      if (video) {
        try { video.pause(); } catch (e) {}
      }

      if (snap) {
        this._staticImageCanvas = snap;
        this._staticSourceW = snap.width;
        this._staticSourceH = snap.height;
      }

      // ปิดกล้องและเข้าหน้าผลลัพธ์ทันที
      this.stopCamera();
      const session = scanSession;
      this._frozen = true;
      this._showPosterPreview = true;
      this._renderActiveTabBody();

      // รัน Deep Rescue Scan 1 รอบบนเฟรมที่ดีที่สุด เพื่อเก็บตก QR หลายจุด + ครอปป้ายชื่อเหนือ QR
      if (snap && NEXUS.QR_ENGINE) {
        const liveBefore = this._detectedItems.length;
        deepLoading = true;
        NEXUS.UI.showLoading(
          liveBefore > 1
            ? `กำลังแยกการ์ดและเก็บตกทุก QR ในภาพ (${liveBefore}+ จุด)...`
            : 'กำลังยืนยันและครอปป้ายชื่อ QR...'
        );
        try {
          const deepItems = await NEXUS.QR_ENGINE.scanCanvas(snap, {
            mode: 'deep',
            maxCodes: 16,
            extractLabelCrops: true
          });

          if (session !== scanSession) return;
          if (Array.isArray(deepItems) && deepItems.length > 0) {
            const deepMap = new Map(deepItems.map(it => [it.uid, it]));
            this._detectedItems = this._detectedItems.map(prev => {
              const hit = deepMap.get(prev.uid);
              return hit
                ? Object.assign({}, prev, {
                    corners: hit.corners || prev.corners,
                    box: hit.box || prev.box,
                    labelThumbUrl: hit.labelThumbUrl || prev.labelThumbUrl
                  })
                : prev;
            });
            this._ingestDetectedItems(deepItems, { replace: false, skipResultDom: true });
          }

          // วาดหน้าผลลัพธ์ทั้งหมดใหม่ครั้งเดียวให้หัวข้อจำนวนโค้ด, กรอบ AR บนโปสเตอร์ และการ์ด #1,#2,#3 ตรงกัน 100%
          this._renderActiveTabBody();

          const finalCnt = this._detectedItems.length;
          if (finalCnt === 1) {
            NEXUS.UI.toast('ล็อก QR Code เรียบร้อยแล้ว (1 รายการ)', 'success');
          } else if (finalCnt > 1) {
            NEXUS.UI.toast(`จับครบและแยกการ์ดเรียบร้อยแล้ว (${finalCnt} รายการ)`, 'success');
          } else {
            NEXUS.UI.toast('ไม่พบ QR ในภาพ — ใช้ปุ่ม "ครอบจุดสแกน" ลากครอบตัว QR ได้ครับ', 'warning');
          }
        } catch (err) {
          console.warn('Smart Auto-Lock Deep Scan:', err);
        } finally {
          if (session === scanSession && deepLoading) {
            deepLoading = false;
            NEXUS.UI.hideLoading();
          }
        }
      }
    };

    qr._freezeToResultsView = function () {
      return this._smartAutoLockFinish();
    };

    // 7. ลูปสแกนใหม่: นิ่งสนิท (Persistent AR Boxes + ไม่ครอปรูปทุกเฟรม + Auto-Lock แม่นยำ)
    qr._scanLoop = function () {
      if (!this._scanning || this._frozen || this._alLocking) return;

      const now = performance.now();
      const hasFastCore = NEXUS.QR_ENGINE && (NEXUS.QR_ENGINE._nativeSupported || NEXUS.QR_ENGINE._workerReady);
      const interval = hasFastCore ? 140 : 210;
      const video = document.getElementById('qruVideo');
      const capCanvas = document.getElementById('qruCaptureCanvas');

      if (video && capCanvas && video.readyState >= 2 && !this._scanBusy && (now - this._lastScanAt) >= interval) {
        this._lastScanAt = now;
        const session = scanSession;
        this._scanBusy = true;

        const meta = this._captureVideoToCanvas(video, capCanvas);
        this._lastCaptureMeta = meta;

        // ตรวจแสงน้อยเพื่อสะกิดปุ่มไฟฉาย
        if (this._hasTorch && !this._torchOn && (now - this._lastBrightCheckAt) > 1600 && NEXUS.QR_ENGINE && typeof NEXUS.QR_ENGINE.estimateBrightness === 'function') {
          this._lastBrightCheckAt = now;
          const lum = NEXUS.QR_ENGINE.estimateBrightness(capCanvas);
          const low = lum < 52;
          if (low !== this._isLowLight) {
            this._isLowLight = low;
            const tBtn = document.getElementById('qruBtnTorch');
            if (tBtn) tBtn.classList.toggle('lowlight-hint', low);
          }
        }

        // ปิด extractLabelCrops ระหว่างส่องสดเพื่อให้กล้องลื่นไม่กระตุก (ค่อยครอปทีเดียวตอนล็อก!)
        const p = NEXUS.QR_ENGINE
          ? NEXUS.QR_ENGINE.scanCanvas(capCanvas, { mode: 'live', maxCodes: 16, extractLabelCrops: false })
          : Promise.resolve([]);

        p.then(items => {
          if (session !== scanSession || !this._scanning || this._frozen || this._alLocking) return;
          const tNow = performance.now();

          if (items.length > 0) {
            this._liveFrameItems = items;
            this._alLastAnyHitAt = tNow;

            let gotBrandNew = false;
            items.forEach(it => {
              if (!it || !it.uid) return;
              if (!this._alObservedUids.has(it.uid)) {
                this._alObservedUids.add(it.uid);
                gotBrandNew = true;
              }
              this._alTrackedMap.set(it.uid, { item: it, lastSeenAt: tNow });
            });

            if (!this._alFirstHitAt) this._alFirstHitAt = tNow;
            if (gotBrandNew) this._alLastNewHitAt = tNow;

            this._saveBestSnapFrame(capCanvas, items.length);
            this._ingestDetectedItems(items, { replace: false, skipResultDom: true });
          }

          // รวบรวมกรอบ AR ที่ยังไม่หมดอายุ (700ms) มาวาดพร้อมกัน -> กรอบไม่กระพริบหายเมื่อมือสั่น!
          const activeBoxes = [];
          this._alTrackedMap.forEach((entry, uid) => {
            if ((tNow - entry.lastSeenAt) <= NEXUS.QR_AUTOLOCK.BOX_PERSIST_MS) {
              const det = this._findDetected(uid);
              activeBoxes.push(Object.assign({}, entry.item, {
                index: det ? det.index : entry.item.index
              }));
            } else {
              this._alTrackedMap.delete(uid);
            }
          });

          if (activeBoxes.length > 0) {
            this._drawArOverlay(activeBoxes, meta.outW, meta.outH, { mode: 'cover', captureMeta: meta });
          } else {
            this._liveFrameItems = [];
            this._clearArCanvas();
          }

          // คำนวณความคืบหน้า Auto-Lock และตัดสินใจหยุดกล้องทันทีเมื่อครบจังหวะ
          const totalUnique = this._alObservedUids.size;
          if (this._autoFreeze && !this._sweepMode && totalUnique > 0) {
            const settleMs = totalUnique === 1
              ? NEXUS.QR_AUTOLOCK.SINGLE_LOCK_MS
              : NEXUS.QR_AUTOLOCK.MULTI_SETTLE_MS;

            const sinceLastNew = tNow - this._alLastNewHitAt;
            const sinceFirst = tNow - this._alFirstHitAt;
            const sinceAny = tNow - this._alLastAnyHitAt;
            const pct = Math.max(
              (sinceLastNew / settleMs) * 100,
              (sinceFirst / NEXUS.QR_AUTOLOCK.MAX_COLLECT_MS) * 100
            );

            this._refreshLiveHudDom(pct);

            if (
              sinceLastNew >= settleMs ||
              sinceFirst >= NEXUS.QR_AUTOLOCK.MAX_COLLECT_MS ||
              sinceAny > NEXUS.QR_AUTOLOCK.BOX_PERSIST_MS
            ) {
              this._smartAutoLockFinish();
              return;
            }
          } else {
            this._refreshLiveHudDom(0);
          }
        }).catch(() => {}).finally(() => {
          if (session === scanSession) this._scanBusy = false;
        });
      }

      this._rafId = requestAnimationFrame(() => this._scanLoop());
    };
  },

  _injectZeroFlickerCss() {
    if (document.getElementById('nxQrAutoLockV11Styles')) return;
    const style = document.createElement('style');
    style.id = 'nxQrAutoLockV11Styles';
    style.textContent = `
      /* ปิดแอนิเมชันเด้งซ้ำของป้ายลอยให้ป้ายนิ่งสนิท 100% */
      .qru-float-pill.qru-al-steady {
        animation: none !important;
      }
      .qru-al-status-badge {
        display: inline-flex;
        align-items: center;
        padding: 4px 10px;
        border-radius: 99px;
        background: rgba(217, 119, 6, 0.85);
        border: 1px solid rgba(253, 230, 138, 0.65);
        color: #ffffff;
        font-size: 0.7rem;
        font-weight: 800;
        white-space: nowrap;
        box-shadow: 0 2px 10px rgba(0, 0, 0, 0.25);
      }
      .qru-al-prog-track {
        margin-top: 5px;
        width: 100%;
        height: 4px;
        border-radius: 99px;
        background: rgba(255, 255, 255, 0.18);
        overflow: hidden;
      }
      .qru-al-prog-bar {
        height: 100%;
        width: 10%;
        border-radius: 99px;
        background: linear-gradient(90deg, #4ade80, #fbbf24);
        transition: width 0.14s linear;
      }
    `;
    document.head.appendChild(style);
  }
};

// ติดตั้งแพตช์ทันที (พร้อมสำรองตอน DOMContentLoaded เผื่อลำดับโหลดต่างกัน)
if (NEXUS.MOD_QR_BRIDGE) {
  NEXUS.QR_AUTOLOCK.init();
} else {
  document.addEventListener('DOMContentLoaded', () => NEXUS.QR_AUTOLOCK.init());
}
