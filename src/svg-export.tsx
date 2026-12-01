import {renderToStaticMarkup} from 'react-dom/server';
import {StaticScene} from './scene';
import type {rasterScene} from './scene';
import type {PngFrame} from './png-size';
import {renderEquation} from './equation';
import font500 from '@fontsource/barlow/files/barlow-latin-500-normal.woff2?url';
import font600 from '@fontsource/barlow/files/barlow-latin-600-normal.woff2?url';
import font700 from '@fontsource/barlow/files/barlow-latin-700-normal.woff2?url';
import italic500 from '@fontsource/barlow/files/barlow-latin-500-italic.woff2?url';
import italic700 from '@fontsource/barlow/files/barlow-latin-700-italic.woff2?url';

const dataUrl=(blob:Blob)=>new Promise<string>((resolve,reject)=>{const reader=new FileReader();reader.onload=()=>resolve(String(reader.result));reader.onerror=()=>reject(Error('Não foi possível incorporar um recurso ao SVG.'));reader.readAsDataURL(blob)});
let fonts:Promise<string>|undefined;
function fontStyles(){
  if(!fonts)fonts=Promise.all(([['500','normal',font500],['600','normal',font600],['700','normal',font700],['500','italic',italic500],['700','italic',italic700]]).map(async([weight,style,url])=>{
    const response=await fetch(url);if(!response.ok)throw Error('Não foi possível carregar uma fonte local para o SVG.');
    return `@font-face{font-family:Barlow;font-weight:${weight};font-style:${style};src:url(${await dataUrl(new Blob([await response.arrayBuffer()],{type:'font/woff2'}))}) format('woff2')}`;
  })).then(v=>v.join('\n')).catch(e=>{fonts=undefined;throw e});return fonts;
}
export async function renderSvg(scene:ReturnType<typeof rasterScene>,frame:PngFrame,background:'board'|'transparent',title:string,description:string){
  const urls:Record<string,string>={},equations:Record<string,string>={};
  for(const item of scene.items){
    if(item.kind==='image'&&!urls[item.asset]){const asset=scene.assets[item.asset];if(!asset)throw Error('Imagem ausente no quadro.');urls[item.asset]=await dataUrl(new Blob([asset.bytes],{type:asset.mime}));}
    if(item.kind==='equation'){
      const result=await renderEquation(item);
      equations[item.id]=result.svg.replace(/width="[^"]*"/,`width="${item.w}"`).replace(/height="[^"]*"/,`height="${item.h}"`).replace('<svg ','<svg preserveAspectRatio="none" ');
    }
  }
  const {x,y,width,height,scale}=frame,w=width/scale,h=height/scale,bg=scene.background,pitch=bg.step,pattern='export-paper',clip='export-scene';
  const markup=renderToStaticMarkup(<svg xmlns="http://www.w3.org/2000/svg" width={width} height={height} viewBox={`${x} ${y} ${w} ${h}`} role="img" aria-labelledby="export-title export-description" fontFamily="Barlow, sans-serif">
    <title id="export-title">{title}</title><desc id="export-description">{description}</desc><defs><style>{await fontStyles()}</style>
      {background==='board'&&bg.style!=='plain'&&<pattern id={pattern} width={pitch} height={pitch} patternUnits="userSpaceOnUse">{bg.style==='dotted'?<circle cx="0" cy="0" r="1" fill="#9299a8"/>:<path d={bg.style==='squared'?`M0 ${pitch}V0H${pitch}`:`M0 0H${pitch}`} fill="none" stroke="#9299a8" strokeWidth="1"/>}</pattern>}
      {scene.clip&&<clipPath id={clip}><rect x={scene.clip.x} y={scene.clip.y} width={scene.clip.w} height={scene.clip.h}/></clipPath>}
    </defs>
    {background==='board'&&<><rect x={x} y={y} width={w} height={h} fill={bg.color}/>{bg.style!=='plain'&&<rect x={x} y={y} width={w} height={h} fill={`url(#${pattern})`}/>}</>}
    <g clipPath={scene.clip?`url(#${clip})`:undefined}><StaticScene scene={scene} urls={urls} equations={equations}/></g>
  </svg>);
  const blob=new Blob([markup],{type:'image/svg+xml;charset=utf-8'});
  if(blob.size>128*1024*1024)throw Error('O SVG excede 128 MiB. Exporte uma seleção menor.');return blob;
}
