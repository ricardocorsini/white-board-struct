"""Prévia e aplicação estável de fluxo cíclico em dois sentidos, com escopo e undo."""
from playwright.sync_api import expect
from png_smoke import wbs_file
from scenes_smoke import open_file,button
from presentation_annotations_smoke import export_board

def fixture():
    items=[dict(id=id,kind='shape',shape='decision' if id=='b' else 'terminal' if id in ['a','h'] else 'process',x=-300+n%3*30,y=-200+n%2*30,w=160,h=90,label={'a':'Início','b':'Conferir?','c':'Calcular','d':'Rever dados','e':'Reunir','f':'Validar','g':'Concluir?','h':'Fim','i':'Outro início','j':'Outro fim','k':'Isolada'}[id],color='#394ad0',**({'locked':True} if id=='c' else {})) for n,id in enumerate('abcdefghijk')]
    pairs=[('a','b'),('b','c'),('b','d'),('c','e'),('d','e'),('e','f'),('f','g'),('g','c'),('g','h'),('i','j')]
    items += [dict(id=f'edge{n}',kind='edge',**{'from':fr,'to':to},color='#394ad0',route='orthogonal',**({'label':'Sim' if to=='c' else 'Não'} if fr=='b' else {})) for n,(fr,to) in enumerate(pairs)]
    items.append(dict(id='note',kind='note',x=900,y=100,w=180,size=24,paper='yellow',text='Não mover',ink=[]))
    return wbs_file(dict(format='WhiteboardStruct',version=13,camera=dict(x=8000,y=8000,zoom=.4),board=dict(id='layout-test',title='Organizar processos',created='2026-12-01T00:00:00Z',grid=False,items=items)))

def check_flow_layout(browser,url,output):
    with browser.new_context(viewport=dict(width=1280,height=1000),accept_downloads=True) as context:
        page=context.new_page();errors=[];page.on('pageerror',lambda e:errors.append(str(e)))
        open_file(page,url,fixture());before=export_board(page,output/'layout-original.wbs')['board']
        button(page,'Organizar fluxo').focus();page.keyboard.press('Enter');dialog=page.get_by_role('dialog',name='Organizar fluxo',exact=True)
        expect(dialog.get_by_role('img',name='Prévia da organização')).to_be_visible();expect(dialog.get_by_text('11 etapas',exact=False)).to_be_visible()
        dialog.get_by_label('Ampliação da prévia').select_option('4');assert dialog.get_by_role('img',name='Prévia da organização').locator('text').first.bounding_box()['height']>7
        page.screenshot(path=output/'organizar-fluxo-detalhe.png',full_page=True)
        button(dialog,'Cancelar').click();assert export_board(page,output/'layout-cancelado.wbs')['board']==before
        button(page,'Organizar fluxo').click();page.screenshot(path=output/'organizar-fluxo.png',full_page=True);button(dialog,'Aplicar organização').click()
        down=export_board(page,output/'fluxo-vertical.wbs')['board'];assert down!=before
        for id in ['note','c']:assert next(i for i in down['items'] if i['id']==id)==next(i for i in before['items'] if i['id']==id)
        button(page,'Organizar fluxo').click();button(dialog,'Aplicar organização').click();assert export_board(page,output/'layout-estavel.wbs')['board']==down
        drawing=page.get_by_test_id('canvas');drawing.focus();drawing.press('Control+z');assert export_board(page,output/'layout-desfeito.wbs')['board']==before
        drawing.focus();drawing.press('Control+y');assert export_board(page,output/'layout-refeito.wbs')['board']==down
        button(page,'Organizar fluxo').click();dialog.get_by_label('Orientação').select_option('right');dialog.get_by_label('Preservar ajustes de dobra existentes').uncheck();button(dialog,'Aplicar organização').click()
        right=export_board(page,output/'fluxo-horizontal.wbs')['board'];assert right!=down
        assert [i['id'] for i in right['items']]==[i['id'] for i in before['items']]
        # Only the selected pair moves; external shapes and note remain intact.
        drawing.focus();drawing.press('Escape');button(page,'Selecionar').click();page.locator('.drawing [data-item=a]').click();page.locator('.drawing [data-item=b]').click(modifiers=['Shift'])
        button(page,'Organizar fluxo').click();expect(dialog.get_by_label('Alcance do fluxo')).to_have_value('selection');expect(dialog.get_by_text('2 etapas',exact=False)).to_be_visible();dialog.get_by_label('Orientação').select_option('down');button(dialog,'Aplicar organização').click()
        selected=export_board(page,output/'fluxo-selecao.wbs')['board']
        for original in right['items']:
            if original['kind'] not in ['shape','note'] or original['id'] in ['a','b']:continue
            assert next(i for i in selected['items'] if i['id']==original['id'])==original
        page.set_viewport_size(dict(width=900,height=900));expect(page.get_by_label('Título do quadro')).to_be_visible();assert page.get_by_label('Título do quadro').bounding_box()['width']>100
        page.set_viewport_size(dict(width=390,height=844));button(page,'Organizar fluxo').click();assert page.evaluate('document.documentElement.scrollWidth===innerWidth');page.screenshot(path=output/'organizar-fluxo-mobile.png',full_page=True)
        button(dialog,'Cancelar').click();assert not errors,errors
