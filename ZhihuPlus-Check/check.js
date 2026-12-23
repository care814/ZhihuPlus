'use strict';
const session = chrome.storage.session;

// 后台只累加本次会话内的三个计数。串行更新可防止同时打开的两个标签互相覆盖。
let recording = Promise.resolve();
chrome.runtime.onMessage.addListener((msg,sender,reply)=>{
  if (msg?.app !== 'zhplus-check' || msg.action !== 'evidence' ||
      sender.id !== chrome.runtime.id || !sender.tab || sender.frameId !== 0 ||
      !/^https:\/\/www\.zhihu\.com\/(?:[?#]|$)/.test(sender.url ?? '') ||
      !['shown','missed','unknown'].includes(msg.bucket) || ![1,-1].includes(msg.delta)) return;
  recording = recording.then(async()=>{
    const {evidence={}} = await session.get('evidence');
    const next = {};
    for (const key of ['shown','missed','unknown']) {
      const count = Number.isSafeInteger(evidence[key]) ? evidence[key] : 0;
      next[key] = Math.max(0, count + (key === msg.bucket ? msg.delta : 0));
    }
    await session.set({evidence:next});
  }).then(()=>reply(true),()=>reply(false));
  return true;
});
