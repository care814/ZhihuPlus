'use strict';
// Generate store screenshots from the actual isolated scripts and entirely fictional text.
const fs=require('node:fs'),path=require('node:path');
const offline=require('./offline.cjs');
const read=f=>fs.readFileSync(path.resolve(__dirname,'../ZhihuPlus-Check',f),'utf8');
const output=path.resolve(__dirname,'../docs/images');
fs.mkdirSync(output,{recursive:true});
const sample=fs.readFileSync(path.join(__dirname,'labels-demo.html'),'utf8')
  .replace('/* LABELS */',()=>read('labels.css')).replace('/* CARDS */',()=>read('cards.js'))
  .replace("demoChrome,new URL('https://www.zhihu.com/')","demoChrome,window.routeURL=new URL('https://www.zhihu.com/')");
const base=[
  '*{box-sizing:border-box}',
  'body{background:white;color:#1a2534}header{position:relative;display:block;height:68px;padding:0;border-bottom:1px solid #edf0f4}',
  'header strong{position:absolute;left:6%;font-size:28px;top:14px} header small{font-size:13px;position:absolute;right:6%;top:22px;color:#79899e}',
  'header .center{width:704px;margin:auto;height:100%;display:flex;gap:35px;align-items:center}',
  'header nav{display:flex;align-items:center;gap:28px;color:#354155;font-size:15px} header b{color:#0866ff;box-shadow:0 2px #0866ff;line-height:34px}',
  'header .search{flex:1;display:flex;justify-content:space-between;padding:0 17px;align-items:center;height:36px;border-radius:20px;border:1px solid #c5d5eb;color:#7889a0;font-size:14px}',
  'main.App-main{padding:18px 0 0;width:100%}.ContentItem{padding:0;border:none;isolation:auto}.ContentItem-title{margin-top:0}',
  'button:hover{text-decoration:none}.ContentItem-actions{display:flex;gap:22px;font-size:14px;align-items:center;margin-top:12px;color:#73869e}',
  '.ContentItem-actions button{display:flex;align-items:center;gap:5px;color:inherit;line-height:32px}.ContentItem-actions .VoteButton{padding:0 12px;border-radius:5px;background:#eaf2ff;color:#0866ff}',
  '.ContentItem-actions svg{width:16px;height:16px;fill:none;stroke:currentColor;stroke-linecap:round;stroke-linejoin:round;stroke-width:1.65}',
  '.OptionsButton{font-size:18px}.CreatorEntrance{padding:10px}.RichContent-inner .RichText{margin-top:25px}.RichText p{margin:0 0 1.2em}'
].join('\n');
offline(async ctx=>{
  const p=await ctx.newPage();
  await p.setViewportSize({width:1280,height:800});
  await p.setContent(sample);
  await p.addStyleTag({content:base});
  await p.evaluate(()=>{
    const feed=document.querySelector('#feed');
    const links=[['','首页'],['column-square','专栏'],['ring-feeds','圈子'],['consult','付费咨询'],['education','知学堂']];
    const nav=links.map(([href,label])=>'<a href="https://www.zhihu.com/'+href+'"><span>'+label+'</span></a>').join('');
    document.body.innerHTML='<header><strong>知乎<sup>+</sup></strong><div class="center"><nav>关注 <b>推荐</b> 热榜</nav><div class="search">搜索你感兴趣的内容<svg width="18" height="18" fill="none" stroke="currentColor" stroke-width="1.6"><circle cx="7" cy="7" r="5.6"/><path d="m11 11 5 5"/></svg></div></div><small>示例页面</small></header>'+
      '<div><aside><nav>'+nav+'<div><button><span>创作</span></button></div><button>关于我们</button></nav></aside>'+
      '<main class="App-main"><div class="Topstory-container"><div class="Topstory-mainColumn"></div><div class="Topstory-sideBar"><div class="CreatorEntrance">创作中心</div></div></div></main></div>';
    document.querySelector('.Topstory-mainColumn').append(feed);
    const shape=d=>'<svg viewBox="0 0 24 24"><path d="'+d+'"/></svg>';
    const paths=['M4 4h16v12H10l-5 4v-4H4z','M12 2l3 6 7 .8-5 5 1 7-6-3-6 3 1-7-5-5 7-.8z','M12 21C7 17 2 13 2 8a5 5 0 0 1 10-1A5 5 0 0 1 22 8c0 5-5 9-10 13Z','M3 19q0-11 10-12V3l8 7-8 7v-4q-7 0-10 6Z'];
    for(const [i,card] of [...feed.children].entries()){
      const item=card.firstElementChild,rich=item.querySelector('.RichContent');
      const inner=document.createElement('div');inner.className='RichContent-inner';
      inner.append(...rich.childNodes);rich.append(inner);
      const counts=[42+i*7+' 条评论',217-i*18,63+i*3,'分享'];
      item.insertAdjacentHTML('beforeend','<div class="ContentItem-actions"><button class="VoteButton">▲ 赞同 '+[897,284,439,112,71][i]+'</button>'+
        paths.map((d,j)=>'<button>'+shape(d)+counts[j]+'</button>').join('')+
        '<button class="OptionsButton" aria-label="更多" aria-haspopup="true" aria-expanded="false" id="Popover'+i+'-toggle">···</button></div>');
    }
    const story=[
      '青禾 · 旅途随笔',
      '那天坐的是一趟慢车。车刚开出站，隔壁座位上的小朋友就把脸贴到了玻璃上。他发现了一件奇怪的事。',
      '“树一直往后跑，为什么山还跟着我们？”',
      '我把手指停在窗前，请他先看指尖，再看远处。车厢轻轻一晃，近处的电线杆已经掠到了身后，山脊上的那棵树还停在原来的地方。',
      '眼睛看见的快慢',
      '火车在轨道上走过同样一段距离，近处景物在视野里转过的角度大，远处景物转过的角度小。这个现象叫运动视差。',
      '窗外恰好有三层风景。最前面是铁轨旁的野草，中间是散落在农田里的房子，最远处是一道蓝灰色的山。你可以试着挑出每一层里的一个点，看看它们分别能在窗框里停留多久。',
      '窗框像一张不断更新的画',
      '过了一会儿，小朋友开始给那些房子起名字。他数到第七座红屋顶的时候，车进了隧道。玻璃上一下映出了整节车厢，也映出了我们两个的笑脸。',
      '我原本打算利用路上这段时间整理照片。再想起这件事，已经过了两站。手机放在桌上，屏幕始终是黑的。',
      '车厢广播报出下一站的名字。山脊终于从窗框的右边退了出去，另一条河出现在左边。',
      '有时候，我最喜欢的那一段路，恰恰是地图上两个地名之间最普通的一截。'
    ];
    document.querySelector('#demo1 .ContentItem-more').onclick=()=>{
      const rich=document.querySelector('#demo1 .RichContent');rich.classList.remove('is-collapsed');
      rich.firstElementChild.innerHTML='<div class="RichText">'+story.map((s,i)=>i===0?'<p style="font-size:14px;color:#73869e">'+s+'</p>':i===4||i===7?'<h3>'+s+'</h3>':'<p>'+s+'</p>').join('')+'</div><button class="ContentItem-rightButton">收起</button>';
    };
  });
  for(const file of ['home.css','discussion.css','actions.css'])await p.addStyleTag({content:read(file)});
  for(const file of ['discussion.js','home.js','actions.js'])await p.addScriptTag({content:'((location)=>{'+read(file)+'})(window.routeURL)'});
  const shot=name=>p.screenshot({path:path.join(output,name+'.png')});
  await p.locator('#demo2 .excerpt').hover();
  await p.locator('.TopstoryItem-isRecommend:nth-child(2) .zhp-peel').hover();
  await p.locator('.TopstoryItem-isRecommend:nth-child(2) .zhp-hint span').waitFor();
  await shot('feed');
  await p.locator('#demo1 .ContentItem-more').click();
  await p.mouse.move(1020,180);
  await p.locator('.zhp-reader').waitFor();
  await shot('reading');
  await p.close();
}).catch(e=>{console.error(e);process.exitCode=1});
