import {key} from './spatial.mjs';
const expirationTimers=new WeakMap();
const sampleLifetimeMs=15000;

export function drawMap(svg,db,route,arrived,session,locationLabel) {
  clearTimeout(expirationTimers.get(svg));
  expirationTimers.delete(svg);
  const ns='http://www.w3.org/2000/svg';
  svg.replaceChildren();
  function shape(tag,attrs,title){
    const el=document.createElementNS(ns,tag);
    Object.entries(attrs).forEach(([k,v])=>el.setAttribute(k,v));svg.append(el);
    if(title){const t=document.createElementNS(ns,'title');t.textContent=title;el.append(t);}return el;
  }
  const nodeFences=route.nodes.map(n=>db.boundaries.get(key(n.type,n.id)));
  const edges=route.edgeIds.map(id=>db.edges.get(id));
  const midway=edges.flatMap(e=>db.boundaries.get(key('edge',e.id))||[]);
  const all=[...nodeFences.flat(),...midway];
  const geo=[...edges.flatMap(e=>e.path),...all.flatMap(f=>f.vertices||[f.center])];
  const lat=geo[0][1], cos=Math.cos(lat*Math.PI/180);
  const coords=geo.map(([x,y])=>[x*cos,y]);
  const minX=Math.min(...coords.map(p=>p[0])),maxX=Math.max(...coords.map(p=>p[0])),minY=Math.min(...coords.map(p=>p[1])),maxY=Math.max(...coords.map(p=>p[1]));
  const scale=Math.min(240/(maxX-minX||1),245/(maxY-minY||1));
  const at=([x,y])=>[180+(x*cos-(minX+maxX)/2)*scale,150-(y-(minY+maxY)/2)*scale];
  for(const f of all){const mid=!!f.edgeId; const attrs={fill:mid?'#c88348':'#6a9275','fill-opacity':mid?0.12:0.2,stroke:mid?'#9c622e':'#587e60','stroke-dasharray':mid?'4 3':'none'};
    if(f.vertices)shape('polygon',{...attrs,points:f.vertices.map(at).join(' ')},f.name);
    else{const [cx,cy]=at(f.center);shape('circle',{...attrs,cx,cy,r:f.radiusMeters/111195*scale},f.name);}
  }
  for(const e of edges)shape('polyline',{points:e.path.map(at).join(' '),fill:'none',stroke:'#285b4b','stroke-width':3,'stroke-linejoin':'round'},e.name);
  route.nodes.forEach((n,i)=>{
    const obj=db[n.type+'s'].get(n.id),f=nodeFences[i][0];
    const pts=f.vertices||[f.center],p=obj.position||pts.reduce(([a,b],[x,y])=>[a+x/pts.length,b+y/pts.length],[0,0]);
    const [cx,cy]=at(p);shape('circle',{cx,cy,r:9,fill:arrived.includes(i)?'#627165':'#285b4b'});
    shape('text',{x:cx,y:cy+4,'font-size':11,'text-anchor':'middle',fill:'#fff'}).textContent=i+1;
    const left=cx>175;shape('text',{x:cx+(left?-12:12),y:cy+4,'text-anchor':left?'end':'start','font-size':14,fill:'#213c32',stroke:'#edf0e6','stroke-width':3,'paint-order':'stroke'}).textContent=obj.name;
  });

  if(!locationLabel)return;
  if(!session || session.demo){
    locationLabel.textContent=session?.demo?'模拟模式 · 无实时 GPS':'开始实走后显示当前位置';
    return;
  }
  if(!session.position){
    locationLabel.textContent=session.locationError===1?'请允许浏览器使用精确位置':
      session.locationError?'暂时未收到 GPS 更新':'正在等待 GPS 定位…';
    return;
  }

  const {latitude,longitude,accuracy}=session.position.coords;
  const remaining=sampleLifetimeMs-(Date.now()-session.position.timestamp);
  const markExpired=()=>{locationLabel.textContent='GPS 读数已过期，等待新位置…';};
  if(![latitude,longitude,accuracy,remaining].every(Number.isFinite)||accuracy<0){
    locationLabel.textContent='GPS 读数无效，等待新位置…';
    return;
  }
  if(remaining<=0){markExpired();return;}

  const [cx,cy]=at([longitude,latitude]);
  const inView=cx>=0&&cx<=360&&cy>=0&&cy<=300;
  const coordinates=`纬度 ${latitude.toFixed(6)}，经度 ${longitude.toFixed(6)} · 精度约 ${Math.round(accuracy)} 米`;
  locationLabel.textContent=(inView?'当前位置':'当前位置在路线图范围外')+' · '+coordinates+
    (session.valid?'':' · 本次定位未用于触发');
  const markers=[];
  if(inView){
    markers.push(shape('circle',{cx,cy,r:accuracy/111195*scale,fill:'#2563eb','fill-opacity':.15,
      stroke:'#2563eb','stroke-opacity':.65,'stroke-width':1}));
    markers.push(shape('circle',{cx,cy,r:6,fill:'#1862dd',stroke:'#fff','stroke-width':2},'手机当前位置'));
  }
  expirationTimers.set(svg,setTimeout(()=>{
    markers.forEach(marker=>marker.remove());
    expirationTimers.delete(svg);
    markExpired();
  },remaining));
}
