/**
 * js/03b_mod_home_widgets.js (v8.6 — Modular Split 2/3: Quick Capture, Agile Checklist & Flagship Portal Hub แบบ A)
 * ส่วนขยายของ NEXUS.MOD_HOME (ต้องโหลดต่อจาก js/03_mod_home.js ใน index.html)
 * ประกอบด้วย:
 *   1. Quick Capture Bar (Segmented Control: Checklist / โน้ต / คลังเอกสาร / คลิปบอร์ดข้ามเครื่อง)
 *   2. Agile Interactive Checklist (วงแหวนความคืบหน้า, แก้ด่วนในบรรทัด, ระดับความสำคัญ, วันส่ง, โยนเข้า Calendar, สรุป LINE, Undo)
 *   3. ศูนย์รวมระบบงานด่วนแบบ A (Flagship Scalable Portal Hub — รองรับ 50+ ระบบโดยหน้าแรกไม่ยาวเกินไป):
 *      - แท็บแรก "📌 ด่วน" รวมรายการปักหมุด + ระบบที่กดเปิดใช้ล่าสุดอัตโนมัติ (จำประวัติในเครื่อง)
 *      - แท็บ "ทั้งหมด" ใช้แถวสไลด์แนวนอนแยกหมวดหมู่ (Horizontal Snap Carousel) บนมือถือ คุมความสูงคงที่ตลอด
 *      - ปุ่มสลับมุมมอง "ตาราง 2 คอลัมน์ (⊞)" / "รายการ (▤)" + ปุ่ม "แสดงเพิ่ม ▾" เมื่อเกิน 6 รายการ
 *      - ช่องกรองชื่อระบบในตัว (Inline Mini-Filter) แสดงอัตโนมัติเมื่อมีเกิน 8 ระบบ
 *      - ตัวตรวจจับและแทนที่ไอคอนลูกโลกสีเทาเบลอ (16px fallback) ด้วยไอคอน 2.5D Squircle คมชัดตามหมวดหมู่
 */
window.NEXUS = window.NEXUS || {};
NEXUS.MOD_HOME = NEXUS.MOD_HOME || {};

Object.assign(NEXUS.MOD_HOME, {
  // สถานะวิดเจ็ตศูนย์รวมระบบงานด่วน (แบบ A)
  _portalCatFilter: 'quick', // 'quick' (📌 ด่วน) | 'all' (ทั้งหมดแบบสไลด์) | '<ชื่อหมวดหมู่>'
  _portalViewMode: '',       // 'grid' (2 คอลัมน์) | 'list' (1 คอลัมน์) — โหลดจาก localStorage
  _portalSearchQuery: '',    // คำกรองเฉพาะในวิดเจ็ต (โผล่เมื่อมี > 8 ระบบ)
  _portalExpandedMap: {},    // เก็บสถานะปุ่ม "แสดงเพิ่ม" รายแท็บ
  _portalPageSize: 6,

  /* ==================== 0. Scoped CSS สำหรับศูนย์รวมระบบงานด่วน (แบบ A — v8.6) ==================== */

  _injectPortalWidgetStylesOnce() {
    const oldStyle = document.getElementById('nxHomePortalV85Styles');
    if (oldStyle) oldStyle.remove();
    if (document.getElementById('nxHomePortalV86Styles')) return;

    const style = document.createElement('style');
    style.id = 'nxHomePortalV86Styles';
    style.textContent = `
      /* Header เรียงบรรทัดเดียวสวยงามทั้งคอมและมือถือ */
      .nx-pt-head {
        display: flex;
        align-items: center;
        justify-content: space-between;
        gap: 8px;
        flex-wrap: nowrap;
        margin-bottom: 11px;
      }
      .nx-pt-head-left {
        display: flex;
        align-items: center;
        gap: 8px;
        min-width: 0;
        flex: 1;
      }
      .nx-pt-head-left .nx-card-title {
        white-space: nowrap;
        overflow: hidden;
        text-overflow: ellipsis;
        margin: 0;
      }
      .nx-pt-head-right {
        display: flex;
        align-items: center;
        gap: 6px;
        flex-shrink: 0;
      }

      /* ปุ่มสลับมุมมอง 2 คอลัมน์ / รายการ */
      .nx-pt-view-toggle {
        display: inline-flex;
        align-items: center;
        padding: 2px;
        border-radius: 99px;
        background: var(--bg-subtle, #f1f5f9);
        border: 1px solid var(--border-color, #e2e8f0);
      }
      .nx-pt-view-btn {
        width: 26px;
        height: 26px;
        border-radius: 99px;
        border: none;
        background: transparent;
        color: var(--text-muted, #64748b);
        display: inline-flex;
        align-items: center;
        justify-content: center;
        cursor: pointer;
        transition: all 0.14s ease;
      }
      .nx-pt-view-btn svg { width: 13px; height: 13px; }
      .nx-pt-view-btn.active {
        background: var(--navy-800, #0f2544);
        color: #ffffff;
        box-shadow: 0 2px 6px rgba(15, 37, 68, 0.22);
      }

      .nx-pt-add-btn {
        display: inline-flex;
        align-items: center;
        gap: 5px;
        padding: 5px 11px;
        border-radius: 99px;
        border: 1px solid var(--border-strong, #cbd5e1);
        background: var(--bg-surface, #ffffff);
        color: var(--text-primary, #0f172a);
        font-size: 0.78rem;
        font-weight: 600;
        cursor: pointer;
        white-space: nowrap;
        transition: all 0.15s ease;
      }
      .nx-pt-add-btn:hover {
        border-color: var(--navy-700, #1e3a8a);
        background: var(--bg-subtle, #f8fafc);
      }
      .nx-pt-add-btn svg { width: 14px; height: 14px; }
      .nx-pt-manage-btn {
        white-space: nowrap;
        flex-shrink: 0;
      }
      .nx-pt-desktop-only { display: inline; }

      /* แถบแท็บหมวดหมู่แถวเดียว เลื่อนซ้าย-ขวาได้บนมือถือ */
      .nx-pt-tabs {
        display: flex;
        align-items: center;
        gap: 7px;
        overflow-x: auto;
        flex-wrap: nowrap;
        padding-bottom: 4px;
        margin-bottom: 11px;
        -webkit-overflow-scrolling: touch;
        scrollbar-width: none;
      }
      .nx-pt-tabs::-webkit-scrollbar { display: none; }
      .nx-pt-tab {
        display: inline-flex;
        align-items: center;
        gap: 6px;
        padding: 5px 12px;
        border-radius: 99px;
        border: 1px solid var(--border-color, #e2e8f0);
        background: var(--bg-subtle, #f8fafc);
        color: var(--text-secondary, #475569);
        font-size: 0.78rem;
        font-weight: 600;
        cursor: pointer;
        white-space: nowrap;
        flex-shrink: 0;
        transition: all 0.15s ease;
      }
      .nx-pt-tab:hover {
        border-color: var(--navy-700, #1e3a8a);
        color: var(--text-primary, #0f172a);
      }
      .nx-pt-tab.active {
        background: var(--navy-800, #0f2544);
        border-color: var(--navy-800, #0f2544);
        color: #ffffff;
      }
      .nx-pt-tab.is-quick-tab.active {
        background: linear-gradient(135deg, #0f2544 0%, #1e3a8a 100%);
        border-color: #1e3a8a;
      }
      .nx-pt-tab-dot {
        width: 7px;
        height: 7px;
        border-radius: 99px;
        flex-shrink: 0;
      }
      .nx-pt-tab-cnt {
        font-size: 0.7rem;
        font-weight: 700;
        padding: 1px 6px;
        border-radius: 99px;
        background: rgba(15, 23, 42, 0.08);
        color: inherit;
      }
      .nx-pt-tab.active .nx-pt-tab-cnt {
        background: rgba(255, 255, 255, 0.22);
        color: #ffffff;
      }

      /* ช่องกรองคำค้นหาจิ๋วในตัว (แสดงเมื่อมี > 8 ระบบ) */
      .nx-pt-search-wrap {
        position: relative;
        display: flex;
        align-items: center;
        margin-bottom: 12px;
      }
      .nx-pt-search-ico {
        position: absolute;
        left: 11px;
        width: 14px;
        height: 14px;
        color: var(--text-muted, #94a3b8);
        pointer-events: none;
      }
      .nx-pt-search-input {
        width: 100%;
        padding: 7px 32px 7px 32px;
        border-radius: 10px;
        border: 1px solid var(--border-color, #e2e8f0);
        background: var(--bg-subtle, #f8fafc);
        color: var(--text-primary, #0f172a);
        font-size: 0.82rem;
        font-family: inherit;
        transition: border-color 0.14s ease, background 0.14s ease;
      }
      .nx-pt-search-input:focus {
        outline: none;
        border-color: var(--navy-700, #1e3a8a);
        background: var(--bg-surface, #ffffff);
      }
      .nx-pt-search-clear {
        position: absolute;
        right: 6px;
        width: 24px;
        height: 24px;
        border-radius: 99px;
        border: none;
        background: transparent;
        color: var(--text-muted, #64748b);
        display: inline-flex;
        align-items: center;
        justify-content: center;
        cursor: pointer;
      }
      .nx-pt-search-clear svg { width: 13px; height: 13px; }

      /* แถบอธิบายย่อยสำหรับแท็บ ด่วน */
      .nx-pt-subbar {
        display: flex;
        align-items: center;
        justify-content: space-between;
        gap: 8px;
        margin-bottom: 9px;
        font-size: 0.74rem;
        color: var(--text-muted, #64748b);
      }

      /* กลุ่มแยกตามหมวดหมู่ (แท็บ ทั้งหมด) */
      .nx-pt-groups {
        display: flex;
        flex-direction: column;
        gap: 15px;
      }
      .nx-pt-group-head {
        display: flex;
        align-items: center;
        gap: 8px;
        margin-bottom: 9px;
      }
      .nx-pt-group-pill {
        display: inline-flex;
        align-items: center;
        gap: 6px;
        padding: 4px 11px;
        border-radius: 99px;
        font-size: 0.77rem;
        font-weight: 700;
        background: var(--grp-bg, rgba(37, 99, 235, 0.1));
        color: var(--grp-color, #1d4ed8);
        border: none;
        cursor: pointer;
        flex-shrink: 0;
        transition: transform 0.14s ease, filter 0.14s ease;
      }
      .nx-pt-group-pill:hover {
        transform: translateY(-1px);
        filter: brightness(0.95);
      }
      .nx-pt-group-pill svg { width: 13px; height: 13px; }
      .nx-pt-group-line {
        flex: 1;
        height: 1px;
        background: var(--border-color, #e2e8f0);
      }
      .nx-pt-swipe-hint {
        display: none;
        font-size: 0.7rem;
        font-weight: 600;
        color: var(--text-muted, #94a3b8);
        white-space: nowrap;
        flex-shrink: 0;
      }

      /* Bento List Grid (1 คอลัมน์บนมือถือ / 2-3 คอลัมน์บนคอม) */
      .nx-pt-bento {
        display: grid;
        grid-template-columns: repeat(auto-fill, minmax(275px, 1fr));
        gap: 10px;
      }

      /* Compact 2-Column Grid (กระชับลดความสูงลง 50% บนมือถือ!) */
      .nx-pt-compact-grid {
        display: grid;
        grid-template-columns: repeat(auto-fill, minmax(195px, 1fr));
        gap: 10px;
      }

      /* แถวสไลด์แนวนอนรายหมวดบนมือถือ (Carousel) */
      .nx-pt-carousel {
        display: grid;
        grid-template-columns: repeat(auto-fill, minmax(265px, 1fr));
        gap: 10px;
      }

      /* การ์ดแบบรายการเต็ม (List / Carousel Card) */
      .nx-pt-card {
        position: relative;
        display: flex;
        align-items: center;
        gap: 11px;
        padding: 11px 12px;
        border-radius: 14px;
        background: var(--bg-surface, #ffffff);
        border: 1px solid var(--border-color, #e2e8f0);
        border-left: 3.5px solid var(--pt-accent, #1d4ed8);
        cursor: pointer;
        text-align: left;
        transition: transform 0.16s ease, box-shadow 0.16s ease, border-color 0.16s ease;
        min-width: 0;
      }
      .nx-pt-card:hover {
        transform: translateY(-2px);
        box-shadow: 0 8px 20px rgba(15, 23, 42, 0.08);
        border-color: var(--pt-accent, #1d4ed8);
      }

      /* การ์ดแบบกระชับ 2 คอลัมน์ (Compact Tile Card) */
      .nx-pt-tile-card {
        position: relative;
        display: flex;
        flex-direction: column;
        gap: 8px;
        padding: 11px 11px 10px;
        border-radius: 14px;
        background: var(--bg-surface, #ffffff);
        border: 1px solid var(--border-color, #e2e8f0);
        border-top: 3px solid var(--pt-accent, #1d4ed8);
        cursor: pointer;
        text-align: left;
        transition: transform 0.16s ease, box-shadow 0.16s ease, border-color 0.16s ease;
        min-width: 0;
      }
      .nx-pt-tile-card:hover {
        transform: translateY(-2px);
        box-shadow: 0 8px 20px rgba(15, 23, 42, 0.08);
        border-color: var(--pt-accent, #1d4ed8);
      }
      .nx-pt-tile-top {
        display: flex;
        align-items: flex-start;
        justify-content: space-between;
        gap: 6px;
      }
      .nx-pt-tile-body {
        min-width: 0;
        flex: 1;
      }
      .nx-pt-tile-card .nx-pt-title {
        font-size: 0.85rem;
        line-height: 1.3;
      }
      .nx-pt-tile-card .nx-pt-sub {
        font-size: 0.71rem;
        margin-top: 3px;
      }
      .nx-pt-tile-foot {
        display: flex;
        align-items: center;
        justify-content: space-between;
        gap: 6px;
        margin-top: auto;
        padding-top: 5px;
        border-top: 1px dashed var(--border-color, #e2e8f0);
      }
      .nx-pt-cat-tag {
        font-size: 0.67rem;
        font-weight: 700;
        color: var(--pt-accent, #1d4ed8);
        white-space: nowrap;
        overflow: hidden;
        text-overflow: ellipsis;
      }

      /* ไอคอน 2.5D Squircle */
      .nx-pt-tile {
        position: relative;
        width: 42px;
        height: 42px;
        border-radius: 12px;
        background: var(--pt-grad, linear-gradient(145deg, #1d4ed8, #0f2544));
        color: #ffffff;
        display: inline-flex;
        align-items: center;
        justify-content: center;
        flex-shrink: 0;
        box-shadow: 0 4px 12px rgba(15, 37, 68, 0.18);
        overflow: hidden;
      }
      .nx-pt-tile.is-sm {
        width: 36px;
        height: 36px;
        border-radius: 10px;
      }
      .nx-pt-tile svg { width: 19px; height: 19px; }
      .nx-pt-tile.is-sm svg { width: 17px; height: 17px; }
      .nx-pt-tile.has-real-fav {
        background: #ffffff;
        border: 1px solid var(--border-color, #e2e8f0);
        box-shadow: 0 2px 8px rgba(15, 23, 42, 0.06);
      }
      .nx-pt-tile img {
        position: absolute;
        inset: 0;
        width: 100%;
        height: 100%;
        object-fit: contain;
        padding: 6px;
        background: #ffffff;
        opacity: 0;
        transition: opacity 0.18s ease;
      }
      .nx-pt-tile img.is-loaded { opacity: 1; }

      .nx-pt-body {
        flex: 1;
        min-width: 0;
      }
      .nx-pt-title-row {
        display: flex;
        align-items: flex-start;
        gap: 4px;
      }
      .nx-pt-title {
        font-size: 0.89rem;
        font-weight: 700;
        color: var(--text-primary, #0f172a);
        line-height: 1.32;
        display: -webkit-box;
        -webkit-line-clamp: 2;
        -webkit-box-orient: vertical;
        overflow: hidden;
        word-break: break-word;
      }
      .nx-pt-pin-ico {
        width: 12px;
        height: 12px;
        color: #d97706;
        flex-shrink: 0;
        margin-top: 2px;
      }
      .nx-pt-sub {
        font-size: 0.73rem;
        color: var(--text-muted, #64748b);
        white-space: nowrap;
        overflow: hidden;
        text-overflow: ellipsis;
        margin-top: 3px;
      }

      /* ปุ่มลัดด้านขวาการ์ด */
      .nx-pt-right {
        display: flex;
        flex-direction: column;
        align-items: flex-end;
        justify-content: space-between;
        gap: 6px;
        flex-shrink: 0;
        align-self: stretch;
      }
      .nx-pt-open-arrow {
        width: 14px;
        height: 14px;
        color: var(--text-muted, #94a3b8);
        transition: transform 0.15s ease, color 0.15s ease;
      }
      .nx-pt-card:hover .nx-pt-open-arrow,
      .nx-pt-tile-card:hover .nx-pt-open-arrow {
        color: var(--pt-accent, #1d4ed8);
        transform: translate(1px, -1px);
      }
      .nx-pt-mini-acts {
        display: inline-flex;
        align-items: center;
        gap: 4px;
      }
      .nx-pt-mini-btn {
        width: 26px;
        height: 26px;
        border-radius: 7px;
        border: 1px solid var(--border-color, #e2e8f0);
        background: var(--bg-subtle, #f8fafc);
        color: var(--text-secondary, #475569);
        display: inline-flex;
        align-items: center;
        justify-content: center;
        cursor: pointer;
        transition: all 0.14s ease;
      }
      .nx-pt-mini-btn:hover {
        border-color: var(--navy-700, #1e3a8a);
        color: var(--navy-800, #0f2544);
        background: var(--bg-surface, #ffffff);
      }
      .nx-pt-mini-btn svg { width: 13px; height: 13px; }

      /* ปุ่ม "แสดงเพิ่ม / ย่อเก็บ" ท้ายรายการ */
      .nx-pt-more-wrap {
        margin-top: 10px;
        display: flex;
        justify-content: center;
      }
      .nx-pt-more-btn {
        width: 100%;
        display: inline-flex;
        align-items: center;
        justify-content: center;
        gap: 6px;
        padding: 8px 14px;
        border-radius: 11px;
        border: 1px dashed var(--border-strong, #cbd5e1);
        background: var(--bg-subtle, #f8fafc);
        color: var(--navy-800, #0f2544);
        font-size: 0.78rem;
        font-weight: 700;
        cursor: pointer;
        transition: all 0.15s ease;
      }
      .nx-pt-more-btn:hover {
        border-style: solid;
        border-color: var(--navy-700, #1e3a8a);
        background: var(--bg-surface, #ffffff);
      }
      [data-theme="dark"] .nx-pt-more-btn { color: #93c5fd; }
      .nx-pt-more-btn svg { width: 14px; height: 14px; }

      /* Responsive บนมือถือ: เปิดใช้ 2 คอลัมน์กระชับ + แถวสไลด์แนวนอนในแท็บทั้งหมด */
      @media (max-width: 680px) {
        .nx-pt-desktop-only { display: none; }
        .nx-pt-add-btn {
          width: 30px;
          height: 30px;
          padding: 0;
          justify-content: center;
        }
        .nx-pt-bento { grid-template-columns: 1fr; }
        .nx-pt-compact-grid {
          grid-template-columns: repeat(2, minmax(0, 1fr));
          gap: 8px;
        }
        .nx-pt-swipe-hint { display: inline; }
        .nx-pt-carousel {
          display: flex;
          flex-wrap: nowrap;
          overflow-x: auto;
          scroll-snap-type: x mandatory;
          -webkit-overflow-scrolling: touch;
          gap: 9px;
          padding-bottom: 4px;
          scrollbar-width: none;
        }
        .nx-pt-carousel::-webkit-scrollbar { display: none; }
        .nx-pt-carousel .nx-pt-card {
          flex: 0 0 84%;
          max-width: 300px;
          scroll-snap-align: start;
        }
        .nx-pt-carousel.is-single .nx-pt-card {
          flex: 1 0 100%;
          max-width: 100%;
        }
      }
    `;
    document.head.appendChild(style);
  },

  /* ==================== 1. Quick Capture Bar (Segmented Control) ==================== */
// ... existing code ...
  /* ==================== 3. ศูนย์รวมระบบงานด่วนแบบ A (Flagship Scalable Portal Hub) ==================== */

  _getPortalViewMode() {
    if (!this._portalViewMode) {
      try {
        const saved = localStorage.getItem('nexus_portal_home_view_v1');
        this._portalViewMode = saved === 'list' ? 'list' : 'grid';
      } catch (e) {
        this._portalViewMode = 'grid';
      }
    }
    return this._portalViewMode;
  },

  _setPortalViewMode(mode) {
    this._portalViewMode = mode === 'list' ? 'list' : 'grid';
    try {
      localStorage.setItem('nexus_portal_home_view_v1', this._portalViewMode);
    } catch (e) {}
  },

  _getPortalRecentMap() {
    try {
      const raw = localStorage.getItem(this._getCacheKey('portal_recent_v1'));
      if (!raw) return {};
      const parsed = JSON.parse(raw);
      return (parsed && typeof parsed === 'object') ? parsed : {};
    } catch (e) {
      return {};
    }
  },

  _recordPortalRecent(portalId) {
    if (!portalId) return;
    const map = this._getPortalRecentMap();
    const prev = map[portalId] || { count: 0, lastAt: 0 };
    map[portalId] = {
      count: Number(prev.count || 0) + 1,
      lastAt: Date.now()
    };
    this._saveLocalCache('portal_recent_v1', map);
  },

  /**
   * จัดอันดับรายการสำหรับแท็บ "📌 ด่วน" (ปักหมุด -> กดใช้ล่าสุด/บ่อย -> รายการแรกๆ)
   */
  _getQuickPortalItems(allPortal) {
    const recentMap = this._getPortalRecentMap();
    return [...(allPortal || [])].sort((a, b) => {
      const aPin = Boolean(a.pinned) ? 1 : 0;
      const bPin = Boolean(b.pinned) ? 1 : 0;
      if (aPin !== bPin) return bPin - aPin;

      const aRec = recentMap[a.id] ? Number(recentMap[a.id].lastAt || 0) : 0;
      const bRec = recentMap[b.id] ? Number(recentMap[b.id].lastAt || 0) : 0;
      if (aRec !== bRec) return bRec - aRec;

      return String(a.title || '').localeCompare(String(b.title || ''), 'th');
    });
  },

  _getPortalCategoryTheme(catName) {
    const raw = String(catName || 'ระบบงาน').trim();
    const low = raw.toLowerCase();

    if (low.includes('dashboard') || low.includes('แดชบอร์ด') || low.includes('สถิติ')) {
      return { color: '#1d4ed8', bg: 'rgba(29, 78, 216, 0.10)', grad: 'linear-gradient(145deg, #2563eb 0%, #0f2544 100%)', icon: 'bar-chart-3' };
    }
    if (low.includes('map') || low.includes('แผนที่') || low.includes('พิกัด')) {
      return { color: '#4f46e5', bg: 'rgba(79, 70, 229, 0.11)', grad: 'linear-gradient(145deg, #6366f1 0%, #1e1b4b 100%)', icon: 'map' };
    }
    if (low.includes('site') || low.includes('เว็บ') || low.includes('ความรู้')) {
      return { color: '#0f766e', bg: 'rgba(15, 118, 110, 0.10)', grad: 'linear-gradient(145deg, #0d9488 0%, #115e59 100%)', icon: 'layout-template' };
    }
    if (low.includes('จราจร') || low.includes('อุบัติเหตุ')) {
      return { color: '#b45309', bg: 'rgba(180, 83, 9, 0.11)', grad: 'linear-gradient(145deg, #d97706 0%, #78350f 100%)', icon: 'shield-alert' };
    }
    if (low.includes('ฟอร์ม') || low.includes('รายงาน') || low.includes('เอกสาร')) {
      return { color: '#7c3aed', bg: 'rgba(124, 58, 237, 0.10)', grad: 'linear-gradient(145deg, #7c3aed 0%, #3b0764 100%)', icon: 'file-spreadsheet' };
    }
    return { color: '#4338ca', bg: 'rgba(67, 56, 202, 0.10)', grad: 'linear-gradient(145deg, #4338ca 0%, #1e1b4b 100%)', icon: 'globe' };
  },

  /**
   * เดาไอคอนให้เหมาะกับชื่อระบบ (ช่วยกรณีไม่ใช้ favicon เพื่อให้แต่ละการ์ดแยกกันออกทันที)
   */
  _guessPortalItemIcon(pt, catTheme) {
    if (pt.icon && pt.icon !== 'globe') return pt.icon;
    const text = `${pt.title || ''} ${pt.desc || ''}`.toLowerCase();
    if (/อุบัติเหตุ|จราจร|รถ|traffic/.test(text)) return 'car';
    if (/แผนที่|รถไฟฟ้า|map|gps|พิกัด/.test(text)) return 'map-pin';
    if (/ควบคุม|ติดตาม|radar|vanguard|ศูนย์/.test(text)) return 'activity';
    if (/รายงาน|ฟอร์ม|form|เอกสาร/.test(text)) return 'clipboard-list';
    if (/สถิติ|ยอด|dashboard|กราฟ/.test(text)) return 'bar-chart-3';
    return catTheme.icon || 'globe';
  },

  /**
   * ตรวจโดเมนทั่วไปที่มักไม่มีโลโก้เฉพาะ (ป้องกัน Google s2 ส่งไอคอนตัว G หรือลูกโลกสีเทาเบลอ)
   */
  _isGenericGoogleDomain(rawUrl) {
    const s = String(rawUrl || '').toLowerCase();
    return /sites\.google\.com|lookerstudio\.google\.com|datastudio\.google\.com|script\.google\.com|docs\.google\.com|drive\.google\.com|forms\.gle|github\.io|web\.app|firebaseapp\.com|appspot\.com|netlify\.app|vercel\.app/.test(s);
  },

  _renderPortalHomeCard(allPortal, isImp) {
    const esc = NEXUS.UI.escapeHtml;
    const list = Array.isArray(allPortal) ? allPortal : [];
    const viewMode = this._getPortalViewMode();

    // ดึงเฉพาะหมวดหมู่ที่มีข้อมูลอยู่จริง
    const catCounts = new Map();
    list.forEach(pt => {
      const c = String(pt.category || 'ระบบงาน').trim() || 'ระบบงาน';
      catCounts.set(c, (catCounts.get(c) || 0) + 1);
    });
    const categories = Array.from(catCounts.keys()).sort((a, b) => a.localeCompare(b, 'th'));

    if (this._portalCatFilter !== 'quick' && this._portalCatFilter !== 'all' && !catCounts.has(this._portalCatFilter)) {
      this._portalCatFilter = 'quick';
    }

    const quickCount = Math.min(list.length, this._portalPageSize);
    const showInlineSearch = list.length > 8;

    return `
      <section class="nx-card" id="homePortalSection">
        <!-- หัวการ์ดเรียงบรรทัดเดียวสวยงาม + ปุ่มสลับมุมมอง 2 คอลัมน์ / รายการ -->
        <div class="nx-pt-head">
          <div class="nx-pt-head-left">
            <span class="nx-title-ico ico-indigo"><i data-lucide="globe"></i></span>
            <h3 class="nx-card-title">ศูนย์รวมระบบงานด่วน</h3>
            <span class="nx-count-pill">${list.length}</span>
          </div>

          <div class="nx-pt-head-right">
            ${list.length > 1 ? `
              <div class="nx-pt-view-toggle" id="homePortalViewToggle" role="group" aria-label="สลับมุมมองการ์ด">
                <button type="button" class="nx-pt-view-btn ${viewMode === 'grid' ? 'active' : ''}" data-pt-view="grid" title="มุมมองตาราง 2 คอลัมน์ (กระชับ)">
                  <i data-lucide="layout-grid"></i>
                </button>
                <button type="button" class="nx-pt-view-btn ${viewMode === 'list' ? 'active' : ''}" data-pt-view="list" title="มุมมองรายการเต็มแถว">
                  <i data-lucide="list"></i>
                </button>
              </div>
            ` : ''}

            ${!isImp ? `
              <button type="button" id="btnHomeCardAddPortal" class="nx-pt-add-btn" title="เพิ่มเว็บไซต์หรือระบบงานใหม่">
                <i data-lucide="plus"></i>
                <span class="nx-pt-desktop-only">เพิ่มระบบ</span>
              </button>
            ` : ''}
            <button type="button" class="nx-link-btn nx-pt-manage-btn" data-home-portal-all="1">
              <span class="nx-pt-desktop-only">จัดการ</span>ทั้งหมด <i data-lucide="chevron-right"></i>
            </button>
          </div>
        </div>

        ${list.length === 0 ? `
          <div class="nx-empty-mini">ยังไม่มีเว็บไซต์ในศูนย์รวมระบบ</div>
        ` : `
          <!-- แถบแท็บ: 📌 ด่วน | ทั้งหมด (สไลด์) | หมวดหมู่ที่มีจริง -->
          <div class="nx-pt-tabs" id="homePortalTabs" role="tablist">
            <button type="button" class="nx-pt-tab is-quick-tab ${this._portalCatFilter === 'quick' ? 'active' : ''}" data-pt-cat="quick" role="tab">
              <span>📌 ด่วน</span>
              <span class="nx-pt-tab-cnt">${quickCount}</span>
            </button>
            <button type="button" class="nx-pt-tab ${this._portalCatFilter === 'all' ? 'active' : ''}" data-pt-cat="all" role="tab">
              <span>ทั้งหมด</span>
              <span class="nx-pt-tab-cnt">${list.length}</span>
            </button>
            ${categories.map(cat => {
              const th = this._getPortalCategoryTheme(cat);
              const isAct = this._portalCatFilter === cat;
              return `
                <button type="button" class="nx-pt-tab ${isAct ? 'active' : ''}" data-pt-cat="${esc(cat)}" role="tab">
                  <span class="nx-pt-tab-dot" style="background:${isAct ? '#fde68a' : th.color};"></span>
                  <span>${esc(cat)}</span>
                  <span class="nx-pt-tab-cnt">${catCounts.get(cat)}</span>
                </button>
              `;
            }).join('')}
          </div>

          <!-- ช่องกรองชื่อระบบในตัว (ปรากฏอัตโนมัติเมื่อมี > 8 ระบบ) -->
          ${showInlineSearch ? `
            <div class="nx-pt-search-wrap">
              <i data-lucide="search" class="nx-pt-search-ico"></i>
              <input
                type="search"
                id="homePortalSearchInput"
                class="nx-pt-search-input"
                value="${esc(this._portalSearchQuery)}"
                placeholder="กรองชื่อระบบงาน, หมวดหมู่ หรือคำอธิบาย..."
                autocomplete="off"
              />
              <button type="button" id="btnHomePortalSearchClear" class="nx-pt-search-clear ${this._portalSearchQuery ? '' : 'hidden'}" aria-label="ล้างคำกรอง">
                <i data-lucide="x"></i>
              </button>
            </div>
          ` : ''}

          <div id="homePortalBodyHost">
            ${this._renderPortalGroupsHtml(list, categories)}
          </div>
        `}
      </section>
    `;
  },

  _renderPortalGroupsHtml(allPortal, categories) {
    const esc = NEXUS.UI.escapeHtml;
    const activeCat = this._portalCatFilter || 'quick';
    const viewMode = this._getPortalViewMode();
    const q = String(this._portalSearchQuery || '').trim().toLowerCase();

    // 1) กรณีมีคำค้นหาในช่องกรอง -> แสดงผลลัพธ์ตรงๆ ทันที
    if (q) {
      const matched = allPortal.filter(pt =>
        [pt.title, pt.category, pt.desc, pt.url].join(' ').toLowerCase().includes(q)
      );
      if (matched.length === 0) {
        return `<div class="nx-empty-mini">ไม่พบระบบงานที่ตรงกับ "${esc(this._portalSearchQuery)}"</div>`;
      }
      return this._renderPortalFlatCollectionHtml(matched, viewMode, 'search', esc, true);
    }

    // 2) แท็บเริ่มต้น "📌 ด่วน / ใช้บ่อย" -> ปักหมุด + ใช้ล่าสุด ไม่เกิน 6 ใบ (กดขยายได้)
    if (activeCat === 'quick') {
      const ranked = this._getQuickPortalItems(allPortal);
      const recentCount = Object.keys(this._getPortalRecentMap()).length;
      const hintText = recentCount > 0
        ? 'เรียงจากปักหมุดและระบบที่กดเปิดใช้ล่าสุด'
        : 'ระบบปักหมุดและทางลัดหลัก (แตะแท็บ "ทั้งหมด" เพื่อดูครบทุกหมวด)';

      return `
        <div class="nx-pt-subbar">
          <span>${esc(hintText)}</span>
        </div>
        ${this._renderPortalFlatCollectionHtml(ranked, viewMode, 'quick', esc, true)}
      `;
    }

    // 3) แท็บเฉพาะหมวดหมู่เดียว (เช่น Dashboard, Maps, Site) -> ตาราง 2 คอลัมน์ / รายการ + ปุ่มดูเพิ่ม
    if (activeCat !== 'all') {
      const filtered = allPortal.filter(pt => (String(pt.category || 'ระบบงาน').trim() || 'ระบบงาน') === activeCat);
      return this._renderPortalFlatCollectionHtml(filtered, viewMode, 'cat:' + activeCat, esc, false);
    }

    // 4) แท็บ "ทั้งหมด" -> แยกกลุ่มหมวดหมู่ + บนมือถือเป็นแถวสไลด์แนวนอน (Horizontal Snap Carousel) ไม่ยาวลงล่าง!
    const groupsToShow = categories.length > 0 ? categories : ['ระบบงาน'];
    return `
      <div class="nx-pt-groups">
        ${groupsToShow.map(cat => {
          const items = allPortal.filter(pt => (String(pt.category || 'ระบบงาน').trim() || 'ระบบงาน') === cat);
          if (items.length === 0) return '';
          const th = this._getPortalCategoryTheme(cat);
          const isSingle = items.length === 1;
          return `
            <div class="nx-pt-group">
              <div class="nx-pt-group-head">
                <button
                  type="button"
                  class="nx-pt-group-pill"
                  data-pt-jump-cat="${esc(cat)}"
                  style="--grp-bg:${th.bg};--grp-color:${th.color};"
                  title="แตะเพื่อดูเฉพาะหมวด ${esc(cat)}"
                >
                  <i data-lucide="${th.icon}"></i>
                  <span>${esc(cat)} (${items.length})</span>
                </button>
                <span class="nx-pt-group-line"></span>
                ${!isSingle ? `<span class="nx-pt-swipe-hint">ปัดซ้าย-ขวา →</span>` : ''}
              </div>
              <div class="nx-pt-carousel ${isSingle ? 'is-single' : ''}">
                ${items.map(pt => this._renderSinglePortalCardHtml(pt, esc, 'list', false)).join('')}
              </div>
            </div>
          `;
        }).join('')}
      </div>
    `;
  },

  _renderPortalFlatCollectionHtml(items, viewMode, expandKey, esc, showCatTag) {
    const isExpanded = Boolean(this._portalExpandedMap[expandKey]);
    const limit = this._portalPageSize || 6;
    const hasMore = items.length > limit;
    const visible = (hasMore && !isExpanded) ? items.slice(0, limit) : items;
    const remain = Math.max(0, items.length - visible.length);

    const gridCls = viewMode === 'grid' ? 'nx-pt-compact-grid' : 'nx-pt-bento';
    const cardsHtml = visible.map(pt => this._renderSinglePortalCardHtml(pt, esc, viewMode, showCatTag)).join('');

    const moreBtnHtml = hasMore ? `
      <div class="nx-pt-more-wrap">
        <button type="button" class="nx-pt-more-btn" data-pt-toggle-expand="${esc(expandKey)}">
          ${isExpanded
            ? `<i data-lucide="chevron-up"></i><span>ย่อรายการเก็บ (แสดง ${limit} รายการแรก)</span>`
            : `<i data-lucide="chevron-down"></i><span>แสดงเพิ่มอีก ${remain} ระบบ (ทั้งหมด ${items.length})</span>`}
        </button>
      </div>
    ` : '';

    return `<div class="${gridCls}">${cardsHtml}</div>${moreBtnHtml}`;
  },

  _renderSinglePortalCardHtml(pt, esc, layout = 'list', showCatTag = false) {
    const cat = String(pt.category || 'ระบบงาน').trim() || 'ระบบงาน';
    const th = this._getPortalCategoryTheme(cat);
    const accent = pt.color || th.color;
    const grad = pt.color
      ? `linear-gradient(145deg, ${pt.color} 0%, #091733 135%)`
      : th.grad;

    // ใช้โลโก้จริงเฉพาะเมื่อกำหนด custom logo หรือไม่ใช่โดเมนทั่วไป (และตรวจจับรูป 16px ลูกโลกเทาออกใน _hydratePortalFavicons)
    const customLogo = String(pt.faviconUrl || pt.logoUrl || '').trim();
    const isCustomLogo = Boolean(customLogo && /^https?:\/\//i.test(customLogo));
    const favUrl = isCustomLogo
      ? customLogo
      : (!this._isGenericGoogleDomain(pt.url) ? this._resolveFaviconUrl('', pt.url) : '');

    const iconName = this._guessPortalItemIcon(pt, th);
    const subText = String(pt.desc || '').trim() || this._extractHost(pt.url || '');

    // โหมดกระชับ 2 คอลัมน์ (Compact Tile)
    if (layout === 'grid') {
      return `
        <div class="nx-pt-tile-card" role="button" tabindex="0" data-home-portal="${esc(pt.id)}" style="--pt-accent:${esc(accent)};">
          <div class="nx-pt-tile-top">
            <span class="nx-pt-tile is-sm ${favUrl ? 'has-real-fav' : ''}" style="--pt-grad:${esc(grad)};">
              <i data-lucide="${esc(iconName)}"></i>
              ${favUrl ? `
                <img
                  src="${esc(favUrl)}"
                  alt=""
                  loading="lazy"
                  referrerpolicy="no-referrer"
                  data-nx-portal-fav="1"
                  data-custom-logo="${isCustomLogo ? '1' : '0'}"
                />
              ` : ''}
            </span>

            ${pt.url ? `
              <div class="nx-pt-mini-acts">
                <button type="button" class="nx-pt-mini-btn" data-pt-copy="${esc(pt.url)}" title="คัดลอกลิงก์">
                  <i data-lucide="copy"></i>
                </button>
                <button type="button" class="nx-pt-mini-btn" data-pt-qr="${esc(pt.url)}" title="แสดง QR Code">
                  <i data-lucide="qr-code"></i>
                </button>
              </div>
            ` : `<i data-lucide="arrow-up-right" class="nx-pt-open-arrow" aria-hidden="true"></i>`}
          </div>

          <div class="nx-pt-tile-body">
            <div class="nx-pt-title-row">
              <span class="nx-pt-title">${esc(pt.title || 'ระบบงาน')}</span>
              ${pt.pinned ? `<i data-lucide="pin" class="nx-pt-pin-ico" title="ปักหมุด"></i>` : ''}
            </div>
            ${subText ? `<div class="nx-pt-sub" title="${esc(subText)}">${esc(subText)}</div>` : ''}
          </div>

          ${showCatTag ? `
            <div class="nx-pt-tile-foot">
              <span class="nx-pt-cat-tag">${esc(cat)}</span>
              <i data-lucide="arrow-up-right" class="nx-pt-open-arrow" aria-hidden="true"></i>
            </div>
          ` : ''}
        </div>
      `;
    }

    // โหมดรายการเต็มแถว / แถวสไลด์ Carousel
    return `
      <div class="nx-pt-card" role="button" tabindex="0" data-home-portal="${esc(pt.id)}" style="--pt-accent:${esc(accent)};">
        <span class="nx-pt-tile ${favUrl ? 'has-real-fav' : ''}" style="--pt-grad:${esc(grad)};">
          <i data-lucide="${esc(iconName)}"></i>
          ${favUrl ? `
            <img
              src="${esc(favUrl)}"
              alt=""
              loading="lazy"
              referrerpolicy="no-referrer"
              data-nx-portal-fav="1"
              data-custom-logo="${isCustomLogo ? '1' : '0'}"
            />
          ` : ''}
        </span>

        <div class="nx-pt-body">
          <div class="nx-pt-title-row">
            <span class="nx-pt-title">${esc(pt.title || 'ระบบงาน')}</span>
            ${pt.pinned ? `<i data-lucide="pin" class="nx-pt-pin-ico" title="ปักหมุด"></i>` : ''}
          </div>
          ${subText ? `<div class="nx-pt-sub" title="${esc(subText)}">${esc(subText)}</div>` : ''}
        </div>

        <div class="nx-pt-right">
          <i data-lucide="arrow-up-right" class="nx-pt-open-arrow" aria-hidden="true"></i>
          ${pt.url ? `
            <div class="nx-pt-mini-acts">
              <button type="button" class="nx-pt-mini-btn" data-pt-copy="${esc(pt.url)}" title="คัดลอกลิงก์">
                <i data-lucide="copy"></i>
              </button>
              <button type="button" class="nx-pt-mini-btn" data-pt-qr="${esc(pt.url)}" title="แสดง QR Code">
                <i data-lucide="qr-code"></i>
              </button>
            </div>
          ` : ''}
        </div>
      </div>
    `;
  },

  /**
   * ตรวจคุณภาพ Favicon จริง: หาก Google s2 ส่งไอคอนลูกโลกสีเทาขนาด 16×16 กลับมา ให้ลบทิ้งเพื่อโชว์ไอคอน 2.5D Squircle คมชัดแทน
   */
  _hydratePortalFavicons(scope) {
    if (!scope) return;
    scope.querySelectorAll('img[data-nx-portal-fav]').forEach(img => {
      const isCustom = img.getAttribute('data-custom-logo') === '1';
      const fallbackToSquircle = () => {
        const tile = img.closest('.nx-pt-tile');
        if (tile) tile.classList.remove('has-real-fav');
        img.remove();
      };
      const checkImage = () => {
        const w = img.naturalWidth || 0;
        const h = img.naturalHeight || 0;
        // Google favicon fallback globe จะมีขนาด 16x16 แม้ขอ sz=128 -> ตัดทิ้งเพื่อให้โชว์ไอคอนสีคมชัดแทน
        if (w <= 1 || h <= 1 || (!isCustom && w <= 24 && h <= 24)) {
          fallbackToSquircle();
        } else {
          img.classList.add('is-loaded');
        }
      };
      if (img.complete) checkImage();
      else {
        img.addEventListener('load', checkImage, { once: true });
        img.addEventListener('error', fallbackToSquircle, { once: true });
      }
    });
  },

  _refreshPortalHomeBody(sec) {
    if (!sec) return;
    const allPortal = this._getPortalItems();
    const catSet = new Set();
    allPortal.forEach(pt => catSet.add(String(pt.category || 'ระบบงาน').trim() || 'ระบบงาน'));
    const categories = Array.from(catSet).sort((a, b) => a.localeCompare(b, 'th'));

    const tabsWrap = sec.querySelector('#homePortalTabs');
    if (tabsWrap) {
      tabsWrap.querySelectorAll('[data-pt-cat]').forEach(btn => {
        const catVal = btn.getAttribute('data-pt-cat');
        const isAct = catVal === this._portalCatFilter;
        btn.classList.toggle('active', isAct);
        const dot = btn.querySelector('.nx-pt-tab-dot');
        if (dot && catVal !== 'all' && catVal !== 'quick') {
          const th = this._getPortalCategoryTheme(catVal);
          dot.style.background = isAct ? '#fde68a' : th.color;
        }
      });
    }

    const viewToggle = sec.querySelector('#homePortalViewToggle');
    if (viewToggle) {
      const mode = this._getPortalViewMode();
      viewToggle.querySelectorAll('[data-pt-view]').forEach(btn => {
        btn.classList.toggle('active', btn.getAttribute('data-pt-view') === mode);
      });
    }

    const host = sec.querySelector('#homePortalBodyHost');
    if (host) {
      host.innerHTML = this._renderPortalGroupsHtml(allPortal, categories);
      this._hydratePortalFavicons(host);
      if (window.lucide) window.lucide.createIcons({ nodes: [host] });
    }
  },

  _bindPortalHomeEvents(sec) {
    if (!sec) return;
    this._hydratePortalFavicons(sec);

    const btnAdd = sec.querySelector('#btnHomeCardAddPortal');
    if (btnAdd) {
      btnAdd.addEventListener('click', () => {
        NEXUS.APP.navigate('portal');
        setTimeout(() => {
          if (NEXUS.MOD_PORTAL && typeof NEXUS.MOD_PORTAL.openFormModal === 'function') {
            NEXUS.MOD_PORTAL.openFormModal(null);
          }
        }, 80);
      });
    }

    const btnAll = sec.querySelector('[data-home-portal-all]');
    if (btnAll) {
      btnAll.addEventListener('click', () => NEXUS.APP.navigate('portal'));
    }

    // สลับมุมมอง 2 คอลัมน์ (grid) <-> รายการ (list)
    const viewToggle = sec.querySelector('#homePortalViewToggle');
    if (viewToggle) {
      viewToggle.addEventListener('click', (e) => {
        const btn = e.target.closest('[data-pt-view]');
        if (!btn) return;
        const nextMode = btn.getAttribute('data-pt-view') || 'grid';
        this._setPortalViewMode(nextMode);
        // หากอยู่แท็บ ทั้งหมด (สไลด์) แล้วกดสลับมุมมอง ให้คงแท็บเดิมหรืออัปเดตทันที
        this._refreshPortalHomeBody(sec);
      });
    }

    // สลับแท็บหมวดหมู่
    const tabsWrap = sec.querySelector('#homePortalTabs');
    if (tabsWrap) {
      tabsWrap.addEventListener('click', (e) => {
        const tabBtn = e.target.closest('[data-pt-cat]');
        if (!tabBtn) return;
        this._portalCatFilter = tabBtn.getAttribute('data-pt-cat') || 'quick';
        this._refreshPortalHomeBody(sec);
      });
    }

    // ช่องกรองคำค้นหาจิ๋ว (เมื่อมี > 8 ระบบ)
    const searchInp = sec.querySelector('#homePortalSearchInput');
    const clearBtn = sec.querySelector('#btnHomePortalSearchClear');
    if (searchInp) {
      searchInp.addEventListener('input', () => {
        this._portalSearchQuery = searchInp.value;
        if (clearBtn) clearBtn.classList.toggle('hidden', !this._portalSearchQuery);
        this._refreshPortalHomeBody(sec);
      });
    }
    if (clearBtn) {
      clearBtn.addEventListener('click', () => {
        this._portalSearchQuery = '';
        if (searchInp) { searchInp.value = ''; searchInp.focus(); }
        clearBtn.classList.add('hidden');
        this._refreshPortalHomeBody(sec);
      });
    }

    // Event Delegation สำหรับคลิกการ์ด, แตะหัวหมวด, ปุ่มดูเพิ่ม, ก๊อปลิงก์ และเปิด QR
    const bodyHost = sec.querySelector('#homePortalBodyHost');
    if (bodyHost) {
      bodyHost.addEventListener('click', (e) => {
        const expandBtn = e.target.closest('[data-pt-toggle-expand]');
        if (expandBtn) {
          const key = expandBtn.getAttribute('data-pt-toggle-expand');
          if (key) {
            this._portalExpandedMap[key] = !this._portalExpandedMap[key];
            this._refreshPortalHomeBody(sec);
          }
          return;
        }

        const jumpCatBtn = e.target.closest('[data-pt-jump-cat]');
        if (jumpCatBtn) {
          const cat = jumpCatBtn.getAttribute('data-pt-jump-cat');
          if (cat) {
            this._portalCatFilter = cat;
            this._refreshPortalHomeBody(sec);
          }
          return;
        }

        const copyBtn = e.target.closest('[data-pt-copy]');
        if (copyBtn) {
          e.stopPropagation();
          NEXUS.UI.copyText(copyBtn.getAttribute('data-pt-copy'), 'คัดลอกลิงก์ระบบงานแล้ว');
          return;
        }

        const qrBtn = e.target.closest('[data-pt-qr]');
        if (qrBtn) {
          e.stopPropagation();
          const url = qrBtn.getAttribute('data-pt-qr') || '';
          if (NEXUS.MOD_QR_BRIDGE && typeof NEXUS.MOD_QR_BRIDGE.open === 'function') {
            NEXUS.MOD_QR_BRIDGE.open({ url, autoCamera: false });
          } else {
            NEXUS.UI.copyText(url, 'คัดลอกลิงก์แล้ว');
          }
          return;
        }

        const card = e.target.closest('[data-home-portal]');
        if (card) {
          const item = this._getPortalItems().find(p => p.id === card.getAttribute('data-home-portal'));
          if (!item) return;
          this._recordPortalRecent(item.id);
          if (NEXUS.MOD_PORTAL && typeof NEXUS.MOD_PORTAL.openPortalItem === 'function') {
            NEXUS.MOD_PORTAL.openPortalItem(item);
          } else if (item.url) {
            window.open(item.url, '_blank', 'noopener,noreferrer');
          }
        }
      });

      bodyHost.addEventListener('keydown', (e) => {
        if (e.key !== 'Enter' && e.key !== ' ') return;
        const card = e.target.closest('[data-home-portal]');
        if (!card || e.target.closest('button')) return;
        e.preventDefault();
        card.click();
      });
    }
  }
});
