/**
 * js/03_mod_home.js
 * โมดูลหน้าแรกสไตล์แอปพลิเคชัน (App Home / Native Launcher, KPI, Global Search,
 * Pinned Web Portals, Recent Portfolio & Pinned Vault)
 */
window.NEXUS = window.NEXUS || {};

NEXUS.MOD_HOME = {
  _searchQuery: '',

  /**
   * เรนเดอร์หน้าแรกทั้งหมดลงใน container
   */
  render(container) {
    const el = container || document.getElementById('mainContent');
    if (!el) return;

    this._searchQuery = String(NEXUS.STATE.globalSearchQuery || '').trim();
    const user = NEXUS.AUTH.getActiveUser();
    const canPortal = NEXUS.RBAC.canAccessApp('portal');
    const canVault = NEXUS.RBAC.canAccessApp('vault');
    const canPortfolio = NEXUS.RBAC.canAccessApp('portfolio');

    el.innerHTML = `
      ${this._renderHero(user)}
      ${this._renderSearchBar()}
      <div id="homeSearchResultsWrap">${this._renderSearchResultsHtml()}</div>
      ${this._renderKpiGrid()}
      ${this._renderLauncher()}
      ${canPortal ? this._renderPinnedPortals() : ''}
      ${canPortfolio ? this._renderRecentPortfolio() : ''}
      ${canVault ? this._renderPinnedVault() : ''}
    `;

    this._bindEvents(el);
    if (window.lucide) window.lucide.createIcons();
  },

  /**
   * รับคำค้นหาจากช่อง Global Search ด้านบนหรือช่องค้นหาในหน้าแรก โดยไม่อัปเดตทั้งหน้าเพื่อไม่ให้เคอร์เซอร์หลุด
   */
  setSearch(query) {
    this._searchQuery = String(query || '').trim();
    NEXUS.STATE.globalSearchQuery = this._searchQuery;

    const homeInput = document.getElementById('homeSearchInput');
    if (homeInput && document.activeElement !== homeInput) {
      homeInput.value = this._searchQuery;
    }

    const headerInput = document.getElementById('globalSearchInput');
    if (headerInput && document.activeElement !== headerInput) {
      headerInput.value = this._searchQuery;
    }

    const wrap = document.getElementById('homeSearchResultsWrap');
    if (wrap) {
      wrap.innerHTML = this._renderSearchResultsHtml();
      this._bindResultClicks(wrap);
      if (window.lucide) window.lucide.createIcons({ nodes: [wrap] });
    }
  },

  /* ==================== 1. Hero Greeting Card ==================== */

  _renderHero(user) {
    const esc = NEXUS.UI.escapeHtml;
    const greeting = this._getTimeGreeting();
    const todayTH = new Date().toLocaleDateString('th-TH', {
      weekday: 'long',
      day: 'numeric',
      month: 'long',
      year: 'numeric'
    });
    const name = user ? (user.displayName || user.username) : 'ผู้ใช้งาน';
    const pos = user ? (user.position || '') : '';
    const roleLabel = user ? NEXUS.RBAC.getRoleLabel(user.rolePreset) : '';
    const isImp = NEXUS.AUTH.isImpersonating();

    return `
      <section class="hero-card">
        <div class="hero-top">
          <div>
            <div class="hero-greeting">${esc(greeting)} • ${esc(todayTH)}</div>
            <h2 class="hero-name">${esc(name)}</h2>
            ${pos ? `<div class="hero-pos">${esc(pos)}</div>` : ''}
          </div>
          <div style="display:flex;flex-wrap:wrap;align-items:center;gap:8px;">
            <span class="badge badge-gold">
              <i data-lucide="shield" style="width:13px;height:13px;"></i>
              ${esc(roleLabel)}
            </span>
            ${!isImp ? `
              <button type="button" class="btn btn-sm" id="homeBtnProfile" style="background:rgba(255,255,255,0.14);color:#fff;border-color:rgba(255,255,255,0.25);">
                <i data-lucide="user-cog"></i> โปรไฟล์
              </button>
            ` : ''}
          </div>
        </div>
      </section>
    `;
  },

  /* ==================== 2. Search Bar & Instant Cross-Module Results ==================== */

  _renderSearchBar() {
    const esc = NEXUS.UI.escapeHtml;
    return `
      <div class="card" style="padding:12px 14px;margin-bottom:18px;">
        <div class="input-group-inline">
          <div class="input-with-icon" style="flex:1;">
            <i data-lucide="search"></i>
            <input
              type="search"
              id="homeSearchInput"
              class="form-control"
              value="${esc(this._searchQuery)}"
              placeholder="ค้นหาด่วนทั้งระบบ: ชื่อเว็บไซต์/ระบบงาน, เอกสาร, แท็ก, แฟ้มประวัติ หรือสถานที่..."
            />
          </div>
          <button type="button" id="homeBtnClearSearch" class="btn btn-outline btn-sm ${this._searchQuery ? '' : 'hidden'}">
            ล้างคำค้น
          </button>
        </div>
      </div>
    `;
  },

  _renderSearchResultsHtml() {
    const q = this._searchQuery.toLowerCase();
    const clearBtn = document.getElementById('homeBtnClearSearch');
    if (clearBtn) clearBtn.classList.toggle('hidden', !q);
    if (!q) return '';

    const esc = NEXUS.UI.escapeHtml;

    const portalMatches = NEXUS.RBAC.canAccessApp('portal')
      ? (NEXUS.STATE.portalItems || []).filter(it => {
          const hay = [it.title, it.desc, it.category, it.url].join(' ').toLowerCase();
          return hay.includes(q);
        })
      : [];

    const vaultMatches = NEXUS.RBAC.canAccessApp('vault')
      ? this._getAccessibleVaultItems().filter(it => {
          const hay = [it.title, it.category, it.summary, (it.tags || []).join(' '), it.url].join(' ').toLowerCase();
          return hay.includes(q);
        })
      : [];

    const portMatches = NEXUS.RBAC.canAccessApp('portfolio')
      ? (NEXUS.STATE.portfolioItems || []).filter(it => {
          const hay = [it.title, it.category, it.location, it.eventDateTH, it.detail].join(' ').toLowerCase();
          return hay.includes(q);
        })
      : [];

    const total = portalMatches.length + vaultMatches.length + portMatches.length;

    if (total === 0) {
      return `
        <div class="card" style="margin-bottom:20px;border-style:dashed;text-align:center;padding:24px;">
          <p class="text-muted">ไม่พบเว็บไซต์ เอกสาร หรือแฟ้มประวัติที่ตรงกับคำว่า "<strong>${esc(this._searchQuery)}</strong>"</p>
        </div>
      `;
    }

    return `
      <section class="card" style="margin-bottom:22px;border-color:var(--gold-500);">
        <div class="section-header" style="margin-bottom:12px;">
          <div class="section-title" style="font-size:1rem;">
            <i data-lucide="sparkles"></i>
            <span>ผลการค้นหาทั้งระบบ (${total} รายการ)</span>
          </div>
          <span class="badge badge-gold">คำค้น: ${esc(this._searchQuery)}</span>
        </div>

        <div style="display:flex;flex-direction:column;gap:8px;">
          ${portalMatches.slice(0, 6).map(it => `
            <div class="card-interactive" data-open-portal="${esc(it.id)}" style="padding:10px 12px;border:1px solid var(--border-color);border-radius:var(--radius-sm);display:flex;align-items:center;justify-content:space-between;gap:10px;">
              <div style="display:flex;align-items:center;gap:10px;min-width:0;">
                <span style="width:30px;height:30px;border-radius:8px;background:${esc(it.color || '#0f2544')};color:#fff;display:inline-flex;align-items:center;justify-content:center;flex-shrink:0;">
                  <i data-lucide="${esc(it.icon || 'globe')}" style="width:15px;height:15px;"></i>
                </span>
                <div style="min-width:0;">
                  <div style="font-weight:600;font-size:0.92rem;white-space:nowrap;overflow:hidden;text-overflow:ellipsis;">${esc(it.title)}</div>
                  <div class="text-xs text-muted">${esc(it.category || 'ศูนย์รวมระบบ')} • ${it.openMode === 'iframe' ? 'เปิดในแอป' : 'แท็บใหม่'}</div>
                </div>
              </div>
              <span class="badge badge-info">ศูนย์รวมระบบ</span>
            </div>
          `).join('')}

          ${vaultMatches.slice(0, 6).map(it => `
            <div class="card-interactive" data-open-vault="${esc(it.id)}" style="padding:10px 12px;border:1px solid var(--border-color);border-radius:var(--radius-sm);display:flex;align-items:center;justify-content:space-between;gap:10px;">
              <div style="min-width:0;">
                <div style="font-weight:600;font-size:0.92rem;white-space:nowrap;overflow:hidden;text-overflow:ellipsis;">${esc(it.title)}</div>
                <div class="text-xs text-muted">${esc(it.category || 'คลังเอกสาร')} • ${esc(NEXUS.RBAC.getScopeLabel(it.scope))}</div>
              </div>
              <span class="badge badge-navy">คลังเอกสาร</span>
            </div>
          `).join('')}

          ${portMatches.slice(0, 6).map(it => `
            <div class="card-interactive" data-open-portfolio="${esc(it.id)}" style="padding:10px 12px;border:1px solid var(--border-color);border-radius:var(--radius-sm);display:flex;align-items:center;justify-content:space-between;gap:10px;">
              <div style="min-width:0;">
                <div style="font-weight:600;font-size:0.92rem;white-space:nowrap;overflow:hidden;text-overflow:ellipsis;">${esc(it.title)}</div>
                <div class="text-xs text-muted">${esc(it.eventDateTH || '-')} • ${esc(it.location || 'ไม่ระบุสถานที่')}</div>
              </div>
              <span class="badge badge-gold">แฟ้มประวัติ</span>
            </div>
          `).join('')}
        </div>
      </section>
    `;
  },

  /* ==================== 3. KPI Summary Cards ==================== */

  _renderKpiGrid() {
    const canVault = NEXUS.RBAC.canAccessApp('vault');
    const canPortfolio = NEXUS.RBAC.canAccessApp('portfolio');
    const canTools = NEXUS.RBAC.canAccessApp('tools');

    const accessibleVault = canVault ? this._getAccessibleVaultItems() : [];
    const pinnedCount = accessibleVault.filter(it => it.pinned).length;
    const portCount = canPortfolio ? (NEXUS.STATE.portfolioItems || []).length : 0;
    const checklist = (NEXUS.STATE.settings && Array.isArray(NEXUS.STATE.settings.checklist))
      ? NEXUS.STATE.settings.checklist
      : [];
    const pendingTasks = checklist.filter(c => !c.done).length;

    return `
      <section class="kpi-grid">
        <div class="kpi-card card-interactive" data-go-tab="${canVault ? 'vault' : 'home'}">
          <div class="kpi-icon" style="background:var(--navy-100);color:var(--navy-800);">
            <i data-lucide="folder-kanban"></i>
          </div>
          <div>
            <div class="kpi-value">${canVault ? accessibleVault.length : '—'}</div>
            <div class="kpi-label">เอกสารและลิงก์ในคลัง</div>
          </div>
        </div>

        <div class="kpi-card card-interactive" data-go-tab="${canVault ? 'vault' : 'home'}">
          <div class="kpi-icon" style="background:var(--gold-100);color:var(--gold-600);">
            <i data-lucide="pin"></i>
          </div>
          <div>
            <div class="kpi-value">${canVault ? pinnedCount : '—'}</div>
            <div class="kpi-label">เอกสารปักหมุดด่วน</div>
          </div>
        </div>

        <div class="kpi-card card-interactive" data-go-tab="${canPortfolio ? 'portfolio' : 'home'}">
          <div class="kpi-icon" style="background:var(--maroon-100);color:var(--maroon-700);">
            <i data-lucide="award"></i>
          </div>
          <div>
            <div class="kpi-value">${canPortfolio ? portCount : '—'}</div>
            <div class="kpi-label">รายการแฟ้มประวัติ</div>
          </div>
        </div>

        <div class="kpi-card card-interactive" data-go-tab="${canTools ? 'tools' : 'home'}">
          <div class="kpi-icon" style="background:var(--success-bg);color:var(--success);">
            <i data-lucide="check-square"></i>
          </div>
          <div>
            <div class="kpi-value">${canTools ? pendingTasks : '—'}</div>
            <div class="kpi-label">งานค้างใน Checklist</div>
          </div>
        </div>
      </section>
    `;
  },

  /* ==================== 4. App Launcher (Squircle Grid) ==================== */

  _renderLauncher() {
    const esc = NEXUS.UI.escapeHtml;
    const apps = NEXUS.RBAC.getVisibleApps().filter(a => a.key !== 'home');

    const quickActions = [];
    if (NEXUS.RBAC.can('vault', 'create')) {
      quickActions.push({
        action: 'vault_new',
        label: 'เพิ่มเอกสาร/ลิงก์',
        icon: 'file-plus-2',
        gradient: 'linear-gradient(135deg, #2563eb 0%, #1d4ed8 100%)'
      });
    }
    if (NEXUS.RBAC.can('portfolio', 'create')) {
      quickActions.push({
        action: 'portfolio_new',
        label: 'บันทึกผลงานใหม่',
        icon: 'bookmark-plus',
        gradient: 'linear-gradient(135deg, #d97706 0%, #b45309 100%)'
      });
    }
    if (!NEXUS.AUTH.isImpersonating()) {
      quickActions.push({
        action: 'portal_new',
        label: 'เพิ่มเว็บไซต์/ระบบ',
        icon: 'globe',
        gradient: 'linear-gradient(135deg, #4f46e5 0%, #3730a3 100%)'
      });
      quickActions.push({
        action: 'sync_now',
        label: 'ซิงก์ Sheets',
        icon: 'refresh-cw',
        gradient: 'linear-gradient(135deg, #475569 0%, #1e293b 100%)'
      });
    }

    return `
      <section style="margin-bottom:26px;">
        <div class="section-header">
          <div class="section-title">
            <i data-lucide="grid-2x2"></i>
            <span>แอปพลิเคชันและทางลัดของคุณ</span>
          </div>
          <span class="text-xs text-muted">แสดงเฉพาะโมดูลที่ได้รับสิทธิ์ (${apps.length} แอป)</span>
        </div>

        <div class="app-launcher-grid">
          ${apps.map(app => `
            <button type="button" class="app-squircle" data-go-tab="${esc(app.key)}" title="${esc(app.desc)}">
              <div class="app-squircle-icon" style="background:${app.gradient};">
                <i data-lucide="${esc(app.icon)}"></i>
              </div>
              <span class="app-squircle-label">${esc(app.label)}</span>
            </button>
          `).join('')}

          ${quickActions.map(qa => `
            <button type="button" class="app-squircle" data-quick-action="${esc(qa.action)}">
              <div class="app-squircle-icon" style="background:${qa.gradient};">
                <i data-lucide="${esc(qa.icon)}"></i>
              </div>
              <span class="app-squircle-label">${esc(qa.label)}</span>
            </button>
          `).join('')}
        </div>
      </section>
    `;
  },

  /* ==================== 5. Pinned Web Portals (ระบบและเว็บไซต์ปักหมุด) ==================== */

  _renderPinnedPortals() {
    const esc = NEXUS.UI.escapeHtml;
    const allPortals = Array.isArray(NEXUS.STATE.portalItems) ? NEXUS.STATE.portalItems : [];
    const pinned = allPortals.filter(it => it.pinned);
    const displayList = (pinned.length > 0 ? pinned : allPortals).slice(0, 6);
    const headingText = pinned.length > 0 ? 'ระบบและเว็บไซต์ปักหมุด' : 'ศูนย์รวมระบบงาน (Web Portal)';
    const isImp = NEXUS.AUTH.isImpersonating();

    return `
      <section style="margin-bottom:26px;">
        <div class="section-header">
          <div class="section-title">
            <i data-lucide="globe"></i>
            <span>${headingText}</span>
            ${allPortals.length > 0 ? `<span class="badge badge-navy">${allPortals.length} ระบบ</span>` : ''}
          </div>
          <div class="section-actions">
            ${!isImp ? `
              <button type="button" class="btn btn-outline btn-sm" data-quick-action="portal_new">
                <i data-lucide="plus"></i> เพิ่มระบบ
              </button>
            ` : ''}
            <button type="button" class="btn btn-ghost btn-sm" data-go-tab="portal">
              เปิดศูนย์รวมระบบ <i data-lucide="chevron-right"></i>
            </button>
          </div>
        </div>

        ${displayList.length === 0 ? `
          <div class="empty-state" style="padding:28px 16px;">
            <i data-lucide="globe"></i>
            <p class="text-sm" style="margin-bottom:10px;">ยังไม่มีเว็บไซต์หรือระบบงานในศูนย์รวม</p>
            ${!isImp ? `
              <button type="button" class="btn btn-primary btn-sm" data-quick-action="portal_new">
                <i data-lucide="plus"></i> เพิ่มเว็บไซต์แรก
              </button>
            ` : ''}
          </div>
        ` : `
          <div class="vault-grid">
            ${displayList.map(it => {
              const color = it.color || '#0f2544';
              const icon = it.icon || 'globe';
              return `
                <article class="vault-card card-interactive ${it.pinned ? 'is-pinned' : ''}" data-open-portal="${esc(it.id)}">
                  <div class="vault-card-head">
                    <div
                      class="vault-type-icon"
                      style="width:44px;height:44px;border-radius:13px;background:${esc(color)};color:#ffffff;box-shadow:0 5px 12px ${esc(color)}33;"
                    >
                      <i data-lucide="${esc(icon)}"></i>
                    </div>
                    <div style="flex:1;min-width:0;">
                      <div class="vault-card-title">${esc(it.title)}</div>
                      <div class="text-xs text-muted">${esc(it.category || 'ระบบงานทั่วไป')}</div>
                    </div>
                    ${it.pinned ? `<span class="badge badge-gold">ปักหมุด</span>` : ''}
                  </div>

                  ${it.desc ? `<p class="vault-card-summary">${esc(it.desc)}</p>` : ''}

                  <div class="vault-card-foot">
                    <span class="badge ${it.openMode === 'iframe' ? 'badge-info' : 'badge-muted'}">
                      ${it.openMode === 'iframe' ? 'เปิดในแอป' : 'แท็บใหม่'}
                    </span>
                    <div style="display:flex;align-items:center;gap:4px;">
                      <button type="button" class="btn-icon-sm" data-home-portal-embed="${esc(it.id)}" title="เปิดซ้อนในแอป">
                        <i data-lucide="panel-right-open"></i>
                      </button>
                      <button type="button" class="btn-icon-sm" data-home-portal-qr="${esc(it.id)}" title="สร้าง QR Code">
                        <i data-lucide="qr-code"></i>
                      </button>
                      <button type="button" class="btn-icon-sm" data-home-portal-copy="${esc(it.id)}" title="คัดลอกลิงก์">
                        <i data-lucide="copy"></i>
                      </button>
                      <a href="${esc(it.url)}" target="_blank" rel="noopener" class="btn-icon-sm" onclick="event.stopPropagation();" title="เปิดแท็บใหม่">
                        <i data-lucide="external-link"></i>
                      </a>
                    </div>
                  </div>
                </article>
              `;
            }).join('')}
          </div>
        `}
      </section>
    `;
  },

  /* ==================== 6. Recent Portfolio Horizontal Row ==================== */

  _renderRecentPortfolio() {
    const esc = NEXUS.UI.escapeHtml;
    const items = (NEXUS.STATE.portfolioItems || []).slice(0, 6);

    return `
      <section style="margin-bottom:26px;">
        <div class="section-header">
          <div class="section-title">
            <i data-lucide="award"></i>
            <span>แฟ้มประวัติล่าสุด</span>
          </div>
          <div class="section-actions">
            ${NEXUS.RBAC.can('portfolio', 'create') ? `
              <button type="button" class="btn btn-outline btn-sm" data-quick-action="portfolio_new">
                <i data-lucide="plus"></i> บันทึกผลงาน
              </button>
            ` : ''}
            <button type="button" class="btn btn-ghost btn-sm" data-go-tab="portfolio">
              ดูทั้งหมด <i data-lucide="chevron-right"></i>
            </button>
          </div>
        </div>

        ${items.length === 0 ? `
          <div class="empty-state" style="padding:28px 16px;">
            <i data-lucide="book-open"></i>
            <p class="text-sm">ยังไม่มีรายการในแฟ้มประวัติ</p>
          </div>
        ` : `
          <div class="horizontal-scroll-row">
            ${items.map(it => {
              const cover = (it.images && it.images.length > 0) ? (it.images[0].thumbUrl || it.images[0].previewUrl) : '';
              return `
                <article class="portfolio-card card-interactive" data-open-portfolio="${esc(it.id)}">
                  <div class="portfolio-cover" style="height:138px;">
                    ${cover
                      ? `<img src="${esc(cover)}" alt="${esc(it.title)}" loading="lazy" />`
                      : `<i data-lucide="award" style="width:36px;height:36px;opacity:0.35;"></i>`
                    }
                    <span class="badge badge-gold portfolio-cover-badge">${esc(it.category || 'ผลงาน')}</span>
                  </div>
                  <div class="portfolio-body" style="padding:13px 14px;">
                    <div class="vault-card-title">${esc(it.title)}</div>
                    <div class="portfolio-meta">
                      <span><i data-lucide="calendar"></i> ${esc(it.eventDateTH || '-')}</span>
                      ${it.location ? `<span><i data-lucide="map-pin"></i> ${esc(it.location)}</span>` : ''}
                    </div>
                  </div>
                </article>
              `;
            }).join('')}
          </div>
        `}
      </section>
    `;
  },

  /* ==================== 7. Pinned (or Latest) Vault Items ==================== */

  _renderPinnedVault() {
    const esc = NEXUS.UI.escapeHtml;
    const accessible = this._getAccessibleVaultItems();
    const pinned = accessible.filter(it => it.pinned);
    const displayList = (pinned.length > 0 ? pinned : accessible).slice(0, 6);
    const headingText = pinned.length > 0 ? 'เอกสารและลิงก์ปักหมุด' : 'เอกสารอัปเดตล่าสุด';

    return `
      <section>
        <div class="section-header">
          <div class="section-title">
            <i data-lucide="${pinned.length > 0 ? 'pin' : 'clock'}"></i>
            <span>${headingText}</span>
          </div>
          <div class="section-actions">
            ${NEXUS.RBAC.can('vault', 'create') ? `
              <button type="button" class="btn btn-outline btn-sm" data-quick-action="vault_new">
                <i data-lucide="plus"></i> เพิ่มเอกสาร
              </button>
            ` : ''}
            <button type="button" class="btn btn-ghost btn-sm" data-go-tab="vault">
              เปิดคลังเอกสาร <i data-lucide="chevron-right"></i>
            </button>
          </div>
        </div>

        ${displayList.length === 0 ? `
          <div class="empty-state" style="padding:28px 16px;">
            <i data-lucide="folder-open"></i>
            <p class="text-sm">ยังไม่มีเอกสารหรือลิงก์ในคลังที่คุณสามารถเข้าถึงได้</p>
          </div>
        ` : `
          <div class="vault-grid">
            ${displayList.map(it => {
              const typeMeta = this._getVaultTypeMeta(it.type);
              return `
                <article class="vault-card card-interactive ${it.pinned ? 'is-pinned' : ''}" data-open-vault="${esc(it.id)}">
                  <div class="vault-card-head">
                    <div class="vault-type-icon" style="background:${typeMeta.bg};color:${typeMeta.color};">
                      <i data-lucide="${typeMeta.icon}"></i>
                    </div>
                    <div style="flex:1;min-width:0;">
                      <div class="vault-card-title">${esc(it.title)}</div>
                      <div class="text-xs text-muted">${esc(it.category || 'ทั่วไป')}</div>
                    </div>
                    ${it.pinned ? `<span class="badge badge-gold">ปักหมุด</span>` : ''}
                  </div>
                  ${it.summary ? `<p class="vault-card-summary">${esc(it.summary)}</p>` : ''}
                  <div class="vault-card-foot">
                    <span class="badge badge-muted">${esc(typeMeta.label)}</span>
                    <span class="text-xs text-muted">${esc(NEXUS.UI.formatDateTH(it.updatedAt))}</span>
                  </div>
                </article>
              `;
            }).join('')}
          </div>
        `}
      </section>
    `;
  },

  /* ==================== 8. Event Binding & Quick Handlers ==================== */

  _bindEvents(container) {
    const btnProfile = container.querySelector('#homeBtnProfile');
    if (btnProfile) {
      btnProfile.addEventListener('click', () => NEXUS.AUTH.openProfileModal());
    }

    const searchInput = container.querySelector('#homeSearchInput');
    if (searchInput) {
      searchInput.addEventListener('input', (e) => {
        this.setSearch(e.target.value);
      });
    }

    const btnClear = container.querySelector('#homeBtnClearSearch');
    if (btnClear) {
      btnClear.addEventListener('click', () => {
        this.setSearch('');
        if (searchInput) searchInput.focus();
      });
    }

    container.querySelectorAll('[data-go-tab]').forEach(btn => {
      btn.addEventListener('click', () => {
        const tab = btn.getAttribute('data-go-tab');
        if (tab) NEXUS.APP.navigate(tab);
      });
    });

    container.querySelectorAll('[data-quick-action]').forEach(btn => {
      btn.addEventListener('click', () => {
        this._handleQuickAction(btn.getAttribute('data-quick-action'));
      });
    });

    this._bindResultClicks(container);
  },

  _bindResultClicks(scopeEl) {
    scopeEl.querySelectorAll('[data-open-portal]').forEach(card => {
      card.addEventListener('click', () => {
        const id = card.getAttribute('data-open-portal');
        const item = (NEXUS.STATE.portalItems || []).find(it => it.id === id);
        if (item) this._openPortalItem(item);
      });
    });

    scopeEl.querySelectorAll('[data-home-portal-embed]').forEach(btn => {
      btn.addEventListener('click', (e) => {
        e.stopPropagation();
        const id = btn.getAttribute('data-home-portal-embed');
        const item = (NEXUS.STATE.portalItems || []).find(it => it.id === id);
        if (item) this._openPortalItem(item, 'iframe');
      });
    });

    scopeEl.querySelectorAll('[data-home-portal-qr]').forEach(btn => {
      btn.addEventListener('click', (e) => {
        e.stopPropagation();
        const id = btn.getAttribute('data-home-portal-qr');
        const item = (NEXUS.STATE.portalItems || []).find(it => it.id === id);
        if (item && NEXUS.MOD_PORTAL && typeof NEXUS.MOD_PORTAL.openQrModal === 'function') {
          NEXUS.MOD_PORTAL.openQrModal(item);
        }
      });
    });

    scopeEl.querySelectorAll('[data-home-portal-copy]').forEach(btn => {
      btn.addEventListener('click', (e) => {
        e.stopPropagation();
        const id = btn.getAttribute('data-home-portal-copy');
        const item = (NEXUS.STATE.portalItems || []).find(it => it.id === id);
        if (item && item.url) NEXUS.UI.copyText(item.url, 'คัดลอกลิงก์ระบบแล้ว');
      });
    });

    scopeEl.querySelectorAll('[data-open-vault]').forEach(card => {
      card.addEventListener('click', () => {
        const id = card.getAttribute('data-open-vault');
        const item = this._getAccessibleVaultItems().find(it => it.id === id);
        if (item) this._openVaultItem(item);
      });
    });

    scopeEl.querySelectorAll('[data-open-portfolio]').forEach(card => {
      card.addEventListener('click', () => {
        const id = card.getAttribute('data-open-portfolio');
        const item = (NEXUS.STATE.portfolioItems || []).find(it => it.id === id);
        if (item) this._openPortfolioItem(item);
      });
    });
  },

  _handleQuickAction(actionKey) {
    if (actionKey === 'sync_now') {
      NEXUS.APP.syncAllData(false);
      return;
    }
    if (actionKey === 'portal_new') {
      NEXUS.APP.navigate('portal');
      if (NEXUS.MOD_PORTAL && typeof NEXUS.MOD_PORTAL.openFormModal === 'function') {
        setTimeout(() => NEXUS.MOD_PORTAL.openFormModal(null), 80);
      }
      return;
    }
    if (actionKey === 'vault_new') {
      NEXUS.APP.navigate('vault');
      if (NEXUS.MOD_VAULT && typeof NEXUS.MOD_VAULT.openFormModal === 'function') {
        setTimeout(() => NEXUS.MOD_VAULT.openFormModal(), 60);
      }
      return;
    }
    if (actionKey === 'portfolio_new') {
      NEXUS.APP.navigate('portfolio');
      if (NEXUS.MOD_PORTFOLIO && typeof NEXUS.MOD_PORTFOLIO.openFormModal === 'function') {
        setTimeout(() => NEXUS.MOD_PORTFOLIO.openFormModal(), 60);
      }
    }
  },

  _openPortalItem(item, forceMode = '') {
    if (!item) return;
    if (NEXUS.MOD_PORTAL && typeof NEXUS.MOD_PORTAL.openPortalItem === 'function') {
      NEXUS.MOD_PORTAL.openPortalItem(item, forceMode);
    } else if (item.url) {
      window.open(item.url, '_blank', 'noopener,noreferrer');
    }
  },

  /**
   * เปิดพรีวิวเอกสาร (ส่งต่อให้ 04_mod_vault หากโหลดแล้ว หรือใช้ตัวพรีวิวสำรองในตัว)
   */
  _openVaultItem(item) {
    if (NEXUS.MOD_VAULT && typeof NEXUS.MOD_VAULT.openItemPreview === 'function') {
      NEXUS.MOD_VAULT.openItemPreview(item);
      return;
    }

    const esc = NEXUS.UI.escapeHtml;
    const metaText = `${item.category || 'คลังเอกสาร'} • อัปเดต ${NEXUS.UI.formatDateTH(item.updatedAt)}`;
    const toolbar = `
      ${item.url ? `<a href="${esc(item.url)}" target="_blank" rel="noopener" class="btn btn-outline btn-sm"><i data-lucide="external-link"></i> เปิดแท็บใหม่</a>` : ''}
      ${item.url ? `<button type="button" class="btn btn-outline btn-sm" id="homePreviewCopyBtn"><i data-lucide="copy"></i> คัดลอกลิงก์</button>` : ''}
    `;

    let bodyHtml = '';
    if (item.type === 'image' && (item.thumbUrl || item.url)) {
      bodyHtml = `<img src="${esc(item.thumbUrl || item.url)}" alt="${esc(item.title)}" style="border-radius:var(--radius-sm);margin:0 auto;max-height:70vh;cursor:zoom-in;" id="homePreviewZoomImg" />`;
    } else if (item.driveFileId && item.previewUrl) {
      bodyHtml = `<div class="preview-iframe-wrap"><iframe src="${esc(item.previewUrl)}" allow="autoplay"></iframe></div>`;
    } else {
      bodyHtml = `
        <div class="reader-card">
          <h4>${esc(item.title)}</h4>
          <p class="text-sm">${esc(item.summary || 'ไม่มีคำอธิบายเพิ่มเติม')}</p>
          ${item.url ? `<a href="${esc(item.url)}" target="_blank" rel="noopener" class="btn btn-primary btn-sm" style="align-self:flex-start;"><i data-lucide="external-link"></i> เปิดลิงก์ต้นฉบับ</a>` : ''}
        </div>
      `;
    }

    NEXUS.UI.openPreview(item.title, metaText, bodyHtml, toolbar);

    const copyBtn = document.getElementById('homePreviewCopyBtn');
    if (copyBtn) copyBtn.addEventListener('click', () => NEXUS.UI.copyText(item.url, 'คัดลอกลิงก์เรียบร้อย'));
    const zoomImg = document.getElementById('homePreviewZoomImg');
    if (zoomImg) zoomImg.addEventListener('click', () => NEXUS.UI.openLightbox(item.thumbUrl || item.url, item.title));
  },

  /**
   * เปิดรายละเอียดแฟ้มประวัติ (ส่งต่อให้ 05_mod_portfolio หากโหลดแล้ว หรือใช้ Modal สำรองในตัว)
   */
  _openPortfolioItem(item) {
    if (NEXUS.MOD_PORTFOLIO && typeof NEXUS.MOD_PORTFOLIO.openDetailModal === 'function') {
      NEXUS.MOD_PORTFOLIO.openDetailModal(item);
      return;
    }

    const esc = NEXUS.UI.escapeHtml;
    const photosHtml = (item.images && item.images.length > 0)
      ? `<div class="media-gallery-grid">${item.images.map(img => `
          <div class="media-thumb" data-zoom-src="${esc(img.thumbUrl || img.previewUrl)}" data-zoom-cap="${esc(img.fileName || item.title)}">
            <img src="${esc(img.thumbUrl || img.previewUrl)}" alt="${esc(item.title)}" />
          </div>
        `).join('')}</div>`
      : '';

    const linksHtml = (item.links && item.links.length > 0)
      ? `<div style="display:flex;flex-direction:column;gap:6px;">${item.links.map(l => `
          <a href="${esc(l.url)}" target="_blank" rel="noopener" class="text-sm">🔗 ${esc(l.label || l.url)}</a>
        `).join('')}</div>`
      : '';

    const bodyHtml = `
      <div class="portfolio-meta" style="margin-bottom:6px;">
        <span class="badge badge-gold">${esc(item.category || 'ผลงาน')}</span>
        <span><i data-lucide="calendar"></i> ${esc(item.eventDateTH || '-')}</span>
        ${item.location ? `<span><i data-lucide="map-pin"></i> ${esc(item.location)}</span>` : ''}
      </div>
      <p class="font-doc" style="white-space:pre-wrap;font-size:1rem;">${esc(item.detail || '-')}</p>
      ${photosHtml}
      ${linksHtml}
    `;

    NEXUS.UI.openModal(item.title, bodyHtml, `<button type="button" class="btn btn-outline" onclick="NEXUS.UI.closeModal()">ปิด</button>`, { large: true });

    document.querySelectorAll('#globalModalBody [data-zoom-src]').forEach(box => {
      box.addEventListener('click', () => {
        NEXUS.UI.openLightbox(box.getAttribute('data-zoom-src'), box.getAttribute('data-zoom-cap'));
      });
    });
  },

  /* ==================== 9. Helpers ==================== */

  _getAccessibleVaultItems() {
    const all = Array.isArray(NEXUS.STATE.vaultItems) ? NEXUS.STATE.vaultItems : [];
    const user = NEXUS.AUTH.getActiveUser();
    const uid = user ? user.userId : '';
    return all.filter(it => NEXUS.RBAC.canAccessScope(it.scope) || it.createdBy === uid);
  },

  _getTimeGreeting() {
    const h = new Date().getHours();
    if (h >= 5 && h < 12) return 'สวัสดีตอนเช้า';
    if (h >= 12 && h < 17) return 'สวัสดีตอนบ่าย';
    if (h >= 17 && h < 21) return 'สวัสดีตอนเย็น';
    return 'สวัสดีช่วงดึก';
  },

  _getVaultTypeMeta(type) {
    if (type === 'file') return { icon: 'file-text', label: 'ไฟล์เอกสาร', bg: 'var(--navy-100)', color: 'var(--navy-800)' };
    if (type === 'image') return { icon: 'image', label: 'รูปภาพ', bg: 'var(--gold-100)', color: 'var(--gold-600)' };
    if (type === 'note') return { icon: 'sticky-note', label: 'บันทึกย่อ', bg: 'var(--success-bg)', color: 'var(--success)' };
    return { icon: 'link-2', label: 'ลิงก์เว็บ', bg: 'var(--info-bg)', color: 'var(--info)' };
  }
};
