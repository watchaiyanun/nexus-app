"""Local Playwright exercise using the real UI, mock accounts and no external requests."""
import os
from pathlib import Path
from urllib.parse import urlsplit
from playwright.sync_api import sync_playwright

root = Path(__file__).resolve().parents[1]
scripts = {'02_auth_rbac','03_mod_home','09_app_init','05_privacy','nexus_motion','nexus_island'}

def serve(route):
    url = urlsplit(route.request.url)
    if url.hostname != 'test.invalid':
        return route.abort()
    f = root / (url.path.strip('/') or 'index.html')
    if f.suffix in ('.css','.html') and f.exists():
        return route.fulfill(path=f)
    code = ''
    if f.stem == '01_config_api':
        code = """window.NEXUS={CONFIG:{STORAGE_KEY_TOKEN:'mock_session'},STATE:{},API:{
          getToken(){return localStorage.getItem('mock_session')},
          setToken(v){if(v)localStorage.setItem('mock_session',v);else localStorage.removeItem('mock_session')},
          async call(a){if(a==='auth_login'||a==='auth_me')return {token:'mock',user:{userId:'sample'}};return {ok:true}}
        }}"""
    if f.stem in scripts:
        code = f.read_text(encoding='utf8')
    if f.stem == '09_app_init':
        code = code.rsplit("if (document.readyState === 'loading')",1)[0] + """
        const n=NEXUS;
        n.APP.onLoginSuccess=()=>{};
        n.APP._releaseBootAuthGuard(true);
        n.AUTH.init();
        n.AUTH.checkSession();
        """
    route.fulfill(body=code,content_type='text/javascript')

with sync_playwright() as pw:
    b = pw.chromium.launch(executable_path=os.getenv('CHROMIUM_PATH'))
    for width in [390,1366]:
        ctx = b.new_context(viewport={'width':width,'height':850})
        ctx.route('**/*', serve)
        errors=[]
        def new():
            tab=ctx.new_page()
            tab.on('pageerror',lambda e: errors.append(str(e)))
            tab.set_default_timeout(3200)
            tab.on('dialog',lambda d:d.accept())
            tab.goto('https://test.invalid/')
            return tab
        p=new()
        def login():
            p.fill('#loginUsername','demo')
            p.fill('#loginPassword','test')
            p.click('#btnLoginSubmit')
            p.wait_for_selector('#nx5Shield')
        login()
        p.click('#nx5Shield')
        assert p.input_value('#nx5Idle')=='0'
        assert 'เข้าสู่ระบบสำเร็จ' in p.text_content('#nx5Log')
        p.click('#nx5Present')
        assert not p.is_visible('#sidebarUserCard')
        p.click('#nx5Exit')
        p.keyboard.press('Alt+p')
        assert p.is_visible('#nx5Cover') and not p.is_visible('#appShell')
        assert p.evaluate('NEXUS.API.getToken()')=='mock'
        p.keyboard.press('Alt+p')
        assert p.is_visible('#appShell')
        other=new()
        other.wait_for_selector('#nx5Shield')
        p.bring_to_front()
        p.click('#nx5Shield')
        p.wait_for_function("document.getElementById('nx5Tabs').textContent.includes('2 แท็บ')")
        p.keyboard.press('Alt+l')
        other.wait_for_selector('#nx5Cover')
        assert not p.evaluate('NEXUS.API.getToken()')
        assert not p.is_visible('#appShell')
        p.keyboard.press('Escape')
        assert p.is_visible('#nx5Cover')
        p.reload()
        p.wait_for_selector('#nx5Cover')
        p.click('#nx5Return')
        p.wait_for_selector('#loginOverlay')
        other.close()
        login()
        p.clock.install()
        p.click('#nx5Shield')
        p.select_option('#nx5Idle','1')
        p.click('#nx5Close')
        p.clock.fast_forward(32000)
        assert p.is_visible('#nx5Notice')
        p.click('#nx5Notice button')
        assert not p.is_visible('#nx5Notice')
        p.clock.fast_forward(61000)
        assert p.is_visible('#nx5Cover')
        assert not p.evaluate('NEXUS.API.getToken()')
        assert not errors, errors
        print(width,'PASS')
        ctx.close()
    b.close()
