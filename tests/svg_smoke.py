"""SVG autônomo: XML, recursos incorporados, pixels e visualizador externo offline."""
from base64 import b64encode
from io import BytesIO
from json import dumps
from pathlib import Path
from zipfile import ZipFile
import xml.etree.ElementTree as ET
from playwright.sync_api import expect
from picture_smoke import asymmetric_png
from scenes_smoke import open_file,button

def fixture():
    items=[dict(id='a',kind='shape',shape='decision',x=-400,y=-50,w=140,h=100,label='Verificar?',color='#394ad0'),
      dict(id='b',kind='shape',shape='process',x=0,y=-100,w=170,h=90,label='Dados < limite & água',color='#394ad0'),
      dict(id='c',kind='shape',shape='document',x=350,y=70,w=170,h=90,label='Síntese',color='#394ad0'),
      dict(id='curve',kind='edge',**{'from':'a','to':'b'},color='#394ad0',route='curve',dash='dotted',startTip='arrow',endTip='arrow',label='Não < x & y',bend=dict(x=0,y=-160)),
      dict(id='ortho',kind='edge',**{'from':'b','to':'c'},color='#394ad0',route='orthogonal',label='Sim'),
      dict(id='text',kind='text',x=-300,y=-260,text='a < b & Seção',size=24,color='#26334b',bold=True,italic=True),
      dict(id='math',kind='equation',x=200,y=-250,w=160,h=70,source=r'\frac{a^2}{b}+\sqrt{x}',size=32,color='#26334b'),
      dict(id='photo',kind='image',x=150,y=200,w=130,h=100,asset='foto',alt='Foto recortada e girada',turn=1,crop=dict(x=0,y=0,w=.75,h=1)),
      dict(id='note',kind='note',x=-450,y=160,w=210,size=24,paper='pink',text='Hipótese & revisão',ink=[])]
    data=dict(format='WhiteboardStruct',version=13,camera=dict(x=10000,y=10000,zoom=.5),board=dict(id='svg-test',title='Seção <A> & B',created='2026-12-01T00:00:00Z',grid=False,items=items,assets={'foto':'image/png'},scenes=[dict(id='lesson',title='Recorte',rect=dict(x=-500,y=-300,w=1200,h=700))]))
    out=BytesIO()
    with ZipFile(out,'w') as z:z.writestr('board.json',dumps(data));z.writestr('assets/foto.png',asymmetric_png())
    return dict(name='exportar-svg.wbs',mimeType='application/zip',buffer=out.getvalue())

def download(page,dialog,label,path):
    with page.expect_download() as d:button(dialog,label).click()
    d.value.save_as(path);return path

def check_svg(browser,url,output):
    with browser.new_context(viewport=dict(width=1280,height=1000),accept_downloads=True) as context:
        page=context.new_page();errors=[];page.on('pageerror',lambda e:errors.append(str(e)))
        open_file(page,url,fixture());button(page,'Exportar').click();dialog=page.get_by_role('dialog',name='Exportar quadro')
        dialog.get_by_label('Formato').select_option('svg');dialog.get_by_label('Fundo').select_option('transparent')
        svg=download(page,dialog,'Salvar SVG',output/'quadro.svg');xml=ET.parse(svg);root=xml.getroot();ns={'s':'http://www.w3.org/2000/svg'}
        assert root.find('s:title',ns).text=='Seção <A> & B'
        assert len(root.findall('.//s:path',ns))>10;assert root.findall('.//s:style',ns)
        assert 'Não < x & y' in ''.join(root.itertext());assert 'a < b & Seção' in ''.join(root.itertext())
        text=svg.read_text(encoding='utf8');assert 'blob:' not in text;assert '<script' not in text;assert 'foreignObject' not in text
        for node in root.iter():
            for key,value in node.attrib.items():
                if key.endswith('href'):assert value.startswith(('data:','#')),value
        assert len(root.findall('.//s:image',ns))==1 # Equation is paths, photo is the sole embedded bitmap.
        button(page,'Exportar').click();dialog.get_by_label('Formato').select_option('png');dialog.get_by_label('Fundo').select_option('transparent');png=download(page,dialog,'Salvar PNG',output/'quadro.png')
        svg_url='data:image/svg+xml;base64,'+b64encode(svg.read_bytes()).decode();png_url='data:image/png;base64,'+b64encode(png.read_bytes()).decode()
        metrics=page.evaluate("""async ([a,b])=>{const images=await Promise.all([a,b].map(async src=>{const i=new Image();i.src=src;await i.decode();return i}));const [aImg,bImg]=images;if(aImg.naturalWidth!==bImg.naturalWidth||aImg.naturalHeight!==bImg.naturalHeight)throw Error('dimensões diferentes');const data=images.map(i=>{const c=document.createElement('canvas');c.width=i.naturalWidth;c.height=i.naturalHeight;const ctx=c.getContext('2d');ctx.drawImage(i,0,0);return ctx.getImageData(0,0,c.width,c.height).data});let diff=0,painted=0;for(let n=0;n<data[0].length;n+=4){if(data[0][n+3]>0)painted++;if([0,1,2,3].some(k=>Math.abs(data[0][n+k]-data[1][n+k])>100))diff++}return {width:aImg.naturalWidth,height:aImg.naturalHeight,painted,ratio:diff/(data[0].length/4)}}""",[svg_url,png_url])
        assert metrics['painted']>10000;assert metrics['ratio']<.025,metrics
        button(page,'Exportar').click();dialog.get_by_label('Formato').select_option('svg');dialog.get_by_label('Alcance').select_option('scene:lesson');scene=download(page,dialog,'Salvar SVG',output/'cena.svg')
        assert ET.parse(scene).getroot().attrib['viewBox']=='-500 -300 1200 700'
        drawing=page.get_by_test_id('canvas');drawing.focus();drawing.press('Control+a')
        button(page,'Exportar').click();dialog.get_by_label('Formato').select_option('svg');dialog.get_by_label('Alcance').select_option('selection');download(page,dialog,'Salvar SVG',output/'selecao.svg')
        context.set_offline(True);viewer=context.new_page();requests=[];viewer.on('request',lambda r:requests.append(r.url) if r.url.startswith(('http:','https:')) else None)
        viewer.goto(svg.resolve().as_uri());expect(viewer.locator('svg').first).to_be_visible();viewer.screenshot(path=output/'svg-visualizador.png');assert not requests
        assert not errors,errors

def check_svg_edge(browser,url,output):
    edge=Path('C:/Program Files (x86)/Microsoft/Edge/Application/msedge.exe')
    if not edge.exists():raise RuntimeError('Segundo visualizador Edge indisponível')
    with browser.browser_type.launch(executable_path=str(edge),args=['--no-sandbox']) as second:
        with second.new_context() as context:
            context.set_offline(True);page=context.new_page();page.goto((output/'quadro.svg').resolve().as_uri());expect(page.locator('svg').first).to_be_visible();page.screenshot(path=output/'svg-edge.png')
