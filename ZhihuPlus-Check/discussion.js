// 只增强已有的知乎控件。评论正文、编辑器和提交逻辑均由站点持有。
(() => {
  'use strict';
  const $=(s,n=document)=>n.querySelector(s), all=(s,n=document)=>[...n.querySelectorAll(s)];
  const clean=s=>(s||'').replace(/[\s\u200b-\u200f\u2060\ufeff]/g,'');
  const name=b=>clean(b?.textContent);
  const root=document.documentElement, reduce=matchMedia('(prefers-reduced-motion: reduce)');
  const enabled=()=>root.hasAttribute('data-zhp-home');
  const EDIT='textarea,input[type=text],[contenteditable=true],[role=textbox]';
  const HOST='.ContentItem,.TopstoryItem,.List-item,.Post-Main,article.Post';
  const PANEL='.Comments-container';
  const ACTION='.ContentItem-actions button,.Post-Actions button';
  const OPEN=/^(?:添加评论|写评论|评论|[\d.,万亿+]+条评论)$/;
  const MODAL='.CommentListModal,.Modal-wrapper,.Popover-content,[role=dialog]';
  const sessions=new Map(),requests=new Map(),seenModals=new WeakSet();
  const heights=new WeakMap(),bypass=new WeakSet();
  const ease='cubic-bezier(.22,.75,.18,1)';
  let frame=0;
  function animate(el,frames,ms,delay=0){
    if(!el?.isConnected||reduce.matches)return;
    return el.animate(frames,{duration:ms,easing:ease,delay,fill:'backwards'});
  }
  function enter(el,dy=6,ms=215,delay=0){
    animate(el,[{opacity:0,transform:'translateY('+dy+'px)'},{opacity:1,transform:'translateY(0)'}],ms,delay);
  }
  function height(el,from,to,ms){
    heights.get(el)?.cancel();
    if(Math.abs(from-to)<2)return;
    const effect=animate(el,[from,to].map(h=>({height:h+'px',overflow:'clip',boxSizing:'border-box'})),ms);
    if(effect)heights.set(el,effect);
    return effect;
  }
  const pressable=b=>!!b&&!b.form&&!b.disabled&&b.getAttribute('aria-disabled')!=='true';
  function owner(node){
    const content=node.closest('.ContentItem');
    return content||node.closest(HOST);
  }
  function action(host){
    const buttons=all(ACTION,host).filter(b=>!b.closest(PANEL)&&pressable(b)&&
      (OPEN.test(name(b))||name(b)==='收起评论'));
    return buttons.length===1?buttons[0]:null;
  }
  function control(title,cls,run){
    const b=document.createElement('button');
    b.type='button';b.className='zhp-disc-ui '+cls;b.setAttribute('aria-label',title);
    if(cls==='zhp-see-more')b.textContent=title;
    b.addEventListener('click',e=>{e.preventDefault();e.stopPropagation();run();});
    return b;
  }
  function pulse(b){
    const mark=$('svg',b)||b;
    animate(mark,[{scale:1},{scale:1.23,rotate:'-8deg',offset:.37},{scale:1,rotate:'0deg'}],310);
  }
  // 不把打开收藏选择器、浮层或网络请求当作收藏成功。
  function watchReaction(b){
    if(reduce.matches)return;
    const state=()=>[b.getAttribute('aria-pressed'),b.getAttribute('aria-label'),b.title,
      b.matches('.is-active,.is-liked,.is-favorited,.is-voted,[aria-checked=true]')].join('|');
    const before=state();
    const observer=new MutationObserver(()=>{
      if(!b.isConnected||!enabled())return stop();
      if(state()!==before){stop();pulse(b);}
    });
    const stop=()=>{observer.disconnect();clearTimeout(timeout);};
    const timeout=setTimeout(stop,4500);
    observer.observe(b,{attributes:true,attributeFilter:['class','title','aria-pressed','aria-label','aria-checked']});
  }
  function finishRequest(host){
    const req=requests.get(host);
    if(!req)return;
    clearTimeout(req.later);clearTimeout(req.end);
    req.b.removeAttribute('data-zhp-wait');requests.delete(host);
  }
  function begin(host,b){
    finishRequest(host);
    const req={b,caption:name(b),top:b.getBoundingClientRect().top,scroll:scrollY,path:location.pathname};
    req.later=setTimeout(()=>b.setAttribute('data-zhp-wait',''),190);
    req.end=setTimeout(()=>finishRequest(host),8000);
    requests.set(host,req);
    schedule();
  }
  function hasDraft(box){
    return all(EDIT,box).some(e=>clean(e.value??e.textContent)||e.querySelector('img,video,[data-entity-key]'));
  }
  function pinOrigin(s){
    const rect=s.button.getBoundingClientRect(),panel=s.box.getBoundingClientRect();
    if(rect.width&&panel.width)s.box.style.setProperty('--zhp-origin',Math.min(panel.width-24,Math.max(24,rect.left+rect.width/2-panel.left))+'px');
  }
  function resetButton(s){
    const b=s.button;
    if(!b?.hasAttribute('data-zhp-caption'))return;
    b.removeAttribute('data-zhp-caption');
    if(s.aria===null)b.removeAttribute('aria-label');else b.setAttribute('aria-label',s.aria);
  }
  function detach(s){
    s.closed=true;heights.get(s.box)?.cancel();resetButton(s);
    s.host.removeAttribute('data-zhp-discussing');
    s.box.removeAttribute('data-zhp-folded');s.box.removeAttribute('data-zhp-discussion');
    s.box.style.removeProperty('--zhp-origin');
    s.close.remove();s.more.remove();sessions.delete(s.host);
    for(const n of all('[data-zhp-talk]',s.box))n.removeAttribute('data-zhp-talk');
    for(const n of all('[data-zhp-excess]',s.box))n.removeAttribute('data-zhp-excess');
  }
  function mark(n,role){if(n&&n.dataset.zhpTalk!==role)n.dataset.zhpTalk=role;}
  // 利用站点的计数、排序、正文和编辑器定位，避免依赖随构建变化的 css-* 类名。
  function layout(s){
    const {box}=s;
    const first=$('.CommentContent',box);
    const shell=$(':scope > div:not(.zhp-disc-ui)',box);
    if(!shell||!first)return [];
    const list=[...shell.children].find(n=>n.contains(first)&&n.children.length>=2);
    if(!list)return [];
    const body=[...list.children].find(n=>n.contains(first));
    const head=list.firstElementChild;
    if(!body||head===body||!/评论|默认|最新|最热/.test(name(head)))return [];
    const editor=shell.firstElementChild!==list&&$(EDIT,shell.firstElementChild)?shell.firstElementChild:null;
    mark(shell,'shell');mark(head,'heading');mark(list,'list');mark(body,'body');
    if(editor)mark(editor,'composer');
    const tail=body.nextElementSibling;
    if(tail&&/查看全部评论|更多评论/.test(name(tail)))mark(tail,'tail');
    const wrap=$(':scope > div,:scope > ul,:scope > ol',body);
    if(!wrap||wrap===first||!wrap.contains(first))return [];
    const rows=[...wrap.children].filter(n=>$('.CommentContent',n));
    if(!rows.length)return [];
    for(const btn of all('button',shell)){
      if(!list.contains(btn)&&name(btn)==='收起评论'&&pressable(btn))mark(btn,'collapse');
    }
    const changed=s.first!==rows[0];
    s.first=rows[0];
    if(changed){s.all=false;s.animated=false;}
    const compact=!s.all&&rows.length>3;
    for(const [i,row] of rows.entries()){
      mark(row,'row');
      const hidden=compact&&i>=3&&!row.contains(document.activeElement)&&!hasDraft(row);
      row.toggleAttribute('data-zhp-excess',hidden);
    }
    if(compact){
      if(s.more.parentElement!==body)body.append(s.more);
      if(tail?.dataset.zhpTalk==='tail')tail.setAttribute('data-zhp-excess','');
    }else{
      if(s.more.isConnected)s.more.remove();
      tail?.removeAttribute('data-zhp-excess');
    }
    if(!s.animated&&!s.folded&&!s.closing){
      s.animated=true;
      enter(head,-4);
      if(editor)enter(editor,-6,215,28);
      rows.slice(0,3).forEach((r,i)=>enter(r,7,215,56+i*36));
    }
    return rows;
  }
  function showAll(s){
    const before=s.box.offsetHeight;
    s.all=true;
    const rows=layout(s);
    height(s.box,before,Math.min(s.box.offsetHeight,before+innerHeight),325);
    rows.slice(3,6).forEach((r,i)=>enter(r,6,215,i*36));
    const next=rows[3]&&$('button,a[href]',rows[3]);
    next?.focus({preventScroll:true});
  }
  function expand(s,from=0){
    s.closing=false;s.folded=false;s.animated=false;
    heights.get(s.box)?.cancel();
    resetButton(s);
    s.box.removeAttribute('data-zhp-folded');
    s.host.setAttribute('data-zhp-discussing','');
    layout(s);pinOrigin(s);
    const h=s.box.offsetHeight;
    if(h>0){
      height(s.box,from,Math.min(h,innerHeight+70),325);
      if(!s.animated)enter(s.box.firstElementChild,-4);
      const top=s.button.getBoundingClientRect().top;
      if(Math.abs(scrollY-s.start)<6&&top>80&&top<innerHeight){
        const delta=top+Math.min(h+40,innerHeight*.44)+30-innerHeight;
        if(delta>0)window.scrollBy({top:Math.min(top-80,delta),behavior:reduce.matches?'instant':'smooth'});
      }
    }
  }
  function fold(s){
    if(s.closing){
      const h=s.box.getBoundingClientRect().height;
      expand(s,h);return;
    }
    if(s.folded){
      s.top=s.button.getBoundingClientRect().top;s.start=scrollY;expand(s);return;
    }
    if(s.closed||!s.box.isConnected)return;
    const b=s.button,top=b.getBoundingClientRect().top;
    if(top<65||Math.abs(top-s.top)>6){
      const y=Math.max(80,Math.min(s.top,innerHeight-80));
      window.scrollBy({top:top-y,behavior:'instant'});
    }
    s.closing=true;
    const h=s.box.getBoundingClientRect().height;
    const effect=height(s.box,Math.min(h,innerHeight),0,215);
    const done=()=>{
      if(s.closed||!s.closing||!s.box.isConnected||s.button!==b||!enabled())return;
      s.closing=false;
      if(!pressable(b)||name(b)!=='收起评论'||action(s.host)!==b||s.path!==location.pathname)return;
      b.focus({preventScroll:true});
      // 有未发文字时仅折叠整个面板，保留原生编辑器和光标状态。普通关闭交回知乎。
      if(hasDraft(s.box)){
        s.folded=true;s.box.setAttribute('data-zhp-folded','');
        s.host.removeAttribute('data-zhp-discussing');
        s.aria=b.getAttribute('aria-label');
        b.setAttribute('data-zhp-caption',s.caption);b.setAttribute('aria-label','展开评论，有未发送草稿');
      }else{
        bypass.add(b);
        try{b.click();}finally{bypass.delete(b);}
        schedule();
      }
    };
    if(effect)effect.finished.then(done,()=>{});else done();
  }
  function mount(host,box,b){
    const req=requests.get(host);
    finishRequest(host);
    const s={host,box,button:b,path:location.pathname,caption:req?.caption||'评论',top:req?.top??b.getBoundingClientRect().top,start:req?.scroll??scrollY};
    sessions.set(host,s);
    box.setAttribute('data-zhp-discussion','');
    s.close=control('收起评论','zhp-talk-close',()=>fold(s));
    s.more=control('查看更多评论','zhp-see-more',()=>showAll(s));
    box.append(s.close);
    if(req){expand(s);pulse(b);}else{
      host.setAttribute('data-zhp-discussing','');s.animated=true;layout(s);pinOrigin(s);
    }
  }
  function sync(){
    frame=0;
    for(const [host,s] of sessions){
      const b=host.isConnected&&action(host);
      if(!enabled()||s.path!==location.pathname||!b||!s.box.isConnected||!host.contains(s.box)||name(b)!=='收起评论'){
        detach(s);continue;
      }
      if(b!==s.button){
        resetButton(s);s.button=b;s.closing=false;
        if(s.folded)expand(s);
      }
      if(!s.close.isConnected)s.box.append(s.close);
      if(!s.folded&&!s.closing){layout(s);pinOrigin(s);}
    }
    for(const [host,req] of requests)if(!host.isConnected||req.path!==location.pathname||!enabled())finishRequest(host);
    if(!enabled())return;
    for(const box of all(PANEL)){
      const host=owner(box);
      if(!host||sessions.has(host)||box.closest('.CommentListModal,[role=dialog]')||all(PANEL,host).length!==1)continue;
      const b=action(host);
      if(b&&name(b)==='收起评论'&&box.getClientRects().length)mount(host,box,b);
    }
    for(const modal of all('.CommentListModal')){
      if(seenModals.has(modal))continue;
      seenModals.add(modal);enter(modal,12,285);
    }
  }
  function schedule(){if(!frame)frame=requestAnimationFrame(sync);}
  function handleInline(b,host){
    const row=b.closest('[data-zhp-talk=row]');
    if(!row||!host)return;
    const oldHeight=row.offsetHeight;
    const before=new Set(all('.CommentContent,'+EDIT,row));
    const obs=new MutationObserver(()=>{
      const added=all('.CommentContent,'+EDIT,row).filter(n=>!before.has(n));
      if(!added.length)return;
      stop();
      if(!row.isConnected||!enabled())return;
      height(row,oldHeight,row.offsetHeight,285);
      added.slice(0,4).forEach((el,i)=>enter(el,-4,215,i*36));
    });
    function stop(){obs.disconnect();clearTimeout(timer);}
    const timer=setTimeout(stop,8000);
    obs.observe(row,{childList:true,subtree:true});
  }
  document.addEventListener('click',e=>{
    if(!enabled()||e.defaultPrevented||e.button!==0||e.altKey||e.metaKey||e.shiftKey||e.ctrlKey)return;
    const b=e.target.closest('button');
    if(!b||bypass.has(b)||b.closest('.zhp-disc-ui')||!pressable(b))return;
    const host=owner(b),text=name(b);
    if(b.closest(PANEL)){
      if(text==='回复'||/^展开(?:其他)?\d*条?回复$/.test(text))handleInline(b,host);
      if(text!=='收起评论')return;
    }else if(!b.matches(ACTION))return;
    if(!host)return;
    if(text==='收起评论'){
      const s=sessions.get(host);
      if(!s||(!s.box.contains(b)&&b!==s.button))return;
      e.preventDefault();e.stopImmediatePropagation();fold(s);
    }else if(OPEN.test(text)&&action(host)===b)begin(host,b);
    else if(b.matches('.VoteButton')||/^(?:取消|已)?(?:收藏|喜欢|赞同|反对)/.test(clean(b.getAttribute('aria-label'))||text))watchReaction(b);
  },true);
  document.addEventListener('keydown',e=>{
    if(!enabled()||e.key!=='Escape'||e.isComposing||e.defaultPrevented)return;
    if($(MODAL))return;
    if(e.target.closest(EDIT)){
      if(e.target.closest('[data-zhp-discussion]')){
        e.preventDefault();e.target.blur();
      }
      return;
    }
    const visible=[...sessions.values()].reverse().filter(s=>{
      const r=s.box.getBoundingClientRect();
      return !s.folded&&r.bottom>70&&r.top<innerHeight;
    });
    const s=visible.find(s=>s.host.contains(e.target))||visible[0];
    if(!s)return;
    e.preventDefault();
    const nested=all('button',s.box).find(b=>pressable(b)&&name(b)==='收起回复'&&b.getClientRects().length);
    if(nested)nested.click();else fold(s);
  });
  const relevant=PANEL+',.CommentListModal';
  new MutationObserver(records=>{
    for(const item of records){
      if(item.type==='attributes'||item.target.closest?.(PANEL)){
        if(!item.target.closest?.(EDIT))schedule();
        return;
      }
      if(requests.size||sessions.size){
        const host=item.target.closest?.(HOST);
        if(host&&(requests.has(host)||sessions.has(host))){schedule();return;}
        if(item.removedNodes.length&&[...sessions.values()].some(s=>!s.box.isConnected)){schedule();return;}
      }
      for(const n of item.addedNodes){
        if(n.nodeType===1&&(n.matches(relevant)||n.childElementCount&&$(relevant,n))){schedule();return;}
      }
    }
  }).observe(root,{childList:true,subtree:true,attributes:true,attributeFilter:['data-zhp-home','data-zhp-section']});
  addEventListener('resize',schedule);
  addEventListener('pageshow',schedule);
  schedule();
})();
