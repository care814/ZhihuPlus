'use strict';
const $ = selector => document.querySelector(selector);
$('#version').textContent = chrome.runtime.getManifest().version;
const labels = {salt:'盐选',other:'其他付费',normal:'普通内容'};
const choices = [...document.querySelectorAll('[data-kind]')];
let tabId, stats, busy = false;
let evidence = {};
const historyBox = $('.history');
function displayHistory(data={}) {
  const {shown=0,missed=0,unknown=0}=data;
  evidence = {shown,missed,unknown};
  const total = shown+missed+unknown;
  $('#historyTotal').textContent = total ? '核实盐选 '+total+' 次' : '暂无盐选样本';
  $('#historyNote').textContent = total ?
    '提前提示 '+shown+' 次　未提示 '+missed+' 次　缺少数据 '+unknown+' 次' :
    '照常阅读即可，展开时会自动核对盐选来源。';
  // 切换到其他站点后仍能查看汇总。
  const owner = $('main').hidden ? $('#empty') : $('main');
  if (historyBox.parentElement !== owner) owner.insertBefore(historyBox,owner.querySelector('footer'));
}

function display(s, layout=null) {
  const outside = !s || s.outside;
  const status = $('#status');
  $('main').hidden = outside;
  $('#empty').hidden = !outside;
  if (outside) {
    $('#empty .primary').textContent=layout?.section?'前往首页查看盐选线索 ↗':'打开知乎首页 ↗';
    if(layout?.section){
      status.className='ready';status.textContent='布局已启用';
      $('#emptyTitle').textContent=layout.section;
      $('#emptyText').textContent=layout.layout==='article'?'已调整专栏正文的宽度与行距。':
        [layout.nav?'左侧导航已精简':'',layout.sidebar?'点击右边缘的短线展开侧栏':''].filter(Boolean).join('。')+'。';
      if(!layout.nav&&!layout.sidebar&&layout.layout!=='article')$('#emptyText').textContent='本页使用阅读布局，保留知乎原有操作。';
      return;
    }
    status.textContent = '未连接';
    status.className = '';
    $('#emptyTitle').textContent = '先打开知乎推荐页';
    $('#emptyText').textContent = '如果已经打开了知乎，请刷新首页，再点一次扩展图标。';
    return;
  }
  stats = s;
  status.textContent = s.matched ? '已匹配推荐' : '等待匹配';
  $('#privacy').textContent = s.home ? '首页布局已启用 · 折角 '+s.peels+' 条' : '本页数据 · 刷新重置';
  status.className = s.matched ? 'ready' : 'waiting';
  for (const id of ['seen','matched','marked']) {
    $('#'+id).textContent = id === 'marked' && !s.matched ? '—' : s[id];
  }
  $('#advice').textContent = !s.seen ? '还没发现收起的帖子。请切到首页的「推荐」。' :
    s.direct ? '展开前已有 '+s.direct+' 条显示盐选来源。上方的付费线索只统计推荐数据里的标记。' :
    !s.matched ? (s.initial + s.rows ? '有推荐数据，但还没与卡片对应上。' :
    s.failures ? '推荐数据暂时无法读取，试试下滑加载下一批。' :
    '还没有可匹配的推荐数据。下滑加载下一批，暂时无法判断是否付费。') :
    s.marked ? '付费线索可能来自盐选或其他付费内容。定位只滚动页面，由你决定是否展开。' :
    '已匹配的帖子里暂时没有付费线索，仍可能有需要会员才能读完的内容。';
  $('#locate').hidden = !s.candidates;
  $('#locate').textContent = '定位下一条线索 · ' + s.candidates + ' 条待核对';
  const c = s.current;
  $('.check').hidden = !c;
  if (c) {
    $('#signal').className = c.status;
    $('#signal').textContent = {marked:'展开前有线索',none:'展开前无线索',unknown:'缺少展开前数据'}[c.status];
    for (const b of choices) b.setAttribute('aria-pressed', String(b.dataset.kind === c.manual));
    $('#guidance').textContent = c.manual ? '已手动核对。再次点选可撤销。' :
      c.auto ? '知乎的来源标签显示为盐选。可以手动更正。' :
      '按知乎显示的来源核对。无法确认时可以跳过。';
    if (c.status === 'unknown') $('#guidance').textContent += ' 这条不计入对照。';
  }
  $('#verified').textContent = s.verified ? '有效样本 ' + s.verified + ' 条' : '暂无有效样本';
  for (const kind of Object.keys(labels)) {
    const [hits,n] = s[kind], cells = $('#'+kind).querySelectorAll('td');
    cells[0].textContent = n ? hits : '—';
    cells[1].textContent = n;
  }
  $('#note').textContent = s.multiple ? '屏幕上展开了多篇，请只保留一篇在视野内再核对。' :
    s.unknown ? '另有 ' + s.unknown + ' 条缺少展开前数据，未纳入对照。' :
    !c ? '照常点「阅读全文」，再打开此面板核对来源。' :
    '只有展开前已匹配推荐数据的帖子才计入对照。';
}

function report(s) {
  return [
    '知乎+ 盐选检测 v'+chrome.runtime.getManifest().version+' · 本页汇总',
    '收起的帖子 '+s.seen+'，展开前匹配 '+s.matched+'，有付费线索 '+s.marked,
    '初始条目 '+s.initial+'，推荐响应 '+s.responses+' 次，响应条目 '+s.rows+'，读取失败 '+s.failures+' 次',
    '匹配中有 paid_info 字段 '+s.field+'，非空对象 '+s.paidInfo+'，answer_type 为 paid '+s.paidType,
    '展开前已有明确盐选来源 '+(s.direct||0)+' 条',
    '展开后才匹配 '+s.late+'，有来源但缺少提前数据 '+s.unknown,
    '核对来源：组件 '+s.automatic+'，手动 '+s.manual+'。可对照 '+s.verified+' 条',
    ...Object.entries(labels).map(([k,name])=>name+'已核对 '+s[k][1]+'，提前有线索 '+s[k][0]+'，其中 paid_info 非空 '+s[k][2]),
    '本次会话核实盐选：提前提示 '+evidence.shown+' 次，未提示 '+evidence.missed+' 次，缺少数据 '+evidence.unknown+' 次',
    '仅代表本次样本。缺少数据的帖子不计入来源对照。'
  ].join('\n');
}
async function request(action, fields={}) {
  return chrome.tabs.sendMessage(tabId,{app:'zhplus-check',action,...fields},{frameId:0});
}
async function update() {
  if (busy || !tabId) return;
  busy = true;
  try {
    const live = await request('stats').catch(()=>null);
    const {evidence:daily} = await chrome.storage.session.get('evidence');
    if (live && !live.outside) display(live);
    else {
      const layout=await chrome.tabs.sendMessage(tabId,{app:'zhplus-layout'},{frameId:0}).catch(()=>null);
      display(null,layout);
    }
    displayHistory(daily);
  } catch { display(null); }
  finally { busy = false; }
}
for (const b of choices) b.addEventListener('click',async () => {
  if (busy || !stats?.current) return;
  const cur = stats.current;
  busy = true;
  try {
    const result = await request('verify',{seq:cur.seq,kind:cur.manual===b.dataset.kind?'':b.dataset.kind});
    if (result.stale) {
      display(await request('stats'));
      $('#note').textContent='正在阅读的帖子已变化，请重新核对。';
    } else display(result);
  } catch { display(null); }
  finally { busy = false; }
});
$('#locate').onclick = async () => {
  try {
    const result = await request('locate');
    if (result?.located) window.close();
    else await update();
  } catch { display(null); }
};
$('#copy').onclick = async () => {
  if (!stats) return;
  const text = report(stats);
  try {
    await navigator.clipboard.writeText(text);
    $('#copy').textContent='已复制';
    setTimeout(()=>$('#copy').textContent='复制统计',1800);
  } catch {
    const box=$('#manualCopy');
    box.hidden=false;
    box.value=text;
    box.focus();
    box.select();
    $('#privacy').textContent='按 Ctrl+C 复制下方统计';
  }
};
(async () => {
  try {
    const [tab] = await chrome.tabs.query({active:true,currentWindow:true});
    tabId=tab.id;
    await update();
    setInterval(update,1500);
  } catch { display(null); }
})();
