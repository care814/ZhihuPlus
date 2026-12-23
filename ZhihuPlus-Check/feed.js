// 只在知乎读取推荐响应时取样。保留原生 fetch，不介入请求、重试或网络错误。
(() => {
  'use strict';
  const channel = 'zhplus:feed-check:v1';

  function isFeed(input) {
    if (location.pathname !== '/') return false;
    try {
      const url = new URL(input instanceof Request ? input.url : input, location.href);
      return url.origin === location.origin && /^\/api\/v3\/feed\/topstory\/recommend\/?$/.test(url.pathname);
    } catch {
      return false;
    }
  }

  // 有些回答编号大于 Number.MAX_SAFE_INTEGER。没有原始数字串时宁可放弃匹配。
  function parse(text) {
    return JSON.parse(text, (k, v, context) => {
      if (k === 'id' && typeof v === 'number' && !Number.isSafeInteger(v)) return context?.source;
      return v;
    });
  }

  function collect(source, list) {
    if (location.pathname !== '/') return;
    const rows = [];
    if (Array.isArray(list)) {
      for (const row of list) {
        const t = row?.target;
        if (!t || (t.type !== 'answer' && t.type !== 'article')) continue;
        let id = t.id;
        if (!id || (typeof id === 'number' && !Number.isSafeInteger(id))) {
          const path = t.type === 'answer' ? /\/answers?\/(\d+)\b/ : /\/(?:articles?|p)\/(\d+)\b/;
          id = typeof t.url === 'string' ? t.url.match(path)?.[1] : undefined;
        }
        if (!/^\d{1,25}$/.test(String(id))) continue;
        const info = t.paid_info ?? t.paidInfo;
        const exists = Object.hasOwn(t, 'paid_info') || Object.hasOwn(t, 'paidInfo');
        // 对象有内容只表示值得核对。没有付费信息也不等于免费。
        const populated = info && typeof info === 'object' && !Array.isArray(info) && Object.keys(info).length > 0;
        const kind = t.answer_type ?? t.answerType;
        rows.push([t.type + ':' + id, populated ? 2 : exists ? 1 : 0, kind === 'paid']);
      }
    }
    // 只传递类型与编号、标记状态及一个布尔值。正文、用户资料和购买状态不进入统计。
    document.dispatchEvent(new CustomEvent(channel, {
      detail: JSON.stringify({source, valid: Array.isArray(list), rows})
    }));
  }

  function readInitial() {
    const el = document.getElementById('js-initialData');
    if (!el || location.pathname !== '/') return;
    try {
      const rec = parse(el.textContent)?.initialState?.topstory?.recommend;
      const first = rec?.serverPayloadOrigin?.data;
      const items = Array.isArray(first) && first.length ? first : rec?.items ?? first;
      collect('initial', items);
    } catch { collect('initial', null); }
  }

  function readResult(data) {
    try {
      collect('list', (typeof data === 'string' ? parse(data) : data)?.data);
    } catch { collect('list', null); }
  }

  let restore;
  function attach(){
    const methods = [];
    function observe(target, key, replacement){
      const original=target[key];
      target[key]=replacement;
      methods.push(()=>{if(target[key]===replacement)target[key]=original;});
    }
    // 只检查已经返回的同源推荐列表。text 直接复用读取结果，json 读取副本中的
    // 原始数字以保留超长回答编号。即使副本不可读，也把站点原本的结果交还给它。
    const originalText = Response.prototype.text;
    const cloned = new WeakSet();
    const failed = () => collect('list', null);
    async function sampleResponse(result,copy,ok){
      // 中途断网时两个读取分支都可能失败。立即订阅原读取和副本，
      // 只计一次失败，并让知乎继续持有自己的原始 Promise 和错误。
      if(!ok){await result;failed();return;}
      if(!copy){readResult(await result);return;}
      const text=Promise.resolve().then(()=>Reflect.apply(originalText,copy,[]));
      const [,raw]=await Promise.all([result,text]);
      readResult(raw);
    }
    for (const method of ['text','json']) {
      const read = Response.prototype[method];
      observe(Response.prototype,method,function (...args) {
        if (!(this instanceof Response) || !this.url || !isFeed(this.url) || cloned.has(this)) {
          return Reflect.apply(read,this,args);
        }
        cloned.add(this);
        let copy;
        if (this.ok && method === 'json') {
          try { copy = this.clone(); } catch { /* 原始 json 的结果仍可用 */ }
        }
        const result = Reflect.apply(read,this,args);
        sampleResponse(result,copy,this.ok).catch(failed).catch(()=>{});
        return result;
      });
    }

    const open = XMLHttpRequest.prototype.open;
    observe(XMLHttpRequest.prototype,'open',function (method, url, ...rest) {
      const result = Reflect.apply(open, this, [method, url, ...rest]);
      if (isFeed(url)) {
        this.addEventListener('loadend', function () {
          if (this.responseURL && !isFeed(this.responseURL)) return;
          if (this.status === 200 && ['', 'text', 'json'].includes(this.responseType)) {
            readResult(this.response);
          } else collect('list', null);
        }, {once: true});
      }
      return result;
    });
    return ()=>methods.forEach(undo=>undo());
  }
  function sync(){
    if(location.pathname==='/'){
      if(!restore)restore=attach();
    }else if(restore){
      restore();restore=null;
    }
  }
  sync();
  window.navigation?.addEventListener('currententrychange',sync);
  window.addEventListener('popstate',sync);
  window.addEventListener('pageshow',sync);

  if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', readInitial, {once: true});
  } else readInitial();
})();
