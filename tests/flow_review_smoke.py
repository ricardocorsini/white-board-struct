"""Revisão não destrutiva, navegação por ID, edição ao vivo e entradas/finais."""
from playwright.sync_api import expect
from png_smoke import wbs_file
from scenes_smoke import open_file,button
from presentation_annotations_smoke import export_board

def fixture():
    nodes=[('a','terminal',-1200,0,'Início'),('b','decision',-800,0,'Conferir'),('c','process',-400,0,'Calcular'),('d','process',-800,300,'Rever dados'),('e','terminal',-400,300,'Fim'),('i','process',2000,900,'Isolada')]
    items=[dict(id=id,kind='shape',shape=kind,x=x,y=y,w=150,h=90,label=label,color='#394ad0') for id,kind,x,y,label in nodes]
    items += [dict(id=id,kind='edge',**{'from':fr,'to':to},color='#394ad0',route='orthogonal',**({'label':label} if label else {})) for id,fr,to,label in [('ab','a','b',''),('bc','b','c','Sim'),('bd','b','d',''),('cb','c','b','Rever'),('de','d','e','')]]
    return wbs_file(dict(format='WhiteboardStruct',version=13,camera=dict(x=8000,y=8000,zoom=.5),board=dict(id='review-test',title='Conferir caminhos',created='2026-12-01T00:00:00Z',grid=False,items=items)))

def check_flow_review(browser,url,output):
    with browser.new_context(viewport=dict(width=1280,height=1000),accept_downloads=True) as context:
        page=context.new_page();errors=[];page.on('pageerror',lambda e:errors.append(str(e)))
        open_file(page,url,fixture());before=export_board(page,output/'revisao-original.wbs')['board'];drawing=page.get_by_test_id('canvas')
        button(page,'Revisar fluxo').focus();page.keyboard.press('Enter');panel=page.get_by_role('region',name='Revisar fluxo',exact=True)
        expect(panel.get_by_label('Alcance da revisão')).to_be_focused();expect(panel.locator('[data-flow-finding]')).to_have_count(2)
        isolated=panel.locator('[data-flow-finding="isolated:i"]');expect(isolated).to_be_visible();expect(panel.locator('[data-flow-finding^="cycle-without-exit"]')).to_have_count(0)
        assert export_board(page,output/'revisao-sem-editar.wbs')['board']==before
        transform=page.locator('.drawing > g').first.get_attribute('transform');isolated.locator('button').first.click();assert page.locator('.drawing > g').first.get_attribute('transform')!=transform
        missing=panel.locator('[data-flow-finding="missing-condition:bd"]');missing.locator('button').last.click()
        expect(missing).to_have_count(0);button(panel,'Restaurar sugestões').click();expect(missing).to_be_visible()
        missing.locator('button').first.click();label=page.get_by_label('Rótulo da conexão',exact=True);label.fill('Não');label.press('Enter');expect(missing).to_have_count(0)
        drawing.focus();drawing.press('Control+z');expect(missing).to_be_visible();drawing.press('Control+y');expect(missing).to_have_count(0)
        panel.locator('summary').click();panel.get_by_label('Entradas do fluxo').select_option(['c']);panel.get_by_label('Finais do fluxo').select_option(['a'])
        expect(panel.locator('[data-flow-finding="unreachable:a"]')).to_have_count(1);cycle=panel.locator('[data-flow-finding^="cycle-without-exit"]');expect(cycle).to_have_count(1)
        page.screenshot(path=output/'revisar-fluxo.png',full_page=True)
        button(page,'Fluxograma').click();button(page,'Conectar').click()
        source=page.locator('[data-connection-port="b:west"]');source.focus();source.press('Enter')
        destination=page.locator('[data-connection-port="a:east"]');destination.focus();destination.press('Enter');expect(cycle).to_have_count(0)
        expect(panel.locator('[data-flow-finding^="missing-condition"]')).to_have_count(1)
        button(page,'Selecionar').click();panel.get_by_label('Alcance da revisão').focus();panel.get_by_label('Alcance da revisão').press('Escape')
        expect(panel).not_to_be_visible();expect(drawing).to_be_focused()
        after=export_board(page,output/'revisao-ajustada.wbs')['board'];assert len(after['items'])==len(before['items'])+1
        for item in before['items']:
            next_item=next(i for i in after['items'] if i['id']==item['id'])
            assert next_item==({**item,'label':'Não'} if item['id']=='bd' else item)
        drawing.focus();drawing.press('Escape');button(page,'Revisar fluxo').click();panel.get_by_label('Alcance da revisão').select_option('selection');expect(panel.get_by_text('Não há etapas no alcance escolhido.',exact=True)).to_be_visible()
        panel.get_by_label('Alcance da revisão').select_option('all');page.set_viewport_size(dict(width=390,height=844));assert page.evaluate('document.documentElement.scrollWidth===innerWidth');page.screenshot(path=output/'revisar-fluxo-mobile.png',full_page=True)
        button(panel,'Fechar revisão do fluxo').click();assert not errors,errors
