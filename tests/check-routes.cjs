'use strict';
const path=require('node:path'),assert=require('node:assert/strict'),fs=require('node:fs');
const offline=require('./offline.cjs');
const src=path.resolve(__dirname,'../ZhihuPlus-Check');
const read=f=>fs.readFileSync(path.join(src,f),'utf8');
const manifest=JSON.parse(read('manifest.json'));
const home=manifest.content_scripts.find(o=>o.js.includes('home.js'));
const script='((location)=>{'+home.js.map(read).join('\n')+'})(window.routeURL)';
const matches=(url,p)=>new RegExp('^'+p.split('*').map(part=>part.replace(/[\\^$()+.?|[\]{}]/g,'\\$&')).join('.*')+'$').test(url);
const eligible=url=>home.matches.some(p=>matches(url,p))&&!home.exclude_matches?.some(p=>matches(url,p));
const server='https://www.zhihu.com';
const pages={'/':'推荐','/column-square':'专栏','/ring-feeds':'圈子','/follow':'关注','/hot':'热榜','/project-square':'AI Works'};
for(const url of [...Object.keys(pages),'/question/11/answer/77','/search?q=1','/people/demo'])assert(eligible(server+url));
for(const url of ['/settings/profile','/signin','/messages','/creator/home','/pay/order'])assert(!eligible(server+url));
assert(eligible('https://zhuanlan.zhihu.com/p/30'));
assert(!eligible('https://zhuanlan.zhihu.com/write'));
for(const rule of manifest.content_scripts){
  assert.deepEqual(rule.exclude_matches,home.exclude_matches);
  assert(rule.matches.includes(server+'/*'));
}
const nav='<aside><div><nav>'+
  Object.entries({'/':'首页','/column-square':'专栏','/ring-feeds':'圈子','/project-square':'AI Works','/consult':'付费咨询'}).map(([url,t])=>
  '<a href="'+server+url+'"><div><svg></svg></div><span>'+t+'</span></a>'+(t==='圈子'?'<div></div>':'')).join('')+
  '<a href="https://zhida.zhihu.com/"><div></div><span>直答</span></a>'+
  '<div><button><span><svg></svg><span style="opacity:0">创作</span></span></button></div><button><div></div><span>关于我们</span></button></nav></div></aside>';
const story='<div class="Topstory"><div class="Topstory-container"><div class="Topstory-mainColumn"><div class="Topstory-mainColumnCard"><div class="Topstory-content"><div class="hot-column-container"><div class="hot-column"><div class="card card-tshaped">内容</div></div></div></div></div></div><div><div style="position:sticky"><div class="Card"><div class="New-KfeCollection-CreateSaltCard">侧栏</div></div></div></div></div></div>';
const shell=body=>'<header><div><nav>关注 推荐 热榜</nav></div></header><div class="frame">'+nav+'<div class="box"><main class="App-main">'+body+'</main></div></div>';
const base='<style>*{box-sizing:border-box}body{margin:0}header{height:62px}header>div{display:flex;width:704px;margin-left:150px}.frame,.Topstory-container{display:flex}.box,.Topstory-container{width:1104px}.Topstory-mainColumn{width:784px;padding:0 40px}aside{width:58px}aside nav{display:flex;border:1px solid;padding:16px 12px;flex-direction:column}aside nav a,aside nav button{display:flex;width:34px;height:34px}aside nav span{opacity:0}aside nav>div:empty::after{content:" "}.hot-column-container{height:100px}</style>';
offline(async ctx=>{
  const page=await ctx.newPage();
  await page.setViewportSize({width:1280,height:840});
  const L=s=>page.locator(s);
  const flush=()=>page.evaluate(()=>new Promise(r=>requestAnimationFrame(()=>requestAnimationFrame(r))));
  const mount=async(url,content)=>{
    await page.goto('about:blank');
    await page.setContent(base+content);
    await page.evaluate(url=>{window.routeURL=new URL(url);},url);
    await page.addStyleTag({content:home.css.map(read).join('\n')});
    await page.addScriptTag({content:script});await flush();
  };
  const go=async (url,replace=false,kind='popstate')=>{
    await page.evaluate(({url,replace,kind})=>{
      routeURL.pathname=url;
      if(replace){
        const n=document.querySelector('aside');
        const previous=document.querySelector('.Topstory-container');
        n.outerHTML=replace.nav;previous.closest('.Topstory').outerHTML=replace.story;
      }
      if(kind==='navigation')navigation.dispatchEvent(new Event('currententrychange'));
      else if(kind)window.dispatchEvent(new Event(kind));
    },{url,replace:replace?{nav,story}:null,kind});await flush();
  };
  const check=async url=>{
    assert.equal(await L('html').getAttribute('data-zhp-section'),pages[url],url);
    assert.equal(await L('.zhp-more').count(),1);
    assert.equal(await L('[data-zhp-current]').count(),1);
    assert.equal((await L('[data-zhp-current]').textContent()).trim(),({'/column-square':'专栏','/ring-feeds':'圈子','/project-square':'更多服务'})[url]||'首页');
    assert.equal(await L('aside .zhp-icon').count(),6);
    assert.equal(await L('[data-zhp-entry=home]').count(),1);
    assert.equal(await L('.zhp-services a[href="https://zhida.zhihu.com/"]').count(),1);
    assert.equal(await L('aside [data-zhp-extra]:visible').count(),0);
    assert.equal(await L('[data-zhp-nav]>div:empty:visible').count(),0);
    assert.equal(await L('[data-zhp-entry=pen]>span:visible').count(),0);
    assert.equal(await L('[data-zhp-entry=pen]').evaluate(e=>getComputedStyle(e,'::after').content),'"创作"');
    assert.equal(await L('.zhp-controls').count(),1);
    assert.equal(await L('.zhp-peel').count(),0);
    assert((await L('.zhp-edge').isVisible()));
    const m=await L('.Topstory-mainColumn').boundingBox();
    assert.equal(m.width,704);assert.equal(m.x,288);
    const h=await L('[data-zhp-head]').boundingBox();assert(Math.abs(h.x-m.x)<1);
  };
  for(const url of Object.keys(pages)){
    await mount(server+url+'?from=tab',shell(story));await check(url);
  }
  console.log('PASS: six direct channel URLs with no recommendation cards, full-width root, correct nav, and side controls');
  for(const [url,replace,kind] of [['/column-square',false,'navigation'],['/ring-feeds',true,''],['/hot',false,'popstate'],['/follow',false,'pageshow'],['/',true,'popstate']]){
    await go(url,replace,kind);await check(url);
  }
  await L('.zhp-more').click();
  assert((await L('.zhp-services').boundingBox()).x+(await L('.zhp-services').boundingBox()).width<=288);
  await go('/column-square',false,'navigation');
  assert(!await L('.zhp-services').isVisible());
  // Identical frame across channels, then a stream of list and image updates.
  const metrics=await page.evaluate(async()=>{
    const result={shellRemovals:0,sectionWrites:0,headerReads:0};
    const root=document.documentElement,head=document.querySelector('[data-zhp-head]');
    const observer=new MutationObserver(records=>{
      for(const r of records){
        if(r.attributeName==='data-zhp-section')result.sectionWrites++;
        else if(r.oldValue!==null)result.shellRemovals++;
      }
    });
    observer.observe(root,{attributes:true,attributeOldValue:true,subtree:true,
      attributeFilter:['data-zhp-section','data-zhp-container','data-zhp-head','data-zhp-nav','data-zhp-column']});
    const tick=()=>new Promise(r=>requestAnimationFrame(()=>requestAnimationFrame(r)));
    routeURL.pathname='/ring-feeds';dispatchEvent(new Event('popstate'));
    await tick();await tick();
    result.sectionWrites=0;
    const measure=head.getBoundingClientRect;
    head.getBoundingClientRect=function(){result.headerReads++;return measure.call(this);};
    const list=document.querySelector('.Topstory-content');
    for(let i=0;i<12;i++){
      const group=document.createDocumentFragment();
      for(let j=0;j<8;j++){
        const n=document.createElement('div');n.className='Card';n.textContent='动态';
        group.append(n);
      }
      list.append(group);await tick();
    }
    delete head.getBoundingClientRect;observer.disconnect();
    return result;
  });
  console.log('Shared shell change + 12 batches of 8 cards',metrics);
  assert.deepEqual(metrics,{shellRemovals:0,sectionWrites:0,headerReads:0});
  await go('/column-square',false,'navigation');
  await L('.zhp-edge').click();await L('.zhp-pin').click();
  await go('/ring-feeds',true);
  assert(await L('[data-zhp-side]').isVisible());assert.equal(await L('.zhp-pin').getAttribute('aria-pressed'),'true');
  await go('/settings/profile');
  assert.equal(await L('[data-zhp-home]').count(),0);
  assert(!await L('.zhp-edge').isVisible());
  assert.equal(await L('aside nav>a:visible').count(),6);
  await go('/');await L('.zhp-edge').click();await flush();await check('/');
  console.log('PASS: SPA route changes, late replacement, back/forward, pin, menu, restricted-page cleanup, no duplicate controls');
  await page.setViewportSize({width:900,height:760});await flush();
  assert.equal((await L('[data-zhp-left]').boundingBox()).width,50);
  assert.equal(await L('[data-zhp-entry] > span:visible').count(),0);
  assert.equal(await L('[data-zhp-entry=pen]').evaluate(e=>getComputedStyle(e,'::after').display),'none');
  await page.setViewportSize({width:650,height:760});await flush();
  await L('.zhp-mobile').click();
  assert.equal(await L('[data-zhp-entry=pen]>span:visible').count(),0);
  assert.equal(await L('[data-zhp-entry=pen]').evaluate(e=>getComputedStyle(e,'::after').content),'"创作"');
  await page.keyboard.press('Escape');assert.equal(await L('.zhp-mobile').getAttribute('aria-expanded'),'false');
  await page.setViewportSize({width:1280,height:840});await flush();
  console.log('PASS: subdomain service links, compact icons and small screen navigation');
  await mount(server+'/column-square',shell(''));
  assert.equal(await L('html').getAttribute('data-zhp-layout'),'native');
  assert.equal(await L('aside [data-zhp-entry]>span:visible').count(),0);
  await L('main').evaluate((e,s)=>e.innerHTML=s,story); await flush();await check('/column-square');
  for(const [url,body,name] of [
    ['/question/1','<div class="Question-main"><div class="Question-mainColumn">正文</div><div class="Question-sideColumn">右栏</div></div>','问答'],
    ['/search?q=1','<div class="Search-container"><div class="SearchMain">内容</div><div class="SearchSideBar">右栏</div></div>','搜索']
  ]){
    await mount(server+url,shell(body));
    assert.equal(await L('html').getAttribute('data-zhp-section'),name);
    assert.equal((await L('[data-zhp-column]').boundingBox()).width,704);
    assert(!await L('[data-zhp-side]').isVisible());
  }
  await mount('https://zhuanlan.zhihu.com/p/888','<article class="Post"><div class="Post-Main"><div class="Post-RichText">文章</div></div></article>');
  assert.equal(await L('html').getAttribute('data-zhp-section'),'专栏文章');
  assert.equal((await L('.Post-Main').boundingBox()).width,704);
  assert.equal(await L('.zhp-edge:visible').count(),0);
  await mount(server+'/people/demo','<main class="App-main">无共享导航</main>');
  assert.equal(await L('[data-zhp-home]').count(),0);
  console.log('PASS: asynchronous mount, question, search, article and unknown page fallback');
  await mount(server+'/',shell(story));
  await page.evaluate(()=>{
    document.addEventListener('click',e=>{
      if(!e.target.closest('aside nav a'))return;
      window.blocked=e.defaultPrevented;e.preventDefault();
    });
    const animate=Element.prototype.animate;window.arrivals=[];
    Element.prototype.animate=function(frames,options){
      if(this.matches('.Topstory-content'))arrivals.push([this.textContent,options.duration]);
      return animate.call(this,frames,options);
    };
  });
  const book=L('[data-zhp-entry=book]'),ring=L('[data-zhp-entry=ring]'),waiting=L('[data-zhp-switch]');
  const list=L('.Topstory-content');
  await book.click({modifiers:['Control']});assert.equal(await waiting.count(),0);
  await book.evaluate(a=>a.target='_blank');await book.click();assert.equal(await waiting.count(),0);
  await book.evaluate(a=>a.removeAttribute('target'));
  await book.click();assert.equal(await waiting.count(),1);
  assert.equal(await waiting.evaluate(a=>getComputedStyle(a,'::after').animationName),'none');
  await go('/column-square');
  await list.evaluate(e=>e.innerHTML='<div>专栏</div>');await flush();
  assert.equal(await waiting.count(),0);assert.deepEqual(await page.evaluate(()=>arrivals),[]);
  await page.emulateMedia({reducedMotion:'no-preference'});
  await ring.click();
  assert.equal(await page.evaluate(()=>blocked),false);
  assert.equal(await waiting.evaluate(a=>getComputedStyle(a,'::after').animationDelay),'0.14s');
  await go('/ring-feeds',false,'navigation');
  assert.equal(await waiting.count(),1);
  await list.evaluate(e=>e.innerHTML='<div role="progressbar">加载</div>');await flush();
  assert.equal(await waiting.count(),1);assert.deepEqual(await page.evaluate(()=>arrivals),[]);
  await list.evaluate(e=>e.innerHTML='<div>圈子</div>');await flush();
  assert.equal(await waiting.count(),0);
  await list.evaluate(e=>e.append(document.createElement('div')));await flush();
  assert.deepEqual(await page.evaluate(()=>arrivals),[['圈子',190]]);
  await book.click();await ring.click();assert.equal(await waiting.count(),0);
  await book.click();await page.evaluate(()=>navigation.dispatchEvent(new Event('navigateerror')));
  assert.equal(await waiting.count(),0);
  await book.click();await page.evaluate(()=>dispatchEvent(new Event('pagehide')));
  assert.equal(await waiting.count(),0);
  await go('/column-square',true);await check('/column-square');
  assert.deepEqual(await page.evaluate(()=>arrivals),[['圈子',190],['内容',190]]);
  await ring.click();await go('/ring-feeds');
  await list.evaluate(e=>e.innerHTML='<div aria-busy="true">圈子列表</div>');await flush();
  assert.equal(await waiting.count(),1);
  await list.evaluate(e=>e.firstElementChild.setAttribute('aria-busy','false'));await flush();
  assert.equal(await waiting.count(),0);
  assert.deepEqual(await page.evaluate(()=>arrivals.at(-1)),['圈子列表',190]);
  console.log('PASS: slow and immediate channels, one entrance per view, link behavior, reduced motion, cancellation and history');
}).catch(e=>{console.error(e);process.exitCode=1});
