// 隔离环境中按内容编号核对。刷新页面后所有记录都会释放。
(() => {
  'use strict';
  const CARD = '.TopstoryItem-isRecommend :is(.ContentItem.AnswerItem,.ContentItem.ArticleItem)';
  const COLUMN = '.ContentItem:is(.AnswerItem,.ArticleItem)';
  const columnPath = () => /^\/(?:column-square|column\/[^/]+)\/?$/.test(location.pathname);
  const SOURCE = [
    '[class*="KfeCollection-AnswerTopCard"]',
    '[class*="KfeCollection-AnswerBottomCard"]',
    '.PaidColumnCard', '.ContentItem-source', '.LabelContainer-wrapper'
  ].join(',');
  const feed = new Map();
  const cards = new Map();
  // 一个编号可能对应多条展示位置。只弱引用仍可能收到早期提示的折叠卡片。
  const foldedByKey = new Map();
  const indexed = new WeakMap();
  const homeTitles = new WeakMap();
  function track(card,key) {
    const old = indexed.get(card);
    if (old && old.key === key && foldedByKey.get(key)?.has(old.ref)) return;
    if (old) {
      const group = foldedByKey.get(old.key);
      group?.delete(old.ref);
      if (group?.size === 0) foldedByKey.delete(old.key);
      indexed.delete(card);
    }
    if (!key) return;
    const ref = old?.ref || new WeakRef(card);
    if (!foldedByKey.has(key)) foldedByKey.set(key,new Set());
    foldedByKey.get(key).add(ref);
    indexed.set(card,{key,ref});
  }
  const counts = {initial: 0, responses: 0, failures: 0, rows: 0};
  let cursor = 0;

  // 知乎的按钮含 U+200B，trim() 并不会移除它。状态判断和点击判断需一致。
  const labelOf = el => el.textContent.replace(/[\s\u200b-\u200f\u2060\ufeff]/g, '');
  const control = 'button,[role="button"]';
  const isReadMore = el => labelOf(el) === '阅读全文';

  function keyOf(card, a) {
    if (!a) return null;
    let path;
    try { path = new URL(a.href, location.href); } catch { return null; }
    const answer = path.hostname === 'www.zhihu.com' && path.pathname.match(/\/answer\/(\d+)\/?$/);
    const article = path.hostname === 'zhuanlan.zhihu.com' && path.pathname.match(/^\/p\/(\d+)\/?$/);
    if (answer && card.classList.contains('AnswerItem')) return 'answer:' + answer[1];
    if (article && card.classList.contains('ArticleItem')) return 'article:' + article[1];
    return null;
  }

  // 不搜索用户正文、作者名、评论或推荐广告。只采信来源组件里的明确字样。
  function sourceConfirmed(card) {
    return [...card.querySelectorAll(SOURCE)].some(el => {
      if (el.closest('.CommentList,.Comments-container,blockquote,.AuthorInfo,.RichText,[hidden],[aria-hidden="true"]')) return false;
      const label = labelOf(el);
      return /^(?:本回答|本文|本内容)?(?:节?选自|摘自|来自|收录于)?(?:知乎)?盐选(?:专栏|故事|作品)/.test(label)
        && (!el.getClientRects || el.getClientRects().length > 0);
    });
  }

  function hint(value) { return !!value && (value.info === 2 || value.paid); }

  // 用户更正优先。通过属性绘制标签，保留站点的标题文字和所有原生事件。
  function paint({link,key,item,opened}) {
    if (!link?.dataset) return;
    const kind = item.manual || (item.auto ? 'salt' : '');
    const base = key.startsWith('answer:') ? '回答' : '专栏';
    const label = kind === 'salt' ? '盐选' : kind === 'other' ? '其他付费' :
      !kind && hint(item.before) ? '可能需付费' : base;
    if (link.dataset.zhpLabel !== label) link.dataset.zhpLabel = label;
    link.toggleAttribute('data-zhp-open', opened);
  }

  // 整个页面内，一条回答只在首次展开核实后计入一次。纠正和撤销会反向调整。
  // 不向后台发送回答编号、标题、作者、链接或页面内容。
  function record(item) {
    if (!item.seenFolded || !item.everOpened) return;
    const confirmed = item.manual ? item.manual === 'salt' : item.auto;
    if (confirmed === item.counted) return;
    const bucket = item.earlySource || hint(item.before) ? 'shown' : item.before ? 'missed' : 'unknown';
    item.counted = confirmed;
    try {
      chrome.runtime.sendMessage({app:'zhplus-check',action:'evidence',bucket,delta:confirmed ? 1 : -1})
        .catch(()=>{});
    } catch { /* 重新加载扩展时旧页面可能已断开。 */ }
  }

  function observeCard(card) {
    if (!card || !card.isConnected || location.pathname !== '/') return;
    const link = card.querySelector('.ContentItem-title a[href]');
    const key = keyOf(card,link);
    const rich = card.querySelector('.RichContent');
    if (!key || !rich) {
      track(card,null);
      homeTitles.delete(card);
      const old = card.querySelector('.ContentItem-title [data-zhp-label]');
      old?.removeAttribute?.('data-zhp-label');
      old?.removeAttribute?.('data-zhp-open');
      return;
    }
    const seen = homeTitles.get(card);
    if (seen?.link !== link || seen.href !== link.href) homeTitles.set(card,{link,href:link.href});
    const folded = rich.classList.contains('is-collapsed') ||
      [...rich.querySelectorAll(control)].some(isReadMore);
    const opened = !folded && (
      !!rich.querySelector('.RichContent-inner .RichText, .RichText, [class*="KfeCollection-AnswerTopCard"]') ||
      [...card.querySelectorAll(control)].some(b => labelOf(b) === '收起')
    );
    if (!folded && !opened) {track(card,null);return;}
    let item = cards.get(key);
    if (!item) {
      item = {seq: cards.size + 1, seenFolded:false, sealed:false, before:null, auto:false, manual:'',
        earlySource:false, everOpened:false, counted:false};
      cards.set(key, item);
    }
    if (!item.sealed && folded) {
      item.seenFolded = true;
      item.before = feed.get(key) ?? null;
      if (!item.auto && sourceConfirmed(card)) item.earlySource = item.auto = true;
    }
    if (opened) {
      // 非按钮展开的后备判定。收起再展开也沿用首次记录。
      item.sealed = true;
      item.everOpened = true;
      if (!item.auto) item.auto = sourceConfirmed(card);
      record(item);
    }
    if (item.sealed) foldedByKey.delete(key);
    else track(card,key);
    const entry = {key,link,card,item,opened,folded};
    paint(entry);
    return entry;
  }

  function refresh() {
    if (location.pathname !== '/') return [];
    return [...document.querySelectorAll(CARD)].map(observeCard).filter(Boolean);
  }

  // 捕获用户点击，不能把点击后、全文渲染前收到的数据算作提前识别。
  document.addEventListener('click', event => {
    if (location.pathname !== '/') return;
    const button = event.target.closest?.(control);
    if (!button || !isReadMore(button)) return;
    const entry = observeCard(button.closest(CARD));
    if (entry?.folded) {
      entry.item.sealed = true;
      foldedByKey.delete(entry.key);
    }
  }, true);
  document.addEventListener('zhplus:feed-check:v1', e => {
    if (location.pathname !== '/' || typeof e.detail !== 'string' || e.detail.length > 200000) return;
    let packet;
    try { packet = JSON.parse(e.detail); } catch { return; }
    if (!packet || !['initial','list'].includes(packet.source) || !Array.isArray(packet.rows)) return;
    if (!packet.valid) {
      if (packet.source === 'list') counts.failures++;
      return;
    }
    // 先消化同一任务中尚未送达的 DOM 变更，避免把展开后抵达的数据算成提前命中。
    const pending = observer.takeRecords?.();
    if (pending?.length) updateCards(pending);
    const changed = new Set();
    if (packet.source === 'list') counts.responses++;
    for (const row of packet.rows) {
      if (!Array.isArray(row)) continue;
      const [key, info, paid] = row;
      if (typeof key !== 'string' || !/^(answer|article):\d{1,25}$/.test(key) ||
          ![0,1,2].includes(info) || typeof paid !== 'boolean') continue;
      if (packet.source === 'initial') counts.initial++;
      else counts.rows++;
      const prev = feed.get(key);
      const signals = {info: Math.max(prev?.info || 0, info), paid: paid || !!prev?.paid};
      if (prev?.info === signals.info && prev.paid === signals.paid) continue;
      feed.set(key, signals);
      changed.add(key);
    }
    for (const key of changed) {
      const item = cards.get(key);
      if (!item?.seenFolded || item.sealed) continue;
      const group = foldedByKey.get(key);
      if (group) {
        // observeCard 会再次核对链接与展开状态，并从 feed 读取最新提示。
        for (const ref of group) {
          const card = ref.deref();
          if (!card?.isConnected || (card.matches && !card.matches(CARD))) group.delete(ref);
          else observeCard(card);
        }
        if (!group.size) foldedByKey.delete(key);
      }
      if (!item.sealed) item.before = feed.get(key);
    }
  });

  // 专栏列表只使用可见的标题链接和正文状态，不加入首页推荐的盐选统计。
  function clearColumn(card) {
    if (!card.hasAttribute('data-zhp-column-post')) return;
    card.removeAttribute('data-zhp-column-post');
    card.querySelector(':scope > .zhp-peel[data-zhp-local]')?.remove();
    const link = card.querySelector('.ContentItem-title [data-zhp-label]');
    link?.removeAttribute('data-zhp-label');
    link?.removeAttribute('data-zhp-open');
  }
  function columnCard(card) {
    if (!card.isConnected) return;
    // 切换频道时地址可能先变，推荐流还未卸载。不要给旧帖再建一套专栏折角。
    const prior = homeTitles.get(card);
    if (prior && card.contains(prior.link) && prior.link.href === prior.href &&
        card.closest('.TopstoryItem-isRecommend')) return;
    homeTitles.delete(card);
    const link = card.querySelector('.ContentItem-title a[href]');
    const key = keyOf(card,link);
    const rich = card.querySelector('.RichContent');
    if (!key || !rich || !card.matches(COLUMN) || !card.closest('.Topstory-mainColumn,main.App-main section') ||
        card.closest('aside,.Comments-container,.CommentListModal,.hot-column-container,.Popover-content,.Modal-wrapper') ||
        card.parentElement.closest('.ContentItem,.RichText')) return clearColumn(card);
    const opened = !rich.classList.contains('is-collapsed') &&
      ![...rich.querySelectorAll('.ContentItem-more')].some(isReadMore) && !!rich.querySelector('.RichText');
    if (card.dataset.zhpColumnPost !== key) card.dataset.zhpColumnPost = key;
    paint({link,key,opened,item:{auto:sourceConfirmed(card)}});
  }
  function updateCards(changes) {
    const column=columnPath();
    if (location.pathname !== '/' && !column) return;
    const selector=column ? COLUMN+', [data-zhp-column-post]' : CARD;
    const dirty = new Set();
    for (const change of changes) {
      const el = change.target.nodeType === 1 ? change.target : change.target.parentElement;
      if (change.type === 'attributes' && change.attributeName === 'class' &&
          !el?.matches('.RichContent,.ContentItem,.TopstoryItem,.ContentItem-title a,[data-zhp-column-post],'+SOURCE)) continue;
      if (el?.closest('.Comments-container,.CommentListModal,.zhp-receipt,.zhp-peel')) continue;
      if (change.type==='childList' && change.addedNodes.length===1 && !change.removedNodes?.length &&
          change.addedNodes[0].nodeType===1 && change.addedNodes[0].matches('.zhp-peel,.zhp-receipt')) continue;
      const parent = el?.closest(selector);
      if (parent) dirty.add(parent);
      for (const node of change.addedNodes) {
        if (node.nodeType !== 1 || parent) continue;
        if (node.matches(selector)) dirty.add(node);
        else if (node.childElementCount) node.querySelectorAll(selector).forEach(card => dirty.add(card));
      }
      if (!column && el?.matches('.TopstoryItem-isRecommend')) {
        el.querySelectorAll(CARD).forEach(card => dirty.add(card));
      }
    }
    for (const card of dirty) column ? columnCard(card) : observeCard(card);
  }
  const observer = new MutationObserver(updateCards);
  let observing=false,previous='';
  function onEntry(){
    if(previous===location.pathname&&observing)return;
    if(previous!==location.pathname&&observing){
      observer.disconnect();observing=false;
      foldedByKey.clear();
      if(previous==='/'){
        for(const link of document.querySelectorAll('.TopstoryItem-isRecommend .ContentItem-title [data-zhp-label]')){
          link.removeAttribute('data-zhp-label');link.removeAttribute('data-zhp-open');
        }
      }else document.querySelectorAll('[data-zhp-column-post]').forEach(clearColumn);
    }
    previous=location.pathname;
    if(location.pathname==='/'||columnPath()){
      if(!observing)observer.observe(document, {subtree:true,childList:true,attributes:true,
        attributeFilter:['class','href','hidden','aria-hidden'],characterData:true});
      observing=true;
      if(location.pathname==='/')refresh();
      else document.querySelectorAll(COLUMN).forEach(columnCard);
    }
  }
  globalThis.addEventListener?.('popstate',onEntry);
  globalThis.addEventListener?.('pageshow',onEntry);
  globalThis.navigation?.addEventListener('currententrychange',onEntry);
  onEntry();

  function current(list) {
    // 只允许核对屏幕上唯一一篇已展开的内容。序号只在本页生效。
    return list.filter(entry => {
      if (!entry.opened) return false;
      const r = entry.card.getBoundingClientRect();
      return r.width > 0 && r.bottom > 64 && r.top < innerHeight;
    });
  }

  function summarize(list) {
    const s = {...counts, seen:0, matched:0, marked:0, paidInfo:0, field:0, paidType:0, direct:0,
      verified:0, unknown:0, late:0, automatic:0, manual:0, candidates:0,
      salt:[0,0,0], other:[0,0,0], normal:[0,0,0]};
    for (const [key, item] of cards) {
      if (!item.seenFolded) continue;
      s.seen++;
      if (item.earlySource) s.direct++;
      const signal = item.before;
      if (signal) {
        s.matched++;
        if (signal.info) s.field++;
        if (signal.info === 2) s.paidInfo++;
        if (signal.paid) s.paidType++;
        if (hint(signal)) s.marked++;
      } else if (item.sealed && feed.has(key)) s.late++;
      const kind = item.manual || (item.auto && item.everOpened ? 'salt' : '');
      if (!kind) continue;
      if (item.manual) s.manual++;
      else s.automatic++;
      if (!signal && !item.earlySource) { s.unknown++; continue; }
      s.verified++;
      s[kind][1]++;
      if (item.earlySource || hint(signal)) s[kind][0]++;
      if (signal?.info === 2) s[kind][2]++;
    }
    s.candidates = list.filter(candidate).length;
    s.home = !!document.documentElement?.hasAttribute('data-zhp-home');
    s.peels = s.home ? document.querySelectorAll('.TopstoryItem-isRecommend > .zhp-peel').length : 0;
    const visible = current(list);
    if (visible.length === 1) {
      const item = visible[0].item;
      s.current = {seq:item.seq, manual:item.manual, auto:item.auto, seenFolded:item.seenFolded,
        status:item.earlySource || hint(item.before) ? 'marked' : !item.before ? 'unknown' : 'none'};
    }
    s.multiple = visible.length > 1;
    return s;
  }
  function candidate(x) {
    return x.folded && hint(x.item.before) && !x.item.manual && !x.item.auto &&
      x.card.getClientRects().length > 0;
  }

  // 仅由扩展面板读取汇总、定位或核对。安装时不打开标签页或代替用户展开内容。
  chrome.runtime.onMessage.addListener((msg, sender, reply) => {
    if (sender.id !== chrome.runtime.id || msg?.app !== 'zhplus-check') return;
    if (location.pathname !== '/') { reply({outside:true}); return; }
    if (!['locate','verify','stats'].includes(msg.action)) return;
    const list = refresh();
    if (msg.action === 'locate') {
      const choices = list.filter(candidate);
      const next = choices.find(x=>x.item.seq > cursor) || choices[0];
      if (next) {
        cursor = next.item.seq;
        const reduced = matchMedia('(prefers-reduced-motion:reduce)').matches;
        next.card.scrollIntoView({block:'center',behavior:reduced?'instant':'smooth'});
        next.card.animate([{backgroundColor:'#fff3d9'},{backgroundColor:'transparent'}],
          {duration:1500,delay:reduced?0:320});
      }
      reply({located:!!next});
      return;
    }
    if (msg.action === 'verify') {
      const visible = current(list);
      if (visible.length !== 1 || visible[0].item.seq !== msg.seq ||
          !['salt','other','normal',''].includes(msg.kind)) {
        reply({stale:true}); return;
      }
      visible[0].item.manual = msg.kind;
      record(visible[0].item);
      for (const entry of list) if (entry.item===visible[0].item) paint(entry);
    }
    reply(summarize(list));
  });
})();
