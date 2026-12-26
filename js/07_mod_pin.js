/**
 * js/07_mod_pin.js
 * โมดูลคลังลับส่วนตัวล็อกด้วย PIN (Personal PIN Vault)
 * เชื่อมต่อ API หลังบ้าน: personal_pin_change, personal_vault_list, personal_vault_create,
 * personal_vault_update, personal_vault_delete, personal_settings_save
 */
window.NEXUS = window.NEXUS || {};

NEXUS.MOD_PIN = {
  _unlockedPin: '',        // เก็บเฉพาะใน RAM ระหว่างใช้งาน (ไม่ลง localStorage)
  _enteredPin: '',         // ตัวเลขที่กำลังกดบนแป้น PIN
  _pinError: '',
  _items: [],
  _searchQuery: '',
  _filterType: 'all',      // 'all' | 'pinned' | 'file' | 'image' | 'link' | 'note'
  _filterCategory: 'all',
  _selectedFile: null,
  _autoLockTimer: null,
  _autoLockMinutes: 10,
  _keyListenerBound: false,

  DEFAULT_PERSONAL_CATEGORIES: [
    'เอกสารสำคัญติดตัว',
    'รถยนต์และประกันภัย',
    'งาน DIY และของใช้',
    'สัตว์เลี้ยงและชีวิตประจำวัน'
  ],

  /**
   * เรนเดอร์โมดูลคลังลับ (แสดงหน้าจอกด PIN หากยังไม่ปลดล็อก หรือแสดงคลังเอกสารส่วนตัวหากปลดล็อกแล้ว)
   */
  render(container) {
    const el = container || document.getElementById('mainContent');
    if (!el) return;

    this._ensureKeyboardListener();

    // ป้องกันการเปิดคลังลับจริงขณะแอดมินกำลังจำลองมุมมองผู้ใช้คนอื่น
    if (NEXUS.AUTH.isImpersonating()) {
      el.innerHTML = this._renderImpersonationNotice();
      if (window.lucide) window.lucide.createIcons();
      return;
    }

    if (!this._unlockedPin) {
      el.innerHTML = this._renderPinGateHtml();
      this._bindPinGateEvents(el);
      if (window.lucide) window.lucide.createIcons();
      return;
    }

    this._resetAutoLockTimer();
    el.innerHTML = this._renderUnlockedVaultHtml();
    this._bindVaultEvents(el);
    this._bindGridEvents(el);
    if (window.lucide) window.lucide.createIcons();
  },

  /**
   * ล็อกคลังลับและล้างข้อมูลออกจากหน่วยความจำทันที (ถูกเรียกตอน Logout ด้วย)
   */
  lock(silent = true) {
    this._unlockedPin = '';
    this._enteredPin = '';
    this._pinError = '';
    this._items = [];
    this._selectedFile = null;
    if (this._autoLockTimer) {
      clearTimeout(this._autoLockTimer);
      this._autoLockTimer = null;
    }
    if (!silent && NEXUS.UI && NEXUS.UI.toast) {
      NEXUS.UI.toast('ล็อกคลังลับส่วนตัวเรียบร้อยแล้ว', 'info');
    }
    if (NEXUS.STATE.activeTab === 'personal_pin') {
      NEXUS.UI.closePreview();
      this.render();
    }
  },

  _resetAutoLockTimer() {
    if (this._autoLockTimer) clearTimeout(this._autoLockTimer);
    if (!this._unlockedPin) return;
    this._autoLockTimer = setTimeout(() => {
      if (this._unlockedPin) {
        this.lock(true);
        if (NEXUS.UI && NEXUS.UI.toast) {
          NEXUS.UI.toast(`ล็อกคลังลับอัตโนมัติเนื่องจากไม่มีการใช้งานครบ ${this._autoLockMinutes} นาที`, 'info');
        }
      }
    }, this._autoLockMinutes * 60 * 1000);
  },

  /* ==================== 1. PIN Gate Screen (หน้าจอล็อกรหัส PIN) ==================== */

  _renderImpersonationNotice() {
    return `
      <div class="pin-pad-card" style="max-width:440px;">
        <div class="locked-icon" style="margin-bottom:14px;">
          <i data-lucide="shield-alert"></i>
        </div>
        <h3 style="margin-bottom:8px;">คลังลับส่วนตัวถูกซ่อนในโหมดจำลองมุมมอง</h3>
        <p class="text-sm text-muted" style="margin-bottom:18px;">
          เพื่อความปลอดภัยของเอกสารสำคัญส่วนตัว ระบบจะไม่แสดงข้อมูลในคลัง PIN ขณะกำลังจำลองมุมมองผู้ใช้อื่น
        </p>
        <button type="button" class="btn btn-gold btn-sm" onclick="NEXUS.AUTH.stopImpersonate()">
          <i data-lucide="log-out"></i> กลับสู่มุมมองแอดมิน
        </button>
      </div>
    `;
  },

  _renderPinGateHtml() {
    const esc = NEXUS.UI.escapeHtml;
    const len = this._enteredPin.length;
    const dotCount = Math.max(4, Math.min(6, len));
    const dotsHtml = Array.from({ length: dotCount }, (_, i) =>
      `<span class="pin-dot ${i < len ? 'filled' : ''}"></span>`
    ).join('');

    return `
      <div class="pin-pad-card" id="pinPadCard">
        <div class="locked-icon" style="background:var(--maroon-100);color:var(--maroon-700);margin-bottom:12px;">
          <i data-lucide="lock-keyhole"></i>
        </div>
        <h2 style="font-size:1.2rem;margin-bottom:4px;">คลังลับส่วนตัว (PIN Vault)</h2>
        <p class="text-xs text-muted">กรอกรหัส PIN 4–6 หลัก แล้วกดปุ่ม ✓ หรือ Enter เพื่อปลดล็อก</p>

        <div class="pin-dots" id="pinDotsWrap">${dotsHtml}</div>

        <div id="pinErrorBox" class="form-error ${this._pinError ? '' : 'hidden'}" style="margin-bottom:14px;">
          ${esc(this._pinError)}
        </div>

        <div class="pin-keypad">
          ${[1, 2, 3, 4, 5, 6, 7, 8, 9].map(n => `
            <button type="button" class="pin-key" data-pin-digit="${n}">${n}</button>
          `).join('')}
          <button type="button" class="pin-key" id="pinBtnBackspace" title="ลบตัวเลข" aria-label="ลบตัวเลข">
            <i data-lucide="delete"></i>
          </button>
          <button type="button" class="pin-key" data-pin-digit="0">0</button>
          <button
            type="button"
            class="pin-key"
            id="pinBtnSubmit"
            title="ยืนยันรหัส PIN"
            style="background:var(--navy-900);color:var(--gold-400);border-color:var(--gold-500);"
          >
            <i data-lucide="check"></i>
          </button>
        </div>

        <p class="text-xs text-muted" style="margin-top:16px;">
          รหัสเริ่มต้นสำหรับใช้งานครั้งแรกคือ <strong>1234</strong> (เปลี่ยนได้หลังปลดล็อก)
        </p>
      </div>
    `;
  },

  _bindPinGateEvents(container) {
    container.querySelectorAll('[data-pin-digit]').forEach(btn => {
      btn.addEventListener('click', () => {
        this._appendPinDigit(btn.getAttribute('data-pin-digit'));
      });
    });

    const btnBack = container.querySelector('#pinBtnBackspace');
    if (btnBack) {
      btnBack.addEventListener('click', () => this._backspacePinDigit());
    }

    const btnSubmit = container.querySelector('#pinBtnSubmit');
    if (btnSubmit) {
      btnSubmit.addEventListener('click', () => this._submitPinUnlock());
    }
  },

  _ensureKeyboardListener() {
    if (this._keyListenerBound) return;
    this._keyListenerBound = true;

    document.addEventListener('keydown', (e) => {
      if (NEXUS.STATE.activeTab !== 'personal_pin' || this._unlockedPin) return;
      if (NEXUS.AUTH.isImpersonating()) return;

      // ไม่รับคีย์หากกำลังเปิดหน้าต่าง Modal หรือกำลังพิมพ์อยู่ในช่อง Input อื่น
      const modalBackdrop = document.getElementById('globalModalBackdrop');
      if (modalBackdrop && !modalBackdrop.classList.contains('hidden')) return;
      const tag = (e.target && e.target.tagName) ? e.target.tagName.toLowerCase() : '';
      if (tag === 'input' || tag === 'textarea' || tag === 'select') return;

      if (/^[0-9]$/.test(e.key)) {
        e.preventDefault();
        this._appendPinDigit(e.key);
      } else if (e.key === 'Backspace') {
        e.preventDefault();
        this._backspacePinDigit();
      } else if (e.key === 'Enter') {
        e.preventDefault();
        this._submitPinUnlock();
      }
    });
  },

  _appendPinDigit(digit) {
    if (this._enteredPin.length >= 6) return;
    this._enteredPin += String(digit);
    this._pinError = '';
    this._updatePinDotsDom();
  },

  _backspacePinDigit() {
    if (!this._enteredPin) return;
    this._enteredPin = this._enteredPin.slice(0, -1);
    this._pinError = '';
    this._updatePinDotsDom();
  },

  _updatePinDotsDom() {
    const dotsWrap = document.getElementById('pinDotsWrap');
    const errBox = document.getElementById('pinErrorBox');
    if (dotsWrap) {
      const len = this._enteredPin.length;
      const dotCount = Math.max(4, Math.min(6, len));
      dotsWrap.innerHTML = Array.from({ length: dotCount }, (_, i) =>
        `<span class="pin-dot ${i < len ? 'filled' : ''}"></span>`
      ).join('');
    }
    if (errBox) {
      errBox.textContent = this._pinError;
      errBox.classList.toggle('hidden', !this._pinError);
    }
  },

  async _submitPinUnlock() {
    const pin = this._enteredPin.trim();
    if (pin.length < 4) {
      this._pinError = 'กรุณากรอกรหัส PIN อย่างน้อย 4 หลัก';
      this._updatePinDotsDom();
      return;
    }

    try {
      NEXUS.UI.showLoading('กำลังตรวจสอบรหัส PIN และโหลดคลังส่วนตัว...');
      const res = await NEXUS.API.call('personal_vault_list', { pin: pin });
      this._unlockedPin = pin;
      this._enteredPin = '';
      this._pinError = '';
      this._items = res.items || [];
      this.render();
      NEXUS.UI.toast('ปลดล็อกคลังลับส่วนตัวเรียบร้อย', 'success');
    } catch (err) {
      this._enteredPin = '';
      this._pinError = err.message || 'รหัส PIN ไม่ถูกต้อง';
      this._updatePinDotsDom();
    } finally {
      NEXUS.UI.hideLoading();
    }
  },

  /* ==================== 2. Unlocked Personal Vault UI ==================== */

  _renderUnlockedVaultHtml() {
    const esc = NEXUS.UI.escapeHtml;
    const canCreate = NEXUS.RBAC.can('personal_pin', 'create');
    const canEdit = NEXUS.RBAC.can('personal_pin', 'edit');
    const categories = this._getAllCategories(this._items);

    return `
      <div class="section-header">
        <div class="section-title">
          <i data-lucide="lock-open" style="color:var(--maroon-700);"></i>
          <span>คลังลับส่วนตัว (Personal Vault)</span>
          <span class="badge badge-maroon" id="pinCountBadge">${this._items.length} รายการ</span>
        </div>
        <div class="section-actions">
          ${canEdit ? `
            <button type="button" id="btnPinManageCat" class="btn btn-outline btn-sm">
              <i data-lucide="tags"></i> หมวดหมู่ส่วนตัว
            </button>
            <button type="button" id="btnPinChangeCode" class="btn btn-outline btn-sm">
              <i data-lucide="key-round"></i> เปลี่ยน PIN
            </button>
          ` : ''}
          <button type="button" id="btnPinLockNow" class="btn btn-maroon btn-sm">
            <i data-lucide="lock"></i> ล็อกคลังทันที
          </button>
          ${canCreate ? `
            <button type="button" id="btnPinAdd" class="btn btn-primary btn-sm">
              <i data-lucide="plus"></i> เพิ่มเอกสารส่วนตัว
            </button>
          ` : ''}
        </div>
      </div>

      <!-- แถบแจ้งสถานะความปลอดภัย + ค้นหา + ตัวกรอง -->
      <div class="card" style="padding:14px 16px;margin-bottom:14px;border-left:4px solid var(--maroon-700);">
        <div class="vault-toolbar" style="margin-bottom:12px;">
          <div class="input-with-icon" style="flex:1;min-width:220px;">
            <i data-lucide="search"></i>
            <input
              type="search"
              id="pinSearchInput"
              class="form-control"
              value="${esc(this._searchQuery)}"
              placeholder="ค้นหาเอกสารส่วนตัว, กรมธรรม์, แท็ก หรือบันทึก..."
            />
          </div>

          <select id="pinCategorySelect" class="form-control" style="width:auto;min-width:190px;" aria-label="กรองตามหมวดหมู่ส่วนตัว">
            <option value="all"${this._filterCategory === 'all' ? ' selected' : ''}>ทุกหมวดหมู่ส่วนตัว</option>
            ${categories.map(cat => `
              <option value="${esc(cat)}"${this._filterCategory === cat ? ' selected' : ''}>${esc(cat)}</option>
            `).join('')}
          </select>
        </div>

        <div class="filter-pills" id="pinTypePills" style="margin-bottom:0;">
          ${this._renderTypePillsHtml(this._items)}
        </div>
      </div>

      <!-- พื้นที่การ์ดเอกสารส่วนตัว -->
      <div id="pinListWrap">${this._renderGridHtml()}</div>
    `;
  },

  _renderTypePillsHtml(items) {
    const counts = {
      all: items.length,
      pinned: items.filter(i => i.pinned).length,
      file: items.filter(i => i.type === 'file').length,
      image: items.filter(i => i.type === 'image').length,
      link: items.filter(i => i.type === 'link').length,
      note: items.filter(i => i.type === 'note').length
    };

    const defs = [
      { key: 'all', label: 'ทั้งหมด' },
      { key: 'pinned', label: 'ปักหมุด' },
      { key: 'file', label: 'ไฟล์เอกสาร' },
      { key: 'image', label: 'รูปภาพ' },
      { key: 'link', label: 'ลิงก์เว็บ' },
      { key: 'note', label: 'บันทึกส่วนตัว' }
    ];

    return defs.map(d => `
      <button type="button" class="filter-pill ${this._filterType === d.key ? 'active' : ''}" data-pin-type="${d.key}">
        ${d.label} (${counts[d.key] || 0})
      </button>
    `).join('');
  },

  _renderGridHtml() {
    const esc = NEXUS.UI.escapeHtml;
    const filtered = this._getFilteredItems();
    const canEdit = NEXUS.RBAC.can('personal_pin', 'edit');
    const canDelete = NEXUS.RBAC.can('personal_pin', 'delete');
    const canCreate = NEXUS.RBAC.can('personal_pin', 'create');

    const countBadge = document.getElementById('pinCountBadge');
    if (countBadge) countBadge.textContent = filtered.length + ' รายการ';

    if (filtered.length === 0) {
      return `
        <div class="empty-state">
          <i data-lucide="shield-check"></i>
          <h3 style="margin-bottom:6px;">${this._items.length === 0 ? 'คลังลับส่วนตัวของคุณยังว่างอยู่' : 'ไม่พบรายการที่ตรงกับเงื่อนไข'}</h3>
          <p class="text-sm text-muted" style="margin-bottom:14px;">
            พื้นที่นี้มองเห็นได้เฉพาะบัญชีของคุณเท่านั้น เหมาะสำหรับเก็บกรมธรรม์ พ.ร.บ.รถ สำเนาบัตร หรือบันทึกส่วนตัว
          </p>
          <div style="display:flex;justify-content:center;gap:8px;flex-wrap:wrap;">
            ${(this._searchQuery || this._filterType !== 'all' || this._filterCategory !== 'all') ? `
              <button type="button" id="btnPinResetFilters" class="btn btn-outline btn-sm">
                <i data-lucide="rotate-ccw"></i> ล้างตัวกรอง
              </button>
            ` : ''}
            ${canCreate ? `
              <button type="button" id="btnPinEmptyAdd" class="btn btn-primary btn-sm">
                <i data-lucide="plus"></i> เพิ่มเอกสารส่วนตัวแรก
              </button>
            ` : ''}
          </div>
        </div>
      `;
    }

    return `
      <div class="vault-grid">
        ${filtered.map(it => {
          const meta = this._getTypeMeta(it.type);
          const tags = Array.isArray(it.tags) ? it.tags : [];
          return `
            <article class="vault-card card-interactive ${it.pinned ? 'is-pinned' : ''}" data-pin-open="${esc(it.id)}">
              <div class="vault-card-head">
                <div class="vault-type-icon" style="background:${meta.bg};color:${meta.color};">
                  <i data-lucide="${meta.icon}"></i>
                </div>
                <div style="flex:1;min-width:0;">
                  <div class="vault-card-title">${esc(it.title)}</div>
                  <div class="text-xs text-muted" style="margin-top:2px;">${esc(it.category || 'เอกสารส่วนตัว')}</div>
                </div>
                ${canEdit ? `
                  <button
                    type="button"
                    class="btn-icon-sm"
                    data-pin-toggle="${esc(it.id)}"
                    title="${it.pinned ? 'เลิกปักหมุด' : 'ปักหมุด'}"
                    style="${it.pinned ? 'color:var(--gold-600);border-color:var(--gold-400);background:var(--gold-50);' : ''}"
                  >
                    <i data-lucide="pin"></i>
                  </button>
                ` : (it.pinned ? `<span class="badge badge-gold">ปักหมุด</span>` : '')}
              </div>

              ${it.summary ? `<p class="vault-card-summary">${esc(it.summary)}</p>` : ''}

              ${tags.length > 0 ? `
                <div class="tag-list">
                  ${tags.slice(0, 5).map(t => `<span class="tag-chip">#${esc(t)}</span>`).join('')}
                </div>
              ` : ''}

              <div class="vault-card-foot">
                <div style="display:flex;align-items:center;gap:6px;">
                  <span class="badge badge-maroon">${esc(meta.label)}</span>
                  <span class="text-xs text-muted">${esc(NEXUS.UI.formatDateTH(it.updatedAt))}</span>
                </div>
                <div style="display:flex;align-items:center;gap:4px;">
                  ${canEdit ? `
                    <button type="button" class="btn-icon-sm" data-pin-edit="${esc(it.id)}" title="แก้ไข">
                      <i data-lucide="pencil"></i>
                    </button>
                  ` : ''}
                  ${canDelete ? `
                    <button type="button" class="btn-icon-sm" data-pin-delete="${esc(it.id)}" title="ลบ" style="color:var(--danger);">
                      <i data-lucide="trash-2"></i>
                    </button>
                  ` : ''}
                </div>
              </div>
            </article>
          `;
        }).join('')}
      </div>
    `;
  },

  _refreshListOnly() {
    this._resetAutoLockTimer();
    const wrap = document.getElementById('pinListWrap');
    if (!wrap) return;
    wrap.innerHTML = this._renderGridHtml();
    this._bindGridEvents(wrap);
    if (window.lucide) window.lucide.createIcons({ nodes: [wrap] });
  },

  /* ==================== 3. Event Binding (Unlocked State) ==================== */

  _bindVaultEvents(container) {
    const btnLock = container.querySelector('#btnPinLockNow');
    if (btnLock) btnLock.addEventListener('click', () => this.lock(false));

    const btnChangePin = container.querySelector('#btnPinChangeCode');
    if (btnChangePin) btnChangePin.addEventListener('click', () => this.openChangePinModal());

    const btnManageCat = container.querySelector('#btnPinManageCat');
    if (btnManageCat) btnManageCat.addEventListener('click', () => this.openCategoryManagerModal());

    const btnAdd = container.querySelector('#btnPinAdd');
    if (btnAdd) btnAdd.addEventListener('click', () => this.openFormModal(null));

    const searchInput = container.querySelector('#pinSearchInput');
    if (searchInput) {
      searchInput.addEventListener('input', (e) => {
        this._searchQuery = String(e.target.value || '').trim();
        this._refreshListOnly();
      });
    }

    const catSelect = container.querySelector('#pinCategorySelect');
    if (catSelect) {
      catSelect.addEventListener('change', (e) => {
        this._filterCategory = e.target.value || 'all';
        this._refreshListOnly();
      });
    }

    container.querySelectorAll('[data-pin-type]').forEach(pill => {
      pill.addEventListener('click', () => {
        this._filterType = pill.getAttribute('data-pin-type') || 'all';
        container.querySelectorAll('[data-pin-type]').forEach(p => {
          p.classList.toggle('active', p.getAttribute('data-pin-type') === this._filterType);
        });
        this._refreshListOnly();
      });
    });
  },

  _bindGridEvents(scopeEl) {
    const btnReset = scopeEl.querySelector('#btnPinResetFilters');
    if (btnReset) {
      btnReset.addEventListener('click', () => {
        this._searchQuery = '';
        this._filterType = 'all';
        this._filterCategory = 'all';
        this.render();
      });
    }

    const btnEmptyAdd = scopeEl.querySelector('#btnPinEmptyAdd');
    if (btnEmptyAdd) btnEmptyAdd.addEventListener('click', () => this.openFormModal(null));

    scopeEl.querySelectorAll('[data-pin-open]').forEach(card => {
      card.addEventListener('click', () => {
        const item = this._findById(card.getAttribute('data-pin-open'));
        if (item) this.openItemPreview(item);
      });
    });

    scopeEl.querySelectorAll('[data-pin-toggle]').forEach(btn => {
      btn.addEventListener('click', (e) => {
        e.stopPropagation();
        const item = this._findById(btn.getAttribute('data-pin-toggle'));
        if (item) this._togglePin(item);
      });
    });

    scopeEl.querySelectorAll('[data-pin-edit]').forEach(btn => {
      btn.addEventListener('click', (e) => {
        e.stopPropagation();
        const item = this._findById(btn.getAttribute('data-pin-edit'));
        if (item) this.openFormModal(item);
      });
    });

    scopeEl.querySelectorAll('[data-pin-delete]').forEach(btn => {
      btn.addEventListener('click', (e) => {
        e.stopPropagation();
        const item = this._findById(btn.getAttribute('data-pin-delete'));
        if (item) this._confirmDelete(item);
      });
    });
  },

  /* ==================== 4. In-App Preview Drawer ==================== */

  openItemPreview(item, linkMode = 'reader') {
    if (!item) return;
    this._resetAutoLockTimer();

    const esc = NEXUS.UI.escapeHtml;
    const canEdit = NEXUS.RBAC.can('personal_pin', 'edit');
    const canDelete = NEXUS.RBAC.can('personal_pin', 'delete');
    const metaText = `คลังลับส่วนตัว • ${item.category || 'เอกสารส่วนตัว'} • อัปเดต ${NEXUS.UI.formatDateTH(item.updatedAt)}`;

    const toolbarHtml = `
      ${item.url ? `
        <button type="button" id="pinPvCopy" class="btn btn-outline btn-sm">
          <i data-lucide="copy"></i> คัดลอก
        </button>
        <a href="${esc(item.driveFileId ? item.previewUrl : item.url)}" target="_blank" rel="noopener" class="btn btn-outline btn-sm">
          <i data-lucide="external-link"></i> เปิดแท็บใหม่
        </a>
      ` : ''}
      ${item.driveFileId && item.downloadUrl ? `
        <a href="${esc(item.downloadUrl)}" target="_blank" rel="noopener" class="btn btn-outline btn-sm">
          <i data-lucide="download"></i> ดาวน์โหลด
        </a>
      ` : ''}
      ${canEdit ? `
        <button type="button" id="pinPvEdit" class="btn btn-outline btn-sm">
          <i data-lucide="pencil"></i> แก้ไข
        </button>
      ` : ''}
      ${canDelete ? `
        <button type="button" id="pinPvDelete" class="btn btn-danger btn-sm">
          <i data-lucide="trash-2"></i> ลบ
        </button>
      ` : ''}
    `;

    const tagsHtml = (item.tags && item.tags.length > 0)
      ? `<div class="tag-list">${item.tags.map(t => `<span class="tag-chip">#${esc(t)}</span>`).join('')}</div>`
      : '';

    let bodyHtml = '';

    if (item.type === 'image') {
      const imgSrc = item.thumbUrl || item.url || '';
      bodyHtml = `
        <div style="text-align:center;background:var(--bg-subtle);padding:14px;border-radius:var(--radius-md);border:1px solid var(--border-color);">
          <img
            id="pinPvZoomImg"
            src="${esc(imgSrc)}"
            alt="${esc(item.title)}"
            style="max-height:62vh;margin:0 auto;border-radius:var(--radius-sm);cursor:zoom-in;"
          />
          <p class="text-xs text-muted" style="margin-top:8px;">คลิกที่รูปภาพเพื่อซูมเต็มจอ</p>
        </div>
        ${item.summary ? `<div class="reader-card"><p class="text-sm" style="white-space:pre-wrap;">${esc(item.summary)}</p></div>` : ''}
        ${tagsHtml}
      `;
    } else if (item.type === 'file' && item.previewUrl) {
      bodyHtml = `
        <div class="preview-iframe-wrap">
          <iframe src="${esc(item.previewUrl)}" allow="autoplay" title="${esc(item.title)}"></iframe>
        </div>
        ${item.summary ? `<div class="reader-card"><strong>หมายเหตุ</strong><p class="text-sm" style="white-space:pre-wrap;">${esc(item.summary)}</p></div>` : ''}
        ${tagsHtml}
      `;
    } else if (item.type === 'note') {
      bodyHtml = `
        <div class="reader-card" style="background:var(--bg-surface);">
          <div style="display:flex;align-items:center;justify-content:space-between;gap:10px;border-bottom:1px solid var(--border-color);padding-bottom:10px;">
            <span class="badge badge-maroon">บันทึกส่วนตัว (เฉพาะเจ้าของ)</span>
            <button type="button" id="pinPvCopyNote" class="btn btn-primary btn-sm">
              <i data-lucide="clipboard-copy"></i> คัดลอกข้อความ
            </button>
          </div>
          <div class="font-doc" style="font-size:1.05rem;line-height:1.7;white-space:pre-wrap;">${esc(item.summary || 'ไม่มีเนื้อหา')}</div>
        </div>
        ${tagsHtml}
      `;
    } else {
      const embedUrl = this._convertEmbedUrl(item.url);
      bodyHtml = `
        <div style="display:flex;align-items:center;justify-content:space-between;flex-wrap:wrap;gap:10px;">
          <div class="tabs-bar">
            <button type="button" class="tab-btn ${linkMode === 'reader' ? 'active' : ''}" id="pinPvTabReader">
              <i data-lucide="file-text"></i> Reader Card
            </button>
            <button type="button" class="tab-btn ${linkMode === 'embed' ? 'active' : ''}" id="pinPvTabEmbed">
              <i data-lucide="globe"></i> Live Embed
            </button>
          </div>
          <span class="text-xs text-muted">หากหน้าเว็บไม่แสดง ให้กด "เปิดแท็บใหม่"</span>
        </div>

        ${linkMode === 'embed' ? `
          <div class="preview-iframe-wrap">
            <iframe src="${esc(embedUrl)}" allowfullscreen title="${esc(item.title)}"></iframe>
          </div>
        ` : `
          <div class="reader-card">
            <span class="badge badge-maroon" style="align-self:flex-start;">${esc(item.category || 'ลิงก์ส่วนตัว')}</span>
            <h4 style="font-size:1.08rem;">${esc(item.title)}</h4>
            <p class="text-sm" style="white-space:pre-wrap;color:var(--text-secondary);">${esc(item.summary || 'ไม่มีคำอธิบายเพิ่มเติม')}</p>
            <div style="padding:10px 12px;border-radius:var(--radius-sm);background:var(--bg-surface);border:1px solid var(--border-color);word-break:break-all;font-size:0.84rem;">
              <a href="${esc(item.url)}" target="_blank" rel="noopener">${esc(item.url)}</a>
            </div>
            <div style="display:flex;gap:8px;flex-wrap:wrap;margin-top:4px;">
              <a href="${esc(item.url)}" target="_blank" rel="noopener" class="btn btn-primary btn-sm">
                <i data-lucide="external-link"></i> เปิดลิงก์ต้นฉบับ
              </a>
              <button type="button" id="pinPvSwitchEmbed" class="btn btn-outline btn-sm">
                <i data-lucide="monitor-play"></i> ลองแสดงผลในหน้านี้
              </button>
            </div>
          </div>
        `}
        ${tagsHtml}
      `;
    }

    NEXUS.UI.openPreview(item.title, metaText, bodyHtml, toolbarHtml);

    const btnCopy = document.getElementById('pinPvCopy');
    if (btnCopy) btnCopy.addEventListener('click', () => NEXUS.UI.copyText(item.url, 'คัดลอกลิงก์แล้ว'));

    const btnCopyNote = document.getElementById('pinPvCopyNote');
    if (btnCopyNote) btnCopyNote.addEventListener('click', () => NEXUS.UI.copyText(item.summary || item.title, 'คัดลอกบันทึกส่วนตัวแล้ว'));

    const zoomImg = document.getElementById('pinPvZoomImg');
    if (zoomImg) zoomImg.addEventListener('click', () => NEXUS.UI.openLightbox(item.thumbUrl || item.url, item.title));

    const tabReader = document.getElementById('pinPvTabReader');
    if (tabReader) tabReader.addEventListener('click', () => this.openItemPreview(item, 'reader'));

    const tabEmbed = document.getElementById('pinPvTabEmbed');
    if (tabEmbed) tabEmbed.addEventListener('click', () => this.openItemPreview(item, 'embed'));

    const btnSwitchEmbed = document.getElementById('pinPvSwitchEmbed');
    if (btnSwitchEmbed) btnSwitchEmbed.addEventListener('click', () => this.openItemPreview(item, 'embed'));

    const btnEdit = document.getElementById('pinPvEdit');
    if (btnEdit) {
      btnEdit.addEventListener('click', () => {
        NEXUS.UI.closePreview();
        this.openFormModal(item);
      });
    }

    const btnDelete = document.getElementById('pinPvDelete');
    if (btnDelete) btnDelete.addEventListener('click', () => this._confirmDelete(item));
  },

  /* ==================== 5. Add / Edit Personal Item Modal ==================== */

  openFormModal(editItem = null) {
    this._resetAutoLockTimer();
    const isEdit = Boolean(editItem);
    const esc = NEXUS.UI.escapeHtml;
    this._selectedFile = null;

    const initialMode = isEdit
      ? (editItem.type === 'image' || editItem.type === 'file' ? 'file' : (editItem.type === 'note' ? 'note' : 'link'))
      : 'file';

    const categories = this._getPersonalCategories();
    const currentCat = isEdit ? (editItem.category || categories[0] || 'เอกสารส่วนตัว') : (categories[0] || 'เอกสารส่วนตัว');
    const canFetchMeta = NEXUS.RBAC.can('vault', 'view');

    const bodyHtml = `
      <form id="pinItemForm" class="auth-form">
        <div class="form-group">
          <label>รูปแบบเอกสารส่วนตัว</label>
          <div class="tabs-bar" id="pinModeTabs" style="width:100%;justify-content:space-between;">
            <button type="button" class="tab-btn ${initialMode === 'file' ? 'active' : ''}" data-pin-mode="file" style="flex:1;justify-content:center;">
              <i data-lucide="upload-cloud"></i> อัปโหลดไฟล์/รูป
            </button>
            <button type="button" class="tab-btn ${initialMode === 'link' ? 'active' : ''}" data-pin-mode="link" style="flex:1;justify-content:center;">
              <i data-lucide="link-2"></i> เก็บลิงก์
            </button>
            <button type="button" class="tab-btn ${initialMode === 'note' ? 'active' : ''}" data-pin-mode="note" style="flex:1;justify-content:center;">
              <i data-lucide="sticky-note"></i> บันทึกข้อความ
            </button>
          </div>
          <input type="hidden" id="pinfMode" value="${initialMode}" />
        </div>

        <div id="pinfFileZone" class="${initialMode === 'file' ? '' : 'hidden'}">
          <div class="dropzone" id="pinfDropzone">
            <i data-lucide="cloud-upload"></i>
            <div style="font-weight:600;font-size:0.92rem;" id="pinfFileLabel">
              ${isEdit && editItem.driveFileId
                ? 'มีไฟล์เดิมบน Google Drive แล้ว (คลิกหรือลากวางเพื่อเปลี่ยนไฟล์ใหม่)'
                : 'คลิกเลือกไฟล์ หรือลากไฟล์มาวางที่นี่'}
            </div>
            <div class="text-xs text-muted" style="margin-top:4px;">
              เหมาะสำหรับ PDF กรมธรรม์, ภาพถ่ายสำเนาบัตร, ใบเสร็จรับประกัน (ไม่เกิน ${NEXUS.CONFIG.MAX_UPLOAD_MB} MB)
            </div>
            <input type="file" id="pinfFileInput" class="hidden" />
          </div>
        </div>

        <div id="pinfLinkZone" class="form-group ${initialMode === 'link' ? '' : 'hidden'}">
          <label for="pinfUrl">URL ลิงก์ส่วนตัว</label>
          <div class="input-group-inline">
            <input type="url" id="pinfUrl" value="${isEdit ? esc(editItem.url) : ''}" placeholder="https://..." />
            ${canFetchMeta ? `
              <button type="button" id="btnPinFetchMeta" class="btn btn-outline btn-sm">
                <i data-lucide="wand-2"></i> ดึงชื่อเว็บ
              </button>
            ` : ''}
          </div>
        </div>

        <div class="form-group">
          <label for="pinfTitle">ชื่อเรื่อง <span style="color:var(--danger);">*</span></label>
          <input type="text" id="pinfTitle" value="${isEdit ? esc(editItem.title) : ''}" placeholder="เช่น กรมธรรม์ประกันภัยชั้น 1 รถยนต์ ประจำปี 2569" required />
        </div>

        <div class="form-row">
          <div class="form-group">
            <label for="pinfCategory">หมวดหมู่ส่วนตัว</label>
            <input type="text" id="pinfCategory" list="pinCatDatalist" value="${esc(currentCat)}" placeholder="เลือกหรือพิมพ์หมวดหมู่" />
            <datalist id="pinCatDatalist">
              ${categories.map(c => `<option value="${esc(c)}"></option>`).join('')}
            </datalist>
          </div>

          <div class="form-group">
            <label for="pinfTags">แท็กค้นหา (คั่นด้วย ,)</label>
            <input type="text" id="pinfTags" value="${isEdit && Array.isArray(editItem.tags) ? esc(editItem.tags.join(', ')) : ''}" placeholder="เช่น ประกันรถ, ฉุกเฉิน, ประจำปี" />
          </div>
        </div>

        <div class="form-group">
          <label for="pinfSummary" id="pinfSummaryLabel">${initialMode === 'note' ? 'เนื้อหาบันทึกส่วนตัว' : 'รายละเอียดเพิ่มเติม / เลขกรมธรรม์ / วันหมดอายุ'}</label>
          <textarea id="pinfSummary" rows="${initialMode === 'note' ? 6 : 3}" placeholder="กรอกรายละเอียดสำคัญไว้ค้นหาหรือคัดลอกใช้งานด่วน...">${isEdit ? esc(editItem.summary) : ''}</textarea>
        </div>

        <label class="check-chip" style="justify-content:center;">
          <input type="checkbox" id="pinfPinned" ${isEdit && editItem.pinned ? 'checked' : ''} />
          <span>ปักหมุดรายการนี้ไว้ด้านบนสุดของคลังลับ</span>
        </label>
      </form>
    `;

    const footerHtml = `
      <button type="button" class="btn btn-outline" onclick="NEXUS.UI.closeModal()">ยกเลิก</button>
      <button type="button" id="btnPinFormSave" class="btn btn-primary">
        <i data-lucide="save"></i> ${isEdit ? 'บันทึกการแก้ไข' : 'บันทึกเข้าคลังลับ'}
      </button>
    `;

    NEXUS.UI.openModal(
      isEdit ? 'แก้ไขเอกสารในคลังลับส่วนตัว' : 'เพิ่มเอกสารเข้าคลังลับส่วนตัว',
      bodyHtml,
      footerHtml,
      { large: true }
    );

    this._bindFormModalEvents(editItem);
  },

  _bindFormModalEvents(editItem) {
    const modeInput = document.getElementById('pinfMode');
    const fileZone = document.getElementById('pinfFileZone');
    const linkZone = document.getElementById('pinfLinkZone');
    const summaryLabel = document.getElementById('pinfSummaryLabel');
    const summaryInput = document.getElementById('pinfSummary');

    document.querySelectorAll('#pinModeTabs [data-pin-mode]').forEach(btn => {
      btn.addEventListener('click', () => {
        const mode = btn.getAttribute('data-pin-mode');
        if (modeInput) modeInput.value = mode;

        document.querySelectorAll('#pinModeTabs [data-pin-mode]').forEach(b => {
          b.classList.toggle('active', b.getAttribute('data-pin-mode') === mode);
        });

        if (fileZone) fileZone.classList.toggle('hidden', mode !== 'file');
        if (linkZone) linkZone.classList.toggle('hidden', mode !== 'link');
        if (summaryLabel) {
          summaryLabel.textContent = mode === 'note'
            ? 'เนื้อหาบันทึกส่วนตัว'
            : 'รายละเอียดเพิ่มเติม / เลขกรมธรรม์ / วันหมดอายุ';
        }
        if (summaryInput) summaryInput.rows = mode === 'note' ? 6 : 3;
      });
    });

    const dropzone = document.getElementById('pinfDropzone');
    const fileInput = document.getElementById('pinfFileInput');
    const fileLabel = document.getElementById('pinfFileLabel');
    const titleInput = document.getElementById('pinfTitle');

    const handlePickedFile = (file) => {
      if (!file) return;
      const sizeMB = file.size / (1024 * 1024);
      if (sizeMB > NEXUS.CONFIG.MAX_UPLOAD_MB) {
        NEXUS.UI.toast(`ไฟล์ขนาด ${sizeMB.toFixed(1)} MB เกินขีดจำกัด ${NEXUS.CONFIG.MAX_UPLOAD_MB} MB`, 'error');
        return;
      }
      this._selectedFile = file;
      if (fileLabel) fileLabel.textContent = `เลือกไฟล์แล้ว: ${file.name} (${sizeMB.toFixed(2)} MB)`;
      if (titleInput && !titleInput.value.trim()) {
        titleInput.value = file.name.replace(/\.[^/.]+$/, '');
      }
    };

    if (dropzone && fileInput) {
      dropzone.addEventListener('click', () => fileInput.click());
      fileInput.addEventListener('change', (e) => {
        if (e.target.files && e.target.files[0]) handlePickedFile(e.target.files[0]);
      });
      dropzone.addEventListener('dragover', (e) => {
        e.preventDefault();
        dropzone.classList.add('dragover');
      });
      dropzone.addEventListener('dragleave', () => dropzone.classList.remove('dragover'));
      dropzone.addEventListener('drop', (e) => {
        e.preventDefault();
        dropzone.classList.remove('dragover');
        if (e.dataTransfer.files && e.dataTransfer.files[0]) handlePickedFile(e.dataTransfer.files[0]);
      });
    }

    const btnFetch = document.getElementById('btnPinFetchMeta');
    if (btnFetch) {
      btnFetch.addEventListener('click', async () => {
        const urlVal = (document.getElementById('pinfUrl').value || '').trim();
        if (!/^https?:\/\//i.test(urlVal)) {
          NEXUS.UI.toast('กรุณาวาง URL ที่ขึ้นต้นด้วย http:// หรือ https://', 'error');
          return;
        }
        try {
          btnFetch.disabled = true;
          NEXUS.UI.showLoading('กำลังดึงชื่อเรื่องจากลิงก์...');
          const res = await NEXUS.API.call('vault_fetch_meta', { url: urlVal });
          if (res.meta) {
            if (res.meta.title && titleInput) titleInput.value = res.meta.title;
            if (res.meta.summary && summaryInput && !summaryInput.value.trim()) {
              summaryInput.value = res.meta.summary;
            }
          }
          NEXUS.UI.toast(res.warning || 'ดึงข้อมูลเว็บเรียบร้อย', res.warning ? 'info' : 'success');
        } catch (err) {
          NEXUS.UI.toast(err.message || 'ดึงชื่อเว็บไม่สำเร็จ', 'error');
        } finally {
          btnFetch.disabled = false;
          NEXUS.UI.hideLoading();
        }
      });
    }

    const btnSave = document.getElementById('btnPinFormSave');
    if (btnSave) {
      btnSave.addEventListener('click', () => this._submitPersonalForm(editItem));
    }
  },

  async _submitPersonalForm(editItem) {
    const isEdit = Boolean(editItem);
    const mode = (document.getElementById('pinfMode').value || 'link').trim();
    const title = (document.getElementById('pinfTitle').value || '').trim();
    const category = (document.getElementById('pinfCategory').value || 'เอกสารส่วนตัว').trim();
    const summary = (document.getElementById('pinfSummary').value || '').trim();
    const url = (document.getElementById('pinfUrl').value || '').trim();
    const tagsRaw = (document.getElementById('pinfTags').value || '').trim();
    const pinned = Boolean(document.getElementById('pinfPinned').checked);

    if (!title) return NEXUS.UI.toast('กรุณาระบุชื่อเอกสารส่วนตัว', 'error');
    if (mode === 'link' && !url) return NEXUS.UI.toast('กรุณาวาง URL ลิงก์', 'error');
    if (mode === 'file' && !isEdit && !this._selectedFile) {
      return NEXUS.UI.toast('กรุณาเลือกไฟล์หรือลากวางไฟล์ที่ต้องการอัปโหลด', 'error');
    }

    const payload = {
      pin: this._unlockedPin,
      title,
      category,
      summary,
      tags: tagsRaw.split(',').map(t => t.trim()).filter(Boolean),
      pinned,
      type: mode === 'file' ? (isEdit ? editItem.type : 'file') : mode,
      url: mode === 'link' ? url : (isEdit ? editItem.url : '')
    };
    if (isEdit) payload.id = editItem.id;

    try {
      if (mode === 'file' && this._selectedFile) {
        NEXUS.UI.showLoading('กำลังอัปโหลดไฟล์เข้า Google Drive และบันทึก...');
        const fileObj = await NEXUS.API.fileToBase64(this._selectedFile);
        payload.file = fileObj;
        payload.type = fileObj.mimeType.startsWith('image/') ? 'image' : 'file';
      } else {
        NEXUS.UI.showLoading(isEdit ? 'กำลังบันทึกการแก้ไข...' : 'กำลังบันทึกเข้าคลังลับ...');
      }

      const action = isEdit ? 'personal_vault_update' : 'personal_vault_create';
      const res = await NEXUS.API.call(action, payload);

      if (res.item) {
        if (isEdit) {
          const idx = this._items.findIndex(x => x.id === res.item.id);
          if (idx >= 0) this._items[idx] = res.item;
        } else {
          this._items.unshift(res.item);
        }
        this._sortItems();
      }

      this._selectedFile = null;
      NEXUS.UI.closeModal();
      this.render();
      NEXUS.UI.toast(isEdit ? 'อัปเดตเอกสารส่วนตัวเรียบร้อย' : 'บันทึกเข้าคลังลับเรียบร้อย', 'success');
    } catch (err) {
      NEXUS.UI.toast(err.message || 'บันทึกข้อมูลไม่สำเร็จ', 'error');
    } finally {
      NEXUS.UI.hideLoading();
    }
  },

  /* ==================== 6. Toggle Pin, Delete, Change PIN & Categories ==================== */

  async _togglePin(item) {
    this._resetAutoLockTimer();
    try {
      NEXUS.UI.showLoading('กำลังอัปเดตสถานะปักหมุด...');
      const res = await NEXUS.API.call('personal_vault_update', {
        pin: this._unlockedPin,
        id: item.id,
        pinned: !item.pinned
      });
      if (res.item) {
        const idx = this._items.findIndex(x => x.id === item.id);
        if (idx >= 0) this._items[idx] = res.item;
        this._sortItems();
      }
      this.render();
      NEXUS.UI.toast(item.pinned ? 'ยกเลิกปักหมุดแล้ว' : 'ปักหมุดรายการนี้แล้ว', 'success');
    } catch (err) {
      NEXUS.UI.toast(err.message || 'อัปเดตไม่สำเร็จ', 'error');
    } finally {
      NEXUS.UI.hideLoading();
    }
  },

  _confirmDelete(item) {
    this._resetAutoLockTimer();
    const esc = NEXUS.UI.escapeHtml;
    const bodyHtml = `
      <p>ต้องการลบเอกสารส่วนตัว <strong>"${esc(item.title)}"</strong> ใช่หรือไม่?</p>
      ${item.driveFileId ? `<p class="text-sm text-muted">ไฟล์ที่อัปโหลดบน Google Drive จะถูกย้ายไปยังถังขยะโดยอัตโนมัติ</p>` : ''}
    `;
    const footerHtml = `
      <button type="button" class="btn btn-outline" onclick="NEXUS.UI.closeModal()">ยกเลิก</button>
      <button type="button" id="btnConfirmPinDel" class="btn btn-maroon">
        <i data-lucide="trash-2"></i> ยืนยันการลบ
      </button>
    `;

    NEXUS.UI.openModal('ยืนยันการลบเอกสารส่วนตัว', bodyHtml, footerHtml);

    const btn = document.getElementById('btnConfirmPinDel');
    if (btn) {
      btn.addEventListener('click', async () => {
        try {
          NEXUS.UI.showLoading('กำลังลบรายการส่วนตัว...');
          await NEXUS.API.call('personal_vault_delete', {
            pin: this._unlockedPin,
            id: item.id
          });
          this._items = this._items.filter(x => x.id !== item.id);
          NEXUS.UI.closeModal();
          NEXUS.UI.closePreview();
          this.render();
          NEXUS.UI.toast('ลบเอกสารส่วนตัวเรียบร้อยแล้ว', 'success');
        } catch (err) {
          NEXUS.UI.toast(err.message || 'ลบรายการไม่สำเร็จ', 'error');
        } finally {
          NEXUS.UI.hideLoading();
        }
      });
    }
  },

  openChangePinModal() {
    this._resetAutoLockTimer();
    const bodyHtml = `
      <form id="changePinForm" class="auth-form">
        <div class="form-group">
          <label for="chgOldPin">รหัส PIN เดิม</label>
          <input type="password" id="chgOldPin" inputmode="numeric" maxlength="6" placeholder="กรอกรหัส PIN ปัจจุบัน" required />
        </div>
        <div class="form-row">
          <div class="form-group">
            <label for="chgNewPin">รหัส PIN ใหม่ (ตัวเลข 4–6 หลัก)</label>
            <input type="password" id="chgNewPin" inputmode="numeric" maxlength="6" placeholder="เช่น 2468" required />
          </div>
          <div class="form-group">
            <label for="chgConfirmPin">ยืนยันรหัส PIN ใหม่</label>
            <input type="password" id="chgConfirmPin" inputmode="numeric" maxlength="6" placeholder="กรอกซ้ำอีกครั้ง" required />
          </div>
        </div>
        <p class="form-hint">รหัส PIN จะถูกเข้ารหัสแบบ SHA-256 ก่อนจัดเก็บลง Google Sheets</p>
      </form>
    `;

    const footerHtml = `
      <button type="button" class="btn btn-outline" onclick="NEXUS.UI.closeModal()">ยกเลิก</button>
      <button type="button" id="btnSaveNewPin" class="btn btn-primary">
        <i data-lucide="key-round"></i> บันทึกรหัส PIN ใหม่
      </button>
    `;

    NEXUS.UI.openModal('เปลี่ยนรหัส PIN คลังลับส่วนตัว', bodyHtml, footerHtml);

    const btnSave = document.getElementById('btnSaveNewPin');
    if (btnSave) {
      btnSave.addEventListener('click', async () => {
        const oldPin = (document.getElementById('chgOldPin').value || '').trim();
        const newPin = (document.getElementById('chgNewPin').value || '').trim();
        const confirmPin = (document.getElementById('chgConfirmPin').value || '').trim();

        if (!/^\d{4,6}$/.test(newPin)) {
          return NEXUS.UI.toast('รหัส PIN ใหม่ต้องเป็นตัวเลข 4–6 หลักเท่านั้น', 'error');
        }
        if (newPin !== confirmPin) {
          return NEXUS.UI.toast('รหัส PIN ใหม่และยืนยันรหัสไม่ตรงกัน', 'error');
        }

        try {
          NEXUS.UI.showLoading('กำลังบันทึกรหัส PIN ใหม่...');
          await NEXUS.API.call('personal_pin_change', { oldPin, newPin });
          this._unlockedPin = newPin;
          NEXUS.UI.closeModal();
          NEXUS.UI.toast('เปลี่ยนรหัส PIN เรียบร้อยแล้ว', 'success');
        } catch (err) {
          NEXUS.UI.toast(err.message || 'เปลี่ยนรหัส PIN ไม่สำเร็จ', 'error');
        } finally {
          NEXUS.UI.hideLoading();
        }
      });
    }
  },

  openCategoryManagerModal() {
    this._resetAutoLockTimer();
    const esc = NEXUS.UI.escapeHtml;
    let workingList = [...this._getPersonalCategories()];

    const renderListHtml = () => workingList.map((cat, idx) => `
      <div class="checklist-item">
        <span style="font-weight:500;">${esc(cat)}</span>
        <button type="button" class="btn-icon-sm" data-rm-pcat="${idx}" title="ลบหมวดหมู่" style="color:var(--danger);">
          <i data-lucide="trash-2"></i>
        </button>
      </div>
    `).join('');

    const bodyHtml = `
      <div class="form-group">
        <label for="newPinCatInput">เพิ่มหมวดหมู่เฉพาะของคลังส่วนตัว</label>
        <div class="input-group-inline">
          <input type="text" id="newPinCatInput" placeholder="เช่น ใบรับประกันเครื่องใช้ไฟฟ้า" />
          <button type="button" id="btnAddPinCat" class="btn btn-primary btn-sm">
            <i data-lucide="plus"></i> เพิ่ม
          </button>
        </div>
      </div>
      <div id="pinCatManagerList" class="checklist-list">${renderListHtml()}</div>
    `;

    const footerHtml = `
      <button type="button" class="btn btn-outline" onclick="NEXUS.UI.closeModal()">ปิด</button>
      <button type="button" id="btnSavePinCats" class="btn btn-primary">
        <i data-lucide="save"></i> บันทึกหมวดหมู่
      </button>
    `;

    NEXUS.UI.openModal('จัดการหมวดหมู่คลังลับส่วนตัว', bodyHtml, footerHtml);

    const refreshDom = () => {
      const box = document.getElementById('pinCatManagerList');
      if (!box) return;
      box.innerHTML = renderListHtml();
      box.querySelectorAll('[data-rm-pcat]').forEach(btn => {
        btn.addEventListener('click', () => {
          workingList.splice(Number(btn.getAttribute('data-rm-pcat')), 1);
          refreshDom();
        });
      });
      if (window.lucide) window.lucide.createIcons({ nodes: [box] });
    };

    refreshDom();

    const btnAdd = document.getElementById('btnAddPinCat');
    const inputEl = document.getElementById('newPinCatInput');
    if (btnAdd && inputEl) {
      btnAdd.addEventListener('click', () => {
        const val = inputEl.value.trim();
        if (!val) return;
        if (!workingList.includes(val)) {
          workingList.push(val);
          inputEl.value = '';
          refreshDom();
        }
      });
    }

    const btnSave = document.getElementById('btnSavePinCats');
    if (btnSave) {
      btnSave.addEventListener('click', async () => {
        try {
          NEXUS.UI.showLoading('กำลังบันทึกหมวดหมู่ส่วนตัว...');
          await NEXUS.API.call('personal_settings_save', {
            key: 'personal_categories',
            value: workingList
          });
          if (!NEXUS.STATE.settings) NEXUS.STATE.settings = {};
          NEXUS.STATE.settings.personalCategories = workingList;
          NEXUS.UI.closeModal();
          this.render();
          NEXUS.UI.toast('บันทึกหมวดหมู่ส่วนตัวเรียบร้อย', 'success');
        } catch (err) {
          NEXUS.UI.toast(err.message || 'บันทึกหมวดหมู่ไม่สำเร็จ', 'error');
        } finally {
          NEXUS.UI.hideLoading();
        }
      });
    }
  },

  /* ==================== 7. Internal Helpers ==================== */

  _getFilteredItems() {
    const q = this._searchQuery.toLowerCase();
    return this._items.filter(it => {
      if (this._filterType === 'pinned' && !it.pinned) return false;
      if (this._filterType !== 'all' && this._filterType !== 'pinned' && it.type !== this._filterType) return false;
      if (this._filterCategory !== 'all' && it.category !== this._filterCategory) return false;
      if (q) {
        const hay = [it.title, it.category, it.summary, (it.tags || []).join(' '), it.url].join(' ').toLowerCase();
        if (!hay.includes(q)) return false;
      }
      return true;
    });
  },

  _getPersonalCategories() {
    const saved = NEXUS.STATE.settings && Array.isArray(NEXUS.STATE.settings.personalCategories)
      ? NEXUS.STATE.settings.personalCategories
      : [];
    return saved.length > 0 ? saved : this.DEFAULT_PERSONAL_CATEGORIES;
  },

  _getAllCategories(items) {
    const set = new Set(this._getPersonalCategories());
    items.forEach(it => {
      if (it.category) set.add(it.category);
    });
    return Array.from(set);
  },

  _findById(id) {
    return this._items.find(x => x.id === id) || null;
  },

  _sortItems() {
    this._items.sort((a, b) => {
      if (a.pinned !== b.pinned) return a.pinned ? -1 : 1;
      return String(b.updatedAt || '').localeCompare(String(a.updatedAt || ''));
    });
  },

  _convertEmbedUrl(rawUrl) {
    const url = String(rawUrl || '').trim();
    if (!url) return '';
    const driveMatch = url.match(/drive\.google\.com\/file\/d\/([^/]+)/i);
    if (driveMatch) return `https://drive.google.com/file/d/${driveMatch[1]}/preview`;
    const gdocMatch = url.match(/(docs\.google\.com\/(?:document|spreadsheets|presentation)\/d\/[^/]+)/i);
    if (gdocMatch) return `https://${gdocMatch[1]}/preview`;
    const ytWatch = url.match(/(?:youtube\.com\/watch\?v=|youtu\.be\/)([A-Za-z0-9_-]{6,})/i);
    if (ytWatch) return `https://www.youtube.com/embed/${ytWatch[1]}`;
    return url;
  },

  _getTypeMeta(type) {
    if (type === 'file') return { icon: 'file-text', label: 'ไฟล์ส่วนตัว', bg: 'var(--maroon-100)', color: 'var(--maroon-700)' };
    if (type === 'image') return { icon: 'image', label: 'รูปภาพส่วนตัว', bg: 'var(--gold-100)', color: 'var(--gold-600)' };
    if (type === 'note') return { icon: 'sticky-note', label: 'บันทึกส่วนตัว', bg: 'var(--navy-100)', color: 'var(--navy-800)' };
    return { icon: 'link-2', label: 'ลิงก์ส่วนตัว', bg: 'var(--info-bg)', color: 'var(--info)' };
  }
};
