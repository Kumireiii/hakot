const {chromium}=require('playwright');
const SP=require('path').join(__dirname,'out')+'/';
(async()=>{
const b=await chromium.launch();const p=await b.newPage({viewport:{width:1440,height:860}});
const errs=[];p.on('pageerror',e=>errs.push('PE '+e.message));p.on('console',m=>{if(m.type()==='error'&&!m.text().includes('Failed to load'))errs.push(m.text())});
await p.route('**/fonts.googleapis.com/**',r=>r.abort());
await p.goto(''+'file://'+require('path').resolve(__dirname,'../index.html')+'#dashboard');await p.waitForTimeout(500);
const txt=s=>p.evaluate(s=>document.querySelector(s).innerText.replace(/\s+/g,' ').slice(0,300),s);
await p.click('[data-act=sec][data-s=zones]');await p.waitForTimeout(300);
await p.click('[data-act=zDay][data-z="ld-B"][data-t=mix][data-d="6"]');await p.waitForTimeout(300);
await p.click('[data-act=addZone][data-b=ld]');await p.waitForTimeout(300);
await p.selectOption('select[data-p="ld-2"]','ld-C');await p.waitForTimeout(300);
await p.click('[data-act=zDay][data-z="ld-C"][data-t=mix][data-d="4"]');await p.waitForTimeout(300);
console.log('zones ok', await p.evaluate(()=>document.querySelectorAll('.zrow').length));
// manual driver
await p.click('#presBtn');await p.check('#setManual');await p.keyboard.press('Escape');await p.click('#play');await p.waitForTimeout(6000);
console.log('drv status',await txt('#dLoad'));
await p.click('#views [data-v=driver]');await p.waitForTimeout(300);
console.log('stop:',await txt('#dStop'));
await p.selectOption('#speed','1.5');await p.waitForSelector('#nAct [data-act=dCollect]',{timeout:60000});await p.click('#nAct [data-act=dCollect]');await p.click('#nMoreBtn');await p.waitForTimeout(300);await p.waitForTimeout(400);
await p.click('[data-act=dSkip] >> visible=true');await p.waitForTimeout(200);await p.click('[data-act=skipR]');await p.waitForTimeout(300);
await p.click('[data-act=dTab][data-t=stops] >> visible=true');await p.waitForTimeout(300);await p.screenshot({path:SP+'e-drvstops.png'});
await p.click('#dtStops [data-t=route]');await p.click('[data-act=dTab][data-t=log] >> visible=true');await p.waitForTimeout(300);
await p.$eval('[data-act=sc][data-k=verify]',e=>e.click()); // signed-in resident (sign-up is tested in signup.js)
await p.click('#views [data-v=resident]');await p.waitForTimeout(200);
await p.click('[data-act=rTab][data-t=sched]');await p.waitForTimeout(300);await p.screenshot({path:SP+'e-ressched.png'});
await p.click('[data-act=rTab][data-t=inbox]');await p.waitForTimeout(300);
await p.click('#play');
// next day
await p.click('#presBtn');await p.waitForTimeout(200);await p.$eval('[data-act=sc][data-k=day]',e=>e.click());await p.waitForTimeout(400);
console.log('day:',await txt('#clkd'),await txt('#dKpis'));
await p.$eval('[data-act=sc][data-k=day]',e=>e.click());await p.waitForTimeout(300);
console.log('day:',await txt('#clkd'),await txt('#dKpis'));
await p.$eval('[data-act=jump][data-m="60"]',e=>e.click());await p.$eval('[data-act=jump][data-m="60"]',e=>e.click());await p.$eval('[data-act=jump][data-m="60"]',e=>e.click());await p.$eval('[data-act=jump][data-m="60"]',e=>e.click());await p.waitForTimeout(300);
console.log('after 4h:',await txt('#dKpis'));
await p.$eval('[data-act=sc][data-k=day]',e=>e.click());await p.$eval('[data-act=sc][data-k=day]',e=>e.click());await p.$eval('[data-act=sc][data-k=day]',e=>e.click());await p.waitForTimeout(300);
console.log('wrap:',await txt('#clkd'));
await p.$eval('[data-act=reset]',e=>e.click());await p.waitForTimeout(400);console.log('reset:',await txt('#clk'),await txt('#clkd'));
await p.keyboard.press('Escape');
await p.click('#views [data-v=dashboard]');await p.click('[data-act=sec][data-s=eval]');await p.waitForTimeout(300);
await p.screenshot({path:SP+'e-eval.png'});
console.log(errs.join('\n')||'no errors');await b.close();})();
