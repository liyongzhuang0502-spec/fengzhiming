const tables = ['pois','zones','segments','edges','contents','maps','fences'];
const xy = p => Array.isArray(p) && p.length===2 && p.every(Number.isFinite) && Math.abs(p[0])<=180 && Math.abs(p[1])<=90;
export const key = (type,id) => type+'/'+id;
function requireData(test,msg){ if (!test) throw Error(msg); }
export function parse(data,routes) {
  requireData(data?.schemaVersion==='0.4','需要工作台 schemaVersion 0.4');
  const db={};
  for (const t of tables) {
    requireData(Array.isArray(data[t]),'缺少 '+t);
    db[t]=new Map();
    for (const v of data[t]) {
      requireData(typeof v?.id==='string' && v.id && !db[t].has(v.id),t+' 中有空 ID 或重复 ID');
      db[t].set(v.id,v);
    }
  }
  db.members=new Map(); db.boundaries=new Map();
  const resolve=r=>r && ['poi','zone'].includes(r.type) && db[r.type+'s'].get(r.id);
  for (const o of [...data.pois,...data.segments]) requireData(xy(o.position),'位置锚点无效 '+o.name);
  for (const s of data.segments) {
    requireData(db.zones.has(s.zoneId) && Number.isInteger(s.order),'段落归属或顺序无效 '+s.name);
    const list=db.members.get(s.zoneId) || [];
    requireData(!list.some(t=>t.order===s.order),'同一区域的段落序号重复 '+s.name);
    list.push(s);db.members.set(s.zoneId,list);
  }
  for (const group of db.members.values()) group.sort((a,b)=>a.order-b.order);
  for (const e of data.edges) requireData(resolve(e.from)&&resolve(e.to)&&Array.isArray(e.path)&&e.path.length>=2&&e.path.every(xy),'路线端点或路径无效 '+e.name);
  for (const f of data.fences) {
    const owners=['poi','zone','edge'].filter(t=>f[t+'Id']!=null);
    requireData(owners.length===1 && db[owners[0]+'s'].has(f[owners[0]+'Id']),'围栏归属无效 '+f.id);
    requireData(f.crs==='WGS84' && db.maps.get(f.mapId)?.crs==='WGS84','地图或坐标系不支持 '+f.id);
    requireData(f.type==='circle' ? xy(f.center)&&Number.isFinite(f.radiusMeters)&&f.radiusMeters>0 : f.type==='polygon'&&Array.isArray(f.vertices)&&f.vertices.length>=3&&f.vertices.every(xy),'围栏几何无效 '+f.id);
    const k=key(owners[0],f[owners[0]+'Id']);db.boundaries.set(k,[...(db.boundaries.get(k)||[]),f]);
  }
  for (const o of [...data.pois,...data.segments,...data.fences]) requireData(o.contentId==null || db.contents.has(o.contentId),'缺少引用的内容 '+o.contentId);
  for (const r of routes) {
    requireData(r.nodes.every(n=>resolve(n)&&db.boundaries.has(key(n.type,n.id))) && r.edgeIds.length===r.nodes.length-1,'缺少固定路线的节点或围栏 '+r.name);
    r.edgeIds.forEach((id,i)=>{const e=db.edges.get(id);
      requireData(e && ['type','id'].every(k=>e.from[k]===r.nodes[i][k]&&e.to[k]===r.nodes[i+1][k]),'固定路线的 Edge 方向或 ID 不匹配 '+r.name);
    });
  }
  return db;
}
export function contains(f,[x,y]) {
  if(f.type==='circle')return distanceMetres({latitude:y,longitude:x},{latitude:f.center[1],longitude:f.center[0]})<=f.radiusMeters;
  let inside=false;
  for(let i=0,j=f.vertices.length-1;i<f.vertices.length;j=i++){
    const [a,b]=f.vertices[i],[c,d]=f.vertices[j];
    const cross=(x-a)*(d-b)-(y-b)*(c-a);
    if(Math.abs(cross)<1e-15 && x>=Math.min(a,c)&&x<=Math.max(a,c)&&y>=Math.min(b,d)&&y<=Math.max(b,d))return true;
    if((b>y)!==(d>y)&&x<(c-a)*(y-b)/(d-b)+a)inside=!inside;
  }
  return inside;
}
