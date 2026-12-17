"""Offline room-list smoke test, from the repo root.

Build frontend/ first. Install Python Playwright + Chromium, then run
python scripts/rooms-smoke.py. Set CHROMIUM_PATH for a custom Chromium binary.
Only the ephemeral loopback site and synthetic fixtures are used.
"""
from contextlib import contextmanager
from http.server import SimpleHTTPRequestHandler,ThreadingHTTPServer
from urllib.parse import urlsplit
from functools import partial
from pathlib import Path
from threading import Thread
from playwright.sync_api import sync_playwright
import json
import os
@contextmanager
def smoke(directory=None,width=390,port=None):
    class Quiet(SimpleHTTPRequestHandler):
        def log_message(self,*args): pass
        def do_GET(self):
            if not Path(self.translate_path(self.path)).is_file() and '.' not in self.path:
                self.path='/index.html'
            super().do_GET()
    if directory:
        server=ThreadingHTTPServer(('127.0.0.1',0), partial(Quiet,directory=directory))
        Thread(target=server.serve_forever,daemon=True).start()
        port=server.server_port
    with sync_playwright() as pw:
        b=pw.chromium.launch(executable_path=os.getenv('CHROMIUM_PATH'),headless=True,args=['--disable-dev-shm-usage'])
        p=b.new_page(viewport={'width':width,'height':830})
        p.set_default_timeout(6500)
        origin='http://127.0.0.1:'+str(port)
        errs=[]
        p.on('pageerror',lambda e:errs.append(str(e)[:200]))
        p.route('**/*',lambda r:r.continue_() if r.request.url.startswith(origin+'/') else r.abort())
        try:
            yield p,origin
            assert not errs,errs
            assert p.evaluate('document.documentElement.scrollWidth <= window.innerWidth + 2')
        finally:
            b.close()
            if directory: server.shutdown()

from urllib.parse import parse_qs
from playwright.sync_api import Error, expect

for width in (375,1280):
    with smoke(str(Path(__file__).resolve().parents[1] / "frontend/dist"),width) as (p,url):
        p.add_init_script("localStorage.setItem('tolti.access','fixture-only'); localStorage.setItem('tolti.ws','a');")
        online=False
        held=[]
        calls=[]
        def task(name,zone):
            return dict(id=zone+"-test",title=name,kind='SHARED',status='OPEN',priority='NORMAL',updated_at="2026-01-01T00:00:00Z")
        def send(route,data,code=200):
            route.fulfill(status=code,content_type='application/json',body=json.dumps(data))
        def mock(route):
            pars=urlsplit(route.request.url)
            path=pars.path
            calls.append((route.request.method,path))
            if path.endswith('/auth/me'):
                return send(route,dict(id='u',email='user@example.test',display_name='Synthetic tester',system_roles=['ADMIN']))
            if path.endswith('/workspaces'):
                return send(route,[dict(id='a',name='North group',slug='default'),dict(id='b',name='South group',slug='south')])
            if path.endswith('/tasks'):
                params=parse_qs(pars.query)
                zone=params.get('workspace_id',['none'])[0]
                q=params.get('q',[''])[0]
                if q=='slow':
                    held.append(route); return
                if not online: return send(route,{"message":"Offline"},503)
                if q=='nothing': return send(route,{"items":[]})
                name='South draft' if zone=='b' else 'North draft'
                return send(route,{"items":[task(name,zone)]})
            return send(route,[])
        p.route('**/api/**',mock)
        p.goto(url+"/rooms")
        expect(p.get_by_role('alert')).to_have_text('Couldn’t load rooms. Check the local server and try again.')
        online=True
        p.get_by_role('button',name='Retry',exact=True).click()
        north=p.get_by_role('link',name='North draft',exact=True)
        north.wait_for()
        north.focus()
        expect(north).to_be_focused()
        assert north.get_attribute('href')=='/rooms/a-test'
        search=p.get_by_role('textbox',name='Search rooms')
        search.fill('nothing')
        expect(p.get_by_text('No rooms match those filters.')).to_be_visible()
        p.get_by_role('button',name='Clear filters').click()
        north.wait_for()
        assert search.input_value()==''
        with p.expect_request(lambda r:'q=slow' in r.url):
            search.fill('slow')
        if width < 880: p.get_by_role('button',name='Toggle navigation').click()
        p.locator('.rail-workspace').click()
        p.get_by_role('button',name="South group 1 member",exact=False).click()
        if width < 880: p.locator('.scrim').click(position={'x':width-8,'y':100})
        search.fill('')
        p.get_by_role('link',name='South draft',exact=True).wait_for()
        for route in held:
            try: send(route,{"items":[task("Obsolete North", "a")]})
            except Error: pass
        expect(north).to_have_count(0)
        expect(p.get_by_text('Obsolete North')).to_have_count(0)
        assert all(method=='GET' and not any(v in path for v in ['completions','infer','generate']) for method,path in calls)
        print('room retry, filters, keyboard, stale workspace responses',width,'PASS')
