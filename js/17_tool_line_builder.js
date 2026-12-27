/**
 * js/17_tool_line_builder.js
 * เครื่องมือแยก: ตัวสร้างข้อความแจ้งเตือนกลุ่ม LINE แบบเทมเพลต (LINE Message Builder)
 * - 5 เทมเพลตมาตรฐาน + บันทึกเทมเพลตส่วนตัวซิงก์ Google Sheets
 * - ปรับสไตล์ข้อความ (มาตรฐาน / ทางการ / กระชับด่วน) + แปลงเลขไทย + พรีวิวกรอบแชต LINE สด
 * ลงทะเบียนที่ window.NEXUS.TOOLS.line_builder (เรียกใช้อัตโนมัติจาก js/06_mod_tools.js)
 */
window.NEXUS = window.NEXUS || {};
window.NEXUS.TOOLS = window.NEXUS.TOOLS || {};

NEXUS.TOOLS.line_builder = {
  _host: null,
  _templateKey: 'meeting', // 'meeting' | 'deadline' | 'summary' | 'roster' | 'announce'
  _style: 'standard',      // 'standard' | 'formal' | 'compact'
  _thaiDigits: false,
  _manualOverride: false,
  _manualText: '',
  _formData: {},           // แยกเก็บข้อมูลของแต่ละเทมเพลตระหว่างสลับแท็บ

  TEMPLATES: {
    meeting: {
      key: 'meeting',
      label: 'นัดประชุม / อบรม',
      icon: 'users',
      headerStandard: '📣 แจ้งกำหนดการประชุม / อบรม',
      headerFormal: 'เรียนเชิญเข้าร่วมประชุม / อบรม',
      headerCompact: '📣 นัดประชุม',
      fields: [
        { id: 'subject', label: 'เรื่อง / หัวข้อการประชุม', type: 'text', placeholder: 'เช่น ประชุมคณะทำงานติดตามผลการดำเนินงาน ครั้งที่ 1/2569', required: true },
        { id: 'date', label: 'วันที่ประชุม', type: 'date' },
        { id: 'time', label: 'เวลา', type: 'text', placeholder: 'เช่น 09.30 - 12.00 น.' },
        { id: 'location', label: 'สถานที่ / ห้องประชุม / ช่องทางออนไลน์', type: 'text', placeholder: 'เช่น ห้องประชุมชั้น 2 หรือผ่านระบบ Zoom' },
        { id: 'participants', label: 'ผู้เข้าร่วม / กลุ่มเป้าหมาย', type: 'text', placeholder: 'เช่น คณะทำงานและเจ้าหน้าที่ผู้เกี่ยวข้องทุกนาย' },
        { id: 'details', label: 'วาระสำคัญ / รายละเอียดเพิ่มเติม (ขึ้นบรรทัดใหม่ได้)', type: 'textarea', rows: 3, placeholder: '1. ติดตามความคืบหน้างาน\n2. แนวทางการดำเนินงานระยะถัดไป' },
        { id: 'link', label: 'ลิงก์ห้องประชุม / เอกสารประกอบ', type: 'url', hasPicker: true, placeholder: 'https://...' },
        { id: 'sender', label: 'ผู้แจ้ง / หน่วยงาน', type: 'text', autoSender: true }
      ]
    },

    deadline: {
      key: 'deadline',
      label: 'แจ้งส่งรายงาน / เดดไลน์',
      icon: 'alarm-clock',
      headerStandard: '⏰ แจ้งติดตามการส่งข้อมูล / รายงาน',
      headerFormal: 'ขอความอนุเคราะห์ส่งข้อมูล / รายงาน',
      headerCompact: '⏰ แจ้งส่งงาน',
      fields: [
        { id: 'subject', label: 'เรื่องที่ให้รายงาน / ส่งข้อมูล', type: 'text', placeholder: 'เช่น รายงานสรุปผลการดำเนินงานประจำเดือน', required: true },
        { id: 'target', label: 'หน่วย / ผู้รับผิดชอบ', type: 'text', placeholder: 'เช่น ทุกกลุ่มงาน / เจ้าหน้าที่ผู้รับผิดชอบ' },
        { id: 'date', label: 'กำหนดส่งภายในวันที่', type: 'date' },
        { id: 'time', label: 'เวลาปิดรับ', type: 'text', placeholder: 'เช่น 16.30 น.' },
        { id: 'details', label: 'สิ่งที่ต้องแนบ / คำชี้แจงเพิ่มเติม', type: 'textarea', rows: 3, placeholder: '- แบบฟอร์มสรุปผล (Excel/PDF)\n- ภาพถ่ายประกอบกิจกรรม 2-4 ภาพ' },
        { id: 'link', label: 'ลิงก์ส่งงาน / แบบฟอร์ม / โฟลเดอร์ Drive', type: 'url', hasPicker: true, placeholder: 'https://...' },
        { id: 'contact', label: 'ผู้ประสานงาน / ช่องทางติดต่อ', type: 'text', autoSender: true }
      ]
    },

    summary: {
      key: 'summary',
      label: 'สรุปผลการปฏิบัติงาน',
      icon: 'clipboard-check',
      headerStandard: '📊 สรุปผลการปฏิบัติงานประจำวัน',
      headerFormal: 'รายงานสรุปผลการปฏิบัติงาน',
      headerCompact: '📊 สรุปผลปฏิบัติงาน',
      fields: [
        { id: 'subject', label: 'หัวข้อรายงาน', type: 'text', placeholder: 'เช่น รายงานผลการดำเนินงานกลุ่มงานฯ', required: true },
        { id: 'date', label: 'ประจำวันที่', type: 'date' },
        { id: 'results', label: 'ผลการดำเนินการ / ตัวเลขสำคัญ', type: 'textarea', rows: 4, placeholder: '1. ดำเนินการตรวจสอบข้อมูลครบถ้วน\n2. อัปเดตระบบและฐานข้อมูลเรียบร้อย' },
        { id: 'issues', label: 'ปัญหา-อุปสรรค / งานค้างดำเนินการ (เว้นว่างได้)', type: 'textarea', rows: 2, placeholder: 'เช่น ไม่มี / รอผลการตรวจสอบจากหน่วยเกี่ยวข้อง' },
        { id: 'link', label: 'ลิงก์แดชบอร์ด / รายงานฉบับเต็ม', type: 'url', hasPicker: true, placeholder: 'https://...' },
        { id: 'sender', label: 'ผู้รายงาน', type: 'text', autoSender: true }
      ]
    },

    roster: {
      key: 'roster',
      label: 'แจ้งตารางเวร / หน้าที่',
      icon: 'shield-check',
      headerStandard: '🗓️ แจ้งรายชื่อผู้ปฏิบัติหน้าที่ / เวรประจำวัน',
      headerFormal: 'แจ้งตารางผู้ปฏิบัติหน้าที่ประจำวัน',
      headerCompact: '🗓️ เวรปฏิบัติหน้าที่',
      fields: [
        { id: 'subject', label: 'ชื่อชุดปฏิบัติงาน / ภารกิจ', type: 'text', placeholder: 'เช่น เวรตรวจสอบและอนุมัติสิทธิ์ผู้ใช้งานระบบ', required: true },
        { id: 'date', label: 'ประจำวันที่', type: 'date' },
        { id: 'time', label: 'ห้วงเวลาปฏิบัติหน้าที่', type: 'text', placeholder: 'เช่น 08.30 - 16.30 น. (หรือตลอด 24 ชม.)' },
        { id: 'members', label: 'รายชื่อผู้ปฏิบัติหน้าที่ (1 คนต่อ 1 บรรทัด)', type: 'textarea', rows: 4, placeholder: '- ผู้ควบคุมเวร: ...\n- เจ้าหน้าที่ปฏิบัติการ: ...' },
        { id: 'details', label: 'หมายเหตุ / การสับเปลี่ยนเวร', type: 'textarea', rows: 2, placeholder: 'กรณีติดภารกิจกรุณาแจ้งประสานล่วงหน้าในกลุ่ม' },
        { id: 'link', label: 'ลิงก์ตารางเวร / ระบบงาน', type: 'url', hasPicker: true, placeholder: 'https://...' },
        { id: 'sender', label: 'ผู้แจ้ง', type: 'text', autoSender: true }
      ]
    },

    announce: {
      key: 'announce',
      label: 'ประชาสัมพันธ์ / ข่าวสาร',
      icon: 'megaphone',
      headerStandard: '📢 ประชาสัมพันธ์ / แจ้งเพื่อทราบ',
      headerFormal: 'ขอแจ้งประชาสัมพันธ์เพื่อทราบ',
      headerCompact: '📢 แจ้งเพื่อทราบ',
      fields: [
        { id: 'subject', label: 'หัวข้อข่าวสาร / ประกาศ', type: 'text', placeholder: 'เช่น แจ้งอัปเดตเวอร์ชันระบบและคู่มือการใช้งานใหม่', required: true },
        { id: 'date', label: 'วันที่มีผล / วันที่ประกาศ', type: 'date' },
        { id: 'details', label: 'รายละเอียดสำคัญ', type: 'textarea', rows: 4, placeholder: 'พิมพ์รายละเอียดที่ต้องการสื่อสารถึงสมาชิกในกลุ่ม...' },
        { id: 'link', label: 'ลิงก์อ่านเพิ่มเติม / ดาวน์โหลดเอกสาร', type: 'url', hasPicker: true, placeholder: 'https://...' },
        { id: 'sender', label: 'ผู้แจ้ง / หน่วยงาน', type: 'text', autoSender: true }
      ]
    }
  },

  /* ==================== 1. Render หลัก ==================== */

  render(container) {
    this._host = container || document.getElementById('toolWorkspaceHost');
    if (!this._host) return;

    const esc = NEXUS.UI.escapeHtml;
    const tpl = this.TEMPLATES[this._templateKey] || this.TEMPLATES.meeting;
    const data = this._ensureTemplateData(this._templateKey);
    const savedList = this._getSavedTemplates();
    const linkSuggestions = this._getLinkSuggestions();
    const generated = this._manualOverride ? this._manualText : this._composeMessage();
    const nowTime = new Date().toLocaleTimeString('th-TH', { hour: '2-digit', minute: '2-digit' });

    this._host.innerHTML = `
      <!-- แถบเลือกประเภทเทมเพลต -->
      <div class="card" style="padding:12px 14px;margin-bottom:16px;">
        <div style="display:flex;align-items:center;justify-content:space-between;flex-wrap:wrap;gap:10px;">
          <div class="tabs-bar" id="lbTemplateTabs" style="flex-wrap:wrap;">
            ${Object.values(this.TEMPLATES).map(t => `
              <button type="button" class="tab-btn ${t.key === this._templateKey ? 'active' : ''}" data-lb-tpl="${t.key}">
                <i data-lucide="${t.icon}"></i> ${esc(t.label)}
              </button>
            `).join('')}
          </div>
          <span class="badge badge-success">พร้อมคัดลอกส่งกลุ่ม LINE</span>
        </div>

        ${savedList.length > 0 ? `
          <div style="display:flex;align-items:center;gap:6px;flex-wrap:wrap;margin-top:10px;padding-top:10px;border-top:1px dashed var(--border-color);">
            <span class="text-xs text-muted" style="font-weight:600;">เทมเพลตที่บันทึกไว้:</span>
            ${savedList.map((st, idx) => `
              <div style="display:inline-flex;align-items:center;border:1px solid var(--border-strong);border-radius:999px;background:var(--bg-subtle);overflow:hidden;">
                <button
                  type="button"
                  data-lb-load-saved="${idx}"
                  style="border:none;background:transparent;padding:4px 10px;font-size:0.76rem;font-weight:500;color:var(--text-primary);cursor:pointer;"
                  title="คลิกเพื่อโหลดข้อมูลเทมเพลตนี้"
                >
                  ⭐ ${esc(st.name)}
                </button>
                <button
                  type="button"
                  data-lb-del-saved="${idx}"
                  style="border:none;border-left:1px solid var(--border-color);background:transparent;padding:4px 7px;font-size:0.75rem;color:var(--danger);cursor:pointer;"
                  title="ลบเทมเพลตนี้"
                >×</button>
              </div>
            `).join('')}
          </div>
        ` : ''}
      </div>

      <!-- พื้นที่ทำงาน 2 ฝั่ง: กรอกข้อมูล + พรีวิวกรอบแชต LINE -->
      <div class="tools-grid" style="align-items:start;">
        <!-- ฝั่งซ้าย: ฟอร์มกรอกตัวแปร -->
        <section class="card" style="display:flex;flex-direction:column;gap:12px;">
          <div class="section-header" style="margin-bottom:0;">
            <div class="section-title" style="font-size:1rem;">
              <i data-lucide="${tpl.icon}"></i>
              <span>กรอกข้อมูล: ${esc(tpl.label)}</span>
            </div>
            <div style="display:flex;gap:6px;">
              <button type="button" id="btnLbSample" class="btn btn-outline btn-sm">ใส่ตัวอย่าง</button>
              <button type="button" id="btnLbReset" class="btn btn-ghost btn-sm" style="color:var(--danger);">ล้างค่า</button>
            </div>
          </div>

          <!-- ตัวเลือกสไตล์ข้อความและเลขไทย -->
          <div style="display:flex;align-items:center;justify-content:space-between;flex-wrap:wrap;gap:8px;padding:10px 12px;border-radius:var(--radius-sm);background:var(--bg-subtle);border:1px solid var(--border-color);">
            <div class="tabs-bar" id="lbStyleTabs">
              <button type="button" class="tab-btn ${this._style === 'standard' ? 'active' : ''}" data-lb-style="standard">มาตรฐาน</button>
              <button type="button" class="tab-btn ${this._style === 'formal' ? 'active' : ''}" data-lb-style="formal">ทางการ</button>
              <button type="button" class="tab-btn ${this._style === 'compact' ? 'active' : ''}" data-lb-style="compact">กระชับด่วน</button>
            </div>

            <label class="check-chip" style="padding:4px 10px;">
              <input type="checkbox" id="lbThaiDigitsChk" ${this._thaiDigits ? 'checked' : ''} />
              <span>ใช้เลขไทย (๑๒๓)</span>
            </label>
          </div>

          <!-- ช่องกรอกตามเทมเพลตที่เลือก -->
          <div id="lbFieldsWrap" style="display:flex;flex-direction:column;gap:10px;">
            ${tpl.fields.map(f => this._renderFieldHtml(f, data[f.id] || '', linkSuggestions)).join('')}
          </div>

          <div style="display:flex;align-items:center;justify-content:space-between;flex-wrap:wrap;gap:8px;padding-top:10px;border-top:1px solid var(--border-color);">
            <span class="text-xs text-muted">เว้นว่างช่องที่ไม่ใช้ ระบบจะตัดบรรทัดนั้นออกให้อัตโนมัติ</span>
            <button type="button" id="btnLbSavePreset" class="btn btn-outline btn-sm">
              <i data-lucide="bookmark-plus"></i> บันทึกเป็นเทมเพลตส่วนตัว
            </button>
          </div>
        </section>

        <!-- ฝั่งขวา: พรีวิวแชต LINE + แก้ไขละเอียด + ปุ่มส่งต่อ -->
        <section class="card" style="display:flex;flex-direction:column;gap:12px;">
          <div class="section-header" style="margin-bottom:0;">
            <div class="section-title" style="font-size:1rem;">
              <i data-lucide="message-square-text"></i>
              <span>ตัวอย่างข้อความในกลุ่ม LINE</span>
            </div>
            <span class="badge badge-muted" id="lbCharCount">${generated.length} ตัวอักษร</span>
          </div>

          <!-- กรอบจำลองหน้าต่างแชต LINE -->
          <div style="background:#8cabd9;border-radius:var(--radius-md);padding:16px 14px;min-height:240px;max-height:420px;overflow-y:auto;display:flex;flex-direction:column;justify-content:flex-start;">
            <div style="align-self:center;background:rgba(15,23,42,0.28);color:#ffffff;font-size:0.72rem;padding:3px 12px;border-radius:999px;margin-bottom:12px;">
              วันนี้
            </div>

            <div style="display:flex;align-items:flex-end;justify-content:flex-end;gap:6px;">
              <div style="font-size:0.68rem;color:rgba(255,255,255,0.92);text-align:right;line-height:1.2;flex-shrink:0;">
                <div>อ่านแล้ว</div>
                <div>${esc(nowTime)}</div>
              </div>

              <div
                id="lbPreviewBubble"
                style="background:#9de86b;color:#0f172a;padding:11px 14px;border-radius:16px 4px 16px 16px;max-width:86%;font-size:0.9rem;line-height:1.58;white-space:pre-wrap;word-break:break-word;box-shadow:0 2px 6px rgba(15,23,42,0.14);"
              >${esc(generated || 'กรอกข้อมูลทางด้านซ้าย เพื่อดูตัวอย่างข้อความที่จะส่งเข้ากลุ่ม LINE ทันที')}</div>
            </div>
          </div>

          <!-- ช่องปรับแก้ข้อความเพิ่มเติมก่อนคัดลอก -->
          <div class="form-group">
            <div style="display:flex;align-items:center;justify-content:space-between;gap:8px;">
              <label for="lbEditableText">ข้อความฉบับจริง (แก้ไขคำเพิ่มเติมเองได้โดยตรง)</label>
              <button type="button" id="btnLbSyncBack" class="btn btn-ghost btn-sm ${this._manualOverride ? '' : 'hidden'}" style="padding:2px 8px;font-size:0.74rem;color:var(--navy-700);">
                <i data-lucide="rotate-ccw"></i> คืนค่าจากฟอร์ม
              </button>
            </div>
            <textarea
              id="lbEditableText"
              class="font-doc"
              rows="6"
              style="font-size:0.98rem;line-height:1.6;"
              placeholder="ข้อความที่สร้างขึ้นจะปรากฏที่นี่..."
            >${esc(generated)}</textarea>
          </div>

          <!-- แถบปุ่มคัดลอกและส่งออก -->
          <div style="display:flex;align-items:center;justify-content:space-between;flex-wrap:wrap;gap:8px;padding-top:8px;border-top:1px solid var(--border-color);">
            <div style="display:flex;gap:6px;flex-wrap:wrap;">
              ${NEXUS.RBAC.canAccessApp('notes') && NEXUS.MOD_NOTES ? `
                <button type="button" id="btnLbToNote" class="btn btn-outline btn-sm">
                  <i data-lucide="notebook-pen"></i> เก็บลงสมุดโน้ต
                </button>
              ` : ''}
              <button type="button" id="btnLbShareLine" class="btn btn-outline btn-sm" style="color:#06c755;border-color:#06c755;">
                <i data-lucide="send"></i> ส่งเข้าแอป LINE
              </button>
            </div>

            <button type="button" id="btnLbCopy" class="btn btn-primary">
              <i data-lucide="copy"></i> คัดลอกข้อความส่งกลุ่ม
            </button>
          </div>
        </section>
      </div>
    `;

    this._bindEvents();
    if (window.lucide) window.lucide.createIcons({ nodes: [this._host] });
  },

  _renderFieldHtml(f, val, linkSuggestions) {
    const esc = NEXUS.UI.escapeHtml;

    if (f.type === 'textarea') {
      return `
        <div class="form-group">
          <label for="lbF_${f.id}">${esc(f.label)}</label>
          <textarea
            id="lbF_${f.id}"
            data-lb-field="${f.id}"
            rows="${f.rows || 3}"
            placeholder="${esc(f.placeholder || '')}"
          >${esc(val)}</textarea>
        </div>
      `;
    }

    if (f.hasPicker && linkSuggestions.length > 0) {
      return `
        <div class="form-group">
          <div style="display:flex;align-items:center;justify-content:space-between;gap:8px;flex-wrap:wrap;">
            <label for="lbF_${f.id}">${esc(f.label)}</label>
            <select id="lbLinkPicker" class="form-control" style="width:auto;max-width:210px;min-height:28px;padding:2px 8px;font-size:0.76rem;">
              <option value="">⚡ ดึงลิงก์จาก NEXUS...</option>
              ${linkSuggestions.map(s => `<option value="${esc(s.url)}">[${esc(s.source)}] ${esc(s.title)}</option>`).join('')}
            </select>
          </div>
          <input
            type="url"
            id="lbF_${f.id}"
            data-lb-field="${f.id}"
            value="${esc(val)}"
            placeholder="${esc(f.placeholder || '')}"
            autocomplete="off"
          />
        </div>
      `;
    }

    return `
      <div class="form-group">
        <label for="lbF_${f.id}">${esc(f.label)}${f.required ? ' <span style="color:var(--danger);">*</span>' : ''}</label>
        <input
          type="${f.type === 'date' ? 'date' : (f.type === 'url' ? 'url' : 'text')}"
          id="lbF_${f.id}"
          data-lb-field="${f.id}"
          value="${esc(val)}"
          placeholder="${esc(f.placeholder || '')}"
          autocomplete="off"
        />
      </div>
    `;
  },

  /* ==================== 2. Event Binding ==================== */

  _bindEvents() {
    const root = this._host;
    if (!root) return;

    // สลับแท็บเทมเพลตหลัก
    root.querySelectorAll('#lbTemplateTabs [data-lb-tpl]').forEach(btn => {
      btn.addEventListener('click', () => {
        const nextKey = btn.getAttribute('data-lb-tpl');
        if (!nextKey || nextKey === this._templateKey) return;
        this._templateKey = nextKey;
        this._manualOverride = false;
        this.render(this._host);
      });
    });

    // โหลด / ลบเทมเพลตส่วนตัวที่บันทึกไว้
    root.querySelectorAll('[data-lb-load-saved]').forEach(btn => {
      btn.addEventListener('click', () => {
        const idx = Number(btn.getAttribute('data-lb-load-saved'));
        const list = this._getSavedTemplates();
        const item = list[idx];
        if (!item) return;
        this._templateKey = this.TEMPLATES[item.templateKey] ? item.templateKey : 'meeting';
        this._style = item.style || 'standard';
        this._thaiDigits = Boolean(item.thaiDigits);
        this._formData[this._templateKey] = Object.assign({}, item.data || {});
        this._manualOverride = false;
        this.render(this._host);
        NEXUS.UI.toast(`โหลดเทมเพลต "${item.name}" แล้ว`, 'success');
      });
    });

    root.querySelectorAll('[data-lb-del-saved]').forEach(btn => {
      btn.addEventListener('click', (e) => {
        e.stopPropagation();
        const idx = Number(btn.getAttribute('data-lb-del-saved'));
        const list = [...this._getSavedTemplates()];
        const removed = list.splice(idx, 1)[0];
        if (removed) this._persistSavedTemplates(list, `ลบเทมเพลต "${removed.name}" แล้ว`);
      });
    });

    // สลับสไตล์ข้อความ (มาตรฐาน / ทางการ / กระชับ)
    root.querySelectorAll('#lbStyleTabs [data-lb-style]').forEach(btn => {
      btn.addEventListener('click', () => {
        this._style = btn.getAttribute('data-lb-style') || 'standard';
        this._manualOverride = false;
        root.querySelectorAll('#lbStyleTabs [data-lb-style]').forEach(b => {
          b.classList.toggle('active', b.getAttribute('data-lb-style') === this._style);
        });
        this._updatePreviewOnly();
      });
    });

    // สลับเลขไทย
    const chkThai = root.querySelector('#lbThaiDigitsChk');
    if (chkThai) {
      chkThai.addEventListener('change', () => {
        this._thaiDigits = chkThai.checked;
        this._manualOverride = false;
        this._updatePreviewOnly();
      });
    }

    // อัปเดตพรีวิวสดเมื่อพิมพ์ในแต่ละช่อง (ไม่รีเรนเดอร์ฟอร์มเพื่อให้เคอร์เซอร์ไม่หลุด)
    const data = this._ensureTemplateData(this._templateKey);
    root.querySelectorAll('[data-lb-field]').forEach(inp => {
      const fId = inp.getAttribute('data-lb-field');
      const onChange = () => {
        data[fId] = inp.value;
        this._manualOverride = false;
        this._updatePreviewOnly();
      };
      inp.addEventListener('input', onChange);
      inp.addEventListener('change', onChange);
    });

    // ตัวดึงลิงก์จาก Web Portal / Smart Vault
    const linkPicker = root.querySelector('#lbLinkPicker');
    if (linkPicker) {
      linkPicker.addEventListener('change', () => {
        const url = linkPicker.value;
        if (!url) return;
        data.link = url;
        const linkInp = root.querySelector('#lbF_link');
        if (linkInp) linkInp.value = url;
        linkPicker.value = '';
        this._manualOverride = false;
        this._updatePreviewOnly();
      });
    }

    // แก้ข้อความเองในกล่องฉบับจริง
    const editableEl = root.querySelector('#lbEditableText');
    const btnSyncBack = root.querySelector('#btnLbSyncBack');
    if (editableEl) {
      editableEl.addEventListener('input', () => {
        this._manualOverride = true;
        this._manualText = editableEl.value;
        const bubble = document.getElementById('lbPreviewBubble');
        const counter = document.getElementById('lbCharCount');
        if (bubble) bubble.textContent = this._manualText || 'พิมพ์ข้อความที่นี่...';
        if (counter) counter.textContent = `${this._manualText.length} ตัวอักษร`;
        if (btnSyncBack) btnSyncBack.classList.remove('hidden');
      });
    }

    if (btnSyncBack) {
      btnSyncBack.addEventListener('click', () => {
        this._manualOverride = false;
        this._updatePreviewOnly();
      });
    }

    // ใส่ตัวอย่าง / ล้างค่า
    const btnSample = root.querySelector('#btnLbSample');
    if (btnSample) {
      btnSample.addEventListener('click', () => {
        this._fillSampleData(this._templateKey);
        this._manualOverride = false;
        this.render(this._host);
      });
    }

    const btnReset = root.querySelector('#btnLbReset');
    if (btnReset) {
      btnReset.addEventListener('click', () => {
        this._formData[this._templateKey] = this._createInitialData(this._templateKey);
        this._manualOverride = false;
        this.render(this._host);
      });
    }

    // บันทึกเป็นเทมเพลตส่วนตัว
    const btnSavePreset = root.querySelector('#btnLbSavePreset');
    if (btnSavePreset) {
      btnSavePreset.addEventListener('click', () => this._openSaveTemplatePrompt());
    }

    // คัดลอก / ส่งเข้าแอป LINE / เก็บลงสมุดโน้ต
    const btnCopy = root.querySelector('#btnLbCopy');
    if (btnCopy) {
      btnCopy.addEventListener('click', () => {
        const text = this._getCurrentOutputText();
        if (!text.trim()) return NEXUS.UI.toast('ยังไม่มีข้อความสำหรับคัดลอก', 'warning');
        NEXUS.UI.copyText(text, 'คัดลอกข้อความเรียบร้อย (พร้อมวางในกลุ่ม LINE)');
      });
    }

    const btnShareLine = root.querySelector('#btnLbShareLine');
    if (btnShareLine) {
      btnShareLine.addEventListener('click', () => {
        const text = this._getCurrentOutputText();
        if (!text.trim()) return NEXUS.UI.toast('กรุณากรอกข้อความก่อนส่งเข้า LINE', 'warning');
        const shareUrl = 'https://line.me/R/share?text=' + encodeURIComponent(text);
        window.open(shareUrl, '_blank', 'noopener,noreferrer');
      });
    }

    const btnToNote = root.querySelector('#btnLbToNote');
    if (btnToNote) {
      btnToNote.addEventListener('click', () => {
        const text = this._getCurrentOutputText();
        if (!text.trim()) return NEXUS.UI.toast('ยังไม่มีข้อความสำหรับเก็บลงสมุดโน้ต', 'warning');
        const subj = (data.subject || '').trim() || this.TEMPLATES[this._templateKey].label;
        NEXUS.APP.navigate('notes');
        setTimeout(() => {
          if (NEXUS.MOD_NOTES && typeof NEXUS.MOD_NOTES.openEditorModal === 'function') {
            NEXUS.MOD_NOTES.openEditorModal(null);
            const tEl = document.getElementById('ntTitle');
            const cEl = document.getElementById('ntContent');
            if (tEl) tEl.value = 'ข้อความ LINE: ' + subj;
            if (cEl) {
              cEl.value = text;
              cEl.dispatchEvent(new Event('input'));
            }
          }
        }, 80);
      });
    }
  },

  _updatePreviewOnly() {
    const text = this._composeMessage();
    const bubble = document.getElementById('lbPreviewBubble');
    const editable = document.getElementById('lbEditableText');
    const counter = document.getElementById('lbCharCount');
    const btnSyncBack = document.getElementById('btnLbSyncBack');

    if (bubble) bubble.textContent = text || 'กรอกข้อมูลทางด้านซ้าย เพื่อดูตัวอย่างข้อความที่จะส่งเข้ากลุ่ม LINE ทันที';
    if (editable) editable.value = text;
    if (counter) counter.textContent = `${text.length} ตัวอักษร`;
    if (btnSyncBack) btnSyncBack.classList.add('hidden');
  },

  /* ==================== 3. ประกอบข้อความตามเทมเพลตและสไตล์ ==================== */

  _composeMessage() {
    const key = this._templateKey;
    const tpl = this.TEMPLATES[key] || this.TEMPLATES.meeting;
    const d = this._ensureTemplateData(key);
    const st = this._style;
    const isFormal = st === 'formal';
    const isCompact = st === 'compact';

    const header = isFormal ? tpl.headerFormal : (isCompact ? tpl.headerCompact : tpl.headerStandard);
    const sep = isCompact ? '' : '━━━━━━━━━━━━━━━━━━';
    const dateTH = d.date ? this._formatThaiDate(d.date, isCompact) : '';

    const icon = (emoji, formalPrefix) => {
      if (isFormal) return formalPrefix;
      return emoji + ' ';
    };

    const lines = [];
    const subj = String(d.subject || '').trim();

    if (isCompact) {
      lines.push(subj ? `${header}: ${subj}` : header);
    } else {
      lines.push(header);
      if (sep) lines.push(sep);
      if (subj) lines.push(`${icon('📌', 'เรื่อง: ')}${isFormal ? '' : 'เรื่อง: '}${subj}`);
    }

    if (key === 'meeting') {
      if (dateTH || d.time) {
        const dtStr = [dateTH, String(d.time || '').trim() ? `เวลา ${String(d.time).trim()}` : ''].filter(Boolean).join(' ');
        lines.push(`${icon('🗓️', 'วัน-เวลา: ')}${isFormal ? '' : 'วัน-เวลา: '}${dtStr}`);
      }
      if (String(d.location || '').trim()) {
        lines.push(`${icon('📍', 'สถานที่: ')}${isFormal ? '' : 'สถานที่: '}${String(d.location).trim()}`);
      }
      if (String(d.participants || '').trim()) {
        lines.push(`${icon('👥', 'ผู้เข้าร่วม: ')}${isFormal ? '' : 'ผู้เข้าร่วม: '}${String(d.participants).trim()}`);
      }
      if (String(d.details || '').trim()) {
        if (!isCompact) lines.push('');
        lines.push(`${icon('📝', 'รายละเอียด/วาระ:')}${isFormal ? '' : 'วาระสำคัญ / รายละเอียด:'}`);
        lines.push(String(d.details).trim());
      }
      if (String(d.link || '').trim()) {
        if (!isCompact) lines.push('');
        lines.push(`${icon('🔗', 'ลิงก์เอกสาร/ห้องประชุม: ')}${isFormal ? '' : 'ลิงก์ประกอบ: '}${String(d.link).trim()}`);
      }
      if (String(d.sender || '').trim()) {
        if (!isCompact) lines.push('');
        lines.push(`${isFormal ? 'จึงเรียนมาเพื่อโปรดทราบ' : 'ขอขอบคุณครับ/ค่ะ'}\n(${String(d.sender).trim()})`);
      }
    } else if (key === 'deadline') {
      if (String(d.target || '').trim()) {
        lines.push(`${icon('👥', 'ถึง: ')}${isFormal ? '' : 'ถึง: '}${String(d.target).trim()}`);
      }
      if (dateTH || d.time) {
        const due = [dateTH, String(d.time || '').trim() ? `ภายในเวลา ${String(d.time).trim()}` : ''].filter(Boolean).join(' ');
        lines.push(`${icon('⏳', 'กำหนดส่ง: ')}${isFormal ? '' : 'กำหนดส่ง: '}${due}`);
      }
      if (String(d.details || '').trim()) {
        if (!isCompact) lines.push('');
        lines.push(`${icon('📋', 'รายการที่ต้องส่ง:')}${isFormal ? '' : 'รายละเอียดที่ต้องส่ง:'}`);
        lines.push(String(d.details).trim());
      }
      if (String(d.link || '').trim()) {
        if (!isCompact) lines.push('');
        lines.push(`${icon('🔗', 'ช่องทางส่งงาน: ')}${isFormal ? '' : 'ลิงก์ส่งงาน: '}${String(d.link).trim()}`);
      }
      if (String(d.contact || '').trim()) {
        if (!isCompact) lines.push('');
        lines.push(`${icon('📞', 'ผู้ประสานงาน: ')}${isFormal ? '' : 'ผู้ประสานงาน: '}${String(d.contact).trim()}`);
      }
    } else if (key === 'summary') {
      if (dateTH) {
        lines.push(`${icon('📅', 'ประจำวันที่: ')}${isFormal ? '' : 'ประจำวันที่: '}${dateTH}`);
      }
      if (String(d.results || '').trim()) {
        if (!isCompact) lines.push('');
        lines.push(`${icon('✅', 'ผลการดำเนินการ:')}${isFormal ? '' : 'ผลการดำเนินการ:'}`);
        lines.push(String(d.results).trim());
      }
      if (String(d.issues || '').trim()) {
        if (!isCompact) lines.push('');
        lines.push(`${icon('⚠️', 'ปัญหา/ข้อเสนอแนะ:')}${isFormal ? '' : 'ปัญหา-อุปสรรค / งานค้าง:'}`);
        lines.push(String(d.issues).trim());
      }
      if (String(d.link || '').trim()) {
        if (!isCompact) lines.push('');
        lines.push(`${icon('🔗', 'ลิงก์รายงาน: ')}${isFormal ? '' : 'ดูรายงานเพิ่มเติม: '}${String(d.link).trim()}`);
      }
      if (String(d.sender || '').trim()) {
        if (!isCompact) lines.push('');
        lines.push(`${isFormal ? 'จึงเรียนมาเพื่อโปรดพิจารณา' : 'ผู้รายงาน:'} ${String(d.sender).trim()}`);
      }
    } else if (key === 'roster') {
      if (dateTH || d.time) {
        const dtStr = [dateTH, String(d.time || '').trim() ? `เวลา ${String(d.time).trim()}` : ''].filter(Boolean).join(' ');
        lines.push(`${icon('📅', 'ประจำวันที่: ')}${isFormal ? '' : 'ประจำวันที่: '}${dtStr}`);
      }
      if (String(d.members || '').trim()) {
        if (!isCompact) lines.push('');
        lines.push(`${icon('👮', 'ผู้ปฏิบัติหน้าที่:')}${isFormal ? '' : 'รายชื่อผู้ปฏิบัติหน้าที่:'}`);
        lines.push(String(d.members).trim());
      }
      if (String(d.details || '').trim()) {
        if (!isCompact) lines.push('');
        lines.push(`${icon('ℹ️', 'หมายเหตุ: ')}${isFormal ? '' : 'หมายเหตุ: '}${String(d.details).trim()}`);
      }
      if (String(d.link || '').trim()) {
        if (!isCompact) lines.push('');
        lines.push(`${icon('🔗', 'ลิงก์ระบบ/ตารางเวร: ')}${isFormal ? '' : 'ลิงก์ระบบ: '}${String(d.link).trim()}`);
      }
      if (String(d.sender || '').trim()) {
        if (!isCompact) lines.push('');
        lines.push(`(${String(d.sender).trim()})`);
      }
    } else {
      // announce
      if (dateTH) {
        lines.push(`${icon('📅', 'วันที่: ')}${isFormal ? '' : 'วันที่: '}${dateTH}`);
      }
      if (String(d.details || '').trim()) {
        if (!isCompact) lines.push('');
        lines.push(String(d.details).trim());
      }
      if (String(d.link || '').trim()) {
        if (!isCompact) lines.push('');
        lines.push(`${icon('🔗', 'รายละเอียดเพิ่มเติม: ')}${isFormal ? '' : 'ลิงก์เพิ่มเติม: '}${String(d.link).trim()}`);
      }
      if (String(d.sender || '').trim()) {
        if (!isCompact) lines.push('');
        lines.push(`${isFormal ? 'จึงแจ้งมาเพื่อทราบโดยทั่วกัน' : 'แจ้งโดย:'} ${String(d.sender).trim()}`);
      }
    }

    let result = lines.join('\n').replace(/\n{3,}/g, '\n\n').trim();
    if (this._thaiDigits) {
      result = this._toThaiDigitsPreserveUrls(result);
    }
    return result;
  },

  /* ==================== 4. บันทึกและโหลดเทมเพลตส่วนตัว ==================== */

  _openSaveTemplatePrompt() {
    if (NEXUS.AUTH && NEXUS.AUTH.isImpersonating()) {
      return NEXUS.UI.toast('อยู่ในโหมดจำลองมุมมอง ไม่สามารถบันทึกเทมเพลตได้', 'error');
    }

    const d = this._ensureTemplateData(this._templateKey);
    const defaultName = String(d.subject || '').trim().slice(0, 32) || this.TEMPLATES[this._templateKey].label;
    const name = window.prompt('ตั้งชื่อเทมเพลตส่วนตัวที่ต้องการบันทึกไว้ใช้ซ้ำ:', defaultName);
    const cleanName = String(name || '').trim();
    if (!cleanName) return;

    const list = [...this._getSavedTemplates()];
    const payload = {
      id: 'lbt_' + Date.now(),
      name: cleanName,
      templateKey: this._templateKey,
      style: this._style,
      thaiDigits: this._thaiDigits,
      data: Object.assign({}, d)
    };

    const existingIdx = list.findIndex(x => x.name === cleanName);
    if (existingIdx >= 0) list[existingIdx] = payload;
    else list.unshift(payload);

    this._persistSavedTemplates(list.slice(0, 20), `บันทึกเทมเพลต "${cleanName}" แล้ว`);
  },

  async _persistSavedTemplates(list, successMsg) {
    if (!NEXUS.STATE.settings) NEXUS.STATE.settings = {};
    NEXUS.STATE.settings.line_templates = list;
    try {
      localStorage.setItem(this._getCacheKey(), JSON.stringify(list));
    } catch (e) {}

    this.render(this._host);

    try {
      await NEXUS.API.call('personal_settings_save', {
        key: 'line_templates',
        value: list
      });
      if (successMsg) NEXUS.UI.toast(successMsg, 'success');
    } catch (err) {
      NEXUS.UI.toast('บันทึกไว้ในเครื่องแล้ว (ซิงก์ Google Sheets ไม่สำเร็จ)', 'warning');
    }
  },

  _getSavedTemplates() {
    const st = NEXUS.STATE && NEXUS.STATE.settings ? NEXUS.STATE.settings : {};
    const raw = st.line_templates;
    if (Array.isArray(raw)) return raw;
    if (typeof raw === 'string' && raw.trim()) {
      try {
        const parsed = JSON.parse(raw);
        if (Array.isArray(parsed)) return parsed;
      } catch (e) {}
    }
    try {
      const cached = localStorage.getItem(this._getCacheKey());
      if (cached) {
        const parsed = JSON.parse(cached);
        if (Array.isArray(parsed)) return parsed;
      }
    } catch (e) {}
    return [];
  },

  /* ==================== 5. Helpers ==================== */

  _getCurrentOutputText() {
    const el = document.getElementById('lbEditableText');
    if (el) return el.value;
    return this._manualOverride ? this._manualText : this._composeMessage();
  },

  _ensureTemplateData(key) {
    if (!this._formData[key]) {
      this._formData[key] = this._createInitialData(key);
    }
    return this._formData[key];
  },

  _createInitialData(key) {
    const tpl = this.TEMPLATES[key] || this.TEMPLATES.meeting;
    const obj = {};
    const today = this._toLocalIsoDate(new Date());
    const senderStr = this._getDefaultSender();

    tpl.fields.forEach(f => {
      if (f.type === 'date') obj[f.id] = today;
      else if (f.autoSender) obj[f.id] = senderStr;
      else obj[f.id] = '';
    });
    return obj;
  },

  _fillSampleData(key) {
    const today = this._toLocalIsoDate(new Date());
    const sender = this._getDefaultSender();

    if (key === 'meeting') {
      this._formData[key] = {
        subject: 'ประชุมติดตามความคืบหน้าโครงการและการจัดเก็บข้อมูล',
        date: today,
        time: '09.30 - 11.30 น.',
        location: 'ห้องประชุมชั้น 3 / Zoom Online',
        participants: 'คณะทำงานและเจ้าหน้าที่ผู้เกี่ยวข้องทุกนาย',
        details: '1. สรุปสถานะการดำเนินงานรอบสัปดาห์\n2. พิจารณาปรับปรุงรูปแบบรายงานและแดชบอร์ด',
        link: 'https://meet.google.com/',
        sender
      };
    } else if (key === 'deadline') {
      this._formData[key] = {
        subject: 'ส่งแบบรายงานผลการปฏิบัติงานประจำเดือน',
        target: 'ทุกหน่วยในสังกัด',
        date: today,
        time: '16.00 น.',
        details: '- กรอกข้อมูลในตารางกลางให้ครบถ้วน\n- แนบภาพถ่ายกิจกรรมประกอบ 2-4 ภาพ',
        link: 'https://drive.google.com/',
        contact: sender
      };
    } else if (key === 'summary') {
      this._formData[key] = {
        subject: 'สรุปผลการตรวจสอบและอนุมัติสิทธิ์ผู้ใช้งานระบบประจำวัน',
        date: today,
        results: '- ตรวจสอบคำขออนุมัติสิทธิ์แล้ว 18 รายการ (ผ่าน 17 / รอแก้ไข 1)\n- ตอบข้อซักถามการใช้งานเรียบร้อยทุกรายการ',
        issues: 'ไม่มีปัญหาข้อขัดข้อง',
        link: '',
        sender
      };
    } else if (key === 'roster') {
      this._formData[key] = {
        subject: 'เวรตรวจสอบและดูแลระบบสารสนเทศประจำวัน',
        date: today,
        time: '08.30 - 16.30 น.',
        members: '- เจ้าหน้าที่เวรหลัก: ร.ต.อ. ตัวอย่าง ใจดี\n- เจ้าหน้าที่เวรสำรอง: จ.ส.ต. ตัวอย่าง ปฏิบัติงาน',
        details: 'หากมีเหตุขัดข้องเร่งด่วนสามารถแจ้งในกลุ่มได้ทันที',
        link: '',
        sender
      };
    } else {
      this._formData[key] = {
        subject: 'แจ้งเปิดใช้งานระบบเครื่องมือช่วยงานด่วนเวอร์ชันใหม่',
        date: today,
        details: 'ขณะนี้สามารถใช้งานระบบ PDF Studio, ย่อรูปประทับวันที่ และสมุดโน้ตผ่านเว็บ NEXUS ได้แล้วทั้งบนคอมพิวเตอร์และมือถือ',
        link: window.location.origin + window.location.pathname,
        sender
      };
    }
  },

  _getDefaultSender() {
    const u = NEXUS.AUTH && NEXUS.AUTH.getActiveUser ? NEXUS.AUTH.getActiveUser() : null;
    if (!u) return '';
    return u.displayName || u.username || '';
  },

  _getLinkSuggestions() {
    const out = [];
    if (NEXUS.RBAC && NEXUS.RBAC.canAccessApp('portal')) {
      (NEXUS.STATE.portalItems || []).slice(0, 15).forEach(p => {
        if (p && p.url) out.push({ source: 'ระบบงาน', title: p.title || p.url, url: p.url });
      });
    }
    if (NEXUS.RBAC && NEXUS.RBAC.canAccessApp('vault')) {
      (NEXUS.STATE.vaultItems || []).slice(0, 15).forEach(v => {
        if (v && v.url) out.push({ source: 'คลัง', title: v.title || v.url, url: v.url });
      });
    }
    return out;
  },

  _formatThaiDate(isoStr, shortMode = false) {
    const m = String(isoStr || '').match(/^(\d{4})-(\d{2})-(\d{2})$/);
    if (!m) return String(isoStr || '');
    const d = new Date(Number(m[1]), Number(m[2]) - 1, Number(m[3]));
    if (shortMode) {
      return d.toLocaleDateString('th-TH', { day: 'numeric', month: 'short', year: 'numeric' });
    }
    return d.toLocaleDateString('th-TH', { weekday: 'long', day: 'numeric', month: 'long', year: 'numeric' });
  },

  /**
   * แปลงตัวเลขเป็นเลขไทยเฉพาะข้อความทั่วไป โดยไม่แตะต้องตัวเลขที่อยู่ใน URL (https://...)
   */
  _toThaiDigitsPreserveUrls(text) {
    const th = ['๐', '๑', '๒', '๓', '๔', '๕', '๖', '๗', '๘', '๙'];
    const parts = String(text || '').split(/(https?:\/\/\S+)/gi);
    return parts.map(part => {
      if (/^https?:\/\//i.test(part)) return part;
      return part.replace(/[0-9]/g, d => th[Number(d)]);
    }).join('');
  },

  _toLocalIsoDate(d) {
    const y = d.getFullYear();
    const m = String(d.getMonth() + 1).padStart(2, '0');
    const day = String(d.getDate()).padStart(2, '0');
    return `${y}-${m}-${day}`;
  },

  _getCacheKey() {
    const u = NEXUS.AUTH && NEXUS.AUTH.getActiveUser ? NEXUS.AUTH.getActiveUser() : null;
    return 'nexus_line_templates_' + (u && u.userId ? u.userId : 'default');
  }
};
