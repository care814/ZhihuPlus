// 保留知乎浮层的位置、按钮、二维码和点击处理。只识别用户刚刚打开的操作菜单。
(() => {
  'use strict';
  const root=document.documentElement;
  const bar='.ContentItem-actions,.Post-Actions,.QuestionHeader-footer';
  const toggle='.ShareMenu-toggler,button.OptionsButton,button[aria-label="更多"],[aria-haspopup="true"][id$="-toggle"]';
  const text=e=>(e.textContent||'').replace(/[\s\u200b-\u200f\u2060\ufeff]/g,'');
  const icons={
    copy:'M9 9h11v12H9zM5 15H3V3h11v2',
    dislike:'M22 12a10 10 0 1 1-20 0 10 10 0 1 1 20 0M7 12h10',
    author:'M14 8a4 4 0 1 1-8 0 4 4 0 0 1 8 0M2 20a8 7 0 0 1 11-6M16 17h6',
    topic:'M3 6h18M6 12h12M9 18h6',
    report:'M5 21V4q4-2 8 0t7 0v10q-4 2-8 0t-7 0'
  };
  function icon(key){
    const ns='http://www.w3.org/2000/svg';
    const svg=document.createElementNS(ns,'svg'),p=document.createElementNS(ns,'path');
    svg.classList.add('zhp-option-icon');svg.setAttribute('aria-hidden','true');
    svg.setAttribute('viewBox','0 0 24 24');
    p.setAttribute('d',icons[key]);svg.append(p);return svg;
  }
  function identify(el,share){
    const label=text(el);
    if(share)return label==='复制链接'?'copy':'share';
    if(label==='禁止转载')return 'rights';
    if(label==='不喜欢该内容')return 'dislike';
    if(label.startsWith('不再推荐作者'))return 'author';
    if(label.startsWith('我不喜欢'))return 'topic';
    if(label==='举报')return 'report';
    return 'other';
  }
  function decorate(panel,share){
    const menu=panel.querySelector(':scope > .Menu')||panel;
    const list=share?menu.querySelector('.ShareMenu-menuItems'):menu;
    if(!list||(!share&&menu.querySelector('.ShareMenu-content')))return false;
    const items=list.querySelectorAll(':scope > .Menu-item,:scope > [role=menuitem],:scope > button,:scope > div,:scope > span:not(.Popover-arrow)');
    const rows=[];
    for(const item of items){
      const key=identify(item,share);
      if(item.matches('button,a,.Menu-item,[role=menuitem]')||key==='rights')rows.push([item,key]);
    }
    if(!rows.length||(!share&&rows.every(([,key])=>key==='other')))return false;
    panel.dataset.zhpPopup=share?'share':'more';
    list.setAttribute('data-zhp-options','');
    for(const [item,key] of rows){
      if(item.dataset.zhpOption!==key){
        item.querySelector(':scope > .zhp-option-icon')?.remove();
        item.dataset.zhpOption=key;
      }
      if(icons[key]&&!item.querySelector('svg,img,i'))item.prepend(icon(key));
    }
    return true;
  }

  let stop;
  function inspect(trigger,share){
    if(!trigger.id)return;
    const watch=new MutationObserver(check);
    let timer,opened=false;
    function close(){
      watch.disconnect();clearTimeout(timer);stop=null;
    }
    function check(){
      if(stop!==close)return;
      if(!trigger.isConnected||!root.hasAttribute('data-zhp-home'))return close();
      if(trigger.getAttribute('aria-expanded')!=='true'){
        if(opened)close();
        return;
      }
      opened=true;
      const expected=trigger.getAttribute('aria-controls')||trigger.id.replace(/-toggle$/,'-content');
      if(expected===trigger.id||/\s/.test(expected))return;
      const panel=document.getElementById(expected);
      if(!panel?.matches('.Popover-content'))return;
      if(panel.getAttribute('aria-labelledby')!==trigger.id)return close();
      // 同 ID 的旧浮层在退场时不参与本次匹配。
      if(document.querySelectorAll('#'+CSS.escape(expected)).length!==1)return;
      if(decorate(panel,share))close();
    }
    stop=close;
    // React 常把菜单挂到 body 末尾。只在点开后短暂等待，不随滚动扫描帖子。
    watch.observe(trigger,{attributes:true,attributeFilter:['aria-expanded','aria-controls']});
    watch.observe(document.body,{childList:true,subtree:true});
    timer=setTimeout(close,900);
    queueMicrotask(check);
  }
  document.addEventListener('click',e=>{
    if(!e.isTrusted||e.defaultPrevented||e.button!==0||e.ctrlKey||e.metaKey||e.shiftKey||e.altKey)return;
    stop?.();
    if(!root.hasAttribute('data-zhp-home'))return;
    const trigger=e.target.closest(toggle);
    if(!trigger?.closest(bar)||trigger.closest('[data-zhp-pending],.Comments-container,.Popover-content')||
       trigger.getAttribute('aria-expanded')==='true')return;
    const share=trigger.matches('.ShareMenu-toggler')||text(trigger)==='分享';
    const article=trigger.matches('.Post-ActionMenuButton > .Popover > [aria-haspopup="true"][id$="-toggle"]')&&
      trigger.querySelector(':scope > button .Zi--Dots');
    if(share||article||trigger.matches('.OptionsButton,[aria-label="更多"]')||text(trigger)==='更多')inspect(trigger,share);
  },true);
  addEventListener('pagehide',()=>stop?.());
})();
