"""Inserção/retirada por teclado, confirmação de caminhos e histórico único."""
from playwright.sync_api import expect
from png_smoke import wbs_file
from scenes_smoke import open_file,button
from presentation_annotations_smoke import export_board

def fixture(ambiguous=False):
    def shape(id,x,y,label,kind='process'):return dict(id=id,kind='shape',shape=kind,x=x,y=y,w=150,h=90,label=label,color='#394ad0')
    if not ambiguous:
        items=[shape('a',-5000,0,'Verificar?','decision'),shape('b',-4400,0,'Avançar'),dict(id='ab',kind='edge',**{'from':'a','to':'b'},color='#394ad0',route='curve',dash='dotted',startTip='arrow',endTip='arrow',label='Não',bend=dict(x=0,y=-140))]
    else:
        items=[shape('a',-5000,0,'Entrada'),shape('m',-4700,0,'Decisão','decision'),shape('b',-4400,-100,'Sim'),shape('c',-4400,200,'Não'),dict(id='am',kind='edge',**{'from':'a','to':'m'},color='#394ad0'),dict(id='mb',kind='edge',**{'from':'m','to':'b'},color='#394ad0',label='Sim'),dict(id='mc',kind='edge',**{'from':'m','to':'c'},color='#394ad0',label='Não')]
    return wbs_file(dict(format='WhiteboardStruct',version=13,camera=dict(x=-4700,y=0,zoom=.8),board=dict(id='flow',title='Revisar fluxo',created='2026-12-01T00:00:00Z',grid=False,items=items)))

def click_edge(page,id):
    path=page.locator(f'.drawing [data-item="{id}"] [data-edge-path]')
    x,y=path.evaluate('(p)=>{const a=p.getPointAtLength(p.getTotalLength()*.3),v=new DOMPoint(a.x,a.y).matrixTransform(p.getScreenCTM());return [v.x,v.y]}');page.mouse.click(x,y)

def check_flow_edit(browser,url,output):
    with browser.new_context(viewport=dict(width=1280,height=1000),accept_downloads=True) as context:
        page=context.new_page();errors=[];page.on('pageerror',lambda e:errors.append(str(e)))
        open_file(page,url,fixture());before=export_board(page,output/'fluxo-original.wbs')['board']
        button(page,'Selecionar').click();click_edge(page,'ab')
        button(page,'Inserir etapa aqui').focus();page.keyboard.press('Enter');dialog=page.get_by_role('dialog',name='Inserir etapa aqui',exact=True)
        expect(dialog.get_by_role('img',name='Prévia da inserção')).to_be_visible();button(dialog,'Cancelar').click()
        assert export_board(page,output/'fluxo-cancelado.wbs')['board']==before
        button(page,'Inserir etapa aqui').click();dialog.get_by_label('Rótulo da nova etapa').fill('Revisar dados');dialog.get_by_label('Centro Y').fill('-180')
        page.screenshot(path=output/'inserir-etapa.png',full_page=True)
        button(dialog,'Inserir etapa').click();field=page.get_by_label('Rótulo da forma',exact=True);expect(field).to_be_focused();expect(field).to_have_value('Revisar dados');field.press('Control+Enter')
        after=export_board(page,output/'fluxo-inserido.wbs')['board'];added=next(i for i in after['items'] if i['kind']=='shape' and i['id'] not in ['a','b'])
        assert len(after['items'])==5;links=[i for i in after['items'] if i['kind']=='edge'];assert next(e for e in links if e['from']=='a')['label']=='Não';assert 'label' not in next(e for e in links if e['from']==added['id'])
        canvas=page.get_by_test_id('canvas');canvas.focus();canvas.press('Control+z');assert export_board(page,output/'insercao-desfeita.wbs')['board']==before
        canvas.focus();canvas.press('Control+y');assert export_board(page,output/'insercao-refeita.wbs')['board']==after
        page.locator(f'.drawing [data-item="{added["id"]}"]').click();button(page,'Retirar etapa e religar').focus();page.keyboard.press('Enter')
        remove=page.get_by_role('dialog',name='Retirar etapa e religar',exact=True);expect(button(remove,'Retirar e religar')).to_be_enabled();button(remove,'Retirar e religar').click()
        final=export_board(page,output/'fluxo-religado.wbs')['board'];assert len(final['items'])==3;line=next(i for i in final['items'] if i['kind']=='edge');assert (line['from'],line['to'],line['label'])==('a','b','Não')
        canvas.focus();canvas.press('Control+z');assert export_board(page,output/'retirada-desfeita.wbs')['board']==after
        assert not errors,errors
    with browser.new_context(viewport=dict(width=1280,height=1000),accept_downloads=True) as context:
        page=context.new_page();open_file(page,url,fixture(True));button(page,'Selecionar').click();page.locator('.drawing [data-item="m"]').click();button(page,'Retirar etapa e religar').click()
        dialog=page.get_by_role('dialog',name='Retirar etapa e religar',exact=True);expect(button(dialog,'Retirar e religar')).to_be_disabled()
        dialog.get_by_label('Ligação de entrada').select_option('am');dialog.get_by_label('Ligação de saída').select_option('mb');button(dialog,'Adicionar percurso').click();expect(button(dialog,'Retirar e religar')).to_be_disabled()
        dialog.get_by_label('Ligação de saída').select_option('mc');button(dialog,'Adicionar percurso').click();expect(button(dialog,'Retirar e religar')).to_be_enabled()
        page.screenshot(path=output/'retirar-decisao.png',full_page=True);button(dialog,'Cancelar').click()
        assert len(export_board(page,output/'retirada-cancelada.wbs')['board']['items'])==7
        button(page,'Retirar etapa e religar').click()
        for target in ['mb','mc']:
            dialog.get_by_label('Ligação de entrada').select_option('am');dialog.get_by_label('Ligação de saída').select_option(target);button(dialog,'Adicionar percurso').click()
        button(dialog,'Retirar e religar').click();result=export_board(page,output/'decisao-religada.wbs')['board'];assert len(result['items'])==5
        assert sorted(e['label'] for e in result['items'] if e['kind']=='edge')==['Não','Sim']
        other=context.new_page();open_file(other,url,str(output/'decisao-religada.wbs'));expect(other.locator('.drawing [data-kind=shape]')).to_have_count(3)
