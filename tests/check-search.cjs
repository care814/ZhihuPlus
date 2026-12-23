'use strict';
const fs=require('node:fs'),path=require('node:path'),assert=require('node:assert/strict');
const offline=require('./offline.cjs');
const read=name=>fs.readFileSync(path.resolve(__dirname,'../ZhihuPlus-Check',name),'utf8');
const extension=JSON.parse(read('manifest.json')).content_scripts.filter(s=>s.world==='ISOLATED');
const css=extension.flatMap(s=>s.css).map(read).join('\n');
const js='((location,chrome)=>{'+extension.flatMap(s=>s.js).map(read).join('\n')+
  '})(window.routeURL,{runtime:{onMessage:{addListener(){}}}})';
const tabNames=['综合','用户','论文','AI 搜索','专栏','盐选内容','电子书','圈子','话题','视频','想法'];
const tabs='<div class="scroll"><div class="SearchTabs"><div class="SearchTabs-inner"><div class="SearchTabs-actions">'+
  '<ul role="tablist" class="Tabs">'+tabNames.map((t,i)=>'<span><li class="Tabs-item" role="tab"><a class="Tabs-link '+
    (i?'':'is-active')+'" href="#tab'+i+'">'+t+'</a></li></span>').join('')+'</ul>'+
  '<button class="SearchTabs-customFilterEntry">筛选</button></div></div></div></div>';
const card=(kind,title,description)=>'<div class="Card SearchResult-Card" role="listitem"><div class="List-item">'+
  '<div class="ContentItem '+kind+'"><h2 class="ContentItem-title"><span><div><a href="#open">'+title+'</a></div></span></h2>'+
  '<div class="RichContent Highlight is-collapsed"><div class="RichContent-inner">'+description+
  ' <button class="ContentItem-more">阅读全文</button></div></div></div></div></div>';
const results='<div class="SearchMain"><div class="ListShortcut"><div class="List"><div role="list">'+
  card('ArticleItem','怎么写好第一个单元测试？','林间：从一个小函数开始，给 <em>test</em> 起一个能说明预期行为的名字。')+
  card('AnswerItem','如何判断一个测试用例是否有效？','小舟：先确认用例在修复前能失败，再确认修复之后能通过。')+
  '<div class="Card SearchResult-Card"><div class="List-item"><h2 class="ContentItem-title"><a href="#related">相关搜索</a></h2></div></div>'+
  '</div></div></div></div>';
const search='<div>'+tabs+'<div class="Search-container"><div></div><div class="inner">'+results+'</div></div></div>';
const side='<aside data-tshape-right-sidebar="true"><div>大家都在搜</div></aside>';
const home='<div class="Topstory-container"><div class="Topstory-mainColumn">推荐</div><div class="GlobalSideBar">首页侧栏</div></div>';
// 与线上相同的两种入口。站内跳转暂存首页，直接打开则没有并行路由。
const shell=body=>'<style>*{box-sizing:border-box}body{margin:0;font:15px/1.6 "Microsoft YaHei"}a{color:inherit;text-decoration:none}'+
  'header{height:62px}header>div{width:704px;max-width:100%;margin:auto;padding-block:18px;border-bottom:1px solid #ddd}'+
  '.frame,.columns,.SearchTabs-actions{display:flex}.frame{margin:auto;width:1200px}.columns{width:1100px}.box{width:784px}'+
  '.Search-container,.SearchTabs-inner,.inner,.SearchMain,.SearchTabs-actions{width:784px;padding:0 40px}'+
  '.scroll{overflow:auto;width:784px}.Tabs{list-style:none;white-space:nowrap}.Tabs-item{display:inline-block;padding:0 10px}'+
  '.Tabs-link{display:block;line-height:46px}.is-active{box-shadow:inset 0 -2px #0866ff}'+
  '.SearchResult-Card{padding:14px}h2{margin:0 0 6px}button{font:inherit;border:0;background:none}'+
  '[data-parallel-route-pane=stashed]{display:none}.back{position:fixed;top:50%;left:140px}aside{width:144px;border:1px solid #ddd}</style>'+
  '<header><div><nav>关注　推荐　热榜</nav></div></header><div class="frame"><aside><div><nav>'+
  '<a href="/"><span>首页</span></a><a href="/column-square"><span>专栏</span></a><a href="/ring-feeds"><span>圈子</span></a>'+
  '</nav></div></aside><div class="columns"><div class="box"><main class="App-main">'+body+'</main></div>'+side+'</div></div>';
offline(async ctx=>{
  const p=await ctx.newPage(),L=s=>p.locator(s);
  const settle=()=>p.evaluate(()=>new Promise(r=>requestAnimationFrame(()=>requestAnimationFrame(r))));
  const mount=async(body,url)=>{
    await p.goto('about:blank');await p.setContent(shell(body));
    await p.evaluate(url=>window.routeURL=new URL(url,'https://www.zhihu.com'),url);
    await p.addStyleTag({content:css});await p.addScriptTag({content:js});await settle();
  };
  const check=async(width,pinned=false)=>{
    await p.setViewportSize({width,height:850});await settle();
    const rect=s=>L(s).boundingBox();
    const title=await rect('.ArticleItem h2'),row=await rect('.SearchTabs-actions'),nav=await rect('[data-zhp-left]');
    const filter=await rect('.SearchTabs-customFilterEntry'),list=await rect('.Tabs');
    assert.equal(await L('html').getAttribute('data-zhp-section'),'搜索');
    assert.equal(await L('[data-zhp-column]').getAttribute('class'),'SearchMain');
    assert.equal(await L('[data-zhp-side]').isVisible(),pinned);
    assert.equal(await L('[data-zhp-column]').count(),1);
    assert.equal(await L('[data-zhp-list],.zhp-peel').count(),0);
    assert.equal(await L('[data-zhp-left]').isVisible(),width>840);
    assert(!nav||nav.x+nav.width<title.x,'navigation overlaps search at '+width);
    if(!nav){
      const menu=await rect('.zhp-mobile');
      assert(menu.x+menu.width<=list.x,'mobile menu covers tabs at '+width);
    }
    assert.equal(row.x,title.x);assert.equal(row.width,title.width);
    assert(list.x+list.width<=filter.x&&filter.x+filter.width<=title.x+title.width+1);
    assert.equal(await L('html').evaluate(e=>e.scrollWidth),width);
    if(!pinned)assert.equal(title.x+title.width/2,width/2);
    else assert(title.x+title.width<(await rect('[data-zhp-side]')).x);
    if(width>=1220)assert.equal(title.width,704);
  };
  await mount(search,'/search?type=content&q=test');
  for(const w of [390,650,840,841,900,1070,1071,1280,1450])await check(w);
  await check(390);
  await L('[href="#tab10"]').click();assert.equal(await p.evaluate(()=>location.hash),'#tab10');
  assert(await L('.Tabs').evaluate(el=>el.scrollLeft>0));
  await check(1450);
  const badge=s=>L(s).evaluate(a=>getComputedStyle(a,'::before').content);
  assert.equal(await badge('.ArticleItem a'),'"专栏"');
  assert.equal(await badge('.AnswerItem a'),'"回答"');
  assert.equal(await badge('[href="#related"]'),'none');
  await L('.ArticleItem a').click();assert.equal(await p.evaluate(()=>location.hash),'#open');
  await L('.zhp-edge').click();await L('.zhp-pin').click();
  for(const w of [1450,1280,1100,981])await check(w,true);
  await L('.zhp-pin').click();await L('.zhp-edge').click();
  console.log('PASS: direct search, tabs, native links, result types, drawer and compact layouts');
  await mount('<div data-parallel-route-root="true"><div id="home" data-parallel-route-pane="active">'+home+
    '</div><div id="search" data-parallel-route-pane="stashed" aria-hidden="true">'+
    '<div class="back"><button aria-label="返回首页">←</button><div class="tip" style="position:absolute;top:100%;left:-110px;width:286px">'+
    '可按 Esc 快速返回<button aria-label="关闭提示">×</button></div></div>'+search+'</div></div>','/');
  const switchTo=async searching=>{
    await p.evaluate(searching=>{
      routeURL.pathname=searching?'/search':'/';dispatchEvent(new Event('popstate'));
    },searching);
    await settle();
    await p.evaluate(searching=>{
      for(const el of document.querySelectorAll('[data-parallel-route-pane]')){
        const active=(el.id==='search')===searching;
        el.dataset.parallelRoutePane=active?'active':'stashed';
        el.setAttribute('aria-hidden',String(!active));
      }
    },searching);await settle();
    assert.equal(await L('[data-parallel-route-pane=stashed] :is([data-zhp-column],[data-zhp-wide],[data-zhp-side])').count(),0);
  };
  await switchTo(true);await check(1450);
  const nav=await L('[data-zhp-left]').boundingBox(),back=await L('.back').boundingBox();
  assert(nav.y+nav.height<back.y);
  const tip=await L('.tip').boundingBox();
  assert(tip.x>=0&&tip.x+tip.width<(await L('.SearchMain').boundingBox()).x&&tip.y+tip.height<=back.y);
  await L('.SearchMain').evaluate(e=>e.remove());await settle();
  await L('.inner').evaluate((el,html)=>el.innerHTML=html,results);await check(1280);
  await L('[data-tshape-right-sidebar]').evaluate(e=>e.remove());await settle();
  assert(!await L('.zhp-edge').isVisible());
  await L('.columns').evaluate((el,html)=>el.insertAdjacentHTML('beforeend',html),side);await settle();
  assert(await L('.zhp-edge').isVisible());
  await switchTo(false);
  assert.equal(await L('html').getAttribute('data-zhp-section'),'推荐');
  assert.equal(await L('.Topstory-mainColumn[data-zhp-column]').count(),1);
  await switchTo(true);await check(1280);
  console.log('PASS: cached home, asynchronous pane switches, late side and result replacement, back/forward');

  // 新版首页的右栏和 main 分开，内容列外面有额外的包装。原生三栏总宽 1369px。
  const feed='<div class="Topstory-recommend"><div class="Card TopstoryItem-isRecommend">推荐内容</div></div>';
  const fullPage=content=>'<style>.frame{width:1369px;gap:45px}.frame>aside{width:176px}'+
    '.columns{width:1148px;gap:44px}.columns>aside{width:320px}.site-column{width:784px;padding:0 40px}'+
    '.site-composer{height:130px}.Topstory-recommend{min-height:500px}</style>'+
    '<div data-parallel-route-root="true"><div id="home" data-parallel-route-pane="active">'+content+
    '</div><div id="search" data-parallel-route-pane="stashed" aria-hidden="true">'+search+'</div></div>';
  const homeCheck=async()=>{
    const left=await L('[data-zhp-left]').boundingBox(),result=await L('.Topstory-recommend').boundingBox();
    const edge=L('.zhp-edge'),right=L('aside[data-tshape-right-sidebar]');
    console.log('Home',{left:left.x,navWidth:left.width,feed:result.x,width:result.width,edge:await edge.isVisible()});
    assert.equal(await L('html').getAttribute('data-zhp-layout'),'story');
    assert(Math.abs(left.x-1450*.0615)<1&&left.width===144&&left.y===90);
    assert.equal(result.width,704);assert.equal(result.x,373);
    assert.equal((await L('.site-composer').boundingBox()).x,result.x);
    assert(await edge.isVisible());assert(!await right.isVisible());
    await edge.click();assert(await right.isVisible());
    await edge.click();assert(!await right.isVisible());
    assert.deepEqual(await L('[data-zhp-left]').boundingBox(),left);
    await edge.click();await L('.zhp-pin').click();
    await L('.site-composer').click();assert(await right.isVisible());
    await edge.click();assert(!await right.isVisible());
    assert.deepEqual(await L('[data-zhp-left]').boundingBox(),left);
  };
  await p.setViewportSize({width:1450,height:915});
  const stream='<div class="site-composer">分享此刻的想法</div>'+feed;
  await mount(fullPage('<div class="Topstory-container"><div><div class="site-column Topstory-mainColumn">'+stream+'</div></div></div>'),'/');
  await homeCheck();
  await switchTo(true);await check(1450);await switchTo(false);await homeCheck();
  await mount(fullPage('<div class="site-column">'+stream+'</div>'),'/');
  await homeCheck();
  // 先渲染外框，再异步补首页帖子。并行路由可能只切换容器的可见状态。
  await mount(fullPage('<div class="site-column"><div class="site-composer">发布框</div><div class="stream"></div></div>'),'/');
  assert.equal(await L('html').getAttribute('data-zhp-layout'),'native');
  await L('.stream').evaluate(el=>el.innerHTML='<div class="TopstoryItem-isRecommend">推荐内容</div>');
  await settle();assert.equal(await L('html').getAttribute('data-zhp-layout'),'story');
  await L('.stream').evaluate((el,html)=>el.innerHTML=html,feed);await settle();
  await homeCheck();
  await L('#home').evaluate(el=>{
    el.dataset.parallelRoutePane='stashed';el.style.display='block';el.setAttribute('aria-hidden','false');
  });
  await settle();await homeCheck();
  console.log('PASS: desktop home, external sidebar, delayed results, visible cached pane, drawer and return from search');
}).catch(e=>{console.error(e);process.exitCode=1});
