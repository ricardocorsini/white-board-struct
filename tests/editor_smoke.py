"""Validação de ponta a ponta do editor. Requer a versão web compilada e Playwright."""
import base64
from io import BytesIO
import json
import os
from pathlib import Path
import re
import subprocess
import tempfile
import time
import urllib.request
from zipfile import ZipFile

from playwright.sync_api import expect, sync_playwright
from clipboard_smoke import check_multiselect_clipboard, check_selection_clipboard
from selection_smoke import check_area_selection
from equation_smoke import check_equations
from connections_smoke import check_connections
from edge_styles_smoke import check_edge_styles
from quick_step_smoke import check_quick_steps
from board_search_smoke import check_board_search
from library_filters_smoke import check_library_filters,check_library_folder_filters
from flow_edit_smoke import check_flow_edit
from flow_review_smoke import check_flow_review
from flow_layout_smoke import check_flow_layout
from svg_smoke import check_svg
from templates_smoke import check_templates
from picture_smoke import check_pictures
from pdf_import_smoke import check_pdf_errors, check_pdf_import

from ruler_smoke import check_ruler

from segment_eraser_smoke import check_segment_eraser
from arrange_smoke import check_arrangement
from background_smoke import check_background
from groups_smoke import check_groups_and_locks, check_locked_map
from stacking_smoke import check_stacking
from outline_smoke import check_outline
from png_smoke import check_png_export
from scenes_smoke import check_scene_previews, check_scenes
from scene_frames_smoke import check_scene_frames
from presentation_smoke import check_free_presentation, check_scene_presentation
from presentation_annotations_smoke import check_incorporated_annotations, check_scene_annotations
from text_box_smoke import check_legacy_text_width, check_text_boxes
from notes_smoke import check_notes
from minimap_smoke import check_minimap, check_touch_minimap
from presets_smoke import check_presets
from pen_smoke import check_palm_and_eraser, check_pressure_ink
from laser_smoke import check_laser_fullscreen, check_laser_presentation
from activation_smoke import check_activation_queue
from conflicts_smoke import check_file_conflicts, check_folder_conflicts
from mind_map_smoke import check_branch_placement, check_layout_modes, check_visibility, check_branch_moves, check_mind_map, check_mind_map_keyboard, check_mind_map_touch
from recovery_smoke import check_recovery, check_recovery_folders

ROOT = Path(__file__).resolve().parents[1]
PNG = base64.b64decode("iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mP8/x8AAwMCAO+jWZkAAAAASUVORK5CYII=")


def button(page, name):
    return page.get_by_role("button", name=name, exact=True)


def drag(page, start, end, steps=12):
    page.mouse.move(*start)
    page.mouse.down()
    page.mouse.move(*end, steps=steps)
    page.mouse.up()


def editor_on(page, url):
    page.goto(url)
    button(page, "Abrir biblioteca").click()


def run(browser, url, output):
    context = browser.new_context(viewport={"width": 1280, "height": 800},
                                  permissions=["clipboard-read", "clipboard-write"], accept_downloads=True)
    page = context.new_page()
    errors = []
    page.on("pageerror", lambda e: errors.append(str(e)))
    page.set_default_timeout(6500)
    editor_on(page, url)
    button(page, "Novo quadro").click()
    page.get_by_label("Título do quadro").fill("Aula de geometria")
    page.get_by_label("Título do quadro").press("Enter")
    button(page, "Cor Coral").click()
    page.get_by_label("Espessura do traço").select_option("7")
    drag(page, (220, 225), (390, 280))
    expect(page.locator('[data-kind="ink"]')).to_have_count(1)
    button(page, "Marca-texto").click()
    drag(page, (240, 265), (360, 265))
    expect(page.locator('[data-kind="ink"]')).to_have_count(2)
    button(page, "Borracha").click()
    page.mouse.click(300, 265)
    expect(page.locator('[data-kind="ink"]')).to_have_count(1)
    page.keyboard.press("Control+z")
    expect(page.locator('[data-kind="ink"]')).to_have_count(2)
    button(page, "Texto").click()
    page.mouse.click(270, 325)
    text = page.get_by_label("Texto no quadro")
    text.fill("Triângulo retângulo\na² + b² = c²")
    text.press("Control+Enter")
    expect(page.locator('[data-kind="text"]')).to_have_count(1)
    for kind, x in (("Processo", 450), ("Decisão", 850)):
        button(page, "Fluxograma").click()
        button(page, kind).click()
        page.mouse.click(x, 470)
    expect(page.locator('[data-kind="shape"]')).to_have_count(2)
    page.mouse.dblclick(450, 470)
    page.get_by_label("Rótulo da forma").fill("Calcular")
    page.get_by_label("Rótulo da forma").press("Control+Enter")
    button(page, "Fluxograma").click()
    button(page, "Conectar").click()
    page.mouse.click(450, 470)
    page.mouse.click(850, 470)
    edge = page.locator('[data-kind="edge"] path').first
    old_line = edge.get_attribute("d")
    button(page, "Selecionar").click()
    drag(page, (850, 470), (910, 570))
    assert edge.get_attribute("d") != old_line

    # Primeiro pelo seletor de arquivos. Depois pelo clipboard do sistema.
    page.get_by_label("Arquivo de imagem").set_input_files({"name": "foto.png", "mimeType": "image/png", "buffer": PNG})
    expect(page.locator('[data-kind="image"]')).to_have_count(1)
    page.evaluate("""async () => {
      const canvas = document.createElement('canvas'); canvas.width=48;canvas.height=32;
      const ctx=canvas.getContext('2d');ctx.fillStyle='#208267';ctx.fillRect(0,0,48,32);
      const img = await new Promise(r=>canvas.toBlob(r));
      await navigator.clipboard.write([new ClipboardItem({'image/png':img})]);
    }""")
    page.mouse.move(1030, 320)
    page.keyboard.press("Control+v")
    expect(page.locator('[data-kind="image"]')).to_have_count(2)
    resize = page.locator("[data-resize]").bounding_box()
    assert resize
    drag(page, (resize["x"]+5, resize["y"]+5), (resize["x"]+80, resize["y"]+45))
    # Objeto bem além do primeiro enquadramento.
    button(page, "Mover quadro").click()
    for _ in range(3):
        drag(page, (1000, 340), (200, 340))
    button(page, "Caneta").click()
    drag(page, (550, 300), (650, 345))
    button(page, "Aumentar zoom").click()
    page.keyboard.press("Control+s")
    expect(page.get_by_text("Salvo na pasta", exact=True)).to_be_visible()
    with page.expect_download() as download:
        button(page, "Exportar").click()
        button(page, "Exportar .wbs").click()
    package = output / download.value.suggested_filename
    download.value.save_as(package)
    with ZipFile(package) as z:
        manifest = json.loads(z.read("board.json"))
        assert manifest["version"] == 6  # New captions use a fixed width by default.
        assert manifest["board"]["title"] == "Aula de geometria"
        assert len([n for n in z.namelist() if n.startswith("assets/")]) == 2
        assert any(i.get("x", 0)>1900 for i in manifest["board"]["items"])
        assert manifest["camera"]["zoom"] == 1.25
        assert z.testzip() is None

    button(page, "Voltar para Meus quadros").click()
    saved = page.locator('.board-open').filter(has_text=re.compile("Aula de geometria"))
    expect(saved).to_have_count(1)
    # Reabrir o aplicativo e confirmar a pasta/recarregamento da lista.
    page.reload()
    button(page, "Abrir biblioteca").click()
    saved.click()
    expect(page.locator("[data-item]")).to_have_count(len(manifest["board"]["items"]))
    expect(page.locator('[data-kind="image"]')).to_have_count(2)
    expect(page.get_by_label("Restaurar zoom de 100%")).to_have_text("125%")
    button(page, "Enquadrar conteúdo").click()
    button(page, "Apresentar").click()
    expect(button(page, "Salvar")).to_have_count(0)
    button(page, "Sair da apresentação").click()
    button(page, "Voltar para Meus quadros").click()
    expect(saved).to_be_visible()
    expect(page.get_by_role("dialog")).to_have_count(0)

    # Nova instância sem a pasta, imagens ou dados da primeira.
    other = browser.new_context(viewport={"width": 1024, "height": 768})
    portable = other.new_page()
    portable.on("pageerror", lambda e: errors.append(str(e)))
    editor_on(portable, url)
    portable.get_by_label("Abrir arquivo de quadro").set_input_files(str(package))
    expect(portable.locator("[data-item]")).to_have_count(len(manifest["board"]["items"]))
    expect(portable.locator('[data-kind="image"] image')).to_have_count(2)
    urls=portable.locator('[data-kind="image"] image').evaluate_all("(imgs)=>imgs.map(i=>i.getAttribute('href'))")
    for image_url in urls:
        assert portable.evaluate("async u => { const img=new Image();img.src=u;await img.decode();return img.naturalWidth>0; }",image_url)
    button(portable, "Salvar").click()
    expect(portable.get_by_text("Salvo na pasta", exact=True)).to_be_visible()
    button(portable, "Voltar para Meus quadros").click()
    expect(portable.locator('.board-open').filter(has_text=re.compile("Aula de geometria"))).to_be_visible()
    assert not errors, errors
    other.close()
    context.close()

def check_history(browser, url):
    with browser.new_context(viewport={"width": 1280, "height": 800}) as context:
        page = context.new_page()
        editor_on(page, url)
        button(page, "Novo quadro").click()
        status = page.locator(".doc-title small")
        undo, redo = button(page, "Desfazer"), button(page, "Refazer")
        title = page.get_by_label("Título do quadro")
        expect(status).to_have_text("Quadro novo")
        title.fill("Título provisório")
        expect(status).to_have_text("Alterações por salvar")
        title.press("Escape")
        expect(title).to_have_value("Quadro sem título")
        expect(status).to_have_text("Quadro novo")
        expect(undo).to_be_disabled()

        title.fill("Oficina de história")
        title.press("Enter")
        button(page, "Fluxograma").click()
        page.mouse.click(420, 350)
        button(page, "Texto").click()
        page.mouse.click(620, 470)
        field = page.get_by_label("Texto no quadro")
        field.fill("Texto base")
        field.press("Control+Enter")
        button(page, "Salvar").click()
        expect(status).to_have_text("Salvo na pasta")
        button(page, "Voltar para Meus quadros").click()
        card = page.locator(".board-card").filter(has_text="Oficina de história")
        card.click()
        button(page, "Selecionar").click()
        shape = page.locator('[data-kind="shape"]')
        origin = shape.get_attribute("transform")
        drag(page, (420, 350), (580, 380), steps=40)
        moved = shape.get_attribute("transform")
        assert moved != origin
        expect(status).to_have_text("Alterações por salvar")
        undo.click()
        expect(shape).to_have_attribute("transform", origin)
        expect(status).to_have_text("Salvo na pasta")
        expect(undo).to_be_disabled()

        page.mouse.move(420, 350)
        page.mouse.down()
        page.mouse.move(475, 385)
        expect(status).to_have_text("Alterações por salvar")
        page.mouse.move(420, 350)
        page.mouse.up()
        expect(status).to_have_text("Salvo na pasta")
        expect(undo).to_be_disabled()
        redo.click()
        expect(shape).to_have_attribute("transform", moved)
        expect(status).to_have_text("Alterações por salvar")
        page.keyboard.press("Control+z")
        expect(shape).to_have_attribute("transform", origin)

        caption = page.locator('[data-kind="text"]')
        caption.dblclick()
        field.fill("Descartar estas linhas")
        expect(status).to_have_text("Alterações por salvar")
        field.press("Escape")
        expect(field).to_have_count(0)
        expect(caption).to_have_text("Texto base")
        expect(status).to_have_text("Salvo na pasta")
        expect(undo).to_be_disabled()
        expect(redo).to_be_enabled()
        caption.dblclick()
        field.fill("Primeira linha")
        field.press("End")
        field.press("Enter")
        field.press_sequentially("Segunda linha")
        field.press("Control+Enter")
        expect(caption.locator("tspan")).to_have_text(["Primeira linha", "Segunda linha"])
        expect(redo).to_be_disabled()
        undo.click()
        expect(caption).to_have_text("Texto base")
        expect(status).to_have_text("Salvo na pasta")
        expect(undo).to_be_disabled()

        picker = page.get_by_label("Arquivo de imagem")
        picker.set_input_files([{"name": name, "mimeType": "image/png", "buffer": PNG}
                                for name in ("primeira.png", "segunda.png")])
        images = page.locator('[data-kind="image"]')
        expect(images).to_have_count(2)
        undo.click()
        expect(images).to_have_count(0)
        expect(status).to_have_text("Salvo na pasta")
        expect(undo).to_be_disabled()
        page.keyboard.press("Control+Shift+z")
        expect(images).to_have_count(2)
        undo.click()

        button(page, "Borracha").click()
        box = caption.bounding_box()
        drag(page, (420, 350), (box["x"] + box["width"] / 2, box["y"] + box["height"] / 2))
        expect(page.locator("[data-item]")).to_have_count(0)
        undo.click()
        expect(shape).to_have_count(1)
        expect(caption).to_have_text("Texto base")
        expect(undo).to_be_disabled()
        expect(status).to_have_text("Salvo na pasta")

        button(page, "Mover quadro").click()
        drag(page, (750, 363), (675, 413))
        button(page, "Aumentar zoom").click()
        scene = page.locator('[data-testid="canvas"] > g')
        view = scene.get_attribute("transform")
        expect(status).to_have_text("Salvo na pasta")
        expect(undo).to_be_disabled()
        expect(redo).to_be_enabled()
        button(page, "Salvar").click()
        expect(status).to_have_text("Salvo na pasta")
        button(page, "Voltar para Meus quadros").click()
        card.click()
        expect(scene).to_have_attribute("transform", view)

        # Salvar no meio de um traço conclui exatamente um gesto, inclusive no arquivo.
        page.mouse.move(760, 340)
        page.mouse.down()
        page.mouse.move(800, 375, steps=6)
        page.keyboard.press("Control+s")
        expect(status).to_have_text("Salvo na pasta")
        page.mouse.move(835, 390)
        page.mouse.up()
        ink = page.locator('[data-kind="ink"]')
        expect(ink).to_have_count(1)
        undo.click()
        expect(ink).to_have_count(0)
        expect(status).to_have_text("Alterações por salvar")
        button(page, "Voltar para Meus quadros").click()
        button(page, "Descartar").click()
        card.click()
        expect(ink).to_have_count(1)
        expect(status).to_have_text("Salvo na pasta")



def check_workspace_switching(browser, url):
    # O seletor nativo exige interação humana. Só a escolha do diretório é substituída.
    # Os handles, arquivos, permissões e gravações usam a API real do Chromium.
    context = browser.new_context(viewport={"width": 1120, "height": 720})
    page = context.new_page()
    page.set_default_timeout(6500)
    page.add_init_script("""window.showDirectoryPicker = async () => {
      const root = await navigator.storage.getDirectory();
      return root.getDirectoryHandle(sessionStorage.getItem('test-folder') || 'Sala A', {create:true});
    }""")
    page.goto(url)
    button(page, "Escolher outra pasta").click()
    button(page, "Novo quadro").click()
    page.get_by_label("Título do quadro").fill("Aula na pasta A")
    page.get_by_label("Título do quadro").press("Enter")
    button(page, "Salvar").click()
    expect(page.get_by_text("Salvo na pasta", exact=True)).to_be_visible()
    # Segurar a trava real da pasta permite editar durante a gravação sem depender de temporizadores.
    page.evaluate("""async () => {
      const root = await navigator.storage.getDirectory();
      const folder = await root.getDirectoryHandle('Sala A');
      const {value: file} = await folder.keys().next();
      const held = new Promise(resolve => { window.releaseTestWrite = resolve; });
      await new Promise(ready => navigator.locks.request('whiteboardstruct:' + folder.name + ':' + file,
        () => { ready(); return held; }));
    }""")
    button(page, "Salvar").click()
    expect(page.locator(".doc-title small")).to_have_text("Gravando…")
    name = page.get_by_label("Título do quadro")
    name.fill("Anotação durante a gravação")
    name.press("Enter")
    page.evaluate("window.releaseTestWrite()")
    expect(page.locator(".doc-title small")).to_have_text("Alterações por salvar")
    expect(page.get_by_role("status")).to_contain_text("Há alterações mais recentes")
    button(page, "Desfazer").click()
    expect(name).to_have_value("Aula na pasta A")
    expect(page.locator(".doc-title small")).to_have_text("Salvo na pasta")
    button(page, "Voltar para Meus quadros").click()
    expect(page.locator('.board-open').filter(has_text=re.compile("Aula na pasta A"))).to_be_visible()
    page.reload()
    expect(page.get_by_text("Sala A",exact=True)).to_be_visible()
    button(page, "Abrir biblioteca").click()
    expect(page.locator('.board-open').filter(has_text=re.compile("Aula na pasta A"))).to_be_visible()
    button(page, "Trocar pasta").click()
    page.evaluate("sessionStorage.setItem('test-folder','Sala B')")
    button(page, "Escolher outra pasta").click()
    expect(page.get_by_text("Sala B",exact=True)).to_be_visible()
    expect(page.locator('.board-open').filter(has_text=re.compile("Aula na pasta A"))).to_have_count(0)
    counts=page.evaluate("""async () => {
      const root=await navigator.storage.getDirectory();
      const names=async folder=>{const d=await root.getDirectoryHandle(folder);const items=[];for await(const k of d.keys())items.push(k);return items;};
      return [await names('Sala A'),await names('Sala B')];
    }""")
    assert len(counts[0])==1 and counts[0][0].endswith(".wbs") and not counts[1]
    context.close()


def check_legacy_board(browser, url, output):
    fixture = ROOT / "tests" / "fixtures" / "whiteboardstruct-0.1.0.wbs"
    with ZipFile(fixture) as package:
        original = json.loads(package.read("board.json"))
        image = package.read("assets/esquema.png")
    future = BytesIO()
    with ZipFile(future, "w") as package:
        package.writestr("board.json", json.dumps({"format": "WhiteboardStruct", "version": 72}))

    with browser.new_context(accept_downloads=True) as first:
        page = first.new_page()
        editor_on(page, url)
        picker = page.get_by_label("Abrir arquivo de quadro")
        picker.set_input_files(str(fixture))
        title = page.get_by_label("Título do quadro")
        expect(title).to_have_value(original["board"]["title"])
        revised = "Revisão da turma B"
        title.fill(revised)
        title.press("Enter")
        for data, message in [(future.getvalue(), "v72"), (fixture.read_bytes()[:-1], "incompleto")]:
            picker.set_input_files({"name": "outro.wbs", "mimeType": "application/zip", "buffer": data})
            expect(page.get_by_role("status")).to_contain_text(message)
            expect(title).to_have_value(revised)
            expect(page.get_by_role("dialog")).to_have_count(0)
            expect(page.locator("[data-item]")).to_have_count(7)
            expect(page.get_by_label("Restaurar zoom de 100%")).to_have_text("125%")
        picker.set_input_files(str(fixture))
        button(page, "Continuar editando").click()
        expect(title).to_have_value(revised)
        picker.set_input_files(str(fixture))
        button(page, "Salvar e abrir").click()
        expect(title).to_have_value(original["board"]["title"])
        button(page, "Voltar para Meus quadros").click()
        button(page, "Descartar").click()
        card = page.locator(".board-card").filter(has_text=revised)
        expect(card.locator("img")).to_be_visible()
        card.click()
        with page.expect_download() as download:
            button(page, "Exportar").click()
            button(page, "Exportar .wbs").click()
        transferred = output / "revisao-portatil.wbs"
        download.value.save_as(transferred)
    with ZipFile(transferred) as package:
        assert package.testzip() is None
        assert package.namelist().count("assets/esquema.png") == 1
        assert package.read("assets/esquema.png") == image
        assert json.loads(package.read("board.json")) == {
            **original, "board": {**original["board"], "title": revised},
        }

    with browser.new_context() as other:
        page = other.new_page()
        editor_on(page, url)
        for _ in range(2):
            page.get_by_label("Abrir arquivo de quadro").set_input_files(str(transferred))
            expect(page.get_by_label("Título do quadro")).to_have_value(revised)
            expect(page.locator('[data-kind="image"] image')).to_have_count(2)
            expect(page.get_by_label("Fundo do quadro", exact=True)).to_have_attribute("aria-pressed", "false")
            expect(page.get_by_label("Restaurar zoom de 100%")).to_have_text("125%")
            button(page, "Salvar").click()
            expect(page.get_by_text("Salvo na pasta", exact=True)).to_be_visible()
            button(page, "Voltar para Meus quadros").click()
        expect(page.locator(".board-card").filter(has_text=revised)).to_have_count(2)



def check_touch_viewport(browser, url):
    context = browser.new_context(viewport={"width": 390, "height": 844}, has_touch=True)
    page = context.new_page()
    page.set_default_timeout(6500)
    editor_on(page, url)
    button(page, "Novo quadro").click()
    assert page.evaluate("document.documentElement.scrollWidth === innerWidth")
    touch = context.new_cdp_session(page)

    def dispatch(kind, points):
        touch.send("Input.dispatchTouchEvent", {"type": kind, "touchPoints": [
            {"id": i + 1, "x": x, "y": y} for i, (x, y) in enumerate(points)
        ]})

    dispatch("touchStart", [(130, 380), (250, 380)])
    dispatch("touchMove", [(100, 402), (285, 402)])
    dispatch("touchEnd", [])
    assert int(page.get_by_label("Restaurar zoom de 100%").inner_text().strip("%")) > 100
    expect(page.locator('[data-kind="ink"]')).to_have_count(0)
    dispatch("touchStart", [(180, 450)])
    dispatch("touchMove", [(205, 475)])
    expect(page.locator(".doc-title small")).to_have_text("Alterações por salvar")
    dispatch("touchCancel", [])
    expect(page.locator('[data-kind="ink"]')).to_have_count(0)
    expect(page.locator(".doc-title small")).to_have_text("Quadro novo")
    expect(button(page, "Desfazer")).to_be_disabled()
    for title in ("Aula móvel", "Aula revisada"):
        name = page.get_by_label("Título do quadro")
        name.fill(title)
        name.press("Enter")
        button(page, "Salvar").click()
        expect(page.get_by_text("Salvo na pasta", exact=True)).to_be_visible()
    button(page, "Voltar para Meus quadros").click()
    expect(page.locator(".board-card")).to_have_count(1)
    expect(page.locator(".board-card h3")).to_have_text("Aula revisada")
    context.close()


def main():
    port=os.getenv('WBS_TEST_PORT','4383')
    url=f"http://127.0.0.1:{port}"
    server = subprocess.Popen(["node", "node_modules/vite/bin/vite.js", "preview", "--host", "127.0.0.1", "--port", port, "--strictPort"], cwd=ROOT)
    try:
        opener = urllib.request.build_opener(urllib.request.ProxyHandler({}))
        for _ in range(100):
            try:
                with opener.open(url, timeout=1):
                    break
            except OSError:
                time.sleep(.05)
        with sync_playwright() as pw, tempfile.TemporaryDirectory() as tmp:
            browser = pw.chromium.launch(executable_path=os.getenv("CHROMIUM_PATH") or None, args=["--no-sandbox", "--disable-dev-shm-usage"])
            run(browser, url, Path(tmp))
            check_selection_clipboard(browser, url)
            check_multiselect_clipboard(browser, url, Path(tmp))
            check_area_selection(browser, url)
            check_equations(browser, url, Path(tmp))
            check_pdf_import(browser, url, Path(tmp))
            check_pdf_errors(browser, url)
            check_connections(browser, url, Path(tmp))
            check_edge_styles(browser, url, Path(tmp))
            check_quick_steps(browser, url, Path(tmp))
            check_board_search(browser, url, Path(tmp))
            check_library_filters(browser, url, Path(tmp))
            check_library_folder_filters(browser, url, Path(tmp))
            check_flow_edit(browser, url, Path(tmp))
            check_flow_review(browser, url, Path(tmp))
            check_flow_layout(browser, url, Path(tmp))
            check_svg(browser, url, Path(tmp))
            check_templates(browser, url, Path(tmp))
            check_pictures(browser, url, Path(tmp))

            check_ruler(browser, url, Path(tmp))

            check_segment_eraser(browser, url, Path(tmp))
            check_arrangement(browser, url)
            check_background(browser, url, Path(tmp))
            check_groups_and_locks(browser, url)
            check_stacking(browser, url)
            check_locked_map(browser, url)
            check_history(browser, url)
            check_text_boxes(browser, url, Path(tmp))
            check_legacy_text_width(browser, url, ROOT / "tests" / "fixtures" / "whiteboardstruct-0.1.0.wbs")
            check_notes(browser, url, Path(tmp))
            check_minimap(browser, url, Path(tmp))
            check_touch_minimap(browser, url)
            check_recovery(browser, url, PNG)
            check_recovery_folders(browser, url, ROOT / "tests" / "fixtures" / "whiteboardstruct-0.1.0.wbs")
            check_legacy_board(browser, url, Path(tmp))
            check_mind_map(browser, url, Path(tmp))
            check_mind_map_keyboard(browser, url, Path(tmp))
            check_mind_map_touch(browser, url)
            check_branch_moves(browser, url)
            check_visibility(browser, url)
            check_layout_modes(browser, url)
            check_branch_placement(browser, url, Path(tmp))
            check_outline(browser, url, Path(tmp))
            check_png_export(browser, url, Path(tmp))
            check_scenes(browser, url, Path(tmp))
            check_scene_previews(browser, url)
            check_scene_frames(browser, url, Path(tmp))
            check_scene_presentation(browser, url, Path(tmp))
            check_free_presentation(browser, url)
            check_scene_annotations(browser, url, Path(tmp))
            check_incorporated_annotations(browser, url, Path(tmp))
            check_presets(browser, url, Path(tmp))
            check_pressure_ink(browser, url, Path(tmp))
            check_palm_and_eraser(browser, url)
            check_laser_presentation(browser, url, Path(tmp))
            check_laser_fullscreen(browser, url)
            check_workspace_switching(browser, url)
            check_activation_queue(browser, url, ROOT / "tests" / "fixtures" / "whiteboardstruct-0.1.0.wbs")
            check_file_conflicts(browser, url)
            check_folder_conflicts(browser, url)
            check_touch_viewport(browser, url)
            browser.close()
        print("Editor, histórico, recuperação, conflitos, biblioteca, clipboard, grupos, bloqueio e portabilidade verificados.")
    finally:
        server.terminate()
        server.wait(timeout=10)


if __name__ == "__main__":
    main()
