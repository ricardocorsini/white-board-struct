import type { Bounds, Edge, Figure, Point, Port } from './model.ts';
import { textWidth } from './text-box.ts';
export type EdgeLabel = Bounds & { lines: string[] };
export type EdgeRoute = { d: string; points: Point[]; tips: [Point, Point, Point][]; control?: Point; handle?: Point; label?: EdgeLabel };
export type EdgeLine = [Point, Point] & { route?: EdgeRoute };
const middle = (a: Point, b: Point) => ({ x: (a.x+b.x)/2, y: (a.y+b.y)/2 });
const same = (a: Point,b: Point) => Math.hypot(a.x-b.x,a.y-b.y)<1e-7;
export const linePoints = (line: EdgeLine) => line.route?.points ?? line;
export function styledEdge(e: Edge) {
  return ['route','bend','label','labelPosition','dash','startTip','endTip'].some(k=>e[k as keyof Edge]!==undefined);
}
export function crossesBox(a: Point, b: Point, r: Bounds): boolean {
  const eps=1e-7;
  return Math.abs(a.y-b.y)<eps
    ? a.y>r.y+eps && a.y<r.y+r.h-eps && Math.max(a.x,b.x)>r.x+eps && Math.min(a.x,b.x)<r.x+r.w-eps
    : a.x>r.x+eps && a.x<r.x+r.w-eps && Math.max(a.y,b.y)>r.y+eps && Math.min(a.y,b.y)<r.y+r.h-eps;
}
const inside = (p: Point,r: Bounds) => p.x>r.x+1e-7 && p.x<r.x+r.w-1e-7 && p.y>r.y+1e-7 && p.y<r.y+r.h-1e-7;
function outside(p: Point, obstacles: Bounds[]) {
  for (const r of obstacles) if (inside(p,r)) {
    const options=[{x:r.x-20,y:p.y},{x:r.x+r.w+20,y:p.y},{x:p.x,y:r.y-20},{x:p.x,y:r.y+r.h+20}];
    p=options.filter(q=>!obstacles.some(o=>inside(q,o))).sort((a,b)=>Math.hypot(a.x-p.x,a.y-p.y)-Math.hypot(b.x-p.x,b.y-p.y))[0]??options[0];
  }
  return p;
}
function direction(s: Figure, at: Point, port?: Port): Point {
  if (!port || port==='auto') {
    const dx=(at.x-s.x-s.w/2)/(s.w/2),dy=(at.y-s.y-s.h/2)/(s.h/2);
    port=Math.abs(dx)>=Math.abs(dy)?dx<0?'west':'east':dy<0?'north':'south';
  }
  return {x:port==='east'?1:port==='west'?-1:0,y:port==='south'?1:port==='north'?-1:0};
}
function stub(s: Figure, other: Figure, at: Point, port?: Port): Point {
  const d=direction(s,at,port);
  const exit=d.x>0?s.x+s.w-at.x:d.x<0?at.x-s.x:d.y>0?s.y+s.h-at.y:at.y-s.y;
  let gap=24;
  const aligned=d.x?at.y>other.y && at.y<other.y+other.h:at.x>other.x && at.x<other.x+other.w;
  const distance=d.x>0?other.x-at.x:d.x<0?at.x-other.x-other.w:d.y>0?other.y-at.y:at.y-other.y-other.h;
  if (aligned && distance>exit) gap=Math.min(gap,(distance-exit)/3);
  return {x:at.x+d.x*(exit+gap),y:at.y+d.y*(exit+gap)};
}
function simplify(points: Point[]) {
  const result: Point[]=[];
  for(const p of points){
    if(result.length && same(result.at(-1)!,p))continue;
    while(result.length>1){const a=result.at(-2)!,b=result.at(-1)!;
      if(Math.abs((b.x-a.x)*(p.y-b.y)-(b.y-a.y)*(p.x-b.x))>1e-7 || (b.x-a.x)*(p.x-b.x)+(b.y-a.y)*(p.y-b.y)<0)break;
      result.pop();
    }
    result.push(p);
  }
  return result;
}
// A small visibility grid avoids the two endpoint rectangles. Other objects are not obstacles.
function manhattan(a: Point,b: Point,obstacles: Bounds[]): Point[] {
  if(same(a,b))return [a];
  const xs=[...new Set([a.x,b.x,...obstacles.flatMap(r=>[r.x-24,r.x+r.w+24])])].sort((a,b)=>a-b);
  const ys=[...new Set([a.y,b.y,...obstacles.flatMap(r=>[r.y-24,r.y+r.h+24])])].sort((a,b)=>a-b);
  const nodes=xs.flatMap(x=>ys.map(y=>({x,y}))).filter(p=>!obstacles.some(r=>inside(p,r)));
  const start=nodes.findIndex(p=>same(p,a)),end=nodes.findIndex(p=>same(p,b));
  if(start<0 || end<0)return [a,{x:b.x,y:a.y},b];
  const count=nodes.length*3,dist=Array(count).fill(Infinity),prev=Array(count).fill(-1),done=new Set<number>();
  dist[start*3]=0;
  let finish=-1;
  while(done.size<count){
    let u=-1;
    for(let i=0;i<count;i++)if(!done.has(i) && (u<0 || dist[i]<dist[u]))u=i;
    if(u<0 || !Number.isFinite(dist[u]))break;
    if(Math.floor(u/3)===end){finish=u;break;}
    done.add(u);const p=nodes[Math.floor(u/3)],last=u%3;
    for(let j=0;j<nodes.length;j++){
      const q=nodes[j];if(same(p,q) || p.x!==q.x && p.y!==q.y || obstacles.some(r=>crossesBox(p,q,r)))continue;
      const axis=p.x===q.x?2:1,v=j*3+axis,cost=dist[u]+Math.abs(q.x-p.x)+Math.abs(q.y-p.y)+(last && last!==axis?18:0);
      if(cost<dist[v]){dist[v]=cost;prev[v]=u;}
    }
  }
  if(finish<0)return [a,{x:b.x,y:a.y},b];
  const result: Point[]=[];for(let u=finish;u>=0;u=prev[u])result.unshift(nodes[Math.floor(u/3)]);
  return simplify(result);
}
export function flatten(a: Point,c: Point,b: Point,depth=0): Point[] {
  const mid=middle(a,b),curve=middle(middle(a,c),middle(c,b));
  if(depth>=12 || Math.hypot(curve.x-mid.x,curve.y-mid.y)<=.5)return [a,b];
  const left=flatten(a,middle(a,c),curve,depth+1),right=flatten(curve,middle(c,b),b,depth+1);
  return [...left.slice(0,-1),...right];
}
function head(a: Point,b: Point): [Point,Point,Point] {
  const theta=Math.atan2(b.y-a.y,b.x-a.x),size=Math.min(12,Math.hypot(b.x-a.x,b.y-a.y)/2);
  return [{x:b.x-size*Math.cos(theta-.44),y:b.y-size*Math.sin(theta-.44)},b,
    {x:b.x-size*Math.cos(theta+.44),y:b.y-size*Math.sin(theta+.44)}];
}
export function along(points: Point[],position: number) {
  const lengths=points.slice(1).map((p,i)=>Math.hypot(p.x-points[i].x,p.y-points[i].y));
  let rest=lengths.reduce((a,b)=>a+b,0)*position;
  for(let i=0;i<lengths.length;i++){
    if(rest<=lengths[i] || i===lengths.length-1){const a=points[i],b=points[i+1],t=lengths[i]?rest/lengths[i]:0;
      return {x:a.x+(b.x-a.x)*t,y:a.y+(b.y-a.y)*t};}
    rest-=lengths[i];
  }
  return points[0];
}
function labelBox(text: string,at: Point): EdgeLabel {
  const lines: string[]=[];let part='';
  for(const char of text.replace(/\s+/g,' ').trim()){
    if(part && textWidth(part+char,14,600)>260){lines.push(part);part='';}
    part+=char;
  }
  lines.push(part);const w=Math.max(...lines.map(t=>textWidth(t,14,600)))+16,h=lines.length*19+10;
  return {x:at.x-w/2,y:at.y-h-10,w,h,lines};
}
const routeCache=new WeakMap<Edge,{key:string;line:EdgeLine}>();
export function routedLine(edge: Edge,from: Figure,to: Figure,pair: [Point,Point]): EdgeLine {
  if(!styledEdge(edge))return pair;
  const cacheKey=JSON.stringify([edge,from,to]),cached=routeCache.get(edge);
  if(cached?.key===cacheKey)return cached.line;
  const [a,b]=pair,mid=middle(a,b);let points: Point[]=[a,b],control: Point|undefined,handle: Point|undefined;
  if(edge.route==='curve'){
    control={x:mid.x+(edge.bend?.x??0),y:mid.y+(edge.bend?.y??-80)};handle=control;points=flatten(a,control,b);
  }else if(edge.route==='orthogonal'){
    const s=stub(from,to,a,edge.fromPort),t=stub(to,from,b,edge.toPort),obstacles=[from,to];
    if(edge.bend){handle=outside({x:mid.x+edge.bend.x,y:mid.y+edge.bend.y},obstacles);
      points=simplify([a,...manhattan(s,handle,obstacles),...manhattan(handle,t,obstacles),b]);
    }else{points=simplify([a,...manhattan(s,t,obstacles),b]);handle=along(points,.5);}
  }
  const tips: [Point,Point,Point][]=[];
  if(edge.startTip==='arrow')tips.push(head(control && !same(control,a)?control:points[1]??b,a));
  if(edge.endTip!=='none')tips.push(head(control && !same(control,b)?control:points.at(-2)??a,b));
  const route: EdgeRoute={points,tips,control,handle,
    d:control?`M${a.x} ${a.y}Q${control.x} ${control.y} ${b.x} ${b.y}`:points.map((p,i)=>`${i?'L':'M'}${p.x} ${p.y}`).join('')};
  if(edge.label?.trim())route.label=labelBox(edge.label,along(points,edge.labelPosition??.5));
  const line=Object.assign(pair,{route});routeCache.set(edge,{key:cacheKey,line});return line;
}
export function routeBox(route: EdgeRoute): Bounds {
  const points=[...route.points,...route.tips.flat()];
  if(route.control){const a=route.points[0],b=route.points.at(-1)!,c=route.control;
    for(const axis of ['x','y'] as const){const t=(a[axis]-c[axis])/(a[axis]-2*c[axis]+b[axis]);
      if(t>0&&t<1)points.push({x:(1-t)**2*a.x+2*(1-t)*t*c.x+t*t*b.x,y:(1-t)**2*a.y+2*(1-t)*t*c.y+t*t*b.y});}
  }
  if(route.label){const b=route.label;points.push({x:b.x,y:b.y},{x:b.x+b.w,y:b.y+b.h});}
  const x=Math.min(...points.map(p=>p.x)),y=Math.min(...points.map(p=>p.y));
  return {x,y,w:Math.max(...points.map(p=>p.x))-x,h:Math.max(...points.map(p=>p.y))-y};
}
export function lineHits(line: EdgeLine,polygon: Point[],hit:(line:[Point,Point],polygon:Point[])=>boolean) {
  const points=linePoints(line),label=line.route?.label;
  if(points.slice(1).some((p,i)=>hit([points[i],p],polygon)))return true;
  if(line.route?.tips.some(t=>hit([t[0],t[1]],polygon)||hit([t[1],t[2]],polygon)))return true;
  if(!label)return false;
  const corners=[{x:label.x,y:label.y},{x:label.x+label.w,y:label.y},{x:label.x+label.w,y:label.y+label.h},{x:label.x,y:label.y+label.h}];
  return polygon.some(p=>p.x>=label.x&&p.x<=label.x+label.w&&p.y>=label.y&&p.y<=label.y+label.h) ||
    corners.some((p,i)=>hit([p,corners[(i+1)%4]],polygon));
}
