"""Composição local, cancelamento inválido, teclado e reabertura de equações."""
import json
from zipfile import ZipFile
from playwright.sync_api import expect
from selection_smoke import open_selection_board
from png_smoke import open_export

def check_equations(browser,url,output):
    with browser.new_context(viewport={'width':1280,'height':950}) as context:
        page=open_selection_board(context,url,1);errors=[]
        external=[]
        context.route('https://**/*',lambda route:(external.append(route.request.url),route.abort()))
        page.on('pageerror',lambda e:errors.append(str(e)))
        page.get_by_role('button',name='Equação',exact=True).click()
        page.get_by_test_id('canvas').click(position={'x':500,'y':400})
        dialog=page.get_by_role('dialog',name='Editar equação')
        field=dialog.get_by_label('Fonte LaTeX')
        source=r'M=\frac{F\cdot d^{2}}{\sqrt{x_1}}'
        field.fill(source)
        expect(dialog.get_by_alt_text('Prévia da equação')).to_be_visible()
        dialog.get_by_role('button',name='Aplicar equação').click()
        equation=page.locator('[data-kind=equation]')
        expect(equation.locator('[data-equation-ready]')).to_have_attribute('data-equation-ready','true')
        page.get_by_role('button',name='Minimapa',exact=True).click()
        panel=page.get_by_role('region',name='Minimapa do quadro')
        expect(panel).to_be_visible()
        assert panel.locator('canvas').evaluate("""c => {
            const p=c.getContext('2d').getImageData(0,0,c.width,c.height).data;
            for(let i=0;i<p.length;i+=4)
                if(Math.abs(p[i]-123)<2 && Math.abs(p[i+1]-74)<2 && Math.abs(p[i+2]-158)<2 && p[i+3]>150) return true;
            return false;
        }"""), 'Equação ausente no minimapa'
        panel.get_by_role('application',name='Navegar pelo minimapa').press('Escape')
        grip=page.get_by_test_id('canvas').locator('[data-resize]').bounding_box()
        start=(grip['x']+grip['width']/2,grip['y']+grip['height']/2)
        before=equation.locator('image').bounding_box()
        page.mouse.move(*start);page.mouse.down();page.mouse.move(start[0]+32,start[1],steps=6);page.mouse.up()
        after=equation.locator('image').bounding_box()
        assert abs(before['width']/before['height']-after['width']/after['height'])<.01
        assert after['width']>before['width']
        equation.dblclick()
        field.fill(r'\frac{x}{')
        expect(dialog.get_by_role('alert')).to_be_visible()
        expect(dialog.get_by_role('button',name='Aplicar equação')).to_be_disabled()
        expect(field).to_have_value(r'\frac{x}{')
        dialog.get_by_role('button',name='Cancelar',exact=True).click()
        expect(equation.get_by_role('img')).to_have_attribute('aria-label','Equação: '+source)
        page.get_by_test_id('canvas').press('Enter')
        expect(field).to_have_value(source)
        source=r'M=\frac{F\cdot d^{2}}{\sqrt{x_2}}'
        field.fill(source);dialog.get_by_role('button',name='Aplicar equação').click()
        expect(equation).to_have_count(1)
        page.get_by_role('button',name='Exportar',exact=True).click()
        with page.expect_download() as download:page.get_by_role('button',name='Exportar .wbs',exact=True).click()
        saved=output/'equacao.wbs';download.value.save_as(saved)
        with ZipFile(saved) as z:
            manifest=json.loads(z.read('board.json'));card=json.loads(z.read('card.json'))
        assert manifest['version']==9
        eq=next(i for i in manifest['board']['items'] if i['kind']=='equation')
        assert eq['source']==source and eq['w']>0 and eq['h']>0
        assert card['preview'].startswith('data:image/')
        export=open_export(page)
        export.get_by_label('Alcance').select_option('selection')
        with page.expect_download() as download:export.get_by_role('button',name='Salvar PNG',exact=True).click()
        png=output/'equacao.png';download.value.save_as(png)
        assert png.stat().st_size>1000
        other=context.new_page();other.goto(url)
        other.get_by_role('button',name='Abrir biblioteca',exact=True).click()
        other.get_by_label('Abrir arquivo de quadro').set_input_files(str(saved))
        expect(other.locator('[data-kind=equation] [data-equation-ready]')).to_have_attribute('data-equation-ready','true')
        other.get_by_role('button',name='Selecionar',exact=True).click()
        other.locator('[data-kind=equation]').click();other.keyboard.press('Control+d')
        expect(other.locator('[data-kind=equation]')).to_have_count(2)
        other.screenshot(path=str(output/'equacao-qa.png'))
        assert not external,external
        assert not errors,errors
