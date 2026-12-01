"""120 aulas, favoritos persistentes e isolamento entre duas pastas homônimas."""
from base64 import b64encode
from io import BytesIO
from json import dumps
from zipfile import ZipFile,ZIP_STORED
from playwright.sync_api import expect
from png_smoke import photo_png
from scenes_smoke import button

def package(index,title,preview=False):
    document=dict(format='WhiteboardStruct',version=1,camera=dict(x=0,y=0,zoom=1),board=dict(id=f'doc-{index}',created='2026-12-01T00:00:00Z',title=title,grid=True,items=[]))
    card=dict(id=f'doc-{index}',title=title,count=0)
    if preview:card['preview']='data:image/png;base64,'+b64encode(photo_png()).decode()
    data=BytesIO()
    with ZipFile(data,'w',compression=ZIP_STORED) as z:
        z.writestr('card.json',dumps(card));z.writestr('board.json',dumps(document))
    return b64encode(data.getvalue()).decode()

def open_library(page,url):
    page.goto(url);button(page,'Abrir biblioteca').click();expect(page.get_by_label('Buscar por título ou arquivo')).to_be_enabled()

def check_library_filters(browser,url,output):
    with browser.new_context(viewport=dict(width=1200,height=850)) as context:
        page=context.new_page();errors=[];page.on('pageerror',lambda e:errors.append(str(e)))
        open_library(page,url);expect(page.get_by_text('Seu primeiro quadro começa aqui',exact=True)).to_be_visible()
        rows=[dict(name=f'aula-{i:03}.wbs',data=package(i,'Álgebra' if i%30==0 else f'Aula {i:03}',i%30!=0),modified=1000+i) for i in range(120)]
        rows.append(dict(name='danificado.wbs',data=b64encode(b'invalid').decode(),modified=2000))
        page.evaluate("""async rows=>{const db=await new Promise((res,rej)=>{const r=indexedDB.open('whiteboardstruct-library',2);r.onsuccess=()=>res(r.result);r.onerror=()=>rej(r.error)});await new Promise((res,rej)=>{const t=db.transaction('files','readwrite'),s=t.objectStore('files');for(const row of rows){const bytes=Uint8Array.from(atob(row.data),c=>c.charCodeAt(0));s.put({name:row.name,modified:row.modified,size:bytes.length,revision:'fixture-'+row.name,data:new Blob([bytes])})}t.oncomplete=res;t.onerror=()=>rej(t.error)});db.close()}""",rows)
        button(page,'Atualizar lista').click();expect(page.locator('.board-card')).to_have_count(121)
        assert page.locator('.board-card img').count()<116 # Only near-viewport previews attach images.
        query=page.get_by_label('Buscar por título ou arquivo');query.fill('ALGEBRA');expect(page.locator('.board-card')).to_have_count(4)
        expect(page.get_by_text('Prévia indisponível',exact=True)).to_have_count(4)
        page.get_by_label('Ordenar aulas').select_option('title');names=page.locator('.board-card .card-filename').all_text_contents();assert names==sorted(names)
        button(page.locator('.board-card').first,'Favoritar Álgebra').click();page.get_by_label('Só favoritos').check();expect(page.locator('.board-card')).to_have_count(1)
        # Wait for the durable write before simulating process restart.
        page.wait_for_function("""async()=>{const db=await new Promise(r=>{const q=indexedDB.open('whiteboardstruct-library',2);q.onsuccess=()=>r(q.result)});const v=await new Promise(r=>{const q=db.transaction('settings').objectStore('settings').get('library-preferences:browser');q.onsuccess=()=>r(q.result)});db.close();return v?.onlyFavorites&&v?.favorites?.length===1} """)
        open_library(page,url);expect(query).to_have_value('ALGEBRA');expect(page.get_by_label('Só favoritos')).to_be_checked();expect(page.locator('.board-card')).to_have_count(1)
        page.screenshot(path=output/'biblioteca-favoritos.png',full_page=True)
        query.fill('impossível');expect(page.get_by_text('Nenhuma aula encontrada',exact=True)).to_be_visible();button(page,'Limpar filtros').click();expect(page.locator('.board-card')).to_have_count(121)
        query.fill('danificado');page.locator('.board-open').click();expect(page.get_by_test_id('canvas')).not_to_be_visible();expect(page.get_by_role('status')).to_be_visible()
        query.fill('aula-001.wbs');page.locator('.board-open').click();expect(page.get_by_label('Título do quadro')).to_have_value('Aula 001')
        assert not errors,errors

def check_library_folder_filters(browser,url,output):
    with browser.new_context(viewport=dict(width=1200,height=850)) as context:
        page=context.new_page();page.add_init_script("""window.showDirectoryPicker=async()=>{const root=await navigator.storage.getDirectory();return root.getDirectoryHandle(window.pick||'Sala A',{create:true})}""")
        page.goto(url)
        page.evaluate("""async files=>{const root=await navigator.storage.getDirectory();for(const [name,data] of files){const dir=await root.getDirectoryHandle(name,{create:true}),f=await dir.getFileHandle('igual.wbs',{create:true}),w=await f.createWritable();await w.write(Uint8Array.from(atob(data),c=>c.charCodeAt(0)));await w.close()}}""",[['Sala A',package('A','Álgebra A')],['Sala B',package('B','Álgebra B')]])
        button(page,'Escolher outra pasta').click();expect(page.locator('.board-card h3')).to_have_text('Álgebra A')
        button(page,'Favoritar Álgebra A').click();page.get_by_label('Só favoritos').check();page.get_by_label('Buscar por título ou arquivo').fill('algebra A')
        button(page,'Trocar pasta').click();page.evaluate("window.pick='Sala B'");button(page,'Escolher outra pasta').click()
        expect(page.get_by_label('Buscar por título ou arquivo')).to_have_value('');expect(page.get_by_label('Só favoritos')).not_to_be_checked();expect(button(page,'Favoritar Álgebra B')).to_have_attribute('aria-pressed','false')
        button(page,'Trocar pasta').click();page.evaluate("window.pick='Sala A'");button(page,'Escolher outra pasta').click()
        expect(page.get_by_label('Buscar por título ou arquivo')).to_have_value('algebra A');expect(page.get_by_label('Só favoritos')).to_be_checked();expect(button(page,'Remover favorito Álgebra A')).to_have_attribute('aria-pressed','true')
