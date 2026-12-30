"""Whole journey in a real browser against a fake GitHub in memory.

    npm run build && npx vite preview --port 4175 &
    python3 scripts/e2e.py [folder for screenshots]
"""
import base64
import hashlib
import json
import os
import re
import struct
import sys
import tempfile
from pathlib import Path

from playwright.sync_api import expect, sync_playwright

OWNER, REPO = os.environ.get('GITHUB_REPOSITORY', 'rgbarco99/stock').split('/')
AUTH = 'auth.json' if OWNER == 'rgbarco99' else f'auth-{OWNER.lower()}.json'
BASE = f'http://localhost:4175/{REPO}/'
PASSWORD, NEW_PASSWORD = 'doce cajas de sobra', 'otra contraseña distinta'
SHOTS = Path(sys.argv[1]) if len(sys.argv) > 1 else None


class FakeGitHub:
    def __init__(self):
        self.mFiles, self.aCommits = {}, []
        self.bPrivate = False
        self.bLate = False  # Pages has not published the access file
        self.bLimited = False  # GitHub does not answer without a token

    def handle(self, oRoute):
        oRequest = oRoute.request
        oHeaders = {'access-control-allow-origin': '*', 'access-control-allow-headers': '*', 'access-control-allow-methods': '*', 'access-control-expose-headers': 'etag'}
        answer = lambda iStatus, oBody=None, **mMore: oRoute.fulfill(status=iStatus, headers={**oHeaders, **mMore}, body='' if oBody is None else json.dumps(oBody))
        if oRequest.method == 'OPTIONS':
            return answer(204)
        # Anyone can read the public repository
        bPublic = oRequest.method == 'GET' and f'/{REPO}/contents/' in oRequest.url and 'authorization' not in oRequest.headers
        if bPublic and self.bLimited:
            return answer(403, {'message': 'API rate limit exceeded'})
        if not bPublic and oRequest.headers.get('authorization') != 'Bearer github_pat_prueba':
            return answer(401, {'message': 'Bad credentials'})
        sPath = oRequest.url.split(f'/repos/{OWNER}/')[1].split('?')[0]
        if '/contents/' not in sPath:
            return answer(200, {'permissions': {'push': True}, 'private': self.bPrivate and sPath.endswith('-data')})
        oFile = self.mFiles.get(sPath)
        if oRequest.method == 'GET':
            if not oFile:
                return answer(404, {'message': 'Not Found'})
            if 'raw' in oRequest.headers.get('accept', ''):
                return oRoute.fulfill(status=200, headers=oHeaders, body=oFile['bytes'])
            if oRequest.headers.get('if-none-match') == oFile['sha']:
                return answer(304)
            return answer(200, {'content': base64.b64encode(oFile['bytes']).decode(), 'sha': oFile['sha']}, etag=oFile['sha'])
        oBody = json.loads(oRequest.post_data)
        if (oFile or {}).get('sha') != oBody.get('sha'):
            self.aCommits.append('409')
            return answer(422 if oFile and not oBody.get('sha') else 409, {'message': 'does not match'})
        aBytes = base64.b64decode(oBody['content'])
        self.mFiles[sPath] = {'bytes': aBytes, 'sha': hashlib.sha1(aBytes + str(len(self.aCommits)).encode()).hexdigest()}
        self.aCommits.append(oBody['message'])
        answer(200, {'content': {'sha': self.mFiles[sPath]['sha']}})


def device(oBrowser, oGitHub, **mOptions):
    oContext = oBrowser.new_context(**{'viewport': {'width': 390, 'height': 844}, 'has_touch': True, 'is_mobile': True, 'device_scale_factor': 2, 'locale': 'es-ES', 'service_workers': 'block', 'permissions': ['clipboard-read', 'clipboard-write'], **mOptions})
    oPage = oContext.new_page()
    oPage.aErrors = []
    oPage.on('pageerror', lambda oError: oPage.aErrors.append(str(oError)))
    oPage.on('console', lambda oMessage: oPage.aErrors.append(oMessage.text) if oMessage.type == 'error' and 'Failed to load' not in oMessage.text else None)
    oContext.route('https://api.github.com/**', oGitHub.handle)

    def auth(oRoute):
        oFile = None if oGitHub.bLate else oGitHub.mFiles.get(f'{REPO}/contents/public/config/{AUTH}')
        oRoute.fulfill(status=200 if oFile else 404, body=oFile['bytes'] if oFile else '')
    oContext.route(re.compile(rf'localhost.*/config/{re.escape(AUTH)}'), auth)
    return oContext, oPage


def shot(oPage, sName):
    if SHOTS:
        oPage.wait_for_timeout(500)
        oPage.screenshot(path=SHOTS / f'{sName}.png')


def make_photos(oBrowser, sFolder):
    """Two photos that a phone could take: one tall and one lying down."""
    oPage = oBrowser.new_page()
    aPaths = []
    for sName, iWide, iHigh, sTone in (('tall', 900, 1200, '#2f7d5b'), ('wide', 1600, 900, '#c4552d')):
        sData = oPage.evaluate('''([w, h, tone]) => { const c = document.createElement('canvas'); c.width = w; c.height = h; const p = c.getContext('2d'); p.fillStyle = tone; p.fillRect(0, 0, w, h); p.fillStyle = '#fff'; p.beginPath(); p.arc(w / 2, h / 2, 200, 0, 7); p.fill(); return c.toDataURL('image/jpeg', .9).split(',')[1] }''', [iWide, iHigh, sTone])
        aPaths.append(Path(sFolder) / f'{sName}.jpg')
        aPaths[-1].write_bytes(base64.b64decode(sData))
    oPage.close()
    return aPaths


def closed(oPage):
    expect(oPage.locator('dialog.sheet')).to_have_count(0)


def add_product(oPage, sName, sPrice, iUnits, sCost, oPhoto=None):
    oPage.get_by_role('button', name=re.compile('^Añadir (producto|el primero)$')).first.click()
    if oPhoto:
        oPage.locator('dialog input[type=file]').set_input_files(oPhoto)
        oPage.get_by_role('button', name='Usar foto').click()
        expect(oPage.get_by_role('button', name='Cambiar la foto')).to_be_visible()
    oPage.get_by_label('Nombre').fill(sName)
    oPage.get_by_label('Precio en cash').fill(sPrice)
    oPage.get_by_role('textbox', name='Unidades').fill(str(iUnits))
    oPage.get_by_label('Te costó cada una').fill(sCost)
    oPage.locator('dialog button[type=submit]').click()
    closed(oPage)


card = lambda oPage, sName: oPage.locator('.card', has=oPage.get_by_text(sName, exact=True))
sell = lambda oPage, sName: card(oPage, sName).locator('.card-sell').click()
units = lambda oPage, sName, sText: expect(card(oPage, sName).locator('.card-units')).to_have_text('Queda 1' if sText == 'Quedan 1' else sText)
tab = lambda oPage, sName: oPage.get_by_role('navigation').get_by_role('button', name=sName).click()
pay = lambda oPage, sName: oPage.locator('.pay-way', has_text=sName).click()


def fits(oPage):
    """Nothing sticks out sideways: on a phone it would take the bar at the bottom out of place."""
    assert oPage.evaluate('document.documentElement.scrollWidth <= innerWidth && innerWidth <= visualViewport.width + 1'), oPage.locator('h1').inner_text()


def balance(oPage, sBalance, sOwed=None):
    expect(oPage.locator('.balance-now .sr-only')).to_have_text(re.compile(rf'^{re.escape(sBalance)}\s€$'))
    expect(oPage.locator('.balance-now b')).to_have_class(re.compile('is-out' if sBalance[0] == '−' else 'is-in'))
    expect(oPage.locator('.balance .word')).to_have_count(1 if sOwed else 0)
    if sOwed:
        expect(oPage.locator('.balance .word')).to_have_text(re.compile(rf'^{sOwed}\s€$'))


def move(oPage, sTitle, sLabel, sAmount, sTone=None):
    """The row of a movement: its label and what it did to the balance, in its colour."""
    oRow = oPage.locator('.move', has=oPage.locator('b', has_text=re.compile(rf'^{re.escape(sTitle)}$'))).filter(has=oPage.locator('.move-amount', has_text=re.compile(rf'^{re.escape(sAmount)}'))).first
    expect(oRow.locator('.label-tag')).to_have_text(sLabel)
    if sTone:
        expect(oRow.locator('.move-amount')).to_have_class(re.compile(sTone))
    return oRow


with sync_playwright() as p, tempfile.TemporaryDirectory() as sFolder:
    oBrowser = p.chromium.launch(executable_path='/usr/bin/google-chrome', args=['--no-sandbox'])
    oGitHub = FakeGitHub()
    oTall, oWide = make_photos(oBrowser, sFolder)

    # 1. First run. It refuses a wrong token, and a data repository that anyone can read
    oPhone, oPage = device(oBrowser, oGitHub)
    oPage.goto(BASE)
    oPage.get_by_label('Contraseña, 12').fill(PASSWORD)
    oPage.get_by_label('Repítela').fill(PASSWORD)
    oPage.get_by_label('Token').fill('github_pat_mal')
    oPage.get_by_role('button', name='Empezar').click()
    expect(oPage.get_by_role('alert')).to_contain_text('no es válido')
    oPage.get_by_label('Token').fill('github_pat_prueba')
    oPage.get_by_role('button', name='Empezar').click()
    expect(oPage.get_by_role('alert')).to_contain_text(f'{REPO}-data es público')
    assert not oGitHub.mFiles
    oGitHub.bPrivate = True
    oPage.get_by_role('button', name='Empezar').click()
    sCode = oPage.locator('.access-code').inner_text()
    oPage.get_by_label('Lo he guardado').check()
    oPage.get_by_role('button', name='Entrar').click()
    expect(oPage.get_by_text('La estantería está vacía')).to_be_visible()
    shot(oPage, 'empty')

    # 2. Three products, two with photo. Nothing readable leaves the device
    add_product(oPage, 'Mango', '15', 5, '8,50', oTall)
    add_product(oPage, 'Lima', '15', 1, '8,50', oWide)
    add_product(oPage, 'Sandía', '12,50', 20, '7')
    units(oPage, 'Mango', 'Quedan 5')
    oPage.wait_for_timeout(1500)
    aPhotos = [oFile['bytes'] for sPath, oFile in oGitHub.mFiles.items() if '/photos/' in sPath]
    assert len(aPhotos) == 2 and all(aBytes[:3] != b'\xff\xd8\xff' and b'JFIF' not in aBytes for aBytes in aPhotos)
    sEverything = b''.join(oFile['bytes'] for oFile in oGitHub.mFiles.values()).decode('latin-1') + ' '.join(oGitHub.mFiles) + ' '.join(oGitHub.aCommits)
    for sSecret in ('Mango', 'Sand', 'price', PASSWORD, 'github_pat', sCode):
        assert sSecret not in sEverything, sSecret

    # 3. A sale with two taps, never more than there is, and with 2 € more by Bizum for each unit
    sell(oPage, 'Mango')
    sell(oPage, 'Mango')
    sell(oPage, 'Lima')
    sell(oPage, 'Lima')
    expect(oPage.locator('.toast')).to_contain_text('No quedan más de Lima')
    expect(oPage.locator('.pay-way', has_text='Cash').locator('.sr-only')).to_have_text(re.compile(r'^45\s€$'))
    expect(oPage.locator('.pay-way', has_text='Bizum').locator('.sr-only')).to_have_text(re.compile(r'^51\s€$'))
    oPage.get_by_label('Buscar o añadir cliente').fill('Carla')
    oPage.get_by_role('button', name='Añadir a Carla').click()
    shot(oPage, 'ticket')
    pay(oPage, 'Cash')
    expect(oPage.locator('.toast')).to_contain_text('Vendido a Carla')
    units(oPage, 'Mango', 'Quedan 3')
    expect(card(oPage, 'Mango').locator('.low')).to_have_text('3')
    units(oPage, 'Lima', 'Sin unidades')
    expect(card(oPage, 'Lima').locator('.out')).to_have_text('Agotado')
    oPage.get_by_role('button', name='Deshacer').click()
    units(oPage, 'Mango', 'Quedan 5')
    units(oPage, 'Lima', 'Quedan 1')

    # 4. The same again, one by Bizum and one that is owed: for that it needs a name
    sell(oPage, 'Mango')
    sell(oPage, 'Mango')
    sell(oPage, 'Lima')
    oPage.locator('.picker').get_by_role('button', name='Carla').click()
    pay(oPage, 'Cash')
    sell(oPage, 'Sandía')
    pay(oPage, 'Bizum')
    sell(oPage, 'Sandía')
    pay(oPage, 'Me lo debe')
    expect(oPage.get_by_role('alert')).to_have_text('Elige quién te lo debe')
    oPage.locator('.picker').get_by_role('button', name='Carla').click()
    pay(oPage, 'Me lo debe')
    units(oPage, 'Sandía', 'Quedan 18')
    tab(oPage, 'Movimientos')
    balance(oPage, '−131,50', '12,50')
    move(oPage, '2 Mango y Lima', 'Cash', '+45', 'is-in')
    move(oPage, 'Sandía', 'Bizum', '+14,50', 'is-in')
    move(oPage, 'Sandía', 'Lo debe', '12,50', 'is-none')
    expect(oPage.locator('.move', has_text='20 Sandía')).to_contain_text(re.compile(r'7\s€/ud'))
    expect(oPage.locator('.move', has_text='20 Sandía').locator('.move-amount.is-out')).to_have_text(re.compile(r'^−140\s€$'))
    oPage.get_by_role('button', name='Cobrar', exact=True).click()
    oPage.locator('.move-ways').get_by_role('button', name='Bizum').click()
    balance(oPage, '−117')
    expect(oPage.locator('.toast')).to_contain_text('14,50')

    # 5. A present: the units leave, the balance stays. The total of the shelf follows
    tab(oPage, 'Stock')
    expect(oPage.locator('.top-units')).to_contain_text('21')
    sell(oPage, 'Sandía')
    oPage.locator('.picker').get_by_role('button', name='Carla').click()
    pay(oPage, 'Regalo')
    expect(oPage.locator('.toast')).to_contain_text('Regalado a Carla: Sandía')
    units(oPage, 'Sandía', 'Quedan 17')
    expect(oPage.locator('.top-units .sr-only')).to_have_text('20')
    tab(oPage, 'Movimientos')
    balance(oPage, '−117')
    move(oPage, 'Sandía', 'Regalo', '−1 ud').locator('.move-main').click()
    expect(oPage.get_by_role('textbox', name='Unidades de Sandía')).to_have_value('1')
    expect(oPage.locator('dialog .who--chosen')).to_have_text('Carla')
    oPage.get_by_label('Nota').fill('Por su cumpleaños')
    oPage.get_by_role('button', name='Guardar').click()
    closed(oPage)
    expect(move(oPage, 'Sandía', 'Regalo', '−1 ud')).to_contain_text('Carla, Por su cumpleaños')

    # 6. A purchase by its total, and an attempt to delete units that are already sold
    oPage.get_by_role('button', name='Apuntar compra').click()
    oPage.locator('.strip-item', has_text='Lima').click()
    oPage.get_by_role('textbox', name='Unidades de Lima').fill('4')
    oPage.get_by_role('textbox', name='Unidades de Lima').press('Tab')
    oPage.get_by_label('Total').fill('30')
    expect(oPage.get_by_label('Cada una')).to_have_value('7,50')
    oPage.get_by_role('radio', name='Cash').click()
    shot(oPage, 'purchase')
    oPage.get_by_role('button', name='Apuntar', exact=True).click()
    closed(oPage)
    balance(oPage, '−147')
    shot(oPage, 'moves')
    oPage.locator('.move-main', has_text='Mango').filter(has_text='/ud').click()
    oHold = oPage.locator('dialog .hold')
    oHold.scroll_into_view_if_needed()
    oPage.wait_for_timeout(600)
    oBox = oHold.bounding_box()
    oPage.mouse.move(oBox['x'] + 30, oBox['y'] + 20)
    oPage.mouse.down()
    oPage.wait_for_timeout(1100)
    oPage.mouse.up()
    expect(oPage.get_by_role('alert')).to_contain_text('ya se han vendido')
    oPage.get_by_role('button', name='Cerrar', exact=True).click()
    closed(oPage)

    # 7. A correction, and a product that is no longer sold
    tab(oPage, 'Stock')
    units(oPage, 'Lima', 'Quedan 4')
    card(oPage, 'Mango').locator('.card-info').click()
    oPage.get_by_role('button', name='Corregir').click()
    oPage.get_by_role('textbox', name='Unidades que quedan').fill('2')
    oPage.get_by_role('textbox', name='Unidades que quedan').press('Tab')
    oPage.get_by_role('radio', name='Roto').check()
    oPage.get_by_role('button', name='Dejarlo en 2').click()
    oPage.get_by_role('button', name='Cerrar', exact=True).click()
    closed(oPage)
    units(oPage, 'Mango', 'Quedan 2')
    add_product(oPage, 'Antiguo', '10', 0, '')
    card(oPage, 'Antiguo').locator('.card-info').click()
    oPage.get_by_role('button', name='Dejar de vender').click()
    closed(oPage)
    expect(card(oPage, 'Antiguo')).to_have_count(0)
    expect(oPage.get_by_role('button', name='Retirados')).to_be_visible()

    # 8. One tap and the picture is copied, without what is retired
    oPage.get_by_role('button', name='Generar foto').click()
    expect(oPage.get_by_role('button', name='Copiada')).to_be_visible(timeout=15000)
    expect(oPage.locator('.pick')).to_have_count(3)
    shot(oPage, 'studio')
    sPng = oPage.evaluate('''async () => { const [i] = await navigator.clipboard.read(); const b = await i.getType('image/png'); let s = ''; for (const n of new Uint8Array(await b.arrayBuffer())) s += String.fromCharCode(n); return btoa(s) }''')
    aPng = base64.b64decode(sPng)
    iWidth, iHeight = struct.unpack('>II', aPng[16:24])
    assert aPng[:4] == b'\x89PNG' and iWidth > 1000 and iHeight > 700, (iWidth, iHeight)
    if SHOTS:
        (SHOTS / 'clipboard.png').write_bytes(aPng)
    oPage.locator('.pick').first.click()
    expect(oPage.get_by_text('Salen 2 de 3')).to_be_visible()
    expect(oPage.get_by_role('button', name='Copiar foto')).to_be_visible()
    oPage.get_by_role('switch', name='Precio').check()
    oPage.get_by_role('button', name='Copiar foto').click()
    expect(oPage.get_by_role('button', name='Copiada')).to_be_visible(timeout=15000)
    oPage.get_by_role('button', name='Cerrar', exact=True).click()
    closed(oPage)
    oPage.wait_for_timeout(1500)

    # 9. Another device: it has the photos too. Both sell the last ones, one of them without network
    oLaptop, oDesk = device(oBrowser, oGitHub, viewport={'width': 1440, 'height': 900}, has_touch=False, is_mobile=False, device_scale_factor=1)
    oDesk.goto(BASE)
    oDesk.get_by_label('Contraseña').fill('no es esta')
    oDesk.get_by_role('button', name='Entrar').click()
    expect(oDesk.get_by_text('Esa no es la contraseña')).to_be_visible()
    oDesk.get_by_label('Contraseña').fill(PASSWORD)
    oDesk.get_by_role('button', name='Entrar').click()
    units(oDesk, 'Mango', 'Quedan 2')
    expect(oDesk.locator('.card img.is-shown')).to_have_count(2)
    oPhone.set_offline(True)
    sell(oPage, 'Mango')
    sell(oPage, 'Mango')
    pay(oPage, 'Cash')
    units(oPage, 'Mango', 'Sin unidades')
    expect(oPage.get_by_role('button', name='Sin red')).to_be_visible()
    sell(oDesk, 'Mango')
    shot(oDesk, 'desk-ticket')
    pay(oDesk, 'Bizum')
    units(oDesk, 'Mango', 'Quedan 1')
    oDesk.wait_for_timeout(1500)
    oPhone.set_offline(False)
    expect(oPage.locator('.warning')).to_contain_text('se ha vendido 1 de más', timeout=8000)
    shot(oPage, 'warning')
    oPage.wait_for_timeout(1500)
    oDesk.evaluate("window.dispatchEvent(new Event('online'))")
    expect(oDesk.locator('.warning')).to_be_visible(timeout=8000)
    oDesk.get_by_role('button', name='Revisar').click()
    oDesk.get_by_role('button', name='Corregir').click()
    oDesk.get_by_role('button', name='Dejarlo en 0').click()
    oDesk.get_by_role('button', name='Cerrar', exact=True).click()
    closed(oDesk)
    expect(oDesk.locator('.warning')).to_have_count(0)

    # 10. Two writes at once: GitHub refuses one, it is redone on top and nothing is lost
    oDesk.wait_for_timeout(1500)
    oPage.evaluate("window.dispatchEvent(new Event('online'))")
    oPage.wait_for_timeout(800)
    sell(oPage, 'Lima')
    sell(oDesk, 'Sandía')
    oPage.locator('.pay-way').first.dispatch_event('click')
    oDesk.locator('.pay-way').first.dispatch_event('click')
    oPage.wait_for_timeout(3500)
    for oEach in (oPage, oDesk):
        oEach.evaluate("window.dispatchEvent(new Event('online'))")
    units(oDesk, 'Lima', 'Quedan 3')
    units(oPage, 'Sandía', 'Quedan 16')

    # 11. The customer and the figures
    tab(oDesk, 'Clientes')
    oDesk.locator('.person', has_text='Carla').click()
    expect(oDesk.locator('.facts')).to_contain_text('4 unidades')
    shot(oDesk, 'desk-customer')
    oDesk.keyboard.press('Escape')
    closed(oDesk)
    tab(oDesk, 'Estadísticas')
    expect(oDesk.locator('.legend', has_text='Bizum').first).to_be_visible()
    shot(oDesk, 'desk-stats')

    # 12. A copy goes out and comes back without repeating anything
    oDesk.get_by_role('button', name='Ajustes').click()
    with oDesk.expect_download() as oDownload:
        oDesk.get_by_role('button', name='Descargar copia').click()
    oCopy = json.loads(Path(oDownload.value.path()).read_text())
    assert len(oCopy['products']) == 4 and len(oCopy['photos']) == 2
    iMoves = len(oCopy['movements'])
    # and a file to try, that is taken away afterwards
    oTrial = {'app': 'stock', 'products': {'n1': {'name': 'De prueba', 'price': 1500, 'origin': 'notion', 'createdAt': '2025-09-08T10:00:00.000Z'}}, 'movements': {'n2': {'kind': 'purchase', 'at': '2025-09-08T10:00:00.000Z', 'origin': 'notion', 'lines': [{'product': 'n1', 'units': 3, 'price': 850}]}}}
    for sName, oData in (('copia', oCopy), ('prueba', oTrial)):
        (Path(sFolder) / f'{sName}.json').write_text(json.dumps(oData))
        if not oDesk.locator('dialog').count():
            oDesk.get_by_role('button', name='Ajustes').click()
        oDesk.locator('dialog input[type=file]').set_input_files(Path(sFolder) / f'{sName}.json')
        closed(oDesk)
    tab(oDesk, 'Stock')
    units(oDesk, 'De prueba', 'Quedan 3')
    units(oDesk, 'Lima', 'Quedan 3')
    oDesk.get_by_role('button', name='Ajustes').click()
    oDesk.wait_for_timeout(600)
    oDesk.get_by_role('button', name='Quitar lo de Notion').focus()
    oDesk.keyboard.down('Enter')
    oDesk.wait_for_timeout(1100)
    oDesk.keyboard.up('Enter')
    expect(oDesk.get_by_text('Datos de prueba')).to_have_count(0)
    oDesk.keyboard.press('Escape')
    closed(oDesk)
    expect(card(oDesk, 'De prueba')).to_have_count(0)
    units(oDesk, 'Mango', 'Sin unidades')

    # 13. Remembered device: straight in, even without network. Then the forgotten password, with the code
    oDesk.wait_for_timeout(1500)
    oDesk.reload()
    units(oDesk, 'Lima', 'Quedan 3')
    oThird, oOther = device(oBrowser, oGitHub, color_scheme='dark')
    oOther.goto(BASE)
    oOther.get_by_role('button', name='He olvidado').click()
    oOther.get_by_label('Código').fill(sCode.lower())
    oOther.get_by_label('Contraseña nueva').fill(NEW_PASSWORD)
    oOther.get_by_label('Repítela').fill(NEW_PASSWORD)
    oOther.get_by_role('button', name='Cambiar contraseña').click()
    units(oOther, 'Lima', 'Quedan 3')
    shot(oOther, 'dark')
    for sTab in ('Movimientos', 'Clientes', 'Estadísticas', 'Stock'):
        tab(oOther, sTab)
        fits(oOther)
        if sTab == 'Estadísticas':
            oOther.get_by_role('radio', name='Todo').click()
            fits(oOther)

    # 14. Pages without the access file: a new device goes in all the same, and nobody is asked to start again
    oGitHub.bLate = True
    sBefore = oGitHub.mFiles[f'{REPO}/contents/public/config/{AUTH}']['sha']
    oFourth, oLate = device(oBrowser, oGitHub)
    oLate.goto(BASE)
    oLate.get_by_label('Contraseña').fill(NEW_PASSWORD)
    oLate.get_by_role('button', name='Entrar').click()
    units(oLate, 'Lima', 'Quedan 3')
    oGitHub.bLimited = True
    oFifth, oLost = device(oBrowser, oGitHub)
    oLost.goto(BASE)
    expect(oLost.get_by_role('button', name='Entrar')).to_be_visible()
    expect(oLost.get_by_text('Primera vez')).to_have_count(0)
    assert oGitHub.mFiles[f'{REPO}/contents/public/config/{AUTH}']['sha'] == sBefore

    # 15. Two devices asking for the first password at once: the second one cannot replace the key of the first
    oFresh = FakeGitHub()
    oFresh.bPrivate = True
    aFirst = [device(oBrowser, oFresh)[1] for _ in range(2)]
    for oEach in aFirst:
        oEach.goto(BASE)
        oEach.get_by_label('Contraseña, 12').fill(PASSWORD)
        oEach.get_by_label('Repítela').fill(PASSWORD)
        oEach.get_by_label('Token').fill('github_pat_prueba')
    aFirst[0].get_by_role('button', name='Empezar').click()
    expect(aFirst[0].locator('.access-code')).to_be_visible()
    sKept = oFresh.mFiles[f'{REPO}/contents/public/config/{AUTH}']['sha']
    aFirst[1].get_by_role('button', name='Empezar').click()
    expect(aFirst[1].get_by_role('alert')).to_contain_text('Ya habías puesto una contraseña')
    expect(aFirst[1].get_by_role('button', name='Entrar')).to_be_visible()
    assert oFresh.mFiles[f'{REPO}/contents/public/config/{AUTH}']['sha'] == sKept

    aErrors = oPage.aErrors + oDesk.aErrors + oOther.aErrors
    assert not aErrors, aErrors
    oBrowser.close()
    print('OK', len(oGitHub.aCommits), 'commits,', oGitHub.aCommits.count('409'), 'refused')
