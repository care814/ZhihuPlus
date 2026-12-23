'use strict';
// Playwright 只渲染站点形状的离线示例，所有菜单均为本地桩。
const fs=require('node:fs'),path=require('node:path'),assert=require('node:assert/strict');
const offline=require('./offline.cjs');
const read=name=>fs.readFileSync(path.join(process.env.ZHP_SRC||path.resolve(__dirname,'../ZhihuPlus-Check'),name),'utf8');
const scripts=JSON.parse(read('manifest.json')).content_scripts.filter(s=>s.world==='ISOLATED');
const post=(id,article=true)=>'<div class="ContentItem '+(article?'ArticleItem':'AnswerItem')+'" id="row'+id+'">'+
  '<h2 class="ContentItem-title"><div><a href="'+(article?'https://zhuanlan.zhihu.com/p/':'https://www.zhihu.com/question/13/answer/')+id+'">'+
  (article?'在海边等一班开往春天的火车':'为什么海面会有一条闪亮的光路？')+'</a></div></h2>'+
  '<div class="RichContent is-collapsed"><div class="RichContent-inner"><span class="RichText">'+
  (article?'南风来信：天还没亮，月台上只有一只打瞌睡的猫。远处先是传来一声汽笛，接着，铁轨开始轻轻震动……':'林汀：日落时分，太阳的倒影常常变成长长的一条，随着海浪轻轻跳动……')+
  '</span> <button class="ContentItem-more">阅读全文​</button></div>'+
  '<div class="ContentItem-actions"><button class="VoteButton">▲ 赞同 328</button><button>58 条评论</button><button>☆ 收藏</button><button>♡ 喜欢</button>'+
  '<div class="Popover ShareMenu"><div class="ShareMenu-toggler" id="Share'+id+'-toggle" aria-expanded="false" aria-haspopup="true"><button>分享</button></div></div>'+
  (article?'<div class="Post-ActionMenuButton"><div class="Popover"><div id="Popover'+id+'-toggle" aria-haspopup="true" aria-expanded="false"><button class="Button Button--iconOnly"><span>​</span><svg class="Zi Zi--Dots" width="16" height="8"><path stroke="currentColor" stroke-width="2" d="M1 4h2m3 0h2m3 0h2"/></svg></button></div></div></div>':
    '<button id="Popover'+id+'-toggle" class="OptionsButton" aria-expanded="false" aria-haspopup="true" aria-label="更多">…</button>')+
    '</div></div></div>';
const card=(id,article)=>'<div class="Card TopstoryItem TopstoryItem-isRecommend"><div class="Feed">'+post(id,article)+'</div></div>';
const story=items=>'<div class="Topstory-container"><div class="Topstory-mainColumn"><div class="Topstory-content">'+items+'</div></div></div>';
const style='body{margin:0;color:#182437;background:white;font:15px/1.72 "Microsoft YaHei",sans-serif}h2{margin:0 0 6px}a{color:inherit;text-decoration:none}button{color:inherit;border:none;background:none;font:inherit;padding:0;cursor:pointer}.ContentItem-more{color:#0866ff}.ContentItem-actions{display:flex;align-items:center;gap:22px;color:#77869b;margin-top:13px;font-size:14px}.VoteButton{background:#ebf3ff;color:#0866ff;padding:4px 11px;border-radius:5px}.Popover-content{position:absolute;top:200px;left:320px;z-index:200}main{padding:20px 0}section{max-width:654px;margin:auto}';
offline(async ctx=>{
  const page=await ctx.newPage(),L=s=>page.locator(s);
  await page.setViewportSize({width:860,height:675});
  const flush=()=>page.evaluate(()=>new Promise(r=>requestAnimationFrame(()=>requestAnimationFrame(r))));
  await page.setContent('<style>'+style+'</style><main class="App-main">'+story(card(1)+card(2,false)+card(3))+'</main>');
  await page.evaluate(()=>{
    window.routeURL=new URL('https://www.zhihu.com/');
    window.events=[];window.fake={runtime:{id:'local',onMessage:{addListener(){}},sendMessage:async()=>{}}};
    window.closePanel=()=>{
      document.querySelector('.Popover-content')?.remove();
      document.querySelectorAll('[aria-expanded=true]').forEach(b=>b.setAttribute('aria-expanded','false'));
    };
    document.addEventListener('click',e=>{
      const more=e.target.closest('.ContentItem-more');
      if(more){
        const open=more.closest('.RichContent').classList.toggle('is-collapsed');
        more.textContent=open?'阅读全文':'收起';return;
      }
      const trigger=e.target.closest('[aria-haspopup=true]');
      if(!trigger)return;
      if(trigger.closest('.ShareMenu')){events.push('wrong share');return;}
      if(trigger.getAttribute('aria-expanded')==='true'){closePanel();return;}
      trigger.setAttribute('aria-expanded','true');
      const panel=document.createElement('div');panel.className='Popover-content';
      panel.id=trigger.id.replace('-toggle','-content');
      panel.setAttribute('aria-labelledby',window.mismatch?'other-toggle':trigger.id);
      const menu=document.createElement('div');menu.className='Menu Post-ActionMenu';
      panel.append(menu);
      for(const t of window.reportOnly?['举报']:['不喜欢该内容','不再推荐作者：南风来信','我不喜欢：旅行 等','举报']){
        const b=document.createElement('button');b.className='Button Menu-item';b.textContent=t;
        b.onclick=()=>{events.push([trigger.id,t]);closePanel()};menu.append(b);
      }
      document.body.append(panel);
    });
  });
  for(const rule of scripts){
    for(const file of rule.css)await page.addStyleTag({content:read(file)});
    for(const file of rule.js)await page.addScriptTag({content:'((location,chrome)=>{'+read(file)+'})(window.routeURL,window.fake)'});
  }
  await flush();
  await page.emulateMedia({reducedMotion:'no-preference'});
  const perf=await page.evaluate(async()=>{
    const item=document.querySelector('#row2'),card=item.closest('.TopstoryItem'),main=document.querySelector('.Topstory-mainColumn');
    const box=card.getBoundingClientRect,find=item.querySelector,findAll=main.querySelectorAll;
    const panel=document.createElement('div');panel.className='Comments-container';item.append(panel);
    const tick=()=>new Promise(r=>requestAnimationFrame(r));await tick();await tick();
    let measurements=0,checks=0,scans=0;
    card.getBoundingClientRect=function(){measurements++;return box.call(this)};
    item.querySelector=function(s){if(s==='.ContentItem-title a[href]')checks++;return find.call(this,s)};
    main.querySelectorAll=function(s){if(s.includes('data-zhp-open'))scans++;return findAll.call(this,s)};
    for(let i=0;i<120;i++)item.dispatchEvent(new PointerEvent('pointermove',{bubbles:true,clientX:722+i%24,clientY:212}));
    await tick();await tick();
    for(let i=0;i<24;i++){panel.append(document.createElement('span'));await Promise.resolve();}
    for(let i=0;i<8;i++){window.dispatchEvent(new Event('scroll'));await tick();}
    delete card.getBoundingClientRect;delete item.querySelector;delete main.querySelectorAll;panel.remove();
    return {measurements,checks,scans};
  });
  console.log('120 pointer events in a frame, 24 comment additions, 8 scroll frames',perf);
  if(process.env.MEASURE_ONLY)return;
  assert(perf.measurements<=1);assert.equal(perf.checks,0);assert.equal(perf.scans,0);
  await page.emulateMedia({reducedMotion:'reduce'});
  const snap=async name=>{if(process.env.SHOTS)await page.screenshot({path:path.join(process.env.SHOTS,name+'-070.png')})};
  const first='.TopstoryItem:first-child',peel=L(first+' > .zhp-peel');
  assert.equal(await L('.zhp-peel').count(),3);
  assert.equal(await L('#row1 a').getAttribute('data-zhp-label'),'专栏');
  await page.mouse.move(3,3);
  await L('#row1 h2').hover();await flush();
  await peel.hover();await snap('article');
  await L('#Popover1-toggle button').click();
  assert.equal(await L('[data-zhp-popup=more] [data-zhp-option=dislike]').count(),1);
  await page.evaluate(()=>closePanel());await peel.click();await L('.zhp-undo').click();
  const events=()=>page.evaluate(()=>events);
  assert.deepEqual(await events(),[]);
  await page.clock.install();
  for(const mode of ['mismatch','reportOnly','normal']){
    await page.clock.runFor(600);
    await page.evaluate(mode=>{window.mismatch=mode==='mismatch';window.reportOnly=mode==='reportOnly'},mode);
    await L('#row1 h2').hover();await peel.click();await page.mouse.move(10,5);
    await page.clock.runFor(9200);
    assert.equal(await L('.zhp-receipt').count(),0);
    assert.deepEqual(await events(),mode==='normal'?[['Popover1-toggle','不喜欢该内容']]:[]);
  }
  console.log('PASS: article wrapper, three dots, undo, exact feedback only, mismatched and report-only menus untouched');
  async function route(path,html){
    await page.evaluate(({path,html})=>{
      routeURL.pathname=path;document.querySelector('main').innerHTML=html;dispatchEvent(new Event('popstate'));
    },{path,html});await page.clock.runFor(90);
  }
  await route('/column-square',story('<div class="hot-column-container">'+post(6)+'</div><div id="stream"></div>'));
  assert.equal(await L('.zhp-peel').count(),0);
  await L('#stream').evaluate((e,html)=>e.innerHTML=html,post(7));await page.clock.runFor(100);
  assert.equal(await L('#row7 > .zhp-peel').count(),1);
  await route('/column/demo','<section>'+post(8)+post(9,false)+'</section><aside>'+post(10)+'</aside>');
  assert.equal(await L('[data-zhp-column-post]').count(),2);
  assert.equal(await L('#row9 a').getAttribute('data-zhp-label'),'回答');
  await L('#row8 h2').hover();await L('#row8 > .zhp-peel').hover();await snap('column-list');
  await L('#row8 > .zhp-peel').click();await page.clock.runFor(9200);
  assert.equal(await L('.zhp-local-receipt').count(),1);
  await L('.zhp-undo').click();await page.clock.runFor(700);
  await L('#row8 h2').hover();await L('#row8 > .zhp-peel').click();
  await L('#row8 h2 a').evaluate(a=>a.href='https://zhuanlan.zhihu.com/p/88');await page.clock.runFor(90);
  assert.equal(await L('.zhp-receipt').count(),0);
  await L('#row8 h2 a').click();await page.clock.runFor(90);
  assert.equal(await L('#row8 a[data-zhp-open]').count(),1);
  await L('#row8 .ContentItem-more').click();await page.clock.runFor(90);
  assert.equal(await L('#row8 a[data-zhp-open]').count(),0);
  await route('/ring-feeds',story('<div>圈子</div>'));
  assert.equal(await L('.zhp-peel').count(),0);
  assert.deepEqual(await events(),[['Popover1-toggle','不喜欢该内容']]);
  console.log('PASS: late column posts, ranking and sidebar excluded, local hide, restore, recycled identity, reading, route cleanup');
}).catch(e=>{console.error(e);process.exitCode=1});
