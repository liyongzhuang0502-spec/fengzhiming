import {newLegs,due} from './departure.mjs?v=17';
import {parse,contains,key} from './spatial.mjs';
import {drawMap} from './map.mjs?v=18';
import {openStore,readState,saveState,importFile,suggest,migrateBindings,validateState} from './review.mjs?v=16';
const $=id=>document.getElementById(id);
window.elements={narration:$('narration'),'audio-status':$('audio-status')};
const make=(tag,text)=>{const e=document.createElement(tag);e.textContent=text??'';return e;};
const button=(text,action)=>{const b=make('button',text);b.onclick=action;return b;};
const opts=(select,items)=>select.replaceChildren(...items.map(([v,t])=>new Option(t,v)));
const status=t=>{$('status').textContent=t;};
let stories,storyLinks,storage,base,source,routes,db,state,assets,review=[],run=null,track=null,last=null,activeRoute,record=[],busy=false,targets=[],states=new Map();
const route=()=>routes.find(r=>r.id===activeRoute);
const obj=n=>db[n.type+'s'].get(n.id);
const owner=t=>key(t.type,t.id);
const full=t=>t.zoneId?db.zones.get(t.zoneId).name+' › '+t.name:t.name;
const asset=id=>assets.get(id);
function event(message,detail=''){
  const li=make('li',new Date().toLocaleTimeString('zh-CN')+' · '+message);
  if(detail){const d=make('details'),s=make('summary','记录标识');d.append(s,make('small',detail));li.append(d);}
  $('events').prepend(li);
}
async function fileJSON(path){const r=await fetch('data/'+path,{cache:'no-cache'});if(!r.ok)throw Error(path+' 加载失败');return r.json();}
function experimentControls(){
  if(!track?.leg)$('exp-status').textContent='';
  const select=$('experiment');
  if(activeRoute!=='out-1'||state.space)select.value='off';
  select.disabled=!!run||activeRoute!=='out-1'||!!state.space;
  $('config-label').textContent=state.space?'自定义围栏 · 实验关闭':'实验围栏 · V16 r01';
  $('restore-config').hidden=!!run||!state.space;
  $('line-end').hidden=!(run?.demo && track?.leg && !track.leg.clips[track.line]);
}
function observeLegs(place,inside,storyEligible){
  for(const leg of run.legs){
    if(!leg.active && run.edgeId===leg.edge && place?.id===leg.origin)leg.active=true;
    if(!leg.active||leg.cancelled)continue;
    const was=leg.inside;
    leg.inside=inside(leg.origin);
    if(was===true&&!leg.inside)event('实验确认离栏 · '+leg.name,leg.edge);
    if(place && ((storyEligible&&place.type==='fence'&&place.edgeId===leg.edge)||
      (place.type!=='fence'&&place.id!==leg.origin))){
      leg.cancelled=true;event('旧引导失效 · '+leg.name,leg.edge);
      if(track?.leg===leg && leg.lines[track.line]==='暂停')holdInvalidGuide();
    }
  }
}
function holdInvalidGuide(){
  cancelAudio();run.mode='引导暂停';
  $('now').textContent='旧引导已失效';status('保持暂停 · 可恢复自动导览');
}
function startGuidance(){
  if(!trusted()||run.mode!=='自动'||track)return false;
  for(const leg of run.legs){
    const i=due(leg);
    if(i<0)continue;
    const label=leg.name+' · '+(i?'路径指引':'出口指引');
    const src=leg.clips[i];
    if(!src&&!run.demo){
      leg.lines[i]='缺音频';event('应播 · '+label+' · 缺音频，未播放',leg.edge);
      return startGuidance();
    }
    const play={leg,line:i,t:{type:'guide',id:leg.edge+'/'+i,name:label}};
    function finish(){
      if(track!==play)return;
      leg.lines[i]=src?'已播完':'模拟结束';track=null;last=null;
      event(leg.lines[i]+' · '+label,leg.edge);settle();
    }
    play.finish=finish;track=play;last=null;
    leg.lines[i]=src?'加载中':'模拟中';$('now').textContent=label;
    $('exp-status').textContent=label+(src?'':' · 待补音频，模拟触发');
    status(src?'离开引导':'模拟引导 · 点「模拟本句结束」推进');
    event((src?'请求播放':'模拟触发')+' · '+label,leg.edge);
    if(src)playClip(src,{started(){if(track===play){leg.lines[i]='播放中';event('引导起播 · '+label,leg.edge);}},paused(){if(track===play){leg.lines[i]='暂停';if(leg.cancelled){holdInvalidGuide();renderRoute();}}},failed(){if(track===play){leg.lines[i]='失败';event('引导播放失败 · '+label);track=null;leg.cancelled=true;settle();}},finished:finish});
    else stopPlayback();
    renderRoute();return true;
  }
  return false;
}
$('line-end').onclick=()=>{if(run?.demo && track?.leg && !track.leg.clips[track.line])track.finish();};
function refreshData(){
  db=parse(state.space||source,routes);
  storyLinks=new Map();
  for(const story of stories){
    for(const ref of story.fences){
      const f=db.fences.get(ref.id);
      if(f?.edgeId===ref.edgeId && (!f.contentId || f.contentId===story.contentId)){
        storyLinks.set(f.id,story);
      }
    }
  }
  targets=[...db.pois.values()].map(o=>({...o,type:'poi'})).concat([...db.segments.values()].map(o=>({...o,type:'segment'})));
  assets=new Map([...state.extra,...base].map(a=>[a.id,a]));
}
function audition(t, audio){
  if(!audio){status('请选择要试听的音频');return;}
  document.dispatchEvent(new CustomEvent('audition-clip',{detail:{...audio,name:t.name}}));
}
function renderReview(){
  $('matches').replaceChildren();review=[];
  const all=make('input');all.type='checkbox';
  const label=make('label');label.append(all,' 勾选全部已有建议');$('matches').append(label);
  all.onchange=()=>review.forEach(r=>r.check.checked=all.checked&&!!r.audio.value&&!!r.text.value);
  for(const t of targets){
    const link=state.links[owner(t)],row=make('div');row.className='match';
    const check=make('input');check.type='checkbox';const heading=make('label');heading.append(check,full(t)+' · '+(link?'已绑定':'待确认'));
    const selectors={};row.append(heading);
    for(const kind of ['text','audio']){
      const s=make('select'), pool=[...assets.values()].filter(a=>a.kind===kind&&a.group!=='edge');
      const candidates=suggest(pool,t,t.zoneId?db.zones.get(t.zoneId).name:null);
      const optionName=a=>a.name.replace(/^[0-9a-f-]{36}__/i,'')+(a.seconds?' · '+Math.round(a.seconds)+' 秒':'');
      opts(s,[['',candidates.length>1?'多个候选，请选择':'请选择'],...pool.map(a=>[a.id,optionName(a)])]);
      s.value=link?.[kind]||(candidates.length===1?candidates[0].id:'');s.setAttribute('aria-label',full(t)+(kind==='text'?'讲稿':'音频'));row.append(s);selectors[kind]=s;
    }
    const details=make('details');details.append(make('summary','核对文件与讲稿'));const pre=make('pre');details.append(pre);
    const update=()=>{const a=asset(selectors.audio.value),txt=asset(selectors.text.value);pre.textContent=[t.id,a?.name||'待绑定音频',txt?.name||'待绑定讲稿',txt?.text].filter(Boolean).join('\n\n');};
    update();Object.values(selectors).forEach(s=>s.onchange=()=>{check.checked=false;update();});
    const listen=button('试听',()=>audition(t,asset(selectors.audio.value)));
    listen.dataset.audition='true';
    row.append(listen,details);
    $('matches').append(row);review.push({check,t,...selectors});
  }
  $('binding-count').textContent='讲稿与音频绑定 · '+Object.keys(state.links).length+' / '+targets.length;
}
function contentItems(n){return n.type==='poi'?[{...obj(n),type:'poi'}]:(db.members.get(n.id)||[]).map(s=>({...s,type:'segment'}));}
function bindingNotice(){
  const items=route().nodes.flatMap(contentItems);
  const missing=items.filter(t=>!state.links[owner(t)]);
  const ready=missing.map(t=>{
    const candidates=kind=>[...assets.values()].filter(a=>a.kind===kind&&(!a.group||a.group===t.type)&&a.name.toLowerCase().startsWith(t.id.toLowerCase()+'__'));
    const audio=candidates('audio'),text=candidates('text');
    return audio.length===1&&text.length===1?{t,audio:audio[0].id,text:text[0].id}:null;
  }).filter(Boolean);
  return {missing,ready};
}
function showBindingNotice(){
  const {missing,ready}=bindingNotice();
  $('binding-notice').hidden=!missing.length||!!run;
  $('binding-warning').textContent='本路线还有 '+missing.length+' 段未绑定';
  $('binding-hint').textContent=ready.length?'已按完整对象 ID 找到 '+ready.length+' 组讲稿和录音。确认后可播放。':'请逐项选择讲稿与录音。';
  $('quick-confirm').hidden=!ready.length;
  $('quick-confirm').textContent='确认绑定这 '+ready.length+' 段';
  $('start').textContent=missing.length?'带未绑定项开始测试':'开始导览';
}
function renderRoute(){
  experimentControls();showBindingNotice();
  const r=route();$('sequence').textContent=r.nodes.map(n=>obj(n).name).join(' → ');$('leg').textContent=db.edges.get(r.edgeIds[1]).name;
  $('progress').textContent='已到达 '+record.length+' / '+r.nodes.length;drawMap($('route-map'),db,r,record,run,$('map-gps'));
  $('nodes').replaceChildren();
  for(const [i,n] of r.nodes.entries()){
    const div=make('div');div.className='node';div.append(make('strong',(i+1)+'　'+obj(n).name+' · '+(record.includes(i)?'已到达':n.type==='poi'?'独立景点':'区域')));
    for(const t of contentItems(n)){
      const k=owner(t),link=state.links[k],line=make('div');line.className='segment';line.append(make('span',t.name+' · '+(states.get(k)||(link?'待播放':'待绑定'))));
      const sample=link?asset(link.audio):asset(review.find(row=>owner(row.t)===k)?.audio.value);
      if(sample&&!run)line.append(button('试听',()=>audition(t,sample)));
      if(link&&(run||t.type==='segment'))line.append(button('点播',()=>manual(t)));
      div.append(line);
    }
    $('nodes').append(div);
    const fences=db.boundaries.get(key('edge',r.edgeIds[i]))||[];
    for(const f of fences){
      const row=make('div');row.className='node';
      const story=storyLinks.get(f.id);
      row.append(make('strong','途中讲解 · '+(story?.name||f.name)),
        make('p',f.name+' · '+(states.get(key('fence',f.id))||(story?'待进入':'待绑定'))));
      if(run&&story)row.append(button('点播',()=>manual(storyTrack(f))));
      $('nodes').append(row);
    }
  }
  renderStories();
  const saved=run?.bookmark;
  const choice=!!(saved && trusted() && saved.visit===run.visit && !track && run.mode==='自动');
  $('next-track').hidden=!(run && track && !track.leg && run.mode==='自动');
  $('resume-auto').hidden=!run || (run.mode==='自动'&&!choice);
  $('resume-auto').textContent=choice?'继续自动导览':'恢复自动导览';
  $('resume-track').hidden=!saved || !!track || run.mode!=='自动';
  if(saved)$('resume-track').textContent='续听'+saved.t.name+' '+clock(saved.offset);
  $('stop-audio').hidden=!track||!!run;
  $('simulate').hidden=!run?.demo||run.next>=r.nodes.length;
  if(!$('simulate').hidden)$('simulate').textContent='模拟到达'+obj(r.nodes[run.next]).name;
  $('demo-place').hidden=!run?.demo;
}
function clock(seconds){
  const s=Math.floor(seconds);
  return String(Math.floor(s/60)).padStart(2,'0')+':'+String(s%60).padStart(2,'0');
}
function activeFences(){
  return run?.edgeId ? db.boundaries.get(key('edge',run.edgeId))||[] : [];
}
function storyTrack(f){return {type:'fence',id:f.id,edgeId:f.edgeId,name:storyLinks.get(f.id).name};}
function binding(t){return t.type==='fence'?storyLinks.get(t.id):state.links[owner(t)];}
function renderStories(){
  const controls=$('story-controls');controls.replaceChildren();
  for(const f of activeFences()){
    controls.append(make('p',f.name+' · '+(states.get(key('fence',f.id))||'待进入')));
    if(run.demo && storyLinks.has(f.id) && !run.visited.has(key('fence',f.id)))
      controls.append(button('模拟进入'+f.name,()=>simulate(storyTrack(f))));
  }
}
function cancelAudio(){
  stopPlayback();track=null;last=null;$('retry').hidden=true;$('heard').disabled=true;
}
function trusted(){
  return run && (run.demo || (run.valid && Date.now()-run.position?.timestamp<=15000));
}
function items(place){return place.type==='fence'?[place]:contentItems(place);}
function candidate(visit){
  if(!visit)return null;
  return items(visit.place).slice(visit.cursor).find(t=>binding(t)&&!visit.heard.has(binding(t).contentId));
}
function advance(visit){
  const t=candidate(visit);
  if(!t)return false;
  run.visited.add(visit.id);
  visit.cursor=items(visit.place).findIndex(item=>owner(item)===owner(t))+1;
  beginTrack(t,'自动',visit);
  return true;
}
function settle(){
  if(!run || track || run.mode!=='自动')return;
  if(startGuidance())return;
  if(trusted() && run.visit!==run.bookmark?.visit && advance(run.visit))return;
  if($('narration').ended)stopPlayback();
  $('now').textContent='等待讲解';
  status(run.bookmark&&trusted()&&run.visit===run.bookmark.visit?'可续听原讲解，或继续自动导览':'自动导览 · 等待有效到达');
  renderRoute();
}
function markStopped(t,label){
  states.set(owner(t),run?.completed.has(owner(t))?'已播完':label);
}
function manual(t){
  if(!binding(t))return;
  if(track?.leg){track.leg.lines[track.line]='手动中止';track.leg.cancelled=true;cancelAudio();}
  if(run && track?.mode==='自动'){
    const offset=$('narration').currentTime||0;
    run.bookmark={...track,offset};
    event('保存断点 · '+track.t.name+' '+clock(offset),track.b.contentId);
  }
  if(track)markStopped(track.t,'未完成');
  if(run)run.mode='手动播放';
  beginTrack(t,'手动',null);
}
function beginTrack(t,mode,visit,offset=0){
  const k=owner(t),b=binding(t);
  const play={t,mode,visit,b,offset};
  track=last=play;
  status(mode+'讲解 · '+full(t));$('now').textContent=t.name;
  $('retry').hidden=true;$('heard').disabled=true;
  const detail=[activeRoute,t.edgeId,k,t.zoneId,b.contentId,b.audio].filter(Boolean).join(' · ');
  function mark(label){states.set(k,label);event(mode+' · '+t.name+' · '+label,detail);renderRoute();}
  playClip(asset(b.audio).src,{
    offset,
    started(){if(track!==play)return;if(run&&mode==='手动')run.mode='手动播放';
      $('retry').hidden=true;$('heard').disabled=false;mark('播放中');},
    paused(){if(track!==play)return;if(run&&mode==='手动')run.mode='手动暂停';mark('已暂停');
      if(run&&mode==='手动')status('手动暂停 · '+t.name);},
    failed(){if(track===play){$('retry').hidden=false;mark('播放失败');}},
    finished(){
      if(track!==play)return;
      if(run&&mode==='自动'){
        const leg=run.legs.find(l=>l.active&&!l.cancelled&&l.last===t.id);
        if(leg){leg.ended=true;leg.early=trusted()?!leg.inside:null;event('末段自然播毕 · '+t.name,leg.edge);}
      }
      track=null;run?.completed.add(k);mark('已播完');
      if(!run)return;
      if(mode==='手动'){
        if(trusted()&&run.visit){
          run.visit.heard.add(b.contentId);
          if(!candidate(run.visit))run.visited.add(run.visit.id);
        }
        if(run.bookmark?.b.contentId===b.contentId)run.bookmark=null;
        run.mode='自动';
      }else if(visit && advance(visit))return;
      settle();
    }
  });
  renderRoute();
}
function locationChanged(place){
  const id=place&&owner(place);
  if((run.visit?.id||null)===id)return;
  if(run.visit)event('离开 · '+run.visit.place.name,run.visit.id);
  run.visit=null;
  if(place){
    const visited=run.visited.has(id);
    run.visit={id,place,cursor:visited?items(place).length:0,heard:new Set()};
    event((run.demo?'模拟':'GPS')+'到达 · '+place.name,id);
    if(place.type!=='fence'){
      const index=route().nodes.findIndex(n=>owner(n)===id);
      run.edgeId=null;
      if(index>=0){
        if(!record.includes(index))record.push(index);
        if(index>=run.next)run.next=index+1;
        if(index===run.next-1)run.edgeId=route().edgeIds[index];
      }
    }
    if(!visited)for(const t of items(place))if(!binding(t))event(t.name+' · 待绑定，未播放',owner(t));
  }
  renderRoute();
}
function eligibleStory(place){
  return place?.type==='fence' && place.edgeId===run.edgeId && storyLinks.has(place.id) &&
    !run.visited.has(owner(place)) && (run.visit?.id!==owner(place)||!!candidate(run.visit));
}
function simulate(place){
  const eligible=eligibleStory(place);
  locationChanged(place);observeLegs(place,id=>place?.id===id,eligible);
  $('gps').textContent='模拟位置 · '+(place?.name||'围栏外');
  settle();
}
function evaluate(pos){
  if(!run||document.hidden)return;
  run.position=pos;run.valid=false;
  const {accuracy,longitude,latitude}=pos.coords;
  $('gps').textContent=latitude.toFixed(6)+', '+longitude.toFixed(6)+' · 精度 '+Math.round(accuracy)+' 米';
  if(![longitude,latitude,pos.timestamp].every(Number.isFinite)||Date.now()-pos.timestamp>15000 || !Number.isFinite(accuracy)||accuracy<0||accuracy>30){renderRoute();return;}
  const hits=new Map();
  for(const f of db.fences.values()){
    if(f.edgeId && (f.edgeId!==run.edgeId || !storyLinks.has(f.id)))continue;
    if(!contains(f,[longitude,latitude]))continue;
    if(f.type==='circle'&&accuracy>Math.min(30,f.radiusMeters)){renderRoute();return;}
    const p=f.edgeId?storyTrack(f):f.poiId?{...db.pois.get(f.poiId),type:'poi'}:{...db.zones.get(f.zoneId),type:'zone'};
    if(f.edgeId&&run.legs.length)event('故事几何命中 · '+f.name,f.id);
    hits.set(owner(p),p);
  }
  function accept(place){
    run.valid=true;
    const eligible=eligibleStory(place);
    if(eligible)event('有效故事触发 · '+place.name,place.edgeId);
    locationChanged(place);
    observeLegs(place,id=>hits.has(key('zone',id)),eligible);
    settle();
  }
  if(hits.size>1){
    const edgeHit=[...hits.values()].find(p=>p.type==='fence'&&!run.visited.has(owner(p)));
    const expected=route().nodes[run.next];
    const preferred=edgeHit || (expected && hits.get(owner(expected)));
    if(preferred){accept(preferred);return;}
$('gps').textContent+=' · 多个围栏重叠，等待明确位置';renderRoute();return;}
  accept(hits.values().next().value||null);
}
function lockSession(active){
  $('listen').hidden=active;
  $('clip-player').pause();
  $('start').hidden=active;$('end').hidden=!active;$('route').disabled=active;$('demo').disabled=active;
  $('materials').querySelectorAll('input,select,button').forEach(e=>e.disabled=active);
}
function end(){
  if(run?.watch!=null)navigator.geolocation.clearWatch(run.watch);
  if(track)markStopped(track.t,'已停止');
  run=null;cancelAudio();lockSession(false);event('本轮结束');status('本轮已结束');$('now').textContent='已结束';renderRoute();
}
$('start').onclick=()=>{
  if(busy||run)return;
  const {missing}=bindingNotice();
  if(missing.length&&!window.confirm('本路线有 '+missing.length+' 段尚未绑定，到达时会记录但没有这些讲解。继续测试围栏？'))return;
  const demo=$('demo').checked;
  if(!demo&&!navigator.geolocation){status('此浏览器无法定位，请使用模拟到达。');return;}
  const mode=$('experiment').value;
  const legs=newLegs(route(),db,mode);
  $('exp-status').textContent='';
  event('本轮配置 · '+$('config-label').textContent+' · '+mode);
  cancelAudio();record=[];states.clear();run={legs,demo,next:0,position:null,mode:'自动',visit:null,edgeId:null,bookmark:null,visited:new Set(),completed:new Set()};const session=run;
  opts($('places'),[['','围栏外'],...[...db.pois.values(),...db.zones.values()].map(p=>[key(db.pois.has(p.id)?'poi':'zone',p.id),p.name])]);
  lockSession(true);$('materials').open=false;$('now').textContent='等待到达';$('gps').textContent=demo?'模拟到达 · 无 GPS':'等待定位';
  event('开始 · '+route().name+' · '+(demo?'模拟':'实走'),route().edgeIds.join(' · '));status('等待到达'+obj(route().nodes[0]).name);
  playClip('ready.mp3');renderRoute();
  if(!demo){try{session.watch=navigator.geolocation.watchPosition(pos=>{if(run===session)evaluate(pos);},err=>{if(run===session){session.position=null;session.valid=false;session.locationError=err.code;renderRoute();status('定位未就绪 · '+err.message);event('定位错误 '+err.code);}}, {enableHighAccuracy:true,maximumAge:0,timeout:20000});}catch(e){end();status('定位失败 · '+e.message);}}
};
$('end').onclick=end;
$('stop-audio').onclick=()=>{
  if(!track)return;
  const stopped=track.t;states.set(owner(stopped),'已停止');event('手动结束播放 · '+stopped.name,owner(stopped));
  cancelAudio();$('now').textContent='等待讲解';status('本次播放已结束，可点播单段');renderRoute();
};
$('simulate').onclick=()=>{const n=route().nodes[run.next];if(n)simulate({...obj(n),type:n.type});};
$('move').onclick=()=>{
  const [type,id]=$('places').value.split('/');
  simulate(id?{...obj({type,id}),type}:null);
};
$('next-track').onclick=()=>{
  const old=track;
  if(!old||old.mode!=='自动')return;
  markStopped(old.t,'已跳过');event('跳过 · '+old.t.name,owner(old.t));cancelAudio();
  if(!trusted()||old.visit!==run.visit||!advance(old.visit))settle();
};
$('resume-track').onclick=()=>{
  const saved=run?.bookmark;if(!saved||track)return;
  run.bookmark=null;run.mode='自动';
  beginTrack(saved.t,'自动',trusted()&&run.visit===saved.visit?saved.visit:null,saved.offset);
};
$('resume-auto').onclick=()=>{
  if(track){markStopped(track.t,'未完成');cancelAudio();}
  else if(run.bookmark && trusted() && run.visit===run.bookmark.visit){
    markStopped(run.bookmark.t,'已跳过');event('跳过 · '+run.bookmark.t.name,owner(run.bookmark.t));run.bookmark=null;
  }
  run.mode='自动';settle();
};
$('retry').onclick=()=>{if(track)beginTrack(track.t,track.mode,track.visit,$('narration').currentTime||track.offset);};
$('heard').onclick=()=>{if(last){event('已确认听到 · '+last.t.name,owner(last.t));$('heard').disabled=true;}};
$('route').onchange=()=>{if(run)return;cancelAudio();activeRoute=$('route').value;record=[];states.clear();$('now').textContent='等待开始';renderRoute();status('已选择'+route().name);};
window.addEventListener('pagehide',()=>{if(run)end();else cancelAudio();});
async function change(work){
  if(run||busy)return;busy=true;
  try{const next=migrateBindings(await work(),base);if(!next)return;
    const d=parse(next.space||source,routes);validateState(next,d,base);await saveState(storage,next);
    cancelAudio();state=next;refreshData();record=[];states.clear();renderReview();renderRoute();status('配置已保存');
  }catch(e){status('保存失败 · '+e.message);alert(e.message);}finally{busy=false;if(db)renderRoute();}
}
$('restore-config').onclick=()=>change(async()=>({...state,space:null}));
$('open-review').onclick=()=>{$('materials').open=true;$('materials').scrollIntoView({block:'start'});};
$('quick-confirm').onclick=()=>change(async()=>{
  const {ready}=bindingNotice();
  if(!ready.length)return;
  const links={...state.links};
  for(const {t,audio,text} of ready)links[owner(t)]={type:t.type,objectId:t.id,contentId:crypto.randomUUID(),audio,text};
  return {...state,links};
});
$('confirm').onclick=()=>change(async()=>{
  const chosen=review.filter(r=>r.check.checked);
  if(!chosen.length)throw Error('请勾选已核对的项目');
  const links={...state.links};for(const r of chosen){
    if(!r.text.value||!r.audio.value)throw Error(r.t.name+' 缺少讲稿或音频');
    const k=owner(r.t);links[k]={type:r.t.type,objectId:r.t.id,contentId:links[k]?.contentId||crypto.randomUUID(),text:r.text.value,audio:r.audio.value};
  }return {...state,links};
});
for(const [id,handler] of [
  ['assets-file',async files=>{const added=await Promise.all(files.map(importFile));const items=new Map(state.extra.map(a=>[a.id,a]));for(const a of added)if(!assets.has(a.id))items.set(a.id,a);return {...state,extra:[...items.values()]};}],
  ['space-file',async files=>{const space=JSON.parse(await files[0].text());const d=parse(space,routes);const links=Object.fromEntries(Object.entries(state.links).filter(([,b])=>d[b.type+'s'].has(b.objectId)));return {...state,space,links};}],
  ['package',async files=>{const pkg=JSON.parse(await files[0].text());if(pkg.format!=='tiantan-p0-1')throw Error('请选择本测试站点导出的测试包');return pkg.config;}]
])$(id).onchange=e=>{const files=[...e.target.files];e.target.value='';if(files.length)change(()=>handler(files));};
$('export').onclick=()=>{
  const blob=new Blob([JSON.stringify({format:'tiantan-p0-1',config:state})],{type:'application/json'});
  const a=make('a');a.href=URL.createObjectURL(blob);a.download='天坛讲解测试包.json';a.click();setTimeout(()=>URL.revokeObjectURL(a.href),3000);
};
async function init(){
  [source,routes,base,stories,storage]=await Promise.all([fileJSON('v16-r01.json'),fileJSON('routes.json'),fileJSON('assets.json'),fileJSON('stories.json'),openStore('tiantan-v16-r01')]);
  let saved=await readState(storage);
  if(!saved){
    const legacy=await openStore();
    try{const previous=await readState(legacy);if(previous)saved={...previous,space:null};}finally{legacy.close();}
  }
  state=migrateBindings(saved,base)||{space:null,links:{},extra:[]};
  refreshData();validateState(state,db,base);
  opts($('route'),routes.map(r=>[r.id,r.name]));activeRoute=routes[0].id;
  renderReview();renderRoute();$('start').disabled=false;status('选择实走或模拟到达');
}
init().catch(e=>status('初始化失败 · '+e.message));
