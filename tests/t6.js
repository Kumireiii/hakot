const {chromium}=require('playwright');
const SP=require('path').join(__dirname,'out')+'/';
(async()=>{
const b=await chromium.launch();const p=await b.newPage({viewport:{width:1440,height:860}});
const errs=[];p.on('pageerror',e=>errs.push('PE '+e.message));
await p.route('**/fonts.googleapis.com/**',r=>r.abort());
await p.goto(''+'file://'+require('path').resolve(__dirname,'../index.html')+'#driver');await p.waitForTimeout(500);
await p.click('[data-act=dTab][data-t=stops] >> visible=true');await p.waitForTimeout(300);await p.screenshot({path:SP+'f1.png'});
await p.$eval('[data-act=sc][data-k=verify]',e=>e.click()); // signed-in resident (sign-up is tested in signup.js)
await p.click('#views [data-v=resident]');await p.click('[data-act=rTab][data-t=sched]');await p.waitForTimeout(300);await p.screenshot({path:SP+'f2.png'});
console.log(errs.join('\n')||'no errors');await b.close();})();
