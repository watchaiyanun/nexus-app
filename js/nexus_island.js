// Reuse the existing meeting card and toasts, including their actions and lifetimes.
(() => {
  const get = id => document.getElementById(id);
  const shell = get('appShell');
  const logo = get('nxHeroLogoShell');
  const meeting = document.querySelector('.nxhub-alert');
  const toasts = get('toastContainer');
  if (!shell || !toasts || get('nxIsland')) return;
  const island = document.createElement('section');
  island.id = 'nxIsland';
  island.setAttribute('aria-label','สถานะและการประชุม');
  island.innerHTML = '<div class="nxi-line"><button type="button" id="nxIslandButton" aria-expanded="false"><span class="nxi-dot" aria-hidden="true"></span><span id="nxIslandText"></span><span class="nxi-chevron" aria-hidden="true">⌄</span></button></div>';
  const button = island.querySelector('button');
  const label = island.querySelector('#nxIslandText');
  const line = island.firstChild;
  document.body.append(island);
  if (meeting) {
    meeting.id = 'nxIslandMeeting';
    button.setAttribute('aria-controls',meeting.id);
    island.append(meeting);
  }
  toasts.setAttribute('aria-live','polite');
  toasts.setAttribute('aria-relevant','additions');
  island.append(toasts);
  const preference = 'nexus.island.enabled';
  function enable(value) {
    island.hidden = !value;
    const host = value ? island : document.body;
    if (meeting) host.append(meeting);
    host.append(toasts);
  }
  try { enable(localStorage.getItem(preference) !== 'off'); } catch {}
  document.addEventListener('nx:motion-settings', ev => {
    const label = document.createElement('label');
    const check = document.createElement('input');
    check.type = 'checkbox';
    check.checked = !island.hidden;
    check.id = 'nxIslandEnabled';
    check.onchange = () => {
      expanded = false;
      enable(check.checked);
      paint();
      try { localStorage.setItem(preference, check.checked ? 'on' : 'off'); } catch {}
    };
    label.append(check, ' ใช้แถบสถานะลอย');
    ev.target.append(label);
  });
  let expanded = false, syncing = false, syncTimer, reconnectTimer, reconnected = false;
  const shown = el => el && !el.classList.contains('hidden');
  function paint() {
    if (island.hidden) return;
    const signed = shown(shell) && !shown(get('loginOverlay'));
    const busy = shown(get('loadingOverlay')) || shown(get('globalModalBackdrop')) ||
      document.querySelector('dialog[open]');
    const hasMeeting = signed && meeting && !meeting.hidden;
    if (!hasMeeting || busy) expanded = false;
    const info = hasMeeting ? meeting.querySelector('strong')?.textContent : '';
    const offline = !navigator.onLine;
    const message = [offline ? 'ออฟไลน์' : reconnected ? 'กลับมาออนไลน์แล้ว' : syncing ? 'กำลังซิงก์ข้อมูล' : '',
      info ? 'ประชุม · ' + info : ''].filter(Boolean).join('  /  ');
    line.hidden = !signed || !!busy || !message;
    island.classList.toggle('nxi-offline', offline);
    island.classList.toggle('nxi-sync', syncing && !offline);
    island.classList.toggle('nxi-meeting', !!hasMeeting);
    island.classList.toggle('nxi-open', expanded);
    button.disabled = !hasMeeting;
    button.setAttribute('aria-expanded', String(expanded));
    if (label.textContent !== message) label.textContent = message;
  }
  function sync() {
    clearTimeout(syncTimer);
    if (logo?.classList.contains('is-syncing')) {
      syncTimer = setTimeout(() => { syncing = true; paint(); }, 380);
    } else { syncing = false; paint(); }
  }
  function observe(el, fn, options = { attributes:true, attributeFilter:['class','hidden','open'] }) {
    if (el) new MutationObserver(fn).observe(el,options);
  }
  observe(logo, sync);
  observe(meeting, paint, { childList:true, attributes:true, attributeFilter:['hidden'] });
  for (const el of [shell, get('loginOverlay'), get('globalModalBackdrop'), get('loadingOverlay'),
    document.querySelector('.nxhub-dialog')]) observe(el,paint);
  button.onclick = () => { expanded = !expanded; paint(); };
  document.addEventListener('keydown', ev => {
    if (expanded && ev.key === 'Escape') { expanded = false; paint(); button.focus(); }
  });
  document.addEventListener('pointerdown', ev => {
    if (expanded && !island.contains(ev.target)) { expanded = false; paint(); }
  });
  window.addEventListener('offline',paint);
  window.addEventListener('online',() => {
    reconnected = true;
    clearTimeout(reconnectTimer);
    reconnectTimer = setTimeout(() => { reconnected = false; paint(); },2600);
    paint();
  });
  sync();
  paint();
})();
