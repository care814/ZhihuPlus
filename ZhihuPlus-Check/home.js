(() => {
  'use strict';
  const $=(s,e=document)=>e.querySelector(s), all=(s,e=document)=>[...e.querySelectorAll(s)];
  const label=e=>(e?.textContent||'').replace(/[\s\u200b-\u200f\u2060\ufeff]/g,'');
  const paths={
    home:'M3 10 12 2l9 8v10a1 1 0 0 1-1 1H4a1 1 0 0 1-1-1zM10 16h4',
    book:'M5 21V5q0-2 2-2h10q2 0 2 2v16l-7-4zM9 8h6',
    ring:'M13 7a6.7 6.7 0 1 0 0 10M11 7a6.7 6.7 0 1 1 0 10M12 7q6 5 0 10-6-5 0-10z',
    grid:'M3 5q0-2 2-2h4v7H3zM14 3h5q2 0 2 2v5h-7zM3 14h6v7H5q-2 0-2-2zM14 14h7v5q0 2-2 2h-5z',
    pen:'M3 21 5 10 15 2l7 7-8 10zM4 20l6-6M13 11a2 2 0 1 1-4 0 2 2 0 0 1 4 0',
    info:'M22 12a10 10 0 1 1-20 0 10 10 0 1 1 20 0M12 11v6M12 7h.01',
    left:'M15 5l-7 7 7 7',pin:'M8 3h8v2l-1 1 1 6 3 2v2H5v-2l3-2 1-6-1-1zM12 16v6',
    minus:'M22 12a10 10 0 1 1-20 0 10 10 0 1 1 20 0M7 12h10',
    menu:'M3 5h18M3 12h18M3 19h18'
  };
  function el(tag,cls,text){
    const e=document.createElement(tag);e.className=cls;
    if(text)e.textContent=text;
    return e;
  }
  function svg(name,attrs,parent){
    const e=document.createElementNS('http://www.w3.org/2000/svg',name);
    for(const [k,v] of Object.entries(attrs))e.setAttribute(k,v);
    if(parent)parent.append(e);
    return e;
  }
  function icon(name){
    const v=svg('svg',{viewBox:'0 0 24 24',fill:'none',stroke:'currentColor','stroke-width':1.75,
      'stroke-linecap':'round','stroke-linejoin':'round','aria-hidden':true,class:'zhp-icon'});
    svg('path',{d:paths[name]},v);return v;
  }
  function button(cls,title,fn,shape){
    const b=el('button','zhp-ui '+cls);
    b.type='button'; b.setAttribute('aria-label',title);
    if(shape)b.append(icon(shape));
    b.addEventListener('click',fn);
    return b;
  }
  const root=document.documentElement, controls=el('div','zhp-controls');
  let main,side,nav,head,services,drawer=false,pinned=false,reader,frame=0,readFrame=0,timer,offset=0;
  const dirtyCards=new Set();
  const pendingFeedback=new Set();
  const channels={'/':'推荐','/follow':'关注','/hot':'热榜','/column-square':'专栏','/ring-feeds':'圈子','/project-square':'AI Works'};
  const currentPath=()=>location.pathname.replace(/\/+$/,'')||'/';
  const columnList=path=>path==='/column-square'||/^\/column\/[^/]+$/.test(path);
  const postSelector=()=>route==='/'?'.TopstoryItem-isRecommend':'[data-zhp-column-post]';
  const activeList=()=>root.hasAttribute('data-zhp-list')&&currentPath()===route;
  let route='',layout='',container=null;
  const marked=new Map();
  function mark(e,key){
    if(!e)return;
    if(!marked.has(e))marked.set(e,new Set());
    marked.get(e).add(key);
    if(!e.hasAttribute(key))e.setAttribute(key,'');
  }
  function unmark(){
    for(const [e,keys] of marked)for(const k of keys)e.removeAttribute(k);
    marked.clear();
    head?.style.removeProperty('--zhp-shift');head=null;offset=0;
  }
  const menu=el('div','zhp-services'), toast=el('div','zhp-notice');
  menu.hidden=toast.hidden=true;toast.setAttribute('role','status');
  function tell(text){
    clearTimeout(timer);toast.textContent=text;toast.hidden=false;
    timer=setTimeout(()=>toast.hidden=true,3200);
  }
  const edge=button('zhp-edge','展开右侧栏',()=>{if(pinned)rememberPin(false);setDrawer(!drawer);});
  const handle=el('span','zhp-handle');handle.append(icon('left'));edge.append(handle);
  const pin=button('zhp-pin','固定侧栏',()=>{pinned=!pinned;rememberPin(pinned);setDrawer(true);},'pin');
  const prefs=globalThis.chrome?.storage?.local;
  let keepOpen=false,changedPin=false;
  function rememberPin(value){
    changedPin=true;keepOpen=value;
    prefs?.set({keepOpen:value}).catch(()=>{});
  }
  prefs?.get('keepOpen').then(data=>{
    if(!changedPin&&data.keepOpen){
      keepOpen=true;
      if(side&&innerWidth>980){pinned=true;setDrawer(true);}
    }
  }).catch(()=>{});
  const mobile=button('zhp-mobile','站点导航',()=>{
    mobile.setAttribute('aria-expanded',String(root.toggleAttribute('data-zhp-nav-open')));
  },'menu');
  function hideMobile(){
    root.removeAttribute('data-zhp-nav-open');
    mobile.setAttribute('aria-expanded','false');
  }
  const rail=button('zhp-reader','收起正在阅读的回答',()=>collapse(reader));
  const meter=el('span','zhp-meter');meter.append(el('i',''));rail.append(meter,'收起');rail.hidden=true;
  controls.append(edge,pin,mobile,rail,menu,toast);
  function setDrawer(value){
    drawer=!!(value&&side);
    if(!drawer||innerWidth<=980)pinned=false;
    root.toggleAttribute('data-zhp-drawer',drawer);
    root.toggleAttribute('data-zhp-pin',pinned);
    edge.setAttribute('aria-expanded',String(drawer));
    edge.setAttribute('aria-label',drawer?'收起右侧栏':'展开右侧栏');
    pin.setAttribute('aria-pressed',String(pinned));
    pin.title=pinned?'取消固定':'固定侧栏';
    pin.setAttribute('aria-label',pin.title);
    readLater();requestAnimationFrame(align);
  }
  function hideService(){
    menu.hidden=true;services?.setAttribute('aria-expanded','false');
  }
  function toggleService(){
    if(!menu.hidden){hideService();return;}
    const box=services.getBoundingClientRect();
    menu.hidden=false;services.setAttribute('aria-expanded','true');
    const w=menu.offsetWidth,h=menu.offsetHeight;
    const beside=main.getBoundingClientRect().left-box.right>=w+24||box.width<55;
    let x=beside?box.right+9:box.left,y=beside?box.top:box.bottom+9;
    if(y+h>innerHeight-8)y=beside?innerHeight-h-10:box.top-h-9;
    menu.style.left=Math.max(8,Math.min(innerWidth-w-10,x))+'px';
    menu.style.top=Math.max(8,y)+'px';
  }
  const navIcons={首页:'home',专栏:'book',圈子:'ring',创作:'pen',关于我们:'info'};
  function setupNav(n){
    nav=n;
    mark(nav.closest('aside'),'data-zhp-left');mark(nav,'data-zhp-nav');
    const extras=[];
    for(const e of all(':scope > a,:scope > button,:scope > div > button',nav)){
      if(e.classList.contains('zhp-more'))continue;
      // 直答等服务的链接也可能以 / 结尾，只有主站根路径才是首页。
      const type=navIcons[label(e).replace(/^[+＋](?=创作$)/,'')]||(e.hostname==='www.zhihu.com'&&
        ({'/':'home','/column-square':'book','/ring-feeds':'ring'})[e.pathname]);
      if(!type){
        if(e.tagName==='A'&&/^https?:$/.test(e.protocol)&&/(^|\.)zhihu\.com$/.test(e.hostname))extras.push(e);
        continue;
      }
      e.dataset.zhpEntry=type;
      e.dataset.zhpTitle=Object.keys(navIcons).find(k=>navIcons[k]===type);
      e.removeAttribute('data-zhp-extra');
      if(!e.title)e.title=e.textContent.trim();
      if(!$(':scope > .zhp-icon',e))e.prepend(icon(type));
    }
    services=$('.zhp-more',nav);
    if(!extras.length){hideService();services?.remove();return;}
    if(!services){
      services=button('zhp-more','更多服务',toggleService,'grid');
      services.append(el('span','','更多服务'));
      services.setAttribute('aria-expanded','false');services.title='更多服务';
      nav.insertBefore(services,extras[0]);
    }
    const key=extras.map(a=>a.href+a.textContent).join('|');
    if(menu.dataset.links!==key){
      menu.replaceChildren(); menu.dataset.links=key;
      for(const a of extras){
        const link=el('a','',a.textContent.trim());
        link.href=a.href;link.target=a.target||'_self';link.rel='noopener';
        link.addEventListener('click',hideService);menu.append(link);
      }
    }
    for(const a of extras)a.setAttribute('data-zhp-extra','');
  }
  function syncNav(path){
    if(!nav)return;
    const kind=columnList(path)?'book':path==='/ring-feeds'?'ring':
      ['/','/follow','/hot'].includes(path)?'home':'';
    for(const e of all('[data-zhp-entry]',nav))e.toggleAttribute('data-zhp-current',e.dataset.zhpEntry===kind);
    services?.toggleAttribute('data-zhp-current',!!path&&all('[data-zhp-extra]',nav).some(a=>a.pathname===path&&a.hostname===location.hostname));
  }
  // 不拦截跳转。只有点击后仍在等首批内容时，才在左栏显示细线。
  let trip,entrance;
  const channelPath=path=>path==='/column-square'||path==='/ring-feeds';
  const content=()=>main&&($('.Topstory-content',main)||main);
  function endTrip(){
    if(!trip)return;
    clearTimeout(trip.timeout);
    trip.wait?.disconnect();
    trip.link?.removeAttribute('data-zhp-switch');
    trip=null;
  }
  function startTrip(path,link){
    endTrip();
    entrance?.cancel();entrance=null;
    const old=link&&content();
    const first=old?.firstElementChild;
    trip={path,link,old,first,child:first?.firstElementChild,timeout:setTimeout(endTrip,6000)};
    link?.setAttribute('data-zhp-switch','');
  }
  function arrive(){
    if(!trip||trip.path!==route||layout!=='story')return;
    const host=content(),first=host.firstElementChild;
    if(!first)return;
    if(host.matches('[aria-busy=true]')||first.matches('.Loading,.Spinner,.LoadingBar,[aria-busy=true],[role=progressbar]')){
      trip.wait??=new MutationObserver(()=>schedule(false));
      trip.wait.disconnect();
      const options={attributes:true,attributeFilter:['aria-busy','class','role']};
      trip.wait.observe(host,options);trip.wait.observe(first,options);
      trip.loading=true;return;
    }
    if(!trip.loading&&trip.old===host&&trip.first===first&&trip.child===first.firstElementChild)return;
    endTrip();
    if(noMotion.matches)return;
    entrance=host.animate([{opacity:.72},{opacity:1}],{duration:190,easing:'cubic-bezier(.2,.76,.28,1)'});
    entrance.onfinish=e=>{if(e.target===entrance)entrance=null;};
  }
  function channelClick(e){
    if(!e.isTrusted||e.defaultPrevented||e.button!==0||e.metaKey||e.ctrlKey||e.shiftKey||e.altKey)return;
    const a=e.target.closest('a[data-zhp-entry]');
    if(!a||a.hasAttribute('download')||a.target&&a.target!=='_self'||a.origin!==location.origin)return;
    const path=a.pathname.replace(/\/+$/,'')||'/';
    if(path===currentPath()){endTrip();return;}
    if(channelPath(path)||path==='/'&&channelPath(currentPath()))startTrip(path,a);
  }
  addEventListener('pagehide',()=>{endTrip();entrance?.cancel();});
  window.navigation?.addEventListener('navigateerror',endTrip);
  function align(){
    if(!main?.isConnected||!head?.isConnected||layout==='native')return;
    const b=head.getBoundingClientRect(),m=main.getBoundingClientRect();
    const next=innerWidth<1071?0:Math.round(offset + m.left + m.width/2 - b.left - b.width/2);
    if(next!==offset){offset=next;head.style.setProperty('--zhp-shift',offset+'px');}
  }
  // 固定抽屉时容器的内容宽度逐帧变化，搜索区也跟着正文移动。
  let lastWidth;
  const trackWidth=new ResizeObserver(entries=>{
    const width=entries.find(e=>e.target===container)?.contentRect.width;
    if(width==null||width===lastWidth)return;
    lastWidth=width;align();
  });
  // 搜索覆盖首页时，缓存页的 DOM 仍然 isConnected。返回后不能单凭缓存标记排除可见首页。
  const paneSelector='[data-parallel-route-pane]';
  function available(node){
    const pane=node.closest(paneSelector);
    if(!pane)return true;
    if(pane.hidden||pane.getAttribute('aria-hidden')==='true')return false;
    return pane.dataset.parallelRoutePane!=='stashed'||getComputedStyle(pane).display!=='none';
  }
  function live(selector,scope=document){
    const first=$(selector,scope);
    if(!first||available(first))return first;
    return all(selector,scope).find(available);
  }
  const rightAside='aside[data-tshape-right-sidebar="true"]';
  const searchShell='.Search-container,.SearchMain,.Search-main,.SearchSideBar,.Search-side,[data-tshape-right-sidebar]';
  // 新版首页可能省略原来的两栏容器，也可能在内容列外加一层。
  // 用推荐流定位整列，保留它上面的发布框，不给单条推荐套版心。
  function homeColumn(body){
    if(!body)return;
    const column=live('.Topstory-mainColumn',body);
    if(column)return column;
    const feed=live('.Topstory-recommend,.TopstoryItem-isRecommend',body);
    if(!feed)return;
    const parentPane=feed.closest(paneSelector);
    const pane=body.contains(parentPane)?parentPane:body;
    let branch=feed;
    while(branch.parentElement!==pane)branch=branch.parentElement;
    return branch===feed?pane:branch;
  }
  // 先识别页面框架。频道布局与推荐数据、登录状态、首批帖子是否到达无关。
  function detect(path,n){
    if(/^\/(?:signin|signup|settings|creator|account|messages|pay|oauth|login)(?:\/|$)/.test(path))return;
    if(location.hostname==='zhuanlan.zhihu.com'){
      if(!path.startsWith('/p/'))return;
      const article=$('.Post-Main,.Post-RichTextContainer,article.Post');
      return article&&{column:article,c:article,kind:'article',name:'专栏文章'};
    }
    if(path==='/search'){
      const c=live('.Search-container');
      if(c){
        // 分类和筛选在搜索容器外。新版热搜侧栏在 main 外，旧版在搜索容器内。
        const column=$('.SearchMain,.Search-main',c)||c;
        const panel=$('.SearchSideBar,.Search-side',c)||live(rightAside);
        return {c,column,panel,kind:'search',name:'搜索'};
      }
      // 地址已经改变但搜索页尚未挂载时，不能继续固定旧页面的导航。
      return;
    }
    const story=live('.Topstory-container');
    const column=(story&&$(':scope > .Topstory-mainColumn',story))||(path==='/'&&homeColumn(live('main.App-main')));
    if(column&&column.parentElement!==document.body){
      const c=column.parentElement;
      const rest=[...c.children].filter(e=>e!==column&&!e.matches('script,style,template')&&available(e));
      const panel=rest.find(e=>e.matches('.GlobalSideBar,.Topstory-sideBar')||
        $('.CreatorEntrance,.GlobalSideBar-creator,.New-KfeCollection-CreateSaltCard,[aria-label="边栏锚点"],a[href*="/creator/"]',e))||
        live(rightAside)||
        (c===story&&rest.length===1&&rest[0].matches('aside,div:has(.Card)')?rest[0]:null);
      return {column,c,kind:'story',name:channels[path]||'动态',panel};
    }
    const q=live('.Question-mainColumn');
    if(q){
      const c=q.parentElement,panel=$(':scope > .Question-sideColumn',c);
      return {column:q,c,kind:'split',panel,name:'问答'};
    }
    const body=live('main.App-main');
    if(columnList(path)&&body&&(!n||path!=='/column-square'))return {c:body,column:body,kind:'column',name:'专栏'};
    if(n&&body)return {c:body,column:body,kind:'native',name:channels[path]||'站点导航'};
  }
  function setup(){
    const path=currentPath();
    const n=all('aside nav').find(x=>available(x)&&$('a[href*="/column-square"],a[href*="/ring-feeds"]',x));
    const page=detect(path,n);
    const routeChanged=path!==route;
    if(routeChanged&&trip?.path!==path){
      endTrip();
      if(channelPath(path)&&page)startTrip(path);
    }
    const shellChanged=main!==page?.column||container!==page?.c||(nav||null)!==(n||null)||layout!==(page?.kind||'')||head&&!head.isConnected;
    if(shellChanged||routeChanged){
      if(routeChanged||main!==page?.column)cancelPending();
      watchOpen.disconnect();opened.clear();
      clearHover();hideService();reader=null;rail.hidden=true;hideMobile();
      // 同一套页面框架内换频道时保留导航、顶栏位置与宽度观察器。
      if(shellChanged){
        trackWidth.disconnect();lastWidth=undefined;unmark();nav=null;services=null;
      }
      route=path;layout=page?.kind||'';container=page?.c;
    }
    if(!page){
      if(root.hasAttribute('data-zhp-home')){
        root.removeAttribute('data-zhp-home');root.removeAttribute('data-zhp-layout');root.removeAttribute('data-zhp-section');
        root.removeAttribute('data-zhp-recommend');root.removeAttribute('data-zhp-list');setDrawer(false);side=null;main=null;
      }
      return;
    }
    const {c,column,panel:nextSide}=page;
    if(!controls.isConnected)document.body.append(controls);
    if(!root.hasAttribute('data-zhp-home'))root.setAttribute('data-zhp-home','');
    if(root.dataset.zhpSection!==page.name)root.dataset.zhpSection=page.name;
    if(root.dataset.zhpLayout!==page.kind)root.dataset.zhpLayout=page.kind;
    root.toggleAttribute('data-zhp-recommend',path==='/'&&page.kind==='story');
    root.toggleAttribute('data-zhp-list',root.hasAttribute('data-zhp-recommend')||columnList(path));
    main=column;
    if(page.kind==='split'||page.kind==='story'||page.kind==='search'){
      mark(c,'data-zhp-container');mark(main,'data-zhp-column');
      if(shellChanged)trackWidth.observe(c);
    }
    if(shellChanged||nextSide!==side){
      side?.removeAttribute('data-zhp-side');side=nextSide;
      if(side)mark(side,'data-zhp-side');
      pinned=!!(keepOpen&&side&&innerWidth>980);
      setDrawer(pinned);
    }else if(routeChanged&&drawer&&!pinned)setDrawer(false);
    edge.hidden=!side;
    if(n){
      if(n!==nav||!services?.isConnected||$(':scope > a:not([data-zhp-entry]):not([data-zhp-extra]),[data-zhp-entry]:not(:has(> .zhp-icon)),:scope > div > button:not([data-zhp-entry]),:scope > button:not(.zhp-more,[data-zhp-entry])',n))setupNav(n);
      syncNav(path);
      const aside=n.closest('aside'),row=aside.parentElement;
      if(row!==document.body&&row.contains(main)&&page.kind!=='native'){
        mark(row,'data-zhp-row');
        for(let e=c.parentElement;e&&e!==row&&row.contains(e);e=e.parentElement){
          mark(e,'data-zhp-wide');
        }
      }
    }
    mobile.hidden=!n;
    const top=all('header nav').find(x=>label(x).includes('关注推荐热榜'))?.parentElement;
    if(top&&top!==head){
      head=top;mark(head,'data-zhp-head');offset=0;
      const brand=all('header a').find(a=>a.pathname==='/'&&!a.closest('nav')&&$('svg,img',a));
      mark(brand,'data-zhp-brand');
    }
    if(!activeList())dirtyCards.clear();
    else if(shellChanged||routeChanged)for(const card of all(postSelector(),main))dirtyCards.add(card);
    flushCards();
    align();readLater();
  }
  function flushCards(){
    const enabled=activeList(),selector=postSelector();
    for(const card of dirtyCards){
      if(!card.isConnected||!main.contains(card))continue;
      const title=enabled&&card.matches(selector)&&$('.ContentItem-title a[data-zhp-label]',card);
      trackOpen(card,title);
      if(title?.href)decorate(card,title);
      else $(':scope > .zhp-peel',card)?.remove();
    }
    dirtyCards.clear();
  }

  // 每个折角只调用本条目的原生入口，不根据按钮位置猜测。
  const direct='button[aria-label="不喜欢该内容"]';
  const postToggle='.Post-ActionMenuButton > .Popover > [aria-haspopup="true"][id$="-toggle"]';
  function trigger(card,title=$('.ContentItem-title a[data-zhp-label]',card)){
    const owner=title?.closest('.ContentItem');
    if(!owner)return;
    const choices=all('.ContentItem-actions :is('+direct+',button.OptionsButton[aria-haspopup="true"],button[aria-label="更多"][aria-haspopup="true"],'+postToggle+')',owner)
      .filter(b=>b.closest('.ContentItem')===owner&&!b.closest('.Comments-container,.Popover-content,.ShareMenu')&&
        (!b.matches(postToggle)||owner.matches('.ArticleItem')&&$(':scope > button .Zi--Dots',b)));
    if(choices.length===1)return choices[0];
    const exact=choices.filter(b=>b.matches(direct));
    if(exact.length===1)return exact[0];
  }
  // 文章的展开状态属于外层 div，实际点击仍落在它自己的三点按钮上。
  const clickTarget=b=>b?.matches(postToggle)?$(':scope > button',b):b;
  function idOf(card){return $('.ContentItem-title a[data-zhp-label]',card)?.href;}
  function paper(){
    const v=svg('svg',{viewBox:'0 0 100 100',preserveAspectRatio:'none','aria-hidden':true,class:'zhp-paper'});
    const name='zhp-fold-'+(++paperId);
    const grad=svg('linearGradient',{id:name,x1:'.8',y1:0,x2:'.2',y2:'.85'},svg('defs',{},v));
    for(const [offset,color] of [[0,'#abc7ed'],[.37,'#dce8f7'],[.58,'#fff'],[.9,'#fbfdff'],[1,'#dce7f2']]){
      svg('stop',{offset,'stop-color':color},grad);
    }
    svg('path',{d:'M0 1H77Q99 1 99 23V100Q87 73 54 44Q16 6 0 1',fill:'#c3e0ff'},v);
    svg('path',{class:'zhp-lip',fill:'url(#'+name+')',d:'M0 1C16 5 39 28 55 43C80 67 92 82 100 100C86 77 62 76 45 74C24 72 39 21 0 1Z'},v);
    return v;
  }
  let paperId=0,lastTap=0;
  const noMotion=matchMedia('(prefers-reduced-motion: reduce)');
  let hot,hoverPending,hoverTimer,lastScroll=-Infinity;
  let pullFrame=0,pullCard,pointerX,pointerY;
  function queuePull(card,e){
    if(noMotion.matches)return;
    pullCard=card;pointerX=e.clientX;pointerY=e.clientY;
    if(!pullFrame)pullFrame=requestAnimationFrame(updatePull);
  }
  function updatePull(){
    pullFrame=0;
    const card=pullCard;
    pullCard=null;
    if(!card?.isConnected||card.hasAttribute('data-zhp-pending')||noMotion.matches)return;
    const box=card.getBoundingClientRect();
    const strength=Math.max(0,1-Math.hypot(box.right-pointerX,box.top-pointerY)/150);
    const pull=(strength*14).toFixed(1)+'px';
    if(card.style.getPropertyValue('--zhp-pull')!==pull)card.style.setProperty('--zhp-pull',pull);
  }
  function clearHover(){
    cancelAnimationFrame(pullFrame);pullFrame=0;pullCard=null;
    clearTimeout(hoverTimer);hoverPending=null;
    if(hot){hot.removeAttribute('data-zhp-hot');hot=null;}
  }
  document.addEventListener('pointermove',e=>{
    if(!root.hasAttribute('data-zhp-list')||e.pointerType==='touch'||!menu.hidden)return;
    const card=e.target.closest(postSelector()+':not([data-zhp-leaving]):not([data-zhp-pending])');
    if(card&&(hot===card||hoverPending===card)){queuePull(card,e);return;}
    if(!card||card.hasAttribute('data-zhp-discussing')||$('[data-zhp-discussing]',card)||!$('.ContentItem-title a[data-zhp-label]:not([data-zhp-open])',card)){clearHover();return;}
    clearHover();hoverPending=card;
    queuePull(card,e);
    const show=()=>{
      hoverPending=null;
      if(card.isConnected&&(!delay||card.matches(':hover'))){
        hot=card;hot.setAttribute('data-zhp-hot','');
      }
    };
    const delay=noMotion.matches?0:Math.max(62,115-(performance.now()-lastScroll));
    if(!delay)show();else hoverTimer=setTimeout(show,delay);
  },{passive:true});
  document.addEventListener('pointerleave',clearHover);
  const motion=(node,frames,ms=220)=>{
    if(noMotion.matches||!node?.isConnected)return Promise.resolve();
    return node.animate(frames,{duration:ms,easing:'cubic-bezier(.22,.75,.18,1)'}).finished.catch(()=>{});
  };
  const heightEffects=new WeakMap();
  function resizeCard(card,oldHeight,duration=310,limit=Infinity){
    const last=heightEffects.get(card);
    if(last)last.cancel();
    const height=Math.min(card.offsetHeight,limit);
    if(noMotion.matches||Math.abs(height-oldHeight)<2)return;
    const effect=card.animate([{height:oldHeight+'px',overflow:'clip',boxSizing:'border-box'},
      {height:height+'px',overflow:'clip',boxSizing:'border-box'}],
      {duration,easing:'cubic-bezier(.22,.75,.18,1)'});
    heightEffects.set(card,effect);
    effect.finished.catch(()=>{}).then(()=>{if(heightEffects.get(card)===effect)heightEffects.delete(card);readLater();});
  }
  function decorate(card,title){
    const old=$(':scope > .zhp-peel',card);
    const local=card.hasAttribute('data-zhp-column-post');
    if(!local&&!trigger(card,title)){old?.remove();return;}
    if(old&&old.hasAttribute('data-zhp-local')===local)return;
    old?.remove();
    const b=button('zhp-peel',local?'仅在本页隐藏这条内容':'不喜欢该内容',e=>{
      e.preventDefault();e.stopPropagation();
      if(!e.isTrusted||Date.now()-lastTap<540||card.hasAttribute('data-zhp-pending')||card.hasAttribute('data-zhp-leaving')||!activeList()||!card.matches(postSelector()))return;
      lastTap=Date.now();prepare(card,local);
    });
    const hint=el('span','zhp-hint');
    hint.append(icon('minus'),el('span','',local?'本页隐藏':'不喜欢'));b.append(paper(),hint);
    b.toggleAttribute('data-zhp-local',local);
    b.title=local?'仅在本页隐藏，可恢复，不向知乎反馈':'不喜欢该内容，8 秒内可撤销';
    card.append(b);
  }
  let feedbackEpoch=0;
  function cancelPending(){
    feedbackEpoch++;
    for(const clear of pendingFeedback)clear();
  }
  addEventListener('pagehide',cancelPending);
  const localHides=new Map();
  async function prepare(card,local){
    const epoch=feedbackEpoch;
    const url=idOf(card);
    if(!url||(!local&&(!trigger(card)||route!=='/')))return;
    const old=card.offsetHeight;
    clearHover();
    card.setAttribute('data-zhp-leaving','');
    await motion(card,[
      {opacity:1,transform:'translate(0) scale(1)',clipPath:'polygon(-5% -5%,105% -5%,105% 105%,-5% 105%,-5% 105%)'},
      {opacity:.78,transform:'translate(2px,-1px) scale(.985)',clipPath:'polygon(-5% -5%,105% -5%,105% 105%,4% 105%,-5% 15%)',offset:.38},
      {opacity:0,transform:'translate(8px,-3px) scale(.92)',clipPath:'polygon(80% -5%,105% -5%,105% 105%,102% 105%,80% 0%)'}
    ],250);
    card.removeAttribute('data-zhp-leaving');
    if(epoch!==feedbackEpoch||!card.isConnected||idOf(card)!==url||!activeList())return;
    const receipt=el('div','zhp-receipt');
    receipt.setAttribute('role','status');
    let tick;
    const clear=()=>{
      clearInterval(tick);pendingFeedback.delete(clear);
      localHides.delete(card);
      receipt.remove();card.removeAttribute('data-zhp-pending');
    };
    const undo=button('zhp-undo',local?'恢复本页隐藏的内容':'撤销不喜欢',e=>{
      e.stopPropagation();
      const previousHeight=card.offsetHeight;clear();resizeCard(card,previousHeight);
      motion(card,[{opacity:0},{opacity:1}]);$('.zhp-peel',card)?.focus({preventScroll:true});
    });
    undo.textContent=local?'恢复':'撤销';
    const status=el('span','',local?'已在本页隐藏，未向知乎反馈':'8 秒后发送「不喜欢该内容」');
    receipt.append(icon('minus'),status,undo);
    card.setAttribute('data-zhp-pending','');card.append(receipt);
    resizeCard(card,Math.min(old,innerHeight*.75));
    pendingFeedback.add(clear);
    if(local){
      receipt.classList.add('zhp-local-receipt');
      localHides.set(card,{key:card.dataset.zhpColumnPost,clear});
      return;
    }
    let left=8000,previous=Date.now();
    tick=setInterval(()=>{
      if(!card.isConnected||!receipt.isConnected||idOf(card)!==url||!root.hasAttribute('data-zhp-home')||location.pathname!=='/'){
        clear();return;
      }
      const now=Date.now();
      if(!document.hidden&&!receipt.matches(':hover,:focus-within'))left-=Math.min(250,now-previous);
      previous=now;
      const seconds=Math.ceil(left/1000);
      if(seconds>0){
        const msg=seconds+' 秒后发送「不喜欢该内容」';
        if(status.textContent!==msg)status.textContent=msg;
        receipt.style.setProperty('--zhp-left',left/8000);return;
      }
      clearInterval(tick);undo.disabled=true;status.textContent='正在核对知乎菜单…';
      submit(card,url,epoch).catch(()=>tell('操作未完成，请使用这条内容的三点菜单。')).finally(clear);
    },120);
  }
  async function submit(card,url,epoch){
    const b=trigger(card),target=clickTarget(b);
    if(!target||target.disabled||target.form||!target.isConnected||idOf(card)!==url||document.hidden||location.pathname!=='/'){
      tell('未发送反馈，已恢复这条内容。');return;
    }
    if(b.matches(direct)){b.click();return;}
    if(!b.id||!b.id.endsWith('-toggle')){tell('未找到关联菜单，请从原三点操作。');return;}
    const expected=b.getAttribute('aria-controls')||b.id.replace(/-toggle$/,'-content');
    if(b.getAttribute('aria-expanded')!=='true')target.click();
    for(let step=0;step<16;step++){
      await new Promise(r=>setTimeout(r,40));
      if(epoch!==feedbackEpoch||!card.isConnected||idOf(card)!==url||b!==trigger(card)||document.hidden||location.pathname!=='/')break;
      if(b.getAttribute('aria-expanded')!=='true')continue;
      const menus=all('[id="'+CSS.escape(expected)+'"]').filter(m=>
        m.getAttribute('aria-labelledby')===b.id&&m.getClientRects().length);
      if(menus.length!==1)continue;
      const options=all('button.Menu-item,button[role="menuitem"]',menus[0]).filter(o=>
        label(o)==='不喜欢该内容'&&!o.disabled&&!o.form&&o.getAttribute('aria-disabled')!=='true'&&o.getClientRects().length);
      if(options.length===1){options[0].click();return;}
    }
    if(target.isConnected&&b.getAttribute('aria-expanded')==='true')target.click();
    if(epoch===feedbackEpoch)tell('没有找到这条内容的「不喜欢」，请使用三点菜单。');
  }

  const anchors=new WeakMap();
  const readChanges=new Map();
  const readTiming={open:420,close:285,title:325,fade:98,paragraph:215,step:36,wait:190,timeout:8000};
  function readEffect(node,frames,duration,delay=0){
    if(!node?.isConnected||noMotion.matches)return;
    node.animate(frames,{duration,delay,fill:'backwards',easing:'cubic-bezier(.22,.75,.18,1)'});
  }
  function appear(node,dy,delay){
    readEffect(node,[{opacity:0,transform:'translateY('+dy+'px)'},{opacity:1,transform:'translateY(0)'}],readTiming.paragraph,delay);
  }
  function animateHeading(card,previous){
    const title=$('.ContentItem-title',card);
    if(!title||!previous||noMotion.matches)return;
    const scale=previous.font/parseFloat(getComputedStyle(title).fontSize);
    const dy=previous.top-title.getBoundingClientRect().top;
    if(Math.abs(dy)>80||!Number.isFinite(scale))return;
    readEffect(title,[{transformOrigin:'0 0',transform:'translateY('+dy+'px) scale('+scale+')'},
      {transformOrigin:'0 0',transform:'none'}],readTiming.title);
  }
  function heading(card){
    const title=$('.ContentItem-title',card);
    return title&&{font:parseFloat(getComputedStyle(title).fontSize),top:title.getBoundingClientRect().top};
  }
  // 原生「阅读全文」可能先等待网络，再替换摘要。等实际内容就绪后才量高度。
  function afterReadChange(card,opening,run){
    readChanges.get(card)?.();
    const id=idOf(card),startScroll=scrollY;
    let frame=0;
    const watch=new MutationObserver(queue);
    const trigger=opening&&$('.RichContent.is-collapsed button.ContentItem-more',card);
    const wait=trigger&&setTimeout(()=>trigger.setAttribute('data-zhp-read-wait',''),readTiming.wait);
    function cancel(){
      cancelAnimationFrame(frame);watch.disconnect();clearTimeout(timeout);clearTimeout(wait);
      if(trigger)trigger.removeAttribute('data-zhp-read-wait');
      readChanges.delete(card);
    }
    function check(){
      frame=0;
      if(!card.isConnected||!activeList()||idOf(card)!==id){
        cancel();return;
      }
      const ready=opening?$('.RichContent:not(.is-collapsed) .RichText,[data-zhp-open]',card):$('.RichContent.is-collapsed',card);
      if(!ready)return;
      cancel();
      run(Math.abs(scrollY-startScroll)<3);
    }
    function queue(){if(!frame)frame=requestAnimationFrame(check);}
    const timeout=setTimeout(cancel,readTiming.timeout);
    readChanges.set(card,cancel);
    watch.observe(card,{subtree:true,childList:true,attributes:true,attributeFilter:['class','data-zhp-open']});
    queue();
  }
  function closeButton(card){
    return card&&all('button.ContentItem-rightButton,.ContentItem-actions button,.RichContent button',card)
      .find(b=>label(b)==='收起'&&!b.disabled&&!b.form);
  }
  function collapse(card){closeButton(card)?.click();}
  // 展开时登记，收起时移除。只量视口附近的正文，所有几何读取都在写入进度条之前完成。
  const opened=new Map();
  const watchOpen=new IntersectionObserver(entries=>{
    for(const {target,isIntersecting} of entries){
      const entry=opened.get(target);
      if(entry&&entry.near!==isIntersecting){entry.near=isIntersecting;readLater();}
    }
  },{rootMargin:'320px 0px'});
  function trackOpen(card,title){
    const entry=opened.get(card);
    if(!title||!title.hasAttribute('data-zhp-open')){
      if(entry){watchOpen.unobserve(card);opened.delete(card);readLater();}
      return;
    }
    if(entry?.title!==title){
      opened.set(card,{title,near:true});
      watchOpen.observe(card);
    }
  }
  function updateReader(){
    readFrame=0;
    let current,top=Infinity;
    if(main?.isConnected&&activeList())for(const [card,entry] of opened){
      if(!entry.near||!card.isConnected)continue;
      const r=card.getBoundingClientRect();
      if(r.top>innerHeight*.63||r.top>=top||r.bottom<110)continue;
      if(!entry.body||!card.contains(entry.body))entry.body=$('.RichContent-inner',card);
      const rect=entry.body?entry.body.getBoundingClientRect():r;
      if(rect.bottom<110)continue;
      const b=entry.close;
      if(!b||!card.contains(b)||b.disabled||b.form||label(b)!=='收起')entry.close=closeButton(card);
      if(!entry.close)continue;
      top=r.top;current={card,r,rect};
    }
    reader=current?.card;
    if(!current||current.rect.bottom<=innerHeight-30){
      if(!rail.hidden)rail.hidden=true;
      return;
    }
    const {r,rect}=current;
    const progress=String(Math.max(.025,Math.min(1,(innerHeight-rect.top)/Math.max(1,rect.height))));
    const left=drawer||innerWidth<=1070?'auto':Math.min(innerWidth-100,r.right+30)+'px';
    if(rail.style.getPropertyValue('--zhp-progress')!==progress)rail.style.setProperty('--zhp-progress',progress);
    if(rail.style.left!==left)rail.style.left=left;
    if(rail.hidden)rail.hidden=false;
  }
  function readLater(){
    if(!readFrame&&(reader||opened.size))readFrame=requestAnimationFrame(updateReader);
  }
  let refreshShell=false;
  function schedule(structure=true){
    refreshShell||=structure!==false;
    if(frame)return;
    frame=requestAnimationFrame(()=>{
      frame=0;
      const rebuild=refreshShell||currentPath()!==route||!main?.isConnected;
      refreshShell=false;
      if(rebuild)setup();
      else if(dirtyCards.size){flushCards();readLater();}
      if(trip)arrive();
    });
  }
  document.addEventListener('click',e=>{
    if(!root.hasAttribute('data-zhp-home'))return;
    const node=e.target,card=node.closest(postSelector());
    channelClick(e);
    if(!menu.contains(node)&&!services?.contains(node))hideService();
    if(!node.closest('[data-zhp-left],.zhp-mobile,.zhp-services')||node.closest('[data-zhp-entry],.zhp-services a'))hideMobile();
    if(drawer&&!pinned&&!side?.contains(node)&&!node.closest('.zhp-edge,.zhp-pin,.Popover-content'))setDrawer(false);
    if(!card||node.closest('.Comments-container,.CommentListModal')||!activeList()||e.defaultPrevented||e.ctrlKey||e.metaKey||e.altKey||e.shiftKey||e.button!==0)return;
    const title=node.closest('.ContentItem-title a[data-zhp-label]');
    if(title&&title.closest('.AnswerItem,.ArticleItem')){
      const open=title.hasAttribute('data-zhp-open');
      const action=open?closeButton(card):$('.RichContent.is-collapsed button.ContentItem-more',card);
      if(action&&!action.form&&!action.disabled&&(open||label(action)==='阅读全文')){
        e.preventDefault();e.stopPropagation();action.click();return;
      }
    }
    const b=node.closest('button');
    if(!b)return;
    if(b.matches('.RichContent button.ContentItem-more')&&label(b)==='阅读全文'){
      const {top:y,height}=card.getBoundingClientRect();clearHover();
      const previous=heading(card);
      readEffect($('svg',b),[{rotate:'0deg'},{rotate:'180deg',translate:'0 3px'}],120);
      anchors.set(card,y);
      afterReadChange(card,true,atAnchor=>{
        const target=Math.max(70,Math.min(y,innerHeight-365));
        if(!atAnchor)return;
        animateHeading(card,previous);
        resizeCard(card,height,readTiming.open,Math.max(height+120,innerHeight-target+80));
        const rich=$('.RichContent:not(.is-collapsed)',card);
        const body=rich&&$('.RichText',rich);
        const meta=$('.ContentItem-meta,.AuthorInfo',card);
        if(meta&&!meta.closest('.Comments-container'))appear(meta,-5,readTiming.fade);
        const paragraphs=body?.children;
        if(paragraphs?.length){
          const count=Math.min(24,paragraphs.length);
          for(let i=0;i<count;i++)appear(paragraphs[i],10,readTiming.fade+Math.min(i,4)*readTiming.step);
        }
        else appear(body||rich,10,readTiming.fade);
        if(Math.abs(y-target)>2)window.scrollBy({top:y-target,behavior:noMotion.matches?'instant':'smooth'});
      });
    }else if(label(b)==='收起'&&closeButton(card)===b){
      const y=Math.max(66,Math.min(anchors.get(card)??70,innerHeight-125));
      const old=card.getBoundingClientRect(),previous=heading(card);
      afterReadChange(card,false,()=>{
        const near=old.top>=12&&Math.abs(old.top-y)<150;
        if(!near||noMotion.matches)window.scrollBy({top:card.getBoundingClientRect().top-y,behavior:'instant'});
        if(near)animateHeading(card,previous);
        else appear($('.ContentItem-title',card),-5,0);
        resizeCard(card,Math.min(old.height,Math.max(card.offsetHeight,innerHeight-y)),readTiming.close);
        appear($('.RichContent-inner',card)||$('.RichContent',card),-6,0);
        appear($('.ContentItem-actions',card),8,0);
      });
    }
  },true);
  document.addEventListener('keydown',e=>{
    if(e.key!=='Escape'||e.defaultPrevented||!root.hasAttribute('data-zhp-home'))return;
    if(e.isComposing||$('.CommentListModal,.Modal-wrapper,[role=dialog],.Popover-content[data-zhp-popup]'))return;
    if(!menu.hidden){hideService();services?.focus();return;}
    if(root.hasAttribute('data-zhp-nav-open')){hideMobile();mobile.focus();return;}
    if(drawer&&!pinned){setDrawer(false);return;}
    if(e.target.closest('input,textarea,[contenteditable=true],.Comments-container')||$('.Popover-content'))return;
    if(reader)collapse(reader);
  });
  addEventListener('scroll',()=>{
    if(!main)return;
    clearHover();lastScroll=performance.now();
    if(!menu.hidden)hideService();
    readLater();
  },{passive:true});
  addEventListener('resize',()=>{
    if(innerWidth<=980&&pinned)setDrawer(drawer);
    else if(innerWidth>980&&side&&keepOpen&&!pinned){pinned=true;setDrawer(true);}
    if(innerWidth>840)hideMobile();
    hideService();schedule();
  });
  function onNavigate(){
    if(currentPath()===route)return;
    for(const stop of readChanges.values())stop();
    cancelPending();
    schedule();
  }
  addEventListener('popstate',onNavigate);
  addEventListener('pageshow',schedule);
  window.navigation?.addEventListener('currententrychange',onNavigate);
  document.addEventListener('transitionend',e=>{if(e.target===container)align();});
  globalThis.chrome?.runtime?.onMessage?.addListener((msg,sender,reply)=>{
    if(msg?.app!=='zhplus-layout'||sender.id!==chrome.runtime.id)return;
    reply({section:root.dataset.zhpSection||'',sidebar:!!side,nav:!!nav,layout});
  });
  new MutationObserver(changes=>{
    for(const [card,hidden] of localHides){
      if(!card.isConnected||card.dataset.zhpColumnPost!==hidden.key)hidden.clear();
    }
    if(currentPath()!==route||main&&!main.isConnected||side&&!side.isConnected||nav&&!nav.isConnected||head&&!head.isConnected||
        changes.some(c=>c.attributeName==='data-parallel-route-pane'||c.attributeName==='aria-hidden'&&c.target.matches(paneSelector))){
      schedule();
      dirtyCards.clear();return;
    }
    if(opened.size&&changes.some(c=>c.removedNodes.length)){
      for(const [card,entry] of opened){
        if(!main.contains(card)||!card.contains(entry.title))trackOpen(card,null);
      }
    }
    let structural=false;
    for(const change of changes){
      if(change.attributeName==='data-zhp-column-post'){
        if(change.target.hasAttribute('data-zhp-column-post'))dirtyCards.add(change.target);
        else $(':scope > .zhp-peel[data-zhp-local]',change.target)?.remove();
        continue;
      }
      // 列表追加或图片加载不会改变频道外框。推荐页也只更新受影响的帖子。
      if(layout==='search'&&main!==container&&main.contains(change.target))continue;
      const inColumn=(layout==='story'||layout==='column')&&main.contains(change.target);
      if(inColumn){
        if(trip&&trip.path===route&&change.addedNodes.length)schedule(false);
        if(route!=='/'){
          // 专栏中的普通滚动加载只处理新标记的帖子，榜单、订阅等保持原样。
          const post=change.target.closest?.('[data-zhp-column-post]');
          if(post&&change.attributeName==='data-zhp-open')dirtyCards.add(post);
          else if(post&&opened.has(post))readLater();
          if(layout==='column'&&route==='/column-square'&&change.target===main)structural=true;
          continue;
        }
      }
      if(change.target.closest?.('.Comments-container,.CommentListModal,.zhp-receipt,.zhp-peel'))continue;
      const parent=change.target.closest?.('.TopstoryItem-isRecommend');
      if(parent){
        const changed=change.type==='attributes'||[...change.addedNodes,...change.removedNodes].some(e=>
          e.nodeType===1&&!e.matches('.zhp-ui,.zhp-receipt')&&
          (e.matches('button,.ContentItem-actions,.RichContent,.ContentItem-title')||e.querySelector('.ContentItem-actions,.OptionsButton')));
        if(changed)dirtyCards.add(parent);
        else if(reader&&parent===reader)readLater();
      }else if(inColumn){
        for(const node of change.addedNodes){
          if(node.nodeType!==1)continue;
          if(node.matches('.TopstoryItem-isRecommend'))dirtyCards.add(node);
          else if(node.childElementCount)for(const card of all('.TopstoryItem-isRecommend',node))dirtyCards.add(card);
        }
        if(reader&&!reader.isConnected)readLater();
      }else if(!controls.contains(change.target)){
        for(const node of [...change.addedNodes,...change.removedNodes]){
          if(node.nodeType!==1)continue;
          if(node.matches('.TopstoryItem-isRecommend')){
            dirtyCards.add(node);
            if(route==='/'&&layout!=='story')structural=true;
          }else if(node.matches('nav,header,aside,main,.Topstory-recommend,.CreatorEntrance,.Topstory-container,.Topstory-mainColumn,.Question-mainColumn,.Post-Main,.Card,'+searchShell)||
            node.querySelector('.TopstoryItem-isRecommend,.Topstory-recommend,aside nav,.CreatorEntrance,.Topstory-container,.Topstory-mainColumn,.Question-mainColumn,.Post-Main,.Post-RichTextContainer,'+searchShell)||
            change.target===container||nav?.contains(change.target)){
            structural=true;
            if(node.isConnected)for(const c of all('.TopstoryItem-isRecommend',node))dirtyCards.add(c);
          }
        }
      }
    }
    if(structural||dirtyCards.size)schedule(structural);
  }).observe(document,{childList:true,subtree:true,attributes:true,attributeFilter:['data-zhp-label','data-zhp-open','data-zhp-column-post','data-parallel-route-pane','aria-hidden']});
  schedule();
})();
