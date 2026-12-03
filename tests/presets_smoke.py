"""Persistência local do estojo e portabilidade da aparência da tinta."""
from json import loads
from re import compile
from zipfile import ZipFile

from playwright.sync_api import expect

from presentation_smoke import SCENES, presentation_file
from scenes_smoke import button, open_file


FAVORITES = ["Azul fina", "Marca-texto da aula", "Cota coral"]


def configure(page):
    manage = button(page, "Gerenciar estojo de ferramentas")
    dialog = page.get_by_role("dialog", name="Estojo de ferramentas")
    manage.click()
    for index, old_name, width, tip in [(0, "Caneta azul", "2", "arrow"), (2, "Caneta coral com seta", "7", "both")]:
        button(dialog, old_name).click()
        dialog.get_by_label("Nome").fill(FAVORITES[index])
        dialog.get_by_label("Espessura").select_option(width)
        dialog.get_by_label("Pontas").select_option(tip)
        button(dialog, "Salvar favorito").click()
    button(dialog, "Marca-texto âmbar").click()
    dialog.get_by_label("Nome").fill(FAVORITES[1])
    dialog.get_by_label("Espessura").select_option("4")
    opacity = dialog.get_by_role("slider", name="Opacidade do favorito")
    for _ in range(5):
        opacity.press("ArrowRight")
    expect(opacity).to_have_value("40")
    button(dialog, "Salvar favorito").click()
    button(dialog, "Mover " + FAVORITES[1] + " para cima").click()
    expect(dialog.locator(".preset-choice span")).to_have_text(FAVORITES)
    button(dialog, "Fechar").click()

    button(page, "Aplicar favorito: " + FAVORITES[2]).press("Enter")
    manage.click()
    button(dialog, "Novo").click()
    expect(dialog.get_by_label("Espessura")).to_have_value("7")
    expect(dialog.get_by_label("Pontas")).to_have_value("both")
    dialog.get_by_label("Nome").fill("Cota da próxima aula")
    button(dialog, "Adicionar favorito").click()
    expect(dialog.locator(".preset-choice span")).to_have_text(FAVORITES + ["Cota da próxima aula"])
    button(dialog, "Fechar").press("Enter")


def styles(ink):
    return ink.evaluate_all("""items => items.map(item => {
      const line = item.querySelector('path[opacity]');
      return { d: line.getAttribute('d'), color: line.getAttribute('stroke'),
        width: +line.getAttribute('stroke-width'), opacity: +line.getAttribute('opacity') };
    })""")


def draw(page, *points):
    page.mouse.move(*points[0])
    page.mouse.down()
    for point in points[1:]:
        page.mouse.move(*point, steps=7)
    page.mouse.up()


def check_presets(browser, url, output, capture=False):
    source, _ = presentation_file()
    with browser.new_context(viewport={"width": 390, "height": 844}, accept_downloads=True) as context:
        page = context.new_page()
        errors = []
        page.on("pageerror", lambda error: errors.append(str(error)))
        page.add_init_script("Element.prototype.requestFullscreen = () => Promise.reject(new Error('sem tela cheia'));")
        open_file(page, url, source)
        configure(page)
        expect(page.get_by_role("group", name="Favoritos de ferramentas").locator(".tool-preset")).to_have_count(3)
        save = button(page, "Salvar")
        save.click()
        expect(page.locator(".doc-title small")).to_have_text("Salvo na pasta")
        page.reload()
        button(page, "Abrir biblioteca").click()
        page.locator('.board-open').filter(has_text=compile("Aula em três cenas")).click()
        canvas = page.get_by_test_id("canvas")
        expect(canvas).to_be_visible()
        ink = canvas.locator('[data-kind="ink"]')
        quick = page.get_by_role("group", name="Favoritos de ferramentas")
        for n, name in enumerate(FAVORITES, 1):
            expect(button(quick, "Aplicar favorito: " + name)).to_have_attribute("aria-keyshortcuts", str(n))
        assert quick.evaluate("""node => [...node.children].every(button => {
          const rect = button.getBoundingClientRect();
          return rect.width > 0 && rect.left >= 0 && rect.right <= innerWidth;
        })""")
        if capture:
            page.screenshot(path=output / "estojo-390.png")

        # The same shortcuts select a style during projection without dropping the editor selection.
        button(page, "Selecionar").click()
        canvas.locator('[data-item="a"]').click()
        expect(canvas.locator('[data-selection-box="1"]')).to_have_count(1)
        button(page, "Apresentar").click()
        bar = page.get_by_role("region", name="Apresentação por cenas")
        status = bar.locator(".presentation-preset")
        for n, name in enumerate(FAVORITES, 1):
            canvas.press(str(n))
            expect(status).to_have_text(name)
        canvas.press("l")
        expect(button(bar, "Apontador laser")).to_have_attribute("aria-pressed", "true")
        canvas.press("PageDown")
        expect(bar.get_by_label("Índice de cenas")).to_have_value("resolucao")
        expect(status).to_have_text(FAVORITES[2])
        assert bar.evaluate("el => el.scrollWidth <= el.clientWidth")
        expect(ink).to_have_count(0)
        if capture:
            page.screenshot(path=output / "estojo-apresentacao-390.png")
        canvas.press("Escape")
        expect(button(page, "Apresentar")).to_be_focused()
        expect(canvas.locator('[data-selection-box="1"]')).to_have_count(1)
        expect(page.get_by_label("Pontas da caneta")).to_have_value("both")
        expect(button(page, "Desfazer")).to_be_disabled()

        button(quick, "Aplicar favorito: " + FAVORITES[0]).press("Enter")
        expect(page.get_by_label("Pontas da caneta")).to_have_value("arrow")
        draw(page, (121, 248), (210, 250), (261, 298))
        canvas.press("2")
        expect(page.get_by_label("Opacidade do marca-texto")).to_have_value("40")
        draw(page, (130, 372), (264, 386))
        button(quick, "Aplicar favorito: " + FAVORITES[2]).click()
        expect(page.get_by_label("Pontas da caneta")).to_have_value("both")
        draw(page, (128, 568), (255, 541))
        expect(ink).to_have_count(3)
        original = styles(ink)
        assert [v["d"].count("M ") for v in original] == [2, 1, 3]
        assert [v["width"] for v in original] == [2, 16, 7]
        assert [v["opacity"] for v in original] == [1, 0.4, 1]
        assert [v["color"] for v in original] == ["#394ad0", "#bd721f", "#d95647"]
        canvas.press("Control+z")
        expect(ink).to_have_count(2)
        canvas.press("Control+Shift+z")
        expect(ink).to_have_count(3)
        assert styles(ink) == original

        button(page, "Gerenciar estojo de ferramentas").click()
        dialog = page.get_by_role("dialog", name="Estojo de ferramentas")
        button(dialog, FAVORITES[1]).click()
        dialog.get_by_label("Espessura").select_option("12")
        button(dialog, "Salvar favorito").click()
        button(dialog, "Restaurar padrões").click()
        expect(dialog.locator(".preset-choice span")).to_have_text(["Caneta azul", "Caneta coral com seta", "Marca-texto âmbar"])
        button(dialog, "Fechar").click()
        assert styles(ink) == original
        save.click()
        expect(page.locator(".doc-title small")).to_have_text("Salvo na pasta")
        with page.expect_download() as download:
            button(page, "Exportar").click()
            button(page, "Exportar .wbs").click()
        exported = output / "aula-estojo.wbs"
        download.value.save_as(exported)
        with ZipFile(exported) as archive:
            manifest = loads(archive.read("board.json"))
            assert manifest["version"] == 4
            assert manifest["board"]["scenes"] == SCENES
            packed = [item for item in manifest["board"]["items"] if item["kind"] == "ink"]
            assert [item.get("tip") for item in packed] == ["arrow", None, "both"]
            assert [item.get("opacity") for item in packed] == [None, 0.4, None]
            assert "presets" not in manifest["board"]
        assert not errors, errors
    with browser.new_context(viewport={"width": 980, "height": 740}) as context:
        receiver = context.new_page()
        open_file(receiver, url, str(exported))
        expect(button(receiver, "Aplicar favorito: Caneta azul")).to_be_visible()
        imported = receiver.get_by_test_id("canvas").locator('[data-kind="ink"]')
        expect(imported).to_have_count(3)
        assert styles(imported) == original
