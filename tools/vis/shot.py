import json, sys, asyncio
from playwright.async_api import async_playwright
import copy
DOCS0=json.loads(open('/tmp/vis/docs.json').read()); STUB=open('/tmp/vis/stub.js').read()
SITE='./index.html'
async def main():
    shots=json.loads(sys.argv[1])
    async with async_playwright() as p:
        b=await p.chromium.launch(executable_path='/usr/bin/google-chrome', args=['--no-sandbox'])
        for sh in shots:
            ctx=await b.new_context(viewport={'width':sh.get('w',1360),'height':sh.get('h',900)}, color_scheme=sh.get('scheme','light'))
            page=await ctx.new_page()
            errs=[]; page.on('pageerror', lambda e: errs.append(str(e)))
            async def route(r):
                u=r.request.url
                if 'supabase' in u and u.endswith('.js'): await r.fulfill(status=200, content_type='application/javascript', body='window.__DOCS='+json.dumps(dict(DOCS0, **sh.get('patch',{})))+';window.__ROLE='+json.dumps(sh['role'])+';window.__UID='+json.dumps(sh['uid'])+';'+STUB)
                elif u.startswith('file://'): await r.continue_()
                else: await r.fulfill(status=200, body='')
            await page.route('**/*', route)
            await page.goto('file://'+SITE)
            await page.wait_for_timeout(900)
            if sh.get('js'): await page.evaluate(sh['js']); await page.wait_for_timeout(500)
            await page.screenshot(path='/tmp/vis/'+sh['name']+'.png', full_page=sh.get('full',False))
            print(sh['name'], 'errors:', errs[:3])
            await ctx.close()
        await b.close()
asyncio.run(main())
