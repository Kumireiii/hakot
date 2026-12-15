// Rating comment box, barangay "Request pickup", and the weekly report (charts, CSV, month table)
const {chromium}=require('playwright');
const SP=require('path').join(__dirname,'out')+'/';
(async()=>{
const b=await chromium.launch();const p=await b.newPage({viewport:{width:1440,height:900},deviceScaleFactor:2,acceptDownloads:true});
const errs=[];p.on('pageerror',e=>errs.push('PE '+e.message));p.on('console',m=>{if(m.type()==='error')errs.push(m.text())});
const reqs=[];p.on('request',r=>{if(!/^(file|data|blob):/.test(r.url()))reqs.push(r.url())});
await p.goto('file://'+require('path').resolve(__dirname,'out/test.html')+'#demo');await p.waitForTimeout(500);
const ok=(c,m)=>{if(!c){console.log('FAIL: '+m);process.exitCode=1}else console.log('ok: '+m)};
const vis=s=>p.$eval(s,e=>!e.hidden&&e.offsetParent!==null).catch(()=>false);

// 1. rating comment: pick a household whose stop was already collected today
const hid=await p.evaluate(()=>{const s=__t.S.trucks.flatMap(t=>t.route).find(s=>s.status==='done'&&!s.priority);return s&&s.hh});
ok(!!hid,'a collected stop exists ('+hid+')');
await p.selectOption('#rPick',hid);await p.waitForTimeout(200);
await p.$eval('[data-act=sc][data-k=verify]',e=>e.click());await p.waitForTimeout(300);
await p.click('#views [data-v=resident]');await p.waitForTimeout(300);
await p.click('[data-act=rStar][data-n="2"]');await p.waitForTimeout(250);
ok(await vis('#rNote'),'comment box under the rating');
const msg='Truck came two hours late and the bags were torn open.';
await p.click('#rNote');await p.keyboard.type(msg.slice(0,20));
await p.$eval('#play',e=>e.click());await p.waitForTimeout(900); // keep rendering while the resident types (no focus change)
await p.keyboard.type(msg.slice(20));await p.waitForTimeout(400);
ok(await p.$eval('#rNote',e=>e.value)===msg,'typed text survives screen refreshes');
ok(await p.evaluate(()=>document.activeElement.id)==='rNote','focus stays in the comment box');
await p.$eval('#play',e=>e.click());
await p.click('[data-act=rTagT][data-t=Late]');
await p.locator('.phone.res').screenshot({path:SP+'rp1-comment.png'});
await p.click('[data-act=rSubmit]');await p.waitForTimeout(300);
const last=await p.evaluate(()=>__t.S.rates[__t.S.rates.length-1]);
ok(last.note===msg&&last.stars===2,'comment saved with the rating');
ok((await p.textContent('#rStatus')).includes(msg),'resident sees their comment');

// 2. weekly report
await p.click('#views [data-v=dashboard]');await p.click('[data-act=sec][data-s=wk]');await p.waitForTimeout(400);
ok(await vis('#wkSec'),'weekly report section');
ok(await p.$$eval('#wkBody .vbc',e=>e.length)===7,'7 day columns');
ok(await p.$$eval('#wkBody .hbs .hb',e=>e.length)===10,'reason + rating bars');
const body=await p.textContent('#wkBody');
ok(body.includes('What to mobilize'),'mobilize list');ok(body.includes('Last 4 weeks'),'month table');
ok(body.includes(msg),'resident comment in the report');
await p.screenshot({path:SP+'rp2-weekly.png',fullPage:false});
await p.$eval('#wkSec',e=>e.scrollIntoView());await p.locator('#dMain').screenshot({path:SP+'rp3-weekly-full.png'});
const [dl]=await Promise.all([p.waitForEvent('download'),p.click('[data-act=wkCSV]')]);
const csv=require('fs').readFileSync(await dl.path(),'utf8');
ok(/Missed pickups/.test(csv)&&/Reason missed/.test(csv)&&csv.includes(msg),'CSV has the numbers and comments ('+dl.suggestedFilename()+')');

// 2b. per truck and driver
ok(await p.$$eval('#wkBody .lnk[data-act=wkT]',e=>e.length)===5,'by-driver table lists 5 trucks');
await p.selectOption('#wkTruck','HK-01');await p.waitForTimeout(400);
ok((await p.textContent('#wkH')).includes('HK-01')&&(await p.textContent('#wkP')).includes('Ramon'),'report filtered to one driver');
const one=await p.evaluate(()=>{const S=__t.S;return S.rates.filter(r=>r.truck==='HK-01').length});
ok((await p.textContent('#wkBody')).includes(`(${one} ratings)`),'ratings counted for that truck only ('+one+')');
await p.$eval('#wkSec',e=>e.scrollIntoView());await p.locator('#dMain').screenshot({path:SP+'rp6-driver.png'});
await p.click('#wkBody .lnk[data-t=all]');await p.waitForTimeout(300);
ok(await p.$eval('#wkTruck',e=>e.value)==='all','tap the truck again to show all');

// 3. barangay officials request a pickup
ok(!(await vis('#dReqBtn')),'no Request pickup in the CENRO view');
await p.selectOption('#dFilter','lg');await p.waitForTimeout(300);
ok(await vis('#dReqBtn'),'Request pickup in the barangay view');
const n0=await p.evaluate(()=>__t.S.reps.length);
await p.click('#dReqBtn');await p.waitForTimeout(300);
ok(await vis('#brqForm'),'request form opens in the priority queue');
const target=await p.$eval('#brqHH option:nth-child(2)',e=>e.value);
await p.selectOption('#brqHH',target);
await p.click('[data-act=brqR][data-r="Health or flood hazard"]');
await p.fill('#brqNote','Bags blocking the canal near the chapel.');
await p.$eval('#play',e=>e.click());await p.waitForTimeout(600);await p.$eval('#play',e=>e.click());
ok(await p.$eval('#brqNote',e=>e.value).then(v=>v.startsWith('Bags')),'form keeps its text while the sim runs');
await p.locator('#dMain').screenshot({path:SP+'rp4-brgy-form.png'});
await p.click('[data-act=brqSend]');await p.waitForTimeout(400);
const R=await p.evaluate(()=>__t.S.reps[__t.S.reps.length-1]);
ok(await p.evaluate(()=>__t.S.reps.length)===n0+1&&R.kind==='brgy'&&R.hh===target&&R.reason==='Health or flood hazard','request filed');
ok(!(await vis('#brqForm')),'form closes');
const first=await p.textContent('#pqList .pqi');
ok(first.includes('Barangay request')&&first.includes('flood hazard'),'request at the top of the queue');
await p.locator('#dMain').screenshot({path:SP+'rp5-brgy-queue.png'});
await p.click(`#pqList [data-act=approve][data-r="${R.id}"]`);await p.waitForTimeout(300);
ok(await p.evaluate(id=>__t.S.reps.find(r=>r.id===id).status,R.id)==='approved','CENRO can approve it');
ok(await p.evaluate(h=>(__t.S.inbox[h]||[]).some(n=>/barangay asked/i.test(n.title)),target),'household told');

ok(!errs.length,'no errors '+errs.join(' | '));ok(!reqs.length,'no network '+reqs.join(' '));
await b.close();
})();
