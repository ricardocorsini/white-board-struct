import { mathjax } from 'mathjax-full/js/mathjax.js';
import { TeX } from 'mathjax-full/js/input/tex.js';
import { SVG } from 'mathjax-full/js/output/svg.js';
import { liteAdaptor } from 'mathjax-full/js/adaptors/liteAdaptor.js';
import { RegisterHTMLHandler } from 'mathjax-full/js/handlers/html.js';
import type { LiteElement } from 'mathjax-full/js/adaptors/lite/Element.js';
import 'mathjax-full/js/input/tex/ams/AmsConfiguration.js';
import { equationMaxLength } from './equation.ts';
import type { EquationSource, EquationRender } from './equation.ts';

const adaptor = liteAdaptor();
RegisterHTMLHandler(adaptor);
const tex = new TeX({ packages: ['base', 'ams'], maxBuffer: 8000, maxMacros: 500,
  formatError: (_jax: unknown, error: Error) => { throw new Error(error.message); } });
const svg = new SVG({ fontCache: 'none' });
const document = mathjax.document('', { InputJax: tex, OutputJax: svg });
const cache = new Map<string, EquationRender>();
let cacheBytes = 0;
export function renderMath({ source, size, color }: EquationSource): EquationRender {
  if (!source.trim() || source.length > equationMaxLength) throw new Error(`Digite uma expressão de até ${equationMaxLength} caracteres.`);
  if (!(size >= 8 && size <= 512) || !/^#[a-f\d]{6}$/i.test(color)) throw new Error('Tamanho ou cor inválidos.');
  const key = JSON.stringify([source, size, color]), previous = cache.get(key);
  if (previous) return previous;
  // Do not enable extensions that insert HTML, links or external resources.
  const node = document.convert(source, { display: true });
  const graphic = adaptor.firstChild(node) as LiteElement;
  let markup = adaptor.outerHTML(graphic);
  const view = /viewBox="([^"]+)"/.exec(markup)?.[1].split(/\s+/).map(Number);
  if (!view || view.length !== 4 || !view.every(Number.isFinite) || !(view[2] > 0 && view[3] > 0))
    throw new Error('A expressão não produziu uma região matemática visível.');
  const width = view[2] / 1000 * size, height = view[3] / 1000 * size;
  if (markup.length > 2000000 || width > 20000 || height > 20000) throw new Error('Simplifique esta expressão: o desenho excede o limite.');
  markup = markup.replace(/currentColor/g, color).replace(/width="[^"]*"/, `width="${width}"`)
    .replace(/height="[^"]*"/, `height="${height}"`);
  if (!markup.includes('xmlns=')) markup = markup.replace('<svg ', '<svg xmlns="http://www.w3.org/2000/svg" ');
  const result = { svg: markup, width, height, url: 'data:image/svg+xml;charset=utf-8,' + encodeURIComponent(markup) };
  const bytes = result.svg.length + result.url.length;
  while (cache.size && (cache.size >= 64 || cacheBytes + bytes > 8000000)) {
    const first=cache.keys().next().value!,old=cache.get(first)!;
    cacheBytes-=old.svg.length+old.url.length;cache.delete(first);
  }
  if(bytes<=8000000){cache.set(key,result);cacheBytes+=bytes;}
  return result;
}
