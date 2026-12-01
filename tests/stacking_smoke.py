"""A mesma pilha deve produzir o mesmo resultado no clique, na miniatura e no .wbs."""
import base64
import json
import re
from io import BytesIO
from zipfile import ZipFile

from playwright.sync_api import expect


def check_stacking(browser, url):
    with browser.new_context(viewport={"width": 1280, "height": 850}) as context:
        page = context.new_page()
        page.set_default_timeout(6500)
        page.goto(url)

        def button(name):
            return page.get_by_role("button", name=name, exact=True)

        button("Abrir biblioteca").click()
        photo_url = page.evaluate("""() => {
          const canvas = document.createElement('canvas');
          canvas.width = canvas.height = 16;
          const ctx = canvas.getContext('2d');
          ctx.fillStyle = '#154dcb';
          ctx.fillRect(0, 0, 16, 16);
          return canvas.toDataURL();
        }""")
        board = dict(id="pilha", title="Camadas da aula", created="2026-11-29T12:00:00Z",
                     grid=False, assets={"foto": "image/png"}, items=[
            dict(id="forma", kind="shape", shape="process", label="", color="#dc4838",
                 x=-150, y=-80, w=200, h=144, group="explicacao"),
            dict(id="foto", kind="image", asset="foto", alt="Foto da aula", x=-100, y=-80, w=160, h=144),
            dict(id="seta", kind="edge", color="#26334b", **{"from": "forma", "to": "fixo"}),
            dict(id="fixo", kind="shape", shape="process", label="", color="#394ad0",
                 x=170, y=-80, w=95, h=144, locked=True),
            dict(id="texto", kind="text", color="#141414", text="AULA", x=-84, y=-65, size=42, group="explicacao"),
        ])
        raw = BytesIO()
        with ZipFile(raw, "w") as archive:
            archive.writestr("board.json", json.dumps(dict(
                format="WhiteboardStruct", version=1, board=board, camera=dict(x=0, y=0, zoom=1))))
            archive.writestr("assets/foto.png", base64.b64decode(photo_url.split(",", 1)[1]))
        page.get_by_label("Abrir arquivo de quadro").set_input_files(dict(
            name="pilha.wbs", mimeType="application/zip", buffer=raw.getvalue()))

        canvas = page.get_by_test_id("canvas")
        original = ["seta", "forma", "foto", "fixo", "texto"]
        front = ["seta", "foto", "fixo", "forma", "texto"]
        stack = page.get_by_role("combobox", name="Sobreposição", exact=True)
        line = canvas.locator('[data-item="seta"] path').first
        expect(canvas.locator("[data-item]")).to_have_count(5)
        expect(canvas.locator('[data-item="foto"] image')).to_have_attribute("href", re.compile("blob:"))
        initial_line = line.get_attribute("d")

        def order():
            return canvas.locator("[data-item]").evaluate_all("nodes => nodes.map(el => el.dataset.item)")

        def screen(x, y):
            return canvas.locator(":scope > g").evaluate("""(el, point) => {
              const p = new DOMPoint(...point).matrixTransform(el.getScreenCTM());
              return [p.x, p.y];
            }""", [x, y])

        def hit(x, y):
            return page.evaluate("""([x, y]) =>
              document.elementFromPoint(x, y)?.closest('[data-item]')?.dataset.item""", screen(x, y))

        def click(x, y):
            page.mouse.click(*screen(x, y))

        def save_and_preview():
            button("Salvar").click()
            expect(page.get_by_text("Salvo na pasta", exact=True)).to_be_visible()
            button("Voltar para Meus quadros").click()
            card = page.locator('.board-open').filter(has_text=re.compile("Camadas da aula"))
            preview = card.locator("img")
            expect(preview).to_be_visible()
            # Contagem evita uma coordenada dependente da fonte ou do recorte exato da miniatura.
            blue = preview.evaluate("""async img => {
              await img.decode();
              const canvas = document.createElement('canvas');
              canvas.width = img.naturalWidth;
              canvas.height = img.naturalHeight;
              const ctx = canvas.getContext('2d');
              ctx.drawImage(img, 0, 0);
              const pixels = ctx.getImageData(0, 0, canvas.width, canvas.height).data;
              let count = 0;
              for (let i = 0; i < pixels.length; i += 4) {
                if (pixels[i] < 40 && pixels[i + 1] > 55 && pixels[i + 1] < 105 && pixels[i + 2] > 165) count++;
              }
              return count;
            }""")
            card.click()
            expect(canvas.locator("[data-item]")).to_have_count(5)
            button("Selecionar").click()
            return blue

        assert order() == original
        assert hit(0, 35) == "foto"
        assert hit(-46, -38) == "texto"
        assert hit(55, -8) == "foto"  # A seta passa sob a foto.
        assert hit(110, -8) == "seta"
        before_blue = save_and_preview()
        assert before_blue > 1500
        assert order() == original

        click(110, -8)
        stack.select_option(label="Trazer à frente")
        expect(page.get_by_text("As setas ficam atrás dos objetos.", exact=False)).to_be_visible()
        click(211, 45)
        stack.select_option(label="Enviar ao fundo")
        expect(page.get_by_text("Desbloqueie os objetos selecionados", exact=False)).to_be_visible()
        assert order() == original

        click(0, 35)
        stack.select_option(label="Avançar")
        assert order() == ["seta", "forma", "fixo", "foto", "texto"]
        stack.select_option(label="Recuar")
        assert order() == original
        stack.select_option(label="Enviar ao fundo")
        assert hit(0, 35) == "forma"
        stack.select_option(label="Recuar")
        expect(page.get_by_text("A seleção já está no fundo.", exact=True)).to_be_visible()
        button("Desfazer").click()
        assert order() == original

        click(-132, 36)  # Um membro seleciona também o texto que está no topo.
        expect(canvas.locator("[data-selection-box]")).to_have_attribute("data-selection-box", "2")
        stack.select_option(label="Trazer à frente")
        assert order() == front
        assert hit(0, 35) == "forma"
        assert line.get_attribute("d") == initial_line
        stack.select_option(label="Avançar")
        expect(page.get_by_text("A seleção já está na frente.", exact=True)).to_be_visible()
        stack.press("Control+z")
        assert order() == original  # O limite não cria um passo de histórico.
        button("Refazer").click()
        assert order() == front
        blue_after = save_and_preview()
        assert blue_after < before_blue / 3, (before_blue, blue_after)
        assert order() == front
        click(0, 35)
        expect(canvas.locator("[data-selection-box]")).to_have_attribute("data-selection-box", "2")
        expect(canvas.locator('[data-item="fixo"]')).to_have_attribute("data-locked", "true")
        assert line.get_attribute("d") == initial_line
