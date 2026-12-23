'use strict';
// 公开版安装、升级和启动时不应新建页面或触发自动取样。
const fs=require('node:fs'),path=require('node:path'),vm=require('node:vm');
const assert=require('node:assert/strict');
const read=f=>fs.readFileSync(path.join(__dirname,'../ZhihuPlus-Check',f),'utf8');
const events=[];
let handler;
const chrome={
  runtime:{id:'local',onInstalled:{addListener(cb){events.push(cb)}},onMessage:{addListener(cb){handler=cb}}},
  tabs:new Proxy({}, {get(){throw Error('Background worker attempted tab access')}}),
  storage:{session:{}}
};
vm.runInNewContext(read('check.js'),{chrome});
assert.equal(events.length,0);
assert.equal(typeof handler,'function');
vm.runInNewContext(read('cards.js'),{
  chrome,location:new URL('https://www.zhihu.com/'),URL,
  document:{addEventListener(){},querySelectorAll(){return []}},
  MutationObserver:class{observe(){}}
});
let replies=0;
assert.equal(handler({app:'zhplus-check',action:'sample'},{id:'local'},()=>replies++),undefined);
assert.equal(replies,0);
handler({app:'zhplus-check',action:'stats'},{id:'local'},data=>{assert.equal(data.seen,0);replies++});
assert.equal(replies,1);
console.log('PASS: no install-time tab access, automated sampling removed, manual stats available');
