'use strict';
const vm = require('node:vm');
const fs = require('node:fs');
const path = require('node:path');
const assert = require('node:assert/strict');
const worker = fs.readFileSync(path.join(__dirname,'../ZhihuPlus-Check/check.js'),'utf8');
const store = {},event={addListener(){}};
let read;
const chrome={
  runtime:{id:'check',onMessage:{addListener:f=>{read=f;}},onInstalled:event},
  storage:{session:{
    async get(k){return {[k]:structuredClone(store[k])};},
    async set(obj){await new Promise(setImmediate);Object.assign(store,structuredClone(obj));}
  }},
  tabs:{onUpdated:event,onRemoved:event}
};
const start=()=>vm.runInNewContext(worker,{chrome});
const submit=(bucket,delta=1,source={})=>new Promise(resolve=>{
  const ret=read({app:'zhplus-check',action:'evidence',bucket,delta,extra:'DO_NOT_STORE'},
    {id:'check',tab:{id:41},frameId:0,url:'https://www.zhihu.com/?sample',...source},resolve);
  if(ret!==true)resolve(false);
});
(async()=>{
  start();
  const results=await Promise.all([
    submit('shown'),submit('shown',1,{tab:{id:99}}),submit('missed'),submit('unknown'),submit('shown',-1)
  ]);
  assert(results.every(Boolean));
  assert.deepEqual(store,{evidence:{shown:1,missed:1,unknown:1}});
  start();
  assert(await submit('missed'));
  assert(await submit('shown',-1));
  assert(await submit('shown',-1));
  for(const source of [{url:'https://www.zhihu.com/question/33'}, {url:'https://www.zhihu.com.evil.org/'},
    {id:'other'}, {frameId:1}, {tab:undefined}]) assert.equal(await submit('shown',1,source),false);
  for(const [bucket,delta] of [['anything',1],['__proto__',1],['shown',10],['unknown',0]])
    assert.equal(await submit(bucket,delta),false);
  assert.deepEqual(store,{evidence:{shown:0,missed:2,unknown:1}});
  console.log('PASS: simultaneous tabs, worker restart, bounded corrections, three counters only, invalid inputs ignored');
})().catch(e=>{console.error(e);process.exitCode=1;});
