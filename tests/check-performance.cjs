'use strict';
// Same local browser fixture for the packaged baseline and the working copy.
// Count synchronous work, not timings affected by load on the user's machine.
const fs=require('node:fs'),path=require('node:path'),assert=require('node:assert/strict');
const offline=require('./offline.cjs');
const read=f=>fs.readFileSync(path.join(process.env.ZHP_SRC||path.resolve(__dirname,'../ZhihuPlus-Check'),f),'utf8');
const manifest=JSON.parse(read('manifest.json'));
offline(async ctx=>{
  const page=await ctx.newPage();
  await page.setContent('<style>body{margin:0}.RichText p{line-height:24px}.TopstoryItem{position:relative}</style>'+
    '<main class="App-main"><div class="Topstory-container"><div class="Topstory-mainColumn"><div class="Topstory-content"><div class="Topstory-recommend"></div></div></div></div></main>');
  await page.evaluate(()=>{
    window.routeURL=new URL('https://www.zhihu.com/');
    window.localChrome={runtime:{id:'mock',onMessage:{addListener(){}},sendMessage:async()=>{}}};
    window.list=document.querySelector('.Topstory-recommend');
    window.item=id=>'<div class="Card TopstoryItem TopstoryItem-isRecommend"><div class="ContentItem AnswerItem">'+
      '<h2 class="ContentItem-title"><a href="https://www.zhihu.com/question/1/answer/'+id+'">测试标题 '+id+'</a></h2>'+
      '<div class="RichContent is-collapsed"><div class="RichContent-inner"><span class="RichText">摘要</span>'+
      '<button class="ContentItem-more">阅读全文</button></div><div class="ContentItem-actions">'+
      '<button class="OptionsButton" aria-label="更多" aria-haspopup="true">…</button></div></div></div></div>';
    window.appendBatch=(start,size)=>list.insertAdjacentHTML('beforeend',Array.from({length:size},(_,i)=>item(start+i)).join(''));
    window.emit=ids=>document.dispatchEvent(new CustomEvent('zhplus:feed-check:v1',{
      detail:JSON.stringify({source:'list',valid:true,rows:ids.map(id=>['answer:'+id,2,false])})
    }));
    window.openPost=(card,n=36)=>{
      const rich=card.querySelector('.RichContent');
      rich.classList.remove('is-collapsed');
      rich.querySelector('.RichText').innerHTML='<p>模拟长文段落。</p>'.repeat(n);
      rich.querySelector('.ContentItem-more').textContent='收起';
    };
    window.tick=()=>new Promise(r=>requestAnimationFrame(r));
    window.settle=async()=>{await tick();await tick();await tick();};
    window.go=path=>{
      routeURL.pathname=path;
      navigation.dispatchEvent(new Event('currententrychange'));
      dispatchEvent(new Event('popstate'));
    };
    appendBatch(1,120);
  });
  for(const rule of manifest.content_scripts.filter(s=>s.world==='ISOLATED')){
    for(const f of rule.css)await page.addStyleTag({content:read(f)});
    for(const f of rule.js)await page.addScriptTag({content:'((location,chrome)=>{'+read(f)+'})(window.routeURL,window.localChrome)'});
  }
  const metrics=await page.evaluate(async()=>{
    await settle();
    const column=document.querySelector('.Topstory-mainColumn'),rail=document.querySelector('.zhp-reader');
    const counts={};
    const reset=()=>Object.assign(counts,{title:0,readerLists:0,geometry:0,closeLookup:0,visibility:0});
    const saved={};
    for(const name of ['querySelector','querySelectorAll','getBoundingClientRect']){
      saved[name]=Element.prototype[name];
      Element.prototype[name]=function(arg){
        if(name==='querySelector'&&arg==='.ContentItem-title a[href]')counts.title++;
        if(name==='querySelectorAll'&&this===column&&arg.includes('data-zhp-open'))counts.readerLists++;
        if(name==='querySelectorAll'&&arg.includes('button.ContentItem-rightButton'))counts.closeLookup++;
        if(name==='getBoundingClientRect'&&this.matches('.RichContent-inner,.TopstoryItem'))counts.geometry++;
        return saved[name].apply(this,arguments);
      };
    }
    const obs=new MutationObserver(r=>counts.visibility+=r.length);
    obs.observe(rail,{attributes:true,attributeFilter:['hidden']});
    const stats={};reset();
    for(let i=0;i<10;i++)emit(Array.from({length:12},(_,j)=>121+i*12+j));
    await settle();stats.feed={...counts};reset();
    for(let i=0;i<10;i++){appendBatch(121+i*12,12);await settle();}
    stats.append={...counts};
    if(list.querySelectorAll('[data-zhp-label="可能需付费"]').length!==120)throw Error('Hints before DOM insertion');
    reset();
    for(let j=0;j<10;j++)emit([1+j]);
    await settle();stats.late={...counts};
    if(list.querySelectorAll('[data-zhp-label="可能需付费"]').length!==130)throw Error('Late hints');
    await settle();reset();
    go('/');await settle();
    stats.samePage={...counts};
    reset();go('/column-square');await settle();
    stats.pendingColumn={title:counts.title,extraFolds:list.querySelectorAll('.zhp-peel[data-zhp-local]').length};
    reset();
    go('/');await settle();
    stats.returnHome={...counts};
    if(list.querySelectorAll('[data-zhp-label]').length!==240)throw Error('Labels lost after channel switch');
    for(let i=0;i<12;i++)openPost(list.children[i],i===11?300:36);
    await settle();
    const target=list.children[11];
    target.scrollIntoView();scrollBy(0,320);await settle();
    if(rail.hidden)throw Error('Missing reader on long post');
    const progress=rail.style.getPropertyValue('--zhp-progress');
    reset();
    for(let i=0;i<12;i++){scrollBy(0,13);await tick();}
    await settle();stats.scroll={...counts};
    if(rail.hidden||progress===rail.style.getPropertyValue('--zhp-progress'))throw Error('Progress did not move');
    for(const [name,method] of Object.entries(saved))Element.prototype[name]=method;
    obs.disconnect();
    return stats;
  });
  console.log('v'+manifest.version,JSON.stringify(metrics));
  if(process.env.MEASURE_ONLY)return;
  assert.equal(metrics.feed.title,0);
  assert(metrics.late.title<=10);
  assert.equal(metrics.append.readerLists,0);
  assert.equal(metrics.samePage.title,0);
  assert.deepEqual(metrics.pendingColumn,{title:0,extraFolds:0});
  assert(metrics.returnHome.title<=240);
  assert.equal(metrics.scroll.visibility,0);
  assert(metrics.scroll.geometry<=48);
  assert.equal(metrics.scroll.closeLookup,0);
  const checks=await page.evaluate(async()=>{
    const card=list.children[11],rail=document.querySelector('.zhp-reader');
    const was=card.querySelector('.ContentItem-more'),newClose=was.cloneNode(true);
    let clicked=0;
    newClose.onclick=()=>clicked++;
    was.replaceWith(newClose);await settle();rail.click();
    const correct=clicked===1;
    newClose.remove();await settle();
    const gone=rail.hidden;
    const link=el=>el.querySelector('.ContentItem-title a');
    const badge=el=>link(el).dataset.zhpLabel;
    // Late hint on same-task expansion, recycled title, duplicated posts, before/after insertion.
    const expanded=list.children[20],reused=list.children[21];
    openPost(expanded);emit([21]);
    link(reused).href='https://www.zhihu.com/question/1/answer/801';
    emit([22]);await settle();
    const stale=badge(reused);
    appendBatch(801,1);await settle();emit([801]);await settle();
    const duplicates=[badge(reused),badge(list.lastElementChild)];
    appendBatch(820,1);emit([820]);await settle();
    const newCard=badge(list.lastElementChild);
    const deleted=list.lastElementChild;deleted.remove();emit([820]);
    return {correct,gone,expanded:badge(expanded),stale,duplicates,newCard};
  });
  assert.deepEqual(checks,{correct:true,gone:true,expanded:'回答',stale:'回答',duplicates:['可能需付费','可能需付费'],newCard:'可能需付费'});
  const swapped=await page.evaluate(async()=>{
    const rail=document.querySelector('.zhp-reader');
    const first=list.firstElementChild;
    first.scrollIntoView();await settle();
    const back=!rail.hidden;
    first.remove();await settle();
    // 删除第一条后，第二条长文移到同一阅读位置，收起按钮应随之切换。
    let delegated=0;
    list.firstElementChild.querySelector('.ContentItem-more').onclick=()=>delegated++;
    if(!rail.hidden)rail.click();
    for(const a of list.querySelectorAll('a[data-zhp-open]'))a.closest('.TopstoryItem').remove();
    await settle();
    const removed=rail.hidden&&delegated===1;
    go('/column-square');await settle();
    const stale=list.querySelectorAll('[data-zhp-column-post]').length;
    const stream=document.createElement('div');
    stream.innerHTML=item(950);
    list.replaceWith(stream.querySelector('.ContentItem'));
    await settle();
    const folds=document.querySelectorAll('[data-zhp-column-post] > .zhp-peel[data-zhp-local]').length;
    go('/ring-feeds');await settle();
    return {back,removed,stale,folds,leftover:document.querySelectorAll('.zhp-peel[data-zhp-local]').length};
  });
  assert.deepEqual(swapped,{back:true,removed:true,stale:0,folds:1,leftover:0});
  console.log('PASS: incremental feed, grouped route changes, long reading progress, replaced controls, duplicates and same-task races');
}).catch(e=>{console.error(e);process.exitCode=1});
