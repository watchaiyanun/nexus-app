/** NEXUS • ชุดประชุม — read-only integration with calendar and library records. */
(() => {
  'use strict';
  const nx = window.NEXUS;
  if (!nx || nx.CONTEXT_HUB) return;
  const $ = s => document.querySelector(s);
  const modal = document.createElement('dialog');
  modal.className = 'nxhub nxhub-dialog';
  modal.setAttribute('aria-label', 'ชุดประชุม');
  const alert = document.createElement('aside');
  alert.className = 'nxhub nxhub-alert';
  alert.hidden = true;
  alert.setAttribute('aria-live', 'polite');
  document.body.append(modal, alert);

  function node(tag, text, cls) {
    const el = document.createElement(tag);
    if (cls) el.className = cls;
    if (text != null) el.textContent = text;
    return el;
  }
  function row(...items) {
    const box = node('div', null, 'nh-row');
    box.append(...items);
    return box;
  }
  function button(text, action, primary = false) {
    const b = node('button', text, 'btn btn-sm ' + (primary ? 'btn-primary' : 'btn-outline'));
    b.type = 'button';
    b.onclick = action;
    return b;
  }
  const user = () => {
    const shell = $('#appShell');
    if (!shell || shell.classList.contains('hidden') || !nx.STATE?.currentUser ||
        nx.AUTH?.isImpersonating() || !nx.RBAC?.canAccessApp('calendar')) return '';
    return String(nx.AUTH.getActiveUser()?.userId || '');
  };
  const home = () => {
    const events = nx.MOD_HOME?._getTodayCalendarData()?.events;
    return Array.isArray(events) ? events : [];
  };
  const calendar = () => String(nx.MOD_CALENDAR?._loadedForUserId) === user()
    ? nx.MOD_CALENDAR._events || [] : [];
  const schedule = (e, end = false) => {
    const ms = Number(end ? e.endMs : e.startMs);
    if (ms > 0) return ms;
    const d = (end && e.endDate) || e.date;
    const hm = end ? e.endTime : e.startTime;
    return d && hm ? Date.parse(d + 'T' + hm + '+07:00') : NaN;
  };
  const identity = e => JSON.stringify([e.calendarId, e.id || e.title, e.date, e.startTime]);
  const key = e => 'nexus.hub.1.' + JSON.stringify([user(), identity(e)]);
  const muted = new Set();
  function load(e) {
    try {
      const data = JSON.parse(localStorage.getItem(key(e)));
      if (Array.isArray(data?.pins) && Array.isArray(data?.tasks)) return data;
    } catch {}
    return { pins: [], tasks: [] };
  }
  function urls(e) {
    const found = new Set();
    for (const field of [e.hangoutLink, e.meetingLink, e.location, e.description,
      ...(Array.isArray(e.attachments) ? e.attachments.map(a => a.fileUrl || a.url) : [])]) {
      for (const raw of String(field || '').match(/https?:\/\/[^\s<>"']+/gi) || []) {
        try {
          const u = new URL(raw.replace(/[.,;)\]]+$/, '').replace(/&amp;/g, '&'));
          if (!u.username && !u.password) found.add(u.href);
        } catch {}
      }
    }
    return [...found];
  }
  const conference = href => /(^|\.)(meet\.google\.com|zoom\.us|zoom\.com|teams\.microsoft\.com|teams\.live\.com|webex\.com)$/.test(new URL(href).hostname);
  const meeting = e => e.icon === 'users' || /ประชุม|meeting|zoom|webinar|สัมมนา/i.test(e.title) ||
    urls(e).some(conference);
  const time = e => e.allDay ? 'ทั้งวัน' : [e.startTime, e.endTime].filter(Boolean).join(' – ');
  function status(e, now) {
    if (e.allDay) return '';
    const diff = schedule(e) - now;
    if (diff > 0 && diff <= 1800000) return 'อีก ' + Math.ceil(diff / 60000) + ' นาที';
    const end = schedule(e, true);
    if (diff <= 0 && (end > now || (!Number.isFinite(end) && diff > -60000))) return 'กำลังประชุม';
    return '';
  }
  function link(href) {
    const u = new URL(href);
    const join = conference(href) && u.protocol === 'https:';
    const a = node('a', (join ? 'เข้าประชุม · ' : '') + u.hostname + (join ? '' : u.pathname),
      join ? 'btn btn-primary btn-sm' : 'nh-link');
    Object.assign(a, { href, target: '_blank', rel: 'noopener noreferrer', title: href });
    return a;
  }

  // Use only existing, accessible records. Saved associations contain IDs, never document bodies.
  const names = { vault: 'คลังเอกสาร', notes: 'โน้ต', portal: 'เว็บไซต์', checklist: 'งาน' };
  function records() {
    const all = [];
    for (const [type, method] of Object.entries({
      vault: '_getVaultItems', notes: '_getNotes', portal: '_getPortalItems', checklist: '_getChecklist'
    })) {
      if (!(type === 'checklist' ? nx.RBAC.canAccessTool(type) : nx.RBAC.canAccessApp(type))) continue;
      for (const item of nx.MOD_HOME[method]()) {
        if (!item.id || String(item.isPersonal).toLowerCase() === 'true') continue;
        all.push({ type, item, id: type + ':' + item.id, title: item.title || item.text || 'ไม่มีชื่อ' });
      }
    }
    return all;
  }
  const accessKey = () => Object.keys(names).map(type => type === 'checklist'
    ? nx.RBAC.canAccessTool(type) : nx.RBAC.canAccessApp(type)).join('|');
  let owner = '';
  let access = '';
  function valid() {
    return modal.open && owner && owner === user();
  }
  function preview(id) {
    if (!valid()) return;
    const rec = records().find(x => x.id === id);
    if (!rec) return nx.UI.toast('ไม่พบรายการหรือไม่มีสิทธิ์เปิด', 'warning');
    const { item, type } = rec;
    if (type === 'portal') {
      if (/^https?:\/\//i.test(item.url)) window.open(item.url, '_blank', 'noopener,noreferrer');
      else nx.UI.toast('ไม่มีลิงก์เว็บที่เปิดได้', 'warning');
      return;
    }
    modal.close();
    if (type === 'notes') nx.MOD_NOTES.openNoteReader(item);
    if (type === 'vault') nx.MOD_VAULT.openItemPreview(item);
  }

  function show(events, selected, label = 'ประชุมวันนี้') {
    owner = user();
    if (!owner || !events.length) return;
    access = accessKey();
    const list = [...events].sort((a,b) => schedule(a) - schedule(b));
    const e = selected || list.find(x => meeting(x) && status(x, Date.now())) || list.find(meeting) || list[0];
    const data = load(e);
    const save = () => {
      if (!valid()) return;
      try { localStorage.setItem(key(e), JSON.stringify(data)); }
      catch { nx.UI.toast('บันทึกในเบราว์เซอร์ไม่ได้ กรุณาตรวจพื้นที่จัดเก็บ', 'error'); return; }
      const pos = modal.scrollTop;
      show(list, e, label);
      modal.scrollTop = pos;
      update();
    };
    const picker = node('select');
    picker.setAttribute('aria-label', 'เลือกนัดหมาย');
    list.forEach((x,i) => picker.add(new Option([x.date, time(x), x.title].join(' · '), i, false, x === e)));
    picker.onchange = () => { if (valid()) show(list, list[picker.selectedIndex], label); };
    const main = node('div', null, 'nh-stack');
    modal.replaceChildren(row(node('strong', label), button('ปิด', () => modal.close())), main);
    main.append(picker, node('h2', e.title || 'นัดหมาย'), node('strong', [e.date, time(e), status(e, Date.now())].filter(Boolean).join('  ·  ')));
    if (e.location) main.append(node('div', e.location));
    const links = urls(e).sort((a,b) => Number(conference(b)) - Number(conference(a)));
    if (!links.some(conference)) main.append(node('small', 'ไม่พบลิงก์ประชุมที่รู้จักในนัดนี้'));
    links.forEach(href => main.append(link(href)));
    if (e.description) main.append(node('div', e.description, 'nh-desc'));

    const items = records();
    const pinned = items.filter(x => data.pins.includes(x.id));
    const tasks = pinned.filter(x => x.type === 'checklist');
    const checks = [...tasks.map(x => x.item), ...data.tasks];
    const done = checks.filter(x => x.done).length;
    main.append(node('h3', 'สิ่งที่ต้องเตรียม' + (checks.length ? ' · ' + done + '/' + checks.length : '')));
    if (checks.length) {
      const progress = node('progress');
      progress.max = checks.length;
      progress.value = done;
      progress.setAttribute('aria-label', 'ความพร้อม');
      main.append(progress);
    }
    data.tasks.forEach((task,i) => {
      const cb = node('input');
      cb.type = 'checkbox';
      cb.checked = task.done;
      cb.onchange = () => { task.done = cb.checked; save(); };
      const l = node('label');
      l.append(cb, ' ', task.text);
      main.append(row(l, button('ลบ', () => {
        if (confirm('ลบรายการเตรียมงานนี้จากเครื่องนี้?')) { data.tasks.splice(i,1); save(); }
      })));
    });
    const input = node('input');
    input.placeholder = 'เพิ่มสิ่งที่ต้องเตรียม';
    input.maxLength = 250;
    const add = button('เพิ่ม', () => {
      if (!input.value.trim()) return;
      data.tasks.push({ text: input.value.trim(), done: false });
      save();
    });
    input.onkeydown = ev => { if (ev.key === 'Enter' && !ev.isComposing) add.click(); };
    main.append(row(input, add), node('small', 'รายการที่เพิ่มและการปักหมุดเก็บเฉพาะบัญชีนี้ในเบราว์เซอร์นี้ · งานเดิมแสดงสถานะจากรายการงาน'));
    function entry(x) {
      const pinned = data.pins.includes(x.id);
      const caption = names[x.type] + ' · ' + x.title;
      const title = x.type === 'checklist' ? node('span', (x.item.done ? '✓ เสร็จแล้ว · ' : 'รอดำเนินการ · ') + caption)
        : button(caption, () => preview(x.id));
      return row(title, button(pinned ? 'ถอนหมุด' : 'ปักหมุด', () => {
        data.pins = pinned ? data.pins.filter(id => id !== x.id) : [...data.pins, x.id];
        save();
      }));
    }
    tasks.forEach(x => main.append(entry(x)));
    main.append(node('h3', 'เอกสาร โน้ต และเว็บไซต์ที่ปักหมุด'));
    const docs = pinned.filter(x => x.type !== 'checklist');
    if (!docs.length) main.append(node('small','เลือกจากรายการแนะนำหรือค้นหาด้านล่าง'));
    docs.forEach(x => main.append(entry(x)));
    if (pinned.length < data.pins.length) main.append(node('small', 'บางรายการยังไม่พร้อมหรือไม่มีสิทธิ์เข้าถึง'));
    const matches = nx.MOD_CALENDAR._findMeetingPacketMatches(e.title, e.location, e.description);
    const suggested = new Set(Object.entries(matches).flatMap(([type,arr]) => arr.map(x => type + ':' + x.id)));
    const search = node('input');
    search.type = 'search';
    search.placeholder = 'ค้นหาชื่องาน ไฟล์ โน้ต หรือเว็บไซต์';
    const results = node('div', null, 'nh-stack');
    function filter() {
      if (!valid()) return;
      const q = search.value.trim().toLowerCase();
      const hits = items.filter(x => !data.pins.includes(x.id) && (q ? String(x.title).toLowerCase().includes(q) :
        (suggested.has(x.id) || (e.title?.length >= 3 && String(x.title).includes(e.title)))));
      results.replaceChildren(...hits.slice(0,30).map(entry));
      if (!hits.length) results.append(node('small', q ? 'ไม่พบรายการ' : 'ยังไม่มีรายการแนะนำ'));
      if (hits.length > 30) results.append(node('small', 'แสดง 30 รายการแรก กรุณาระบุคำค้นเพิ่มเติม'));
    }
    search.oninput = filter;
    main.append(node('h3', 'รายการแนะนำและค้นหา'), search, results);
    if (!modal.open) modal.showModal();
    modal.scrollTop = 0;
    filter();
  }
  function summary(e) {
    const data = load(e);
    const pins = records().filter(x => data.pins.includes(x.id));
    const checks = [...data.tasks, ...pins.filter(x => x.type === 'checklist').map(x => x.item)];
    const pending = checks.filter(t => !t.done);
    const files = pins.filter(x => x.type !== 'checklist');
    return [checks.length ? 'พร้อม ' + (checks.length - pending.length) + '/' + checks.length : '',
      pending[0]?.text, files.length ? 'ปักหมุด ' + files.length + ' รายการ' : ''].filter(Boolean).join(' · ');
  }
  function todayEvents() {
    const date = nx.MOD_HOME._todayYmd();
    if (nx.STATE.calendarToday?.date === date) return home();
    const cached = nx.MOD_CALENDAR?._dayEventsCache?.[date];
    return Array.isArray(cached) && calendar().length ? cached : [];
  }
  let lastAlert = '';
  function update() {
    const uid = user();
    if (modal.open && (!valid() || access !== accessKey())) modal.close();
    const today = uid ? todayEvents() : [];
    const now = Date.now();
    const due = today.filter(e => meeting(e) && status(e, now) && !muted.has(key(e)))
      .sort((a,b) => schedule(b) - schedule(a));
    const next = due.find(e => schedule(e) <= now) || due.at(-1);
    const info = next ? summary(next) : '';
    const stamp = next ? JSON.stringify([key(next), next.title, status(next, now), due.length, info, urls(next)]) : '';
    if (stamp !== lastAlert) {
      lastAlert = stamp;
      alert.hidden = !next;
      alert.replaceChildren();
      if (next) {
        const label = status(next, now) + (due.length > 1 ? ' · ' + due.length + ' นัด' : '');
        alert.append(row(node('strong', label), button('ซ่อน', () => { muted.add(key(next)); update(); })),
          node('div', next.title), node('small', info), button('เปิดชุดประชุม', () => {
            if (uid !== user()) return;
            const live = todayEvents();
            const found = live.find(x => identity(x) === identity(next));
            if (found) show(live, found);
          }, true));
        const join = urls(next).find(href => conference(href) && href.startsWith('https:'));
        if (join) alert.append(link(join));
      }
    }
    for (const [selector, source, label] of [
      ['#homeTodayCalSection', home, 'ประชุมวันนี้'],
      ['.cal-app-shell .cal-main-col', calendar, 'ชุดประชุมในปฏิทิน']
    ]) {
      const host = $(selector);
      if (!host) continue;
      let bar = host.querySelector('.nxhub-bar');
      const events = uid ? source() : [];
      if (!events.length) { bar?.remove(); continue; }
      if (!bar) {
        bar = node('div', null, 'nxhub nxhub-bar');
        const open = button(label, () => { if (user()) show(source(), null, label); });
        bar.append(open, node('small'));
        const head = host.querySelector('.nx-card-head');
        if (head) head.after(bar);
        else host.prepend(bar);
      }
      const count = events.filter(meeting).length;
      const hint = count ? 'พบ ' + count + ' ประชุม · เลือกได้ทุกนัด' : 'เลือกจาก ' + events.length + ' นัด';
      if (bar.lastChild.textContent !== hint) bar.lastChild.textContent = hint;
    }
  }
  let queued = false;
  function queue() {
    if (queued) return;
    queued = true;
    requestAnimationFrame(() => { queued = false; update(); });
  }
  // Home and calendar replace their HTML during sync. Only observe mounts, not clock text.
  const shell = $('#appShell');
  if (shell) new MutationObserver(changes => {
    if (changes.some(c => [...c.addedNodes].some(n =>
      n.nodeType === 1 && (n.matches('#homeTodayCalSection,.nx-card-head,.cal-app-shell') ||
      n.querySelector('#homeTodayCalSection,.cal-app-shell'))))) queue();
  }).observe(shell, { childList: true, subtree: true });
  if (shell) new MutationObserver(update).observe(shell, { attributes: true, attributeFilter: ['class'] });
  modal.addEventListener('close', () => { if (!modal.open) modal.replaceChildren(); });
  document.addEventListener('visibilitychange', queue);
  window.addEventListener('focus', queue);
  window.addEventListener('hashchange', queue);
  setInterval(update, 15000);
  nx.CONTEXT_HUB = { refresh: update };
  queue();
})();
