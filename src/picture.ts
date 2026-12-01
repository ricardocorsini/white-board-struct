import type { Bounds, Picture } from './model.ts';
export type Crop = Bounds;
export type QuarterTurn = 0 | 1 | 2 | 3;
export const fullCrop: Crop = { x:0,y:0,w:1,h:1 };
export function validCrop(value: unknown): value is Crop {
  if(!value || typeof value!=='object')return false;
  const b=value as Crop;
  return [b.x,b.y,b.w,b.h].every(Number.isFinite) && b.x>=0 && b.y>=0 && b.w>0 && b.h>0 && b.x+b.w<=1+1e-9 && b.y+b.h<=1+1e-9;
}
export function quarterTurn(value: unknown): value is QuarterTurn {
  return Number.isInteger(value) && Number(value)>=0 && Number(value)<=3;
}
export function pictureFrame(picture: Picture) {
  const turn=picture.turn ?? 0,crop=picture.crop ?? fullCrop;
  const width=turn%2?picture.h:picture.w,height=turn%2?picture.w:picture.h;
  const transform=turn===1?`translate(${picture.w} 0) rotate(90)`:turn===2?`translate(${picture.w} ${picture.h}) rotate(180)`
    :turn===3?`translate(0 ${picture.h}) rotate(270)`:undefined;
  return {turn,crop,width,height,transform};
}
export function editPicture(picture: Picture,crop: Crop,turn: QuarterTurn,alt: string): Picture {
  if(!validCrop(crop)||!quarterTurn(turn)||alt.length>1024)throw new Error('Recorte, giro ou descrição inválidos.');
  const old=pictureFrame(picture);
  const width=old.width/old.crop.w*crop.w,height=old.height/old.crop.h*crop.h;
  const w=turn%2?height:width,h=turn%2?width:height;
  const next:Picture={...picture,x:picture.x+(picture.w-w)/2,y:picture.y+(picture.h-h)/2,w,h,alt};
  if(crop.x || crop.y || crop.w!==1 || crop.h!==1)next.crop={...crop};else delete next.crop;
  if(turn)next.turn=turn;else delete next.turn;
  return next;
}
