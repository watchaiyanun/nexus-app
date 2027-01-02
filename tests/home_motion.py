"""Offline home integration: run with Python, Playwright and Chromium."""
from pathlib import Path
import os
from playwright.sync_api import sync_playwright

root = Path(__file__).resolve().parents[1]
with sync_playwright() as pw:
    browser = pw.chromium.launch(executable_path=os.getenv("CHROMIUM_PATH"))
    for width in [390, 1366]:
        page = browser.new_page(viewport={"width": width, "height": 850}, timezone_id='Asia/Bangkok',
                                has_touch=width == 390)
        errors = []
        page.on('pageerror',lambda err: errors.append(str(err)))
        page.set_default_timeout(3000)
        page.route('**/*',lambda r:r.fulfill(content_type='text/html',body='<meta charset="utf-8"><div id="appShell"><main id="mainContent"></main></div>'))
        page.goto('https://test.invalid')
        page.clock.install(time='2027-01-02T13:29:00+07:00')
        page.clock.pause_at('2027-01-02T13:29:10+07:00')
        for css in ('theme','components','responsive','context_hub','nexus_motion','home_motion','app_patches'):
            page.add_style_tag(path=root/'css'/(css+'.css'))
        for script in ('03_mod_home','03b_mod_home_widgets','03c_mod_home_datehub','22_mod_calendar'):
            page.add_script_tag(path=root/'js'/(script+'.js'))
        js = page.evaluate
        el = page.locator
        js("""() => {
          window.n = NEXUS;
          document.documentElement.dataset.nxMotion='premium';
          const date=n.MOD_HOME._todayYmd();
          const events=[{date,title:'ประชุมทีม',id:'1',startTime:'13:30',endTime:'14:00',location:'ห้อง 4'}];
          n.STATE={activeTab:'home',settings:{},currentUser:{userId:'demo'},calendarToday:{date,events}};
          n.AUTH={isImpersonating:()=>false,getActiveUser:()=>n.STATE.currentUser};
          n.RBAC={canAccessApp:k=>k==='calendar',canAccessTool:()=>false,getVisibleApps:()=>[]};
          n.UI={escapeHtml:s=>String(s||'')};
          n.APP={_isSyncing:true};
          n.MOD_HOME._resolveDockItems=()=>[{dockKey:'app:calendar',bg:'#063',icon:'calendar',label:'ปฏิทิน',desc:'เปิดตารางวันนี้'}];
          n.MOD_HOME._launchDockKey=k=>window.launched=k;
          n.MOD_HOME.openDateHubModal=()=>window.opened=true;
          n.MOD_HOME.render();
        }""")
        if width == 390:
            js("document.documentElement.dataset.theme='dark'")
        for script in ('context_hub','home_motion'):
            page.add_script_tag(path=root/'js'/(script+'.js'))
        assert el('#btnHomeDateCard time, .ph41-clock').count() == 0
        assert el('.nx-tr-start').inner_text() == '13:30'
        assert '24' in el('.ph41-pay').inner_text()
        assert 'อีก 1 นาที' in el('.ph41-agenda').inner_text()
        js("document.querySelector('.ph41-agenda summary').click()")
        assert 'ห้อง 4' in el('.ph41-detail').inner_text()
        page.clock.fast_forward(51000)
        assert el('.ph41-live').count()==1 and 'เหลือ 30' in el('.ph41-agenda').inner_text()
        page.clock.fast_forward(1800000)
        assert el('.ph41-live,.ph41-agenda').count()==0
        js("n.MOD_HOME.render(); n.MOD_HOME.render()")
        assert el('.ph41-info').count()==1
        js("btnHomeDateCard.click(); document.querySelector('.nx-fav-btn').click()")
        assert js('window.opened && launched==="app:calendar"')
        assert js('btnHomeDateCard.scrollWidth<=btnHomeDateCard.clientWidth+1')
        if width==1366:
            js("""document.querySelector('.nx-fav-grid').dispatchEvent(new PointerEvent('pointermove',
              {pointerType:'mouse',clientX:500,clientY:430,bubbles:true}))""")
            page.clock.run_for(50)
            assert el('.ph41-tilt').count()==1
        page.emulate_media(reduced_motion='reduce')
        js("document.documentElement.dataset.nxMotion='minimal'")
        assert el('.ph41-tilt').count()==0
        page.clock.fast_forward(36001000)
        assert el(".nx-date-leaf-day").inner_text()=="3"
        assert el(".nx-timerail-row").count()==0
        js("mainContent.innerHTML=''")
        page.clock.fast_forward(2000)
        assert el('.ph41-info').count()==0
        assert not errors, errors
        print(width,'PASS')
        page.close()
    browser.close()