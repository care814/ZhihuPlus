'use strict';
const fs=require('node:fs'),path=require('node:path'),assert=require('node:assert/strict');
const {pathToFileURL}=require('node:url');
const offline=require('./offline.cjs');
const src=path.resolve(__dirname,'../ZhihuPlus-Check');
const read=f=>fs.readFileSync(path.join(src,f),'utf8');
const dir=process.env.SHOTS || require('node:os').tmpdir();
const demo=path.join(dir,'ZhihuPlus-labels.html');
const fixture=fs.readFileSync(path.join(__dirname,'labels-demo.html'),'utf8')
  .replace('/* LABELS */',()=>read('labels.css')).replace('/* CARDS */',()=>read('cards.js'));
fs.writeFileSync(demo,fixture);
const states=require('../验证/measure.json').components;
offline(async ctx=>{
  const page=await ctx.newPage();
  const link=i=>page.locator('#demo'+i+' .ContentItem-title a');
  const toggle=i=>page.locator('#demo'+i+' button').click();
  const labels=()=>page.locator('.ContentItem-title a').evaluateAll(els=>els.map(e=>e.dataset.zhpLabel));
  const counts=()=>page.evaluate(()=>({...tally}));
  const snapshot=async name=>{
    const {width}=page.viewportSize();
    const {height}=await page.locator('main').boundingBox();
    await page.screenshot({path:path.join(dir,name+'.png'),clip:{x:0,y:0,width,height}});
  };
  const report=()=>page.evaluate(()=>stats());
  const like=async (i,ref)=>{
    const {text,...props}=states[ref];
    const result=await link(i).evaluate((el,props)=>{
      const s=getComputedStyle(el,'::before');
      return Object.fromEntries(props.map(k=>[k,s[k]]));
    },Object.keys(props));
    assert.deepEqual(result,props,ref);
  };
  await page.setViewportSize({width:820,height:900});
  await page.goto(pathToFileURL(demo).href);
  assert.deepEqual(await labels(),['回答','专栏','可能需付费','盐选','回答']);
  await page.locator('#demo3 .excerpt').hover();
  await page.waitForTimeout(230);
  await snapshot('labels-feed');
  assert.equal((await report()).verified,0);
  assert.equal((await report()).marked,1);
  assert.equal((await report()).direct,1);
  for(const [mode,width] of [['desktop',820],['narrow',390]]){
    await page.setViewportSize({width,height:940});
    await like(1,mode+'.answer');await like(2,mode+'.column');await like(4,mode+'.salt');
    const title=await link(1).textContent();
    await link(1).click();
    assert.equal(await link(1).textContent(),title);
    await like(1,mode+'.expanded');
    await toggle(1);
    assert(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth));
  }
  console.log('PASS: 8 measured visual states, original title and click, narrow viewport');
  await page.setViewportSize({width:820,height:970});
  await toggle(3);
  assert.equal((await labels())[2],'盐选');
  assert.deepEqual(await counts(),{shown:1,missed:0,unknown:0});
  await page.mouse.move(0,0);
  await snapshot('labels-open');
  await toggle(3);await toggle(3);
  assert.equal((await counts()).shown,1);
  const verify=kind=>page.evaluate(kind=>stats('verify',{kind,seq:stats().current.seq}),kind);
  await verify('other');assert.equal((await labels())[2],'其他付费');assert.equal((await counts()).shown,0);
  await verify('normal');assert.equal((await labels())[2],'回答');
  await verify('');assert.equal((await counts()).shown,1);
  await toggle(3);await toggle(4);await toggle(4);
  assert.equal((await counts()).shown,2);
  await toggle(5);
  await page.locator('#demo5 .RichContent').evaluate(el=>el.insertAdjacentHTML('beforeend',
    '<div class="Comments-container"><div class="ContentItem-source">盐选专栏</div></div>'+
    '<div class="AuthorInfo"><div class="LabelContainer-wrapper">盐选专栏</div></div>'+
    '<div hidden class="ContentItem-source">盐选故事</div>'));
  assert.equal((await labels())[4],'回答');
  assert.deepEqual(await counts(),{shown:2,missed:0,unknown:0});
  await page.locator('#demo5 .ContentItem-source[hidden]').evaluate(el=>el.hidden=false);
  assert.equal((await counts()).missed,1);
  assert.deepEqual((await report()).salt,[2,3,1]);
  console.log('PASS: source, no duplicate across reopen, manual correction, comments, authors, body, delayed source');
  await toggle(5);
  await link(5).evaluate(el=>el.href='https://www.zhihu.com/question/9/answer/12345');
  assert.equal((await labels())[4],'回答');
  await toggle(5);
  await page.evaluate(()=>batch([['answer:12345',2,false]]));
  await verify('salt');
  assert.deepEqual(await counts(),{shown:2,missed:1,unknown:1});
  assert.equal((await report()).late,1);
  await toggle(5);
  await link(5).evaluate(el=>el.href='https://example.org/');
  assert.equal((await labels())[4],undefined);
  await page.evaluate(()=>batch([['article:2',0,true]]));
  assert.equal((await labels())[1],'可能需付费');
  assert.equal((await labels())[0],'回答');
  console.log('PASS: recycled links, late hints, unknown bucket, unrelated content and live updates');
  const panel=await ctx.newPage();
  await panel.addInitScript(()=>{
    const live={seen:96,matched:96,marked:1,salt:[1,1,1],other:[0,0,0],normal:[0,0,0],verified:1,
      candidates:1,current:{seq:2,status:'marked',auto:true},unknown:1};
    window.chrome.runtime={getManifest:()=>({version:'demo'})};
    window.chrome.tabs={query:async()=>[{id:1}],sendMessage:async()=>live};
    window.chrome.storage={session:{get:async()=>({evidence:{shown:1,missed:2,unknown:1}})}};
  });
  await panel.setViewportSize({width:364,height:600});
  await panel.goto(pathToFileURL(path.join(src,'popup.html')).href);
  await panel.locator('#historyTotal').getByText('核实盐选 4 次').waitFor();
  const bounds=await panel.evaluate(()=>({width:document.body.scrollWidth,height:document.body.scrollHeight}));
  await panel.locator('body').screenshot({path:path.join(dir,'labels-panel.png')});
  console.log('Popup',bounds);
  assert(bounds.width<=364&&bounds.height<=600);
  await panel.evaluate(async()=>{
    chrome.tabs.sendMessage=async(id,msg)=>msg.app==='zhplus-layout'?
      {section:'专栏',layout:'story',nav:true,sidebar:true}:{outside:true};
    await update();
  });
  assert.equal(await panel.locator('#status').textContent(),'布局已启用');
  assert.equal(await panel.locator('#emptyTitle').textContent(),'专栏');
  assert.match(await panel.locator('#emptyText').textContent(),/右边缘/);
  await panel.evaluate(async()=>{chrome.tabs.sendMessage=async()=>null;await update();});
  assert(await panel.locator('#empty .history').isVisible());
  assert((await panel.locator('#historyNote').textContent()).includes('未提示 2 次'));
  console.log('PASS: in-page and offsite popup, session totals and size');
}).catch(e=>{console.error(e);process.exitCode=1});
