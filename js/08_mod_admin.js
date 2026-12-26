/**
 * js/08_mod_admin.js
 * โมดูลศูนย์ควบคุมสิทธิ์แอดมิน (RBAC Admin Console 3 ชั้น, Live Impersonation & Audit Log)
 * เชื่อมต่อ API หลังบ้าน: admin_users_list, admin_user_create, admin_user_update,
 * admin_user_delete, admin_user_reset_password, admin_logs_list
 */
window.NEXUS = window.NEXUS || {};

NEXUS.MOD_ADMIN = {
  _activeSubTab: 'users',    // 'users' | 'logs'
  _usersLoaded: false,
  _logsLoaded: false,
  _presets: {},
  _selectedUserId: '',
  _draftUser: null,
  _isDirty: false,
  _editorTab: 'matrix',      // 'matrix' | 'json'
  _userSearch: '',
  _logs: [],
  _logSearch: '',
  _logCategory: 'all',
  _logLimit: 100,

  // โครงสร้างสวิตช์สิทธิ์ 3 ชั้นสำหรับสร้าง Permission Matrix
  PERM_SCHEMA: [
    {
      key: 'vault',
      label: 'คลังเอกสารและลิงก์ (Smart Vault)',
      icon: 'folder-kanban',
      desc: 'อัปโหลดไฟล์ PDF/รูป, เก็บลิงก์เว็บ และพรีวิวในแอป',
      actions: [
        { key: 'view', label: 'ดูและพรีวิว' },
        { key: 'create', label: 'เพิ่ม / อัปโหลด' },
        { key: 'edit', label: 'แก้ไข / ปักหมุด' },
        { key: 'delete', label: 'ลบถาวร' }
      ],
      hasScopes: true
    },
    {
      key: 'portfolio',
      label: 'แฟ้มประวัติผลงาน (Career Dossier)',
      icon: 'award',
      desc: 'บันทึกภารกิจ รูปภาพหลายรูป ลิงก์ ไฟล์แนบ และพิมพ์ A4',
      actions: [
        { key: 'view', label: 'ดูรายละเอียด' },
        { key: 'create', label: 'บันทึกผลงานใหม่' },
        { key: 'edit', label: 'แก้ไขผลงาน' },
        { key: 'delete', label: 'ลบรายการ' },
        { key: 'print_a4', label: 'สั่งพิมพ์ A4' }
      ]
    },
    {
      key: 'tools',
      label: 'เครื่องมือช่วยงานด่วน (Quick Tools)',
      icon: 'wrench',
      desc: 'ชุดเครื่องมือสารบรรณ QR Code และ Checklist ประจำวัน',
      actions: [
        { key: 'thai_num', label: 'แปลงเลขไทย / สารบรรณ' },
        { key: 'smart_paste', label: 'Smart Paste ยศ-ชื่อ' },
        { key: 'qr_gen', label: 'สร้าง QR Code' },
        { key: 'checklist', label: 'Quick Checklist' }
      ]
    },
    {
      key: 'personal_pin',
      label: 'คลังลับส่วนตัว (PIN Vault)',
      icon: 'lock-keyhole',
      desc: 'พื้นที่แยกเฉพาะเจ้าของบัญชี ล็อกด้วยรหัส PIN 4–6 หลัก',
      actions: [
        { key: 'view', label: 'ปลดล็อกและดู' },
        { key: 'create', label: 'เพิ่มเอกสารลับ' },
        { key: 'edit', label: 'แก้ไข / เปลี่ยน PIN' },
        { key: 'delete', label: 'ลบเอกสารลับ' }
      ]
    },
    {
      key: 'admin_console',
      label: 'ศูนย์ควบคุมสิทธิ์ (Admin Console)',
      icon: 'shield-check',
      desc: 'สร้าง/แก้ไขบัญชีผู้ใช้ ปรับสิทธิ์ 3 ชั้น และดู Audit Log',
      actions: [
        { key: 'manage_users', label: 'จัดการผู้ใช้และสิทธิ์' },
        { key: 'view_logs', label: 'ดูประวัติ Audit Log' }
      ]
    }
  ],

  SCOPE_OPTIONS: [
    { key: 'all', label: 'ทุกขอบเขตข้อมูล (All)' },
    { key: 'work_public_participation', label: 'งานกลุ่มงานการมีส่วนร่วมฯ' },
    { key: 'work_ita', label: 'งานประเมิน ITA / คู่มือ' },
    { key: 'work_orders', label: 'หนังสือสั่งการและระเบียบ' }
  ],

  FALLBACK_PRESETS: {
    admin: {
      label: 'ผู้ดูแลระบบ (Full Access)',
      permissions: {
        vault: { enabled: true, actions: ['view', 'create', 'edit', 'delete'], scopes: ['all'] },
        portfolio: { enabled: true, actions: ['view', 'create', 'edit', 'delete', 'print_a4'] },
        tools: { enabled: true, actions: ['thai_num', 'smart_paste', 'qr_gen', 'checklist'] },
        personal_pin: { enabled: true, actions: ['view', 'create', 'edit', 'delete'] },
        admin_console: { enabled: true, actions: ['manage_users', 'view_logs'] }
      }
    },
    staff: {
      label: 'เจ้าหน้าที่ฝ่ายปฏิบัติการ',
      permissions: {
        vault: { enabled: true, actions: ['view', 'create', 'edit'], scopes: ['work_public_participation', 'work_ita', 'work_orders'] },
        portfolio: { enabled: true, actions: ['view', 'create', 'edit', 'print_a4'] },
        tools: { enabled: true, actions: ['thai_num', 'smart_paste', 'qr_gen', 'checklist'] },
        personal_pin: { enabled: false, actions: [] },
        admin_console: { enabled: false, actions: [] }
      }
    },
    executive: {
      label: 'ผู้บังคับบัญชา (Read-Only + พิมพ์ A4)',
      permissions: {
        vault: { enabled: true, actions: ['view'], scopes: ['all'] },
        portfolio: { enabled: true, actions: ['view', 'print_a4'] },
        tools: { enabled: false, actions: [] },
        personal_pin: { enabled: false, actions: [] },
        admin_console: { enabled: false, actions: [] }
      }
    },
    temp_assistant: {
      label: 'ผู้ช่วยชั่วคราว (จำกัดขอบเขต)',
      permissions: {
        vault: { enabled: true, actions: ['view'], scopes: ['work_public_participation'] },
        portfolio: { enabled: true, actions: ['view', 'create'] },
        tools: { enabled: true, actions: ['thai_num', 'qr_gen'] },
        personal_pin: { enabled: false, actions: [] },
        admin_console: { enabled: false, actions: [] }
      }
    }
  },

  /**
   * เรนเดอร์หน้า Admin Console ลงใน container
   */
  render(container) {
    const el = container || document.getElementById('mainContent');
    if (!el) return;

    const canViewLogs = NEXUS.RBAC.can('admin_console', 'view_logs');
    if (this._activeSubTab === 'logs' && !canViewLogs) {
      this._activeSubTab = 'users';
    }

    // โหลดข้อมูลครั้งแรกอัตโนมัติเมื่อเปิดหน้าแอดมิน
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
              <i data-lucide="users"></i> จัดการผู้ใช้และสิทธิ์
            </button>
            ${canViewLogs ? `
              <button type="button" class="tab-btn ${this._activeSubTab === 'logs' ? 'active' : ''}" data-admin-tab="logs">
                <i data-lucide="scroll-text"></i> Audit Log
              </button>
            ` : ''}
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
            กำลังอยู่ในโหมดจำลองมุมมอง — สามารถดูโครงสร้างสิทธิ์ได้ แต่ต้องกลับสู่มุมมองแอดมินจริงก่อนจึงจะบันทึกแก้ไขหรือลบบัญชีได้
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
      this._presets = res.presets || this.FALLBACK_PRESETS;
      this._usersLoaded = true;

      // เลือกผู้ใช้เดิมหรือคนแรกโดยอัตโนมัติ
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

  /* ==================== 2. Users & 3-Layer Permission Matrix Tab ==================== */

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

          <div id="adminUserListWrap" style="display:flex;flex-direction:column;gap:8px;max-height:640px;overflow-y:auto;">
            ${filteredUsers.length === 0 ? `
              <div class="empty-state" style="padding:24px 12px;">
                <p class="text-sm text-muted">ไม่พบบัญชีผู้ใช้ที่ตรงกับคำค้นหา</p>
              </div>
            ` : filteredUsers.map(u => {
              const status = this._getUserStatusBadge(u);
              const isSelected = u.userId === this._selectedUserId;
              const isSelf = u.userId === realId;
              const enabledApps = this._countEnabledApps(u.permissions);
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
                    <span class="text-xs text-muted">${enabledApps}/5 แอป</span>
                  </div>
                </div>
              `;
            }).join('')}
          </div>
        </aside>

        <!-- คอลัมน์ขวา: แผงแก้ไขข้อมูลและ Permission Matrix 3 ชั้น -->
        <section id="adminEditorPanel">
          ${this._draftUser ? this._renderUserEditorHtml(this._draftUser, realId) : `
            <div class="empty-state">
              <i data-lucide="user-cog"></i>
              <p>เลือกผู้ใช้ทางซ้ายมือเพื่อปรับแต่งแอปและฟังก์ชันการใช้งาน</p>
            </div>
          `}
        </section>
      </div>
    `;
  },

  _renderUserEditorHtml(u, realId) {
    const esc = NEXUS.UI.escapeHtml;
    const isSelf = u.userId === realId;
    const presets = Object.keys(this._presets).length > 0 ? this._presets : this.FALLBACK_PRESETS;
    const status = this._getUserStatusBadge(u);

    return `
      <div class="card" style="display:flex;flex-direction:column;gap:18px;">
        <!-- หัวแผงผู้ใช้งาน + ปุ่มจำลองมุมมอง / รีเซ็ตรหัส / ลบ -->
        <div style="display:flex;align-items:flex-start;justify-content:space-between;flex-wrap:wrap;gap:12px;padding-bottom:14px;border-bottom:1px solid var(--border-color);">
          <div>
            <div style="display:flex;align-items:center;gap:8px;flex-wrap:wrap;">
              <h3 style="font-size:1.15rem;">${esc(u.displayName || u.username)}</h3>
              <span class="badge ${status.cls}">${status.label}</span>
              ${isSelf ? `<span class="badge badge-gold">บัญชีที่กำลังล็อกอิน</span>` : ''}
            </div>
            <div class="text-xs text-muted" style="margin-top:4px;">
              Username: <strong>@${esc(u.username)}</strong> • ID: <code>${esc(u.userId)}</code> • อัปเดตล่าสุด: ${esc(NEXUS.UI.formatDateTimeTH(u.updatedAt))}
            </div>
          </div>

          <div style="display:flex;align-items:center;gap:8px;flex-wrap:wrap;">
            <button type="button" id="btnPreviewAsUser" class="btn btn-gold btn-sm" title="จำลองหน้าจอและสิทธิ์ตามผู้ใช้คนนี้ทันที">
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
            <label for="edExpiresAt">วันหมดอายุสิทธิ์ (เว้นว่าง = ไม่จำกัดเวลา)</label>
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

        <!-- ส่วนที่ 2: แม่แบบสิทธิ์ด่วน (Role Presets) -->
        <div>
          <label class="text-sm" style="display:block;font-weight:600;color:var(--text-secondary);margin-bottom:8px;">
            แม่แบบสิทธิ์ด่วน (กดเพื่อกำหนดค่าตั้งต้น แล้วปรับแต่งสวิตช์ย่อยด้านล่างต่อได้)
          </label>
          <div style="display:flex;flex-wrap:wrap;gap:8px;">
            ${Object.keys(presets).map(pKey => `
              <button
                type="button"
                class="btn btn-sm ${u.rolePreset === pKey ? 'btn-primary' : 'btn-outline'}"
                data-apply-preset="${esc(pKey)}"
                ${isSelf && pKey !== 'admin' ? 'disabled title="ไม่สามารถลดสิทธิ์บัญชีแอดมินของตัวเองได้"' : ''}
              >
                ${esc(presets[pKey].label || NEXUS.RBAC.getRoleLabel(pKey))}
              </button>
            `).join('')}
          </div>
        </div>

        <!-- ส่วนที่ 3: แถบสลับมุมมอง Permission Matrix / JSON -->
        <div>
          <div style="display:flex;align-items:center;justify-content:space-between;flex-wrap:wrap;gap:10px;margin-bottom:12px;">
            <div class="tabs-bar" id="adminEditorTabs">
              <button type="button" class="tab-btn ${this._editorTab === 'matrix' ? 'active' : ''}" data-ed-tab="matrix">
                <i data-lucide="sliders-horizontal"></i> ตารางสวิตช์สิทธิ์ 3 ชั้น
              </button>
              <button type="button" class="tab-btn ${this._editorTab === 'json' ? 'active' : ''}" data-ed-tab="json">
                <i data-lucide="code-2"></i> Permission JSON
              </button>
            </div>

            ${this._editorTab === 'json' ? `
              <button type="button" id="btnCopyPermJson" class="btn btn-outline btn-sm">
                <i data-lucide="copy"></i> คัดลอก JSON
              </button>
            ` : `
              <span class="text-xs text-muted">ชั้นที่ 1: ตัวแอป • ชั้นที่ 2: ฟังก์ชันย่อย • ชั้นที่ 3: ขอบเขตข้อมูล</span>
            `}
          </div>

          <div id="adminMatrixOrJsonWrap">
            ${this._editorTab === 'matrix' ? this._renderMatrixHtml(u, isSelf) : this._renderJsonPreviewHtml(u)}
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

  _renderMatrixHtml(u, isSelf) {
    const esc = NEXUS.UI.escapeHtml;
    const perms = u.permissions || {};

    return `
      <div class="perm-matrix">
        ${this.PERM_SCHEMA.map(app => {
          const p = perms[app.key] || { enabled: false, actions: [], scopes: [] };
          const enabled = Boolean(p.enabled);
          const lockSelfAdmin = isSelf && app.key === 'admin_console';
          const actions = Array.isArray(p.actions) ? p.actions : [];
          const scopes = Array.isArray(p.scopes) ? p.scopes : [];
          const isAllScopes = scopes.includes('all');

          return `
            <div class="perm-app-card" style="${enabled ? 'border-color:var(--border-strong);background:var(--bg-surface);' : 'opacity:0.82;'}">
              <div class="perm-app-head">
                <div style="display:flex;align-items:center;gap:11px;min-width:0;">
                  <div class="vault-type-icon" style="width:36px;height:36px;background:${enabled ? 'var(--navy-100)' : 'var(--bg-hover)'};color:${enabled ? 'var(--navy-800)' : 'var(--text-muted)'};">
                    <i data-lucide="${app.icon}"></i>
                  </div>
                  <div style="min-width:0;">
                    <div style="font-weight:600;font-size:0.93rem;">${esc(app.label)}</div>
                    <div class="text-xs text-muted">${esc(app.desc)}</div>
                  </div>
                </div>

                <label class="switch" title="${lockSelfAdmin ? 'ไม่สามารถปิดสิทธิ์ Admin Console ของตัวเองได้' : 'เปิด/ปิดโมดูลนี้'}">
                  <input type="checkbox" data-app-toggle="${esc(app.key)}" ${enabled ? 'checked' : ''} ${lockSelfAdmin ? 'disabled' : ''} />
                  <span class="switch-slider"></span>
                </label>
              </div>

              ${enabled ? `
                <!-- ชั้นที่ 2: ฟังก์ชันย่อย -->
                <div class="perm-actions-grid">
                  ${app.actions.map(act => {
                    const checked = actions.includes(act.key);
                    const lockAct = lockSelfAdmin && act.key === 'manage_users';
                    return `
                      <label class="check-chip">
                        <input
                          type="checkbox"
                          data-act-app="${esc(app.key)}"
                          data-act-key="${esc(act.key)}"
                          ${checked ? 'checked' : ''}
                          ${lockAct ? 'disabled' : ''}
                        />
                        <span>${esc(act.label)}</span>
                      </label>
                    `;
                  }).join('')}
                </div>

                <!-- ชั้นที่ 3: ขอบเขตข้อมูล (เฉพาะคลังเอกสาร) -->
                ${app.hasScopes ? `
                  <div style="margin-top:10px;padding-top:10px;border-top:1px dashed var(--border-color);">
                    <div class="text-xs text-muted" style="font-weight:600;margin-bottom:7px;">
                      ขอบเขตข้อมูลคลังเอกสารที่อนุญาตให้มองเห็น (Data Scopes):
                    </div>
                    <div style="display:flex;flex-wrap:wrap;gap:8px;">
                      ${this.SCOPE_OPTIONS.map(sc => {
                        const checked = scopes.includes(sc.key);
                        const dimmed = isAllScopes && sc.key !== 'all';
                        return `
                          <label class="check-chip" style="${dimmed ? 'opacity:0.5;' : ''}">
                            <input
                              type="checkbox"
                              data-scope-key="${esc(sc.key)}"
                              ${checked ? 'checked' : ''}
                            />
                            <span>${esc(sc.label)}</span>
                          </label>
                        `;
                      }).join('')}
                    </div>
                  </div>
                ` : ''}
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
    // ค้นหารายชื่อฝั่งซ้าย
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
      const enabledApps = this._countEnabledApps(u.permissions);
      return `
        <div class="user-item-card ${isSelected ? 'selected' : ''}" data-select-user="${esc(u.userId)}">
          <div style="display:flex;align-items:center;justify-content:space-between;gap:8px;">
            <div style="font-weight:600;font-size:0.93rem;white-space:nowrap;overflow:hidden;text-overflow:ellipsis;">${esc(u.displayName || u.username)}</div>
            <span class="badge ${status.cls}">${status.label}</span>
          </div>
          <div class="text-xs text-muted">@${esc(u.username)} ${isSelf ? '• (บัญชีของคุณ)' : ''}</div>
          <div style="display:flex;align-items:center;justify-content:space-between;gap:6px;margin-top:2px;">
            <span class="badge badge-navy">${esc(NEXUS.RBAC.getRoleLabel(u.rolePreset))}</span>
            <span class="text-xs text-muted">${enabledApps}/5 แอป</span>
          </div>
        </div>
      `;
    }).join('');
    this._bindUserListClicks(wrap);
  },

  _bindEditorPanelEvents(container) {
    if (!this._draftUser) return;

    const u = this._draftUser;

    // ปุ่มจำลองมุมมองผู้ใช้ (Preview as User)
    const btnPreview = container.querySelector('#btnPreviewAsUser');
    if (btnPreview) {
      btnPreview.addEventListener('click', () => {
        NEXUS.AUTH.startImpersonate(this._draftUser);
      });
    }

    // ปุ่มรีเซ็ตรหัสผ่านและลบบัญชี
    const btnResetPass = container.querySelector('#btnResetUserPass');
    if (btnResetPass) btnResetPass.addEventListener('click', () => this.openResetPasswordModal(u));

    const btnDel = container.querySelector('#btnDeleteUser');
    if (btnDel) btnDel.addEventListener('click', () => this._confirmDeleteUser(u));

    // ฟิลด์ข้อมูลพื้นฐาน
    const edName = container.querySelector('#edDisplayName');
    if (edName) {
      edName.addEventListener('input', () => {
        u.displayName = edName.value;
        this._markDirty();
      });
    }

    const edPos = container.querySelector('#edPosition');
    if (edPos) {
      edPos.addEventListener('input', () => {
        u.position = edPos.value;
        this._markDirty();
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

    // แม่แบบสิทธิ์ด่วน (Role Presets)
    container.querySelectorAll('[data-apply-preset]').forEach(btn => {
      btn.addEventListener('click', () => {
        const pKey = btn.getAttribute('data-apply-preset');
        const presets = Object.keys(this._presets).length > 0 ? this._presets : this.FALLBACK_PRESETS;
        if (!presets[pKey]) return;
        u.rolePreset = pKey;
        u.permissions = JSON.parse(JSON.stringify(presets[pKey].permissions));
        this._markDirty(true);
      });
    });

    // สลับแท็บ Matrix / Permission JSON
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
        if (codeBox) NEXUS.UI.copyText(codeBox.textContent, 'คัดลอกโครงสร้าง Permission JSON แล้ว');
      });
    }

    // สวิตช์ชั้นที่ 1: เปิด/ปิดตัวแอป
    container.querySelectorAll('[data-app-toggle]').forEach(sw => {
      sw.addEventListener('change', () => {
        const appKey = sw.getAttribute('data-app-toggle');
        if (!u.permissions[appKey]) u.permissions[appKey] = { enabled: false, actions: [] };
        u.permissions[appKey].enabled = sw.checked;

        // หากเปิดแอปใหม่แล้วยังไม่มี action ใดเลย ให้เปิดสิทธิ์ขั้นต้น 'view' (หรือ action แรก) ให้อัตโนมัติ
        if (sw.checked && (!Array.isArray(u.permissions[appKey].actions) || u.permissions[appKey].actions.length === 0)) {
          const schema = this.PERM_SCHEMA.find(s => s.key === appKey);
          if (schema && schema.actions.length > 0) {
            u.permissions[appKey].actions = [schema.actions[0].key];
          }
          if (appKey === 'vault' && (!Array.isArray(u.permissions.vault.scopes) || u.permissions.vault.scopes.length === 0)) {
            u.permissions.vault.scopes = ['work_public_participation'];
          }
        }
        this._markDirty(true);
      });
    });

    // สวิตช์ชั้นที่ 2: ฟังก์ชันย่อยภายในแอป
    container.querySelectorAll('[data-act-app]').forEach(chk => {
      chk.addEventListener('change', () => {
        const appKey = chk.getAttribute('data-act-app');
        const actKey = chk.getAttribute('data-act-key');
        if (!u.permissions[appKey]) u.permissions[appKey] = { enabled: true, actions: [] };
        const set = new Set(Array.isArray(u.permissions[appKey].actions) ? u.permissions[appKey].actions : []);
        if (chk.checked) set.add(actKey);
        else set.delete(actKey);
        u.permissions[appKey].actions = Array.from(set);
        this._markDirty(false);
      });
    });

    // สวิตช์ชั้นที่ 3: ขอบเขตข้อมูลคลังเอกสาร (Data Scopes)
    container.querySelectorAll('[data-scope-key]').forEach(chk => {
      chk.addEventListener('change', () => {
        const scKey = chk.getAttribute('data-scope-key');
        if (!u.permissions.vault) u.permissions.vault = { enabled: true, actions: ['view'], scopes: [] };
        let scopes = Array.isArray(u.permissions.vault.scopes) ? [...u.permissions.vault.scopes] : [];

        if (scKey === 'all') {
          scopes = chk.checked ? ['all'] : ['work_public_participation'];
        } else {
          scopes = scopes.filter(s => s !== 'all');
          if (chk.checked) {
            if (!scopes.includes(scKey)) scopes.push(scKey);
          } else {
            scopes = scopes.filter(s => s !== scKey);
          }
        }
        u.permissions.vault.scopes = scopes;
        this._markDirty(true);
      });
    });

    // ปุ่มคืนค่าเดิมและปุ่มบันทึกลง Google Sheets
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
      NEXUS.UI.showLoading('กำลังบันทึกสิทธิ์ผู้ใช้ลง Google Sheets...');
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

        // หากแก้ไขข้อมูลของบัญชีตัวเอง ให้อัปเดตแถบโปรไฟล์และเมนูทันที
        const real = NEXUS.AUTH.getRealUser();
        if (real && real.userId === res.user.userId) {
          NEXUS.STATE.currentUser = res.user;
          NEXUS.RBAC.renderUserIdentity();
          NEXUS.RBAC.renderNavigation();
        }
      }

      this._logsLoaded = false; // บังคับโหลด Audit Log ใหม่เมื่อสลับไปดู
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
    const presets = Object.keys(this._presets).length > 0 ? this._presets : this.FALLBACK_PRESETS;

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
            <label for="cuPreset">แม่แบบสิทธิ์ตั้งต้น</label>
            <select id="cuPreset">
              ${Object.keys(presets).map(k => `
                <option value="${esc(k)}"${k === 'staff' ? ' selected' : ''}>${esc(presets[k].label || NEXUS.RBAC.getRoleLabel(k))}</option>
              `).join('')}
            </select>
          </div>

          <div class="form-group">
            <label for="cuExpiresAt">วันหมดอายุสิทธิ์ (ไม่บังคับ)</label>
            <input type="date" id="cuExpiresAt" />
          </div>
        </div>
        <p class="form-hint">หลังจากสร้างบัญชีแล้ว สามารถเลือกผู้ใช้เพื่อเปิด-ปิดสวิตช์รายแอปและรายฟังก์ชันเพิ่มเติมได้ทันที</p>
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

        try {
          NEXUS.UI.showLoading('กำลังสร้างบัญชีผู้ใช้ใหม่...');
          const res = await NEXUS.API.call('admin_user_create', {
            username,
            password,
            displayName,
            position,
            rolePreset,
            expiresAt,
            active: true
          });
          if (res.user) {
            NEXUS.STATE.usersList.push(res.user);
            this._selectUser(res.user, false);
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

  _cloneUserWithNormalizedPerms(u) {
    const copy = JSON.parse(JSON.stringify(u));
    copy.permissions = copy.permissions || {};
    this.PERM_SCHEMA.forEach(app => {
      if (!copy.permissions[app.key]) {
        copy.permissions[app.key] = app.hasScopes
          ? { enabled: false, actions: [], scopes: [] }
          : { enabled: false, actions: [] };
      }
    });
    return copy;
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

  _countEnabledApps(perms) {
    if (!perms) return 0;
    return this.PERM_SCHEMA.filter(a => perms[a.key] && perms[a.key].enabled).length;
  },

  _getActionBadgeClass(action) {
    const a = String(action || '').toUpperCase();
    if (a.includes('DELETE')) return 'badge-danger';
    if (a.includes('ADMIN')) return 'badge-maroon';
    if (a.includes('LOGIN')) return 'badge-success';
    if (a.includes('PORTFOLIO')) return 'badge-gold';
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
