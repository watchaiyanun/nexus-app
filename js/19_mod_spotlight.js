/**
 * js/19_mod_spotlight.js
 * แถบสั่งการด่วนสไตล์แอปพลิเคชัน (Spotlight / Command Palette)
 * - กด Ctrl+K (หรือ Cmd+K) ได้จากทุกหน้า หรือคลิกแถบ Spotlight บนหน้าแรก
 * - รองรับพิมพ์คำสั่งขึ้นต้นด้วย / (เช่น /note, /pdf, /image, /qr, /cam, /dark, /sync)
 * - ค้นหาข้ามทุกโมดูล: คำสั่งด่วน, แอปหลัก, 8 เครื่องมือด่วน, ศูนย์รวมระบบ, สมุดโน้ต, คลังเอกสาร, แฟ้มประวัติ
 * - รองรับคีย์บอร์ดเต็มรูปแบบ: ลูกศรขึ้น-ลง (↑ ↓), Enter เพื่อทำงานทันที, Esc เพื่อปิด
 */
window.NEXUS = window.NEXUS || {};

NEXUS.MOD_SPOTLIGHT = {
  _bound: false,
  _isOpen: false,
  _query: '',
  _results: [],
  _activeIndex: 0,

  /* ==================== 1. ผูกคีย์ลัดและเชื่อมกับระบบค้นหาหลัก ==================== */

  init() {
    if (this._bound) return;
    this._bound = true;

    // ดัก Ctrl+K / Cmd+K ในระดับ capture เพื่อเปิด Spotlight ทันทีจากทุกหน้า
    document.addEventListener('keydown', (e) => {
      if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'k') {
        if (!NEXUS.AUTH || !NEXUS.AUTH.getActiveUser()) return;
        e.preventDefault();
        e.stopPropagation();
        if (this._isOpen) this.close();
        else this.open('');
        return;
      }

      if (!this._isOpen) return;

      if (e.key === 'Escape') {
        e.preventDefault();
        e.stopPropagation();
        this.close();
      } else if (e.key === 'ArrowDown') {
        e.preventDefault();
        this._moveSelection(1);
      } else if (e.key === 'ArrowUp') {
        e.preventDefault();
        this._moveSelection(-1);
      } else if (e.key === 'Enter') {
        e.preventDefault();
        this._executeActive();
      }
    }, true);

    // รองรับคลิกปุ่มที่มีแอตทริบิวต์ [data-open-spotlight]
    document.addEventListener('click', (e) => {
      const trigger = e.target.closest('[data-open-spotlight]');
      if (!trigger) return;
      e.preventDefault();
      const preset = trigger.getAttribute('data-spotlight-query') || '';
      this.open(preset);
    });

    // ยกระดับ NEXUS.APP.openGlobalSearch ให้เปิด Spotlight โดยอัตโนมัติ (เมื่อกด Enter จากช่องค้นหาด้านบน)
    const patchSearch = () => {
      if (NEXUS.APP && !NEXUS.APP._spotlightPatched) {
        NEXUS.APP._spotlightPatched = true;
        NEXUS.APP.openGlobalSearch = (q = '') => {
          this.open(q);
        };
      }
    };
    patchSearch();
    setTimeout(patchSearch, 300);
  },

  /* ==================== 2. เปิด / ปิด Spotlight Overlay ==================== */

  open(initialQuery = '') {
    if (!NEXUS.AUTH || !NEXUS.AUTH.getActiveUser()) return;

    this._ensureDom();
    this._isOpen = true;
    this._query = String(initialQuery || '');
    this._activeIndex = 0;

    const backdrop = document.getElementById('nexusSpotlightBackdrop');
    const input = document.getElementById('nexusSpotlightInput');
    if (backdrop) backdrop.classList.remove('hidden');

    if (input) {
      input.value = this._query;
      setTimeout(() => {
        input.focus();
        input.setSelectionRange(input.value.length, input.value.length);
      }, 20);
    }

    this._refreshResults();
  },

  close() {
    this._isOpen = false;
    const backdrop = document.getElementById('nexusSpotlightBackdrop');
    if (backdrop) backdrop.classList.add('hidden');
  },

  _ensureDom() {
    if (document.getElementById('nexusSpotlightBackdrop')) return;

    const wrap = document.createElement('div');
    wrap.id = 'nexusSpotlightBackdrop';
    wrap.className = 'spotlight-backdrop hidden';
    wrap.innerHTML = `
      <div class="spotlight-dialog" role="dialog" aria-modal="true" aria-label="Spotlight Command Palette">
        <div class="spotlight-input-row">
          <i data-lucide="search" class="spotlight-search-icon"></i>
          <input
            type="text"
            id="nexusSpotlightInput"
            class="spotlight-input"
            placeholder="พิมพ์คำค้นหา หรือคำสั่งด่วน เช่น /note, /pdf, /image, /qr, /dark ..."
            autocomplete="off"
            spellcheck="false"
          />
          <button type="button" id="btnSpotlightClear" class="btn-icon-sm hidden" title="ล้างคำค้น">
            <i data-lucide="x"></i>
          </button>
          <span class="spotlight-kbd">ESC</span>
        </div>

        <div class="spotlight-quick-chips" id="nexusSpotlightChips">
          <button type="button" class="spotlight-chip" data-sp-chip="/note">/note จดโน้ต</button>
          <button type="button" class="spotlight-chip" data-sp-chip="/pdf">/pdf รวม-แยก PDF</button>
          <button type="button" class="spotlight-chip" data-sp-chip="/image">/image ย่อรูป</button>
          <button type="button" class="spotlight-chip" data-sp-chip="/qr">/qr สแกน-พรีวิว</button>
          <button type="button" class="spotlight-chip" data-sp-chip="/dark">/dark สลับธีม</button>
          <button type="button" class="spotlight-chip" data-sp-chip="/sync">/sync ซิงก์ข้อมูล</button>
        </div>

        <div id="nexusSpotlightList" class="spotlight-list"></div>

        <div class="spotlight-footer">
          <div style="display:flex;align-items:center;gap:12px;flex-wrap:wrap;">
            <span><kbd class="spotlight-kbd">↑</kbd> <kbd class="spotlight-kbd">↓</kbd> เลือก</span>
            <span><kbd class="spotlight-kbd">Enter</kbd> เปิดใช้งาน</span>
            <span><kbd class="spotlight-kbd">/</kbd> ดูคำสั่งด่วนทั้งหมด</span>
          </div>
          <span id="nexusSpotlightCount" class="text-xs text-muted"></span>
        </div>
      </div>
    `;

    document.body.appendChild(wrap);

    wrap.addEventListener('click', (e) => {
      if (e.target === wrap) this.close();
    });

    const input = wrap.querySelector('#nexusSpotlightInput');
    const btnClear = wrap.querySelector('#btnSpotlightClear');

    if (input) {
      input.addEventListener('input', () => {
        this._query = input.value;
        this._activeIndex = 0;
        if (btnClear) btnClear.classList.toggle('hidden', !this._query);
        this._refreshResults();
      });
    }

    if (btnClear && input) {
      btnClear.addEventListener('click', () => {
        this._query = '';
        input.value = '';
        btnClear.classList.add('hidden');
        this._activeIndex = 0;
        this._refreshResults();
        input.focus();
      });
    }

    wrap.querySelectorAll('[data-sp-chip]').forEach(chip => {
      chip.addEventListener('click', () => {
        const val = chip.getAttribute('data-sp-chip') || '';
        this._query = val;
        if (input) {
          input.value = val;
          input.focus();
        }
        if (btnClear) btnClear.classList.remove('hidden');
        this._activeIndex = 0;
        this._refreshResults();
      });
    });

    if (window.lucide) window.lucide.createIcons({ nodes: [wrap] });
  },

  /* ==================== 3. สร้างรายการคำสั่งและผลการค้นหา ==================== */

  _buildCommandCatalog() {
    const isImp = NEXUS.AUTH && NEXUS.AUTH.isImpersonating();
    const canApp = (k) => NEXUS.RBAC && NEXUS.RBAC.canAccessApp(k);
    const canTool = (k) => NEXUS.RBAC && NEXUS.RBAC.canAccessTool(k);

    const cmds = [];

    if (canApp('notes') && !isImp) {
      cmds.push({
        group: 'คำสั่งด่วน (Commands)',
        cmd: '/note',
        title: 'จดโน้ตใหม่ทันที',
        subtitle: 'เปิดหน้าต่างสร้างบันทึกในสมุดโน้ต',
        keywords: '/note new memo บันทึก จดโน้ต',
        icon: 'notebook-pen',
        color: '#0f766e',
        badge: '/note',
        run: () => {
          NEXUS.APP.navigate('notes');
          setTimeout(() => {
            if (NEXUS.MOD_NOTES && typeof NEXUS.MOD_NOTES.openEditorModal === 'function') {
              NEXUS.MOD_NOTES.openEditorModal(null);
            }
          }, 70);
        }
      });
    }

    if (canApp('vault') && !isImp) {
      cmds.push({
        group: 'คำสั่งด่วน (Commands)',
        cmd: '/vault',
        title: 'เพิ่มเอกสารหรือลิงก์ลงคลัง',
        subtitle: 'อัปโหลดไฟล์ เก็บลิงก์ หรือบันทึกย่อเข้า Smart Vault',
        keywords: '/vault upload file link เอกสาร คลัง',
        icon: 'file-plus-2',
        color: '#1d4ed8',
        badge: '/vault',
        run: () => {
          NEXUS.APP.navigate('vault');
          setTimeout(() => {
            if (NEXUS.MOD_VAULT && typeof NEXUS.MOD_VAULT.openFormModal === 'function') {
              NEXUS.MOD_VAULT.openFormModal(null);
            }
          }, 70);
        }
      });
    }

    if (canTool('qr_bridge')) {
      cmds.push({
        group: 'คำสั่งด่วน (Commands)',
        cmd: '/qr',
        title: 'เปิด QR ↔ Web Bridge',
        subtitle: 'วางลิงก์สร้าง QR และพรีวิวหน้าเว็บ 2 ทาง',
        keywords: '/qr bridge link preview คิวอาร์',
        icon: 'scan-line',
        color: '#1d4ed8',
        badge: '/qr',
        run: () => {
          if (NEXUS.MOD_QR_BRIDGE) NEXUS.MOD_QR_BRIDGE.open({ url: '', autoCamera: false });
        }
      });

      cmds.push({
        group: 'คำสั่งด่วน (Commands)',
        cmd: '/cam',
        title: 'เปิดกล้องสแกน QR Code ทันที',
        subtitle: 'เปิดกล้องเว็บแคมหรือกล้องหลังมือถือเพื่อสแกน QR',
        keywords: '/cam scan camera กล้อง สแกน',
        icon: 'camera',
        color: '#0369a1',
        badge: '/cam',
        run: () => {
          if (NEXUS.MOD_QR_BRIDGE) NEXUS.MOD_QR_BRIDGE.open({ url: '', autoCamera: true });
        }
      });
    }

    const toolSlashMap = [
      { key: 'pdf_studio', cmd: '/pdf', kw: '/pdf merge split rotate รวม แยก หมุน' },
      { key: 'batch_image', cmd: '/image', kw: '/image resize stamp ย่อรูป ประทับวันที่' },
      { key: 'drive_links', cmd: '/drive', kw: '/drive link copy export แปลงลิงก์' },
      { key: 'line_builder', cmd: '/line', kw: '/line message template ข้อความ กลุ่มไลน์' },
      { key: 'batch_renamer', cmd: '/zip', kw: '/zip rename batch เปลี่ยนชื่อ แพ็ก' },
      { key: 'checklist', cmd: '/task', kw: '/task /checklist งานที่ต้องทำ เช็กลิสต์' },
      { key: 'mini_utils', cmd: '/date', kw: '/date /clip /kb วันที่ วันทำการ คลิปบอร์ด แก้แป้นพิมพ์' }
    ];

    toolSlashMap.forEach(item => {
      if (!canTool(item.key)) return;
      const meta = NEXUS.RBAC.getToolMeta(item.key);
      if (!meta) return;
      cmds.push({
        group: 'เครื่องมือด่วน (Quick Tools)',
        cmd: item.cmd,
        title: meta.label,
        subtitle: meta.desc,
        keywords: `${item.kw} ${meta.label} ${meta.desc}`,
        icon: meta.icon,
        color: meta.color,
        badge: item.cmd,
        run: () => {
          if (NEXUS.MOD_TOOLS) NEXUS.MOD_TOOLS._activeTool = item.key;
          NEXUS.APP.navigate('tools');
        }
      });
    });

    cmds.push({
      group: 'คำสั่งระบบ (System)',
      cmd: '/dark',
      title: 'สลับโหมดมืด (War Room) / โหมดสว่าง',
      subtitle: 'เปลี่ยนธีมสีของแอป NEXUS ทันที',
      keywords: '/dark /light /theme โหมดมืด โหมดสว่าง ธีม',
      icon: 'moon',
      color: '#334155',
      badge: '/dark',
      run: () => {
        if (NEXUS.APP && typeof NEXUS.APP.toggleTheme === 'function') {
          NEXUS.APP.toggleTheme();
        }
      }
    });

    cmds.push({
      group: 'คำสั่งระบบ (System)',
      cmd: '/sync',
      title: 'ซิงก์ข้อมูลล่าสุดจาก Google Sheets',
      subtitle: 'อัปเดตโน้ต คลังเอกสาร ศูนย์รวมระบบ และการตั้งค่า',
      keywords: '/sync refresh reload ซิงก์ อัปเดต รีเฟรช',
      icon: 'refresh-cw',
      color: '#b45309',
      badge: '/sync',
      run: () => {
        if (NEXUS.APP && typeof NEXUS.APP.syncAllData === 'function') {
          NEXUS.APP.syncAllData(false);
        }
      }
    });

    return cmds;
  },

  _refreshResults() {
    const raw = String(this._query || '').trim();
    const ql = raw.toLowerCase();
    const isSlashMode = raw.startsWith('/');
    const items = [];

    const commands = this._buildCommandCatalog();

    if (!ql) {
      // โหมดเริ่มต้น: แสดงคำสั่งยอดนิยม + แอปหลักทั้งหมด
      commands.slice(0, 9).forEach(c => items.push(c));

      const apps = NEXUS.RBAC ? NEXUS.RBAC.getVisibleApps() : [];
      apps.forEach(a => {
        items.push({
          group: 'ไปยังหน้าหลัก (Apps)',
          title: a.label,
          subtitle: a.desc || '',
          icon: a.icon,
          color: '#0f2544',
          badge: 'หน้า',
          run: () => {
            if (a.key === 'tools' && NEXUS.MOD_TOOLS) NEXUS.MOD_TOOLS._activeTool = null;
            NEXUS.APP.navigate(a.key);
          }
        });
      });
    } else {
      // 1. ค้นหาคำสั่งด่วนและเครื่องมือ
      commands.forEach(c => {
        const hay = `${c.cmd} ${c.title} ${c.subtitle} ${c.keywords}`.toLowerCase();
        if (ql === '/' || hay.includes(ql)) {
          items.push(c);
        }
      });

      if (!isSlashMode) {
        // 2. ค้นหาหน้าแอปหลัก
        const apps = NEXUS.RBAC ? NEXUS.RBAC.getVisibleApps() : [];
        apps.forEach(a => {
          const hay = `${a.label} ${a.shortLabel} ${a.desc} ${a.key}`.toLowerCase();
          if (hay.includes(ql)) {
            items.push({
              group: 'หน้าแอปหลัก (Apps)',
              title: a.label,
              subtitle: a.desc || '',
              icon: a.icon,
              color: '#0f2544',
              badge: 'เปิดหน้า',
              run: () => {
                if (a.key === 'tools' && NEXUS.MOD_TOOLS) NEXUS.MOD_TOOLS._activeTool = null;
                NEXUS.APP.navigate(a.key);
              }
            });
          }
        });

        // 3. ค้นหาศูนย์รวมระบบ (Web Portal)
        if (NEXUS.RBAC.canAccessApp('portal')) {
          (NEXUS.STATE.portalItems || [])
            .filter(pt => [pt.title, pt.desc, pt.category, pt.url].join(' ').toLowerCase().includes(ql))
            .slice(0, 6)
            .forEach(pt => {
              items.push({
                group: 'ศูนย์รวมระบบ (Web Portal)',
                title: pt.title,
                subtitle: `${pt.category || 'ระบบงาน'} • ${pt.url || ''}`,
                icon: pt.icon || 'globe',
                color: pt.color || '#4338ca',
                badge: pt.openMode === 'iframe' ? 'ในแอป' : 'แท็บใหม่',
                run: () => {
                  if (NEXUS.MOD_PORTAL && typeof NEXUS.MOD_PORTAL.openPortalItem === 'function') {
                    NEXUS.MOD_PORTAL.openPortalItem(pt);
                  } else if (pt.url) {
                    window.open(pt.url, '_blank', 'noopener,noreferrer');
                  }
                }
              });
            });
        }

        // 4. ค้นหาสมุดโน้ต (Smart Notes)
        if (NEXUS.RBAC.canAccessApp('notes')) {
          (NEXUS.STATE.notesItems || [])
            .filter(n => [n.title, n.content, n.category, Array.isArray(n.tags) ? n.tags.join(' ') : n.tags].join(' ').toLowerCase().includes(ql))
            .slice(0, 6)
            .forEach(n => {
              const snippet = String(n.content || '').replace(/\s+/g, ' ').trim().slice(0, 70);
              items.push({
                group: 'สมุดโน้ต (Smart Notes)',
                title: (n.pinned ? '📌 ' : '') + (n.title || 'บันทึกไม่มีชื่อ'),
                subtitle: `${n.category || 'ทั่วไป'}${snippet ? ' • ' + snippet : ''}`,
                icon: 'notebook-pen',
                color: '#0f766e',
                badge: n.visibility === 'shared' ? 'แชร์ทีม' : 'ส่วนตัว',
                run: () => {
                  NEXUS.APP.navigate('notes');
                  setTimeout(() => {
                    if (NEXUS.MOD_NOTES && typeof NEXUS.MOD_NOTES.openNoteReader === 'function') {
                      NEXUS.MOD_NOTES.openNoteReader(n);
                    }
                  }, 70);
                }
              });
            });
        }

        // 5. ค้นหาคลังเอกสาร (Smart Vault)
        if (NEXUS.RBAC.canAccessApp('vault')) {
          (NEXUS.STATE.vaultItems || [])
            .filter(v => [v.title, v.category, v.summary, Array.isArray(v.tags) ? v.tags.join(' ') : v.tags, v.url].join(' ').toLowerCase().includes(ql))
            .slice(0, 8)
            .forEach(v => {
              items.push({
                group: 'คลังเอกสาร (Smart Vault)',
                title: (v.pinned ? '📌 ' : '') + (v.title || 'ไม่มีชื่อ'),
                subtitle: `${v.category || 'ทั่วไป'}${v.summary ? ' • ' + String(v.summary).slice(0, 60) : ''}`,
                icon: v.type === 'image' ? 'image' : (v.type === 'link' ? 'link-2' : 'file-text'),
                color: '#1d4ed8',
                badge: v.type || 'file',
                run: () => {
                  NEXUS.APP.navigate('vault');
                  setTimeout(() => {
                    if (NEXUS.MOD_VAULT && typeof NEXUS.MOD_VAULT.openItemPreview === 'function') {
                      NEXUS.MOD_VAULT.openItemPreview(v);
                    }
                  }, 70);
                }
              });
            });
        }

        // 6. ค้นหาแฟ้มประวัติ (Portfolio)
        if (NEXUS.RBAC.canAccessApp('portfolio')) {
          (NEXUS.STATE.portfolioItems || [])
            .filter(p => [p.title, p.category, p.location, p.eventDateTH, p.detail].join(' ').toLowerCase().includes(ql))
            .slice(0, 5)
            .forEach(p => {
              items.push({
                group: 'แฟ้มประวัติผลงาน',
                title: p.title,
                subtitle: `${p.eventDateTH || '-'} • ${p.location || p.category || ''}`,
                icon: 'award',
                color: '#b45309',
                badge: 'ผลงาน',
                run: () => NEXUS.APP.navigate('portfolio')
              });
            });
        }

        // 7. ทางเลือกค้นหาต่อใน Multi-Drive Hub
        if (NEXUS.MOD_MULTIDRIVE && NEXUS.RBAC.canAccessApp('multidrive')) {
          items.push({
            group: 'ค้นหาเพิ่มเติม',
            title: `ค้นหา "${raw}" ใน Google Drive ทุกอีเมล`,
            subtitle: 'เปิด Multi-Drive Hub แล้วสั่งค้นหาข้ามบัญชีทันที',
            icon: 'hard-drive',
            color: '#0369a1',
            badge: 'Multi-Drive',
            run: () => {
              NEXUS.MOD_MULTIDRIVE._searchQuery = raw;
              NEXUS.APP.navigate('multidrive');
              if (typeof NEXUS.MOD_MULTIDRIVE._searchAllAccounts === 'function') {
                NEXUS.MOD_MULTIDRIVE._searchAllAccounts();
              }
            }
          });
        }

        // 8. หากสิ่งที่พิมพ์เป็นลิงก์ URL -> เสนอเปิดใน QR Bridge หรือแปลงลิงก์ Drive ทันที
        if (/^https?:\/\//i.test(raw)) {
          if (NEXUS.RBAC.canAccessTool('qr_bridge')) {
            items.unshift({
              group: 'ตรวจพบลิงก์ URL',
              title: 'เปิดลิงก์นี้ใน QR ↔ Web Bridge (พรีวิว + QR)',
              subtitle: raw,
              icon: 'scan-line',
              color: '#1d4ed8',
              badge: 'URL',
              run: () => {
                if (NEXUS.MOD_QR_BRIDGE) NEXUS.MOD_QR_BRIDGE.open({ url: raw, autoCamera: false });
              }
            });
          }
          if (/(drive|docs)\.google\.com/i.test(raw) && NEXUS.RBAC.canAccessTool('drive_links')) {
            items.unshift({
              group: 'ตรวจพบลิงก์ Google Drive',
              title: 'แปลงลิงก์นี้เป็น ดาวน์โหลดตรง / Copy / Export PDF',
              subtitle: raw,
              icon: 'link-2',
              color: '#0369a1',
              badge: 'Drive Link',
              run: () => {
                if (NEXUS.TOOLS && NEXUS.TOOLS.drive_links) {
                  NEXUS.TOOLS.drive_links._rawInput = raw;
                  NEXUS.TOOLS.drive_links._mode = 'single';
                }
                if (NEXUS.MOD_TOOLS) NEXUS.MOD_TOOLS._activeTool = 'drive_links';
                NEXUS.APP.navigate('tools');
              }
            });
          }
        }
      }
    }

    this._results = items;
    if (this._activeIndex >= items.length) this._activeIndex = 0;
    this._renderList();
  },

  _renderList() {
    const listEl = document.getElementById('nexusSpotlightList');
    const countEl = document.getElementById('nexusSpotlightCount');
    if (!listEl) return;

    const esc = NEXUS.UI.escapeHtml;
    if (countEl) {
      countEl.textContent = `${this._results.length} รายการ`;
    }

    if (this._results.length === 0) {
      listEl.innerHTML = `
        <div class="empty-state" style="padding:32px 16px;">
          <i data-lucide="search-x" style="width:34px;height:34px;opacity:0.6;"></i>
          <p class="text-sm text-muted" style="margin-top:8px;">ไม่พบคำสั่งหรือข้อมูลที่ตรงกับ "${esc(this._query)}"</p>
        </div>
      `;
      if (window.lucide) window.lucide.createIcons({ nodes: [listEl] });
      return;
    }

    let html = '';
    let lastGroup = '';

    this._results.forEach((item, idx) => {
      if (item.group !== lastGroup) {
        lastGroup = item.group;
        html += `<div class="spotlight-group-label">${esc(lastGroup)}</div>`;
      }

      const activeCls = idx === this._activeIndex ? ' is-active' : '';
      html += `
        <button type="button" class="spotlight-item${activeCls}" data-sp-idx="${idx}">
          <span class="spotlight-item-icon" style="background:${esc(item.color || '#0f2544')};">
            <i data-lucide="${esc(item.icon || 'chevron-right')}"></i>
          </span>
          <div class="spotlight-item-body">
            <div class="spotlight-item-title">${esc(item.title)}</div>
            ${item.subtitle ? `<div class="spotlight-item-sub">${esc(item.subtitle)}</div>` : ''}
          </div>
          ${item.badge ? `<span class="badge badge-muted" style="flex-shrink:0;">${esc(item.badge)}</span>` : ''}
        </button>
      `;
    });

    listEl.innerHTML = html;

    listEl.querySelectorAll('[data-sp-idx]').forEach(btn => {
      btn.addEventListener('mouseenter', () => {
        const idx = Number(btn.getAttribute('data-sp-idx'));
        if (idx !== this._activeIndex) {
          this._activeIndex = idx;
          this._syncActiveClass();
        }
      });
      btn.addEventListener('click', () => {
        const idx = Number(btn.getAttribute('data-sp-idx'));
        this._activeIndex = idx;
        this._executeActive();
      });
    });

    if (window.lucide) window.lucide.createIcons({ nodes: [listEl] });
  },

  _moveSelection(delta) {
    if (this._results.length === 0) return;
    this._activeIndex = (this._activeIndex + delta + this._results.length) % this._results.length;
    this._syncActiveClass();
  },

  _syncActiveClass() {
    const listEl = document.getElementById('nexusSpotlightList');
    if (!listEl) return;
    listEl.querySelectorAll('[data-sp-idx]').forEach(el => {
      const active = Number(el.getAttribute('data-sp-idx')) === this._activeIndex;
      el.classList.toggle('is-active', active);
      if (active) el.scrollIntoView({ block: 'nearest' });
    });
  },

  _executeActive() {
    const item = this._results[this._activeIndex];
    if (!item) return;
    this.close();
    if (typeof item.run === 'function') {
      item.run();
    }
  }
};

// เริ่มทำงานอัตโนมัติทันทีที่โหลดหน้า
if (document.readyState === 'loading') {
  document.addEventListener('DOMContentLoaded', () => NEXUS.MOD_SPOTLIGHT.init());
} else {
  NEXUS.MOD_SPOTLIGHT.init();
}
