// Presentation only. Authentication, navigation and API calls stay with their owners.
(() => {
  'use strict';
  const root = document.documentElement;
  const byId = id => document.getElementById(id);
  const shell = byId('appShell');
  if (!shell || root.dataset.nxMotion) return;
  const modes = { premium: 'Premium · เต็มรูปแบบ', balanced: 'Balanced · สมดุล',
    performance: 'Performance · เน้นความเร็ว', minimal: 'Minimal · ปิดลูกเล่น' };
  const pref = 'nexus.motion.v1';
  const reduced = matchMedia('(prefers-reduced-motion: reduce)');
  let mode = 'balanced';
  try {
    const saved = localStorage.getItem(pref);
    if (Object.hasOwn(modes, saved)) mode = saved;
  } catch {}
  const active = new Set();
  function apply() {
    root.dataset.nxMotion = reduced.matches ? 'minimal' : mode;
    for (const animation of active) animation.cancel();
    const hint = byId('nxMotionHint');
    if (hint) hint.textContent = reduced.matches ? 'ใช้การลดการเคลื่อนไหวตามอุปกรณ์' : 'บันทึกเฉพาะเบราว์เซอร์นี้';
  }
  apply();
  reduced.addEventListener?.('change', apply);
  function watch(el, fn, options = { attributes:true, attributeFilter:['class'] }) {
    if (el) new MutationObserver(fn).observe(el, options);
  }
  function animate(el, frames, ms = 220) {
    if (!el?.animate || document.hidden || root.dataset.nxMotion === 'minimal') return;
    const fast = mode === 'performance';
    const a = el.animate(fast ? [{ opacity:.85 }, { opacity:1 }] : frames,
      { duration: fast ? 100 : ms, easing:'cubic-bezier(.2,.78,.26,1)' });
    active.add(a);
    a.onfinish = a.oncancel = () => active.delete(a);
    return a;
  }
  const visible = el => !!el && !el.classList.contains('hidden');
  const modalBody = byId('globalModalBody');
  watch(modalBody, () => {
    const theme = byId('qsBtnTheme');
    if (!theme || byId('nxMotionMode')) return;
    const field = document.createElement('div');
    field.className = 'nx-motion-setting';
    field.innerHTML = '<label for="nxMotionMode">การเคลื่อนไหว</label><select id="nxMotionMode" aria-describedby="nxMotionHint"></select><small id="nxMotionHint"></small>';
    const select = field.querySelector('select');
    for (const [value, label] of Object.entries(modes)) select.add(new Option(label, value));
    select.value = mode;
    theme.after(field);
    field.dispatchEvent(new CustomEvent('nx:motion-settings', {bubbles:true}));
    apply();
    select.onchange = () => {
      mode = select.value;
      apply();
      try { localStorage.setItem(pref, mode); }
      catch { byId('nxMotionHint').textContent = 'ใช้ชั่วคราวในหน้านี้เท่านั้น'; }
      animate(field, [{opacity:.6},{opacity:1}]);
    };
  }, { childList:true });
  const main = byId('mainContent');
  let page;
  watch(main, () => {
    const next = window.NEXUS?.STATE?.activeTab;
    if (!next || next === page || !visible(shell)) return;
    page = next;
    // Do not transform the container of fixed camera/preview overlays.
    animate(main, [{ opacity:.5 }, { opacity:1 }], 230);
    if (mode === 'premium') {
      main.querySelectorAll('.nx-home-canvas > .nx-card').forEach((card,i) => {
        if (i < 6) animate(card, [{translate:'0 8px',opacity:.5},{translate:'0 0',opacity:1}], 240 + 42*i);
      });
    }
  }, { childList:true });
  const nav = byId('sidebarNav');
  let previousTop;
  watch(nav, () => {
    const tab = nav.querySelector('.nav-item.active');
    if (!tab || !tab.offsetHeight) return;
    const top = tab.offsetTop;
    if (previousTop != null && top !== previousTop) {
      const offset = Math.max(-80, Math.min(80, previousTop-top));
      animate(tab, [{boxShadow:'inset 3px '+offset+'px 0 transparent',opacity:.55},
        {boxShadow:'inset 3px 0 0 #fbbf24',opacity:1}], 255);
    }
    previousTop = top;
  }, { childList:true });
  const backdrop = byId('globalModalBackdrop');
  watch(backdrop, () => {
    if (visible(backdrop)) animate(byId('globalModalDialog'),
      [{opacity:.45,scale:'.976',translate:'0 7px'}, {opacity:1,scale:'1',translate:'0 0'}], 245);
  });

  const login = byId('loginOverlay');
  const orb = login.querySelector('.nx-login-brand-orb');
  const pass = byId('loginPassword');
  const eye = byId('btnToggleLoginPass');
  const form = byId('loginForm');
  const error = byId('loginErrorMsg');
  const logo = byId('nxHeroLogoShell');
  let origin;
  function rememberOrigin() { origin = orb?.getBoundingClientRect(); }
  form.addEventListener('submit', rememberOrigin, true);
  login.addEventListener('click', ev => {
    if (ev.target.closest('#btnBioLoginTrigger')) rememberOrigin();
  }, true);
  watch(error, () => {
    if (!visible(error) || !visible(login)) return;
    origin = null;
    animate(form, [0,-4,4,-2,2,0].map(x => ({translate:x+'px 0'})), 280);
    animate(orb, [{boxShadow:'0 0 0 4px #ef444480'},{boxShadow:'0 0 0 0 transparent'}], 520);
  });
  watch(login, () => {
    if (visible(login)) { origin = null; return; }
    conceal();
    const from = origin;
    origin = null;
    if (!from?.width || !visible(shell) || !window.NEXUS?.STATE?.currentUser) return;
    requestAnimationFrame(() => {
      if (!visible(shell)) return;
      const target = logo?.offsetWidth ? logo : document.querySelector('.sidebar-brand .brand-logo');
      const to = target?.getBoundingClientRect();
      if (!to?.width || to.left < 0) return;
      animate(target, [{boxShadow:'0 0 0 5px #34d39999'}, {boxShadow:'0 0 0 0 transparent'}], 610);
      if (!['balanced','premium'].includes(root.dataset.nxMotion)) return;
      const ghost = document.createElement('div');
      ghost.className = 'nx-motion-flight';
      ghost.textContent = 'N';
      ghost.setAttribute('aria-hidden','true');
      Object.assign(ghost.style, {left:from.left+'px',top:from.top+'px',width:from.width+'px',height:from.height+'px'});
      document.body.append(ghost);
      const flight = animate(ghost, [{transform:'translate(0,0)',opacity:1},
        {transform:'translate('+(to.left-from.left)+'px,'+(to.top-from.top)+'px) scale('+(to.width/from.width)+')',opacity:0}],480);
      if (flight) flight.finished.then(() => ghost.remove(), () => ghost.remove());
      else ghost.remove();
    });
  });

  // Short clicks and keyboard activation retain the original eye button handler.
  // Long press is temporary. Never inspect, store or copy the password.
  let timer, held = false, pointer = null, swallow = false;
  eye.title = 'แตะเพื่อแสดงหรือซ่อน · กดค้างเพื่อดูชั่วคราว';
  function conceal() {
    clearTimeout(timer);
    pointer = null;
    held = false;
    pass.type = 'password';
    eye.removeAttribute('data-peeking');
    eye.setAttribute('aria-label','แสดงรหัสผ่าน');
    eye.setAttribute('aria-pressed','false');
    if (initialIcon) eye.innerHTML = initialIcon;
  }
  const initialIcon = eye.innerHTML;
  eye.addEventListener('pointerdown', ev => {
    if (!ev.isPrimary || ev.button !== 0) return;
    swallow = false;
    if (pass.type !== 'password') return;
    pointer = ev.pointerId;
    try { eye.setPointerCapture(pointer); } catch { pointer = null; return; }
    timer = setTimeout(() => {
      if (pointer == null || !visible(login)) return;
      held = swallow = true;
      pass.type = 'text';
      eye.dataset.peeking = 'true';
      eye.setAttribute('aria-pressed','true');
    }, 260);
  });
  function release(ev) {
    if (ev.pointerId !== pointer) return;
    clearTimeout(timer);
    pointer = null;
    if (held) conceal();
  }
  for (const name of ['pointerup','pointercancel','lostpointercapture']) eye.addEventListener(name, release);
  eye.addEventListener('click', ev => {
    if (swallow && ev.detail !== 0) {
      ev.stopImmediatePropagation();
      ev.preventDefault();
    }
    swallow = false;
  }, true);
  eye.addEventListener('click', () => eye.setAttribute('aria-pressed', String(pass.type === 'text')));
  eye.addEventListener('pointermove', ev => {
    if (ev.pointerId !== pointer) return;
    const rect = eye.getBoundingClientRect();
    if (ev.clientX < rect.left || ev.clientX > rect.right || ev.clientY < rect.top || ev.clientY > rect.bottom) {
      swallow = true;
      release(ev);
    }
  });
  eye.addEventListener('contextmenu', ev => ev.preventDefault());
  window.addEventListener('blur', conceal);
  document.addEventListener('visibilitychange', () => {
    root.classList.toggle('nx-motion-paused', document.hidden);
    if (document.hidden) conceal();
  });
  form.addEventListener('submit', conceal, true);
})();
