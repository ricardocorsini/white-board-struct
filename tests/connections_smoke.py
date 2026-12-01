"""Portas, reconexão, cancelamento e arquivo portátil com mouse/teclado/toque."""
from pathlib import Path
from playwright.sync_api import expect
from png_smoke import wbs_file
from scenes_smoke import open_file, button
from presentation_annotations_smoke import export_board

def fixture():
    items=[dict(id=id,kind='shape',shape=shape,x=x,y=y,w=120,h=80,label=id,color='#394ad0')
           for id,shape,x,y in [('a','decision',-300,-140),('b','process',80,60),('c','terminal',280,-140)]]
    return wbs_file(dict(format='WhiteboardStruct',version=1,camera=dict(x=0,y=0,zoom=1),
        board=dict(id='ports',title='Portas',created='2026-12-01T00:00:00Z',grid=False,items=items,assets={})))

def enable(page):
    button(page,'Fluxograma').click()
    button(page,'Conectar').click()

def port(page,id,side):return page.locator(f'[data-connection-port="{id}:{side}"]')
def center(locator):
    b=locator.bounding_box();return (b['x']+b['width']/2,b['y']+b['height']/2)
def line(page,output,name):
    return next(i for i in export_board(page,output/name)['board']['items'] if i['kind']=='edge')

def check_connections(browser,url,output):
    with browser.new_context(viewport=dict(width=1280,height=950),accept_downloads=True) as context:
        page=context.new_page();errors=[];page.on('pageerror',lambda e:errors.append(str(e)))
        open_file(page,url,fixture());enable(page)
        port(page,'a','south').focus();port(page,'a','south').press('Enter')
        port(page,'b','west').focus();port(page,'b','west').press('Enter')
        expect(page.locator('[data-kind=edge]')).to_have_count(1)
        # Two-step creation can be cancelled without changing the existing selection/edge.
        port(page,'a','east').click();port(page,'a','east').press('Escape')
        expect(page.locator('.drawing [data-item=a]')).to_be_focused()
        expect(page.locator('[data-kind=edge]')).to_have_count(1)
        expect(page.locator('[data-selection-box]')).to_have_attribute('data-selection-box','1')
        button(page,'Selecionar').click()
        e=line(page,output,'portas.wbs');assert e['fromPort']=='south' and e['toPort']=='west'
        # Drag endpoint to the top port of another shape, then undo.
        start=center(page.locator('[data-reconnect=to]'))
        page.mouse.move(*start);page.mouse.down();page.mouse.move(start[0]+15,start[1]+10,steps=3)
        dest=center(port(page,'c','north'));page.mouse.move(*dest,steps=10)
        expect(page.locator('[data-connection-target=c]')).to_be_visible();page.mouse.up()
        e=line(page,output,'reconectado.wbs');assert e['to']=='c' and e['toPort']=='north'
        page.get_by_test_id('canvas').press('Control+z')
        assert line(page,output,'desfeito.wbs')['to']=='b'
        page.mouse.click(*center(page.locator('.drawing [data-kind=edge] path').first))
        # The automatic target at the centre gets the same valid-target feedback.
        start=center(page.locator('[data-reconnect=to]'));page.mouse.move(*start);page.mouse.down()
        page.mouse.move(*center(page.locator('.drawing [data-item=c]')),steps=10)
        expect(page.locator('[data-connection-target=c]')).to_be_visible();page.mouse.up()
        automatic=line(page,output,'automatico.wbs');assert automatic['to']=='c' and automatic['toPort']=='auto'
        page.get_by_test_id('canvas').press('Control+z')
        page.mouse.click(*center(page.locator('.drawing [data-kind=edge] path').first))
        # Dropping in empty space or pressing Escape restores the original edge.
        for escape in [False,True]:
            start=center(page.locator('[data-reconnect=to]'));page.mouse.move(*start);page.mouse.down()
            page.mouse.move(900,520,steps=8)
            if escape:page.keyboard.press('Escape')
            page.mouse.up()
            assert line(page,output,f'cancelado-{escape}.wbs')['to']=='b'
        # Keyboard-only alternative to dragging; anchor follows moved/resized nodes.
        page.get_by_label('Forma de destino',exact=True).select_option('c')
        page.get_by_label('Porta de destino',exact=True).select_option('east')
        e=line(page,output,'teclado.wbs');assert e['to']=='c' and e['toPort']=='east'
        before_path=page.locator('.drawing [data-kind=edge] path').first.get_attribute('d')
        card=page.locator('.drawing [data-item=c]');start=center(card)
        page.mouse.move(*start);page.mouse.down();page.mouse.move(start[0]-40,start[1]+45,steps=8);page.mouse.up()
        saved=output/'movido.wbs';manifest=export_board(page,saved)
        assert next(i for i in manifest['board']['items'] if i['id']=='c')['x']!=280
        after_path=page.locator('.drawing [data-kind=edge] path').first.get_attribute('d')
        assert after_path!=before_path
        with browser.new_context(viewport=dict(width=1280,height=950)) as other:
            reopened=other.new_page();open_file(reopened,url,str(saved))
            expect(reopened.locator('[data-kind=edge]')).to_have_count(1)
            expect(reopened.locator('.drawing [data-kind=edge] path').first).to_have_attribute('d',after_path)
            button(reopened,'Selecionar').click()
            reopened.locator('.drawing [data-item=c]').click();reopened.keyboard.press('Delete')
            expect(reopened.locator('[data-kind=edge]')).to_have_count(0)
            reopened.keyboard.press('Control+z');expect(reopened.locator('[data-kind=edge]')).to_have_count(1)
        assert not errors,errors

    with browser.new_context(viewport=dict(width=1000,height=900),has_touch=True,accept_downloads=True) as context:
        page=context.new_page();open_file(page,url,fixture());enable(page)
        port(page,'a','east').tap();port(page,'b','north').tap()
        expect(page.locator('[data-kind=edge]')).to_have_count(1)
        e=line(page,output,'toque.wbs');assert e['fromPort']=='east' and e['toPort']=='north'
