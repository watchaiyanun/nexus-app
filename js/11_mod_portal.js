/**
 * js/11_mod_portal.js (v7.4 — Visual Web Snapshot Cards & Real Favicons)
 * โมดูลศูนย์รวมเว็บไซต์และระบบงาน (Web Portal / App Hub)
 * เชื่อมต่อ API หลังบ้าน 09_Service_Portal.gs:
 * portal_list, portal_save, portal_toggle_pin, portal_delete
 * - แสดงภาพหน้าจอตัวอย่างของเว็บไซต์/ระบบบนการ์ดทันที + โลโก้เว็บจริง (Favicon)
 * - ระบบภายใน/เว็บที่แคปภาพไม่ได้ สลับเป็นการ์ดแบรนด์ไล่เฉดสีประจำระบบ + โลโก้เว็บอัตโนมัติ
 * - กดเข้าไปเปิดใช้งาน (แท็บใหม่ / ซ้อนในแอป Embed / QR Code) เหมือนเดิมทุกประการ
 */
window.NEXUS = window.NEXUS || {};

NEXUS.MOD_PORTAL = {
  _items: [],
  _loaded: false,
  _loading: false,
  _errorMsg: '',
  _loadedForUserId: '',

  _searchQuery: '',
  _filterCategory: 'all',
  _filterMode: 'all',   // 'all' | 'pinned' | 'iframe'
  _viewMode: 'grid',    // 'grid' | 'list'

  DEFAULT_CATEGORIES: [
    'แดชบอร์ดและรายงาน',
    'เครื่องมือช่วยงาน',
    'ระบบงานหน่วยงาน',
    'เว็บและแอปส่วนตัว'
  ],

  ICON_CHOICES: [
    { key: 'globe', label: 'เว็บทั่วไป' },
    { key: 'layout-dashboard', label: 'แดชบอร์ด' },
    { key: 'bar-chart-3', label: 'สถิติ/กราฟ' },
    { key: 'qr-code', label: 'QR Code' },
    { key: 'bot', label: 'AI / บอท' },
    { key: 'shield-check', label: 'ความปลอดภัย' },
    { key: 'file-search', label: 'ตรวจเอกสาร' },
    { key: 'car', label: 'จราจร/ถนน' },
    { key: 'map-pinned', label: 'แผนที่/พิกัด' },
    { key: 'wrench', label: 'เครื่องมือ' },
    { key: 'folder-kanban', label: 'จัดการงาน' },
    { key: 'database', label: 'ฐานข้อมูล' },
    { key: 'book-open', label: 'คู่มือ/ความรู้' },
    { key: 'smartphone', label: 'เว็บแอปมือถือ' },
    { key: 'sparkles', label: 'นวัตกรรม' },
    { key: 'rocket', label: 'ทางลัดด่วน' }
  ],

  COLOR_CHOICES: [
    '#0f2544',
    '#1d4ed8',
    '#0f766e',
    '#881337',
    '#b45309',
    '#4338ca',
    '#15803d',
    '#334155'
  ],

  STATUS_META: {
    ready: { label: 'พร้อมใช้งาน', cls: 'badge-success' },
    beta: { label: 'Beta / ทดสอบ', cls: 'badge-gold' },
    internal: { label: 'เฉพาะภายใน', cls: 'badge-navy' },
    maintenance: { label: 'ปรับปรุงระบบ', cls: 'badge-danger' }
  },

  VISIBILITY_META: {
    all: { label: 'ทุกคนในระบบ', cls: 'badge-muted' },
    admin: { label: 'เฉพาะแอดมิน', cls: 'badge-maroon' },
    owner: { label: 'เฉพาะฉัน', cls: 'badge-gold' }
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
          <p>กำลังโหลดรายชื่อเว็บไซต์และระบบงานจาก Google Sheets...</p>
        </div>
      `;
      this.loadPortals(true);
      return;
    }

    const esc = NEXUS.UI.escapeHtml;
    const isImp = NEXUS.AUTH.isImpersonating();
    const categories = this._getAllCategories();
    const pinnedCount = this._items.filter(i => i.pinned).length;

    el.innerHTML = `
      <div class="section-header">
        <div class="section-title">
          <i data-lucide="layout-grid"></i>
          <span>ศูนย์รวมระบบงาน (Web Portal)</span>
          <span class="badge badge-navy" id="ptCountBadge">${this._items.length} ระบบ</span>
          ${pinnedCount > 0 ? `<span class="badge badge-gold">ปักหมุด ${pinnedCount}</span>` : ''}
        </div>

        <div class="section-actions">
          <button type="button" id="btnPtSync" class="btn btn-outline btn-sm" title="ดึงข้อมูลล่าสุดจากชีต Web_Portals">
            <i data-lucide="refresh-cw"></i> ซิงก์ข้อมูล
          </button>
          <button type="button" id="btnPtAdd" class="btn btn-primary btn-sm" ${isImp ? 'disabled' : ''}>
            <i data-lucide="plus"></i> เพิ่มเว็บไซต์/ระบบ
          </button>
        </div>
      </div>

      ${this._errorMsg ? `
        <div class="card" style="margin-bottom:14px;border-left:4px solid var(--danger);background:var(--maroon-50);">
          <div style="display:flex;align-items:center;justify-content:space-between;gap:10px;flex-wrap:wrap;">
            <p class="text-sm" style="color:var(--danger);font-weight:500;">
              ⚠️ โหลดข้อมูลศูนย์รวมระบบไม่สำเร็จ: ${esc(this._errorMsg)}
            </p>
            <button type="button" id="btnPtRetry" class="btn btn-outline btn-sm">ลองใหม่</button>
          </div>
        </div>
      ` : ''}

      <div class="card" style="padding:14px 16px;margin-bottom:16px;">
        <div class="vault-toolbar" style="margin-bottom:10px;">
          <div class="input-with-icon" style="flex:1;min-width:220px;">
            <i data-lucide="search"></i>
            <input
              type="search"
              id="ptSearchInput"
              class="form-control"
              value="${esc(this._searchQuery)}"
              placeholder="ค้นหาชื่อระบบ, คำอธิบาย, หมวดหมู่ หรือ URL..."
            />
          </div>

          <div style="display:flex;gap:8px;flex-wrap:wrap;align-items:center;">
            <div class="tabs-bar">
              <button type="button" class="tab-btn ${this._filterMode === 'all' ? 'active' : ''}" data-pt-mode="all">ทั้งหมด</button>
              <button type="button" class="tab-btn ${this._filterMode === 'pinned' ? 'active' : ''}" data-pt-mode="pinned">ปักหมุด</button>
              <button type="button" class="tab-btn ${this._filterMode === 'iframe' ? 'active' : ''}" data-pt-mode="iframe">เปิดในแอป</button>
            </div>

            <div class="tabs-bar">
              <button type="button" class="tab-btn ${this._viewMode === 'grid' ? 'active' : ''}" data-pt-view="grid" title="มุมมองการ์ด">
                <i data-lucide="layout-grid"></i>
              </button>
              <button type="button" class="tab-btn ${this._viewMode === 'list' ? 'active' : ''}" data-pt-view="list" title="มุมมองตาราง">
                <i data-lucide="list"></i>
              </button>
            </div>
          </div>
        </div>

        <div class="filter-pills" id="ptCategoryPills" style="margin-bottom:0;">
          <button type="button" class="filter-pill ${this._filterCategory === 'all' ? 'active' : ''}" data-pt-cat="all">
            ทุกหมวดหมู่ (${this._items.length})
          </button>
          ${categories.map(cat => {
            const count = this._items.filter(i => i.category === cat).length;
            return `
              <button type="button" class="filter-pill ${this._filterCategory === cat ? 'active' : ''}" data-pt-cat="${esc(cat)}">
                ${esc(cat)} (${count})
              </button>
            `;
          }).join('')}
        </div>
      </div>

      <div id="ptContentWrap">${this._renderCollectionHtml()}</div>
    `;

    this._bindEvents(el);
    this._bindCollectionEvents(el);
    this._hydratePortalCovers(el);
    if (window.lucide) window.lucide.createIcons({ nodes: [el] });
  },

  /* ==================== 2. Cloud Sync (Google Sheets: Web_Portals) ==================== */

  async loadPortals(silent = false) {
    if (this._loading) return;
    this._loading = true;
    this._errorMsg = '';

    const activeUser = NEXUS.AUTH.getActiveUser();
    const uid = activeUser ? activeUser.userId : '';

    try {
      if (!silent) NEXUS.UI.showLoading('กำลังซิงก์รายชื่อเว็บไซต์จาก Google Sheets...');
      const res = await NEXUS.API.call('portal_list');
      this._items = Array.isArray(res.items) ? res.items : [];
      this._sortItems();
      NEXUS.STATE.portalItems = this._items;
      if (NEXUS.APP && NEXUS.APP.saveLocalCache) NEXUS.APP.saveLocalCache();
      this._loaded = true;
      this._loadedForUserId = uid;
      if (!silent) NEXUS.UI.toast(`ซิงก์ศูนย์รวมระบบแล้ว (${this._items.length} ระบบ)`, 'success');
    } catch (err) {
      this._loaded = true;
      this._loadedForUserId = uid;
      this._errorMsg = err.message || 'ไม่สามารถเชื่อมต่อ 09_Service_Portal.gs ได้';
      if (!silent) NEXUS.UI.toast(this._errorMsg, 'error');
    } finally {
      this._loading = false;
      if (!silent) NEXUS.UI.hideLoading();
      if (NEXUS.STATE.activeTab === 'portal') this.render();
    }
  },

  /* ==================== 3. Collection Rendering (Visual Snapshot Grid / Table) ==================== */

  _renderCollectionHtml() {
    const esc = NEXUS.UI.escapeHtml;
    const filtered = this._getFilteredItems();
    const isImp = NEXUS.AUTH.isImpersonating();

    const badge = document.getElementById('ptCountBadge');
    if (badge) badge.textContent = filtered.length + ' ระบบ';

    if (filtered.length === 0) {
      const hasFilter = Boolean(this._searchQuery || this._filterCategory !== 'all' || this._filterMode !== 'all');
      return `
        <div class="empty-state">
          <i data-lucide="globe"></i>
          <h3 style="margin-bottom:6px;">
            ${this._items.length === 0 ? 'ยังไม่มีเว็บไซต์หรือระบบงานในศูนย์รวม' : 'ไม่พบระบบที่ตรงกับเงื่อนไข'}
          </h3>
          <p class="text-sm text-muted" style="margin-bottom:16px;">
            ${this._items.length === 0
              ? 'รวมเว็บที่พัฒนาเอง แดชบอร์ด หรือเครื่องมือออนไลน์ไว้ที่เดียว พร้อมแสดงภาพหน้าจอตัวอย่าง เปิดซ้อนในแอป และสร้าง QR Code ในคลิกเดียว'
              : 'ลองล้างตัวกรองหรือเปลี่ยนคำค้นหาใหม่อีกครั้ง'}
          </p>
          <div style="display:flex;justify-content:center;gap:8px;flex-wrap:wrap;">
            ${hasFilter ? `
              <button type="button" id="btnPtResetFilter" class="btn btn-outline btn-sm">
                <i data-lucide="rotate-ccw"></i> ล้างตัวกรอง
              </button>
            ` : ''}
            ${!isImp ? `
              <button type="button" id="btnPtEmptyAdd" class="btn btn-primary btn-sm">
                <i data-lucide="plus"></i> เพิ่มเว็บไซต์แรก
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
          const st = this.STATUS_META[it.status] || this.STATUS_META.ready;
          const vis = this.VISIBILITY_META[it.visibility] || this.VISIBILITY_META.all;
          const canManage = this._canManageItem(it) && !isImp;
          const host = this._extractHost(it.url);

          return `
            <article class="vault-card card-interactive ${it.pinned ? 'is-pinned' : ''}" data-pt-launch="${esc(it.id)}" style="border-top:4px solid ${esc(it.color || '#0f2544')};">
              <!-- ภาพตัวอย่างหน้าเว็บ / ระบบงานทันทีบนการ์ด + การ์ดแบรนด์สำรอง -->
              ${this._renderPortalCoverHtml(it, esc)}

              <div class="vault-card-head">
                <div
                  class="vault-type-icon"
                  style="width:42px;height:42px;border-radius:12px;background:${esc(it.color || '#0f2544')};color:#ffffff;box-shadow:0 6px 14px ${esc(it.color || '#0f2544')}33;"
                >
                  <i data-lucide="${esc(it.icon || 'globe')}"></i>
                </div>

                <div style="flex:1;min-width:0;">
                  <div class="vault-card-title">${esc(it.title)}</div>
                  <div class="text-xs text-muted" style="white-space:nowrap;overflow:hidden;text-overflow:ellipsis;margin-top:2px;">
                    ${esc(host)}
                  </div>
                </div>

                ${canManage ? `
                  <button
                    type="button"
                    class="btn-icon-sm"
                    data-pt-pin="${esc(it.id)}"
                    title="${it.pinned ? 'เลิกปักหมุดหน้าแรก' : 'ปักหมุดขึ้นหน้าแรก'}"
                    style="${it.pinned ? 'color:var(--gold-600);border-color:var(--gold-500);background:var(--gold-50);' : ''}"
                  >
                    <i data-lucide="pin"></i>
                  </button>
                ` : (it.pinned ? `<span class="badge badge-gold">ปักหมุด</span>` : '')}
              </div>

              ${it.desc ? `<p class="vault-card-summary">${esc(it.desc)}</p>` : ''}

              <div class="tag-list">
                <span class="badge ${st.cls}">${esc(st.label)}</span>
                <span class="badge badge-muted">${esc(it.category)}</span>
                <span class="badge ${it.openMode === 'iframe' ? 'badge-info' : 'badge-muted'}">
                  ${it.openMode === 'iframe' ? 'เปิดในแอป' : 'แท็บใหม่'}
                </span>
                ${it.visibility !== 'all' ? `<span class="badge ${vis.cls}">${esc(vis.label)}</span>` : ''}
              </div>

              <div class="vault-card-foot">
                <div style="display:flex;align-items:center;gap:4px;">
                  <button type="button" class="btn-icon-sm" data-pt-embed="${esc(it.id)}" title="เปิดใช้งานซ้อนในแอป (Embed)">
                    <i data-lucide="panel-right-open"></i>
                  </button>
                  <a href="${(NEXUS.UI && NEXUS.UI.safeUrl ? NEXUS.UI.safeUrl(it.url) : '#')}" target="_blank" rel="noopener noreferrer" class="btn-icon-sm" onclick="event.stopPropagation();" title="เปิดในแท็บใหม่">
                    <i data-lucide="external-link"></i>
                  </a>
                  <button type="button" class="btn-icon-sm" data-pt-qr="${esc(it.id)}" title="สร้าง QR Code ทันที">
                    <i data-lucide="qr-code"></i>
                  </button>
                  <button type="button" class="btn-icon-sm" data-pt-copy="${esc(it.id)}" title="คัดลอกลิงก์">
                    <i data-lucide="copy"></i>
                  </button>
                </div>

                ${canManage ? `
                  <div style="display:flex;align-items:center;gap:4px;">
                    <button type="button" class="btn-icon-sm" data-pt-edit="${esc(it.id)}" title="แก้ไขข้อมูล">
                      <i data-lucide="pencil"></i>
                    </button>
                    <button type="button" class="btn-icon-sm" data-pt-del="${esc(it.id)}" title="ลบระบบ" style="color:var(--danger);">
                      <i data-lucide="trash-2"></i>
                    </button>
                  </div>
                ` : `<span class="text-xs text-muted">คลิกเพื่อเปิด</span>`}
              </div>
            </article>
          `;
        }).join('')}
      </div>
    `;
  },

  _renderPortalCoverHtml(it, esc) {
    const media = this._resolvePortalMedia(it);
    const hasImg = Boolean(media.snapshotUrl);

    return `
      <div class="nx-card-cover is-compact ${hasImg ? 'is-loading' : ''}">
        <div class="nx-cover-fallback" style="--cover-accent:${esc(it.color || '#0f2544')};">
          <span class="nx-cover-brand-box">
            ${media.faviconUrl ? `
              <img src="${esc(media.faviconUrl)}" alt="" loading="lazy" referrerpolicy="no-referrer" data-pt-fav="1" />
            ` : ''}
            <i data-lucide="${esc(it.icon || 'globe')}" ${media.faviconUrl ? 'data-pt-fav-fallback="1" style="display:none;"' : ''}></i>
          </span>
          <span class="nx-cover-host-chip">${esc(media.hostname || it.category || 'ระบบงาน')}</span>
        </div>

        ${hasImg ? `
          <img
            class="nx-cover-img"
            src="${esc(media.snapshotUrl)}"
            alt="${esc(it.title || '')}"
            loading="lazy"
            referrerpolicy="no-referrer"
            data-pt-cover-img="1"
          />
        ` : ''}

        <div class="nx-cover-badge-left">
          <span class="nx-cover-pill pill-web">
            <i data-lucide="${it.openMode === 'iframe' ? 'panel-right-open' : 'external-link'}"></i>
            ${it.openMode === 'iframe' ? 'เปิดในแอป' : 'แท็บใหม่'}
          </span>
        </div>

        ${media.hostname ? `
          <div class="nx-cover-fav-overlay">
            ${media.faviconUrl ? `<img src="${esc(media.faviconUrl)}" alt="" loading="lazy" referrerpolicy="no-referrer" onerror="this.remove()" />` : ''}
            <span>${esc(media.hostname)}</span>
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
              <th>ชื่อระบบ / เว็บไซต์</th>
              <th>หมวดหมู่</th>
              <th>สถานะ</th>
              <th>โหมดเปิด</th>
              <th style="text-align:right;">จัดการด่วน</th>
            </tr>
          </thead>
          <tbody>
            ${items.map(it => {
              const st = this.STATUS_META[it.status] || this.STATUS_META.ready;
              const canManage = this._canManageItem(it) && !isImp;
              const media = this._resolvePortalMedia(it);
              return `
                <tr class="card-interactive" data-pt-launch="${esc(it.id)}">
                  <td>
                    <div style="display:flex;align-items:center;gap:10px;min-width:180px;">
                      <span class="nx-portal-ico ${media.faviconUrl ? 'has-favicon' : ''}" style="width:34px;height:34px;border-radius:10px;background:${esc(it.color || '#0f2544')};color:#fff;display:inline-flex;align-items:center;justify-content:center;flex-shrink:0;">
                        <i data-lucide="${esc(it.icon || 'globe')}" style="width:16px;height:16px;"></i>
                        ${media.faviconUrl ? `
                          <img
                            class="nx-portal-fav-img"
                            src="${esc(media.faviconUrl)}"
                            alt=""
                            loading="lazy"
                            referrerpolicy="no-referrer"
                            data-pt-mini-fav="1"
                          />
                        ` : ''}
                      </span>
                      <div style="min-width:0;">
                        <div style="font-weight:600;">${it.pinned ? '📌 ' : ''}${esc(it.title)}</div>
                        <div class="text-xs text-muted">${esc(it.desc || this._extractHost(it.url))}</div>
                      </div>
                    </div>
                  </td>
                  <td><span class="badge badge-muted">${esc(it.category)}</span></td>
                  <td><span class="badge ${st.cls}">${esc(st.label)}</span></td>
                  <td class="text-xs text-muted">${it.openMode === 'iframe' ? 'เปิดในแอป' : 'แท็บใหม่'}</td>
                  <td style="text-align:right;white-space:nowrap;">
                    <div style="display:inline-flex;gap:4px;">
                      <button type="button" class="btn-icon-sm" data-pt-embed="${esc(it.id)}" title="เปิดในแอป"><i data-lucide="panel-right-open"></i></button>
                      <button type="button" class="btn-icon-sm" data-pt-qr="${esc(it.id)}" title="QR Code"><i data-lucide="qr-code"></i></button>
                      <button type="button" class="btn-icon-sm" data-pt-copy="${esc(it.id)}" title="คัดลอกลิงก์"><i data-lucide="copy"></i></button>
                      ${canManage ? `
                        <button type="button" class="btn-icon-sm" data-pt-edit="${esc(it.id)}" title="แก้ไข"><i data-lucide="pencil"></i></button>
                        <button type="button" class="btn-icon-sm" data-pt-del="${esc(it.id)}" title="ลบ" style="color:var(--danger);"><i data-lucide="trash-2"></i></button>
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
    const wrap = document.getElementById('ptContentWrap');
    if (!wrap) return;
    wrap.innerHTML = this._renderCollectionHtml();
    this._bindCollectionEvents(wrap);
    this._hydratePortalCovers(wrap);
    if (window.lucide) window.lucide.createIcons({ nodes: [wrap] });
  },

  _hydratePortalCovers(scope) {
    if (!scope) return;

    scope.querySelectorAll('img[data-pt-cover-img]').forEach(img => {
      const cover = img.closest('.nx-card-cover');
      const finishFail = () => {
        img.remove();
        if (cover) cover.classList.remove('is-loading');
      };
      const finishOk = () => {
        if (img.naturalWidth > 24 && img.naturalHeight > 24) {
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
        img.addEventListener('load', finishOk, { once: true });
        img.addEventListener('error', finishFail, { once: true });
      }
    });

    scope.querySelectorAll('img[data-pt-fav]').forEach(img => {
      const swapToIcon = () => {
        const box = img.closest('.nx-cover-brand-box');
        img.remove();
        if (box) {
          const ico = box.querySelector('[data-pt-fav-fallback]');
          if (ico) ico.style.display = '';
        }
      };
      if (img.complete) {
        if (img.naturalWidth <= 1) swapToIcon();
      } else {
        img.addEventListener('error', swapToIcon, { once: true });
      }
    });

    scope.querySelectorAll('img[data-pt-mini-fav]').forEach(img => {
      const markOk = () => {
        if (img.naturalWidth > 1 && img.naturalHeight > 1) img.classList.add('is-loaded');
        else img.remove();
      };
      if (img.complete) markOk();
      else {
        img.addEventListener('load', markOk, { once: true });
        img.addEventListener('error', () => img.remove(), { once: true });
      }
    });
  },

  _resolvePortalMedia(it) {
    const rawUrl = String((it && it.url) || '').trim();
    if (!/^https?:\/\//i.test(rawUrl)) {
      return { hostname: '', faviconUrl: '', snapshotUrl: '' };
    }

    // หากเป็นลิงก์ Google Drive / Docs / Sheets / Slides ดึงภาพปกหน้าแรกจาก Drive Thumbnail โดยตรง
    const driveMatch =
      rawUrl.match(/\/(?:file|document|spreadsheets|presentation)\/(?:u\/\d+\/)?d\/([A-Za-z0-9_-]{15,})/i) ||
      (/drive\.google\.com/i.test(rawUrl) ? rawUrl.match(/[?&]id=([A-Za-z0-9_-]{15,})/) : null);

    try {
      const u = new URL(rawUrl);
      const hostname = String(u.hostname || '').toLowerCase();
      const isPrivate =
        !hostname ||
        hostname === 'localhost' ||
        hostname.endsWith('.local') ||
        /^(127\.|10\.|192\.168\.|172\.(1[6-9]|2\d|3[01])\.)/.test(hostname);

      if (isPrivate) {
        return { hostname, faviconUrl: '', snapshotUrl: '' };
      }

      const faviconUrl = `https://www.google.com/s2/favicons?domain=${encodeURIComponent(hostname)}&sz=128`;
      const snapshotUrl = driveMatch
        ? `https://drive.google.com/thumbnail?id=${encodeURIComponent(driveMatch[1])}&sz=w800`
        : (it.status === 'internal' ? '' : `https://image.thum.io/get/width/640/crop/400/noanimate/${rawUrl}`);

      return { hostname, faviconUrl, snapshotUrl };
    } catch (e) {
      return { hostname: '', faviconUrl: '', snapshotUrl: '' };
    }
  },

  /* ==================== 4. เปิดใช้งานระบบ (New Tab / In-App Embed) & QR Modal ==================== */

  openPortalItem(item, forceMode = '') {
    if (!item || !item.url) return;
    const mode = forceMode || item.openMode || 'new_tab';
    if (mode === 'iframe') {
      this.openEmbedDrawer(item);
    } else {
      window.open(item.url, '_blank', 'noopener,noreferrer');
    }
  },

  openEmbedDrawer(item) {
    if (!item) return;
    const esc = NEXUS.UI.escapeHtml;
    const host = this._extractHost(item.url);
    const frameId = 'ptEmbedFrame_' + Date.now();

    const toolbarHtml = `
      <button type="button" id="ptEmbedReload" class="btn btn-outline btn-sm">
        <i data-lucide="refresh-cw"></i> โหลดหน้าเว็บใหม่
      </button>
      <button type="button" id="ptEmbedQr" class="btn btn-outline btn-sm">
        <i data-lucide="qr-code"></i> QR Code
      </button>
      <button type="button" id="ptEmbedCopy" class="btn btn-outline btn-sm">
        <i data-lucide="copy"></i> คัดลอกลิงก์
      </button>
      <a href="${(NEXUS.UI && NEXUS.UI.safeUrl ? NEXUS.UI.safeUrl(item.url) : '#')}" target="_blank" rel="noopener noreferrer" class="btn btn-primary btn-sm">
        <i data-lucide="external-link"></i> เปิดแท็บเต็มจอ
      </a>
    `;

    const bodyHtml = `
      <div class="preview-iframe-wrap" style="height:calc(100vh - 185px);min-height:460px;">
        <iframe id="${frameId}" src="${esc(item.url)}" title="${esc(item.title)}" allow="clipboard-write; camera; geolocation" allowfullscreen></iframe>
      </div>
      <p class="text-xs text-muted" style="margin-top:8px;">
        หมายเหตุ: หากเว็บไซต์ปลายทางป้องกันการฝังหน้าจอ (X-Frame-Options) กรุณากดปุ่ม <strong>"เปิดแท็บเต็มจอ"</strong> ด้านบน
      </p>
    `;

    NEXUS.UI.openPreview(
      item.title,
      `${item.category || 'Web Portal'} • ${host}`,
      bodyHtml,
      toolbarHtml
    );

    const btnReload = document.getElementById('ptEmbedReload');
    if (btnReload) {
      btnReload.addEventListener('click', () => {
        const ifr = document.getElementById(frameId);
        if (ifr) ifr.src = item.url;
      });
    }

    const btnQr = document.getElementById('ptEmbedQr');
    if (btnQr) btnQr.addEventListener('click', () => this.openQrModal(item));

    const btnCopy = document.getElementById('ptEmbedCopy');
    if (btnCopy) btnCopy.addEventListener('click', () => NEXUS.UI.copyText(item.url, 'คัดลอกลิงก์ระบบแล้ว'));
  },

  openQrModal(item) {
    if (!item || !item.url) return;
    const esc = NEXUS.UI.escapeHtml;

    const bodyHtml = `
      <div style="text-align:center;display:flex;flex-direction:column;align-items:center;gap:12px;">
        <div style="display:inline-flex;align-items:center;gap:8px;padding:6px 12px;border-radius:var(--radius-pill);background:var(--bg-subtle);border:1px solid var(--border-color);">
          <span style="width:10px;height:10px;border-radius:99px;background:${esc(item.color)};"></span>
          <strong style="font-size:0.9rem;">${esc(item.title)}</strong>
        </div>

        <div id="ptQrBox" style="padding:16px;background:#ffffff;border-radius:var(--radius-md);border:1px solid var(--border-color);box-shadow:var(--shadow-sm);display:inline-flex;align-items:center;justify-content:center;min-width:252px;min-height:252px;"></div>

        <div class="text-xs text-muted" style="word-break:break-all;max-width:360px;">
          ${esc(item.url)}
        </div>
      </div>
    `;

    const footerHtml = `
      <button type="button" id="btnPtQrCopy" class="btn btn-outline">
        <i data-lucide="copy"></i> คัดลอกลิงก์
      </button>
      <button type="button" id="btnPtQrDownload" class="btn btn-primary">
        <i data-lucide="download"></i> ดาวน์โหลด PNG
      </button>
    `;

    NEXUS.UI.openModal('QR Code เข้าสู่ระบบ', bodyHtml, footerHtml);

    const qrBox = document.getElementById('ptQrBox');
    if (qrBox && typeof window.QRCode === 'function') {
      qrBox.innerHTML = '';
      new window.QRCode(qrBox, {
        text: item.url,
        width: 220,
        height: 220,
        colorDark: '#0f2544',
        colorLight: '#ffffff',
        correctLevel: window.QRCode.CorrectLevel.M
      });
    } else if (qrBox) {
      qrBox.innerHTML = `<p class="text-xs text-muted">ไม่พบไลบรารีสร้าง QR Code</p>`;
    }

    const btnCopy = document.getElementById('btnPtQrCopy');
    if (btnCopy) btnCopy.addEventListener('click', () => NEXUS.UI.copyText(item.url, 'คัดลอกลิงก์แล้ว'));

    const btnDl = document.getElementById('btnPtQrDownload');
    if (btnDl) {
      btnDl.addEventListener('click', () => {
        if (!qrBox) return;
        const canvas = qrBox.querySelector('canvas');
        const img = qrBox.querySelector('img');
        const dataUrl = canvas ? canvas.toDataURL('image/png') : (img ? img.src : '');
        if (!dataUrl) return NEXUS.UI.toast('ไม่สามารถสร้างไฟล์รูป QR Code ได้', 'error');

        const a = document.createElement('a');
        a.href = dataUrl;
        a.download = `QR_${(item.title || 'portal').replace(/[^\wก-๙-]+/g, '_')}.png`;
        a.click();
        NEXUS.UI.toast('ดาวน์โหลดรูป QR Code เรียบร้อย', 'success');
      });
    }
  },

  /* ==================== 5. ฟอร์มเพิ่ม / แก้ไขเว็บไซต์ (Add / Edit Modal) ==================== */

  openFormModal(editItem = null) {
    if (NEXUS.AUTH.isImpersonating()) {
      return NEXUS.UI.toast('กรุณาออกจากโหมดจำลองมุมมองก่อนแก้ไขศูนย์รวมระบบ', 'error');
    }

    const isEdit = Boolean(editItem);
    const esc = NEXUS.UI.escapeHtml;
    const isAdmin = this._isAdmin();
    const categories = this._getAllCategories();

    const curTitle = isEdit ? editItem.title : '';
    const curDesc = isEdit ? editItem.desc : '';
    const curUrl = isEdit ? editItem.url : '';
    const curCat = isEdit ? editItem.category : categories[0];
    const curIcon = isEdit ? (editItem.icon || 'globe') : 'globe';
    const curColor = isEdit ? (editItem.color || '#0f2544') : this.COLOR_CHOICES[this._items.length % this.COLOR_CHOICES.length];
    const curStatus = isEdit ? (editItem.status || 'ready') : 'ready';
    const curOpenMode = isEdit ? (editItem.openMode || 'new_tab') : 'iframe';
    const curVis = isEdit ? (editItem.visibility || 'all') : (isAdmin ? 'all' : 'owner');
    const curSort = isEdit ? Number(editItem.sortOrder || 100) : ((this._items.length + 1) * 10);
    const curPinned = isEdit ? Boolean(editItem.pinned) : false;

    const bodyHtml = `
      <form id="ptForm" class="auth-form">
        <div style="display:flex;align-items:center;gap:14px;padding:12px 14px;border-radius:var(--radius-md);background:var(--bg-subtle);border:1px solid var(--border-color);">
          <div id="ptPreviewIconBox" style="width:48px;height:48px;border-radius:14px;background:${esc(curColor)};color:#ffffff;display:inline-flex;align-items:center;justify-content:center;flex-shrink:0;box-shadow:0 6px 14px rgba(15,37,68,0.2);">
            <i data-lucide="${esc(curIcon)}" style="width:22px;height:22px;"></i>
          </div>
          <div style="min-width:0;flex:1;">
            <div id="ptPreviewTitle" style="font-family:var(--font-heading);font-weight:700;font-size:0.98rem;">
              ${esc(curTitle || 'ชื่อเว็บไซต์หรือระบบของคุณ')}
            </div>
            <div id="ptPreviewDesc" class="text-xs text-muted" style="white-space:nowrap;overflow:hidden;text-overflow:ellipsis;">
              ${esc(curDesc || 'คำอธิบายสั้นๆ เกี่ยวกับหน้าที่ของระบบนี้')}
            </div>
          </div>
        </div>

        <div class="form-row">
          <div class="form-group">
            <label for="ptTitle">ชื่อระบบ / เว็บไซต์ <span style="color:var(--danger);">*</span></label>
            <input type="text" id="ptTitle" value="${esc(curTitle)}" placeholder="เช่น QR Batch Studio / แดชบอร์ด ชมส." required />
          </div>

          <div class="form-group">
            <label for="ptCategory">หมวดหมู่</label>
            <input type="text" id="ptCategory" list="ptCatDatalist" value="${esc(curCat)}" placeholder="เลือกหรือพิมพ์หมวดหมู่ใหม่" />
            <datalist id="ptCatDatalist">
              ${categories.map(c => `<option value="${esc(c)}"></option>`).join('')}
            </datalist>
          </div>
        </div>

        <div class="form-group">
          <label for="ptUrl">ลิงก์ URL ของเว็บไซต์ <span style="color:var(--danger);">*</span></label>
          <input type="url" id="ptUrl" value="${esc(curUrl)}" placeholder="https://watchaiyanun.github.io/..." required />
        </div>

        <div class="form-group">
          <label for="ptDesc">คำอธิบายสั้นๆ (1–2 บรรทัด)</label>
          <input type="text" id="ptDesc" value="${esc(curDesc)}" placeholder="เช่น ระบบสร้าง QR Code มาตรฐานงานสารบรรณและพิมพ์ A4" />
        </div>

        <div class="form-row">
          <div class="form-group">
            <label>สีประจำระบบ</label>
            <div style="display:flex;align-items:center;gap:6px;flex-wrap:wrap;">
              ${this.COLOR_CHOICES.map(hex => `
                <button
                  type="button"
                  data-pt-pick-color="${hex}"
                  title="${hex}"
                  style="width:28px;height:28px;border-radius:8px;border:2px solid ${curColor.toLowerCase() === hex ? '#0f172a' : 'transparent'};background:${hex};padding:0;"
                ></button>
              `).join('')}
              <input type="color" id="ptColor" value="${esc(curColor)}" style="width:36px;height:28px;padding:2px;min-height:28px;" title="เลือกสีเอง" />
            </div>
          </div>

          <div class="form-group">
            <label for="ptIcon">ชื่อไอคอน (Lucide Icon)</label>
            <input type="text" id="ptIcon" value="${esc(curIcon)}" placeholder="เช่น globe, qr-code, bar-chart-3" />
          </div>
        </div>

        <div class="form-group">
          <label class="text-xs text-muted">เลือกไอคอนด่วน</label>
          <div style="display:grid;grid-template-columns:repeat(auto-fill,minmax(42px,1fr));gap:6px;" id="ptIconGrid">
            ${this.ICON_CHOICES.map(ic => `
              <button
                type="button"
                class="btn-icon-sm"
                data-pt-pick-icon="${ic.key}"
                title="${esc(ic.label)} (${ic.key})"
                style="width:100%;height:38px;${curIcon === ic.key ? 'border-color:var(--navy-800);background:var(--navy-50);color:var(--navy-900);' : ''}"
              >
                <i data-lucide="${ic.key}"></i>
              </button>
            `).join('')}
          </div>
        </div>

        <div class="form-row">
          <div class="form-group">
            <label for="ptOpenMode">โหมดเปิดเมื่อคลิกการ์ด</label>
            <select id="ptOpenMode">
              <option value="iframe"${curOpenMode === 'iframe' ? ' selected' : ''}>เปิดซ้อนในแอป NEXUS (เหมาะกับเว็บที่ทำเอง)</option>
              <option value="new_tab"${curOpenMode === 'new_tab' ? ' selected' : ''}>เปิดในแท็บเบราว์เซอร์ใหม่</option>
            </select>
          </div>

          <div class="form-group">
            <label for="ptStatus">ป้ายสถานะระบบ</label>
            <select id="ptStatus">
              <option value="ready"${curStatus === 'ready' ? ' selected' : ''}>พร้อมใช้งาน</option>
              <option value="beta"${curStatus === 'beta' ? ' selected' : ''}>Beta / กำลังพัฒนา</option>
              <option value="internal"${curStatus === 'internal' ? ' selected' : ''}>ใช้งานภายใน</option>
              <option value="maintenance"${curStatus === 'maintenance' ? ' selected' : ''}>ปิดปรับปรุงชั่วคราว</option>
            </select>
          </div>
        </div>

        <div class="form-row">
          <div class="form-group">
            <label for="ptVisibility">สิทธิ์การมองเห็น</label>
            <select id="ptVisibility" ${!isAdmin ? 'disabled' : ''}>
              <option value="all"${curVis === 'all' ? ' selected' : ''}>ทุกคนในระบบ NEXUS</option>
              <option value="admin"${curVis === 'admin' ? ' selected' : ''}>เฉพาะแอดมิน</option>
              <option value="owner"${curVis === 'owner' ? ' selected' : ''}>เฉพาะฉัน (ส่วนตัว)</option>
            </select>
          </div>

          <div class="form-group">
            <label for="ptSortOrder">ลำดับการเรียง (เลขน้อยขึ้นก่อน)</label>
            <input type="number" id="ptSortOrder" value="${curSort}" min="1" max="9999" />
          </div>
        </div>

        <label class="check-chip" style="justify-content:center;">
          <input type="checkbox" id="ptPinned" ${curPinned ? 'checked' : ''} />
          <span>ปักหมุดระบบนี้ไปแสดงในหน้าแรก (Home) ด้วย</span>
        </label>
      </form>
    `;

    const footerHtml = `
      <button type="button" class="btn btn-outline" onclick="NEXUS.UI.closeModal()">ยกเลิก</button>
      <button type="button" id="btnPtFormSave" class="btn btn-primary">
        <i data-lucide="save"></i> ${isEdit ? 'บันทึกการแก้ไข' : 'บันทึกลง Google Sheets'}
      </button>
    `;

    NEXUS.UI.openModal(
      isEdit ? 'แก้ไขข้อมูลเว็บไซต์ / ระบบ' : 'เพิ่มเว็บไซต์เข้าศูนย์รวมระบบ',
      bodyHtml,
      footerHtml,
      { large: true }
    );

    this._bindFormModalEvents(editItem);
  },

  _bindFormModalEvents(editItem) {
    const titleEl = document.getElementById('ptTitle');
    const descEl = document.getElementById('ptDesc');
    const colorEl = document.getElementById('ptColor');
    const iconEl = document.getElementById('ptIcon');

    const pvBox = document.getElementById('ptPreviewIconBox');
    const pvTitle = document.getElementById('ptPreviewTitle');
    const pvDesc = document.getElementById('ptPreviewDesc');

    const updatePreview = () => {
      if (pvTitle && titleEl) pvTitle.textContent = titleEl.value.trim() || 'ชื่อเว็บไซต์หรือระบบของคุณ';
      if (pvDesc && descEl) pvDesc.textContent = descEl.value.trim() || 'คำอธิบายสั้นๆ เกี่ยวกับหน้าที่ของระบบนี้';
      if (pvBox && colorEl) pvBox.style.background = colorEl.value || '#0f2544';
      if (pvBox && iconEl) {
        const iconName = (iconEl.value || 'globe').trim();
        pvBox.innerHTML = `<i data-lucide="${NEXUS.UI.escapeHtml(iconName)}" style="width:22px;height:22px;"></i>`;
        if (window.lucide) window.lucide.createIcons({ nodes: [pvBox] });
      }
    };

    if (titleEl) titleEl.addEventListener('input', updatePreview);
    if (descEl) descEl.addEventListener('input', updatePreview);
    if (colorEl) colorEl.addEventListener('input', updatePreview);
    if (iconEl) iconEl.addEventListener('input', updatePreview);

    document.querySelectorAll('#ptForm [data-pt-pick-color]').forEach(btn => {
      btn.addEventListener('click', () => {
        const hex = btn.getAttribute('data-pt-pick-color');
        if (colorEl) colorEl.value = hex;
        document.querySelectorAll('#ptForm [data-pt-pick-color]').forEach(b => {
          b.style.borderColor = b === btn ? '#0f172a' : 'transparent';
        });
        updatePreview();
      });
    });

    document.querySelectorAll('#ptIconGrid [data-pt-pick-icon]').forEach(btn => {
      btn.addEventListener('click', () => {
        const ic = btn.getAttribute('data-pt-pick-icon');
        if (iconEl) iconEl.value = ic;
        document.querySelectorAll('#ptIconGrid [data-pt-pick-icon]').forEach(b => {
          const active = b === btn;
          b.style.borderColor = active ? 'var(--navy-800)' : '';
          b.style.background = active ? 'var(--navy-50)' : '';
          b.style.color = active ? 'var(--navy-900)' : '';
        });
        updatePreview();
      });
    });

    const btnSave = document.getElementById('btnPtFormSave');
    if (btnSave) {
      btnSave.addEventListener('click', () => this._submitPortalForm(editItem));
    }
  },

  async _submitPortalForm(editItem) {
    const isEdit = Boolean(editItem);
    const title = (document.getElementById('ptTitle').value || '').trim();
    const url = (document.getElementById('ptUrl').value || '').trim();
    const desc = (document.getElementById('ptDesc').value || '').trim();
    const category = (document.getElementById('ptCategory').value || 'ระบบงานทั่วไป').trim();
    const color = document.getElementById('ptColor').value || '#0f2544';
    const icon = (document.getElementById('ptIcon').value || 'globe').trim();
    const openMode = document.getElementById('ptOpenMode').value || 'new_tab';
    const status = document.getElementById('ptStatus').value || 'ready';
    const visibility = document.getElementById('ptVisibility').value || 'all';
    const sortOrder = Number(document.getElementById('ptSortOrder').value || 100);
    const pinned = Boolean(document.getElementById('ptPinned').checked);

    if (!title) return NEXUS.UI.toast('กรุณาระบุชื่อเว็บไซต์หรือชื่อระบบ', 'error');
    if (!/^https?:\/\//i.test(url)) return NEXUS.UI.toast('ลิงก์ URL ต้องขึ้นต้นด้วย http:// หรือ https://', 'error');

    try {
      NEXUS.UI.showLoading(isEdit ? 'กำลังบันทึกการแก้ไขลง Google Sheets...' : 'กำลังเพิ่มเว็บไซต์ลง Google Sheets...');
      const res = await NEXUS.API.call('portal_save', {
        id: isEdit ? editItem.id : '',
        title,
        desc,
        url,
        category,
        icon,
        color,
        status,
        openMode,
        pinned,
        visibility,
        sortOrder
      });

      if (res.item) {
        const idx = this._items.findIndex(x => x.id === res.item.id);
        if (idx >= 0) this._items[idx] = res.item;
        else this._items.push(res.item);
        this._sortItems();
        NEXUS.STATE.portalItems = this._items;
        if (NEXUS.APP && NEXUS.APP.saveLocalCache) NEXUS.APP.saveLocalCache();
      }

      NEXUS.UI.closeModal();
      this.render();
      NEXUS.UI.toast(isEdit ? 'อัปเดตข้อมูลระบบเรียบร้อยแล้ว' : 'เพิ่มเว็บไซต์เข้าศูนย์รวมระบบเรียบร้อยแล้ว', 'success');
    } catch (err) {
      NEXUS.UI.toast(err.message || 'บันทึกข้อมูลไม่สำเร็จ', 'error');
    } finally {
      NEXUS.UI.hideLoading();
    }
  },

  /* ==================== 6. Toggle Pin & Delete ==================== */

  async _togglePin(item) {
    try {
      NEXUS.UI.showLoading('กำลังอัปเดตการปักหมุด...');
      const nextPinned = !item.pinned;
      await NEXUS.API.call('portal_toggle_pin', { id: item.id, pinned: nextPinned });
      item.pinned = nextPinned;
      this._sortItems();
      NEXUS.STATE.portalItems = this._items;
      if (NEXUS.APP && NEXUS.APP.saveLocalCache) NEXUS.APP.saveLocalCache();
      this.render();
      NEXUS.UI.toast(nextPinned ? 'ปักหมุดขึ้นหน้าแรกเรียบร้อย' : 'ยกเลิกการปักหมุดแล้ว', 'success');
    } catch (err) {
      NEXUS.UI.toast(err.message || 'อัปเดตปักหมุดไม่สำเร็จ', 'error');
    } finally {
      NEXUS.UI.hideLoading();
    }
  },

  _confirmDelete(item) {
    const esc = NEXUS.UI.escapeHtml;
    const bodyHtml = `
      <p>ต้องการลบระบบ <strong>"${esc(item.title)}"</strong> ออกจากศูนย์รวมระบบ (Web Portal) ใช่หรือไม่?</p>
      <p class="text-xs text-muted" style="margin-top:6px;">การลบนี้จะลบเฉพาะทางลัดใน NEXUS เท่านั้น ไม่กระทบเว็บไซต์ต้นทาง</p>
    `;
    const footerHtml = `
      <button type="button" class="btn btn-outline" onclick="NEXUS.UI.closeModal()">ยกเลิก</button>
      <button type="button" id="btnPtConfirmDel" class="btn btn-maroon">
        <i data-lucide="trash-2"></i> ยืนยันการลบ
      </button>
    `;

    NEXUS.UI.openModal('ยืนยันการลบเว็บไซต์ออกจากศูนย์รวม', bodyHtml, footerHtml);

    const btn = document.getElementById('btnPtConfirmDel');
    if (btn) {
      btn.addEventListener('click', async () => {
        try {
          NEXUS.UI.showLoading('กำลังลบรายการออกจาก Google Sheets...');
          await NEXUS.API.call('portal_delete', { id: item.id });
          this._items = this._items.filter(x => x.id !== item.id);
          NEXUS.STATE.portalItems = this._items;
          if (NEXUS.APP && NEXUS.APP.saveLocalCache) NEXUS.APP.saveLocalCache();
          NEXUS.UI.closeModal();
          this.render();
          NEXUS.UI.toast('ลบเว็บไซต์ออกจากศูนย์รวมแล้ว', 'success');
        } catch (err) {
          NEXUS.UI.toast(err.message || 'ลบรายการไม่สำเร็จ', 'error');
        } finally {
          NEXUS.UI.hideLoading();
        }
      });
    }
  },

  /* ==================== 7. Event Binding & Helpers ==================== */

  _bindEvents(container) {
    const btnSync = container.querySelector('#btnPtSync');
    const btnRetry = container.querySelector('#btnPtRetry');
    const btnAdd = container.querySelector('#btnPtAdd');

    if (btnSync) btnSync.addEventListener('click', () => this.loadPortals(false));
    if (btnRetry) btnRetry.addEventListener('click', () => this.loadPortals(false));
    if (btnAdd) btnAdd.addEventListener('click', () => this.openFormModal(null));

    const searchInput = container.querySelector('#ptSearchInput');
    if (searchInput) {
      searchInput.addEventListener('input', e => {
        this._searchQuery = String(e.target.value || '').trim();
        this._refreshCollectionOnly();
      });
    }

    container.querySelectorAll('[data-pt-mode]').forEach(btn => {
      btn.addEventListener('click', () => {
        this._filterMode = btn.getAttribute('data-pt-mode') || 'all';
        container.querySelectorAll('[data-pt-mode]').forEach(b => {
          b.classList.toggle('active', b.getAttribute('data-pt-mode') === this._filterMode);
        });
        this._refreshCollectionOnly();
      });
    });

    container.querySelectorAll('[data-pt-view]').forEach(btn => {
      btn.addEventListener('click', () => {
        this._viewMode = btn.getAttribute('data-pt-view') || 'grid';
        container.querySelectorAll('[data-pt-view]').forEach(b => {
          b.classList.toggle('active', b.getAttribute('data-pt-view') === this._viewMode);
        });
        this._refreshCollectionOnly();
      });
    });

    container.querySelectorAll('[data-pt-cat]').forEach(pill => {
      pill.addEventListener('click', () => {
        this._filterCategory = pill.getAttribute('data-pt-cat') || 'all';
        container.querySelectorAll('[data-pt-cat]').forEach(p => {
          p.classList.toggle('active', p.getAttribute('data-pt-cat') === this._filterCategory);
        });
        this._refreshCollectionOnly();
      });
    });
  },

  _bindCollectionEvents(scopeEl) {
    const btnReset = scopeEl.querySelector('#btnPtResetFilter');
    if (btnReset) {
      btnReset.addEventListener('click', () => {
        this._searchQuery = '';
        this._filterCategory = 'all';
        this._filterMode = 'all';
        this.render();
      });
    }

    const btnEmptyAdd = scopeEl.querySelector('#btnPtEmptyAdd');
    if (btnEmptyAdd) btnEmptyAdd.addEventListener('click', () => this.openFormModal(null));

    scopeEl.querySelectorAll('[data-pt-launch]').forEach(el => {
      el.addEventListener('click', () => {
        const item = this._findById(el.getAttribute('data-pt-launch'));
        if (item) this.openPortalItem(item);
      });
    });

    scopeEl.querySelectorAll('[data-pt-embed]').forEach(btn => {
      btn.addEventListener('click', e => {
        e.stopPropagation();
        const item = this._findById(btn.getAttribute('data-pt-embed'));
        if (item) this.openEmbedDrawer(item);
      });
    });

    scopeEl.querySelectorAll('[data-pt-qr]').forEach(btn => {
      btn.addEventListener('click', e => {
        e.stopPropagation();
        const item = this._findById(btn.getAttribute('data-pt-qr'));
        if (item) this.openQrModal(item);
      });
    });

    scopeEl.querySelectorAll('[data-pt-copy]').forEach(btn => {
      btn.addEventListener('click', e => {
        e.stopPropagation();
        const item = this._findById(btn.getAttribute('data-pt-copy'));
        if (item) NEXUS.UI.copyText(item.url, 'คัดลอกลิงก์เรียบร้อย');
      });
    });

    scopeEl.querySelectorAll('[data-pt-pin]').forEach(btn => {
      btn.addEventListener('click', e => {
        e.stopPropagation();
        const item = this._findById(btn.getAttribute('data-pt-pin'));
        if (item) this._togglePin(item);
      });
    });

    scopeEl.querySelectorAll('[data-pt-edit]').forEach(btn => {
      btn.addEventListener('click', e => {
        e.stopPropagation();
        const item = this._findById(btn.getAttribute('data-pt-edit'));
        if (item) this.openFormModal(item);
      });
    });

    scopeEl.querySelectorAll('[data-pt-del]').forEach(btn => {
      btn.addEventListener('click', e => {
        e.stopPropagation();
        const item = this._findById(btn.getAttribute('data-pt-del'));
        if (item) this._confirmDelete(item);
      });
    });
  },

  _getFilteredItems() {
    const q = this._searchQuery.toLowerCase();
    return this._items.filter(it => {
      if (this._filterCategory !== 'all' && it.category !== this._filterCategory) return false;
      if (this._filterMode === 'pinned' && !it.pinned) return false;
      if (this._filterMode === 'iframe' && it.openMode !== 'iframe') return false;
      if (q) {
        const hay = [it.title, it.desc, it.category, it.url].join(' ').toLowerCase();
        if (!hay.includes(q)) return false;
      }
      return true;
    });
  },

  _getAllCategories() {
    const set = new Set(this.DEFAULT_CATEGORIES);
    this._items.forEach(it => {
      if (it.category) set.add(it.category);
    });
    return Array.from(set);
  },

  _isAdmin() {
    const u = NEXUS.AUTH.getActiveUser();
    return Boolean(u && u.rolePreset === 'admin');
  },

  _canManageItem(item) {
    const u = NEXUS.AUTH.getActiveUser();
    if (!u || !item) return false;
    if (this._isAdmin()) return true;
    return !item.ownerId || item.ownerId === u.userId;
  },

  _findById(id) {
    return this._items.find(x => x.id === id) || null;
  },

  _sortItems() {
    this._items.sort((a, b) => {
      if (a.pinned !== b.pinned) return a.pinned ? -1 : 1;
      if (Number(a.sortOrder || 100) !== Number(b.sortOrder || 100)) {
        return Number(a.sortOrder || 100) - Number(b.sortOrder || 100);
      }
      return String(b.updatedAt || '').localeCompare(String(a.updatedAt || ''));
    });
  },

  _extractHost(rawUrl) {
    try {
      const u = new URL(rawUrl);
      return u.hostname + (u.pathname && u.pathname !== '/' ? u.pathname.replace(/\/$/, '') : '');
    } catch (e) {
      return String(rawUrl || '');
    }
  }
};
