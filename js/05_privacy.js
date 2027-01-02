// Browser-local controls. Authentication, PIN and WebAuthn stay with the existing services.
(() => {
  'use strict';
  const nx = window.NEXUS;
  const id = key => document.getElementById(key);
  const shell = id('appShell');
  const qr = id('btnGlobalQrScan');
  if (!shell || !qr || id('nx5Shield') || !nx?.AUTH) return;
  const root = document.documentElement;
  const tokenKey = nx.CONFIG.STORAGE_KEY_TOKEN;
  const base = 'nx5.browser.';
  const marker = base + 'locked';
  const idleKey = base + 'minutes';
  const stamp = base + 'activity';
  const read = k => { try { return localStorage.getItem(k); } catch { return null; } };
  function write(k,v) {
    try { localStorage.setItem(k,String(v)); return true; } catch { return false; }
  }
  function remove(k) { try { localStorage.removeItem(k); } catch {} }
  const user = () => nx.STATE?.currentUser?.userId;
  const signed = () => !!user() && !shell.classList.contains('hidden');
  const minutes = () => [1,5,10,15,30].find(v=>v===Number(read(idleKey))) || 0;
  const dialog = document.createElement('dialog');
  dialog.id = 'nx5Panel';
  dialog.setAttribute('aria-labelledby','nx5Heading');
  dialog.innerHTML = `
    <header><strong id="nx5Heading">ความเป็นส่วนตัว</strong>
      <button type="button" class="btn btn-outline btn-sm" id="nx5Close">ปิด</button></header>
    <div class="nx5-body">
      <button type="button" id="nx5Lock" class="btn btn-primary">ล็อกเบราว์เซอร์นี้ · Alt + L</button>
      <small>ล็อกทุกแท็บของ NEXUS ในเบราว์เซอร์นี้ ต้องเข้าสู่ระบบใหม่ โปรดบันทึกงานก่อนล็อก</small>
      <small id="nx5Tabs" role="status"></small>
      <label for="nx5Idle">ล็อกเมื่อไม่มีการใช้งาน</label>
      <select id="nx5Idle"><option value="0">ปิด</option></select>
      <small id="nx5Help" role="status">ใช้ร่วมกันทุกบัญชีในเบราว์เซอร์นี้ · เตือนก่อนล็อก 30 วินาที</small>
      <hr>
      <button type="button" class="btn btn-outline" id="nx5Hide">พักหน้าจอชั่วคราว · Alt + P</button>
      <small>ซ่อนหน้าจอโดยไม่ออกจากระบบ ทุกคนที่ใช้เครื่องนี้เปิดกลับได้</small>
      <button type="button" class="btn btn-outline" id="nx5Present">โหมดนำเสนอ</button>
      <small>ซ่อนชื่อบัญชี การแจ้งเตือน และวิดเจ็ตส่วนตัวหน้าแรก เนื้อหาและไฟล์ที่เปิดยังมองเห็นได้</small>
      <hr>
      <button type="button" class="btn btn-outline" id="nx5Devices">จัดการอุปกรณ์สแกนนิ้วและใบหน้า</button>
      <details><summary>ประวัติการเข้าใช้บนเบราว์เซอร์นี้</summary><ol id="nx5Log"></ol>
      <small>บันทึกเฉพาะเหตุการณ์ของบัญชีนี้หลังเปิดใช้รุ่นนี้ สูงสุด 20 ครั้ง ไม่รวมเครื่องอื่น</small></details>
    </div>`;
  const shield = document.createElement('button');
  shield.id = 'nx5Shield';
  shield.type = 'button';
  shield.title = 'ความเป็นส่วนตัวและล็อกหน้าจอ';
  shield.setAttribute('aria-label',shield.title);
  shield.innerHTML = '<svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linejoin="round" aria-hidden="true"><path d="M12 2 3.5 5.5V11c0 5 4 9 8.5 11 4.5-2 8.5-6 8.5-11V5.5Z"/><path d="m8 12 3 3 5-6"/></svg>';
  qr.before(shield);
  const cover = document.createElement('dialog');
  cover.id = 'nx5Cover';
  cover.setAttribute('aria-labelledby','nx5Title');
  cover.innerHTML = `<div class="nx5-face">
    <div class="nx5-emblem" aria-hidden="true">N</div>
    <strong>N E X U S</strong><h2 id="nx5Title"></h2>
    <p id="nx5Note"></p>
    <button id="nx5Return" type="button" class="btn btn-primary"></button>
    <button id="nx5Secure" type="button">ล็อกและออกจากระบบ</button></div>`;
  const notice = document.createElement('aside');
  notice.id = 'nx5Notice';
  notice.hidden = true;
  notice.innerHTML = '<span role="status">ระบบจะล็อกใน 30 วินาที</span> <button type="button" class="btn btn-primary btn-sm">ใช้งานต่อ</button>';
  const exit = document.createElement('button');
  exit.id = 'nx5Exit';
  exit.type = 'button';
  exit.hidden = true;
  exit.textContent = 'จบการนำเสนอ';
  document.body.append(dialog,cover,notice,exit);

  let locked = false, deadline, lastWrite = 0, timer, loginAttempt = false;
  const historyKey = () => base + 'history.' + user();
  function historyList() {
    try {
      const list = JSON.parse(read(historyKey()));
      return Array.isArray(list) ? list.filter(x=>x && Number.isFinite(x.at) && typeof x.label==='string').slice(0,20) : [];
    } catch { return []; }
  }
  function record(label) {
    if (!user()) return;
    write(historyKey(),JSON.stringify([{at:Date.now(),label},...historyList()].slice(0,20)));
  }
  function present(on) {
    root.classList.toggle('nx5-present',on);
    exit.hidden = !on;
    id('nx5Present').textContent = on ? 'จบการนำเสนอ' : 'โหมดนำเสนอ';
  }
  // Count responding tabs only. No credentials, page names or user details cross the channel.
  let channel, query, responses = 0;
  function tabCount() {
    id('nx5Tabs').textContent = 'แท็บ NEXUS ที่ตอบกลับในเบราว์เซอร์นี้ รวมแท็บนี้ ' + (1+responses) + ' แท็บ';
  }
  try {
    channel = new BroadcastChannel('nexus-privacy-tabs-v1');
    channel.onmessage = ({data})=>{
      if (!signed() || locked || !data || typeof data.id!=='string') return;
      if (data.kind==='ping') channel.postMessage({kind:'pong',id:data.id});
      if (data.kind==='pong' && dialog.open && data.id===query) {
        responses++;
        tabCount();
      }
    };
  } catch {}
  function openPanel() {
    if (!signed() || locked) return;
    id('nx5Idle').value = String(minutes());
    id('nx5Devices').hidden = !nx.MOD_BIOMETRIC?.openManageModal || nx.AUTH.isImpersonating();
    const list = id('nx5Log');
    list.replaceChildren();
    for (const entry of historyList()) {
      const li = document.createElement('li');
      li.textContent = new Date(entry.at).toLocaleString('th-TH') + ' · ' + entry.label;
      list.append(li);
    }
    if (!list.childElementCount) list.textContent = 'ยังไม่มีรายการ';
    dialog.showModal();
    if (channel) {
      responses = 0;
      query = String(Date.now())+'-'+Math.random();
      tabCount();
      channel.postMessage({kind:'ping',id:query});
    }
  }
  function showCover(secure) {
    if (dialog.open) dialog.close();
    locked = secure;
    root.classList.add('nx5-covered');
    id('nx5Title').textContent = secure ? 'ล็อกหน้าจอแล้ว' : 'พักหน้าจอ';
    id('nx5Note').textContent = secure ? 'ยืนยันตัวตนผ่านหน้าเข้าสู่ระบบ NEXUS' : 'ยังอยู่ในระบบ · กด Alt + P เพื่อกลับ';
    id('nx5Return').textContent = secure ? 'ไปหน้าเข้าสู่ระบบ' : 'กลับไปทำงาน';
    id('nx5Secure').hidden = secure;
    if (!cover.open) cover.showModal();
    id('nx5Return').focus();
  }
  function resume() {
    if (locked) {
      if (read(tokenKey)) {
        id('nx5Note').textContent = 'มีการเข้าสู่ระบบในแท็บอื่น โปรดเปิดแท็บที่เข้าสู่ระบบแล้ว';
        return;
      }
      remove(marker);
      location.reload();
      return;
    }
    root.classList.remove('nx5-covered');
    cover.close();
  }
  function lock(remote = false, reason = 'ล็อกหน้าจอ') {
    if (locked) return;
    clearTimeout(timer);
    notice.hidden = true;
    if (!remote) record(reason);
    showCover(true);
    present(false);
    // Retire any open preview or camera. A reload is required before the sign-in form returns.
    document.querySelectorAll('dialog[open]').forEach(d=>{ if (d!==cover) d.close(); });
    if (!remote) {
      write(marker,'1');
      remove(stamp);
      remove(tokenKey);
    }
    document.querySelectorAll('video,audio').forEach(media=>{
      try {
        media.srcObject?.getTracks?.().forEach(t=>t.stop());
        media.pause();
      } catch {}
    });
    if (!remote) {
      try { nx.APP?.clearLocalCache?.(); } catch {}
      try { nx.AUTH.logout(); } finally { remove(tokenKey); }
    } else {
      shell.classList.add('hidden');
      nx.MOD_PIN?.lock?.();
    }
  }
  function check() {
    clearTimeout(timer);
    notice.hidden = true;
    if (locked || !signed() || !minutes()) return;
    const now = Date.now();
    const last = Math.min(now,Number(read(stamp)) || now);
    if (!read(stamp) || Number(read(stamp))>now) write(stamp,now);
    deadline = last + minutes()*60000;
    const left = deadline-now;
    if (left<=0) return lock(false,'ล็อกอัตโนมัติ');
    if (left<=30000) {
      notice.hidden = false;
      notice.firstElementChild.textContent = 'ระบบจะล็อกใน '+Math.ceil(left/1000)+' วินาที';
    }
    timer = setTimeout(check,left>30000 ? left-30000 : Math.min(left,1000));
  }
  function activity(event) {
    if (event && !event.isTrusted) return;
    if (event && notice.contains(event.target)) return;
    if (locked || !signed() || !minutes() || document.hidden || cover.open) return;
    const now = Date.now();
    if (deadline && now>=deadline) {
      check();
      if (locked) return;
    }
    if (now-lastWrite<1000 && notice.hidden) return;
    lastWrite = now;
    write(stamp,now);
    check();
  }
  for (const m of [1,5,10,15,30]) id('nx5Idle').add(new Option(m+' นาที',String(m)));
  id('nx5Idle').onchange = ev=>{
    const value = ev.target.value;
    if (Number(value) && !confirm('ล็อกทุกแท็บของเบราว์เซอร์นี้เมื่อไม่มีการใช้งาน งานที่ยังไม่บันทึกอาจหาย ต้องการเปิดใช่ไหม?')) {
      ev.target.value = String(minutes());
      return;
    }
    if (!write(stamp,Date.now()) || !write(idleKey,value)) {
      id('nx5Help').textContent = 'บันทึกไม่ได้ โปรดตรวจสอบพื้นที่จัดเก็บของเบราว์เซอร์';
      ev.target.value = String(minutes());
    }
    check();
  };
  shield.onclick = openPanel;
  const quick = id('globalModalBody');
  if (quick) new MutationObserver(()=>{
    const theme = id('qsBtnTheme');
    if (!theme || id('nx5Quick')) return;
    const btn = document.createElement('button');
    btn.type='button';
    btn.id='nx5Quick';
    btn.className='btn btn-outline';
    btn.textContent='ความเป็นส่วนตัวและล็อกหน้าจอ';
    btn.onclick=()=>{ nx.UI.closeModal(); openPanel(); };
    theme.after(btn);
  }).observe(quick,{childList:true});
  id('nx5Close').onclick = ()=>dialog.close();
  id('nx5Lock').onclick = id('nx5Secure').onclick = ()=>lock();
  id('nx5Return').onclick = resume;
  id('nx5Hide').onclick = ()=>showCover(false);
  id('nx5Present').onclick = ()=>{ dialog.close(); present(exit.hidden); };
  exit.onclick = ()=>present(false);
  id('nx5Devices').onclick = ()=>{
    dialog.close();
    if (signed() && !nx.AUTH.isImpersonating()) nx.MOD_BIOMETRIC?.openManageModal();
  };
  notice.querySelector('button').onclick = ()=>activity();
  cover.oncancel = ev=>{ev.preventDefault(); if (!locked) resume();};
  window.addEventListener('keydown', ev=>{
    if (ev.altKey && !ev.ctrlKey && !ev.metaKey && !ev.shiftKey && !ev.repeat && signed() &&
        ['KeyL','KeyP'].includes(ev.code)) {
      ev.preventDefault();
      ev.stopImmediatePropagation();
      if (ev.code==='KeyL') lock();
      else if (cover.open) resume();
      else showCover(false);
    } else if (cover.open || dialog.open) ev.stopPropagation();
  },true);
  for (const name of ['keydown','pointerdown','wheel','touchstart']) {
    window.addEventListener(name,activity,{capture:true,passive:true});
  }
  window.addEventListener('storage',ev=>{
    if ((ev.key===null || (ev.key===marker && ev.newValue==='1')) && signed()) {
      lock(true);
      return;
    }
    if (ev.key===tokenKey && ev.oldValue && ev.oldValue!==ev.newValue && signed()) {
      if (!ev.newValue || read(marker)) lock(true);
      else location.reload();
    }
    if (ev.key===stamp || ev.key===idleKey) check();
  });
  function recheck() {
    if (signed() && !read(tokenKey)) lock(true);
    else check();
  }
  window.addEventListener('pageshow',recheck);
  document.addEventListener('visibilitychange',recheck);
  id('loginForm').addEventListener('submit',()=>{loginAttempt=true;},true);
  document.addEventListener('click',ev=>{
    if (ev.target.closest('#btnBioLoginTrigger')) loginAttempt=true;
  },true);
  let previous = false;
  function sessionChanged() {
    const current = signed();
    if (current===previous) return;
    previous = current;
    if (current && loginAttempt) {
      loginAttempt = false;
      remove(marker);
      write(stamp,Date.now());
      record('เข้าสู่ระบบสำเร็จ');
    }
    if (!current) {
      deadline = 0;
      present(false);
      if (dialog.open) dialog.close();
      if (cover.open && !locked) resume();
    }
    check();
  }
  new MutationObserver(sessionChanged).observe(shell,{attributes:true,attributeFilter:['class']});
  // Expire idle sessions before the app can hydrate a cached user on a fresh load.
  if (read(tokenKey) && minutes() && Number(read(stamp))>0 &&
      Date.now()-Number(read(stamp))>=minutes()*60000) {
    write(marker,'1');
    remove(tokenKey);
    nx.AUTH.clearCachedUser();
  }
  if (read(marker) && !read(tokenKey)) showCover(true);
  sessionChanged();
})();
