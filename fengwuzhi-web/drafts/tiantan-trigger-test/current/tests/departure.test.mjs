import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {newLegs,due} from '../dist/departure.mjs';
import {parse} from '../dist/spatial.mjs';
const data=name=>JSON.parse(readFileSync(new URL('../dist/data/'+name,import.meta.url)));
const routes=data('routes.json'),db=parse(data('v16-r01.json'),routes);
for(const mode of ['A','B','C']){
  const legs=()=>newLegs(routes[0],db,mode);
  for(const index of [0,1]){
    test(mode+' / Edge '+(index+1)+' 正常、离栏与去重',()=>{
      const group=legs(),leg=group[index];
      Object.assign(leg,{active:true,inside:true});
      assert.equal(due(leg),-1);
      leg.ended=true;
      if(mode==='C'){assert.equal(due(leg),-1);leg.inside=false;}
      assert.equal(due(leg),0);
      leg.lines[0]='已播完';
      if(mode==='B'){assert.equal(due(leg),-1);leg.inside=false;}
      assert.equal(due(leg),1);
      leg.lines[1]='已播完';
      for(const inside of [true,false,true]){leg.inside=inside;assert.equal(due(leg),-1);}
      assert.deepEqual(group[1-index].lines,['等待','等待']);
    });
    test(mode+' / Edge '+(index+1)+' 提前离栏和失效',()=>{
      const leg=legs()[index];
      Object.assign(leg,{active:true,inside:false});
      assert.equal(due(leg),-1);leg.ended=true;assert.equal(due(leg),1);
      leg.cancelled=true;assert.equal(due(leg),-1);
    });
  }
}
test('关闭及非实验路线',()=>{
  for(const r of routes)assert.deepEqual(newLegs(r,db,'off'),[]);
  for(const r of routes.slice(1))assert.deepEqual(newLegs(r,db,'B'),[]);
});
