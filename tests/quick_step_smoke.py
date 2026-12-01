"""Etapas rápidas: teclado, vazio/alvo existente e cancelamento em três zooms."""
from playwright.sync_api import expect
from connections_smoke import center
from png_smoke import wbs_file,open_export
from scenes_smoke import open_file,button
from presentation_annotations_smoke import export_board

def fixture(zoom=1,chain=False):
    items=[dict(id='start',kind='shape',shape='terminal',x=-140,y=-50,w=120,h=80,label='Início',color='#394ad0')]
    if not chain:items.append(dict(id='existing',kind='shape',shape='decision',x=140,y=50,w=120,h=80,label='Decisão existente',color='#394ad0'))
    return wbs_file(dict(format='WhiteboardStruct',version=1,camera=dict(x=220 if chain else 0,y=0,zoom=zoom),
        board=dict(id='steps',title='Etapas',created='2026-12-01T00:00:00Z',grid=False,items=items,assets={})))
def screen(page,x,y):
    return page.locator('.drawing > g').first.evaluate('(e,p)=>{const q=new DOMPoint(...p).matrixTransform(e.getScreenCTM());return [q.x,q.y];}',[x,y])
def select_start(page):button(page,'Selecionar').click();page.locator('.drawing [data-item=start]').click()
def check_quick_steps(browser,url,output):
    for zoom in [.5,1,2]:
        with browser.new_context(viewport=dict(width=1280,height=1000),accept_downloads=True) as context:
            page=context.new_page();errors=[];page.on('pageerror',lambda e:errors.append(str(e)))
            open_file(page,url,fixture(zoom));select_start(page)
            handle=page.locator('[data-quick-step=east]')
            handle.focus();handle.press('Enter')
            dialog=page.get_by_role('dialog',name='Criar próxima etapa');expect(dialog).to_be_visible()
            dialog.get_by_role('button',name='Cancelar',exact=True).click()
            expect(page.locator('.drawing [data-kind=shape]')).to_have_count(2)
            expect(page.locator('.drawing [data-kind=edge]')).to_have_count(0)
            expect(page.locator('.drawing [data-item=start]')).to_be_focused()
            start=center(handle);page.mouse.move(*start);page.mouse.down();page.mouse.move(*screen(page,80,-120),steps=10)
            expect(page.locator('[data-step-ghost]')).to_be_visible();page.mouse.up()
            dialog.get_by_role('button',name='Criar Processo',exact=True).click()
            field=page.get_by_label('Rótulo da forma',exact=True);expect(field).to_be_focused();field.press('Control+Enter')
            expect(page.locator('.drawing [data-kind=shape]')).to_have_count(3);expect(page.locator('.drawing [data-kind=edge]')).to_have_count(1)
            page.get_by_test_id('canvas').press('Control+z')
            expect(page.locator('.drawing [data-kind=shape]')).to_have_count(2);expect(page.locator('.drawing [data-kind=edge]')).to_have_count(0)
            select_start(page);start=center(handle);page.mouse.move(*start);page.mouse.down()
            page.mouse.move(*center(page.locator('.drawing [data-item=existing]')),steps=10)
            expect(page.locator('[data-step-target=existing]')).to_be_visible();page.mouse.up()
            expect(dialog).to_have_count(0);expect(page.locator('.drawing [data-kind=shape]')).to_have_count(2)
            data=export_board(page,output/f'alvo-{zoom}.wbs');edge=next(i for i in data['board']['items'] if i['kind']=='edge')
            assert edge['from']=='start' and edge['to']=='existing'
            assert not errors,errors
    with browser.new_context(viewport=dict(width=1280,height=1000),accept_downloads=True) as context:
        page=context.new_page();open_file(page,url,fixture(.5,True));select_start(page)
        for index,name in enumerate(['Entrada/Saída','Processo','Documento']):
            handle=page.locator('[data-quick-step=east]');handle.focus();handle.press('Enter')
            dialog=page.get_by_role('dialog',name='Criar próxima etapa')
            if index==0:dialog.get_by_label('Caminho da nova ligação').select_option('orthogonal')
            else:expect(dialog.get_by_label('Caminho da nova ligação')).to_have_value('orthogonal')
            dialog.get_by_role('button',name='Criar '+name,exact=True).click()
            field=page.get_by_label('Rótulo da forma',exact=True);expect(field).to_be_focused();field.press('Control+Enter')
        expect(page.locator('.drawing [data-kind=shape]')).to_have_count(4);expect(page.locator('.drawing [data-kind=edge]')).to_have_count(3)
        page.get_by_test_id('canvas').press('Control+z');expect(page.locator('.drawing [data-kind=shape]')).to_have_count(3);expect(page.locator('.drawing [data-kind=edge]')).to_have_count(2)
        page.get_by_test_id('canvas').press('Control+Shift+z')
        document=page.locator('.drawing [data-kind=shape]').last;document.dblclick()
        field=page.get_by_label('Rótulo da forma',exact=True);field.fill('Síntese');field.press('Control+Enter')
        start=center(document);page.mouse.move(*start);page.mouse.down();page.mouse.move(start[0],start[1]+35,steps=8);page.mouse.up()
        saved=output/'etapas.wbs';data=export_board(page,saved)
        assert len(data['board']['items'])==7
        assert next(i for i in data['board']['items'] if i.get('shape')=='document')['label']=='Síntese'
        assert all(i.get('route')=='orthogonal' for i in data['board']['items'] if i['kind']=='edge')
        export=open_export(page)
        with page.expect_download() as download:export.get_by_role('button',name='Salvar PNG',exact=True).click()
        download.value.save_as(output/'etapas.png');page.screenshot(path=str(output/'etapas-qa.png'))
        with browser.new_context(viewport=dict(width=1280,height=1000)) as other:
            reopened=other.new_page();open_file(reopened,url,str(saved))
            expect(reopened.locator('.drawing [data-kind=shape]')).to_have_count(4)
            expect(reopened.locator('.drawing [data-kind=edge]')).to_have_count(3)
            expect(reopened.get_by_text('Síntese',exact=True)).to_be_visible()
