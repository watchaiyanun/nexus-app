"""Run python tests/context_hub.py with Playwright and Chromium. No external requests."""
from pathlib import Path
import os
from playwright.sync_api import sync_playwright

root = Path(__file__).resolve().parents[1]
with sync_playwright() as pw:
    browser = pw.chromium.launch(executable_path=os.getenv("CHROMIUM_PATH"))
    for width in (390, 1366):
        p = browser.new_page(viewport={"width": width, "height": 844}, timezone_id="Asia/Bangkok")
        errors = []
        p.set_default_timeout(3000)
        p.on("pageerror", lambda exc: errors.append(str(exc)))
        p.route("**/*", lambda route: route.fulfill(content_type="text/html", body='<div id="appShell"></div>'))
        p.goto("https://test.invalid/")
        for style in ["theme", "components", "responsive", "context_hub", "app_patches"]:
            p.add_style_tag(path=root / "css" / (style + ".css"))
        for script in ["03_mod_home", "22_mod_calendar"]:
            p.add_script_tag(path=root / "js" / (script + ".js"))
        p.evaluate("""() => {
          window.n = NEXUS;
          window.now = Date.now();
          Date.now = () => now;
          const date = n.MOD_HOME._todayYmd();
          const event = {date, id:'a', calendarId:'work', title:'ประชุม Alpha', startTime:'14:30',
            endTime:'15:00', startMs:now+1800000, endMs:now+3600000,
            description:'<img src=x> https://meet.google.com/abc https://example.org/file javascript:evil'};
          window.events = [event, {...event, id:'b', title:'งานอื่น', description:'', allDay:true}];
          n.STATE = {currentUser:{userId:'1'}, calendarToday:{date, events},
            settings:{checklist:[{id:'t',text:'Alpha check',done:true}]},
            notesItems:[{id:'n',title:'Alpha note'}],
            vaultItems:[{id:'v',title:'Alpha doc'}, {id:'secret',title:'Alpha private',isPersonal:true}]};
          n.AUTH = {getActiveUser:()=>n.STATE.currentUser, isImpersonating:()=>false};
          n.RBAC = {canAccessApp:()=>true,canAccessTool:()=>true};
          n.UI = {escapeHtml:s=>s};
          n.MOD_VAULT = {openItemPreview:x=>window.opened=x.id};
          appShell.innerHTML = n.MOD_HOME._renderTodayCalendarCard(events,false);
          n.MOD_HOME._bindTodayCalendarEvents(document.querySelector('section'),events);
          n.MOD_CALENDAR.openEventModal = x=>window.original=x.id;
        }""")
        p.add_script_tag(path=root / "js/context_hub.js")
        refresh = lambda: p.evaluate("n.CONTEXT_HUB.refresh()")
        if width == 390:
            p.evaluate("document.documentElement.dataset.theme='dark'")
        p.evaluate("now -= 60000")
        refresh()
        assert not p.locator(".nxhub-alert").is_visible()
        p.evaluate("now += 60000")
        refresh()
        alert = p.locator(".nxhub-alert")
        dlg = p.locator(".nxhub-dialog")
        assert "30 นาที" in alert.inner_text()
        alert.get_by_text("เปิดชุดประชุม").click()
        assert dlg.is_visible()
        dlg.get_by_text("ปิด", exact=True).click()
        p.locator("[data-home-cal-ev=a]").click()
        assert p.evaluate("original") == "a"
        p.locator(".nxhub-bar button").click()
        assert dlg.locator("a").count() == 2 and not dlg.locator("img").count()
        assert "Alpha private" not in dlg.inner_text()
        assert dlg.evaluate("el=>el.scrollWidth<=el.clientWidth+1")
        dlg.locator(".nh-row").filter(has_text="Alpha doc").get_by_text("ปักหมุด").click()
        dlg.get_by_placeholder("เพิ่มสิ่งที่ต้องเตรียม").fill("Agenda")
        dlg.get_by_text("เพิ่ม",exact=True).click()
        dlg.get_by_role("checkbox").check()
        assert "1/1" in dlg.inner_text()
        dlg.locator("select").select_option("1")
        assert "Agenda" not in dlg.inner_text()
        dlg.locator("select").select_option("0")
        assert dlg.get_by_role("checkbox").is_checked()
        dlg.get_by_text("คลังเอกสาร · Alpha doc").click()
        assert p.evaluate("opened") == "v"
        p.evaluate("now += 1800000")
        refresh()
        assert "กำลังประชุม" in alert.inner_text()
        p.evaluate("now += 1800000")
        refresh()
        assert not alert.is_visible()
        p.evaluate("""() => {
          appShell.innerHTML='<div class="cal-app-shell"><div class="cal-main-col"></div></div>';
          n.MOD_CALENDAR._events=events;
          n.MOD_CALENDAR._loadedForUserId='1';
        }""")
        p.locator(".nxhub-bar button").click(timeout=3000)
        assert "Agenda" in dlg.inner_text()
        p.evaluate("n.AUTH.isImpersonating=()=>true")
        refresh()
        assert not dlg.is_visible() and not p.locator(".nxhub-bar").count()
        p.evaluate("""() => {
          n.AUTH.isImpersonating=()=>false;
          n.STATE.currentUser.userId='2';
          n.MOD_CALENDAR._loadedForUserId='2';
          n.RBAC.canAccessApp=x=>x==='calendar';
        }""")
        refresh()
        p.locator(".nxhub-bar button").click()
        assert "Agenda" not in dlg.inner_text() and "Alpha doc" not in dlg.inner_text()
        assert not errors, errors
        print(width, "PASS")
        p.close()
    browser.close()
