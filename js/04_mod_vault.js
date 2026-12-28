/**
 * js/04_mod_vault.js (v7.6 — Fix base64Data/fileName Upload + Visual Preview Cards)
 * โมดูลคลังเอกสารและลิงก์ (Smart Vault)
 * - แก้ไขโครงสร้าง payload.file ส่งครบทั้ง fileName/name และ base64Data/base64 ให้ตรงกับ 03_Service_Vault.gs
 * - แสดงภาพตัวอย่างทันทีบนการ์ด: รูปภาพจริง, หน้าแรกไฟล์เอกสาร (PDF/Docs/Sheets), ภาพหน้าจอเว็บ + โลโก้เว็บจริง
 * - คงการทำงานเมื่อกดเปิดดูเหมือนเดิมทุกประการ (Preview Drawer, Lightbox, Copy, QR Bridge, Pin, Edit, Delete)
 * - โฟกัสเฉพาะ 3 ประเภท: ไฟล์เอกสาร (file), รูปภาพ (image) และลิงก์เว็บ/Drive (link)
 * - เพิ่ม/จัดการหมวดหมู่เองได้ + อัปเดต Local Cache อัตโนมัติ
 */
window.NEXUS = window.NEXUS || {};

NEXUS.MOD_VAULT = {
  _searchQuery: '',
  _filterCategory: 'all',
  _filterType: 'all', // 'all' | 'pinned' | 'file' | 'image' | 'link'
  _viewMode: 'grid',  // 'grid' | 'list'
  _selectedFile: null,

  DEFAULT_CATEGORIES: [
    'เอกสารงานทั่วไป',
    'คำสั่ง / หนังสือราชการ',
    'รายงาน / สถิติ',
    'แบบฟอร์ม / เทมเพลต',
    'ลิงก์และแหล่งข้อมูล',
    'รูปภาพประกอบ'
  ],

  /* ==================== 1. Render หลัก ==================== */

  render(container) {
    const el = container || document.getElementById('mainContent');
    if (!el) return;

    const esc = NEXUS.UI.escapeHtml;
    const isImp = NEXUS.AUTH.isImpersonating();
    const items = this._getItems();
    const categories = this._getAllCategories();
    const pinnedCount = items.filter(i => i.pinned).length;

    el.innerHTML = `
      <div class="section-header">
        <div class="section-title">
          <i data-lucide="folder-kanban"></i>
          <span>คลังเอกสารและลิงก์ (Smart Vault)</span>
          <span class="badge badge-navy" id="vtCountBadge">${items.length} รายการ</span>
          ${pinnedCount > 0 ? `<span class="badge badge-gold">ปักหมุด ${pinnedCount}</span>` : ''}
        </div>

        <div class="section-actions">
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

      <div id="vtContentWrap">${this._renderCollectionHtml()}</div>
    `;

    this._bindEvents(el);
    this._bindCollectionEvents(el);
    this._hydratePreviewMedia(el);
    if (window.lucide) window.lucide.createIcons({ nodes: [el] });
  },

  /* ==================== 2. Collection Rendering (Visual Preview Grid / List) ==================== */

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
              ? 'อัปโหลดไฟล์ PDF / เอกสาร รูปภาพ หรือเก็บลิงก์สำคัญไว้ค้นหาและเปิดดูได้จากทุกเครื่อง'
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
          return `
            <article class="vault-card card-interactive ${it.pinned ? 'is-pinned' : ''}" data-vt-open="${esc(it.id)}" style="border-top:4px solid ${tm.color};">
              <!-- ภาพตัวอย่างทันทีบนการ์ด (รูปภาพ / หน้าแรกไฟล์เอกสาร / หน้าเว็บ) -->
              ${this._renderCardCoverHtml(it, tm, esc)}

              <div class="vault-card-head">
                <div class="vault-type-icon" style="background:${tm.bg};color:${tm.color};">
                  <i data-lucide="${tm.icon}"></i>
                </div>
                <div style="flex:1;min-width:0;">
                  <div class="vault-card-title">${esc(it.title || 'ไม่มีชื่อ')}</div>
                  <div class="text-xs text-muted" style="margin-top:2px;">${esc(it.category || 'ทั่วไป')}</div>
                </div>
                ${!isImp ? `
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

                <div style="display:flex;align-items:center;gap:4px;">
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
              </div>
            </article>
          `;
        }).join('')}
      </div>
    `;
  },

  _renderCardCoverHtml(it, tm, esc) {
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
              <th>ชื่อรายการ</th>
              <th>ประเภท</th>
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

              return `
                <tr class="card-interactive" data-vt-open="${esc(it.id)}">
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
                  <td><span class="badge badge-muted">${esc(tm.shortBadge || tm.label)}</span></td>
                  <td><span class="text-xs">${esc(it.category || 'ทั่วไป')}</span></td>
                  <td class="text-xs text-muted" style="white-space:nowrap;">${esc(NEXUS.UI.formatDateTH(it.updatedAt))}</td>
                  <td style="text-align:right;white-space:nowrap;">
                    <div style="display:inline-flex;gap:4px;">
                      ${it.url ? `<button type="button" class="btn-icon-sm" data-vt-copy="${esc(it.url)}" title="คัดลอกลิงก์"><i data-lucide="copy"></i></button>` : ''}
                      ${!isImp ? `
                        <button type="button" class="btn-icon-sm" data-vt-pin="${esc(it.id)}" title="${it.pinned ? 'เลิกปักหมุด' : 'ปักหมุด'}"><i data-lucide="pin"></i></button>
                        <button type="button" class="btn-icon-sm" data-vt-edit="${esc(it.id)}" title="แก้ไข"><i data-lucide="pencil"></i></button>
                        <button type="button" class="btn-icon-sm" data-vt-del="${esc(it.id)}" title="ลบ" style="color:var(--danger);"><i data-lucide="trash-2"></i></button>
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
    const wrap = document.getElementById('vtContentWrap');
    if (!wrap) return;
    wrap.innerHTML = this._renderCollectionHtml();
    this._bindCollectionEvents(wrap);
    this._hydratePreviewMedia(wrap);
    if (window.lucide) window.lucide.createIcons({ nodes: [wrap] });
  },

  /**
   * ตรวจสถานะภาพปก/ภาพตัวอย่างจิ๋ว + ลอง URL สำรองหากตัวหลักโหลดไม่ได้ + ปิด Skeleton อัตโนมัติ
   */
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

  /* ==================== 3. Preview Drawer ==================== */

  openItemPreview(item) {
    if (!item) return;
    const esc = NEXUS.UI.escapeHtml;
    const isImp = NEXUS.AUTH.isImpersonating();
    const tm = this._getDetailedTypeMeta(item);
    const tags = this._normalizeTags(item.tags);
    const previewUrl = this._buildEmbedPreviewUrl(item);
    const directImgUrl = this._buildDirectImageUrl(item);

    const toolbarHtml = `
      ${item.url ? `
        <a href="${esc(item.url)}" target="_blank" rel="noopener" class="btn btn-primary btn-sm">
          <i data-lucide="external-link"></i> เปิดต้นฉบับ
        </a>
        <button type="button" id="vtPvCopy" class="btn btn-outline btn-sm">
          <i data-lucide="copy"></i> คัดลอกลิงก์
        </button>
        <button type="button" id="vtPvQr" class="btn btn-outline btn-sm">
          <i data-lucide="qr-code"></i> QR Bridge
        </button>
      ` : ''}
      ${item.type === 'note' && NEXUS.RBAC.canAccessApp('notes') && NEXUS.MOD_NOTES && !isImp ? `
        <button type="button" id="vtPvMoveToNotes" class="btn btn-gold btn-sm">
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
            style="max-height:56vh;max-width:100%;border-radius:var(--radius-sm);cursor:zoom-in;"
          />
          <div class="text-xs text-muted" style="margin-top:6px;">คลิกที่รูปภาพเพื่อขยายเต็มจอ</div>
        </div>
      `;
    } else if (previewUrl) {
      visualHtml = `
        <div style="border-radius:var(--radius-md);overflow:hidden;border:1px solid var(--border-color);background:#ffffff;">
          <iframe src="${esc(previewUrl)}" style="width:100%;height:56vh;border:none;display:block;" allow="autoplay"></iframe>
        </div>
      `;
    }

    const bodyHtml = `
      ${visualHtml}
      <div class="reader-card" style="background:var(--bg-surface);">
        <div style="display:flex;align-items:center;gap:6px;flex-wrap:wrap;padding-bottom:8px;border-bottom:1px solid var(--border-color);">
          <span class="badge badge-navy">${esc(tm.label)}</span>
          <span class="badge badge-muted">${esc(item.category || 'ทั่วไป')}</span>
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
    `;

    NEXUS.UI.openPreview(
      item.title || 'ไม่มีชื่อ',
      `${item.category || 'ทั่วไป'} • อัปเดต ${NEXUS.UI.formatDateTimeTH(item.updatedAt)}`,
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

    const btnMove = document.getElementById('vtPvMoveToNotes');
    if (btnMove) {
      btnMove.addEventListener('click', () => {
        NEXUS.UI.closePreview();
        NEXUS.APP.navigate('notes');
        setTimeout(() => {
          if (NEXUS.MOD_NOTES && typeof NEXUS.MOD_NOTES.openEditorModal === 'function') {
            NEXUS.MOD_NOTES.openEditorModal(null);
            const tEl = document.getElementById('ntTitle');
            const cEl = document.getElementById('ntContent');
            if (tEl) tEl.value = item.title || '';
            if (cEl) {
              cEl.value = item.summary || '';
              cEl.dispatchEvent(new Event('input'));
            }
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
  },

  /* ==================== 4. ฟอร์มเพิ่ม / แก้ไข (เฉพาะ ไฟล์/รูปภาพ และ ลิงก์) ==================== */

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
                ? 'คลิกหรือลากวางเพื่อเปลี่ยนไฟล์ใหม่ (เว้นว่าง = ใช้ไฟล์เดิม)'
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
          if (res.title && titleEl && !titleEl.value.trim()) titleEl.value = res.title;
          const sumEl = document.getElementById('vtSummary');
          if (res.description && sumEl && !sumEl.value.trim()) sumEl.value = res.description;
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
      url: mode === 'link' ? url : (isEdit ? (editItem.url || '') : '')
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
        if (!Array.isArray(NEXUS.STATE.vaultItems)) NEXUS.STATE.vaultItems = [];
        const idx = NEXUS.STATE.vaultItems.findIndex(x => x.id === res.item.id);
        if (idx >= 0) NEXUS.STATE.vaultItems[idx] = res.item;
        else NEXUS.STATE.vaultItems.unshift(res.item);
        if (NEXUS.APP && NEXUS.APP.saveLocalCache) NEXUS.APP.saveLocalCache();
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
    const bodyHtml = `
      <p>ต้องการลบรายการ <strong>"${esc(item.title)}"</strong> ออกจากคลังเอกสารใช่หรือไม่?</p>
      <p class="text-xs text-muted" style="margin-top:6px;">ข้อมูลจะถูกลบออกจาก Google Sheets ถาวร</p>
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
    const btnSync = el.querySelector('#btnVtSync');
    const btnCats = el.querySelector('#btnVtManageCats');
    const btnAdd = el.querySelector('#btnVtAdd');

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
        const item = this._findById(el.getAttribute('data-vt-open'));
        if (item) this.openItemPreview(item);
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

    // 1. กรณีมีไฟล์บน Google Drive (รวมทั้งรูปภาพ, PDF, Docs, Sheets, Slides และลิงก์ Drive)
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

    // 2. รูปภาพจาก URL ตรงภายนอก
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

    // 3. ลิงก์เว็บไซต์ทั่วไป -> แสดงภาพแคปหน้าจอตัวอย่างเว็บคู่กับโลโก้เว็บจริง (ข้าม IP ภายใน)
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

    // 4. กรณีไฟล์ทั่วไปหรือบันทึกที่ไม่มี URL/Drive ID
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
