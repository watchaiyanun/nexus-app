"""Offline Chromium integration smoke test. Run python tests/nexus_motion.py with Playwright."""
import os
from pathlib import Path
from urllib.parse import urlsplit
from playwright.sync_api import sync_playwright

root = Path(__file__).resolve().parents[1]
modules = {'02_auth_rbac', '03_mod_home', '09_app_init', '22_mod_calendar',
           'context_hub', 'nexus_motion', 'nexus_island'}


def local(route):
    u = urlsplit(route.request.url)
    if u.hostname != 'test.invalid':
        return route.abort()
    path = root / (u.path.strip('/') or 'index.html')
    if path.suffix == '.js' and path.stem in modules:
        source = path.read_text(encoding='utf8')
        if path.stem == '09_app_init':
            # Skip network startup, keep the real UI methods.
            source = source.rsplit("if (document.readyState === 'loading')", 1)[0]
        route.fulfill(body=source, content_type='text/javascript')
    elif path.suffix in ['.css', '.html'] and path.exists():
        route.fulfill(path=path)
    else:
        route.fulfill(body='', content_type='text/javascript')


with sync_playwright() as pw:
    browser = pw.chromium.launch(executable_path=os.getenv('CHROMIUM_PATH'))
    for width in (390, 1366):
        page = browser.new_page(viewport={'width': width, 'height': 844}, has_touch=width == 390)
        page.set_default_timeout(3000)
        page.route('**/*', local)
        errors = []
        page.on('pageerror', lambda e: errors.append(str(e)))
        if width == 390:
            page.add_init_script("localStorage.setItem('nexus.motion.v1','minimal')")
        page.goto('https://test.invalid/')
        js = page.evaluate
        el = page.locator
        js("""() => {
          window.n = NEXUS;
          n.AUTH.init();
          n.APP._releaseBootAuthGuard(true);
          n.API = {setToken(){}, async call(){
            if (!window.acceptTest) throw Error('test rejection');
            return {user:{userId:'demo'}};
          }};
          n.APP.onLoginSuccess = () => {};
          n.RBAC.canAccessApp = () => true;
          n.RBAC.canAccessTool = () => true;
        }""")
        assert js('document.documentElement.dataset.nxMotion') == 'premium'
        el('#loginUsername').fill('demo')
        el('#loginPassword').fill('sample')
        eye = el('#btnToggleLoginPass')
        eye.click()
        assert js('loginPassword.type') == 'text'
        eye.click()
        box = eye.bounding_box()
        x, y = box['x'] + box['width']/2, box['y'] + box['height']/2
        page.mouse.move(x,y)
        page.mouse.down()
        page.wait_for_timeout(330)
        assert js('loginPassword.type') == 'text'
        page.mouse.up()
        assert js('loginPassword.type') == 'password'
        if width == 390:
            touch = page.context.new_cdp_session(page)
            for action in ('touchEnd', 'touchCancel'):
                touch.send('Input.dispatchTouchEvent', {'type':'touchStart','touchPoints':[{'x':x,'y':y}]})
                page.wait_for_timeout(350)
                assert js('loginPassword.type') == 'text'
                touch.send('Input.dispatchTouchEvent', {'type':action,'touchPoints':[]})
                page.wait_for_timeout(120)
                assert js('loginPassword.type') == 'password'
            eye.tap()
            assert js('loginPassword.type') == 'text'
            js("window.dispatchEvent(new Event('blur'))")
            assert js('loginPassword.type') == 'password'
        el('#btnLoginSubmit').click()
        el('#loginErrorMsg').wait_for()
        assert el('#loginOverlay').is_visible()
        js('window.acceptTest = true')
        el('#btnLoginSubmit').click()
        el('#appShell').wait_for()
        assert js('loginPassword.value') == ''
        js("""() => {
          n.RBAC.renderNavigation();
          n.STATE.activeTab='calendar';
          n.RBAC.renderNavigation();
          mainContent.innerHTML='<section>Calendar</section>';
          n.MOD_HOME.openQuickSettingsModal();
        }""")
        el('#nxIslandEnabled').uncheck()
        assert el('body > .nxhub-alert').count() == 1
        el('#nxIslandEnabled').check()
        assert el('#nxIsland .nxhub-alert').count() == 1
        assert el('#nxMotionMode').count() == 0
        assert el('#nxIslandSetting select').count() == 0
        assert js('document.documentElement.dataset.nxMotion') == 'premium'
        page.emulate_media(reduced_motion='reduce')
        page.wait_for_function("document.documentElement.dataset.nxMotion === 'minimal'")
        page.emulate_media(reduced_motion='no-preference')
        page.wait_for_function("document.documentElement.dataset.nxMotion === 'premium'")
        js("n.UI.closeModal();n.APP._setHeaderSyncVisual(true)")
        el('#nxIslandButton').wait_for()
        assert 'ซิงก์' in el('#nxIslandText').inner_text()
        js("""() => {
          n.APP._setHeaderSyncVisual(false);
          n.STATE.calendarToday={date:n.MOD_HOME._todayYmd(),events:[
            {id:'m', title:'ประชุมทีม', startMs:Date.now()+600000,endMs:Date.now()+1800000}
          ]};
          n.CONTEXT_HUB.refresh();
        }""")
        el('#nxIslandButton').click()
        assert el('.nxhub-alert').count() == 1
        assert el('.nxhub-alert').is_visible()
        assert js('document.getElementById("nxIsland").getBoundingClientRect().right <= innerWidth')
        el('.nxhub-alert').get_by_text('เปิดชุดประชุม').click()
        el('.nxhub-dialog').wait_for()
        page.keyboard.press('Escape')
        js("n.UI.toast('saved','success'); n.UI.showLoading('test')")
        assert el('#nxIsland .toast').count() == 1
        assert not el('#nxIslandButton').is_visible()
        js('n.UI.hideLoading()')
        el('#nxIslandButton').click()
        el('.nxhub-alert').get_by_text('ซ่อน').click()
        assert not el('#nxIslandButton').is_visible()
        assert not errors, errors
        print(width, 'PASS')
        page.close()
    browser.close()
