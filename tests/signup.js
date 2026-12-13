// Simulated sign-up gate + ID review + Facebook link
const {chromium}=require('playwright');
const SP=require('path').join(__dirname,'out')+'/';
(async()=>{
const b=await chromium.launch();const p=await b.newPage({viewport:{width:1440,height:900},deviceScaleFactor:2});
const errs=[];p.on('pageerror',e=>errs.push('PE '+e.message));p.on('console',m=>{if(m.type()==='error')errs.push(m.text())});
const reqs=[];p.on('request',r=>{if(!/^(file|data|blob):/.test(r.url()))reqs.push(r.url())});
await p.goto('file://'+require('path').resolve(__dirname,'../index.html')+'#resident');await p.waitForTimeout(500);
const vis=s=>p.$eval(s,e=>!e.hidden&&e.offsetParent!==null).catch(()=>false);
const ok=(c,m)=>{if(!c){console.log('FAIL: '+m);process.exitCode=1}else console.log('ok: '+m)};
ok(await vis('#rGate'),'gate shown at start');ok(!(await vis('#rScr')),'app hidden while signed out');
const phone=p.locator('.phone.res');
await phone.screenshot({path:SP+'su1-phone.png'});
await p.fill('#suPhone','12345');await p.click('[data-act=suSend]');await p.waitForTimeout(250);
ok((await p.textContent('#suErrP')).includes('10 digits'),'bad number rejected');
await p.click('[data-act=suDemoPhone]');await p.click('[data-act=suSend]');await p.waitForTimeout(250);
ok(await vis('[data-g=otp]'),'code step');await phone.screenshot({path:SP+'su2-code.png'});
await p.fill('#suCode','000000');await p.click('[data-act=suVerify]');await p.waitForTimeout(250);
ok((await p.textContent('#suErrO')).includes('not right'),'wrong code rejected');
await p.fill('#suCode','123456');await p.press('#suCode','Enter');await p.waitForTimeout(250);
ok(await vis('[data-g=id]'),'id step');
await p.click('[data-act=suSubmit]');await p.waitForTimeout(250);
ok((await p.textContent('#suErrI')).includes('photo'),'needs photo');
await p.click('[data-act=suIdType][data-v="PhilSys ID"]');await p.click('[data-act=suPhoto]');await p.waitForTimeout(250);
await p.click('[data-act=suSubmit]');await p.waitForTimeout(250);
ok((await p.textContent('#suErrI')).includes('agree'),'needs consent');
await p.check('#suConsent');await phone.screenshot({path:SP+'su3-id.png'});
await p.click('[data-act=suSubmit]');await p.waitForTimeout(300);
ok(await vis('[data-g=wait]'),'pending review');await phone.screenshot({path:SP+'su4-pending.png'});
await p.click('#suFb [data-act=fb]');await p.waitForTimeout(300);
ok((await p.textContent('#pushRes')).includes('Facebook'),'facebook placeholder notice');
await p.click('#views [data-v=dashboard]');await p.click('[data-act=sec][data-s=ids]');await p.waitForTimeout(400);
const code=await p.evaluate(()=>[...document.querySelectorAll('#idList .pqi')].length);
ok(code>=4,'review queue has the new sign-up plus seeded ones ('+code+')');
await p.screenshot({path:SP+'su5-review.png'});
// approve the resident on screen: their request is the newest
const hid=await p.$eval('#rPick',e=>e.value);
await p.click(`[data-act=idOk][data-h="${hid}"]`);await p.waitForTimeout(300);
await p.click('#views [data-v=resident]');await p.waitForTimeout(500);
ok(await vis('#rScr')&&!(await vis('#rGate')),'approved resident gets the app');
ok(await vis('#rActs .fbc'),'facebook card on home');
await phone.screenshot({path:SP+'su6-home.png'});
// reject path on another pending household
await p.click('#views [data-v=dashboard]');await p.waitForTimeout(200);
const other=await p.$eval('#idList [data-act=idNo]',e=>e.dataset.h);
await p.click(`[data-act=idNo][data-h="${other}"]`);await p.waitForTimeout(200);
await p.click('#views [data-v=resident]');await p.selectOption('#rPick',other);await p.waitForTimeout(300);
ok((await p.textContent('#suWait')).includes('could not check'),'rejected resident asked for new photo');
// presenter step 2 re-shows sign-up, later steps auto-verify
await p.keyboard.press('p');await p.$eval('[data-act=step][data-i="1"]',e=>e.click());await p.waitForTimeout(400);
ok(await vis('#rGate'),'presenter step 2 shows sign-up');
await p.screenshot({path:SP+'su7-step2.png'});
await p.keyboard.press('p');await p.$eval('[data-act=step][data-i="2"]',e=>e.click());await p.waitForTimeout(400);
ok(await vis('#rScr'),'step 3 resident is verified');
ok(!reqs.length,'no network requests '+reqs.join(' '));
console.log(errs.join('\n')||'no errors');if(errs.length)process.exitCode=1;
await b.close();})();
