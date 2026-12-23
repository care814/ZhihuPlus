'use strict';
const fs = require('node:fs');
const path = require('node:path');
const pw = path.join(require('node:os').homedir(), '.cache/codex-runtimes/codex-primary-runtime/dependencies/node/node_modules/playwright');
const { chromium } = require(process.env.PLAYWRIGHT_PATH || (fs.existsSync(pw) ? pw : 'playwright'));
const local = 'C:/Program Files/Google/Chrome/Application/chrome.exe';

// Only render local fixtures. No extension loading, saved profile or external requests.
module.exports = async function offline(run) {
  const browser = await chromium.launch({
    headless:true, executablePath:process.env.TEST_BROWSER || (fs.existsSync(local) ? local : undefined),
    args:['--disable-extensions','--disable-background-networking','--disable-sync','--no-first-run']
  });
  try {
    const ctx = await browser.newContext({offline:true,locale:'zh-CN',reducedMotion:'reduce',
      viewport:{width:1408,height:1024},serviceWorkers:'block'});
    ctx.setDefaultTimeout(4000);
    const errors=[];
    ctx.on('page',page=>page.on('pageerror',e=>errors.push(e.message)));
    ctx.on('request',r=>{if (/^https?:/.test(r.url())) errors.push('Unexpected network request');});
    await run(ctx);
    if(errors.length)throw Error(errors.join('\n'));
  } finally {await browser.close();}
};
