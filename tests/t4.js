const {chromium}=require('playwright');
const SP=require('path').join(__dirname,'out')+'/';
(async()=>{
const b=await chromium.launch();
const errs=[];
for(const [w,h,name,dark] of [[720,1000,'w720',false],[400,860,'w400',false],[1366,768,'w1366d',true]]){
 const p=await b.newPage({viewport:{width:w,height:h},colorScheme:dark?'dark':'light'});
 p.on('pageerror',e=>errs.push(name+' PE '+e.message));
 await p.route('**/fonts.googleapis.com/**',r=>r.abort());
 await p.goto(''+'file://'+require('path').resolve(__dirname,'../index.html')+'');await p.waitForTimeout(700);
 const sw=await p.evaluate(()=>document.documentElement.scrollWidth);console.log(name,'scrollWidth',sw);
 await p.screenshot({path:SP+name+'.png'});
 if(name==='w400'){await p.screenshot({path:SP+name+'full.png',fullPage:true});}
 if(name==='w1366d'){await p.click('#presBtn');await p.waitForTimeout(200);await p.screenshot({path:SP+'pres.png'});await p.keyboard.press('Escape');await p.click('#views [data-v=resident]');await p.waitForTimeout(400);await p.screenshot({path:SP+'resv.png'});}
 await p.close();
}
console.log(errs.join('\n')||'no errors');await b.close();})();
