/**
 * js/03b_mod_home_widgets.js (v8.5 — Modular Split 2/3: Quick Capture, Agile Checklist & Portal Hub)
 * ส่วนขยายของ NEXUS.MOD_HOME (ต้องโหลดต่อจาก js/03_mod_home.js ใน index.html)
 * ประกอบด้วย:
 *   1. Quick Capture Bar (Segmented Control: Checklist / โน้ต / คลังเอกสาร / คลิปบอร์ดข้ามเครื่อง)
 *   2. Agile Interactive Checklist (วงแหวนความคืบหน้า, แก้ด่วนในบรรทัด, ระดับความสำคัญ, วันส่ง, โยนเข้า Calendar, สรุป LINE, Undo)
 *   3. ศูนย์รวมระบบงานด่วนโฉมใหม่ (Categorized Executive Bento Hub — หัวเรียงบรรทัดเดียวบนมือถือ, แยกกลุ่ม Dashboard/Site, ไอคอน 2.5D ไม่ซ้ำตัว G, ปุ่มก๊อปลิงก์ & QR)
 */
window.NEXUS = window.NEXUS || {};
NEXUS.MOD_HOME = NEXUS.MOD_HOME || {};

Object.assign(NEXUS.MOD_HOME, {

  /* ==================== 0. Scoped CSS สำหรับศูนย์รวมระบบงานด่วน (Portal Hub) ==================== */

  _injectPortalWidgetStylesOnce() {
    if (document.getElementById('nxHomePortalV85Styles')) return;
    const style = document.createElement('style');
    style.id = 'nxHomePortalV85Styles';
    style.textContent = `
      /* Header เรียงบรรทัดเดียวสวยงามทั้งคอมและมือถือ */
      .nx-pt-head {
        display: flex;
        align-items: center;
        justify-content: space-between;
        gap: 8px;
        flex-wrap: nowrap;
        margin-bottom: 12px;
      }
      .nx-pt-head-left {
        display: flex;
        align-items: center;
        gap: 8px;
        min-width: 0;
        flex: 1;
      }
      .nx-pt-head-left .nx-card-title {
        white-space: nowrap;
        overflow: hidden;
        text-overflow: ellipsis;
        margin: 0;
      }
      .nx-pt-head-right {
        display: flex;
        align-items: center;
        gap: 6px;
        flex-shrink: 0;
      }
      .nx-pt-add-btn {
        display: inline-flex;
        align-items: center;
        gap: 5px;
        padding: 5px 11px;
        border-radius: 99px;
        border: 1px solid var(--border-strong, #cbd5e1);
        background: var(--bg-surface, #ffffff);
        color: var(--text-primary, #0f172a);
        font-size: 0.78rem;
        font-weight: 600;
        cursor: pointer;
        white-space: nowrap;
        transition: all 0.15s ease;
      }
      .nx-pt-add-btn:hover {
        border-color: var(--navy-700, #1e3a8a);
        background: var(--bg-subtle, #f8fafc);
      }
      .nx-pt-add-btn svg { width: 14px; height: 14px; }
      .nx-pt-manage-btn {
        white-space: nowrap;
        flex-shrink: 0;
      }
      .nx-pt-desktop-only { display: inline; }

      /* แถบแท็บกรองหมวดหมู่แถวเดียว เลื่อนซ้าย-ขวาได้บนมือถือ */
      .nx-pt-tabs {
        display: flex;
        align-items: center;
        gap: 7px;
        overflow-x: auto;
        flex-wrap: nowrap;
        padding-bottom: 4px;
        margin-bottom: 14px;
        -webkit-overflow-scrolling: touch;
        scrollbar-width: none;
      }
      .nx-pt-tabs::-webkit-scrollbar { display: none; }
      .nx-pt-tab {
        display: inline-flex;
        align-items: center;
        gap: 6px;
        padding: 5px 12px;
        border-radius: 99px;
        border: 1px solid var(--border-color, #e2e8f0);
        background: var(--bg-subtle, #f8fafc);
        color: var(--text-secondary, #475569);
        font-size: 0.78rem;
        font-weight: 600;
        cursor: pointer;
        white-space: nowrap;
        flex-shrink: 0;
        transition: all 0.15s ease;
      }
      .nx-pt-tab:hover {
        border-color: var(--navy-700, #1e3a8a);
        color: var(--text-primary, #0f172a);
      }
      .nx-pt-tab.active {
        background: var(--navy-800, #0f2544);
        border-color: var(--navy-800, #0f2544);
        color: #ffffff;
      }
      .nx-pt-tab-dot {
        width: 7px;
        height: 7px;
        border-radius: 99px;
        flex-shrink: 0;
      }
      .nx-pt-tab-cnt {
        font-size: 0.7rem;
        font-weight: 700;
        padding: 1px 6px;
        border-radius: 99px;
        background: rgba(15, 23, 42, 0.08);
        color: inherit;
      }
      .nx-pt-tab.active .nx-pt-tab-cnt {
        background: rgba(255, 255, 255, 0.22);
        color: #ffffff;
      }

      /* กลุ่มแยกตามหมวดหมู่ */
      .nx-pt-groups {
        display: flex;
        flex-direction: column;
        gap: 16px;
      }
      .nx-pt-group-head {
        display: flex;
        align-items: center;
        gap: 10px;
        margin-bottom: 10px;
      }
      .nx-pt-group-pill {
        display: inline-flex;
        align-items: center;
        gap: 6px;
        padding: 4px 11px;
        border-radius: 99px;
        font-size: 0.78rem;
        font-weight: 700;
        background: var(--grp-bg, rgba(37, 99, 235, 0.1));
        color: var(--grp-color, #1d4ed8);
        flex-shrink: 0;
      }
      .nx-pt-group-pill svg { width: 14px; height: 14px; }
      .nx-pt-group-line {
        flex: 1;
        height: 1px;
        background: var(--border-color, #e2e8f0);
      }

      /* Bento Grid การ์ดระบบงาน */
      .nx-pt-bento {
        display: grid;
        grid-template-columns: repeat(auto-fill, minmax(275px, 1fr));
        gap: 11px;
      }
      .nx-pt-card {
        position: relative;
        display: flex;
        align-items: center;
        gap: 12px;
        padding: 12px 13px;
        border-radius: 14px;
        background: var(--bg-surface, #ffffff);
        border: 1px solid var(--border-color, #e2e8f0);
        border-left: 3.5px solid var(--pt-accent, #1d4ed8);
        cursor: pointer;
        text-align: left;
        transition: transform 0.16s ease, box-shadow 0.16s ease, border-color 0.16s ease;
        min-width: 0;
      }
      .nx-pt-card:hover {
        transform: translateY(-2px);
        box-shadow: 0 8px 20px rgba(15, 23, 42, 0.08);
        border-color: var(--pt-accent, #1d4ed8);
      }

      /* ไอคอน 2.5D Squircle */
      .nx-pt-tile {
        position: relative;
        width: 44px;
        height: 44px;
        border-radius: 12px;
        background: var(--pt-grad, linear-gradient(145deg, #1d4ed8, #0f2544));
        color: #ffffff;
        display: inline-flex;
        align-items: center;
        justify-content: center;
        flex-shrink: 0;
        box-shadow: 0 4px 12px rgba(15, 37, 68, 0.18);
        overflow: hidden;
      }
      .nx-pt-tile svg { width: 20px; height: 20px; }
      .nx-pt-tile.has-real-fav {
        background: #ffffff;
        border: 1px solid var(--border-color, #e2e8f0);
        box-shadow: 0 2px 8px rgba(15, 23, 42, 0.06);
      }
      .nx-pt-tile img {
        position: absolute;
        inset: 0;
        width: 100%;
        height: 100%;
        object-fit: contain;
        padding: 7px;
        background: #ffffff;
        opacity: 0;
        transition: opacity 0.18s ease;
      }
      .nx-pt-tile img.is-loaded { opacity: 1; }

      .nx-pt-body {
        flex: 1;
        min-width: 0;
      }
      .nx-pt-title-row {
        display: flex;
        align-items: flex-start;
        gap: 5px;
      }
      .nx-pt-title {
        font-size: 0.9rem;
        font-weight: 700;
        color: var(--text-primary, #0f172a);
        line-height: 1.32;
        display: -webkit-box;
        -webkit-line-clamp: 2;
        -webkit-box-orient: vertical;
        overflow: hidden;
        word-break: break-word;
      }
      .nx-pt-pin-ico {
        width: 13px;
        height: 13px;
        color: #d97706;
        flex-shrink: 0;
        margin-top: 2px;
      }
      .nx-pt-sub {
        font-size: 0.74rem;
        color: var(--text-muted, #64748b);
        white-space: nowrap;
        overflow: hidden;
        text-overflow: ellipsis;
        margin-top: 3px;
      }

      /* ปุ่มลัดด้านขวาการ์ด (เปิดลิงก์ / ก๊อปลิงก์ / QR) */
      .nx-pt-right {
        display: flex;
        flex-direction: column;
        align-items: flex-end;
        justify-content: space-between;
        gap: 6px;
        flex-shrink: 0;
        align-self: stretch;
      }
      .nx-pt-open-arrow {
        width: 15px;
        height: 15px;
        color: var(--text-muted, #94a3b8);
        transition: transform 0.15s ease, color 0.15s ease;
      }
      .nx-pt-card:hover .nx-pt-open-arrow {
        color: var(--pt-accent, #1d4ed8);
        transform: translate(1px, -1px);
      }
      .nx-pt-mini-acts {
        display: inline-flex;
        align-items: center;
        gap: 4px;
      }
      .nx-pt-mini-btn {
        width: 26px;
        height: 26px;
        border-radius: 7px;
        border: 1px solid var(--border-color, #e2e8f0);
        background: var(--bg-subtle, #f8fafc);
        color: var(--text-secondary, #475569);
        display: inline-flex;
        align-items: center;
        justify-content: center;
        cursor: pointer;
        transition: all 0.14s ease;
      }
      .nx-pt-mini-btn:hover {
        border-color: var(--navy-700, #1e3a8a);
        color: var(--navy-800, #0f2544);
        background: var(--bg-surface, #ffffff);
      }
      .nx-pt-mini-btn svg { width: 13px; height: 13px; }

      @media (max-width: 640px) {
        .nx-pt-desktop-only { display: none; }
        .nx-pt-add-btn {
          width: 30px;
          height: 30px;
          padding: 0;
          justify-content: center;
        }
        .nx-pt-bento { grid-template-columns: 1fr; }
      }
    `;
    document.head.appendChild(style);
  },

  /* ==================== 1. Quick Capture Bar (Segmented Control) ==================== */

  _renderQuickCaptureWidget(targets, isImp) {
    const esc = NEXUS.UI.escapeHtml;
    const active = targets.find(t => t.key === this._captureTarget) || targets[0];
    const isDesktop = typeof window !== 'undefined' && window.innerWidth > 900;
    const isExpanded = isDesktop || this._captureExpanded || Boolean(this._captureText.trim());
    const showTitleInput = isExpanded && (active.key === 'note' || active.key === 'vault');
    const isUrl = /^https?:\/\//i.test(this._captureText.trim());

    return `
      <section class="nx-card nx-widget-card" id="homeQuickCaptureCard">
        <div class="nx-card-head">
          <div class="nx-card-title-group">
            <span class="nx-title-ico ico-gold"><i data-lucide="zap"></i></span>
            <h3 class="nx-card-title">บันทึกด่วน</h3>
          </div>
          <div class="nx-head-actions">
            ${!isDesktop ? `
              <button type="button" id="btnQcToggleExpand" class="btn-icon-sm" title="${isExpanded ? 'พับเก็บ' : 'ขยายช่องพิมพ์'}">
                <i data-lucide="${isExpanded ? 'chevron-up' : 'chevron-down'}"></i>
              </button>
            ` : `<span class="nx-subtle-hint">Ctrl+Enter ส่งทันที</span>`}
          </div>
        </div>

        <div class="nx-seg-control" id="qcTargetPills" role="tablist">
          ${targets.map(t => `
            <button type="button" class="nx-seg-btn ${t.key === active.key ? 'active' : ''}" data-qc-target="${t.key}" role="tab" aria-selected="${t.key === active.key ? 'true' : 'false'}">
              <i data-lucide="${t.icon}"></i>
              <span>${esc(t.label)}</span>
            </button>
          `).join('')}
        </div>

        <form id="qcCaptureForm" class="nx-qc-form">
          ${!isExpanded ? `
            <input
              type="text"
              id="qcCompactTriggerInput"
              class="nx-clean-input"
              placeholder="${esc(active.placeholder)}"
              readonly
              style="cursor:text;"
            />
          ` : `
            <div id="qcTitleWrap" class="${showTitleInput ? '' : 'hidden'}">
              <input
                type="text"
                id="qcTitleInput"
                class="nx-clean-input"
                value="${esc(this._captureTitle)}"
                placeholder="${active.key === 'vault' ? 'ชื่อลิงก์/เอกสาร (เว้นว่าง = อัตโนมัติ)' : 'หัวข้อโน้ต (เว้นว่าง = ดึงจากบรรทัดแรก)'}"
                autocomplete="off"
              />
            </div>

            <textarea
              id="qcBodyInput"
              class="nx-clean-textarea font-doc"
              rows="3"
              placeholder="${esc(active.placeholder)}"
            >${esc(this._captureText)}</textarea>

            <div class="nx-qc-foot">
              <div>
                ${isUrl && NEXUS.RBAC.canAccessTool('qr_bridge') ? `
                  <button type="button" id="btnQcOpenQr" class="nx-soft-btn">
                    <i data-lucide="qr-code"></i> ส่งเข้า QR Bridge
                  </button>
                ` : ''}
              </div>

              <div style="display:flex;gap:6px;">
                <button type="button" id="btnQcClear" class="btn btn-ghost btn-sm" style="color:var(--text-muted);">ล้าง</button>
                <button type="submit" id="btnQcSubmit" class="btn btn-primary btn-sm" ${isImp ? 'disabled' : ''}>
                  <i data-lucide="send"></i> <span id="qcSubmitLabel">${esc(active.actionLabel)}</span>
                </button>
              </div>
            </div>
          `}
        </form>
      </section>
    `;
  },

  _bindQuickCaptureEvents(container, targets) {
    const card = container.querySelector('#homeQuickCaptureCard');
    if (!card) return;

    const btnExpand = card.querySelector('#btnQcToggleExpand');
    if (btnExpand) {
      btnExpand.addEventListener('click', () => {
        this._captureExpanded = !this._captureExpanded;
        this.render();
      });
    }

    const compactInp = card.querySelector('#qcCompactTriggerInput');
    if (compactInp) {
      const expandAndFocus = () => {
        this._captureExpanded = true;
        this.render();
        setTimeout(() => {
          const ta = document.getElementById('qcBodyInput');
          if (ta) ta.focus();
        }, 30);
      };
      compactInp.addEventListener('focus', expandAndFocus);
      compactInp.addEventListener('click', expandAndFocus);
    }

    card.querySelectorAll('#qcTargetPills [data-qc-target]').forEach(btn => {
      btn.addEventListener('click', () => {
        this._captureTarget = btn.getAttribute('data-qc-target') || targets[0].key;
        this._captureExpanded = true;
        this.render();
        setTimeout(() => {
          const ta = document.getElementById('qcBodyInput');
          if (ta) ta.focus();
        }, 30);
      });
    });

    const form = card.querySelector('#qcCaptureForm');
    const titleInp = card.querySelector('#qcTitleInput');
    const bodyInp = card.querySelector('#qcBodyInput');
    const btnClear = card.querySelector('#btnQcClear');
    const btnQr = card.querySelector('#btnQcOpenQr');

    if (titleInp) titleInp.addEventListener('input', () => { this._captureTitle = titleInp.value; });
    if (bodyInp) {
      bodyInp.addEventListener('input', () => { this._captureText = bodyInp.value; });
      bodyInp.addEventListener('keydown', (e) => {
        if ((e.ctrlKey || e.metaKey) && e.key === 'Enter') {
          e.preventDefault();
          this._submitQuickCapture();
        }
      });
    }

    if (btnClear) {
      btnClear.addEventListener('click', () => {
        this._captureText = '';
        this._captureTitle = '';
        if (titleInp) titleInp.value = '';
        if (bodyInp) { bodyInp.value = ''; bodyInp.focus(); }
      });
    }

    if (btnQr) {
      btnQr.addEventListener('click', () => {
        if (NEXUS.MOD_QR_BRIDGE) NEXUS.MOD_QR_BRIDGE.open({ url: this._captureText.trim(), autoCamera: false });
      });
    }

    if (form) {
      form.addEventListener('submit', (e) => {
        e.preventDefault();
        this._submitQuickCapture();
      });
    }
  },

  async _submitQuickCapture() {
    if (NEXUS.AUTH.isImpersonating()) {
      return NEXUS.UI.toast('อยู่ในโหมดจำลองมุมมอง ไม่สามารถบันทึกข้อมูลจริงได้', 'error');
    }

    const bodyInp = document.getElementById('qcBodyInput');
    const titleInp = document.getElementById('qcTitleInput');
    const text = String(bodyInp ? bodyInp.value : this._captureText).trim();
    const title = String(titleInp ? titleInp.value : this._captureTitle).trim();

    if (!text) {
      NEXUS.UI.toast('กรุณาพิมพ์ข้อความหรือวางลิงก์ก่อนบันทึก', 'warning');
      if (bodyInp) bodyInp.focus();
      return;
    }

    const target = this._captureTarget;

    if (target === 'checklist') {
      const lines = text.split(/\r?\n/).map(s => s.trim()).filter(Boolean);
      const list = [...this._getChecklist()];
      lines.reverse().forEach((line, idx) => {
        list.unshift(this._createTaskFromInput(line, idx));
      });

      this._captureText = '';
      if (bodyInp) bodyInp.value = '';
      this._haptic();
      await this._saveChecklist(list);
      NEXUS.UI.toast(`เพิ่มเข้า Checklist แล้ว ${lines.length} รายการ`, 'success');
      return;
    }

    if (target === 'note') {
      try {
        NEXUS.UI.showLoading('กำลังบันทึกเข้าสมุดโน้ต...');
        const res = await NEXUS.API.call('notes_save', {
          id: '',
          title: title || text.split(/\r?\n/)[0].slice(0, 60),
          content: text,
          category: 'บันทึกงานประจำวัน',
          color: 'teal',
          tags: [],
          pinned: false,
          visibility: 'owner'
        });
        if (res.item) {
          if (!Array.isArray(NEXUS.STATE.notesItems)) NEXUS.STATE.notesItems = [];
          NEXUS.STATE.notesItems.unshift(res.item);
          if (NEXUS.MOD_NOTES) {
            NEXUS.MOD_NOTES._items = NEXUS.STATE.notesItems;
            NEXUS.MOD_NOTES._loaded = true;
          }
          if (NEXUS.APP && NEXUS.APP.saveLocalCache) NEXUS.APP.saveLocalCache();
        }
        this._captureText = '';
        this._captureTitle = '';
        this._captureExpanded = false;
        this._haptic();
        this.render();
        NEXUS.UI.toast('บันทึกเข้าสมุดโน้ตเรียบร้อยแล้ว', 'success');
      } catch (err) {
        NEXUS.UI.toast(err.message || 'บันทึกสมุดโน้ตไม่สำเร็จ', 'error');
      } finally {
        NEXUS.UI.hideLoading();
      }
      return;
    }

    if (target === 'vault') {
      const isUrl = /^https?:\/\//i.test(text);
      const fallbackTitle = isUrl ? this._extractHost(text) : text.split(/\r?\n/)[0].slice(0, 60);
      try {
        NEXUS.UI.showLoading('กำลังบันทึกลงคลังเอกสาร...');
        const res = await NEXUS.API.call('vault_create', {
          title: title || fallbackTitle,
          category: isUrl ? 'ลิงก์และแหล่งข้อมูล' : 'ทั่วไป',
          summary: isUrl ? '' : text,
          scope: 'all',
          tags: ['QuickCapture'],
          pinned: false,
          type: isUrl ? 'link' : 'note',
          url: isUrl ? text : ''
        });
        if (res.item) {
          if (!Array.isArray(NEXUS.STATE.vaultItems)) NEXUS.STATE.vaultItems = [];
          NEXUS.STATE.vaultItems.unshift(res.item);
          if (NEXUS.APP && NEXUS.APP.saveLocalCache) NEXUS.APP.saveLocalCache();
        }
        this._captureText = '';
        this._captureTitle = '';
        this._captureExpanded = false;
        this._haptic();
        this.render();
        NEXUS.UI.toast(isUrl ? 'เก็บลิงก์ลงคลังเอกสารแล้ว' : 'เก็บบันทึกลงคลังเอกสารแล้ว', 'success');
      } catch (err) {
        NEXUS.UI.toast(err.message || 'บันทึกลงคลังเอกสารไม่สำเร็จ', 'error');
      } finally {
        NEXUS.UI.hideLoading();
      }
      return;
    }

    if (target === 'scratchpad') {
      if (!NEXUS.STATE.settings) NEXUS.STATE.settings = {};
      NEXUS.STATE.settings.scratchpad = text;
      this._saveLocalCache('scratchpad', text);
      try {
        NEXUS.UI.showLoading('กำลังส่งขึ้นคลิปบอร์ดข้ามเครื่อง...');
        await NEXUS.API.call('personal_settings_save', { key: 'scratchpad', value: text });
        if (NEXUS.APP && NEXUS.APP.saveLocalCache) NEXUS.APP.saveLocalCache();
        this._haptic();
        NEXUS.UI.toast('ส่งขึ้นคลิปบอร์ดข้ามเครื่องแล้ว', 'success');
      } catch (err) {
        NEXUS.UI.toast(err.message || 'ซิงก์คลิปบอร์ดไม่สำเร็จ', 'warning');
      } finally {
        NEXUS.UI.hideLoading();
      }
    }
  },

  /* ==================== 2. Agile Interactive Checklist (ชุดคล่องตัว 6 ฟีเจอร์) ==================== */

  _renderInteractiveChecklistWidget(items, isImp, canCalendar) {
    const total = items.length;
    const doneCount = items.filter(x => x.done).length;
    const pendingCount = total - doneCount;
    const urgentPending = items.filter(x => !x.done && x.priority === 'urgent').length;
    const pct = total > 0 ? Math.round((doneCount / total) * 100) : 0;
    const radius = 24;
    const circumference = 2 * Math.PI * radius;
    const dashOffset = circumference - (pct / 100) * circumference;
    const isComplete = total > 0 && pendingCount === 0;

    return `
      <section class="nx-card nx-widget-card" id="homeChecklistCard">
        <div class="nx-card-head">
          <div style="display:flex;align-items:center;gap:11px;min-width:0;">
            <div class="nx-ring-wrap">
              <svg class="nx-ring-svg" viewBox="0 0 60 60">
                <defs>
                  <linearGradient id="nxClRingGrad" x1="0%" y1="0%" x2="100%" y2="100%">
                    <stop offset="0%" stop-color="#d97706" />
                    <stop offset="55%" stop-color="#f59e0b" />
                    <stop offset="100%" stop-color="#16a34a" />
                  </linearGradient>
                </defs>
                <circle class="nx-ring-track" cx="30" cy="30" r="${radius}" />
                <circle
                  id="homeClRingCircle"
                  class="nx-ring-progress ${isComplete ? 'is-complete' : ''}"
                  cx="30"
                  cy="30"
                  r="${radius}"
                  stroke="url(#nxClRingGrad)"
                  stroke-dasharray="${circumference.toFixed(2)}"
                  stroke-dashoffset="${dashOffset.toFixed(2)}"
                />
              </svg>
              <span class="nx-ring-pct" id="homeClRingPct">${pct}%</span>
            </div>

            <div style="min-width:0;">
              <h3 class="nx-card-title">งานที่ต้องทำ</h3>
              <div class="text-xs text-muted" id="homeClSubtitle" style="margin-top:2px;">
                ${this._isSavingChecklist
                  ? 'กำลังซิงก์ขึ้น Google Sheets...'
                  : (isComplete
                      ? '🎉 เคลียร์ครบทุกงานแล้ว!'
                      : `ค้างทำ ${pendingCount}${urgentPending > 0 ? ` (ด่วน ${urgentPending})` : ''} • เสร็จ ${doneCount}/${total}`)}
              </div>
            </div>
          </div>

          <div class="nx-head-actions">
            ${total > 0 ? `
              <button type="button" id="btnHomeClCopyLine" class="nx-soft-btn" title="คัดลอกสรุปสถานะงานส่ง LINE">
                <i data-lucide="clipboard-list"></i> สรุป LINE
              </button>
            ` : ''}
            <button type="button" class="nx-link-btn" data-home-tool="checklist">
              เต็มจอ <i data-lucide="chevron-right"></i>
            </button>
          </div>
        </div>

        <form id="homeClAddForm" class="nx-cl-add-row" autocomplete="off">
          <input
            type="text"
            id="homeClNewInput"
            class="nx-clean-input"
            placeholder="พิมพ์งานใหม่ (ใส่ !ด่วน หรือ @วันนี้ ได้) แล้วกด Enter..."
            ${isImp ? 'disabled' : ''}
          />
          <button type="submit" class="btn btn-primary btn-sm" ${isImp ? 'disabled' : ''} style="flex-shrink:0;">
            <i data-lucide="plus"></i> เพิ่ม
          </button>
        </form>

        <div class="nx-cl-toolbar">
          <div class="nx-seg-mini" id="homeClFilterTabs">
            <button type="button" class="nx-seg-mini-btn ${this._checklistFilter === 'pending' ? 'active' : ''}" data-hcl-filter="pending">ค้างทำ (${pendingCount})</button>
            <button type="button" class="nx-seg-mini-btn ${this._checklistFilter === 'all' ? 'active' : ''}" data-hcl-filter="all">ทั้งหมด (${total})</button>
          </div>
          <button
            type="button"
            id="btnHomeClClearDone"
            class="nx-danger-link ${doneCount > 0 && !isImp ? '' : 'hidden'}"
          >
            ล้างที่เสร็จ (${doneCount})
          </button>
        </div>

        <div id="homeClListWrap" class="nx-hairline-list nx-cl-scroll">
          ${this._renderChecklistRowsHtml(items, isImp, canCalendar)}
        </div>
      </section>
    `;
  },

  _renderChecklistRowsHtml(allItems, isImp, canCalendar = NEXUS.RBAC.canAccessApp('calendar')) {
    const esc = NEXUS.UI.escapeHtml;
    const filtered = this._sortChecklistItems(
      this._checklistFilter === 'pending' ? allItems.filter(x => !x.done) : allItems
    );

    if (filtered.length === 0) {
      return `
        <div class="nx-empty-mini">
          ${allItems.length === 0 ? 'ยังไม่มีรายการงานวันนี้ พิมพ์เพิ่มด้านบนได้เลย (ลองพิมพ์ !ด่วน หรือ @วันนี้)' : '🎉 ไม่มีงานค้างทำแล้ว'}
        </div>
      `;
    }

    const visibleList = filtered.slice(0, 12);
    const todayYmd = this._todayYmd();
    const tomorrowYmd = this._offsetYmd(1);

    const rowsHtml = visibleList.map(it => {
      if (!isImp && this._editingTaskId && this._editingTaskId === it.id) {
        const curPrio = this._editDraftPriority || it.priority || 'normal';
        const curDue = this._editDraftDueDate != null ? this._editDraftDueDate : (it.dueDate || '');
        return `
          <div class="nx-cl-inline-editor" data-hcl-editor="${esc(it.id)}">
            <input
              type="text"
              id="homeClEditInput"
              class="nx-clean-input"
              value="${esc(it.text)}"
              placeholder="แก้ไขชื่องาน..."
              autocomplete="off"
            />
            <div class="nx-cl-edit-bar">
              <div class="nx-cl-edit-group" aria-label="ระดับความสำคัญ">
                <button type="button" class="nx-cl-chip ${curPrio === 'normal' ? 'active' : ''}" data-hcl-edit-prio="normal">ทั่วไป</button>
                <button type="button" class="nx-cl-chip chip-high ${curPrio === 'high' ? 'active' : ''}" data-hcl-edit-prio="high">สำคัญ</button>
                <button type="button" class="nx-cl-chip chip-urgent ${curPrio === 'urgent' ? 'active' : ''}" data-hcl-edit-prio="urgent">ด่วนมาก</button>
              </div>
              <div class="nx-cl-edit-group" aria-label="วันครบกำหนด">
                <button type="button" class="nx-cl-chip ${curDue === todayYmd ? 'active' : ''}" data-hcl-edit-due="${todayYmd}">วันนี้</button>
                <button type="button" class="nx-cl-chip ${curDue === tomorrowYmd ? 'active' : ''}" data-hcl-edit-due="${tomorrowYmd}">พรุ่งนี้</button>
                <input type="date" id="homeClEditDate" class="nx-cl-date-input" value="${esc(curDue)}" title="เลือกวันส่ง" />
                ${curDue ? `<button type="button" class="nx-cl-chip" data-hcl-edit-due="" title="ล้างวันส่ง">ไม่ระบุ</button>` : ''}
              </div>
            </div>
            <div class="nx-cl-edit-actions">
              <button type="button" id="btnHomeClEditCancel" class="btn btn-ghost btn-sm">ยกเลิก</button>
              <button type="button" id="btnHomeClEditSave" class="btn btn-primary btn-sm">
                <i data-lucide="check"></i> บันทึก
              </button>
            </div>
          </div>
        `;
      }

      const prio = it.priority || 'normal';
      const prioLabel = (this.PRIORITY_META[prio] && this.PRIORITY_META[prio].label) || 'ทั่วไป';
      const dueBadge = this._getTaskDueBadge(it.dueDate, it.done);

      return `
        <div class="nx-cl-row ${it.done ? 'is-done' : ''} prio-${prio}">
          <label class="nx-cl-chk-wrap" title="${it.done ? 'ติ๊กกลับเป็นค้างทำ' : 'ติ๊กเสร็จงาน'}">
            <input type="checkbox" class="nx-cl-native-chk" data-hcl-toggle="${esc(it.id)}" ${it.done ? 'checked' : ''} ${isImp ? 'disabled' : ''} />
            <span class="nx-cl-check" aria-hidden="true">
              <i data-lucide="check"></i>
            </span>
          </label>

          <button
            type="button"
            class="nx-cl-prio-btn prio-${prio}"
            data-hcl-prio="${esc(it.id)}"
            title="ความสำคัญ: ${esc(prioLabel)} (แตะเพื่อสลับระดับ)"
            aria-label="สลับระดับความสำคัญ"
            ${isImp ? 'disabled' : ''}
          ></button>

          <div class="nx-cl-main" ${!isImp ? `data-hcl-dbl-edit="${esc(it.id)}" title="ดับเบิลคลิกเพื่อแก้ไขด่วน"` : ''}>
            <div class="nx-cl-text">${esc(it.text)}</div>
            ${(prio !== 'normal' || dueBadge) ? `
              <div class="nx-cl-meta-row">
                ${prio === 'urgent' ? `<span class="nx-cl-pill pill-urgent">ด่วนมาก</span>` : ''}
                ${prio === 'high' ? `<span class="nx-cl-pill pill-high">สำคัญ</span>` : ''}
                ${dueBadge ? `<span class="nx-cl-pill ${dueBadge.cls}"><i data-lucide="calendar"></i> ${esc(dueBadge.label)}</span>` : ''}
              </div>
            ` : ''}
          </div>

          <div class="nx-cl-actions">
            ${!isImp ? `
              <button type="button" class="nx-row-act-btn" data-hcl-edit="${esc(it.id)}" title="แก้ไขงาน / ตั้งวันส่ง" aria-label="แก้ไขงาน">
                <i data-lucide="pencil"></i>
              </button>
            ` : ''}
            ${canCalendar && !isImp ? `
              <button type="button" class="nx-row-act-btn act-cal" data-hcl-cal="${esc(it.id)}" title="โยนงานเข้า Google Calendar" aria-label="เพิ่มเข้าปฏิทิน">
                <i data-lucide="calendar-plus"></i>
              </button>
            ` : ''}
            ${!isImp ? `
              <button type="button" class="nx-row-del-btn" data-hcl-del="${esc(it.id)}" title="ลบรายการนี้" aria-label="ลบรายการนี้">
                <i data-lucide="trash-2"></i>
              </button>
            ` : ''}
          </div>
        </div>
      `;
    }).join('');

    const moreHtml = filtered.length > 12
      ? `<button type="button" class="nx-list-more-btn" data-home-tool="checklist">ดูเพิ่มอีก ${filtered.length - 12} รายการในหน้าเต็มจอ →</button>`
      : '';

    return rowsHtml + moreHtml;
  },

  _bindInteractiveChecklistEvents(container) {
    const card = container.querySelector('#homeChecklistCard');
    if (!card) return;

    const form = card.querySelector('#homeClAddForm');
    const inp = card.querySelector('#homeClNewInput');
    const listWrap = card.querySelector('#homeClListWrap');
    const btnClearDone = card.querySelector('#btnHomeClClearDone');
    const btnCopyLine = card.querySelector('#btnHomeClCopyLine');

    if (btnCopyLine) btnCopyLine.addEventListener('click', () => this._copyChecklistLineSummary());

    if (form && inp) {
      form.addEventListener('submit', (e) => {
        e.preventDefault();
        const raw = String(inp.value || '').trim();
        if (!raw) {
          NEXUS.UI.toast('กรุณาพิมพ์รายการงานก่อนกดเพิ่ม', 'warning');
          inp.focus();
          return;
        }
        const list = [...this._getChecklist()];
        list.unshift(this._createTaskFromInput(raw, 0));
        inp.value = '';
        inp.focus();
        this._haptic();
        this._saveChecklist(list);
      });
    }

    card.querySelectorAll('#homeClFilterTabs [data-hcl-filter]').forEach(btn => {
      btn.addEventListener('click', () => {
        this._checklistFilter = btn.getAttribute('data-hcl-filter') || 'pending';
        card.querySelectorAll('#homeClFilterTabs [data-hcl-filter]').forEach(b => {
          b.classList.toggle('active', b.getAttribute('data-hcl-filter') === this._checklistFilter);
        });
        this._updateChecklistWidgetDom();
      });
    });

    if (btnClearDone) {
      btnClearDone.addEventListener('click', () => {
        const prev = [...this._getChecklist()];
        const doneCnt = prev.filter(x => x.done).length;
        if (doneCnt === 0) return;
        const next = prev.filter(x => !x.done);
        this._editingTaskId = '';
        this._saveChecklist(next);
        this._showUndoToast(`ล้างงานที่เสร็จแล้ว ${doneCnt} รายการ`, prev);
      });
    }

    if (listWrap) {
      listWrap.addEventListener('change', (e) => {
        const chk = e.target.closest('[data-hcl-toggle]');
        if (chk) {
          const id = chk.getAttribute('data-hcl-toggle');
          const list = this._getChecklist().map(it => it.id === id ? { ...it, done: chk.checked, updatedAt: new Date().toISOString() } : it);
          this._haptic();
          this._saveChecklist(list);
          return;
        }

        const dateInp = e.target.closest('#homeClEditDate');
        if (dateInp) {
          this._editDraftDueDate = dateInp.value || '';
          listWrap.querySelectorAll('[data-hcl-edit-due]').forEach(b => {
            b.classList.toggle('active', b.getAttribute('data-hcl-edit-due') === this._editDraftDueDate);
          });
        }
      });

      listWrap.addEventListener('dblclick', (e) => {
        const dbl = e.target.closest('[data-hcl-dbl-edit]');
        if (!dbl) return;
        this._startInlineEditTask(dbl.getAttribute('data-hcl-dbl-edit'));
      });

      listWrap.addEventListener('keydown', (e) => {
        if (e.target && e.target.id === 'homeClEditInput') {
          if (e.key === 'Enter') {
            e.preventDefault();
            this._commitInlineEditTask();
          } else if (e.key === 'Escape') {
            e.preventDefault();
            this._cancelInlineEditTask();
          }
        }
      });

      listWrap.addEventListener('click', (e) => {
        const prioBtn = e.target.closest('[data-hcl-prio]');
        if (prioBtn) {
          const id = prioBtn.getAttribute('data-hcl-prio');
          const order = ['normal', 'high', 'urgent'];
          const list = this._getChecklist().map(it => {
            if (it.id !== id) return it;
            const cur = order.indexOf(it.priority || 'normal');
            return { ...it, priority: order[(cur + 1) % order.length], updatedAt: new Date().toISOString() };
          });
          this._haptic();
          this._saveChecklist(list);
          return;
        }

        const editBtn = e.target.closest('[data-hcl-edit]');
        if (editBtn) {
          this._startInlineEditTask(editBtn.getAttribute('data-hcl-edit'));
          return;
        }

        const editPrioBtn = e.target.closest('[data-hcl-edit-prio]');
        if (editPrioBtn) {
          this._editDraftPriority = editPrioBtn.getAttribute('data-hcl-edit-prio') || 'normal';
          listWrap.querySelectorAll('[data-hcl-edit-prio]').forEach(b => {
            b.classList.toggle('active', b.getAttribute('data-hcl-edit-prio') === this._editDraftPriority);
          });
          return;
        }

        const editDueBtn = e.target.closest('[data-hcl-edit-due]');
        if (editDueBtn) {
          this._editDraftDueDate = editDueBtn.getAttribute('data-hcl-edit-due') || '';
          const dateInp = document.getElementById('homeClEditDate');
          if (dateInp) dateInp.value = this._editDraftDueDate;
          listWrap.querySelectorAll('[data-hcl-edit-due]').forEach(b => {
            b.classList.toggle('active', b.getAttribute('data-hcl-edit-due') === this._editDraftDueDate);
          });
          return;
        }

        if (e.target.closest('#btnHomeClEditSave')) {
          this._commitInlineEditTask();
          return;
        }
        if (e.target.closest('#btnHomeClEditCancel')) {
          this._cancelInlineEditTask();
          return;
        }

        const calBtn = e.target.closest('[data-hcl-cal]');
        if (calBtn) {
          const id = calBtn.getAttribute('data-hcl-cal');
          const task = this._getChecklist().find(x => x.id === id);
          if (task) this._pushTaskToCalendar(task);
          return;
        }

        const delBtn = e.target.closest('[data-hcl-del]');
        if (delBtn) {
          const id = delBtn.getAttribute('data-hcl-del');
          const prev = [...this._getChecklist()];
          const target = prev.find(x => x.id === id);
          if (!target) return;
          if (this._editingTaskId === id) this._editingTaskId = '';
          this._saveChecklist(prev.filter(x => x.id !== id));
          this._showUndoToast(`ลบ "${target.text.slice(0, 28)}${target.text.length > 28 ? '…' : ''}" แล้ว`, prev);
          return;
        }

        const moreBtn = e.target.closest('[data-home-tool="checklist"]');
        if (moreBtn) {
          if (NEXUS.MOD_TOOLS) NEXUS.MOD_TOOLS._activeTool = 'checklist';
          NEXUS.APP.navigate('tools');
        }
      });
    }
  },

  _startInlineEditTask(taskId) {
    if (!taskId || (NEXUS.AUTH && NEXUS.AUTH.isImpersonating())) return;
    const item = this._getChecklist().find(x => x.id === taskId);
    if (!item) return;
    this._editingTaskId = taskId;
    this._editDraftPriority = item.priority || 'normal';
    this._editDraftDueDate = item.dueDate || '';
    this._updateChecklistWidgetDom();

    setTimeout(() => {
      const inp = document.getElementById('homeClEditInput');
      if (inp) {
        inp.focus();
        inp.setSelectionRange(inp.value.length, inp.value.length);
      }
    }, 20);
  },

  _cancelInlineEditTask() {
    this._editingTaskId = '';
    this._updateChecklistWidgetDom();
  },

  _commitInlineEditTask() {
    const id = this._editingTaskId;
    const inp = document.getElementById('homeClEditInput');
    const dateInp = document.getElementById('homeClEditDate');
    if (!id || !inp) return;

    const nextText = String(inp.value || '').trim();
    if (!nextText) {
      NEXUS.UI.toast('ชื่องานต้องไม่ว่างเปล่า', 'warning');
      inp.focus();
      return;
    }

    const nextDue = dateInp ? String(dateInp.value || '').trim() : (this._editDraftDueDate || '');
    const nextPrio = this._editDraftPriority || 'normal';

    const list = this._getChecklist().map(it => {
      if (it.id !== id) return it;
      return { ...it, text: nextText, priority: nextPrio, dueDate: nextDue, updatedAt: new Date().toISOString() };
    });

    this._editingTaskId = '';
    this._haptic();
    this._saveChecklist(list);
    NEXUS.UI.toast('อัปเดตรายการงานแล้ว', 'success');
  },

  _createTaskFromInput(rawInput, seq = 0) {
    let text = String(rawInput || '').trim();
    let priority = 'normal';
    let dueDate = '';

    if (/(?:^|\s)(?:!ด่วนมาก|!ด่วน|!urgent|!1)(?=\s|$)/i.test(text)) {
      priority = 'urgent';
      text = text.replace(/(?:^|\s)(?:!ด่วนมาก|!ด่วน|!urgent|!1)(?=\s|$)/gi, ' ');
    } else if (/(?:^|\s)(?:!สำคัญ|!high|!2)(?=\s|$)/i.test(text)) {
      priority = 'high';
      text = text.replace(/(?:^|\s)(?:!สำคัญ|!high|!2)(?=\s|$)/gi, ' ');
    }

    if (/(?:^|\s)(?:@วันนี้|@today)(?=\s|$)/i.test(text)) {
      dueDate = this._todayYmd();
      text = text.replace(/(?:^|\s)(?:@วันนี้|@today)(?=\s|$)/gi, ' ');
    } else if (/(?:^|\s)(?:@พรุ่งนี้|@tomorrow)(?=\s|$)/i.test(text)) {
      dueDate = this._offsetYmd(1);
      text = text.replace(/(?:^|\s)(?:@พรุ่งนี้|@tomorrow)(?=\s|$)/gi, ' ');
    } else {
      const mDate = text.match(/(?:^|\s)@(\d{4}-\d{2}-\d{2})(?=\s|$)/);
      if (mDate) {
        dueDate = mDate[1];
        text = text.replace(mDate[0], ' ');
      }
    }

    text = text.replace(/\s+/g, ' ').trim() || String(rawInput || '').trim();

    return {
      id: 'cl_' + Date.now() + '_' + seq + '_' + Math.floor(Math.random() * 1000),
      text,
      done: false,
      priority,
      dueDate,
      createdAt: new Date().toISOString()
    };
  },

  _pushTaskToCalendar(item) {
    if (!item) return;
    if (!NEXUS.RBAC || !NEXUS.RBAC.canAccessApp('calendar')) {
      return NEXUS.UI.toast('บัญชีนี้ไม่ได้เปิดสิทธิ์ใช้งานปฏิทิน', 'warning');
    }
    const targetDate = item.dueDate || this._todayYmd();
    if (NEXUS.MOD_CALENDAR && typeof NEXUS.MOD_CALENDAR.openEventModal === 'function') {
      NEXUS.MOD_CALENDAR.openEventModal(null, { date: targetDate, title: item.text });
      setTimeout(() => {
        const titleInput =
          document.getElementById('cevTitle') ||
          document.getElementById('calEvTitle') ||
          document.getElementById('calEventTitle') ||
          document.querySelector('#globalModalBody input[type="text"]');
        if (titleInput && !String(titleInput.value || '').trim()) {
          titleInput.value = item.text;
          titleInput.dispatchEvent(new Event('input', { bubbles: true }));
        }
      }, 60);
    } else {
      NEXUS.APP.navigate('calendar');
    }
  },

  _copyChecklistLineSummary() {
    const items = this._sortChecklistItems(this._getChecklist());
    if (items.length === 0) {
      return NEXUS.UI.toast('ยังไม่มีรายการงานสำหรับสรุป', 'warning');
    }

    const now = new Date();
    const dateStr = `${now.getDate()} ${this.TH_MONTHS_SHORT[now.getMonth()]} ${now.getFullYear() + 543}`;
    const done = items.filter(x => x.done);
    const pending = items.filter(x => !x.done);
    const pct = Math.round((done.length / items.length) * 100);

    const lines = [
      `📋 สรุปงานประจำวัน (${dateStr})`,
      `ความคืบหน้า: ${done.length}/${items.length} รายการ (${pct}%)`
    ];

    if (pending.length > 0) {
      lines.push('', `⏳ ค้างดำเนินการ (${pending.length}):`);
      pending.forEach((it, idx) => {
        const pTag = it.priority === 'urgent' ? '[ด่วนมาก] ' : (it.priority === 'high' ? '[สำคัญ] ' : '');
        const due = this._getTaskDueBadge(it.dueDate, false);
        const dTag = due ? ` (${due.label})` : '';
        lines.push(`${idx + 1}. ${pTag}${it.text}${dTag}`);
      });
    }

    if (done.length > 0) {
      lines.push('', `✅ เสร็จแล้ว (${done.length}):`);
      done.forEach(it => lines.push(`• ${it.text}`));
    }

    NEXUS.UI.copyText(lines.join('\n'), 'คัดลอกสรุปงานพร้อมส่ง LINE แล้ว');
  },

  _showUndoToast(message, prevList) {
    if (this._undoTimer) {
      clearTimeout(this._undoTimer);
      this._undoTimer = null;
    }
    this._undoPrevList = Array.isArray(prevList) ? prevList : null;

    let bar = document.getElementById('nexusUndoToast');
    if (!bar) {
      bar = document.createElement('div');
      bar.id = 'nexusUndoToast';
      bar.className = 'nx-undo-toast';
      document.body.appendChild(bar);
    }

    const esc = NEXUS.UI.escapeHtml;
    bar.innerHTML = `
      <span class="nx-undo-msg">${esc(message)}</span>
      <button type="button" id="btnNexusUndoAction" class="nx-undo-btn">
        <i data-lucide="rotate-ccw"></i> เลิกทำ (Undo)
      </button>
    `;
    bar.classList.add('is-visible');
    if (window.lucide) window.lucide.createIcons({ nodes: [bar] });

    const btnUndo = bar.querySelector('#btnNexusUndoAction');
    if (btnUndo) {
      btnUndo.addEventListener('click', () => {
        if (this._undoTimer) clearTimeout(this._undoTimer);
        this._undoTimer = null;
        bar.classList.remove('is-visible');
        if (this._undoPrevList) {
          const restore = this._undoPrevList;
          this._undoPrevList = null;
          this._haptic();
          this._saveChecklist(restore);
          NEXUS.UI.toast('กู้คืนรายการงานกลับคืนแล้ว', 'success');
        }
      });
    }

    this._undoTimer = setTimeout(() => {
      bar.classList.remove('is-visible');
      this._undoPrevList = null;
      this._undoTimer = null;
    }, 5500);
  },

  async _saveChecklist(nextList) {
    if (NEXUS.AUTH && NEXUS.AUTH.isImpersonating()) {
      NEXUS.UI.toast('อยู่ในโหมดจำลองมุมมอง ไม่สามารถบันทึก Checklist จริงได้', 'error');
      this._updateChecklistWidgetDom();
      return;
    }

    const normalized = (Array.isArray(nextList) ? nextList : []).map(x => this._normalizeTask(x));
    if (!NEXUS.STATE.settings) NEXUS.STATE.settings = {};
    NEXUS.STATE.settings.checklist = normalized;
    this._saveLocalCache('checklist', normalized);
    if (NEXUS.APP && NEXUS.APP.saveLocalCache) NEXUS.APP.saveLocalCache();

    this._isSavingChecklist = true;
    this._updateChecklistWidgetDom();

    try {
      await NEXUS.API.call('personal_settings_save', { key: 'checklist', value: normalized });
      this._isSavingChecklist = false;
      this._updateChecklistWidgetDom();
    } catch (err) {
      this._isSavingChecklist = false;
      this._updateChecklistWidgetDom();
      NEXUS.UI.toast(err.message || 'ซิงก์ Checklist ขึ้น Google Sheets ไม่สำเร็จ', 'warning');
    }
  },

  _updateChecklistWidgetDom() {
    const card = document.getElementById('homeChecklistCard');
    const items = this._getChecklist();
    const total = items.length;
    const doneCount = items.filter(x => x.done).length;
    const pendingCount = total - doneCount;
    const urgentPending = items.filter(x => !x.done && x.priority === 'urgent').length;
    const pct = total > 0 ? Math.round((doneCount / total) * 100) : 0;
    const isComplete = total > 0 && pendingCount === 0;
    const isImp = NEXUS.AUTH.isImpersonating();

    if (typeof this._updateCommandHeroStatusDom === 'function') {
      this._updateCommandHeroStatusDom();
    }
    if (NEXUS.APP && typeof NEXUS.APP.updateGlobalNotifBadge === 'function') {
      NEXUS.APP.updateGlobalNotifBadge();
    }

    if (!card) return;

    const radius = 24;
    const circumference = 2 * Math.PI * radius;
    const dashOffset = circumference - (pct / 100) * circumference;

    const ring = card.querySelector('#homeClRingCircle');
    if (ring) {
      ring.setAttribute('stroke-dashoffset', dashOffset.toFixed(2));
      ring.classList.toggle('is-complete', isComplete);
    }

    const pctEl = card.querySelector('#homeClRingPct');
    if (pctEl) pctEl.textContent = pct + '%';

    const subEl = card.querySelector('#homeClSubtitle');
    if (subEl) {
      subEl.textContent = this._isSavingChecklist
        ? 'กำลังซิงก์ขึ้น Google Sheets...'
        : (isComplete
            ? '🎉 เคลียร์ครบทุกงานแล้ว!'
            : `ค้างทำ ${pendingCount}${urgentPending > 0 ? ` (ด่วน ${urgentPending})` : ''} • เสร็จ ${doneCount}/${total}`);
    }

    const tabPending = card.querySelector('[data-hcl-filter="pending"]');
    const tabAll = card.querySelector('[data-hcl-filter="all"]');
    if (tabPending) {
      tabPending.textContent = `ค้างทำ (${pendingCount})`;
      tabPending.classList.toggle('active', this._checklistFilter === 'pending');
    }
    if (tabAll) {
      tabAll.textContent = `ทั้งหมด (${total})`;
      tabAll.classList.toggle('active', this._checklistFilter === 'all');
    }

    const btnClearDone = card.querySelector('#btnHomeClClearDone');
    if (btnClearDone) {
      btnClearDone.classList.toggle('hidden', doneCount === 0 || isImp);
      btnClearDone.textContent = `ล้างที่เสร็จ (${doneCount})`;
    }

    const listWrap = card.querySelector('#homeClListWrap');
    if (listWrap) {
      listWrap.innerHTML = this._renderChecklistRowsHtml(items, isImp);
      if (window.lucide) window.lucide.createIcons({ nodes: [listWrap] });
    }
  },

  /* ==================== 3. ศูนย์รวมระบบงานด่วนโฉมใหม่ (Categorized Executive Bento Hub) ==================== */

  _getPortalCategoryTheme(catName) {
    const raw = String(catName || 'ระบบงาน').trim();
    const low = raw.toLowerCase();

    if (low.includes('dashboard') || low.includes('แดชบอร์ด') || low.includes('สถิติ')) {
      return { color: '#1d4ed8', bg: 'rgba(29, 78, 216, 0.10)', grad: 'linear-gradient(145deg, #2563eb 0%, #0f2544 100%)', icon: 'bar-chart-3' };
    }
    if (low.includes('site') || low.includes('เว็บ') || low.includes('ความรู้')) {
      return { color: '#0f766e', bg: 'rgba(15, 118, 110, 0.10)', grad: 'linear-gradient(145deg, #0d9488 0%, #115e59 100%)', icon: 'layout-template' };
    }
    if (low.includes('จราจร') || low.includes('อุบัติเหตุ')) {
      return { color: '#b45309', bg: 'rgba(180, 83, 9, 0.11)', grad: 'linear-gradient(145deg, #d97706 0%, #78350f 100%)', icon: 'shield-alert' };
    }
    if (low.includes('ฟอร์ม') || low.includes('รายงาน') || low.includes('เอกสาร')) {
      return { color: '#7c3aed', bg: 'rgba(124, 58, 237, 0.10)', grad: 'linear-gradient(145deg, #7c3aed 0%, #3b0764 100%)', icon: 'file-spreadsheet' };
    }
    return { color: '#4338ca', bg: 'rgba(67, 56, 202, 0.10)', grad: 'linear-gradient(145deg, #4338ca 0%, #1e1b4b 100%)', icon: 'globe' };
  },

  _isGenericGoogleDomain(rawUrl) {
    const s = String(rawUrl || '').toLowerCase();
    return /sites\.google\.com|lookerstudio\.google\.com|datastudio\.google\.com|script\.google\.com|docs\.google\.com|drive\.google\.com|forms\.gle/.test(s);
  },

  _renderPortalHomeCard(allPortal, isImp) {
    const esc = NEXUS.UI.escapeHtml;
    const list = Array.isArray(allPortal) ? allPortal : [];

    // ดึงเฉพาะหมวดหมู่ที่มีข้อมูลอยู่จริง
    const catCounts = new Map();
    list.forEach(pt => {
      const c = String(pt.category || 'ระบบงาน').trim() || 'ระบบงาน';
      catCounts.set(c, (catCounts.get(c) || 0) + 1);
    });
    const categories = Array.from(catCounts.keys()).sort((a, b) => a.localeCompare(b, 'th'));

    if (this._portalCatFilter !== 'all' && !catCounts.has(this._portalCatFilter)) {
      this._portalCatFilter = 'all';
    }

    return `
      <section class="nx-card" id="homePortalSection">
        <!-- หัวการ์ดเรียงบรรทัดเดียวสวยงามทั้งบนคอมและมือถือ -->
        <div class="nx-pt-head">
          <div class="nx-pt-head-left">
            <span class="nx-title-ico ico-indigo"><i data-lucide="globe"></i></span>
            <h3 class="nx-card-title">ศูนย์รวมระบบงานด่วน</h3>
            <span class="nx-count-pill">${list.length}</span>
          </div>

          <div class="nx-pt-head-right">
            ${!isImp ? `
              <button type="button" id="btnHomeCardAddPortal" class="nx-pt-add-btn" title="เพิ่มเว็บไซต์หรือระบบงานใหม่">
                <i data-lucide="plus"></i>
                <span class="nx-pt-desktop-only">เพิ่มระบบ</span>
              </button>
            ` : ''}
            <button type="button" class="nx-link-btn nx-pt-manage-btn" data-home-portal-all="1">
              <span class="nx-pt-desktop-only">จัดการ</span>ทั้งหมด <i data-lucide="chevron-right"></i>
            </button>
          </div>
        </div>

        ${list.length === 0 ? `
          <div class="nx-empty-mini">ยังไม่มีเว็บไซต์ในศูนย์รวมระบบ</div>
        ` : `
          <!-- แถบแท็บหมวดหมู่แถวเดียว (แสดงเฉพาะเมื่อมีมากกว่า 1 หมวด) -->
          ${categories.length > 1 ? `
            <div class="nx-pt-tabs" id="homePortalTabs" role="tablist">
              <button type="button" class="nx-pt-tab ${this._portalCatFilter === 'all' ? 'active' : ''}" data-pt-cat="all" role="tab">
                <span>ทั้งหมด</span>
                <span class="nx-pt-tab-cnt">${list.length}</span>
              </button>
              ${categories.map(cat => {
                const th = this._getPortalCategoryTheme(cat);
                const isAct = this._portalCatFilter === cat;
                return `
                  <button type="button" class="nx-pt-tab ${isAct ? 'active' : ''}" data-pt-cat="${esc(cat)}" role="tab">
                    <span class="nx-pt-tab-dot" style="background:${isAct ? '#fde68a' : th.color};"></span>
                    <span>${esc(cat)}</span>
                    <span class="nx-pt-tab-cnt">${catCounts.get(cat)}</span>
                  </button>
                `;
              }).join('')}
            </div>
          ` : ''}

          <div id="homePortalBodyHost">
            ${this._renderPortalGroupsHtml(list, categories)}
          </div>
        `}
      </section>
    `;
  },

  _renderPortalGroupsHtml(allPortal, categories) {
    const esc = NEXUS.UI.escapeHtml;
    const activeCat = this._portalCatFilter || 'all';

    // กรณีเลือกดูเฉพาะหมวดเดียว -> แสดงกริดเดียวตรงๆ
    if (activeCat !== 'all') {
      const filtered = allPortal.filter(pt => (String(pt.category || 'ระบบงาน').trim() || 'ระบบงาน') === activeCat);
      return `<div class="nx-pt-bento">${filtered.map(pt => this._renderSinglePortalCardHtml(pt, esc)).join('')}</div>`;
    }

    // กรณีดู "ทั้งหมด" -> จัดกลุ่มแยกตามหมวดหมู่ชัดเจน
    const groupsToShow = categories.length > 0 ? categories : ['ระบบงาน'];
    return `
      <div class="nx-pt-groups">
        ${groupsToShow.map(cat => {
          const items = allPortal.filter(pt => (String(pt.category || 'ระบบงาน').trim() || 'ระบบงาน') === cat);
          if (items.length === 0) return '';
          const th = this._getPortalCategoryTheme(cat);
          return `
            <div class="nx-pt-group">
              <div class="nx-pt-group-head">
                <span class="nx-pt-group-pill" style="--grp-bg:${th.bg};--grp-color:${th.color};">
                  <i data-lucide="${th.icon}"></i>
                  <span>${esc(cat)} (${items.length})</span>
                </span>
                <span class="nx-pt-group-line"></span>
              </div>
              <div class="nx-pt-bento">
                ${items.map(pt => this._renderSinglePortalCardHtml(pt, esc)).join('')}
              </div>
            </div>
          `;
        }).join('')}
      </div>
    `;
  },

  _renderSinglePortalCardHtml(pt, esc) {
    const cat = String(pt.category || 'ระบบงาน').trim() || 'ระบบงาน';
    const th = this._getPortalCategoryTheme(cat);
    const accent = pt.color || th.color;
    const grad = pt.color
      ? `linear-gradient(145deg, ${pt.color} 0%, #091733 135%)`
      : th.grad;

    // ใช้โลโก้จริงเฉพาะเมื่อกำหนด custom logo หรือไม่ใช่โดเมน Google ทั่วไป (ลดปัญหาไอคอนตัว G ซ้ำทั้งแถว)
    const customLogo = String(pt.faviconUrl || pt.logoUrl || '').trim();
    const favUrl = customLogo && /^https?:\/\//i.test(customLogo)
      ? customLogo
      : (!this._isGenericGoogleDomain(pt.url) ? this._resolveFaviconUrl('', pt.url) : '');

    const iconName = pt.icon && pt.icon !== 'globe' ? pt.icon : th.icon;
    const subText = String(pt.desc || '').trim() || this._extractHost(pt.url || '');

    return `
      <div class="nx-pt-card" role="button" tabindex="0" data-home-portal="${esc(pt.id)}" style="--pt-accent:${esc(accent)};">
        <span class="nx-pt-tile ${favUrl ? 'has-real-fav' : ''}" style="--pt-grad:${esc(grad)};">
          <i data-lucide="${esc(iconName)}"></i>
          ${favUrl ? `
            <img
              src="${esc(favUrl)}"
              alt=""
              loading="lazy"
              referrerpolicy="no-referrer"
              data-nx-preview-img="1"
            />
          ` : ''}
        </span>

        <div class="nx-pt-body">
          <div class="nx-pt-title-row">
            <span class="nx-pt-title">${esc(pt.title || 'ระบบงาน')}</span>
            ${pt.pinned ? `<i data-lucide="pin" class="nx-pt-pin-ico" title="ปักหมุด"></i>` : ''}
          </div>
          ${subText ? `<div class="nx-pt-sub" title="${esc(subText)}">${esc(subText)}</div>` : ''}
        </div>

        <div class="nx-pt-right">
          <i data-lucide="arrow-up-right" class="nx-pt-open-arrow" aria-hidden="true"></i>
          ${pt.url ? `
            <div class="nx-pt-mini-acts">
              <button type="button" class="nx-pt-mini-btn" data-pt-copy="${esc(pt.url)}" title="คัดลอกลิงก์">
                <i data-lucide="copy"></i>
              </button>
              <button type="button" class="nx-pt-mini-btn" data-pt-qr="${esc(pt.url)}" title="แสดง QR Code">
                <i data-lucide="qr-code"></i>
              </button>
            </div>
          ` : ''}
        </div>
      </div>
    `;
  },

  _bindPortalHomeEvents(sec) {
    if (!sec) return;

    const btnAdd = sec.querySelector('#btnHomeCardAddPortal');
    if (btnAdd) {
      btnAdd.addEventListener('click', () => {
        NEXUS.APP.navigate('portal');
        setTimeout(() => {
          if (NEXUS.MOD_PORTAL && typeof NEXUS.MOD_PORTAL.openFormModal === 'function') {
            NEXUS.MOD_PORTAL.openFormModal(null);
          }
        }, 80);
      });
    }

    const btnAll = sec.querySelector('[data-home-portal-all]');
    if (btnAll) {
      btnAll.addEventListener('click', () => NEXUS.APP.navigate('portal'));
    }

    // สลับแท็บหมวดหมู่แบบไม่ต้องวาดทั้งหน้าใหม่
    const tabsWrap = sec.querySelector('#homePortalTabs');
    if (tabsWrap) {
      tabsWrap.addEventListener('click', (e) => {
        const tabBtn = e.target.closest('[data-pt-cat]');
        if (!tabBtn) return;
        this._portalCatFilter = tabBtn.getAttribute('data-pt-cat') || 'all';

        const allPortal = this._getPortalItems();
        const catSet = new Set();
        allPortal.forEach(pt => catSet.add(String(pt.category || 'ระบบงาน').trim() || 'ระบบงาน'));
        const categories = Array.from(catSet).sort((a, b) => a.localeCompare(b, 'th'));

        tabsWrap.querySelectorAll('[data-pt-cat]').forEach(btn => {
          const catVal = btn.getAttribute('data-pt-cat');
          const isAct = catVal === this._portalCatFilter;
          btn.classList.toggle('active', isAct);
          const dot = btn.querySelector('.nx-pt-tab-dot');
          if (dot && catVal !== 'all') {
            const th = this._getPortalCategoryTheme(catVal);
            dot.style.background = isAct ? '#fde68a' : th.color;
          }
        });

        const host = sec.querySelector('#homePortalBodyHost');
        if (host) {
          host.innerHTML = this._renderPortalGroupsHtml(allPortal, categories);
          this._hydrateHomePreviewImages(host);
          if (window.lucide) window.lucide.createIcons({ nodes: [host] });
        }
      });
    }

    // Event Delegation สำหรับคลิกการ์ด, ก๊อปลิงก์ และเปิด QR
    const bodyHost = sec.querySelector('#homePortalBodyHost');
    if (bodyHost) {
      bodyHost.addEventListener('click', (e) => {
        const copyBtn = e.target.closest('[data-pt-copy]');
        if (copyBtn) {
          e.stopPropagation();
          NEXUS.UI.copyText(copyBtn.getAttribute('data-pt-copy'), 'คัดลอกลิงก์ระบบงานแล้ว');
          return;
        }

        const qrBtn = e.target.closest('[data-pt-qr]');
        if (qrBtn) {
          e.stopPropagation();
          const url = qrBtn.getAttribute('data-pt-qr') || '';
          if (NEXUS.MOD_QR_BRIDGE && typeof NEXUS.MOD_QR_BRIDGE.open === 'function') {
            NEXUS.MOD_QR_BRIDGE.open({ url, autoCamera: false });
          } else {
            NEXUS.UI.copyText(url, 'คัดลอกลิงก์แล้ว');
          }
          return;
        }

        const card = e.target.closest('[data-home-portal]');
        if (card) {
          const item = this._getPortalItems().find(p => p.id === card.getAttribute('data-home-portal'));
          if (!item) return;
          if (NEXUS.MOD_PORTAL && typeof NEXUS.MOD_PORTAL.openPortalItem === 'function') {
            NEXUS.MOD_PORTAL.openPortalItem(item);
          } else if (item.url) {
            window.open(item.url, '_blank', 'noopener,noreferrer');
          }
        }
      });

      bodyHost.addEventListener('keydown', (e) => {
        if (e.key !== 'Enter' && e.key !== ' ') return;
        const card = e.target.closest('[data-home-portal]');
        if (!card || e.target.closest('button')) return;
        e.preventDefault();
        card.click();
      });
    }
  }
});
