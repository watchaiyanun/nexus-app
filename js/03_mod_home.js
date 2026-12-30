/**
 * js/03_mod_home.js (v8.6 — แยกหน้าที่ชัดเจน: บันทึกด่วน = โน้ต/คลัง/คลิปบอร์ด | งานที่ต้องทำ = Checklist)
 * แกนหลักของหน้าแรกผู้บริหาร NEXUS (Command Center)
 * ทำงานร่วมกับไฟล์ย่อยอีก 2 ไฟล์ (โหลดต่อท้ายใน index.html):
 *   - js/03b_mod_home_widgets.js : Quick Capture (โน้ต/คลัง/คลิปบอร์ด), Quick Checklist v8.8 และ ศูนย์รวมระบบงานด่วน
 *   - js/03c_mod_home_datehub.js : ศูนย์ข้อมูลวันที่ (วันเงินเดือนตำรวจ 1 รอบ + ตัวแปลง พ.ศ. ↔ ค.ศ.)
 */
window.NEXUS = window.NEXUS || {};

NEXUS.MOD_HOME = Object.assign(NEXUS.MOD_HOME || {}, {
  // สถานะร่วมสำหรับวิดเจ็ตในหน้าแรก
  _captureTarget: 'note',
  _captureText: '',
  _captureTitle: '',
  _captureExpanded: false,
  _checklistFilter: 'pending',
  _isSavingChecklist: false,
  _editingTaskId: '',
  _editDraftPriority: 'normal',
  _editDraftDueDate: '',
  _undoTimer: null,
  _undoPrevList: null,
  _calTodayFetching: false,
  _calTodayFetchedKey: '',

  // สถานะ Unified Command Hero (Omnibox + PDPA-Safe Wallet Expiry Radar)
  _omniText: '',
  _omniModeOverride: '',    // '' (auto) | 'both' | 'calendar' | 'checklist'
  _omniShowExamples: false,
  _omniSubmitting: false,
  _walletRadarFetching: false,
  _walletRadarFetchedKey: '',
  _walletRadarUnsupported: false,

  // สถานะแท็บหมวดหมู่ของวิดเจ็ต "ศูนย์รวมระบบงานด่วน"
  _portalCatFilter: 'all',

  TH_DAYS_FULL: ['อาทิตย์', 'จันทร์', 'อังคาร', 'พุธ', 'พฤหัสบดี', 'ศุกร์', 'เสาร์'],
  TH_MONTHS_FULL: [
    'มกราคม', 'กุมภาพันธ์', 'มีนาคม', 'เมษายน', 'พฤษภาคม', 'มิถุนายน',
    'กรกฎาคม', 'สิงหาคม', 'กันยายน', 'ตุลาคม', 'พฤศจิกายน', 'ธันวาคม'
  ],
  TH_MONTHS_SHORT: ['ม.ค.', 'ก.พ.', 'มี.ค.', 'เม.ย.', 'พ.ค.', 'มิ.ย.', 'ก.ค.', 'ส.ค.', 'ก.ย.', 'ต.ค.', 'พ.ย.', 'ธ.ค.'],
  EN_DAYS_FULL: ['Sunday', 'Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday'],
  EN_MONTHS_FULL: [
    'January', 'February', 'March', 'April', 'May', 'June',
    'July', 'August', 'September', 'October', 'November', 'December'
  ],

  PRIORITY_META: {
    urgent: { key: 'urgent', label: 'ด่วนมาก', rank: 0 },
    high:   { key: 'high',   label: 'สำคัญ',   rank: 1 },
    normal: { key: 'normal', label: 'ทั่วไป',   rank: 2 }
  },

  DEFAULT_DOCK_KEYS: [
    'tool:pdf_studio',
    'tool:batch_image',
    'tool:drive_links',
    'tool:line_builder',
    'tool:batch_renamer',
    'tool:qr_bridge',
    'app:notes',
    'app:personal_pin'
  ],

  /* ==================== 0. Scoped CSS (Command Hero + Omnibox) ==================== */

  _injectExecutiveStylesOnce() {
    if (document.getElementById('nxHomeCoreV85Styles')) return;
    ['nxHomeV8Styles', 'nxHomeV81Styles', 'nxHomeV82Styles', 'nxHomeV83Styles', 'nxHomeV84Styles'].forEach(oldId => {
      const el = document.getElementById(oldId);
      if (el) el.remove();
    });

    const style = document.createElement('style');
    style.id = 'nxHomeCoreV85Styles';
    style.textContent = `
      /* ==================== Unified Command Hero ==================== */
      .nx-cmd-hero {
        border-radius: var(--radius-md, 18px);
        background: var(--bg-surface, #ffffff);
        border: 1px solid var(--border-color, #e2e8f0);
        box-shadow: var(--shadow-sm, 0 6px 20px rgba(15, 23, 42, 0.06));
        padding: 13px 15px;
        margin-bottom: 14px;
        position: relative;
        overflow: hidden;
      }
      .nx-cmd-hero::before {
        content: '';
        position: absolute;
        left: 0;
        right: 0;
        top: 0;
        height: 3px;
        background: linear-gradient(90deg, #0f2544 0%, #2563eb 48%, #d97706 100%);
      }

      .nx-hero-pills {
        display: flex;
        align-items: center;
        flex-wrap: wrap;
        gap: 8px;
      }
      .nx-hero-pill {
        display: inline-flex;
        align-items: center;
        gap: 7px;
        padding: 6px 11px;
        border-radius: 99px;
        background: var(--pill-bg, rgba(15, 37, 68, 0.06));
        border: 1px solid var(--pill-bd, rgba(15, 37, 68, 0.12));
        color: var(--text-primary, #0f172a);
        font-size: 0.8rem;
        line-height: 1.25;
        cursor: pointer;
        max-width: 100%;
        min-width: 0;
        transition: transform 0.14s ease, border-color 0.14s ease, box-shadow 0.14s ease;
      }
      .nx-hero-pill:hover:not(:disabled) {
        transform: translateY(-1px);
        border-color: var(--pill-accent, #1d4ed8);
        box-shadow: 0 3px 10px rgba(15, 23, 42, 0.07);
      }
      .nx-hero-pill:disabled { opacity: 0.6; cursor: default; }
      .nx-hero-pill-ico {
        display: inline-flex;
        align-items: center;
        justify-content: center;
        color: var(--pill-accent, #1d4ed8);
        flex-shrink: 0;
      }
      .nx-hero-pill-ico svg { width: 15px; height: 15px; }
      .nx-hero-pill-main { font-weight: 700; white-space: nowrap; flex-shrink: 0; }
      .nx-hero-pill-detail {
        color: var(--text-secondary, #475569);
        white-space: nowrap;
        overflow: hidden;
        text-overflow: ellipsis;
        max-width: 240px;
      }
      .nx-hero-pill-sep { color: var(--text-muted, #94a3b8); flex-shrink: 0; }
      .nx-hero-pill-chev { width: 13px; height: 13px; color: var(--text-muted, #94a3b8); flex-shrink: 0; }
      .nx-hero-pill.pill-live .nx-hero-pill-main { color: #15803d; }
      [data-theme="dark"] .nx-hero-pill.pill-live .nx-hero-pill-main { color: #4ade80; }
      .nx-hero-pill.pill-pin-right { margin-left: auto; }

      .nx-hero-divider {
        height: 1px;
        background: var(--border-color, #e2e8f0);
        margin: 11px 0;
        opacity: 0.85;
      }

      /* ==================== Natural Omnibox ==================== */
      .nx-omnibox-form { display: flex; align-items: center; gap: 8px; }
      .nx-omnibox-input-wrap {
        flex: 1;
        min-width: 0;
        display: flex;
        align-items: center;
        gap: 8px;
        padding: 3px 8px 3px 12px;
        border-radius: 12px;
        background: var(--bg-subtle, #f8fafc);
        border: 1.5px solid var(--border-strong, #cbd5e1);
        transition: border-color 0.16s ease, box-shadow 0.16s ease, background 0.16s ease;
      }
      .nx-omnibox-input-wrap:focus-within {
        border-color: var(--gold-500, #d97706);
        background: var(--bg-surface, #ffffff);
        box-shadow: 0 0 0 3px rgba(217, 119, 6, 0.14);
      }
      #homeOmniboxCard input.nx-omnibox-input,
      #homeOmniboxCard input.nx-omnibox-input:focus {
        flex: 1;
        min-width: 0;
        width: 100%;
        border: none !important;
        outline: none !important;
        box-shadow: none !important;
        background: transparent !important;
        color: var(--text-primary, #0f172a);
        font-size: 0.92rem;
        padding: 7px 0 !important;
        margin: 0 !important;
        height: auto !important;
        min-height: 0 !important;
        font-family: inherit;
      }
      #homeOmniboxCard input.nx-omnibox-input::placeholder { color: var(--text-muted, #94a3b8); }
      .nx-omni-ex-toggle {
        border: none;
        background: transparent;
        color: var(--text-muted, #64748b);
        font-size: 0.72rem;
        font-weight: 600;
        padding: 4px 7px;
        border-radius: 7px;
        cursor: pointer;
        white-space: nowrap;
        flex-shrink: 0;
        transition: background 0.14s ease, color 0.14s ease;
      }
      .nx-omni-ex-toggle:hover,
      .nx-omni-ex-toggle.active {
        background: var(--bg-hover, #e2e8f0);
        color: var(--text-primary, #0f172a);
      }

      .nx-omnibox-preview {
        margin-top: 9px;
        padding-top: 9px;
        border-top: 1px dashed var(--border-color, #e2e8f0);
        display: flex;
        align-items: center;
        justify-content: space-between;
        flex-wrap: wrap;
        gap: 8px;
      }
      .nx-omni-chips { display: flex; flex-wrap: wrap; align-items: center; gap: 6px; }
      .nx-omni-chip {
        display: inline-flex;
        align-items: center;
        gap: 4px;
        padding: 3px 8px;
        border-radius: 99px;
        font-size: 0.74rem;
        font-weight: 600;
        background: var(--bg-subtle, #f1f5f9);
        color: var(--text-primary, #0f172a);
        border: 1px solid var(--border-color, #e2e8f0);
      }
      .nx-omni-chip svg { width: 12px; height: 12px; }
      .nx-omni-chip.chip-cal { background: rgba(37, 99, 235, 0.1); color: #1d4ed8; border-color: rgba(37, 99, 235, 0.25); }
      .nx-omni-chip.chip-loc { background: rgba(15, 118, 110, 0.1); color: #0f766e; border-color: rgba(15, 118, 110, 0.25); }
      .nx-omni-chip.chip-urgent { background: rgba(220, 38, 38, 0.12); color: #b91c1c; border-color: rgba(220, 38, 38, 0.3); }
      .nx-omni-chip.chip-high { background: rgba(234, 88, 12, 0.12); color: #c2410c; border-color: rgba(234, 88, 12, 0.3); }
      [data-theme="dark"] .nx-omni-chip.chip-cal { color: #93c5fd; }
      [data-theme="dark"] .nx-omni-chip.chip-loc { color: #5eead4; }
      [data-theme="dark"] .nx-omni-chip.chip-urgent { color: #fca5a5; }
      [data-theme="dark"] .nx-omni-chip.chip-high { color: #fdba74; }

      .nx-omni-mode-group {
        display: inline-flex;
        align-items: center;
        gap: 4px;
        padding: 2px;
        border-radius: 99px;
        background: var(--bg-subtle, #f1f5f9);
        border: 1px solid var(--border-color, #e2e8f0);
      }
      .nx-omni-mode-btn {
        border: none;
        background: transparent;
        color: var(--text-secondary, #475569);
        font-size: 0.72rem;
        font-weight: 600;
        padding: 4px 9px;
        border-radius: 99px;
        cursor: pointer;
        transition: all 0.15s ease;
        white-space: nowrap;
      }
      .nx-omni-mode-btn.active {
        background: var(--navy-800, #0f2544);
        color: #ffffff;
      }
      .nx-omni-examples {
        display: flex;
        align-items: center;
        gap: 6px;
        flex-wrap: wrap;
        margin-top: 9px;
        padding-top: 8px;
        border-top: 1px dashed var(--border-color, #e2e8f0);
      }
      .nx-omni-ex-btn {
        border: 1px solid var(--border-color, #e2e8f0);
        background: var(--bg-subtle, #f8fafc);
        color: var(--text-secondary, #475569);
        font-size: 0.72rem;
        padding: 3px 9px;
        border-radius: 99px;
        cursor: pointer;
        transition: border-color 0.15s ease, color 0.15s ease;
      }
      .nx-omni-ex-btn:hover {
        border-color: var(--gold-500, #d97706);
        color: var(--text-primary, #0f172a);
      }

      @keyframes nxPulseHighlight {
        0% { box-shadow: 0 0 0 0 rgba(217, 119, 6, 0.45); }
        70% { box-shadow: 0 0 0 10px rgba(217, 119, 6, 0); }
        100% { box-shadow: 0 0 0 0 rgba(217, 119, 6, 0); }
      }
      .nx-pulse-focus {
        animation: nxPulseHighlight 1.1s ease 2;
        border-color: var(--gold-500, #d97706) !important;
      }

      @media (max-width: 780px) {
        .nx-hero-pills { gap: 6px; }
        .nx-hero-pill { width: 100%; justify-content: flex-start; border-radius: 11px; padding: 7px 11px; }
        .nx-hero-pill.pill-pin-right { margin-left: 0; }
        .nx-hero-pill-detail { max-width: none; flex: 1; }
        .nx-omnibox-form { flex-direction: column; align-items: stretch; }
      }
    `;
    document.head.appendChild(style);
  },

  /* ==================== 1. Render หลักของหน้าแรก ==================== */

  render(container) {
    const el = container || document.getElementById('mainContent');
    if (!el) return;

    this._injectExecutiveStylesOnce();
    if (typeof this._injectPortalWidgetStylesOnce === 'function') {
      this._injectPortalWidgetStylesOnce();
    }

    const esc = NEXUS.UI.escapeHtml;
    const isImp = NEXUS.AUTH.isImpersonating();

    const canCalendar = NEXUS.RBAC.canAccessApp('calendar');
    const canNotes = NEXUS.RBAC.canAccessApp('notes');
    const canVault = NEXUS.RBAC.canAccessApp('vault');
    const canPortal = NEXUS.RBAC.canAccessApp('portal');
    const canPin = NEXUS.RBAC.canAccessApp('personal_pin');
    const canChecklist = NEXUS.RBAC.canAccessTool('checklist');
    const canMiniUtils = NEXUS.RBAC.canAccessTool('mini_utils');

    // ซิงก์ปฏิทินวันนี้ & เรดาร์เอกสารหมดอายุแบบเบื้องหลัง (PDPA-Safe)
    if (canCalendar) this._ensureTodayCalendarLoaded();
    if (canPin && !isImp) this._ensureWalletExpiryRadarLoaded();

    const allNotes = canNotes ? this._getNotes() : [];
    const allVault = canVault ? this._getVaultItems() : [];
    const allPortal = canPortal ? this._getPortalItems() : [];
    const allChecklist = canChecklist ? this._getChecklist() : [];

    const calToday = this._getTodayCalendarData();
    const todayEvents = Array.isArray(calToday.events) ? calToday.events : [];
    const todayStats = calToday.stats || { freeHours: 8.5, totalHours: 0 };

    const dockItems = this._resolveDockItems();
    const captureTargets = this._getAvailableCaptureTargets({ canChecklist, canNotes, canVault, canMiniUtils });
    if (captureTargets.length > 0 && !captureTargets.some(t => t.key === this._captureTarget)) {
      this._captureTarget = captureTargets[0].key;
    }

    const now = new Date();
    const thaiFullDate = this._formatFullThaiDate(now);
    const engFullDate = this._formatFullEngDate(now);
    const thaiShortMonth = this.TH_MONTHS_SHORT[now.getMonth()];
    const dayNum = now.getDate();
    const syncLabel = this._getSyncStatusLabel();
    const perms = { canCalendar, canChecklist, canPin, isImp };

    const quickCaptureHtml = (captureTargets.length > 0 && typeof this._renderQuickCaptureWidget === 'function')
      ? this._renderQuickCaptureWidget(captureTargets, isImp)
      : '';
    const checklistHtml = (canChecklist && typeof this._renderInteractiveChecklistWidget === 'function')
      ? this._renderInteractiveChecklistWidget(allChecklist, isImp, canCalendar)
      : '';
    const portalHtml = (canPortal && typeof this._renderPortalHomeCard === 'function')
      ? this._renderPortalHomeCard(allPortal, isImp)
      : '';

    el.innerHTML = `
      <div class="nx-home-shell">
        <div class="nx-home-backdrop-arc" aria-hidden="true"></div>

        <div class="nx-home-canvas">
          <!-- ==================== 1. การ์ดวันที่ 2 ภาษา (แตะเพื่อเปิด Smart Date & Payday Hub) ==================== -->
          <button type="button" class="nx-date-plaque" id="btnHomeDateCard" title="แตะเพื่อเช็กวันเงินเดือนตำรวจและแปลงปี พ.ศ. ↔ ค.ศ.">
            <div class="nx-date-leaf" aria-hidden="true">
              <span class="nx-date-leaf-month">${esc(thaiShortMonth)}</span>
              <strong class="nx-date-leaf-day">${dayNum}</strong>
            </div>

            <div class="nx-date-copy">
              <div class="nx-date-th">${esc(thaiFullDate)}</div>
              <div class="nx-date-en">${esc(engFullDate)}</div>
            </div>

            <div class="nx-date-right">
              <span class="nx-sync-pill">
                <span class="nx-live-dot" aria-hidden="true"></span>
                <span id="homeSyncStatusText">${esc(syncLabel)}</span>
              </span>
              <i data-lucide="chevron-right" class="nx-date-chevron"></i>
            </div>
          </button>

          <!-- ==================== 2. Unified Command Hero (Status Pills + Natural Omnibox) ==================== -->
          ${this._renderCommandHeroCard({ canCalendar, canChecklist, canPin, isImp, todayEvents, todayStats, allChecklist })}

          <!-- ==================== 3. วิดเจ็ต "ปฏิทินวันนี้" (Vertical Time-Rail) ==================== -->
          ${canCalendar ? this._renderTodayCalendarCard(todayEvents, isImp) : ''}

          <!-- ==================== 4. วิดเจ็ต "เครื่องมือโปรด" (Floating 2.5D Glossy Squircles) ==================== -->
          <section class="nx-card">
            <div class="nx-card-head">
              <div class="nx-card-title-group">
                <span class="nx-title-ico ico-navy"><i data-lucide="layout-grid"></i></span>
                <div>
                  <h3 class="nx-card-title">เครื่องมือโปรด</h3>
                </div>
              </div>
              <button type="button" id="btnHomeCustomizeDock" class="nx-link-btn" ${isImp ? 'disabled' : ''}>
                ปรับแต่ง <i data-lucide="chevron-right"></i>
              </button>
            </div>

            <div class="nx-fav-grid">
              ${dockItems.map(item => `
                <button type="button" class="nx-fav-btn" data-dock-launch="${esc(item.dockKey)}" title="${esc(item.desc || item.label)}">
                  <span class="nx-squircle" style="background:${esc(item.bg)};--sq-glow:${esc(item.shadowColor || 'rgba(15,37,68,0.45)')};">
                    <i data-lucide="${esc(item.icon)}"></i>
                  </span>
                  <span class="nx-fav-label">${esc(item.label)}</span>
                </button>
              `).join('')}
            </div>
          </section>

          <!-- ==================== 5. บันทึกด่วน + งานที่ต้องทำ (จาก 03b_mod_home_widgets.js) ==================== -->
          ${(quickCaptureHtml || checklistHtml) ? `
            <div class="nx-bento-2">
              ${quickCaptureHtml}
              ${checklistHtml}
            </div>
          ` : ''}

          <!-- ==================== 6. สมุดโน้ตล่าสุด + คลังเอกสารล่าสุด ==================== -->
          ${(canNotes || canVault) ? `
            <div class="nx-bento-2">
              ${canNotes ? this._renderNotesHomeCard(allNotes, isImp) : ''}
              ${canVault ? this._renderVaultHomeCard(allVault, isImp) : ''}
            </div>
          ` : ''}

          <!-- ==================== 7. ศูนย์รวมระบบงานด่วน (จาก 03b_mod_home_widgets.js) ==================== -->
          ${portalHtml}
        </div>
      </div>
    `;

    this._bindEvents(el, captureTargets, todayEvents, perms);
    this._hydrateHomePreviewImages(el);
    if (NEXUS.APP && typeof NEXUS.APP.updateGlobalNotifBadge === 'function') {
      NEXUS.APP.updateGlobalNotifBadge();
    }
    if (window.lucide) window.lucide.createIcons({ nodes: [el] });
  },

  /* ==================== 2. Unified Command Hero (Status Pills + Natural Omnibox) ==================== */

  _renderCommandHeroCard({ canCalendar, canChecklist, canPin, isImp, todayEvents, todayStats, allChecklist }) {
    const esc = NEXUS.UI.escapeHtml;
    const showOmnibox = (canCalendar || canChecklist) && !isImp;
    const parsed = showOmnibox ? this._parseOmniboxInput(this._omniText, { canCalendar, canChecklist }) : null;

    return `
      <section class="nx-cmd-hero" id="homeOmniboxCard">
        <div class="nx-hero-pills" id="homeCommandHeroPills">
          ${this._renderCommandHeroPillsInnerHtml({ canCalendar, canChecklist, canPin, isImp, todayEvents, todayStats, allChecklist })}
        </div>

        ${showOmnibox ? `
          <div class="nx-hero-divider"></div>

          <form id="homeOmniboxForm" class="nx-omnibox-form" autocomplete="off">
            <div class="nx-omnibox-input-wrap">
              <i data-lucide="terminal" style="width:16px;height:16px;color:var(--gold-500);flex-shrink:0;"></i>
              <input
                type="text"
                id="homeOmniboxInput"
                class="nx-omnibox-input"
                value="${esc(this._omniText)}"
                placeholder="สั่งงานด่วน: พรุ่งนี้ 14:00 ประชุมสรุปแผน @ห้อง 3 !ด่วน"
              />
              <button
                type="button"
                id="btnHomeOmniClear"
                class="btn-icon-sm ${this._omniText.trim() ? '' : 'hidden'}"
                title="ล้างข้อความ"
                style="width:26px;height:26px;flex-shrink:0;"
              >
                <i data-lucide="x" style="width:14px;height:14px;"></i>
              </button>
              <button
                type="button"
                id="btnHomeOmniToggleEx"
                class="nx-omni-ex-toggle ${this._omniShowExamples && !this._omniText.trim() ? 'active' : ''}"
                title="ดูตัวอย่างคำสั่งภาษาคน"
              >
                ตัวอย่าง
              </button>
            </div>

            <button
              type="submit"
              id="btnHomeOmniSubmit"
              class="btn btn-primary btn-sm"
              style="height:40px;padding:0 16px;flex-shrink:0;border-radius:11px;"
              ${this._omniSubmitting ? 'disabled' : ''}
            >
              <i data-lucide="send"></i>
              <span id="homeOmniSubmitLabel">${esc(parsed.submitLabel)}</span>
            </button>
          </form>

          <div id="homeOmniboxPreviewHost">
            ${this._renderOmniboxPreviewHtml(parsed, { canCalendar, canChecklist })}
          </div>
        ` : ''}
      </section>
    `;
  },

  _renderCommandHeroPillsInnerHtml({ canCalendar, canChecklist, canPin, isImp, todayEvents, todayStats, allChecklist }) {
    const esc = NEXUS.UI.escapeHtml;
    const pills = [];

    if (canCalendar) {
      const nextDetail = this._getDetailedNextEvent(todayEvents);
      const freeHrs = Number(todayStats && todayStats.freeHours != null ? todayStats.freeHours : 8.5);
      const isLive = nextDetail.isLive;
      const accent = isLive ? '#16a34a' : (nextDetail.event ? '#1d4ed8' : '#2563eb');
      const bg = isLive ? 'rgba(22,163,74,0.10)' : 'rgba(37,99,235,0.08)';
      const bd = isLive ? 'rgba(22,163,74,0.28)' : 'rgba(37,99,235,0.20)';

      let mainTxt = `วันนี้ ${todayEvents.length} นัด`;
      let detailTxt = `ว่าง ${freeHrs} ชม.`;
      if (isLive && nextDetail.event) {
        mainTxt = 'กำลังประชุม';
        detailTxt = `${nextDetail.event.title} • ว่าง ${freeHrs} ชม.`;
      } else if (nextDetail.event && nextDetail.isUpcoming) {
        mainTxt = `${nextDetail.event.startTime} (${nextDetail.badge})`;
        detailTxt = `${nextDetail.event.title} • ว่าง ${freeHrs} ชม.`;
      } else if (todayEvents.length > 0) {
        mainTxt = `วันนี้ ${todayEvents.length} นัด`;
        detailTxt = `${nextDetail.badge} • ว่าง ${freeHrs} ชม.`;
      }

      pills.push(`
        <button
          type="button"
          class="nx-hero-pill ${isLive ? 'pill-live' : ''}"
          id="btnHeroCalPill"
          style="--pill-accent:${accent};--pill-bg:${bg};--pill-bd:${bd};"
          title="แตะเพื่อดูนัดหมายหรือเปิดปฏิทิน"
        >
          <span class="nx-hero-pill-ico"><i data-lucide="calendar-clock"></i></span>
          <span class="nx-hero-pill-main">${esc(mainTxt)}</span>
          <span class="nx-hero-pill-sep">•</span>
          <span class="nx-hero-pill-detail">${esc(detailTxt)}</span>
          <i data-lucide="chevron-right" class="nx-hero-pill-chev"></i>
        </button>
      `);
    }

    if (canChecklist) {
      const todayYmd = this._todayYmd();
      const sortedPending = this._sortChecklistItems((allChecklist || []).filter(x => !x.done));
      const urgentCount = sortedPending.filter(x => x.priority === 'urgent').length;
      const dueCount = sortedPending.filter(x => x.dueDate && x.dueDate <= todayYmd).length;
      const topTask = sortedPending[0] || null;

      let accent = '#16a34a';
      let bg = 'rgba(22,163,74,0.09)';
      let bd = 'rgba(22,163,74,0.22)';
      let ico = 'check-circle-2';
      let mainTxt = 'เคลียร์งานครบแล้ว';
      let detailTxt = `${(allChecklist || []).length} รายการ`;

      if (urgentCount > 0) {
        accent = '#dc2626';
        bg = 'rgba(220,38,38,0.09)';
        bd = 'rgba(220,38,38,0.26)';
        ico = 'flame';
        mainTxt = `ด่วน ${urgentCount} / ค้าง ${sortedPending.length}`;
        detailTxt = topTask ? topTask.text : '';
      } else if (dueCount > 0) {
        accent = '#d97706';
        bg = 'rgba(217,119,6,0.10)';
        bd = 'rgba(217,119,6,0.26)';
        ico = 'clock-alert';
        mainTxt = `ถึงกำหนด ${dueCount} / ค้าง ${sortedPending.length}`;
        detailTxt = topTask ? topTask.text : '';
      } else if (sortedPending.length > 0) {
        accent = '#0f766e';
        bg = 'rgba(15,118,110,0.09)';
        bd = 'rgba(15,118,110,0.22)';
        ico = 'check-circle-2';
        mainTxt = `งานค้าง ${sortedPending.length}`;
        detailTxt = topTask ? topTask.text : '';
      }

      pills.push(`
        <button
          type="button"
          class="nx-hero-pill"
          id="btnHeroTaskPill"
          style="--pill-accent:${accent};--pill-bg:${bg};--pill-bd:${bd};"
          title="แตะเพื่อเลื่อนไปจัดการ Checklist"
        >
          <span class="nx-hero-pill-ico"><i data-lucide="${ico}"></i></span>
          <span class="nx-hero-pill-main">${esc(mainTxt)}</span>
          ${detailTxt ? `<span class="nx-hero-pill-sep">•</span><span class="nx-hero-pill-detail">${esc(detailTxt)}</span>` : ''}
          <i data-lucide="chevron-right" class="nx-hero-pill-chev"></i>
        </button>
      `);
    }

    if (canPin && !isImp) {
      const radar = this._getWalletExpirySummary();
      let accent = '#64748b';
      let bg = 'rgba(100,116,139,0.08)';
      let bd = 'rgba(100,116,139,0.20)';
      let ico = 'shield-check';
      let mainTxt = 'PIN ปกติ';
      let detailTxt = '';

      if (radar.alerts.length > 0) {
        const first = radar.alerts[0];
        const isExpired = first.daysLeft <= 0;
        accent = isExpired ? '#be123c' : '#d97706';
        bg = isExpired ? 'rgba(190,18,60,0.10)' : 'rgba(217,119,6,0.12)';
        bd = isExpired ? 'rgba(190,18,60,0.32)' : 'rgba(217,119,6,0.34)';
        ico = 'shield-alert';
        mainTxt = `บัตรใกล้หมด ${radar.alerts.length} ใบ`;
        detailTxt = `${first.title} (${first.text})`;
      } else if (!radar.checked) {
        accent = '#7f1d1d';
        bg = 'rgba(127,29,29,0.07)';
        bd = 'rgba(127,29,29,0.18)';
        ico = 'wallet-cards';
        mainTxt = 'คลังลับ PIN';
        detailTxt = this._walletRadarFetching ? 'กำลังตรวจ...' : '';
      }

      pills.push(`
        <button
          type="button"
          class="nx-hero-pill pill-pin-right"
          id="btnHeroPinPill"
          style="--pill-accent:${accent};--pill-bg:${bg};--pill-bd:${bd};"
          title="เปิดกระเป๋าเอกสารส่วนตัว (PIN Wallet)"
        >
          <span class="nx-hero-pill-ico"><i data-lucide="${ico}"></i></span>
          <span class="nx-hero-pill-main">${esc(mainTxt)}</span>
          ${detailTxt ? `<span class="nx-hero-pill-sep">•</span><span class="nx-hero-pill-detail">${esc(detailTxt)}</span>` : ''}
        </button>
      `);
    }

    return pills.join('');
  },

  _bindCommandHeroPillsEvents(scopeEl, todayEvents) {
    if (!scopeEl) return;

    const btnCal = scopeEl.querySelector('#btnHeroCalPill');
    if (btnCal) {
      btnCal.addEventListener('click', () => {
        const nextDetail = this._getDetailedNextEvent(todayEvents || []);
        if (nextDetail.event && (nextDetail.isLive || nextDetail.isUpcoming) && NEXUS.MOD_CALENDAR && typeof NEXUS.MOD_CALENDAR.openEventModal === 'function') {
          NEXUS.MOD_CALENDAR.openEventModal(nextDetail.event);
        } else {
          NEXUS.APP.navigate('calendar');
        }
      });
    }

    const btnTask = scopeEl.querySelector('#btnHeroTaskPill');
    if (btnTask) {
      btnTask.addEventListener('click', () => {
        this._checklistFilter = 'pending';
        if (typeof this._updateChecklistWidgetDom === 'function') this._updateChecklistWidgetDom();
        const clCard = document.getElementById('homeChecklistCard');
        if (clCard) {
          clCard.scrollIntoView({ behavior: 'smooth', block: 'center' });
          clCard.classList.remove('nx-pulse-focus');
          void clCard.offsetWidth;
          clCard.classList.add('nx-pulse-focus');
          setTimeout(() => clCard.classList.remove('nx-pulse-focus'), 2300);
        } else {
          if (NEXUS.MOD_TOOLS) NEXUS.MOD_TOOLS._activeTool = 'checklist';
          NEXUS.APP.navigate('tools');
        }
      });
    }

    const btnPin = scopeEl.querySelector('#btnHeroPinPill');
    if (btnPin) {
      btnPin.addEventListener('click', () => NEXUS.APP.navigate('personal_pin'));
    }
  },

  _updateCommandHeroStatusDom() {
    const pillsHost = document.getElementById('homeCommandHeroPills');
    if (!pillsHost || NEXUS.STATE.activeTab !== 'home') return;

    const isImp = NEXUS.AUTH && NEXUS.AUTH.isImpersonating();
    const canCalendar = NEXUS.RBAC && NEXUS.RBAC.canAccessApp('calendar');
    const canChecklist = NEXUS.RBAC && NEXUS.RBAC.canAccessTool('checklist');
    const canPin = NEXUS.RBAC && NEXUS.RBAC.canAccessApp('personal_pin');
    const calToday = this._getTodayCalendarData();
    const todayEvents = Array.isArray(calToday.events) ? calToday.events : [];
    const todayStats = calToday.stats || { freeHours: 8.5, totalHours: 0 };
    const allChecklist = canChecklist ? this._getChecklist() : [];

    pillsHost.innerHTML = this._renderCommandHeroPillsInnerHtml({
      canCalendar, canChecklist, canPin, isImp, todayEvents, todayStats, allChecklist
    });
    this._bindCommandHeroPillsEvents(pillsHost, todayEvents);
    if (window.lucide) window.lucide.createIcons({ nodes: [pillsHost] });
  },

  _updateBriefingStripDom() {
    this._updateCommandHeroStatusDom();
  },

  _getDetailedNextEvent(events) {
    if (!Array.isArray(events) || events.length === 0) {
      return {
        event: null, isLive: false, isUpcoming: false, badge: 'ว่าง',
        title: 'วันนี้ไม่มีนัดหมาย', sub: 'แตะเพื่อเปิดปฏิทินหรือลงนัดใหม่'
      };
    }

    const nowMin = this._getNowMinutes();
    let upcoming = null;
    let firstAllDay = null;

    for (const ev of events) {
      if (ev.allDay) {
        if (!firstAllDay) firstAllDay = ev;
        continue;
      }
      const st = this._parseHmToMin(ev.startTime);
      const en = this._parseHmToMin(ev.endTime);
      if (st != null && en != null && nowMin >= st && nowMin < en) {
        const left = en - nowMin;
        return {
          event: ev, isLive: true, isUpcoming: false,
          badge: `เหลือ ${this._formatMinutesTH(left)}`,
          title: ev.title || 'นัดหมาย',
          sub: `${ev.startTime}–${ev.endTime}${ev.location ? ' • ' + ev.location : ''}`
        };
      }
      if (st != null && st > nowMin && !upcoming) {
        upcoming = { ev, diff: st - nowMin };
      }
    }

    if (upcoming) {
      const ev = upcoming.ev;
      return {
        event: ev, isLive: false, isUpcoming: true,
        badge: `อีก ${this._formatMinutesTH(upcoming.diff)}`,
        title: ev.title || 'นัดหมาย',
        sub: `${ev.startTime}–${ev.endTime}${ev.location ? ' • ' + ev.location : ''}`
      };
    }

    if (firstAllDay) {
      return {
        event: firstAllDay, isLive: false, isUpcoming: true, badge: 'ทั้งวัน',
        title: firstAllDay.title || 'กิจกรรมทั้งวัน',
        sub: firstAllDay.location || 'กิจกรรมทั้งวันวันนี้'
      };
    }

    return {
      event: events[events.length - 1], isLive: false, isUpcoming: false,
      badge: 'ผ่านครบแล้ว', title: 'ผ่านครบทุกนัดวันนี้แล้ว',
      sub: `รวมวันนี้ ${events.length} รายการ`
    };
  },

  _formatMinutesTH(mins) {
    const m = Math.max(1, Math.round(Number(mins || 0)));
    if (m < 60) return `${m} น.`;
    const hrs = Math.floor(m / 60);
    const rem = m % 60;
    return rem > 0 ? `${hrs} ชม. ${rem} น.` : `${hrs} ชม.`;
  },

  /* ==================== 2.1 PDPA-Safe Wallet Expiry Radar ==================== */

  _getWalletExpirySummary() {
    if (NEXUS.MOD_PIN && typeof NEXUS.MOD_PIN.isUnlocked === 'function' && NEXUS.MOD_PIN.isUnlocked() && typeof NEXUS.MOD_PIN._getExpiryAlerts === 'function') {
      const liveAlerts = NEXUS.MOD_PIN._getExpiryAlerts().map(a => ({
        title: a.doc ? a.doc.title : 'เอกสารส่วนตัว',
        suffix: a.suffix || '',
        daysLeft: a.daysLeft,
        text: a.text
      }));
      this._saveLocalCache('wallet_expiry_radar', { checked: true, date: this._todayYmd(), alerts: liveAlerts });
      return { checked: true, alerts: liveAlerts };
    }

    if (NEXUS.STATE && NEXUS.STATE.walletExpiryRadar && NEXUS.STATE.walletExpiryRadar.date === this._todayYmd()) {
      return {
        checked: true,
        alerts: Array.isArray(NEXUS.STATE.walletExpiryRadar.alerts) ? NEXUS.STATE.walletExpiryRadar.alerts : []
      };
    }

    try {
      const raw = localStorage.getItem(this._getCacheKey('wallet_expiry_radar'));
      if (raw) {
        const parsed = JSON.parse(raw);
        if (parsed && parsed.date === this._todayYmd() && Array.isArray(parsed.alerts)) {
          return { checked: Boolean(parsed.checked), alerts: parsed.alerts };
        }
      }
    } catch (e) {}

    return { checked: false, alerts: [] };
  },

  async _ensureWalletExpiryRadarLoaded() {
    if (this._walletRadarFetching || this._walletRadarUnsupported) return;
    const u = NEXUS.AUTH && NEXUS.AUTH.getActiveUser ? NEXUS.AUTH.getActiveUser() : null;
    const today = this._todayYmd();
    const key = `${u ? u.userId : ''}:${today}`;
    if (this._walletRadarFetchedKey === key) return;

    this._walletRadarFetching = true;
    this._walletRadarFetchedKey = key;
    try {
      const res = await NEXUS.API.call('wallet_expiry_radar', {});
      if (res && res.ok && Array.isArray(res.alerts)) {
        const payload = { checked: true, date: today, alerts: res.alerts };
        NEXUS.STATE.walletExpiryRadar = payload;
        this._saveLocalCache('wallet_expiry_radar', payload);
        this._walletRadarFetching = false;
        this._updateCommandHeroStatusDom();
        return;
      }
    } catch (err) {
      const msg = String(err && err.message ? err.message : err);
      if (msg.includes('ไม่พบคำสั่ง') || msg.includes('PIN_REQUIRED')) {
        this._walletRadarUnsupported = true;
      }
    } finally {
      this._walletRadarFetching = false;
    }
  },

  /* ==================== 2.2 Natural Omnibox Engine ==================== */

  _renderOmniboxPreviewHtml(parsed, { canCalendar, canChecklist }) {
    const esc = NEXUS.UI.escapeHtml;

    if (!parsed.raw.trim()) {
      if (!this._omniShowExamples) return '';
      const examples = [
        'พรุ่งนี้ 14:00 ประชุมสรุปแผน @ห้อง 3 !ด่วน',
        'วันศุกร์ 09:30-11:00 ตรวจเยี่ยมพื้นที่ @สน.พญาไท',
        'ตรวจร่างหนังสือสั่งการ !ด่วน @วันนี้'
      ];
      return `
        <div class="nx-omni-examples">
          <span class="text-xs text-muted">ลองแตะตัวอย่าง:</span>
          ${examples.map(ex => `
            <button type="button" class="nx-omni-ex-btn" data-omni-example="${esc(ex)}">${esc(ex)}</button>
          `).join('')}
        </div>
      `;
    }

    const chips = [];
    chips.push(`<span class="nx-omni-chip"><i data-lucide="type"></i> ${esc(parsed.title || '(รอชื่อเรื่อง)')}</span>`);

    if (parsed.dateLabel) {
      const timePart = parsed.hasTime ? ` ${parsed.startTime}–${parsed.endTime}` : '';
      chips.push(`<span class="nx-omni-chip chip-cal"><i data-lucide="calendar"></i> ${esc(parsed.dateLabel + timePart)}</span>`);
    }
    if (parsed.location) {
      chips.push(`<span class="nx-omni-chip chip-loc"><i data-lucide="map-pin"></i> ${esc(parsed.location)}</span>`);
    }
    if (parsed.priority === 'urgent') {
      chips.push(`<span class="nx-omni-chip chip-urgent"><i data-lucide="flame"></i> ด่วนมาก</span>`);
    } else if (parsed.priority === 'high') {
      chips.push(`<span class="nx-omni-chip chip-high"><i data-lucide="flag"></i> สำคัญ</span>`);
    }

    const modes = [];
    if (canCalendar && canChecklist) modes.push({ key: 'both', label: 'ปฏิทิน + งาน' });
    if (canCalendar) modes.push({ key: 'calendar', label: 'เฉพาะปฏิทิน' });
    if (canChecklist) modes.push({ key: 'checklist', label: 'เฉพาะงาน' });

    return `
      <div class="nx-omnibox-preview">
        <div class="nx-omni-chips">${chips.join('')}</div>
        <div class="nx-omni-mode-group" role="group" aria-label="เลือกปลายทางบันทึก">
          ${modes.map(m => `
            <button type="button" class="nx-omni-mode-btn ${parsed.mode === m.key ? 'active' : ''}" data-omni-mode="${m.key}">
              ${esc(m.label)}
            </button>
          `).join('')}
        </div>
      </div>
    `;
  },

  _parseOmniboxInput(rawInput, { canCalendar, canChecklist }) {
    const thDigits = { '๐': '0', '๑': '1', '๒': '2', '๓': '3', '๔': '4', '๕': '5', '๖': '6', '๗': '7', '๘': '8', '๙': '9' };
    const raw = String(rawInput || '').replace(/[๐-๙]/g, c => thDigits[c] || c).trim();

    const out = {
      raw, title: '', dateYmd: '', dateLabel: '', hasExplicitDate: false,
      hasTime: false, startTime: '09:00', endTime: '10:00', location: '',
      priority: 'normal', category: 'work',
      mode: canChecklist ? 'checklist' : 'calendar',
      submitLabel: 'สั่งงาน'
    };

    if (!raw) return out;
    let s = raw;

    if (/(?:^|\s)(?:!ด่วนมาก|!ด่วน|!urgent|!1)(?=\s|$)/i.test(s)) {
      out.priority = 'urgent';
      s = s.replace(/(?:^|\s)(?:!ด่วนมาก|!ด่วน|!urgent|!1)(?=\s|$)/gi, ' ');
    } else if (/(?:^|\s)(?:!สำคัญ|!high|!2)(?=\s|$)/i.test(s)) {
      out.priority = 'high';
      s = s.replace(/(?:^|\s)(?:!สำคัญ|!high|!2)(?=\s|$)/gi, ' ');
    }

    if (/(?:^|\s)#ส่วนตัว(?=\s|$)/.test(s)) {
      out.category = 'personal';
      s = s.replace(/(?:^|\s)#ส่วนตัว(?=\s|$)/g, ' ');
    } else if (/(?:^|\s)#(?:อื่นๆ|อื่น)(?=\s|$)/.test(s)) {
      out.category = 'other';
      s = s.replace(/(?:^|\s)#(?:อื่นๆ|อื่น)(?=\s|$)/g, ' ');
    } else if (/(?:^|\s)#งาน(?=\s|$)/.test(s)) {
      out.category = 'work';
      s = s.replace(/(?:^|\s)#งาน(?=\s|$)/g, ' ');
    }

    if (/(?:^|\s)@(?:วันนี้|today)(?=\s|$)/i.test(s)) {
      out.dateYmd = this._todayYmd();
      out.dateLabel = 'วันนี้';
      out.hasExplicitDate = true;
      s = s.replace(/(?:^|\s)@(?:วันนี้|today)(?=\s|$)/gi, ' ');
    } else if (/(?:^|\s)@(?:พรุ่งนี้|tomorrow)(?=\s|$)/i.test(s)) {
      out.dateYmd = this._offsetYmd(1);
      out.dateLabel = 'พรุ่งนี้';
      out.hasExplicitDate = true;
      s = s.replace(/(?:^|\s)@(?:พรุ่งนี้|tomorrow)(?=\s|$)/gi, ' ');
    } else if (/(?:^|\s)@มะรืน(?=\s|$)/i.test(s)) {
      out.dateYmd = this._offsetYmd(2);
      out.dateLabel = 'มะรืน';
      out.hasExplicitDate = true;
      s = s.replace(/(?:^|\s)@มะรืน(?=\s|$)/gi, ' ');
    } else {
      const mAtDate = s.match(/(?:^|\s)@(\d{4}-\d{2}-\d{2})(?=\s|$)/);
      if (mAtDate) {
        out.dateYmd = mAtDate[1];
        out.dateLabel = this._formatShortYmdTH(mAtDate[1]);
        out.hasExplicitDate = true;
        s = s.replace(mAtDate[0], ' ');
      }
    }

    const locMatch = s.match(/(?:^|\s)@(.+?)(?=\s+(?:วันนี้|พรุ่งนี้|มะรืน|วัน(?:จันทร์|อังคาร|พุธ|พฤหัส(?:บดี)?|ศุกร์|เสาร์|อาทิตย์)|\d{1,2}[:.]\d{2})|$)/);
    if (locMatch) {
      out.location = locMatch[1].trim();
      s = s.replace(locMatch[0], ' ');
    }

    if (!out.hasExplicitDate) {
      if (/(?:^|\s)(?:วันนี้|today)(?=\s|$)/i.test(s)) {
        out.dateYmd = this._todayYmd();
        out.dateLabel = 'วันนี้';
        out.hasExplicitDate = true;
        s = s.replace(/(?:^|\s)(?:วันนี้|today)(?=\s|$)/gi, ' ');
      } else if (/(?:^|\s)(?:พรุ่งนี้|tomorrow)(?=\s|$)/i.test(s)) {
        out.dateYmd = this._offsetYmd(1);
        out.dateLabel = 'พรุ่งนี้';
        out.hasExplicitDate = true;
        s = s.replace(/(?:^|\s)(?:พรุ่งนี้|tomorrow)(?=\s|$)/gi, ' ');
      } else if (/(?:^|\s)มะรืน(?:นี้)?(?=\s|$)/i.test(s)) {
        out.dateYmd = this._offsetYmd(2);
        out.dateLabel = 'มะรืน';
        out.hasExplicitDate = true;
        s = s.replace(/(?:^|\s)มะรืน(?:นี้)?(?=\s|$)/gi, ' ');
      } else {
        const mIso = s.match(/(?:^|\s)(\d{4}-\d{2}-\d{2})(?=\s|$)/);
        const mDmy = !mIso ? s.match(/(?:^|\s)(\d{1,2})\/(\d{1,2})(?:\/(\d{2,4}))?(?=\s|$)/) : null;
        const mWeekday = (!mIso && !mDmy) ? s.match(/(?:^|\s)วัน(อาทิตย์|จันทร์|อังคาร|พุธ|พฤหัสบดี|พฤหัส|ศุกร์|เสาร์)(?:หน้า)?(?=\s|$)/) : null;

        if (mIso) {
          out.dateYmd = mIso[1];
          out.dateLabel = this._formatShortYmdTH(mIso[1]);
          out.hasExplicitDate = true;
          s = s.replace(mIso[0], ' ');
        } else if (mDmy) {
          const dd = Number(mDmy[1]);
          const mm = Number(mDmy[2]);
          let yy = mDmy[3] ? Number(mDmy[3]) : new Date().getFullYear();
          if (yy < 100) yy += (yy > 50 ? 1957 : 2000);
          if (yy > 2400) yy -= 543;
          if (dd >= 1 && dd <= 31 && mm >= 1 && mm <= 12) {
            out.dateYmd = `${yy}-${String(mm).padStart(2, '0')}-${String(dd).padStart(2, '0')}`;
            out.dateLabel = this._formatShortYmdTH(out.dateYmd);
            out.hasExplicitDate = true;
            s = s.replace(mDmy[0], ' ');
          }
        } else if (mWeekday) {
          const wMap = { 'อาทิตย์': 0, 'จันทร์': 1, 'อังคาร': 2, 'พุธ': 3, 'พฤหัส': 4, 'พฤหัสบดี': 4, 'ศุกร์': 5, 'เสาร์': 6 };
          const targetDay = wMap[mWeekday[1]];
          const isNextWeek = mWeekday[0].includes('หน้า');
          const now = new Date();
          let diff = (targetDay - now.getDay() + 7) % 7;
          if (diff === 0 && isNextWeek) diff = 7;
          else if (isNextWeek && diff < 7) diff += 7;
          out.dateYmd = this._offsetYmd(diff);
          out.dateLabel = `วัน${mWeekday[1]} (${this._formatShortYmdTH(out.dateYmd)})`;
          out.hasExplicitDate = true;
          s = s.replace(mWeekday[0], ' ');
        }
      }
    }

    const tmRange = s.match(/(?:^|\s)(\d{1,2})[:.](\d{2})\s*[-–ถึง]+\s*(\d{1,2})[:.](\d{2})(?:\s*น\.?)?(?=\s|$)/);
    const tmSingle = !tmRange ? s.match(/(?:^|\s)(?:เวลา\s*)?(\d{1,2})[:.](\d{2})(?:\s*น\.?)?(?=\s|$)/) : null;
    const tmThaiSpoken = (!tmRange && !tmSingle)
      ? s.match(/(?:^|\s)(บ่าย\s*(\d{1,2})|(\d{1,2})\s*โมง(?:เช้า|เย็น)?)(?:\s*(ครึ่ง))?(?=\s|$)/)
      : null;

    const pad2 = n => ('0' + Math.max(0, Math.min(23, Number(n)))).slice(-2);

    if (tmRange) {
      const sh = Number(tmRange[1]);
      const eh = Number(tmRange[3]);
      if (sh <= 23 && eh <= 23) {
        out.hasTime = true;
        out.startTime = `${pad2(sh)}:${tmRange[2]}`;
        out.endTime = `${pad2(eh)}:${tmRange[4]}`;
        s = s.replace(tmRange[0], ' ');
      }
    } else if (tmSingle) {
      const sh = Number(tmSingle[1]);
      const sm = Number(tmSingle[2]);
      if (sh <= 23 && sm <= 59) {
        out.hasTime = true;
        out.startTime = `${pad2(sh)}:${tmSingle[2]}`;
        out.endTime = `${pad2(Math.min(23, sh + 1))}:${tmSingle[2]}`;
        s = s.replace(tmSingle[0], ' ');
      }
    } else if (tmThaiSpoken) {
      let sh = 9;
      if (tmThaiSpoken[2]) {
        const b = Number(tmThaiSpoken[2]);
        sh = b >= 1 && b <= 6 ? b + 12 : b;
      } else if (tmThaiSpoken[3]) {
        sh = Number(tmThaiSpoken[3]);
        if (tmThaiSpoken[0].includes('เย็น') && sh >= 1 && sh <= 6) sh += 12;
      }
      const sm = tmThaiSpoken[4] ? '30' : '00';
      if (sh <= 23) {
        out.hasTime = true;
        out.startTime = `${pad2(sh)}:${sm}`;
        out.endTime = `${pad2(Math.min(23, sh + 1))}:${sm}`;
        s = s.replace(tmThaiSpoken[0], ' ');
      }
    }

    if (out.hasTime && !out.dateYmd) {
      out.dateYmd = this._todayYmd();
      out.dateLabel = 'วันนี้';
    }

    out.title = s.replace(/\s+/g, ' ').trim();

    let autoMode = 'checklist';
    if ((out.hasTime || out.location) && canCalendar && canChecklist) autoMode = 'both';
    else if ((out.hasTime || out.location) && canCalendar) autoMode = 'calendar';
    else if (!canChecklist && canCalendar) autoMode = 'calendar';

    let mode = this._omniModeOverride || autoMode;
    if (mode === 'both' && !(canCalendar && canChecklist)) mode = canCalendar ? 'calendar' : 'checklist';
    if (mode === 'calendar' && !canCalendar) mode = 'checklist';
    if (mode === 'checklist' && !canChecklist) mode = 'calendar';
    out.mode = mode;

    out.submitLabel = mode === 'both'
      ? 'ลงปฏิทิน + งาน'
      : (mode === 'calendar' ? 'ลงปฏิทิน' : 'เพิ่มลงงาน');

    return out;
  },

  _bindOmniboxEvents(container, perms) {
    const card = container.querySelector('#homeOmniboxCard');
    if (!card) return;

    const form = card.querySelector('#homeOmniboxForm');
    const inp = card.querySelector('#homeOmniboxInput');
    const btnClear = card.querySelector('#btnHomeOmniClear');
    const btnToggleEx = card.querySelector('#btnHomeOmniToggleEx');
    const previewHost = card.querySelector('#homeOmniboxPreviewHost');
    const submitLabel = card.querySelector('#homeOmniSubmitLabel');

    const refreshPreview = () => {
      const parsed = this._parseOmniboxInput(this._omniText, perms);
      const hasText = Boolean(this._omniText.trim());
      if (btnClear) btnClear.classList.toggle('hidden', !hasText);
      if (btnToggleEx) {
        btnToggleEx.classList.toggle('hidden', hasText);
        btnToggleEx.classList.toggle('active', this._omniShowExamples && !hasText);
      }
      if (submitLabel) submitLabel.textContent = parsed.submitLabel;
      if (previewHost) {
        previewHost.innerHTML = this._renderOmniboxPreviewHtml(parsed, perms);
        if (window.lucide) window.lucide.createIcons({ nodes: [previewHost] });
      }
    };

    if (inp) {
      inp.addEventListener('focus', () => {
        if (!this._omniText.trim() && !this._omniShowExamples) {
          this._omniShowExamples = true;
          refreshPreview();
        }
      });
      inp.addEventListener('blur', () => {
        setTimeout(() => {
          if (!this._omniText.trim() && document.activeElement !== inp) {
            this._omniShowExamples = false;
            refreshPreview();
          }
        }, 160);
      });
      inp.addEventListener('input', () => {
        this._omniText = inp.value;
        if (!this._omniText.trim()) this._omniModeOverride = '';
        refreshPreview();
      });
    }

    if (btnToggleEx) {
      btnToggleEx.addEventListener('mousedown', (e) => e.preventDefault());
      btnToggleEx.addEventListener('click', () => {
        this._omniShowExamples = !this._omniShowExamples;
        refreshPreview();
        if (this._omniShowExamples && inp) inp.focus();
      });
    }

    if (btnClear) {
      btnClear.addEventListener('mousedown', (e) => e.preventDefault());
      btnClear.addEventListener('click', () => {
        this._omniText = '';
        this._omniModeOverride = '';
        if (inp) { inp.value = ''; inp.focus(); }
        refreshPreview();
      });
    }

    if (previewHost) {
      previewHost.addEventListener('mousedown', (e) => {
        if (e.target.closest('[data-omni-example], [data-omni-mode]')) e.preventDefault();
      });
      previewHost.addEventListener('click', (e) => {
        const exBtn = e.target.closest('[data-omni-example]');
        if (exBtn) {
          this._omniText = exBtn.getAttribute('data-omni-example') || '';
          this._omniModeOverride = '';
          if (inp) { inp.value = this._omniText; inp.focus(); }
          refreshPreview();
          return;
        }
        const modeBtn = e.target.closest('[data-omni-mode]');
        if (modeBtn) {
          this._omniModeOverride = modeBtn.getAttribute('data-omni-mode') || '';
          refreshPreview();
        }
      });
    }

    if (form) {
      form.addEventListener('submit', (e) => {
        e.preventDefault();
        this._submitOmnibox(perms);
      });
    }
  },

  async _submitOmnibox(perms) {
    if (this._omniSubmitting) return;
    if (NEXUS.AUTH && NEXUS.AUTH.isImpersonating()) {
      return NEXUS.UI.toast('อยู่ในโหมดจำลองมุมมอง ไม่สามารถสั่งงานจริงได้', 'error');
    }

    const inp = document.getElementById('homeOmniboxInput');
    const rawText = String(inp ? inp.value : this._omniText).trim();
    if (!rawText) {
      NEXUS.UI.toast('กรุณาพิมพ์คำสั่ง เช่น พรุ่งนี้ 14:00 ประชุมสรุปแผน @ห้อง 3 !ด่วน', 'warning');
      if (inp) inp.focus();
      return;
    }

    const parsed = this._parseOmniboxInput(rawText, perms);
    if (!parsed.title) {
      NEXUS.UI.toast('กรุณาระบุชื่องานหรือหัวข้อนัดหมายด้วยครับ', 'warning');
      if (inp) inp.focus();
      return;
    }

    const doCalendar = parsed.mode === 'both' || parsed.mode === 'calendar';
    const doChecklist = parsed.mode === 'both' || parsed.mode === 'checklist';

    this._omniSubmitting = true;
    const btnSub = document.getElementById('btnHomeOmniSubmit');
    if (btnSub) btnSub.disabled = true;

    const results = [];
    try {
      if (doCalendar) {
        NEXUS.UI.showLoading('กำลังบันทึกนัดหมายลง Google Calendar...');
        const dateYmd = parsed.dateYmd || this._todayYmd();
        const colorKey = parsed.priority === 'urgent'
          ? 'red'
          : (parsed.priority === 'high' ? 'orange' : (parsed.category === 'personal' ? 'green' : 'blue'));

        const calRes = await NEXUS.API.call('cal_event_save', {
          title: parsed.title,
          date: dateYmd,
          endDate: dateYmd,
          allDay: !parsed.hasTime,
          startTime: parsed.startTime,
          endTime: parsed.endTime,
          location: parsed.location || '',
          description: 'สร้างด่วนจาก NEXUS Natural Omnibox',
          category: parsed.category || 'work',
          colorKey,
          reminderMinutes: 15
        });

        if (calRes && calRes.ok && calRes.event) {
          results.push('ปฏิทิน');
          if (dateYmd === this._todayYmd()) {
            const cur = this._getTodayCalendarData();
            const nextEvents = [...(cur.events || []), calRes.event].sort((a, b) => (a.startMs || 0) - (b.startMs || 0));
            NEXUS.STATE.calendarToday = Object.assign({}, cur, {
              date: dateYmd,
              events: nextEvents,
              count: nextEvents.length
            });
            this._updateTodayCalendarDom();
            this._ensureTodayCalendarLoaded(true);
          }
        }
      }

      if (doChecklist && typeof this._saveChecklist === 'function') {
        const taskLabelParts = [parsed.title];
        if (parsed.hasTime) taskLabelParts.push(`(${parsed.startTime})`);
        if (parsed.location) taskLabelParts.push(`@${parsed.location}`);

        const newTask = {
          id: 'cl_' + Date.now() + '_' + Math.floor(Math.random() * 1000),
          text: taskLabelParts.join(' '),
          done: false,
          priority: parsed.priority,
          dueDate: parsed.dateYmd || '',
          createdAt: new Date().toISOString()
        };

        const list = [...this._getChecklist()];
        list.unshift(newTask);
        await this._saveChecklist(list);
        results.push('Checklist');
      }

      this._omniText = '';
      this._omniModeOverride = '';
      this._omniShowExamples = false;
      if (inp) inp.value = '';
      const previewHost = document.getElementById('homeOmniboxPreviewHost');
      const btnClear = document.getElementById('btnHomeOmniClear');
      const btnToggleEx = document.getElementById('btnHomeOmniToggleEx');
      const submitLabel = document.getElementById('homeOmniSubmitLabel');
      const emptyParsed = this._parseOmniboxInput('', perms);
      if (btnClear) btnClear.classList.add('hidden');
      if (btnToggleEx) {
        btnToggleEx.classList.remove('hidden');
        btnToggleEx.classList.remove('active');
      }
      if (submitLabel) submitLabel.textContent = emptyParsed.submitLabel;
      if (previewHost) previewHost.innerHTML = '';

      this._haptic();
      this._updateCommandHeroStatusDom();
      NEXUS.UI.toast(`บันทึก "${parsed.title}" ลง ${results.join(' + ')} เรียบร้อยแล้ว`, 'success');
    } catch (err) {
      NEXUS.UI.toast(err.message || 'ไม่สามารถบันทึกคำสั่งได้', 'error');
    } finally {
      this._omniSubmitting = false;
      if (btnSub) btnSub.disabled = false;
      NEXUS.UI.hideLoading();
    }
  },

  /* ==================== 3. วิดเจ็ต "ปฏิทินวันนี้" (Vertical Time-Rail) ==================== */

  _renderTodayCalendarCard(events, isImp) {
    return `
      <section class="nx-card" id="homeTodayCalSection">
        ${this._renderTodayCalendarInnerHtml(events, isImp)}
      </section>
    `;
  },

  _renderTodayCalendarInnerHtml(events, isImp) {
    const esc = NEXUS.UI.escapeHtml;
    const list = events.slice(0, 5);
    const nowMin = this._getNowMinutes();

    const getCatStyle = (cat, colorKey) => {
      if (cat === 'personal' || colorKey === 'green') return { rail: '#16a34a', bg: 'rgba(22,163,74,0.12)', text: '#15803d' };
      if (colorKey === 'orange') return { rail: '#ea580c', bg: 'rgba(234,88,12,0.12)', text: '#c2410c' };
      if (cat === 'other' || colorKey === 'purple') return { rail: '#7c3aed', bg: 'rgba(124,58,237,0.12)', text: '#6d28d9' };
      if (colorKey === 'red') return { rail: '#dc2626', bg: 'rgba(220,38,38,0.12)', text: '#b91c1c' };
      return { rail: '#1d4ed8', bg: 'rgba(37,99,235,0.12)', text: '#1d4ed8' };
    };

    let highlightId = '';
    let highlightLabel = '';
    for (const ev of list) {
      if (ev.allDay) continue;
      const st = this._parseHmToMin(ev.startTime);
      const en = this._parseHmToMin(ev.endTime);
      if (st != null && en != null && nowMin >= st && nowMin < en) {
        highlightId = ev.id;
        highlightLabel = 'ตอนนี้';
        break;
      }
      if (st != null && st > nowMin && !highlightId) {
        highlightId = ev.id;
        highlightLabel = 'ถัดไป';
      }
    }

    return `
      <div class="nx-card-head">
        <div class="nx-card-title-group">
          <span class="nx-title-ico ico-gold"><i data-lucide="calendar-days"></i></span>
          <h3 class="nx-card-title">ปฏิทินวันนี้</h3>
          <span class="nx-count-pill">${events.length}</span>
          ${this._calTodayFetching ? `<span class="text-xs text-muted">กำลังซิงก์...</span>` : ''}
        </div>
        <div class="nx-head-actions">
          ${!isImp ? `
            <button type="button" id="btnHomeQuickAddEvent" class="nx-soft-btn">
              <i data-lucide="plus"></i> นัดใหม่
            </button>
          ` : ''}
          <button type="button" class="nx-link-btn" data-home-nav="calendar">
            ดูทั้งหมด <i data-lucide="chevron-right"></i>
          </button>
        </div>
      </div>

      ${list.length === 0 ? `
        <div class="nx-empty-inline">
          <div class="nx-empty-inline-left">
            <span class="nx-empty-ico"><i data-lucide="calendar-check"></i></span>
            <div>
              <div class="nx-empty-title">${this._calTodayFetching ? 'กำลังดึงตารางนัดหมายจาก Google Calendar...' : 'วันนี้ยังไม่มีนัดหมายในตาราง'}</div>
              <div class="text-xs text-muted">จัดการตารางงานและซิงก์แจ้งเตือน 2 ทางกับ Google Calendar</div>
            </div>
          </div>
          ${!isImp ? `
            <button type="button" id="btnHomeEmptyAddEvent" class="btn btn-primary btn-sm">
              <i data-lucide="calendar-plus"></i> เพิ่มนัดหมาย
            </button>
          ` : ''}
        </div>
      ` : `
        <div class="nx-timerail-list">
          ${list.map(ev => {
            const st = getCatStyle(ev.category, ev.colorKey);
            const isHighlighted = ev.id && ev.id === highlightId;
            return `
              <button type="button" class="nx-timerail-row ${isHighlighted ? 'is-featured' : ''}" data-home-cal-ev="${esc(ev.id)}">
                <div class="nx-tr-time">
                  ${ev.allDay
                    ? `<span class="nx-tr-allday">ทั้งวัน</span>`
                    : `<strong class="nx-tr-start">${esc(ev.startTime || '--:--')}</strong><span class="nx-tr-end">${esc(ev.endTime || '')}</span>`
                  }
                </div>

                <span class="nx-tr-rail" style="background:${st.rail};"></span>

                <div class="nx-tr-body">
                  <div class="nx-tr-title-row">
                    <span class="nx-tr-title">${esc(ev.title || 'นัดหมาย')}</span>
                    ${isHighlighted ? `<span class="nx-tr-now-chip">${esc(highlightLabel)}</span>` : ''}
                  </div>
                  ${ev.location ? `
                    <div class="nx-tr-loc">
                      <i data-lucide="map-pin"></i>
                      <span>${esc(ev.location)}</span>
                    </div>
                  ` : ''}
                </div>

                <span class="nx-soft-pill" style="background:${st.bg};color:${st.text};">${esc(ev.categoryLabel || 'งาน')}</span>
              </button>
            `;
          }).join('')}

          ${events.length > 5 ? `
            <button type="button" class="nx-list-more-btn" data-home-nav="calendar">
              ดูเพิ่มอีก ${events.length - 5} นัดหมายวันนี้ →
            </button>
          ` : ''}
        </div>
      `}
    `;
  },

  _bindTodayCalendarEvents(scopeEl, todayEvents) {
    if (!scopeEl) return;

    ['#btnHomeQuickAddEvent', '#btnHomeEmptyAddEvent'].forEach(sel => {
      const btn = scopeEl.querySelector(sel);
      if (btn) {
        btn.addEventListener('click', () => {
          if (NEXUS.MOD_CALENDAR) NEXUS.MOD_CALENDAR.openEventModal(null, { date: this._todayYmd() });
          else NEXUS.APP.navigate('calendar');
        });
      }
    });

    scopeEl.querySelectorAll('[data-home-cal-ev]').forEach(btn => {
      btn.addEventListener('click', () => {
        const id = btn.getAttribute('data-home-cal-ev');
        const ev = (todayEvents || []).find(x => x.id === id);
        if (ev && NEXUS.MOD_CALENDAR) NEXUS.MOD_CALENDAR.openEventModal(ev);
        else NEXUS.APP.navigate('calendar');
      });
    });

    scopeEl.querySelectorAll('[data-home-nav]').forEach(el => {
      el.addEventListener('click', () => {
        const target = el.getAttribute('data-home-nav');
        if (target) NEXUS.APP.navigate(target);
      });
    });
  },

  _updateTodayCalendarDom() {
    if (NEXUS.STATE.activeTab !== 'home') return;

    const calToday = this._getTodayCalendarData();
    const todayEvents = Array.isArray(calToday.events) ? calToday.events : [];

    this._updateCommandHeroStatusDom();

    if (NEXUS.APP && typeof NEXUS.APP.updateGlobalNotifBadge === 'function') {
      NEXUS.APP.updateGlobalNotifBadge();
    }

    const sec = document.getElementById('homeTodayCalSection');
    if (sec) {
      const isImp = NEXUS.AUTH && NEXUS.AUTH.isImpersonating();
      sec.innerHTML = this._renderTodayCalendarInnerHtml(todayEvents, isImp);
      this._bindTodayCalendarEvents(sec, todayEvents);
      if (window.lucide) window.lucide.createIcons({ nodes: [sec] });
    }
  },

  _getTodayCalendarData() {
    const today = this._todayYmd();
    const cached = NEXUS.STATE && NEXUS.STATE.calendarToday;
    if (cached && cached.date === today) return cached;
    return { date: today, events: [], count: 0, stats: { freeHours: 8.5, totalHours: 0 } };
  },

  async _ensureTodayCalendarLoaded(force = false) {
    if (this._calTodayFetching) return;
    if (!force && NEXUS.APP && NEXUS.APP._isSyncing) return;

    const u = NEXUS.AUTH && NEXUS.AUTH.getActiveUser ? NEXUS.AUTH.getActiveUser() : null;
    const today = this._todayYmd();
    const key = `${u ? u.userId : ''}:${today}`;

    if (!force && this._calTodayFetchedKey === key && NEXUS.STATE.calendarToday && NEXUS.STATE.calendarToday.date === today) {
      return;
    }

    this._calTodayFetching = true;
    this._calTodayFetchedKey = key;
    try {
      const res = await NEXUS.API.call('cal_today_summary', {});
      if (res && res.ok) {
        NEXUS.STATE.calendarToday = res;
        if (NEXUS.APP && NEXUS.APP.saveLocalCache) NEXUS.APP.saveLocalCache();
        this._calTodayFetching = false;
        this._updateTodayCalendarDom();
        return;
      }
    } catch (e) {
    } finally {
      this._calTodayFetching = false;
    }
  },

  /* ==================== 4. สมุดโน้ตล่าสุด & คลังเอกสารล่าสุด ==================== */

  _renderNotesHomeCard(allNotes, isImp) {
    const esc = NEXUS.UI.escapeHtml;
    const list = allNotes.slice(0, 4);
    const colorMeta = (NEXUS.MOD_NOTES && NEXUS.MOD_NOTES.COLOR_META) ? NEXUS.MOD_NOTES.COLOR_META : {};

    return `
      <section class="nx-card nx-widget-card">
        <div class="nx-card-head">
          <div class="nx-card-title-group">
            <span class="nx-title-ico ico-teal"><i data-lucide="notebook-pen"></i></span>
            <h3 class="nx-card-title">สมุดโน้ตล่าสุด</h3>
            <span class="nx-count-pill">${allNotes.length}</span>
          </div>
          <div class="nx-head-actions">
            ${!isImp ? `<button type="button" id="btnHomeCardAddNote" class="nx-soft-btn" title="จดโน้ตใหม่"><i data-lucide="plus"></i></button>` : ''}
            <button type="button" class="nx-link-btn" data-home-nav="notes">ทั้งหมด <i data-lucide="chevron-right"></i></button>
          </div>
        </div>

        ${list.length === 0 ? `
          <div class="nx-empty-mini">ยังไม่มีบันทึกในสมุดโน้ต</div>
        ` : `
          <div class="nx-hairline-list">
            ${list.map(n => {
              const dot = (colorMeta[n.color] && colorMeta[n.color].dot) ? colorMeta[n.color].dot : '#0f766e';
              const isShared = n.visibility === 'shared';
              return `
                <button type="button" class="nx-list-row" data-home-note="${esc(n.id)}">
                  <span class="nx-row-ico" style="background:${dot}18;color:${dot};">
                    <i data-lucide="file-pen-line"></i>
                  </span>
                  <div class="nx-row-body">
                    <div class="nx-row-title">${n.pinned ? '📌 ' : ''}${esc(n.title || 'บันทึกไม่มีชื่อ')}</div>
                    <div class="nx-row-meta">${esc(n.category || 'ทั่วไป')} • ${esc(NEXUS.UI.formatDateTH(n.updatedAt))}</div>
                  </div>
                  <span class="nx-soft-pill ${isShared ? 'pill-info' : 'pill-muted'}">${isShared ? 'แชร์' : 'ส่วนตัว'}</span>
                </button>
              `;
            }).join('')}
          </div>
        `}
      </section>
    `;
  },

  _renderVaultHomeCard(allVault, isImp) {
    const esc = NEXUS.UI.escapeHtml;
    const list = allVault.slice(0, 4);

    return `
      <section class="nx-card nx-widget-card">
        <div class="nx-card-head">
          <div class="nx-card-title-group">
            <span class="nx-title-ico ico-navy"><i data-lucide="folder-kanban"></i></span>
            <h3 class="nx-card-title">คลังเอกสารล่าสุด</h3>
            <span class="nx-count-pill">${allVault.length}</span>
          </div>
          <div class="nx-head-actions">
            ${!isImp ? `<button type="button" id="btnHomeCardAddVault" class="nx-soft-btn" title="เพิ่มเอกสาร/ลิงก์"><i data-lucide="plus"></i></button>` : ''}
            <button type="button" class="nx-link-btn" data-home-nav="vault">ทั้งหมด <i data-lucide="chevron-right"></i></button>
          </div>
        </div>

        ${list.length === 0 ? `
          <div class="nx-empty-mini">ยังไม่มีรายการในคลังเอกสาร</div>
        ` : `
          <div class="nx-hairline-list">
            ${list.map(v => {
              const tm = this._getVaultTypeMeta(v);
              const thumb = this._resolveVaultThumb(v);
              return `
                <button type="button" class="nx-list-row" data-home-vault="${esc(v.id)}">
                  <span class="nx-row-thumb" style="background:${tm.bg};color:${tm.color};">
                    <i data-lucide="${tm.icon}"></i>
                    ${thumb ? `
                      <img
                        src="${esc(thumb.src)}"
                        alt=""
                        loading="lazy"
                        referrerpolicy="no-referrer"
                        data-nx-preview-img="1"
                        style="${thumb.isFavicon ? 'object-fit:contain;padding:8px;background:#ffffff;' : (thumb.isPhoto ? 'object-position:center center;' : 'object-position:center top;')}"
                      />
                    ` : ''}
                  </span>
                  <div class="nx-row-body">
                    <div class="nx-row-title">${v.pinned ? '📌 ' : ''}${esc(v.title || 'ไม่มีชื่อ')}</div>
                    <div class="nx-row-meta">${esc(v.category || 'ทั่วไป')} • ${esc(NEXUS.UI.formatDateTH(v.updatedAt))}</div>
                  </div>
                  <span class="nx-soft-pill" style="background:${tm.bg};color:${tm.color};">${tm.label}</span>
                </button>
              `;
            }).join('')}
          </div>
        `}
      </section>
    `;
  },

  _hydrateHomePreviewImages(scope) {
    if (!scope) return;
    scope.querySelectorAll('img[data-nx-preview-img]').forEach(img => {
      const markOk = () => {
        if (img.naturalWidth > 1 && img.naturalHeight > 1) {
          img.classList.add('is-loaded');
        } else {
          const tile = img.closest('.nx-pt-tile');
          if (tile) tile.classList.remove('has-real-fav');
          img.remove();
        }
      };
      const markFail = () => {
        const tile = img.closest('.nx-pt-tile');
        if (tile) tile.classList.remove('has-real-fav');
        img.remove();
      };
      if (img.complete) markOk();
      else {
        img.addEventListener('load', markOk, { once: true });
        img.addEventListener('error', markFail, { once: true });
      }
    });
  },

  /* ==================== 5. Modal แจ้งเตือนวันนี้ & ตั้งค่าด่วน ==================== */

  openNotificationsModal() {
    const esc = NEXUS.UI.escapeHtml;
    const calToday = this._getTodayCalendarData();
    const events = Array.isArray(calToday.events) ? calToday.events : [];
    const pendingTasks = this._sortChecklistItems(this._getChecklist().filter(x => !x.done));
    const radar = this._getWalletExpirySummary();

    const bodyHtml = `
      <div style="display:flex;flex-direction:column;gap:14px;">
        <section>
          <div style="display:flex;align-items:center;justify-content:space-between;margin-bottom:6px;">
            <strong class="text-sm">นัดหมายวันนี้ (${events.length})</strong>
            <button type="button" class="btn btn-ghost btn-sm" onclick="NEXUS.UI.closeModal();NEXUS.APP.navigate('calendar');">เปิดปฏิทิน</button>
          </div>
          ${events.length === 0 ? `<p class="text-xs text-muted">ไม่มีนัดหมายวันนี้</p>` : `
            <div class="checklist-list" style="margin-top:0;">
              ${events.map(ev => `
                <div class="checklist-item">
                  <div style="min-width:0;">
                    <div style="font-weight:600;font-size:0.86rem;">${esc(ev.title)}</div>
                    <div class="text-xs text-muted">${ev.allDay ? 'ทั้งวัน' : `${esc(ev.startTime)} – ${esc(ev.endTime)}`}${ev.location ? ` • ${esc(ev.location)}` : ''}</div>
                  </div>
                  <span class="badge badge-navy">${esc(ev.categoryLabel || 'งาน')}</span>
                </div>
              `).join('')}
            </div>
          `}
        </section>

        <section>
          <div style="display:flex;align-items:center;justify-content:space-between;margin-bottom:6px;">
            <strong class="text-sm">งานค้างใน Checklist (${pendingTasks.length})</strong>
            <button type="button" class="btn btn-ghost btn-sm" onclick="NEXUS.UI.closeModal();if(NEXUS.MOD_TOOLS)NEXUS.MOD_TOOLS._activeTool='checklist';NEXUS.APP.navigate('tools');">จัดการงาน</button>
          </div>
          ${pendingTasks.length === 0 ? `<p class="text-xs text-muted">🎉 ไม่มีงานค้างทำแล้ว</p>` : `
            <div class="checklist-list" style="margin-top:0;max-height:180px;overflow-y:auto;">
              ${pendingTasks.slice(0, 8).map(t => {
                const due = this._getTaskDueBadge(t.dueDate, false);
                return `
                  <div class="checklist-item">
                    <span class="text-sm">${t.priority === 'urgent' ? '🔴 ' : (t.priority === 'high' ? '🟠 ' : '')}${esc(t.text)}</span>
                    ${due ? `<span class="badge ${due.cls === 'pill-overdue' ? 'badge-danger' : 'badge-gold'}" style="font-size:0.68rem;">${esc(due.label)}</span>` : ''}
                  </div>
                `;
              }).join('')}
            </div>
          `}
        </section>

        ${radar.alerts.length > 0 ? `
          <section>
            <div style="display:flex;align-items:center;justify-content:space-between;margin-bottom:6px;">
              <strong class="text-sm">เอกสารใกล้หมดอายุ (${radar.alerts.length})</strong>
              <button type="button" class="btn btn-ghost btn-sm" onclick="NEXUS.UI.closeModal();NEXUS.APP.navigate('personal_pin');">เปิด PIN Wallet</button>
            </div>
            <div class="checklist-list" style="margin-top:0;">
              ${radar.alerts.map(a => `
                <div class="checklist-item">
                  <span class="text-sm">${esc(a.title)}${a.suffix ? ` ${esc(a.suffix)}` : ''}</span>
                  <span class="badge ${a.daysLeft <= 0 ? 'badge-danger' : 'badge-warning'}" style="font-size:0.68rem;">${esc(a.text)}</span>
                </div>
              `).join('')}
            </div>
          </section>
        ` : ''}
      </div>
    `;

    NEXUS.UI.openModal('ศูนย์แจ้งเตือนวันนี้', bodyHtml, `<button type="button" class="btn btn-outline" onclick="NEXUS.UI.closeModal()">ปิด</button>`);
  },

  openQuickSettingsModal() {
    const isDark = document.documentElement.getAttribute('data-theme') === 'dark';
    const isImp = NEXUS.AUTH && NEXUS.AUTH.isImpersonating();
    const canCalendar = NEXUS.RBAC && NEXUS.RBAC.canAccessApp('calendar');
    const canPin = NEXUS.RBAC && NEXUS.RBAC.canAccessApp('personal_pin');

    const bodyHtml = `
      <div style="display:flex;flex-direction:column;gap:8px;">
        <button type="button" class="checklist-item card-interactive" id="qsBtnTheme" style="width:100%;text-align:left;cursor:pointer;">
          <div style="display:flex;align-items:center;gap:10px;">
            <i data-lucide="${isDark ? 'sun' : 'moon'}" style="color:var(--navy-700);"></i>
            <div>
              <div style="font-weight:600;font-size:0.9rem;">${isDark ? 'สลับเป็นโหมดสว่าง (Clean Light)' : 'สลับเป็นโหมดมืด (War Room)'}</div>
              <div class="text-xs text-muted">ปรับสีหน้าจอให้เหมาะกับห้องประชุมหรือตอนกลางคืน</div>
            </div>
          </div>
          <i data-lucide="chevron-right" style="color:var(--text-muted);"></i>
        </button>

        ${!isImp ? `
          <button type="button" class="checklist-item card-interactive" id="qsBtnBio" style="width:100%;text-align:left;cursor:pointer;">
            <div style="display:flex;align-items:center;gap:10px;">
              <i data-lucide="fingerprint" style="color:#0f766e;"></i>
              <div>
                <div style="font-weight:600;font-size:0.9rem;">สแกนลายนิ้วมือ / ใบหน้า &amp; อุปกรณ์</div>
                <div class="text-xs text-muted">ตั้งค่าล็อกอินและปลดล็อกคลังลับ PIN ด้วยเซ็นเซอร์เครื่อง</div>
              </div>
            </div>
            <i data-lucide="chevron-right" style="color:var(--text-muted);"></i>
          </button>
        ` : ''}

        ${canCalendar && !isImp ? `
          <button type="button" class="checklist-item card-interactive" id="qsBtnCal" style="width:100%;text-align:left;cursor:pointer;">
            <div style="display:flex;align-items:center;gap:10px;">
              <i data-lucide="calendar-plus" style="color:#2563eb;"></i>
              <div>
                <div style="font-weight:600;font-size:0.9rem;">จัดการ / สร้างปฏิทิน Google Calendar</div>
                <div class="text-xs text-muted">เลือกปฏิทินที่แสดง สร้างปฏิทินใหม่ และกำหนดเวลาทำงาน</div>
              </div>
            </div>
            <i data-lucide="chevron-right" style="color:var(--text-muted);"></i>
          </button>
        ` : ''}

        ${!isImp ? `
          <button type="button" class="checklist-item card-interactive" id="qsBtnDock" style="width:100%;text-align:left;cursor:pointer;">
            <div style="display:flex;align-items:center;gap:10px;">
              <i data-lucide="sliders-horizontal" style="color:#d97706;"></i>
              <div>
                <div style="font-weight:600;font-size:0.9rem;">ปรับแต่งเครื่องมือโปรดหน้าแรก (App Dock)</div>
                <div class="text-xs text-muted">เลือกและเรียงลำดับ 8–12 ปุ่มลัดที่ใช้บ่อยที่สุด</div>
              </div>
            </div>
            <i data-lucide="chevron-right" style="color:var(--text-muted);"></i>
          </button>
        ` : ''}

        ${canPin ? `
          <button type="button" class="checklist-item card-interactive" id="qsBtnPin" style="width:100%;text-align:left;cursor:pointer;">
            <div style="display:flex;align-items:center;gap:10px;">
              <i data-lucide="wallet-cards" style="color:var(--maroon-700);"></i>
              <div>
                <div style="font-weight:600;font-size:0.9rem;">เปิดกระเป๋าเอกสารส่วนตัว (PIN Wallet)</div>
                <div class="text-xs text-muted">บัตรประชาชน บัตรข้าราชการ ทำสำเนาถูกต้อง + OCR</div>
              </div>
            </div>
            <i data-lucide="chevron-right" style="color:var(--text-muted);"></i>
          </button>
        ` : ''}

        <button type="button" class="checklist-item card-interactive" id="qsBtnSync" style="width:100%;text-align:left;cursor:pointer;">
          <div style="display:flex;align-items:center;gap:10px;">
            <i data-lucide="refresh-cw" style="color:#0369a1;"></i>
            <div>
              <div style="font-weight:600;font-size:0.9rem;">ซิงก์ข้อมูลทั้งหมดใหม่ทันที</div>
              <div class="text-xs text-muted">ดึงข้อมูลล่าสุดจาก Google Sheets และ Google Calendar</div>
            </div>
          </div>
          <i data-lucide="chevron-right" style="color:var(--text-muted);"></i>
        </button>

        <button type="button" class="checklist-item card-interactive" id="qsBtnSidebar" style="width:100%;text-align:left;cursor:pointer;">
          <div style="display:flex;align-items:center;gap:10px;">
            <i data-lucide="panel-left-open" style="color:#475569;"></i>
            <div>
              <div style="font-weight:600;font-size:0.9rem;">เปิดแถบเมนูหลักทั้งหมด (Sidebar)</div>
              <div class="text-xs text-muted">เข้าถึง Multi-Drive, ศูนย์รวมระบบ, แฟ้มประวัติ และแอดมิน</div>
            </div>
          </div>
          <i data-lucide="chevron-right" style="color:var(--text-muted);"></i>
        </button>
      </div>
    `;

    const footerHtml = `
      <button type="button" id="qsBtnLogout" class="btn btn-danger btn-sm" style="margin-right:auto;">
        <i data-lucide="log-out"></i> ออกจากระบบ
      </button>
      <button type="button" class="btn btn-outline btn-sm" onclick="NEXUS.UI.closeModal()">ปิด</button>
    `;

    NEXUS.UI.openModal('ตั้งค่าระบบและทางลัดด่วน', bodyHtml, footerHtml);

    const bind = (id, fn) => {
      const el = document.getElementById(id);
      if (el) el.addEventListener('click', fn);
    };

    bind('qsBtnTheme', () => { NEXUS.UI.closeModal(); if (NEXUS.APP) NEXUS.APP.toggleTheme(); });
    bind('qsBtnBio', () => {
      NEXUS.UI.closeModal();
      if (NEXUS.MOD_BIOMETRIC) NEXUS.MOD_BIOMETRIC.openManageModal();
      else NEXUS.UI.toast('ยังไม่พบโมดูล js/21_mod_biometric.js', 'warning');
    });
    bind('qsBtnCal', () => {
      NEXUS.UI.closeModal();
      if (NEXUS.MOD_CALENDAR) NEXUS.MOD_CALENDAR.openCalendarManagerModal();
      else NEXUS.UI.toast('ยังไม่พบโมดูล js/22_mod_calendar.js', 'warning');
    });
    bind('qsBtnDock', () => { NEXUS.UI.closeModal(); this.openDockCustomizerModal(); });
    bind('qsBtnPin', () => { NEXUS.UI.closeModal(); NEXUS.APP.navigate('personal_pin'); });
    bind('qsBtnSync', () => { NEXUS.UI.closeModal(); if (NEXUS.APP) NEXUS.APP.syncAllData(false); });
    bind('qsBtnSidebar', () => {
      NEXUS.UI.closeModal();
      if (NEXUS.APP && typeof NEXUS.APP._toggleMobileSidebar === 'function') NEXUS.APP._toggleMobileSidebar();
    });
    bind('qsBtnLogout', () => {
      NEXUS.UI.closeModal();
      if (NEXUS.AUTH && typeof NEXUS.AUTH.logout === 'function') NEXUS.AUTH.logout();
    });
  },

  /* ==================== 6. Event Binding หลัก ==================== */

  setSearch() {},

  _bindEvents(container, captureTargets, todayEvents, perms) {
    // แตะการ์ดวันที่ -> เปิด Smart Date & Police Payday Hub (จาก js/03c_mod_home_datehub.js)
    const btnDateCard = container.querySelector('#btnHomeDateCard');
    if (btnDateCard) {
      btnDateCard.addEventListener('click', () => {
        if (typeof this.openDateHubModal === 'function') {
          this.openDateHubModal();
        } else if (NEXUS.RBAC && NEXUS.RBAC.canAccessApp('calendar')) {
          NEXUS.APP.navigate('calendar');
        }
      });
    }

    const pillsHost = container.querySelector('#homeCommandHeroPills');
    if (pillsHost) this._bindCommandHeroPillsEvents(pillsHost, todayEvents);
    if (perms && !perms.isImp) this._bindOmniboxEvents(container, perms);

    const calSec = container.querySelector('#homeTodayCalSection');
    if (calSec) this._bindTodayCalendarEvents(calSec, todayEvents);

    container.querySelectorAll('[data-dock-launch]').forEach(btn => {
      btn.addEventListener('click', () => this._launchDockKey(btn.getAttribute('data-dock-launch')));
    });

    const btnDockCust = container.querySelector('#btnHomeCustomizeDock');
    if (btnDockCust) btnDockCust.addEventListener('click', () => this.openDockCustomizerModal());

    // ผูกวิดเจ็ตจากไฟล์ย่อย js/03b_mod_home_widgets.js
    if (typeof this._bindQuickCaptureEvents === 'function') {
      this._bindQuickCaptureEvents(container, captureTargets);
    }
    if (typeof this._bindInteractiveChecklistEvents === 'function') {
      this._bindInteractiveChecklistEvents(container);
    }
    const portalSec = container.querySelector('#homePortalSection');
    if (portalSec && typeof this._bindPortalHomeEvents === 'function') {
      this._bindPortalHomeEvents(portalSec);
    }

    const btnAddNote = container.querySelector('#btnHomeCardAddNote');
    if (btnAddNote) {
      btnAddNote.addEventListener('click', () => {
        NEXUS.APP.navigate('notes');
        setTimeout(() => { if (NEXUS.MOD_NOTES) NEXUS.MOD_NOTES.openEditorModal(null); }, 70);
      });
    }

    const btnAddVault = container.querySelector('#btnHomeCardAddVault');
    if (btnAddVault) {
      btnAddVault.addEventListener('click', () => {
        NEXUS.APP.navigate('vault');
        setTimeout(() => { if (NEXUS.MOD_VAULT) NEXUS.MOD_VAULT.openFormModal(null); }, 70);
      });
    }

    container.querySelectorAll('[data-home-nav]').forEach(el => {
      if (el.closest('#homeTodayCalSection') || el.closest('#homePortalSection')) return;
      el.addEventListener('click', () => {
        const target = el.getAttribute('data-home-nav');
        if (!target) return;
        if (target === 'tools' && NEXUS.MOD_TOOLS) NEXUS.MOD_TOOLS._activeTool = null;
        NEXUS.APP.navigate(target);
      });
    });

    container.querySelectorAll('[data-home-tool]').forEach(el => {
      el.addEventListener('click', () => {
        const toolKey = el.getAttribute('data-home-tool');
        if (!toolKey) return;
        if (toolKey === 'qr_bridge') {
          if (NEXUS.APP) NEXUS.APP.openInstantQrScanner();
          return;
        }
        if (NEXUS.MOD_TOOLS) NEXUS.MOD_TOOLS._activeTool = toolKey;
        NEXUS.APP.navigate('tools');
      });
    });

    container.querySelectorAll('[data-home-note]').forEach(el => {
      el.addEventListener('click', () => {
        const note = this._getNotes().find(n => n.id === el.getAttribute('data-home-note'));
        if (!note) return;
        NEXUS.APP.navigate('notes');
        setTimeout(() => { if (NEXUS.MOD_NOTES) NEXUS.MOD_NOTES.openNoteReader(note); }, 70);
      });
    });

    container.querySelectorAll('[data-home-vault]').forEach(el => {
      el.addEventListener('click', () => {
        const item = this._getVaultItems().find(v => v.id === el.getAttribute('data-home-vault'));
        if (!item) return;
        NEXUS.APP.navigate('vault');
        setTimeout(() => { if (NEXUS.MOD_VAULT) NEXUS.MOD_VAULT.openItemPreview(item); }, 70);
      });
    });
  },

  /* ==================== 7. App Dock / Favorites Customizer ==================== */

  _getAllDockCandidates() {
    const list = [];
    if (NEXUS.RBAC.canAccessApp('tools')) {
      NEXUS.RBAC.getVisibleTools().forEach(t => {
        const baseColor = t.color || '#0f2544';
        list.push({
          dockKey: 'tool:' + t.key,
          group: 'เครื่องมือด่วน (Quick Tools)',
          label: t.label,
          desc: t.desc,
          icon: t.icon,
          bg: `linear-gradient(145deg, ${baseColor} 0%, #091733 135%)`,
          shadowColor: baseColor
        });
      });
    }

    NEXUS.RBAC.getVisibleApps()
      .filter(a => a.key !== 'home')
      .forEach(a => {
        list.push({
          dockKey: 'app:' + a.key,
          group: 'แอปหลักใน NEXUS',
          label: a.shortLabel || a.label,
          desc: a.desc,
          icon: a.icon,
          bg: a.gradient || 'linear-gradient(145deg, #1d4ed8 0%, #091733 100%)',
          shadowColor: '#1d4ed8'
        });
      });

    if (NEXUS.RBAC.canAccessApp('portal')) {
      this._getPortalItems().forEach(p => {
        const baseColor = p.color || '#4338ca';
        list.push({
          dockKey: 'portal:' + p.id,
          group: 'ศูนย์รวมระบบ (Web Portal)',
          label: p.title,
          desc: p.category || p.url,
          icon: p.icon || 'globe',
          bg: `linear-gradient(145deg, ${baseColor} 0%, #091733 140%)`,
          shadowColor: baseColor
        });
      });
    }
    return list;
  },

  _getSavedDockKeys() {
    const st = NEXUS.STATE && NEXUS.STATE.settings ? NEXUS.STATE.settings : {};
    const raw = st.home_favorites;
    if (Array.isArray(raw) && raw.length > 0) return raw;
    if (typeof raw === 'string' && raw.trim()) {
      try {
        const parsed = JSON.parse(raw);
        if (Array.isArray(parsed) && parsed.length > 0) return parsed;
      } catch (e) {}
    }
    try {
      const cached = localStorage.getItem(this._getCacheKey('home_favorites'));
      if (cached) {
        const parsed = JSON.parse(cached);
        if (Array.isArray(parsed) && parsed.length > 0) return parsed;
      }
    } catch (e) {}
    return [...this.DEFAULT_DOCK_KEYS];
  },

  _resolveDockItems() {
    const candidates = this._getAllDockCandidates();
    const map = new Map(candidates.map(c => [c.dockKey, c]));
    const resolved = [];
    this._getSavedDockKeys().forEach(k => { if (map.has(k)) resolved.push(map.get(k)); });
    return resolved.length > 0 ? resolved : candidates.slice(0, 8);
  },

  _launchDockKey(dockKey) {
    if (!dockKey) return;
    const [kind, id] = String(dockKey).split(':');

    if (kind === 'app') {
      if (id === 'tools' && NEXUS.MOD_TOOLS) NEXUS.MOD_TOOLS._activeTool = null;
      NEXUS.APP.navigate(id);
      return;
    }
    if (kind === 'tool') {
      if (id === 'qr_bridge') {
        if (NEXUS.MOD_QR_BRIDGE) NEXUS.MOD_QR_BRIDGE.open({ url: '', autoCamera: false });
        return;
      }
      if (NEXUS.MOD_TOOLS) NEXUS.MOD_TOOLS._activeTool = id;
      NEXUS.APP.navigate('tools');
      return;
    }
    if (kind === 'portal') {
      const item = this._getPortalItems().find(p => p.id === id);
      if (!item) return;
      if (NEXUS.MOD_PORTAL && typeof NEXUS.MOD_PORTAL.openPortalItem === 'function') {
        NEXUS.MOD_PORTAL.openPortalItem(item);
      } else if (item.url) {
        window.open(item.url, '_blank', 'noopener,noreferrer');
      }
    }
  },

  openDockCustomizerModal() {
    if (NEXUS.AUTH.isImpersonating()) {
      return NEXUS.UI.toast('กรุณาออกจากโหมดจำลองมุมมองก่อนปรับแต่งเครื่องมือโปรด', 'error');
    }

    const esc = NEXUS.UI.escapeHtml;
    const candidates = this._getAllDockCandidates();
    const candMap = new Map(candidates.map(c => [c.dockKey, c]));
    let selectedKeys = this._resolveDockItems().map(x => x.dockKey);
    const groups = Array.from(new Set(candidates.map(c => c.group)));

    const renderOrderChips = () => {
      if (selectedKeys.length === 0) return `<p class="text-xs text-muted">ยังไม่ได้เลือกรายการปักหมุด</p>`;
      return selectedKeys.map((k, idx) => {
        const it = candMap.get(k);
        if (!it) return '';
        return `
          <div class="checklist-item" style="padding:7px 10px;">
            <div style="display:flex;align-items:center;gap:8px;min-width:0;">
              <span class="badge badge-navy">${idx + 1}</span>
              <span style="font-weight:600;font-size:0.86rem;">${esc(it.label)}</span>
            </div>
            <div style="display:flex;gap:3px;">
              <button type="button" class="btn-icon-sm" data-dk-up="${idx}" ${idx === 0 ? 'disabled' : ''}><i data-lucide="chevron-up"></i></button>
              <button type="button" class="btn-icon-sm" data-dk-down="${idx}" ${idx === selectedKeys.length - 1 ? 'disabled' : ''}><i data-lucide="chevron-down"></i></button>
              <button type="button" class="btn-icon-sm" data-dk-rm="${idx}" style="color:var(--danger);"><i data-lucide="x"></i></button>
            </div>
          </div>
        `;
      }).join('');
    };

    const bodyHtml = `
      <div style="display:flex;flex-direction:column;gap:14px;">
        <div>
          <div style="display:flex;align-items:center;justify-content:space-between;margin-bottom:6px;">
            <span class="text-xs text-muted" style="font-weight:700;">ลำดับเครื่องมือโปรด (<span id="dkSelCount">${selectedKeys.length}</span>/12 รายการ — แนะนำ 8 รายการสำหรับกริด 4×2):</span>
            <button type="button" id="btnDkResetDefault" class="btn btn-ghost btn-sm" style="font-size:0.75rem;">คืนค่าเริ่มต้น</button>
          </div>
          <div id="dkOrderWrap" class="checklist-list" style="margin-top:0;max-height:170px;overflow-y:auto;">
            ${renderOrderChips()}
          </div>
        </div>
        <hr style="border:none;border-top:1px dashed var(--border-color);margin:0;" />
        <div style="display:flex;flex-direction:column;gap:12px;max-height:260px;overflow-y:auto;padding-right:4px;">
          ${groups.map(grp => `
            <div>
              <div class="text-xs text-muted" style="font-weight:700;margin-bottom:6px;">${esc(grp)}</div>
              <div style="display:flex;flex-wrap:wrap;gap:6px;">
                ${candidates.filter(c => c.group === grp).map(c => `
                  <label class="check-chip">
                    <input type="checkbox" data-dk-chk="${esc(c.dockKey)}" ${selectedKeys.includes(c.dockKey) ? 'checked' : ''} />
                    <i data-lucide="${esc(c.icon)}" style="width:14px;height:14px;"></i>
                    <span>${esc(c.label)}</span>
                  </label>
                `).join('')}
              </div>
            </div>
          `).join('')}
        </div>
      </div>
    `;

    const footerHtml = `
      <button type="button" class="btn btn-outline" onclick="NEXUS.UI.closeModal()">ยกเลิก</button>
      <button type="button" id="btnDkSave" class="btn btn-primary">
        <i data-lucide="save"></i> บันทึกเครื่องมือโปรด
      </button>
    `;

    NEXUS.UI.openModal('ปรับแต่งเครื่องมือโปรดหน้าแรก', bodyHtml, footerHtml, { large: true });

    const syncCheckboxes = () => {
      document.querySelectorAll('#globalModalBody [data-dk-chk]').forEach(chk => {
        chk.checked = selectedKeys.includes(chk.getAttribute('data-dk-chk'));
      });
    };

    const syncUi = () => {
      const wrap = document.getElementById('dkOrderWrap');
      const cnt = document.getElementById('dkSelCount');
      if (cnt) cnt.textContent = String(selectedKeys.length);
      if (wrap) {
        wrap.innerHTML = renderOrderChips();
        wrap.querySelectorAll('[data-dk-up]').forEach(btn => {
          btn.addEventListener('click', () => {
            const i = Number(btn.getAttribute('data-dk-up'));
            if (i > 0) {
              [selectedKeys[i - 1], selectedKeys[i]] = [selectedKeys[i], selectedKeys[i - 1]];
              syncUi();
            }
          });
        });
        wrap.querySelectorAll('[data-dk-down]').forEach(btn => {
          btn.addEventListener('click', () => {
            const i = Number(btn.getAttribute('data-dk-down'));
            if (i < selectedKeys.length - 1) {
              [selectedKeys[i], selectedKeys[i + 1]] = [selectedKeys[i + 1], selectedKeys[i]];
              syncUi();
            }
          });
        });
        wrap.querySelectorAll('[data-dk-rm]').forEach(btn => {
          btn.addEventListener('click', () => {
            selectedKeys.splice(Number(btn.getAttribute('data-dk-rm')), 1);
            syncCheckboxes();
            syncUi();
          });
        });
        if (window.lucide) window.lucide.createIcons({ nodes: [wrap] });
      }
    };

    document.querySelectorAll('#globalModalBody [data-dk-chk]').forEach(chk => {
      chk.addEventListener('change', () => {
        const key = chk.getAttribute('data-dk-chk');
        if (chk.checked) {
          if (selectedKeys.length >= 12) {
            chk.checked = false;
            NEXUS.UI.toast('เลือกเครื่องมือโปรดได้สูงสุด 12 รายการ', 'warning');
            return;
          }
          if (!selectedKeys.includes(key)) selectedKeys.push(key);
        } else {
          selectedKeys = selectedKeys.filter(k => k !== key);
        }
        syncUi();
      });
    });

    const btnReset = document.getElementById('btnDkResetDefault');
    if (btnReset) {
      btnReset.addEventListener('click', () => {
        selectedKeys = this.DEFAULT_DOCK_KEYS.filter(k => candMap.has(k));
        syncCheckboxes();
        syncUi();
      });
    }

    const btnSave = document.getElementById('btnDkSave');
    if (btnSave) {
      btnSave.addEventListener('click', async () => {
        const finalKeys = selectedKeys.length > 0 ? selectedKeys : this.DEFAULT_DOCK_KEYS.filter(k => candMap.has(k));
        if (!NEXUS.STATE.settings) NEXUS.STATE.settings = {};
        NEXUS.STATE.settings.home_favorites = finalKeys;
        this._saveLocalCache('home_favorites', finalKeys);
        if (NEXUS.APP && NEXUS.APP.saveLocalCache) NEXUS.APP.saveLocalCache();

        try {
          NEXUS.UI.showLoading('กำลังบันทึกเครื่องมือโปรดลง Google Sheets...');
          await NEXUS.API.call('personal_settings_save', { key: 'home_favorites', value: finalKeys });
          NEXUS.UI.closeModal();
          this.render();
          NEXUS.UI.toast('อัปเดตเครื่องมือโปรดเรียบร้อยแล้ว', 'success');
        } catch (err) {
          NEXUS.UI.closeModal();
          this.render();
          NEXUS.UI.toast('บันทึกในเครื่องแล้ว (ซิงก์ Sheets ไม่สำเร็จ)', 'warning');
        } finally {
          NEXUS.UI.hideLoading();
        }
      });
    }

    syncUi();
  },

  /* ==================== 8. Shared Helpers (ใช้ร่วมกันทั้ง 3 ไฟล์ย่อย) ==================== */

  _getSyncStatusLabel() {
    if (NEXUS.APP && NEXUS.APP._isSyncing) {
      return NEXUS.STATE.isCacheHydrated ? 'กำลังอัปเดต...' : 'กำลังซิงก์...';
    }
    if (NEXUS.STATE.lastSyncAt) {
      const t = new Date(NEXUS.STATE.lastSyncAt).toLocaleTimeString('th-TH', { hour: '2-digit', minute: '2-digit' });
      return `ซิงก์ ${t} น.`;
    }
    return 'พร้อมใช้งาน';
  },

  _getAvailableCaptureTargets({ canChecklist, canNotes, canVault, canMiniUtils }) {
    const arr = [];
    if (canChecklist) {
      arr.push({
  _getAvailableCaptureTargets({ canNotes, canVault, canMiniUtils }) {
    // แยกหน้าที่ชัดเจน: กล่อง "บันทึกด่วน" ใช้เก็บข้อมูล (โน้ต / คลังเอกสาร / คลิปบอร์ดข้ามเครื่อง)
    // ส่วนการเพิ่มและติดตามงานทั้งหมดอยู่ในกล่อง "งานที่ต้องทำ (Quick Checklist)" ที่เดียว
    const arr = [];
    if (canNotes) {
      arr.push({
        key: 'note', label: 'โน้ต', icon: 'notebook-pen', actionLabel: 'บันทึกโน้ต',
        placeholder: 'จดบันทึกงาน ประชุม หรือไอเดียลงสมุดโน้ตทันที...'
      });
    }
    if (canVault) {
      arr.push({
        key: 'vault', label: 'คลัง', icon: 'folder-kanban', actionLabel: 'เก็บลงคลัง',
        placeholder: 'วางลิงก์ https://... หรือข้อความเก็บเข้าคลังเอกสาร...'
      });
    }
    if (canMiniUtils) {
      arr.push({
        key: 'scratchpad', label: 'คลิปบอร์ด', icon: 'clipboard-paste', actionLabel: 'ส่งขึ้นคลาวด์',
        placeholder: 'วางข้อความ/ลิงก์โยนข้ามเครื่อง คอม ↔ มือถือ...'
      });
    }
    return arr;
  },

  _getVaultTypeMeta(v) {
    const titleLower = String(v.title || v.fileName || '').toLowerCase();
    const mimeLower = String(v.mimeType || '').toLowerCase();
    const urlLower = String(v.url || v.fileUrl || '').toLowerCase();

    if (v.type === 'image' || mimeLower.startsWith('image/') || /\.(png|jpe?g|webp|gif|bmp)$/i.test(titleLower)) {
      return { icon: 'image', bg: 'rgba(37,99,235,0.12)', color: '#2563eb', label: 'รูป' };
    }
    if (mimeLower === 'application/pdf' || titleLower.endsWith('.pdf')) {
      return { icon: 'file-text', bg: 'rgba(190,18,60,0.12)', color: '#be123c', label: 'PDF' };
    }
    if (/\.(xlsx?|csv)$/i.test(titleLower) || mimeLower.includes('sheet') || mimeLower.includes('excel') || urlLower.includes('docs.google.com/spreadsheets')) {
      return { icon: 'file-spreadsheet', bg: 'rgba(21,128,61,0.12)', color: '#15803d', label: 'ชีต' };
    }
    if (/\.(docx?)$/i.test(titleLower) || mimeLower.includes('word') || urlLower.includes('docs.google.com/document')) {
      return { icon: 'file-text', bg: 'rgba(29,78,216,0.12)', color: '#1d4ed8', label: 'DOC' };
    }
    if (v.type === 'link') return { icon: 'link-2', bg: 'rgba(79,70,229,0.12)', color: '#4f46e5', label: 'ลิงก์' };
    if (v.type === 'note') return { icon: 'sticky-note', bg: 'rgba(15,118,110,0.12)', color: '#0f766e', label: 'บันทึก' };
    return { icon: 'file-text', bg: 'rgba(15,37,68,0.10)', color: '#0f2544', label: 'ไฟล์' };
  },

  _extractDriveFileId(v) {
    if (!v) return '';
    const directId = String(v.driveFileId || v.fileId || '').trim();
    if (/^[a-zA-Z0-9_-]{15,}$/.test(directId)) return directId;

    const candidates = [v.thumbnailUrl, v.previewUrl, v.downloadUrl, v.fileUrl, v.driveUrl, v.url];
    for (const raw of candidates) {
      const s = String(raw || '').trim();
      if (!s || !/drive\.google\.com|docs\.google\.com|googleusercontent\.com/i.test(s)) continue;
      const m1 = s.match(/\/(?:file|document|spreadsheets|presentation)\/d\/([a-zA-Z0-9_-]{15,})/);
      if (m1) return m1[1];
      const m2 = s.match(/[?&]id=([a-zA-Z0-9_-]{15,})/);
      if (m2) return m2[1];
    }
    return '';
  },

  _resolveVaultThumb(v) {
    if (!v) return null;
    const isPhoto = v.type === 'image' || String(v.mimeType || '').toLowerCase().startsWith('image/');

    if (v.thumbnailUrl && /^https?:\/\//i.test(v.thumbnailUrl)) {
      return { src: v.thumbnailUrl, isPhoto, isFavicon: false };
    }
    const driveId = this._extractDriveFileId(v);
    if (driveId) {
      return { src: `https://drive.google.com/thumbnail?id=${encodeURIComponent(driveId)}&sz=w240`, isPhoto, isFavicon: false };
    }
    const rawUrl = String(v.url || v.fileUrl || '').trim();
    if (isPhoto && /^https?:\/\//i.test(rawUrl)) {
      return { src: rawUrl, isPhoto: true, isFavicon: false };
    }
    if (v.type === 'link' && /^https?:\/\//i.test(rawUrl)) {
      const fav = this._resolveFaviconUrl('', rawUrl);
      if (fav) return { src: fav, isPhoto: false, isFavicon: true };
    }
    return null;
  },

  _resolveFaviconUrl(customUrl, pageUrl) {
    if (customUrl && /^https?:\/\//i.test(String(customUrl).trim())) return String(customUrl).trim();
    const raw = String(pageUrl || '').trim();
    if (!/^https?:\/\//i.test(raw)) return '';
    try {
      const u = new URL(raw);
      const host = String(u.hostname || '').toLowerCase();
      if (!host || host === 'localhost' || /^(127\.|10\.|192\.168\.|172\.(1[6-9]|2\d|3[01])\.)/.test(host)) return '';
      return `https://www.google.com/s2/favicons?domain=${encodeURIComponent(host)}&sz=128`;
    } catch (e) {
      return '';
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

  _getNowMinutes() {
    const d = new Date();
    return d.getHours() * 60 + d.getMinutes();
  },

  _parseHmToMin(hm) {
    const m = String(hm || '').match(/^(\d{1,2}):(\d{2})/);
    return m ? (Number(m[1]) * 60 + Number(m[2])) : null;
  },

  _formatFullThaiDate(d) {
    return `วัน${this.TH_DAYS_FULL[d.getDay()]}ที่ ${d.getDate()} ${this.TH_MONTHS_FULL[d.getMonth()]} ${d.getFullYear() + 543}`;
  },

  _formatFullEngDate(d) {
    return `${this.EN_DAYS_FULL[d.getDay()]}, ${this.EN_MONTHS_FULL[d.getMonth()]} ${d.getDate()}, ${d.getFullYear()}`;
  },

  _formatShortYmdTH(ymd) {
    const m = String(ymd || '').match(/^(\d{4})-(\d{2})-(\d{2})/);
    if (!m) return ymd;
    return `${Number(m[3])} ${this.TH_MONTHS_SHORT[Number(m[2]) - 1]} ${Number(m[1]) + 543}`;
  },

  _todayYmd() {
    const d = new Date();
    return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
  },

  _offsetYmd(days) {
    const d = new Date();
    d.setDate(d.getDate() + Number(days || 0));
    return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
  },

  _haptic() {
    try { if (navigator.vibrate) navigator.vibrate(12); } catch (e) {}
  },

  _getNotes() {
    const list = Array.isArray(NEXUS.STATE.notesItems) ? [...NEXUS.STATE.notesItems] : [];
    list.sort((a, b) => (Boolean(b.pinned) - Boolean(a.pinned)) || String(b.updatedAt || '').localeCompare(String(a.updatedAt || '')));
    return list;
  },

  _getVaultItems() {
    const list = Array.isArray(NEXUS.STATE.vaultItems) ? [...NEXUS.STATE.vaultItems] : [];
    list.sort((a, b) => (Boolean(b.pinned) - Boolean(a.pinned)) || String(b.updatedAt || '').localeCompare(String(a.updatedAt || '')));
    return list;
  },

  _getPortalItems() {
    const list = Array.isArray(NEXUS.STATE.portalItems) ? [...NEXUS.STATE.portalItems] : [];
    list.sort((a, b) => (Boolean(b.pinned) - Boolean(a.pinned)) || String(a.title || '').localeCompare(String(b.title || ''), 'th'));
    return list;
  },

  _getChecklist() {
    let arr = [];
    const raw = NEXUS.STATE && NEXUS.STATE.settings ? NEXUS.STATE.settings.checklist : null;
    if (Array.isArray(raw)) {
      arr = raw;
    } else if (typeof raw === 'string' && raw.trim()) {
      try {
        const parsed = JSON.parse(raw);
        if (Array.isArray(parsed)) arr = parsed;
      } catch (e) {}
    } else {
      try {
        const cached = localStorage.getItem(this._getCacheKey('checklist'));
        if (cached) {
          const parsed = JSON.parse(cached);
          if (Array.isArray(parsed)) arr = parsed;
        }
      } catch (e) {}
    }
    return arr.map(x => this._normalizeTask(x));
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

  _extractHost(rawUrl) {
    try { return new URL(rawUrl).hostname; } catch (e) { return String(rawUrl || '').slice(0, 48); }
  }
});
