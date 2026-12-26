/**
 * js/06_mod_tools.js
 * โมดูลเครื่องมือช่วยงานด่วน (Quick Tools)
 * - QR <-> Web Bridge (เชื่อมต่อไปยัง 12_mod_qr_bridge.js)
 * - Quick Checklist ประจำวัน (ซิงก์ Google Sheets + แคชสำรองในเบราว์เซอร์)
 */
window.NEXUS = window.NEXUS || {};

NEXUS.MOD_TOOLS = {
  _checklistFilter: 'all', // 'all' | 'pending' | 'done'
  _isSavingChecklist: false,

  /**
   * เรนเดอร์หน้าเครื่องมือทั้งหมด
   */
  render(container) {
    const el = container || document.getElementById('mainContent');
    if (!el) return;

    const canChecklist = NEXUS.RBAC.can('tools', 'checklist') || this._isAdmin();
    const activeCount = 1 + (canChecklist ? 1 : 0); // QR Bridge + Checklist

    el.innerHTML = `
      <div class="section-header">
        <div class="section-title">
          <i data-lucide="wrench"></i>
          <span>เครื่องมือช่วยงานด่วน (Quick Tools)</span>
          <span class="badge badge-navy">${activeCount} เครื่องมือ</span>
        </div>
        <div class="section-actions">
          <button type="button" class="btn btn-primary btn-sm" data-open-qr-bridge="1" data-qr-autocam="1">
            <i data-lucide="scan-line"></i> สแกน QR ↔ พรีวิวเว็บ
          </button>
        </div>
      </div>

      ${this._renderQrBridgeBanner()}

      ${canChecklist ? `
        <div style="display:flex;flex-direction:column;gap:16px;">
          ${this._renderChecklistCard()}
        </div>
      ` : ''}
    `;

    this._bindQrBridgeBannerEvents(el);
    if (canChecklist) {
      this._bindChecklistEvents(el);
    }

    if (window.lucide) window.lucide.createIcons();
  },

  /* ==================== 1. แถบทางเข้าด่วน QR <-> Web Bridge ==================== */

  _renderQrBridgeBanner() {
    return `
      <section class="card" style="margin-bottom:16px;padding:16px 18px;border-left:4px solid var(--navy-800);display:flex;flex-direction:column;gap:12px;">
        <div style="display:flex;align-items:center;justify-content:space-between;gap:12px;flex-wrap:wrap;">
          <div style="display:flex;align-items:center;gap:12px;min-width:0;">
            <div class="vault-type-icon" style="width:44px;height:44px;border-radius:13px;background:linear-gradient(135deg, #0f2544 0%, #1d4ed8 100%);color:#ffffff;">
              <i data-lucide="scan-line"></i>
            </div>
            <div style="min-width:0;">
              <div style="font-family:var(--font-heading);font-weight:700;font-size:1rem;color:var(--text-primary);">
                QR ↔ Web Bridge (สแกน QR • แปลงลิงก์ • พรีวิวหน้าเว็บ 2 ทาง)
              </div>
              <div class="text-xs text-muted">
                สแกน QR จากกล้อง/รูป/Ctrl+V เพื่อแสดงลิงก์พร้อมหน้าเว็บจริง หรือวางลิงก์เว็บเพื่อรับ QR Code และพรีวิวคู่กัน
              </div>
            </div>
          </div>

          <div style="display:flex;gap:8px;flex-wrap:wrap;">
            <button type="button" class="btn btn-primary btn-sm" data-open-qr-bridge="1" data-qr-autocam="1">
              <i data-lucide="camera"></i> เปิดกล้องสแกน
            </button>
            <button type="button" class="btn btn-outline btn-sm" data-open-qr-bridge="1">
              <i data-lucide="panel-right-open"></i> เปิดหน้าต่างเต็ม
            </button>
          </div>
        </div>

        <div class="input-group-inline">
          <div class="input-with-icon" style="flex:1;">
            <i data-lucide="link-2"></i>
            <input
              type="url"
              id="toolQrbQuickInput"
              class="form-control"
              placeholder="วางลิงก์ https://... แล้วกด Enter เพื่อเปิดหน้าเว็บคู่กับ QR Code ทันที"
              autocomplete="off"
            />
          </div>
          <button type="button" id="btnToolQrbOpen" class="btn btn-gold btn-sm">
            <i data-lucide="qr-code"></i> เปิดพรีวิว + QR
          </button>
        </div>
      </section>
    `;
  },

  _bindQrBridgeBannerEvents(container) {
    const quickInput = container.querySelector('#toolQrbQuickInput');
    const btnOpen = container.querySelector('#btnToolQrbOpen');

    const launchWithInput = () => {
      const urlVal = quickInput ? quickInput.value.trim() : '';
      if (NEXUS.MOD_QR_BRIDGE && typeof NEXUS.MOD_QR_BRIDGE.open === 'function') {
        NEXUS.MOD_QR_BRIDGE.open({ url: urlVal, autoCamera: false });
      } else {
        NEXUS.UI.toast('ยังไม่พบไฟล์โมดูล js/12_mod_qr_bridge.js', 'error');
      }
    };

    if (btnOpen) btnOpen.addEventListener('click', launchWithInput);
    if (quickInput) {
      quickInput.addEventListener('keydown', (e) => {
        if (e.key === 'Enter') {
          e.preventDefault();
          launchWithInput();
        }
      });
    }
  },

  /* ==================== 2. การ์ด Quick Checklist ประจำวัน ==================== */

  _renderChecklistCard() {
    const items = this._getChecklist();
    const total = items.length;
    const doneCount = items.filter(x => x.done).length;
    const pendingCount = total - doneCount;
    const percent = total > 0 ? Math.round((doneCount / total) * 100) : 0;

    return `
      <section class="card" id="toolCardChecklist" style="display:flex;flex-direction:column;gap:12px;">
        <div class="section-header" style="margin-bottom:0;">
          <div class="section-title" style="font-size:1rem;">
            <i data-lucide="check-square"></i>
            <span>Quick Checklist ประจำวัน</span>
          </div>
          <span class="badge ${pendingCount === 0 && total > 0 ? 'badge-success' : 'badge-gold'}" id="clStatusBadge">
            ค้าง ${pendingCount} / ${total}
          </span>
        </div>

        <!-- แถบความคืบหน้า -->
        <div>
          <div style="display:flex;justify-content:space-between;font-size:0.78rem;color:var(--text-muted);margin-bottom:5px;">
            <span id="clSyncLabel">${this._isSavingChecklist ? 'กำลังบันทึกลง Google Sheets...' : 'ซิงก์ข้อมูลกับ Google Sheets อัตโนมัติ'}</span>
            <span id="clPercentLabel">${percent}%</span>
          </div>
          <div style="height:7px;border-radius:var(--radius-pill);background:var(--bg-subtle);overflow:hidden;">
            <div id="clProgressBar" style="height:100%;width:${percent}%;background:linear-gradient(90deg, var(--navy-700), var(--gold-500));transition:width 0.25s ease;"></div>
          </div>
        </div>

        <!-- ฟอร์มเพิ่มรายการใหม่ (กดปุ่มหรือ Enter ได้ทันที) -->
        <form id="clAddForm" class="input-group-inline" autocomplete="off">
          <input
            type="text"
            id="clNewInput"
            class="form-control"
            placeholder="พิมพ์งานที่ต้องทำวันนี้ แล้วกดปุ่ม เพิ่ม หรือ Enter..."
          />
          <button type="submit" id="btnClAdd" class="btn btn-primary btn-sm">
            <i data-lucide="plus"></i> เพิ่ม
          </button>
        </form>

        <!-- ตัวกรองย่อย -->
        <div style="display:flex;align-items:center;justify-content:space-between;flex-wrap:wrap;gap:8px;">
          <div class="tabs-bar" id="clFilterTabs">
            <button type="button" class="tab-btn ${this._checklistFilter === 'all' ? 'active' : ''}" data-cl-filter="all">ทั้งหมด</button>
            <button type="button" class="tab-btn ${this._checklistFilter === 'pending' ? 'active' : ''}" data-cl-filter="pending">ค้างทำ</button>
            <button type="button" class="tab-btn ${this._checklistFilter === 'done' ? 'active' : ''}" data-cl-filter="done">เสร็จแล้ว</button>
          </div>
          <button
            type="button"
            id="btnClClearDone"
            class="btn btn-ghost btn-sm ${doneCount > 0 ? '' : 'hidden'}"
            style="color:var(--danger);"
          >
            ล้างรายการที่เสร็จ (<span id="clDoneCountNum">${doneCount}</span>)
          </button>
        </div>

        <!-- รายการ Checklist -->
        <div id="clListWrap" class="checklist-list" style="margin-top:0;max-height:420px;overflow-y:auto;">
          ${this._renderChecklistItemsHtml()}
        </div>
      </section>
    `;
  },

  _renderChecklistItemsHtml() {
    const esc = NEXUS.UI.escapeHtml;
    const all = this._getChecklist();
    const list = all.filter(it => {
      if (this._checklistFilter === 'pending') return !it.done;
      if (this._checklistFilter === 'done') return it.done;
      return true;
    });

    if (list.length === 0) {
      return `
        <div class="empty-state" style="padding:26px 12px;">
          <p class="text-sm text-muted">
            ${all.length === 0 ? 'ยังไม่มีรายการงานประจำวัน ลองพิมพ์งานด้านบนแล้วกดปุ่ม "เพิ่ม"' : 'ไม่มีรายการในหมวดนี้'}
          </p>
        </div>
      `;
    }

    return list.map(it => `
      <div class="checklist-item ${it.done ? 'done' : ''}">
        <label class="checklist-left" style="display:flex;align-items:center;gap:10px;flex:1;min-width:0;cursor:pointer;">
          <input type="checkbox" data-cl-toggle="${esc(it.id)}" ${it.done ? 'checked' : ''} />
          <span class="checklist-text text-sm" style="word-break:break-word;">${esc(it.text)}</span>
        </label>
        <button type="button" class="btn-icon-sm" data-cl-del="${esc(it.id)}" title="ลบรายการนี้" style="color:var(--danger);">
          <i data-lucide="trash-2"></i>
        </button>
      </div>
    `).join('');
  },

  _bindChecklistEvents(container) {
    const form = container.querySelector('#clAddForm');
    const inputEl = container.querySelector('#clNewInput');
    const btnClearDone = container.querySelector('#btnClClearDone');
    const listWrap = container.querySelector('#clListWrap');

    if (form) {
      form.addEventListener('submit', (e) => {
        e.preventDefault();
        this._handleAddChecklistItem();
      });
    }

    container.querySelectorAll('#clFilterTabs [data-cl-filter]').forEach(btn => {
      btn.addEventListener('click', () => {
        this._checklistFilter = btn.getAttribute('data-cl-filter') || 'all';
        container.querySelectorAll('#clFilterTabs [data-cl-filter]').forEach(b => {
          b.classList.toggle('active', b.getAttribute('data-cl-filter') === this._checklistFilter);
        });
        this._updateChecklistDom();
      });
    });

    if (btnClearDone) {
      btnClearDone.addEventListener('click', () => {
        const remaining = this._getChecklist().filter(x => !x.done);
        this._saveChecklist(remaining);
      });
    }

    // ใช้ Event Delegation บน #clListWrap เพื่อให้ติ๊ก/ลบทำงานได้ตลอดโดยไม่ต้องผูกใหม่ทุกครั้ง
    if (listWrap) {
      listWrap.addEventListener('change', (e) => {
        const chk = e.target.closest('[data-cl-toggle]');
        if (!chk) return;
        const id = chk.getAttribute('data-cl-toggle');
        const list = this._getChecklist().map(it => it.id === id ? { ...it, done: chk.checked } : it);
        this._saveChecklist(list);
      });

      listWrap.addEventListener('click', (e) => {
        const delBtn = e.target.closest('[data-cl-del]');
        if (!delBtn) return;
        const id = delBtn.getAttribute('data-cl-del');
        const list = this._getChecklist().filter(it => it.id !== id);
        this._saveChecklist(list);
      });
    }

    if (inputEl) {
      inputEl.addEventListener('keydown', (e) => {
        if (e.key === 'Escape') inputEl.value = '';
      });
    }
  },

  _handleAddChecklistItem() {
    const inputEl = document.getElementById('clNewInput');
    if (!inputEl) return;

    const text = String(inputEl.value || '').trim();
    if (!text) {
      NEXUS.UI.toast('กรุณาพิมพ์รายการงานที่ต้องทำก่อนกดเพิ่ม', 'warning');
      inputEl.focus();
      return;
    }

    const list = [...this._getChecklist()];
    list.unshift({
      id: 'cl_' + Date.now() + '_' + Math.floor(Math.random() * 1000),
      text: text,
      done: false,
      createdAt: new Date().toISOString()
    });

    inputEl.value = '';
    inputEl.focus();

    // หากกำลังกรองดูเฉพาะ "เสร็จแล้ว" ให้สลับกลับมา "ทั้งหมด" เพื่อให้เห็นรายการที่เพิ่งเพิ่มทันที
    if (this._checklistFilter === 'done') {
      this._checklistFilter = 'all';
      document.querySelectorAll('#clFilterTabs [data-cl-filter]').forEach(b => {
        b.classList.toggle('active', b.getAttribute('data-cl-filter') === 'all');
      });
    }

    this._saveChecklist(list);
  },

  async _saveChecklist(nextList) {
    if (NEXUS.AUTH && NEXUS.AUTH.isImpersonating()) {
      NEXUS.UI.toast('อยู่ในโหมดจำลองมุมมอง ไม่สามารถบันทึก Checklist จริงได้', 'error');
      this._updateChecklistDom();
      return;
    }

    if (!NEXUS.STATE.settings) NEXUS.STATE.settings = {};
    NEXUS.STATE.settings.checklist = nextList;
    this._saveLocalCache(nextList);

    this._isSavingChecklist = true;
    this._updateChecklistDom();

    try {
      await NEXUS.API.call('personal_settings_save', {
        key: 'checklist',
        value: nextList
      });
      this._isSavingChecklist = false;
      const syncLbl = document.getElementById('clSyncLabel');
      if (syncLbl) syncLbl.textContent = 'บันทึกขึ้น Google Sheets แล้ว';
    } catch (err) {
      this._isSavingChecklist = false;
      const syncLbl = document.getElementById('clSyncLabel');
      if (syncLbl) syncLbl.textContent = 'บันทึกไว้ในเครื่องชั่วคราว (ซิงก์ Sheets ไม่สำเร็จ)';
      NEXUS.UI.toast(err.message || 'ซิงก์ Checklist ขึ้น Google Sheets ไม่สำเร็จ', 'warning');
    }
  },

  _updateChecklistDom() {
    const items = this._getChecklist();
    const total = items.length;
    const doneCount = items.filter(x => x.done).length;
    const pendingCount = total - doneCount;
    const percent = total > 0 ? Math.round((doneCount / total) * 100) : 0;

    const badge = document.getElementById('clStatusBadge');
    if (badge) {
      badge.textContent = `ค้าง ${pendingCount} / ${total}`;
      badge.className = `badge ${pendingCount === 0 && total > 0 ? 'badge-success' : 'badge-gold'}`;
    }

    const syncLbl = document.getElementById('clSyncLabel');
    if (syncLbl && this._isSavingChecklist) {
      syncLbl.textContent = 'กำลังบันทึกลง Google Sheets...';
    }

    const pctLbl = document.getElementById('clPercentLabel');
    if (pctLbl) pctLbl.textContent = `${percent}%`;

    const bar = document.getElementById('clProgressBar');
    if (bar) bar.style.width = `${percent}%`;

    const btnClearDone = document.getElementById('btnClClearDone');
    const doneNum = document.getElementById('clDoneCountNum');
    if (btnClearDone) btnClearDone.classList.toggle('hidden', doneCount === 0);
    if (doneNum) doneNum.textContent = String(doneCount);

    const listWrap = document.getElementById('clListWrap');
    if (listWrap) {
      listWrap.innerHTML = this._renderChecklistItemsHtml();
      if (window.lucide) window.lucide.createIcons({ nodes: [listWrap] });
    }
  },

  /* ==================== 3. Helpers & Local Fallback Cache ==================== */

  _isAdmin() {
    const u = NEXUS.AUTH && NEXUS.AUTH.getActiveUser ? NEXUS.AUTH.getActiveUser() : null;
    return Boolean(u && u.rolePreset === 'admin');
  },

  _getCacheKey() {
    const u = NEXUS.AUTH && NEXUS.AUTH.getActiveUser ? NEXUS.AUTH.getActiveUser() : null;
    return 'nexus_checklist_' + (u && u.userId ? u.userId : 'default');
  },

  _saveLocalCache(list) {
    try {
      localStorage.setItem(this._getCacheKey(), JSON.stringify(list));
    } catch (e) {}
  },

  _getChecklist() {
    const raw = NEXUS.STATE && NEXUS.STATE.settings ? NEXUS.STATE.settings.checklist : null;
    if (Array.isArray(raw)) return raw;

    if (typeof raw === 'string' && raw.trim()) {
      try {
        const parsed = JSON.parse(raw);
        if (Array.isArray(parsed)) {
          NEXUS.STATE.settings.checklist = parsed;
          return parsed;
        }
      } catch (e) {}
    }

    try {
      const cached = localStorage.getItem(this._getCacheKey());
      if (cached) {
        const parsed = JSON.parse(cached);
        if (Array.isArray(parsed)) {
          if (!NEXUS.STATE.settings) NEXUS.STATE.settings = {};
          NEXUS.STATE.settings.checklist = parsed;
          return parsed;
        }
      }
    } catch (e) {}

    return [];
  }
};
