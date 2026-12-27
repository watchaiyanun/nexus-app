/**
 * js/03_mod_home.js
 * โมดูลหน้าแรก (NEXUS Command Center Home)
 * - แถบต้อนรับ + ตัวเลขสรุปรายโมดูล + ปุ่มลัดทำงานด่วน
 * - ทางลัดเข้าแอปหลักทั้งหมดตามสิทธิ์เปิด-ปิดรายหน้า (Page Access Control)
 * - แถบทางลัดเข้าตรง 5 เครื่องมือใหม่ + เครื่องมือช่วยงาน (เปิดเข้าหน้าเครื่องมือนั้นทันที)
 * - การ์ดสมุดโน้ต (Smart Notes), คลังเอกสาร (Smart Vault), ศูนย์รวมระบบ (Web Portal) และงานค้าง Checklist
 * - รองรับการกรองผลลัพธ์สดผ่านช่องค้นหาด้านบน (setSearch)
 */
window.NEXUS = window.NEXUS || {};

NEXUS.MOD_HOME = {
  _searchQuery: '',

  /* ==================== 1. Render หลัก ==================== */

  render(container) {
    const el = container || document.getElementById('mainContent');
    if (!el) return;

    const esc = NEXUS.UI.escapeHtml;
    const user = NEXUS.AUTH.getActiveUser();
    const isImp = NEXUS.AUTH.isImpersonating();
    const q = String(this._searchQuery || NEXUS.STATE.globalSearchQuery || '').trim();
    const ql = q.toLowerCase();

    const canNotes = NEXUS.RBAC.canAccessApp('notes');
    const canVault = NEXUS.RBAC.canAccessApp('vault');
    const canPortal = NEXUS.RBAC.canAccessApp('portal');
    const canPortfolio = NEXUS.RBAC.canAccessApp('portfolio');
    const canTools = NEXUS.RBAC.canAccessApp('tools');
    const canQrBridge = NEXUS.RBAC.canAccessTool('qr_bridge');
    const canChecklist = NEXUS.RBAC.canAccessTool('checklist');

    const visibleApps = NEXUS.RBAC.getVisibleApps().filter(a => a.key !== 'home');
    const visibleTools = canTools ? NEXUS.RBAC.getVisibleTools() : [];

    const allNotes = canNotes ? this._getNotes() : [];
    const allVault = canVault ? this._getVaultItems() : [];
    const allPortal = canPortal ? this._getPortalItems() : [];
    const allPortfolio = canPortfolio ? (NEXUS.STATE.portfolioItems || []) : [];
    const allChecklist = canChecklist ? this._getChecklist() : [];
    const pendingTasks = allChecklist.filter(x => !x.done);

    // กรองข้อมูลเมื่อมีการพิมพ์ในช่องค้นหาด้านบน
    const filteredApps = ql
      ? visibleApps.filter(a => [a.label, a.shortLabel, a.desc].join(' ').toLowerCase().includes(ql))
      : visibleApps;

    const filteredTools = ql
      ? visibleTools.filter(t => [t.label, t.desc, t.key].join(' ').toLowerCase().includes(ql))
      : visibleTools;

    const filteredNotes = ql
      ? allNotes.filter(n => [n.title, n.content, n.category, (n.tags || []).join(' ')].join(' ').toLowerCase().includes(ql))
      : allNotes;

    const filteredVault = ql
      ? allVault.filter(v => [v.title, v.category, v.summary, this._normalizeTags(v.tags).join(' '), v.url].join(' ').toLowerCase().includes(ql))
      : allVault;

    const filteredPortal = ql
      ? allPortal.filter(p => [p.title, p.category, p.desc, p.url].join(' ').toLowerCase().includes(ql))
      : allPortal;

    const greeting = this._getGreetingTH();
    const todayTH = this._formatTodayTH();
    const displayName = user ? (user.displayName || user.username || 'ผู้ใช้งาน') : 'ผู้ใช้งาน';
    const position = user ? (user.position || NEXUS.RBAC.getRoleLabel(user.rolePreset)) : '';

    // เรียงเครื่องมือในแถบทางลัดให้ 5 เครื่องมือใหม่เด่นชัดและกดง่าย
    const orderedTools = this._sortToolsForShortcuts(filteredTools);

    el.innerHTML = `
      <!-- ==================== 1. แถบต้อนรับ + ปุ่มลัด + ตัวเลขสรุป ==================== -->
      <section
        class="card"
        style="margin-bottom:18px;padding:18px 20px;background:linear-gradient(135deg, var(--bg-surface) 0%, var(--navy-50) 100%);border-left:4px solid var(--navy-800);"
      >
        <div style="display:flex;align-items:flex-start;justify-content:space-between;flex-wrap:wrap;gap:14px;">
          <div style="min-width:0;">
            <div style="display:flex;align-items:center;gap:8px;flex-wrap:wrap;margin-bottom:4px;">
              <span class="badge badge-gold">
                <i data-lucide="calendar" style="width:12px;height:12px;"></i>
                ${esc(todayTH)}
              </span>
              ${isImp ? `<span class="badge badge-maroon">โหมดจำลองมุมมอง</span>` : ''}
            </div>
            <h2 style="margin:0;font-size:1.3rem;color:var(--text-primary);">
              ${esc(greeting)}ครับ, ${esc(displayName)}
            </h2>
            ${position ? `<p class="text-xs text-muted" style="margin:4px 0 0;">${esc(position)}</p>` : ''}
          </div>

          <div style="display:flex;align-items:center;gap:8px;flex-wrap:wrap;">
            ${canNotes && !isImp ? `
              <button type="button" id="btnHomeQuickNote" class="btn btn-primary btn-sm">
                <i data-lucide="notebook-pen"></i> จดโน้ตด่วน
              </button>
            ` : ''}
            ${canQrBridge ? `
              <button type="button" class="btn btn-outline btn-sm" data-open-qr-bridge="1">
                <i data-lucide="scan-line"></i> สแกน QR
              </button>
            ` : ''}
            ${canVault && !isImp ? `
              <button type="button" id="btnHomeQuickVault" class="btn btn-outline btn-sm">
                <i data-lucide="file-plus-2"></i> เพิ่มเอกสาร
              </button>
            ` : ''}
            <button type="button" id="btnHomeSyncAll" class="btn btn-gold btn-sm">
              <i data-lucide="refresh-cw"></i> ซิงก์ Sheets
            </button>
          </div>
        </div>

        <!-- แถบ KPI สรุปภาพรวม (คลิกกระโดดไปโมดูลนั้นได้ทันที) -->
        <div style="display:grid;grid-template-columns:repeat(auto-fit,minmax(140px,1fr));gap:10px;margin-top:16px;">
          ${canNotes ? `
            <button type="button" class="card-interactive" data-home-nav="notes" style="text-align:left;padding:11px 13px;border-radius:var(--radius-sm);border:1px solid var(--border-color);background:var(--bg-surface);">
              <div class="text-xs text-muted" style="display:flex;align-items:center;justify-content:space-between;">
                <span>สมุดโน้ต</span>
                <i data-lucide="notebook-pen" style="width:14px;height:14px;color:#0f766e;"></i>
              </div>
              <div style="font-family:var(--font-heading);font-weight:700;font-size:1.25rem;color:var(--text-primary);margin-top:2px;">
                ${allNotes.length}
                <span class="text-xs text-muted" style="font-weight:400;">บันทึก</span>
              </div>
            </button>
          ` : ''}

          ${canVault ? `
            <button type="button" class="card-interactive" data-home-nav="vault" style="text-align:left;padding:11px 13px;border-radius:var(--radius-sm);border:1px solid var(--border-color);background:var(--bg-surface);">
              <div class="text-xs text-muted" style="display:flex;align-items:center;justify-content:space-between;">
                <span>คลังเอกสาร</span>
                <i data-lucide="folder-kanban" style="width:14px;height:14px;color:#1d4ed8;"></i>
              </div>
              <div style="font-family:var(--font-heading);font-weight:700;font-size:1.25rem;color:var(--text-primary);margin-top:2px;">
                ${allVault.length}
                <span class="text-xs text-muted" style="font-weight:400;">รายการ</span>
              </div>
            </button>
          ` : ''}

          ${canPortal ? `
            <button type="button" class="card-interactive" data-home-nav="portal" style="text-align:left;padding:11px 13px;border-radius:var(--radius-sm);border:1px solid var(--border-color);background:var(--bg-surface);">
              <div class="text-xs text-muted" style="display:flex;align-items:center;justify-content:space-between;">
                <span>ศูนย์รวมระบบ</span>
                <i data-lucide="globe" style="width:14px;height:14px;color:#4338ca;"></i>
              </div>
              <div style="font-family:var(--font-heading);font-weight:700;font-size:1.25rem;color:var(--text-primary);margin-top:2px;">
                ${allPortal.length}
                <span class="text-xs text-muted" style="font-weight:400;">เว็บไซต์</span>
              </div>
            </button>
          ` : ''}

          ${canChecklist ? `
            <button type="button" class="card-interactive" data-home-tool="checklist" style="text-align:left;padding:11px 13px;border-radius:var(--radius-sm);border:1px solid var(--border-color);background:var(--bg-surface);">
              <div class="text-xs text-muted" style="display:flex;align-items:center;justify-content:space-between;">
                <span>Checklist ค้างทำ</span>
                <i data-lucide="check-square" style="width:14px;height:14px;color:var(--gold-600);"></i>
              </div>
              <div style="font-family:var(--font-heading);font-weight:700;font-size:1.25rem;color:${pendingTasks.length > 0 ? 'var(--gold-600)' : 'var(--success)'};margin-top:2px;">
                ${pendingTasks.length}
                <span class="text-xs text-muted" style="font-weight:400;">/ ${allChecklist.length} งาน</span>
              </div>
            </button>
          ` : ''}

          ${canPortfolio ? `
            <button type="button" class="card-interactive" data-home-nav="portfolio" style="text-align:left;padding:11px 13px;border-radius:var(--radius-sm);border:1px solid var(--border-color);background:var(--bg-surface);">
              <div class="text-xs text-muted" style="display:flex;align-items:center;justify-content:space-between;">
                <span>แฟ้มประวัติ</span>
                <i data-lucide="award" style="width:14px;height:14px;color:#b45309;"></i>
              </div>
              <div style="font-family:var(--font-heading);font-weight:700;font-size:1.25rem;color:var(--text-primary);margin-top:2px;">
                ${allPortfolio.length}
                <span class="text-xs text-muted" style="font-weight:400;">ผลงาน</span>
              </div>
            </button>
          ` : ''}
        </div>
      </section>

      ${q ? `
        <div class="card" style="margin-bottom:16px;padding:10px 14px;border-left:4px solid var(--gold-500);display:flex;align-items:center;justify-content:space-between;flex-wrap:wrap;gap:8px;">
          <span class="text-sm">
            กำลังกรองหน้าแรกด้วยคำว่า: <strong>"${esc(q)}"</strong>
          </span>
          <div style="display:flex;gap:6px;">
            <button type="button" id="btnHomeOpenGlobalSearch" class="btn btn-primary btn-sm">
              <i data-lucide="search"></i> ค้นหาละเอียดทั่วระบบ
            </button>
            <button type="button" id="btnHomeClearSearch" class="btn btn-outline btn-sm">
              <i data-lucide="x"></i> ล้างคำค้น
            </button>
          </div>
        </div>
      ` : ''}

      <!-- ==================== 2. ทางลัดเข้าเครื่องมือด่วน (5 เครื่องมือใหม่ + ชุดเครื่องมือหลัก) ==================== -->
      ${canTools && visibleTools.length > 0 ? `
        <section style="margin-bottom:20px;">
          <div class="section-header" style="margin-bottom:10px;">
            <div class="section-title" style="font-size:1.02rem;">
              <i data-lucide="sparkles"></i>
              <span>ทางลัดเครื่องมือด่วน (เข้าใช้งานตรงทีละเครื่องมือ)</span>
              <span class="badge badge-navy">${orderedTools.length} เครื่องมือ</span>
            </div>
            <button type="button" class="btn btn-ghost btn-sm" data-home-nav="tools">
              เปิดศูนย์เครื่องมือ <i data-lucide="chevron-right"></i>
            </button>
          </div>

          ${orderedTools.length === 0 ? `
            <div class="card" style="padding:16px;text-align:center;">
              <span class="text-xs text-muted">ไม่พบเครื่องมือที่ตรงกับคำค้น "${esc(q)}"</span>
            </div>
          ` : `
            <div style="display:grid;grid-template-columns:repeat(auto-fill,minmax(215px,1fr));gap:10px;">
              ${orderedTools.map(tool => {
                const isNewTool = ['pdf_studio', 'batch_image', 'drive_links', 'line_builder', 'batch_renamer'].includes(tool.key);
                const isReady = this._isToolInstalled(tool.key);
                const extraBadge = tool.key === 'checklist' && pendingTasks.length > 0
                  ? `<span class="badge badge-gold">ค้าง ${pendingTasks.length}</span>`
                  : (isNewTool && isReady ? `<span class="badge badge-success">พร้อมใช้</span>` : '');

                return `
                  <button
                    type="button"
                    class="card card-interactive"
                    data-home-tool="${esc(tool.key)}"
                    style="text-align:left;padding:12px 14px;display:flex;align-items:center;gap:11px;border-left:4px solid ${esc(tool.color || '#0f2544')};min-width:0;"
                  >
                    <span
                      class="vault-type-icon"
                      style="width:38px;height:38px;border-radius:11px;background:${esc(tool.color || '#0f2544')};color:#ffffff;flex-shrink:0;"
                    >
                      <i data-lucide="${esc(tool.icon || 'wrench')}" style="width:18px;height:18px;"></i>
                    </span>
                    <div style="flex:1;min-width:0;">
                      <div style="display:flex;align-items:center;justify-content:space-between;gap:6px;">
                        <span style="font-weight:600;font-size:0.88rem;color:var(--text-primary);white-space:nowrap;overflow:hidden;text-overflow:ellipsis;">
                          ${esc(tool.label)}
                        </span>
                        ${extraBadge}
                      </div>
                      <div class="text-xs text-muted" style="margin-top:2px;white-space:nowrap;overflow:hidden;text-overflow:ellipsis;">
                        ${esc(tool.desc || '')}
                      </div>
                    </div>
                  </button>
                `;
              }).join('')}
            </div>
          `}
        </section>
      ` : ''}

      <!-- ==================== 3. โซนการ์ดงานสำคัญ 2 คอลัมน์ (สมุดโน้ต + คลังเอกสาร) ==================== -->
      ${(canNotes || canVault) ? `
        <div class="tools-grid" style="margin-bottom:20px;align-items:start;">
          ${canNotes ? this._renderNotesHomeCard(filteredNotes, allNotes.length, isImp, q) : ''}
          ${canVault ? this._renderVaultHomeCard(filteredVault, allVault.length, isImp, q) : ''}
        </div>
      ` : ''}

      <!-- ==================== 4. โซนศูนย์รวมระบบปักหมุด + Checklist ค้างทำ ==================== -->
      ${(canPortal || canChecklist) ? `
        <div class="tools-grid" style="margin-bottom:20px;align-items:start;">
          ${canPortal ? this._renderPortalHomeCard(filteredPortal, allPortal.length, q) : ''}
          ${canChecklist ? this._renderChecklistHomeCard(allChecklist, pendingTasks) : ''}
        </div>
      ` : ''}

      <!-- ==================== 5. ศูนย์รวมแอปทั้งหมดในระบบ (App Launcher) ==================== -->
      <section>
        <div class="section-header" style="margin-bottom:10px;">
          <div class="section-title" style="font-size:1.02rem;">
            <i data-lucide="layout-grid"></i>
            <span>โมดูลทั้งหมดที่เปิดใช้งานในบัญชีนี้</span>
            <span class="badge badge-muted">${filteredApps.length} หน้า</span>
          </div>
        </div>

        ${filteredApps.length === 0 ? `
          <div class="empty-state" style="padding:24px 12px;">
            <p class="text-sm text-muted">ไม่พบโมดูลที่ตรงกับคำค้นหา</p>
          </div>
        ` : `
          <div style="display:grid;grid-template-columns:repeat(auto-fill,minmax(230px,1fr));gap:12px;">
            ${filteredApps.map(app => {
              const countLbl = this._getAppCountLabel(app.key, {
                notes: allNotes.length,
                vault: allVault.length,
                portal: allPortal.length,
                portfolio: allPortfolio.length,
                tools: visibleTools.length
              });
              return `
                <article class="card card-interactive" data-home-nav="${esc(app.key)}" style="padding:14px 16px;display:flex;align-items:flex-start;gap:12px;">
                  <div
                    class="vault-type-icon"
                    style="width:44px;height:44px;border-radius:13px;background:${app.gradient || 'var(--navy-800)'};color:#ffffff;flex-shrink:0;"
                  >
                    <i data-lucide="${esc(app.icon || 'grid')}"></i>
                  </div>
                  <div style="flex:1;min-width:0;">
                    <div style="display:flex;align-items:center;justify-content:space-between;gap:6px;">
                      <div style="font-family:var(--font-heading);font-weight:700;font-size:0.95rem;color:var(--text-primary);white-space:nowrap;overflow:hidden;text-overflow:ellipsis;">
                        ${esc(app.label)}
                      </div>
                      ${countLbl ? `<span class="badge badge-muted" style="flex-shrink:0;">${esc(countLbl)}</span>` : ''}
                    </div>
                    <p class="text-xs text-muted" style="margin:4px 0 0;line-height:1.45;">
                      ${esc(app.desc || '')}
                    </p>
                  </div>
                </article>
              `;
            }).join('')}
          </div>
        `}
      </section>
    `;

    this._bindEvents(el);
    if (window.lucide) window.lucide.createIcons({ nodes: [el] });
  },

  /* ==================== 2. การ์ดย่อยบนหน้าแรก ==================== */

  _renderNotesHomeCard(filteredNotes, totalCount, isImp, query) {
    const esc = NEXUS.UI.escapeHtml;
    const list = filteredNotes.slice(0, 5);
    const colorMeta = (NEXUS.MOD_NOTES && NEXUS.MOD_NOTES.COLOR_META) ? NEXUS.MOD_NOTES.COLOR_META : {};
    const pinnedCount = filteredNotes.filter(n => n.pinned).length;

    return `
      <section class="card" style="display:flex;flex-direction:column;gap:12px;border-top:4px solid #0f766e;">
        <div class="section-header" style="margin-bottom:0;">
          <div class="section-title" style="font-size:1rem;">
            <i data-lucide="notebook-pen" style="color:#0f766e;"></i>
            <span>สมุดโน้ตล่าสุด</span>
            <span class="badge badge-navy">${totalCount}</span>
            ${pinnedCount > 0 ? `<span class="badge badge-gold">ปักหมุด ${pinnedCount}</span>` : ''}
          </div>
          <div style="display:flex;gap:6px;">
            ${!isImp ? `
              <button type="button" id="btnHomeCardAddNote" class="btn btn-primary btn-sm">
                <i data-lucide="plus"></i> จดโน้ต
              </button>
            ` : ''}
            <button type="button" class="btn btn-ghost btn-sm" data-home-nav="notes">
              ทั้งหมด <i data-lucide="chevron-right"></i>
            </button>
          </div>
        </div>

        ${list.length === 0 ? `
          <div class="empty-state" style="padding:22px 12px;">
            <p class="text-sm text-muted" style="margin-bottom:10px;">
              ${query ? 'ไม่พบโน้ตที่ตรงกับคำค้นหา' : 'ยังไม่มีบันทึกในสมุดโน้ต กดปุ่ม "จดโน้ต" เพื่อเริ่มบันทึกแรก'}
            </p>
            ${!query && !isImp ? `
              <button type="button" class="btn btn-outline btn-sm" id="btnHomeEmptyNote">
                <i data-lucide="plus"></i> เริ่มจดโน้ตแรก
              </button>
            ` : ''}
          </div>
        ` : `
          <div class="checklist-list" style="margin-top:0;">
            ${list.map(n => {
              const dot = (colorMeta[n.color] && colorMeta[n.color].dot) ? colorMeta[n.color].dot : '#0f766e';
              const isShared = n.visibility === 'shared';
              const snippet = String(n.content || '').replace(/\s+/g, ' ').trim().slice(0, 82);
              return `
                <div class="checklist-item card-interactive" data-home-note="${esc(n.id)}" style="align-items:flex-start;">
                  <div style="display:flex;align-items:flex-start;gap:10px;min-width:0;flex:1;">
                    <span style="width:9px;height:9px;border-radius:99px;background:${dot};margin-top:6px;flex-shrink:0;"></span>
                    <div style="min-width:0;flex:1;">
                      <div style="font-weight:600;font-size:0.9rem;white-space:nowrap;overflow:hidden;text-overflow:ellipsis;">
                        ${n.pinned ? '📌 ' : ''}${esc(n.title || 'บันทึกไม่มีชื่อ')}
                      </div>
                      ${snippet ? `
                        <div class="text-xs text-muted" style="white-space:nowrap;overflow:hidden;text-overflow:ellipsis;margin-top:2px;">
                          ${esc(snippet)}
                        </div>
                      ` : ''}
                      <div class="text-xs text-muted" style="margin-top:3px;">
                        ${esc(n.category || 'ทั่วไป')} • ${esc(NEXUS.UI.formatDateTH(n.updatedAt))}
                      </div>
                    </div>
                  </div>
                  <span class="badge ${isShared ? 'badge-info' : 'badge-muted'}" style="flex-shrink:0;">
                    ${isShared ? 'แชร์ทีม' : 'ส่วนตัว'}
                  </span>
                </div>
              `;
            }).join('')}
          </div>
        `}
      </section>
    `;
  },

  _renderVaultHomeCard(filteredVault, totalCount, isImp, query) {
    const esc = NEXUS.UI.escapeHtml;
    const list = filteredVault.slice(0, 5);

    return `
      <section class="card" style="display:flex;flex-direction:column;gap:12px;border-top:4px solid #1d4ed8;">
        <div class="section-header" style="margin-bottom:0;">
          <div class="section-title" style="font-size:1rem;">
            <i data-lucide="folder-kanban" style="color:#1d4ed8;"></i>
            <span>คลังเอกสารปักหมุด &amp; ล่าสุด</span>
            <span class="badge badge-navy">${totalCount}</span>
          </div>
          <div style="display:flex;gap:6px;">
            ${!isImp ? `
              <button type="button" id="btnHomeCardAddVault" class="btn btn-outline btn-sm">
                <i data-lucide="plus"></i> เพิ่ม
              </button>
            ` : ''}
            <button type="button" class="btn btn-ghost btn-sm" data-home-nav="vault">
              ทั้งหมด <i data-lucide="chevron-right"></i>
            </button>
          </div>
        </div>

        ${list.length === 0 ? `
          <div class="empty-state" style="padding:22px 12px;">
            <p class="text-sm text-muted">
              ${query ? 'ไม่พบเอกสารที่ตรงกับคำค้นหา' : 'ยังไม่มีเอกสารหรือลิงก์ในคลังเอกสาร'}
            </p>
          </div>
        ` : `
          <div class="checklist-list" style="margin-top:0;">
            ${list.map(v => {
              const typeBadge = v.type === 'image' ? 'รูปภาพ' : (v.type === 'link' ? 'ลิงก์' : (v.type === 'note' ? 'บันทึก' : 'ไฟล์'));
              return `
                <div class="checklist-item card-interactive" data-home-vault="${esc(v.id)}">
                  <div style="min-width:0;flex:1;">
                    <div style="font-weight:600;font-size:0.9rem;white-space:nowrap;overflow:hidden;text-overflow:ellipsis;">
                      ${v.pinned ? '📌 ' : ''}${esc(v.title || 'ไม่มีชื่อ')}
                    </div>
                    <div class="text-xs text-muted" style="margin-top:2px;">
                      ${esc(v.category || 'ทั่วไป')} • ${esc(NEXUS.UI.formatDateTH(v.updatedAt))}
                    </div>
                  </div>
                  <span class="badge badge-muted" style="flex-shrink:0;">${typeBadge}</span>
                </div>
              `;
            }).join('')}
          </div>
        `}
      </section>
    `;
  },

  _renderPortalHomeCard(filteredPortal, totalCount, query) {
    const esc = NEXUS.UI.escapeHtml;
    const list = filteredPortal.slice(0, 6);

    return `
      <section class="card" style="display:flex;flex-direction:column;gap:12px;border-top:4px solid #4338ca;">
        <div class="section-header" style="margin-bottom:0;">
          <div class="section-title" style="font-size:1rem;">
            <i data-lucide="globe" style="color:#4338ca;"></i>
            <span>ศูนย์รวมระบบงานด่วน</span>
            <span class="badge badge-navy">${totalCount}</span>
          </div>
          <button type="button" class="btn btn-ghost btn-sm" data-home-nav="portal">
            ทั้งหมด <i data-lucide="chevron-right"></i>
          </button>
        </div>

        ${list.length === 0 ? `
          <div class="empty-state" style="padding:20px 12px;">
            <p class="text-sm text-muted">
              ${query ? 'ไม่พบเว็บไซต์ที่ตรงกับคำค้นหา' : 'ยังไม่มีเว็บไซต์ในศูนย์รวมระบบ'}
            </p>
          </div>
        ` : `
          <div style="display:grid;grid-template-columns:repeat(auto-fill,minmax(190px,1fr));gap:8px;">
            ${list.map(pt => `
              <button
                type="button"
                class="card-interactive"
                data-home-portal="${esc(pt.id)}"
                style="text-align:left;padding:10px 11px;border-radius:var(--radius-sm);border:1px solid var(--border-color);background:var(--bg-subtle);display:flex;align-items:center;gap:9px;min-width:0;"
              >
                <span
                  style="width:32px;height:32px;border-radius:9px;background:${esc(pt.color || '#0f2544')};color:#ffffff;display:inline-flex;align-items:center;justify-content:center;flex-shrink:0;"
                >
                  <i data-lucide="${esc(pt.icon || 'globe')}" style="width:16px;height:16px;"></i>
                </span>
                <div style="min-width:0;flex:1;">
                  <div style="font-weight:600;font-size:0.85rem;color:var(--text-primary);white-space:nowrap;overflow:hidden;text-overflow:ellipsis;">
                    ${pt.pinned ? '📌 ' : ''}${esc(pt.title)}
                  </div>
                  <div class="text-xs text-muted" style="white-space:nowrap;overflow:hidden;text-overflow:ellipsis;">
                    ${esc(pt.category || 'ระบบงาน')}
                  </div>
                </div>
              </button>
            `).join('')}
          </div>
        `}
      </section>
    `;
  },

  _renderChecklistHomeCard(allChecklist, pendingTasks) {
    const esc = NEXUS.UI.escapeHtml;
    const total = allChecklist.length;
    const doneCount = total - pendingTasks.length;
    const pct = total > 0 ? Math.round((doneCount / total) * 100) : 0;
    const topPending = pendingTasks.slice(0, 5);

    return `
      <section class="card" style="display:flex;flex-direction:column;gap:12px;border-top:4px solid var(--gold-500);">
        <div class="section-header" style="margin-bottom:0;">
          <div class="section-title" style="font-size:1rem;">
            <i data-lucide="check-square" style="color:var(--gold-600);"></i>
            <span>งานประจำวัน (Quick Checklist)</span>
          </div>
          <button type="button" class="btn btn-ghost btn-sm" data-home-tool="checklist">
            จัดการทั้งหมด <i data-lucide="chevron-right"></i>
          </button>
        </div>

        <div>
          <div style="display:flex;justify-content:space-between;font-size:0.78rem;color:var(--text-muted);margin-bottom:5px;">
            <span>เสร็จแล้ว ${doneCount} / ${total} รายการ</span>
            <strong>${pct}%</strong>
          </div>
          <div style="height:7px;border-radius:var(--radius-pill);background:var(--bg-subtle);overflow:hidden;">
            <div style="height:100%;width:${pct}%;background:linear-gradient(90deg, var(--navy-700), var(--gold-500));transition:width 0.25s ease;"></div>
          </div>
        </div>

        ${topPending.length === 0 ? `
          <div class="empty-state" style="padding:18px 12px;">
            <p class="text-sm text-muted">
              ${total === 0 ? 'ยังไม่มีรายการงานวันนี้ กดเปิด Checklist เพื่อเพิ่มงานได้ทันที' : '🎉 เยี่ยมมาก! เคลียร์งานประจำวันครบทุกรายการแล้ว'}
            </p>
          </div>
        ` : `
          <div class="checklist-list" style="margin-top:0;">
            ${topPending.map(item => `
              <div class="checklist-item card-interactive" data-home-tool="checklist">
                <div style="display:flex;align-items:center;gap:8px;min-width:0;">
                  <i data-lucide="circle" style="width:14px;height:14px;color:var(--gold-600);flex-shrink:0;"></i>
                  <span class="text-sm" style="white-space:nowrap;overflow:hidden;text-overflow:ellipsis;">${esc(item.text)}</span>
                </div>
                <span class="badge badge-gold" style="flex-shrink:0;">ค้างทำ</span>
              </div>
            `).join('')}
          </div>
        `}
      </section>
    `;
  },

  /* ==================== 3. Event Binding & Live Search ==================== */

  setSearch(query) {
    this._searchQuery = String(query || '').trim();
    if (NEXUS.STATE.activeTab === 'home') {
      this.render();
    }
  },

  _bindEvents(container) {
    // ซิงก์ข้อมูลทั้งหมด
    const btnSync = container.querySelector('#btnHomeSyncAll');
    if (btnSync) {
      btnSync.addEventListener('click', () => {
        if (NEXUS.APP && typeof NEXUS.APP.syncAllData === 'function') {
          NEXUS.APP.syncAllData(false);
        }
      });
    }

    // ปุ่มค้นหา/ล้างคำค้น
    const btnGlobalSearch = container.querySelector('#btnHomeOpenGlobalSearch');
    if (btnGlobalSearch) {
      btnGlobalSearch.addEventListener('click', () => {
        if (NEXUS.APP && typeof NEXUS.APP.openGlobalSearch === 'function') {
          NEXUS.APP.openGlobalSearch(this._searchQuery);
        }
      });
    }

    const btnClearSearch = container.querySelector('#btnHomeClearSearch');
    if (btnClearSearch) {
      btnClearSearch.addEventListener('click', () => {
        this._searchQuery = '';
        NEXUS.STATE.globalSearchQuery = '';
        const inp = document.getElementById('globalSearchInput');
        if (inp) inp.value = '';
        this.render();
      });
    }

    // ปุ่มลัดจดโน้ตด่วน
    const openNewNote = () => {
      NEXUS.APP.navigate('notes');
      setTimeout(() => {
        if (NEXUS.MOD_NOTES && typeof NEXUS.MOD_NOTES.openEditorModal === 'function') {
          NEXUS.MOD_NOTES.openEditorModal(null);
        }
      }, 70);
    };

    ['#btnHomeQuickNote', '#btnHomeCardAddNote', '#btnHomeEmptyNote'].forEach(sel => {
      const btn = container.querySelector(sel);
      if (btn) btn.addEventListener('click', openNewNote);
    });

    // ปุ่มลัดเพิ่มเอกสารด่วน
    const openNewVault = () => {
      NEXUS.APP.navigate('vault');
      setTimeout(() => {
        if (NEXUS.MOD_VAULT && typeof NEXUS.MOD_VAULT.openFormModal === 'function') {
          NEXUS.MOD_VAULT.openFormModal(null);
        }
      }, 70);
    };

    ['#btnHomeQuickVault', '#btnHomeCardAddVault'].forEach(sel => {
      const btn = container.querySelector(sel);
      if (btn) btn.addEventListener('click', openNewVault);
    });

    // ปุ่มนำทางไปแต่ละโมดูลหลัก
    container.querySelectorAll('[data-home-nav]').forEach(el => {
      el.addEventListener('click', () => {
        const target = el.getAttribute('data-home-nav');
        if (!target) return;
        if (target === 'tools' && NEXUS.MOD_TOOLS) {
          NEXUS.MOD_TOOLS._activeTool = null;
        }
        NEXUS.APP.navigate(target);
      });
    });

    // ปุ่มทางลัดเปิดตรงเข้าเครื่องมือแต่ละตัว (5 เครื่องมือใหม่ + เครื่องมือช่วยงาน)
    container.querySelectorAll('[data-home-tool]').forEach(el => {
      el.addEventListener('click', () => {
        const toolKey = el.getAttribute('data-home-tool');
        if (!toolKey) return;
        if (toolKey === 'qr_bridge') {
          if (NEXUS.MOD_QR_BRIDGE && typeof NEXUS.MOD_QR_BRIDGE.open === 'function') {
            NEXUS.MOD_QR_BRIDGE.open({ url: '', autoCamera: false });
          }
          return;
        }
        if (NEXUS.MOD_TOOLS) {
          NEXUS.MOD_TOOLS._activeTool = toolKey;
        }
        NEXUS.APP.navigate('tools');
      });
    });

    // คลิกอ่านโน้ตจากการ์ดสมุดโน้ต
    container.querySelectorAll('[data-home-note]').forEach(el => {
      el.addEventListener('click', () => {
        const id = el.getAttribute('data-home-note');
        const note = this._getNotes().find(n => n.id === id);
        if (!note) return;
        NEXUS.APP.navigate('notes');
        setTimeout(() => {
          if (NEXUS.MOD_NOTES && typeof NEXUS.MOD_NOTES.openNoteReader === 'function') {
            NEXUS.MOD_NOTES.openNoteReader(note);
          }
        }, 70);
      });
    });

    // คลิกเปิดพรีวิวเอกสารจากการ์ดคลังเอกสาร
    container.querySelectorAll('[data-home-vault]').forEach(el => {
      el.addEventListener('click', () => {
        const id = el.getAttribute('data-home-vault');
        const item = this._getVaultItems().find(v => v.id === id);
        if (!item) return;
        NEXUS.APP.navigate('vault');
        setTimeout(() => {
          if (NEXUS.MOD_VAULT && typeof NEXUS.MOD_VAULT.openItemPreview === 'function') {
            NEXUS.MOD_VAULT.openItemPreview(item);
          }
        }, 70);
      });
    });

    // คลิกเปิดเว็บจากการ์ดศูนย์รวมระบบ
    container.querySelectorAll('[data-home-portal]').forEach(el => {
      el.addEventListener('click', () => {
        const id = el.getAttribute('data-home-portal');
        const item = this._getPortalItems().find(p => p.id === id);
        if (!item) return;
        if (NEXUS.MOD_PORTAL && typeof NEXUS.MOD_PORTAL.openPortalItem === 'function') {
          NEXUS.MOD_PORTAL.openPortalItem(item);
        } else if (item.url) {
          window.open(item.url, '_blank', 'noopener,noreferrer');
        }
      });
    });
  },

  /* ==================== 4. Helpers ==================== */

  _sortToolsForShortcuts(tools) {
    // จัดลำดับให้ 5 เครื่องมือใหม่ขึ้นต้นแถว ตามด้วย QR Bridge, Checklist และมินิทูล
    const priority = [
      'pdf_studio',
      'batch_image',
      'drive_links',
      'line_builder',
      'batch_renamer',
      'qr_bridge',
      'checklist',
      'mini_utils'
    ];
    return [...tools].sort((a, b) => {
      const ia = priority.indexOf(a.key);
      const ib = priority.indexOf(b.key);
      return (ia === -1 ? 99 : ia) - (ib === -1 ? 99 : ib);
    });
  },

  _isToolInstalled(key) {
    if (key === 'checklist' || key === 'mini_utils') return true;
    if (key === 'qr_bridge') return Boolean(NEXUS.MOD_QR_BRIDGE);
    return Boolean(NEXUS.TOOLS && NEXUS.TOOLS[key] && typeof NEXUS.TOOLS[key].render === 'function');
  },

  _getAppCountLabel(appKey, counts) {
    if (appKey === 'notes') return counts.notes + ' โน้ต';
    if (appKey === 'vault') return counts.vault + ' รายการ';
    if (appKey === 'portal') return counts.portal + ' เว็บ';
    if (appKey === 'portfolio') return counts.portfolio + ' ผลงาน';
    if (appKey === 'tools') return counts.tools + ' เครื่องมือ';
    return '';
  },

  _getNotes() {
    const list = Array.isArray(NEXUS.STATE.notesItems) ? [...NEXUS.STATE.notesItems] : [];
    list.sort((a, b) => {
      if (Boolean(a.pinned) !== Boolean(b.pinned)) return a.pinned ? -1 : 1;
      return String(b.updatedAt || '').localeCompare(String(a.updatedAt || ''));
    });
    return list;
  },

  _getVaultItems() {
    const list = Array.isArray(NEXUS.STATE.vaultItems) ? [...NEXUS.STATE.vaultItems] : [];
    list.sort((a, b) => {
      if (Boolean(a.pinned) !== Boolean(b.pinned)) return a.pinned ? -1 : 1;
      return String(b.updatedAt || '').localeCompare(String(a.updatedAt || ''));
    });
    return list;
  },

  _getPortalItems() {
    const list = Array.isArray(NEXUS.STATE.portalItems) ? [...NEXUS.STATE.portalItems] : [];
    list.sort((a, b) => {
      if (Boolean(a.pinned) !== Boolean(b.pinned)) return a.pinned ? -1 : 1;
      return String(a.title || '').localeCompare(String(b.title || ''), 'th');
    });
    return list;
  },

  _getChecklist() {
    const raw = NEXUS.STATE && NEXUS.STATE.settings ? NEXUS.STATE.settings.checklist : null;
    if (Array.isArray(raw)) return raw;
    if (typeof raw === 'string' && raw.trim()) {
      try {
        const parsed = JSON.parse(raw);
        if (Array.isArray(parsed)) return parsed;
      } catch (e) {}
    }
    try {
      const u = NEXUS.AUTH && NEXUS.AUTH.getActiveUser ? NEXUS.AUTH.getActiveUser() : null;
      const key = 'nexus_checklist_' + (u && u.userId ? u.userId : 'default');
      const cached = localStorage.getItem(key);
      if (cached) {
        const parsed = JSON.parse(cached);
        if (Array.isArray(parsed)) return parsed;
      }
    } catch (e) {}
    return [];
  },

  _normalizeTags(tags) {
    if (Array.isArray(tags)) return tags.map(t => String(t || '').trim()).filter(Boolean);
    if (typeof tags === 'string') return tags.split(',').map(t => t.trim()).filter(Boolean);
    return [];
  },

  _getGreetingTH() {
    const h = new Date().getHours();
    if (h < 12) return 'สวัสดีตอนเช้า';
    if (h < 17) return 'สวัสดีตอนบ่าย';
    return 'สวัสดีตอนเย็น';
  },

  _formatTodayTH() {
    return new Date().toLocaleDateString('th-TH', {
      weekday: 'long',
      day: 'numeric',
      month: 'long',
      year: 'numeric'
    });
  }
};
