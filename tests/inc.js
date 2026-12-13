const {chromium}=require('playwright');
const D=require('path').join(__dirname,'out')+'/';
(async()=>{
const b=await chromium.launch();const p=await b.newPage({viewport:{width:1440,height:900}});
const errs=[];p.on('pageerror',e=>errs.push('PE '+e.message));p.on('console',m=>{if(m.type()==='error'&&!m.text().includes('Failed to load'))errs.push(m.text())});
await p.route('**/fonts.googleapis.com/**',r=>r.abort());
await p.goto('file://'+D+'test.html');await p.waitForTimeout(700);
const ev=f=>p.evaluate(f);const txt=s=>p.evaluate(s=>{const e=document.querySelector(s);return e?e.innerText.replace(/\s+/g,' ').slice(0,300):'(none)'},s);
console.log('seed closures:',await ev(()=>__t.S.closures.map(c=>c.id+' '+c.status+' '+c.street).join(' | ')),' dumps:',await ev(()=>__t.S.dump.map(r=>r.id+':'+r.status).join(',')));
// 1. flood ahead of HK-01
await p.keyboard.press('p');await p.$eval('[data-act=sc][data-k=flood]',e=>e.click());await p.keyboard.press('Escape');await p.waitForTimeout(500);
console.log('FLOOD:',await ev(()=>{const {S,T,CLOSED,anchor}=__t;const tr=T('HK-01'),c=S.closures[S.closures.length-1];
 // does the remaining path use a closed edge?
 const nodes=tr.path.filter(q=>q[2]>=0).map(q=>q[2]);let bad=0;for(let i=0;i+1<nodes.length;i++){for(const e of c.edges){const E=__t.C.edges[e];if((E[0]===nodes[i]&&E[1]===nodes[i+1])||(E[1]===nodes[i]&&E[0]===nodes[i+1]))bad++}}
 return `${c.id} ${c.kind} ${c.street} edges=${c.edges.length} truckStatus=${tr.status} detour=${tr.detour?Math.round(tr.detour.extra)+'m':'none'} pathUsesClosed=${bad}`}));
console.log('DRV alert:',await txt('#dAlert'));
await p.click('#views [data-v=driver]');await p.waitForTimeout(500);await p.screenshot({path:D+'i-flood.png'});
// 2. SOS from the driver app
await p.click('#sosBtn');await p.waitForTimeout(200);
await p.click('#sosList button:first-child');await p.waitForTimeout(400);
console.log('SOS truck:',await ev(()=>__t.T('HK-01').status),'| alert:',await txt('#dAlert'));
await p.click('#views [data-v=dashboard]');await p.waitForTimeout(300);
console.log('BANNER:',await txt('#dEmg'));
await p.click('#dEmg [data-act=sec]');await p.waitForTimeout(400);
await p.screenshot({path:D+'i-emg.png'});
await p.click('#emMain [data-act=emgHelp]');await p.waitForTimeout(300);
console.log('after help:',await txt('#emMain .pqi'));
const mv=await p.$('#emMain [data-act=emgMove]');console.log('move btn:',mv?await mv.innerText():'none');if(mv)await mv.click();await p.waitForTimeout(300);
console.log('after move:',await ev(()=>`HK-01 pending=${__t.pend(__t.T('HK-01')).length}`),await txt('#emMain .pqi'));
await p.click('[data-act=jump][data-m="15"]',{force:true}).catch(()=>{});
await ev(()=>{for(let i=0;i<600;i++)__t.step(.05)});await p.waitForTimeout(300);
console.log('arrived?',await ev(()=>__t.S.emg.filter(e=>e.day===3).map(e=>e.id+' '+e.status+' arrived='+!!e.arrived).join(',')));
await p.click('#emMain [data-act=emgEnd]');await p.waitForTimeout(300);
console.log('after resolve: HK-01',await ev(()=>{const t=__t.T('HK-01');return t.status+' target='+t.target}),'| banner hidden:',await ev(()=>document.querySelector('#dEmg').hidden));
// 3. CENRO closes a road by tapping the emergency map, then reopens it
const box=await (await p.$('#mEmg')).boundingBox();
// tap a spot near the middle that has no truck or label on it (those swallow the tap)
const spot=await p.evaluate(b=>{for(const [fx,fy] of [[.55,.55],[.5,.6],[.6,.5],[.45,.55],[.55,.65],[.5,.45],[.4,.6],[.6,.6]]){const x=b.x+b.width*fx,y=b.y+b.height*fy,e=document.elementFromPoint(x,y);if(e&&e.closest('#mEmg')&&!e.closest('[data-act]'))return [x,y]}return [b.x+b.width*.55,b.y+b.height*.55]},box);
await p.mouse.click(spot[0],spot[1]);await p.waitForTimeout(300);
console.log('picker:',await txt('#emSide .card:last-child'));
await p.click('#emSide [data-act=cenroClose]');await p.waitForTimeout(300);
console.log('closures now:',await ev(()=>__t.S.closures.filter(c=>c.status==='active').map(c=>c.id+' '+c.street+' by '+c.by).join(' | ')));
await p.screenshot({path:D+'i-emg2.png'});
await p.click('#emSide [data-act=reopen]');await p.waitForTimeout(300);
console.log('after reopen:',await ev(()=>__t.S.closures.map(c=>c.id+':'+c.status).join(',')),'CLOSED size',await ev(()=>__t.CLOSED.size));
// 4. resident illegal dumping report with a real uploaded photo
await p.$eval('[data-act=sc][data-k=verify]',e=>e.click()); // signed-in resident (sign-up is tested in signup.js)
await p.click('#views [data-v=resident]');await p.click('#rTabs [data-t=report]');await p.waitForTimeout(300);
await p.setInputFiles('input[data-photo=res]',require('path').join(__dirname,'dump.png'));await p.waitForTimeout(600);
console.log('photo thumbs:',await ev(()=>document.querySelectorAll('#dfPh-R canvas[data-p]').length));
const pb=await (await p.$('#mPickR')).boundingBox();await p.mouse.click(pb.x+pb.width*.7,pb.y+pb.height*.3);await p.waitForTimeout(300);
console.log('loc:',await txt('#dfLoc-R'));
await p.click('#dfKind-R button:nth-child(2)');await p.click('#dfSize-R button:nth-child(3)');
await p.fill('#dfLm-R','Behind the covered court');await p.waitForTimeout(200);
console.log('hint:',await txt('#dfHint-R'),'disabled:',await ev(()=>document.querySelector('#dfSend-R').disabled));
await p.screenshot({path:D+'i-resform.png'});
await p.click('#dfSend-R');await p.waitForTimeout(500);
console.log('mine:',await txt('#rDumps'));
// 5. dashboard dumping section: cleanup -> cleared
await p.click('#views [data-v=dashboard]');await p.click('[data-act=sec][data-s=dump]');await p.waitForTimeout(400);
console.log('dump tiles:',await txt('#duTiles'));
const newest=await ev(()=>__t.S.dump[__t.S.dump.length-1].id);
await p.click(`#dr-${newest} [data-k=inspect]`);await p.waitForTimeout(200);
await ev(()=>{for(let i=0;i<700;i++)__t.step(.05)});await p.waitForTimeout(300);
console.log('after inspect+35min:',await txt('#dr-'+newest));
await p.click(`#dr-${newest} [data-k=clean]`);await ev(()=>{for(let i=0;i<1500;i++)__t.step(.05)});await p.waitForTimeout(300);
await p.click('#duSeg [data-p=all]');await p.waitForTimeout(300);
console.log('final:',await txt('#dr-'+newest));
await p.screenshot({path:D+'i-dump.png'});
console.log('resident inbox:',await ev(()=>{const {S}=__t;return (S.inbox[S.ui.resHH]||[]).slice(0,5).map(n=>n.title).join(' | ')}));
// 6. driver dumping report via the sheet
await p.click('#views [data-v=driver]');await p.click('[data-act=nReport] >> visible=true');await p.waitForTimeout(200);await p.click('#repSheet [data-act=dDump]');await p.waitForTimeout(400);
await p.click('#dfWrapD [data-act=dfSample]');await p.click('#dfKind-D button:first-child');await p.click('#dfSize-D button:first-child');await p.waitForTimeout(200);
await p.screenshot({path:D+'i-drvform.png'});
await p.click('#dfSend-D');await p.waitForTimeout(300);
console.log('driver report:',await ev(()=>{const r=__t.S.dump[__t.S.dump.length-1];return r.id+' by '+r.who+' at '+r.street+', '+r.bname+' sheetHidden='+document.querySelector('#dfSheet').hidden}));
console.log(errs.join('\n')||'no errors');await b.close();})();
