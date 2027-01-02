/**
 * js/06_mod_tools.js (v7.5 — Modular Quick Tools Hub + Agile Checklist Suite)
 * ศูนย์เครื่องมือด่วนแบบแยกหน้า (Modular Quick Tools Hub)
 * - แสดงการ์ดเฉพาะเครื่องมือที่ได้รับสิทธิ์จาก NEXUS.RBAC.getVisibleTools()
 * - กดเข้าใช้งานแต่ละเครื่องมือแบบเต็มหน้า พร้อมแถบสลับเครื่องมือด่วนด้านบน
 * - อัปเกรด Quick Checklist เต็มจอด้วยชุดคล่องตัว 6 ฟีเจอร์ (แก้ด่วนในบรรทัด, ระดับความสำคัญ, วันส่ง/เตือนเลยกำหนด, โยนเข้า Calendar, คัดลอกสรุป LINE, Undo ลบงาน)
 * - มีเครื่องมือพร้อมใช้ในตัว: QR Bridge (เชื่อม 12_mod_qr_bridge.js), Quick Checklist และ มินิทูล 3-in-1 (วันที่ พ.ศ. / คลิปบอร์ดข้ามเครื่อง / แก้พิมพ์ลืมเปลี่ยนภาษา)
 * - รองรับไฟล์เครื่องมือแยกทั้ง 5 ตัวใน NEXUS.TOOLS: pdf_studio, batch_image, drive_links, line_builder, batch_renamer
 */
window.NEXUS = window.NEXUS || {};
window.NEXUS.TOOLS = window.NEXUS.TOOLS || {};

NEXUS.MOD_TOOLS = {
  _activeTool: null,          // null = หน้าศูนย์รวมเครื่องมือ | หรือ key ของเครื่องมือที่กำลังเปิด
  _checklistFilter: 'all',    // 'all' | 'pending' | 'urgent' | 'due' | 'done'
  _checklistSearch: '',
  _isSavingChecklist: false,
  _newTaskPriority: 'normal', // ค่าเริ่มต้นตอนเพิ่มงานใหม่
  _newTaskDueDate: '',
  _editingTaskId: '',
  _editDraftPriority: 'normal',
  _editDraftDueDate: '',
  _undoTimer: null,
  _undoPrevList: null,
  _miniTab: 'date',           // 'date' | 'scratchpad' | 'keyboard'
  _isSavingScratchpad: false,
  _kbInput: '',
  _kbOutput: '',

  TH_MONTHS_SHORT: ['ม.ค.', 'ก.พ.', 'มี.ค.', 'เม.ย.', 'พ.ค.', 'มิ.ย.', 'ก.ค.', 'ส.ค.', 'ก.ย.', 'ต.ค.', 'พ.ย.', 'ธ.ค.'],

  PRIORITY_META: {
    urgent: { key: 'urgent', label: 'ด่วนมาก', rank: 0 },
    high:   { key: 'high',   label: 'สำคัญ',   rank: 1 },
    normal: { key: 'normal', label: 'ทั่วไป',   rank: 2 }
  },

  // วันหยุดราชการประจำปีคงที่ (เดือน-วัน) สำหรับตัวเลือกข้ามวันหยุดในตัวคำนวณวันทำการ
  FIXED_TH_HOLIDAYS: [
    '01-01', // วันขึ้นปีใหม่
    '04-06', // วันจักรี
    '04-13', // วันสงกรานต์
    '04-14', // วันสงกรานต์
    '04-15', // วันสงกรานต์
    '05-04', // วันฉัตรมงคล
    '06-03', // วันเฉลิมฯ พระราชินี
    '07-28', // วันเฉลิมฯ ร.10
    '08-12', // วันแม่แห่งชาติ
    '10-13', // วันนวมินทรมหาราช
    '10-23', // วันปิยมหาราช
    '12-05', // วันพ่อแห่งชาติ
    '12-10', // วันรัฐธรรมนูญ
    '12-31'  // วันสิ้นปี
  ],

  // แผนที่ไฟล์แยกของเครื่องมือทั้ง 5 ตัว (ใช้แจ้งสถานะและตรวจโหลดไฟล์)
  EXTERNAL_TOOL_FILES: {
    pdf_studio: 'js/14_tool_pdf_studio.js',
    batch_image: 'js/15_tool_batch_image.js',
    drive_links: 'js/16_tool_drive_links.js',
    line_builder: 'js/17_tool_line_builder.js',
    batch_renamer: 'js/18_tool_batch_renamer.js'
  },

  /* ==================== 1. Router หลักของหน้าเครื่องมือด่วน ==================== */

  render(container) {
    const el = container || document.getElementById('mainContent');
    if (!el) return;

    const visibleTools = this._getVisibleTools();

    // หากเคยเปิดเครื่องมือค้างไว้แต่ถูกปิดสิทธิ์ ให้เด้งกลับหน้าศูนย์รวม
    if (this._activeTool && !visibleTools.some(t => t.key === this._activeTool)) {
      this._activeTool = null;
    }

    if (!this._activeTool) {
      this._renderHub(el, visibleTools);
    } else {
      this._renderToolPage(el, this._activeTool, visibleTools);
    }

    if (window.lucide) window.lucide.createIcons();
  },

  openTool(toolKey) {
    if (!toolKey) {
      this._activeTool = null;
      this._editingTaskId = '';
      this.render();
      return;
    }

    // QR Bridge เปิดเป็นหน้าต่าง Modal กว้างได้ทันทีจากทุกที่
    if (toolKey === 'qr_bridge') {
      if (NEXUS.MOD_QR_BRIDGE && typeof NEXUS.MOD_QR_BRIDGE.open === 'function') {
        NEXUS.MOD_QR_BRIDGE.open({ url: '', autoCamera: false });
      } else {
        NEXUS.UI.toast('ยังไม่พบไฟล์ js/12_mod_qr_bridge.js', 'error');
      }
      return;
    }

    // หากเป็นเครื่องมือที่ตั้งค่า Lazy Load ไว้และยังไม่โหลด ให้โหลดไฟล์ + CDN ก่อนเปิดหน้า
    if (NEXUS.LAZY && NEXUS.LAZY.hasBundle(toolKey) && !NEXUS.LAZY.isLoaded(toolKey)) {
      this._activeTool = toolKey;
      this._editingTaskId = '';
      if (NEXUS.UI && NEXUS.UI.showLoading) NEXUS.UI.showLoading('กำลังโหลดเครื่องมือ...');
      NEXUS.LAZY.loadBundle(toolKey).then(() => {
        if (NEXUS.UI && NEXUS.UI.hideLoading) NEXUS.UI.hideLoading();
        if (this._activeTool === toolKey) this.render();
      }).catch(err => {
        if (NEXUS.UI && NEXUS.UI.hideLoading) NEXUS.UI.hideLoading();
        if (NEXUS.UI && NEXUS.UI.toast) {
          NEXUS.UI.toast((err && err.message) || 'โหลดเครื่องมือไม่สำเร็จ กรุณาตรวจสอบอินเทอร์เน็ต', 'error');
        }
        this._activeTool = null;
        this.render();
      });
      return;
    }

    this._activeTool = toolKey;
    this._editingTaskId = '';
    this.render();
  },

  /* ==================== 2. หน้าศูนย์รวมเครื่องมือ (Hub View) ==================== */

  _renderHub(el, visibleTools) {
    const esc = NEXUS.UI.escapeHtml;
    const allTasks = this._getChecklist();
    const pendingTasks = allTasks.filter(x => !x.done).length;
    const urgentTasks = allTasks.filter(x => !x.done && x.priority === 'urgent').length;
    const todayTH = this._formatFullThaiDate(new Date());

    el.innerHTML = `
      <div class="section-header">
        <div class="section-title">
          <i data-lucide="wrench"></i>
          <span>ศูนย์เครื่องมือด่วน (Quick Tools Hub)</span>
          <span class="badge badge-navy">${visibleTools.length} เครื่องมือ</span>
        </div>
        <div class="section-actions">
          <span class="badge badge-muted">
            <i data-lucide="calendar" style="width:13px;height:13px;"></i>
            ${esc(todayTH)}
          </span>
        </div>
      </div>

      ${visibleTools.length === 0 ? `
        <div class="empty-state">
          <i data-lucide="lock"></i>
          <h3 style="margin-bottom:6px;">ยังไม่ได้เปิดใช้งานเครื่องมือย่อยในบัญชีนี้</h3>
          <p class="text-sm text-muted">ติดต่อผู้ดูแลระบบเพื่อเปิดสิทธิ์เครื่องมือที่ต้องการในหน้าศูนย์แอดมิน</p>
        </div>
      ` : `
        <div class="vault-grid">
          ${visibleTools.map(tool => {
            const isInstalled = this._isToolReady(tool.key);
            const badgeHtml = this._getToolStatusBadge(tool.key, isInstalled, pendingTasks, urgentTasks);

            return `
              <article class="vault-card card-interactive" data-hub-open="${esc(tool.key)}" style="border-top:4px solid ${esc(tool.color || '#0f2544')};">
                <div class="vault-card-head">
                  <div
                    class="vault-type-icon"
                    style="width:46px;height:46px;border-radius:14px;background:${esc(tool.color || '#0f2544')};color:#ffffff;box-shadow:0 6px 14px ${esc(tool.color || '#0f2544')}33;"
                  >
                    <i data-lucide="${esc(tool.icon || 'wrench')}"></i>
                  </div>

                  <div style="flex:1;min-width:0;">
                    <div class="vault-card-title">${esc(tool.label)}</div>
                    <div style="margin-top:4px;">${badgeHtml}</div>
                  </div>
                </div>

                <p class="vault-card-summary">${esc(tool.desc || '')}</p>

                <div class="vault-card-foot">
                  ${tool.key === 'qr_bridge' ? `
                    <button type="button" class="btn btn-outline btn-sm" data-open-qr-bridge="1" data-qr-autocam="1" onclick="event.stopPropagation();">
                      <i data-lucide="camera"></i> เปิดกล้องสแกน
                    </button>
                  ` : `
                    <span class="text-xs text-muted">${isInstalled ? 'คลิกเพื่อเปิดหน้าเครื่องมือ' : 'รอติดตั้งไฟล์ ' + esc(this.EXTERNAL_TOOL_FILES[tool.key] || '')}</span>
                  `}
                  <span class="btn btn-ghost btn-sm" style="padding:4px 8px;">
                    เปิดใช้งาน <i data-lucide="chevron-right"></i>
                  </span>
                </div>
              </article>
            `;
          }).join('')}
        </div>
      `}
    `;

    el.querySelectorAll('[data-hub-open]').forEach(card => {
      card.addEventListener('click', () => {
        this.openTool(card.getAttribute('data-hub-open'));
      });
    });

    el.querySelectorAll('[data-open-qr-bridge]').forEach(btn => {
      btn.addEventListener('click', () => {
        const autoCam = btn.getAttribute('data-qr-autocam') === '1';
        if (NEXUS.MOD_QR_BRIDGE && typeof NEXUS.MOD_QR_BRIDGE.open === 'function') {
          NEXUS.MOD_QR_BRIDGE.open({ url: '', autoCamera: autoCam });
        }
      });
    });
  },

  /* ==================== 3. โครงหน้าเครื่องมือแยกทีละตัว (Single Tool View) ==================== */

  _renderToolPage(el, toolKey, visibleTools) {
    const esc = NEXUS.UI.escapeHtml;
    const meta = visibleTools.find(t => t.key === toolKey) || { key: toolKey, label: toolKey, icon: 'wrench', color: '#0f2544', desc: '' };

    el.innerHTML = `
      <!-- แถบหัวหน้าและปุ่มย้อนกลับ -->
      <div class="section-header" style="margin-bottom:12px;">
        <div class="section-title" style="gap:10px;">
          <button type="button" id="btnToolBackHub" class="btn btn-outline btn-sm">
            <i data-lucide="arrow-left"></i> กลับศูนย์เครื่องมือ
          </button>
          <span
            class="vault-type-icon"
            style="width:34px;height:34px;border-radius:10px;background:${esc(meta.color || '#0f2544')};color:#fff;"
          >
            <i data-lucide="${esc(meta.icon || 'wrench')}" style="width:17px;height:17px;"></i>
          </span>
          <span>${esc(meta.label)}</span>
        </div>
      </div>

      <!-- แถบสลับเครื่องมือด่วนโดยไม่ต้องกดย้อนกลับ -->
      <div class="filter-pills" style="margin-bottom:16px;" id="toolQuickSwitcher">
        ${visibleTools.map(t => `
          <button
            type="button"
            class="filter-pill ${t.key === toolKey ? 'active' : ''}"
            data-switch-tool="${esc(t.key)}"
          >
            ${esc(t.label)}
          </button>
        `).join('')}
      </div>

      <!-- พื้นที่ทำงานเต็มหน้าของเครื่องมือที่เลือก -->
      <div id="toolWorkspaceHost"></div>
    `;

    const btnBack = el.querySelector('#btnToolBackHub');
    if (btnBack) btnBack.addEventListener('click', () => this.openTool(null));

    el.querySelectorAll('#toolQuickSwitcher [data-switch-tool]').forEach(btn => {
      btn.addEventListener('click', () => {
        const nextKey = btn.getAttribute('data-switch-tool');
        if (nextKey !== toolKey) this.openTool(nextKey);
      });
    });

    const host = el.querySelector('#toolWorkspaceHost');
    if (!host) return;

    if (toolKey === 'checklist') {
      host.innerHTML = this._renderChecklistCard();
      this._bindChecklistEvents(host);
      return;
    }

    if (toolKey === 'mini_utils') {
      this._renderMiniUtilsPage(host);
      return;
    }

    // เครื่องมือแยกไฟล์ภายนอก 5 ตัวใน NEXUS.TOOLS[toolKey]
    const extTool = NEXUS.TOOLS && NEXUS.TOOLS[toolKey];
    if (extTool && typeof extTool.render === 'function') {
      try {
        extTool.render(host);
      } catch (err) {
        host.innerHTML = `
          <div class="empty-state">
            <i data-lucide="alert-triangle" style="color:var(--danger);"></i>
            <h3 style="margin-bottom:6px;">เกิดข้อผิดพลาดขณะเปิดเครื่องมือ ${esc(meta.label)}</h3>
            <p class="text-sm text-muted">${esc(err.message || String(err))}</p>
          </div>
        `;
      }
      return;
    }

    const expectedFile = this.EXTERNAL_TOOL_FILES[toolKey] || '';
    host.innerHTML = `
      <div class="empty-state">
        <i data-lucide="package-plus" style="color:var(--navy-700);"></i>
        <h3 style="margin-bottom:6px;">พร้อมเชื่อมต่อไฟล์เครื่องมือ ${esc(meta.label)}</h3>
        <p class="text-sm text-muted" style="margin-bottom:14px;">
          วางไฟล์ <code>${esc(expectedFile)}</code> และเพิ่มแท็ก <code>&lt;script&gt;</code> ใน <code>index.html</code> เพื่อเปิดใช้งานหน้านี้ได้ทันที
        </p>
        <button type="button" class="btn btn-outline btn-sm" id="btnToolPlaceholderBack">
          <i data-lucide="arrow-left"></i> กลับไปเลือกเครื่องมืออื่น
        </button>
      </div>
    `;
    const btnPhBack = host.querySelector('#btnToolPlaceholderBack');
    if (btnPhBack) btnPhBack.addEventListener('click', () => this.openTool(null));
  },

  /* ==================== 4. หน้า Quick Checklist ประจำวัน (ชุดคล่องตัว 6 ฟีเจอร์) ==================== */

  _renderChecklistCard() {
    const esc = NEXUS.UI.escapeHtml;
    const isImp = NEXUS.AUTH && NEXUS.AUTH.isImpersonating();
    const items = this._getChecklist();
    const total = items.length;
    const doneCount = items.filter(x => x.done).length;
    const pendingCount = total - doneCount;
    const urgentCount = items.filter(x => !x.done && x.priority === 'urgent').length;
    const dueCount = items.filter(x => !x.done && this._isDueTodayOrOverdue(x.dueDate)).length;
    const percent = total > 0 ? Math.round((doneCount / total) * 100) : 0;

    const todayYmd = this._todayYmd();
    const tomorrowYmd = this._offsetYmd(1);

    return `
      <section class="card" id="toolCardChecklist" style="display:flex;flex-direction:column;gap:14px;">
        <div class="section-header" style="margin-bottom:0;">
          <div class="section-title" style="font-size:1.04rem;">
            <i data-lucide="check-square"></i>
            <span>รายการงานประจำวัน (Quick Checklist)</span>
            <span class="badge ${pendingCount === 0 && total > 0 ? 'badge-success' : 'badge-gold'}" id="clStatusBadge">
              ค้าง ${pendingCount} / ${total}
            </span>
          </div>

          <div class="section-actions">
            <button type="button" id="btnClCopyLine" class="nx-soft-btn" title="คัดลอกสรุปสถานะงานพร้อมส่ง LINE">
              <i data-lucide="clipboard-list"></i> สรุปส่ง LINE
            </button>
          </div>
        </div>

        <!-- แถบความคืบหน้าและสถานะซิงก์ -->
        <div>
          <div style="display:flex;justify-content:space-between;font-size:0.78rem;color:var(--text-muted);margin-bottom:5px;">
            <span id="clSyncLabel">${this._isSavingChecklist ? 'กำลังบันทึกลง Google Sheets...' : 'ซิงก์ข้อมูลกับ Google Sheets และหน้าแรกอัตโนมัติ'}</span>
            <span id="clPercentLabel" style="font-weight:700;">${percent}%</span>
          </div>
          <div style="height:8px;border-radius:var(--radius-pill);background:var(--bg-subtle);overflow:hidden;">
            <div id="clProgressBar" style="height:100%;width:${percent}%;background:linear-gradient(90deg, var(--navy-700), var(--gold-500));transition:width 0.25s ease;"></div>
          </div>
        </div>

        <!-- ฟอร์มเพิ่มงานใหม่ + ตัวเลือกความสำคัญและวันส่งด่วน -->
        <form id="clAddForm" style="display:flex;flex-direction:column;gap:8px;" autocomplete="off">
          <div class="input-group-inline">
            <input
              type="text"
              id="clNewInput"
              class="form-control"
              placeholder="พิมพ์งานที่ต้องทำ (ใส่ !ด่วน หรือ @วันนี้ ได้) แล้วกด Enter..."
              ${isImp ? 'disabled' : ''}
            />
            <button type="submit" id="btnClAdd" class="btn btn-primary btn-sm" ${isImp ? 'disabled' : ''}>
              <i data-lucide="plus"></i> เพิ่มงาน
            </button>
          </div>

          ${!isImp ? `
            <div class="nx-cl-edit-bar" id="clNewOptionsBar" style="padding:2px 2px 0;">
              <div class="nx-cl-edit-group" aria-label="ตั้งระดับความสำคัญสำหรับงานใหม่">
                <span class="text-xs text-muted" style="margin-right:2px;">ระดับ:</span>
                <button type="button" class="nx-cl-chip ${this._newTaskPriority === 'normal' ? 'active' : ''}" data-cl-new-prio="normal">ทั่วไป</button>
                <button type="button" class="nx-cl-chip chip-high ${this._newTaskPriority === 'high' ? 'active' : ''}" data-cl-new-prio="high">สำคัญ</button>
                <button type="button" class="nx-cl-chip chip-urgent ${this._newTaskPriority === 'urgent' ? 'active' : ''}" data-cl-new-prio="urgent">ด่วนมาก</button>
              </div>

              <div class="nx-cl-edit-group" aria-label="ตั้งวันครบกำหนดสำหรับงานใหม่">
                <span class="text-xs text-muted" style="margin-right:2px;">กำหนดส่ง:</span>
                <button type="button" class="nx-cl-chip ${this._newTaskDueDate === '' ? 'active' : ''}" data-cl-new-due="">ไม่ระบุ</button>
                <button type="button" class="nx-cl-chip ${this._newTaskDueDate === todayYmd ? 'active' : ''}" data-cl-new-due="${todayYmd}">วันนี้</button>
                <button type="button" class="nx-cl-chip ${this._newTaskDueDate === tomorrowYmd ? 'active' : ''}" data-cl-new-due="${tomorrowYmd}">พรุ่งนี้</button>
                <input type="date" id="clNewDueDate" class="nx-cl-date-input" value="${esc(this._newTaskDueDate)}" title="เลือกวันครบกำหนด" />
              </div>
            </div>
          ` : ''}
        </form>

        <!-- แถบค้นหา + ตัวกรอง + ปุ่มล้างที่เสร็จ -->
        <div style="display:flex;flex-direction:column;gap:10px;padding-top:4px;border-top:1px solid var(--border-color);">
          <div style="display:flex;align-items:center;justify-content:space-between;flex-wrap:wrap;gap:8px;">
            <div class="input-with-icon" style="flex:1;min-width:200px;">
              <i data-lucide="search"></i>
              <input
                type="search"
                id="clSearchInput"
                class="form-control"
                value="${esc(this._checklistSearch)}"
                placeholder="ค้นหาชื่องานในรายการ..."
              />
            </div>

            <button
              type="button"
              id="btnClClearDone"
              class="btn btn-ghost btn-sm ${doneCount > 0 && !isImp ? '' : 'hidden'}"
              style="color:var(--danger);"
            >
              ล้างที่เสร็จ (<span id="clDoneCountNum">${doneCount}</span>)
            </button>
          </div>

          <div class="tabs-bar" id="clFilterTabs" style="flex-wrap:wrap;">
            <button type="button" class="tab-btn ${this._checklistFilter === 'all' ? 'active' : ''}" data-cl-filter="all">ทั้งหมด (${total})</button>
            <button type="button" class="tab-btn ${this._checklistFilter === 'pending' ? 'active' : ''}" data-cl-filter="pending">ค้างทำ (${pendingCount})</button>
            <button type="button" class="tab-btn ${this._checklistFilter === 'urgent' ? 'active' : ''}" data-cl-filter="urgent">ด่วนมาก (${urgentCount})</button>
            <button type="button" class="tab-btn ${this._checklistFilter === 'due' ? 'active' : ''}" data-cl-filter="due">วันนี้/เลยกำหนด (${dueCount})</button>
            <button type="button" class="tab-btn ${this._checklistFilter === 'done' ? 'active' : ''}" data-cl-filter="done">เสร็จแล้ว (${doneCount})</button>
          </div>
        </div>

        <!-- รายการงานทั้งหมด -->
        <div id="clListWrap" class="nx-hairline-list" style="max-height:560px;overflow-y:auto;">
          ${this._renderChecklistItemsHtml()}
        </div>

        <div class="text-xs text-muted" style="display:flex;justify-content:space-between;flex-wrap:wrap;gap:6px;">
          <span>ทิป: แตะจุดสีหน้าชื่องานเพื่อสลับระดับความสำคัญ หรือดับเบิลคลิกข้อความเพื่อแก้ด่วน</span>
          <span>คีย์ลัดเพิ่มงาน: <code>!ด่วน</code> <code>!สำคัญ</code> <code>@วันนี้</code> <code>@พรุ่งนี้</code></span>
        </div>
      </section>
    `;
  },

  _renderChecklistItemsHtml() {
    const esc = NEXUS.UI.escapeHtml;
    const isImp = NEXUS.AUTH && NEXUS.AUTH.isImpersonating();
    const canCalendar = NEXUS.RBAC && NEXUS.RBAC.canAccessApp('calendar');
    const all = this._getChecklist();
    const q = String(this._checklistSearch || '').trim().toLowerCase();

    const filtered = this._sortChecklistItems(
      all.filter(it => {
        if (this._checklistFilter === 'pending' && it.done) return false;
        if (this._checklistFilter === 'done' && !it.done) return false;
        if (this._checklistFilter === 'urgent' && (it.done || it.priority !== 'urgent')) return false;
        if (this._checklistFilter === 'due' && (it.done || !this._isDueTodayOrOverdue(it.dueDate))) return false;
        if (q && !String(it.text || '').toLowerCase().includes(q)) return false;
        return true;
      })
    );

    if (filtered.length === 0) {
      return `
        <div class="empty-state" style="padding:28px 12px;">
          <p class="text-sm text-muted">
            ${all.length === 0
              ? 'ยังไม่มีรายการงานประจำวัน ลองพิมพ์งานด้านบนแล้วกดปุ่ม "เพิ่มงาน"'
              : 'ไม่มีรายการงานที่ตรงกับตัวกรองหรือคำค้นหานี้'}
          </p>
        </div>
      `;
    }

    const todayYmd = this._todayYmd();
    const tomorrowYmd = this._offsetYmd(1);

    return filtered.map(it => {
      // โหมดแก้ไขด่วนในบรรทัด (Inline Edit)
      if (!isImp && this._editingTaskId && this._editingTaskId === it.id) {
        const curPrio = this._editDraftPriority || it.priority || 'normal';
        const curDue = this._editDraftDueDate != null ? this._editDraftDueDate : (it.dueDate || '');

        return `
          <div class="nx-cl-inline-editor" data-cl-editor="${esc(it.id)}">
            <input
              type="text"
              id="clEditInput"
              class="nx-clean-input"
              value="${esc(it.text)}"
              placeholder="แก้ไขชื่องาน..."
              autocomplete="off"
            />
            <div class="nx-cl-edit-bar">
              <div class="nx-cl-edit-group" aria-label="ระดับความสำคัญ">
                <button type="button" class="nx-cl-chip ${curPrio === 'normal' ? 'active' : ''}" data-cl-edit-prio="normal">ทั่วไป</button>
                <button type="button" class="nx-cl-chip chip-high ${curPrio === 'high' ? 'active' : ''}" data-cl-edit-prio="high">สำคัญ</button>
                <button type="button" class="nx-cl-chip chip-urgent ${curPrio === 'urgent' ? 'active' : ''}" data-cl-edit-prio="urgent">ด่วนมาก</button>
              </div>
              <div class="nx-cl-edit-group" aria-label="วันครบกำหนด">
                <button type="button" class="nx-cl-chip ${curDue === todayYmd ? 'active' : ''}" data-cl-edit-due="${todayYmd}">วันนี้</button>
                <button type="button" class="nx-cl-chip ${curDue === tomorrowYmd ? 'active' : ''}" data-cl-edit-due="${tomorrowYmd}">พรุ่งนี้</button>
                <input type="date" id="clEditDate" class="nx-cl-date-input" value="${esc(curDue)}" title="เลือกวันส่ง" />
                ${curDue ? `<button type="button" class="nx-cl-chip" data-cl-edit-due="" title="ล้างวันส่ง">ไม่ระบุ</button>` : ''}
              </div>
            </div>
            <div class="nx-cl-edit-actions">
              <button type="button" id="btnClEditCancel" class="btn btn-ghost btn-sm">ยกเลิก</button>
              <button type="button" id="btnClEditSave" class="btn btn-primary btn-sm">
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
            <input type="checkbox" class="nx-cl-native-chk" data-cl-toggle="${esc(it.id)}" ${it.done ? 'checked' : ''} ${isImp ? 'disabled' : ''} />
            <span class="nx-cl-check" aria-hidden="true">
              <i data-lucide="check"></i>
            </span>
          </label>

          <button
            type="button"
            class="nx-cl-prio-btn prio-${prio}"
            data-cl-prio="${esc(it.id)}"
            title="ความสำคัญ: ${esc(prioLabel)} (แตะเพื่อสลับระดับ)"
            aria-label="สลับระดับความสำคัญ"
            ${isImp ? 'disabled' : ''}
          ></button>

          <div class="nx-cl-main" ${!isImp ? `data-cl-dbl-edit="${esc(it.id)}" title="ดับเบิลคลิกเพื่อแก้ไขด่วน"` : ''}>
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
              <button type="button" class="nx-row-act-btn" data-cl-edit="${esc(it.id)}" title="แก้ไขงาน / ตั้งวันส่ง" aria-label="แก้ไขงาน">
                <i data-lucide="pencil"></i>
              </button>
            ` : ''}
            ${canCalendar && !isImp ? `
              <button type="button" class="nx-row-act-btn act-cal" data-cl-cal="${esc(it.id)}" title="โยนงานเข้า Google Calendar" aria-label="เพิ่มเข้าปฏิทิน">
                <i data-lucide="calendar-plus"></i>
              </button>
            ` : ''}
            ${!isImp ? `
              <button type="button" class="nx-row-del-btn" data-cl-del="${esc(it.id)}" title="ลบรายการนี้" aria-label="ลบรายการนี้">
                <i data-lucide="trash-2"></i>
              </button>
            ` : ''}
          </div>
        </div>
      `;
    }).join('');
  },

  _bindChecklistEvents(container) {
    const form = container.querySelector('#clAddForm');
    const inputEl = container.querySelector('#clNewInput');
    const newDueInput = container.querySelector('#clNewDueDate');
    const searchInput = container.querySelector('#clSearchInput');
    const btnClearDone = container.querySelector('#btnClClearDone');
    const btnCopyLine = container.querySelector('#btnClCopyLine');
    const listWrap = container.querySelector('#clListWrap');

    if (btnCopyLine) {
      btnCopyLine.addEventListener('click', () => this._copyChecklistLineSummary());
    }

    if (form) {
      form.addEventListener('submit', (e) => {
        e.preventDefault();
        this._handleAddChecklistItem();
      });
    }

    // ชิปเลือกระดับความสำคัญสำหรับงานใหม่
    container.querySelectorAll('[data-cl-new-prio]').forEach(btn => {
      btn.addEventListener('click', () => {
        this._newTaskPriority = btn.getAttribute('data-cl-new-prio') || 'normal';
        container.querySelectorAll('[data-cl-new-prio]').forEach(b => {
          b.classList.toggle('active', b.getAttribute('data-cl-new-prio') === this._newTaskPriority);
        });
      });
    });

    // ชิปเลือกวันครบกำหนดสำหรับงานใหม่
    const syncNewDuePills = () => {
      if (newDueInput) newDueInput.value = this._newTaskDueDate || '';
      container.querySelectorAll('[data-cl-new-due]').forEach(b => {
        b.classList.toggle('active', b.getAttribute('data-cl-new-due') === (this._newTaskDueDate || ''));
      });
    };

    container.querySelectorAll('[data-cl-new-due]').forEach(btn => {
      btn.addEventListener('click', () => {
        this._newTaskDueDate = btn.getAttribute('data-cl-new-due') || '';
        syncNewDuePills();
      });
    });

    if (newDueInput) {
      newDueInput.addEventListener('change', () => {
        this._newTaskDueDate = newDueInput.value || '';
        syncNewDuePills();
      });
    }

    if (searchInput) {
      searchInput.addEventListener('input', (e) => {
        this._checklistSearch = String(e.target.value || '');
        this._updateChecklistDom();
      });
    }

    container.querySelectorAll('#clFilterTabs [data-cl-filter]').forEach(btn => {
      btn.addEventListener('click', () => {
        this._checklistFilter = btn.getAttribute('data-cl-filter') || 'all';
        container.querySelectorAll('#clFilterTabs [data-cl-filter]').forEach(b => {
          b.classList.toggle('active', b.getAttribute('data-cl-filter') === this._checklistFilter);
        });
        this._updateChecklistDom();
      });
    });

    if (btnClearDone) {
      btnClearDone.addEventListener('click', () => {
        const prev = [...this._getChecklist()];
        const doneCnt = prev.filter(x => x.done).length;
        if (doneCnt === 0) return;
        this._editingTaskId = '';
        this._saveChecklist(prev.filter(x => !x.done));
        this._showUndoToast(`ล้างงานที่เสร็จแล้ว ${doneCnt} รายการ`, prev);
      });
    }

    if (listWrap) {
      listWrap.addEventListener('change', (e) => {
        const chk = e.target.closest('[data-cl-toggle]');
        if (chk) {
          const id = chk.getAttribute('data-cl-toggle');
          const list = this._getChecklist().map(it => it.id === id ? { ...it, done: chk.checked, updatedAt: new Date().toISOString() } : it);
          this._haptic();
          this._saveChecklist(list);
          return;
        }

        const dateInp = e.target.closest('#clEditDate');
        if (dateInp) {
          this._editDraftDueDate = dateInp.value || '';
          listWrap.querySelectorAll('[data-cl-edit-due]').forEach(b => {
            b.classList.toggle('active', b.getAttribute('data-cl-edit-due') === this._editDraftDueDate);
          });
        }
      });

      listWrap.addEventListener('dblclick', (e) => {
        const dbl = e.target.closest('[data-cl-dbl-edit]');
        if (!dbl) return;
        this._startInlineEditTask(dbl.getAttribute('data-cl-dbl-edit'));
      });

      listWrap.addEventListener('keydown', (e) => {
        if (e.target && e.target.id === 'clEditInput') {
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
        // 1. สลับระดับความสำคัญใน 1 คลิก
        const prioBtn = e.target.closest('[data-cl-prio]');
        if (prioBtn) {
          const id = prioBtn.getAttribute('data-cl-prio');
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

        // 2. เปิดแก้ด่วนในบรรทัด
        const editBtn = e.target.closest('[data-cl-edit]');
        if (editBtn) {
          this._startInlineEditTask(editBtn.getAttribute('data-cl-edit'));
          return;
        }

        // 3. เลือกความสำคัญในโหมดแก้ไข
        const editPrioBtn = e.target.closest('[data-cl-edit-prio]');
        if (editPrioBtn) {
          this._editDraftPriority = editPrioBtn.getAttribute('data-cl-edit-prio') || 'normal';
          listWrap.querySelectorAll('[data-cl-edit-prio]').forEach(b => {
            b.classList.toggle('active', b.getAttribute('data-cl-edit-prio') === this._editDraftPriority);
          });
          return;
        }

        // 4. เลือกวันครบกำหนดในโหมดแก้ไข
        const editDueBtn = e.target.closest('[data-cl-edit-due]');
        if (editDueBtn) {
          this._editDraftDueDate = editDueBtn.getAttribute('data-cl-edit-due') || '';
          const dateInp = document.getElementById('clEditDate');
          if (dateInp) dateInp.value = this._editDraftDueDate;
          listWrap.querySelectorAll('[data-cl-edit-due]').forEach(b => {
            b.classList.toggle('active', b.getAttribute('data-cl-edit-due') === this._editDraftDueDate);
          });
          return;
        }

        // 5. บันทึก / ยกเลิกการแก้ไข
        if (e.target.closest('#btnClEditSave')) {
          this._commitInlineEditTask();
          return;
        }
        if (e.target.closest('#btnClEditCancel')) {
          this._cancelInlineEditTask();
          return;
        }

        // 6. โยนงานเข้า Google Calendar
        const calBtn = e.target.closest('[data-cl-cal]');
        if (calBtn) {
          const id = calBtn.getAttribute('data-cl-cal');
          const task = this._getChecklist().find(x => x.id === id);
          if (task) this._pushTaskToCalendar(task);
          return;
        }

        // 7. ลบรายการพร้อม Undo Toast
        const delBtn = e.target.closest('[data-cl-del]');
        if (delBtn) {
          const id = delBtn.getAttribute('data-cl-del');
          const prev = [...this._getChecklist()];
          const target = prev.find(x => x.id === id);
          if (!target) return;
          if (this._editingTaskId === id) this._editingTaskId = '';
          this._saveChecklist(prev.filter(x => x.id !== id));
          this._showUndoToast(`ลบ "${target.text.slice(0, 28)}${target.text.length > 28 ? '…' : ''}" แล้ว`, prev);
        }
      });
    }

    if (inputEl) {
      inputEl.addEventListener('keydown', (e) => {
        if (e.key === 'Escape') inputEl.value = '';
      });
    }
  },

  _handleAddChecklistItem() {
    const inputEl = document.getElementById('clNewInput');
    if (!inputEl) return;

    const raw = String(inputEl.value || '').trim();
    if (!raw) {
      NEXUS.UI.toast('กรุณาพิมพ์รายการงานที่ต้องทำก่อนกดเพิ่ม', 'warning');
      inputEl.focus();
      return;
    }

    const task = this._createTaskFromInput(raw, this._newTaskPriority, this._newTaskDueDate);
    const list = [...this._getChecklist()];
    list.unshift(task);

    inputEl.value = '';
    inputEl.focus();

    if (this._checklistFilter === 'done') {
      this._checklistFilter = 'all';
      document.querySelectorAll('#clFilterTabs [data-cl-filter]').forEach(b => {
        b.classList.toggle('active', b.getAttribute('data-cl-filter') === 'all');
      });
    }

    this._haptic();
    this._saveChecklist(list);
  },

  _createTaskFromInput(rawInput, defaultPriority = 'normal', defaultDueDate = '') {
    let text = String(rawInput || '').trim();
    let priority = defaultPriority || 'normal';
    let dueDate = defaultDueDate || '';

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
      id: 'cl_' + Date.now() + '_' + Math.floor(Math.random() * 1000),
      text,
      done: false,
      priority,
      dueDate,
      createdAt: new Date().toISOString()
    };
  },

  _startInlineEditTask(taskId) {
    if (!taskId || (NEXUS.AUTH && NEXUS.AUTH.isImpersonating())) return;
    const item = this._getChecklist().find(x => x.id === taskId);
    if (!item) return;
    this._editingTaskId = taskId;
    this._editDraftPriority = item.priority || 'normal';
    this._editDraftDueDate = item.dueDate || '';
    this._updateChecklistDom();

    setTimeout(() => {
      const inp = document.getElementById('clEditInput');
      if (inp) {
        inp.focus();
        inp.setSelectionRange(inp.value.length, inp.value.length);
      }
    }, 20);
  },

  _cancelInlineEditTask() {
    this._editingTaskId = '';
    this._updateChecklistDom();
  },

  _commitInlineEditTask() {
    const id = this._editingTaskId;
    const inp = document.getElementById('clEditInput');
    const dateInp = document.getElementById('clEditDate');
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
      return {
        ...it,
        text: nextText,
        priority: nextPrio,
        dueDate: nextDue,
        updatedAt: new Date().toISOString()
      };
    });

    this._editingTaskId = '';
    this._haptic();
    this._saveChecklist(list);
    NEXUS.UI.toast('อัปเดตรายการงานแล้ว', 'success');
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
      this._updateChecklistDom();
      return;
    }

    const normalized = (Array.isArray(nextList) ? nextList : []).map(x => this._normalizeTask(x));
    if (!NEXUS.STATE.settings) NEXUS.STATE.settings = {};
    NEXUS.STATE.settings.checklist = normalized;
    this._saveLocalCache('checklist', normalized);
    if (NEXUS.APP && typeof NEXUS.APP.saveLocalCache === 'function') NEXUS.APP.saveLocalCache();
    if (NEXUS.APP && typeof NEXUS.APP.updateGlobalNotifBadge === 'function') NEXUS.APP.updateGlobalNotifBadge();

    this._isSavingChecklist = true;
    this._updateChecklistDom();

    try {
      await NEXUS.API.call('personal_settings_save', { key: 'checklist', value: normalized });
      this._isSavingChecklist = false;
      const syncLbl = document.getElementById('clSyncLabel');
      if (syncLbl) syncLbl.textContent = 'บันทึกขึ้น Google Sheets แล้ว';
    } catch (err) {
      this._isSavingChecklist = false;
      const syncLbl = document.getElementById('clSyncLabel');
      if (syncLbl) syncLbl.textContent = 'บันทึกไว้ในเครื่องชั่วคราว (ซิงก์ Sheets ไม่สำเร็จ)';
      NEXUS.UI.toast(err.message || 'ซิงก์ Checklist ขึ้น Google Sheets ไม่สำเร็จ', 'warning');
    }
  },

  _updateChecklistDom() {
    const items = this._getChecklist();
    const total = items.length;
    const doneCount = items.filter(x => x.done).length;
    const pendingCount = total - doneCount;
    const urgentCount = items.filter(x => !x.done && x.priority === 'urgent').length;
    const dueCount = items.filter(x => !x.done && this._isDueTodayOrOverdue(x.dueDate)).length;
    const percent = total > 0 ? Math.round((doneCount / total) * 100) : 0;
    const isImp = NEXUS.AUTH && NEXUS.AUTH.isImpersonating();

    const badge = document.getElementById('clStatusBadge');
    if (badge) {
      badge.textContent = `ค้าง ${pendingCount} / ${total}`;
      badge.className = `badge ${pendingCount === 0 && total > 0 ? 'badge-success' : 'badge-gold'}`;
    }

    const syncLbl = document.getElementById('clSyncLabel');
    if (syncLbl && this._isSavingChecklist) syncLbl.textContent = 'กำลังบันทึกลง Google Sheets...';

    const pctLbl = document.getElementById('clPercentLabel');
    if (pctLbl) pctLbl.textContent = `${percent}%`;

    const bar = document.getElementById('clProgressBar');
    if (bar) bar.style.width = `${percent}%`;

    const tabLabels = {
      all: `ทั้งหมด (${total})`,
      pending: `ค้างทำ (${pendingCount})`,
      urgent: `ด่วนมาก (${urgentCount})`,
      due: `วันนี้/เลยกำหนด (${dueCount})`,
      done: `เสร็จแล้ว (${doneCount})`
    };
    document.querySelectorAll('#clFilterTabs [data-cl-filter]').forEach(btn => {
      const k = btn.getAttribute('data-cl-filter');
      if (tabLabels[k]) btn.textContent = tabLabels[k];
    });

    const btnClearDone = document.getElementById('btnClClearDone');
    const doneNum = document.getElementById('clDoneCountNum');
    if (btnClearDone) btnClearDone.classList.toggle('hidden', doneCount === 0 || isImp);
    if (doneNum) doneNum.textContent = String(doneCount);

    const listWrap = document.getElementById('clListWrap');
    if (listWrap) {
      listWrap.innerHTML = this._renderChecklistItemsHtml();
      if (window.lucide) window.lucide.createIcons({ nodes: [listWrap] });
    }
  },

  _normalizeTask(raw) {
    if (!raw || typeof raw !== 'object') {
      return { id: 'cl_' + Date.now(), text: String(raw || ''), done: false, priority: 'normal', dueDate: '', createdAt: '' };
    }
    const p = raw.priority === 'urgent' || raw.priority === 'high' ? raw.priority : 'normal';
    const d = /^\d{4}-\d{2}-\d{2}/.test(String(raw.dueDate || '')) ? String(raw.dueDate).slice(0, 10) : '';
    return Object.assign({}, raw, {
      id: String(raw.id || ('cl_' + Date.now() + '_' + Math.random().toString(36).slice(2, 6))),
      text: String(raw.text || ''),
      done: Boolean(raw.done),
      priority: p,
      dueDate: d
    });
  },

  _sortChecklistItems(items) {
    const rankOf = (p) => (this.PRIORITY_META[p] ? this.PRIORITY_META[p].rank : 2);
    return [...items].sort((a, b) => {
      if (Boolean(a.done) !== Boolean(b.done)) return a.done ? 1 : -1;
      const ra = rankOf(a.priority);
      const rb = rankOf(b.priority);
      if (ra !== rb) return ra - rb;
      if (a.dueDate && b.dueDate && a.dueDate !== b.dueDate) return a.dueDate.localeCompare(b.dueDate);
      if (Boolean(a.dueDate) !== Boolean(b.dueDate)) return a.dueDate ? -1 : 1;
      return String(b.createdAt || '').localeCompare(String(a.createdAt || ''));
    });
  },

  _isDueTodayOrOverdue(dueYmd) {
    const m = String(dueYmd || '').match(/^(\d{4})-(\d{2})-(\d{2})$/);
    if (!m) return false;
    return dueYmd <= this._todayYmd();
  },

  _getTaskDueBadge(dueYmd, isDone) {
    const m = String(dueYmd || '').match(/^(\d{4})-(\d{2})-(\d{2})$/);
    if (!m) return null;
    const target = new Date(Number(m[1]), Number(m[2]) - 1, Number(m[3]));
    const now = new Date();
    const today = new Date(now.getFullYear(), now.getMonth(), now.getDate());
    const diff = Math.round((target.getTime() - today.getTime()) / 86400000);
    const shortLabel = `${target.getDate()} ${this.TH_MONTHS_SHORT[target.getMonth()]}`;

    if (isDone) return { label: shortLabel, cls: 'pill-due-muted' };
    if (diff < 0) return { label: `เลยกำหนด ${Math.abs(diff)} วัน`, cls: 'pill-overdue' };
    if (diff === 0) return { label: 'วันนี้', cls: 'pill-today' };
    if (diff === 1) return { label: 'พรุ่งนี้', cls: 'pill-soon' };
    return { label: shortLabel, cls: 'pill-due-muted' };
  },

  /* ==================== 5. หน้ามินิทูล 3-in-1 (วันที่ พ.ศ. • คลิปบอร์ดข้ามเครื่อง • แก้แป้นพิมพ์) ==================== */

  _renderMiniUtilsPage(host) {
    host.innerHTML = `
      <div class="card" style="padding:12px 14px;margin-bottom:16px;">
        <div class="tabs-bar" id="muSubTabs" style="width:100%;justify-content:flex-start;flex-wrap:wrap;">
          <button type="button" class="tab-btn ${this._miniTab === 'date' ? 'active' : ''}" data-mu-tab="date">
            <i data-lucide="calendar-clock"></i> วันที่ &amp; คำนวณวันทำการ พ.ศ.
          </button>
          <button type="button" class="tab-btn ${this._miniTab === 'scratchpad' ? 'active' : ''}" data-mu-tab="scratchpad">
            <i data-lucide="clipboard-paste"></i> คลิปบอร์ดข้ามเครื่อง (คอม ↔ มือถือ)
          </button>
          <button type="button" class="tab-btn ${this._miniTab === 'keyboard' ? 'active' : ''}" data-mu-tab="keyboard">
            <i data-lucide="keyboard"></i> แก้พิมพ์ลืมเปลี่ยนภาษา
          </button>
        </div>
      </div>

      <div id="muTabBody"></div>
    `;

    host.querySelectorAll('#muSubTabs [data-mu-tab]').forEach(btn => {
      btn.addEventListener('click', () => {
        this._miniTab = btn.getAttribute('data-mu-tab') || 'date';
        host.querySelectorAll('#muSubTabs [data-mu-tab]').forEach(b => {
          b.classList.toggle('active', b.getAttribute('data-mu-tab') === this._miniTab);
        });
        this._renderMiniTabBody();
      });
    });

    this._renderMiniTabBody();
  },

  _renderMiniTabBody() {
    const body = document.getElementById('muTabBody');
    if (!body) return;

    if (this._miniTab === 'date') {
      this._renderDateMiniTool(body);
    } else if (this._miniTab === 'scratchpad') {
      this._renderScratchpadMiniTool(body);
    } else {
      this._renderKeyboardMiniTool(body);
    }

    if (window.lucide) window.lucide.createIcons({ nodes: [body] });
  },

  /* ---------- 5.1 มินิทูลวันที่ & คำนวณวันทำการ พ.ศ. ---------- */

  _renderDateMiniTool(body) {
    const esc = NEXUS.UI.escapeHtml;
    const now = new Date();
    const todayIso = this._toLocalIsoDate(now);
    const fullTH = this._formatFullThaiDate(now);
    const shortTH = this._formatShortThaiDate(now);
    const thaiDigitsFull = this._toThaiDigits(fullTH);
    const beCode = `${now.getFullYear() + 543}${String(now.getMonth() + 1).padStart(2, '0')}${String(now.getDate()).padStart(2, '0')}`;

    const plus7 = new Date(now.getFullYear(), now.getMonth(), now.getDate() + 7);
    const plus7Iso = this._toLocalIsoDate(plus7);

    body.innerHTML = `
      <div style="display:flex;flex-direction:column;gap:16px;">
        <section class="card" style="border-left:4px solid var(--gold-500);">
          <div class="section-header" style="margin-bottom:10px;">
            <div class="section-title" style="font-size:1rem;">
              <i data-lucide="calendar-days"></i>
              <span>วันที่วันนี้ (คัดลอกด่วน 1 คลิก)</span>
            </div>
            <span class="badge badge-gold">พ.ศ. ${now.getFullYear() + 543}</span>
          </div>

          <div style="display:grid;grid-template-columns:repeat(auto-fit,minmax(210px,1fr));gap:10px;">
            <button type="button" class="card-interactive" data-mu-copy="${esc(fullTH)}" style="text-align:left;padding:12px;border:1px solid var(--border-color);border-radius:var(--radius-sm);background:var(--bg-subtle);">
              <div class="text-xs text-muted">แบบเต็ม (เลขอารบิก)</div>
              <div style="font-weight:600;font-size:0.94rem;margin-top:3px;">${esc(fullTH)}</div>
            </button>

            <button type="button" class="card-interactive" data-mu-copy="${esc(thaiDigitsFull)}" style="text-align:left;padding:12px;border:1px solid var(--border-color);border-radius:var(--radius-sm);background:var(--bg-subtle);">
              <div class="text-xs text-muted">แบบหนังสือราชการ (เลขไทย)</div>
              <div class="font-doc" style="font-weight:700;font-size:1rem;margin-top:3px;">${esc(thaiDigitsFull)}</div>
            </button>

            <button type="button" class="card-interactive" data-mu-copy="${esc(shortTH)}" style="text-align:left;padding:12px;border:1px solid var(--border-color);border-radius:var(--radius-sm);background:var(--bg-subtle);">
              <div class="text-xs text-muted">แบบย่อ</div>
              <div style="font-weight:600;font-size:0.94rem;margin-top:3px;">${esc(shortTH)}</div>
            </button>

            <button type="button" class="card-interactive" data-mu-copy="${esc(beCode)}" style="text-align:left;padding:12px;border:1px solid var(--border-color);border-radius:var(--radius-sm);background:var(--bg-subtle);">
              <div class="text-xs text-muted">รหัสตั้งชื่อไฟล์ (ปปปปดดวว พ.ศ.)</div>
              <div style="font-weight:600;font-size:0.94rem;margin-top:3px;"><code>${esc(beCode)}</code></div>
            </button>
          </div>
        </section>

        <div class="tools-grid">
          <section class="card" style="display:flex;flex-direction:column;gap:12px;">
            <div class="section-title" style="font-size:1rem;">
              <i data-lucide="calendar-plus"></i>
              <span>คำนวณวันครบกำหนด (บวก/ลบวัน)</span>
            </div>

            <div class="form-row">
              <div class="form-group">
                <label for="muStartDate">วันเริ่มต้น</label>
                <input type="date" id="muStartDate" value="${todayIso}" />
              </div>
              <div class="form-group">
                <label for="muOffsetDays">จำนวนวัน (+ เพิ่ม / - ย้อนหลัง)</label>
                <input type="number" id="muOffsetDays" value="7" />
              </div>
            </div>

            <div style="display:flex;flex-wrap:wrap;gap:8px;">
              <button type="button" class="btn btn-outline btn-sm" data-mu-quick-days="3">+3 วัน</button>
              <button type="button" class="btn btn-outline btn-sm" data-mu-quick-days="5">+5 วัน</button>
              <button type="button" class="btn btn-outline btn-sm" data-mu-quick-days="7">+7 วัน</button>
              <button type="button" class="btn btn-outline btn-sm" data-mu-quick-days="15">+15 วัน</button>
              <button type="button" class="btn btn-outline btn-sm" data-mu-quick-days="30">+30 วัน</button>
            </div>

            <div style="display:flex;flex-wrap:wrap;gap:8px;">
              <label class="check-chip">
                <input type="checkbox" id="muWorkdaysOnly" checked />
                <span>นับเฉพาะวันทำการ (ข้าม ส.-อา.)</span>
              </label>
              <label class="check-chip">
                <input type="checkbox" id="muSkipHolidays" checked />
                <span>ข้ามวันหยุดราชการประจำปี</span>
              </label>
            </div>

            <div id="muDeadlineResult" style="padding:14px;border-radius:var(--radius-md);background:var(--navy-50);border:1px solid var(--border-strong);margin-top:auto;"></div>
          </section>

          <section class="card" style="display:flex;flex-direction:column;gap:12px;">
            <div class="section-title" style="font-size:1rem;">
              <i data-lucide="hourglass"></i>
              <span>นับระยะเวลา / นับถอยหลังเดดไลน์</span>
            </div>

            <div class="form-row">
              <div class="form-group">
                <label for="muDiffStart">ตั้งแต่วันที่</label>
                <input type="date" id="muDiffStart" value="${todayIso}" />
              </div>
              <div class="form-group">
                <label for="muDiffEnd">ถึงวันที่</label>
                <input type="date" id="muDiffEnd" value="${plus7Iso}" />
              </div>
            </div>

            <div id="muDiffResult" style="padding:14px;border-radius:var(--radius-md);background:var(--bg-subtle);border:1px solid var(--border-color);margin-top:auto;"></div>
          </section>
        </div>
      </div>
    `;

    body.querySelectorAll('[data-mu-copy]').forEach(btn => {
      btn.addEventListener('click', () => {
        NEXUS.UI.copyText(btn.getAttribute('data-mu-copy'), 'คัดลอกวันที่แล้ว');
      });
    });

    const startEl = body.querySelector('#muStartDate');
    const daysEl = body.querySelector('#muOffsetDays');
    const workOnlyEl = body.querySelector('#muWorkdaysOnly');
    const skipHolEl = body.querySelector('#muSkipHolidays');
    const deadlineBox = body.querySelector('#muDeadlineResult');

    const updateDeadline = () => {
      if (!startEl || !daysEl || !deadlineBox) return;
      const base = this._parseLocalIsoDate(startEl.value);
      const offset = parseInt(daysEl.value || '0', 10) || 0;
      const workOnly = Boolean(workOnlyEl && workOnlyEl.checked);
      const skipHol = Boolean(skipHolEl && skipHolEl.checked);

      if (!base) {
        deadlineBox.innerHTML = `<span class="text-xs text-muted">กรุณาเลือกวันเริ่มต้น</span>`;
        return;
      }

      const target = this._calculateTargetDate(base, offset, workOnly, skipHol);
      const targetFull = this._formatFullThaiDate(target);
      const targetThaiNum = this._toThaiDigits(targetFull);
      const calDiff = Math.round((target.getTime() - base.getTime()) / 86400000);

      deadlineBox.innerHTML = `
        <div class="text-xs text-muted">วันครบกำหนดที่คำนวณได้ (${workOnly ? 'นับเฉพาะวันทำการ' : 'นับตามปฏิทิน'}):</div>
        <div style="font-family:var(--font-heading);font-weight:700;font-size:1.08rem;color:var(--navy-900);margin:4px 0;">
          ${esc(targetFull)}
        </div>
        <div class="text-xs text-muted" style="margin-bottom:8px;">
          รวมระยะห่างตามปฏิทิน <strong>${Math.abs(calDiff)} วัน</strong> ${calDiff >= 0 ? 'ถัดไป' : 'ย้อนหลัง'}
        </div>
        <div style="display:flex;gap:6px;flex-wrap:wrap;">
          <button type="button" class="btn btn-outline btn-sm" id="btnMuCopyTarget">คัดลอกวันที่</button>
          <button type="button" class="btn btn-outline btn-sm" id="btnMuCopyTargetThai">คัดลอก (เลขไทย)</button>
        </div>
      `;

      const b1 = deadlineBox.querySelector('#btnMuCopyTarget');
      const b2 = deadlineBox.querySelector('#btnMuCopyTargetThai');
      if (b1) b1.addEventListener('click', () => NEXUS.UI.copyText(targetFull, 'คัดลอกวันครบกำหนดแล้ว'));
      if (b2) b2.addEventListener('click', () => NEXUS.UI.copyText(targetThaiNum, 'คัดลอกวันครบกำหนด (เลขไทย) แล้ว'));
    };

    [startEl, daysEl, workOnlyEl, skipHolEl].forEach(el => {
      if (el) el.addEventListener('input', updateDeadline);
      if (el) el.addEventListener('change', updateDeadline);
    });

    body.querySelectorAll('[data-mu-quick-days]').forEach(btn => {
      btn.addEventListener('click', () => {
        if (daysEl) {
          daysEl.value = btn.getAttribute('data-mu-quick-days');
          updateDeadline();
        }
      });
    });

    const diffStartEl = body.querySelector('#muDiffStart');
    const diffEndEl = body.querySelector('#muDiffEnd');
    const diffBox = body.querySelector('#muDiffResult');

    const updateDiff = () => {
      if (!diffStartEl || !diffEndEl || !diffBox) return;
      const d1 = this._parseLocalIsoDate(diffStartEl.value);
      const d2 = this._parseLocalIsoDate(diffEndEl.value);
      if (!d1 || !d2) {
        diffBox.innerHTML = `<span class="text-xs text-muted">กรุณาเลือกวันที่ทั้ง 2 ช่อง</span>`;
        return;
      }

      const rawDays = Math.round((d2.getTime() - d1.getTime()) / 86400000);
      const absDays = Math.abs(rawDays);
      const weeks = Math.floor(absDays / 7);
      const remDays = absDays % 7;
      const workDays = this._countWorkdaysBetween(d1, d2, true);

      diffBox.innerHTML = `
        <div style="display:grid;grid-template-columns:repeat(2,minmax(0,1fr));gap:10px;margin-bottom:8px;">
          <div style="padding:10px;border-radius:var(--radius-sm);background:var(--bg-surface);border:1px solid var(--border-color);">
            <div class="text-xs text-muted">รวมวันปฏิทิน</div>
            <div style="font-family:var(--font-heading);font-weight:700;font-size:1.25rem;color:var(--navy-900);">${absDays} วัน</div>
            <div class="text-xs text-muted">${weeks > 0 ? `(${weeks} สัปดาห์ ${remDays} วัน)` : (rawDays < 0 ? 'เลยกำหนดแล้ว' : 'นับจากวันเริ่ม')}</div>
          </div>
          <div style="padding:10px;border-radius:var(--radius-sm);background:var(--bg-surface);border:1px solid var(--border-color);">
            <div class="text-xs text-muted">วันทำการ (ไม่รวมหยุด)</div>
            <div style="font-family:var(--font-heading);font-weight:700;font-size:1.25rem;color:var(--gold-600);">${workDays} วันทำการ</div>
            <div class="text-xs text-muted">จันทร์–ศุกร์ หักวันหยุดคงที่</div>
          </div>
        </div>
        <div class="text-xs text-muted">
          ${rawDays === 0 ? 'เป็นวันเดียวกัน' : (rawDays > 0 ? 'นับไปข้างหน้า ' + absDays + ' วัน (รวมวันเริ่มและวันจบ = ' + (absDays + 1) + ' วัน)' : 'ผ่านเลยมาแล้ว ' + absDays + ' วัน')}
        </div>
      `;
    };

    [diffStartEl, diffEndEl].forEach(el => {
      if (el) el.addEventListener('change', updateDiff);
    });

    updateDeadline();
    updateDiff();
  },

  /* ---------- 5.2 มินิทูลคลิปบอร์ดข้ามเครื่อง (Cloud Scratchpad) ---------- */

  _renderScratchpadMiniTool(body) {
    const esc = NEXUS.UI.escapeHtml;
    const savedText = this._getScratchpad();
    const canNotes = NEXUS.RBAC.canAccessApp('notes') && NEXUS.MOD_NOTES;

    body.innerHTML = `
      <section class="card" style="display:flex;flex-direction:column;gap:12px;">
        <div class="section-header" style="margin-bottom:0;">
          <div class="section-title" style="font-size:1rem;">
            <i data-lucide="clipboard-paste"></i>
            <span>คลิปบอร์ดข้ามเครื่อง (คอม ↔ มือถือ)</span>
          </div>
          <span class="badge badge-info" id="muPadStatus">
            ${this._isSavingScratchpad ? 'กำลังซิงก์...' : 'ซิงก์ผ่าน Google Sheets'}
          </span>
        </div>

        <p class="text-xs text-muted">
          วางข้อความ ลิงก์ หรือโค้ดชั่วคราวแล้วกด <strong>บันทึกขึ้นคลาวด์</strong> เพื่อไปกดคัดลอกต่อบนอีกเครื่องได้ทันทีโดยไม่ต้องส่งแชตหาตัวเอง
        </p>

        <textarea
          id="muPadTextarea"
          class="font-doc"
          rows="10"
          style="font-size:1.02rem;line-height:1.65;"
          placeholder="วางข้อความ ลิงก์ หรือข้อมูลที่ต้องการโยนข้ามเครื่องที่นี่... (กด Ctrl+S เพื่อบันทึกขึ้นคลาวด์)"
        >${esc(savedText)}</textarea>

        <div style="display:flex;align-items:center;justify-content:space-between;flex-wrap:wrap;gap:8px;">
          <div style="display:flex;gap:8px;flex-wrap:wrap;">
            <button type="button" id="btnMuPadSyncDown" class="btn btn-outline btn-sm">
              <i data-lucide="refresh-cw"></i> ดึงล่าสุดจากคลาวด์
            </button>
            <button type="button" id="btnMuPadClear" class="btn btn-ghost btn-sm" style="color:var(--danger);">
              <i data-lucide="eraser"></i> ล้างข้อความ
            </button>
          </div>

          <div style="display:flex;gap:8px;flex-wrap:wrap;">
            ${canNotes ? `
              <button type="button" id="btnMuPadToNote" class="btn btn-outline btn-sm">
                <i data-lucide="notebook-pen"></i> ส่งไปสมุดโน้ต
              </button>
            ` : ''}
            <button type="button" id="btnMuPadCopy" class="btn btn-gold btn-sm">
              <i data-lucide="copy"></i> คัดลอกทั้งหมด
            </button>
            <button type="button" id="btnMuPadSave" class="btn btn-primary btn-sm">
              <i data-lucide="cloud-upload"></i> บันทึกขึ้นคลาวด์
            </button>
          </div>
        </div>
      </section>
    `;

    const ta = body.querySelector('#muPadTextarea');
    const statusEl = body.querySelector('#muPadStatus');

    const savePad = async () => {
      if (!ta) return;
      const val = ta.value;
      if (!NEXUS.STATE.settings) NEXUS.STATE.settings = {};
      NEXUS.STATE.settings.scratchpad = val;
      this._saveLocalCache('scratchpad', val);

      if (NEXUS.AUTH && NEXUS.AUTH.isImpersonating()) {
        return NEXUS.UI.toast('อยู่ในโหมดจำลองมุมมอง ไม่สามารถบันทึกขึ้นคลาวด์ได้', 'error');
      }

      try {
        this._isSavingScratchpad = true;
        if (statusEl) statusEl.textContent = 'กำลังบันทึกขึ้นคลาวด์...';
        await NEXUS.API.call('personal_settings_save', { key: 'scratchpad', value: val });
        if (NEXUS.APP && typeof NEXUS.APP.saveLocalCache === 'function') NEXUS.APP.saveLocalCache();
        if (statusEl) statusEl.textContent = 'ซิงก์ล่าสุดแล้ว (' + new Date().toLocaleTimeString('th-TH', { hour: '2-digit', minute: '2-digit' }) + ' น.)';
        NEXUS.UI.toast('บันทึกคลิปบอร์ดข้ามเครื่องเรียบร้อย', 'success');
      } catch (err) {
        if (statusEl) statusEl.textContent = 'เก็บไว้ในเครื่อง (ซิงก์ไม่สำเร็จ)';
        NEXUS.UI.toast(err.message || 'บันทึกขึ้นคลาวด์ไม่สำเร็จ', 'error');
      } finally {
        this._isSavingScratchpad = false;
      }
    };

    if (ta) {
      ta.addEventListener('keydown', (e) => {
        if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 's') {
          e.preventDefault();
          savePad();
        }
      });
    }

    const btnSave = body.querySelector('#btnMuPadSave');
    if (btnSave) btnSave.addEventListener('click', savePad);

    const btnSyncDown = body.querySelector('#btnMuPadSyncDown');
    if (btnSyncDown) {
      btnSyncDown.addEventListener('click', async () => {
        try {
          NEXUS.UI.showLoading('กำลังดึงข้อมูลคลิปบอร์ดล่าสุด...');
          const res = await NEXUS.API.call('personal_settings_get');
          if (res && res.settings) {
            NEXUS.STATE.settings = Object.assign({}, NEXUS.STATE.settings || {}, res.settings);
            const fresh = this._getScratchpad();
            if (ta) ta.value = fresh;
            this._saveLocalCache('scratchpad', fresh);
            if (statusEl) statusEl.textContent = 'ดึงข้อมูลล่าสุดแล้ว';
            NEXUS.UI.toast('ดึงข้อมูลคลิปบอร์ดล่าสุดจาก Google Sheets แล้ว', 'success');
          }
        } catch (err) {
          NEXUS.UI.toast(err.message || 'ดึงข้อมูลไม่สำเร็จ', 'error');
        } finally {
          NEXUS.UI.hideLoading();
        }
      });
    }

    const btnCopy = body.querySelector('#btnMuPadCopy');
    if (btnCopy) {
      btnCopy.addEventListener('click', () => {
        if (!ta || !ta.value.trim()) return NEXUS.UI.toast('ไม่มีข้อความสำหรับคัดลอก', 'warning');
        NEXUS.UI.copyText(ta.value, 'คัดลอกข้อความจากคลิปบอร์ดแล้ว');
      });
    }

    const btnClear = body.querySelector('#btnMuPadClear');
    if (btnClear) {
      btnClear.addEventListener('click', () => {
        if (ta) {
          ta.value = '';
          ta.focus();
        }
      });
    }

    const btnToNote = body.querySelector('#btnMuPadToNote');
    if (btnToNote) {
      btnToNote.addEventListener('click', () => {
        const text = ta ? ta.value.trim() : '';
        if (!text) return NEXUS.UI.toast('กรุณาพิมพ์ข้อความก่อนส่งไปสมุดโน้ต', 'warning');
        NEXUS.APP.navigate('notes');
        setTimeout(() => {
          if (NEXUS.MOD_NOTES && typeof NEXUS.MOD_NOTES.openEditorModal === 'function') {
            NEXUS.MOD_NOTES.openEditorModal(null);
            const contentEl = document.getElementById('ntContent');
            if (contentEl) {
              contentEl.value = text;
              contentEl.dispatchEvent(new Event('input'));
            }
          }
        }, 80);
      });
    }
  },

  /* ---------- 5.3 มินิทูลแก้พิมพ์ลืมเปลี่ยนภาษา (ไทย ↔ อังกฤษ) ---------- */

  _renderKeyboardMiniTool(body) {
    const esc = NEXUS.UI.escapeHtml;

    body.innerHTML = `
      <section class="card" style="display:flex;flex-direction:column;gap:12px;">
        <div class="section-header" style="margin-bottom:0;">
          <div class="section-title" style="font-size:1rem;">
            <i data-lucide="keyboard"></i>
            <span>แก้พิมพ์ลืมเปลี่ยนภาษา (แป้นเกษมณี ไทย ↔ อังกฤษ)</span>
          </div>
          <span class="badge badge-navy">แปลงทันที</span>
        </div>

        <div class="form-row">
          <div class="form-group">
            <label for="muKbInput">ข้อความที่พิมพ์ผิดแป้น (เช่น l;ylfu หรือ ้ำสสน)</label>
            <textarea
              id="muKbInput"
              rows="6"
              placeholder="วางข้อความที่พิมพ์ลืมสลับภาษาที่นี่..."
            >${esc(this._kbInput)}</textarea>
          </div>

          <div class="form-group">
            <label for="muKbOutput">ผลลัพธ์หลังแปลง</label>
            <textarea
              id="muKbOutput"
              class="font-doc"
              rows="6"
              readonly
              style="background:var(--bg-subtle);font-size:1.05rem;"
              placeholder="ผลลัพธ์จะแสดงที่นี่อัตโนมัติ..."
            >${esc(this._kbOutput)}</textarea>
          </div>
        </div>

        <div style="display:flex;align-items:center;justify-content:space-between;flex-wrap:wrap;gap:8px;">
          <div style="display:flex;gap:8px;flex-wrap:wrap;">
            <button type="button" id="btnKbAuto" class="btn btn-primary btn-sm">
              <i data-lucide="wand-2"></i> สลับภาษาอัตโนมัติ
            </button>
            <button type="button" id="btnKbEnToTh" class="btn btn-outline btn-sm">
              Eng → ไทย
            </button>
            <button type="button" id="btnKbThToEn" class="btn btn-outline btn-sm">
              ไทย → Eng
            </button>
            <button type="button" id="btnKbClear" class="btn btn-ghost btn-sm" style="color:var(--danger);">
              ล้างข้อความ
            </button>
          </div>

          <button type="button" id="btnKbCopy" class="btn btn-gold btn-sm">
            <i data-lucide="copy"></i> คัดลอกผลลัพธ์
          </button>
        </div>
      </section>
    `;

    const inEl = body.querySelector('#muKbInput');
    const outEl = body.querySelector('#muKbOutput');

    const runConvert = (mode) => {
      if (!inEl || !outEl) return;
      this._kbInput = inEl.value;
      if (!this._kbInput) {
        this._kbOutput = '';
        outEl.value = '';
        return;
      }
      if (mode === 'en2th') this._kbOutput = this._convertKeyboard(this._kbInput, 'en2th');
      else if (mode === 'th2en') this._kbOutput = this._convertKeyboard(this._kbInput, 'th2en');
      else this._kbOutput = this._convertKeyboardAuto(this._kbInput);
      outEl.value = this._kbOutput;
    };

    if (inEl) inEl.addEventListener('input', () => runConvert('auto'));

    const btnAuto = body.querySelector('#btnKbAuto');
    const btnEnTh = body.querySelector('#btnKbEnToTh');
    const btnThEn = body.querySelector('#btnKbThToEn');
    const btnClear = body.querySelector('#btnKbClear');
    const btnCopy = body.querySelector('#btnKbCopy');

    if (btnAuto) btnAuto.addEventListener('click', () => runConvert('auto'));
    if (btnEnTh) btnEnTh.addEventListener('click', () => runConvert('en2th'));
    if (btnThEn) btnThEn.addEventListener('click', () => runConvert('th2en'));
    if (btnClear) {
      btnClear.addEventListener('click', () => {
        this._kbInput = '';
        this._kbOutput = '';
        if (inEl) { inEl.value = ''; inEl.focus(); }
        if (outEl) outEl.value = '';
      });
    }
    if (btnCopy) {
      btnCopy.addEventListener('click', () => {
        if (!outEl || !outEl.value.trim()) return NEXUS.UI.toast('ยังไม่มีผลลัพธ์สำหรับคัดลอก', 'warning');
        NEXUS.UI.copyText(outEl.value, 'คัดลอกข้อความที่แก้ภาษาแล้ว');
      });
    }
  },

  /* ==================== 6. Keyboard, Date & Cache Helpers ==================== */

  _getKeyboardMaps() {
    if (this._kbMaps) return this._kbMaps;

    const pairs = [
      ['`', '_'], ['1', 'ๅ'], ['2', '/'], ['3', '-'], ['4', 'ภ'], ['5', 'ถ'], ['6', 'ุ'], ['7', 'ึ'], ['8', 'ค'], ['9', 'ต'], ['0', 'จ'], ['-', 'ข'], ['=', 'ช'],
      ['~', '%'], ['!', '+'], ['@', '๑'], ['#', '๒'], ['$', '๓'], ['%', '๔'], ['^', 'ู'], ['&', '฿'], ['*', '๕'], ['(', '๖'], [')', '๗'], ['_', '๘'], ['+', '๙'],
      ['q', 'ๆ'], ['w', 'ไ'], ['e', 'ำ'], ['r', 'พ'], ['t', 'ะ'], ['y', 'ั'], ['u', 'ี'], ['i', 'ร'], ['o', 'น'], ['p', 'ย'], ['[', 'บ'], [']', 'ล'], ['\\', 'ฃ'],
      ['Q', '๐'], ['W', '"'], ['E', 'ฎ'], ['R', 'ฑ'], ['T', 'ธ'], ['Y', 'ํ'], ['U', '๊'], ['I', 'ณ'], ['O', 'ฯ'], ['P', 'ญ'], ['{', 'ฐ'], ['}', ','], ['|', 'ฅ'],
      ['a', 'ฟ'], ['s', 'ห'], ['d', 'ก'], ['f', 'ด'], ['g', 'เ'], ['h', '้'], ['j', '่'], ['k', 'า'], ['l', 'ส'], [';', 'ว'], ["'", 'ง'],
      ['A', 'ฤ'], ['S', 'ฆ'], ['D', 'ฏ'], ['F', 'โ'], ['G', 'ฌ'], ['H', '็'], ['J', '๋'], ['K', 'ษ'], ['L', 'ศ'], [':', 'ซ'], ['"', '.'],
      ['z', 'ผ'], ['x', 'ป'], ['c', 'แ'], ['v', 'อ'], ['b', 'ิ'], ['n', 'ื'], ['m', 'ท'], [',', 'ม'], ['.', 'ใ'], ['/', 'ฝ'],
      ['Z', '('], ['X', ')'], ['C', 'ฉ'], ['V', 'ฮ'], ['B', 'ฺ'], ['N', '์'], ['M', '?'], ['<', 'ฒ'], ['>', 'ฬ'], ['?', 'ฦ']
    ];

    const en2th = {};
    const th2en = {};
    pairs.forEach(([en, th]) => {
      en2th[en] = th;
      th2en[th] = en;
    });

    this._kbMaps = { en2th, th2en };
    return this._kbMaps;
  },

  _convertKeyboard(text, dir) {
    const maps = this._getKeyboardMaps();
    const map = dir === 'th2en' ? maps.th2en : maps.en2th;
    return Array.from(String(text || '')).map(ch => map[ch] !== undefined ? map[ch] : ch).join('');
  },

  _convertKeyboardAuto(text) {
    const s = String(text || '');
    const thaiCount = (s.match(/[\u0E00-\u0E7F]/g) || []).length;
    const latinCount = (s.match(/[A-Za-z]/g) || []).length;
    return this._convertKeyboard(s, thaiCount >= latinCount ? 'th2en' : 'en2th');
  },

  _toThaiDigits(str) {
    const th = ['๐', '๑', '๒', '๓', '๔', '๕', '๖', '๗', '๘', '๙'];
    return String(str || '').replace(/[0-9]/g, d => th[Number(d)]);
  },

  _formatFullThaiDate(dateObj) {
    return dateObj.toLocaleDateString('th-TH', {
      weekday: 'long',
      day: 'numeric',
      month: 'long',
      year: 'numeric'
    });
  },

  _formatShortThaiDate(dateObj) {
    return dateObj.toLocaleDateString('th-TH', {
      day: 'numeric',
      month: 'short',
      year: 'numeric'
    });
  },

  _todayYmd() {
    return this._toLocalIsoDate(new Date());
  },

  _offsetYmd(days) {
    const d = new Date();
    d.setDate(d.getDate() + Number(days || 0));
    return this._toLocalIsoDate(d);
  },

  _toLocalIsoDate(d) {
    const y = d.getFullYear();
    const m = String(d.getMonth() + 1).padStart(2, '0');
    const day = String(d.getDate()).padStart(2, '0');
    return `${y}-${m}-${day}`;
  },

  _parseLocalIsoDate(str) {
    const m = String(str || '').match(/^(\d{4})-(\d{2})-(\d{2})$/);
    if (!m) return null;
    return new Date(Number(m[1]), Number(m[2]) - 1, Number(m[3]));
  },

  _isHolidayOrWeekend(d, skipHolidays) {
    const day = d.getDay();
    if (day === 0 || day === 6) return true;
    if (skipHolidays) {
      const mmdd = `${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
      if (this.FIXED_TH_HOLIDAYS.includes(mmdd)) return true;
    }
    return false;
  },

  _calculateTargetDate(baseDate, offsetDays, workdaysOnly, skipHolidays) {
    const cur = new Date(baseDate.getFullYear(), baseDate.getMonth(), baseDate.getDate());
    if (!workdaysOnly) {
      cur.setDate(cur.getDate() + offsetDays);
      return cur;
    }

    let remaining = Math.abs(offsetDays);
    const step = offsetDays >= 0 ? 1 : -1;
    while (remaining > 0) {
      cur.setDate(cur.getDate() + step);
      if (!this._isHolidayOrWeekend(cur, skipHolidays)) {
        remaining--;
      }
    }
    return cur;
  },

  _countWorkdaysBetween(d1, d2, skipHolidays) {
    const start = d1 <= d2 ? new Date(d1) : new Date(d2);
    const end = d1 <= d2 ? new Date(d2) : new Date(d1);
    let count = 0;
    const cur = new Date(start.getFullYear(), start.getMonth(), start.getDate());
    while (cur < end) {
      cur.setDate(cur.getDate() + 1);
      if (!this._isHolidayOrWeekend(cur, skipHolidays)) count++;
    }
    return count;
  },

  _haptic() {
    try { if (navigator.vibrate) navigator.vibrate(12); } catch (e) {}
  },

  _getVisibleTools() {
    if (NEXUS.RBAC && typeof NEXUS.RBAC.getVisibleTools === 'function') {
      return NEXUS.RBAC.getVisibleTools();
    }
    return [];
  },

  _isToolReady(toolKey) {
    if (toolKey === 'checklist' || toolKey === 'mini_utils') return true;
    if (toolKey === 'qr_bridge') return Boolean(NEXUS.MOD_QR_BRIDGE);
    if (NEXUS.LAZY && NEXUS.LAZY.hasBundle(toolKey)) return true;
    return Boolean(NEXUS.TOOLS && NEXUS.TOOLS[toolKey] && typeof NEXUS.TOOLS[toolKey].render === 'function');
  },

  _getToolStatusBadge(toolKey, isInstalled, pendingTasks, urgentTasks = 0) {
    if (toolKey === 'checklist') {
      if (pendingTasks === 0) return `<span class="badge badge-success">เรียบร้อยครบแล้ว</span>`;
      const urgentText = urgentTasks > 0 ? ` • ด่วน ${urgentTasks}` : '';
      return `<span class="badge ${urgentTasks > 0 ? 'badge-danger' : 'badge-gold'}">ค้าง ${pendingTasks} งาน${urgentText}</span>`;
    }
    if (toolKey === 'qr_bridge') {
      return `<span class="badge badge-info">กล้อง + ลิงก์ + พรีวิว</span>`;
    }
    if (toolKey === 'mini_utils') {
      return `<span class="badge badge-navy">3 เครื่องมือใน 1</span>`;
    }
    return isInstalled
      ? `<span class="badge badge-success">พร้อมใช้งาน</span>`
      : `<span class="badge badge-muted">รอติดตั้งไฟล์แยก</span>`;
  },

  _getCacheKey(name) {
    const u = NEXUS.AUTH && NEXUS.AUTH.getActiveUser ? NEXUS.AUTH.getActiveUser() : null;
    return `nexus_${name}_` + (u && u.userId ? u.userId : 'default');
  },

  _saveLocalCache(name, val) {
    try {
      localStorage.setItem(this._getCacheKey(name), typeof val === 'string' ? val : JSON.stringify(val));
    } catch (e) {}
  },

  _getChecklist() {
    let arr = [];
    const raw = NEXUS.STATE && NEXUS.STATE.settings ? NEXUS.STATE.settings.checklist : null;
    if (Array.isArray(raw)) {
      arr = raw;
    } else if (typeof raw === 'string' && raw.trim()) {
      try {
        const parsed = JSON.parse(raw);
        if (Array.isArray(parsed)) {
          NEXUS.STATE.settings.checklist = parsed;
          arr = parsed;
        }
      } catch (e) {}
    } else {
      try {
        const cached = localStorage.getItem(this._getCacheKey('checklist'));
        if (cached) {
          const parsed = JSON.parse(cached);
          if (Array.isArray(parsed)) {
            if (!NEXUS.STATE.settings) NEXUS.STATE.settings = {};
            NEXUS.STATE.settings.checklist = parsed;
            arr = parsed;
          }
        }
      } catch (e) {}
    }

    return arr.map(x => this._normalizeTask(x));
  },

  _getScratchpad() {
    const raw = NEXUS.STATE && NEXUS.STATE.settings ? NEXUS.STATE.settings.scratchpad : null;
    if (typeof raw === 'string') return raw;

    try {
      const cached = localStorage.getItem(this._getCacheKey('scratchpad'));
      if (typeof cached === 'string') return cached;
    } catch (e) {}

    return '';
  }
};
