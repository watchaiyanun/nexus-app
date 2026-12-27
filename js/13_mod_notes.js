/**
 * js/13_mod_notes.js
 * โมดูลสมุดโน้ต (Smart Notes)
 * เชื่อมต่อ API หลังบ้าน 10_Service_Notes.gs:
 * notes_list, notes_save, notes_toggle_pin, notes_delete
 */
window.NEXUS = window.NEXUS || {};

NEXUS.MOD_NOTES = {
  _items: [],
  _loaded: false,
  _loading: false,
  _errorMsg: '',
  _loadedForUserId: '',

  _searchQuery: '',
  _filterCategory: 'all',
  _filterScope: 'all', // 'all' | 'pinned' | 'owner' | 'shared'
  _viewMode: 'grid',   // 'grid' | 'list'

  DEFAULT_CATEGORIES: [
    'บันทึกงานประจำวัน',
    'สรุปการประชุม',
    'ไอเดียและแผนงาน',
    'ข้อมูลสำคัญ/อ้างอิง',
    'ทั่วไป'
  ],

  COLOR_META: {
    default: { label: 'ปกติ', border: 'var(--border-strong)', dot: '#94a3b8' },
    navy:    { label: 'กรมท่า', border: 'var(--navy-800)', dot: '#1e3a8a' },
    gold:    { label: 'ทอง', border: 'var(--gold-500)', dot: '#d97706' },
    maroon:  { label: 'เลือดหมู', border: 'var(--maroon-700)', dot: '#9f1239' },
    teal:    { label: 'เขียวอมฟ้า', border: '#0f766e', dot: '#0f766e' },
    slate:   { label: 'เทาเข้ม', border: '#475569', dot: '#475569' }
  },

  /* ==================== 1. Render หลัก ==================== */

  render(container) {
    const el = container || document.getElementById('mainContent');
    if (!el) return;

    const activeUser = NEXUS.AUTH.getActiveUser();
    const uid = activeUser ? activeUser.userId : '';

    if (this._loadedForUserId !== uid) {
      this._loaded = false;
      this._items = [];
      this._errorMsg = '';
    }

    if (!this._loaded && !this._loading) {
      el.innerHTML = `
        <div class="empty-state">
          <div class="spinner" style="margin:0 auto 12px;"></div>
          <p>กำลังโหลดรายการสมุดโน้ตจาก Google Sheets...</p>
        </div>
      `;
      this.loadNotes(true);
      return;
    }

    const esc = NEXUS.UI.escapeHtml;
    const isImp = NEXUS.AUTH.isImpersonating();
    const categories = this._getAllCategories();
    const pinnedCount = this._items.filter(i => i.pinned).length;

    el.innerHTML = `
      <div class="section-header">
        <div class="section-title">
          <i data-lucide="notebook-pen"></i>
          <span>สมุดโน้ต (Smart Notes)</span>
          <span class="badge badge-navy" id="ntCountBadge">${this._items.length} บันทึก</span>
          ${pinnedCount > 0 ? `<span class="badge badge-gold">ปักหมุด ${pinnedCount}</span>` : ''}
        </div>

        <div class="section-actions">
          <button type="button" id="btnNtSync" class="btn btn-outline btn-sm" title="ดึงข้อมูลล่าสุดจากชีต Smart_Notes">
            <i data-lucide="refresh-cw"></i> ซิงก์ข้อมูล
          </button>
          <button type="button" id="btnNtAdd" class="btn btn-primary btn-sm" ${isImp ? 'disabled' : ''}>
            <i data-lucide="plus"></i> จดโน้ตใหม่
          </button>
        </div>
      </div>

      ${this._errorMsg ? `
        <div class="card" style="margin-bottom:14px;border-left:4px solid var(--danger);background:var(--maroon-50);">
          <div style="display:flex;align-items:center;justify-content:space-between;gap:10px;flex-wrap:wrap;">
            <p class="text-sm" style="color:var(--danger);font-weight:500;">
              ⚠️ โหลดข้อมูลสมุดโน้ตไม่สำเร็จ: ${esc(this._errorMsg)}
            </p>
            <button type="button" id="btnNtRetry" class="btn btn-outline btn-sm">ลองใหม่</button>
          </div>
        </div>
      ` : ''}

      <div class="card" style="padding:14px 16px;margin-bottom:16px;">
        <div class="vault-toolbar" style="margin-bottom:10px;">
          <div class="input-with-icon" style="flex:1;min-width:220px;">
            <i data-lucide="search"></i>
            <input
              type="search"
              id="ntSearchInput"
              class="form-control"
              value="${esc(this._searchQuery)}"
              placeholder="ค้นหาหัวข้อ, เนื้อหาในโน้ต, หมวดหมู่ หรือแท็ก..."
            />
          </div>

          <div style="display:flex;gap:8px;flex-wrap:wrap;align-items:center;">
            <div class="tabs-bar">
              <button type="button" class="tab-btn ${this._filterScope === 'all' ? 'active' : ''}" data-nt-scope="all">ทั้งหมด</button>
              <button type="button" class="tab-btn ${this._filterScope === 'pinned' ? 'active' : ''}" data-nt-scope="pinned">ปักหมุด</button>
              <button type="button" class="tab-btn ${this._filterScope === 'owner' ? 'active' : ''}" data-nt-scope="owner">ส่วนตัว</button>
              <button type="button" class="tab-btn ${this._filterScope === 'shared' ? 'active' : ''}" data-nt-scope="shared">แชร์ทีม</button>
            </div>

            <div class="tabs-bar">
              <button type="button" class="tab-btn ${this._viewMode === 'grid' ? 'active' : ''}" data-nt-view="grid" title="มุมมองการ์ด">
                <i data-lucide="layout-grid"></i>
              </button>
              <button type="button" class="tab-btn ${this._viewMode === 'list' ? 'active' : ''}" data-nt-view="list" title="มุมมองรายการ">
                <i data-lucide="list"></i>
              </button>
            </div>
          </div>
        </div>

        <div class="filter-pills" id="ntCatPills" style="margin-bottom:0;">
          <button type="button" class="filter-pill ${this._filterCategory === 'all' ? 'active' : ''}" data-nt-cat="all">
            ทุกหมวดหมู่ (${this._items.length})
          </button>
          ${categories.map(cat => {
            const count = this._items.filter(i => (i.category || 'ทั่วไป') === cat).length;
            return `
              <button type="button" class="filter-pill ${this._filterCategory === cat ? 'active' : ''}" data-nt-cat="${esc(cat)}">
                ${esc(cat)} (${count})
              </button>
            `;
          }).join('')}
        </div>
      </div>

      <div id="ntContentWrap">${this._renderCollectionHtml()}</div>
    `;

    this._bindEvents(el);
    this._bindCollectionEvents(el);
    if (window.lucide) window.lucide.createIcons();
  },

  /* ==================== 2. Cloud Sync (Google Sheets: Smart_Notes) ==================== */

  async loadNotes(silent = false) {
    if (this._loading) return;
    this._loading = true;
    this._errorMsg = '';

    const activeUser = NEXUS.AUTH.getActiveUser();
    const uid = activeUser ? activeUser.userId : '';

    try {
      if (!silent) NEXUS.UI.showLoading('กำลังซิงก์สมุดโน้ตจาก Google Sheets...');
      const res = await NEXUS.API.call('notes_list');
      this._items = Array.isArray(res.items) ? res.items : [];
      this._sortItems();
      NEXUS.STATE.notesItems = this._items;
      this._loaded = true;
      this._loadedForUserId = uid;
      if (!silent) NEXUS.UI.toast(`ซิงก์สมุดโน้ตแล้ว (${this._items.length} บันทึก)`, 'success');
    } catch (err) {
      this._loaded = true;
      this._loadedForUserId = uid;
      this._errorMsg = err.message || 'ไม่สามารถเชื่อมต่อ 10_Service_Notes.gs ได้';
      if (!silent) NEXUS.UI.toast(this._errorMsg, 'error');
    } finally {
      this._loading = false;
      if (!silent) NEXUS.UI.hideLoading();
      if (NEXUS.STATE.activeTab === 'notes') this.render();
    }
  },

  /* ==================== 3. Collection Rendering (Grid / List) ==================== */

  _renderCollectionHtml() {
    const esc = NEXUS.UI.escapeHtml;
    const filtered = this._getFilteredItems();
    const isImp = NEXUS.AUTH.isImpersonating();

    const badge = document.getElementById('ntCountBadge');
    if (badge) badge.textContent = filtered.length + ' บันทึก';

    if (filtered.length === 0) {
      const hasFilter = Boolean(this._searchQuery || this._filterCategory !== 'all' || this._filterScope !== 'all');
      return `
        <div class="empty-state">
          <i data-lucide="notebook-pen"></i>
          <h3 style="margin-bottom:6px;">
            ${this._items.length === 0 ? 'สมุดโน้ตของคุณยังว่างอยู่' : 'ไม่พบบันทึกที่ตรงกับเงื่อนไข'}
          </h3>
          <p class="text-sm text-muted" style="margin-bottom:16px;">
            ${this._items.length === 0
              ? 'จดรายละเอียดงาน สรุปประชุม หรือบันทึกสำคัญไว้ซิงก์เปิดอ่านได้ทั้งบนคอมและมือถือ'
              : 'ลองล้างตัวกรองหรือเปลี่ยนคำค้นหาใหม่อีกครั้ง'}
          </p>
          <div style="display:flex;justify-content:center;gap:8px;flex-wrap:wrap;">
            ${hasFilter ? `
              <button type="button" id="btnNtResetFilter" class="btn btn-outline btn-sm">
                <i data-lucide="rotate-ccw"></i> ล้างตัวกรอง
              </button>
            ` : ''}
            ${!isImp ? `
              <button type="button" id="btnNtEmptyAdd" class="btn btn-primary btn-sm">
                <i data-lucide="plus"></i> จดโน้ตแรก
              </button>
            ` : ''}
          </div>
        </div>
      `;
    }

    if (this._viewMode === 'list') {
      return this._renderTableViewHtml(filtered, esc, isImp);
    }

    return `
      <div class="vault-grid">
        ${filtered.map(it => {
          const cm = this.COLOR_META[it.color] || this.COLOR_META.default;
          const tags = Array.isArray(it.tags) ? it.tags : [];
          const canManage = this._canManageNote(it) && !isImp;
          const previewText = this._makeExcerpt(it.content, 190);
          const isShared = it.visibility === 'shared';

          return `
            <article
              class="vault-card card-interactive ${it.pinned ? 'is-pinned' : ''}"
              data-nt-open="${esc(it.id)}"
              style="border-top:4px solid ${cm.border};"
            >
              <div class="vault-card-head">
                <div style="flex:1;min-width:0;">
                  <div class="vault-card-title">${esc(it.title || 'บันทึกไม่มีชื่อ')}</div>
                  <div class="text-xs text-muted" style="margin-top:3px;display:flex;align-items:center;gap:6px;flex-wrap:wrap;">
                    <span>${esc(it.category || 'ทั่วไป')}</span>
                    <span>•</span>
                    <span>${isShared ? 'แชร์ทีม' : 'ส่วนตัว'}</span>
                  </div>
                </div>

                ${canManage ? `
                  <button
                    type="button"
                    class="btn-icon-sm"
                    data-nt-pin="${esc(it.id)}"
                    title="${it.pinned ? 'เลิกปักหมุด' : 'ปักหมุดไว้ด้านบน'}"
                    style="${it.pinned ? 'color:var(--gold-600);border-color:var(--gold-500);background:var(--gold-50);' : ''}"
                  >
                    <i data-lucide="pin"></i>
                  </button>
                ` : (it.pinned ? `<span class="badge badge-gold">ปักหมุด</span>` : '')}
              </div>

              <p class="vault-card-summary font-doc" style="white-space:pre-line;font-size:0.95rem;line-height:1.55;min-height:46px;">
                ${esc(previewText || 'ไม่มีเนื้อหาเพิ่มเติม')}
              </p>

              ${tags.length > 0 ? `
                <div class="tag-list">
                  ${tags.slice(0, 5).map(t => `<span class="tag-chip">#${esc(t)}</span>`).join('')}
                </div>
              ` : ''}

              <div class="vault-card-foot">
                <div style="display:flex;align-items:center;gap:6px;min-width:0;">
                  <span class="badge ${isShared ? 'badge-info' : 'badge-muted'}">${isShared ? 'แชร์ทีม' : 'ส่วนตัว'}</span>
                  <span class="text-xs text-muted">${esc(NEXUS.UI.formatDateTH(it.updatedAt))}</span>
                </div>

                <div style="display:flex;align-items:center;gap:4px;">
                  <button type="button" class="btn-icon-sm" data-nt-copy="${esc(it.id)}" title="คัดลอกเนื้อหา">
                    <i data-lucide="copy"></i>
                  </button>
                  ${canManage ? `
                    <button type="button" class="btn-icon-sm" data-nt-edit="${esc(it.id)}" title="แก้ไขโน้ต">
                      <i data-lucide="pencil"></i>
                    </button>
                    <button type="button" class="btn-icon-sm" data-nt-del="${esc(it.id)}" title="ลบโน้ต" style="color:var(--danger);">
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

  _renderTableViewHtml(items, esc, isImp) {
    return `
      <div class="table-wrap">
        <table class="data-table">
          <thead>
            <tr>
              <th>หัวข้อและตัวอย่างเนื้อหา</th>
              <th>หมวดหมู่</th>
              <th>การมองเห็น</th>
              <th>อัปเดตล่าสุด</th>
              <th style="text-align:right;">จัดการ</th>
            </tr>
          </thead>
          <tbody>
            ${items.map(it => {
              const cm = this.COLOR_META[it.color] || this.COLOR_META.default;
              const canManage = this._canManageNote(it) && !isImp;
              const isShared = it.visibility === 'shared';
              return `
                <tr class="card-interactive" data-nt-open="${esc(it.id)}">
                  <td>
                    <div style="display:flex;align-items:flex-start;gap:10px;min-width:210px;">
                      <span style="width:10px;height:10px;border-radius:99px;background:${cm.dot};margin-top:6px;flex-shrink:0;"></span>
                      <div style="min-width:0;">
                        <div style="font-weight:600;">${it.pinned ? '📌 ' : ''}${esc(it.title || 'บันทึกไม่มีชื่อ')}</div>
                        <div class="text-xs text-muted" style="max-width:380px;white-space:nowrap;overflow:hidden;text-overflow:ellipsis;">
                          ${esc(this._makeExcerpt(it.content, 95))}
                        </div>
                      </div>
                    </div>
                  </td>
                  <td><span class="badge badge-muted">${esc(it.category || 'ทั่วไป')}</span></td>
                  <td><span class="badge ${isShared ? 'badge-info' : 'badge-navy'}">${isShared ? 'แชร์ทีม' : 'ส่วนตัว'}</span></td>
                  <td class="text-xs text-muted" style="white-space:nowrap;">${esc(NEXUS.UI.formatDateTimeTH(it.updatedAt))}</td>
                  <td style="text-align:right;white-space:nowrap;">
                    <div style="display:inline-flex;gap:4px;">
                      <button type="button" class="btn-icon-sm" data-nt-copy="${esc(it.id)}" title="คัดลอก"><i data-lucide="copy"></i></button>
                      ${canManage ? `
                        <button type="button" class="btn-icon-sm" data-nt-pin="${esc(it.id)}" title="${it.pinned ? 'เลิกปักหมุด' : 'ปักหมุด'}"><i data-lucide="pin"></i></button>
                        <button type="button" class="btn-icon-sm" data-nt-edit="${esc(it.id)}" title="แก้ไข"><i data-lucide="pencil"></i></button>
                        <button type="button" class="btn-icon-sm" data-nt-del="${esc(it.id)}" title="ลบ" style="color:var(--danger);"><i data-lucide="trash-2"></i></button>
                      ` : ''}
                    </div>
                  </td>
                </tr>
              `;
            }).join('')}
          </tbody>
        </table>
      </div>
    `;
  },

  _refreshCollectionOnly() {
    const wrap = document.getElementById('ntContentWrap');
    if (!wrap) return;
    wrap.innerHTML = this._renderCollectionHtml();
    this._bindCollectionEvents(wrap);
    if (window.lucide) window.lucide.createIcons({ nodes: [wrap] });
  },

  /* ==================== 4. หน้าต่างอ่านโน้ตเต็มตา (Preview Drawer) ==================== */

  openNoteReader(item) {
    if (!item) return;
    const esc = NEXUS.UI.escapeHtml;
    const canManage = this._canManageNote(item) && !NEXUS.AUTH.isImpersonating();
    const isShared = item.visibility === 'shared';
    const tags = Array.isArray(item.tags) ? item.tags : [];
    const cm = this.COLOR_META[item.color] || this.COLOR_META.default;

    const metaText = `${item.category || 'ทั่วไป'} • ${isShared ? 'แชร์ทีม' : 'ส่วนตัว'} • อัปเดต ${NEXUS.UI.formatDateTimeTH(item.updatedAt)}`;

    const toolbarHtml = `
      <button type="button" id="ntRdCopy" class="btn btn-primary btn-sm">
        <i data-lucide="copy"></i> คัดลอกเนื้อหา
      </button>
      <button type="button" id="ntRdDownload" class="btn btn-outline btn-sm">
        <i data-lucide="download"></i> โหลดเป็น .TXT
      </button>
      ${canManage ? `
        <button type="button" id="ntRdPin" class="btn btn-outline btn-sm">
          <i data-lucide="pin"></i> ${item.pinned ? 'เลิกปักหมุด' : 'ปักหมุด'}
        </button>
        <button type="button" id="ntRdEdit" class="btn btn-outline btn-sm">
          <i data-lucide="pencil"></i> แก้ไข
        </button>
        <button type="button" id="ntRdDelete" class="btn btn-danger btn-sm">
          <i data-lucide="trash-2"></i> ลบ
        </button>
      ` : ''}
    `;

    const bodyHtml = `
      <div class="reader-card" style="background:var(--bg-surface);border-top:4px solid ${cm.border};">
        <div style="display:flex;align-items:center;justify-content:space-between;flex-wrap:wrap;gap:8px;padding-bottom:10px;border-bottom:1px solid var(--border-color);">
          <div style="display:flex;align-items:center;gap:6px;flex-wrap:wrap;">
            <span class="badge badge-navy">${esc(item.category || 'ทั่วไป')}</span>
            <span class="badge ${isShared ? 'badge-info' : 'badge-muted'}">${isShared ? 'แชร์ทีม' : 'ส่วนตัว'}</span>
            ${item.pinned ? `<span class="badge badge-gold">ปักหมุด</span>` : ''}
          </div>
          <span class="text-xs text-muted">โดย ${esc(item.ownerName || 'ผู้ใช้งาน')}</span>
        </div>

        <div class="font-doc" style="font-size:1.08rem;line-height:1.78;white-space:pre-wrap;word-break:break-word;min-height:180px;">${esc(item.content || 'ไม่มีเนื้อหา')}</div>

        ${tags.length > 0 ? `
          <div class="tag-list" style="padding-top:10px;border-top:1px dashed var(--border-color);">
            ${tags.map(t => `<span class="tag-chip">#${esc(t)}</span>`).join('')}
          </div>
        ` : ''}
      </div>
    `;

    NEXUS.UI.openPreview(item.title || 'บันทึกไม่มีชื่อ', metaText, bodyHtml, toolbarHtml);

    const btnCopy = document.getElementById('ntRdCopy');
    if (btnCopy) {
      btnCopy.addEventListener('click', () => {
        const fullText = `${item.title}\n\n${item.content || ''}`.trim();
        NEXUS.UI.copyText(fullText, 'คัดลอกหัวข้อและเนื้อหาโน้ตแล้ว');
      });
    }

    const btnDl = document.getElementById('ntRdDownload');
    if (btnDl) {
      btnDl.addEventListener('click', () => this._downloadNoteTxt(item));
    }

    const btnPin = document.getElementById('ntRdPin');
    if (btnPin) {
      btnPin.addEventListener('click', async () => {
        await this._togglePin(item);
        const updated = this._findById(item.id);
        if (updated) this.openNoteReader(updated);
      });
    }

    const btnEdit = document.getElementById('ntRdEdit');
    if (btnEdit) {
      btnEdit.addEventListener('click', () => {
        NEXUS.UI.closePreview();
        this.openEditorModal(item);
      });
    }

    const btnDel = document.getElementById('ntRdDelete');
    if (btnDel) btnDel.addEventListener('click', () => this._confirmDelete(item));
  },

  /* ==================== 5. ฟอร์มจด / แก้ไขโน้ต (Editor Modal) ==================== */

  openEditorModal(editItem = null) {
    if (NEXUS.AUTH.isImpersonating()) {
      return NEXUS.UI.toast('กรุณาออกจากโหมดจำลองมุมมองก่อนจดหรือแก้ไขโน้ต', 'error');
    }

    const isEdit = Boolean(editItem);
    const esc = NEXUS.UI.escapeHtml;
    const categories = this._getAllCategories();

    const curTitle = isEdit ? (editItem.title || '') : '';
    const curContent = isEdit ? (editItem.content || '') : '';
    const curCat = isEdit ? (editItem.category || 'ทั่วไป') : (categories[0] || 'บันทึกงานประจำวัน');
    const curColor = isEdit ? (editItem.color || 'default') : 'navy';
    const curVis = isEdit ? (editItem.visibility || 'owner') : 'owner';
    const curTags = isEdit && Array.isArray(editItem.tags) ? editItem.tags.join(', ') : '';
    const curPinned = isEdit ? Boolean(editItem.pinned) : false;

    const bodyHtml = `
      <form id="ntEditorForm" class="auth-form">
        <div class="form-group">
          <label for="ntTitle">หัวข้อโน้ต</label>
          <input
            type="text"
            id="ntTitle"
            value="${esc(curTitle)}"
            placeholder="เช่น สรุปประชุมคณะทำงาน / รายละเอียดงานที่ต้องติดตาม"
          />
        </div>

        <div class="form-row">
          <div class="form-group">
            <label for="ntCategory">หมวดหมู่ (เลือกเดิมหรือพิมพ์สร้างใหม่ได้)</label>
            <input type="text" id="ntCategory" list="ntCatDatalist" value="${esc(curCat)}" placeholder="เลือกหรือพิมพ์หมวดหมู่" />
            <datalist id="ntCatDatalist">
              ${categories.map(c => `<option value="${esc(c)}"></option>`).join('')}
            </datalist>
          </div>

          <div class="form-group">
            <label for="ntVisibility">การมองเห็น</label>
            <select id="ntVisibility">
              <option value="owner"${curVis === 'owner' ? ' selected' : ''}>ส่วนตัว (เห็นเฉพาะบัญชีของฉัน)</option>
              <option value="shared"${curVis === 'shared' ? ' selected' : ''}>แชร์ทีม (ทุกคนที่เปิดหน้าสมุดโน้ตเห็นได้)</option>
            </select>
          </div>
        </div>

        <!-- แถบเครื่องมือช่วยจด -->
        <div style="display:flex;align-items:center;justify-content:space-between;flex-wrap:wrap;gap:8px;">
          <div style="display:flex;align-items:center;gap:6px;flex-wrap:wrap;">
            <button type="button" id="btnNtInsertDate" class="btn btn-outline btn-sm">
              <i data-lucide="calendar"></i> แทรกวันที่วันนี้
            </button>
            <button type="button" id="btnNtInsertBullet" class="btn btn-outline btn-sm">
              <i data-lucide="list"></i> แทรกข้อย่อย
            </button>
            <button type="button" id="btnNtInsertMeeting" class="btn btn-outline btn-sm">
              <i data-lucide="file-text"></i> โครงสรุปประชุม
            </button>
          </div>
          <span class="text-xs text-muted" id="ntCharStats">${this._formatContentStats(curContent)}</span>
        </div>

        <div class="form-group">
          <textarea
            id="ntContent"
            class="font-doc"
            rows="11"
            style="font-size:1.05rem;line-height:1.7;min-height:240px;"
            placeholder="พิมพ์รายละเอียดที่ต้องการจดบันทึกที่นี่... (กด Ctrl+S เพื่อบันทึกทันที)"
          >${esc(curContent)}</textarea>
        </div>

        <div class="form-row">
          <div class="form-group">
            <label for="ntTags">แท็กค้นหา (คั่นด้วยเครื่องหมาย ,)</label>
            <input type="text" id="ntTags" value="${esc(curTags)}" placeholder="เช่น ประชุม, เร่งด่วน, ไอเดีย" />
          </div>

          <div class="form-group">
            <label>แถบสีประจำโน้ต</label>
            <div style="display:flex;align-items:center;gap:8px;flex-wrap:wrap;padding-top:4px;" id="ntColorPicker">
              ${Object.keys(this.COLOR_META).map(k => {
                const m = this.COLOR_META[k];
                const active = curColor === k;
                return `
                  <button
                    type="button"
                    data-nt-color="${k}"
                    title="${esc(m.label)}"
                    style="width:28px;height:28px;border-radius:99px;background:${m.dot};border:3px solid ${active ? 'var(--text-primary)' : 'transparent'};padding:0;"
                  ></button>
                `;
              }).join('')}
              <input type="hidden" id="ntColor" value="${esc(curColor)}" />
            </div>
          </div>
        </div>

        <label class="check-chip" style="justify-content:center;">
          <input type="checkbox" id="ntPinned" ${curPinned ? 'checked' : ''} />
          <span>ปักหมุดโน้ตนี้ไว้ด้านบนสุด</span>
        </label>
      </form>
    `;

    const footerHtml = `
      <button type="button" class="btn btn-outline" onclick="NEXUS.UI.closeModal()">ยกเลิก</button>
      <button type="button" id="btnNtSaveForm" class="btn btn-primary">
        <i data-lucide="save"></i> ${isEdit ? 'บันทึกการแก้ไข' : 'บันทึกลง Google Sheets'}
      </button>
    `;

    NEXUS.UI.openModal(
      isEdit ? 'แก้ไขบันทึกในสมุดโน้ต' : 'จดบันทึกใหม่ (Smart Notes)',
      bodyHtml,
      footerHtml,
      { large: true }
    );

    this._bindEditorEvents(editItem);
  },

  _bindEditorEvents(editItem) {
    const contentEl = document.getElementById('ntContent');
    const statsEl = document.getElementById('ntCharStats');
    const colorInput = document.getElementById('ntColor');

    const updateStats = () => {
      if (statsEl && contentEl) statsEl.textContent = this._formatContentStats(contentEl.value);
    };

    const insertAtCursor = (snippet) => {
      if (!contentEl) return;
      const start = contentEl.selectionStart || 0;
      const end = contentEl.selectionEnd || 0;
      contentEl.value = contentEl.value.slice(0, start) + snippet + contentEl.value.slice(end);
      const nextPos = start + snippet.length;
      contentEl.focus();
      contentEl.setSelectionRange(nextPos, nextPos);
      updateStats();
    };

    if (contentEl) {
      contentEl.addEventListener('input', updateStats);
      contentEl.addEventListener('keydown', (e) => {
        if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 's') {
          e.preventDefault();
          this._submitNoteForm(editItem);
        }
      });
    }

    const btnDate = document.getElementById('btnNtInsertDate');
    if (btnDate) {
      btnDate.addEventListener('click', () => {
        const now = new Date();
        const th = now.toLocaleDateString('th-TH', {
          weekday: 'long',
          day: 'numeric',
          month: 'long',
          year: 'numeric'
        });
        insertAtCursor(`📅 ${th}\n`);
      });
    }

    const btnBullet = document.getElementById('btnNtInsertBullet');
    if (btnBullet) {
      btnBullet.addEventListener('click', () => insertAtCursor('\n- '));
    }

    const btnMeeting = document.getElementById('btnNtInsertMeeting');
    if (btnMeeting) {
      btnMeeting.addEventListener('click', () => {
        const today = new Date().toLocaleDateString('th-TH', { day: 'numeric', month: 'long', year: 'numeric' });
        const tpl = [
          `📌 หัวข้อประชุม: `,
          `📅 วันที่: ${today} เวลา:  น.`,
          `👥 ผู้เข้าร่วม: `,
          ``,
          `1. ประเด็นสำคัญ`,
          `- `,
          ``,
          `2. มติที่ประชุม / สิ่งที่ต้องดำเนินการต่อ`,
          `- [ ] `
        ].join('\n');
        insertAtCursor((contentEl && contentEl.value.trim() ? '\n\n' : '') + tpl);
      });
    }

    document.querySelectorAll('#ntColorPicker [data-nt-color]').forEach(btn => {
      btn.addEventListener('click', () => {
        const c = btn.getAttribute('data-nt-color') || 'default';
        if (colorInput) colorInput.value = c;
        document.querySelectorAll('#ntColorPicker [data-nt-color]').forEach(b => {
          b.style.borderColor = b === btn ? 'var(--text-primary)' : 'transparent';
        });
      });
    });

    const btnSave = document.getElementById('btnNtSaveForm');
    if (btnSave) {
      btnSave.addEventListener('click', () => this._submitNoteForm(editItem));
    }
  },

  async _submitNoteForm(editItem) {
    const isEdit = Boolean(editItem);
    const title = (document.getElementById('ntTitle').value || '').trim();
    const content = document.getElementById('ntContent').value || '';
    const category = (document.getElementById('ntCategory').value || 'ทั่วไป').trim() || 'ทั่วไป';
    const visibility = document.getElementById('ntVisibility').value || 'owner';
    const color = document.getElementById('ntColor').value || 'default';
    const tagsRaw = (document.getElementById('ntTags').value || '').trim();
    const pinned = Boolean(document.getElementById('ntPinned').checked);

    if (!title && !content.trim()) {
      return NEXUS.UI.toast('กรุณากรอกหัวข้อหรือเนื้อหาอย่างน้อย 1 ช่อง', 'error');
    }

    try {
      NEXUS.UI.showLoading(isEdit ? 'กำลังบันทึกการแก้ไขโน้ต...' : 'กำลังบันทึกโน้ตลง Google Sheets...');
      const res = await NEXUS.API.call('notes_save', {
        id: isEdit ? editItem.id : '',
        title,
        content,
        category,
        color,
        tags: tagsRaw.split(',').map(t => t.trim()).filter(Boolean),
        pinned,
        visibility
      });

      if (res.item) {
        const idx = this._items.findIndex(x => x.id === res.item.id);
        if (idx >= 0) this._items[idx] = res.item;
        else this._items.unshift(res.item);
        this._sortItems();
        NEXUS.STATE.notesItems = this._items;
      }

      NEXUS.UI.closeModal();
      this.render();
      NEXUS.UI.toast(isEdit ? 'บันทึกการแก้ไขเรียบร้อยแล้ว' : 'บันทึกโน้ตใหม่เรียบร้อยแล้ว', 'success');
    } catch (err) {
      NEXUS.UI.toast(err.message || 'บันทึกโน้ตไม่สำเร็จ', 'error');
    } finally {
      NEXUS.UI.hideLoading();
    }
  },

  /* ==================== 6. Toggle Pin, Delete & Export ==================== */

  async _togglePin(item) {
    try {
      NEXUS.UI.showLoading('กำลังอัปเดตสถานะปักหมุด...');
      const nextPinned = !item.pinned;
      const res = await NEXUS.API.call('notes_toggle_pin', { id: item.id, pinned: nextPinned });
      item.pinned = nextPinned;
      if (res.updatedAt) item.updatedAt = res.updatedAt;
      this._sortItems();
      NEXUS.STATE.notesItems = this._items;
      if (NEXUS.STATE.activeTab === 'notes') this.render();
      NEXUS.UI.toast(nextPinned ? 'ปักหมุดโน้ตไว้ด้านบนแล้ว' : 'ยกเลิกปักหมุดแล้ว', 'success');
    } catch (err) {
      NEXUS.UI.toast(err.message || 'อัปเดตปักหมุดไม่สำเร็จ', 'error');
    } finally {
      NEXUS.UI.hideLoading();
    }
  },

  _confirmDelete(item) {
    const esc = NEXUS.UI.escapeHtml;
    const bodyHtml = `
      <p>ต้องการลบโน้ต <strong>"${esc(item.title || 'บันทึกไม่มีชื่อ')}"</strong> ออกจากสมุดโน้ตใช่หรือไม่?</p>
      <p class="text-xs text-muted" style="margin-top:6px;">ข้อมูลจะถูกลบออกจากแท็บ Smart_Notes ใน Google Sheets ถาวร</p>
    `;
    const footerHtml = `
      <button type="button" class="btn btn-outline" onclick="NEXUS.UI.closeModal()">ยกเลิก</button>
      <button type="button" id="btnNtConfirmDel" class="btn btn-maroon">
        <i data-lucide="trash-2"></i> ยืนยันการลบ
      </button>
    `;

    NEXUS.UI.openModal('ยืนยันการลบโน้ต', bodyHtml, footerHtml);

    const btn = document.getElementById('btnNtConfirmDel');
    if (btn) {
      btn.addEventListener('click', async () => {
        try {
          NEXUS.UI.showLoading('กำลังลบโน้ต...');
          await NEXUS.API.call('notes_delete', { id: item.id });
          this._items = this._items.filter(x => x.id !== item.id);
          NEXUS.STATE.notesItems = this._items;
          NEXUS.UI.closeModal();
          NEXUS.UI.closePreview();
          this.render();
          NEXUS.UI.toast('ลบโน้ตเรียบร้อยแล้ว', 'success');
        } catch (err) {
          NEXUS.UI.toast(err.message || 'ลบโน้ตไม่สำเร็จ', 'error');
        } finally {
          NEXUS.UI.hideLoading();
        }
      });
    }
  },

  _downloadNoteTxt(item) {
    const content = [
      item.title || 'บันทึกไม่มีชื่อ',
      `หมวดหมู่: ${item.category || 'ทั่วไป'} | อัปเดต: ${NEXUS.UI.formatDateTimeTH(item.updatedAt)}`,
      '----------------------------------------',
      item.content || ''
    ].join('\n');

    const blob = new Blob(['\uFEFF' + content], { type: 'text/plain;charset=utf-8;' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `${(item.title || 'note').replace(/[^\wก-๙-]+/g, '_').slice(0, 40)}.txt`;
    a.click();
    setTimeout(() => URL.revokeObjectURL(url), 1000);
    NEXUS.UI.toast('ดาวน์โหลดไฟล์โน้ต (.txt) เรียบร้อย', 'success');
  },

  /* ==================== 7. Event Binding & Helpers ==================== */

  _bindEvents(container) {
    const btnSync = container.querySelector('#btnNtSync');
    const btnRetry = container.querySelector('#btnNtRetry');
    const btnAdd = container.querySelector('#btnNtAdd');

    if (btnSync) btnSync.addEventListener('click', () => this.loadNotes(false));
    if (btnRetry) btnRetry.addEventListener('click', () => this.loadNotes(false));
    if (btnAdd) btnAdd.addEventListener('click', () => this.openEditorModal(null));

    const searchInput = container.querySelector('#ntSearchInput');
    if (searchInput) {
      searchInput.addEventListener('input', e => {
        this._searchQuery = String(e.target.value || '').trim();
        this._refreshCollectionOnly();
      });
    }

    container.querySelectorAll('[data-nt-scope]').forEach(btn => {
      btn.addEventListener('click', () => {
        this._filterScope = btn.getAttribute('data-nt-scope') || 'all';
        container.querySelectorAll('[data-nt-scope]').forEach(b => {
          b.classList.toggle('active', b.getAttribute('data-nt-scope') === this._filterScope);
        });
        this._refreshCollectionOnly();
      });
    });

    container.querySelectorAll('[data-nt-view]').forEach(btn => {
      btn.addEventListener('click', () => {
        this._viewMode = btn.getAttribute('data-nt-view') || 'grid';
        container.querySelectorAll('[data-nt-view]').forEach(b => {
          b.classList.toggle('active', b.getAttribute('data-nt-view') === this._viewMode);
        });
        this._refreshCollectionOnly();
      });
    });

    container.querySelectorAll('[data-nt-cat]').forEach(pill => {
      pill.addEventListener('click', () => {
        this._filterCategory = pill.getAttribute('data-nt-cat') || 'all';
        container.querySelectorAll('[data-nt-cat]').forEach(p => {
          p.classList.toggle('active', p.getAttribute('data-nt-cat') === this._filterCategory);
        });
        this._refreshCollectionOnly();
      });
    });
  },

  _bindCollectionEvents(scopeEl) {
    const btnReset = scopeEl.querySelector('#btnNtResetFilter');
    if (btnReset) {
      btnReset.addEventListener('click', () => {
        this._searchQuery = '';
        this._filterCategory = 'all';
        this._filterScope = 'all';
        this.render();
      });
    }

    const btnEmptyAdd = scopeEl.querySelector('#btnNtEmptyAdd');
    if (btnEmptyAdd) btnEmptyAdd.addEventListener('click', () => this.openEditorModal(null));

    scopeEl.querySelectorAll('[data-nt-open]').forEach(el => {
      el.addEventListener('click', () => {
        const item = this._findById(el.getAttribute('data-nt-open'));
        if (item) this.openNoteReader(item);
      });
    });

    scopeEl.querySelectorAll('[data-nt-copy]').forEach(btn => {
      btn.addEventListener('click', e => {
        e.stopPropagation();
        const item = this._findById(btn.getAttribute('data-nt-copy'));
        if (item) NEXUS.UI.copyText(`${item.title}\n\n${item.content || ''}`.trim(), 'คัดลอกเนื้อหาโน้ตแล้ว');
      });
    });

    scopeEl.querySelectorAll('[data-nt-pin]').forEach(btn => {
      btn.addEventListener('click', e => {
        e.stopPropagation();
        const item = this._findById(btn.getAttribute('data-nt-pin'));
        if (item) this._togglePin(item);
      });
    });

    scopeEl.querySelectorAll('[data-nt-edit]').forEach(btn => {
      btn.addEventListener('click', e => {
        e.stopPropagation();
        const item = this._findById(btn.getAttribute('data-nt-edit'));
        if (item) this.openEditorModal(item);
      });
    });

    scopeEl.querySelectorAll('[data-nt-del]').forEach(btn => {
      btn.addEventListener('click', e => {
        e.stopPropagation();
        const item = this._findById(btn.getAttribute('data-nt-del'));
        if (item) this._confirmDelete(item);
      });
    });
  },

  _getFilteredItems() {
    const q = this._searchQuery.toLowerCase();
    return this._items.filter(it => {
      if (this._filterCategory !== 'all' && (it.category || 'ทั่วไป') !== this._filterCategory) return false;
      if (this._filterScope === 'pinned' && !it.pinned) return false;
      if (this._filterScope === 'owner' && it.visibility === 'shared') return false;
      if (this._filterScope === 'shared' && it.visibility !== 'shared') return false;
      if (q) {
        const hay = [it.title, it.content, it.category, (it.tags || []).join(' '), it.ownerName].join(' ').toLowerCase();
        if (!hay.includes(q)) return false;
      }
      return true;
    });
  },

  _getAllCategories() {
    const set = new Set(this.DEFAULT_CATEGORIES);
    this._items.forEach(it => {
      if (it && it.category) set.add(it.category);
    });
    return Array.from(set);
  },

  _canManageNote(item) {
    const u = NEXUS.AUTH.getActiveUser();
    if (!u || !item) return false;
    if (!item.ownerId || item.ownerId === u.userId) return true;
    return u.rolePreset === 'admin' && item.visibility === 'shared';
  },

  _findById(id) {
    return this._items.find(x => x.id === id) || null;
  },

  _sortItems() {
    this._items.sort((a, b) => {
      if (Boolean(a.pinned) !== Boolean(b.pinned)) return a.pinned ? -1 : 1;
      return String(b.updatedAt || '').localeCompare(String(a.updatedAt || ''));
    });
  },

  _makeExcerpt(text, maxLen = 180) {
    const clean = String(text || '').trim();
    if (clean.length <= maxLen) return clean;
    return clean.slice(0, maxLen).trim() + '…';
  },

  _formatContentStats(text) {
    const s = String(text || '');
    const lines = s.trim() ? s.split(/\r?\n/).length : 0;
    return `${s.length.toLocaleString('th-TH')} ตัวอักษร • ${lines} บรรทัด`;
  }
};
