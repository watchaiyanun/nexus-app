// Phase 4.1. Enhance the current home DOM without replacing buttons or binding a second data source.
(() => {
  const main = document.getElementById('mainContent');
  const shell = document.getElementById('appShell');
  if (!main || !shell) return;
  const root = document.documentElement;
  const mouse = matchMedia('(hover:hover) and (pointer:fine)');
  const reduce = matchMedia('(prefers-reduced-motion:reduce)');
  const mode = () => reduce.matches ? 'minimal' : root.dataset.nxMotion || 'balanced';
  const moving = () => ['balanced','premium'].includes(mode());
  const home = () => main.querySelector('.nx-home-shell');
  const node = (tag, cls, text) => {
    const el = document.createElement(tag);
    el.className = cls;
    if (text != null) el.textContent = text;
    return el;
  };
  const set = (el, text) => {
    if (el && el.textContent !== String(text)) el.textContent = text;
  };
  let timer, frame, hovered, pendingCheck, lastDay;
  const two = n => String(n).padStart(2,'0');
  function animate(el, frames, ms) {
    if (moving() && el?.animate) el.animate(frames,{duration:ms,easing:'ease-out'});
  }
  function flip(dateCard) {
    animate(dateCard.querySelector('.nx-date-leaf-day'),
      [{transform:'perspective(150px) rotateX(-70deg)',opacity:.35},{transform:'none',opacity:1}],330);
  }
  function calendar(card, now) {
    let panel = card.querySelector('.ph41-info');
    if (!panel) {
      panel = node('span','ph41-info');
      const time = node('time','ph41-clock');
      for (let i=0;i<3;i++) time.append(node('span','ph41-part'));
      panel.append(time);
      card.querySelector('.nx-date-right')?.before(panel);
      flip(card);
    }
    const clock = panel.firstChild;
    const parts = [now.getHours(), now.getMinutes(), now.getSeconds()].map(two);
    const time = parts.join(':');
    if (clock.dateTime === time && panel.dataset.day === now.toDateString()) return;
    clock.dateTime = time;
    clock.setAttribute('aria-label','เวลา '+parts.slice(0,2).join(':'));
    parts.forEach((v,i) => {
      const el = clock.children[i];
      if (el.textContent === v) return;
      set(el,v);
      if (i !== 2 || mode() === 'premium') animate(el,[{translate:'0 -3px',opacity:.5},{translate:'0 0',opacity:1}],160);
    });
    const date = now.toDateString();
    if (panel.dataset.day === date) return;
    panel.dataset.day = date;
    const api = NEXUS.MOD_HOME;
    if (lastDay && lastDay !== date) flip(card);
    lastDay = date;
    set(card.querySelector('.nx-date-th'),api._formatFullThaiDate(now));
    set(card.querySelector('.nx-date-en'),api._formatFullEngDate(now));
    set(card.querySelector('.nx-date-leaf-month'),api.TH_MONTHS_SHORT[now.getMonth()]);
    set(card.querySelector('.nx-date-leaf-day'),now.getDate());
    panel.querySelector('.ph41-pay')?.remove();
    const pay = NEXUS.PAYDAY?.getPaydaySummary(now);
    if (!pay) return;
    const box = node('span','ph41-pay');
    const ring = node('span','ph41-ring');
    ring.style.setProperty('--done',pay.cyclePct+'%');
    const estimated = pay.nextPay.isOfficial ? '' : 'โดยประมาณ ';
    const label = pay.isPaydayToday ? 'วันนี้' : 'อีก '+pay.daysUntilNext+' วัน';
    box.append(ring,node('span','', 'เงินเดือน '+estimated+label));
    box.title = estimated + pay.nextPay.fullLabel;
    panel.append(box);
  }

  function timeline(section, now) {
    if (!section || !NEXUS.RBAC?.canAccessApp('calendar')) return;
    const api = NEXUS.MOD_HOME;
    const events = api._getTodayCalendarData()?.events || [];
    const nowMin = now.getHours()*60 + now.getMinutes();
    if (!events.length) {
      section.querySelector('.ph41-agenda')?.remove();
      return;
    }
    const rows = [...section.querySelectorAll('[data-home-cal-ev]')];
    const timed = events.filter(e=>!e.allDay).map(e=>({
      e, start:api._parseHmToMin(e.startTime), end:api._parseHmToMin(e.endTime)
    })).filter(x=>x.start!=null && x.end!=null && x.end>x.start).sort((a,b)=>a.start-b.start);
    const next = timed.find(x=>x.end>nowMin);
    for (const row of rows) {
      const match = timed.find(x=>String(x.e.id)===row.dataset.homeCalEv &&
        x.e.startTime===row.querySelector('.nx-tr-start')?.textContent);
      const live = !!match && match.start<=nowMin && nowMin<match.end;
      row.classList.toggle('ph41-live',live);
      if (live) row.style.setProperty('--elapsed',100*(nowMin-match.start)/(match.end-match.start)+'%');
      if (match) {
        const selected = live || match===next;
        row.classList.toggle('is-featured',selected);
        let chip = row.querySelector('.nx-tr-now-chip');
        if (!selected) chip?.remove();
        else {
          if (!chip) {
            chip = node('span','nx-tr-now-chip');
            row.querySelector('.nx-tr-title-row')?.append(chip);
          }
          set(chip,live?'กำลังดำเนินการ':'ถัดไป');
        }
      }
    }
    let line = section.querySelector('.ph41-agenda');
    if (!next) { line?.remove(); return; }
    if (!line) {
      line = node('details','ph41-agenda');
      const summary = node('summary','');
      summary.append(node('span','ph41-ring'),node('strong',''),node('span','ph41-name'),node('span','ph41-more','รายละเอียด'));
      line.append(summary,node('div','ph41-detail'));
      const anchor = section.querySelector('.nxhub-bar') || section.querySelector('.nx-card-head');
      anchor?.after(line);
    }
    const {e,start,end} = next;
    const live = start<=nowMin;
    const mins = (live?end:start)-nowMin;
    const progress = live ? (nowMin-start)/(end-start) : Math.max(0,1-mins/60);
    line.classList.toggle('ph41-running',live);
    line.querySelector('.ph41-ring').style.setProperty('--done',100*progress+'%');
    const left = (mins>=60 ? Math.floor(mins/60)+' ชม. ' : '')+(mins%60 ? mins%60+' นาที' : '');
    set(line.querySelector('strong'),(live?'เหลือ ':'อีก ')+left);
    set(line.querySelector('.ph41-name'),e.title || 'นัดหมาย');
    set(line.querySelector('.ph41-detail'),[e.title,e.startTime+' – '+e.endTime,e.location].filter(Boolean).join(' · '));
    set(line.querySelector('.ph41-more'),line.open?'ย่อ':'รายละเอียด');
  }
  function tick() {
    clearTimeout(timer);
    const host = home();
    if (!host || document.hidden || shell.classList.contains('hidden')) return;
    const now = new Date();
    if (lastDay && lastDay !== now.toDateString() && host.querySelector('#homeTodayCalSection') &&
        NEXUS.STATE.activeTab === 'home' && NEXUS.RBAC.canAccessApp('calendar')) {
      NEXUS.MOD_HOME._updateTodayCalendarDom();
    }
    const card = host.querySelector('#btnHomeDateCard');
    if (card) calendar(card,now);
    const hour = now.getHours();
    const period = hour<6 || hour>=18 ? 'night' : hour<12 ? 'morning' : 'day';
    if (host.dataset.period !== period) host.dataset.period = period;
    const sec = host.querySelector('#homeTodayCalSection');
    const minute = String(Math.floor(now.getTime()/60000));
    if (sec && sec.dataset.phMinute !== minute) {
      timeline(sec,now);
      sec.dataset.phMinute = minute;
    }
    timer = setTimeout(tick,1010-now.getMilliseconds());
  }
  function clearHover() {
    cancelAnimationFrame(frame);
    if (!hovered) return;
    hovered.classList.remove('ph41-tilt');
    for (const name of ['--rx','--ry','--gx','--gy']) hovered.style.removeProperty(name);
    hovered = null;
  }
  main.addEventListener('pointermove',ev=>{
    if (!home() || ev.pointerType !== 'mouse' || !mouse.matches || mode()!=='premium') return;
    const card = ev.target.closest('.nx-home-shell .nx-card');
    if (hovered!==card) clearHover();
    if (!card || card.matches(':focus-within') || card.querySelector('textarea,input,select')) return;
    hovered = card;
    cancelAnimationFrame(frame);
    frame = requestAnimationFrame(()=>{
      const rect = card.getBoundingClientRect();
      const x = ev.clientX-rect.left, y = ev.clientY-rect.top;
      card.style.setProperty('--rx', (0.5-y/rect.height)*1.5+'deg');
      card.style.setProperty('--ry', (x/rect.width-0.5)*1.2+'deg');
      card.style.setProperty('--gx', x+'px');
      card.style.setProperty('--gy', y+'px');
      card.classList.add('ph41-tilt');
    });
  },{passive:true});
  for (const event of ['pointerleave','pointerdown','focusin']) main.addEventListener(event,clearHover);
  window.addEventListener('blur',clearHover);
  reduce.addEventListener?.('change',clearHover);
  main.addEventListener('click',ev=>{
    const date = ev.target.closest('#btnHomeDateCard');
    if (date) flip(date);
    const check = ev.target.closest('.nx-home-shell [data-cl-toggle]:not(.is-checked)');
    if (check) pendingCheck = {id:check.dataset.clToggle,at:Date.now()};
  },true);
  main.addEventListener('toggle',ev=>{
    if (ev.target.matches('.ph41-agenda')) set(ev.target.querySelector('.ph41-more'),ev.target.open?'ย่อ':'รายละเอียด');
  },true);

  function mount() {
    clearHover();
    const host = home();
    if (host) {
      const sec = host.querySelector('#homeTodayCalSection');
      if (sec) delete sec.dataset.phMinute;
      host.querySelectorAll('.nx-fav-btn[title]').forEach(btn=>{
        if (!mouse.matches || !btn.title || btn.querySelector('.ph41-tip')) return;
        const tip = node('span','ph41-tip',btn.title);
        tip.setAttribute('aria-hidden','true');
        btn.append(tip);
        btn.setAttribute('aria-description',btn.title);
        btn.removeAttribute('title');
      });
    }
    tick();
  }
  const selector = '.nx-home-shell,.nx-home-canvas,#btnHomeDateCard,#homeTodayCalSection,.nx-timerail-list,.nx-fav-grid,.nx-card-head';
  new MutationObserver(changes=>{
    let refresh = false;
    for (const change of changes) {
      for (const el of [...change.addedNodes,...change.removedNodes]) {
        if (el.nodeType!==1) continue;
        if (el.matches(selector) || el.querySelector(selector)) refresh = true;
      }
    }
    if (refresh) mount();
    if (!pendingCheck) return;
    if (Date.now()-pendingCheck.at>4000) {pendingCheck=null;return;}
    const btn = [...main.querySelectorAll('.nx-cl-check-btn.is-checked')].find(b=>b.dataset.clToggle===pendingCheck.id);
    if (btn) {
      pendingCheck = null;
      animate(btn,[{scale:'.75'},{scale:'1.18'},{scale:'1'}],250);
      animate(btn.closest('.nx-cl-item'),[{backgroundColor:'var(--success-bg)'},{backgroundColor:'transparent'}],500);
    }
  }).observe(main,{childList:true,subtree:true});
  new MutationObserver(mount).observe(shell,{attributes:true,attributeFilter:['class']});
  new MutationObserver(clearHover).observe(root,{attributes:true,attributeFilter:['data-nx-motion']});
  document.addEventListener('visibilitychange',mount);
  mount();
})();