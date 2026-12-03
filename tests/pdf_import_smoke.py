"""Import, cancellation, budget, keyboard and portable PDF backdrops."""
from struct import unpack
from zipfile import ZipFile

from playwright.sync_api import expect

from pdf_fixture import class_pdf
from presentation_annotations_smoke import drag, export_board
from scenes_smoke import button, open_file


def source(data, name='Apostila.pdf'):
    return dict(name=name, mimeType='application/pdf', buffer=data)


def choose_pdf(page, data, name='Apostila.pdf'):
    with page.expect_file_chooser() as chooser:
        button(page, 'Importar páginas de PDF').click()
    chooser.value.set_files(source(data, name))
    dialog = page.get_by_role('dialog', name='Importar páginas de PDF')
    expect(dialog).to_be_visible()
    return dialog


def check_pdf_import(browser, url, output):
    with browser.new_context(viewport=dict(width=1220, height=850), accept_downloads=True) as context:
        outside, requests, errors = [], [], []

        def local(route):
            address = route.request.url
            requests.append(address)
            if address.startswith(url + '/'):
                route.continue_()
            else:
                outside.append(address)
                route.abort()

        context.route('http**/*', local)
        page = context.new_page()
        page.on('pageerror', lambda error: errors.append(str(error)))
        page.goto(url)
        button(page, 'Abrir biblioteca').click()
        button(page, 'Novo quadro').click()
        canvas = page.get_by_test_id('canvas')
        items = canvas.locator('[data-item]')
        expect(items).to_have_count(0)

        dialog = choose_pdf(page, class_pdf())
        expect(dialog.locator('.pdf-import-thumbnail img')).to_have_count(5, timeout=18000)
        first = dialog.locator('[data-pdf-preview="1"] img')
        sample = first.evaluate("""async image => {
          await image.decode();
          const c=document.createElement('canvas'); c.width=image.naturalWidth; c.height=image.naturalHeight;
          const ctx=c.getContext('2d');ctx.drawImage(image,0,0);
          const center=Array.from(ctx.getImageData(Math.floor(c.width/2),Math.floor(c.height/2),1,1).data);
          const textPixels=ctx.getImageData(0,0,c.width,Math.floor(c.height*.20)).data;
          let dark=0;for(let i=0;i<textPixels.length;i+=4) if(textPixels[i]<65&&textPixels[i+1]<65&&textPixels[i+2]<65) dark++;
          return {center,dark,width:c.width,height:c.height};
        }""")
        assert sample['center'][0] > 200 and sample['center'][1] < 80 and sample['dark'] > 50, sample
        assert sample['height'] > sample['width'], sample
        assert any('/pdf-resources/standard_fonts/' in link for link in requests), requests[-12:]
        assert any('/assets/pdf.worker.min-' in link for link in requests), requests[-12:]

        pages_field = dialog.get_by_label('Páginas ou intervalo')
        pages_field.fill('9'); pages_field.press('Enter')
        expect(dialog.get_by_role('alert')).to_contain_text('1 a 5')
        pages_field.fill('3, 1'); pages_field.press('Enter')
        expect(dialog.get_by_role('checkbox', name='Selecionar Apostila · página 1')).to_be_checked()
        expect(dialog.get_by_role('checkbox', name='Selecionar Apostila · página 2')).not_to_be_checked()
        button(dialog, 'Selecionar tudo').press('Enter')
        for number in (2, 4):
            choice = dialog.get_by_role('checkbox', name=f'Selecionar Apostila · página {number}')
            expect(choice).to_be_checked()
            choice.press('Space')
            expect(choice).not_to_be_checked()
        expect(dialog.get_by_text('3 páginas selecionadas')).to_be_visible()
        dialog.get_by_label('Texto alternativo da página 3').fill('Vista longitudinal da viga')
        dialog.get_by_label('Orçamento (MiB)').fill('0.001')
        button(dialog, 'Importar páginas').press('Enter')
        expect(dialog.get_by_role('alert')).to_contain_text('orçamento')
        expect(items).to_have_count(0)

        dialog.get_by_label('Orçamento (MiB)').fill('')
        dialog.get_by_label('Resolução').select_option('900')
        page.evaluate("""() => {
          const original=HTMLCanvasElement.prototype.toBlob;
          window.pdfEncoderMode='slow';window.pdfEncoded=0;
          HTMLCanvasElement.prototype.toBlob=function(callback,...options) {
            if(Math.max(this.width,this.height) < 800 || !window.pdfEncoderMode) return original.call(this,callback,...options);
            const n=++window.pdfEncoded;
            if(window.pdfEncoderMode==='error' && n===2) return queueMicrotask(()=>callback(null));
            if(window.pdfEncoderMode==='slow')return setTimeout(()=>original.call(this,callback,...options),650);
            return original.call(this,callback,...options);
          };
        }""")
        button(dialog, 'Importar páginas').click()
        expect(dialog.get_by_text('Convertendo página 3', exact=False)).to_be_visible(timeout=7000)
        button(dialog, 'Cancelar conversão').click()
        expect(dialog.get_by_role('alert')).to_contain_text('Nenhuma página foi inserida')
        expect(items).to_have_count(0)

        page.evaluate("window.pdfEncoderMode='error';window.pdfEncoded=0")
        button(dialog, 'Importar páginas').click()
        expect(dialog.get_by_role('alert')).to_contain_text('Não foi possível converter a página 3')
        expect(items).to_have_count(0)
        page.evaluate("window.pdfEncoderMode=''")

        button(dialog, 'Importar páginas').press('Enter')
        expect(dialog).not_to_be_visible(timeout=16000)
        expect(items).to_have_count(3)
        destination = output / 'apostila-anotada.wbs'
        result = export_board(page, destination)['board']
        scenes = result['scenes']
        assert [scene['title'] for scene in scenes] == [f'Apostila · página {n}' for n in (1, 3, 5)]
        pictures = result['items']
        assert all(item['locked'] and item['backdrop'] for item in pictures)
        assert pictures[1]['alt'] == 'Apostila · página 3 — Vista longitudinal da viga'
        with ZipFile(destination) as archive:
            images = [archive.read(f"assets/{item['asset']}.png") for item in pictures]
            assert len([name for name in archive.namelist() if name.startswith('assets/')]) == 3
            dims = [unpack('>II', bitmap[16:24]) for bitmap in images]
            assert dims == [(600, 900), (900, 600), (600, 900)], dims

        first_rect = scenes[0]['rect']
        x, y = first_rect['x'] + first_rect['w'] / 4, first_rect['y'] + first_rect['h'] / 2
        world = canvas.locator(':scope > g')
        drag(page, world, (x, y), (x + 85, y))
        expect(canvas.locator('[data-kind="ink"]')).to_have_count(1)
        button(page, 'Borracha').click()
        drag(page, world, (x, y), (x + 85, y))
        expect(canvas.locator('[data-kind="ink"]')).to_have_count(0)
        expect(canvas.locator('[data-kind="image"]')).to_have_count(3)
        canvas.press('Control+z'); expect(canvas.locator('[data-kind="ink"]')).to_have_count(1)
        canvas.press('Control+z'); expect(canvas.locator('[data-kind="ink"]')).to_have_count(0)
        canvas.press('Control+z'); expect(items).to_have_count(0)
        button(page, 'Cenas').click()
        expect(page.get_by_text('Nenhuma cena criada.')).to_be_visible()
        button(page, 'Fechar cenas').click()
        canvas.press('Control+y'); expect(items).to_have_count(3)
        canvas.press('p')
        drag(page, world, (x, y), (x + 85, y))
        export_board(page, destination)
        assert not outside and not errors, (outside, errors)

    # A fresh profile only receives the package, never the source PDF.
    with browser.new_context(viewport=dict(width=995, height=700)) as other:
        receiver = other.new_page()
        open_file(receiver, url, destination)
        expect(receiver.get_by_role('img', name='Apostila · página 3 — Vista longitudinal da viga', exact=True)).to_have_count(1)
        expect(receiver.get_by_test_id('canvas').locator('[data-kind="ink"]')).to_have_count(1)
        button(receiver, 'Cenas').click()
        expect(button(receiver, 'Ir para cena Apostila · página 3')).to_be_visible()


def check_pdf_errors(browser, url):
    with browser.new_context(viewport=dict(width=390, height=844)) as context:
        page = context.new_page(); page.goto(url)
        button(page, 'Abrir biblioteca').click(); button(page, 'Novo quadro').click()
        for data, message in [(b'not a PDF', 'PDF válido'), (b'%PDF-1.7\nincompleto', 'danificado'),
                              (class_pdf(password='senha'), 'protegido por senha'),
                              (class_pdf(password='', allow_copy=False), 'não permite copiar')]:
            dialog = choose_pdf(page, data)
            expect(dialog.get_by_role('alert')).to_contain_text(message, timeout=12000)
            expect(button(dialog, 'Importar páginas')).to_be_disabled()
            button(dialog, 'Cancelar').click()
            expect(dialog).not_to_be_visible()
        dialog = choose_pdf(page, class_pdf(total=10))
        expect(dialog.locator('.pdf-import-thumbnail img').first).to_be_visible(timeout=12000)
        assert dialog.evaluate('el=>el.scrollWidth<=el.clientWidth+1')
        button(dialog, 'Próximas páginas').press('Enter')
        expect(dialog.get_by_role('checkbox', name='Selecionar Apostila · página 10')).to_be_visible()
        expect(dialog.get_by_role('checkbox', name='Selecionar Apostila · página 1', exact=True)).to_have_count(0)
        button(dialog, 'Cancelar').press('Escape')
        expect(dialog).not_to_be_visible()
