/**
 * js/07d_mod_pin_career.js (v8.0 — Phase 4: GP7 Civil Service Profile, Career Timeline, Education, Training, Awards & Royal Decorations)
 * ส่วนขยายของ NEXUS.MOD_PIN (ต้องโหลดต่อจาก js/07_mod_pin.js ใน index.html)
 * ประกอบด้วย:
 *   1. ศูนย์ข้อมูลพื้นฐาน ก.พ.7 (ยศ-ชื่อ-สกุล ไทย/อังกฤษ, ตำแหน่ง, สังกัด, วันเกิด, วันบรรจุ)
 *      พร้อมคำนวณอายุตัว, อายุราชการ (ปี-เดือน) และวันเกษียณอายุราชการ (30 ก.ย. ตามหลักเกณฑ์ 2 ต.ค.–31 ธ.ค.) อัตโนมัติ
 *   2. 5 หมวดย่อยครบโครงสร้าง:
 *      - ตำแหน่ง/ยศ (แสดงผลแบบ Career Timeline เรียงตามปี)
 *      - การศึกษา (วุฒิ/สาขา/สถาบัน/เกรด)
 *      - การฝึกอบรม/หลักสูตร (รวมยอดชั่วโมงอบรมอัตโนมัติ)
 *      - เกียรติบัตร/รางวัล/คำสั่งชมเชย
 *      - เครื่องราชอิสริยาภรณ์ (มีตัวเลือกชั้นตรามาตรฐานเติมชื่อเต็มอัตโนมัติ)
 *   3. ระบบแนบหลักฐาน (ภาพ/PDF) เก็บเข้า Private Drive ผ่าน wallet_save เดิม หรือเลือกจากเอกสารใน PIN Wallet / วางลิงก์ Drive
 *   4. ปุ่มคัดลอกประวัติย่อ 1 คลิก, ปุ่มส่งเกียรติบัตร/อบรมเข้าหน้าแฟ้มประวัติ (Portfolio) และเชื่อมต่อไปตัวจัดเล่ม A4 (js/07e_mod_pin_career_a4.js)
 */
window.NEXUS = window.NEXUS || {};
NEXUS.MOD_PIN = NEXUS.MOD_PIN || {};

Object.assign(NEXUS.MOD_PIN, {
  _careerData: null,
  _careerSubTab: 'positions', // 'positions' | 'educations' | 'trainings' | 'awards' | 'decorations'
  _careerSearch: '',
  _careerSaving: false,
  _careerPendingUploadFile: null,

  CAREER_SETTINGS_KEY: 'pin_career_v1',

  CAREER_POLICE_RANKS: [
    'พล.ต.อ.', 'พล.ต.ท.', 'พล.ต.ต.', 'พ.ต.อ.(พิเศษ)', 'พ.ต.อ.', 'พ.ต.ท.', 'พ.ต.ต.',
    'ร.ต.อ.', 'ร.ต.ท.', 'ร.ต.ต.', 'ด.ต.', 'จ.ส.ต.', 'ส.ต.อ.', 'ส.ต.ท.', 'ส.ต.ต.',
    'ว่าที่ พ.ต.อ.', 'ว่าที่ พ.ต.ท.', 'ว่าที่ พ.ต.ต.', 'ว่าที่ ร.ต.อ.', 'ว่าที่ ร.ต.ท.', 'ว่าที่ ร.ต.ต.'
  ],

  CAREER_EDU_LEVELS: [
    'ปริญญาเอก',
    'ปริญญาโท',
    'ปริญญาตรี',
    'โรงเรียนนายร้อยตำรวจ (นรต.)',
    'โรงเรียนนายสิบตำรวจ (นสต.)',
    'ประกาศนียบัตรบัณฑิต',
    'ปวส. / อนุปริญญา',
    'มัธยมศึกษาตอนปลาย / ปวช.',
    'อื่นๆ'
  ],

  CAREER_AWARD_CATS: [
    'เกียรติบัตร / โล่รางวัล',
    'คำสั่งชมเชย',
    'ข้าราชการตำรวจดีเด่น',
    'นวัตกรรม / งานวิจัย',
    'วิทยากร / ผู้ทรงคุณวุฒิ',
    'อื่นๆ'
  ],

  CAREER_DECORATION_PRESETS: [
    { code: 'บ.ม.',   name: 'เบญจมาภรณ์มงกุฎไทย' },
    { code: 'บ.ช.',   name: 'เบญจมาภรณ์ช้างเผือก' },
    { code: 'จ.ม.',   name: 'จัตุรถาภรณ์มงกุฎไทย' },
    { code: 'จ.ช.',   name: 'จัตุรถาภรณ์ช้างเผือก' },
    { code: 'ต.ม.',   name: 'ตริตาภรณ์มงกุฎไทย' },
    { code: 'ต.ช.',   name: 'ตริตาภรณ์ช้างเผือก' },
    { code: 'ท.ม.',   name: 'ทวีติยาภรณ์มงกุฎไทย' },
    { code: 'ท.ช.',   name: 'ทวีติยาภรณ์ช้างเผือก' },
    { code: 'ป.ม.',   name: 'ประถมาภรณ์มงกุฎไทย' },
    { code: 'ป.ช.',   name: 'ประถมาภรณ์ช้างเผือก' },
    { code: 'ม.ว.ม.', name: 'มหาวชิรมงกุฎ' },
    { code: 'ม.ป.ช.', name: 'มหาปรมาภรณ์ช้างเผือก' },
    { code: 'ร.จ.ม.', name: 'เหรียญจักรมาลา' },
    { code: 'ส.ช.',   name: 'เหรียญพิทักษ์เสรีชน' },
    { code: 'ร.ช.ด.', name: 'เหรียญราชการชายแดน' }
  ],

  CAREER_SUBTABS: [
    { key: 'positions',   label: 'ตำแหน่ง/ยศ',    icon: 'milestone',      color: '#1d4ed8' },
    { key: 'educations',  label: 'การศึกษา',      icon: 'graduation-cap', color: '#0f766e' },
    { key: 'trainings',   label: 'ฝึกอบรม',       icon: 'book-open-check', color: '#4338ca' },
    { key: 'awards',      label: 'เกียรติบัตร',    icon: 'trophy',         color: '#b45309' },
    { key: 'decorations', label: 'เครื่องราชฯ',   icon: 'medal',          color: '#991b1b' }
  ],

  /* ==================== 0. Scoped CSS ==================== */

  _injectCareerStylesOnce() {
    if (document.getElementById('nxPinCareerV80Styles')) return;
    const style = document.createElement('style');
    style.id = 'nxPinCareerV80Styles';
    style.textContent = `
      .gp7-wrap { display: flex; flex-direction: column; gap: 14px; }

      /* Executive Profile Banner */
      .gp7-hero {
        border-radius: 16px;
        padding: 18px 20px;
        background: linear-gradient(135deg, #091733 0%, #0f2544 62%, #1e3a8a 100%);
        color: #ffffff;
        border-bottom: 4px solid #d97706;
        box-shadow: 0 10px 26px rgba(9, 23, 51, 0.18);
        display: flex;
        flex-direction: column;
        gap: 14px;
      }
      .gp7-hero-top {
        display: flex;
        align-items: flex-start;
        justify-content: space-between;
        gap: 14px;
        flex-wrap: wrap;
      }
      .gp7-identity {
        display: flex;
        align-items: center;
        gap: 14px;
        flex: 1;
        min-width: 240px;
      }
      .gp7-avatar {
        width: 58px;
        height: 58px;
        border-radius: 16px;
        background: linear-gradient(145deg, #d97706, #b45309);
        color: #ffffff;
        display: inline-flex;
        align-items: center;
        justify-content: center;
        font-family: 'Prompt', sans-serif;
        font-size: 1.35rem;
        font-weight: 800;
        flex-shrink: 0;
        box-shadow: 0 6px 16px rgba(217, 119, 6, 0.32);
        overflow: hidden;
      }
      .gp7-avatar img {
        width: 100%;
        height: 100%;
        object-fit: cover;
      }
      .gp7-name {
        font-family: 'Prompt', sans-serif;
        font-size: 1.15rem;
        font-weight: 700;
        line-height: 1.3;
        color: #ffffff;
      }
      .gp7-name-en {
        font-size: 0.78rem;
        color: #cbd5e1;
        margin-top: 2px;
      }
      .gp7-pos {
        font-size: 0.85rem;
        color: #fde68a;
        font-weight: 600;
        margin-top: 4px;
      }
      .gp7-hero-btns {
        display: flex;
        align-items: center;
        gap: 7px;
        flex-wrap: wrap;
      }
      .gp7-hero-btn {
        display: inline-flex;
        align-items: center;
        gap: 6px;
        padding: 6px 12px;
        border-radius: 99px;
        font-size: 0.78rem;
        font-weight: 600;
        border: 1px solid rgba(255, 255, 255, 0.24);
        background: rgba(255, 255, 255, 0.12);
        color: #ffffff;
        cursor: pointer;
        transition: all 0.15s ease;
        white-space: nowrap;
      }
      .gp7-hero-btn:hover {
        background: rgba(255, 255, 255, 0.22);
        transform: translateY(-1px);
      }
      .gp7-hero-btn.is-gold {
        background: linear-gradient(135deg, #d97706, #b45309);
        border-color: rgba(253, 230, 138, 0.5);
        color: #ffffff;
      }
      .gp7-hero-btn svg { width: 14px; height: 14px; }

      /* Hero Stats Strip */
      .gp7-stats-grid {
        display: grid;
        grid-template-columns: repeat(4, minmax(0, 1fr));
        gap: 9px;
      }
      .gp7-stat-box {
        padding: 9px 11px;
        border-radius: 11px;
        background: rgba(255, 255, 255, 0.10);
        border: 1px solid rgba(255, 255, 255, 0.14);
      }
      .gp7-stat-lbl {
        font-size: 0.7rem;
        color: #cbd5e1;
      }
      .gp7-stat-val {
        font-family: 'Prompt', sans-serif;
        font-size: 0.92rem;
        font-weight: 700;
        color: #ffffff;
        margin-top: 2px;
        white-space: nowrap;
        overflow: hidden;
        text-overflow: ellipsis;
      }
      .gp7-stat-sub {
        font-size: 0.69rem;
        color: #fde68a;
        margin-top: 2px;
        white-space: nowrap;
        overflow: hidden;
        text-overflow: ellipsis;
      }

      /* Onboarding Alert */
      .gp7-onboard {
        padding: 13px 15px;
        border-radius: 13px;
        background: rgba(217, 119, 6, 0.08);
        border: 1.5px dashed #d97706;
        display: flex;
        align-items: center;
        justify-content: space-between;
        gap: 10px;
        flex-wrap: wrap;
      }

      /* Sub-tabs & Search Toolbar */
      .gp7-toolbar-card {
        padding: 13px 15px;
        border-radius: 14px;
        background: var(--bg-surface, #ffffff);
        border: 1px solid var(--border-color, #e2e8f0);
        display: flex;
        flex-direction: column;
        gap: 11px;
      }
      .gp7-subtabs {
        display: flex;
        align-items: center;
        gap: 6px;
        overflow-x: auto;
        flex-wrap: nowrap;
        padding-bottom: 2px;
        -webkit-overflow-scrolling: touch;
        scrollbar-width: none;
      }
      .gp7-subtabs::-webkit-scrollbar { display: none; }
      .gp7-subtab {
        display: inline-flex;
        align-items: center;
        gap: 6px;
        padding: 7px 12px;
        border-radius: 99px;
        border: 1px solid var(--border-color, #e2e8f0);
        background: var(--bg-subtle, #f8fafc);
        color: var(--text-secondary, #475569);
        font-size: 0.8rem;
        font-weight: 600;
        cursor: pointer;
        white-space: nowrap;
        flex-shrink: 0;
        transition: all 0.14s ease;
      }
      .gp7-subtab:hover {
        border-color: var(--navy-700, #1e3a8a);
        color: var(--text-primary, #0f172a);
      }
      .gp7-subtab.active {
        background: var(--navy-800, #0f2544);
        border-color: var(--navy-800, #0f2544);
        color: #ffffff;
      }
      .gp7-subtab svg { width: 14px; height: 14px; }
      .gp7-subtab-cnt {
        font-size: 0.7rem;
        font-weight: 700;
        padding: 1px 6px;
        border-radius: 99px;
        background: rgba(15, 23, 42, 0.08);
      }
      .gp7-subtab.active .gp7-subtab-cnt {
        background: rgba(255, 255, 255, 0.22);
        color: #fde68a;
      }
      .gp7-search-row {
        display: flex;
        align-items: center;
        gap: 8px;
        flex-wrap: wrap;
      }

      /* Timeline for Positions */
      .gp7-timeline {
        position: relative;
        padding-left: 22px;
        display: flex;
        flex-direction: column;
        gap: 11px;
      }
      .gp7-timeline::before {
        content: '';
        position: absolute;
        left: 7px;
        top: 10px;
        bottom: 10px;
        width: 2.5px;
        border-radius: 99px;
        background: linear-gradient(180deg, #1d4ed8 0%, #d97706 100%);
        opacity: 0.45;
      }
      .gp7-tl-item {
        position: relative;
      }
      .gp7-tl-dot {
        position: absolute;
        left: -20px;
        top: 16px;
        width: 12px;
        height: 12px;
        border-radius: 99px;
        background: #1d4ed8;
        border: 2.5px solid var(--bg-surface, #ffffff);
        box-shadow: 0 0 0 2px rgba(29, 78, 216, 0.24);
      }
      .gp7-tl-item:first-child .gp7-tl-dot {
        background: #d97706;
        box-shadow: 0 0 0 3px rgba(217, 119, 6, 0.28);
      }

      /* Standard Record Cards */
      .gp7-list {
        display: flex;
        flex-direction: column;
        gap: 10px;
      }
      .gp7-card {
        padding: 13px 15px;
        border-radius: 13px;
        background: var(--bg-surface, #ffffff);
        border: 1px solid var(--border-color, #e2e8f0);
        border-left: 4px solid var(--gp7-accent, #1d4ed8);
        display: flex;
        align-items: flex-start;
        justify-content: space-between;
        gap: 12px;
        box-shadow: var(--shadow-xs, 0 2px 8px rgba(15, 23, 42, 0.04));
      }
      .gp7-card-body { flex: 1; min-width: 0; }
      .gp7-card-title-row {
        display: flex;
        align-items: center;
        gap: 6px;
        flex-wrap: wrap;
      }
      .gp7-card-title {
        font-size: 0.94rem;
        font-weight: 700;
        color: var(--text-primary, #0f172a);
        line-height: 1.35;
        word-break: break-word;
      }
      .gp7-card-sub {
        font-size: 0.81rem;
        color: var(--text-secondary, #475569);
        margin-top: 4px;
        line-height: 1.48;
      }
      .gp7-card-meta {
        display: flex;
        align-items: center;
        gap: 8px;
        flex-wrap: wrap;
        margin-top: 6px;
        font-size: 0.74rem;
        color: var(--text-muted, #64748b);
      }
      .gp7-card-actions {
        display: flex;
        align-items: center;
        gap: 5px;
        flex-wrap: wrap;
        flex-shrink: 0;
      }

      @media (max-width: 780px) {
        .gp7-stats-grid { grid-template-columns: repeat(2, minmax(0, 1fr)); }
        .gp7-card { flex-direction: column; align-items: stretch; }
        .gp7-card-actions { justify-content: flex-end; border-top: 1px dashed var(--border-color, #e2e8f0); padding-top: 8px; }
      }
    `;
    document.head.appendChild(style);
  },

  /* ==================== 1. Data Lifecycle & Cloud Sync ==================== */

  _purgeSensitiveCareerStorage() {
    try { localStorage.removeItem(this._getCareerCacheKey()); } catch (e) {}
    if (NEXUS.STATE && NEXUS.STATE.settings) {
      delete NEXUS.STATE.settings[this.CAREER_SETTINGS_KEY];
    }
  },

  _resetCareerSession() {
    this._careerData = null;
    this._careerSearch = '';
    this._careerPendingUploadFile = null;
    this._purgeSensitiveCareerStorage();
  },

  _defaultCareerData() {
    const u = NEXUS.AUTH && NEXUS.AUTH.getRealUser ? NEXUS.AUTH.getRealUser() : null;
    const rawName = String((u && u.displayName) || '').trim();
    const parsedName = this._splitRankAndName(rawName);

    return {
      version: 1,
      profile: {
        rank: parsedName.rank,
        firstName: parsedName.firstName,
        lastName: parsedName.lastName,
        fullNameEn: '',
        position: String((u && u.position) || '').trim(),
        positionNo: '',
        department: '',
        branch: '',
        birthDate: '',
        startDate: '',
        bloodGroup: '',
        phone: '',
        email: '',
        photoDocId: '',
        bioSummary: ''
      },
      positions: [],
      educations: [],
      trainings: [],
      awards: [],
      decorations: [],
      updatedAt: ''
    };
  },

  _splitRankAndName(displayName) {
    const s = String(displayName || '').trim();
    if (!s) return { rank: '', firstName: '', lastName: '' };
    const m = s.match(/^((?:ว่าที่\s*)?(?:พล\.ต\.อ\.|พล\.ต\.ท\.|พล\.ต\.ต\.|พ\.ต\.อ\.\(พิเศษ\)|พ\.ต\.อ\.|พ\.ต\.ท\.|พ\.ต\.ต\.|ร\.ต\.อ\.|ร\.ต\.ท\.|ร\.ต\.ต\.|ด\.ต\.|จ\.ส\.ต\.|ส\.ต\.อ\.|ส\.ต\.ท\.|ส\.ต\.ต\.|นาย|นางสาว|นาง)(?:หญิง)?)\s*(.+)$/);
    const rank = m ? m[1].trim() : '';
    const rest = m ? m[2].trim() : s;
    const parts = rest.split(/\s+/).filter(Boolean);
    return {
      rank,
      firstName: parts[0] || '',
      lastName: parts.slice(1).join(' ')
    };
  },

  _normalizeCareerData(raw) {
    const def = this._defaultCareerData();
    if (!raw || typeof raw !== 'object') return def;

    const p = raw.profile && typeof raw.profile === 'object' ? raw.profile : {};
    const str = v => String(v == null ? '' : v).trim();

    return {
      version: 1,
      profile: {
        rank: str(p.rank || def.profile.rank),
        firstName: str(p.firstName || def.profile.firstName),
        lastName: str(p.lastName || def.profile.lastName),
        fullNameEn: str(p.fullNameEn),
        position: str(p.position || def.profile.position),
        positionNo: str(p.positionNo),
        department: str(p.department),
        branch: str(p.branch),
        birthDate: str(p.birthDate),
        startDate: str(p.startDate),
        bloodGroup: str(p.bloodGroup),
        phone: str(p.phone),
        email: str(p.email),
        photoDocId: str(p.photoDocId),
        bioSummary: str(p.bioSummary)
      },
      positions: Array.isArray(raw.positions) ? raw.positions.map((x, i) => ({
        id: str(x.id) || ('pos_' + Date.now() + '_' + i),
        effectiveDate: str(x.effectiveDate),
        endDate: str(x.endDate),
        rank: str(x.rank),
        title: str(x.title),
        department: str(x.department),
        orderNo: str(x.orderNo),
        note: str(x.note),
        attachDocId: str(x.attachDocId),
        attachUrl: str(x.attachUrl),
        attachLabel: str(x.attachLabel)
      })) : [],
      educations: Array.isArray(raw.educations) ? raw.educations.map((x, i) => ({
        id: str(x.id) || ('edu_' + Date.now() + '_' + i),
        level: str(x.level) || 'ปริญญาตรี',
        degree: str(x.degree),
        major: str(x.major),
        institution: str(x.institution),
        gradYearBe: str(x.gradYearBe),
        gpa: str(x.gpa),
        note: str(x.note),
        attachDocId: str(x.attachDocId),
        attachUrl: str(x.attachUrl),
        attachLabel: str(x.attachLabel)
      })) : [],
      trainings: Array.isArray(raw.trainings) ? raw.trainings.map((x, i) => ({
        id: str(x.id) || ('trn_' + Date.now() + '_' + i),
        courseName: str(x.courseName),
        batch: str(x.batch),
        organizer: str(x.organizer),
        startDate: str(x.startDate),
        endDate: str(x.endDate),
        yearBe: str(x.yearBe),
        hours: Math.max(0, Number(x.hours || 0)),
        note: str(x.note),
        attachDocId: str(x.attachDocId),
        attachUrl: str(x.attachUrl),
        attachLabel: str(x.attachLabel)
      })) : [],
      awards: Array.isArray(raw.awards) ? raw.awards.map((x, i) => ({
        id: str(x.id) || ('awd_' + Date.now() + '_' + i),
        title: str(x.title),
        issuer: str(x.issuer),
        awardDate: str(x.awardDate),
        yearBe: str(x.yearBe),
        category: str(x.category) || 'เกียรติบัตร / โล่รางวัล',
        note: str(x.note),
        attachDocId: str(x.attachDocId),
        attachUrl: str(x.attachUrl),
        attachLabel: str(x.attachLabel)
      })) : [],
      decorations: Array.isArray(raw.decorations) ? raw.decorations.map((x, i) => ({
        id: str(x.id) || ('dec_' + Date.now() + '_' + i),
        rankCode: str(x.rankCode),
        rankName: str(x.rankName),
        yearBe: str(x.yearBe),
        gazetteDate: str(x.gazetteDate),
        gazetteRef: str(x.gazetteRef),
        note: str(x.note),
        attachDocId: str(x.attachDocId),
        attachUrl: str(x.attachUrl),
        attachLabel: str(x.attachLabel)
      })) : [],
      updatedAt: str(raw.updatedAt)
    };
  },

  _getCareerCacheKey() {
    const u = NEXUS.AUTH && NEXUS.AUTH.getRealUser ? NEXUS.AUTH.getRealUser() : null;
    return `nexus_pin_career_v1_${u && u.userId ? u.userId : 'default'}`;
  },

  _initCareerData() {
    let raw = null;
    const settings = NEXUS.STATE && NEXUS.STATE.settings ? NEXUS.STATE.settings : {};
    const fromState = settings[this.CAREER_SETTINGS_KEY];

    if (fromState && typeof fromState === 'object') {
      raw = fromState;
    } else if (typeof fromState === 'string' && fromState.trim()) {
      try { raw = JSON.parse(fromState); } catch (e) {}
    }

    // ล้าง plaintext cache เก่าใน localStorage เพื่อไม่ให้ข้อมูล ก.พ.7 ค้างไว้ตอนล็อก PIN
    try { localStorage.removeItem(this._getCareerCacheKey()); } catch (e) {}

    this._careerData = this._normalizeCareerData(raw);
    this._sortCareerLists();
  },

  _sortCareerLists() {
    if (!this._careerData) return;
    const byDateDesc = (a, b, k) => String(b[k] || '').localeCompare(String(a[k] || ''));
    const byYearDesc = (a, b, k) => (Number(b[k] || 0) - Number(a[k] || 0));

    this._careerData.positions.sort((a, b) => byDateDesc(a, b, 'effectiveDate'));
    this._careerData.educations.sort((a, b) => byYearDesc(a, b, 'gradYearBe'));
    this._careerData.trainings.sort((a, b) => byDateDesc(a, b, 'startDate') || byYearDesc(a, b, 'yearBe'));
    this._careerData.awards.sort((a, b) => byDateDesc(a, b, 'awardDate') || byYearDesc(a, b, 'yearBe'));
    this._careerData.decorations.sort((a, b) => byYearDesc(a, b, 'yearBe') || byDateDesc(a, b, 'gazetteDate'));
  },

  async syncCareerFromCloud(silent = false) {
    try {
      if (!silent) NEXUS.UI.showLoading('กำลังซิงก์ข้อมูลประวัติ ก.พ.7 และเกียรติบัตร...');
      const res = await NEXUS.API.call('personal_settings_get');
      if (res && res.settings) {
        NEXUS.STATE.settings = Object.assign({}, NEXUS.STATE.settings || {}, res.settings);
      }
      this._initCareerData();
      if (NEXUS.APP && NEXUS.APP.saveLocalCache) NEXUS.APP.saveLocalCache();
      if (NEXUS.STATE.activeTab === 'personal_pin') this.render();
      if (!silent) NEXUS.UI.toast('ซิงก์ข้อมูลประวัติ ก.พ.7 เรียบร้อยแล้ว', 'success');
    } catch (err) {
      if (!silent) NEXUS.UI.toast(err.message || 'ซิงก์ข้อมูลประวัติ ก.พ.7 ไม่สำเร็จ', 'error');
    } finally {
      if (!silent) NEXUS.UI.hideLoading();
    }
  },

  async _saveCareerData(silent = false) {
    if (!this._careerData) return;
    this._sortCareerLists();
    this._careerData.updatedAt = new Date().toISOString();

    if (!NEXUS.STATE.settings) NEXUS.STATE.settings = {};
    NEXUS.STATE.settings[this.CAREER_SETTINGS_KEY] = this._careerData;

    // ไม่เขียนข้อมูล ก.พ.7 หลัง PIN ลง localStorage แบบ plaintext
    if (NEXUS.APP && NEXUS.APP.saveLocalCache) NEXUS.APP.saveLocalCache();

    this._careerSaving = true;
    try {
      await NEXUS.API.call('personal_settings_save', {
        key: this.CAREER_SETTINGS_KEY,
        value: this._careerData
      });
    } catch (err) {
      if (!silent) NEXUS.UI.toast(err.message || 'บันทึกประวัติ ก.พ.7 ลง Google Sheets ไม่สำเร็จ (เก็บไว้ในเครื่องแล้ว)', 'warning');
    } finally {
      this._careerSaving = false;
    }
  },

  _getCareerQuickBadge() {
    if (!this._careerData) this._initCareerData();
    const d = this._careerData;
    const total =
      (d.positions ? d.positions.length : 0) +
      (d.educations ? d.educations.length : 0) +
      (d.trainings ? d.trainings.length : 0) +
      (d.awards ? d.awards.length : 0) +
      (d.decorations ? d.decorations.length : 0);
    return total > 0 ? String(total) : 'ตั้งค่า';
  },

  /* ==================== 2. เครื่องยนต์คำนวณอายุตัว / อายุราชการ / วันเกษียณราชการ ==================== */

  _computeCareerMetrics() {
    if (!this._careerData) this._initCareerData();
    const p = this._careerData.profile || {};
    const now = new Date();
    const today = new Date(now.getFullYear(), now.getMonth(), now.getDate());

    const calcYearMonthDiff = (ymd) => {
      const m = String(ymd || '').match(/^(\d{4})-(\d{2})-(\d{2})/);
      if (!m) return null;
      const start = new Date(Number(m[1]), Number(m[2]) - 1, Number(m[3]));
      if (isNaN(start.getTime()) || start > today) return null;

      let years = today.getFullYear() - start.getFullYear();
      let months = today.getMonth() - start.getMonth();
      if (today.getDate() < start.getDate()) months--;
      if (months < 0) {
        years--;
        months += 12;
      }
      return { years: Math.max(0, years), months: Math.max(0, months), start };
    };

    const ageInfo = calcYearMonthDiff(p.birthDate);
    const serviceInfo = calcYearMonthDiff(p.startDate);

    // กฎเกษียณอายุราชการไทย (พ.ร.บ.บำเหน็จบำนาญ):
    // เกิด 1 ม.ค. – 1 ต.ค. พ.ศ. Y -> เกษียณ 30 ก.ย. พ.ศ. Y+60
    // เกิด 2 ต.ค. – 31 ธ.ค. พ.ศ. Y -> เกษียณ 30 ก.ย. พ.ศ. Y+61
    let retireInfo = null;
    const bm = String(p.birthDate || '').match(/^(\d{4})-(\d{2})-(\d{2})/);
    if (bm) {
      const bCe = Number(bm[1]);
      const bMon = Number(bm[2]); // 1..12
      const bDay = Number(bm[3]);
      const extraYear = (bMon > 10 || (bMon === 10 && bDay >= 2)) ? 1 : 0;
      const retireCe = bCe + 60 + extraYear;
      const retireBe = retireCe + 543;
      const retireDate = new Date(retireCe, 8, 30); // 30 ก.ย.
      const remYears = Math.max(0, Math.floor((retireDate.getTime() - today.getTime()) / (365.25 * 86400000)));
      retireInfo = {
        retireCe,
        retireBe,
        label: `30 ก.ย. ${retireBe}`,
        remYears,
        passed: today > retireDate
      };
    }

    const totalTrainingHours = (this._careerData.trainings || []).reduce((s, t) => s + Math.max(0, Number(t.hours || 0)), 0);
    const latestDec = (this._careerData.decorations || [])[0] || null;
    const highestEdu = (this._careerData.educations || [])[0] || null;
    const fullNameTh = [p.rank, p.firstName, p.lastName].filter(Boolean).join(' ').trim();

    return {
      fullNameTh: fullNameTh || 'ยังไม่ได้ระบุชื่อ-สกุล',
      ageInfo,
      serviceInfo,
      retireInfo,
      totalTrainingHours,
      latestDec,
      highestEdu
    };
  },

  /* ==================== 3. Render หน้าหลักของแท็บที่ 3 ==================== */

  _renderCareerTabHtml() {
    this._injectCareerStylesOnce();
    if (!this._careerData) this._initCareerData();

    const esc = NEXUS.UI.escapeHtml;
    const d = this._careerData;
    const p = d.profile;
    const m = this._computeCareerMetrics();
    const sub = this._careerSubTab || 'positions';
    const subMeta = this.CAREER_SUBTABS.find(t => t.key === sub) || this.CAREER_SUBTABS[0];

    const avatarInitial = (p.firstName || 'น').charAt(0).toUpperCase();
    const cachedAvatar = p.photoDocId && this._imageCache[p.photoDocId] ? this._imageCache[p.photoDocId].dataUrl : '';
    const isBasicEmpty = !p.birthDate && !p.startDate && !p.department;

    const subCountMap = {
      positions: d.positions.length,
      educations: d.educations.length,
      trainings: d.trainings.length,
      awards: d.awards.length,
      decorations: d.decorations.length
    };

    const canA4 = typeof this.openCareerA4BuilderModal === 'function';

    return `
      <div class="gp7-wrap">
        <!-- 1. Executive GP7 Profile Banner -->
        <section class="gp7-hero">
          <div class="gp7-hero-top">
            <div class="gp7-identity">
              <div class="gp7-avatar" id="gp7HeroAvatar">
                ${cachedAvatar ? `<img src="${cachedAvatar}" alt="รูปโปรไฟล์" />` : esc(avatarInitial)}
              </div>
              <div style="min-width:0;flex:1;">
                <div class="gp7-name">${esc(m.fullNameTh)}</div>
                ${p.fullNameEn ? `<div class="gp7-name-en">${esc(p.fullNameEn)}</div>` : ''}
                <div class="gp7-pos">
                  ${esc([p.position, p.department].filter(Boolean).join(' • ') || 'คลิก "แก้ไขข้อมูล ก.พ.7" เพื่อระบุตำแหน่งและสังกัด')}
                </div>
                ${(p.positionNo || p.branch) ? `
                  <div class="gp7-name-en" style="margin-top:3px;">
                    ${p.positionNo ? `เลขตำแหน่ง: ${esc(p.positionNo)}` : ''}
                    ${(p.positionNo && p.branch) ? ' • ' : ''}
                    ${p.branch ? `สายงาน: ${esc(p.branch)}` : ''}
                  </div>
                ` : ''}
              </div>
            </div>

            <div class="gp7-hero-btns">
              <button type="button" id="btnGp7EditProfile" class="gp7-hero-btn">
                <i data-lucide="user-pen"></i> แก้ไขข้อมูล ก.พ.7
              </button>
              <button type="button" id="btnGp7CopyBio" class="gp7-hero-btn" title="คัดลอกประวัติย่อทางการไปวาง Word / LINE">
                <i data-lucide="copy"></i> คัดลอกประวัติย่อ
              </button>
              <button type="button" id="btnGp7PrintCv" class="gp7-hero-btn" ${canA4 ? '' : 'title="ติดตั้ง js/07e_mod_pin_career_a4.js เพื่อใช้งาน"'}>
                <i data-lucide="file-text"></i> พิมพ์ CV 1 หน้า
              </button>
              <button type="button" id="btnGp7BuildA4" class="gp7-hero-btn is-gold" ${canA4 ? '' : 'title="ติดตั้ง js/07e_mod_pin_career_a4.js เพื่อใช้งาน"'}>
                <i data-lucide="book-open"></i> จัดเล่มแฟ้มผลงาน A4
              </button>
            </div>
          </div>

          <div class="gp7-stats-grid">
            <div class="gp7-stat-box">
              <div class="gp7-stat-lbl">อายุราชการ</div>
              <div class="gp7-stat-val">
                ${m.serviceInfo ? `${m.serviceInfo.years} ปี ${m.serviceInfo.months} เดือน` : 'ยังไม่ระบุ'}
              </div>
              <div class="gp7-stat-sub">
                ${p.startDate ? `บรรจุ ${esc(NEXUS.UI.formatDateTH(p.startDate))}` : 'ใส่วันบรรจุใน ก.พ.7'}
              </div>
            </div>

            <div class="gp7-stat-box">
              <div class="gp7-stat-lbl">เกษียณอายุราชการ</div>
              <div class="gp7-stat-val">
                ${m.retireInfo ? esc(m.retireInfo.label) : 'ยังไม่ระบุ'}
              </div>
              <div class="gp7-stat-sub">
                ${m.ageInfo ? `อายุ ${m.ageInfo.years} ปี • เหลือ ~${m.retireInfo ? m.retireInfo.remYears : 0} ปี` : 'ใส่วันเกิดใน ก.พ.7'}
              </div>
            </div>

            <div class="gp7-stat-box">
              <div class="gp7-stat-lbl">การฝึกอบรม</div>
              <div class="gp7-stat-val">${d.trainings.length} หลักสูตร</div>
              <div class="gp7-stat-sub">สะสมรวม ${m.totalTrainingHours.toLocaleString('th-TH')} ชั่วโมง</div>
            </div>

            <div class="gp7-stat-box">
              <div class="gp7-stat-lbl">เกียรติบัตร &amp; เครื่องราชฯ</div>
              <div class="gp7-stat-val">${d.awards.length} รางวัล</div>
              <div class="gp7-stat-sub">
                ${m.latestDec ? `ล่าสุด: ${esc(m.latestDec.rankCode || m.latestDec.rankName)} (${esc(m.latestDec.yearBe || '-')})` : `เครื่องราชฯ ${d.decorations.length} ชั้นตรา`}
              </div>
            </div>
          </div>
        </section>

        ${isBasicEmpty ? `
          <div class="gp7-onboard">
            <div style="flex:1;min-width:220px;">
              <strong class="text-sm">เริ่มต้นกรอกข้อมูลพื้นฐาน ก.พ.7 (วันเกิด / วันบรรจุ / สังกัด)</strong>
              <div class="text-xs text-muted" style="margin-top:2px;">
                ระบบจะคำนวณอายุราชการ วันเกษียณ (30 ก.ย.) และเตรียมหน้าปกแฟ้มประวัติผลงาน A4 ให้อัตโนมัติ
              </div>
            </div>
            <button type="button" id="btnGp7OnboardProfile" class="btn btn-primary btn-sm">
              <i data-lucide="user-pen"></i> กรอกข้อมูลพื้นฐานเลย
            </button>
          </div>
        ` : ''}

        <!-- 2. แถบ 5 หมวดย่อย + ค้นหา + ปุ่มเพิ่มรายการ -->
        <div class="gp7-toolbar-card">
          <div class="gp7-subtabs" id="gp7SubTabs" role="tablist">
            ${this.CAREER_SUBTABS.map(t => `
              <button type="button" class="gp7-subtab ${sub === t.key ? 'active' : ''}" data-gp7-sub="${t.key}" role="tab" aria-selected="${sub === t.key}">
                <i data-lucide="${t.icon}"></i>
                <span>${esc(t.label)}</span>
                <span class="gp7-subtab-cnt">${subCountMap[t.key] || 0}</span>
              </button>
            `).join('')}
          </div>

          <div class="gp7-search-row">
            <div class="input-with-icon" style="flex:1;min-width:200px;">
              <i data-lucide="search"></i>
              <input
                type="search"
                id="gp7SearchInput"
                class="form-control"
                value="${esc(this._careerSearch)}"
                placeholder="ค้นหาในหมวด${esc(subMeta.label)}..."
              />
            </div>

            <button type="button" id="btnGp7AddItem" class="btn btn-primary btn-sm" style="white-space:nowrap;">
              <i data-lucide="plus"></i> เพิ่ม${esc(subMeta.label)}
            </button>
          </div>
        </div>

        <!-- 3. พื้นที่แสดงรายการของหมวดย่อยที่เลือก -->
        <div id="gp7SubBodyHost">
          ${this._renderCareerSubListHtml(sub)}
        </div>
      </div>
    `;
  },

  _renderCareerSubListHtml(sub) {
    const esc = NEXUS.UI.escapeHtml;
    const q = String(this._careerSearch || '').trim().toLowerCase();
    const list = Array.isArray(this._careerData[sub]) ? this._careerData[sub] : [];

    const filtered = !q ? list : list.filter(it => {
      const hay = Object.values(it || {}).join(' ').toLowerCase();
      return hay.includes(q);
    });

    const subMeta = this.CAREER_SUBTABS.find(t => t.key === sub) || this.CAREER_SUBTABS[0];

    if (filtered.length === 0) {
      return `
        <div class="empty-state" style="padding:28px 16px;">
          <i data-lucide="${subMeta.icon}" style="color:${subMeta.color};"></i>
          <h3 style="margin-bottom:6px;">
            ${list.length === 0 ? `ยังไม่มีรายการในหมวด${esc(subMeta.label)}` : 'ไม่พบรายการที่ตรงกับคำค้นหา'}
          </h3>
          <p class="text-sm text-muted" style="margin-bottom:14px;">
            ${list.length === 0
              ? `กดปุ่ม "+ เพิ่ม${esc(subMeta.label)}" เพื่อเก็บประวัติและแนบไฟล์หลักฐานไว้จัดเล่ม A4 ในอนาคต`
              : 'ลองเปลี่ยนหรือล้างคำค้นหาใหม่อีกครั้ง'}
          </p>
          <button type="button" id="btnGp7EmptyAdd" class="btn btn-primary btn-sm">
            <i data-lucide="plus"></i> เพิ่ม${esc(subMeta.label)}แรก
          </button>
        </div>
      `;
    }

    const canPortfolio = NEXUS.RBAC && NEXUS.RBAC.canAccessApp('portfolio');

    const renderAttachBtn = (it) => {
      if (it.attachDocId) {
        return `
          <button type="button" class="btn btn-outline btn-sm" data-gp7-view-doc="${esc(it.attachDocId)}" style="font-size:0.74rem;padding:4px 9px;">
            <i data-lucide="paperclip"></i> ${esc(it.attachLabel || 'ดูหลักฐาน')}
          </button>
        `;
      }
      if (it.attachUrl && /^https?:\/\//i.test(it.attachUrl)) {
        return `
          <a href="${(NEXUS.UI && NEXUS.UI.safeUrl ? NEXUS.UI.safeUrl(it.attachUrl) : '#')}" target="_blank" rel="noopener noreferrer" class="btn btn-outline btn-sm" style="font-size:0.74rem;padding:4px 9px;">
            <i data-lucide="external-link"></i> ${esc(it.attachLabel || 'เปิดหลักฐาน')}
          </a>
        `;
      }
      return '';
    };

    const renderActions = (it, allowPushPortfolio = false) => `
      <div class="gp7-card-actions">
        ${renderAttachBtn(it)}
        ${allowPushPortfolio && canPortfolio ? `
          <button type="button" class="btn btn-gold btn-sm" data-gp7-to-port="${esc(sub)}:${esc(it.id)}" style="font-size:0.74rem;padding:4px 9px;" title="ส่งรายการนี้ไปสร้างเป็นการ์ดในหน้า แฟ้มประวัติผลงาน (Portfolio)">
            <i data-lucide="send"></i> ส่งเข้าแฟ้มผลงาน
          </button>
        ` : ''}
        <button type="button" class="btn-icon-sm" data-gp7-edit="${esc(sub)}:${esc(it.id)}" title="แก้ไข"><i data-lucide="pencil"></i></button>
        <button type="button" class="btn-icon-sm" data-gp7-del="${esc(sub)}:${esc(it.id)}" title="ลบ" style="color:var(--danger);"><i data-lucide="trash-2"></i></button>
      </div>
    `;

    // 1. หมวดตำแหน่ง/ยศ -> แสดงแบบเส้นไทม์ไลน์ (Career Timeline)
    if (sub === 'positions') {
      return `
        <div class="gp7-timeline">
          ${filtered.map((it, idx) => `
            <div class="gp7-tl-item">
              <span class="gp7-tl-dot" aria-hidden="true"></span>
              <article class="gp7-card" style="--gp7-accent:${idx === 0 ? '#d97706' : '#1d4ed8'};">
                <div class="gp7-card-body">
                  <div class="gp7-card-title-row">
                    ${it.rank ? `<span class="badge badge-navy">${esc(it.rank)}</span>` : ''}
                    <span class="gp7-card-title">${esc(it.title || 'ตำแหน่งรับราชการ')}</span>
                    ${idx === 0 && !it.endDate ? `<span class="badge badge-gold" style="font-size:0.68rem;">ปัจจุบัน</span>` : ''}
                  </div>
                  ${it.department ? `<div class="gp7-card-sub">🏛️ ${esc(it.department)}</div>` : ''}
                  <div class="gp7-card-meta">
                    ${it.effectiveDate ? `<span>📅 ${esc(NEXUS.UI.formatDateTH(it.effectiveDate))}${it.endDate ? ` – ${esc(NEXUS.UI.formatDateTH(it.endDate))}` : ' – ปัจจุบัน'}</span>` : ''}
                    ${it.orderNo ? `<span>• 📄 คำสั่ง: ${esc(it.orderNo)}</span>` : ''}
                    ${it.note ? `<span>• ${esc(it.note)}</span>` : ''}
                  </div>
                </div>
                ${renderActions(it, false)}
              </article>
            </div>
          `).join('')}
        </div>
      `;
    }

    // 2. หมวดการศึกษา
    if (sub === 'educations') {
      return `
        <div class="gp7-list">
          ${filtered.map(it => `
            <article class="gp7-card" style="--gp7-accent:#0f766e;">
              <div class="gp7-card-body">
                <div class="gp7-card-title-row">
                  <span class="badge badge-success">${esc(it.level || 'การศึกษา')}</span>
                  <span class="gp7-card-title">${esc(it.degree || it.major || 'วุฒิการศึกษา')}</span>
                  ${it.gradYearBe ? `<span class="badge badge-muted">พ.ศ. ${esc(it.gradYearBe)}</span>` : ''}
                </div>
                <div class="gp7-card-sub">
                  ${it.major ? `สาขาวิชา: <strong>${esc(it.major)}</strong>` : ''}
                  ${(it.major && it.institution) ? ' • ' : ''}
                  ${it.institution ? `สถาบัน: ${esc(it.institution)}` : ''}
                </div>
                <div class="gp7-card-meta">
                  ${it.gpa ? `<span>เกรดเฉลี่ย: ${esc(it.gpa)}</span>` : ''}
                  ${it.note ? `<span>• ${esc(it.note)}</span>` : ''}
                </div>
              </div>
              ${renderActions(it, false)}
            </article>
          `).join('')}
        </div>
      `;
    }

    // 3. หมวดฝึกอบรม
    if (sub === 'trainings') {
      return `
        <div class="gp7-list">
          ${filtered.map(it => `
            <article class="gp7-card" style="--gp7-accent:#4338ca;">
              <div class="gp7-card-body">
                <div class="gp7-card-title-row">
                  <span class="gp7-card-title">🎓 ${esc(it.courseName || 'หลักสูตรฝึกอบรม')}</span>
                  ${it.batch ? `<span class="badge badge-navy" style="font-size:0.7rem;">รุ่น ${esc(it.batch)}</span>` : ''}
                  ${it.hours > 0 ? `<span class="badge badge-gold" style="font-size:0.7rem;">${it.hours} ชม.</span>` : ''}
                </div>
                ${it.organizer ? `<div class="gp7-card-sub">หน่วยงานผู้จัด: ${esc(it.organizer)}</div>` : ''}
                <div class="gp7-card-meta">
                  ${it.startDate ? `<span>📅 ${esc(NEXUS.UI.formatDateTH(it.startDate))}${it.endDate && it.endDate !== it.startDate ? ` – ${esc(NEXUS.UI.formatDateTH(it.endDate))}` : ''}</span>` : (it.yearBe ? `<span>📅 ปี พ.ศ. ${esc(it.yearBe)}</span>` : '')}
                  ${it.note ? `<span>• ${esc(it.note)}</span>` : ''}
                </div>
              </div>
              ${renderActions(it, true)}
            </article>
          `).join('')}
        </div>
      `;
    }

    // 4. หมวดเกียรติบัตร / รางวัล
    if (sub === 'awards') {
      return `
        <div class="gp7-list">
          ${filtered.map(it => `
            <article class="gp7-card" style="--gp7-accent:#b45309;">
              <div class="gp7-card-body">
                <div class="gp7-card-title-row">
                  <span class="badge badge-gold">${esc(it.category || 'เกียรติบัตร')}</span>
                  <span class="gp7-card-title">🏆 ${esc(it.title || 'เกียรติบัตร / รางวัล')}</span>
                  ${it.yearBe ? `<span class="badge badge-navy" style="font-size:0.7rem;">ปี ${esc(it.yearBe)}</span>` : ''}
                </div>
                ${it.issuer ? `<div class="gp7-card-sub">ผู้มอบ / หน่วยงาน: ${esc(it.issuer)}</div>` : ''}
                <div class="gp7-card-meta">
                  ${it.awardDate ? `<span>📅 วันที่ได้รับ: ${esc(NEXUS.UI.formatDateTH(it.awardDate))}</span>` : ''}
                  ${it.note ? `<span>• ${esc(it.note)}</span>` : ''}
                </div>
              </div>
              ${renderActions(it, true)}
            </article>
          `).join('')}
        </div>
      `;
    }

    // 5. หมวดเครื่องราชอิสริยาภรณ์
    return `
      <div class="gp7-list">
        ${filtered.map(it => `
          <article class="gp7-card" style="--gp7-accent:#991b1b;">
            <div class="gp7-card-body">
              <div class="gp7-card-title-row">
                ${it.rankCode ? `<span class="badge badge-maroon">${esc(it.rankCode)}</span>` : ''}
                <span class="gp7-card-title">🎖️ ${esc(it.rankName || it.rankCode || 'เครื่องราชอิสริยาภรณ์')}</span>
                ${it.yearBe ? `<span class="badge badge-navy">พ.ศ. ${esc(it.yearBe)}</span>` : ''}
              </div>
              <div class="gp7-card-meta">
                ${it.gazetteDate ? `<span>📅 ประกาศราชกิจจาฯ: ${esc(NEXUS.UI.formatDateTH(it.gazetteDate))}</span>` : ''}
                ${it.gazetteRef ? `<span>• เล่ม/ตอน: ${esc(it.gazetteRef)}</span>` : ''}
                ${it.note ? `<span>• ${esc(it.note)}</span>` : ''}
              </div>
            </div>
            ${renderActions(it, false)}
          </article>
        `).join('')}
      </div>
    `;
  },

  /* ==================== 4. Event Binding ของแท็บ ก.พ.7 ==================== */

  _bindCareerTabEvents(el) {
    // โหลดรูปโปรไฟล์จาก Private Drive หากตั้งค่า photoDocId ไว้แต่ยังไม่อยู่ในแคช
    const p = this._careerData && this._careerData.profile;
    if (p && p.photoDocId && !this._imageCache[p.photoDocId]) {
      this.loadDocImage(p.photoDocId).then(imgObj => {
        const av = document.getElementById('gp7HeroAvatar');
        if (av && imgObj && imgObj.dataUrl && String(imgObj.mimeType || '').startsWith('image/')) {
          av.innerHTML = `<img src="${imgObj.dataUrl}" alt="รูปโปรไฟล์" />`;
        }
      }).catch(() => {});
    }

    const bind = (sel, fn) => {
      const node = el.querySelector(sel);
      if (node) node.addEventListener('click', fn);
    };

    bind('#btnGp7EditProfile', () => this.openCareerProfileModal());
    bind('#btnGp7OnboardProfile', () => this.openCareerProfileModal());
    bind('#btnGp7CopyBio', () => this._copyFormalCareerBio());
    bind('#btnGp7AddItem', () => this.openCareerItemModal(this._careerSubTab, null));

    bind('#btnGp7PrintCv', () => {
      if (typeof this.openCareerA4BuilderModal === 'function') {
        this.openCareerA4BuilderModal('cv');
      } else {
        NEXUS.UI.toast('กรุณาติดตั้งไฟล์ js/07e_mod_pin_career_a4.js เพื่อพิมพ์ประวัติย่อและจัดเล่ม A4', 'info');
      }
    });

    bind('#btnGp7BuildA4', () => {
      if (typeof this.openCareerA4BuilderModal === 'function') {
        this.openCareerA4BuilderModal('full');
      } else {
        NEXUS.UI.toast('กรุณาติดตั้งไฟล์ js/07e_mod_pin_career_a4.js เพื่อจัดเล่มแฟ้มประวัติผลงาน A4', 'info');
      }
    });

    el.querySelectorAll('#gp7SubTabs [data-gp7-sub]').forEach(btn => {
      btn.addEventListener('click', () => {
        const next = btn.getAttribute('data-gp7-sub') || 'positions';
        if (next === this._careerSubTab) return;
        this._careerSubTab = next;
        this._careerSearch = '';
        this.render();
      });
    });

    const searchInp = el.querySelector('#gp7SearchInput');
    if (searchInp) {
      searchInp.addEventListener('input', (e) => {
        this._careerSearch = String(e.target.value || '');
        const host = el.querySelector('#gp7SubBodyHost');
        if (host) {
          host.innerHTML = this._renderCareerSubListHtml(this._careerSubTab);
          this._bindCareerSubBodyEvents(host);
          if (window.lucide) window.lucide.createIcons({ nodes: [host] });
        }
      });
    }

    const bodyHost = el.querySelector('#gp7SubBodyHost');
    if (bodyHost) this._bindCareerSubBodyEvents(bodyHost);
  },

  _bindCareerSubBodyEvents(scope) {
    const btnEmpty = scope.querySelector('#btnGp7EmptyAdd');
    if (btnEmpty) btnEmpty.addEventListener('click', () => this.openCareerItemModal(this._careerSubTab, null));

    scope.querySelectorAll('[data-gp7-view-doc]').forEach(btn => {
      btn.addEventListener('click', () => this._viewCareerAttachedDoc(btn.getAttribute('data-gp7-view-doc')));
    });

    scope.querySelectorAll('[data-gp7-edit]').forEach(btn => {
      btn.addEventListener('click', () => {
        const [sub, id] = String(btn.getAttribute('data-gp7-edit') || '').split(':');
        const list = this._careerData[sub] || [];
        const item = list.find(x => x.id === id);
        if (item) this.openCareerItemModal(sub, item);
      });
    });

    scope.querySelectorAll('[data-gp7-del]').forEach(btn => {
      btn.addEventListener('click', () => {
        const [sub, id] = String(btn.getAttribute('data-gp7-del') || '').split(':');
        const list = this._careerData[sub] || [];
        const item = list.find(x => x.id === id);
        if (item) this._confirmDeleteCareerItem(sub, item);
      });
    });

    scope.querySelectorAll('[data-gp7-to-port]').forEach(btn => {
      btn.addEventListener('click', () => {
        const [sub, id] = String(btn.getAttribute('data-gp7-to-port') || '').split(':');
        const list = this._careerData[sub] || [];
        const item = list.find(x => x.id === id);
        if (item) this._openSendCareerToPortfolioModal(sub, item);
      });
    });
  },

  async _viewCareerAttachedDoc(docId) {
    if (!docId) return;
    const doc = this._items.find(x => x.id === docId);
    if (doc && typeof this.openDocPreview === 'function') {
      this.openDocPreview(doc);
      return;
    }

    // กรณีเอกสารยังไม่อยู่ในรายการที่แสดง ให้ดึงภาพผ่าน loadDocImage โดยตรง
    try {
      NEXUS.UI.showLoading('กำลังดึงไฟล์หลักฐานจาก Private Drive...');
      const imgObj = await this.loadDocImage(docId);
      if (imgObj && imgObj.dataUrl && String(imgObj.mimeType || '').startsWith('image/')) {
        NEXUS.UI.openLightbox(imgObj.dataUrl, imgObj.fileName || 'หลักฐานประกอบ ก.พ.7');
      } else if (imgObj && imgObj.dataUrl) {
        const a = document.createElement('a');
        a.href = imgObj.dataUrl;
        a.download = imgObj.fileName || 'evidence.pdf';
        a.click();
      } else {
        NEXUS.UI.toast('ไม่พบไฟล์หลักฐาน (อาจถูกลบออกจากกระเป๋าเอกสารแล้ว)', 'warning');
      }
    } catch (err) {
      NEXUS.UI.toast(err.message || 'เปิดดูไฟล์หลักฐานไม่สำเร็จ', 'error');
    } finally {
      NEXUS.UI.hideLoading();
    }
  },

  /* ==================== 5. Modal แก้ไขข้อมูลพื้นฐาน ก.พ.7 ==================== */

  openCareerProfileModal() {
    if (!this._careerData) this._initCareerData();
    const esc = NEXUS.UI.escapeHtml;
    const p = this._careerData.profile;
    const imageDocs = this._items.filter(d => this._isPreviewableImageDoc(d));

    const bodyHtml = `
      <form id="gp7ProfileForm" class="auth-form">
        <div class="form-row">
          <div class="form-group">
            <label for="gp7Rank">ยศ / คำนำหน้า</label>
            <input type="text" id="gp7Rank" list="gp7RankDatalist" value="${esc(p.rank)}" placeholder="เช่น ร.ต.อ. / พ.ต.ต." />
            <datalist id="gp7RankDatalist">
              ${this.CAREER_POLICE_RANKS.map(r => `<option value="${esc(r)}"></option>`).join('')}
            </datalist>
          </div>
          <div class="form-group">
            <label for="gp7FirstName">ชื่อ <span style="color:var(--danger);">*</span></label>
            <input type="text" id="gp7FirstName" value="${esc(p.firstName)}" placeholder="ระบุชื่อ" required />
          </div>
          <div class="form-group">
            <label for="gp7LastName">นามสกุล <span style="color:var(--danger);">*</span></label>
            <input type="text" id="gp7LastName" value="${esc(p.lastName)}" placeholder="ระบุนามสกุล" required />
          </div>
        </div>

        <div class="form-row">
          <div class="form-group">
            <label for="gp7FullNameEn">ชื่อ-สกุล (ภาษาอังกฤษ)</label>
            <input type="text" id="gp7FullNameEn" value="${esc(p.fullNameEn)}" placeholder="เช่น Pol.Capt. Watchaiyanun ..." />
          </div>
          <div class="form-group">
            <label for="gp7PositionNo">เลขที่ตำแหน่ง</label>
            <input type="text" id="gp7PositionNo" value="${esc(p.positionNo)}" placeholder="เช่น 001234" />
          </div>
        </div>

        <div class="form-row">
          <div class="form-group">
            <label for="gp7Position">ตำแหน่งปัจจุบัน</label>
            <input type="text" id="gp7Position" value="${esc(p.position)}" placeholder="เช่น รองสารวัตร..." />
          </div>
          <div class="form-group">
            <label for="gp7Department">สังกัด / หน่วยงาน</label>
            <input type="text" id="gp7Department" value="${esc(p.department)}" placeholder="เช่น กผอ. สยศ.ตร." />
          </div>
        </div>

        <div class="form-row">
          <div class="form-group">
            <label for="gp7BirthDate">วันเดือนปีเกิด (คำนวณอายุและวันเกษียณ)</label>
            <input type="date" id="gp7BirthDate" value="${esc(this._toInputDate(p.birthDate))}" />
          </div>
          <div class="form-group">
            <label for="gp7StartDate">วันบรรจุเข้ารับราชการ (คำนวณอายุราชการ)</label>
            <input type="date" id="gp7StartDate" value="${esc(this._toInputDate(p.startDate))}" />
          </div>
        </div>

        <div class="form-row">
          <div class="form-group">
            <label for="gp7Branch">สายงาน / เหล่า</label>
            <input type="text" id="gp7Branch" value="${esc(p.branch)}" placeholder="เช่น อำนวยการและสนับสนุน / ป้องกันปราบปราม / สอบสวน" />
          </div>
          <div class="form-group">
            <label for="gp7Blood">หมู่โลหิต</label>
            <select id="gp7Blood">
              <option value="">- ไม่ระบุ -</option>
              ${['A', 'B', 'AB', 'O', 'A+', 'A-', 'B+', 'B-', 'AB+', 'AB-', 'O+', 'O-'].map(bg => `<option value="${bg}"${p.bloodGroup === bg ? ' selected' : ''}>${bg}</option>`).join('')}
            </select>
          </div>
        </div>

        <div class="form-row">
          <div class="form-group">
            <label for="gp7Phone">เบอร์โทรศัพท์ติดต่อ</label>
            <input type="text" id="gp7Phone" value="${esc(p.phone)}" placeholder="เช่น 08x-xxx-xxxx" />
          </div>
          <div class="form-group">
            <label for="gp7Email">อีเมลราชการ / ส่วนตัว</label>
            <input type="email" id="gp7Email" value="${esc(p.email)}" placeholder="เช่น name@royalthaipolice.go.th" />
          </div>
        </div>

        <div class="form-group">
          <label for="gp7PhotoDocId">รูปภาพประจำตัวสำหรับหน้าปกเล่ม A4 (เลือกจากรูปในกระเป๋าบัตร PIN Wallet)</label>
          <select id="gp7PhotoDocId">
            <option value="">- ไม่ใส่รูปประจำตัว (ใช้ตัวอักษรย่อ) -</option>
            ${imageDocs.map(doc => `<option value="${esc(doc.id)}"${p.photoDocId === doc.id ? ' selected' : ''}>${esc(doc.title)}</option>`).join('')}
          </select>
        </div>

        <div class="form-group">
          <label for="gp7BioSummary">สรุปความเชี่ยวชาญ / หน้าที่ความรับผิดชอบหลัก (แสดงใน CV และหน้าแรกเล่ม A4)</label>
          <textarea id="gp7BioSummary" rows="3" placeholder="เช่น ปฏิบัติหน้าที่ด้านการวางแผน วิเคราะห์ข้อมูลสถิติ การมีส่วนร่วมของประชาชน และพัฒนาระบบงานดิจิทัล...">${esc(p.bioSummary)}</textarea>
        </div>
      </form>
    `;

    const footerHtml = `
      <button type="button" class="btn btn-outline" onclick="NEXUS.UI.closeModal()">ยกเลิก</button>
      <button type="button" id="btnGp7SaveProfile" class="btn btn-primary">
        <i data-lucide="save"></i> บันทึกข้อมูล ก.พ.7
      </button>
    `;

    NEXUS.UI.openModal('ข้อมูลพื้นฐานรับราชการ (ก.พ.7)', bodyHtml, footerHtml, { large: true });

    const save = async () => {
      const val = id => String((document.getElementById(id) || {}).value || '').trim();
      const firstName = val('gp7FirstName');
      const lastName = val('gp7LastName');
      if (!firstName) return NEXUS.UI.toast('กรุณาระบุชื่อ', 'error');

      this._careerData.profile = {
        rank: val('gp7Rank'),
        firstName,
        lastName,
        fullNameEn: val('gp7FullNameEn'),
        position: val('gp7Position'),
        positionNo: val('gp7PositionNo'),
        department: val('gp7Department'),
        branch: val('gp7Branch'),
        birthDate: val('gp7BirthDate'),
        startDate: val('gp7StartDate'),
        bloodGroup: val('gp7Blood'),
        phone: val('gp7Phone'),
        email: val('gp7Email'),
        photoDocId: val('gp7PhotoDocId'),
        bioSummary: val('gp7BioSummary')
      };

      NEXUS.UI.showLoading('กำลังบันทึกข้อมูลพื้นฐาน ก.พ.7...');
      try {
        await this._saveCareerData();
        NEXUS.UI.closeModal();
        this.render();
        NEXUS.UI.toast('บันทึกข้อมูลพื้นฐาน ก.พ.7 เรียบร้อยแล้ว', 'success');
      } finally {
        NEXUS.UI.hideLoading();
      }
    };

    const form = document.getElementById('gp7ProfileForm');
    if (form) form.addEventListener('submit', (e) => { e.preventDefault(); save(); });
    const btn = document.getElementById('btnGp7SaveProfile');
    if (btn) btn.addEventListener('click', save);
  },

  /* ==================== 6. Modal เพิ่ม / แก้ไข รายการทั้ง 5 หมวดย่อย + แนบหลักฐานส่วนตัว ==================== */

  openCareerItemModal(sub, editItem = null) {
    const isEdit = Boolean(editItem);
    const esc = NEXUS.UI.escapeHtml;
    const subMeta = this.CAREER_SUBTABS.find(t => t.key === sub) || this.CAREER_SUBTABS[0];
    const it = editItem || {};
    this._careerPendingUploadFile = null;

    const curBeYear = String(new Date().getFullYear() + 543);
    const walletDocsWithFiles = this._items.filter(d => d.hasFile);

    let fieldsHtml = '';
    if (sub === 'positions') {
      fieldsHtml = `
        <div class="form-row">
          <div class="form-group">
            <label for="gp7F_rank">ยศ ณ ตำแหน่งนี้</label>
            <input type="text" id="gp7F_rank" list="gp7RankListItem" value="${esc(it.rank || this._careerData.profile.rank)}" placeholder="เช่น ร.ต.อ." />
            <datalist id="gp7RankListItem">${this.CAREER_POLICE_RANKS.map(r => `<option value="${esc(r)}"></option>`).join('')}</datalist>
          </div>
          <div class="form-group">
            <label for="gp7F_title">ชื่อตำแหน่ง <span style="color:var(--danger);">*</span></label>
            <input type="text" id="gp7F_title" value="${esc(it.title)}" placeholder="เช่น รองสารวัตร..." required />
          </div>
        </div>
        <div class="form-group">
          <label for="gp7F_department">สังกัด / หน่วยงาน</label>
          <input type="text" id="gp7F_department" value="${esc(it.department)}" placeholder="เช่น กผอ. สยศ.ตร. / สน.พญาไท" />
        </div>
        <div class="form-row">
          <div class="form-group">
            <label for="gp7F_effectiveDate">วันที่มีผล (ตามคำสั่ง)</label>
            <input type="date" id="gp7F_effectiveDate" value="${esc(this._toInputDate(it.effectiveDate))}" />
          </div>
          <div class="form-group">
            <label for="gp7F_endDate">ถึงวันที่ (เว้นว่าง = ปัจจุบัน)</label>
            <input type="date" id="gp7F_endDate" value="${esc(this._toInputDate(it.endDate))}" />
          </div>
        </div>
        <div class="form-group">
          <label for="gp7F_orderNo">เลขที่คำสั่งแต่งตั้ง / เลื่อนยศ</label>
          <input type="text" id="gp7F_orderNo" value="${esc(it.orderNo)}" placeholder="เช่น คำสั่ง ตร. ที่ 123/2568 ลว. ..." />
        </div>
      `;
    } else if (sub === 'educations') {
      fieldsHtml = `
        <div class="form-row">
          <div class="form-group">
            <label for="gp7F_level">ระดับการศึกษา</label>
            <select id="gp7F_level">
              ${this.CAREER_EDU_LEVELS.map(lv => `<option value="${esc(lv)}"${(it.level || 'ปริญญาตรี') === lv ? ' selected' : ''}>${esc(lv)}</option>`).join('')}
            </select>
          </div>
          <div class="form-group">
            <label for="gp7F_gradYearBe">ปี พ.ศ. ที่สำเร็จการศึกษา</label>
            <input type="text" inputmode="numeric" id="gp7F_gradYearBe" value="${esc(it.gradYearBe)}" placeholder="เช่น 2560" />
          </div>
        </div>
        <div class="form-row">
          <div class="form-group">
            <label for="gp7F_degree">ชื่อวุฒิการศึกษา <span style="color:var(--danger);">*</span></label>
            <input type="text" id="gp7F_degree" value="${esc(it.degree)}" placeholder="เช่น รัฐประศาสนศาสตรบัณฑิต (รป.บ.)" required />
          </div>
          <div class="form-group">
            <label for="gp7F_major">สาขาวิชา / วิชาเอก</label>
            <input type="text" id="gp7F_major" value="${esc(it.major)}" placeholder="เช่น การบริหารงานตำรวจ / นิติศาสตร์" />
          </div>
        </div>
        <div class="form-row">
          <div class="form-group">
            <label for="gp7F_institution">สถาบันการศึกษา</label>
            <input type="text" id="gp7F_institution" value="${esc(it.institution)}" placeholder="เช่น โรงเรียนนายร้อยตำรวจ / มหาวิทยาลัย..." />
          </div>
          <div class="form-group">
            <label for="gp7F_gpa">เกรดเฉลี่ยสะสม (เว้นว่างได้)</label>
            <input type="text" id="gp7F_gpa" value="${esc(it.gpa)}" placeholder="เช่น 3.50" />
          </div>
        </div>
      `;
    } else if (sub === 'trainings') {
      fieldsHtml = `
        <div class="form-group">
          <label for="gp7F_courseName">ชื่อหลักสูตร / โครงการฝึกอบรม <span style="color:var(--danger);">*</span></label>
          <input type="text" id="gp7F_courseName" value="${esc(it.courseName)}" placeholder="เช่น หลักสูตรสารวัตร / การวิเคราะห์ข้อมูลอาชญากรรม" required />
        </div>
        <div class="form-row">
          <div class="form-group">
            <label for="gp7F_organizer">หน่วยงานผู้จัด</label>
            <input type="text" id="gp7F_organizer" value="${esc(it.organizer)}" placeholder="เช่น บช.ศ. / สยศ.ตร. / ก.พ." />
          </div>
          <div class="form-group">
            <label for="gp7F_batch">รุ่นที่ (เว้นว่างได้)</label>
            <input type="text" id="gp7F_batch" value="${esc(it.batch)}" placeholder="เช่น รุ่นที่ 125" />
          </div>
        </div>
        <div class="form-row">
          <div class="form-group">
            <label for="gp7F_startDate">วันที่เริ่มอบรม</label>
            <input type="date" id="gp7F_startDate" value="${esc(this._toInputDate(it.startDate))}" />
          </div>
          <div class="form-group">
            <label for="gp7F_endDate">วันที่สิ้นสุด</label>
            <input type="date" id="gp7F_endDate" value="${esc(this._toInputDate(it.endDate))}" />
          </div>
        </div>
        <div class="form-row">
          <div class="form-group">
            <label for="gp7F_yearBe">ปี พ.ศ.</label>
            <input type="text" inputmode="numeric" id="gp7F_yearBe" value="${esc(it.yearBe || curBeYear)}" placeholder="เช่น ${curBeYear}" />
          </div>
          <div class="form-group">
            <label for="gp7F_hours">จำนวนชั่วโมงอบรม (ชม.)</label>
            <input type="number" id="gp7F_hours" min="0" step="0.5" value="${Number(it.hours || 0)}" placeholder="เช่น 30" />
          </div>
        </div>
      `;
    } else if (sub === 'awards') {
      fieldsHtml = `
        <div class="form-group">
          <label for="gp7F_title">ชื่อเกียรติบัตร / รางวัล / คำสั่งชมเชย <span style="color:var(--danger);">*</span></label>
          <input type="text" id="gp7F_title" value="${esc(it.title)}" placeholder="เช่น ข้าราชการตำรวจปฏิบัติหน้าที่ดีเด่น ประจำปี 2569" required />
        </div>
        <div class="form-row">
          <div class="form-group">
            <label for="gp7F_category">ประเภท</label>
            <select id="gp7F_category">
              ${this.CAREER_AWARD_CATS.map(c => `<option value="${esc(c)}"${(it.category || 'เกียรติบัตร / โล่รางวัล') === c ? ' selected' : ''}>${esc(c)}</option>`).join('')}
            </select>
          </div>
          <div class="form-group">
            <label for="gp7F_issuer">หน่วยงาน / ผู้มอบ</label>
            <input type="text" id="gp7F_issuer" value="${esc(it.issuer)}" placeholder="เช่น สำนักงานตำรวจแห่งชาติ / ผบช.สยศ.ตร." />
          </div>
        </div>
        <div class="form-row">
          <div class="form-group">
            <label for="gp7F_awardDate">วันที่ได้รับ (ตามหน้าใบประกาศ)</label>
            <input type="date" id="gp7F_awardDate" value="${esc(this._toInputDate(it.awardDate))}" />
          </div>
          <div class="form-group">
            <label for="gp7F_yearBe">ปี พ.ศ.</label>
            <input type="text" inputmode="numeric" id="gp7F_yearBe" value="${esc(it.yearBe || curBeYear)}" placeholder="เช่น ${curBeYear}" />
          </div>
        </div>
      `;
    } else {
      // decorations
      fieldsHtml = `
        <div class="form-row">
          <div class="form-group">
            <label for="gp7F_rankCode">อักษรย่อชั้นตรา (แตะเลือกเติมชื่อเต็มอัตโนมัติ)</label>
            <select id="gp7F_decPreset">
              <option value="">-- เลือกชั้นตราเครื่องราชฯ --</option>
              ${this.CAREER_DECORATION_PRESETS.map(pr => `<option value="${esc(pr.code)}"${it.rankCode === pr.code ? ' selected' : ''}>${esc(pr.code)} — ${esc(pr.name)}</option>`).join('')}
            </select>
          </div>
          <div class="form-group">
            <label for="gp7F_yearBe">ปี พ.ศ. ที่ได้รับพระราชทาน <span style="color:var(--danger);">*</span></label>
            <input type="text" inputmode="numeric" id="gp7F_yearBe" value="${esc(it.yearBe || curBeYear)}" placeholder="เช่น ${curBeYear}" required />
          </div>
        </div>
        <div class="form-row">
          <div class="form-group">
            <label for="gp7F_rankCodeInp">อักษรย่อ</label>
            <input type="text" id="gp7F_rankCodeInp" value="${esc(it.rankCode)}" placeholder="เช่น จ.ช., ต.ม., ร.จ.ม." />
          </div>
          <div class="form-group">
            <label for="gp7F_rankName">ชื่อเต็มชั้นตรา <span style="color:var(--danger);">*</span></label>
            <input type="text" id="gp7F_rankName" value="${esc(it.rankName)}" placeholder="เช่น จัตุรถาภรณ์ช้างเผือก" required />
          </div>
        </div>
        <div class="form-row">
          <div class="form-group">
            <label for="gp7F_gazetteDate">วันที่ประกาศราชกิจจานุเบกษา</label>
            <input type="date" id="gp7F_gazetteDate" value="${esc(this._toInputDate(it.gazetteDate))}" />
          </div>
          <div class="form-group">
            <label for="gp7F_gazetteRef">อ้างอิงราชกิจจาฯ (เล่ม / ตอน / หน้า)</label>
            <input type="text" id="gp7F_gazetteRef" value="${esc(it.gazetteRef)}" placeholder="เช่น เล่ม 141 ตอนพิเศษ ... ข" />
          </div>
        </div>
      `;
    }

    const bodyHtml = `
      <form id="gp7ItemForm" class="auth-form">
        ${fieldsHtml}

        <div class="form-group">
          <label for="gp7F_note">รายละเอียดเพิ่มเติม / หมายเหตุ</label>
          <textarea id="gp7F_note" rows="2" placeholder="ระบุรายละเอียดสำคัญสำหรับนำไปแสดงในแฟ้มประวัติ...">${esc(it.note)}</textarea>
        </div>

        <!-- โซนแนบหลักฐาน (รูปเกียรติบัตร / ใบประกาศ / คำสั่ง) -->
        <div class="card" style="padding:12px 14px;background:var(--bg-subtle);display:flex;flex-direction:column;gap:9px;">
          <div style="display:flex;align-items:center;justify-content:space-between;gap:8px;flex-wrap:wrap;">
            <strong class="text-sm">📎 หลักฐานประกอบ (ใบประกาศ / เกียรติบัตร / คำสั่ง)</strong>
            <span class="text-xs text-muted">เก็บส่วนตัวใน Private Drive (ดึงลงภาคผนวก A4 ได้)</span>
          </div>

          <div class="dropzone" id="gp7AttachDropzone" style="padding:12px;">
            <i data-lucide="file-up" style="width:22px;height:22px;"></i>
            <div id="gp7AttachFileLbl" style="font-weight:600;font-size:0.84rem;">
              ${it.attachDocId
                ? `แนบไฟล์ในคลังลับไว้แล้ว (${esc(it.attachLabel || 'เอกสารแนบ')}) — คลิกเพื่ออัปโหลดไฟล์ใหม่แทน`
                : 'คลิกอัปโหลดภาพเกียรติบัตร/PDF (ไม่เกิน 12 MB) หรือลากมาวางที่นี่'}
            </div>
            <input type="file" id="gp7AttachFileInput" accept="image/*,application/pdf" class="hidden" />
          </div>

          <div class="form-row">
            <div class="form-group" style="margin-bottom:0;">
              <label for="gp7F_attachDocId">หรือเลือกเอกสารที่มีอยู่แล้วในกระเป๋าบัตร</label>
              <select id="gp7F_attachDocId">
                <option value="">- ไม่ผูกเอกสารเดิม -</option>
                ${walletDocsWithFiles.map(d => `<option value="${esc(d.id)}"${it.attachDocId === d.id ? ' selected' : ''}>${esc(d.title)}</option>`).join('')}
              </select>
            </div>
            <div class="form-group" style="margin-bottom:0;">
              <label for="gp7F_attachUrl">หรือวางลิงก์ Google Drive / URL</label>
              <input type="url" id="gp7F_attachUrl" value="${esc(it.attachUrl)}" placeholder="https://drive.google.com/..." />
            </div>
          </div>
        </div>
      </form>
    `;

    const footerHtml = `
      <button type="button" class="btn btn-outline" onclick="NEXUS.UI.closeModal()">ยกเลิก</button>
      <button type="button" id="btnGp7SaveItem" class="btn btn-primary">
        <i data-lucide="save"></i> ${isEdit ? 'บันทึกการแก้ไข' : `เพิ่ม${esc(subMeta.label)}`}
      </button>
    `;

    NEXUS.UI.openModal(
      isEdit ? `แก้ไข${subMeta.label}` : `เพิ่ม${subMeta.label}ใหม่`,
      bodyHtml,
      footerHtml,
      { large: true }
    );

    // เติมชื่อเต็มเครื่องราชฯ อัตโนมัติเมื่อเลือกจาก Preset
    const decPreset = document.getElementById('gp7F_decPreset');
    if (decPreset) {
      decPreset.addEventListener('change', () => {
        const found = this.CAREER_DECORATION_PRESETS.find(pr => pr.code === decPreset.value);
        if (found) {
          const codeEl = document.getElementById('gp7F_rankCodeInp');
          const nameEl = document.getElementById('gp7F_rankName');
          if (codeEl) codeEl.value = found.code;
          if (nameEl) nameEl.value = found.name;
        }
      });
    }

    // อัปเดตปี พ.ศ. อัตโนมัติเมื่อเลือกวันที่ (training/award)
    const syncBeFromDate = (dateId, yearId) => {
      const dEl = document.getElementById(dateId);
      const yEl = document.getElementById(yearId);
      if (!dEl || !yEl) return;
      dEl.addEventListener('change', () => {
        const m = String(dEl.value || '').match(/^(\d{4})-/);
        if (m) yEl.value = String(Number(m[1]) + 543);
      });
    };
    syncBeFromDate('gp7F_startDate', 'gp7F_yearBe');
    syncBeFromDate('gp7F_awardDate', 'gp7F_yearBe');

    // ผูก Dropzone อัปโหลดหลักฐาน
    const dz = document.getElementById('gp7AttachDropzone');
    const finp = document.getElementById('gp7AttachFileInput');
    const flbl = document.getElementById('gp7AttachFileLbl');
    const pickFile = (file) => {
      if (!file) return;
      const mb = file.size / (1024 * 1024);
      if (mb > 12) return NEXUS.UI.toast(`ไฟล์ขนาด ${mb.toFixed(1)} MB เกินขีดจำกัด 12 MB`, 'error');
      this._careerPendingUploadFile = file;
      if (flbl) flbl.textContent = `พร้อมอัปโหลด: ${file.name} (${mb.toFixed(2)} MB)`;
    };
    if (dz && finp) {
      dz.addEventListener('click', () => finp.click());
      finp.addEventListener('change', (e) => { if (e.target.files && e.target.files[0]) pickFile(e.target.files[0]); });
      dz.addEventListener('dragover', (e) => { e.preventDefault(); dz.classList.add('dragover'); });
      dz.addEventListener('dragleave', () => dz.classList.remove('dragover'));
      dz.addEventListener('drop', (e) => {
        e.preventDefault();
        dz.classList.remove('dragover');
        if (e.dataTransfer.files && e.dataTransfer.files[0]) pickFile(e.dataTransfer.files[0]);
      });
    }

    const saveItem = async () => {
      const val = id => String((document.getElementById(id) || {}).value || '').trim();
      let record = null;
      let docTitleHint = '';

      if (sub === 'positions') {
        const title = val('gp7F_title');
        if (!title) return NEXUS.UI.toast('กรุณาระบุชื่อตำแหน่ง', 'error');
        docTitleHint = `คำสั่งแต่งตั้ง ${title}`;
        record = {
          id: isEdit ? it.id : ('pos_' + Date.now()),
          rank: val('gp7F_rank'),
          title,
          department: val('gp7F_department'),
          effectiveDate: val('gp7F_effectiveDate'),
          endDate: val('gp7F_endDate'),
          orderNo: val('gp7F_orderNo'),
          note: val('gp7F_note')
        };
      } else if (sub === 'educations') {
        const degree = val('gp7F_degree');
        if (!degree) return NEXUS.UI.toast('กรุณาระบุชื่อวุฒิการศึกษา', 'error');
        docTitleHint = `วุฒิการศึกษา ${degree}`;
        record = {
          id: isEdit ? it.id : ('edu_' + Date.now()),
          level: val('gp7F_level') || 'ปริญญาตรี',
          degree,
          major: val('gp7F_major'),
          institution: val('gp7F_institution'),
          gradYearBe: val('gp7F_gradYearBe'),
          gpa: val('gp7F_gpa'),
          note: val('gp7F_note')
        };
      } else if (sub === 'trainings') {
        const courseName = val('gp7F_courseName');
        if (!courseName) return NEXUS.UI.toast('กรุณาระบุชื่อหลักสูตรฝึกอบรม', 'error');
        docTitleHint = `ใบประกาศ ${courseName}`;
        record = {
          id: isEdit ? it.id : ('trn_' + Date.now()),
          courseName,
          batch: val('gp7F_batch'),
          organizer: val('gp7F_organizer'),
          startDate: val('gp7F_startDate'),
          endDate: val('gp7F_endDate'),
          yearBe: val('gp7F_yearBe'),
          hours: Math.max(0, Number((document.getElementById('gp7F_hours') || {}).value || 0)),
          note: val('gp7F_note')
        };
      } else if (sub === 'awards') {
        const title = val('gp7F_title');
        if (!title) return NEXUS.UI.toast('กรุณาระบุชื่อเกียรติบัตรหรือรางวัล', 'error');
        docTitleHint = `เกียรติบัตร ${title}`;
        record = {
          id: isEdit ? it.id : ('awd_' + Date.now()),
          title,
          category: val('gp7F_category') || 'เกียรติบัตร / โล่รางวัล',
          issuer: val('gp7F_issuer'),
          awardDate: val('gp7F_awardDate'),
          yearBe: val('gp7F_yearBe'),
          note: val('gp7F_note')
        };
      } else {
        const rankName = val('gp7F_rankName');
        const yearBe = val('gp7F_yearBe');
        if (!rankName) return NEXUS.UI.toast('กรุณาระบุชื่อชั้นตราเครื่องราชฯ', 'error');
        docTitleHint = `เครื่องราชฯ ${rankName}`;
        record = {
          id: isEdit ? it.id : ('dec_' + Date.now()),
          rankCode: val('gp7F_rankCodeInp'),
          rankName,
          yearBe,
          gazetteDate: val('gp7F_gazetteDate'),
          gazetteRef: val('gp7F_gazetteRef'),
          note: val('gp7F_note')
        };
      }

      let attachDocId = val('gp7F_attachDocId');
      const attachUrl = val('gp7F_attachUrl');
      let attachLabel = it.attachLabel || '';

      try {
        // หากมีการเลือกอัปโหลดไฟล์ใหม่ -> บันทึกเข้า Private Drive ผ่าน wallet_save เดิม
        if (this._careerPendingUploadFile) {
          NEXUS.UI.showLoading('กำลังอัปโหลดไฟล์หลักฐานเข้าโฟลเดอร์ส่วนตัว (Private Drive)...');
          const filePayload = await this._prepareFilePayload(this._careerPendingUploadFile);
          const saveDocRes = await this.callApi('wallet_save', {
            id: '',
            docType: 'other',
            title: `[ก.พ.7] ${docTitleHint}`.slice(0, 120),
            holderName: this._computeCareerMetrics().fullNameTh,
            notes: `หลักฐานประกอบประวัติ ก.พ.7 หมวด ${subMeta.label}`,
            file: filePayload
          });
          if (saveDocRes && saveDocRes.item) {
            this._items.unshift(saveDocRes.item);
            attachDocId = saveDocRes.item.id;
            attachLabel = this._careerPendingUploadFile.name;
            if (String(filePayload.mimeType || '').startsWith('image/')) {
              this._imageCache[saveDocRes.item.id] = {
                id: saveDocRes.item.id,
                dataUrl: `data:${filePayload.mimeType};base64,${filePayload.base64}`,
                mimeType: filePayload.mimeType,
                fileName: filePayload.fileName
              };
            }
          }
        } else if (attachDocId) {
          const pickedDoc = this._items.find(d => d.id === attachDocId);
          attachLabel = pickedDoc ? pickedDoc.title : (attachLabel || 'ดูหลักฐาน');
        } else if (attachUrl) {
          attachLabel = 'เปิดลิงก์หลักฐาน';
        } else {
          attachLabel = '';
        }

        record.attachDocId = attachDocId;
        record.attachUrl = attachUrl;
        record.attachLabel = attachLabel;

        NEXUS.UI.showLoading('กำลังบันทึกข้อมูลประวัติ ก.พ.7...');
        const arr = this._careerData[sub];
        if (isEdit) {
          const idx = arr.findIndex(x => x.id === it.id);
          if (idx >= 0) arr[idx] = record;
        } else {
          arr.unshift(record);
        }

        this._careerPendingUploadFile = null;
        await this._saveCareerData();
        NEXUS.UI.closeModal();
        this.render();
        NEXUS.UI.toast(isEdit ? `อัปเดต${subMeta.label}แล้ว` : `เพิ่ม${subMeta.label}เรียบร้อยแล้ว`, 'success');
      } catch (err) {
        NEXUS.UI.toast(err.message || 'บันทึกข้อมูลไม่สำเร็จ', 'error');
      } finally {
        NEXUS.UI.hideLoading();
      }
    };

    const form = document.getElementById('gp7ItemForm');
    if (form) form.addEventListener('submit', (e) => { e.preventDefault(); saveItem(); });
    const btn = document.getElementById('btnGp7SaveItem');
    if (btn) btn.addEventListener('click', saveItem);
  },

  _confirmDeleteCareerItem(sub, item) {
    const esc = NEXUS.UI.escapeHtml;
    const label = item.title || item.courseName || item.degree || item.rankName || 'รายการนี้';
    const bodyHtml = `<p>ต้องการลบรายการ <strong>"${esc(label)}"</strong> ออกจากประวัติ ก.พ.7 ใช่หรือไม่?</p>`;
    const footerHtml = `
      <button type="button" class="btn btn-outline" onclick="NEXUS.UI.closeModal()">ยกเลิก</button>
      <button type="button" id="btnGp7ConfirmDel" class="btn btn-maroon"><i data-lucide="trash-2"></i> ยืนยันการลบ</button>
    `;

    NEXUS.UI.openModal('ยืนยันการลบรายการประวัติ', bodyHtml, footerHtml);
    const btn = document.getElementById('btnGp7ConfirmDel');
    if (btn) {
      btn.addEventListener('click', async () => {
        this._careerData[sub] = (this._careerData[sub] || []).filter(x => x.id !== item.id);
        await this._saveCareerData();
        NEXUS.UI.closeModal();
        this.render();
        NEXUS.UI.toast('ลบรายการเรียบร้อยแล้ว', 'info');
      });
    }
  },

  /* ==================== 7. ส่งเกียรติบัตร/อบรมเข้าหน้า แฟ้มประวัติผลงาน (Portfolio) & คัดลอกประวัติย่อ ==================== */

  _openSendCareerToPortfolioModal(sub, item) {
    const esc = NEXUS.UI.escapeHtml;
    const isTraining = sub === 'trainings';
    const title = isTraining ? item.courseName : item.title;
    const category = isTraining ? 'อบรม/สัมมนา' : 'รางวัล/เกียรติบัตร';
    const dateTH = isTraining
      ? (item.startDate ? NEXUS.UI.formatDateTH(item.startDate) : (item.yearBe ? `ปี ${item.yearBe}` : ''))
      : (item.awardDate ? NEXUS.UI.formatDateTH(item.awardDate) : (item.yearBe ? `ปี ${item.yearBe}` : ''));
    const org = isTraining ? item.organizer : item.issuer;
    const detail = [
      isTraining && item.batch ? `รุ่นที่: ${item.batch}` : '',
      isTraining && item.hours ? `ระยะเวลาอบรม: ${item.hours} ชั่วโมง` : '',
      org ? `หน่วยงาน: ${org}` : '',
      item.note || ''
    ].filter(Boolean).join('\n');

    const bodyHtml = `
      <p class="text-sm" style="margin-bottom:10px;">
        สร้างรายการใหม่ในหน้า <strong>แฟ้มประวัติผลงาน (Portfolio)</strong> จากข้อมูลนี้ทันที:
      </p>
      <div class="card" style="padding:11px 13px;background:var(--bg-subtle);font-size:0.84rem;line-height:1.55;">
        <div><strong>หัวข้อ:</strong> ${esc(title)}</div>
        <div><strong>หมวดหมู่:</strong> ${esc(category)}</div>
        <div><strong>วันที่:</strong> ${esc(dateTH || '-')}</div>
        ${org ? `<div><strong>หน่วยงาน:</strong> ${esc(org)}</div>` : ''}
      </div>
      <p class="text-xs text-muted" style="margin-top:8px;">
        หมายเหตุ: หากมีภาพเกียรติบัตรแนบอยู่ใน Private Drive ระบบจะส่งภาพสำเนาประกอบเข้าโฟลเดอร์ Portfolio ให้อัตโนมัติด้วย
      </p>
    `;

    const footerHtml = `
      <button type="button" class="btn btn-outline" onclick="NEXUS.UI.closeModal()">ยกเลิก</button>
      <button type="button" id="btnGp7ConfirmToPort" class="btn btn-primary">
        <i data-lucide="send"></i> ส่งเข้าแฟ้มประวัติผลงาน
      </button>
    `;

    NEXUS.UI.openModal('ส่งเข้าแฟ้มประวัติผลงาน (Portfolio)', bodyHtml, footerHtml);
    const btn = document.getElementById('btnGp7ConfirmToPort');
    if (btn) {
      btn.addEventListener('click', async () => {
        try {
          NEXUS.UI.showLoading('กำลังส่งรายการเข้าแฟ้มประวัติผลงาน...');
          const newImages = [];
          if (item.attachDocId) {
            try {
              const imgObj = await this.loadDocImage(item.attachDocId);
              if (imgObj && imgObj.dataUrl && String(imgObj.mimeType || '').startsWith('image/')) {
                const b64 = String(imgObj.dataUrl).replace(/^data:[^;]+;base64,/, '');
                newImages.push({
                  fileName: imgObj.fileName || 'certificate.jpg',
                  mimeType: imgObj.mimeType,
                  base64Data: b64
                });
              }
            } catch (e) {}
          }

          const res = await NEXUS.API.call('portfolio_create', {
            title,
            category,
            eventDateTH: dateTH,
            location: org || '',
            detail,
            newImages,
            links: item.attachUrl ? [{ label: item.attachLabel || 'เอกสารอ้างอิง', url: item.attachUrl }] : [],
            files: []
          });

          if (res && res.item) {
            if (!Array.isArray(NEXUS.STATE.portfolioItems)) NEXUS.STATE.portfolioItems = [];
            NEXUS.STATE.portfolioItems.unshift(res.item);
            if (NEXUS.APP && NEXUS.APP.saveLocalCache) NEXUS.APP.saveLocalCache();
          }

          NEXUS.UI.closeModal();
          NEXUS.UI.toast('ส่งรายการเข้าหน้า แฟ้มประวัติผลงาน (Portfolio) เรียบร้อยแล้ว', 'success');
        } catch (err) {
          NEXUS.UI.toast(err.message || 'ส่งเข้าแฟ้มประวัติผลงานไม่สำเร็จ', 'error');
        } finally {
          NEXUS.UI.hideLoading();
        }
      });
    }
  },

  _copyFormalCareerBio() {
    const d = this._careerData;
    const p = d.profile;
    const m = this._computeCareerMetrics();

    const lines = [
      `ประวัติย่อข้าราชการตำรวจ`,
      `ชื่อ-สกุล: ${m.fullNameTh}${p.fullNameEn ? ` (${p.fullNameEn})` : ''}`
    ];
    if (p.position || p.department) lines.push(`ตำแหน่งปัจจุบัน: ${[p.position, p.department].filter(Boolean).join(' ')}`);
    if (p.startDate && m.serviceInfo) {
      lines.push(`บรรจุเข้ารับราชการ: ${NEXUS.UI.formatDateTH(p.startDate)} (อายุราชการ ${m.serviceInfo.years} ปี ${m.serviceInfo.months} เดือน)`);
    }
    if (m.retireInfo) lines.push(`ครบเกษียณอายุราชการ: ${m.retireInfo.label}`);

    if (d.educations.length > 0) {
      lines.push('', 'การศึกษา:');
      d.educations.forEach((e, i) => {
        lines.push(`${i + 1}. ${e.degree}${e.major ? ` สาขา${e.major}` : ''}${e.institution ? ` ${e.institution}` : ''}${e.gradYearBe ? ` (พ.ศ. ${e.gradYearBe})` : ''}`);
      });
    }

    if (d.positions.length > 0) {
      lines.push('', 'ประวัติการรับราชการ:');
      d.positions.slice(0, 6).forEach((pos, i) => {
        const dt = pos.effectiveDate ? NEXUS.UI.formatDateTH(pos.effectiveDate) : '';
        lines.push(`${i + 1}. ${[pos.rank, pos.title, pos.department].filter(Boolean).join(' ')}${dt ? ` (${dt})` : ''}`);
      });
    }

    if (d.trainings.length > 0) {
      lines.push('', `การฝึกอบรมสำคัญ (${d.trainings.length} หลักสูตร • รวม ${m.totalTrainingHours} ชม.):`);
      d.trainings.slice(0, 6).forEach((t, i) => {
        lines.push(`${i + 1}. ${t.courseName}${t.batch ? ` รุ่น ${t.batch}` : ''}${t.organizer ? ` (${t.organizer})` : ''}${t.yearBe ? ` พ.ศ. ${t.yearBe}` : ''}`);
      });
    }

    if (d.decorations.length > 0) {
      lines.push('', 'เครื่องราชอิสริยาภรณ์:');
      lines.push(d.decorations.map(dec => `${dec.rankName || dec.rankCode}${dec.yearBe ? ` (${dec.yearBe})` : ''}`).join(', '));
    }

    if (d.awards.length > 0) {
      lines.push('', 'เกียรติบัตรและรางวัล:');
      d.awards.slice(0, 6).forEach((a, i) => {
        lines.push(`${i + 1}. ${a.title}${a.issuer ? ` — ${a.issuer}` : ''}${a.yearBe ? ` (พ.ศ. ${a.yearBe})` : ''}`);
      });
    }

    NEXUS.UI.copyText(lines.join('\n'), 'คัดลอกประวัติย่อทางการเรียบร้อยแล้ว');
  }
});
