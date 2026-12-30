# Headless Chromium checks with emulated touch (NOT real devices).
# Needs Python Playwright + Chromium. Run `npm run build` first, then `npm run test:browser`.
import pathlib, subprocess, sys, time, urllib.request
from playwright.sync_api import sync_playwright

ROOT = pathlib.Path(__file__).resolve().parent.parent
URL = 'http://localhost:4319'
results = []

def check(name, ok, detail=''):
    results.append(ok)
    print(('PASS ' if ok else 'FAIL ') + name + ('' if ok else f'  [{detail}]'))

def num(g, sel): return float(g.inner_text(sel))
def steer(g): return float(g.input_value('#str'))
def state(g): return {k: num(g, '#' + k) for k in ('speed', 'thr', 'brk')} | {'steer': steer(g)}

def expect(g, name, predicate, timeout=8):
    end = time.time() + timeout
    while True:
        s = state(g)
        if predicate(s) or time.time() > end: break
        g.wait_for_timeout(100)
    check(name, predicate(s), s)

def run(browser):
    errors = []
    active_context = None
    def wait_go(g, timeout=10000):
        # Wait until the race countdown overlay hides so launch input isn't gated with brake=1.
        try:
            g.wait_for_selector('#countdown-overlay', state='hidden', timeout=timeout)
        except Exception:
            pass
    def page(init=None, auto_start=True, **kw):
        nonlocal active_context
        if active_context is not None:
            active_context.close()
            active_context = None
        context = browser.new_context(**kw)
        active_context = context
        if init: context.add_init_script(init)
        g = context.new_page()
        g.on('console', lambda m: m.type in ('error', 'warning') and 'GPU stall' not in m.text and errors.append(m.text))
        g.on('pageerror', lambda e: errors.append(str(e)))
        g.goto(URL); g.wait_for_selector('#main-menu'); g.wait_for_timeout(400)
        if auto_start:
            g.click('#menu-play')
            g.wait_for_selector('#main-menu', state='hidden')
            wait_go(g)
            g.wait_for_timeout(200)
        return g
    def touchpad(g):
        cdp = g.context.new_cdp_session(g)
        return lambda kind, *pts: cdp.send('Input.dispatchTouchEvent', {'type': kind, 'touchPoints': [{'id': i, 'x': x, 'y': y} for i, x, y in pts]})
    def mid(g, sel):
        r = g.locator(sel).bounding_box()
        return r['x'] + r['width'] / 2, r['y'] + r['height'] / 2

    # Phase 6: Main Menu & mode selection checks
    g = page(auto_start=False, viewport={'width': 900, 'height': 450})
    check('menu: visible at launch with TIME TRIAL, GRAND PRIX, disabled CAREER',
          g.is_visible('#main-menu')
          and g.locator('[data-mode="time_trial"]').is_visible()
          and g.locator('[data-mode="grand_prix"]').is_visible()
          and g.locator('[data-mode="career"]').is_disabled()
          and 'ROADMAP' in g.locator('[data-mode="career"]').inner_text())
    g.click('[data-laps="5"]'); g.wait_for_timeout(100)
    check('menu: lap selector updates active pill',
          g.locator('[data-laps="5"]').get_attribute('aria-pressed') == 'true')
    g.click('[data-laps="3"]'); g.wait_for_timeout(100)
    g.click('#menu-controls'); g.wait_for_timeout(150)
    check('menu: CONTROLS opens settings panel', g.is_visible('#settings-panel'))
    g.click('#settings-btn'); g.wait_for_timeout(100)
    g.click('#menu-play'); g.wait_for_selector('#main-menu', state='hidden'); wait_go(g); g.wait_for_timeout(200)

    check('desktop: no touch controls, help visible', g.locator('#t-throttle').count() == 0 and g.is_visible('#help'))
    g.keyboard.down('w'); expect(g, 'keyboard: W accelerates', lambda s: s['speed'] > 30 and s['thr'] == 100)
    for key, want, sign in (('a', -1, 1), ('d', 1, -1)):
        g.keyboard.up('w'); g.keyboard.press('r'); g.wait_for_timeout(300)
        g.keyboard.down('w'); expect(g, f'keyboard: {key.upper()} moving', lambda s: s['speed'] > 20)
        g.keyboard.down(key); expect(g, f'keyboard: {key.upper()} reaches full lock', lambda s: s['steer'] == want)
        g.wait_for_timeout(500)
        yaw = float(g.inner_text('#debug').split('yaw ')[1].split()[0])
        check(f'keyboard: {key.upper()} turns the car the right way', yaw * sign > 0.05, yaw)
        g.keyboard.up(key); expect(g, f'keyboard: {key.upper()} release centres', lambda s: s['steer'] == 0)
    g.keyboard.up('w'); g.keyboard.press('r'); g.wait_for_timeout(300)
    g.keyboard.down('w'); expect(g, 'keyboard: accelerating before brake', lambda s: s['speed'] > 20)
    g.keyboard.up('w'); g.keyboard.down('s'); expect(g, 'keyboard: S brakes', lambda s: s['brk'] == 100)
    g.keyboard.up('s'); g.keyboard.down('w'); expect(g, 'keyboard: moving again', lambda s: s['speed'] > 20)
    g.evaluate("window.dispatchEvent(new Event('blur'))"); expect(g, 'blur releases held key', lambda s: s['thr'] == 0)
    g.keyboard.up('w'); g.keyboard.press('r'); expect(g, 'keyboard: R resets', lambda s: s['speed'] == 0)

    # Phase 4: pause / resume / restart overlay checks
    check('race HUD: mode label and validity visible', 'TIME TRIAL' in g.inner_text('#mode-row') and g.is_visible('#lapvalid'))
    g.keyboard.press('p'); g.wait_for_timeout(150)
    check('pause: P opens pause modal', g.is_visible('#pause-overlay'))
    g.click('#pause-controls'); g.wait_for_timeout(150)
    check('pause: Controls opens settings panel', g.is_visible('#settings-panel'))
    g.click('#pause-resume'); g.wait_for_timeout(150)
    check('pause: Resume hides pause modal', not g.is_visible('#pause-overlay'))
    g.keyboard.press('Escape'); g.wait_for_timeout(150)
    check('pause: Escape opens pause modal', g.is_visible('#pause-overlay'))
    g.click('#pause-restart'); g.wait_for_timeout(200)
    check('restart: hides pause modal and shows countdown', not g.is_visible('#pause-overlay') and g.is_visible('#countdown-overlay'))
    g.keyboard.down('w'); g.wait_for_timeout(400)
    check('countdown: gates launch input until GO', state(g)['speed'] == 0, state(g))
    g.keyboard.up('w')

    # Phase 6: switch between Time Trial and Grand Prix via Pause -> Main Menu
    g.keyboard.press('p'); g.wait_for_timeout(150)
    check('pause: Main Menu button visible', g.is_visible('#pause-menu'))
    g.click('#pause-menu'); g.wait_for_timeout(200)
    check('menu: Pause Main Menu returns to menu', g.is_visible('#main-menu'))
    g.click('[data-mode="grand_prix"]'); g.click('[data-laps="1"]'); g.wait_for_timeout(100)
    g.click('#menu-play'); g.wait_for_selector('#main-menu', state='hidden'); g.wait_for_timeout(250)
    check('mode switch: GRAND PRIX sets label, P1/4, and 1 lap',
          'GRAND PRIX' in g.inner_text('#mode-row')
          and 'P1/4' in g.inner_text('#pos-label')
          and '/1' in g.inner_text('#lap-total'),
          g.inner_text('#mode-row') + ' | ' + g.inner_text('#lap-total'))
    g.keyboard.press('p'); g.wait_for_timeout(150)
    g.click('#pause-menu'); g.wait_for_timeout(200)
    g.click('[data-mode="time_trial"]'); g.click('[data-laps="3"]'); g.wait_for_timeout(100)
    g.click('#menu-play'); g.wait_for_selector('#main-menu', state='hidden'); g.wait_for_timeout(250)
    check('mode switch: back to TIME TRIAL sets P1/1 and 3 laps',
          'TIME TRIAL' in g.inner_text('#mode-row')
          and 'P1/1' in g.inner_text('#pos-label')
          and '/3' in g.inner_text('#lap-total'),
          g.inner_text('#mode-row') + ' | ' + g.inner_text('#lap-total'))

    # touchscreen laptop: touch exists, but the primary pointer is a mouse
    # Chromium emulation reports a coarse primary pointer whenever touch is on, so stub that one query
    fine = "const m = matchMedia.bind(window); window.matchMedia = (q) => q === '(pointer: coarse)' ? m('not all') : m(q)"
    g = page(init=fine, viewport={'width': 1200, 'height': 700}, has_touch=True)
    check('hybrid: keyboard layout at start', g.locator('#t-throttle').count() == 0 and g.is_visible('#help') and g.is_visible('#debug'),
          g.evaluate("[matchMedia('(pointer: coarse)').matches, matchMedia('(any-pointer: coarse)').matches]"))
    g.touchscreen.tap(600, 300); g.wait_for_timeout(300)
    check('hybrid: first touch shows controls, help stays', g.is_visible('#t-throttle') and g.is_visible('#help'))
    g.keyboard.down('w'); expect(g, 'hybrid: keyboard drives after touch', lambda s: s['speed'] > 10)
    check('hybrid: driving key restores desktop layout', g.locator('#t-throttle').count() == 0 and g.is_visible('#debug'))
    g.keyboard.up('w')

    for name, w, h in (('portrait', 390, 844), ('landscape', 844, 390), ('small', 320, 568)):
        g = page(viewport={'width': w, 'height': h}, has_touch=True, is_mobile=True)
        touch = touchpad(g)
        check(f'{name}: controls shown, keyboard help hidden', g.is_visible('#t-throttle') and not g.is_visible('#help'))
        gas, brake = (2, *mid(g, '#t-throttle')), (3, *mid(g, '#t-brake'))
        x, y = w * 0.2, h * 0.75
        touch('touchStart', (1, x, y)); touch('touchStart', (1, x, y), gas)
        touch('touchMove', (1, x + 36, y), gas)
        expect(g, f'{name}: half stick is analog, with gas', lambda s: 0.25 < s['steer'] < 0.65 and s['thr'] == 100)
        touch('touchMove', (1, x + 90, y), gas); expect(g, f'{name}: full right', lambda s: s['steer'] == 1)
        touch('touchMove', (1, x - 90, y), gas); expect(g, f'{name}: full left', lambda s: s['steer'] == -1)
        touch('touchEnd'); expect(g, f'{name}: release neutralises', lambda s: s['steer'] == 0 and s['thr'] == 0)
        touch('touchStart', brake); expect(g, f'{name}: brake pressed', lambda s: s['brk'] == 100)
        touch('touchEnd'); expect(g, f'{name}: brake released', lambda s: s['brk'] == 0)
        touch('touchStart', (1, x, y)); touch('touchStart', (1, x, y), gas); touch('touchMove', (1, x + 90, y), gas)
        expect(g, f'{name}: held again', lambda s: s['steer'] == 1 and s['thr'] == 100)
        touch('touchEnd', gas); expect(g, f'{name}: lifting gas keeps the stick held', lambda s: s['thr'] == 0 and s['steer'] == 1)
        touch('touchMove', (1, x + 90, y), gas); touch('touchStart', (1, x + 90, y), gas)
        touch('touchCancel'); expect(g, f'{name}: cancel neutralises', lambda s: s['steer'] == 0 and s['thr'] == 0)
        # focus lost mid-press with no touch-end, then use the stick again
        touch('touchStart', (1, x, y)); touch('touchMove', (1, x + 90, y)); expect(g, f'{name}: stick held', lambda s: s['steer'] == 1)
        g.evaluate("window.dispatchEvent(new Event('blur'))"); expect(g, f'{name}: blur neutralises', lambda s: s['steer'] == 0)
        touch('touchEnd'); touch('touchStart', (5, x, y)); touch('touchMove', (5, x - 90, y))
        expect(g, f'{name}: stick works after blur', lambda s: s['steer'] == -1)
        touch('touchEnd')
        g.touchscreen.tap(*mid(g, '#t-reset')); g.wait_for_timeout(800)  # earlier turns can leave the car nosed into a wall
        touch('touchStart', gas); expect(g, f'{name}: moving before reset', lambda s: s['speed'] > 40); touch('touchEnd')
        g.touchscreen.tap(*mid(g, '#t-reset'))
        # short timeout: coasting alone cannot stop the car this fast
        expect(g, f'{name}: reset', lambda s: s['speed'] == 0, timeout=2)

    # Scrolling: make the page scrollable, prove a swipe can scroll it, then swipe the controls
    g = page(viewport={'width': 390, 'height': 844}, has_touch=True, is_mobile=True)
    touch = touchpad(g)
    def swipe(x, y):
        touch('touchStart', (1, x, y))
        for i in range(1, 11): touch('touchMove', (1, x, y - i * 25)); g.wait_for_timeout(16)
        touch('touchEnd'); g.wait_for_timeout(600)
        return g.evaluate('scrollY')
    g.evaluate("""() => { for (const e of [document.documentElement, document.body]) { e.style.overflow = 'auto'; e.style.height = 'auto' }
      const d = document.createElement('div'); d.id = 'probe'; d.style.cssText = 'height:3000px'; document.body.append(d) }""")
    g.evaluate("""() => { const c = document.createElement('div'); c.id = 'cover'
      c.style.cssText = 'position:fixed;inset:0;z-index:99'; document.body.append(c) }""")
    moved = swipe(200, 500)
    check('scroll probe: an unprotected swipe does scroll', moved > 0, moved)
    g.evaluate("() => { document.getElementById('cover').remove(); scrollTo(0, 0) }")
    g.wait_for_timeout(300)
    for label, point in (('stick', (80, 650)), ('gas', mid(g, '#t-throttle')), ('brake', mid(g, '#t-brake')), ('canvas', (200, 400))):
        y = swipe(*point)
        check(f'no scroll when swiping {label}', y == 0, y)
        g.evaluate('scrollTo(0, 0)')
    check('no console errors or warnings', not errors, errors[:5])
    if active_context is not None:
        active_context.close()
        active_context = None

server = subprocess.Popen(['node', str(ROOT / 'node_modules/vite/bin/vite.js'), 'preview', '--port', '4319', '--strictPort'], cwd=ROOT, stdout=subprocess.DEVNULL)
try:
    for _ in range(50):
        try: urllib.request.urlopen(URL); break
        except OSError: time.sleep(0.2)
    with sync_playwright() as p:
        b = p.chromium.launch(args=['--use-gl=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist'])
        run(b); b.close()
finally:
    server.terminate()
print(f'{sum(results)}/{len(results)} browser checks passed')
sys.exit(0 if all(results) else 1)
