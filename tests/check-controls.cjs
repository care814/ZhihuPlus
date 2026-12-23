'use strict';
// 仅用模拟卡片复现点击与全文显示之间的时间差。无需浏览器或网络。
const assert = require('node:assert/strict');
const { readFileSync } = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');
const source = readFileSync(path.join(__dirname,'../ZhihuPlus-Check/cards.js'),'utf8');

function check(label, clickFirst, hasClass) {
  const handlers = {};
  let receive, open = false;
  const button = {textContent:label, closest:()=>card};
  const rich = {
    classList:{contains:name=>hasClass && !open && name==='is-collapsed'},
    querySelector:()=>null,
    querySelectorAll:()=>[button]
  };
  const card = {
    isConnected:true,
    classList:{contains:name=>name==='AnswerItem'},
    querySelector:selector=>selector==='.RichContent' ? rich : {href:'https://www.zhihu.com/question/25/answer/91'},
    querySelectorAll:selector=>selector.includes('button') ? [button] : [],
    getClientRects:()=>[{}],
    getBoundingClientRect:()=>({top:100,bottom:400,width:704})
  };
  const env = {
    document:{querySelectorAll:()=>[card],addEventListener:(name,fn)=>{handlers[name]=fn;}},
    location:new URL('https://www.zhihu.com/'),URL,innerHeight:900,
    MutationObserver:class {observe(){}},
    chrome:{runtime:{id:'test',onMessage:{addListener(fn){receive=fn;}}}}
  };
  vm.runInNewContext(source,env);
  function stats(){
    let result;
    receive({app:'zhplus-check',action:'stats'},{id:'test'},data=>{result=data;});
    return result;
  }
  assert.equal(stats().seen,1);
  const click=()=>handlers.click({target:{closest:()=>button}});
  if (clickFirst) click();
  handlers['zhplus:feed-check:v1']({detail:JSON.stringify({
    valid:true, source:'list', rows:[['answer:91',2,false]]
  })});
  if (!clickFirst) click();
  assert.equal(stats().late,Number(clickFirst));
  assert.equal(stats().marked,Number(!clickFirst));
  open=true;
  button.textContent='收起\u200b';
  assert.equal(stats().current.status,clickFirst?'unknown':'marked');
  button.textContent=label;
  open=false;
  assert.equal(stats().marked,Number(!clickFirst));
}
for (const label of ['阅读全文','\u200b阅读全文','阅读全文\u200b','阅\u200b读 全文']) {
  for (const clickFirst of [false,true]) {
    for (const hasClass of [false,true]) check(label,clickFirst,hasClass);
  }
}
console.log('PASS: 16 cases for button text, collapsed state, early and late signals.');
