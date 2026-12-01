"""Busca geral: contexto, câmera, edição/undo e tópicos temporariamente revelados."""
from playwright.sync_api import expect
from connections_smoke import center
from png_smoke import wbs_file
from scenes_smoke import open_file,button
from presentation_annotations_smoke import export_board

def fixture():
    items=[dict(id='text',kind='text',x=-1200,y=-100,text='Seção principal',size=24,color='#394ad0'),
        dict(id='note',kind='note',x=-100,y=-100,w=160,size=24,paper='yellow',text='Seção da nota',ink=[]),
        dict(id='eq',kind='equation',x=1000,y=600,w=130,h=50,size=32,color='#394ad0',source='E=mc^2'),
        dict(id='photo',kind='image',x=3000,y=-300,w=150,h=100,asset='foto',alt='Seção ilustrada')]
    for id,x,y,label,shape in [('a',-5000,-100,'Decisão Norte','decision'),('b',-4650,80,'Ação Norte','process'),('c',5000,100,'Decisão Sul','decision'),('d',5350,280,'Ação Sul','process'),('section',2000,-300,'Seção geral','document')]:
        items.append(dict(id=id,kind='shape',shape=shape,x=x,y=y,w=120,h=80,label=label,color='#394ad0'))
    for id,fr,to,label in [('yes1','a','b','Sim'),('yes2','c','d','Sim'),('section-edge','a','d','Seção transversal')]:
        items.append(dict(id=id,kind='edge',**{'from':fr,'to':to},label=label,route='orthogonal',color='#394ad0'))
    items.append(dict(id='map',kind='mind-map',x=-2500,y=500,rootId='r',topics=[dict(id='r',parentId=None,label='Mapa',collapsed=True),dict(id='t',parentId='r',label='Seção interna',side='right')]))
    data=dict(format='WhiteboardStruct',version=13,camera=dict(x=0,y=0,zoom=1),board=dict(id='search',title='Buscar',created='2026-12-01T00:00:00Z',grid=False,items=items,assets={'foto':'image/png'}))
    return wbs_file(data)

def check_board_search(browser,url,output):
    with browser.new_context(viewport=dict(width=1280,height=1000),accept_downloads=True) as context:
        page=context.new_page();errors=[];page.on('pageerror',lambda e:errors.append(str(e)))
        open_file(page,url,fixture())
        drawing=page.locator('.drawing');world=drawing.locator(':scope > g').first;original=world.get_attribute('transform')
        drawing.focus();drawing.press('Control+f')
        panel=page.get_by_role('region',name='Localizar no quadro');query=panel.get_by_role('searchbox',name='Texto para localizar')
        expect(query).to_be_focused();query.fill('secao')
        expect(panel.locator('[data-search-result]')).to_have_count(6)
        query.press('Enter');expect(page.locator('[data-search-highlight]')).to_be_visible()
        assert world.get_attribute('transform')!=original
        query.fill('mc^2');expect(panel.locator('[data-search-result]')).to_have_count(1)
        expect(panel.locator('[data-search-result=eq]')).to_contain_text('Equação')
        query.fill('Sim');expect(panel.locator('[data-search-result]')).to_have_count(2)
        panel.get_by_role('button',name='Anterior',exact=True).click()
        expect(panel.locator('[data-search-result=yes2]')).to_have_attribute('aria-current','true')
        expect(page.locator('.drawing [data-item=c]')).to_be_in_viewport()
        before=world.get_attribute('transform')
        node=page.locator('.drawing [data-item=c]');start=center(node)
        page.mouse.move(*start);page.mouse.down();page.mouse.move(start[0]+60,start[1]+40,steps=8);page.mouse.up()
        panel.locator('[data-search-result=yes2]').click();assert world.get_attribute('transform')!=before
        node.dblclick();field=page.get_by_label('Rótulo da forma',exact=True);field.fill('Decisão revisada');field.press('Control+Enter')
        expect(panel.locator('[data-search-result=yes2]')).to_contain_text('Decisão revisada')
        drawing.press('Delete');expect(panel.locator('[data-search-result]')).to_have_count(1)
        drawing.press('Control+z');expect(panel.locator('[data-search-result]')).to_have_count(2)
        query.fill('secao');panel.locator('[data-search-result=text]').click()
        page.locator('.drawing [data-item=text]').dblclick();field=page.get_by_label('Texto no quadro',exact=True)
        field.fill('Alterado');field.press('Control+Enter');expect(panel.locator('[data-search-result]')).to_have_count(5)
        drawing.press('Control+z');expect(panel.locator('[data-search-result]')).to_have_count(6)
        query.fill('Seção interna');panel.locator('[data-search-result="map/topic/t"]').click()
        expect(page.locator('[data-topic=t]')).to_be_visible()
        data=export_board(page,output/'busca-limpa.wbs')
        assert next(i for i in data['board']['items'] if i['id']=='map')['topics'][0]['collapsed'] is True
        assert not any('search' in key.lower() for key in data['board'])
        query.fill('inexistente-xyz');expect(panel.get_by_text('Nenhum resultado encontrado.',exact=True)).to_be_visible()
        query.press('Escape');expect(panel).to_have_count(0);expect(drawing).to_be_focused()
        expect(world).to_have_attribute('transform',original);expect(page.locator('[data-topic=t]')).to_have_count(0)
        title=page.get_by_label('Título do quadro');title.focus();title.press('Control+f')
        expect(panel).to_have_count(0)
        button(page,'Localizar no quadro').click();query=page.get_by_role('searchbox',name='Texto para localizar')
        query.fill('Sim');page.screenshot(path=str(output/'busca-qa.png'))
        assert not errors,errors
    with browser.new_context(viewport=dict(width=1100,height=850)) as context:
        page=context.new_page()
        items=[dict(id='t'+str(i),kind='text',x=i*200,y=0,text='Valor '+str(i),size=24,color='#394ad0') for i in range(126)]
        payload=wbs_file(dict(format='WhiteboardStruct',version=1,board=dict(id='many',title='Muitos',created='2026-12-01T00:00:00Z',grid=False,items=items,assets={})))
        open_file(page,url,payload);button(page,'Localizar no quadro').click()
        query=page.get_by_role('searchbox',name='Texto para localizar');query.fill('valor')
        panel=page.get_by_role('region',name='Localizar no quadro');expect(panel.locator('[data-search-result]')).to_have_count(100)
        panel.get_by_role('button',name='Anterior',exact=True).click()
        expect(panel.locator('[data-search-result=t125]')).to_have_attribute('aria-current','true')
        query.press('F3');expect(panel.locator('[data-search-result=t0]')).to_have_attribute('aria-current','true')
