import { useEffect,useRef,useState } from 'react';
import type { PointerEvent as ReactPointerEvent } from 'react';
import type { Asset,Picture } from './model';
import { editPicture,fullCrop,pictureFrame,validCrop } from './picture';
import type { Crop,QuarterTurn } from './picture';
import { PictureGraphic } from './PictureGraphic';
import { Modal } from './ui';

export function PictureDialog({picture,asset,onApply,onClose}:{picture:Picture;asset:Asset;onApply(p:Picture):void;onClose():void}){
  const [crop,setCrop]=useState<Crop>(picture.crop ?? fullCrop),[turn,setTurn]=useState<QuarterTurn>(picture.turn ?? 0);
  const [alt,setAlt]=useState(picture.alt),[url,setUrl]=useState<string>();
  const svg=useRef<SVGSVGElement>(null),drag=useRef<{id:number;corner:string;crop:Crop}|undefined>(undefined);
  useEffect(()=>{const url=URL.createObjectURL(new Blob([asset.bytes],{type:asset.mime}));setUrl(url);return()=>URL.revokeObjectURL(url);},[asset]);
  const original=pictureFrame(picture),ratio=(original.width/original.crop.w)/(original.height/original.crop.h);
  const previewWidth=Math.min(360,260*ratio),previewHeight=previewWidth/ratio;
  const valid=validCrop(crop),shown=valid?editPicture(picture,crop,turn,alt):picture;
  const move=(e:ReactPointerEvent<SVGRectElement>)=>{
    const g=drag.current,matrix=svg.current?.getScreenCTM();if(!g || g.id!==e.pointerId || !matrix)return;
    const p=new DOMPoint(e.clientX,e.clientY).matrixTransform(matrix.inverse()),b=g.crop;
    const left=g.corner.includes('w')?Math.max(0,Math.min(b.x+b.w-.01,p.x)):b.x;
    const right=g.corner.includes('e')?Math.min(1,Math.max(b.x+.01,p.x)):b.x+b.w;
    const top=g.corner.includes('n')?Math.max(0,Math.min(b.y+b.h-.01,p.y)):b.y;
    const bottom=g.corner.includes('s')?Math.min(1,Math.max(b.y+.01,p.y)):b.y+b.h;
    setCrop({x:left,y:top,w:right-left,h:bottom-top});
  };
  return <Modal title="Editar imagem" onClose={onClose}>
    <form className="preset-form" onSubmit={e=>{e.preventDefault();if(valid)onApply(shown);}}>
      <p>Arraste os cantos sobre a imagem original ou informe o recorte em porcentagem.</p>
      <svg ref={svg} width={previewWidth} height={previewHeight} viewBox="0 0 1 1" preserveAspectRatio="none"
        aria-label="Recorte sobre a imagem original" style={{maxWidth:'100%',overflow:'visible',touchAction:'none',margin:10}}>
        <image href={url} width="1" height="1" preserveAspectRatio="none" />
        {valid && <>
          <rect x={crop.x} y={crop.y} width={crop.w} height={crop.h} fill="#ffffff22" stroke="#a71953" vectorEffect="non-scaling-stroke" strokeWidth="2" pointerEvents="none" />
          {['nw','ne','sw','se'].map(corner=><rect key={corner} data-crop-corner={corner}
            x={(corner.includes('w')?crop.x:crop.x+crop.w)-.02} y={(corner.includes('n')?crop.y:crop.y+crop.h)-.02}
            width=".04" height=".04" fill="white" stroke="#a71953" vectorEffect="non-scaling-stroke" strokeWidth="2"
            onPointerDown={e=>{e.currentTarget.setPointerCapture(e.pointerId);drag.current={id:e.pointerId,corner,crop};}}
            onPointerMove={move} onPointerUp={()=>{drag.current=undefined;}}
            onPointerCancel={()=>{if(drag.current)setCrop(drag.current.crop);drag.current=undefined;}} />)}
        </>}
      </svg>
      <div style={{display:'grid',gridTemplateColumns:'1fr 1fr',gap:8}}>
        {([['x','Esquerda'],['y','Topo'],['w','Largura'],['h','Altura']] as const).map(([key,label])=>
          <label key={key}>{label} (%)<input aria-label={`${label} do recorte em porcentagem`} type="number" min="0" max="100" step="any"
            value={Number.isFinite(crop[key])?Math.round(crop[key]*1000000)/10000:''} required
            onChange={e=>setCrop({...crop,[key]:e.target.valueAsNumber/100})} /></label>)}
      </div>
      <div role="group" aria-label="Giro da imagem">
        <button className="btn" type="button" onClick={()=>setTurn(((turn+3)%4) as QuarterTurn)}>Girar 90° à esquerda</button>
        <button className="btn" type="button" onClick={()=>setTurn(((turn+1)%4) as QuarterTurn)}>Girar 90° à direita</button>
        <output aria-label="Giro atual">{turn*90}°</output>
      </div>
      <label>Texto alternativo<textarea maxLength={1024} rows={2} value={alt} onChange={e=>setAlt(e.target.value)} /></label>
      <button className="btn" type="button" onClick={()=>{setCrop(fullCrop);setTurn(0);}}>Restaurar imagem original</button>
      {!valid && <p role="alert">O recorte precisa ter área positiva e permanecer dentro da imagem original.</p>}
      <svg role="img" aria-label="Prévia do recorte e giro" width="100%" height="130" viewBox={`0 0 ${shown.w} ${shown.h}`}>
        <PictureGraphic picture={shown} url={url} />
      </svg>
      <div className="modal-actions"><button className="btn" type="button" onClick={onClose}>Cancelar</button>
        <button className="btn primary" type="submit" disabled={!valid}>Aplicar imagem</button></div>
    </form>
  </Modal>;
}
