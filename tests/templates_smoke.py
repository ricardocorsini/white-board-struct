"""Galeria pessoal, duas turmas, cópia portátil e inserção atômica."""
from base64 import b64encode
from io import BytesIO
from json import loads,dumps
from zipfile import ZipFile
from playwright.sync_api import expect
from png_smoke import scene_file,wbs_file
from scenes_smoke import open_file,button
from presentation_annotations_smoke import export_board

def check_templates(browser,url,output):
    with browser.new_context(viewport=dict(width=1280,height=1000),accept_downloads=True) as context:
        page=context.new_page();errors=[];page.on('pageerror',lambda e:errors.append(str(e)))
        fixture=scene_file()
        with ZipFile(BytesIO(fixture['buffer'])) as z:data=loads(z.read('board.json'))
        data['board']['scenes']=[dict(id='original-scene',title='Enunciado',rect=dict(x=-350,y=-200,w=800,h=600))];data['version']=13
        open_file(page,url,wbs_file(data));button(page,'Salvar').click()
        expect(page.locator('.doc-title small')).to_have_text('Salvo na pasta')
        for _ in range(2):
            button(page,'Salvar como modelo').click();dialog=page.get_by_role('dialog',name='Salvar como modelo',exact=True)
            dialog.get_by_label('Nome do modelo').fill('Modelo solo')
            button(dialog,'Salvar modelo').click();expect(dialog).not_to_be_visible()
        before=export_board(page,output/'original.wbs')['board']
        button(page,'Voltar para Meus quadros').click();expect(page.locator('.board-card')).to_have_count(1)
        button(page,'Galeria de modelos').click();gallery=page.get_by_role('dialog',name='Modelos de aula',exact=True)
        expect(gallery.locator('.model-card')).to_have_count(5);expect(gallery.locator('.model-card img')).to_have_count(5)
        page.screenshot(path=output/'galeria-modelos.png',full_page=True)
        assert gallery.evaluate('(e)=>e.scrollWidth<=e.clientWidth+1')
        gallery.get_by_role('button').filter(has=page.get_by_text('Modelo solo',exact=True)).first.click()
        copy=export_board(page,output/'turma-a.wbs')['board']
        assert copy['id']!=before['id'];assert len(copy['items'])==len(before['items'])
        assert not set(i['id'] for i in copy['items'])&set(i['id'] for i in before['items'])
        assert copy['scenes'][0]['id']!=before['scenes'][0]['id']
        # Two equal visible names create different files. Saving the copy creates an ordinary board.
        button(page,'Salvar').click();expect(page.locator('.doc-title small')).to_have_text('Salvo na pasta')
        button(page,'Inserir modelo').click();gallery=page.get_by_role('dialog',name='Inserir modelo nesta aula',exact=True)
        gallery.get_by_role('button').filter(has=page.get_by_text('Bilhete de saída',exact=True)).click()
        placement=page.get_by_role('region',name='Posicionar modelo');expect(placement).to_be_visible()
        expect(page.locator('[data-template-preview]')).to_be_visible()
        button(placement,'Cancelar inserção').click();expect(placement).not_to_be_visible()
        button(page,'Inserir modelo').click();gallery.get_by_role('button').filter(has=page.get_by_text('Resolução de exercício',exact=True)).click()
        button(placement,'Inserir à direita').click()
        inserted=export_board(page,output/'modelo-inserido.wbs')['board']
        assert len(inserted['items'])==len(copy['items'])+3;assert len(inserted['scenes'])==4
        page.get_by_test_id('canvas').focus();page.keyboard.press('Control+z')
        undone=export_board(page,output/'modelo-desfeito.wbs')['board'];assert undone==copy
        page.get_by_test_id('canvas').focus();page.keyboard.press('Control+y')
        assert export_board(page,output/'modelo-refeito.wbs')['board']==inserted
        # Original file remains unchanged, and moving a model is diagnosed through its catalog.
        button(page,'Voltar para Meus quadros').click()
        dialog=page.get_by_role('dialog',name='Salvar antes de sair?',exact=True)
        expect(dialog).to_be_visible();button(dialog,'Descartar').click()
        expect(page.locator('.board-card')).to_have_count(2)
        page.locator('.board-card').filter(has=page.get_by_text('Aula de fundações',exact=True)).click()
        assert export_board(page,output/'original-preservado.wbs')['board']==before
        button(page,'Voltar para Meus quadros').click();expect(page.locator('.board-card')).to_have_count(2)
        page.evaluate("""async()=>{const db=await new Promise((res,rej)=>{const r=indexedDB.open('whiteboardstruct-library',2);r.onsuccess=()=>res(r.result);r.onerror=()=>rej(r.error)});await new Promise((res,rej)=>{const t=db.transaction('files','readwrite'),s=t.objectStore('files'),r=s.getAllKeys();r.onsuccess=()=>{const k=r.result.find(k=>String(k).startsWith('modelo-openstruct-'));s.delete(k)};t.oncomplete=res;t.onerror=()=>rej(t.error)});db.close()}""")
        button(page,'Galeria de modelos').click();gallery=page.get_by_role('dialog',name='Modelos de aula',exact=True);expect(page.get_by_text('Modelo movido ou indisponível',exact=True)).to_be_visible()
        page.set_viewport_size(dict(width=390,height=844));page.screenshot(path=output/'galeria-modelos-mobile.png',full_page=True)
        assert page.evaluate('document.documentElement.scrollWidth===innerWidth')
        assert gallery.evaluate('(e)=>e.scrollWidth<=e.clientWidth+1')
        assert not errors,errors

    # Existing or manually renamed boards can share the prefix without being models.
    with browser.new_context() as context:
        page=context.new_page();page.goto(url);button(page,'Abrir biblioteca').click()
        file=scene_file();name='modelo-openstruct-pilares.wbs'
        page.evaluate("""async ({name,data})=>{
          const db=await new Promise((resolve,reject)=>{const q=indexedDB.open('whiteboardstruct-library',2);q.onsuccess=()=>resolve(q.result);q.onerror=()=>reject(q.error)});
          const bytes=Uint8Array.from(atob(data),c=>c.charCodeAt(0));
          await new Promise((resolve,reject)=>{const t=db.transaction('files','readwrite');t.objectStore('files').put({name,modified:Date.now(),size:bytes.length,revision:'legacy-template-name',data:new Blob([bytes])});t.oncomplete=resolve;t.onerror=()=>reject(t.error)});db.close();
        }""",dict(name=name,data=b64encode(file['buffer']).decode()))
        button(page,'Atualizar lista').click()
        card=page.locator(f'.board-card[title="{name}"]');expect(card).to_be_visible();card.click()
        expect(page.get_by_label('Título do quadro')).to_have_value('Aula de fundações')
        expect(page.locator('.doc-title small')).to_have_text('Salvo na pasta')

def check_templates_touch(browser,url,output):
    from editor_smoke import check_touch_viewport
    check_touch_viewport(browser,url)
