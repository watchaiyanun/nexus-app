/**
 * js/08_mod_admin.js
 * โมดูลศูนย์ควบคุมสิทธิ์แอดมิน (Page & App Access Control + Live Impersonation + Audit Log)
 * เปลี่ยนรูปแบบสิทธิ์เป็นการเลือกเปิด-ปิดรายแอป / รายหน้า และรายเครื่องมือย่อยอย่างชัดเจน
 * เชื่อมต่อ API หลังบ้าน: admin_users_list, admin_user_create, admin_user_update,
 * admin_user_delete, admin_user_reset_password, admin_logs_list
 */
window.NEXUS = window.NEXUS || {};

NEXUS.MOD_ADMIN = {
  _activeSubTab: 'users',    // 'users' | 'logs'
  _usersLoaded: false,
  _logsLoaded: false,
  _selectedUserId: '',
  _draftUser: null,
  _isDirty: false,
  _editorTab: 'matrix',      // 'matrix' | 'json'
  _userSearch: '',
  _logs: [],
  _logSearch: '',
  _logCategory: 'all',
  _logLimit: 100,

  // รายชื่อหน้าหลักทั้ง 8 หน้า (ใช้สำรองหากยังไม่ได้อ่านจาก NEXUS.RBAC)
  DEFAULT_APP_PAGES: [
    { key: 'vault', label: 'คลังเอกสาร (Smart Vault)', icon: 'folder-kanban', desc: 'อัปโหลดไฟล์ เก็บลิงก์ จัดหมวดหมู่เอกสารเอง และพรีวิวในแอป' },
    { key: 'multidrive', label: 'Multi-Drive Hub', icon: 'hard-drive', desc: 'เปิดดูและค้นหา Google Drive หลายอีเมลในหน้าเดียว' },
    { key: 'portal', label: 'ศูนย์รวมระบบ (Web Portal)', icon: 'globe', desc: 'รวมเว็บไซต์และระบบที่พัฒนาเอง เปิดซ้อนในแอปและสร้าง QR Code' },
    { key: 'notes', label: 'สมุดโน้ต (Smart Notes)', icon: 'notebook-pen', desc: 'จดบันทึกรายละเอียดงาน ปักหมุด ค้นหา และซิงก์ Google Sheets' },
    { key: 'portfolio', label: 'แฟ้มประวัติผลงาน (Career Dossier)', icon: 'award', desc: 'บันทึกภารกิจ รูปภาพ ลิงก์ ไฟล์แนบ และสั่งพิมพ์รายงาน A4' },
    { key: 'tools', label: 'เครื่องมือด่วน (Quick Tools)', icon: 'wrench', desc: 'ศูนย์เครื่องมือแยกเฉพาะด้าน (เลือกเปิด-ปิดย่อยรายเครื่องมือด้านล่างได้)' },
    { key: 'personal_pin', label: 'คลังลับส่วนตัว (PIN Vault)', icon: 'lock-keyhole', desc: 'พื้นที่เก็บเอกสารส่วนตัวเฉพาะเจ้าของบัญชี ล็อกด้วยรหัส PIN 4–6 หลัก' },
    { key: 'admin_console', label: 'ศูนย์แอดมิน (Admin Console)', icon: 'shield-check', desc: 'สร้าง/แก้ไขบัญชีผู้ใช้ เปิด-ปิดการเข้าถึงแต่ละหน้า และดู Audit Log' }
  ],

  DEFAULT_TOOL_PAGES: [
    { key: 'qr_bridge', label: 'QR ↔ Web Bridge', icon: 'scan-line' },
    { key: 'checklist', label: 'Quick Checklist', icon: 'check-square' },
    { key: 'pdf_studio', label: 'Quick PDF Studio', icon: 'file-stack' },
    { key: 'batch_image', label: 'ย่อรูป + ประทับวันที่', icon: 'images' },
    { key: 'drive_links', label: 'แปลงลิงก์ Google Drive', icon: 'link-2' },
    { key: 'line_builder', label: 'สร้างข้อความกลุ่ม LINE', icon: 'message-square-text' },
    { key: 'batch_renamer', label: 'เปลี่ยนชื่อไฟล์ + แพ็ก ZIP', icon: 'folder-archive' },
    { key: 'mini_utils', label: 'วันที่ • คลิปบอร์ด • แก้แป้นพิมพ์', icon: 'calendar-clock' }
  ],

  // แม่แบบสิทธิ์แบบเปิด-ปิดรายหน้า
  PAGE_PRESETS: {
    admin: {
      label: 'ผู้ดูแลระบบ (เปิดทุกหน้า)',
      permissions: {
        vault: { enabled: true },
        multidrive: { enabled: true },
        portal: { enabled: true },
        notes: { enabled: true },
        portfolio: { enabled: true },
        tools: {
          enabled: true,
          pages: ['qr_bridge', 'checklist', 'pdf_studio', 'batch_image', 'drive_links', 'line_builder', 'batch_renamer', 'mini_utils']
        },
        personal_pin: { enabled: true },
        admin_console: { enabled: true }
      }
    },
    staff: {
      label: 'เจ้าหน้าที่ปฏิบัติการ',
      permissions: {
        vault: { enabled: true },
        multidrive: { enabled: true },
        portal: { enabled: true },
        notes: { enabled: true },
        portfolio: { enabled: true },
        tools: {
          enabled: true,
          pages: ['qr_bridge', 'checklist', 'pdf_studio', 'batch_image', 'drive_links', 'line_builder', 'batch_renamer', 'mini_utils']
        },
        personal_pin: { enabled: false },
        admin_console: { enabled: false }
      }
    },
    executive: {
      label: 'ผู้บังคับบัญชา (ดูงานหลัก)',
      permissions: {
        vault: { enabled: true },
        multidrive: { enabled: false },
        portal: { enabled: true },
        notes: { enabled: true },
        portfolio: { enabled: true },
        tools: { enabled: false, pages: [] },
        personal_pin: { enabled: false },
        admin_console: { enabled: false }
      }
    },
    temp_assistant: {
      label: 'ผู้ช่วยชั่วคราว (เฉพาะงานด่วน)',
      permissions: {
        vault: { enabled: true },
        multidrive: { enabled: false },
        portal: { enabled: true },
        notes: { enabled: false },
        portfolio: { enabled: false },
        tools: {
          enabled: true,
          pages: ['qr_bridge', 'checklist', 'drive_links', 'line_builder', 'mini_utils']
        },
        personal_pin: { enabled: false },
        admin_console: { enabled: false }
      }
    }
  },

  /**
   * เรนเดอร์หน้า Admin Console ลงใน container
   */
  render(container) {
    const el = container || document.getElementById('mainContent');
    if (!el) return;

    if (this._activeSubTab === 'users' && !this._usersLoaded) {
      el.innerHTML = `<div class="empty-state"><div class="spinner" style="margin:0 auto 12px;"></div><p>กำลังโหลดรายชื่อผู้ใช้และสิทธิ์จาก Google Sheets...</p></div>`;
      this.loadUsers(true);
      return;
    }
    if (this._activeSubTab === 'logs' && !this._logsLoaded) {
      el.innerHTML = `<div class="empty-state"><div class="spinner" style="margin:0 auto 12px;"></div><p>กำลังโหลดประวัติการใช้งาน (Audit Log)...</p></div>`;
      this.loadLogs(true);
      return;
    }

    const users = NEXUS.STATE.usersList || [];

    el.innerHTML = `
      <div class="section-header">
        <div class="section-title">
          <i data-lucide="shield-check"></i>
          <span>ศูนย์ควบคุมสิทธิ์ (Admin Console)</span>
          <span class="badge badge-navy">${users.length} บัญชี</span>
        </div>

        <div class="section-actions">
          <div class="tabs-bar" id="adminSubTabs">
            <button type="button" class="tab-btn ${this._activeSubTab === 'users' ? 'active' : ''}" data-admin-tab="users">
              <i data-lucide="users"></i> จัดการผู้ใช้และหน้าที่เข้าถึงได้
            </button>
            <button type="button" class="tab-btn ${this._activeSubTab === 'logs' ? 'active' : ''}" data-admin-tab="logs">
              <i data-lucide="scroll-text"></i> Audit Log
            </button>
          </div>

          <button type="button" id="btnAdminRefresh" class="btn btn-outline btn-sm" title="โหลดข้อมูลล่าสุด">
            <i data-lucide="refresh-cw"></i> รีเฟรช
          </button>

          ${this._activeSubTab === 'users' ? `
            <button type="button" id="btnAdminNewUser" class="btn btn-primary btn-sm">
              <i data-lucide="user-plus"></i> เพิ่มผู้ใช้ใหม่
            </button>
          ` : ''}
        </div>
      </div>

      ${NEXUS.AUTH.isImpersonating() ? `
        <div class="card" style="margin-bottom:14px;border-left:4px solid var(--maroon-700);background:var(--maroon-50);">
          <p class="text-sm" style="color:var(--maroon-700);font-weight:500;">
            กำลังอยู่ในโหมดจำลองมุมมอง — ต้องกลับสู่มุมมองแอดมินจริงก่อนจึงจะบันทึกแก้ไขหรือลบบัญชีได้
          </p>
        </div>
      ` : ''}

      <div id="adminBodyWrap">
        ${this._activeSubTab === 'users' ? this._renderUsersTabHtml() : this._renderLogsTabHtml()}
      </div>
    `;

    this._bindHeaderEvents(el);
    if (this._activeSubTab === 'users') {
      this._bindUsersTabEvents(el);
    } else {
      this._bindLogsTabEvents(el);
    }
    if (window.lucide) window.lucide.createIcons();
  },

  /* ==================== 1. Data Loaders (Users & Logs) ==================== */

  async loadUsers(silent = false) {
    try {
      if (!silent) NEXUS.UI.showLoading('กำลังโหลดรายชื่อผู้ใช้...');
      const res = await NEXUS.API.call('admin_users_list');
      NEXUS.STATE.usersList = res.users || [];
      this._usersLoaded = true;

      const found = NEXUS.STATE.usersList.find(u => u.userId === this._selectedUserId);
      if (found) {
        this._selectUser(found, false);
      } else if (NEXUS.STATE.usersList.length > 0) {
        this._selectUser(NEXUS.STATE.usersList[0], false);
      } else {
        this._selectedUserId = '';
        this._draftUser = null;
      }

      if (NEXUS.STATE.activeTab === 'admin_console') this.render();
      if (!silent) NEXUS.UI.toast('อัปเดตรายชื่อผู้ใช้เรียบร้อย', 'success');
    } catch (err) {
      this._usersLoaded = true;
      NEXUS.UI.toast(err.message || 'โหลดรายชื่อผู้ใช้ไม่สำเร็จ', 'error');
      if (NEXUS.STATE.activeTab === 'admin_console') {
        const main = document.getElementById('mainContent');
        if (main) {
          main.innerHTML = `<div class="empty-state"><i data-lucide="alert-triangle"></i><p>${NEXUS.UI.escapeHtml(err.message || 'ไม่สามารถโหลดข้อมูลได้')}</p></div>`;
          if (window.lucide) window.lucide.createIcons();
        }
      }
    } finally {
      if (!silent) NEXUS.UI.hideLoading();
    }
  },

  async loadLogs(silent = false) {
    try {
      if (!silent) NEXUS.UI.showLoading('กำลังโหลดประวัติ Audit Log...');
      const res = await NEXUS.API.call('admin_logs_list', { limit: this._logLimit });
      this._logs = res.logs || [];
      this._logsLoaded = true;
      if (NEXUS.STATE.activeTab === 'admin_console') this.render();
      if (!silent) NEXUS.UI.toast('โหลดประวัติการใช้งานล่าสุดแล้ว', 'success');
    } catch (err) {
      this._logsLoaded = true;
      NEXUS.UI.toast(err.message || 'โหลด Audit Log ไม่สำเร็จ', 'error');
      if (NEXUS.STATE.activeTab === 'admin_console') this.render();
    } finally {
      if (!silent) NEXUS.UI.hideLoading();
    }
  },

  _selectUser(userObj, rerender = true) {
    if (!userObj) return;
    this._selectedUserId = userObj.userId;
    this._draftUser = this._cloneUserWithNormalizedPerms(userObj);
    this._isDirty = false;
    if (rerender) this.render();
  },

  /* ==================== 2. Users & Page Access Control Tab ==================== */

  _renderUsersTabHtml() {
    const esc = NEXUS.UI.escapeHtml;
    const allUsers = NEXUS.STATE.usersList || [];
    const q = this._userSearch.toLowerCase();
    const filteredUsers = allUsers.filter(u => {
      if (!q) return true;
      return [u.displayName, u.username, u.position, NEXUS.RBAC.getRoleLabel(u.rolePreset)]
        .join(' ')
        .toLowerCase()
        .includes(q);
    });

    const realUser = NEXUS.AUTH.getRealUser();
    const realId = realUser ? realUser.userId : '';
    const totalPages = this._getAppPages().length;

    return `
      <div class="admin-layout">
        <!-- คอลัมน์ซ้าย: รายชื่อผู้ใช้ทั้งหมด -->
        <aside class="card" style="padding:14px;display:flex;flex-direction:column;gap:12px;">
          <div class="input-with-icon">
            <i data-lucide="search"></i>
            <input
              type="search"
              id="adminUserSearchInput"
              class="form-control"
              value="${esc(this._userSearch)}"
              placeholder="ค้นหาชื่อผู้ใช้ / ตำแหน่ง..."
            />
          </div>

          <div id="adminUserListWrap" style="display:flex;flex-direction:column;gap:8px;max-height:680px;overflow-y:auto;">
            ${filteredUsers.length === 0 ? `
              <div class="empty-state" style="padding:24px 12px;">
                <p class="text-sm text-muted">ไม่พบบัญชีผู้ใช้ที่ตรงกับคำค้นหา</p>
              </div>
            ` : filteredUsers.map(u => {
              const status = this._getUserStatusBadge(u);
              const isSelected = u.userId === this._selectedUserId;
              const isSelf = u.userId === realId;
              const enabledPages = this._countEnabledPages(u);
              return `
                <div class="user-item-card ${isSelected ? 'selected' : ''}" data-select-user="${esc(u.userId)}">
                  <div style="display:flex;align-items:center;justify-content:space-between;gap:8px;">
                    <div style="font-weight:600;font-size:0.93rem;white-space:nowrap;overflow:hidden;text-overflow:ellipsis;">
                      ${esc(u.displayName || u.username)}
                    </div>
                    <span class="badge ${status.cls}">${status.label}</span>
                  </div>

                  <div class="text-xs text-muted" style="white-space:nowrap;overflow:hidden;text-overflow:ellipsis;">
                    @${esc(u.username)} ${isSelf ? '• (บัญชีของคุณ)' : ''}
                  </div>

                  <div style="display:flex;align-items:center;justify-content:space-between;gap:6px;margin-top:2px;">
                    <span class="badge badge-navy">${esc(NEXUS.RBAC.getRoleLabel(u.rolePreset))}</span>
                    <span class="text-xs text-muted">เปิด ${enabledPages}/${totalPages} หน้า</span>
                  </div>
                </div>
              `;
            }).join('')}
          </div>
        </aside>

        <!-- คอลัมน์ขวา: แผงแก้ไขข้อมูลและสวิตช์เปิด-ปิดรายหน้า -->
        <section id="adminEditorPanel">
          ${this._draftUser ? this._renderUserEditorHtml(this._draftUser, realId) : `
            <div class="empty-state">
              <i data-lucide="user-cog"></i>
              <p>เลือกผู้ใช้ทางซ้ายมือเพื่อกำหนดหน้าและแอปที่อนุญาตให้เข้าใช้งาน</p>
            </div>
          `}
        </section>
      </div>
    `;
  },

  _renderUserEditorHtml(u, realId) {
    const esc = NEXUS.UI.escapeHtml;
    const isSelf = u.userId === realId;
    const presets = this.PAGE_PRESETS;
    const status = this._getUserStatusBadge(u);
    const totalPages = this._getAppPages().length;
    const enabledCount = this._countEnabledPages(u);

    return `
      <div class="card" style="display:flex;flex-direction:column;gap:18px;">
        <!-- หัวแผงผู้ใช้งาน + ปุ่มจำลองมุมมอง / รีเซ็ตรหัส / ลบ -->
        <div style="display:flex;align-items:flex-start;justify-content:space-between;flex-wrap:wrap;gap:12px;padding-bottom:14px;border-bottom:1px solid var(--border-color);">
          <div>
            <div style="display:flex;align-items:center;gap:8px;flex-wrap:wrap;">
              <h3 style="font-size:1.15rem;">${esc(u.displayName || u.username)}</h3>
              <span class="badge ${status.cls}">${status.label}</span>
              <span class="badge badge-navy">เปิดใช้งาน ${enabledCount}/${totalPages} หน้า</span>
              ${isSelf ? `<span class="badge badge-gold">บัญชีที่กำลังล็อกอิน</span>` : ''}
            </div>
            <div class="text-xs text-muted" style="margin-top:4px;">
              Username: <strong>@${esc(u.username)}</strong> • ID: <code>${esc(u.userId)}</code> • อัปเดตล่าสุด: ${esc(NEXUS.UI.formatDateTimeTH(u.updatedAt))}
            </div>
          </div>

          <div style="display:flex;align-items:center;gap:8px;flex-wrap:wrap;">
            <button type="button" id="btnPreviewAsUser" class="btn btn-gold btn-sm" title="จำลองหน้าจอและเมนูตามผู้ใช้คนนี้ทันที">
              <i data-lucide="eye"></i> จำลองมุมมอง
            </button>
            <button type="button" id="btnResetUserPass" class="btn btn-outline btn-sm">
              <i data-lucide="key-round"></i> รีเซ็ตรหัส
            </button>
            ${!isSelf ? `
              <button type="button" id="btnDeleteUser" class="btn btn-danger btn-sm">
                <i data-lucide="trash-2"></i> ลบบัญชี
              </button>
            ` : ''}
          </div>
        </div>

        <!-- ส่วนที่ 1: ข้อมูลพื้นฐาน สถานะ และวันหมดอายุ -->
        <div class="form-row">
          <div class="form-group">
            <label for="edDisplayName">ยศ - ชื่อ - สกุล</label>
            <input type="text" id="edDisplayName" value="${esc(u.displayName || '')}" />
          </div>
          <div class="form-group">
            <label for="edPosition">ตำแหน่ง / สังกัด</label>
            <input type="text" id="edPosition" value="${esc(u.position || '')}" placeholder="เช่น กลุ่มงานการมีส่วนร่วมของประชาชน กผอ. สยศ.ตร." />
          </div>
        </div>

        <div class="form-row" style="align-items:end;">
          <div class="form-group">
            <label for="edExpiresAt">วันหมดอายุการใช้งาน (เว้นว่าง = ไม่จำกัดเวลา)</label>
            <div class="input-group-inline">
              <input type="date" id="edExpiresAt" value="${esc(this._toInputDate(u.expiresAt))}" />
              ${u.expiresAt ? `<button type="button" id="btnClearExpiry" class="btn btn-outline btn-sm">ล้างวันหมดอายุ</button>` : ''}
            </div>
          </div>

          <div class="form-group">
            <div style="display:flex;align-items:center;justify-content:space-between;padding:9px 13px;border:1px solid var(--border-strong);border-radius:var(--radius-sm);background:var(--bg-subtle);">
              <div>
                <div style="font-size:0.86rem;font-weight:600;">สถานะเปิดใช้งานบัญชี</div>
                <div class="text-xs text-muted">${isSelf ? 'ป้องกันการระงับบัญชีตัวเอง' : 'ปิดเพื่อระงับการเข้าถึงชั่วคราว'}</div>
              </div>
              <label class="switch">
                <input type="checkbox" id="edActiveSwitch" ${u.active ? 'checked' : ''} ${isSelf ? 'disabled' : ''} />
                <span class="switch-slider"></span>
              </label>
            </div>
          </div>
        </div>

        <!-- ส่วนที่ 2: แม่แบบเลือกหน้าด่วน (Quick Presets) -->
        <div>
          <label class="text-sm" style="display:block;font-weight:600;color:var(--text-secondary);margin-bottom:8px;">
            ชุดหน้าใช้งานด่วน (กดเพื่อตั้งค่าเริ่มต้น แล้วสลับเปิด-ปิดแต่ละหน้าด้านล่างเองได้)
          </label>
          <div style="display:flex;flex-wrap:wrap;gap:8px;">
            ${Object.keys(presets).map(pKey => `
              <button
                type="button"
                class="btn btn-sm ${u.rolePreset === pKey ? 'btn-primary' : 'btn-outline'}"
                data-apply-preset="${esc(pKey)}"
                ${isSelf && pKey !== 'admin' ? 'disabled title="ไม่สามารถลดสิทธิ์บัญชีแอดมินของตัวเองได้"' : ''}
              >
                ${esc(presets[pKey].label)}
              </button>
            `).join('')}
          </div>
        </div>

        <!-- ส่วนที่ 3: สวิตช์เลือกเปิด-ปิดแต่ละแอปและแต่ละหน้า -->
        <div>
          <div style="display:flex;align-items:center;justify-content:space-between;flex-wrap:wrap;gap:10px;margin-bottom:12px;">
            <div class="tabs-bar" id="adminEditorTabs">
              <button type="button" class="tab-btn ${this._editorTab === 'matrix' ? 'active' : ''}" data-ed-tab="matrix">
                <i data-lucide="layout-grid"></i> เลือกแอปและหน้าที่ใช้งานได้
              </button>
              <button type="button" class="tab-btn ${this._editorTab === 'json' ? 'active' : ''}" data-ed-tab="json">
                <i data-lucide="code-2"></i> JSON
              </button>
            </div>

            ${this._editorTab === 'json' ? `
              <button type="button" id="btnCopyPermJson" class="btn btn-outline btn-sm">
                <i data-lucide="copy"></i> คัดลอก JSON
              </button>
            ` : `
              <div style="display:flex;align-items:center;gap:6px;flex-wrap:wrap;">
                <button type="button" id="btnPermEnableAll" class="btn btn-outline btn-sm">เปิดทุกหน้า</button>
                <button type="button" id="btnPermDisableAll" class="btn btn-outline btn-sm">ปิดทั้งหมด</button>
              </div>
            `}
          </div>

          <div id="adminMatrixOrJsonWrap">
            ${this._editorTab === 'matrix' ? this._renderPageAccessHtml(u, isSelf) : this._renderJsonPreviewHtml(u)}
          </div>
        </div>

        <!-- แถบปุ่มบันทึกล่างสุด -->
        <div style="display:flex;align-items:center;justify-content:space-between;flex-wrap:wrap;gap:10px;padding-top:14px;border-top:1px solid var(--border-color);">
          <div id="adminDirtyIndicator">
            ${this._isDirty
              ? `<span class="badge badge-warning">● มีการเปลี่ยนแปลงที่ยังไม่บันทึก (กดจำลองมุมมองเพื่อทดสอบก่อนได้)</span>`
              : `<span class="text-xs text-muted">ข้อมูลตรงกับ Google Sheets ล่าสุด</span>`
            }
          </div>

          <div style="display:flex;gap:8px;">
            ${this._isDirty ? `
              <button type="button" id="btnRevertUserDraft" class="btn btn-outline btn-sm">คืนค่าเดิม</button>
            ` : ''}
            <button type="button" id="btnSaveUserChanges" class="btn btn-primary" ${NEXUS.AUTH.isImpersonating() ? 'disabled' : ''}>
              <i data-lucide="save"></i> บันทึกสิทธิ์ลง Google Sheets
            </button>
          </div>
        </div>
      </div>
    `;
  },

  _renderPageAccessHtml(u, isSelf) {
    const esc = NEXUS.UI.escapeHtml;
    const perms = u.permissions || {};
    const appPages = this._getAppPages();
    const toolPages = this._getToolPages();

    return `
      <div class="perm-matrix">
        ${appPages.map(app => {
          const p = perms[app.key] || { enabled: false };
          const enabled = Boolean(p.enabled);
          const lockSelfAdmin = isSelf && app.key === 'admin_console';
          const isTools = app.key === 'tools';
          const selectedTools = isTools && Array.isArray(p.pages) ? p.pages : [];

          return `
            <div class="perm-app-card" style="${enabled ? 'border-color:var(--border-strong);background:var(--bg-surface);' : 'opacity:0.78;'}">
              <div class="perm-app-head">
                <div style="display:flex;align-items:center;gap:11px;min-width:0;">
                  <div class="vault-type-icon" style="width:38px;height:38px;background:${enabled ? 'var(--navy-100)' : 'var(--bg-hover)'};color:${enabled ? 'var(--navy-800)' : 'var(--text-muted)'};">
                    <i data-lucide="${esc(app.icon)}"></i>
                  </div>
                  <div style="min-width:0;">
                    <div style="display:flex;align-items:center;gap:8px;flex-wrap:wrap;">
                      <span style="font-weight:600;font-size:0.94rem;">${esc(app.label)}</span>
                      <span class="badge ${enabled ? 'badge-success' : 'badge-muted'}">${enabled ? 'เข้าใช้งานได้' : 'ซ่อนหน้านี้'}</span>
                    </div>
                    <div class="text-xs text-muted" style="margin-top:2px;">${esc(app.desc)}</div>
                  </div>
                </div>

                <label class="switch" title="${lockSelfAdmin ? 'ไม่สามารถปิดหน้าศูนย์แอดมินของบัญชีตัวเองได้' : 'เปิด/ปิดหน้านี้'}">
                  <input type="checkbox" data-app-toggle="${esc(app.key)}" ${enabled ? 'checked' : ''} ${lockSelfAdmin ? 'disabled' : ''} />
                  <span class="switch-slider"></span>
                </label>
              </div>

              ${isTools && enabled ? `
                <div style="margin-top:12px;padding-top:12px;border-top:1px dashed var(--border-color);">
                  <div style="display:flex;align-items:center;justify-content:space-between;flex-wrap:wrap;gap:8px;margin-bottom:8px;">
                    <span class="text-xs text-muted" style="font-weight:600;">
                      เลือกเครื่องมือย่อยที่อนุญาตให้ใช้งาน (${selectedTools.length}/${toolPages.length} เครื่องมือ):
                    </span>
                    <div style="display:flex;gap:6px;">
                      <button type="button" id="btnToolPagesAll" class="btn btn-ghost btn-sm" style="padding:2px 8px;font-size:0.75rem;">เลือกทั้งหมด</button>
                      <button type="button" id="btnToolPagesNone" class="btn btn-ghost btn-sm" style="padding:2px 8px;font-size:0.75rem;color:var(--danger);">ล้างทั้งหมด</button>
                    </div>
                  </div>

                  <div class="perm-actions-grid" style="margin-top:0;padding-top:0;border-top:none;">
                    ${toolPages.map(t => {
                      const checked = selectedTools.includes(t.key);
                      return `
                        <label class="check-chip">
                          <input type="checkbox" data-tool-page="${esc(t.key)}" ${checked ? 'checked' : ''} />
                          <i data-lucide="${esc(t.icon)}" style="width:14px;height:14px;"></i>
                          <span>${esc(t.label)}</span>
                        </label>
                      `;
                    }).join('')}
                  </div>
                </div>
              ` : ''}
            </div>
          `;
        }).join('')}
      </div>
    `;
  },

  _renderJsonPreviewHtml(u) {
    const payloadPreview = {
      userId: u.userId,
      username: u.username,
      displayName: u.displayName,
      rolePreset: u.rolePreset,
      active: u.active,
      expiresAt: u.expiresAt || '',
      permissions: u.permissions
    };
    return `<pre class="json-code-box" id="adminJsonCodeBox">${NEXUS.UI.escapeHtml(JSON.stringify(payloadPreview, null, 2))}</pre>`;
  },

  /* ==================== 3. Audit Log Tab ==================== */

  _renderLogsTabHtml() {
    const esc = NEXUS.UI.escapeHtml;
    const filtered = this._getFilteredLogs();

    return `
      <div class="card" style="padding:14px 16px;margin-bottom:14px;">
        <div class="vault-toolbar" style="margin-bottom:0;">
          <div class="input-with-icon" style="flex:1;min-width:220px;">
            <i data-lucide="search"></i>
            <input
              type="search"
              id="adminLogSearchInput"
              class="form-control"
              value="${esc(this._logSearch)}"
              placeholder="ค้นหาชื่อผู้ใช้งาน, รายละเอียดกิจกรรม หรือรหัสรายการ..."
            />
          </div>

          <div style="display:flex;gap:8px;flex-wrap:wrap;align-items:center;">
            <select id="adminLogCatSelect" class="form-control" style="width:auto;min-width:165px;">
              <option value="all"${this._logCategory === 'all' ? ' selected' : ''}>ทุกกิจกรรม</option>
              <option value="LOGIN"${this._logCategory === 'LOGIN' ? ' selected' : ''}>การเข้าสู่ระบบ</option>
              <option value="VAULT"${this._logCategory === 'VAULT' ? ' selected' : ''}>คลังเอกสาร (Vault)</option>
              <option value="PORTAL"${this._logCategory === 'PORTAL' ? ' selected' : ''}>ศูนย์รวมระบบ (Portal)</option>
              <option value="NOTES"${this._logCategory === 'NOTES' ? ' selected' : ''}>สมุดโน้ต (Notes)</option>
              <option value="PORTFOLIO"${this._logCategory === 'PORTFOLIO' ? ' selected' : ''}>แฟ้มประวัติ</option>
              <option value="ADMIN"${this._logCategory === 'ADMIN' ? ' selected' : ''}>งานแอดมินและสิทธิ์</option>
              <option value="PIN"${this._logCategory === 'PIN' ? ' selected' : ''}>คลังลับ PIN / โปรไฟล์</option>
            </select>

            <select id="adminLogLimitSelect" class="form-control" style="width:auto;">
              ${[50, 100, 250, 500].map(n => `
                <option value="${n}"${this._logLimit === n ? ' selected' : ''}>ล่าสุด ${n} รายการ</option>
              `).join('')}
            </select>

            <button type="button" id="btnExportLogsCsv" class="btn btn-outline btn-sm" ${filtered.length === 0 ? 'disabled' : ''}>
              <i data-lucide="download"></i> ส่งออก CSV
            </button>
          </div>
        </div>
      </div>

      <div id="adminLogTableWrap">${this._renderLogTableHtml(filtered)}</div>
    `;
  },

  _renderLogTableHtml(logs) {
    const esc = NEXUS.UI.escapeHtml;
    if (!logs || logs.length === 0) {
      return `
        <div class="empty-state">
          <i data-lucide="scroll-text"></i>
          <p class="text-sm">ยังไม่มีประวัติกิจกรรมที่ตรงกับเงื่อนไข</p>
        </div>
      `;
    }

    return `
      <div class="table-wrap">
        <table class="data-table">
          <thead>
            <tr>
              <th>วัน - เวลา</th>
              <th>ผู้ดำเนินการ</th>
              <th>กิจกรรม (Action)</th>
              <th>รายละเอียด</th>
              <th>รหัสอ้างอิง</th>
            </tr>
          </thead>
          <tbody>
            ${logs.map(lg => `
              <tr>
                <td style="white-space:nowrap;">${esc(NEXUS.UI.formatDateTimeTH(lg.timestamp))}</td>
                <td style="font-weight:600;white-space:nowrap;">${esc(lg.actorName || lg.actorId)}</td>
                <td><span class="badge ${this._getActionBadgeClass(lg.action)}">${esc(lg.action)}</span></td>
                <td>${esc(lg.detail || '-')}</td>
                <td class="text-xs text-muted"><code>${esc(lg.target || '-')}</code></td>
              </tr>
            `).join('')}
          </tbody>
        </table>
      </div>
    `;
  },

  /* ==================== 4. Event Binding ==================== */

  _bindHeaderEvents(container) {
    container.querySelectorAll('#adminSubTabs [data-admin-tab]').forEach(btn => {
      btn.addEventListener('click', () => {
        const nextTab = btn.getAttribute('data-admin-tab');
        if (nextTab === this._activeSubTab) return;
        this._activeSubTab = nextTab;
        this.render();
      });
    });

    const btnRefresh = container.querySelector('#btnAdminRefresh');
    if (btnRefresh) {
      btnRefresh.addEventListener('click', () => {
        if (this._activeSubTab === 'users') this.loadUsers(false);
        else this.loadLogs(false);
      });
    }

    const btnNewUser = container.querySelector('#btnAdminNewUser');
    if (btnNewUser) {
      btnNewUser.addEventListener('click', () => this.openCreateUserModal());
    }
  },

  _bindUsersTabEvents(container) {
    const searchInput = container.querySelector('#adminUserSearchInput');
    if (searchInput) {
      searchInput.addEventListener('input', (e) => {
        this._userSearch = String(e.target.value || '').trim();
        this._refreshUserListOnly();
      });
    }

    this._bindUserListClicks(container);
    this._bindEditorPanelEvents(container);
  },

  _bindUserListClicks(scopeEl) {
    scopeEl.querySelectorAll('[data-select-user]').forEach(card => {
      card.addEventListener('click', () => {
        const uid = card.getAttribute('data-select-user');
        const userObj = (NEXUS.STATE.usersList || []).find(u => u.userId === uid);
        if (userObj) this._selectUser(userObj, true);
      });
    });
  },

  _refreshUserListOnly() {
    const wrap = document.getElementById('adminUserListWrap');
    if (!wrap) return;
    const esc = NEXUS.UI.escapeHtml;
    const q = this._userSearch.toLowerCase();
    const realId = NEXUS.AUTH.getRealUser() ? NEXUS.AUTH.getRealUser().userId : '';
    const totalPages = this._getAppPages().length;

    const filtered = (NEXUS.STATE.usersList || []).filter(u => {
      if (!q) return true;
      return [u.displayName, u.username, u.position, NEXUS.RBAC.getRoleLabel(u.rolePreset)].join(' ').toLowerCase().includes(q);
    });

    if (filtered.length === 0) {
      wrap.innerHTML = `<div class="empty-state" style="padding:24px 12px;"><p class="text-sm text-muted">ไม่พบบัญชีผู้ใช้ที่ตรงกับคำค้นหา</p></div>`;
      return;
    }

    wrap.innerHTML = filtered.map(u => {
      const status = this._getUserStatusBadge(u);
      const isSelected = u.userId === this._selectedUserId;
      const isSelf = u.userId === realId;
      const enabledPages = this._countEnabledPages(u);
      return `
        <div class="user-item-card ${isSelected ? 'selected' : ''}" data-select-user="${esc(u.userId)}">
          <div style="display:flex;align-items:center;justify-content:space-between;gap:8px;">
            <div style="font-weight:600;font-size:0.93rem;white-space:nowrap;overflow:hidden;text-overflow:ellipsis;">${esc(u.displayName || u.username)}</div>
            <span class="badge ${status.cls}">${status.label}</span>
          </div>
          <div class="text-xs text-muted">@${esc(u.username)} ${isSelf ? '• (บัญชีของคุณ)' : ''}</div>
          <div style="display:flex;align-items:center;justify-content:space-between;gap:6px;margin-top:2px;">
            <span class="badge badge-navy">${esc(NEXUS.RBAC.getRoleLabel(u.rolePreset))}</span>
            <span class="text-xs text-muted">เปิด ${enabledPages}/${totalPages} หน้า</span>
          </div>
        </div>
      `;
    }).join('');
    this._bindUserListClicks(wrap);
  },

  _bindEditorPanelEvents(container) {
    if (!this._draftUser) return;

    const u = this._draftUser;
    const realId = NEXUS.AUTH.getRealUser() ? NEXUS.AUTH.getRealUser().userId : '';
    const isSelf = u.userId === realId;
    const allToolKeys = this._getToolPages().map(t => t.key);

    const btnPreview = container.querySelector('#btnPreviewAsUser');
    if (btnPreview) {
      btnPreview.addEventListener('click', () => NEXUS.AUTH.startImpersonate(this._draftUser));
    }

    const btnResetPass = container.querySelector('#btnResetUserPass');
    if (btnResetPass) btnResetPass.addEventListener('click', () => this.openResetPasswordModal(u));

    const btnDel = container.querySelector('#btnDeleteUser');
    if (btnDel) btnDel.addEventListener('click', () => this._confirmDeleteUser(u));

    const edName = container.querySelector('#edDisplayName');
    if (edName) {
      edName.addEventListener('input', () => {
        u.displayName = edName.value;
        this._markDirty(false);
      });
    }

    const edPos = container.querySelector('#edPosition');
    if (edPos) {
      edPos.addEventListener('input', () => {
        u.position = edPos.value;
        this._markDirty(false);
      });
    }

    const edExp = container.querySelector('#edExpiresAt');
    if (edExp) {
      edExp.addEventListener('change', () => {
        u.expiresAt = edExp.value || '';
        this._markDirty(true);
      });
    }

    const btnClearExp = container.querySelector('#btnClearExpiry');
    if (btnClearExp) {
      btnClearExp.addEventListener('click', () => {
        u.expiresAt = '';
        this._markDirty(true);
      });
    }

    const edActive = container.querySelector('#edActiveSwitch');
    if (edActive) {
      edActive.addEventListener('change', () => {
        u.active = edActive.checked;
        this._markDirty(true);
      });
    }

    // แม่แบบเลือกหน้าด่วน
    container.querySelectorAll('[data-apply-preset]').forEach(btn => {
      btn.addEventListener('click', () => {
        const pKey = btn.getAttribute('data-apply-preset');
        const preset = this.PAGE_PRESETS[pKey];
        if (!preset) return;
        u.rolePreset = pKey;
        u.permissions = JSON.parse(JSON.stringify(preset.permissions));
        this._markDirty(true);
      });
    });

    // สลับแท็บรายการหน้า / JSON
    container.querySelectorAll('#adminEditorTabs [data-ed-tab]').forEach(btn => {
      btn.addEventListener('click', () => {
        this._editorTab = btn.getAttribute('data-ed-tab') || 'matrix';
        this._rerenderEditorPanel();
      });
    });

    const btnCopyJson = container.querySelector('#btnCopyPermJson');
    if (btnCopyJson) {
      btnCopyJson.addEventListener('click', () => {
        const codeBox = document.getElementById('adminJsonCodeBox');
        if (codeBox) NEXUS.UI.copyText(codeBox.textContent, 'คัดลอกโครงสร้าง JSON เรียบร้อย');
      });
    }

    // ปุ่มลัดเปิดทุกหน้า / ปิดทั้งหมด
    const btnEnableAll = container.querySelector('#btnPermEnableAll');
    if (btnEnableAll) {
      btnEnableAll.addEventListener('click', () => {
        this._getAppPages().forEach(app => {
          u.permissions[app.key] = app.key === 'tools'
            ? { enabled: true, pages: [...allToolKeys] }
            : { enabled: true };
        });
        this._markDirty(true);
      });
    }

    const btnDisableAll = container.querySelector('#btnPermDisableAll');
    if (btnDisableAll) {
      btnDisableAll.addEventListener('click', () => {
        this._getAppPages().forEach(app => {
          if (isSelf && app.key === 'admin_console') {
            u.permissions[app.key] = { enabled: true };
          } else {
            u.permissions[app.key] = app.key === 'tools'
              ? { enabled: false, pages: [] }
              : { enabled: false };
          }
        });
        this._markDirty(true);
      });
    }

    // สวิตช์เปิด-ปิดแต่ละหน้าหลัก
    container.querySelectorAll('[data-app-toggle]').forEach(sw => {
      sw.addEventListener('change', () => {
        const appKey = sw.getAttribute('data-app-toggle');
        if (appKey === 'tools') {
          const prevPages = (u.permissions.tools && Array.isArray(u.permissions.tools.pages))
            ? u.permissions.tools.pages
            : [];
          u.permissions.tools = {
            enabled: sw.checked,
            pages: sw.checked ? (prevPages.length > 0 ? prevPages : [...allToolKeys]) : []
          };
        } else {
          u.permissions[appKey] = { enabled: sw.checked };
        }
        this._markDirty(true);
      });
    });

    // สวิตช์เปิด-ปิดเครื่องมือย่อยภายในหน้า Quick Tools
    container.querySelectorAll('[data-tool-page]').forEach(chk => {
      chk.addEventListener('change', () => {
        const toolKey = chk.getAttribute('data-tool-page');
        if (!u.permissions.tools) u.permissions.tools = { enabled: true, pages: [] };
        const set = new Set(Array.isArray(u.permissions.tools.pages) ? u.permissions.tools.pages : []);
        if (chk.checked) set.add(toolKey);
        else set.delete(toolKey);
        u.permissions.tools.pages = Array.from(set);
        this._markDirty(true);
      });
    });

    const btnToolAll = container.querySelector('#btnToolPagesAll');
    if (btnToolAll) {
      btnToolAll.addEventListener('click', () => {
        u.permissions.tools = { enabled: true, pages: [...allToolKeys] };
        this._markDirty(true);
      });
    }

    const btnToolNone = container.querySelector('#btnToolPagesNone');
    if (btnToolNone) {
      btnToolNone.addEventListener('click', () => {
        u.permissions.tools = { enabled: true, pages: [] };
        this._markDirty(true);
      });
    }

    const btnRevert = container.querySelector('#btnRevertUserDraft');
    if (btnRevert) {
      btnRevert.addEventListener('click', () => {
        const original = (NEXUS.STATE.usersList || []).find(x => x.userId === u.userId);
        if (original) this._selectUser(original, true);
      });
    }

    const btnSave = container.querySelector('#btnSaveUserChanges');
    if (btnSave) {
      btnSave.addEventListener('click', () => this._saveUserChanges());
    }
  },

  _markDirty(rerenderEditor = false) {
    this._isDirty = true;
    if (rerenderEditor) {
      this._rerenderEditorPanel();
      return;
    }
    const ind = document.getElementById('adminDirtyIndicator');
    if (ind) {
      ind.innerHTML = `<span class="badge badge-warning">● มีการเปลี่ยนแปลงที่ยังไม่บันทึก (กดจำลองมุมมองเพื่อทดสอบก่อนได้)</span>`;
    }
  },

  _rerenderEditorPanel() {
    const panel = document.getElementById('adminEditorPanel');
    if (!panel || !this._draftUser) return;
    const realId = NEXUS.AUTH.getRealUser() ? NEXUS.AUTH.getRealUser().userId : '';
    panel.innerHTML = this._renderUserEditorHtml(this._draftUser, realId);
    this._bindEditorPanelEvents(panel);
    if (window.lucide) window.lucide.createIcons({ nodes: [panel] });
  },

  _bindLogsTabEvents(container) {
    const searchInput = container.querySelector('#adminLogSearchInput');
    if (searchInput) {
      searchInput.addEventListener('input', (e) => {
        this._logSearch = String(e.target.value || '').trim();
        this._refreshLogTableOnly();
      });
    }

    const catSel = container.querySelector('#adminLogCatSelect');
    if (catSel) {
      catSel.addEventListener('change', (e) => {
        this._logCategory = e.target.value || 'all';
        this._refreshLogTableOnly();
      });
    }

    const limitSel = container.querySelector('#adminLogLimitSelect');
    if (limitSel) {
      limitSel.addEventListener('change', (e) => {
        this._logLimit = Number(e.target.value || 100);
        this.loadLogs(false);
      });
    }

    const btnExport = container.querySelector('#btnExportLogsCsv');
    if (btnExport) {
      btnExport.addEventListener('click', () => this._exportLogsCsv());
    }
  },

  _refreshLogTableOnly() {
    const wrap = document.getElementById('adminLogTableWrap');
    if (!wrap) return;
    const filtered = this._getFilteredLogs();
    wrap.innerHTML = this._renderLogTableHtml(filtered);
    const btnExport = document.getElementById('btnExportLogsCsv');
    if (btnExport) btnExport.disabled = filtered.length === 0;
    if (window.lucide) window.lucide.createIcons({ nodes: [wrap] });
  },

  /* ==================== 5. API Mutations (Save, Create, Reset Pass, Delete) ==================== */

  async _saveUserChanges() {
    if (NEXUS.AUTH.isImpersonating()) {
      return NEXUS.UI.toast('กรุณาออกจากโหมดจำลองมุมมองก่อนบันทึกสิทธิ์จริง', 'error');
    }
    const u = this._draftUser;
    if (!u) return;
    if (!String(u.displayName || '').trim()) {
      return NEXUS.UI.toast('กรุณาระบุชื่อ-สกุลของผู้ใช้งาน', 'error');
    }

    try {
      NEXUS.UI.showLoading('กำลังบันทึกสิทธิ์การเข้าถึงหน้าลง Google Sheets...');
      const res = await NEXUS.API.call('admin_user_update', {
        userId: u.userId,
        displayName: String(u.displayName).trim(),
        position: String(u.position || '').trim(),
        rolePreset: u.rolePreset,
        active: Boolean(u.active),
        expiresAt: u.expiresAt || '',
        permissions: u.permissions
      });

      if (res.user) {
        const idx = NEXUS.STATE.usersList.findIndex(x => x.userId === res.user.userId);
        if (idx >= 0) NEXUS.STATE.usersList[idx] = res.user;
        this._selectUser(res.user, false);

        const real = NEXUS.AUTH.getRealUser();
        if (real && real.userId === res.user.userId) {
          NEXUS.STATE.currentUser = res.user;
          NEXUS.RBAC.renderUserIdentity();
          NEXUS.RBAC.renderNavigation();
        }
      }

      this._logsLoaded = false;
      this.render();
      NEXUS.UI.toast('บันทึกสิทธิ์ผู้ใช้งานเรียบร้อยแล้ว', 'success');
    } catch (err) {
      NEXUS.UI.toast(err.message || 'บันทึกข้อมูลไม่สำเร็จ', 'error');
    } finally {
      NEXUS.UI.hideLoading();
    }
  },

  openCreateUserModal() {
    if (NEXUS.AUTH.isImpersonating()) {
      return NEXUS.UI.toast('กรุณาออกจากโหมดจำลองมุมมองก่อนเพิ่มผู้ใช้ใหม่', 'error');
    }
    const esc = NEXUS.UI.escapeHtml;
    const presets = this.PAGE_PRESETS;

    const bodyHtml = `
      <form id="createUserForm" class="auth-form">
        <div class="form-row">
          <div class="form-group">
            <label for="cuUsername">ชื่อผู้ใช้งาน (Username) <span style="color:var(--danger);">*</span></label>
            <input type="text" id="cuUsername" placeholder="เช่น staff01 (ภาษาอังกฤษ 3 ตัวขึ้นไป)" required />
          </div>
          <div class="form-group">
            <label for="cuPassword">รหัสผ่านเริ่มต้น <span style="color:var(--danger);">*</span></label>
            <input type="password" id="cuPassword" placeholder="อย่างน้อย 4 ตัวอักษร" required />
          </div>
        </div>

        <div class="form-group">
          <label for="cuDisplayName">ยศ - ชื่อ - สกุล ที่แสดงในระบบ <span style="color:var(--danger);">*</span></label>
          <input type="text" id="cuDisplayName" placeholder="เช่น ร.ต.อ. สมชาย ใจดี" required />
        </div>

        <div class="form-group">
          <label for="cuPosition">ตำแหน่ง / สังกัด</label>
          <input type="text" id="cuPosition" placeholder="เช่น กลุ่มงานการมีส่วนร่วมของประชาชน กผอ. สยศ.ตร." />
        </div>

        <div class="form-row">
          <div class="form-group">
            <label for="cuPreset">ชุดหน้าที่อนุญาตตั้งต้น</label>
            <select id="cuPreset">
              ${Object.keys(presets).map(k => `
                <option value="${esc(k)}"${k === 'staff' ? ' selected' : ''}>${esc(presets[k].label)}</option>
              `).join('')}
            </select>
          </div>

          <div class="form-group">
            <label for="cuExpiresAt">วันหมดอายุการใช้งาน (ไม่บังคับ)</label>
            <input type="date" id="cuExpiresAt" />
          </div>
        </div>
        <p class="form-hint">หลังจากสร้างบัญชีแล้ว สามารถกดสลับเปิด-ปิดแต่ละแอปและเครื่องมือย่อยเพิ่มเติมได้ทันที</p>
      </form>
    `;

    const footerHtml = `
      <button type="button" class="btn btn-outline" onclick="NEXUS.UI.closeModal()">ยกเลิก</button>
      <button type="button" id="btnSubmitCreateUser" class="btn btn-primary">
        <i data-lucide="user-plus"></i> สร้างบัญชีผู้ใช้
      </button>
    `;

    NEXUS.UI.openModal('เพิ่มบัญชีผู้ใช้งานใหม่', bodyHtml, footerHtml);

    const btn = document.getElementById('btnSubmitCreateUser');
    if (btn) {
      btn.addEventListener('click', async () => {
        const username = (document.getElementById('cuUsername').value || '').trim().toLowerCase();
        const password = document.getElementById('cuPassword').value || '';
        const displayName = (document.getElementById('cuDisplayName').value || '').trim();
        const position = (document.getElementById('cuPosition').value || '').trim();
        const rolePreset = document.getElementById('cuPreset').value || 'staff';
        const expiresAt = document.getElementById('cuExpiresAt').value || '';

        if (username.length < 3) return NEXUS.UI.toast('Username ต้องมีอย่างน้อย 3 ตัวอักษร', 'error');
        if (password.length < 4) return NEXUS.UI.toast('รหัสผ่านต้องมีอย่างน้อย 4 ตัวอักษร', 'error');
        if (!displayName) return NEXUS.UI.toast('กรุณาระบุชื่อ-สกุล', 'error');

        const presetPerms = this.PAGE_PRESETS[rolePreset]
          ? JSON.parse(JSON.stringify(this.PAGE_PRESETS[rolePreset].permissions))
          : JSON.parse(JSON.stringify(this.PAGE_PRESETS.staff.permissions));

        try {
          NEXUS.UI.showLoading('กำลังสร้างบัญชีผู้ใช้ใหม่...');
          const res = await NEXUS.API.call('admin_user_create', {
            username,
            password,
            displayName,
            position,
            rolePreset,
            expiresAt,
            active: true,
            permissions: presetPerms
          });

          let createdUser = res.user;
          if (createdUser) {
            // บันทึกโครงสร้างสิทธิ์รายหน้าชุดใหม่ทับลงชีตทันที เผื่อหลังบ้านยังใช้ Preset เก่าตอน Create
            try {
              const upd = await NEXUS.API.call('admin_user_update', {
                userId: createdUser.userId,
                displayName,
                position,
                rolePreset,
                active: true,
                expiresAt,
                permissions: presetPerms
              });
              if (upd.user) createdUser = upd.user;
            } catch (e) {}

            NEXUS.STATE.usersList.push(createdUser);
            this._selectUser(createdUser, false);
          }

          this._logsLoaded = false;
          NEXUS.UI.closeModal();
          this.render();
          NEXUS.UI.toast(`สร้างบัญชี @${username} เรียบร้อยแล้ว`, 'success');
        } catch (err) {
          NEXUS.UI.toast(err.message || 'สร้างบัญชีไม่สำเร็จ', 'error');
        } finally {
          NEXUS.UI.hideLoading();
        }
      });
    }
  },

  openResetPasswordModal(u) {
    if (NEXUS.AUTH.isImpersonating()) {
      return NEXUS.UI.toast('กรุณาออกจากโหมดจำลองมุมมองก่อนรีเซ็ตรหัสผ่าน', 'error');
    }
    const esc = NEXUS.UI.escapeHtml;
    const bodyHtml = `
      <p class="text-sm">ตั้งรหัสผ่านใหม่สำหรับบัญชี <strong>${esc(u.displayName || u.username)}</strong> (<code>@${esc(u.username)}</code>)</p>
      <div class="form-group">
        <label for="rpNewPassword">รหัสผ่านใหม่ (อย่างน้อย 4 ตัวอักษร)</label>
        <input type="password" id="rpNewPassword" placeholder="กรอกรหัสผ่านใหม่" autocomplete="new-password" />
      </div>
    `;
    const footerHtml = `
      <button type="button" class="btn btn-outline" onclick="NEXUS.UI.closeModal()">ยกเลิก</button>
      <button type="button" id="btnConfirmResetPass" class="btn btn-primary">
        <i data-lucide="key-round"></i> ยืนยันเปลี่ยนรหัสผ่าน
      </button>
    `;

    NEXUS.UI.openModal('รีเซ็ตรหัสผ่านผู้ใช้งาน', bodyHtml, footerHtml);

    const btn = document.getElementById('btnConfirmResetPass');
    if (btn) {
      btn.addEventListener('click', async () => {
        const newPassword = document.getElementById('rpNewPassword').value || '';
        if (newPassword.length < 4) return NEXUS.UI.toast('รหัสผ่านใหม่ต้องมีอย่างน้อย 4 ตัวอักษร', 'error');

        try {
          NEXUS.UI.showLoading('กำลังรีเซ็ตรหัสผ่าน...');
          await NEXUS.API.call('admin_user_reset_password', {
            userId: u.userId,
            newPassword: newPassword
          });
          this._logsLoaded = false;
          NEXUS.UI.closeModal();
          NEXUS.UI.toast(`รีเซ็ตรหัสผ่านของ @${u.username} เรียบร้อยแล้ว`, 'success');
        } catch (err) {
          NEXUS.UI.toast(err.message || 'รีเซ็ตรหัสผ่านไม่สำเร็จ', 'error');
        } finally {
          NEXUS.UI.hideLoading();
        }
      });
    }
  },

  _confirmDeleteUser(u) {
    if (NEXUS.AUTH.isImpersonating()) {
      return NEXUS.UI.toast('กรุณาออกจากโหมดจำลองมุมมองก่อนลบบัญชี', 'error');
    }
    const esc = NEXUS.UI.escapeHtml;
    const bodyHtml = `
      <p>ต้องการลบบัญชีผู้ใช้ <strong>${esc(u.displayName || u.username)}</strong> (<code>@${esc(u.username)}</code>) ออกจากระบบใช่หรือไม่?</p>
      <p class="text-sm text-muted">หากต้องการแค่หยุดการใช้งานชั่วคราว แนะนำให้ปิดสวิตช์ "สถานะเปิดใช้งานบัญชี" แทนการลบถาวร</p>
    `;
    const footerHtml = `
      <button type="button" class="btn btn-outline" onclick="NEXUS.UI.closeModal()">ยกเลิก</button>
      <button type="button" id="btnConfirmUserDel" class="btn btn-maroon">
        <i data-lucide="trash-2"></i> ยืนยันลบบัญชี
      </button>
    `;

    NEXUS.UI.openModal('ยืนยันการลบบัญชีผู้ใช้', bodyHtml, footerHtml);

    const btn = document.getElementById('btnConfirmUserDel');
    if (btn) {
      btn.addEventListener('click', async () => {
        try {
          NEXUS.UI.showLoading('กำลังลบบัญชีผู้ใช้...');
          await NEXUS.API.call('admin_user_delete', { userId: u.userId });
          NEXUS.STATE.usersList = NEXUS.STATE.usersList.filter(x => x.userId !== u.userId);
          if (NEXUS.STATE.usersList.length > 0) {
            this._selectUser(NEXUS.STATE.usersList[0], false);
          } else {
            this._selectedUserId = '';
            this._draftUser = null;
          }
          this._logsLoaded = false;
          NEXUS.UI.closeModal();
          this.render();
          NEXUS.UI.toast('ลบบัญชีผู้ใช้เรียบร้อยแล้ว', 'success');
        } catch (err) {
          NEXUS.UI.toast(err.message || 'ลบบัญชีไม่สำเร็จ', 'error');
        } finally {
          NEXUS.UI.hideLoading();
        }
      });
    }
  },

  /* ==================== 6. Helpers & CSV Export ==================== */

  _getAppPages() {
    if (NEXUS.RBAC && Array.isArray(NEXUS.RBAC.APP_CATALOG)) {
      const list = NEXUS.RBAC.APP_CATALOG.filter(a => !a.alwaysVisible && a.key !== 'home');
      if (list.length > 0) return list;
    }
    return this.DEFAULT_APP_PAGES;
  },

  _getToolPages() {
    if (NEXUS.RBAC && Array.isArray(NEXUS.RBAC.TOOL_CATALOG) && NEXUS.RBAC.TOOL_CATALOG.length > 0) {
      return NEXUS.RBAC.TOOL_CATALOG;
    }
    return this.DEFAULT_TOOL_PAGES;
  },

  _cloneUserWithNormalizedPerms(u) {
    const copy = JSON.parse(JSON.stringify(u));
    const rawPerms = copy.permissions || {};
    const isAdmin = copy.rolePreset === 'admin';
    const allToolKeys = this._getToolPages().map(t => t.key);
    const cleanPerms = {};

    this._getAppPages().forEach(app => {
      const existing = rawPerms[app.key];
      const enabled = existing === undefined ? isAdmin : Boolean(existing && existing.enabled);

      if (app.key === 'tools') {
        let pages = [];
        if (enabled) {
          if (existing && Array.isArray(existing.pages)) {
            pages = existing.pages.filter(k => allToolKeys.includes(k));
          } else {
            pages = [...allToolKeys];
          }
        }
        cleanPerms.tools = { enabled, pages };
      } else {
        cleanPerms[app.key] = { enabled };
      }
    });

    copy.permissions = cleanPerms;
    return copy;
  },

  _countEnabledPages(u) {
    const perms = (u && u.permissions) ? u.permissions : {};
    const isAdmin = u && u.rolePreset === 'admin';
    return this._getAppPages().filter(app => {
      if (perms[app.key] === undefined) return isAdmin;
      return Boolean(perms[app.key] && perms[app.key].enabled);
    }).length;
  },

  _getFilteredLogs() {
    const q = this._logSearch.toLowerCase();
    return (this._logs || []).filter(lg => {
      if (this._logCategory !== 'all') {
        const act = String(lg.action || '').toUpperCase();
        if (this._logCategory === 'PIN') {
          if (!act.includes('PIN') && !act.includes('PROFILE') && !act.includes('SETTINGS')) return false;
        } else if (!act.startsWith(this._logCategory)) {
          return false;
        }
      }
      if (q) {
        const hay = [lg.actorName, lg.actorId, lg.action, lg.target, lg.detail].join(' ').toLowerCase();
        if (!hay.includes(q)) return false;
      }
      return true;
    });
  },

  _exportLogsCsv() {
    const rows = this._getFilteredLogs();
    if (rows.length === 0) return;

    const csvEsc = (v) => '"' + String(v || '').replace(/"/g, '""') + '"';
    const header = ['วัน-เวลา', 'รหัสผู้ดำเนินการ', 'ชื่อผู้ดำเนินการ', 'กิจกรรม', 'รหัสอ้างอิง', 'รายละเอียด'];
    const lines = [header.map(csvEsc).join(',')];

    rows.forEach(r => {
      lines.push([
        NEXUS.UI.formatDateTimeTH(r.timestamp),
        r.actorId,
        r.actorName,
        r.action,
        r.target,
        r.detail
      ].map(csvEsc).join(','));
    });

    const blob = new Blob(['\uFEFF' + lines.join('\n')], { type: 'text/csv;charset=utf-8;' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `nexus_audit_logs_${new Date().toISOString().slice(0, 10)}.csv`;
    a.click();
    setTimeout(() => URL.revokeObjectURL(url), 1000);
    NEXUS.UI.toast('ส่งออกไฟล์ CSV ประวัติการใช้งานแล้ว', 'success');
  },

  _getUserStatusBadge(u) {
    if (u.active === false || String(u.active).toLowerCase() === 'false') {
      return { label: 'ถูกระงับ', cls: 'badge-danger' };
    }
    if (u.expiresAt) {
      const exp = new Date(u.expiresAt);
      if (!isNaN(exp.getTime()) && exp < new Date()) {
        return { label: 'หมดอายุ', cls: 'badge-warning' };
      }
    }
    return { label: 'ปกติ', cls: 'badge-success' };
  },

  _getActionBadgeClass(action) {
    const a = String(action || '').toUpperCase();
    if (a.includes('DELETE')) return 'badge-danger';
    if (a.includes('ADMIN')) return 'badge-maroon';
    if (a.includes('LOGIN')) return 'badge-success';
    if (a.includes('PORTFOLIO')) return 'badge-gold';
    if (a.includes('PORTAL') || a.includes('NOTES')) return 'badge-info';
    return 'badge-navy';
  },

  _toInputDate(str) {
    const s = String(str || '').trim();
    if (!s) return '';
    if (/^\d{4}-\d{2}-\d{2}$/.test(s)) return s;
    const d = new Date(s);
    if (isNaN(d.getTime())) return '';
    return d.toISOString().slice(0, 10);
  }
};
