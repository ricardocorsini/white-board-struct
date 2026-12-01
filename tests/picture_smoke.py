"""Imagem assimétrica: quatro giros, pixels PNG, recorte, cópia e restauração."""
import json
from struct import pack
from zlib import compress,crc32
from zipfile import ZipFile
from playwright.sync_api import expect
from png_smoke import open_export

def asymmetric_png():
    def chunk(tag,data):return pack('>I',len(data))+tag+data+pack('>I',crc32(tag+data))
    rows=[]
    for y in range(40):
        row=bytearray([0])
        for x in range(80):row.extend((255,0,0,255) if x<40 and y<20 else (0,0,255,255) if x<40 else (0,255,0,255))
        rows.append(bytes(row))
    return b'\x89PNG\r\n\x1a\n'+chunk(b'IHDR',pack('>2I5B',80,40,8,6,0,0,0))+chunk(b'IDAT',compress(b''.join(rows)))+chunk(b'IEND',b'')

def check_pictures(browser,url,output):
    with browser.new_context(viewport={'width':1280,'height':950}) as context:
        page=context.new_page();errors=[];page.on('pageerror',lambda e:errors.append(str(e)))
        page.goto(url);page.get_by_role('button',name='Abrir biblioteca',exact=True).click()
        page.get_by_role('button',name='Novo quadro',exact=True).click()
        source=asymmetric_png()
        page.get_by_label('Arquivo de imagem').set_input_files(dict(name='assimetrica.png',mimeType='image/png',buffer=source))
        image=page.locator('[data-kind=image]');expect(image).to_have_count(1)
        def edit():
            page.get_by_role('button',name='Editar imagem',exact=True).click()
            return page.get_by_role('dialog',name='Editar imagem')
        d=edit()
        handle=d.locator('[data-crop-corner=se]');handle.scroll_into_view_if_needed()
        box=handle.bounding_box();point=(box['x']+box['width']/2,box['y']+box['height']/2)
        page.mouse.move(*point);page.mouse.down();page.mouse.move(point[0]-25,point[1]-10,steps=5);page.mouse.up()
        assert float(d.get_by_label('Largura do recorte em porcentagem').input_value())<100
        d.get_by_label('Largura do recorte em porcentagem').fill('0')
        expect(d.get_by_role('button',name='Aplicar imagem')).to_be_disabled()
        d.get_by_role('button',name='Cancelar',exact=True).click()
        expect(image.locator('svg')).to_have_attribute('viewBox','0 0 1 1')
        red=[255,0,0,255];blue=[0,0,255,255]
        expected=[[red,red,blue,blue],[blue,red,blue,red],[blue,blue,red,red],[red,blue,red,blue]]
        for turn in range(4):
            d=edit();d.get_by_role('button',name='Restaurar imagem original').click()
            d.get_by_label('Largura do recorte em porcentagem').fill('50')
            d.get_by_label('Texto alternativo').fill('Exercício: vermelho sobre azul')
            for _ in range(turn):d.get_by_role('button',name='Girar 90° à direita').click()
            d.get_by_role('button',name='Aplicar imagem').click()
            expect(image.get_by_role('img')).to_have_attribute('aria-label','Exercício: vermelho sobre azul')
            box=image.bounding_box()
            assert abs(box['width']-40)<.1 and abs(box['height']-40)<.1,box
            export=open_export(page);export.get_by_label('Alcance').select_option('selection')
            export.get_by_label('Margem').select_option('0');export.get_by_label('Fundo').select_option('transparent')
            with page.expect_download() as download:export.get_by_role('button',name='Salvar PNG',exact=True).click()
            png=output/f'giro-{turn}.png';download.value.save_as(png)
            pixels=page.evaluate('''async bytes=>{const img=await createImageBitmap(new Blob([new Uint8Array(bytes)],{type:'image/png'}));
              const c=document.createElement('canvas');c.width=img.width;c.height=img.height;const ctx=c.getContext('2d');ctx.drawImage(img,0,0);
              return [[.25,.25],[.75,.25],[.25,.75],[.75,.75]].map(([x,y])=>Array.from(ctx.getImageData(Math.floor(x*c.width),Math.floor(y*c.height),1,1).data));}''',list(png.read_bytes()))
            assert pixels==expected[turn],(turn,pixels)
        page.keyboard.press('Control+d');expect(image).to_have_count(2)
        d=edit();d.get_by_label('Texto alternativo').fill('Cópia independente');d.get_by_role('button',name='Aplicar imagem').click()
        page.get_by_role('button',name='Exportar',exact=True).click()
        with page.expect_download() as download:page.get_by_role('button',name='Exportar .wbs',exact=True).click()
        saved=output/'imagens-recortadas.wbs';download.value.save_as(saved)
        with ZipFile(saved) as z:
            manifest=json.loads(z.read('board.json'));assert manifest['version']==10
            assert len([n for n in z.namelist() if n.startswith('assets/')])==1
            assert z.read(next(n for n in z.namelist() if n.startswith('assets/')))==source
        assert len({i['asset'] for i in manifest['board']['items']})==1
        other=context.new_page();other.goto(url);other.get_by_role('button',name='Abrir biblioteca',exact=True).click()
        other.get_by_label('Abrir arquivo de quadro').set_input_files(str(saved))
        expect(other.locator('[data-kind=image]')).to_have_count(2)
        other.get_by_role('button',name='Selecionar',exact=True).click()
        other.locator('[data-kind=image]').last.click()
        other.get_by_role('button',name='Editar imagem',exact=True).click()
        d=other.get_by_role('dialog',name='Editar imagem');d.get_by_role('button',name='Restaurar imagem original').click()
        d.get_by_role('button',name='Aplicar imagem').click()
        other.get_by_role('button',name='Desfazer',exact=True).click()
        other.screenshot(path=str(output/'imagem-qa.png'))
        # The existing clipboard image path remains supported alongside file input.
        page.bring_to_front();page.get_by_test_id('canvas').focus()
        page.evaluate('''bytes=>{const transfer=new DataTransfer();transfer.items.add(new File([new Uint8Array(bytes)],'clipboard.png',{type:'image/png'}));
          document.querySelector('.drawing').dispatchEvent(new ClipboardEvent('paste',{bubbles:true,cancelable:true,clipboardData:transfer}));}''',list(source))
        expect(page.locator('[data-kind=image]')).to_have_count(3)
        assert not errors,errors
