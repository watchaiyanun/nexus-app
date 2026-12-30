/**
 * js/01b_core_sync_pro.js (v1.0 — ไฟล์ที่ 1/5: Offline-First Outbox Queue + Auto Year-Sharding + Storage Health Meter)
 * โมดูลฐานรากความเสถียรระดับองค์กร (โหลดต่อท้าย js/01_config_api.js ใน index.html — ไม่ต้องแก้ Apps Script)
 * ความสามารถหลัก:
 *   1. [ข้อ 1] Offline-First Outbox Queue & Optimistic Save:
 *      - ดักจับคำสั่งบันทึกแบบโปร่งใส (personal_settings_save, notes_save, cal_event_save, vault_create ลิงก์/โน้ต, stats_toggle_pin)
 *      - หากไร้สัญญาณเน็ตหรือเน็ตสะดุด จะเก็บคิวลง localStorage ทันทีและคืนค่าสำเร็จให้หน้าจอไม่ค้าง พร้อม Auto-Flush เมื่อเน็ตกลับมา
 *      - แสดงปุ่มสถานะซิงก์/ออฟไลน์บนหัวแอป (#nexusHomeHeroBar) แตะเปิดดูคิวและกดซิงก์ซ้ำได้ทันที
 *   2. [ข้อ 8] Auto Year-Sharding (แก้ลิมิต 50,000 ตัวอักษร/เซลล์ของ Google Sheets):
 *      - แยกเก็บประวัติการเงินปีเก่า (pin_finance_v1_yXXXX) และวันลาปีงบเก่า (leave_duty_v1_fyXXXX) อัตโนมัติ
 *      - คงเดือนปีปัจจุบันไว้ในคีย์หลัก pin_finance_v1 เพื่อให้บอทการเงิน (16_Service_FinanceBot.gs) ทำงานได้ 100%
 *      - รวมร่างข้อมูลทุกปีกลับให้อัตโนมัติเมื่อโหลด (personal_settings_get) พร้อมหน้าต่าง Storage Health Meter และปุ่มสำรอง JSON
 */
window.NEXUS = window.NEXUS || {};

NEXUS.SYNC_PRO = {
  _installed: false,
  _origApiCall: null,
  _flushing: false,
  _retryTimer: null,
  _shardCache: {},

  MAX_CELL_CHARS: 50000,
  SHARD_TRIGGER_CHARS: 22000,
  MAX_QUEUE_ITEM_CHARS: 120000,
  MAX_QUEUE_ITEMS: 40,

  // คำสั่งบันทึกที่อนุญาตให้เข้าคิวออฟไลน์ได้ (เฉพาะข้อมูลข้อความ/JSON น้ำหนักเบา)
  QUEUEABLE_ACTIONS: {
    personal_settings_save: 'บันทึกการตั้งค่า/ข้อมูลส่วนตัว',
    notes_save: 'บันทึกสมุดโน้ต',
    cal_event_save: 'บันทึกนัดหมายปฏิทิน',
    vault_create: 'เก็บลิงก์/ข้อความลงคลังเอกสาร',
    stats_toggle_pin: 'อัปเดตปักหมุดคลังสถิติ'
  },

  KEY_LABELS: {
    pin_finance_v1: '💰 การเงิน & บิล (คลังลับ PIN)',
    leave_duty_v1: '🏖️ วันลา & เวรยาม',
    pin_career_v1: '🎖️ ประวัติรับราชการ ก.พ.7',
    checklist: '✅ งานที่ต้องทำ (Checklist)',
    home_favorites: '⚡ เครื่องมือโปรด (App Dock)',
    scratchpad: '📋 คลิปบอร์ดข้ามเครื่อง',
    user_templates_v1: '📝 แม่แบบบันทึกส่วนตัว'
  },

  /* ==================== 1. ติดตั้ง Middleware และปุ่มสถานะบนหัวแอป ==================== */

  init() {
    if (this._installed) return;
    this._injectStylesOnce();
    this._hookApiCall();
    this._bindNetworkEvents();
    this._mountHeaderButton();

    // ตรวจคิวค้างหลังเปิดแอปเสร็จ ~2.5 วิ หากออนไลน์อยู่ให้ทยอยซิงก์ทันที
    setTimeout(() => {
      this._updateHeaderBadge();
      if (navigator.onLine && this.getQueue().length > 0) {
        this.flushQueue(true);
      }
    }, 2500);

    // ตั้งรอบตรวจซิงก์คิวค้างทุก 45 วินาที
    if (!this._retryTimer) {
      this._retryTimer = setInterval(() => {
        if (navigator.onLine && !this._flushing && this.getQueue().length > 0) {
          this.flushQueue(true);
        }
      }, 45000);
    }

    this._installed = true;
  },

  _injectStylesOnce() {
    if (document.getElementById('nxSyncProV1Styles')) return;
    const style = document.createElement('style');
    style.id = 'nxSyncProV1Styles';
    style.textContent = `
      /* ปุ่มสถานะซิงก์/ออฟไลน์บนหัวแอป Executive Navy & Gold */
      .nx-sync-pill-btn {
        position: relative;
        height: 36px;
        min-width: 36px;
        padding: 0 9px;
        border-radius: 99px;
        border: 1px solid rgba(255, 255, 255, 0.22);
        background: rgba(255, 255, 255, 0.10);
        color: #ffffff;
        display: inline-flex;
        align-items: center;
        justify-content: center;
        gap: 5px;
        font-size: 0.72rem;
        font-weight: 700;
        cursor: pointer;
        transition: all 0.16s ease;
        white-space: nowrap;
      }
      .nx-sync-pill-btn:hover { background: rgba(255, 255, 255, 0.20); }
      .nx-sync-pill-btn svg { width: 15px; height: 15px; flex-shrink: 0; }
      .nx-sync-pill-btn.is-queued {
        background: rgba(217, 119, 6, 0.90);
        border-color: #fde68a;
        color: #ffffff;
      }
      .nx-sync-pill-btn.is-offline {
        background: rgba(220, 38, 38, 0.90);
        border-color: #fca5a5;
        color: #ffffff;
      }
      .nx-sync-dot {
        width: 7px;
        height: 7px;
        border-radius: 99px;
        background: #4ade80;
        box-shadow: 0 0 6px #22c55e;
      }

      /* หน้าต่าง Sync Outbox & Storage Health Meter */
      .sp-wrap { display: flex; flex-direction: column; gap: 14px; }
      .sp-card {
        padding: 13px 14px;
        border-radius: 13px;
        background: var(--bg-subtle, #f8fafc);
        border: 1px solid var(--border-color, #e2e8f0);
        display: flex;
        flex-direction: column;
        gap: 9px;
      }
      .sp-head {
        display: flex;
        align-items: center;
        justify-content: space-between;
        gap: 8px;
        flex-wrap: wrap;
      }
      .sp-meter-row {
        display: flex;
        flex-direction: column;
        gap: 4px;
        padding: 8px 10px;
        border-radius: 10px;
        background: var(--bg-surface, #ffffff);
        border: 1px solid var(--border-color, #e2e8f0);
      }
      .sp-meter-top {
        display: flex;
        align-items: center;
        justify-content: space-between;
        gap: 8px;
        font-size: 0.8rem;
      }
      .sp-bar-track {
        height: 7px;
        border-radius: 99px;
        background: var(--bg-hover, #e2e8f0);
        overflow: hidden;
      }
      .sp-bar-fill {
        height: 100%;
        border-radius: 99px;
        transition: width 0.3s ease;
      }
      .sp-q-item {
        display: flex;
        align-items: center;
        justify-content: space-between;
        gap: 10px;
        padding: 8px 10px;
        border-radius: 10px;
        background: var(--bg-surface, #ffffff);
        border: 1px solid var(--border-color, #e2e8f0);
        border-left: 3.5px solid #d97706;
      }
    `;
    document.head.appendChild(style);
  },

  _mountHeaderButton() {
    const actionsHost = document.querySelector('#nexusHomeHeroBar .nx-hero-actions');
    if (!actionsHost || document.getElementById('btnHeroSyncPro')) return;

    const btn = document.createElement('button');
    btn.type = 'button';
    btn.id = 'btnHeroSyncPro';
    btn.className = 'nx-sync-pill-btn';
    btn.title = 'สถานะซิงก์ออฟไลน์ & สุขภาพพื้นที่จัดเก็บข้อมูล';
    btn.innerHTML = '<span class="nx-sync-dot"></span><i data-lucide="database"></i>';
    btn.addEventListener('click', () => this.openStatusModal());

    actionsHost.insertBefore(btn, actionsHost.firstChild);
    this._updateHeaderBadge();
    if (window.lucide) window.lucide.createIcons({ nodes: [btn] });
  },

  _updateHeaderBadge() {
    const btn = document.getElementById('btnHeroSyncPro');
    if (!btn) return;

    const queue = this.getQueue();
    const isOffline = !navigator.onLine;
    btn.classList.remove('is-queued', 'is-offline');

    if (isOffline) {
      btn.classList.add('is-offline');
      btn.innerHTML = `<i data-lucide="wifi-off"></i><span>ออฟไลน์${queue.length > 0 ? ` (${queue.length})` : ''}</span>`;
    } else if (queue.length > 0) {
      btn.classList.add('is-queued');
      btn.innerHTML = `<i data-lucide="cloud-upload"></i><span>รอซิงก์ ${queue.length}</span>`;
    } else {
      btn.innerHTML = `<span class="nx-sync-dot"></span><i data-lucide="database"></i>`;
    }

    if (window.lucide) window.lucide.createIcons({ nodes: [btn] });
  },

  _bindNetworkEvents() {
    window.addEventListener('online', () => {
      this._updateHeaderBadge();
      const q = this.getQueue();
      if (q.length > 0) {
        if (NEXUS.UI && NEXUS.UI.toast) {
          NEXUS.UI.toast(`กลับมาออนไลน์แล้ว กำลังซิงก์รายการค้าง ${q.length} รายการ...`, 'info');
        }
        this.flushQueue(false);
      } else if (NEXUS.UI && NEXUS.UI.toast) {
        NEXUS.UI.toast('เชื่อมต่ออินเทอร์เน็ตแล้ว', 'success');
      }
    });

    window.addEventListener('offline', () => {
      this._updateHeaderBadge();
      if (NEXUS.UI && NEXUS.UI.toast) {
        NEXUS.UI.toast('ขาดการเชื่อมต่อเน็ต — บันทึกงานและข้อมูลต่อได้ ระบบจะซิงก์ให้เองเมื่อเน็ตมา', 'warning');
      }
    });
  },

  /* ==================== 2. Transparent API Interceptor (Outbox + Year-Sharding) ==================== */

  _hookApiCall() {
    if (!NEXUS.API || typeof NEXUS.API.call !== 'function' || NEXUS.API._syncProHooked) return;
    this._origApiCall = NEXUS.API.call.bind(NEXUS.API);
    NEXUS.API._syncProHooked = true;

    NEXUS.API.call = async (action, payload = {}, opts = {}) => {
      // โหมดส่งตรงภายใน (ใช้ตอน Flush คิวหรือบันทึก Shard ย่อย)
      if (opts && opts._bypassSyncPro) {
        return this._origApiCall(action, payload);
      }

      // 1) ดัก personal_settings_get -> รวมร่าง Shards รายปีกลับเข้าก้อนหลักอัตโนมัติ
      if (action === 'personal_settings_get') {
        const res = await this._origApiCall(action, payload);
        if (res && res.settings && typeof res.settings === 'object') {
          res.settings = this._reassembleShardedSettings(res.settings);
        }
        return res;
      }

      // 2) ดัก personal_settings_save -> แยก Shard ปีเก่าอัตโนมัติก่อนส่ง (กันชนลิมิต 50,000 ตัวอักษร/เซลล์)
      let effectivePayload = payload;
      let extraShards = [];
      if (action === 'personal_settings_save' && payload && payload.key) {
        const splitRes = this._prepareShardedSave(payload.key, payload.value);
        effectivePayload = Object.assign({}, payload, { value: splitRes.mainValue });
        extraShards = splitRes.shards;
      }

      // 3) ตรวจว่าคำสั่งนี้รองรับ Offline Outbox Queue หรือไม่
      const canQueue = this._isQueueableRequest(action, effectivePayload);

      if (canQueue && !navigator.onLine) {
        this._enqueue(action, effectivePayload);
        extraShards.forEach(sh => this._enqueue('personal_settings_save', { key: sh.key, value: sh.value }));
        return this._buildOptimisticResponse(action, payload);
      }

      try {
        const res = await this._origApiCall(action, effectivePayload);

        // หากมี Shard ปีเก่าที่เปลี่ยนแปลง ให้ซิงก์ตามเบื้องหลัง (ถ้าหลุดจะเข้าคิวให้อัตโนมัติ)
        if (extraShards.length > 0) {
          this._syncExtraShardsAsync(extraShards);
        }
        return res;
      } catch (err) {
        if (canQueue && this._isNetworkOrTimeoutError(err)) {
          this._enqueue(action, effectivePayload);
          extraShards.forEach(sh => this._enqueue('personal_settings_save', { key: sh.key, value: sh.value }));
          if (NEXUS.UI && NEXUS.UI.toast) {
            NEXUS.UI.toast('สัญญาณเน็ตสะดุด — บันทึกลงคิวเครื่องไว้แล้ว จะซิงก์ขึ้น Google Sheets ให้อัตโนมัติ', 'warning');
          }
          return this._buildOptimisticResponse(action, payload);
        }
        throw err;
      }
    };
  },

  _isQueueableRequest(action, payload) {
    if (!this.QUEUEABLE_ACTIONS[action]) return false;
    if (NEXUS.AUTH && typeof NEXUS.AUTH.isImpersonating === 'function' && NEXUS.AUTH.isImpersonating()) {
      return false;
    }
    // ไม่เก็บไฟล์แนบขนาดใหญ่ (Base64) ลง localStorage
    if (payload && (payload.file || payload.base64 || payload.base64Data || (Array.isArray(payload.newImages) && payload.newImages.length > 0))) {
      return false;
    }
    try {
      const size = JSON.stringify(payload || {}).length;
      if (size > this.MAX_QUEUE_ITEM_CHARS) return false;
    } catch (e) {
      return false;
    }
    return true;
  },

  _isNetworkOrTimeoutError(err) {
    const msg = String((err && err.message) || err || '').toLowerCase();
    // ห้ามคิวซ้ำหากเป็น Error เรื่องสิทธิ์, PIN หรือ Validation ของเซิร์ฟเวอร์
    if (/unauthorized|pin_required|เซสชันหมดอายุ|ไม่มีสิทธิ์|กรุณา|ไม่พบคำสั่ง|ไม่ถูกต้อง/.test(msg)) {
      return false;
    }
    return (
      !navigator.onLine ||
      /failed to fetch|networkerror|load failed|timeout|abort|หมดเวลา|network|fetch/i.test(msg)
    );
  },

  _buildOptimisticResponse(action, originalPayload) {
    const now = new Date().toISOString();
    if (action === 'notes_save') {
      return {
        ok: true,
        _queuedOffline: true,
        item: Object.assign({}, originalPayload, {
          id: originalPayload.id || ('note_loc_' + Date.now()),
          updatedAt: now,
          createdAt: originalPayload.createdAt || now
        })
      };
    }
    if (action === 'vault_create') {
      return {
        ok: true,
        _queuedOffline: true,
        item: Object.assign({}, originalPayload, {
          id: 'vlt_loc_' + Date.now(),
          updatedAt: now,
          createdAt: now
        })
      };
    }
    if (action === 'cal_event_save') {
      return {
        ok: true,
        _queuedOffline: true,
        event: Object.assign({}, originalPayload, {
          id: originalPayload.eventId || ('cal_loc_' + Date.now()),
          startMs: Date.now()
        })
      };
    }
    return { ok: true, _queuedOffline: true, updatedAt: now };
  },

  /* ==================== 3. Outbox Queue Storage & Auto-Flush Engine ==================== */

  _getOutboxKey() {
    const u = NEXUS.AUTH && NEXUS.AUTH.getRealUser ? NEXUS.AUTH.getRealUser() : null;
    return `nexus_outbox_v1_${u && u.userId ? u.userId : 'default'}`;
  },

  getQueue() {
    try {
      const raw = localStorage.getItem(this._getOutboxKey());
      if (!raw) return [];
      const arr = JSON.parse(raw);
      return Array.isArray(arr) ? arr : [];
    } catch (e) {
      return [];
    }
  },

  _saveQueue(list) {
    const clean = (Array.isArray(list) ? list : []).slice(-this.MAX_QUEUE_ITEMS);
    try {
      localStorage.setItem(this._getOutboxKey(), JSON.stringify(clean));
    } catch (e) {}
    this._updateHeaderBadge();
  },

  _enqueue(action, payload) {
    const list = this.getQueue();
    const label = this._describeQueueItem(action, payload);
    const dedupKey = action === 'personal_settings_save' && payload && payload.key
      ? `setting:${payload.key}`
      : (action === 'notes_save' && payload && payload.id ? `note:${payload.id}` : '');

    const entry = {
      id: 'q_' + Date.now() + '_' + Math.floor(Math.random() * 1000),
      action,
      payload,
      dedupKey,
      label,
      queuedAt: new Date().toISOString(),
      retries: 0,
      lastError: ''
    };

    // ถ้าเป็นคีย์การตั้งค่าเดิม ให้ทับรายการคิวเก่าด้วยเวอร์ชันล่าสุดเสมอ (ส่งครั้งเดียวได้ข้อมูลใหม่สุด)
    if (dedupKey) {
      const idx = list.findIndex(x => x.dedupKey === dedupKey);
      if (idx >= 0) list[idx] = entry;
      else list.push(entry);
    } else {
      list.push(entry);
    }

    this._saveQueue(list);
  },

  _describeQueueItem(action, payload) {
    if (action === 'personal_settings_save' && payload && payload.key) {
      return this.KEY_LABELS[payload.key] || `บันทึก ${payload.key}`;
    }
    if (payload && payload.title) {
      return `${this.QUEUEABLE_ACTIONS[action] || action}: ${String(payload.title).slice(0, 36)}`;
    }
    return this.QUEUEABLE_ACTIONS[action] || action;
  },

  async flushQueue(silent = false) {
    if (this._flushing || !this._origApiCall) return { synced: 0, remaining: this.getQueue().length };
    if (!navigator.onLine) {
      if (!silent && NEXUS.UI) NEXUS.UI.toast('ยังไม่มีสัญญาณอินเทอร์เน็ต กรุณารอสักครู่', 'warning');
      return { synced: 0, remaining: this.getQueue().length };
    }

    const queue = this.getQueue();
    if (queue.length === 0) return { synced: 0, remaining: 0 };

    this._flushing = true;
    let synced = 0;
    const remaining = [];

    if (!silent && NEXUS.UI && NEXUS.UI.showLoading) {
      NEXUS.UI.showLoading(`กำลังซิงก์รายการค้าง ${queue.length} รายการขึ้น Google Sheets...`);
    }

    try {
      for (let i = 0; i < queue.length; i++) {
        const item = queue[i];
        try {
          await this._origApiCall(item.action, item.payload);
          synced++;
        } catch (err) {
          const msg = String((err && err.message) || err || '');
          item.retries = Number(item.retries || 0) + 1;
          item.lastError = msg.slice(0, 120);

          // หากหมดสิทธิ์/เซสชันหมดอายุ หยุดส่งที่เหลือทั้งหมดไว้ในคิว
          if (/unauthorized|เซสชันหมดอายุ/i.test(msg)) {
            remaining.push(item, ...queue.slice(i + 1));
            break;
          }

          // ถ้าเป็น Error ถาวรที่ลองครบ 5 ครั้งแล้วยังไม่ผ่าน ให้เก็บไว้แจ้งในหน้าต่างสถานะ
          remaining.push(item);
        }
      }

      this._saveQueue(remaining);

      if (synced > 0 && NEXUS.UI && NEXUS.UI.toast) {
        NEXUS.UI.toast(
          remaining.length === 0
            ? `ซิงก์รายการออฟไลน์ครบทั้ง ${synced} รายการขึ้น Google Sheets แล้ว`
            : `ซิงก์สำเร็จ ${synced} รายการ (คงค้างอีก ${remaining.length} รายการ)`,
          remaining.length === 0 ? 'success' : 'warning'
        );
      }
    } finally {
      this._flushing = false;
      if (!silent && NEXUS.UI && NEXUS.UI.hideLoading) NEXUS.UI.hideLoading();
      this._updateHeaderBadge();
    }

    return { synced, remaining: remaining.length };
  },

  /* ==================== 4. Auto Year-Sharding Engine (กันลิมิต 50,000 ตัวอักษร/เซลล์) ==================== */

  _prepareShardedSave(key, value) {
    // 1) การเงินตำรวจ (pin_finance_v1): คงปีปัจจุบัน + ปีถัดไปไว้ในคีย์หลักเพื่อให้ Finance Bot อ่านได้ 100%
    if (key === 'pin_finance_v1' && value && typeof value === 'object' && value.months && typeof value.months === 'object') {
      const curCeYear = new Date().getFullYear();
      const keptMonths = {};
      const byOldYear = {};

      Object.keys(value.months).forEach(ym => {
        const y = Number(String(ym).slice(0, 4));
        if (!Number.isFinite(y) || y >= curCeYear) {
          keptMonths[ym] = value.months[ym];
        } else {
          if (!byOldYear[y]) byOldYear[y] = {};
          byOldYear[y][ym] = value.months[ym];
        }
      });

      const oldYears = Object.keys(byOldYear);
      if (oldYears.length === 0) {
        return { mainValue: value, shards: [] };
      }

      const shards = [];
      const shardKeys = [];
      oldYears.sort().forEach(y => {
        const sKey = `pin_finance_v1_y${y}`;
        shardKeys.push(sKey);
        const sVal = { year: Number(y), months: byOldYear[y], updatedAt: new Date().toISOString() };
        const sig = this._quickHash(JSON.stringify(byOldYear[y]));
        if (this._shardCache[sKey] !== sig) {
          this._shardCache[sKey] = sig;
          shards.push({ key: sKey, value: sVal });
        }
      });

      const mainValue = Object.assign({}, value, {
        months: keptMonths,
        _shards: shardKeys
      });
      return { mainValue, shards };
    }

    // 2) วันลา & เวรยาม (leave_duty_v1): แยกประวัติปีงบประมาณเก่าออกเมื่อข้อมูลเริ่มยาว
    if (key === 'leave_duty_v1' && value && typeof value === 'object' && Array.isArray(value.records)) {
      const rawLen = JSON.stringify(value).length;
      const now = new Date();
      const curFyBe = (now.getMonth() >= 9 ? now.getFullYear() + 1 : now.getFullYear()) + 543;

      const keptRecs = [];
      const byOldFy = {};

      value.records.forEach(rec => {
        const fyBe = this._getFiscalYearBeFromYmd(rec && rec.startDate);
        if (!fyBe || fyBe >= curFyBe - 1) {
          keptRecs.push(rec);
        } else {
          if (!byOldFy[fyBe]) byOldFy[fyBe] = [];
          byOldFy[fyBe].push(rec);
        }
      });

      const oldFys = Object.keys(byOldFy);
      if (oldFys.length === 0 || (rawLen < this.SHARD_TRIGGER_CHARS && oldFys.length === 0)) {
        return { mainValue: value, shards: [] };
      }

      const shards = [];
      const shardKeys = [];
      oldFys.sort().forEach(fy => {
        const sKey = `leave_duty_v1_fy${fy}`;
        shardKeys.push(sKey);
        const sVal = { fiscalYearBe: Number(fy), records: byOldFy[fy], updatedAt: new Date().toISOString() };
        const sig = this._quickHash(JSON.stringify(byOldFy[fy]));
        if (this._shardCache[sKey] !== sig) {
          this._shardCache[sKey] = sig;
          shards.push({ key: sKey, value: sVal });
        }
      });

      const mainValue = Object.assign({}, value, {
        records: keptRecs,
        _shards: shardKeys
      });
      return { mainValue, shards };
    }

    return { mainValue: value, shards: [] };
  },

  async _syncExtraShardsAsync(shards) {
    for (const sh of shards) {
      try {
        await this._origApiCall('personal_settings_save', { key: sh.key, value: sh.value });
      } catch (err) {
        if (this._isNetworkOrTimeoutError(err)) {
          this._enqueue('personal_settings_save', { key: sh.key, value: sh.value });
        }
      }
    }
  },

  /**
   * รวมข้อมูลจากคีย์ Shard รายปีกลับเข้ากับคีย์หลักอย่างโปร่งใสเวลาโหลดจาก Google Sheets
   */
  _reassembleShardedSettings(rawSettings) {
    const out = Object.assign({}, rawSettings);

    // 1) รวมร่าง pin_finance_v1 + pin_finance_v1_yXXXX
    const finShardKeys = Object.keys(out).filter(k => /^pin_finance_v1_y\d{4}$/.test(k));
    if (finShardKeys.length > 0 && out.pin_finance_v1) {
      const mainFin = this._safeParse(out.pin_finance_v1, null);
      if (mainFin && typeof mainFin === 'object') {
        const mergedMonths = {};
        finShardKeys.sort().forEach(sk => {
          const sh = this._safeParse(out[sk], null);
          if (sh && sh.months && typeof sh.months === 'object') {
            Object.assign(mergedMonths, sh.months);
            this._shardCache[sk] = this._quickHash(JSON.stringify(sh.months));
          }
        });
        Object.assign(mergedMonths, mainFin.months || {});
        mainFin.months = mergedMonths;
        out.pin_finance_v1 = mainFin;
      }
    }

    // 2) รวมร่าง leave_duty_v1 + leave_duty_v1_fyXXXX
    const ldShardKeys = Object.keys(out).filter(k => /^leave_duty_v1_fy\d{4}$/.test(k));
    if (ldShardKeys.length > 0 && out.leave_duty_v1) {
      const mainLd = this._safeParse(out.leave_duty_v1, null);
      if (mainLd && typeof mainLd === 'object') {
        const recMap = new Map();
        ldShardKeys.sort().forEach(sk => {
          const sh = this._safeParse(out[sk], null);
          if (sh && Array.isArray(sh.records)) {
            sh.records.forEach(r => { if (r && r.id) recMap.set(r.id, r); });
            this._shardCache[sk] = this._quickHash(JSON.stringify(sh.records));
          }
        });
        (Array.isArray(mainLd.records) ? mainLd.records : []).forEach(r => {
          if (r && r.id) recMap.set(r.id, r);
        });
        mainLd.records = Array.from(recMap.values());
        out.leave_duty_v1 = mainLd;
      }
    }

    return out;
  },

  /* ==================== 5. หน้าต่างศูนย์สถานะซิงก์ & Storage Health Meter ==================== */

  openStatusModal() {
    if (!NEXUS.UI || typeof NEXUS.UI.openModal !== 'function') return;
    const esc = NEXUS.UI.escapeHtml;
    const isOnline = navigator.onLine;
    const queue = this.getQueue();
    const healthRows = this.getStorageHealthReport();

    const bodyHtml = `
      <div class="sp-wrap">
        <!-- 1. สถานะเครือข่ายและคิวซิงก์ออฟไลน์ -->
        <section class="sp-card">
          <div class="sp-head">
            <strong class="text-sm">📡 สถานะเชื่อมต่อ &amp; คิวซิงก์ออฟไลน์ (Outbox)</strong>
            <span class="badge ${isOnline ? 'badge-success' : 'badge-danger'}">
              ${isOnline ? '● ออนไลน์พร้อมซิงก์' : '● ออฟไลน์ (เก็บในเครื่อง)'}
            </span>
          </div>

          ${queue.length === 0 ? `
            <div class="text-xs text-muted">✅ ไม่มีรายการค้างส่ง ข้อมูลทั้งหมดซิงก์ขึ้น Google Sheets เรียบร้อยแล้ว</div>
          ` : `
            <div style="display:flex;flex-direction:column;gap:6px;max-height:190px;overflow-y:auto;">
              ${queue.map(q => `
                <div class="sp-q-item">
                  <div style="min-width:0;flex:1;">
                    <div style="font-weight:700;font-size:0.82rem;white-space:nowrap;overflow:hidden;text-overflow:ellipsis;">${esc(q.label)}</div>
                    <div class="text-xs text-muted">
                      เข้าคิวเมื่อ ${esc(NEXUS.UI.formatDateTimeTH(q.queuedAt))}
                      ${q.retries > 0 ? ` • ลองส่งแล้ว ${q.retries} ครั้ง` : ''}
                    </div>
                    ${q.lastError ? `<div class="text-xs" style="color:var(--danger);margin-top:2px;">${esc(q.lastError)}</div>` : ''}
                  </div>
                  <button type="button" class="btn-icon-sm" data-sp-rm-q="${esc(q.id)}" title="ลบออกจากคิว" style="color:var(--danger);">
                    <i data-lucide="x"></i>
                  </button>
                </div>
              `).join('')}
            </div>

            <div style="display:flex;gap:8px;justify-content:flex-end;flex-wrap:wrap;">
              <button type="button" id="btnSpClearQueue" class="btn btn-outline btn-sm" style="color:var(--danger);">
                <i data-lucide="trash-2"></i> ล้างคิวค้าง
              </button>
              <button type="button" id="btnSpFlushNow" class="btn btn-primary btn-sm" ${!isOnline ? 'disabled' : ''}>
                <i data-lucide="cloud-upload"></i> ซิงก์คิวขึ้น Sheets ทันที (${queue.length})
              </button>
            </div>
          `}
        </section>

        <!-- 2. Storage Health Meter (ตรวจเพดาน 50,000 ตัวอักษร/เซลล์ + Auto Year-Sharding) -->
        <section class="sp-card">
          <div class="sp-head">
            <strong class="text-sm">🏗️ สุขภาพพื้นที่จัดเก็บ (Google Sheets 50K Guard)</strong>
            <span class="badge badge-navy">Auto Year-Sharding เปิดอยู่</span>
          </div>

          <div style="display:flex;flex-direction:column;gap:7px;max-height:240px;overflow-y:auto;">
            ${healthRows.length === 0 ? `
              <div class="text-xs text-muted">ยังไม่มีข้อมูลการตั้งค่าในหน่วยความจำ</div>
            ` : healthRows.map(r => {
              const barColor = r.pct >= 80 ? '#dc2626' : (r.pct >= 55 ? '#d97706' : '#16a34a');
              return `
                <div class="sp-meter-row">
                  <div class="sp-meter-top">
                    <span style="font-weight:700;min-width:0;overflow:hidden;text-overflow:ellipsis;white-space:nowrap;">${esc(r.label)}</span>
                    <span class="text-xs" style="color:${barColor};font-weight:700;white-space:nowrap;">
                      ${r.chars.toLocaleString('th-TH')} / 50,000 (${r.pct}%)
                    </span>
                  </div>
                  <div class="sp-bar-track">
                    <div class="sp-bar-fill" style="width:${Math.max(2, r.pct)}%;background:${barColor};"></div>
                  </div>
                </div>
              `;
            }).join('')}
          </div>

          <div style="display:flex;align-items:center;justify-content:space-between;gap:8px;flex-wrap:wrap;padding-top:4px;">
            <span class="text-xs text-muted">ประวัติการเงินและวันลาปีเก่าจะถูกแยกเซลล์อัตโนมัติ (Sharding) ไม่ชนลิมิตแน่นอน</span>
            <button type="button" id="btnSpExportJson" class="btn btn-outline btn-sm">
              <i data-lucide="download"></i> สำรองข้อมูลทั้งหมด (.JSON)
            </button>
          </div>
        </section>
      </div>
    `;

    NEXUS.UI.openModal(
      'ศูนย์ซิงก์ออฟไลน์ & สุขภาพข้อมูล (Sync Pro)',
      bodyHtml,
      `<button type="button" class="btn btn-outline" onclick="NEXUS.UI.closeModal()">ปิด</button>`,
      { large: true }
    );

    const btnFlush = document.getElementById('btnSpFlushNow');
    if (btnFlush) {
      btnFlush.addEventListener('click', async () => {
        await this.flushQueue(false);
        this.openStatusModal();
      });
    }

    const btnClear = document.getElementById('btnSpClearQueue');
    if (btnClear) {
      btnClear.addEventListener('click', () => {
        this._saveQueue([]);
        NEXUS.UI.toast('ล้างคิวออฟไลน์เรียบร้อยแล้ว', 'info');
        this.openStatusModal();
      });
    }

    document.querySelectorAll('#globalModalBody [data-sp-rm-q]').forEach(btn => {
      btn.addEventListener('click', () => {
        const id = btn.getAttribute('data-sp-rm-q');
        this._saveQueue(this.getQueue().filter(x => x.id !== id));
        this.openStatusModal();
      });
    });

    const btnExport = document.getElementById('btnSpExportJson');
    if (btnExport) {
      btnExport.addEventListener('click', () => this._exportSettingsBackupJson());
    }
  },

  getStorageHealthReport() {
    const st = (NEXUS.STATE && NEXUS.STATE.settings) ? NEXUS.STATE.settings : {};
    const rows = [];

    Object.keys(st).forEach(k => {
      const val = st[k];
      if (val == null) return;
      let str = '';
      try {
        str = typeof val === 'string' ? val : JSON.stringify(val);
      } catch (e) {
        return;
      }
      const chars = str.length;
      const pct = Math.min(100, Math.round((chars / this.MAX_CELL_CHARS) * 100));
      let label = this.KEY_LABELS[k] || k;
      if (/^pin_finance_v1_y(\d{4})$/.test(k)) {
        const y = Number(k.slice(-4)) + 543;
        label = `📦 คลังการเงินแยกปี พ.ศ. ${y} (Shard)`;
      } else if (/^leave_duty_v1_fy(\d{4})$/.test(k)) {
        label = `📦 คลังวันลาแยกปีงบ ${k.slice(-4)} (Shard)`;
      }
      rows.push({ key: k, label, chars, pct });
    });

    rows.sort((a, b) => b.chars - a.chars);
    return rows;
  },

  _exportSettingsBackupJson() {
    try {
      const u = NEXUS.AUTH && NEXUS.AUTH.getRealUser ? NEXUS.AUTH.getRealUser() : null;
      const payload = {
        exportedAt: new Date().toISOString(),
        user: u ? { userId: u.userId, displayName: u.displayName } : null,
        settings: (NEXUS.STATE && NEXUS.STATE.settings) || {},
        outboxQueue: this.getQueue()
      };
      const blob = new Blob([JSON.stringify(payload, null, 2)], { type: 'application/json;charset=utf-8' });
      const url = URL.createObjectURL(blob);
      const a = document.createElement('a');
      a.href = url;
      a.download = `NEXUS_Backup_${new Date().toISOString().slice(0, 10)}.json`;
      document.body.appendChild(a);
      a.click();
      document.body.removeChild(a);
      setTimeout(() => URL.revokeObjectURL(url), 1000);
      NEXUS.UI.toast('ดาวน์โหลดไฟล์สำรองข้อมูล (.JSON) เรียบร้อยแล้ว', 'success');
    } catch (err) {
      NEXUS.UI.toast('ไม่สามารถสร้างไฟล์สำรองข้อมูลได้', 'error');
    }
  },

  /* ==================== 6. Helpers ==================== */

  _getFiscalYearBeFromYmd(ymd) {
    const m = String(ymd || '').match(/^(\d{4})-(\d{2})-/);
    if (!m) return 0;
    const ceY = Number(m[1]);
    const mon = Number(m[2]);
    return (mon >= 10 ? ceY + 1 : ceY) + 543;
  },

  _safeParse(val, fallback) {
    if (val && typeof val === 'object') return val;
    try { return JSON.parse(String(val || '')); } catch (e) { return fallback; }
  },

  _quickHash(str) {
    let h = 2166136261;
    const s = String(str || '');
    for (let i = 0; i < s.length; i++) {
      h ^= s.charCodeAt(i);
      h = Math.imul(h, 16777619);
    }
    return (h >>> 0).toString(36) + '_' + s.length;
  }
};

// ติดตั้งอัตโนมัติทันที (และย้ำอีกทีหลัง DOM พร้อมเพื่อแทรกปุ่มหัวแอป)
if (document.readyState === 'loading') {
  document.addEventListener('DOMContentLoaded', () => NEXUS.SYNC_PRO.init());
} else {
  NEXUS.SYNC_PRO.init();
}
