"""Caminhos mistos, rótulo editável, curva de mão dupla, reconexão e PNG."""
from playwright.sync_api import expect
from connections_smoke import center
from png_smoke import wbs_file, open_export
from scenes_smoke import open_file, button
from presentation_annotations_smoke import export_board

def fixture():
    items=[dict(id=id,kind='shape',shape=kind,x=x,y=y,w=120,h=80,label=id,color='#394ad0')
        for id,kind,x,y in [('a','decision',-300,-140),('b','process',160,-140),('c','terminal',160,160)]]
    for id,to,label,port in [('sim','b','Sim','east'),('nao','c','Não','south')]:
        items.append(dict(id=id,kind='edge',**{'from':'a','to':to},fromPort=port,toPort='west',route='orthogonal',label=label,color='#394ad0'))
    items.append(dict(id='antiga',kind='edge',**{'from':'b','to':'c'},color='#394ad0'))
    return wbs_file(dict(format='WhiteboardStruct',version=12,camera=dict(x=0,y=0,zoom=1),
        board=dict(id='paths',title='Decisões',created='2026-12-01T00:00:00Z',grid=False,items=items,assets={})))

def click_path(page,id,t=.35):
    p=page.locator(f'.drawing [data-item="{id}"] [data-edge-hit]')
    x,y=p.evaluate('''(e,t)=>{const p=e.getPointAtLength(e.getTotalLength()*t).matrixTransform(e.getScreenCTM());return [p.x,p.y];}''',t)
    page.mouse.click(x,y)

def check_edge_styles(browser,url,output):
    with browser.new_context(viewport=dict(width=1280,height=1000),accept_downloads=True) as context:
        page=context.new_page();errors=[];page.on('pageerror',lambda e:errors.append(str(e)))
        open_file(page,url,fixture());button(page,'Selecionar').click()
        expect(page.locator('[data-edge-label]')).to_have_count(2)
        click_path(page,'sim');expect(page.get_by_label('Rótulo da conexão',exact=True)).to_have_value('Sim')
        page.get_by_role('img',name='Rótulo da conexão: Sim',exact=True).dblclick()
        label=page.get_by_label('Rótulo da conexão',exact=True);expect(label).to_be_focused()
        label.fill('');label.press('Enter');expect(page.locator('[data-item=sim] [data-edge-label]')).to_have_count(0)
        expect(page.locator('.drawing [data-kind=edge]')).to_have_count(3)
        page.get_by_test_id('canvas').press('Control+z')
        page.get_by_role('img',name='Rótulo da conexão: Sim',exact=True).click()
        page.get_by_label('Caminho da conexão',exact=True).select_option('curve')
        page.get_by_label('Ponta inicial',exact=True).select_option('arrow')
        page.get_by_label('Ponta final',exact=True).select_option('arrow')
        page.get_by_label('Traço da conexão',exact=True).select_option('dotted')
        label=page.get_by_label('Rótulo da conexão',exact=True);label.fill('retroalimenta');label.press('Enter')
        curve=page.locator('.drawing [data-item=sim] [data-edge-path]')
        before=curve.get_attribute('d');start=center(page.locator('[data-edge-bend]'))
        page.mouse.move(*start);page.mouse.down();page.mouse.move(start[0]+30,start[1]-75,steps=10);page.mouse.up()
        after=curve.get_attribute('d');assert after!=before and 'Q' in after
        page.get_by_test_id('canvas').press('Control+z');expect(curve).to_have_attribute('d',before)
        page.get_by_test_id('canvas').press('Control+Shift+z');expect(curve).to_have_attribute('d',after)
        click_path(page,'sim',.4)
        expect(page.get_by_label('Rótulo da conexão',exact=True)).to_have_value('retroalimenta')
        page.get_by_label('Forma de destino',exact=True).select_option('c')
        expect(page.locator('.drawing [data-item=sim] [data-edge-tip]')).to_have_count(2)
        expect(curve).to_have_attribute('stroke-dasharray','1 7')
        saved=output/'caminhos.wbs';manifest=export_board(page,saved)
        e=next(i for i in manifest['board']['items'] if i['id']=='sim')
        assert e['to']=='c' and e['label']=='retroalimenta' and e['startTip']=='arrow' and e['dash']=='dotted' and e.get('bend')
        path=curve.get_attribute('d');old_path=page.locator('.drawing [data-item=antiga] path').first.get_attribute('d')
        export=open_export(page)
        with page.expect_download() as download:export.get_by_role('button',name='Salvar PNG',exact=True).click()
        image=output/'caminhos.png';download.value.save_as(image);assert image.stat().st_size>1000
        page.screenshot(path=str(output/'caminhos-qa.png'))
        with browser.new_context(viewport=dict(width=1280,height=1000)) as other:
            reopened=other.new_page();open_file(reopened,url,str(saved))
            expect(reopened.locator('.drawing [data-item=sim] [data-edge-path]')).to_have_attribute('d',path)
            expect(reopened.locator('.drawing [data-item=antiga] path').first).to_have_attribute('d',old_path)
            expect(reopened.locator('.drawing [data-item=sim] [data-edge-tip]')).to_have_count(2)
            expect(reopened.get_by_role('img',name='Rótulo da conexão: retroalimenta',exact=True)).to_be_visible()
        assert not errors,errors
