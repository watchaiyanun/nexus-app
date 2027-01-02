/**
 * js/04_mod_vault.js (v8.0 — Document Versioning + Shareable Bundle + Visual Preview Cards)
 * โมดูลคลังเอกสารและลิงก์ (Smart Vault)
 * เชื่อมต่อ API หลังบ้าน 03_Service_Vault.gs (v8.0):
 *   vault_list, vault_create, vault_update, vault_add_version, vault_restore_version,
 *   vault_delete, vault_fetch_meta, vault_bundle_create, vault_bundle_list, vault_bundle_revoke
 * - [ใหม่] Document Versioning (v1 -> v2 -> ล่าสุด): อัปโหลดไฟล์/ลิงก์ฉบับใหม่ทับไม่ลบของเดิม + ไทม์ไลน์ประวัติ + กู้คืนฉบับเก่า
 * - [ใหม่] Shareable Bundle: โหมดเลือกหลายรายการ (Multi-Select) มัดรวมแฟ้มส่งงานออก 1 ลิงก์/QR เดียว พร้อมจัดการ/ยกเลิกและคัดลอกส่ง LINE
 * - แสดงภาพตัวอย่างทันทีบนการ์ด: รูปภาพจริง, หน้าแรกไฟล์เอกสาร (PDF/Docs/Sheets), ภาพหน้าจอเว็บ + โลโก้เว็บจริง
 */
window.NEXUS = window.NEXUS || {};

NEXUS.MOD_VAULT = {
  _searchQuery: '',
  _filterCategory: 'all',
  _filterType: 'all', // 'all' | 'pinned' | 'file' | 'image' | 'link'
  _viewMode: 'grid',  // 'grid' | 'list'
  _selectedFile: null,

  // สถานะ Shareable Bundle (Multi-Select) & Versioning
  _selectMode: false,
  _selectedIds: [],
  _selectedVersionFile: null,
  _bundles: [],

  DEFAULT_CATEGORIES: [
    'เอกสารงานทั่วไป',
    'คำสั่ง / หนังสือราชการ',
    'รายงาน / สถิติ',
    'แบบฟอร์ม / เทมเพลต',
    'ลิงก์และแหล่งข้อมูล',
    'รูปภาพประกอบ'
  ],

  VERSION_NOTE_PRESETS: [
    'แก้ไขตามมติที่ประชุม',
    'ฉบับปรับปรุงเพิ่มเติม',
    'ฉบับตรวจทานแล้ว',
    'ฉบับลงนาม / Final'
  ],

  /* ==================== 0. Scoped CSS (v8.0 Versioning & Shareable Bundle) ==================== */

  _injectVaultV8StylesOnce() {
    if (document.getElementById('nxVaultV8Styles')) return;
    const style = document.createElement('style');
    style.id = 'nxVaultV8Styles';
    style.textContent = `
      /* Version Badge on Card Cover */
      .vt-cover-ver-badge {
        position: absolute;
        top: 8px;
        right: 8px;
        z-index: 4;
        display: inline-flex;
        align-items: center;
        gap: 3px;
        padding: 2px 8px;
        border-radius: 99px;
        font-size: 0.7rem;
        font-weight: 700;
        background: rgba(15, 37, 68, 0.88);
        color: #fde68a;
        border: 1px solid rgba(251, 191, 36, 0.55);
        backdrop-filter: blur(4px);
      }

      /* Multi-Select Card State */
      .vt-card-selectable {
        position: relative;
        user-select: none;
      }
      .vt-card-selected {
        outline: 2.5px solid #d97706 !important;
        outline-offset: -1px;
        box-shadow: 0 8px 22px rgba(217, 119, 6, 0.18) !important;
      }
      .vt-select-indicator {
        position: absolute;
        top: 10px;
        right: 10px;
        z-index: 6;
        width: 26px;
        height: 26px;
        border-radius: 99px;
        background: rgba(255, 255, 255, 0.94);
        border: 2px solid #94a3b8;
        display: inline-flex;
        align-items: center;
        justify-content: center;
        color: transparent;
        box-shadow: 0 2px 8px rgba(15, 23, 42, 0.16);
        transition: all 0.14s ease;
      }
      .vt-card-selected .vt-select-indicator {
        background: #d97706;
        border-color: #d97706;
        color: #ffffff;
      }
      .vt-select-indicator svg { width: 15px; height: 15px; }
      .vt-table-row-selected {
        background: rgba(217, 119, 6, 0.10) !important;
      }

      /* Floating Multi-Select Action Bar */
      .vt-bundle-floatbar {
        position: fixed;
        left: 50%;
        bottom: 20px;
        transform: translateX(-50%);
        z-index: 95;
        width: min(94vw, 760px);
        background: linear-gradient(135deg, #091733 0%, #0f2544 100%);
        color: #ffffff;
        border: 1px solid rgba(251, 191, 36, 0.45);
        border-radius: 16px;
        padding: 11px 14px;
        box-shadow: 0 16px 38px rgba(9, 23, 51, 0.36);
        display: flex;
        align-items: center;
        justify-content: space-between;
        gap: 10px;
        flex-wrap: wrap;
      }
      .vt-bundle-float-left {
        display: flex;
        align-items: center;
        gap: 8px;
        flex-wrap: wrap;
      }
      .vt-bundle-count-pill {
        display: inline-flex;
        align-items: center;
        gap: 5px;
        padding: 3px 10px;
        border-radius: 99px;
        background: rgba(217, 119, 6, 0.25);
        color: #fde68a;
        font-weight: 700;
        font-size: 0.82rem;
      }
      .vt-bundle-float-actions {
        display: flex;
        align-items: center;
        gap: 6px;
        flex-wrap: wrap;
      }
      .vt-float-ghost-btn {
        border: 1px solid rgba(255, 255, 255, 0.25);
        background: rgba(255, 255, 255, 0.08);
        color: #f8fafc;
        font-size: 0.78rem;
        font-weight: 600;
        padding: 6px 10px;
        border-radius: 9px;
        cursor: pointer;
        display: inline-flex;
        align-items: center;
        gap: 5px;
        transition: background 0.14s ease;
      }
      .vt-float-ghost-btn:hover:not(:disabled) { background: rgba(255, 255, 255, 0.18); }
      .vt-float-ghost-btn:disabled { opacity: 0.45; cursor: not-allowed; }
      .vt-float-ghost-btn svg { width: 14px; height: 14px; }

      /* Version History Timeline in Preview Drawer */
      .vt-ver-panel {
        margin-top: 14px;
        padding: 13px 15px;
        border-radius: var(--radius-md, 12px);
        background: var(--bg-surface, #ffffff);
        border: 1px solid var(--border-color, #e2e8f0);
        border-left: 4px solid var(--navy-700, #1e3a8a);
        display: flex;
        flex-direction: column;
        gap: 10px;
      }
      .vt-ver-timeline {
        display: flex;
        flex-direction: column;
        gap: 8px;
      }
      .vt-ver-row {
        display: flex;
        align-items: flex-start;
        justify-content: space-between;
        gap: 10px;
        padding: 10px 12px;
        border-radius: var(--radius-sm, 10px);
        background: var(--bg-subtle, #f8fafc);
        border: 1px solid var(--border-color, #e2e8f0);
      }
      .vt-ver-row.is-latest {
        border-color: rgba(217, 119, 6, 0.45);
        background: rgba(217, 119, 6, 0.06);
      }
      .vt-ver-left {
        display: flex;
        align-items: flex-start;
        gap: 10px;
        flex: 1;
        min-width: 0;
      }
      .vt-ver-num {
        min-width: 34px;
        height: 26px;
        padding: 0 7px;
        border-radius: 99px;
        background: var(--navy-800, #0f2544);
        color: #ffffff;
        font-size: 0.74rem;
        font-weight: 700;
        display: inline-flex;
        align-items: center;
        justify-content: center;
        flex-shrink: 0;
      }
      .vt-ver-row.is-latest .vt-ver-num {
        background: #d97706;
      }
      .vt-ver-note {
        font-size: 0.86rem;
        font-weight: 600;
        color: var(--text-primary, #0f172a);
        word-break: break-word;
      }
      .vt-ver-meta {
        font-size: 0.72rem;
        color: var(--text-muted, #64748b);
        margin-top: 2px;
      }
      .vt-ver-actions {
        display: flex;
        align-items: center;
        gap: 4px;
        flex-shrink: 0;
        flex-wrap: wrap;
      }

      /* Bundle Modal Items */
      .vt-bundle-sel-list {
        display: flex;
        flex-direction: column;
        gap: 6px;
        max-height: 185px;
        overflow-y: auto;
      }
      .vt-bundle-sel-row {
        display: flex;
        align-items: center;
        justify-content: space-between;
        gap: 8px;
        padding: 7px 10px;
        border-radius: var(--radius-sm, 9px);
        background: var(--bg-subtle, #f8fafc);
        border: 1px solid var(--border-color, #e2e8f0);
      }

      @media (max-width: 900px) {
        .vt-bundle-floatbar {
          bottom: 78px;
          padding: 10px 12px;
        }
      }
    `;
    document.head.appendChild(style);
  },

  /* ==================== 1. Render หลัก ==================== */

  render(container) {
    const el = container || document.getElementById('mainContent');
    if (!el) return;

    this._injectVaultV8StylesOnce();

    const esc = NEXUS.UI.escapeHtml;
    const isImp = NEXUS.AUTH.isImpersonating();
    const items = this._getItems();
    const categories = this._getAllCategories();
    const pinnedCount = items.filter(i => i.pinned).length;

    // ตัดรหัสที่ถูกลบไปแล้วออกจากรายการเลือก
    const validIdSet = new Set(items.map(i => i.id));
    this._selectedIds = this._selectedIds.filter(id => validIdSet.has(id));

    el.innerHTML = `
      <div class="section-header">
        <div class="section-title">
          <i data-lucide="folder-kanban"></i>
          <span>คลังเอกสารและลิงก์ (Smart Vault)</span>
          <span class="badge badge-navy" id="vtCountBadge">${items.length} รายการ</span>
          ${pinnedCount > 0 ? `<span class="badge badge-gold">ปักหมุด ${pinnedCount}</span>` : ''}
        </div>

        <div class="section-actions">
          <button type="button" id="btnVtToggleSelect" class="btn ${this._selectMode ? 'btn-gold' : 'btn-outline'} btn-sm" title="เลือกหลายรายการเพื่อมัดรวมแฟ้มส่งงาน 1 QR / ลิงก์เดียว">
            <i data-lucide="${this._selectMode ? 'check-square' : 'package-plus'}"></i>
            ${this._selectMode ? `เลือกอยู่ (${this._selectedIds.length})` : 'มัดรวมแฟ้ม'}
          </button>
          <button type="button" id="btnVtBundlesList" class="btn btn-outline btn-sm" title="จัดการชุดแฟ้มส่งงานที่เคยสร้างไว้">
            <i data-lucide="package"></i> แฟ้มที่แชร์
          </button>
          <button type="button" id="btnVtSync" class="btn btn-outline btn-sm" title="ดึงข้อมูลล่าสุดจาก Google Sheets">
            <i data-lucide="refresh-cw"></i> ซิงก์
          </button>
          <button type="button" id="btnVtManageCats" class="btn btn-outline btn-sm" ${isImp ? 'disabled' : ''}>
            <i data-lucide="tags"></i> หมวดหมู่
          </button>
          <button type="button" id="btnVtAdd" class="btn btn-primary btn-sm" ${isImp ? 'disabled' : ''}>
            <i data-lucide="plus"></i> เพิ่มไฟล์ / ลิงก์
          </button>
        </div>
      </div>

      ${this._selectMode ? `
        <div class="card" style="padding:10px 14px;margin-bottom:12px;border-left:4px solid var(--gold-500);background:var(--gold-50);display:flex;align-items:center;justify-content:space-between;gap:8px;flex-wrap:wrap;">
          <span class="text-xs" style="color:var(--gold-600);font-weight:600;display:inline-flex;align-items:center;gap:6px;">
            <i data-lucide="package-plus" style="width:15px;height:15px;"></i>
            โหมดมัดรวมแฟ้มส่งงาน (Shareable Bundle) — แตะการ์ดเอกสาร รูปภาพ หรือลิงก์ที่ต้องการรวมชุด แล้วกด "สร้างแฟ้ม &amp; QR" ด้านล่าง
          </span>
          <button type="button" id="btnVtExitSelectTop" class="btn btn-outline btn-sm" style="padding:3px 10px;font-size:0.75rem;">ออกจากโหมดเลือก</button>
        </div>
      ` : ''}

      <div class="card" style="padding:14px 16px;margin-bottom:16px;">
        <div class="vault-toolbar" style="margin-bottom:10px;">
          <div class="input-with-icon" style="flex:1;min-width:220px;">
            <i data-lucide="search"></i>
            <input
              type="search"
              id="vtSearchInput"
              class="form-control"
              value="${esc(this._searchQuery)}"
              placeholder="ค้นหาชื่อไฟล์, ลิงก์, หมวดหมู่, คำอธิบาย หรือแท็ก..."
            />
          </div>

          <div style="display:flex;gap:8px;flex-wrap:wrap;align-items:center;">
            <div class="tabs-bar">
              <button type="button" class="tab-btn ${this._filterType === 'all' ? 'active' : ''}" data-vt-type="all">ทั้งหมด</button>
              <button type="button" class="tab-btn ${this._filterType === 'pinned' ? 'active' : ''}" data-vt-type="pinned">ปักหมุด</button>
              <button type="button" class="tab-btn ${this._filterType === 'file' ? 'active' : ''}" data-vt-type="file">ไฟล์</button>
              <button type="button" class="tab-btn ${this._filterType === 'image' ? 'active' : ''}" data-vt-type="image">รูปภาพ</button>
              <button type="button" class="tab-btn ${this._filterType === 'link' ? 'active' : ''}" data-vt-type="link">ลิงก์</button>
            </div>

            <div class="tabs-bar">
              <button type="button" class="tab-btn ${this._viewMode === 'grid' ? 'active' : ''}" data-vt-view="grid" title="มุมมองการ์ด">
                <i data-lucide="layout-grid"></i>
              </button>
              <button type="button" class="tab-btn ${this._viewMode === 'list' ? 'active' : ''}" data-vt-view="list" title="มุมมองรายการ">
                <i data-lucide="list"></i>
              </button>
            </div>
          </div>
        </div>

        <div class="filter-pills" id="vtCatPills" style="margin-bottom:0;">
          <button type="button" class="filter-pill ${this._filterCategory === 'all' ? 'active' : ''}" data-vt-cat="all">
            ทุกหมวดหมู่ (${items.length})
          </button>
          ${categories.map(cat => {
            const count = items.filter(i => (i.category || 'ทั่วไป') === cat).length;
            return `
              <button type="button" class="filter-pill ${this._filterCategory === cat ? 'active' : ''}" data-vt-cat="${esc(cat)}">
                ${esc(cat)} (${count})
              </button>
            `;
          }).join('')}
        </div>
      </div>

      <div id="vtContentWrap" style="${this._selectMode ? 'padding-bottom:92px;' : ''}">${this._renderCollectionHtml()}</div>

      <div id="vtBundleFloatBarHost">
        ${this._selectMode ? this._renderFloatingSelectBarHtml(isImp) : ''}
      </div>
    `;

    this._bindEvents(el);
    this._bindCollectionEvents(el);
    this._bindFloatingSelectBarEvents(el);
    this._hydratePreviewMedia(el);
    if (window.lucide) window.lucide.createIcons({ nodes: [el] });
  },

  /* ==================== 2. Collection Rendering (Visual Preview Grid / List + Multi-Select + Version Badge) ==================== */

  _renderCollectionHtml() {
    const esc = NEXUS.UI.escapeHtml;
    const allItems = this._getItems();
    const filtered = this._getFilteredItems();
    const isImp = NEXUS.AUTH.isImpersonating();

    const badge = document.getElementById('vtCountBadge');
    if (badge) badge.textContent = filtered.length + ' รายการ';

    if (filtered.length === 0) {
      const hasFilter = Boolean(this._searchQuery || this._filterCategory !== 'all' || this._filterType !== 'all');
      return `
        <div class="empty-state">
          <i data-lucide="folder-kanban"></i>
          <h3 style="margin-bottom:6px;">
            ${allItems.length === 0 ? 'คลังเอกสารและลิงก์ยังว่างอยู่' : 'ไม่พบรายการที่ตรงกับเงื่อนไข'}
          </h3>
          <p class="text-sm text-muted" style="margin-bottom:16px;">
            ${allItems.length === 0
              ? 'อัปโหลดไฟล์ PDF / เอกสาร รูปภาพ หรือเก็บลิงก์สำคัญ รองรับเก็บประวัติเวอร์ชันและมัดรวมแฟ้มส่งงาน 1 QR'
              : 'ลองล้างตัวกรองหรือเปลี่ยนคำค้นหาใหม่อีกครั้ง'}
          </p>
          <div style="display:flex;justify-content:center;gap:8px;flex-wrap:wrap;">
            ${hasFilter ? `
              <button type="button" id="btnVtResetFilter" class="btn btn-outline btn-sm">
                <i data-lucide="rotate-ccw"></i> ล้างตัวกรอง
              </button>
            ` : ''}
            ${!isImp ? `
              <button type="button" id="btnVtEmptyAdd" class="btn btn-primary btn-sm">
                <i data-lucide="plus"></i> เพิ่มไฟล์ / ลิงก์แรก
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
          const tm = this._getDetailedTypeMeta(it);
          const tags = this._normalizeTags(it.tags);
          const verNum = this._getCurrentVersionNumber(it);
          const isSelected = this._selectMode && this._selectedIds.includes(it.id);

          return `
            <article
              class="vault-card card-interactive ${it.pinned ? 'is-pinned' : ''} ${this._selectMode ? 'vt-card-selectable' : ''} ${isSelected ? 'vt-card-selected' : ''}"
              data-vt-open="${esc(it.id)}"
              style="border-top:4px solid ${tm.color};"
            >
              ${this._selectMode ? `
                <span class="vt-select-indicator" aria-hidden="true">
                  <i data-lucide="check"></i>
                </span>
              ` : ''}

              ${this._renderCardCoverHtml(it, tm, esc, verNum)}

              <div class="vault-card-head">
                <div class="vault-type-icon" style="background:${tm.bg};color:${tm.color};">
                  <i data-lucide="${tm.icon}"></i>
                </div>
                <div style="flex:1;min-width:0;">
                  <div class="vault-card-title">${esc(it.title || 'ไม่มีชื่อ')}</div>
                  <div class="text-xs text-muted" style="margin-top:2px;display:flex;align-items:center;gap:5px;flex-wrap:wrap;">
                    <span>${esc(it.category || 'ทั่วไป')}</span>
                    ${verNum > 1 ? `<span class="badge badge-gold" style="font-size:0.65rem;">v${verNum}</span>` : ''}
                  </div>
                </div>
                ${!this._selectMode && !isImp ? `
                  <button
                    type="button"
                    class="btn-icon-sm"
                    data-vt-pin="${esc(it.id)}"
                    title="${it.pinned ? 'เลิกปักหมุด' : 'ปักหมุดไว้ด้านบน'}"
                    style="${it.pinned ? 'color:var(--gold-600);border-color:var(--gold-500);background:var(--gold-50);' : ''}"
                  >
                    <i data-lucide="pin"></i>
                  </button>
                ` : (it.pinned ? `<span class="badge badge-gold">ปักหมุด</span>` : '')}
              </div>

              ${it.summary ? `
                <p class="vault-card-summary">${esc(it.summary.length > 140 ? it.summary.slice(0, 140) + '…' : it.summary)}</p>
              ` : (it.url ? `
                <p class="vault-card-summary text-xs" style="font-family:monospace;word-break:break-all;">${esc(this._shortUrl(it.url))}</p>
              ` : '')}

              ${tags.length > 0 ? `
                <div class="tag-list">
                  ${tags.slice(0, 4).map(t => `<span class="tag-chip">#${esc(t)}</span>`).join('')}
                </div>
              ` : ''}

              <div class="vault-card-foot">
                <div style="display:flex;align-items:center;gap:6px;min-width:0;">
                  <span class="badge badge-muted">${esc(tm.label)}</span>
                  <span class="text-xs text-muted">${esc(NEXUS.UI.formatDateTH(it.updatedAt))}</span>
                </div>

                ${this._selectMode ? `
                  <span class="text-xs" style="font-weight:600;color:${isSelected ? '#d97706' : 'var(--text-muted)'};">
                    ${isSelected ? '✓ เลือกแล้ว' : 'แตะเพื่อเลือก'}
                  </span>
                ` : `
                  <div style="display:flex;align-items:center;gap:4px;">
                    ${!isImp ? `
                      <button type="button" class="btn-icon-sm" data-vt-addver="${esc(it.id)}" title="อัปโหลดฉบับใหม่ (เก็บประวัติเวอร์ชัน)">
                        <i data-lucide="history"></i>
                      </button>
                    ` : ''}
                    ${it.url ? `
                      <button type="button" class="btn-icon-sm" data-vt-copy="${esc(it.url)}" title="คัดลอกลิงก์">
                        <i data-lucide="copy"></i>
                      </button>
                      <button type="button" class="btn-icon-sm" data-vt-qr="${esc(it.url)}" title="เปิดใน QR ↔ Web Bridge">
                        <i data-lucide="qr-code"></i>
                      </button>
                    ` : ''}
                    ${!isImp ? `
                      <button type="button" class="btn-icon-sm" data-vt-edit="${esc(it.id)}" title="แก้ไข">
                        <i data-lucide="pencil"></i>
                      </button>
                      <button type="button" class="btn-icon-sm" data-vt-del="${esc(it.id)}" title="ลบ" style="color:var(--danger);">
                        <i data-lucide="trash-2"></i>
                      </button>
                    ` : ''}
                  </div>
                `}
              </div>
            </article>
          `;
        }).join('')}
      </div>
    `;
  },

  _renderCardCoverHtml(it, tm, esc, verNum) {
    const pv = this._resolveCoverMedia(it);
    const hasImg = Boolean(pv.imgUrl);

    return `
      <div class="nx-card-cover ${hasImg ? 'is-loading' : 'is-compact'}">
        <div class="nx-cover-fallback ${pv.lightFallback ? 'is-light' : ''}" style="--cover-accent:${tm.color};">
          <span class="nx-cover-brand-box">
            ${pv.faviconUrl ? `
              <img src="${esc(pv.faviconUrl)}" alt="" loading="lazy" referrerpolicy="no-referrer" data-nx-fav="1" />
            ` : ''}
            <i data-lucide="${tm.icon}" ${pv.faviconUrl ? 'data-nx-fav-fallback="1" style="display:none;"' : ''}></i>
          </span>
          <span class="nx-cover-host-chip">${esc(pv.fallbackText || it.category || tm.label)}</span>
        </div>

        ${hasImg ? `
          <img
            class="nx-cover-img ${pv.isPhoto ? 'is-photo' : ''}"
            src="${esc(pv.imgUrl)}"
            ${pv.altImgUrl ? `data-nx-alt-src="${esc(pv.altImgUrl)}"` : ''}
            alt="${esc(it.title || '')}"
            loading="lazy"
            referrerpolicy="no-referrer"
            data-nx-cover-img="1"
          />
        ` : ''}

        <div class="nx-cover-badge-left">
          <span class="nx-cover-pill ${tm.pillClass || ''}">
            <i data-lucide="${tm.icon}"></i> ${esc(tm.shortBadge || tm.label)}
          </span>
        </div>

        ${!this._selectMode && verNum > 1 ? `
          <span class="vt-cover-ver-badge" title="มีประวัติเวอร์ชันทั้งหมด ${verNum} ฉบับ">
            v${verNum}
          </span>
        ` : ''}

        ${pv.overlayHost ? `
          <div class="nx-cover-fav-overlay">
            ${pv.faviconUrl ? `<img src="${esc(pv.faviconUrl)}" alt="" loading="lazy" referrerpolicy="no-referrer" onerror="this.remove()" />` : ''}
            <span>${esc(pv.overlayHost)}</span>
          </div>
        ` : ''}
      </div>
    `;
  },

  _renderTableViewHtml(items, esc, isImp) {
    return `
      <div class="table-wrap">
        <table class="data-table">
          <thead>
            <tr>
              ${this._selectMode ? `<th style="width:42px;text-align:center;">เลือก</th>` : ''}
              <th>ชื่อรายการ</th>
              <th>ประเภท / เวอร์ชัน</th>
              <th>หมวดหมู่</th>
              <th>อัปเดตล่าสุด</th>
              <th style="text-align:right;">จัดการ</th>
            </tr>
          </thead>
          <tbody>
            ${items.map(it => {
              const tm = this._getDetailedTypeMeta(it);
              const pv = this._resolveCoverMedia(it, true);
              const thumbSrc = pv.imgUrl || pv.faviconUrl || '';
              const isFavOnly = !pv.imgUrl && Boolean(pv.faviconUrl);
              const verNum = this._getCurrentVersionNumber(it);
              const isSelected = this._selectMode && this._selectedIds.includes(it.id);

              return `
                <tr class="card-interactive ${isSelected ? 'vt-table-row-selected' : ''}" data-vt-open="${esc(it.id)}">
                  ${this._selectMode ? `
                    <td style="text-align:center;">
                      <input type="checkbox" ${isSelected ? 'checked' : ''} style="width:17px;height:17px;accent-color:#d97706;pointer-events:none;" />
                    </td>
                  ` : ''}
                  <td>
                    <div style="display:flex;align-items:center;gap:10px;min-width:200px;">
                      <span class="nx-row-thumb" style="background:${tm.bg};color:${tm.color};">
                        <i data-lucide="${tm.icon}"></i>
                        ${thumbSrc ? `
                          <img
                            src="${esc(thumbSrc)}"
                            ${pv.altImgUrl ? `data-nx-alt-src="${esc(pv.altImgUrl)}"` : ''}
                            alt=""
                            loading="lazy"
                            referrerpolicy="no-referrer"
                            data-nx-mini-img="1"
                            style="${isFavOnly ? 'object-fit:contain;padding:8px;background:#ffffff;' : (pv.isPhoto ? 'object-position:center center;' : 'object-position:center top;')}"
                          />
                        ` : ''}
                      </span>
                      <div style="min-width:0;">
                        <div style="font-weight:600;">${it.pinned ? '📌 ' : ''}${esc(it.title || 'ไม่มีชื่อ')}</div>
                        ${it.summary ? `<div class="text-xs text-muted" style="max-width:340px;white-space:nowrap;overflow:hidden;text-overflow:ellipsis;">${esc(it.summary)}</div>` : ''}
                      </div>
                    </div>
                  </td>
                  <td style="white-space:nowrap;">
                    <span class="badge badge-muted">${esc(tm.shortBadge || tm.label)}</span>
                    ${verNum > 1 ? `<span class="badge badge-gold" style="margin-left:4px;">v${verNum}</span>` : ''}
                  </td>
                  <td><span class="text-xs">${esc(it.category || 'ทั่วไป')}</span></td>
                  <td class="text-xs text-muted" style="white-space:nowrap;">${esc(NEXUS.UI.formatDateTH(it.updatedAt))}</td>
                  <td style="text-align:right;white-space:nowrap;">
                    ${this._selectMode ? `
                      <span class="text-xs" style="font-weight:600;color:${isSelected ? '#d97706' : 'var(--text-muted)'};">${isSelected ? 'เลือกแล้ว' : '-'}</span>
                    ` : `
                      <div style="display:inline-flex;gap:4px;">
                        ${!isImp ? `<button type="button" class="btn-icon-sm" data-vt-addver="${esc(it.id)}" title="อัปฉบับใหม่"><i data-lucide="history"></i></button>` : ''}
                        ${it.url ? `<button type="button" class="btn-icon-sm" data-vt-copy="${esc(it.url)}" title="คัดลอกลิงก์"><i data-lucide="copy"></i></button>` : ''}
                        ${!isImp ? `
                          <button type="button" class="btn-icon-sm" data-vt-pin="${esc(it.id)}" title="${it.pinned ? 'เลิกปักหมุด' : 'ปักหมุด'}"><i data-lucide="pin"></i></button>
                          <button type="button" class="btn-icon-sm" data-vt-edit="${esc(it.id)}" title="แก้ไข"><i data-lucide="pencil"></i></button>
                          <button type="button" class="btn-icon-sm" data-vt-del="${esc(it.id)}" title="ลบ" style="color:var(--danger);"><i data-lucide="trash-2"></i></button>
                        ` : ''}
                      </div>
                    `}
                  </td>
                </tr>
              `;
            }).join('')}
          </tbody>
        </table>
      </div>
    `;
  },

  _renderFloatingSelectBarHtml(isImp) {
    const cnt = this._selectedIds.length;
    return `
      <div class="vt-bundle-floatbar" id="vtBundleFloatBar">
        <div class="vt-bundle-float-left">
          <span class="vt-bundle-count-pill">
            <i data-lucide="package-check" style="width:15px;height:15px;"></i>
            เลือกแล้ว ${cnt} รายการ
          </span>
          <button type="button" id="btnVtSelectAllFiltered" class="vt-float-ghost-btn">เลือกทั้งหมดที่แสดง</button>
          ${cnt > 0 ? `<button type="button" id="btnVtClearSelected" class="vt-float-ghost-btn">ล้าง</button>` : ''}
        </div>

        <div class="vt-bundle-float-actions">
          <button type="button" id="btnVtCopyLineBundle" class="vt-float-ghost-btn" ${cnt === 0 ? 'disabled' : ''}>
            <i data-lucide="clipboard-list"></i> ก๊อปส่ง LINE
          </button>
          <button type="button" id="btnVtCreateBundle" class="btn btn-gold btn-sm" ${cnt === 0 || isImp ? 'disabled' : ''}>
            <i data-lucide="qr-code"></i> สร้างแฟ้ม &amp; QR (${cnt})
          </button>
        </div>
      </div>
    `;
  },

  _refreshCollectionOnly() {
    const wrap = document.getElementById('vtContentWrap');
    if (wrap) {
      wrap.innerHTML = this._renderCollectionHtml();
      this._bindCollectionEvents(wrap);
      this._hydratePreviewMedia(wrap);
      if (window.lucide) window.lucide.createIcons({ nodes: [wrap] });
    }

    const floatHost = document.getElementById('vtBundleFloatBarHost');
    if (floatHost && this._selectMode) {
      floatHost.innerHTML = this._renderFloatingSelectBarHtml(NEXUS.AUTH.isImpersonating());
      this._bindFloatingSelectBarEvents(floatHost);
      if (window.lucide) window.lucide.createIcons({ nodes: [floatHost] });
    }

    const topBtn = document.getElementById('btnVtToggleSelect');
    if (topBtn && this._selectMode) {
      topBtn.innerHTML = `<i data-lucide="check-square"></i> เลือกอยู่ (${this._selectedIds.length})`;
      if (window.lucide) window.lucide.createIcons({ nodes: [topBtn] });
    }
  },

  _hydratePreviewMedia(scope) {
    if (!scope) return;

    scope.querySelectorAll('img[data-nx-cover-img]').forEach(img => {
      const cover = img.closest('.nx-card-cover');
      const finishFail = () => {
        const alt = img.getAttribute('data-nx-alt-src');
        if (alt) {
          img.removeAttribute('data-nx-alt-src');
          img.src = alt;
          return;
        }
        img.remove();
        if (cover) cover.classList.remove('is-loading');
      };

      const finishOk = () => {
        if (img.naturalWidth > 20 && img.naturalHeight > 20) {
          img.classList.add('is-loaded');
          if (cover) cover.classList.remove('is-loading');
        } else {
          finishFail();
        }
      };

      if (img.complete) {
        if (img.naturalWidth > 0) finishOk();
        else finishFail();
      } else {
        img.addEventListener('load', finishOk);
        img.addEventListener('error', finishFail);
      }
    });

    scope.querySelectorAll('img[data-nx-mini-img]').forEach(img => {
      const finishFail = () => {
        const alt = img.getAttribute('data-nx-alt-src');
        if (alt) {
          img.removeAttribute('data-nx-alt-src');
          img.src = alt;
          return;
        }
        img.remove();
      };
      const finishOk = () => {
        if (img.naturalWidth > 1 && img.naturalHeight > 1) img.classList.add('is-loaded');
        else finishFail();
      };
      if (img.complete) {
        if (img.naturalWidth > 0) finishOk();
        else finishFail();
      } else {
        img.addEventListener('load', finishOk);
        img.addEventListener('error', finishFail);
      }
    });

    scope.querySelectorAll('img[data-nx-fav]').forEach(img => {
      const swapToIcon = () => {
        const box = img.closest('.nx-cover-brand-box');
        img.remove();
        if (box) {
          const ico = box.querySelector('[data-nx-fav-fallback]');
          if (ico) ico.style.display = '';
        }
      };
      if (img.complete) {
        if (img.naturalWidth <= 1) swapToIcon();
      } else {
        img.addEventListener('error', swapToIcon, { once: true });
      }
    });
  },

  /* ==================== 3. Preview Drawer + Document Versioning Timeline ==================== */

  openItemPreview(item) {
    if (!item) return;
    this._injectVaultV8StylesOnce();

    const esc = NEXUS.UI.escapeHtml;
    const isImp = NEXUS.AUTH.isImpersonating();
    const tm = this._getDetailedTypeMeta(item);
    const tags = this._normalizeTags(item.tags);
    const previewUrl = this._buildEmbedPreviewUrl(item);
    const directImgUrl = this._buildDirectImageUrl(item);
    const versions = this._getItemVersions(item);
    const curVer = this._getCurrentVersionNumber(item);

    const toolbarHtml = `
      ${item.url ? `
        <a href="${(NEXUS.UI && NEXUS.UI.safeUrl ? NEXUS.UI.safeUrl(item.url) : '#')}" target="_blank" rel="noopener noreferrer" class="btn btn-primary btn-sm">
          <i data-lucide="external-link"></i> เปิดต้นฉบับ
        </a>
        <button type="button" id="vtPvCopy" class="btn btn-outline btn-sm">
          <i data-lucide="copy"></i> คัดลอกลิงก์
        </button>
        <button type="button" id="vtPvQr" class="btn btn-outline btn-sm">
          <i data-lucide="qr-code"></i> QR Bridge
        </button>
      ` : ''}
      ${!isImp ? `
        <button type="button" id="vtPvAddVer" class="btn btn-gold btn-sm">
          <i data-lucide="upload-cloud"></i> อัปฉบับใหม่ (v${curVer + 1})
        </button>
      ` : ''}
      ${item.type === 'note' && NEXUS.RBAC.canAccessApp('notes') && NEXUS.MOD_NOTES && !isImp ? `
        <button type="button" id="vtPvMoveToNotes" class="btn btn-outline btn-sm">
          <i data-lucide="notebook-pen"></i> ส่งไปสมุดโน้ต
        </button>
      ` : ''}
      ${!isImp ? `
        <button type="button" id="vtPvEdit" class="btn btn-outline btn-sm">
          <i data-lucide="pencil"></i> แก้ไข
        </button>
        <button type="button" id="vtPvDel" class="btn btn-danger btn-sm">
          <i data-lucide="trash-2"></i> ลบ
        </button>
      ` : ''}
    `;

    let visualHtml = '';
    if (item.type === 'image' && directImgUrl) {
      visualHtml = `
        <div style="text-align:center;background:var(--bg-subtle);padding:12px;border-radius:var(--radius-md);border:1px solid var(--border-color);">
          <img
            id="vtPvImageEl"
            src="${esc(directImgUrl)}"
            alt="${esc(item.title)}"
            style="max-height:52vh;max-width:100%;border-radius:var(--radius-sm);cursor:zoom-in;"
          />
          <div class="text-xs text-muted" style="margin-top:6px;">คลิกที่รูปภาพเพื่อขยายเต็มจอ</div>
        </div>
      `;
    } else if (previewUrl) {
      visualHtml = `
        <div style="border-radius:var(--radius-md);overflow:hidden;border:1px solid var(--border-color);background:#ffffff;">
          <iframe src="${esc(previewUrl)}" style="width:100%;height:52vh;border:none;display:block;" allow="autoplay"></iframe>
        </div>
      `;
    }

    const bodyHtml = `
      ${visualHtml}
      <div class="reader-card" style="background:var(--bg-surface);">
        <div style="display:flex;align-items:center;gap:6px;flex-wrap:wrap;padding-bottom:8px;border-bottom:1px solid var(--border-color);">
          <span class="badge badge-navy">${esc(tm.label)}</span>
          <span class="badge badge-muted">${esc(item.category || 'ทั่วไป')}</span>
          <span class="badge badge-gold">v${curVer} (${versions.length} ฉบับ)</span>
          ${item.pinned ? `<span class="badge badge-gold">ปักหมุด</span>` : ''}
        </div>

        ${item.summary ? `
          <div class="font-doc" style="font-size:1rem;line-height:1.68;white-space:pre-wrap;word-break:break-word;">${esc(item.summary)}</div>
        ` : ''}

        ${item.url ? `
          <div style="padding:8px 10px;border-radius:var(--radius-sm);background:var(--bg-subtle);border:1px solid var(--border-color);font-size:0.78rem;font-family:monospace;word-break:break-all;color:var(--text-secondary);">
            ${esc(item.url)}
          </div>
        ` : ''}

        ${tags.length > 0 ? `
          <div class="tag-list">
            ${tags.map(t => `<span class="tag-chip">#${esc(t)}</span>`).join('')}
          </div>
        ` : ''}
      </div>

      <!-- [ใหม่] ไทม์ไลน์ประวัติเวอร์ชัน (Document Versioning) -->
      ${this._renderVersionTimelineHtml(item, versions, isImp)}
    `;

    NEXUS.UI.openPreview(
      item.title || 'ไม่มีชื่อ',
      `${item.category || 'ทั่วไป'} • เวอร์ชันล่าสุด v${curVer} • อัปเดต ${NEXUS.UI.formatDateTimeTH(item.updatedAt)}`,
      bodyHtml,
      toolbarHtml
    );

    const imgEl = document.getElementById('vtPvImageEl');
    if (imgEl) imgEl.addEventListener('click', () => NEXUS.UI.openLightbox(directImgUrl, item.title));

    const btnCopy = document.getElementById('vtPvCopy');
    if (btnCopy) btnCopy.addEventListener('click', () => NEXUS.UI.copyText(item.url, 'คัดลอกลิงก์แล้ว'));

    const btnQr = document.getElementById('vtPvQr');
    if (btnQr) {
      btnQr.addEventListener('click', () => {
        if (NEXUS.MOD_QR_BRIDGE) NEXUS.MOD_QR_BRIDGE.open({ url: item.url, autoCamera: false });
      });
    }

    const btnAddVer = document.getElementById('vtPvAddVer');
    const btnAddVerInline = document.getElementById('vtVerPanelAddBtn');
    [btnAddVer, btnAddVerInline].forEach(b => {
      if (b) b.addEventListener('click', () => this.openAddVersionModal(item));
    });

    const btnMove = document.getElementById('vtPvMoveToNotes');
    if (btnMove) {
      btnMove.addEventListener('click', () => {
        NEXUS.UI.closePreview();
        NEXUS.APP.navigate('notes');
        setTimeout(() => {
          if (NEXUS.MOD_NOTES && typeof NEXUS.MOD_NOTES.openEditorModal === 'function') {
            NEXUS.MOD_NOTES.openEditorModal(null, {
              prefillTitle: item.title || '',
              prefillContent: item.summary || ''
            });
          }
        }, 80);
      });
    }

    const btnEdit = document.getElementById('vtPvEdit');
    if (btnEdit) {
      btnEdit.addEventListener('click', () => {
        NEXUS.UI.closePreview();
        this.openFormModal(item);
      });
    }

    const btnDel = document.getElementById('vtPvDel');
    if (btnDel) btnDel.addEventListener('click', () => this._confirmDelete(item));

    // ผูกปุ่มกู้คืนเวอร์ชันเก่าในไทม์ไลน์
    document.querySelectorAll('#previewDrawerBody [data-vt-restore-ver]').forEach(btn => {
      btn.addEventListener('click', () => {
        const verNum = Number(btn.getAttribute('data-vt-restore-ver') || 0);
        if (verNum) this._restoreVersion(item, verNum);
      });
    });
  },

  _renderVersionTimelineHtml(item, versions, isImp) {
    const esc = NEXUS.UI.escapeHtml;
    const revList = [...versions].reverse(); // ล่าสุดอยู่บนสุด
    const latestVerNum = revList.length > 0 ? revList[0].version : 1;

    return `
      <section class="vt-ver-panel">
        <div style="display:flex;align-items:center;justify-content:space-between;gap:8px;flex-wrap:wrap;">
          <div style="display:flex;align-items:center;gap:7px;">
            <i data-lucide="history" style="width:17px;height:17px;color:var(--navy-700);"></i>
            <strong class="text-sm">ประวัติเวอร์ชันเอกสาร (${versions.length} ฉบับ)</strong>
          </div>
          ${!isImp ? `
            <button type="button" id="vtVerPanelAddBtn" class="btn btn-outline btn-sm" style="font-size:0.75rem;padding:4px 10px;">
              <i data-lucide="plus"></i> อัปฉบับใหม่
            </button>
          ` : ''}
        </div>

        <div class="vt-ver-timeline">
          ${revList.map((v, idx) => {
            const isLatest = idx === 0 && v.version === latestVerNum;
            const openHref = v.previewUrl || v.url || '';
            const dlHref = v.driveFileId ? (v.downloadUrl || `https://drive.google.com/uc?export=download&id=${encodeURIComponent(v.driveFileId)}`) : '';

            return `
              <div class="vt-ver-row ${isLatest ? 'is-latest' : ''}">
                <div class="vt-ver-left">
                  <span class="vt-ver-num">v${v.version}</span>
                  <div style="min-width:0;flex:1;">
                    <div class="vt-ver-note">
                      ${esc(v.note || `ฉบับ v${v.version}`)}
                      ${isLatest ? `<span class="badge badge-gold" style="font-size:0.65rem;margin-left:5px;">ล่าสุด</span>` : ''}
                    </div>
                    <div class="vt-ver-meta">
                      ${v.fileName && v.fileName !== item.title ? `${esc(v.fileName)} • ` : ''}
                      ${esc(NEXUS.UI.formatDateTimeTH(v.updatedAt))}
                      ${v.updatedBy ? ` • โดย ${esc(v.updatedBy)}` : ''}
                    </div>
                  </div>
                </div>

                <div class="vt-ver-actions">
                  ${openHref ? `
                    <a href="${(NEXUS.UI && NEXUS.UI.safeUrl ? NEXUS.UI.safeUrl(openHref) : '#')}" target="_blank" rel="noopener noreferrer" class="btn-icon-sm" title="เปิดดูฉบับ v${v.version}">
                      <i data-lucide="external-link"></i>
                    </a>
                  ` : ''}
                  ${dlHref ? `
                    <a href="${(NEXUS.UI && NEXUS.UI.safeUrl ? NEXUS.UI.safeUrl(dlHref) : '#')}" target="_blank" rel="noopener noreferrer" class="btn-icon-sm" title="ดาวน์โหลดฉบับ v${v.version}">
                      <i data-lucide="download"></i>
                    </a>
                  ` : ''}
                  ${!isLatest && !isImp ? `
                    <button type="button" class="btn btn-outline btn-sm" data-vt-restore-ver="${v.version}" style="font-size:0.72rem;padding:4px 8px;" title="กู้คืนฉบับ v${v.version} กลับมาเป็นเวอร์ชันล่าสุด">
                      <i data-lucide="rotate-ccw"></i> กู้คืน
                    </button>
                  ` : ''}
                </div>
              </div>
            `;
          }).join('')}
        </div>
      </section>
    `;
  },

  /* ==================== 3.1 Modal อัปโหลดฉบับใหม่ (Add Version) & กู้คืนเวอร์ชัน ==================== */

  openAddVersionModal(item) {
    if (!item || NEXUS.AUTH.isImpersonating()) return;
    const esc = NEXUS.UI.escapeHtml;
    const curVer = this._getCurrentVersionNumber(item);
    const nextVer = curVer + 1;
    const initMode = item.type === 'link' ? 'link' : 'upload';
    this._selectedVersionFile = null;

    const bodyHtml = `
      <form id="vtAddVerForm" class="auth-form">
        <div style="padding:10px 12px;border-radius:var(--radius-sm);background:var(--bg-subtle);border:1px solid var(--border-color);display:flex;align-items:center;justify-content:space-between;gap:8px;flex-wrap:wrap;">
          <div style="min-width:0;">
            <div class="text-xs text-muted">เอกสารต้นทาง (ฉบับเดิม v${curVer} จะถูกเก็บไว้ในประวัติ ไม่ถูกลบ)</div>
            <div style="font-weight:700;font-size:0.92rem;">${esc(item.title)}</div>
          </div>
          <span class="badge badge-gold">v${curVer} → v${nextVer}</span>
        </div>

        <div class="tabs-bar" id="vtVerModeTabs" style="width:100%;">
          <button type="button" class="tab-btn ${initMode === 'upload' ? 'active' : ''}" data-vvm="upload" style="flex:1;justify-content:center;">
            <i data-lucide="file-up"></i> อัปโหลดไฟล์ฉบับใหม่
          </button>
          <button type="button" class="tab-btn ${initMode === 'link' ? 'active' : ''}" data-vvm="link" style="flex:1;justify-content:center;">
            <i data-lucide="link-2"></i> อัปเดตลิงก์ฉบับใหม่
          </button>
        </div>
        <input type="hidden" id="vtVerMode" value="${initMode}" />

        <div id="vtVerUploadWrap" class="${initMode === 'upload' ? '' : 'hidden'}">
          <div class="dropzone" id="vtVerDropzone" style="padding:16px;">
            <i data-lucide="upload-cloud"></i>
            <div style="font-weight:600;font-size:0.9rem;" id="vtVerFileLabel">
              คลิกเลือกไฟล์ฉบับใหม่ (v${nextVer}) หรือลากมาวางที่นี่
            </div>
            <div class="text-xs text-muted" style="margin-top:4px;">รองรับ PDF, รูปภาพ, Word, Excel, ZIP (สูงสุด 15 MB)</div>
            <input type="file" id="vtVerFileInput" class="hidden" />
          </div>
        </div>

        <div id="vtVerLinkWrap" class="${initMode === 'link' ? '' : 'hidden'}">
          <div class="form-group">
            <label for="vtVerUrl">ลิงก์ URL ฉบับใหม่ (v${nextVer})</label>
            <input type="url" id="vtVerUrl" class="form-control" value="${initMode === 'link' ? esc(item.url || '') : ''}" placeholder="https://..." />
          </div>
        </div>

        <div class="form-group">
          <label for="vtVerNote">หมายเหตุการแก้ไข (Version Note)</label>
          <input type="text" id="vtVerNote" placeholder="เช่น แก้ไขตามมติที่ประชุม / ฉบับลงนาม" />
          <div style="display:flex;flex-wrap:wrap;gap:5px;margin-top:6px;">
            ${this.VERSION_NOTE_PRESETS.map(p => `
              <button type="button" class="spotlight-chip" data-vt-ver-preset="${esc(p)}">${esc(p)}</button>
            `).join('')}
          </div>
        </div>
      </form>
    `;

    const footerHtml = `
      <button type="button" class="btn btn-outline" onclick="NEXUS.UI.closeModal()">ยกเลิก</button>
      <button type="button" id="btnVtSaveVersion" class="btn btn-primary">
        <i data-lucide="save"></i> บันทึกเป็นฉบับ v${nextVer}
      </button>
    `;

    NEXUS.UI.openModal(`อัปเดตเวอร์ชันเอกสาร (v${nextVer})`, bodyHtml, footerHtml);

    const modeInp = document.getElementById('vtVerMode');
    const upWrap = document.getElementById('vtVerUploadWrap');
    const lkWrap = document.getElementById('vtVerLinkWrap');
    const dz = document.getElementById('vtVerDropzone');
    const fInp = document.getElementById('vtVerFileInput');
    const fLbl = document.getElementById('vtVerFileLabel');
    const noteInp = document.getElementById('vtVerNote');

    document.querySelectorAll('#vtVerModeTabs [data-vvm]').forEach(btn => {
      btn.addEventListener('click', () => {
        const m = btn.getAttribute('data-vvm') || 'upload';
        if (modeInp) modeInp.value = m;
        document.querySelectorAll('#vtVerModeTabs [data-vvm]').forEach(b => {
          b.classList.toggle('active', b.getAttribute('data-vvm') === m);
        });
        if (upWrap) upWrap.classList.toggle('hidden', m !== 'upload');
        if (lkWrap) lkWrap.classList.toggle('hidden', m !== 'link');
      });
    });

    document.querySelectorAll('#globalModalBody [data-vt-ver-preset]').forEach(btn => {
      btn.addEventListener('click', () => {
        if (noteInp) noteInp.value = btn.getAttribute('data-vt-ver-preset') || '';
      });
    });

    const pickFile = (file) => {
      if (!file) return;
      const mb = file.size / (1024 * 1024);
      if (mb > 15) return NEXUS.UI.toast(`ไฟล์ขนาด ${mb.toFixed(1)} MB เกินขีดจำกัด 15 MB`, 'error');
      this._selectedVersionFile = file;
      if (fLbl) fLbl.textContent = `เลือกไฟล์แล้ว: ${file.name} (${NEXUS.UI.formatBytes(file.size)})`;
    };

    if (dz && fInp) {
      dz.addEventListener('click', () => fInp.click());
      fInp.addEventListener('change', (e) => {
        if (e.target.files && e.target.files[0]) pickFile(e.target.files[0]);
      });
      dz.addEventListener('dragover', (e) => { e.preventDefault(); dz.classList.add('dragover'); });
      dz.addEventListener('dragleave', () => dz.classList.remove('dragover'));
      dz.addEventListener('drop', (e) => {
        e.preventDefault();
        dz.classList.remove('dragover');
        if (e.dataTransfer.files && e.dataTransfer.files[0]) pickFile(e.dataTransfer.files[0]);
      });
    }

    const btnSave = document.getElementById('btnVtSaveVersion');
    if (btnSave) {
      btnSave.addEventListener('click', async () => {
        const mode = (modeInp && modeInp.value) || 'upload';
        const versionNote = (noteInp && noteInp.value ? noteInp.value.trim() : '') || `ฉบับแก้ไข v${nextVer}`;
        const payload = { id: item.id, versionNote };

        if (mode === 'upload') {
          if (!this._selectedVersionFile) {
            return NEXUS.UI.toast('กรุณาเลือกไฟล์ฉบับใหม่ก่อนบันทึก', 'warning');
          }
          try {
            NEXUS.UI.showLoading(`กำลังอัปโหลดไฟล์ฉบับ v${nextVer} ขึ้น Google Drive...`);
            const rawB64 = await NEXUS.UI.readFileAsBase64(this._selectedVersionFile);
            const cleanB64 = String(rawB64 || '').replace(/^data:[^;]+;base64,/, '');
            payload.file = {
              name: this._selectedVersionFile.name,
              fileName: this._selectedVersionFile.name,
              mimeType: this._selectedVersionFile.type || 'application/octet-stream',
              base64: cleanB64,
              base64Data: cleanB64
            };
          } catch (err) {
            NEXUS.UI.hideLoading();
            return NEXUS.UI.toast(err.message || 'อ่านไฟล์ไม่สำเร็จ', 'error');
          }
        } else {
          const nextUrl = ((document.getElementById('vtVerUrl') || {}).value || '').trim();
          if (!/^https?:\/\//i.test(nextUrl)) {
            return NEXUS.UI.toast('กรุณาระบุลิงก์ที่ขึ้นต้นด้วย http:// หรือ https://', 'warning');
          }
          payload.url = nextUrl;
          NEXUS.UI.showLoading(`กำลังบันทึกลิงก์ฉบับ v${nextVer}...`);
        }

        try {
          const res = await NEXUS.API.call('vault_add_version', payload);
          if (res && res.item) {
            this._upsertLocalVaultItem(res.item);
            this._selectedVersionFile = null;
            NEXUS.UI.closeModal();
            this.render();
            this.openItemPreview(res.item);
            NEXUS.UI.toast(`อัปเดตเป็นฉบับ v${this._getCurrentVersionNumber(res.item)} เรียบร้อยแล้ว`, 'success');
          }
        } catch (err) {
          NEXUS.UI.toast(err.message || 'อัปเดตเวอร์ชันไม่สำเร็จ', 'error');
        } finally {
          NEXUS.UI.hideLoading();
        }
      });
    }
  },

  async _restoreVersion(item, verNum) {
    if (!item || !verNum) return;
    if (!window.confirm(`ต้องการกู้คืนฉบับ v${verNum} ของ "${item.title}" กลับมาเป็นเวอร์ชันล่าสุดใช่หรือไม่?`)) return;

    try {
      NEXUS.UI.showLoading(`กำลังกู้คืนฉบับ v${verNum}...`);
      const res = await NEXUS.API.call('vault_restore_version', {
        id: item.id,
        version: verNum,
        versionNote: `กู้คืนจาก v${verNum}`
      });
      if (res && res.item) {
        this._upsertLocalVaultItem(res.item);
        this.render();
        this.openItemPreview(res.item);
        NEXUS.UI.toast(`กู้คืนฉบับ v${verNum} เป็นเวอร์ชันล่าสุด (v${this._getCurrentVersionNumber(res.item)}) แล้ว`, 'success');
      }
    } catch (err) {
      NEXUS.UI.toast(err.message || 'กู้คืนเวอร์ชันไม่สำเร็จ', 'error');
    } finally {
      NEXUS.UI.hideLoading();
    }
  },

  /* ==================== 3.2 Shareable Bundle (สร้างแฟ้ม, แสดง QR, จัดการแฟ้มที่แชร์) ==================== */

  openCreateBundleModal() {
    if (NEXUS.AUTH.isImpersonating()) {
      return NEXUS.UI.toast('กรุณาออกจากโหมดจำลองมุมมองก่อนสร้างแฟ้มส่งงาน', 'error');
    }
    const esc = NEXUS.UI.escapeHtml;
    const selectedItems = this._selectedIds.map(id => this._findById(id)).filter(Boolean);
    if (selectedItems.length === 0) {
      return NEXUS.UI.toast('กรุณาเลือกเอกสารหรือลิงก์อย่างน้อย 1 รายการ', 'warning');
    }

    const now = new Date();
    const defaultTitle = `ชุดเอกสารส่งงาน (${now.getDate()} ${['ม.ค.','ก.พ.','มี.ค.','เม.ย.','พ.ค.','มิ.ย.','ก.ค.','ส.ค.','ก.ย.','ต.ค.','พ.ย.','ธ.ค.'][now.getMonth()]} ${now.getFullYear() + 543})`;

    const bodyHtml = `
      <form id="vtBundleCreateForm" class="auth-form">
        <div class="form-row">
          <div class="form-group">
            <label for="vbTitle">ชื่อชุดแฟ้มส่งงาน <span style="color:var(--danger);">*</span></label>
            <input type="text" id="vbTitle" value="${esc(defaultTitle)}" placeholder="เช่น แฟ้มประกอบการประชุมคณะทำงาน" required />
          </div>
          <div class="form-group">
            <label for="vbTtlDays">อายุการใช้งานลิงก์</label>
            <select id="vbTtlDays">
              <option value="0">ไม่กำหนดวันหมดอายุ (ยกเลิกเองได้)</option>
              <option value="1">1 วัน (24 ชั่วโมง)</option>
              <option value="7" selected>7 วัน (แนะนำ)</option>
              <option value="30">30 วัน</option>
            </select>
          </div>
        </div>

        <div class="form-group">
          <label for="vbDesc">ข้อความถึงผู้รับ / คำอธิบายชุดเอกสาร (เว้นว่างได้)</label>
          <textarea id="vbDesc" rows="2" placeholder="เช่น รวมไฟล์คำสั่ง รายงานสรุป และแบบฟอร์มสำหรับเตรียมประชุม..."></textarea>
        </div>

        <div>
          <div style="display:flex;align-items:center;justify-content:space-between;margin-bottom:6px;">
            <strong class="text-xs text-muted">รายการที่จะรวมในแฟ้มนี้ (<span id="vbItemCount">${selectedItems.length}</span> รายการ)</strong>
          </div>
          <div id="vbItemsHost" class="vt-bundle-sel-list"></div>
        </div>
      </form>
    `;

    const footerHtml = `
      <button type="button" class="btn btn-outline" onclick="NEXUS.UI.closeModal()">ยกเลิก</button>
      <button type="button" id="btnVbSubmit" class="btn btn-primary">
        <i data-lucide="qr-code"></i> สร้างลิงก์แฟ้มส่งงาน &amp; QR Code
      </button>
    `;

    NEXUS.UI.openModal('มัดรวมแฟ้มส่งงาน (Shareable Bundle)', bodyHtml, footerHtml, { large: true });

    let workingIds = [...this._selectedIds];

    const renderSelectedList = () => {
      const host = document.getElementById('vbItemsHost');
      const cntEl = document.getElementById('vbItemCount');
      const btnSub = document.getElementById('btnVbSubmit');
      if (cntEl) cntEl.textContent = String(workingIds.length);
      if (btnSub) btnSub.disabled = workingIds.length === 0;
      if (!host) return;

      const list = workingIds.map(id => this._findById(id)).filter(Boolean);
      host.innerHTML = list.map((it, idx) => `
        <div class="vt-bundle-sel-row">
          <div style="display:flex;align-items:center;gap:8px;min-width:0;flex:1;">
            <span class="badge badge-navy">${idx + 1}</span>
            <div style="min-width:0;">
              <div style="font-weight:600;font-size:0.84rem;white-space:nowrap;overflow:hidden;text-overflow:ellipsis;">${esc(it.title)}</div>
              <div class="text-xs text-muted">${esc(it.category || 'ทั่วไป')}</div>
            </div>
          </div>
          <div style="display:flex;gap:3px;flex-shrink:0;">
            <button type="button" class="btn-icon-sm" data-vb-up="${idx}" ${idx === 0 ? 'disabled' : ''}><i data-lucide="chevron-up"></i></button>
            <button type="button" class="btn-icon-sm" data-vb-down="${idx}" ${idx === list.length - 1 ? 'disabled' : ''}><i data-lucide="chevron-down"></i></button>
            <button type="button" class="btn-icon-sm" data-vb-rm="${idx}" style="color:var(--danger);"><i data-lucide="x"></i></button>
          </div>
        </div>
      `).join('');

      host.querySelectorAll('[data-vb-up]').forEach(b => {
        b.addEventListener('click', () => {
          const i = Number(b.getAttribute('data-vb-up'));
          if (i > 0) { [workingIds[i - 1], workingIds[i]] = [workingIds[i], workingIds[i - 1]]; renderSelectedList(); }
        });
      });
      host.querySelectorAll('[data-vb-down]').forEach(b => {
        b.addEventListener('click', () => {
          const i = Number(b.getAttribute('data-vb-down'));
          if (i < workingIds.length - 1) { [workingIds[i], workingIds[i + 1]] = [workingIds[i + 1], workingIds[i]]; renderSelectedList(); }
        });
      });
      host.querySelectorAll('[data-vb-rm]').forEach(b => {
        b.addEventListener('click', () => {
          workingIds.splice(Number(b.getAttribute('data-vb-rm')), 1);
          renderSelectedList();
        });
      });
      if (window.lucide) window.lucide.createIcons({ nodes: [host] });
    };

    renderSelectedList();

    const btnSub = document.getElementById('btnVbSubmit');
    if (btnSub) {
      btnSub.addEventListener('click', async () => {
        const title = ((document.getElementById('vbTitle') || {}).value || '').trim();
        const description = ((document.getElementById('vbDesc') || {}).value || '').trim();
        const ttlDays = Number((document.getElementById('vbTtlDays') || {}).value || 0);

        if (!title) return NEXUS.UI.toast('กรุณาระบุชื่อชุดแฟ้มส่งงาน', 'error');
        if (workingIds.length === 0) return NEXUS.UI.toast('กรุณาเลือกเอกสารอย่างน้อย 1 รายการ', 'warning');

        try {
          NEXUS.UI.showLoading('กำลังสร้างชุดแฟ้มส่งงานและ QR Code...');
          const res = await NEXUS.API.call('vault_bundle_create', {
            title,
            description,
            itemIds: workingIds,
            ttlDays
          });

          if (res && res.bundle) {
            this._selectMode = false;
            this._selectedIds = [];
            this.render();
            NEXUS.UI.toast('สร้างชุดแฟ้มส่งงานและ QR Code เรียบร้อยแล้ว', 'success');
            this.openBundleShareModal(res.bundle);
          }
        } catch (err) {
          NEXUS.UI.toast(err.message || 'สร้างชุดแฟ้มส่งงานไม่สำเร็จ', 'error');
        } finally {
          NEXUS.UI.hideLoading();
        }
      });
    }
  },

  openBundleShareModal(bundle) {
    if (!bundle) return;
    const esc = NEXUS.UI.escapeHtml;
    const shareUrl = this._resolveBundleShareUrl(bundle);
    const items = Array.isArray(bundle.items) ? bundle.items : [];
    const expLabel = bundle.expiresAt
      ? `หมดอายุ ${NEXUS.UI.formatDateTimeTH(bundle.expiresAt)}`
      : 'ไม่กำหนดวันหมดอายุ';

    const bodyHtml = `
      <div style="display:flex;flex-direction:column;align-items:center;gap:12px;text-align:center;">
        <div style="display:flex;gap:6px;flex-wrap:wrap;justify-content:center;">
          <span class="badge badge-navy">${esc(bundle.title)}</span>
          <span class="badge badge-gold">${items.length} รายการ</span>
          <span class="badge badge-muted">${esc(expLabel)}</span>
        </div>

        ${bundle.description ? `<p class="text-xs text-muted" style="margin:0;">${esc(bundle.description)}</p>` : ''}

        ${shareUrl ? `
          <div id="vtBundleQrBox" style="padding:14px;background:#ffffff;border-radius:14px;border:1px solid var(--border-color);display:inline-flex;align-items:center;justify-content:center;min-width:220px;min-height:220px;"></div>
          <div style="width:100%;padding:9px 11px;border-radius:var(--radius-sm);background:var(--bg-subtle);border:1px solid var(--border-color);font-size:0.78rem;font-family:monospace;word-break:break-all;text-align:left;">
            ${esc(shareUrl)}
          </div>
        ` : `
          <div class="card" style="width:100%;padding:12px;background:var(--gold-50);border:1px solid var(--gold-500);text-align:left;">
            <div class="text-xs" style="color:var(--gold-600);font-weight:600;">
              ⚠️ ยังไม่พบ Web App URL สำหรับสร้างลิงก์หน้าแฟ้มรวม (ยังสามารถกด "คัดลอกส่ง LINE" เพื่อส่งลิงก์ทุกไฟล์ได้ทันที)
            </div>
          </div>
        `}

        <div style="width:100%;text-align:left;">
          <div class="text-xs text-muted" style="font-weight:700;margin-bottom:5px;">เอกสารภายในชุดนี้:</div>
          <div class="vt-bundle-sel-list" style="max-height:140px;">
            ${items.map((it, idx) => `
              <div class="vt-bundle-sel-row" style="padding:6px 9px;">
                <span class="text-xs" style="font-weight:600;white-space:nowrap;overflow:hidden;text-overflow:ellipsis;">
                  ${idx + 1}. ${esc(it.title)}
                </span>
                ${it.version > 1 ? `<span class="badge badge-gold" style="font-size:0.64rem;">v${it.version}</span>` : ''}
              </div>
            `).join('')}
          </div>
        </div>
      </div>
    `;

    const footerHtml = `
      <button type="button" class="btn btn-outline" onclick="NEXUS.UI.closeModal()">ปิด</button>
      ${shareUrl ? `
        <a href="${(NEXUS.UI && NEXUS.UI.safeUrl ? NEXUS.UI.safeUrl(shareUrl) : '#')}" target="_blank" rel="noopener noreferrer" class="btn btn-outline">
          <i data-lucide="external-link"></i> เปิดหน้าแฟ้ม
        </a>
        <button type="button" id="btnVbCopyUrl" class="btn btn-outline">
          <i data-lucide="copy"></i> คัดลอกลิงก์
        </button>
      ` : ''}
      <button type="button" id="btnVbCopyLineMsg" class="btn btn-primary">
        <i data-lucide="send"></i> คัดลอกข้อความส่ง LINE
      </button>
    `;

    NEXUS.UI.openModal('QR Code & ลิงก์ชุดแฟ้มส่งงาน', bodyHtml, footerHtml, { large: true });

    if (shareUrl) {
      const qrBox = document.getElementById('vtBundleQrBox');
      if (qrBox) {
        if (typeof window.QRCode === 'function') {
          new window.QRCode(qrBox, {
            text: shareUrl,
            width: 210,
            height: 210,
            colorDark: '#0f172a',
            colorLight: '#ffffff',
            correctLevel: window.QRCode.CorrectLevel ? window.QRCode.CorrectLevel.M : 0
          });
        } else {
          qrBox.innerHTML = `<span class="text-xs text-muted">ไม่พบไลบรารี QRCode (คัดลอกลิงก์ด้านล่างแทนได้)</span>`;
        }
      }
    }

    const btnCopyUrl = document.getElementById('btnVbCopyUrl');
    if (btnCopyUrl) {
      btnCopyUrl.addEventListener('click', () => NEXUS.UI.copyText(shareUrl, 'คัดลอกลิงก์แฟ้มส่งงานแล้ว'));
    }

    const btnCopyLine = document.getElementById('btnVbCopyLineMsg');
    if (btnCopyLine) {
      btnCopyLine.addEventListener('click', () => {
        const msg = this._formatBundleLineMessage(bundle, shareUrl);
        NEXUS.UI.copyText(msg, 'คัดลอกสรุปชุดแฟ้มพร้อมส่ง LINE แล้ว');
      });
    }
  },

  async openBundlesManagerModal() {
    try {
      NEXUS.UI.showLoading('กำลังโหลดรายการชุดแฟ้มส่งงาน...');
      const res = await NEXUS.API.call('vault_bundle_list', {});
      this._bundles = Array.isArray(res.bundles) ? res.bundles : [];
    } catch (err) {
      NEXUS.UI.hideLoading();
      return NEXUS.UI.toast(err.message || 'โหลดรายการแฟ้มที่แชร์ไม่สำเร็จ', 'error');
    } finally {
      NEXUS.UI.hideLoading();
    }

    const esc = NEXUS.UI.escapeHtml;
    const isImp = NEXUS.AUTH.isImpersonating();

    const bodyHtml = this._bundles.length === 0 ? `
      <div class="empty-state" style="padding:24px 12px;">
        <i data-lucide="package"></i>
        <h4 style="margin:6px 0;">ยังไม่มีชุดแฟ้มส่งงานที่สร้างไว้</h4>
        <p class="text-xs text-muted">กดปุ่ม "มัดรวมแฟ้ม" เพื่อเลือกเอกสารหลายรายการและออก QR Code เดียว</p>
      </div>
    ` : `
      <div style="display:flex;flex-direction:column;gap:8px;max-height:60vh;overflow-y:auto;">
        ${this._bundles.map((b, idx) => {
          const isActive = !b.revoked && !b.isExpired;
          const statusBadge = b.revoked
            ? `<span class="badge badge-danger">ยกเลิกแล้ว</span>`
            : (b.isExpired ? `<span class="badge badge-muted">หมดอายุแล้ว</span>` : `<span class="badge badge-success">เปิดใช้งาน</span>`);

          return `
            <div class="card" style="padding:11px 13px;opacity:${isActive ? '1' : '0.65'};">
              <div style="display:flex;align-items:flex-start;justify-content:space-between;gap:8px;flex-wrap:wrap;">
                <div style="min-width:0;flex:1;">
                  <div style="font-weight:700;font-size:0.9rem;">${esc(b.title)}</div>
                  <div class="text-xs text-muted" style="margin-top:2px;">
                    ${b.itemCount} รายการ • เปิดดู ${b.viewCount || 0} ครั้ง • สร้าง ${esc(NEXUS.UI.formatDateTH(b.createdAt))}
                    ${b.expiresAt ? ` • หมดอายุ ${esc(NEXUS.UI.formatDateTH(b.expiresAt))}` : ''}
                  </div>
                </div>
                ${statusBadge}
              </div>

              <div style="display:flex;gap:6px;flex-wrap:wrap;margin-top:9px;">
                ${isActive ? `
                  <button type="button" class="btn btn-primary btn-sm" data-bm-qr="${idx}" style="font-size:0.75rem;">
                    <i data-lucide="qr-code"></i> QR &amp; ลิงก์
                  </button>
                  <button type="button" class="btn btn-outline btn-sm" data-bm-line="${idx}" style="font-size:0.75rem;">
                    <i data-lucide="clipboard-list"></i> ก๊อปส่ง LINE
                  </button>
                  ${!isImp ? `
                    <button type="button" class="btn btn-danger btn-sm" data-bm-revoke="${esc(b.bundleId)}" style="font-size:0.75rem;margin-left:auto;">
                      <i data-lucide="shield-off"></i> ยกเลิกลิงก์
                    </button>
                  ` : ''}
                ` : `<span class="text-xs text-muted">ลิงก์นี้ปิดการเข้าถึงแล้ว</span>`}
              </div>
            </div>
          `;
        }).join('')}
      </div>
    `;

    NEXUS.UI.openModal(
      `ชุดแฟ้มส่งงานที่แชร์ (${this._bundles.length})`,
      bodyHtml,
      `<button type="button" class="btn btn-outline" onclick="NEXUS.UI.closeModal()">ปิด</button>`,
      { large: true }
    );

    document.querySelectorAll('#globalModalBody [data-bm-qr]').forEach(btn => {
      btn.addEventListener('click', () => {
        const b = this._bundles[Number(btn.getAttribute('data-bm-qr'))];
        if (b) this.openBundleShareModal(b);
      });
    });

    document.querySelectorAll('#globalModalBody [data-bm-line]').forEach(btn => {
      btn.addEventListener('click', () => {
        const b = this._bundles[Number(btn.getAttribute('data-bm-line'))];
        if (!b) return;
        const shareUrl = this._resolveBundleShareUrl(b);
        NEXUS.UI.copyText(this._formatBundleLineMessage(b, shareUrl), 'คัดลอกสรุปชุดแฟ้มพร้อมส่ง LINE แล้ว');
      });
    });

    document.querySelectorAll('#globalModalBody [data-bm-revoke]').forEach(btn => {
      btn.addEventListener('click', async () => {
        const bid = btn.getAttribute('data-bm-revoke');
        if (!bid || !window.confirm('ต้องการยกเลิกสิทธิ์ลิงก์ชุดแฟ้มส่งงานนี้ทันทีใช่หรือไม่?')) return;
        try {
          NEXUS.UI.showLoading('กำลังยกเลิกลิงก์แฟ้มส่งงาน...');
          await NEXUS.API.call('vault_bundle_revoke', { bundleId: bid });
          NEXUS.UI.toast('ยกเลิกลิงก์ชุดแฟ้มส่งงานแล้ว', 'success');
          this.openBundlesManagerModal();
        } catch (err) {
          NEXUS.UI.toast(err.message || 'ยกเลิกลิงก์ไม่สำเร็จ', 'error');
        } finally {
          NEXUS.UI.hideLoading();
        }
      });
    });
  },

  _copySelectedItemsForLine() {
    const list = this._selectedIds.map(id => this._findById(id)).filter(Boolean);
    if (list.length === 0) return;

    const lines = [`📁 ชุดเอกสารส่งงาน (${list.length} รายการ):`];
    list.forEach((it, idx) => {
      const ver = this._getCurrentVersionNumber(it);
      const verTag = ver > 1 ? ` (v${ver})` : '';
      lines.push(`${idx + 1}. ${it.title}${verTag}`);
      if (it.url) lines.push(`🔗 ${it.url}`);
    });

    NEXUS.UI.copyText(lines.join('\n'), `คัดลอกรายการเอกสาร ${list.length} รายการพร้อมส่ง LINE แล้ว`);
  },

  _formatBundleLineMessage(bundle, shareUrl) {
    const items = Array.isArray(bundle.items) ? bundle.items : [];
    const lines = [`📁 ${bundle.title || 'ชุดแฟ้มส่งงาน'} (${items.length} รายการ)`];
    if (bundle.description) lines.push(bundle.description);
    if (shareUrl) {
      lines.push('', `🔗 เปิดดูครบชุดในลิงก์เดียว:`, shareUrl);
    }
    if (items.length > 0) {
      lines.push('', 'รายการเอกสารภายในแฟ้ม:');
      items.forEach((it, idx) => {
        const verTag = Number(it.version || 1) > 1 ? ` (v${it.version})` : '';
        lines.push(`${idx + 1}. ${it.title}${verTag}`);
        if (!shareUrl && it.url) lines.push(`   ${it.url}`);
      });
    }
    return lines.join('\n');
  },

  _resolveBundleShareUrl(bundle) {
    if (bundle && bundle.shareUrl && /^https?:\/\//i.test(bundle.shareUrl)) {
      return bundle.shareUrl;
    }
    const base =
      (NEXUS.CONFIG && (NEXUS.CONFIG.API_URL || NEXUS.CONFIG.GAS_URL || NEXUS.CONFIG.SCRIPT_URL)) ||
      (NEXUS.API && (NEXUS.API.endpoint || NEXUS.API.baseUrl || NEXUS.API.URL)) ||
      '';
    if (base && bundle && bundle.bundleId) {
      return `${String(base).split('?')[0]}?bundle=${encodeURIComponent(bundle.bundleId)}`;
    }
    return '';
  },

  /* ==================== 4. ฟอร์มเพิ่ม / แก้ไข (พร้อมรองรับ Version Note) ==================== */

  openFormModal(editItem = null) {
    if (NEXUS.AUTH.isImpersonating()) {
      return NEXUS.UI.toast('กรุณาออกจากโหมดจำลองมุมมองก่อนเพิ่มหรือแก้ไขข้อมูล', 'error');
    }

    const isEdit = Boolean(editItem);
    const esc = NEXUS.UI.escapeHtml;
    const categories = this._getAllCategories();
    this._selectedFile = null;

    const initialMode = isEdit && editItem.type === 'link' ? 'link' : (isEdit && editItem.url && !editItem.driveFileId ? 'link' : 'upload');
    const curCat = isEdit ? (editItem.category || categories[0] || 'เอกสารงานทั่วไป') : (categories[0] || 'เอกสารงานทั่วไป');
    const curTags = isEdit ? this._normalizeTags(editItem.tags).join(', ') : '';

    const bodyHtml = `
      <form id="vtForm" class="auth-form">
        <div class="tabs-bar" id="vtFormModeTabs" style="width:100%;">
          <button type="button" class="tab-btn ${initialMode === 'upload' ? 'active' : ''}" data-vfm="upload" style="flex:1;justify-content:center;">
            <i data-lucide="file-up"></i> อัปโหลดไฟล์ / รูปภาพ
          </button>
          <button type="button" class="tab-btn ${initialMode === 'link' ? 'active' : ''}" data-vfm="link" style="flex:1;justify-content:center;">
            <i data-lucide="link-2"></i> เก็บลิงก์เว็บ / Drive
          </button>
        </div>
        <input type="hidden" id="vtFormMode" value="${initialMode}" />

        <div id="vtUploadZoneWrap" class="${initialMode === 'upload' ? '' : 'hidden'}">
          <div class="dropzone" id="vtDropzone" style="padding:16px;">
            <i data-lucide="upload-cloud"></i>
            <div style="font-weight:600;font-size:0.9rem;" id="vtFileLabel">
              ${isEdit && (editItem.type === 'file' || editItem.type === 'image')
                ? 'คลิกหรือลากวางเพื่ออัปโหลดฉบับใหม่ (ไฟล์เดิมจะถูกเก็บไว้ในประวัติเวอร์ชัน)'
                : 'คลิกเลือกไฟล์ PDF / เอกสาร / รูปภาพ หรือลากมาวางที่นี่'}
            </div>
            <div class="text-xs text-muted" style="margin-top:4px;">รองรับ PDF, รูปภาพ, Word, Excel, ZIP (สูงสุด 15 MB)</div>
            <input type="file" id="vtFileInput" class="hidden" />
          </div>
        </div>

        <div id="vtLinkZoneWrap" class="${initialMode === 'link' ? '' : 'hidden'}">
          <div class="form-group">
            <label for="vtUrl">ลิงก์ URL (เว็บไซต์ / Google Drive / Docs / Sheets)</label>
            <div class="input-group-inline">
              <input
                type="url"
                id="vtUrl"
                class="form-control"
                value="${isEdit ? esc(editItem.url || '') : ''}"
                placeholder="https://..."
              />
              <button type="button" id="btnVtFetchMeta" class="btn btn-outline btn-sm" title="ดึงชื่อเว็บอัตโนมัติ">
                <i data-lucide="sparkles"></i> ดึงชื่อเว็บ
              </button>
            </div>
          </div>
        </div>

        ${isEdit ? `
          <div class="form-group">
            <label for="vtEditVerNote">หมายเหตุเวอร์ชัน (บันทึกเฉพาะกรณีแนบไฟล์ใหม่หรือเปลี่ยนลิงก์)</label>
            <input type="text" id="vtEditVerNote" placeholder="เช่น แก้ไขตามมติที่ประชุม / ฉบับลงนาม" />
          </div>
        ` : ''}

        <div class="form-row">
          <div class="form-group">
            <label for="vtTitle">ชื่อเรื่อง / ชื่อเอกสาร <span style="color:var(--danger);">*</span></label>
            <input
              type="text"
              id="vtTitle"
              value="${isEdit ? esc(editItem.title || '') : ''}"
              placeholder="เช่น คำสั่งแต่งตั้งคณะทำงาน / คู่มือระบบ"
              required
            />
          </div>

          <div class="form-group">
            <label for="vtCategory">หมวดหมู่ (เลือกหรือพิมพ์สร้างใหม่ได้)</label>
            <input type="text" id="vtCategory" list="vtCatDatalist" value="${esc(curCat)}" placeholder="เลือกหรือพิมพ์หมวดหมู่" />
            <datalist id="vtCatDatalist">
              ${categories.map(c => `<option value="${esc(c)}"></option>`).join('')}
            </datalist>
          </div>
        </div>

        <div class="form-group">
          <label for="vtSummary">คำอธิบายเพิ่มเติม (เว้นว่างได้)</label>
          <textarea id="vtSummary" rows="3" placeholder="รายละเอียดสั้นๆ เพื่อช่วยให้ค้นหาเจอง่ายขึ้น...">${isEdit ? esc(editItem.summary || '') : ''}</textarea>
        </div>

        <div class="form-group">
          <label for="vtTags">แท็กค้นหา (คั่นด้วยเครื่องหมาย ,)</label>
          <input type="text" id="vtTags" value="${esc(curTags)}" placeholder="เช่น 2569, จราจร, แบบฟอร์ม" />
        </div>

        <label class="check-chip" style="justify-content:center;">
          <input type="checkbox" id="vtPinned" ${isEdit && editItem.pinned ? 'checked' : ''} />
          <span>ปักหมุดรายการนี้ไว้ด้านบนสุด</span>
        </label>
      </form>
    `;

    const footerHtml = `
      <button type="button" class="btn btn-outline" onclick="NEXUS.UI.closeModal()">ยกเลิก</button>
      <button type="button" id="btnVtSave" class="btn btn-primary">
        <i data-lucide="save"></i> ${isEdit ? 'บันทึกการแก้ไข' : 'บันทึกลงคลังเอกสาร'}
      </button>
    `;

    NEXUS.UI.openModal(
      isEdit ? 'แก้ไขรายการในคลังเอกสาร' : 'เพิ่มไฟล์ / ลิงก์ลงคลังเอกสาร',
      bodyHtml,
      footerHtml,
      { large: true }
    );

    this._bindFormEvents(editItem);
  },

  _bindFormEvents(editItem) {
    const modeInput = document.getElementById('vtFormMode');
    const uploadWrap = document.getElementById('vtUploadZoneWrap');
    const linkWrap = document.getElementById('vtLinkZoneWrap');
    const dz = document.getElementById('vtDropzone');
    const fileInp = document.getElementById('vtFileInput');
    const fileLbl = document.getElementById('vtFileLabel');
    const titleEl = document.getElementById('vtTitle');
    const urlEl = document.getElementById('vtUrl');
    const btnFetch = document.getElementById('btnVtFetchMeta');

    document.querySelectorAll('#vtFormModeTabs [data-vfm]').forEach(btn => {
      btn.addEventListener('click', () => {
        const mode = btn.getAttribute('data-vfm') || 'upload';
        if (modeInput) modeInput.value = mode;
        document.querySelectorAll('#vtFormModeTabs [data-vfm]').forEach(b => {
          b.classList.toggle('active', b.getAttribute('data-vfm') === mode);
        });
        if (uploadWrap) uploadWrap.classList.toggle('hidden', mode !== 'upload');
        if (linkWrap) linkWrap.classList.toggle('hidden', mode !== 'link');
      });
    });

    const pickFile = (file) => {
      if (!file) return;
      const mb = file.size / (1024 * 1024);
      if (mb > 15) {
        return NEXUS.UI.toast(`ไฟล์ขนาด ${mb.toFixed(1)} MB เกินขีดจำกัด 15 MB`, 'error');
      }
      this._selectedFile = file;
      if (fileLbl) fileLbl.textContent = `เลือกไฟล์แล้ว: ${file.name} (${NEXUS.UI.formatBytes(file.size)})`;
      if (titleEl && !titleEl.value.trim()) {
        titleEl.value = file.name.replace(/\.[^/.]+$/, '');
      }
    };

    if (dz && fileInp) {
      dz.addEventListener('click', () => fileInp.click());
      fileInp.addEventListener('change', (e) => {
        if (e.target.files && e.target.files[0]) pickFile(e.target.files[0]);
      });
      dz.addEventListener('dragover', (e) => { e.preventDefault(); dz.classList.add('dragover'); });
      dz.addEventListener('dragleave', () => dz.classList.remove('dragover'));
      dz.addEventListener('drop', (e) => {
        e.preventDefault();
        dz.classList.remove('dragover');
        if (e.dataTransfer.files && e.dataTransfer.files[0]) pickFile(e.dataTransfer.files[0]);
      });
    }

    if (btnFetch && urlEl) {
      btnFetch.addEventListener('click', async () => {
        const u = urlEl.value.trim();
        if (!/^https?:\/\//i.test(u)) return NEXUS.UI.toast('กรุณากรอกลิงก์ที่ขึ้นต้นด้วย http:// หรือ https://', 'warning');
        try {
          NEXUS.UI.showLoading('กำลังดึงชื่อเว็บไซต์...');
          const res = await NEXUS.API.call('vault_fetch_meta', { url: u });
          const fetchedTitle = res.title || (res.meta && res.meta.title) || '';
          const fetchedDesc = res.description || (res.meta && res.meta.summary) || '';
          if (fetchedTitle && titleEl && !titleEl.value.trim()) titleEl.value = fetchedTitle;
          const sumEl = document.getElementById('vtSummary');
          if (fetchedDesc && sumEl && !sumEl.value.trim()) sumEl.value = fetchedDesc;
          NEXUS.UI.toast('ดึงข้อมูลลิงก์เรียบร้อยแล้ว', 'success');
        } catch (err) {
          NEXUS.UI.toast('ไม่สามารถดึงชื่อเว็บอัตโนมัติได้ กรุณากรอกชื่อเอง', 'info');
        } finally {
          NEXUS.UI.hideLoading();
        }
      });
    }

    const btnSave = document.getElementById('btnVtSave');
    if (btnSave) {
      btnSave.addEventListener('click', () => this._submitForm(editItem));
    }
  },

  async _submitForm(editItem) {
    const isEdit = Boolean(editItem);
    const mode = (document.getElementById('vtFormMode').value || 'upload').trim();
    const title = (document.getElementById('vtTitle').value || '').trim();
    const category = (document.getElementById('vtCategory').value || 'เอกสารงานทั่วไป').trim() || 'เอกสารงานทั่วไป';
    const summary = (document.getElementById('vtSummary').value || '').trim();
    const tagsRaw = (document.getElementById('vtTags').value || '').trim();
    const pinned = Boolean(document.getElementById('vtPinned').checked);
    const url = (document.getElementById('vtUrl').value || '').trim();
    const versionNote = ((document.getElementById('vtEditVerNote') || {}).value || '').trim();

    if (!title) return NEXUS.UI.toast('กรุณากรอกชื่อเรื่อง / ชื่อเอกสาร', 'error');

    let type = 'file';
    if (mode === 'link') {
      if (!url) return NEXUS.UI.toast('กรุณากรอกลิงก์ URL', 'error');
      type = 'link';
    } else if (this._selectedFile) {
      type = String(this._selectedFile.type || '').startsWith('image/') ? 'image' : 'file';
    } else if (isEdit) {
      type = editItem.type || 'file';
    } else {
      return NEXUS.UI.toast('กรุณาเลือกไฟล์หรือรูปภาพที่ต้องการอัปโหลด', 'warning');
    }

    const payload = {
      id: isEdit ? editItem.id : '',
      title,
      category,
      summary,
      scope: 'all',
      tags: tagsRaw.split(',').map(t => t.trim()).filter(Boolean),
      pinned,
      type,
      url: mode === 'link' ? url : (isEdit ? (editItem.url || '') : ''),
      versionNote
    };

    try {
      if (mode === 'upload' && this._selectedFile) {
        NEXUS.UI.showLoading('กำลังอัปโหลดไฟล์ขึ้น Google Drive...');
        const rawBase64 = await NEXUS.UI.readFileAsBase64(this._selectedFile);
        const cleanBase64 = String(rawBase64 || '').replace(/^data:[^;]+;base64,/, '');
        payload.file = {
          name: this._selectedFile.name,
          fileName: this._selectedFile.name,
          mimeType: this._selectedFile.type || 'application/octet-stream',
          base64: cleanBase64,
          base64Data: cleanBase64
        };
      } else {
        NEXUS.UI.showLoading(isEdit ? 'กำลังบันทึกการแก้ไข...' : 'กำลังบันทึกรายการลงคลัง...');
      }

      const action = isEdit ? 'vault_update' : 'vault_create';
      const res = await NEXUS.API.call(action, payload);

      if (res.item) {
        this._upsertLocalVaultItem(res.item);
      }

      this._selectedFile = null;
      NEXUS.UI.closeModal();
      this.render();
      NEXUS.UI.toast(isEdit ? 'บันทึกการแก้ไขเรียบร้อยแล้ว' : 'บันทึกลงคลังเอกสารเรียบร้อยแล้ว', 'success');
    } catch (err) {
      NEXUS.UI.toast(err.message || 'บันทึกข้อมูลไม่สำเร็จ', 'error');
    } finally {
      NEXUS.UI.hideLoading();
    }
  },

  /* ==================== 5. ปักหมุด, ลบ และจัดการหมวดหมู่ ==================== */

  async _togglePin(item) {
    try {
      NEXUS.UI.showLoading('กำลังอัปเดตสถานะปักหมุด...');
      const nextPinned = !item.pinned;
      await NEXUS.API.call('vault_update', {
        id: item.id,
        title: item.title,
        category: item.category,
        summary: item.summary,
        scope: 'all',
        tags: this._normalizeTags(item.tags),
        pinned: nextPinned,
        type: item.type,
        url: item.url || ''
      });
      item.pinned = nextPinned;
      item.updatedAt = new Date().toISOString();
      if (NEXUS.APP && NEXUS.APP.saveLocalCache) NEXUS.APP.saveLocalCache();
      this.render();
      NEXUS.UI.toast(nextPinned ? 'ปักหมุดรายการไว้ด้านบนแล้ว' : 'ยกเลิกปักหมุดแล้ว', 'success');
    } catch (err) {
      NEXUS.UI.toast(err.message || 'อัปเดตปักหมุดไม่สำเร็จ', 'error');
    } finally {
      NEXUS.UI.hideLoading();
    }
  },

  _confirmDelete(item) {
    const esc = NEXUS.UI.escapeHtml;
    const verCount = this._getItemVersions(item).length;
    const bodyHtml = `
      <p>ต้องการลบรายการ <strong>"${esc(item.title)}"</strong> ออกจากคลังเอกสารใช่หรือไม่?</p>
      <p class="text-xs text-muted" style="margin-top:6px;">
        ข้อมูลจะถูกลบออกจาก Google Sheets ถาวร${verCount > 1 ? ` (รวมถึงไฟล์ประวัติทั้ง ${verCount} เวอร์ชันจะถูกย้ายลงถังขยะ Drive)` : ''}
      </p>
    `;
    const footerHtml = `
      <button type="button" class="btn btn-outline" onclick="NEXUS.UI.closeModal()">ยกเลิก</button>
      <button type="button" id="btnVtConfirmDel" class="btn btn-maroon">
        <i data-lucide="trash-2"></i> ยืนยันการลบ
      </button>
    `;

    NEXUS.UI.openModal('ยืนยันการลบรายการ', bodyHtml, footerHtml);

    const btn = document.getElementById('btnVtConfirmDel');
    if (btn) {
      btn.addEventListener('click', async () => {
        try {
          NEXUS.UI.showLoading('กำลังลบรายการ...');
          await NEXUS.API.call('vault_delete', { id: item.id });
          NEXUS.STATE.vaultItems = (NEXUS.STATE.vaultItems || []).filter(x => x.id !== item.id);
          this._selectedIds = this._selectedIds.filter(id => id !== item.id);
          if (NEXUS.APP && NEXUS.APP.saveLocalCache) NEXUS.APP.saveLocalCache();
          NEXUS.UI.closeModal();
          NEXUS.UI.closePreview();
          this.render();
          NEXUS.UI.toast('ลบรายการเรียบร้อยแล้ว', 'success');
        } catch (err) {
          NEXUS.UI.toast(err.message || 'ลบรายการไม่สำเร็จ', 'error');
        } finally {
          NEXUS.UI.hideLoading();
        }
      });
    }
  },

  openManageCategoriesModal() {
    const esc = NEXUS.UI.escapeHtml;
    let customCats = [...this._getCustomCategories()];

    const renderList = () => {
      if (customCats.length === 0) {
        return `<p class="text-xs text-muted">ยังไม่มีหมวดหมู่ที่สร้างเอง พิมพ์ชื่อหมวดหมู่ด้านบนแล้วกดเพิ่มได้เลย</p>`;
      }
      return customCats.map((cat, idx) => `
        <div class="checklist-item" style="padding:7px 10px;">
          <span class="text-sm" style="font-weight:500;">${esc(cat)}</span>
          <button type="button" class="btn-icon-sm" data-vc-del="${idx}" style="color:var(--danger);"><i data-lucide="trash-2"></i></button>
        </div>
      `).join('');
    };

    const bodyHtml = `
      <div style="display:flex;flex-direction:column;gap:12px;">
        <div class="input-group-inline">
          <input type="text" id="vtNewCatInput" class="form-control" placeholder="พิมพ์ชื่อหมวดหมู่ใหม่ เช่น โครงการ 2570..." />
          <button type="button" id="btnVtAddCat" class="btn btn-primary btn-sm"><i data-lucide="plus"></i> เพิ่ม</button>
        </div>
        <div id="vtCustomCatList" class="checklist-list" style="margin-top:0;max-height:240px;overflow-y:auto;">
          ${renderList()}
        </div>
      </div>
    `;

    const footerHtml = `
      <button type="button" class="btn btn-outline" onclick="NEXUS.UI.closeModal()">ปิด</button>
      <button type="button" id="btnVtSaveCats" class="btn btn-primary"><i data-lucide="save"></i> บันทึกหมวดหมู่</button>
    `;

    NEXUS.UI.openModal('จัดการหมวดหมู่คลังเอกสาร', bodyHtml, footerHtml);

    const refresh = () => {
      const wrap = document.getElementById('vtCustomCatList');
      if (!wrap) return;
      wrap.innerHTML = renderList();
      wrap.querySelectorAll('[data-vc-del]').forEach(btn => {
        btn.addEventListener('click', () => {
          customCats.splice(Number(btn.getAttribute('data-vc-del')), 1);
          refresh();
        });
      });
      if (window.lucide) window.lucide.createIcons({ nodes: [wrap] });
    };

    const addCat = () => {
      const inp = document.getElementById('vtNewCatInput');
      const val = String(inp ? inp.value : '').trim();
      if (!val) return;
      if (!customCats.includes(val)) customCats.push(val);
      if (inp) { inp.value = ''; inp.focus(); }
      refresh();
    };

    const btnAdd = document.getElementById('btnVtAddCat');
    const inp = document.getElementById('vtNewCatInput');
    if (btnAdd) btnAdd.addEventListener('click', addCat);
    if (inp) inp.addEventListener('keydown', (e) => { if (e.key === 'Enter') { e.preventDefault(); addCat(); } });

    const btnSave = document.getElementById('btnVtSaveCats');
    if (btnSave) {
      btnSave.addEventListener('click', async () => {
        if (!NEXUS.STATE.settings) NEXUS.STATE.settings = {};
        NEXUS.STATE.settings.vault_categories = customCats;
        try {
          NEXUS.UI.showLoading('กำลังบันทึกหมวดหมู่...');
          await NEXUS.API.call('personal_settings_save', { key: 'vault_categories', value: customCats });
          if (NEXUS.APP && NEXUS.APP.saveLocalCache) NEXUS.APP.saveLocalCache();
          NEXUS.UI.closeModal();
          this.render();
          NEXUS.UI.toast('บันทึกหมวดหมู่เรียบร้อยแล้ว', 'success');
        } catch (err) {
          NEXUS.UI.toast(err.message || 'บันทึกหมวดหมู่ไม่สำเร็จ', 'error');
        } finally {
          NEXUS.UI.hideLoading();
        }
      });
    }

    refresh();
  },

  /* ==================== 6. Event Binding & Preview Media Helpers ==================== */

  _bindEvents(el) {
    const btnToggleSel = el.querySelector('#btnVtToggleSelect');
    const btnExitSelTop = el.querySelector('#btnVtExitSelectTop');
    const btnBundles = el.querySelector('#btnVtBundlesList');
    const btnSync = el.querySelector('#btnVtSync');
    const btnCats = el.querySelector('#btnVtManageCats');
    const btnAdd = el.querySelector('#btnVtAdd');

    if (btnToggleSel) {
      btnToggleSel.addEventListener('click', () => {
        this._selectMode = !this._selectMode;
        if (!this._selectMode) this._selectedIds = [];
        this.render();
      });
    }
    if (btnExitSelTop) {
      btnExitSelTop.addEventListener('click', () => {
        this._selectMode = false;
        this._selectedIds = [];
        this.render();
      });
    }
    if (btnBundles) btnBundles.addEventListener('click', () => this.openBundlesManagerModal());
    if (btnSync) {
      btnSync.addEventListener('click', () => {
        if (NEXUS.APP && typeof NEXUS.APP.syncAllData === 'function') NEXUS.APP.syncAllData(false);
      });
    }
    if (btnCats) btnCats.addEventListener('click', () => this.openManageCategoriesModal());
    if (btnAdd) btnAdd.addEventListener('click', () => this.openFormModal(null));

    const searchInp = el.querySelector('#vtSearchInput');
    if (searchInp) {
      searchInp.addEventListener('input', (e) => {
        this._searchQuery = String(e.target.value || '').trim();
        this._refreshCollectionOnly();
      });
    }

    el.querySelectorAll('[data-vt-type]').forEach(btn => {
      btn.addEventListener('click', () => {
        this._filterType = btn.getAttribute('data-vt-type') || 'all';
        el.querySelectorAll('[data-vt-type]').forEach(b => {
          b.classList.toggle('active', b.getAttribute('data-vt-type') === this._filterType);
        });
        this._refreshCollectionOnly();
      });
    });

    el.querySelectorAll('[data-vt-view]').forEach(btn => {
      btn.addEventListener('click', () => {
        this._viewMode = btn.getAttribute('data-vt-view') || 'grid';
        el.querySelectorAll('[data-vt-view]').forEach(b => {
          b.classList.toggle('active', b.getAttribute('data-vt-view') === this._viewMode);
        });
        this._refreshCollectionOnly();
      });
    });

    el.querySelectorAll('[data-vt-cat]').forEach(pill => {
      pill.addEventListener('click', () => {
        this._filterCategory = pill.getAttribute('data-vt-cat') || 'all';
        el.querySelectorAll('[data-vt-cat]').forEach(p => {
          p.classList.toggle('active', p.getAttribute('data-vt-cat') === this._filterCategory);
        });
        this._refreshCollectionOnly();
      });
    });
  },

  _bindFloatingSelectBarEvents(scope) {
    if (!scope) return;
    const btnSelAll = scope.querySelector('#btnVtSelectAllFiltered');
    const btnClear = scope.querySelector('#btnVtClearSelected');
    const btnCopyLine = scope.querySelector('#btnVtCopyLineBundle');
    const btnCreate = scope.querySelector('#btnVtCreateBundle');

    if (btnSelAll) {
      btnSelAll.addEventListener('click', () => {
        const filteredIds = this._getFilteredItems().map(x => x.id);
        filteredIds.forEach(id => {
          if (!this._selectedIds.includes(id)) this._selectedIds.push(id);
        });
        this._refreshCollectionOnly();
      });
    }
    if (btnClear) {
      btnClear.addEventListener('click', () => {
        this._selectedIds = [];
        this._refreshCollectionOnly();
      });
    }
    if (btnCopyLine) btnCopyLine.addEventListener('click', () => this._copySelectedItemsForLine());
    if (btnCreate) btnCreate.addEventListener('click', () => this.openCreateBundleModal());
  },

  _bindCollectionEvents(scope) {
    const btnReset = scope.querySelector('#btnVtResetFilter');
    if (btnReset) {
      btnReset.addEventListener('click', () => {
        this._searchQuery = '';
        this._filterCategory = 'all';
        this._filterType = 'all';
        this.render();
      });
    }

    const btnEmptyAdd = scope.querySelector('#btnVtEmptyAdd');
    if (btnEmptyAdd) btnEmptyAdd.addEventListener('click', () => this.openFormModal(null));

    scope.querySelectorAll('[data-vt-open]').forEach(el => {
      el.addEventListener('click', () => {
        const id = el.getAttribute('data-vt-open');
        if (this._selectMode) {
          const idx = this._selectedIds.indexOf(id);
          if (idx >= 0) this._selectedIds.splice(idx, 1);
          else this._selectedIds.push(id);
          this._refreshCollectionOnly();
          return;
        }
        const item = this._findById(id);
        if (item) this.openItemPreview(item);
      });
    });

    scope.querySelectorAll('[data-vt-addver]').forEach(btn => {
      btn.addEventListener('click', (e) => {
        e.stopPropagation();
        const item = this._findById(btn.getAttribute('data-vt-addver'));
        if (item) this.openAddVersionModal(item);
      });
    });

    scope.querySelectorAll('[data-vt-copy]').forEach(btn => {
      btn.addEventListener('click', (e) => {
        e.stopPropagation();
        NEXUS.UI.copyText(btn.getAttribute('data-vt-copy'), 'คัดลอกลิงก์แล้ว');
      });
    });

    scope.querySelectorAll('[data-vt-qr]').forEach(btn => {
      btn.addEventListener('click', (e) => {
        e.stopPropagation();
        const url = btn.getAttribute('data-vt-qr') || '';
        if (NEXUS.MOD_QR_BRIDGE) NEXUS.MOD_QR_BRIDGE.open({ url, autoCamera: false });
      });
    });

    scope.querySelectorAll('[data-vt-pin]').forEach(btn => {
      btn.addEventListener('click', (e) => {
        e.stopPropagation();
        const item = this._findById(btn.getAttribute('data-vt-pin'));
        if (item) this._togglePin(item);
      });
    });

    scope.querySelectorAll('[data-vt-edit]').forEach(btn => {
      btn.addEventListener('click', (e) => {
        e.stopPropagation();
        const item = this._findById(btn.getAttribute('data-vt-edit'));
        if (item) this.openFormModal(item);
      });
    });

    scope.querySelectorAll('[data-vt-del]').forEach(btn => {
      btn.addEventListener('click', (e) => {
        e.stopPropagation();
        const item = this._findById(btn.getAttribute('data-vt-del'));
        if (item) this._confirmDelete(item);
      });
    });
  },

  _upsertLocalVaultItem(item) {
    if (!item || !item.id) return;
    if (!Array.isArray(NEXUS.STATE.vaultItems)) NEXUS.STATE.vaultItems = [];
    const idx = NEXUS.STATE.vaultItems.findIndex(x => x.id === item.id);
    if (idx >= 0) NEXUS.STATE.vaultItems[idx] = item;
    else NEXUS.STATE.vaultItems.unshift(item);
    if (NEXUS.APP && NEXUS.APP.saveLocalCache) NEXUS.APP.saveLocalCache();
  },

  _getItemVersions(item) {
    if (!item) return [];
    if (Array.isArray(item.versions) && item.versions.length > 0) {
      return item.versions;
    }
    return [{
      version: 1,
      note: 'ฉบับเริ่มต้น (v1)',
      type: item.type || 'link',
      url: item.url || '',
      driveFileId: item.driveFileId || '',
      previewUrl: item.previewUrl || item.url || '',
      downloadUrl: item.downloadUrl || item.url || '',
      mimeType: item.mimeType || '',
      fileName: item.title || '',
      updatedBy: item.createdBy || '',
      updatedAt: item.updatedAt || item.createdAt || ''
    }];
  },

  _getCurrentVersionNumber(item) {
    if (!item) return 1;
    if (Number(item.currentVersion) > 0) return Number(item.currentVersion);
    const list = this._getItemVersions(item);
    return list.length > 0 ? Number(list[list.length - 1].version || list.length) : 1;
  },

  _getDetailedTypeMeta(it) {
    const type = it ? it.type : 'file';
    const titleLower = String((it && (it.fileName || it.title)) || '').toLowerCase();
    const mimeLower = String((it && it.mimeType) || '').toLowerCase();
    const urlLower = String((it && it.url) || '').toLowerCase();

    if (type === 'image' || mimeLower.startsWith('image/') || /\.(png|jpe?g|webp|gif|bmp)$/i.test(titleLower)) {
      return { label: 'รูปภาพ', shortBadge: 'รูปภาพ', icon: 'image', color: '#b45309', bg: 'var(--gold-100)', pillClass: 'pill-gold' };
    }
    if (mimeLower === 'application/pdf' || titleLower.endsWith('.pdf')) {
      return { label: 'เอกสาร PDF', shortBadge: 'PDF', icon: 'file-text', color: '#be123c', bg: 'var(--maroon-50, #fef2f2)', pillClass: 'pill-pdf' };
    }
    if (/\.(xlsx?|csv)$/i.test(titleLower) || mimeLower.includes('sheet') || mimeLower.includes('excel') || urlLower.includes('docs.google.com/spreadsheets')) {
      return { label: 'สเปรดชีต', shortBadge: 'ชีต / XLSX', icon: 'file-spreadsheet', color: '#15803d', bg: 'var(--success-bg)', pillClass: 'pill-sheet' };
    }
    if (/\.(docx?)$/i.test(titleLower) || mimeLower.includes('word') || urlLower.includes('docs.google.com/document')) {
      return { label: 'เอกสาร Word/Docs', shortBadge: 'DOC', icon: 'file-text', color: '#1d4ed8', bg: 'var(--navy-100)', pillClass: 'pill-doc' };
    }
    if (/\.(pptx?)$/i.test(titleLower) || mimeLower.includes('presentation') || urlLower.includes('docs.google.com/presentation')) {
      return { label: 'งานนำเสนอ', shortBadge: 'SLIDE', icon: 'presentation', color: '#c2410c', bg: 'var(--gold-100)', pillClass: 'pill-gold' };
    }
    if (/\.(zip|rar|7z)$/i.test(titleLower) || mimeLower.includes('zip')) {
      return { label: 'ไฟล์บีบอัด', shortBadge: 'ZIP', icon: 'file-archive', color: '#475569', bg: 'var(--bg-hover)', pillClass: '' };
    }
    if (type === 'link') {
      return { label: 'ลิงก์เว็บ', shortBadge: 'WEB', icon: 'link-2', color: '#0369a1', bg: 'var(--info-bg)', pillClass: 'pill-web' };
    }
    if (type === 'note') {
      return { label: 'บันทึกเก่า', shortBadge: 'บันทึก', icon: 'file-text', color: '#475569', bg: 'var(--bg-hover)', pillClass: '' };
    }
    return { label: 'ไฟล์เอกสาร', shortBadge: 'ไฟล์', icon: 'file-text', color: '#1d4ed8', bg: 'var(--navy-100)', pillClass: 'pill-doc' };
  },

  _extractDriveId(it) {
    if (!it) return '';
    const direct = String(it.driveFileId || it.fileId || '').trim();
    if (/^[A-Za-z0-9_-]{15,}$/.test(direct)) return direct;

    const url = String(it.url || '').trim();
    if (!url || !/drive\.google\.com|docs\.google\.com|googleusercontent\.com/i.test(url)) return '';
    const m1 = url.match(/\/(?:file|document|spreadsheets|presentation)\/(?:u\/\d+\/)?d\/([A-Za-z0-9_-]{15,})/i);
    if (m1) return m1[1];
    const m2 = url.match(/[?&]id=([A-Za-z0-9_-]{15,})/);
    if (m2) return m2[1];
    return '';
  },

  _resolveCoverMedia(it, mini = false) {
    if (!it) return { imgUrl: '', altImgUrl: '', faviconUrl: '', overlayHost: '', fallbackText: '', isPhoto: false, lightFallback: true };

    const driveId = this._extractDriveId(it);
    const url = String(it.url || '').trim();
    const isPhoto = it.type === 'image' || String(it.mimeType || '').toLowerCase().startsWith('image/');
    const sz = mini ? 'w240' : 'w800';

    if (driveId) {
      return {
        imgUrl: `https://drive.google.com/thumbnail?id=${encodeURIComponent(driveId)}&sz=${sz}`,
        altImgUrl: isPhoto ? `https://lh3.googleusercontent.com/d/${encodeURIComponent(driveId)}=${sz}` : '',
        faviconUrl: '',
        overlayHost: '',
        fallbackText: it.category || (isPhoto ? 'รูปภาพ' : 'เอกสาร Google Drive'),
        isPhoto,
        lightFallback: !isPhoto
      };
    }

    if (isPhoto && /^https?:\/\//i.test(url)) {
      return {
        imgUrl: url,
        altImgUrl: '',
        faviconUrl: '',
        overlayHost: '',
        fallbackText: it.category || 'รูปภาพ',
        isPhoto: true,
        lightFallback: false
      };
    }

    if (it.type === 'link' && /^https?:\/\//i.test(url)) {
      const hostInfo = this._parsePublicUrl(url);
      if (hostInfo.isPublic) {
        return {
          imgUrl: mini ? '' : `https://image.thum.io/get/width/640/crop/400/noanimate/${url}`,
          altImgUrl: '',
          faviconUrl: `https://www.google.com/s2/favicons?domain=${encodeURIComponent(hostInfo.hostname)}&sz=128`,
          overlayHost: hostInfo.hostname,
          fallbackText: hostInfo.hostname,
          isPhoto: false,
          lightFallback: false
        };
      }
      return {
        imgUrl: '',
        altImgUrl: '',
        faviconUrl: '',
        overlayHost: '',
        fallbackText: hostInfo.hostname || this._shortUrl(url),
        isPhoto: false,
        lightFallback: false
      };
    }

    return {
      imgUrl: '',
      altImgUrl: '',
      faviconUrl: '',
      overlayHost: '',
      fallbackText: it.category || 'เอกสารในคลัง',
      isPhoto: false,
      lightFallback: true
    };
  },

  _parsePublicUrl(rawUrl) {
    try {
      const u = new URL(rawUrl);
      const hostname = String(u.hostname || '').toLowerCase();
      const isPrivate =
        !hostname ||
        hostname === 'localhost' ||
        hostname.endsWith('.local') ||
        /^(127\.|10\.|192\.168\.|172\.(1[6-9]|2\d|3[01])\.)/.test(hostname);
      return { hostname, isPublic: !isPrivate };
    } catch (e) {
      return { hostname: '', isPublic: false };
    }
  },

  _getItems() {
    const list = Array.isArray(NEXUS.STATE.vaultItems) ? [...NEXUS.STATE.vaultItems] : [];
    list.sort((a, b) => {
      if (Boolean(a.pinned) !== Boolean(b.pinned)) return a.pinned ? -1 : 1;
      return String(b.updatedAt || '').localeCompare(String(a.updatedAt || ''));
    });
    return list;
  },

  _getFilteredItems() {
    const q = this._searchQuery.toLowerCase();
    return this._getItems().filter(it => {
      if (this._filterCategory !== 'all' && (it.category || 'ทั่วไป') !== this._filterCategory) return false;
      if (this._filterType === 'pinned' && !it.pinned) return false;
      if (['file', 'image', 'link'].includes(this._filterType) && it.type !== this._filterType) return false;
      if (q) {
        const hay = [it.title, it.category, it.summary, this._normalizeTags(it.tags).join(' '), it.url].join(' ').toLowerCase();
        if (!hay.includes(q)) return false;
      }
      return true;
    });
  },

  _getCustomCategories() {
    const raw = NEXUS.STATE && NEXUS.STATE.settings ? NEXUS.STATE.settings.vault_categories : null;
    if (Array.isArray(raw)) return raw.filter(Boolean);
    if (typeof raw === 'string' && raw.trim()) {
      try {
        const parsed = JSON.parse(raw);
        if (Array.isArray(parsed)) return parsed.filter(Boolean);
      } catch (e) {}
    }
    return [];
  },

  _getAllCategories() {
    const set = new Set([...this.DEFAULT_CATEGORIES, ...this._getCustomCategories()]);
    this._getItems().forEach(it => {
      if (it && it.category) set.add(it.category);
    });
    return Array.from(set);
  },

  _getTypeMeta(type) {
    if (type === 'image') return { label: 'รูปภาพ', icon: 'image', color: '#b45309', bg: 'var(--gold-100)' };
    if (type === 'link') return { label: 'ลิงก์', icon: 'link-2', color: '#0369a1', bg: 'var(--info-bg)' };
    if (type === 'note') return { label: 'บันทึกเก่า', icon: 'file-text', color: '#475569', bg: 'var(--bg-hover)' };
    return { label: 'ไฟล์', icon: 'file-text', color: '#1d4ed8', bg: 'var(--navy-100)' };
  },

  _buildDirectImageUrl(item) {
    const url = String(item.url || '').trim();
    const m = url.match(/\/file\/d\/([A-Za-z0-9_-]{15,})/) || url.match(/[?&]id=([A-Za-z0-9_-]{15,})/);
    if (m) return `https://lh3.googleusercontent.com/d/${m[1]}`;
    return url;
  },

  _buildEmbedPreviewUrl(item) {
    const url = String(item.url || '').trim();
    if (!url) return '';
    const mFile = url.match(/drive\.google\.com\/(?:u\/\d+\/)?file\/d\/([A-Za-z0-9_-]{15,})/i);
    if (mFile) return `https://drive.google.com/file/d/${mFile[1]}/preview`;
    const mDoc = url.match(/docs\.google\.com\/(document|spreadsheets|presentation)\/(?:u\/\d+\/)?d\/([A-Za-z0-9_-]{15,})/i);
    if (mDoc) return `https://docs.google.com/${mDoc[1]}/d/${mDoc[2]}/preview`;
    return '';
  },

  _shortUrl(url) {
    return String(url || '').replace(/^https?:\/\//i, '').slice(0, 64);
  },

  _normalizeTags(tags) {
    if (Array.isArray(tags)) return tags.map(t => String(t || '').trim()).filter(Boolean);
    if (typeof tags === 'string') return tags.split(',').map(t => t.trim()).filter(Boolean);
    return [];
  },

  _findById(id) {
    return (NEXUS.STATE.vaultItems || []).find(x => x.id === id) || null;
  }
};
