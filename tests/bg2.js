// Emulates a computer set to dark mode: Soft green, Light and White must still be light; only Dark is dark.
const {chromium}=require('playwright');const D=require('path').join(__dirname,'out')+'/';
(async()=>{const b=await chromium.launch();
for(const os of ['dark','light']){
 const ctx=await b.newContext({viewport:{width:1366,height:860},colorScheme:os});const p=await ctx.newPage();
 const errs=[];p.on('pageerror',e=>errs.push(e.message));
 await p.goto(''+'file://'+require('path').resolve(__dirname,'../index.html')+'');await p.waitForTimeout(800);
 // the artifact viewer marks <html> like this when the OS is dark
 if(os==='dark')await p.evaluate(()=>{const h=document.documentElement;h.style.colorScheme='dark';h.dataset.theme='dark'});
 const read=()=>p.evaluate(()=>{const cs=getComputedStyle(document.body),d=document.querySelector('.dash'),cap=document.querySelector('.cap');
  return `${document.documentElement.dataset.bg}: page=${cs.backgroundColor} dash=${getComputedStyle(d).backgroundColor} captionText=${getComputedStyle(cap).color}`});
 await p.keyboard.press('p');
 for(const v of ['soft','light','white','dark']){await p.click(`#bgSeg [data-b=${v}]`);await p.waitForTimeout(200);const line=await read();console.log(`OS ${os} |`,line);
  const scheme=await p.evaluate(()=>getComputedStyle(document.documentElement).colorScheme);
  if(scheme!==(v==='dark'?'dark':'light')){console.log(`FAIL: ${v} background resolved color-scheme ${scheme}`);process.exitCode=1}
  if(os==='dark'){await p.keyboard.press('Escape');await p.waitForTimeout(150);await p.screenshot({path:D+`bg2-${v}.png`});await p.keyboard.press('p')}}
 console.log(errs.join('\n')||'no errors');await ctx.close()}
await b.close()})();
