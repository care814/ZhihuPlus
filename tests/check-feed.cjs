'use strict';
const offline=require('./offline.cjs');
const assert=require('node:assert/strict');
const source=require('node:fs').readFileSync(require('node:path').join(__dirname,'../ZhihuPlus-Check/feed.js'),'utf8');
offline(async ctx=>{
  const page=await ctx.newPage();
  await page.evaluate(()=>{
    window.packets=[];window.exceptions=[];
    window.addEventListener('unhandledrejection',e=>exceptions.push(String(e.reason)));
    document.addEventListener('zhplus:feed-check:v1',e=>packets.push(JSON.parse(e.detail)));
    window.savedFetch=window.fetch=()=>Promise.reject(new TypeError('Failed to fetch'));
    window.XMLHttpRequest=class extends EventTarget {open(method,url){this.responseURL=url;}};
    window.routeURL=new URL('https://www.zhihu.com/column-square');
    const {json,text}=Response.prototype,open=XMLHttpRequest.prototype.open;
    window.idle=()=>Response.prototype.json===json&&Response.prototype.text===text&&XMLHttpRequest.prototype.open===open;
    window.go=path=>{routeURL.pathname=path;window.dispatchEvent(new Event('popstate'));return idle();};
  });
  await page.addScriptTag({content:'((location)=>{'+source+'})(routeURL)'});
  assert.deepEqual(await page.evaluate(()=>[idle(),go('/'),go('/ring-feeds'),go('/hot'),go('/')]),[true,false,true,true,false]);
  const results=await page.evaluate(async()=>{
    const base='https://www.zhihu.com/api/v3/feed/topstory/recommend';
    const body='{"data":[{"target":{"id":2118765030403860177,"type":"answer","paid_info":{"type":"book"}}}]}';
    const response=(text=body,url=base,status=200)=>{
      const r=new Response(text,{status});Object.defineProperty(r,'url',{value:url});return r;
    };
    const same=window.fetch===window.savedFetch;
    const rejection=await fetch(base).catch(e=>e.message);
    await response(body,base+'-elsewhere').text();await response(body,'https://other.test/api/v3/feed/topstory/recommend').json();
    const skipped=packets.length;
    const value=await response(body,base+'?next').text();
    const json=await response().json();
    await response('bad').json().catch(()=>{});
    await response('no',base,503).text();
    const f=new XMLHttpRequest();f.open('GET',base);f.responseType='text';f.status=200;f.response=body;
    f.dispatchEvent(new Event('loadend'));
    const broken=new XMLHttpRequest();broken.open('GET',base);broken.status=0;broken.responseURL='';
    broken.dispatchEvent(new Event('loadend'));
    const backup=response();Object.defineProperty(backup,'clone',{value:()=>{throw Error('clone unavailable')}});
    const intact=(await backup.json()).data.length;
    return {same,rejection,skipped,text:value===body,kind:json.data[0].target.type,intact};
  });
  assert.deepEqual(results,{same:true,rejection:'Failed to fetch',skipped:0,text:true,kind:'answer',intact:1});
  await page.waitForFunction(()=>packets.length===7);
  const state=await page.evaluate(()=>({packets,exceptions}));
  assert.deepEqual(state.exceptions,[]);
  assert(await page.evaluate(()=>go('/search')));
  console.log('PASS: feed reader activated only at home, disabled after channel changes');
  assert.equal(state.packets.filter(m=>!m.valid).length,3);
  assert.equal(state.packets.filter(m=>m.rows[0]?.[0]==='answer:2118765030403860177'&&m.rows[0]?.[1]===2).length,3);
  console.log('PASS: untouched fetch, unrelated responses ignored, json/text/XHR, long IDs, malformed responses, network and clone failures');
  // 响应头已收到，读取 JSON 时才断开。原读取和克隆分支都会拒绝。
  const interrupted=await page.evaluate(async()=>{
    go('/');
    packets.length=0;
    const url='https://www.zhihu.com/api/v3/feed/topstory/recommend';
    const broken=()=>{
      const stream=new ReadableStream({start(controller){
        controller.enqueue(new TextEncoder().encode('{"data":['));
        setTimeout(()=>controller.error(new TypeError('Failed to fetch')),15);
      }});
      const r=new Response(stream);
      Object.defineProperty(r,'url',{value:url});
      return r;
    };
    const original=broken().json();
    // 模拟调用方晚于浏览器的 unhandledrejection 事件才读取失败信息。
    await new Promise(resolve=>setTimeout(resolve,130));
    const error=await original.catch(e=>[e.name,e.message]);
    const other=await broken().text().catch(e=>e.message);
    await new Promise(resolve=>setTimeout(resolve,60));
    return {error,other,exceptions,failures:packets.filter(p=>!p.valid).length};
  });
  assert.deepEqual(interrupted,{error:['TypeError','Failed to fetch'],other:'Failed to fetch',exceptions:[],failures:2});
  console.log('PASS: interrupted json/text bodies, delayed rejection handler, one diagnostic per failed response');
}).catch(e=>{console.error(e);process.exitCode=1;});
