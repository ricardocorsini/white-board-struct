import type { Bounds, Figure, Point, Port, ShapeKind } from './model.ts';
import { flatten } from './edge-path.ts';
export const shapeNames: Record<ShapeKind,string>={process:'Processo',decision:'Decisão',terminal:'Início / fim','input-output':'Entrada/Saída',document:'Documento'};
export const shapeKinds=Object.keys(shapeNames) as ShapeKind[];
export const validShape=(v:unknown):v is ShapeKind=>typeof v==='string'&&Object.hasOwn(shapeNames,v);
const cache=new Map<string,{d:string;points:Point[];label:Bounds}>();
export function shapeGeometry(shape:ShapeKind,w:number,h:number){
  const key=`${shape}:${w}:${h}`,cached=cache.get(key);if(cached)return cached;
  let d:string,points:Point[];
  let label={x:0,y:0,w,h};
  if(shape==='document'){
    d=`M0 0H${w}V${.85*h}Q${.75*w} ${.55*h} ${.5*w} ${.85*h}Q${.25*w} ${1.15*h} 0 ${.85*h}Z`;
    points=[{x:0,y:0},{x:w,y:0},...flatten({x:w,y:.85*h},{x:.75*w,y:.55*h},{x:.5*w,y:.85*h}),
      ...flatten({x:.5*w,y:.85*h},{x:.25*w,y:1.15*h},{x:0,y:.85*h}).slice(1)];
    label={x:.08*w,y:.08*h,w:.84*w,h:.56*h};
  }else if(shape==='input-output'){
    points=[{x:.18*w,y:0},{x:w,y:0},{x:.82*w,y:h},{x:0,y:h}];
    d=points.map((p,i)=>`${i?'L':'M'}${p.x} ${p.y}`).join('')+'Z';label={x:.22*w,y:.1*h,w:.56*w,h:.8*h};
  }else if(shape==='decision'){
    points=[{x:w/2,y:0},{x:w,y:h/2},{x:w/2,y:h},{x:0,y:h/2}];
    d=points.map((p,i)=>`${i?'L':'M'}${p.x} ${p.y}`).join('')+'Z';
  }else if(shape==='terminal'){
    points=Array.from({length:64},(_,i)=>({x:w/2+w/2*Math.cos(i*Math.PI/32),y:h/2+h/2*Math.sin(i*Math.PI/32)}));
    d=`M0 ${h/2}A${w/2} ${h/2} 0 1 0 ${w} ${h/2}A${w/2} ${h/2} 0 1 0 0 ${h/2}Z`;
  }else{
    points=[{x:0,y:0},{x:w,y:0},{x:w,y:h},{x:0,y:h}];
    d=`M7 0H${w-7}Q${w} 0 ${w} 7V${h-7}Q${w} ${h} ${w-7} ${h}H7Q0 ${h} 0 ${h-7}V7Q0 0 7 0Z`;
  }
  const result={d,points,label};if(cache.size>=64)cache.clear();cache.set(key,result);return result;
}
export function shapeLabel(figure:Figure):Bounds{return shapeGeometry(figure.shape,figure.w,figure.h).label;}
export function newShapeAnchor(f:Figure,towards:Point,port:Port):Point{
  const c={x:f.w/2,y:f.h/2};let dx=towards.x-f.x-c.x,dy=towards.y-f.y-c.y;
  if(port!=='auto'){dx=port==='east'?1:port==='west'?-1:0;dy=port==='south'?1:port==='north'?-1:0;}
  if(!dx&&!dy)dx=1;
  const points=shapeGeometry(f.shape,f.w,f.h).points,cross=(a:Point,b:Point)=>a.x*b.y-a.y*b.x;
  let distance=Infinity;
  for(let i=0;i<points.length;i++){
    const a=points[i],b=points[(i+1)%points.length],v={x:b.x-a.x,y:b.y-a.y},q={x:a.x-c.x,y:a.y-c.y};
    const determinant=cross({x:dx,y:dy},v);if(Math.abs(determinant)<1e-12)continue;
    const t=cross(q,v)/determinant,u=cross(q,{x:dx,y:dy})/determinant;
    if(t>=0&&u>=-1e-8&&u<=1+1e-8)distance=Math.min(distance,t);
  }
  return Number.isFinite(distance)?{x:f.x+c.x+distance*dx,y:f.y+c.y+distance*dy}:{x:f.x+f.w,y:f.y+f.h/2};
}
export function inFigure(f:Figure,p:Point):boolean{
  const x=p.x-f.x,y=p.y-f.y;if(x<0||y<0||x>f.w||y>f.h)return false;
  if(f.shape==='terminal')return ((x-f.w/2)/(f.w/2))**2+((y-f.h/2)/(f.h/2))**2<=1;
  const points=shapeGeometry(f.shape,f.w,f.h).points;let yes=false;
  for(let i=0,j=points.length-1;i<points.length;j=i++){
    const a=points[i],b=points[j];if((a.y>y)!==(b.y>y)&&x<(b.x-a.x)*(y-a.y)/(b.y-a.y)+a.x)yes=!yes;
  }
  return yes;
}
