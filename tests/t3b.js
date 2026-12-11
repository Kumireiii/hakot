const {chromium}=require('playwright');
const SP=require('path').join(__dirname,'out')+'/';
(async()=>{
const b=await chromium.launch();const p=await b.newPage({viewport:{width:1440,height:860}});
const errs=[];p.on('pageerror',e=>errs.push('PE '+e.message));p.on('console',m=>{if(m.type()==='error'&&!m.text().includes('Failed to load'))errs.push(m.text())});
await p.route('**/fonts.googleapis.com/**',r=>r.abort());
await p.goto(''+'file://'+require('path').resolve(__dirname,'../index.html')+'');await p.waitForTimeout(500);
const txt=s=>p.evaluate(s=>document.querySelector(s).innerText.replace(/\s+/g,' ').slice(0,400),s);
await p.keyboard.press('p');await p.waitForTimeout(200);
await p.screenshot({path:SP+'b0.png'});
// step 1-2
for(const i of [0,1]){await p.$eval(`[data-act=step][data-i="${i}"]`,e=>e.click());await p.waitForTimeout(300)}
await p.waitForTimeout(100);
await p.keyboard.press('Escape');
await p.waitForTimeout(3000);
await p.screenshot({path:SP+'b1.png'});
await p.keyboard.press('p');
await p.$eval('[data-act=sc][data-k=full]',e=>e.click());await p.waitForTimeout(300);
await p.$eval('[data-act=step][data-i="3"]',e=>e.click());await p.waitForTimeout(300);
await p.$eval('[data-act=step][data-i="4"]',e=>e.click());await p.waitForTimeout(400);
console.log('RES after skip:',await txt('#rActs'));
await p.keyboard.press('Escape');
await p.click('[data-act=rReport]');await p.waitForTimeout(400);
await p.click('[data-act=sec][data-s=pq]');await p.waitForTimeout(400);
await p.screenshot({path:SP+'b2.png'});
await p.evaluate(()=>{const code=document.querySelector('#rWho b').textContent;const it=[...document.querySelectorAll('#pqList .pqi')].find(e=>e.textContent.includes(code)&&e.querySelector('[data-act=approve]'));it.querySelector('[data-act=approve]').click()});await p.waitForTimeout(400);
console.log('PQ:',await txt('#pqList'));
await p.click('[data-act=sec][data-s=rsg]');await p.waitForTimeout(400);
await p.screenshot({path:SP+'b3.png'});
const dk=await p.$('[data-act=decide].pri');console.log('decide btn',!!dk);if(dk)await dk.click();
await p.waitForTimeout(500);
console.log('RSG:',await txt('#rsMain'));
console.log('DRV:',await txt('#dAlert'));
await p.selectOption('#speed','1.5');await p.waitForTimeout(15000);
console.log('PQ later:',await txt('#pqList'));
console.log('RES:',await txt('#rStatus'));
await p.click('#views [data-v=dashboard]');
for(const s of ['req','svc','zones','eval']){await p.click(`[data-act=sec][data-s=${s}]`);await p.waitForTimeout(500);await p.screenshot({path:SP+`c-${s}.png`})}
await p.click("[data-act=sec][data-s=svc]");await p.waitForTimeout(300);await p.click("[data-act=svcP][data-p=week]");await p.waitForTimeout(300);await p.screenshot({path:SP+'c-svcw.png'});
await p.selectOption('#dFilter','ld');await p.waitForTimeout(400);
await p.click('[data-act=svcP][data-p=today]');await p.waitForTimeout(400);
await p.screenshot({path:SP+'c-svc-ld.png'});
await p.click('[data-act=sec][data-s=live]');await p.waitForTimeout(400);await p.screenshot({path:SP+'c-live-ld.png'});
console.log(errs.join('\n')||'no errors');
await b.close();})();
