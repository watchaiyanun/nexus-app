/**
 * js/07e_mod_pin_career_a4.js (v8.0 — Phase 4: Official A4 CV & Executive Portfolio Book Builder)
 * ส่วนขยายของ NEXUS.MOD_PIN (ต้องโหลดต่อจาก js/07d_mod_pin_career.js ใน index.html)
 * ประกอบด้วย:
 *   1. หน้าต่างตั้งค่าและเลือกองค์ประกอบเล่ม A4 (openCareerA4BuilderModal):
 *      - โหมด "ประวัติย่อ 1 หน้า (CV)" สำหรับพิมพ์แนบเอกสาร/แนะนำตัวด่วน
 *      - โหมด "เล่มแฟ้มประวัติผลงาน A4 ครบชุด" (หน้าปก + ข้อมูล ก.พ.7 + การศึกษา + ตำแหน่ง/ยศ +
 *        ฝึกอบรม + เครื่องราชฯ + ภาคผนวกภาพเกียรติบัตร 2 ใบ/หน้า + ผลงานเด่นจากหน้า Portfolio)
 *   2. มาตรฐาน PDPA-Safe: ไม่ดึงข้อมูลเงินเดือน บิลส่วนตัว หรือเลขบัตรประชาชนลงเล่มพิมพ์โดยเด็ดขาด
 *   3. สวิตช์แปลงตัวเลขไทย (๐-๙) / อารบิก, ตัวเลือกธีมทางการ (Navy & Gold) หรือราชการมาตรฐาน (ขาว-ดำ),
 *      ตัวกรองช่วงปี พ.ศ. สำหรับฝึกอบรม/เกียรติบัตร และระบบติ๊กเลือกผลงานจากหน้า Portfolio
 *   4. ตัวสร้างหน้าพิมพ์ A4 ฟอนต์ TH Sarabun New / Sarabun รองรับทั้งเปิดแท็บพรีวิวพิมพ์ PDF และโหมด Fallback iframe เมื่อเบราว์เซอร์บล็อก Pop-up
 */
window.NEXUS = window.NEXUS || {};
NEXUS.MOD_PIN = NEXUS.MOD_PIN || {};

Object.assign(NEXUS.MOD_PIN, {
  _a4Building: false,

  /* ==================== 0. Scoped CSS สำหรับหน้าต่าง A4 Builder ==================== */

  _injectCareerA4StylesOnce() {
    if (document.getElementById('nxPinCareerA4V80Styles')) return;
    const style = document.createElement('style');
    style.id = 'nxPinCareerA4V80Styles';
    style.textContent = `
      .a4b-wrap { display: flex; flex-direction: column; gap: 13px; }
      .a4b-mode-grid {
        display: grid;
        grid-template-columns: repeat(2, minmax(0, 1fr));
        gap: 9px;
      }
      .a4b-mode-card {
        padding: 11px 13px;
        border-radius: 12px;
        border: 1.5px solid var(--border-color, #e2e8f0);
        background: var(--bg-subtle, #f8fafc);
        color: var(--text-primary, #0f172a);
        text-align: left;
        cursor: pointer;
        display: flex;
        align-items: flex-start;
        gap: 10px;
        transition: all 0.15s ease;
      }
      .a4b-mode-card:hover {
        border-color: var(--navy-700, #1e3a8a);
      }
      .a4b-mode-card.active {
        background: linear-gradient(135deg, rgba(15, 37, 68, 0.08), rgba(217, 119, 6, 0.08));
        border-color: #0f2544;
        box-shadow: 0 4px 12px rgba(15, 37, 68, 0.10);
      }
      .a4b-mode-ico {
        width: 34px;
        height: 34px;
        border-radius: 10px;
        background: #0f2544;
        color: #fde68a;
        display: inline-flex;
        align-items: center;
        justify-content: center;
        flex-shrink: 0;
      }
      .a4b-mode-ico svg { width: 17px; height: 17px; }
      .a4b-sec-box {
        padding: 12px 14px;
        border-radius: 12px;
        background: var(--bg-subtle, #f8fafc);
        border: 1px solid var(--border-color, #e2e8f0);
        display: flex;
        flex-direction: column;
        gap: 9px;
      }
      .a4b-check-grid {
        display: grid;
        grid-template-columns: repeat(2, minmax(0, 1fr));
        gap: 7px;
      }
      .a4b-port-list {
        max-height: 185px;
        overflow-y: auto;
        display: flex;
        flex-direction: column;
        gap: 6px;
        padding-right: 4px;
      }
      .a4b-port-row {
        display: flex;
        align-items: flex-start;
        gap: 8px;
        padding: 7px 10px;
        border-radius: 9px;
        background: var(--bg-surface, #ffffff);
        border: 1px solid var(--border-color, #e2e8f0);
        cursor: pointer;
        font-size: 0.81rem;
      }
      .a4b-port-row input { margin-top: 3px; flex-shrink: 0; }
      .a4b-pdpa-note {
        padding: 8px 11px;
        border-radius: 10px;
        background: rgba(22, 163, 74, 0.09);
        border: 1px solid rgba(22, 163, 74, 0.28);
        color: #15803d;
        font-size: 0.77rem;
        display: flex;
        align-items: center;
        gap: 8px;
      }
      [data-theme="dark"] .a4b-pdpa-note { color: #4ade80; }
      @media (max-width: 600px) {
        .a4b-mode-grid,
        .a4b-check-grid { grid-template-columns: 1fr; }
      }
    `;
    document.head.appendChild(style);
  },

  /* ==================== 1. หน้าต่างตั้งค่าและเลือกองค์ประกอบเล่ม A4 ==================== */

  async openCareerA4BuilderModal(presetMode = 'full') {
    this._injectCareerA4StylesOnce();
    if (!this._careerData) this._initCareerData();

    const esc = NEXUS.UI.escapeHtml;
    const d = this._careerData;
    const p = d.profile;
    const m = this._computeCareerMetrics();
    const isCvInit = presetMode === 'cv';
    const curBeYear = new Date().getFullYear() + 543;

    // โหลดรายการผลงานจากหน้า Portfolio เพิ่มเติมหากยังว่างอยู่และผู้ใช้มีสิทธิ์เข้าถึง
    const canPortfolio = NEXUS.RBAC && NEXUS.RBAC.canAccessApp('portfolio');
    let portfolioItems = Array.isArray(NEXUS.STATE && NEXUS.STATE.portfolioItems)
      ? [...NEXUS.STATE.portfolioItems]
      : [];

    if (canPortfolio && portfolioItems.length === 0) {
      try {
        NEXUS.UI.showLoading('กำลังดึงรายการผลงานจากหน้าแฟ้มประวัติ...');
        const res = await NEXUS.API.call('portfolio_list');
        if (res && Array.isArray(res.items)) {
          NEXUS.STATE.portfolioItems = res.items;
          portfolioItems = [...res.items];
        }
      } catch (e) {
        // ข้ามเงียบๆ หากโหลดไม่ได้ ยังพิมพ์เฉพาะ ก.พ.7 ได้ปกติ
      } finally {
        NEXUS.UI.hideLoading();
      }
    }

    // นับภาพเกียรติบัตร/ใบประกาศที่แนบไว้ใน Private Drive
    const certAttachCount = [...(d.awards || []), ...(d.trainings || [])].filter(x => x && x.attachDocId).length;

    const bodyHtml = `
      <form id="gp7A4BuilderForm" class="a4b-wrap">
        <!-- 1. เลือกรูปแบบเอกสาร -->
        <div class="a4b-mode-grid" id="a4bModeGrid">
          <button type="button" class="a4b-mode-card ${isCvInit ? 'active' : ''}" data-a4-mode="cv">
            <span class="a4b-mode-ico"><i data-lucide="file-text"></i></span>
            <div>
              <div style="font-weight:700;font-size:0.88rem;">ประวัติย่อ 1 หน้า (CV)</div>
              <div class="text-xs text-muted" style="margin-top:2px;">กระชับ จบใน 1–2 หน้า A4 เหมาะสำหรับแนบรายงานหรือแนะนำตัว</div>
            </div>
          </button>

          <button type="button" class="a4b-mode-card ${!isCvInit ? 'active' : ''}" data-a4-mode="full">
            <span class="a4b-mode-ico" style="background:linear-gradient(135deg,#b45309,#d97706);color:#fff;"><i data-lucide="book-open"></i></span>
            <div>
              <div style="font-weight:700;font-size:0.88rem;">เล่มแฟ้มประวัติผลงาน A4 ครบชุด</div>
              <div class="text-xs text-muted" style="margin-top:2px;">หน้าปก + ก.พ.7 + อบรม + ภาพเกียรติบัตร + ผลงานเด่นจาก Portfolio</div>
            </div>
          </button>
        </div>
        <input type="hidden" id="a4bModeVal" value="${isCvInit ? 'cv' : 'full'}" />

        <!-- 2. ชื่อปก / ธีมสี / ตัวเลขไทย -->
        <div class="a4b-sec-box">
          <div class="form-row">
            <div class="form-group" style="margin-bottom:0;">
              <label for="a4bDocTitle">ชื่อหัวเรื่อง / หน้าปกเอกสาร</label>
              <input
                type="text"
                id="a4bDocTitle"
                value="${esc(isCvInit ? 'ประวัติย่อข้าราชการตำรวจ' : `แฟ้มประวัติและผลงาน ประจำปี พ.ศ. ${curBeYear}`)}"
                placeholder="เช่น แฟ้มประวัติผลงานประกอบการพิจารณา..."
              />
            </div>
            <div class="form-group" style="margin-bottom:0;">
              <label for="a4bDocSub">คำอธิบายรองบนหน้าปก (เว้นว่างได้)</label>
              <input
                type="text"
                id="a4bDocSub"
                value="${esc(p.department || 'สำนักงานตำรวจแห่งชาติ')}"
                placeholder="เช่น สังกัด / หน่วยงาน / เพื่อประกอบการประเมิน"
              />
            </div>
          </div>

          <div class="form-row">
            <div class="form-group" style="margin-bottom:0;">
              <label for="a4bTheme">โทนสีการพิมพ์</label>
              <select id="a4bTheme">
                <option value="executive" selected>ทางการเรียบหรู (Navy &amp; Gold — แนะนำสำหรับ PDF/พิมพ์สี)</option>
                <option value="bw">ราชการมาตรฐาน (ขาว-ดำ ประหยัดหมึก)</option>
              </select>
            </div>
            <div class="form-group" style="margin-bottom:0;">
              <label for="a4bYearFrom">กรองอบรม/เกียรติบัตรตั้งแต่ปี พ.ศ. (เว้นว่าง = ทุกปี)</label>
              <input type="text" inputmode="numeric" id="a4bYearFrom" placeholder="เช่น 2566 (เว้นว่างเพื่อแสดงทั้งหมด)" />
            </div>
          </div>

          <div style="display:flex;gap:8px;flex-wrap:wrap;">
            <label class="check-chip" style="padding:5px 10px;font-size:0.78rem;">
              <input type="checkbox" id="a4bThaiDigits" />
              <span>แปลงตัวเลขทั้งหมดเป็น <strong>เลขไทย (๐–๙)</strong></span>
            </label>
            <label class="check-chip" style="padding:5px 10px;font-size:0.78rem;">
              <input type="checkbox" id="a4bIncludePhoto" ${p.photoDocId ? 'checked' : ''} ${p.photoDocId ? '' : 'disabled'} />
              <span>ใส่รูปประจำตัว ${p.photoDocId ? '(พร้อมใช้งาน)' : '(ยังไม่ได้เลือกในข้อมูล ก.พ.7)'}</span>
            </label>
          </div>
        </div>

        <!-- 3. เลือกส่วนประกอบของเล่ม -->
        <div class="a4b-sec-box">
          <strong class="text-sm">📑 องค์ประกอบที่ต้องการนำเข้าเล่ม</strong>
          <div class="a4b-check-grid">
            <label class="check-chip" style="padding:6px 10px;font-size:0.8rem;">
              <input type="checkbox" id="a4bSecCover" ${!isCvInit ? 'checked' : ''} />
              <span>หน้าปกทางการ (1 หน้าเต็ม)</span>
            </label>
            <label class="check-chip" style="padding:6px 10px;font-size:0.8rem;">
              <input type="checkbox" id="a4bSecProfile" checked />
              <span>ข้อมูลรับราชการ ก.พ.7 &amp; อายุราชการ</span>
            </label>
            <label class="check-chip" style="padding:6px 10px;font-size:0.8rem;">
              <input type="checkbox" id="a4bSecEdu" ${d.educations.length > 0 ? 'checked' : ''} />
              <span>ประวัติการศึกษา (${d.educations.length})</span>
            </label>
            <label class="check-chip" style="padding:6px 10px;font-size:0.8rem;">
              <input type="checkbox" id="a4bSecPos" ${d.positions.length > 0 ? 'checked' : ''} />
              <span>ประวัติการรับราชการ/เลื่อนยศ (${d.positions.length})</span>
            </label>
            <label class="check-chip" style="padding:6px 10px;font-size:0.8rem;">
              <input type="checkbox" id="a4bSecTrn" ${d.trainings.length > 0 ? 'checked' : ''} />
              <span>ตารางการฝึกอบรม (${d.trainings.length} • ${m.totalTrainingHours} ชม.)</span>
            </label>
            <label class="check-chip" style="padding:6px 10px;font-size:0.8rem;">
              <input type="checkbox" id="a4bSecDec" ${d.decorations.length > 0 ? 'checked' : ''} />
              <span>เครื่องราชอิสริยาภรณ์ (${d.decorations.length})</span>
            </label>
            <label class="check-chip" style="padding:6px 10px;font-size:0.8rem;">
              <input type="checkbox" id="a4bSecAwards" ${d.awards.length > 0 ? 'checked' : ''} />
              <span>เกียรติบัตรและรางวัล (${d.awards.length})</span>
            </label>
            <label class="check-chip" style="padding:6px 10px;font-size:0.8rem;">
              <input type="checkbox" id="a4bSecCertImgs" ${!isCvInit && certAttachCount > 0 ? 'checked' : ''} ${certAttachCount === 0 ? 'disabled' : ''} />
              <span>ภาคผนวกภาพเกียรติบัตร/ใบประกาศ (${certAttachCount} ภาพ)</span>
            </label>
          </div>
        </div>

        <!-- 4. เลือกผลงานเด่นจากหน้า แฟ้มประวัติผลงาน (Portfolio) มารวมเล่ม -->
        ${canPortfolio ? `
          <div class="a4b-sec-box" id="a4bPortfolioBox">
            <div style="display:flex;align-items:center;justify-content:space-between;gap:8px;flex-wrap:wrap;">
              <label class="check-chip" style="padding:4px 9px;font-size:0.8rem;">
                <input type="checkbox" id="a4bSecPortfolio" ${!isCvInit && portfolioItems.length > 0 ? 'checked' : ''} ${portfolioItems.length === 0 ? 'disabled' : ''} />
                <span><strong>รวมผลงานและภาพกิจกรรมจากหน้าแฟ้มประวัติ (${portfolioItems.length} รายการ)</strong></span>
              </label>
              ${portfolioItems.length > 0 ? `
                <div style="display:inline-flex;gap:5px;">
                  <button type="button" id="btnA4bPortAll" class="btn btn-ghost btn-sm" style="font-size:0.72rem;padding:2px 7px;">เลือกทั้งหมด</button>
                  <button type="button" id="btnA4bPortNone" class="btn btn-ghost btn-sm" style="font-size:0.72rem;padding:2px 7px;">ไม่เลือก</button>
                </div>
              ` : ''}
            </div>

            ${portfolioItems.length === 0 ? `
              <div class="text-xs text-muted">ยังไม่มีรายการผลงานในหน้า แฟ้มประวัติผลงาน (Portfolio) — สามารถพิมพ์เฉพาะส่วน ก.พ.7 ได้ทันที</div>
            ` : `
              <div class="a4b-port-list" id="a4bPortList">
                ${portfolioItems.map((pt, idx) => {
                  const imgs = Array.isArray(pt.images) ? pt.images.length : 0;
                  return `
                    <label class="a4b-port-row">
                      <input type="checkbox" data-a4b-port-id="${esc(pt.id)}" ${!isCvInit && idx < 10 ? 'checked' : ''} />
                      <div style="flex:1;min-width:0;">
                        <div style="font-weight:700;color:var(--text-primary);">${esc(pt.title || 'ผลงานไม่มีชื่อ')}</div>
                        <div class="text-xs text-muted">
                          ${esc(pt.category || 'ทั่วไป')}${pt.eventDateTH ? ` • ${esc(pt.eventDateTH)}` : ''}${imgs > 0 ? ` • 🖼️ ${imgs} รูป` : ''}
                        </div>
                      </div>
                    </label>
                  `;
                }).join('')}
              </div>
            `}
          </div>
        ` : ''}

        <!-- แจ้งเตือนความปลอดภัย PDPA -->
        <div class="a4b-pdpa-note">
          <i data-lucide="shield-check" style="width:17px;height:17px;flex-shrink:0;"></i>
          <span><strong>PDPA-Safe:</strong> ระบบจะไม่ดึงข้อมูลเงินเดือน, รายการบิลส่วนตัว หรือเลขประจำตัวประชาชน 13 หลัก ลงในเอกสารที่จัดพิมพ์</span>
        </div>
      </form>
    `;

    const footerHtml = `
      <button type="button" class="btn btn-outline" onclick="NEXUS.UI.closeModal()">ยกเลิก</button>
      <button type="button" id="btnGp7GenerateA4" class="btn btn-primary">
        <i data-lucide="printer"></i> สร้างเล่ม A4 พร้อมพิมพ์ / บันทึก PDF
      </button>
    `;

    NEXUS.UI.openModal('ตัวจัดเล่มพิมพ์ A4 (ก.พ.7 & แฟ้มประวัติผลงาน)', bodyHtml, footerHtml, { large: true });

    // ผูกสลับโหมด CV <-> Full Book
    const modeVal = document.getElementById('a4bModeVal');
    const titleInp = document.getElementById('a4bDocTitle');
    const chkCover = document.getElementById('a4bSecCover');
    const chkCertImgs = document.getElementById('a4bSecCertImgs');
    const chkPort = document.getElementById('a4bSecPortfolio');

    document.querySelectorAll('#a4bModeGrid [data-a4-mode]').forEach(btn => {
      btn.addEventListener('click', () => {
        const nextMode = btn.getAttribute('data-a4-mode') || 'full';
        if (modeVal) modeVal.value = nextMode;
        document.querySelectorAll('#a4bModeGrid [data-a4-mode]').forEach(b => b.classList.toggle('active', b === btn));

        const isCv = nextMode === 'cv';
        if (titleInp) {
          titleInp.value = isCv ? 'ประวัติย่อข้าราชการตำรวจ' : `แฟ้มประวัติและผลงาน ประจำปี พ.ศ. ${curBeYear}`;
        }
        if (chkCover) chkCover.checked = !isCv;
        if (chkCertImgs && !chkCertImgs.disabled) chkCertImgs.checked = !isCv;
        if (chkPort && !chkPort.disabled) chkPort.checked = !isCv;
      });
    });

    const btnPortAll = document.getElementById('btnA4bPortAll');
    const btnPortNone = document.getElementById('btnA4bPortNone');
    if (btnPortAll) {
      btnPortAll.addEventListener('click', () => {
        document.querySelectorAll('#a4bPortList [data-a4b-port-id]').forEach(c => { c.checked = true; });
        if (chkPort && !chkPort.disabled) chkPort.checked = true;
      });
    }
    if (btnPortNone) {
      btnPortNone.addEventListener('click', () => {
        document.querySelectorAll('#a4bPortList [data-a4b-port-id]').forEach(c => { c.checked = false; });
      });
    }

    const btnGen = document.getElementById('btnGp7GenerateA4');
    if (btnGen) {
      btnGen.addEventListener('click', () => this._buildAndOpenCareerA4Document(portfolioItems));
    }
  },

  /* ==================== 2. รวบรวมข้อมูล โหลดภาพ Private Drive และเปิดหน้าพิมพ์ A4 ==================== */

  async _buildAndOpenCareerA4Document(allPortfolioItems) {
    if (this._a4Building) return;
    this._a4Building = true;

    const val = id => String((document.getElementById(id) || {}).value || '').trim();
    const chk = id => Boolean((document.getElementById(id) || {}).checked);

    const opts = {
      mode: val('a4bModeVal') || 'full',
      docTitle: val('a4bDocTitle') || 'แฟ้มประวัติและผลงาน',
      docSub: val('a4bDocSub'),
      theme: val('a4bTheme') || 'executive',
      yearFrom: Number(val('a4bYearFrom').replace(/[^\d]/g, '')) || 0,
      thaiDigits: chk('a4bThaiDigits'),
      includePhoto: chk('a4bIncludePhoto'),
      secCover: chk('a4bSecCover'),
      secProfile: chk('a4bSecProfile'),
      secEdu: chk('a4bSecEdu'),
      secPos: chk('a4bSecPos'),
      secTrn: chk('a4bSecTrn'),
      secDec: chk('a4bSecDec'),
      secAwards: chk('a4bSecAwards'),
      secCertImgs: chk('a4bSecCertImgs'),
      secPortfolio: chk('a4bSecPortfolio')
    };

    const selectedPortIds = new Set();
    document.querySelectorAll('#a4bPortList [data-a4b-port-id]:checked').forEach(c => {
      selectedPortIds.add(c.getAttribute('data-a4b-port-id'));
    });
    const selectedPortfolios = opts.secPortfolio
      ? (allPortfolioItems || []).filter(pt => selectedPortIds.has(pt.id))
      : [];

    // เปิดแท็บพรีวิวทันทีในรอบคลิกผู้ใช้ (ป้องกันเบราว์เซอร์บล็อก Pop-up ระหว่างรอโหลดรูป)
    let printWin = null;
    try {
      printWin = window.open('', '_blank');
      if (printWin && printWin.document) {
        printWin.document.open();
        printWin.document.write(`
          <!DOCTYPE html><html lang="th"><head><meta charset="utf-8"><title>กำลังจัดเตรียมเล่ม A4...</title></head>
          <body style="font-family:sans-serif;display:flex;align-items:center;justify-content:center;min-height:100vh;margin:0;background:#f1f5f9;color:#0f2544;">
            <div style="text-align:center;">
              <div style="font-size:2rem;margin-bottom:8px;">📄</div>
              <h3 style="margin:0 0 6px;">กำลังจัดเรียงหน้า A4 และโหลดภาพประกอบ...</h3>
              <p style="margin:0;color:#64748b;font-size:0.9rem;">กรุณารอสักครู่</p>
            </div>
          </body></html>
        `);
        printWin.document.close();
      }
    } catch (e) {
      printWin = null;
    }

    try {
      NEXUS.UI.showLoading('กำลังเตรียมข้อมูลและดึงภาพประกอบเข้าเล่ม A4...');
      const d = this._careerData;
      const p = d.profile;

      // 1) โหลดรูปประจำตัว (หากเลือก)
      let profilePhotoUrl = '';
      if (opts.includePhoto && p.photoDocId) {
        try {
          const imgObj = await this.loadDocImage(p.photoDocId);
          if (imgObj && imgObj.dataUrl && String(imgObj.mimeType || '').startsWith('image/')) {
            profilePhotoUrl = imgObj.dataUrl;
          }
        } catch (e) {}
      }

      // 2) กรองรายการฝึกอบรมและเกียรติบัตรตามปี พ.ศ. (หากระบุ)
      const passYear = (yearBeStr, dateStr) => {
        if (!opts.yearFrom) return true;
        const yb = Number(yearBeStr || 0);
        if (yb > 0) return yb >= opts.yearFrom;
        const m = String(dateStr || '').match(/^(\d{4})-/);
        if (m) return (Number(m[1]) + 543) >= opts.yearFrom;
        return true;
      };

      const trainings = (d.trainings || []).filter(t => passYear(t.yearBe, t.startDate));
      const awards = (d.awards || []).filter(a => passYear(a.yearBe, a.awardDate));

      // 3) โหลดภาพเกียรติบัตร / ใบประกาศจาก Private Drive (จำกัดสูงสุด 16 ภาพเพื่อความเร็ว)
      const certImages = [];
      if (opts.secCertImgs) {
        const candidates = [
          ...awards.filter(a => a.attachDocId).map(a => ({
            docId: a.attachDocId,
            title: a.title,
            sub: [a.issuer, a.yearBe ? `พ.ศ. ${a.yearBe}` : ''].filter(Boolean).join(' • ')
          })),
          ...trainings.filter(t => t.attachDocId).map(t => ({
            docId: t.attachDocId,
            title: t.courseName,
            sub: [t.organizer, t.yearBe ? `พ.ศ. ${t.yearBe}` : ''].filter(Boolean).join(' • ')
          }))
        ].slice(0, 16);

        for (const c of candidates) {
          try {
            const imgObj = await this.loadDocImage(c.docId);
            if (imgObj && imgObj.dataUrl && String(imgObj.mimeType || '').startsWith('image/')) {
              certImages.push({
                title: c.title,
                sub: c.sub,
                dataUrl: imgObj.dataUrl
              });
            }
          } catch (e) {}
        }
      }

      const fullHtml = this._compileCareerA4Html({
        opts,
        profilePhotoUrl,
        trainings,
        awards,
        certImages,
        selectedPortfolios
      });

      if (printWin && !printWin.closed) {
        printWin.document.open();
        printWin.document.write(fullHtml);
        printWin.document.close();
        printWin.focus();
        NEXUS.UI.closeModal();
        NEXUS.UI.toast('เปิดหน้าพรีวิวเล่ม A4 เรียบร้อยแล้ว กดปุ่มพิมพ์/บันทึก PDF ได้เลย', 'success');
      } else {
        // Fallback กรณีเบราว์เซอร์บล็อก Pop-up -> พิมพ์ผ่าน iframe ที่ซ่อนไว้ทันที
        this._printViaHiddenIframe(fullHtml);
        NEXUS.UI.closeModal();
        NEXUS.UI.toast('กำลังเปิดหน้าต่างพิมพ์ A4 (Pop-up ถูกบล็อก จึงสลับเป็นโหมดพิมพ์ตรง)', 'info');
      }
    } catch (err) {
      if (printWin && !printWin.closed) {
        try { printWin.close(); } catch (e) {}
      }
      NEXUS.UI.toast(err.message || 'สร้างเล่มพิมพ์ A4 ไม่สำเร็จ', 'error');
    } finally {
      this._a4Building = false;
      NEXUS.UI.hideLoading();
    }
  },

  _printViaHiddenIframe(htmlStr) {
    let iframe = document.getElementById('nxCareerA4PrintFrame');
    if (iframe) iframe.remove();
    iframe = document.createElement('iframe');
    iframe.id = 'nxCareerA4PrintFrame';
    iframe.style.cssText = 'position:fixed;right:0;bottom:0;width:0;height:0;border:0;visibility:hidden;';
    document.body.appendChild(iframe);

    const doc = iframe.contentWindow.document;
    doc.open();
    doc.write(htmlStr);
    doc.close();

    setTimeout(() => {
      try {
        iframe.contentWindow.focus();
        iframe.contentWindow.print();
      } catch (e) {
        NEXUS.UI.toast('กรุณาอนุญาต Pop-up สำหรับเว็บนี้เพื่อเปิดพรีวิวพิมพ์ A4', 'warning');
      }
    }, 650);
  },

  /* ==================== 3. คอมไพเลอร์ HTML เอกสาร A4 ทางการ (TH Sarabun New) ==================== */

  _compileCareerA4Html({ opts, profilePhotoUrl, trainings, awards, certImages, selectedPortfolios }) {
    const escRaw = NEXUS.UI.escapeHtml;
    const toThai = (s) => {
      const m = ['๐', '๑', '๒', '๓', '๔', '๕', '๖', '๗', '๘', '๙'];
      return String(s == null ? '' : s).replace(/\d/g, ch => m[Number(ch)]);
    };
    const fmt = (str) => {
      const safe = escRaw(str == null ? '' : str);
      return opts.thaiDigits ? toThai(safe) : safe;
    };
    const fmtDate = (ymd) => ymd ? fmt(NEXUS.UI.formatDateTH(ymd)) : '-';

    const d = this._careerData;
    const p = d.profile;
    const m = this._computeCareerMetrics();
    const isBw = opts.theme === 'bw';

    const primaryColor = isBw ? '#111827' : '#0f2544';
    const accentColor = isBw ? '#4b5563' : '#b45309';
    const tintBg = isBw ? '#f8fafc' : '#f1f5f9';
    const tableHeadBg = isBw ? '#e5e7eb' : '#0f2544';
    const tableHeadColor = isBw ? '#111827' : '#ffffff';

    const printedDateStr = fmt(NEXUS.UI.formatDateTH(new Date().toISOString()));
    const trnHoursSum = trainings.reduce((s, t) => s + Math.max(0, Number(t.hours || 0)), 0);

    // -------------------- A. หน้าปกทางการ (Full A4 Cover Page) --------------------
    let coverHtml = '';
    if (opts.secCover) {
      coverHtml = `
        <section class="a4-page a4-cover">
          <div class="cover-frame">
            <div class="cover-top-bar"></div>
            <div class="cover-kicker">${fmt(opts.docSub || 'สำนักงานตำรวจแห่งชาติ')}</div>
            <h1 class="cover-title">${fmt(opts.docTitle)}</h1>
            <div class="cover-rule"></div>

            ${profilePhotoUrl
              ? `<div class="cover-photo-wrap"><img src="${profilePhotoUrl}" alt="รูปประจำตัว" /></div>`
              : `<div class="cover-monogram">${escRaw((p.firstName || 'N').charAt(0).toUpperCase())}</div>`}

            <div class="cover-person-name">${fmt(m.fullNameTh)}</div>
            ${p.fullNameEn ? `<div class="cover-person-en">${escRaw(p.fullNameEn)}</div>` : ''}
            ${p.position ? `<div class="cover-person-pos">${fmt(p.position)}</div>` : ''}
            ${p.department ? `<div class="cover-person-dept">${fmt(p.department)}</div>` : ''}

            <div class="cover-toc">
              <div class="cover-toc-head">สารบัญองค์ประกอบในเล่ม</div>
              <ul>
                ${opts.secProfile ? `<li>ข้อมูลพื้นฐานและสรุปประวัติรับราชการ (ก.พ.7)</li>` : ''}
                ${opts.secEdu && d.educations.length > 0 ? `<li>ประวัติการศึกษา (${fmt(d.educations.length)} วุฒิการศึกษา)</li>` : ''}
                ${opts.secPos && d.positions.length > 0 ? `<li>ประวัติการดำรงตำแหน่งและเลื่อนยศ (${fmt(d.positions.length)} รายการ)</li>` : ''}
                ${opts.secTrn && trainings.length > 0 ? `<li>ประวัติการฝึกอบรมและพัฒนาบุคลากร (${fmt(trainings.length)} หลักสูตร • ${fmt(trnHoursSum)} ชั่วโมง)</li>` : ''}
                ${opts.secDec && d.decorations.length > 0 ? `<li>เครื่องราชอิสริยาภรณ์ที่ได้รับพระราชทาน (${fmt(d.decorations.length)} ชั้นตรา)</li>` : ''}
                ${opts.secAwards && awards.length > 0 ? `<li>เกียรติบัตร รางวัล และคำสั่งชมเชย (${fmt(awards.length)} รายการ)</li>` : ''}
                ${certImages.length > 0 ? `<li>ภาคผนวกภาพหลักฐานเกียรติบัตรและใบประกาศนียบัตร (${fmt(certImages.length)} ภาพ)</li>` : ''}
                ${selectedPortfolios.length > 0 ? `<li>ผลงานเด่นและภาพการปฏิบัติภารกิจ (${fmt(selectedPortfolios.length)} ผลงาน)</li>` : ''}
              </ul>
            </div>

            <div class="cover-foot">จัดพิมพ์จากระบบ NEXUS Command Center • ณ วันที่ ${printedDateStr}</div>
          </div>
        </section>
      `;
    }

    // -------------------- B. ส่วนเนื้อหาประวัติ ก.พ.7 --------------------
    const sections = [];

    if (opts.secProfile) {
      const infoRows = [
        ['ยศ - ชื่อ - สกุล', m.fullNameTh + (p.fullNameEn ? ` (${p.fullNameEn})` : '')],
        ['ตำแหน่งปัจจุบัน', [p.position, p.positionNo ? `(เลขตำแหน่ง ${p.positionNo})` : ''].filter(Boolean).join(' ') || '-'],
        ['สังกัด / หน่วยงาน', [p.department, p.branch ? `สายงาน${p.branch}` : ''].filter(Boolean).join(' • ') || '-'],
        ['วันบรรจุ / อายุราชการ', p.startDate ? `${NEXUS.UI.formatDateTH(p.startDate)}${m.serviceInfo ? ` (อายุราชการ ${m.serviceInfo.years} ปี ${m.serviceInfo.months} เดือน)` : ''}` : '-'],
        ['ครบเกษียณอายุราชการ', m.retireInfo ? `${m.retireInfo.label} (อายุปัจจุบัน ${m.ageInfo ? m.ageInfo.years : '-'} ปี)` : '-'],
        ['การติดต่อ', [p.phone ? `โทร. ${p.phone}` : '', p.email || ''].filter(Boolean).join(' • ') || '-']
      ];

      sections.push(`
        <div class="doc-header-banner">
          <div style="flex:1;min-width:0;">
            <div class="doc-kicker">${fmt(opts.docSub || 'ประวัติรับราชการ')}</div>
            <h2 class="doc-main-title">${fmt(opts.mode === 'cv' ? opts.docTitle : 'ข้อมูลพื้นฐานรับราชการ (ก.พ.7)')}</h2>
            <div class="doc-person-line">${fmt(m.fullNameTh)} ${p.position ? `• ${fmt(p.position)}` : ''}</div>
          </div>
          ${(!opts.secCover && profilePhotoUrl) ? `<img class="inline-photo" src="${profilePhotoUrl}" alt="รูปประจำตัว" />` : ''}
        </div>

        <table class="kv-table">
          <tbody>
            ${infoRows.map(([k, v]) => `
              <tr>
                <th>${fmt(k)}</th>
                <td>${fmt(v)}</td>
              </tr>
            `).join('')}
          </tbody>
        </table>

        ${p.bioSummary ? `
          <div class="bio-box">
            <strong>ความเชี่ยวชาญ / หน้าที่ความรับผิดชอบหลัก:</strong>
            <div>${fmt(p.bioSummary).replace(/\n/g, '<br>')}</div>
          </div>
        ` : ''}
      `);
    }

    if (opts.secEdu && d.educations.length > 0) {
      sections.push(`
        <section class="sec-block">
          <h3 class="sec-title">ประวัติการศึกษา</h3>
          <table class="data-table">
            <thead>
              <tr>
                <th style="width:7%;">ลำดับ</th>
                <th style="width:18%;">ระดับ</th>
                <th style="width:32%;">วุฒิการศึกษา / สาขาวิชา</th>
                <th style="width:29%;">สถาบันการศึกษา</th>
                <th style="width:14%;">ปีที่สำเร็จ</th>
              </tr>
            </thead>
            <tbody>
              ${d.educations.map((e, i) => `
                <tr>
                  <td class="tc">${fmt(i + 1)}</td>
                  <td>${fmt(e.level || '-')}</td>
                  <td><strong>${fmt(e.degree || '-')}</strong>${e.major ? `<br><span class="sub">สาขา${fmt(e.major)}</span>` : ''}${e.gpa ? `<br><span class="sub">เกรดเฉลี่ย ${fmt(e.gpa)}</span>` : ''}</td>
                  <td>${fmt(e.institution || '-')}</td>
                  <td class="tc">${e.gradYearBe ? fmt(`พ.ศ. ${e.gradYearBe}`) : '-'}</td>
                </tr>
              `).join('')}
            </tbody>
          </table>
        </section>
      `);
    }

    if (opts.secPos && d.positions.length > 0) {
      sections.push(`
        <section class="sec-block">
          <h3 class="sec-title">ประวัติการรับราชการและเลื่อนตำแหน่ง</h3>
          <table class="data-table">
            <thead>
              <tr>
                <th style="width:22%;">วัน/เดือน/ปี</th>
                <th style="width:13%;">ยศ</th>
                <th style="width:30%;">ตำแหน่ง</th>
                <th style="width:22%;">สังกัด / หน่วยงาน</th>
                <th style="width:13%;">คำสั่ง</th>
              </tr>
            </thead>
            <tbody>
              ${d.positions.map(pos => `
                <tr>
                  <td>${pos.effectiveDate ? fmtDate(pos.effectiveDate) : '-'}${pos.endDate ? `<br><span class="sub">ถึง ${fmtDate(pos.endDate)}</span>` : '<br><span class="sub">ถึง ปัจจุบัน</span>'}</td>
                  <td class="tc">${fmt(pos.rank || '-')}</td>
                  <td><strong>${fmt(pos.title || '-')}</strong>${pos.note ? `<br><span class="sub">${fmt(pos.note)}</span>` : ''}</td>
                  <td>${fmt(pos.department || '-')}</td>
                  <td>${fmt(pos.orderNo || '-')}</td>
                </tr>
              `).join('')}
            </tbody>
          </table>
        </section>
      `);
    }

    if (opts.secTrn && trainings.length > 0) {
      sections.push(`
        <section class="sec-block">
          <h3 class="sec-title">ประวัติการฝึกอบรมและพัฒนาบุคลากร (${fmt(trainings.length)} หลักสูตร • สะสม ${fmt(trnHoursSum)} ชั่วโมง)</h3>
          <table class="data-table">
            <thead>
              <tr>
                <th style="width:7%;">ลำดับ</th>
                <th style="width:41%;">ชื่อหลักสูตร / รุ่น</th>
                <th style="width:24%;">หน่วยงานผู้จัด</th>
                <th style="width:18%;">วันที่ / ปี พ.ศ.</th>
                <th style="width:10%;">ชั่วโมง</th>
              </tr>
            </thead>
            <tbody>
              ${trainings.map((t, i) => `
                <tr>
                  <td class="tc">${fmt(i + 1)}</td>
                  <td><strong>${fmt(t.courseName || '-')}</strong>${t.batch ? ` (${fmt('รุ่น ' + t.batch)})` : ''}${t.note ? `<br><span class="sub">${fmt(t.note)}</span>` : ''}</td>
                  <td>${fmt(t.organizer || '-')}</td>
                  <td class="tc">${t.startDate ? fmtDate(t.startDate) : (t.yearBe ? fmt(`พ.ศ. ${t.yearBe}`) : '-')}</td>
                  <td class="tc">${t.hours > 0 ? fmt(t.hours) : '-'}</td>
                </tr>
              `).join('')}
            </tbody>
          </table>
        </section>
      `);
    }

    if (opts.secDec && d.decorations.length > 0) {
      sections.push(`
        <section class="sec-block">
          <h3 class="sec-title">เครื่องราชอิสริยาภรณ์ที่ได้รับพระราชทาน</h3>
          <table class="data-table">
            <thead>
              <tr>
                <th style="width:8%;">ลำดับ</th>
                <th style="width:14%;">อักษรย่อ</th>
                <th style="width:36%;">ชั้นตราเครื่องราชอิสริยาภรณ์</th>
                <th style="width:14%;">ปี พ.ศ.</th>
                <th style="width:28%;">ประกาศราชกิจจานุเบกษา</th>
              </tr>
            </thead>
            <tbody>
              ${d.decorations.map((dec, i) => `
                <tr>
                  <td class="tc">${fmt(i + 1)}</td>
                  <td class="tc"><strong>${fmt(dec.rankCode || '-')}</strong></td>
                  <td>${fmt(dec.rankName || '-')}</td>
                  <td class="tc">${dec.yearBe ? fmt(dec.yearBe) : '-'}</td>
                  <td>${[dec.gazetteDate ? NEXUS.UI.formatDateTH(dec.gazetteDate) : '', dec.gazetteRef || ''].filter(Boolean).map(fmt).join(' ') || '-'}</td>
                </tr>
              `).join('')}
            </tbody>
          </table>
        </section>
      `);
    }

    if (opts.secAwards && awards.length > 0) {
      sections.push(`
        <section class="sec-block">
          <h3 class="sec-title">เกียรติบัตร รางวัล และคำสั่งชมเชย</h3>
          <table class="data-table">
            <thead>
              <tr>
                <th style="width:7%;">ลำดับ</th>
                <th style="width:20%;">ประเภท</th>
                <th style="width:39%;">ชื่อเกียรติบัตร / รางวัล</th>
                <th style="width:22%;">หน่วยงาน / ผู้มอบ</th>
                <th style="width:12%;">ปี พ.ศ.</th>
              </tr>
            </thead>
            <tbody>
              ${awards.map((a, i) => `
                <tr>
                  <td class="tc">${fmt(i + 1)}</td>
                  <td>${fmt(a.category || '-')}</td>
                  <td><strong>${fmt(a.title || '-')}</strong>${a.note ? `<br><span class="sub">${fmt(a.note)}</span>` : ''}</td>
                  <td>${fmt(a.issuer || '-')}</td>
                  <td class="tc">${a.yearBe ? fmt(a.yearBe) : (a.awardDate ? fmtDate(a.awardDate) : '-')}</td>
                </tr>
              `).join('')}
            </tbody>
          </table>
        </section>
      `);
    }

    const gp7BodyHtml = sections.length > 0
      ? `<section class="a4-flow">${sections.join('')}</section>`
      : '';

    // -------------------- C. ภาคผนวกภาพเกียรติบัตร/ใบประกาศ (จัดวาง 2 ภาพต่อ 1 หน้า A4) --------------------
    let certAppendixHtml = '';
    if (certImages.length > 0) {
      const pages = [];
      for (let i = 0; i < certImages.length; i += 2) {
        const pair = certImages.slice(i, i + 2);
        pages.push(`
          <section class="a4-page a4-appendix">
            <h3 class="sec-title" style="margin-top:0;">ภาคผนวก: ภาพเกียรติบัตรและใบประกาศนียบัตร ${certImages.length > 2 ? `(หน้า ${fmt(Math.floor(i / 2) + 1)})` : ''}</h3>
            <div class="cert-pair">
              ${pair.map(c => `
                <figure class="cert-figure">
                  <div class="cert-img-frame"><img src="${c.dataUrl}" alt="${escRaw(c.title)}" /></div>
                  <figcaption>
                    <strong>${fmt(c.title)}</strong>
                    ${c.sub ? `<span>${fmt(c.sub)}</span>` : ''}
                  </figcaption>
                </figure>
              `).join('')}
            </div>
          </section>
        `);
      }
      certAppendixHtml = pages.join('');
    }

    // -------------------- D. ผลงานเด่นและภาพกิจกรรมจากหน้าแฟ้มประวัติ (Portfolio) --------------------
    let portfolioHtml = '';
    if (selectedPortfolios.length > 0) {
      portfolioHtml = `
        <section class="a4-page a4-flow">
          <h3 class="sec-title" style="margin-top:0;">ผลงานเด่นและการปฏิบัติภารกิจสำคัญ (${fmt(selectedPortfolios.length)} ผลงาน)</h3>
          ${selectedPortfolios.map((pt, idx) => {
            const imgs = (Array.isArray(pt.images) ? pt.images : []).slice(0, 4).map(im => this._resolvePortfolioImgSrc(im)).filter(Boolean);
            return `
              <article class="port-item">
                <div class="port-item-head">
                  <span class="port-num">${fmt(idx + 1)}</span>
                  <div style="flex:1;min-width:0;">
                    <div class="port-title">${fmt(pt.title || 'ผลงาน')}</div>
                    <div class="port-meta">
                      ${pt.category ? `หมวด: ${fmt(pt.category)}` : ''}
                      ${pt.eventDateTH ? ` • วันที่: ${fmt(pt.eventDateTH)}` : ''}
                      ${pt.location ? ` • สถานที่: ${fmt(pt.location)}` : ''}
                    </div>
                  </div>
                </div>
                ${pt.detail ? `<div class="port-detail">${fmt(pt.detail).replace(/\n/g, '<br>')}</div>` : ''}
                ${imgs.length > 0 ? `
                  <div class="port-imgs ${imgs.length === 1 ? 'cols-1' : 'cols-2'}">
                    ${imgs.map(src => `<div class="port-img-box"><img src="${escRaw(src)}" alt="" referrerpolicy="no-referrer" /></div>`).join('')}
                  </div>
                ` : ''}
              </article>
            `;
          }).join('')}
        </section>
      `;
    }

    return `<!DOCTYPE html>
<html lang="th">
<head>
  <meta charset="UTF-8" />
  <meta name="viewport" content="width=device-width, initial-scale=1.0" />
  <title>${escRaw(opts.docTitle)} — ${escRaw(m.fullNameTh)}</title>
  <link rel="preconnect" href="https://fonts.googleapis.com" />
  <link rel="preconnect" href="https://fonts.gstatic.com" crossorigin />
  <link href="https://fonts.googleapis.com/css2?family=Sarabun:wght@400;500;600;700&display=swap" rel="stylesheet" />
  <style>
    @page { size: A4 portrait; margin: 14mm 15mm; }
    * { box-sizing: border-box; }
    html, body {
      margin: 0;
      padding: 0;
      background: #e2e8f0;
      color: #0f172a;
      font-family: 'TH Sarabun New', 'Sarabun', sans-serif;
      font-size: 15pt;
      line-height: 1.42;
      -webkit-print-color-adjust: exact;
      print-color-adjust: exact;
    }

    /* Sticky Toolbar (ซ่อนอัตโนมัติตอนสั่งพิมพ์) */
    .print-toolbar {
      position: sticky;
      top: 0;
      z-index: 99;
      background: #0f2544;
      color: #ffffff;
      padding: 10px 18px;
      display: flex;
      align-items: center;
      justify-content: space-between;
      gap: 12px;
      flex-wrap: wrap;
      box-shadow: 0 4px 16px rgba(0, 0, 0, 0.22);
      font-family: 'Sarabun', sans-serif;
      font-size: 14px;
    }
    .pt-btn {
      border: 1px solid rgba(255,255,255,0.28);
      background: rgba(255,255,255,0.12);
      color: #ffffff;
      padding: 7px 14px;
      border-radius: 8px;
      font-size: 14px;
      font-weight: 700;
      cursor: pointer;
      font-family: inherit;
    }
    .pt-btn.primary {
      background: #d97706;
      border-color: #f59e0b;
    }
    .pt-btn:hover { opacity: 0.92; }

    .paper-stage {
      width: 210mm;
      margin: 16px auto 32px;
      display: flex;
      flex-direction: column;
      gap: 16px;
    }
    .a4-page, .a4-flow {
      background: #ffffff;
      padding: 14mm 15mm;
      box-shadow: 0 8px 28px rgba(15, 23, 42, 0.14);
      border-radius: 4px;
    }
    .a4-cover {
      min-height: 295mm;
      display: flex;
      flex-direction: column;
      page-break-after: always;
    }
    .cover-frame {
      flex: 1;
      border: 2px solid ${primaryColor};
      padding: 14mm 12mm 10mm;
      display: flex;
      flex-direction: column;
      align-items: center;
      text-align: center;
      position: relative;
    }
    .cover-top-bar {
      position: absolute;
      top: 0; left: 0; right: 0;
      height: 8px;
      background: linear-gradient(90deg, ${primaryColor} 0%, ${accentColor} 100%);
    }
    .cover-kicker {
      font-size: 16pt;
      font-weight: 700;
      color: ${accentColor};
      margin-top: 8mm;
    }
    .cover-title {
      font-size: 25pt;
      font-weight: 700;
      color: ${primaryColor};
      margin: 4mm 0 3mm;
      line-height: 1.25;
    }
    .cover-rule {
      width: 65mm;
      height: 3px;
      background: ${accentColor};
      margin: 3mm 0 10mm;
    }
    .cover-photo-wrap {
      width: 44mm;
      height: 56mm;
      border: 2px solid ${primaryColor};
      border-radius: 6px;
      overflow: hidden;
      margin-bottom: 8mm;
      background: #f8fafc;
    }
    .cover-photo-wrap img { width: 100%; height: 100%; object-fit: cover; }
    .cover-monogram {
      width: 34mm;
      height: 34mm;
      border-radius: 50%;
      background: ${primaryColor};
      color: #ffffff;
      display: flex;
      align-items: center;
      justify-content: center;
      font-size: 36pt;
      font-weight: 700;
      border: 3px solid ${accentColor};
      margin-bottom: 8mm;
    }
    .cover-person-name { font-size: 22pt; font-weight: 700; color: ${primaryColor}; }
    .cover-person-en { font-size: 14pt; color: #475569; margin-top: 1mm; }
    .cover-person-pos { font-size: 17pt; font-weight: 600; color: #1e293b; margin-top: 3mm; }
    .cover-person-dept { font-size: 16pt; color: #334155; }
    .cover-toc {
      width: 100%;
      margin-top: auto;
      text-align: left;
      border-top: 1.5px solid ${primaryColor};
      padding-top: 5mm;
    }
    .cover-toc-head { font-size: 15pt; font-weight: 700; color: ${primaryColor}; margin-bottom: 2mm; }
    .cover-toc ul { margin: 0; padding-left: 7mm; font-size: 13.5pt; line-height: 1.5; }
    .cover-foot { margin-top: 6mm; font-size: 12pt; color: #64748b; }

    /* Header Banner inside Content */
    .doc-header-banner {
      display: flex;
      align-items: center;
      justify-content: space-between;
      gap: 12px;
      padding-bottom: 8px;
      margin-bottom: 10px;
      border-bottom: 3px solid ${primaryColor};
    }
    .doc-kicker { font-size: 13pt; font-weight: 700; color: ${accentColor}; }
    .doc-main-title { margin: 0; font-size: 20pt; font-weight: 700; color: ${primaryColor}; line-height: 1.2; }
    .doc-person-line { font-size: 14pt; color: #334155; margin-top: 2px; }
    .inline-photo {
      width: 28mm;
      height: 36mm;
      object-fit: cover;
      border-radius: 4px;
      border: 1.5px solid ${primaryColor};
      flex-shrink: 0;
    }

    .kv-table {
      width: 100%;
      border-collapse: collapse;
      margin-bottom: 10px;
      font-size: 14pt;
    }
    .kv-table th, .kv-table td {
      border: 1px solid #cbd5e1;
      padding: 5px 9px;
      vertical-align: top;
      text-align: left;
    }
    .kv-table th {
      width: 28%;
      background: ${tintBg};
      color: ${primaryColor};
      font-weight: 700;
    }
    .bio-box {
      padding: 8px 11px;
      border-left: 3.5px solid ${accentColor};
      background: ${tintBg};
      margin-bottom: 12px;
      font-size: 14pt;
    }

    .sec-block { margin-top: 12px; }
    .sec-title {
      font-size: 16pt;
      font-weight: 700;
      color: ${primaryColor};
      border-bottom: 2px solid ${accentColor};
      padding-bottom: 3px;
      margin: 10px 0 7px;
      page-break-after: avoid;
    }
    .data-table {
      width: 100%;
      border-collapse: collapse;
      font-size: 13.5pt;
    }
    .data-table th, .data-table td {
      border: 1px solid #cbd5e1;
      padding: 4px 7px;
      vertical-align: top;
    }
    .data-table thead th {
      background: ${tableHeadBg};
      color: ${tableHeadColor};
      font-weight: 700;
      text-align: center;
    }
    .data-table tbody tr { page-break-inside: avoid; }
    .tc { text-align: center; }
    .sub { font-size: 12pt; color: #475569; }

    /* Certificate Appendix (2 per page) */
    .a4-appendix {
      page-break-before: always;
      min-height: 270mm;
      display: flex;
      flex-direction: column;
    }
    .cert-pair {
      flex: 1;
      display: flex;
      flex-direction: column;
      gap: 10mm;
      justify-content: flex-start;
    }
    .cert-figure {
      margin: 0;
      padding: 4mm;
      border: 1px solid #cbd5e1;
      border-radius: 6px;
      background: #ffffff;
      page-break-inside: avoid;
      display: flex;
      flex-direction: column;
      align-items: center;
    }
    .cert-img-frame {
      width: 100%;
      height: 104mm;
      display: flex;
      align-items: center;
      justify-content: center;
      overflow: hidden;
    }
    .cert-img-frame img {
      max-width: 100%;
      max-height: 100%;
      object-fit: contain;
    }
    .cert-figure figcaption {
      margin-top: 3mm;
      text-align: center;
      font-size: 13.5pt;
      display: flex;
      flex-direction: column;
    }
    .cert-figure figcaption span { font-size: 12pt; color: #475569; }

    /* Portfolio Section */
    .port-item {
      border: 1px solid #cbd5e1;
      border-left: 4px solid ${primaryColor};
      border-radius: 6px;
      padding: 9px 11px;
      margin-bottom: 10px;
      page-break-inside: avoid;
    }
    .port-item-head { display: flex; align-items: flex-start; gap: 9px; margin-bottom: 5px; }
    .port-num {
      width: 24px;
      height: 24px;
      border-radius: 50%;
      background: ${primaryColor};
      color: #ffffff;
      display: inline-flex;
      align-items: center;
      justify-content: center;
      font-size: 12.5pt;
      font-weight: 700;
      flex-shrink: 0;
      margin-top: 2px;
    }
    .port-title { font-size: 15.5pt; font-weight: 700; color: ${primaryColor}; line-height: 1.28; }
    .port-meta { font-size: 12.5pt; color: #475569; }
    .port-detail { font-size: 13.5pt; margin: 5px 0 7px; color: #1e293b; }
    .port-imgs { display: grid; gap: 6px; margin-top: 6px; }
    .port-imgs.cols-1 { grid-template-columns: 1fr; }
    .port-imgs.cols-2 { grid-template-columns: repeat(2, minmax(0, 1fr)); }
    .port-img-box {
      border: 1px solid #e2e8f0;
      border-radius: 4px;
      overflow: hidden;
      height: 54mm;
      background: #f8fafc;
      display: flex;
      align-items: center;
      justify-content: center;
    }
    .port-imgs.cols-1 .port-img-box { height: 78mm; }
    .port-img-box img { width: 100%; height: 100%; object-fit: cover; }

    @media print {
      html, body { background: #ffffff; }
      .print-toolbar { display: none !important; }
      .paper-stage { width: auto; margin: 0; gap: 0; }
      .a4-page, .a4-flow { padding: 0; box-shadow: none; border-radius: 0; }
      .a4-cover { min-height: 266mm; }
      .a4-appendix { min-height: auto; }
    }
    @media screen and (max-width: 820px) {
      .paper-stage { width: 96%; }
      .a4-page, .a4-flow { padding: 14px; }
    }
  </style>
</head>
<body>
  <div class="print-toolbar">
    <div>
      <strong>📄 พรีวิวเอกสาร A4: ${escRaw(opts.docTitle)}</strong>
      <span style="opacity:0.8;margin-left:8px;">(${escRaw(m.fullNameTh)})</span>
    </div>
    <div style="display:flex;gap:8px;">
      <button type="button" class="pt-btn primary" onclick="window.print()">🖨️ พิมพ์ / บันทึกเป็น PDF</button>
      <button type="button" class="pt-btn" onclick="window.close()">ปิดหน้านี้</button>
    </div>
  </div>

  <main class="paper-stage">
    ${coverHtml}
    ${gp7BodyHtml}
    ${certAppendixHtml}
    ${portfolioHtml}
  </main>
</body>
</html>`;
  },

  _resolvePortfolioImgSrc(im) {
    if (!im) return '';
    if (typeof im === 'string') return im;
    if (im.dataUrl) return im.dataUrl;
    if (im.thumbUrl && /^https?:\/\//i.test(im.thumbUrl)) return im.thumbUrl;
    if (im.driveFileId) return `https://drive.google.com/thumbnail?id=${encodeURIComponent(im.driveFileId)}&sz=w1000`;
    if (im.url && /^https?:\/\//i.test(im.url)) return im.url;
    return '';
  }
});
