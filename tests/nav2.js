const {chromium}=require('playwright');const D=require('path').join(__dirname,'out')+'/';
(async()=>{const b=await chromium.launch();const p=await b.newPage({viewport:{width:1366,height:860}});
const errs=[];p.on('pageerror',e=>errs.push('PE '+e.message));p.on('console',m=>{if(m.type()==='error'&&!m.text().includes('Failed to load'))errs.push(m.text())});
await p.goto(''+'file://'+require('path').resolve(__dirname,'../index.html')+'#driver');await p.waitForTimeout(900);
const txt=s=>p.evaluate(s=>{const e=document.querySelector(s);return e?e.innerText.replace(/\s+/g,' ').slice(0,260):'(none)'},s);
// manual mode: the truck waits at the stop for a tap
await p.keyboard.press('p');await p.check('#setManual');await p.keyboard.press('Escape');
await p.selectOption('#speed','1.5');await p.click('#play');
for(let i=0;i<60;i++){await p.waitForTimeout(250);if(await p.evaluate(()=>!!document.querySelector('#nAct .narr')))break}
await p.click('#play');await p.waitForTimeout(300);
console.log('ARRIVED banner:',await txt('#nBanner'),'| act:',await txt('#nAct'));
await p.screenshot({path:D+'nav-arrive.png'});
const before=await txt('#nEta');await p.click('#nAct [data-act=dCollect]');await p.waitForTimeout(400);
console.log('after Collected:',await txt('#nBanner'),'| load chip:',await txt('#nLoad'));
// expanded sheet
await p.click('#nMoreBtn');await p.waitForTimeout(400);await p.screenshot({path:D+'nav-more.png'});
console.log('MORE:',await txt('#nMore'));
await p.click('#nMoreBtn');await p.waitForTimeout(200);
// stops + messages panels
await p.click('.nquick [data-t=stops]');await p.waitForTimeout(300);console.log('STOPS:',await txt('#dtStops'));await p.screenshot({path:D+'nav-stops.png'});
await p.click('#dtStops [data-t=route]');await p.click('.nquick [data-t=log]');await p.waitForTimeout(300);console.log('LOG:',await txt('#dtLog'));
await p.click('#dtLog [data-t=route]');await p.waitForTimeout(300);
// report grid -> flooded
await p.click('.nfab.rep');await p.waitForTimeout(300);await p.screenshot({path:D+'nav-report.png'});console.log('REPORT:',await txt('#repInfo'));
await p.click('#repSheet [data-k=Flooded]');await p.waitForTimeout(500);
console.log('after flood: detour chip:',await txt('#nDetour'),'| banner:',await txt('#nBanner'));
await p.screenshot({path:D+'nav-flood.png'});
// overview toggle
await p.click('#nViewBtn');await p.waitForTimeout(500);await p.screenshot({path:D+'nav-overview.png'});
console.log('overview follow class:',await p.evaluate(()=>document.querySelector('#mDrv').classList.contains('follow')));
await p.click('#nViewBtn');await p.waitForTimeout(300);
// SOS
await p.click('#sosBtn');await p.waitForTimeout(200);await p.click('#sosList button:first-child');await p.waitForTimeout(500);
console.log('SOS banner:',await txt('#nBanner'),'| alert:',await txt('#nAlert1'));
await p.screenshot({path:D+'nav-sos.png'});
await p.click('#nMore [data-act=emgDrvOk]');await p.waitForTimeout(300);console.log('after back on road:',await txt('#nBanner'));
// dispatch: truck full decision
await p.keyboard.press('p');await p.$eval('[data-act=sc][data-k=full]',e=>e.click());await p.keyboard.press('Escape');await p.waitForTimeout(400);
console.log('FULL alert:',await txt('#nAlert1'));
await p.screenshot({path:D+'nav-full.png'});
console.log(errs.join('\n')||'no errors');await b.close()})();
