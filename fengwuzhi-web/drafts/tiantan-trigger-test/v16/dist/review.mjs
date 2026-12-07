import {key} from './spatial.mjs';
export function openStore(name='tiantan-p0-guide'){
  return new Promise((resolve,reject)=>{
    const request=indexedDB.open(name,1);
    request.onupgradeneeded=()=>request.result.createObjectStore('state');
    request.onsuccess=()=>resolve(request.result); request.onerror=()=>reject(request.error);
  });
}
export function readState(db){return new Promise((resolve,reject)=>{
  const r=db.transaction('state').objectStore('state').get('config');r.onsuccess=()=>resolve(r.result);r.onerror=()=>reject(r.error);
});}
export function saveState(db,value){return new Promise((resolve,reject)=>{
  const tx=db.transaction('state','readwrite');tx.objectStore('state').put(value,'config');
  tx.oncomplete=resolve;tx.onerror=()=>reject(tx.error);tx.onabort=()=>reject(tx.error||Error('保存中断'));
});}
export async function importFile(file){
  const bytes=await file.arrayBuffer();
  const id=Array.from(new Uint8Array(await crypto.subtle.digest('SHA-256',bytes)),n=>n.toString(16).padStart(2,'0')).join('');
  if(/\.txt$/i.test(file.name))return {id,kind:'text',name:file.name,text:new TextDecoder().decode(bytes)};
  if(!/\.mp3$/i.test(file.name))throw Error('请选择 MP3 或 TXT');
  const src=await new Promise((res,rej)=>{const r=new FileReader();r.onload=()=>res(r.result);r.onerror=()=>rej(r.error);r.readAsDataURL(new Blob([bytes],{type:'audio/mpeg'}));});
  return {id,kind:'audio',name:file.name,src};
}
export function suggest(items,t,zone){
  const allowed=items.filter(a=>!a.group||a.group===t.type);
  const sameId=allowed.filter(a=>a.name.toLowerCase().includes(t.id.toLowerCase()));
  if(sameId.length)return sameId;
  const normalize=s=>s.toLowerCase().replace(/[_\s-]/g,'');
  const names=[t.name,...(zone && t.name.startsWith(zone.replace(/院$/,''))?[t.name.slice(zone.replace(/院$/,'').length)]:[])].filter(Boolean);
  return allowed.filter(a=>names.some(n=>normalize(a.name).includes(normalize(n))));
}
export function migrateBindings(state,base){
  if(!state?.links || typeof state.links!=='object' || Array.isArray(state.links))return state;
  const replacements=new Map(base.filter(a=>a.replaces).map(a=>[a.replaces,a.id]));
  const links=Object.fromEntries(Object.entries(state.links).map(([k,b])=>{
    if(!b)return [k,b];
    return [k,{...b,audio:replacements.get(b.audio)??b.audio,text:replacements.get(b.text)??b.text}];
  }));
  return {...state,links};
}
export function validateState(state,db,base){
  if(!state||!Array.isArray(state.extra)||!state.links||typeof state.links!=='object'||Array.isArray(state.links))throw Error('测试包结构无效');
  for(const a of state.extra) {
    if(!a || typeof a.name!=='string'|| !/^[a-f0-9]{64}$/.test(a.id) || !(a.kind==='text'?typeof a.text==='string':a.kind==='audio'&&typeof a.src==='string'&&/^data:audio\/mpeg;base64,[a-zA-Z0-9+/=]+$/.test(a.src)))throw Error('自选素材无效');
  }
  const assets=new Map([...state.extra,...base].map(a=>[a.id,a]));
  for(const [k,b] of Object.entries(state.links)){
    const table=b?.type==='poi'?db.pois:b?.type==='segment'?db.segments:null;
    if(!table?.has(b.objectId)||k!==key(b.type,b.objectId)||!b.contentId||assets.get(b.audio)?.kind!=='audio'||assets.get(b.text)?.kind!=='text')throw Error('测试包包含无法还原的绑定');
  }
}
