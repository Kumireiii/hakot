{
'use strict';
/* ================= helpers ================= */
const $=(s,r=document)=>r.querySelector(s);
const $$=(s,r=document)=>[...r.querySelectorAll(s)];
let SEED=26121;
const rnd=()=>(SEED=SEED*16807%2147483647)/2147483647;
const rr=(a,b)=>a+(b-a)*rnd();
const ri=(a,b)=>Math.floor(rr(a,b+1));
const pick=a=>a[Math.floor(rnd()*a.length)];
const esc=s=>String(s??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
const sum=(a,f=x=>x)=>a.reduce((s,x)=>s+f(x),0);
const fmtT=m=>{m=Math.round(m);const h=Math.floor(m/60)%24,n=((m%60)+60)%60;return `${h%12||12}:${String(n).padStart(2,'0')} ${h<12?'AM':'PM'}`};
const fmtD=m=>{m=Math.max(0,Math.round(m));return m<60?m+' min':Math.floor(m/60)+' h '+(m%60)+' min'};
const kg=v=>Math.round(v).toLocaleString('en-US')+' kg';
const pc=v=>Math.round(v*100)+'%';
/* hx('#id').innerHTML=html: like $('#id').innerHTML=html, but skips the DOM rebuild (and the style, layout and paint it
   causes) when the markup is the same as last time. Still rebuilds if focus is inside, so focus behaves as before. */
const hx=s=>{const el=$(s);return {set innerHTML(h){if(el._h===h&&!el.contains(document.activeElement))return;el.innerHTML=h;el._h=h}}};
const ic=(n,c='')=>`<svg class="i ${c}" aria-hidden="true"><use href="#i-${n}"/></svg>`;
const DAYS=['Mon','Tue','Wed','Thu','Fri','Sat','Sun'];
const DAYL=['Monday','Tuesday','Wednesday','Thursday','Friday','Saturday','Sunday'];
/* One waste stream for now: San Pedro trucks collect mixed household garbage (no segregation yet). */
const TY={mix:'Garbage'};
const TYK=['mix'];
const chip=t=>'';
const pickupTag='<span class="wt mix">Garbage pickup</span>';
const stepper=steps=>`<ol class="stp">${steps.map(([l,on])=>`<li class="${on?'on':''}">${esc(l)}</li>`).join('')}</ol>`;
const stars=n=>`<span class="stars" aria-label="${n} of 5 stars">${[1,2,3,4,5].map(i=>i>Math.round(n)?ic('star','off'):ic('star','f')).join('')}</span>`;
const DOC=new Map(); // dateOf is called every ~70 ms for the clock; toLocaleDateString is slow, so remember each answer
const dateOf=d=>{const k=7*(S.wk||0)+d;let s=DOC.get(k);if(s===undefined){const x=new Date(2026,11,7+k);s=x.toLocaleDateString('en-US',{weekday:'short',month:'short',day:'numeric'});DOC.set(k,s)}return s};

/* ================= city data: real OpenStreetMap geometry, made-up operations ================= */
const C=CITY;
const NX=C.nodes;
const nx=i=>NX[2*i],ny=i=>NX[2*i+1];
const SPEED=250,COLLECT=1.2,UNLOAD=8;
const SKIPR=['No bin out','Road blocked / no access','Unsafe to collect','Gate locked / bin not reachable'];
const BR=[
 {id:'p2',name:'Pacita 2',hue:'#ffd27a',q:.96,rb:4.4,z:{A:{mix:[0,3]},B:{mix:[0,3]}}},
 {id:'sv',name:'San Vicente',hue:'#bfe063',q:.95,rb:4.3,z:{A:{mix:[0,3]},B:{mix:[1,4]}}},
 {id:'ld',name:'Landayan',hue:'#9fdcc4',q:.9,rb:3.9,z:{A:{mix:[0,3]},B:{mix:[1,4]}}},
 {id:'lg',name:'Langgam',hue:'#ffbd8f',q:.86,rb:3.4,z:{A:{mix:[0,3]},B:{mix:[2,5]}}},
 {id:'p1',name:'Pacita 1',hue:'#b7d6f0',q:.93,rb:4.1,z:{A:{mix:[0,3]},B:{mix:[0,3]}}},
 {id:'sa',name:'San Antonio',hue:'#d7eeb0',q:.97,rb:4.5,z:{A:{mix:[0,3]},B:{mix:[0,3]}}},
];
const TRK=[
 {id:'HK-01',driver:'Ramon Alcaraz',cap:1000,type:'mix',home:['sa'],load0:700,dep:420},
 {id:'HK-02',driver:'Edgar Villamor',cap:1500,type:'mix',home:['sv','ld'],load0:520,dep:423},
 {id:'HK-03',driver:'Jun Pacheco',cap:1500,type:'mix',home:['p2'],load0:880,dep:426},
 {id:'HK-04',driver:'Rolando Tuazon',cap:1200,type:'mix',home:['p1'],load0:260,dep:429},
 {id:'HK-05',driver:'Ben Matias',cap:1200,type:'mix',home:['lg'],load0:410,dep:432},
];
const TSL={depot:'At depot',moving:'En route',collecting:'Collecting',waiting:'At stop',toMRF:'Heading to MRF',unloading:'Unloading at MRF',returning:'Returning to depot',done:'Route complete',holding:'Full, holding',emergency:'Emergency, stopped'};
const PRESSW={'ld-2':7,'p1-3':4,'sa-1':2,'lg-2':2.5};
const START=440;

const S={ui:{view:'demo',resTab:'home',drvTab:'route',sec:'live',filter:'all',sel:null,reqP:'today',svcP:'today',evP:'week',rate:{stars:0,tags:[],note:''},steps:{},played:false}};
const H=id=>S.Hm[id],Bg=id=>S.Bm[id],Pk=id=>S.Pm[id],St=id=>S.Sm[id],T=id=>S.trucks.find(t=>t.id===id);
const zoneOf=h=>S.zones.find(z=>z.id===Pk(h.purok).zone);
const winEnd=s=>{const h=H(s.hh);return zoneOf(h).win[1]};
const allToday=()=>S.trucks.flatMap(t=>t.route);
const pend=tr=>tr.route.filter(s=>s.status==='pending');
const nextStop=tr=>tr.route.find(s=>s.status==='pending');
const sNode=s=>H(s.hh).node;
const hn=h=>`Household ${h.code}`;
const addr=h=>h.stn;
const busy=tr=>['collecting','waiting'].includes(tr.status);
const openDec=tr=>S.decs.find(d=>d.truck===tr.id&&d.status==='open');
const bump=()=>{S.ver++};

/* road graph + A* routing on real streets */
const ADJ=Array.from({length:NX.length/2},()=>[]);
C.edges.forEach((e,i)=>{ADJ[e[0]].push(i);ADJ[e[1]].push(i)});
const CLOSED=new Set(); // edges closed by flooding, roadworks or obstructions: routing avoids them
function edgePts(ei,from){
 const e=C.edges[ei],to=e[0]===from?e[1]:e[0],mid=[];
 for(let i=0;i<e[5].length;i+=2)mid.push([e[5][i],e[5][i+1],-1]);
 if(e[0]!==from)mid.reverse();
 mid.push([nx(to),ny(to),to]);return mid;
}
function hpush(h,x){h.push(x);let i=h.length-1;while(i){const p=(i-1)>>1;if(h[p][0]<=h[i][0])break;[h[p],h[i]]=[h[i],h[p]];i=p}}
function hpop(h){const top=h[0],last=h.pop();if(h.length){h[0]=last;let i=0;for(;;){const l=2*i+1,r=l+1;let m=i;if(l<h.length&&h[l][0]<h[m][0])m=l;if(r<h.length&&h[r][0]<h[m][0])m=r;if(m===i)break;[h[m],h[i]]=[h[i],h[m]];i=m}}return top}
const RC=new Map();
function route(a,b){
 if(a===b)return {len:0,pts:[]};
 const key=a*1e5+b;let r=RC.get(key);if(r)return r;
 const n=ADJ.length,g=new Float64Array(n).fill(Infinity),prev=new Int32Array(n).fill(-1),pe=new Int32Array(n).fill(-1),done=new Uint8Array(n);
 const hd=i=>Math.hypot(nx(i)-nx(b),ny(i)-ny(b));
 const heap=[[hd(a),a]];g[a]=0;
 while(heap.length){
  const u=hpop(heap)[1];if(done[u])continue;done[u]=1;if(u===b)break;
  for(const ei of ADJ[u]){if(CLOSED.has(ei))continue;const e=C.edges[ei],v=e[0]===u?e[1]:e[0],nd=g[u]+e[2]*(e[3]===3?1.2:1);if(nd<g[v]){g[v]=nd;prev[v]=u;pe[v]=ei;hpush(heap,[nd+hd(v),v])}}
 }
 if(!isFinite(g[b]))r={len:Infinity,pts:[],blocked:true};
 else{const ch=[];let v=b;while(v!==a){ch.push([pe[v],prev[v]]);v=prev[v]}ch.reverse();
  const pts=[];let len=0;for(const [ei,f] of ch){pts.push(...edgePts(ei,f));len+=C.edges[ei][2]}r={len,pts}}
 RC.set(key,r);return r;
}
const dist=(a,b)=>route(a,b).len;
// nodes reachable from `a` over open roads (route(a,b).blocked is true exactly when seen[b] is 0)
function reachFrom(a){const seen=new Uint8Array(ADJ.length),q=[a];seen[a]=1;
 while(q.length){const u=q.pop();for(const ei of ADJ[u]){if(CLOSED.has(ei))continue;const e=C.edges[ei],v=e[0]===u?e[1]:e[0];if(!seen[v]){seen[v]=1;q.push(v)}}}
 return seen;
}

function build(){
 S.brgys=[];S.hh=[];S.puroks=[];S.zones=[];S.streets=[];
 for(const b of BR){
  const o=C.brgys.find(x=>x.id===b.id);
  S.brgys.push({...o,...b,osm:o.name});
  const npk=Math.max(...C.hh.filter(x=>x.b===b.id).map(x=>x.pk));
  for(let i=1;i<=npk;i++)S.puroks.push({id:`${b.id}-${i}`,name:'Purok '+i,brgy:b.id,zone:b.id+'-'+(i>1?'B':'A')});
  ['A','B'].forEach(L=>S.zones.push({id:b.id+'-'+L,brgy:b.id,name:'Zone '+L,sch:{mix:[...b.z[L].mix]},win:[360,660]}));
 }
 C.hh.forEach((x,i)=>{const size=ri(3,7);S.hh.push({id:'H'+(i+1),code:x.code,brgy:x.b,purok:`${x.b}-${x.pk}`,street:`${x.b}|${x.st}`,stn:x.st,node:x.n,x:nx(x.n),y:ny(x.n),size,
  w:{mix:[size*3,size*6]}})});
 for(const h of S.hh)if(!S.streets.some(s=>s.id===h.street)){
  const edges=(C.streets[h.brgy]||{})[h.stn]||[];let lab=null;
  if(edges.length){const e=C.edges[edges.reduce((a,b)=>C.edges[b][2]>C.edges[a][2]?b:a)];const x0=nx(e[0]),y0=ny(e[0]),x1=nx(e[1]),y1=ny(e[1]);let a=Math.atan2(y1-y0,x1-x0)*180/Math.PI;if(a>90)a-=180;if(a<-90)a+=180;lab={x:(x0+x1)/2,y:(y0+y1)/2,a}}
  S.streets.push({id:h.street,name:h.stn,brgy:h.brgy,edges,lab});
 }
 S.Hm=Object.fromEntries(S.hh.map(h=>[h.id,h]));S.Bm=Object.fromEntries(S.brgys.map(b=>[b.id,b]));
 S.Pm=Object.fromEntries(S.puroks.map(p=>[p.id,p]));S.Sm=Object.fromEntries(S.streets.map(s=>[s.id,s]));
}
function mkStop(h,t,tid,d,extra={}){const [a,b]=h.w[t];return {id:'S'+(++S.sn),hh:h.id,brgy:h.brgy,purok:h.purok,street:h.street,type:t,truck:tid,status:'pending',est:Math.round(rr(a,b)*10)/10,day:d,...extra}}
function ownerTruck(t,bid){return S.trucks.find(o=>o.type===t&&o.home.includes(bid))}
function genRoutes(d){
 S.trucks.forEach(tr=>Object.assign(tr,{route:[],status:'depot',x:nx(C.depot),y:ny(C.depot),node:C.depot,path:[],cur:null,target:null,dest:null,mustUnload:false,noDec:false,timer:0,trips:0,odo:0,
  load:d===3&&!S.advanced?tr.load0:Math.round(tr.load0*rr(.55,.95))}));
 for(const tr of S.trucks){
  let pos=C.depot;
  for(const bid of tr.home){
   if(ownerTruck(tr.type,bid)!==tr)continue;
   const zs=S.zones.filter(z=>z.brgy===bid&&z.sch[tr.type].includes(d)).map(z=>z.id);
   if(!zs.length)continue;
   const rest=S.hh.filter(h=>h.brgy===bid&&zs.includes(Pk(h.purok).zone));
   while(rest.length){let bi=0,bd=Infinity;rest.forEach((h,i)=>{const q=Math.hypot(h.x-nx(pos),h.y-ny(pos));if(q<bd){bd=q;bi=i}});const h=rest.splice(bi,1)[0];tr.route.push(mkStop(h,tr.type,tr.id,d));pos=h.node}
  }
 }
}

/* ================= history (Mon–Wed, made up) ================= */
function weightedPurok(){
 const w=S.puroks.map(p=>PRESSW[p.id]||1),tot=sum(w);let r=rnd()*tot;
 for(let i=0;i<w.length;i++){r-=w[i];if(r<=0)return S.puroks[i]}return S.puroks[0];
}
function addPress(h,t,d){S.press.push({hh:h.id,brgy:h.brgy,purok:h.purok,t,day:d})}
function seedHistory(){
 for(let d=0;d<S.day;d++){
  for(const h of S.hh){
   const z=zoneOf(h),b=Bg(h.brgy);
   for(const t of TYK) if(z.sch[t].includes(d)){
    const st=mkStop(h,t,ownerTruck(t,h.brgy).id,d);
    if(rnd()>b.q){st.status='skipped';st.reason=pick(SKIPR.slice(0,4));st.t=ri(430,600)}
    else{st.status='done';st.t=rnd()<b.q+.03?ri(425,640):ri(665,720);st.w=st.est}
    S.past.push(st);
    if(st.status==='skipped'&&rnd()<.75){
     const rt=Math.round(rr(35,105)*(b.q<.9?1.7:1)),t0=st.t+ri(8,40);
     S.reps.push({id:'R-'+(2001+S.reps.length),hh:h.id,brgy:h.brgy,t:t0,day:d,status:'resolved',stop:st.id,type:t,reason:st.reason,drv:T(st.truck).driver,truckWas:st.truck,truck:st.truck,at:t0+12,done:t0+rt,rt,note:'Bin was out on time'});
     st.recovered=true;st.reported=true;
    }
    if(rnd()<.24)autoRate(h,st,true);
   }
  }
  const n=ri(15,22);for(let i=0;i<n;i++){const p=weightedPurok(),c=S.hh.filter(h=>h.purok===p.id);addPress(pick(c),ri(300,1200),d)}
 }
 const n=ri(9,12);for(let i=0;i<n;i++){const p=weightedPurok(),c=S.hh.filter(h=>h.purok===p.id);addPress(pick(c),ri(300,START-5),S.day)}
}

/* ================= routing & movement ================= */
function anchor(tr){const i=tr.path.findIndex(p=>p[2]>=0);return i<0?{n:tr.node,i:-1}:{n:tr.path[i][2],i}}
const nodeOf=tr=>anchor(tr).n;
function pathLen(tr,upto=Infinity){let L=0,x=tr.x,y=tr.y;for(let i=0;i<tr.path.length&&i<=upto;i++){const p=tr.path[i];L+=Math.hypot(p[0]-x,p[1]-y);x=p[0];y=p[1]}return L}
function go(tr,dest,target,status){
 const a=anchor(tr),pre=a.i<0?[]:tr.path.slice(0,a.i+1);
 const r=route(a.n,dest);
 tr.path=pre.concat(r.blocked?[[nx(dest),ny(dest),dest]]:r.pts);tr.dest=dest;tr.target=target;tr.status=status;
 if(!tr.path.length)arrive(tr);
}
function moveAlong(tr,d){
 while(d>0&&tr.path.length){
  const [px,py,pn]=tr.path[0],dx=px-tr.x,dy=py-tr.y,L=Math.hypot(dx,dy);
  if(L<=d){tr.x=px;tr.y=py;d-=L;tr.odo+=L;tr.path.shift();if(pn>=0)tr.node=pn}
  else{tr.x+=dx/L*d;tr.y+=dy/L*d;tr.odo+=d;d=0}
 }
 return !tr.path.length;
}
function arrive(tr){
 tr.detour=null;tr.node=tr.dest;tr.x=nx(tr.dest);tr.y=ny(tr.dest);
 if(tr.target==='stop'){tr.status='collecting';tr.timer=COLLECT}
 else if(tr.target==='mrf'){tr.status='unloading';tr.timer=UNLOAD;tr.unl=tr.load;log(`${tr.id} unloading ${kg(tr.load)} at the City MRF`,'truck')}
 else{tr.status='done';log(`${tr.id} back at the depot`,'truck')}
 bump();
}
function planNext(tr){
 if(tr.mustUnload){go(tr,C.mrf,'mrf','toMRF');return}
 let st=nextStop(tr);
 while(st&&route(nodeOf(tr),sNode(st)).blocked){
  const h=H(st.hh);skip(tr,st,'Road blocked / no access',true,true);
  notifyDrv(tr.id,'alert','Stop skipped: no open road',`${hn(h)} on ${h.stn} cannot be reached while nearby roads are closed. The resident and CENRO were told.`);
  st=nextStop(tr);
 }
 if(st){
  if(tr.load>=tr.cap*(tr.noDec?1:.97)){tr.noDec=false;if(!openDec(tr))makeDecision(tr);tr.status='holding';const a=anchor(tr);tr.path=a.i<0?[]:tr.path.slice(0,a.i+1);bump();return}
  tr.cur=st.id;go(tr,sNode(st),'stop','moving');return;
 }
 if(tr.load>tr.cap*.05&&tr.status!=='unloading'){go(tr,C.mrf,'mrf','toMRF');return}
 go(tr,C.depot,'depot','returning');
}
function stepTruck(tr,dt){
 switch(tr.status){
  case 'depot': if(S.t>=tr.dep&&nextStop(tr)){log(`${tr.id} left the depot (${pend(tr).length} stops)`,'truck');planNext(tr)}break;
  case 'moving':case 'toMRF':case 'returning': if(moveAlong(tr,SPEED*dt))arrive(tr);break;
  case 'holding': if(tr.path.length)moveAlong(tr,SPEED*dt);break;
  case 'collecting': tr.timer-=dt;if(tr.timer<=0)finishStop(tr);break;
  case 'unloading': tr.timer-=dt;tr.load=Math.max(0,tr.unl*tr.timer/UNLOAD);
   if(tr.timer<=0){tr.load=0;tr.trips++;tr.mustUnload=false;tr.noDec=false;log(`${tr.id} unloaded at the MRF, load reset to 0 kg`,'truck');planNext(tr);bump()}break;
 }
}
function finishStop(tr){
 const st=tr.route.find(s=>s.id===tr.cur&&s.status==='pending');
 if(!st){planNext(tr);return}
 if(S.set.manual&&tr.id===S.ui.drvTruck){tr.status='waiting';bump();return}
 const feat=st.hh===S.ui.resHH,b=Bg(st.brgy);
 if(st.forceSkip)return skip(tr,st,st.forceSkip,true);
 if(S.set.random&&!feat&&!st.priority&&rnd()<(1-b.q)*.8)return skip(tr,st,pick(SKIPR.slice(0,4)),true);
 collect(tr,st);
}
function snap(tr,st){const n=sNode(st);tr.x=nx(n);tr.y=ny(n);tr.node=n;tr.path=[];tr.cur=st.id}
function collect(tr,st){
 snap(tr,st);
 const w=Math.round(st.est*rr(.86,1.14)*10)/10,h=H(st.hh);
 tr.load+=w;Object.assign(st,{status:'done',t:S.t,w});h.binFull=false;
 notifyRes(h.id,'check','Garbage collected',`Garbage collected at ${fmtT(S.t)}. ${w} kg recorded by ${tr.id}'s weight sensor.`);
 if(st.reportId){
  const R=S.reps.find(r=>r.id===st.reportId);
  if(R){R.status='resolved';R.done=S.t;R.rt=S.t-R.t;const o=allToday().find(s=>s.id===R.stop);if(o)o.recovered=true;
   log(`${R.id} resolved: ${hn(h)} collected by ${tr.id}, ${fmtD(R.rt)} after the report`,'pq',h.brgy)}
 }
 log(`${tr.id} collected ${w} kg at ${hn(h)}, ${Bg(h.brgy).name}`,'stop',h.brgy);
 if(S.set.random&&h.id!==S.ui.resHH&&rnd()<.28&&!S.silent)S.later.push({t:S.t+rr(3,20),fn:'rate',hh:h.id,st:st.id});
 checkCap(tr);planNext(tr);bump();
}
function skip(tr,st,reason,auto,passed){
 if(!passed)snap(tr,st);
 const h=H(st.hh);Object.assign(st,{status:'skipped',t:S.t,reason});
 notifyRes(h.id,'x','Pickup skipped',`${tr.id} skipped your stop at ${fmtT(S.t)}. Driver's reason: "${reason}". If that's wrong, tap Report missed pickup.`);
 log(`${tr.id} skipped ${hn(h)}, ${Bg(h.brgy).name}: ${reason}`,'skip',h.brgy);
 if(auto&&S.set.random&&h.id!==S.ui.resHH&&rnd()<.6)S.later.push({t:S.t+rr(4,14),fn:'report',hh:h.id});
 if(auto&&S.set.random&&h.id!==S.ui.resHH&&rnd()<.5)S.later.push({t:S.t+rr(15,35),fn:'rate',hh:h.id,st:st.id});
 if(!passed)planNext(tr);
 bump();
}
function checkCap(tr){
 if(openDec(tr)||tr.mustUnload||tr.noDec)return;
 const ps=pend(tr);if(!ps.length)return;
 const est=sum(ps,s=>s.est),r=tr.load/tr.cap;
 if(r>=.9||(r>=.8&&tr.load+est>tr.cap*.98))makeDecision(tr);
}

/* ================= truck-full decisions ================= */
function decStops(tr){return pend(tr).filter(s=>!(s.id===tr.cur&&busy(tr)))}
function cands(tr,need,from){
 return S.trucks.filter(o=>o!==tr&&o.type===tr.type&&o.status!=='emergency').map(o=>{
  const rem=sum(pend(o),s=>s.est),sp=o.cap-o.load-rem,d=dist(nodeOf(o),from);
  const br=[...new Set(o.route.map(s=>s.brgy))].map(b=>Bg(b).name);
  return {to:o.id,spare:sp,rem,dist:d,min:d/SPEED,brgys:br,fits:sp>=need,after:(o.load+rem+need)/o.cap};
 }).filter(c=>isFinite(c.dist)).sort((a,b)=>(b.fits-a.fits)||(a.dist-b.dist));
}
function decOptions(tr){
 const ps=decStops(tr),est=sum(ps,s=>s.est);
 let room=tr.cap*.97-tr.load,keep=0;for(const s of ps){if(s.est>room)break;room-=s.est;keep++}
 const tail=ps.slice(keep),tailEst=sum(tail,s=>s.est),first=ps[0]?sNode(ps[0]):nodeOf(tr);
 const opts=[];
 if(keep>0&&tail.length){const c=cands(tr,tailEst,sNode(tail[0])).find(c=>c.fits);if(c)opts.push({...c,key:'split:'+c.to,kind:'split',keep,move:tail.length,moveEst:tailEst})}
 for(const c of cands(tr,est,first))opts.push({...c,key:'handoff:'+c.to,kind:'handoff',keep:0,move:ps.length,moveEst:est});
 const mrfMin=(dist(nodeOf(tr),C.mrf)+dist(C.mrf,first))/SPEED+UNLOAD;
 opts.push({key:'unload',kind:'unload',min:mrfMin,move:0,keep:ps.length});
 let use=opts;
 if(tr.status==='emergency'){use=opts.filter(o=>o.kind==='handoff');if(!use.length)use=opts}
 const rec=(use.find(o=>o.kind==='split')||use.find(o=>o.kind==='handoff'&&o.fits)||use[0]||use[use.length-1]).key;
 return {ps,est,keep,tail,tailEst,opts:use,rec,sos:tr.status==='emergency'};
}
function makeDecision(tr){
 const o=decOptions(tr);
 const D={id:'D-'+(301+S.decs.length),truck:tr.id,t:S.t,day:S.day,load:tr.load,cap:tr.cap,est:o.est,n:o.ps.length,stops:o.ps.map(s=>s.id),status:'open',brgys:[...new Set(o.ps.map(s=>s.brgy))]};
 S.decs.push(D);
 notifyDrv(tr.id,'scale','Near capacity',`Load at ${pc(tr.load/tr.cap)}. ${o.ps.length} stops left (about ${kg(o.est)}). Dispatch is deciding; keep collecting for now.`);
 log(`${tr.id} at ${pc(tr.load/tr.cap)}: ${o.ps.length} stops left (about ${kg(o.est)}) against ${kg(tr.cap-tr.load)} of room. Reassignment needed.`,'dec',D.brgys[0]);
 toast(`${tr.id} is near capacity. Reassignment decision needed.`,'rsg');
 if(S.set.auto)applyDecision(D,o.rec,true);
 bump();
}
function applyDecision(D,key,auto){
 if(D.status!=='open')return;
 const tr=T(D.truck),O=decOptions(tr),o=O.opts.find(x=>x.key===key)||O.opts.find(x=>x.key===O.rec);
 D.status='approved';D.choice=o;D.at=S.t;D.auto=!!auto;
 if(o.kind==='split'||o.kind==='handoff'){
  const B=T(o.to),mv=o.kind==='split'?O.tail:O.ps;
  tr.route=tr.route.filter(s=>!mv.includes(s));
  mv.forEach(s=>{s.truck=B.id;s.from=tr.id;B.route.push(s);notifyRes(s.hh,'swap','Pickup reassigned',`${tr.id} is nearly full, so your pickup moved to ${B.id} (driver ${B.driver}). Your arrival estimate is updated.`)});
  D.moved=mv.length;
  if(o.kind==='split'){tr.noDec=true;notifyDrv(tr.id,'swap','Dispatch decision',`Finish your next ${pend(tr).length} stops. The last ${mv.length} went to ${B.id}. Then unload at the City MRF.`)}
  else{tr.mustUnload=true;notifyDrv(tr.id,'swap','Dispatch decision',`${mv.length} stops handed to ${B.id}. Proceed to the City MRF to unload.`)}
  notifyDrv(B.id,'route','Stops added',`${mv.length} stops from ${tr.id} were added to the end of your route.`);
  if(['done','returning'].includes(B.status)||(B.status==='depot'&&S.t>=B.dep))planNext(B);
  log(`${D.id}${auto?' (auto)':''}: ${mv.length} stops moved from ${tr.id} to ${B.id}${o.kind==='split'?`; ${tr.id} finishes ${pend(tr).length} that still fit`:`; ${tr.id} to the MRF`}`,'dec');
 }else{
  tr.mustUnload=true;
  notifyDrv(tr.id,'mrf','Dispatch decision','Unload at the City MRF now, then return to finish your route.');
  O.ps.forEach(s=>notifyRes(s.hh,'clock','Short delay',`${tr.id} is unloading at the MRF first. Your new arrival estimate is in the app.`));
  log(`${D.id}${auto?' (auto)':''}: ${tr.id} unloads at the MRF, then finishes its route`,'dec');
 }
 if(['moving','holding'].includes(tr.status))planNext(tr);
 bump();
}

/* ================= reports, presses, ratings ================= */
function stopsOf(hid){return allToday().filter(s=>s.hh===hid)}
function curStop(hid){
 const l=stopsOf(hid);
 return l.find(s=>s.priority&&s.status==='pending')||l.find(s=>s.status==='pending')||l.filter(s=>s.t!=null).sort((a,b)=>a.t-b.t).pop()||null;
}
function canReport(hid){const l=stopsOf(hid).filter(s=>!s.priority);return l.find(s=>(s.status==='skipped'||(s.status==='pending'&&S.t>winEnd(s)))&&!s.reported)}
function fileReport(hid,note){
 const h=H(hid),st=canReport(hid);if(!st)return;
 const R={id:'R-'+(2001+S.reps.length),hh:hid,brgy:h.brgy,t:S.t,day:S.day,status:'pending',stop:st.id,type:st.type,reason:st.reason||'Not reached in pickup window',drv:T(st.truck)?.driver,truckWas:st.truck,note};
 st.reported=R.id;S.reps.push(R);
 notifyRes(hid,'flag','Report received',`${R.id} went to Barangay ${Bg(h.brgy).name} and CENRO. You'll be told when a truck is assigned.`);
 log(`${R.id}: missed pickup reported by ${hn(h)}, ${Bg(h.brgy).name}`,'pq',h.brgy);
 toast(`New missed-pickup report from ${Bg(h.brgy).name}`,'pq');
 bump();
}
/* Barangay officials can ask CENRO for a pickup themselves (e.g. a resident with no phone, a pile-up, a hazard). */
const BRQR=['Resident has no phone or app','Garbage piling up at a spot','Repeated missed pickups','Health or flood hazard','Clean-up drive or event'];
function fileBrgyReq(hid,reason,note){
 const h=H(hid),B=Bg(h.brgy);
 const R={id:'R-'+(2001+S.reps.length),kind:'brgy',hh:hid,brgy:h.brgy,t:S.t,day:S.day,status:'pending',type:'mix',reason,note};
 S.reps.push(R);
 notifyRes(hid,'flag','Your barangay asked for a pickup',`${R.id}: Barangay ${B.name} officials asked CENRO to send a truck to your area. You'll be told when one is assigned.`);
 log(`${R.id}: pickup requested by Barangay ${B.name} officials for ${hn(h)}`,'pq',h.brgy);
 toast(`Barangay ${B.name} officials requested a pickup`,'pq');
 bump();return R;
}
function brqFormHTML(bid){
 const B=Bg(bid),ps=S.puroks.filter(p=>p.brgy===bid);
 return `<div class="card brq"><div class="row"><h3 style="margin:0">${ic('truck')}Request a pickup · Barangay ${esc(B.name)}</h3><span class="sp"></span><span class="tag">Simulated</span></div>
  <p class="sm mut">For when barangay officials need to step in themselves. The request goes to the top of CENRO's priority queue, and the household is told.</p>
  <label class="sm stack" style="gap:4px"><b>Where</b><select class="inp" id="brqHH" aria-label="Household or nearest household">${ps.map(p=>`<optgroup label="${esc(p.name)}">${S.hh.filter(h=>h.purok===p.id).map(h=>`<option value="${h.id}">${hn(h)} · ${esc(h.stn)}</option>`).join('')}</optgroup>`).join('')}</select></label>
  <div class="sm"><b>Why</b></div>
  <div class="chips" id="brqR">${BRQR.map((r,i)=>`<button data-act="brqR" data-r="${esc(r)}" class="${i===0?'on':''}" aria-pressed="${i===0}">${esc(r)}</button>`).join('')}</div>
  <textarea class="inp" id="brqNote" rows="2" maxlength="300" placeholder="Details for CENRO (optional), e.g. elderly resident, bags at the corner since Monday" aria-label="Details for CENRO"></textarea>
  <div class="row"><button class="btn pri" data-act="brqSend">${ic('check')}Send request to CENRO</button><button class="btn" data-act="brqClose">Cancel</button></div></div>`;
}
function suggest(R){
 const h=H(R.hh),p=h.node;
 return S.trucks.filter(o=>o.type===R.type&&o.status!=='emergency').map(o=>{
  const rem=sum(pend(o),s=>s.est),sp=o.cap-o.load-rem,d=dist(nodeOf(o),p);
  const pen=(['toMRF','unloading','holding'].includes(o.status)?2500:0)+(sp<20?4000:0);
  return {id:o.id,d,min:d/SPEED,spare:sp,score:d+pen,status:o.status};
 }).filter(c=>isFinite(c.d)).sort((a,b)=>a.score-b.score);
}
function approveReport(R,tid){
 if(!['pending','escalated'].includes(R.status))return;
 const tr=T(tid),h=H(R.hh);
 const st=mkStop(h,R.type,tid,S.day,{priority:true,reportId:R.id});
 const i=tr.route.findIndex(s=>s.status==='pending'&&!(s.id===tr.cur&&busy(tr)));
 if(i<0)tr.route.push(st);else tr.route.splice(i,0,st);
 Object.assign(R,{status:'approved',truck:tid,at:S.t,pstop:st.id});
 notifyRes(R.hh,'truck',R.kind==='brgy'?'Pickup on the way':'Report approved',`${tid} (driver ${tr.driver}) is coming ${R.kind==='brgy'?'for':'back for'} your garbage. Track it on Home.`);
 notifyDrv(tid,'flag','Priority stop added',`${hn(h)}, ${addr(h)}, ${Bg(h.brgy).name}. ${R.kind==='brgy'?'Barangay request':'Missed-pickup report'} ${R.id}.`);
 log(`${R.id} approved: priority stop inserted at the front of ${tid}'s route`,'pq',h.brgy);
 if(tr.status==='moving'||['done','returning'].includes(tr.status)||(tr.status==='depot'&&S.t>=tr.dep))planNext(tr);
 bump();
}
function escalate(R){
 R.status='escalated';R.esc=S.t;
 notifyRes(R.hh,'up','Report escalated',`${R.id} was escalated to the CENRO supervisor for faster action.`);
 log(`${R.id} escalated to CENRO`,'pq',R.brgy);bump();
}
function press(hid,auto){
 const h=H(hid);addPress(h,S.t,S.day);h.binFull=true;
 const st=stopsOf(hid).find(s=>s.status==='pending');if(st)st.binFull=true;
 if(!auto){
  notifyRes(hid,'bin','Bin-full request sent',st?`Your barangay and ${st.truck}'s driver can see it. Your pickup is still on for today.`:'Your barangay can see it on the request map. It helps decide how often your zone gets pickups.');
  log(`Bin-full press: ${hn(h)}, ${Pk(h.purok).name}, ${Bg(h.brgy).name}`,'req',h.brgy);
 }
 bump();
}
const POS=['On time','Courteous crew','Clean pickup'],NEG=['Late','Missed my bin','Spilled waste','Rude crew'];
/* sample resident comments for simulated ratings (no names, no addresses) */
const NOTE_POS=['Thank you, kuya! Very fast today.','Crew was polite and swept up after.','On time again. Salamat po!','Truck came right inside our window.'];
const NOTE_NEG=['Truck came almost two hours late; dogs tore the bags open.','Some garbage fell on the road and was left there.','Truck passed our street without stopping.','Crew was in a hurry and left two bags behind.'];
const NOTE_SKIP=['Our bin was out by 6 AM. Please come back.','The gate was open; not sure why we were skipped.','The road was clear this morning, not blocked.','Third skip this month on our street.'];
function rate(hid,stars,tags,st,note=''){
 const h=H(hid);
 S.rates.push({hh:hid,brgy:h.brgy,stars,tags,note,t:S.t,day:S.day,status:st?.status,reason:st?.reason,truck:st?.truck,drv:st?T(st.truck)?.driver:null});
 if(st)st.rated=true;bump();
}
function autoRate(h,st,hist){
 const b=Bg(h.brgy);let s;
 if(st.status==='skipped')s=Math.max(1,Math.min(3,Math.round(rr(.8,3.2)-(b.q<.9?.5:0))));
 else s=Math.max(2,Math.min(5,Math.round(b.rb+rr(-1.1,.9))));
 const tags=s>=4?[pick(POS)]:[pick(NEG)];
 // comment picked from a hash, not rnd(), so the seeded simulation stays the same
 const hk=[...(h.id+st.id)].reduce((a,c)=>(a*31+c.charCodeAt(0))>>>0,7),pool=st.status==='skipped'?NOTE_SKIP:s>=4?NOTE_POS:NOTE_NEG;
 const note=hk%5<2?pool[(hk>>>3)%pool.length]:'';
 const r={hh:h.id,brgy:h.brgy,stars:s,tags,note,t:hist?st.t+ri(10,90):S.t,day:st.day,status:st.status,reason:st.reason,truck:st.truck,drv:T(st.truck)?.driver};
 S.rates.push(r);st.rated=true;
}

/* ================= notifications & log ================= */
function notifyRes(hid,icon,title,body){
 (S.inbox[hid]??=[]).unshift({t:S.t,icon,title,body});
 if(hid===S.ui.resHH&&!S.silent){S.ui.rUnread=(S.ui.rUnread||0)+1;showPush('Res',icon,title,body)}
}
function notifyDrv(tid,icon,title,body){
 (S.dinbox[tid]??=[]).unshift({t:S.t,icon,title,body});
 if(tid===S.ui.drvTruck&&!S.silent){S.ui.dUnread=(S.ui.dUnread||0)+1;showPush('Drv',icon,title,body)}
}
const pushT={};
function showPush(w,icon,title,body){
 const el=$('#push'+w);
 if(w==='Drv'){const host=S.ui.drvTab==='route'?$('.ntop'):$('.phone.drv .screen');if(el.parentNode!==host)host.appendChild(el)}
 el.innerHTML=`<div class="pi">${ic(icon)}</div><div><b>${esc(title)}</b><span class="pbt">${esc(body)}</span></div>`;
 el.classList.add('on');clearTimeout(pushT[w]);pushT[w]=setTimeout(()=>el.classList.remove('on'),4800);
}
function toast(msg,sec,urgent){
 if(S.silent)return;
 const b=document.createElement('button');b.className='toast'+(urgent?' urgent':'');b.title=msg;b.innerHTML=ic('alert')+`<span>${esc(msg)}</span><u>${['demo','dashboard'].includes(S.ui.view)?'View':'Open in dashboard'}</u>`;
 b.onclick=()=>{S.ui.sec=sec;if(S.ui.view!=='demo')setView('dashboard');bump();b.remove()};
 $('#toasts').prepend(b);setTimeout(()=>b.remove(),urgent?7000:5000);
 while($('#toasts').children.length>1)$('#toasts').lastChild.remove();
}
function log(msg,kind,brgy){S.log.unshift({t:S.t,day:S.day,msg,kind,brgy});if(S.log.length>250)S.log.pop()}

/* ================= simulation loop ================= */
function randomEvents(dt){
 if(!S.set.random)return;
 if(rnd()<.13*dt){const p=weightedPurok(),c=S.hh.filter(h=>h.purok===p.id&&h.id!==S.ui.resHH);if(c.length)press(pick(c).id,true)}
 if(rnd()<.006*dt){const h=pick(S.hh.filter(x=>x.id!==S.ui.resHH));let n=h.node;for(let i=0;i<ri(2,6);i++){const es=ADJ[n];const e=C.edges[es[Math.floor(rnd()*es.length)]];n=e[0]===n?e[1]:e[0]}
  addDump({by:'res',who:hn(h),hh:h.id,node:n,landmark:pick(['Vacant lot','Beside the creek','Corner near the waiting shed','Behind the covered court','Along the drainage canal']),note:'',kind:pick(DKIND.slice(0,4)),size:pick(['Small','Medium','Medium','Large']),photos:[{s:ri(0,2)}]})}
}
function runLater(){
 for(const L of S.later.filter(l=>l.t<=S.t)){
  S.later.splice(S.later.indexOf(L),1);
  if(L.fn==='report'&&canReport(L.hh))fileReport(L.hh,pick(['Bin was out by 6 AM','Truck passed without stopping','Bin was out at the gate']));
  if(L.fn==='rate'){const st=allToday().find(s=>s.id===L.st);if(st&&!st.rated)autoRate(H(L.hh),st)}
 }
}
function step(dt){
 S.t+=dt;
 for(const tr of S.trucks)stepTruck(tr,dt);
 runLater();randomEvents(dt);incidentTimers();
}

/* ================= incidents: road closures, emergencies, illegal dumping ================= */
const ABS=()=>((S.wk||0)*7+S.day)*1440+S.t;
const nm=ei=>C.names[C.edges[ei][4]]||'';
const km=m=>m>=1000?(m/1000).toFixed(1)+' km':Math.round(m/10)*10+' m';
function streetOf(n){for(const ei of ADJ[n]){const s=nm(ei);if(s)return s}return 'an unnamed road'}
const RINGS=C.brgys.map(b=>b.d.split('M').filter(Boolean).map(r=>r.replace(/Z/g,'').split('L').map(p=>p.trim().split(/\s+/).map(Number))));
// bounding box of each barangay's rings: a point outside it cannot be inside any ring, so brgyAt can skip the ring test
const RBB=RINGS.map(rs=>{let a=Infinity,b=Infinity,c=-Infinity,d=-Infinity;for(const r of rs)for(const [x,y] of r){if(x<a)a=x;if(y<b)b=y;if(x>c)c=x;if(y>d)d=y}return [a,b,c,d]});
function inRing(x,y,r){let c=false;for(let i=0,j=r.length-1;i<r.length;j=i++){const [xi,yi]=r[i],[xj,yj]=r[j];if((yi>y)!==(yj>y)&&x<(xj-xi)*(y-yi)/(yj-yi)+xi)c=!c}return c}
function brgyAt(x,y){
 for(let i=0;i<C.brgys.length;i++){const q=RBB[i];if(x<q[0]||x>q[2]||y<q[1]||y>q[3])continue;let c=false;for(const r of RINGS[i])if(inRing(x,y,r))c=!c;
  if(c){const b=C.brgys[i],f=BR.find(z=>z.id===b.id);return {id:b.id,name:f?f.name:b.name}}}
 return {id:null,name:'San Pedro'};
}
function nearestNode(x,y){let b=0,bd=Infinity;for(let i=0;i<ADJ.length;i++){if(!ADJ[i].length)continue;const d=(nx(i)-x)**2+(ny(i)-y)**2;if(d<bd){bd=d;b=i}}return b}
function segD(px,py,x0,y0,x1,y1){const dx=x1-x0,dy=y1-y0,L=dx*dx+dy*dy,t=L?Math.max(0,Math.min(1,((px-x0)*dx+(py-y0)*dy)/L)):0;return Math.hypot(px-x0-t*dx,py-y0-t*dy)}
function edgeD(ei,x,y){const e=C.edges[ei],p=[nx(e[0]),ny(e[0])];for(let i=0;i<e[5].length;i+=2)p.push(e[5][i],e[5][i+1]);p.push(nx(e[1]),ny(e[1]));let d=Infinity;for(let i=0;i+3<p.length;i+=2)d=Math.min(d,segD(x,y,p[i],p[i+1],p[i+2],p[i+3]));return d}
function nearestEdge(x,y){const n=nearestNode(x,y),seen=new Set();let best=-1,bd=Infinity;
 for(const a of [n,...ADJ[n].map(ei=>{const e=C.edges[ei];return e[0]===n?e[1]:e[0]})])for(const ei of ADJ[a]){if(seen.has(ei))continue;seen.add(ei);const d=edgeD(ei,x,y);if(d<bd){bd=d;best=ei}}
 return best;
}
function edgeMid(ei){const e=C.edges[ei],p=e[5];if(p.length>=2){const i=Math.floor(p.length/4)*2;return [p[i],p[i+1]]}return [(nx(e[0])+nx(e[1]))/2,(ny(e[0])+ny(e[1]))/2]}
function placeOf(n){const b=brgyAt(nx(n),ny(n));return {street:streetOf(n),brgy:b.id,bname:b.name}}
const where=p=>`${p.street}, ${p.bname}`;
function withSeed(seed,fn){const keep=SEED;SEED=seed;try{return fn()}finally{SEED=keep}}

/* ---- road closures and alternative routes ---- */
const RKIND=['Flooded','Road closed / construction','Accident or obstruction','Too narrow for the truck'];
function syncClosed(){CLOSED.clear();for(const c of S.closures)if(c.status==='active')c.edges.forEach(e=>CLOSED.add(e));RC.clear()}
function edgeBetween(a,b){for(const ei of ADJ[a]){const e=C.edges[ei];if((e[0]===a&&e[1]===b)||(e[1]===a&&e[0]===b))return ei}return -1}
function nodeSeq(pts,start){const s=[start];for(const p of pts)if(p[2]>=0&&p[2]!==s[s.length-1])s.push(p[2]);return s}
function planDest(tr){if(tr.status==='emergency')return null;if(tr.path.length)return tr.dest;if(tr.mustUnload)return C.mrf;const st=nextStop(tr);return st?sNode(st):null}
function planPts(tr){if(tr.path.length)return tr.path;const d=planDest(tr);return d==null?[]:route(tr.node,d).pts}
function planLen(tr){const d=planDest(tr);if(d==null)return 0;if(!tr.path.length&&route(tr.node,d).blocked)return Infinity;let L=0,x=tr.x,y=tr.y;for(const q of planPts(tr)){L+=Math.hypot(q[0]-x,q[1]-y);x=q[0];y=q[1]}return L}
function aheadSeq(tr){const a=anchor(tr);return tr.path.length?nodeSeq(tr.path.slice(a.i+1),a.n):nodeSeq(planPts(tr),tr.node)}
function edgesFrom(seq,i0){
 const out=[];let len=0,name=null;
 for(let i=i0;i+1<seq.length;i++){const ei=edgeBetween(seq[i],seq[i+1]);if(ei<0)break;const n=nm(ei);
  if(len>=320||(out.length&&len>=150&&(n!==name||len>=260)))break;
  out.push(ei);len+=C.edges[ei][2];if(!name&&n)name=n}
 return out;
}
function edgesAhead(tr,safe){
 const seq=aheadSeq(tr);
 if(seq.length<2){const ei=ADJ[tr.node].find(e=>nm(e))??ADJ[tr.node][0];return ei==null?[]:[ei]}
 if(!safe)return edgesFrom(seq,0);
 const dest=planDest(tr);
 for(let i=0;i+1<seq.length&&i<12;i++){const es=edgesFrom(seq,i);if(!es.length)continue;
  es.forEach(e=>CLOSED.add(e));RC.clear();const seen=reachFrom(seq[0]),ok=(dest==null||!!seen[dest])&&!!seen[C.depot]&&pend(tr).every(s=>!!seen[sNode(s)]);es.forEach(e=>CLOSED.delete(e));RC.clear();syncClosed();
  if(ok)return es}
 return edgesFrom(seq,0);
}
function addClosure(edges,kind,by,trId){
 edges=edges.filter(e=>!CLOSED.has(e));if(!edges.length)return null;
 const [mx,my]=edgeMid(edges[Math.floor(edges.length/2)]),b=brgyAt(mx,my),street=edges.map(nm).find(Boolean)||'an unnamed road';
 const before=S.trucks.map(t=>({t,len:planLen(t),pts:planPts(t).map(p=>[p[0],p[1]])}));
 const c={id:'RC-'+(S.idc.rc++),edges,kind,street,brgy:b.id,bname:b.name,x:mx,y:my,t:S.t,day:S.day,abs:ABS(),by,truck:trId,status:'active'};
 S.closures.push(c);syncClosed();
 log(`${c.id}: ${kind.toLowerCase()} on ${street}, ${b.name}, reported by ${by}. Trucks reroute around it.`,'road',b.id);
 if(!S.silent)toast(`${kind}: ${street}, ${b.name}. Trucks are rerouted.`,'emg');
 reroute(before,c);bump();return c;
}
function reroute(before,c){
 for(const {t:tr,len,pts} of before){
  if(tr.status==='emergency')continue;
  if(['moving','toMRF','returning'].includes(tr.status)){
   const a=anchor(tr);
   if(tr.target==='stop'&&route(a.n,tr.dest).blocked){planNext(tr);continue}
   go(tr,tr.dest,tr.target,tr.status);
  }
  if(!c)continue;
  const nl=planLen(tr);
  if(pts.length&&isFinite(nl)&&isFinite(len)&&nl>len+5){
   tr.detour={cl:c.id,extra:nl-len,old:[[tr.x,tr.y],...pts],street:c.street,kind:c.kind,t:S.t};
   notifyDrv(tr.id,'route','Alternative route',`${c.kind} on ${c.street}. Your new route avoids it: +${km(nl-len)}, about +${Math.max(1,Math.round((nl-len)/SPEED))} min.`);
   log(`${tr.id} rerouted around ${c.street}: +${km(nl-len)}`,'road',c.brgy);
  }
 }
}
function reopenRoad(c){
 if(c.status!=='active')return;
 c.status='cleared';c.done=S.t;syncClosed();
 S.trucks.forEach(tr=>{if(tr.detour?.cl===c.id)tr.detour=null});
 reroute(S.trucks.map(t=>({t,len:0,pts:[]})),null);
 S.trucks.filter(t=>pend(t).length||busy(t)).forEach(t=>notifyDrv(t.id,'check','Road reopened',`${c.street}, ${c.bname} is open again. Routes use it from now on.`));
 log(`${c.id}: ${c.street}, ${c.bname} reopened by CENRO`,'road',c.brgy);bump();
}
function closeAhead(tr,kind,safe){
 const es=edgesAhead(tr,safe);
 return addClosure(es,kind,`${tr.id} driver`,tr.id);
}

/* ---- truck emergencies ---- */
const EMK=[["Truck breakdown / won't start",'mech'],['Flat tire','mech'],['Hydraulic or compactor failure','mech'],['Road accident / collision','resp'],['Crew injury or medical emergency','resp'],['Fire or overheating','resp'],['Other emergency','mech']];
const openEmg=tr=>S.emg.find(e=>e.truck===tr.id&&['open','help'].includes(e.status));
function raiseEmg(tr,kind){
 if(openEmg(tr))return openEmg(tr);
 const n=nodeOf(tr),p=placeOf(n),ps=pend(tr);
 const E={id:'EM-'+(S.idc.em++),truck:tr.id,driver:tr.driver,kind,resp:(EMK.find(k=>k[0]===kind)||[0,'mech'])[1],t:S.t,day:S.day,abs:ABS(),x:tr.x,y:tr.y,...p,load:tr.load,left:ps.length,status:'open',prev:tr.status};
 S.emg.push(E);tr.emgId=E.id;tr.status='emergency';
 notifyDrv(tr.id,'alert','Emergency sent',`CENRO was alerted with your GPS location (${where(E)}). Stay with the truck if it is safe. Help will be confirmed here.`);
 log(`${E.id} EMERGENCY: ${tr.id} (${tr.driver}) reported "${kind}" on ${where(E)}`,'emg',p.brgy);
 toast(`EMERGENCY: ${tr.id} reported ${kind.toLowerCase()} on ${where(E)}`,'emg',true);
 ps.forEach(s=>notifyRes(s.hh,'clock','Pickup delayed',`${tr.id} stopped because of an emergency. CENRO is arranging help or another truck. Your arrival estimate will update here.`));
 bump();return E;
}
function emgHelp(E){
 if(E.status!=='open')return;
 E.status='help';E.helpAt=S.t;E.helpEta=ABS()+ri(12,22);E.helpLabel=E.resp==='resp'?'City DRRMO responders':'CENRO mechanic and service vehicle';
 notifyDrv(E.truck,'truck','Help is on the way',`${E.helpLabel}, arriving about ${fmtT(S.t+E.helpEta-ABS())}.`);
 log(`${E.id}: ${E.helpLabel} dispatched to ${E.truck}`,'emg',E.brgy);bump();
}
function emgMoveOpts(E){const tr=T(E.truck),ps=pend(tr);if(!ps.length)return [];return cands(tr,sum(ps,s=>s.est),nodeOf(tr)).filter(c=>c.fits)}
function emgMove(E,to){
 const tr=T(E.truck),B=T(to),mv=pend(tr);if(!mv.length||!B)return;
 tr.route=tr.route.filter(s=>!mv.includes(s));
 mv.forEach(s=>{s.truck=B.id;s.from=tr.id;B.route.push(s);notifyRes(s.hh,'swap','Pickup reassigned',`${tr.id} is out of service, so your pickup moved to ${B.id} (driver ${B.driver}). Your arrival estimate is updated.`)});
 tr.cur=null;E.moved=(E.moved||0)+mv.length;E.to=B.id;
 notifyDrv(B.id,'route','Stops added',`${mv.length} stops from ${tr.id} (out of service) were added to the end of your route.`);
 notifyDrv(tr.id,'swap','Stops reassigned',`CENRO moved your ${mv.length} remaining stops to ${B.id}.`);
 if(['done','returning'].includes(B.status)||(B.status==='depot'&&S.t>=B.dep))planNext(B);
 const D0=openDec(tr);if(D0){D0.status='moot';D0.note=`Stops moved to ${B.id} after ${E.id}`}
 log(`${E.id}: ${mv.length} stops moved from ${tr.id} to ${B.id}`,'emg');bump();
}
function emgEnd(E,how){
 if(!['open','help'].includes(E.status))return;
 const tr=T(E.truck);E.status=how==='cancel'?'cancelled':'resolved';E.done=S.t;E.by=how;E.rt=ABS()-E.abs;
 if(tr&&tr.emgId===E.id){
  tr.emgId=null;const prev=E.prev,keep=tr.route.some(s=>s.id===tr.cur&&s.status==='pending');
  tr.status=prev;
  if(['collecting','waiting','moving'].includes(prev)&&!keep){tr.status='moving';tr.path=tr.path.slice(0,anchor(tr).i+1);planNext(tr)}
  else if(prev==='holding')planNext(tr);
  else if(prev==='depot'&&S.t>=tr.dep&&nextStop(tr))planNext(tr);
 }
 const msg={cancel:'You cancelled the alert. Resume your route.',driver:'You marked the emergency resolved. Resume your route.',cenro:'CENRO closed the emergency. Resume your route.'}[how];
 notifyDrv(E.truck,'check',how==='cancel'?'Alert cancelled':'Back on the road',msg);
 log(`${E.id}: ${E.truck} ${how==='cancel'?'cancelled the alert (sent by mistake)':'is back on the road'}${how==='cenro'?' (closed by CENRO)':''}`,'emg',E.brgy);bump();
}

/* ---- illegal dumping ---- */
const DKIND=['Household garbage bags','Construction debris','Bulky items / furniture','Mixed or unknown','Other'];
const DSIZE=[['Small','a few bags',25],['Medium','a pile',120],['Large','a truckload',600]];
const PH=new Map();let phN=0;
const newDF=()=>({photos:[],kind:null,size:null,node:null,center:null,err:''});
function addDump(o){
 const p=placeOf(o.node);
 const R={id:'ID-'+(S.idc.id++),...o,...p,x:nx(o.node),y:ny(o.node),t:o.t??S.t,day:o.day??S.day,abs:o.abs??ABS(),status:'new'};
 S.dump.push(R);
 if(o.hist)return R;
 const to=`CENRO${BR.some(b=>b.id===R.brgy)?' and Barangay '+R.bname:''}`;
 dumpNotify(R,'camera','Dumping report sent',`Report ${R.id} went to ${to}. You'll get updates here.`);
 log(`${R.id}: illegal dumping reported at ${where(R)} by ${o.who}`,'dump',R.brgy);
 toast(`Illegal dumping reported: ${where(R)}`,'dump');bump();return R;
}
function dumpNotify(R,icon,title,body){if(R.hh)notifyRes(R.hh,icon,title,body);if(R.truck)notifyDrv(R.truck,icon,title,body)}
function dumpInspect(R){if(R.status!=='new')return;R.status='inspect';R.inspEta=ABS()+ri(15,30);dumpNotify(R,'users','Inspector assigned',`A CENRO inspector is going to ${where(R)} to check report ${R.id}.`);log(`${R.id}: inspector sent to ${where(R)}`,'dump',R.brgy)}
function dumpCleanup(R){if(!['new','inspect'].includes(R.status))return;R.status='cleanup';R.crewEta=ABS()+ri(35,70);dumpNotify(R,'truck','Cleanup scheduled',`A cleanup crew is on the way to ${where(R)} (report ${R.id}).`);log(`${R.id}: cleanup crew sent to ${where(R)}`,'dump',R.brgy)}
function dumpClear(R){if(R.status==='cleared')return;R.status='cleared';R.kgs=Math.round((DSIZE.find(s=>s[0]===R.size)||DSIZE[1])[2]*rr(.7,1.3));R.done=S.t;R.rt=ABS()-R.abs;dumpNotify(R,'check','Dump site cleared',`Report ${R.id}: the site at ${where(R)} was cleared, ${kg(R.kgs)} removed. Thank you for reporting.`);log(`${R.id}: site cleared, ${kg(R.kgs)} removed`,'dump',R.brgy)}
function dumpDismiss(R){R.status='dismissed';R.done=S.t;dumpNotify(R,'x','Report closed',`CENRO reviewed report ${R.id} and closed it (duplicate, or not illegal dumping).`);log(`${R.id}: closed after review`,'dump',R.brgy)}
function dumpRefer(R){R.referred=true;dumpNotify(R,'users','Referred to barangay',`Report ${R.id} was referred to Barangay ${R.bname} for ordinance enforcement.`);log(`${R.id}: referred to Barangay ${R.bname} for enforcement`,'dump',R.brgy)}
function incidentTimers(){
 const now=ABS();
 for(const E of S.emg)if(E.status==='help'&&!E.arrived&&now>=E.helpEta){E.arrived=true;notifyDrv(E.truck,'check','Help has arrived',`${E.helpLabel} reached ${E.truck}.`);log(`${E.id}: ${E.helpLabel} arrived at ${E.truck}`,'emg',E.brgy);bump()}
 for(const R of S.dump){
  if(R.status==='inspect'&&!R.verified&&now>=R.inspEta){R.verified=true;dumpNotify(R,'check','Dump site verified',`The inspector confirmed the dump site in report ${R.id}. Cleanup is next.`);log(`${R.id}: inspector verified the dump site`,'dump',R.brgy);bump()}
  if(R.status==='cleanup'&&now>=R.crewEta){dumpClear(R);bump()}
 }
}
async function addPhotos(ctx,files){
 const F=S.ui.df[ctx];F.err='';F.touched=true;
 for(const f of [...files].slice(0,Math.max(0,3-F.photos.length))){
  try{let b;try{b=await createImageBitmap(f,{resizeWidth:640,resizeQuality:'medium'})}catch(e){b=await createImageBitmap(f)}
   const k='p'+(++phN);PH.set(k,b);F.photos.push({k})}
  catch(e){F.err='That file could not be opened as a photo. Try a JPG or PNG.'}
 }
 bump();
}
function paintPhotos(){
 for(const c of $$('canvas[data-ph]')){
  if(c.dataset.p===c.dataset.ph)continue;const b=PH.get(c.dataset.ph);if(!b)continue;
  const g=c.getContext('2d'),W=c.width,Hh=c.height,s=Math.max(W/b.width,Hh/b.height);
  g.drawImage(b,(W-b.width*s)/2,(Hh-b.height*s)/2,b.width*s,b.height*s);c.dataset.p=c.dataset.ph;
 }
}
function samplePhoto(v){
 const piles=[
  `<ellipse cx="62" cy="92" rx="20" ry="13" fill="#1f2a24"/><ellipse cx="88" cy="96" rx="22" ry="14" fill="#2b3a31"/><ellipse cx="76" cy="80" rx="17" ry="12" fill="#18201b"/><ellipse cx="108" cy="90" rx="14" ry="10" fill="#3a4b40"/><path d="M50 82l6-9 5 8M84 70l5-8 5 9" stroke="#0e1410" stroke-width="2" fill="none"/><rect x="40" y="98" width="12" height="7" fill="#d34a3a" transform="rotate(-18 46 101)"/><rect x="118" y="99" width="10" height="6" fill="#e8c34a"/><circle cx="100" cy="104" r="3" fill="#f2f2f2"/>`,
  `<path d="M40 104l14-22 16 8 12-14 18 12 14-6 16 22z" fill="#8d8a84"/><rect x="58" y="84" width="22" height="10" fill="#b7473a" transform="rotate(-12 69 89)"/><rect x="88" y="80" width="26" height="9" fill="#c25443" transform="rotate(8 101 84)"/><rect x="70" y="96" width="18" height="8" fill="#a9a49b"/><path d="M104 74l10 26M110 72l-2 30" stroke="#6b4a2b" stroke-width="3"/><circle cx="52" cy="100" r="4" fill="#cfcac0"/><circle cx="126" cy="101" r="5" fill="#bdb7ac"/>`,
  `<rect x="44" y="74" width="52" height="22" rx="5" fill="#7a5a43"/><rect x="40" y="66" width="12" height="30" rx="4" fill="#6a4d39"/><rect x="88" y="66" width="12" height="30" rx="4" fill="#6a4d39"/><rect x="100" y="78" width="40" height="12" rx="3" fill="#e5dccb" transform="rotate(-14 120 84)"/><path d="M104 84h30" stroke="#b9ad97" stroke-width="2" transform="rotate(-14 120 84)"/><ellipse cx="36" cy="100" rx="9" ry="6" fill="#222"/><ellipse cx="146" cy="103" rx="8" ry="5" fill="#2d3b33"/>`,
 ];
 return `<svg viewBox="0 0 160 120" class="sph" role="img" aria-label="Sample photo of a dump site"><rect width="160" height="120" fill="#a7c0d2"/><rect y="0" width="160" height="40" fill="#c4d7e4"/><rect x="0" y="34" width="160" height="34" fill="#c9b79c"/><path d="M0 34h160" stroke="#a9967b" stroke-width="2"/><rect x="18" y="40" width="44" height="16" fill="#f4f1ea" stroke="#c83a2e" stroke-width="2"/><text x="40" y="47" text-anchor="middle" font-size="5.2" font-weight="800" fill="#c83a2e">BAWAL MAGTAPON</text><text x="40" y="53.5" text-anchor="middle" font-size="5.2" font-weight="800" fill="#c83a2e">NG BASURA DITO</text><rect y="66" width="160" height="54" fill="#8d9a68"/><path d="M0 72q40-6 80 0t80 0V120H0z" fill="#7f8c5c"/>${piles[v%3]}<rect x="4" y="106" width="56" height="11" rx="3" fill="#0008"/><text x="8" y="114" font-size="7.5" font-weight="700" fill="#fff">Sample photo</text></svg>`;
}
const photoHTML=(p,cls='')=>p.s!=null?`<div class="pho ${cls}">${samplePhoto(p.s)}</div>`:`<canvas class="pho ${cls}" width="320" height="240" data-ph="${p.k}" role="img" aria-label="Photo from the report"></canvas>`;
function seedIncidents(){
 withSeed(4242,()=>{
  // one road closed earlier this week (still active), one flood that has cleared
  const hhNodes=new Set(S.hh.map(h=>h.node).concat([C.depot,C.mrf]));
  // Same answer as asking route() from the depot to every household and the MRF, but one graph walk instead of ~80 A* searches.
  const reachAll=()=>{RC.clear();const seen=reachFrom(C.depot);return S.hh.every(h=>seen[h.node])&&!!seen[C.mrf]};
  const tryClose=(bid,kind,day,t,status,by)=>{
   const b=C.brgys.find(x=>x.id===bid),cand=[];
   C.edges.forEach((e,i)=>{if(e[3]<2||!nm(i)||hhNodes.has(e[0])||hhNodes.has(e[1]))return;const [mx,my]=edgeMid(i);if(mx<b.bb[0]||mx>b.bb[2]||my<b.bb[1]||my>b.bb[3])return;if(brgyAt(mx,my).id!==bid)return;cand.push(i)});
   for(let k=0;k<30&&cand.length;k++){const ei=cand.splice(Math.floor(rnd()*cand.length),1)[0];CLOSED.add(ei);const ok=reachAll();CLOSED.delete(ei);RC.clear();
    if(ok){const [mx,my]=edgeMid(ei),bb=brgyAt(mx,my);S.closures.push({id:'RC-'+(S.idc.rc++),edges:[ei],kind,street:nm(ei),brgy:bb.id,bname:bb.name,x:mx,y:my,t,day,abs:((S.wk||0)*7+day)*1440+t,by,status,done:status==='cleared'?t+ri(180,400):null});return}}
  };
  tryClose('ld','Flooded',0,400,'cleared','HK-02 driver');
  tryClose('p1','Road closed / construction',1,480,'active','CENRO');
  syncClosed();
  // a resolved truck emergency from Tuesday
  const tr=T('HK-03'),h=S.hh.find(x=>x.brgy==='p2'),p=placeOf(h.node);
  S.emg.push({id:'EM-501',truck:tr.id,driver:tr.driver,kind:'Flat tire',resp:'mech',t:505,day:1,abs:1440+505,x:h.x,y:h.y,...p,load:620,left:7,status:'resolved',helpAt:511,helpLabel:'CENRO mechanic and service vehicle',arrived:true,done:552,by:'cenro',rt:47});
  // illegal dumping reports earlier this week
  const walk=(n,k)=>{for(let i=0;i<k;i++){const es=ADJ[n];if(!es.length)break;const e=C.edges[es[Math.floor(rnd()*es.length)]];n=e[0]===n?e[1]:e[0]}return n};
  const mk=(bid,day,t,status,byRes,v,kind,size,lm)=>{
   const hs=S.hh.filter(x=>x.brgy===bid),h2=hs[Math.floor(rnd()*hs.length)],n=walk(h2.node,ri(3,7)),trk=S.trucks.find(x=>x.home.includes(bid));
   const R=addDump({hist:true,by:byRes?'res':'drv',who:byRes?hn(h2):`${trk.id} · ${trk.driver}`,hh:byRes?h2.id:null,truck:byRes?null:trk.id,node:n,landmark:lm,note:'',kind,size,photos:[{s:v}],t,day,abs:((S.wk||0)*7+day)*1440+t});
   R.status=status;
   if(status==='cleared'){R.verified=true;R.rt=ri(200,1500);R.done=(t+R.rt)%1440;R.kgs=Math.round((DSIZE.find(s=>s[0]===size))[2]*rr(.7,1.3))}
   if(status==='cleanup'){R.verified=true;R.crewEta=((S.wk||0)*7+3)*1440+ri(462,478)}
   if(status==='dismissed')R.done=t+ri(60,200);
   return R;
  };
  mk('ld',0,420,'cleared',true,0,'Household garbage bags','Medium','Vacant lot near the lakeshore path');
  mk('sa',1,610,'cleared',false,2,'Bulky items / furniture','Medium','Roadside, beside the creek');
  mk('p1',2,980,'dismissed',true,0,'Household garbage bags','Small','Corner of the basketball court');
  mk('lg',2,1050,'cleared',true,1,'Construction debris','Large','Empty lot behind the chapel');
  mk('sv',3,368,'cleanup',false,0,'Household garbage bags','Medium','Under the bridge railing');
  mk('ld',3,425,'new',true,1,'Construction debris','Medium','Beside the drainage canal');
 });
}
/* ================= ETA ================= */
function eta(st){
 const tr=T(st.truck);if(!tr||st.status!=='pending')return null;
 if(tr.status==='holding')return {held:true};
 if(tr.status==='emergency')return {emg:true};
 let m=0,cur=tr.node,k=0;
 if(tr.status==='depot')m+=Math.max(0,tr.dep-S.t);
 if(busy(tr))m+=Math.max(0,tr.timer)+(tr.status==='waiting'?1:0);
 if(tr.status==='unloading'){m+=tr.timer;cur=C.mrf}
 else if(tr.status==='toMRF'){m+=pathLen(tr)/SPEED+UNLOAD;cur=C.mrf}
 else if(tr.mustUnload){const a=anchor(tr);m+=(a.i<0?0:pathLen(tr,a.i))/SPEED+dist(a.n,C.mrf)/SPEED+UNLOAD;cur=C.mrf}
 let first=tr.status==='moving';
 for(const s of pend(tr)){
  const sn=sNode(s);
  if(busy(tr)&&s.id===tr.cur){if(s===st)return {m:0,k:0,here:true};if(!tr.mustUnload)cur=sn;continue}
  if(first&&s.id===tr.cur){m+=pathLen(tr)/SPEED;first=false}else{const d=dist(cur,sn);if(!isFinite(d)){if(s===st)return {blocked:true};continue}m+=d/SPEED}
  cur=sn;
  if(s===st)return isFinite(m)?{m,k}:{blocked:true};
  m+=COLLECT;k++;
 }
 return null;
}
function etaText(st){
 const e=eta(st);if(!e)return '';
 if(e.held)return 'Waiting for dispatch';
 if(e.emg)return 'Delayed: truck emergency';
 if(e.blocked)return 'Road to this stop is closed';
 if(e.here)return 'At your stop now';
 return `${fmtT(S.t+e.m)} · in ${fmtD(e.m)}`;
}

/* ================= map (real streets from OpenStreetMap) ================= */
const MAPS=[];
const ALL=[0,0,C.W,C.H];
function fit(x0,y0,x1,y1,pad,minW,minH){const w=Math.max(x1-x0+2*pad,minW),h=Math.max(y1-y0+2*pad,minH);return [(x0+x1)/2-w/2,(y0+y1)/2-h/2,w,h]}
function bvb(bid){const b=Bg(bid).bb;return fit(b[0],b[1],b[2],b[3],140,700,560)}
const fvb=()=>S.ui.filter==='all'?ALL:bvb(S.ui.filter);
const GRID=1000; // road paths are split into GRID x GRID cells so a zoomed-in map only paints the cells it shows
const BASE=(()=>{
 const rd=[{},{},{},{}]; // per road class: cell -> path data (cells keep the original edge order inside them)
 C.edges.forEach(e=>{let s=`M${nx(e[0])} ${ny(e[0])}`;for(let i=0;i<e[5].length;i+=2)s+=`L${e[5][i]} ${e[5][i+1]}`;
  const cell=Math.floor((nx(e[0])+nx(e[1]))/2/GRID)+','+Math.floor((ny(e[0])+ny(e[1]))/2/GRID);
  rd[e[3]][cell]=(rd[e[3]][cell]||'')+s+`L${nx(e[1])} ${ny(e[1])}`});
 let s=`<rect x="-6000" y="-6000" width="${C.W+12000}" height="${C.H+12000}" class="m-out"/><path d="${C.lake}" class="m-lake"/><path d="${C.land}" class="m-land"/>${C.gaps?`<path d="${C.gaps}" class="m-land"/>`:''}`;
 for(const b of C.brgys){const f=BR.find(x=>x.id===b.id);s+=`<path d="${b.d}" class="m-b"${f?` style="fill:color-mix(in srgb,${f.hue} 55%,var(--land))"`:''}/>`}
 s+=`<path d="${C.water}" class="m-wtr"/>`;
 for(const c of [3,2,1,0]){const ds=Object.values(rd[c]);for(const d of ds)s+=`<path d="${d}" class="m-cas r${c}"/>`;for(const d of ds)s+=`<path d="${d}" class="m-rd r${c}"/>`}
 for(const b of C.brgys)s+=`<path d="${b.d}" class="m-bd${BR.some(x=>x.id===b.id)?' feat':''}"/>`;
 return s;
})();
function mkMap(host,o){
 host.insertAdjacentHTML('afterbegin',`<svg class="map" role="img" aria-label="Map of San Pedro, Laguna"><defs><radialGradient id="hg${MAPS.length}"><stop offset="0" stop-color="#ff5a1f" stop-opacity=".75"/><stop offset=".55" stop-color="#ffb000" stop-opacity=".35"/><stop offset="1" stop-color="#ffc928" stop-opacity="0"/></radialGradient></defs><g class="cam"><g class="ms"></g><g class="ml"></g><g class="md"></g><g class="mt"></g></g></svg>`);
 const svg=host.querySelector('svg');
 if(o.onClick)svg.addEventListener('click',e=>{if(e.target.closest('[data-act]'))return;const pt=svg.createSVGPoint();pt.x=e.clientX;pt.y=e.clientY;const q=pt.matrixTransform(svg.getScreenCTM().inverse());o.onClick(q.x,q.y);bump()});
 const m={host,o,svg,cam:svg.querySelector('.cam'),rot:0,rr:'',ms:svg.querySelector('.ms'),ml:svg.querySelector('.ml'),md:svg.querySelector('.md'),mt:svg.querySelector('.mt'),key:'',lk:'',k:1,n:MAPS.length};
 MAPS.push(m);
 m.ro=new ResizeObserver(()=>{m.mg=-1;m.key='';m.lk='';mapDraw(m);mapTrucks(m)});m.ro.observe(host);
 return m;
}
/* Layout reads (offsetParent, clientWidth/Height) are taken once per render pass for all maps (measureMaps),
   before any map writes, instead of between writes, which forced a synchronous page layout per map. */
let MG=0;
function visible(m){
 if(m.mg!==MG){m.mg=MG;const h=m.host;m.vis=h.offsetParent!==null&&h.clientWidth>0;if(m.vis){m.cw=h.clientWidth;m.ch=h.clientHeight}}
 return m.vis;
}
function measureMaps(){MG++;for(const m of MAPS)visible(m)}
let BASEG=null; // parsed copy of BASE: later maps clone it instead of parsing the long markup again
function mapDraw(m){
 if(!visible(m))return;
 if(!m.based){if(BASEG)m.ms.replaceChildren(...BASEG.cloneNode(true).childNodes);else{m.ms.innerHTML=BASE;BASEG=m.ms.cloneNode(true)}m.based=true}
 const cw=m.cw,ch=m.ch,nav=!!(m.o.nav&&m.o.nav());
 let vb,k;
 if(nav){k=NAVW/cw;vb=[-cw*k/2,-ch*k/2,cw*k,ch*k]}else{vb=m.o.vb();k=Math.max(vb[2]/cw,vb[3]/ch)}
 m.k=k;
 if(nav!==m.nav){m.nav=nav;m.host.classList.toggle('follow',nav);if(!nav){m.cam.removeAttribute('transform');m.tf=null;m.rot=0}m.camInit=false;m.key=''}
 const key=vb.map(Math.round).join(' ');
 if(key!==m.key){m.svg.setAttribute('viewBox',key);m.key=key;m.vb=vb}
 if(nav)navCam(m);
 m.rDrawn=nav?m.rot:0;m.rr=nav?` rotate(${m.rot.toFixed(1)})`:'';
 const lk=key+'|'+k.toFixed(2)+'|'+S.ui.filter+'|'+(nav?Math.round(m.rot/6):'');
 if(lk!==m.lk){
  m.lk=lk;
  const st=m.svg.style,wk=[k<2.5?5:k<5?2.6:k<9?1.3:.8,k<5?6:k<9?3:2,k<5?7:k<9?3.6:2.6,k<5?8:k<9?4.6:3.4,(3*k).toFixed(1)].join();
  if(wk!==m.wk){m.wk=wk; // same widths as last time (e.g. the driver map turning): no restyle of every road
   st.setProperty('--w3',(k<2.5?5:k<5?2.6:k<9?1.3:.8)+'px');st.setProperty('--w2',(k<5?6:k<9?3:2)+'px');
   st.setProperty('--w1',(k<5?7:k<9?3.6:2.6)+'px');st.setProperty('--w0',(k<5?8:k<9?4.6:3.4)+'px');st.setProperty('--hw',(3*k).toFixed(1));}
  const ll=labelLayer(k,vb,nav?m.rot:0);if(ll!==m.ll){m.ml.innerHTML=ll;m.ll=ll}
 }
 const dl=dynLayer(m);if(dl!==m.dl){m.md.innerHTML=dl;m.dl=dl} // skip identical rewrites (no repaint)
}
function labelLayer(k,vb,rot=0){
 const f=px=>(px*k).toFixed(1);let s='';
 const up=g=>{if(!rot)return g;return Math.abs(angN(g-rot))>90?g+180:g},R=(x,y)=>rot?` transform="rotate(${rot.toFixed(1)} ${x} ${y})"`:'',RR=rot?` rotate(${rot.toFixed(1)})`:'';
 if(k<16)for(const l of C.labels)s+=`<text x="${l.x}" y="${l.y}" transform="rotate(${up(l.a)} ${l.x} ${l.y})" text-anchor="middle" dy="${f(4)}" font-size="${f(11)}" class="mu rdl">${esc(l.t)}</text>`;
 if(k<4.2)for(const st of S.streets)if(st.lab)s+=`<text x="${st.lab.x}" y="${st.lab.y}" transform="rotate(${up(st.lab.a)} ${st.lab.x} ${st.lab.y})" text-anchor="middle" dy="${f(-6)}" font-size="${f(11)}" class="mu">${esc(st.name)}</text>`;
 for(const b of C.brgys){
  const f2=BR.find(x=>x.id===b.id);
  if(f2){let lx=b.lx;if(!rot&&vb){const hw=f2.name.length*14*k*.31,lo=vb[0]+hw+8*k,hi=vb[0]+vb[2]-hw-8*k;if(lo<hi)lx=Math.min(hi,Math.max(lo,lx))}s+=`<text x="${lx}" y="${b.ly}"${R(lx,b.ly)} text-anchor="middle" font-size="${f(14)}" class="bl">${esc(f2.name)}</text>`}
  else if(k<9)s+=`<text x="${b.lx}" y="${b.ly}"${R(b.lx,b.ly)} text-anchor="middle" font-size="${f(11)}" class="mu">${esc(b.name)}</text>`;
 }
 s+=`<text x="${C.W*.84}" y="${C.H*.1}"${R(C.W*.84,C.H*.1)} class="lk" font-size="${f(13)}" text-anchor="middle">Laguna de Bay</text>`;
 const fac=(n,ico,lab)=>`<g class="k" transform="translate(${nx(n)} ${ny(n)}) scale(${k})${RR}"><rect x="-13" y="-13" width="26" height="26" rx="7" class="fac"/><use href="#i-${ico}" x="-9" y="-9" width="18" height="18" style="color:var(--bg)"/><text x="17" y="5" font-size="12.5" font-weight="700">${lab}</text></g>`;
 s+=fac(C.depot,'truck','Depot')+fac(C.mrf,'mrf','City MRF');
 return s;
}
function hState(l){
 if(!l)return 'none';
 if(l.some(x=>x.status==='pending'&&x.priority))return 'prio';
 if(l.some(x=>x.status==='pending'))return 'pend';
 if(l.some(x=>x.status==='skipped'&&!x.recovered))return 'miss';
 return 'done';
}
function routeD(ps,stopAt){
 if(!ps.length)return '';
 let a=sNode(ps[0]),d=`M${nx(a)} ${ny(a)}`;
 for(let i=1;i<ps.length;i++){const b=sNode(ps[i]);for(const p of route(a,b).pts)d+=`L${p[0]} ${p[1]}`;a=b;if(ps[i].id===stopAt)break}
 return d;
}
function edgesD(list){let s='';for(const ei of list){const e=C.edges[ei];s+=`M${nx(e[0])} ${ny(e[0])}`;for(let i=0;i<e[5].length;i+=2)s+=`L${e[5][i]} ${e[5][i+1]}`;s+=`L${nx(e[1])} ${ny(e[1])}`}return s}
function unitStatus(l){
 const reg=l.filter(s=>!s.priority);
 if(!reg.length)return 'none';
 if(reg.some(s=>s.status==='skipped'&&!s.recovered)||reg.some(s=>s.status==='pending'&&s.day===S.day&&S.t>winEnd(s)))return 'missed';
 if(reg.some(s=>s.status==='pending'))return 'pending';
 return 'served';
}
function dynLayer(m){
 const k=m.k,mode=m.o.mode,r=4.3*k;let s='';
 const by={};allToday().forEach(x=>(by[x.hh]??=[]).push(x));
 const noRoad=['req','svc','pickR','pickD','dump'].includes(mode),pickM=mode==='pickR'||mode==='pickD';
 if(!noRoad)for(const c of S.closures)if(c.status==='active')s+=`<path d="${edgesD(c.edges)}" class="clo"/>`;
 if(mode==='drv'||mode==='live'){const tr=T(mode==='drv'?S.ui.drvTruck:S.ui.sel);if(tr?.detour)s+=`<path d="M${tr.detour.old.map(p=>p[0]+' '+p[1]).join('L')}" class="rl old"/>`}
 if(mode==='emg'&&S.ui.cpick!=null)s+=`<path d="${edgesD([S.ui.cpick])}" class="cpk"/>`;
 if(mode==='svc')for(const st of S.streets){if(!st.edges.length)continue;const u=unitStatus(allToday().filter(x=>x.street===st.id));if(u!=='none')s+=`<path d="${edgesD(st.edges)}" class="sv ${u}"/>`}
 if(mode==='req'){
  const ps=pressesIn(S.ui.reqP),c={};ps.forEach(p=>c[p.hh]=(c[p.hh]||0)+1);
  for(const [hid,n] of Object.entries(c)){const h=H(hid);s+=`<circle cx="${h.x}" cy="${h.y}" r="${(16+Math.min(n,6)*6)*k}" fill="url(#hg${m.n})"/>`}
 }
 if(mode==='live'&&S.ui.sel){const tr=T(S.ui.sel);s+=`<path d="${routeD(pend(tr))}" class="rl" style="stroke:var(--${tr.type})"/>`}
 if(mode==='drv'){const tr=T(S.ui.drvTruck);s+=`<path d="${routeD(pend(tr))}" class="rl" style="stroke:var(--${tr.type})"/>`}
 if(mode==='res'){const st=curStop(S.ui.resHH);if(st&&st.status==='pending'){const tr=T(st.truck);s+=`<path d="${routeD(pend(tr),st.id)}" class="rl" style="stroke:var(--${tr.type})"/>`}}
 const faint=['req','rsg','dump','emg'].includes(mode);
 if(!pickM)for(const h of S.hh){
  const l=by[h.id],cls=faint?'faint':hState(l),ty=l?.[0]?.type||'';
  s+=`<circle cx="${h.x}" cy="${h.y}" r="${(cls==='prio'?1.4:1)*r}" class="hh ${cls} ${ty}" stroke-width="${1.6*k}"/>`;
 }
 if(mode==='req'){
  const ps=pressesIn(S.ui.reqP),c={};ps.forEach(p=>c[p.purok]=(c[p.purok]||0)+1);
  for(const [pid,n] of Object.entries(c)){if(n<3)continue;const hs=S.hh.filter(h=>h.purok===pid);const x=sum(hs,h=>h.x)/hs.length,y=sum(hs,h=>h.y)/hs.length;
   s+=`<g class="k" transform="translate(${x} ${y}) scale(${k})${m.rr}"><circle r="13" fill="#d1342a" stroke="#fff" stroke-width="2"/><text y="4.5" text-anchor="middle" font-size="12.5" font-weight="800" style="fill:#fff;stroke:none">${n}</text></g>`}
 }
 if(mode==='rsg'){const D=curDec();if(D)for(const sid of D.stops){const st=allToday().find(x=>x.id===sid);if(!st)continue;const h=H(st.hh);s+=`<circle cx="${h.x}" cy="${h.y}" r="${r*1.7}" fill="none" stroke="var(--bad)" stroke-width="${2*k}"/>`}}
 if(mode==='drv'){
  const tr=T(S.ui.drvTruck);pend(tr).slice(0,9).forEach((st,i)=>{const h=H(st.hh);
   s+=`<g class="k" transform="translate(${h.x} ${h.y}) scale(${k})${m.rr}"><circle r="${i?8:10}" style="fill:${i?'var(--bg)':'var(--ink)'};stroke:var(--${st.priority?'bad':st.type})" stroke-width="2"/><text y="4" text-anchor="middle" font-size="${i?10:11.5}" font-weight="800" style="${i?'':'fill:var(--bg);'}stroke:none">${i+1}</text></g>`});
 }
 if(!noRoad)for(const c of S.closures)if(c.status==='active')s+=`<g class="k" transform="translate(${c.x} ${c.y}) scale(${k})${m.rr}"><title>${esc(c.kind)}: ${esc(c.street)}</title><circle r="11" class="clm"/><path d="M-4.2 -4.2L4.2 4.2M4.2 -4.2L-4.2 4.2" stroke="#fff" stroke-width="2.8" stroke-linecap="round"/></g>`;
 if(mode==='dump')for(const R of dumpList()){const sel=S.ui.dSel===R.id;s+=`<g class="k dpin ${R.status}${sel?' sel':''}" transform="translate(${R.x} ${R.y}) scale(${k*(sel?1.35:1)})${m.rr}" data-act="duSel" data-id="${R.id}" style="cursor:pointer"><title>${R.id}: ${esc(R.kind)}</title><path d="M0 0C-5-7-10-11-10-17a10 10 0 1 1 20 0c0 6-5 10-10 17z"/><circle cy="-17" r="4" fill="#fff"/></g>`}
 if(pickM){const F=S.ui.df[mode==='pickR'?'res':'drv'];if(F.node!=null)s+=`<g class="k" transform="translate(${nx(F.node)} ${ny(F.node)}) scale(${k})${m.rr}"><path d="M0 0C-5-7-10-11-10-17a10 10 0 1 1 20 0c0 6-5 10-10 17z" class="pin dmp"/><circle cy="-17" r="4" fill="#fff"/><text x="13" y="-14" font-size="12.5" font-weight="800">Dump site</text></g>`}
 if(mode==='res'){
  const h=H(S.ui.resHH);
  s+=`<g class="k" transform="translate(${h.x} ${h.y}) scale(${k})${m.rr}"><path d="M0 0C-5-7-10-11-10-17a10 10 0 1 1 20 0c0 6-5 10-10 17z" class="pin"/><circle cy="-17" r="4" fill="#fff"/><text x="13" y="-14" font-size="12.5" font-weight="800">Home</text></g>`;
 }
 return s;
}
function mapTrucks(m){
 if(!visible(m))return;
 const k=m.k,ids=m.o.trucks();let s='';
 if(m.nav&&m.o.mode==='drv'){const tr=T(S.ui.drvTruck);
  if(tr.path.length){const d=`M${tr.x} ${tr.y}${tr.path.map(p=>`L${p[0]} ${p[1]}`).join('')}`;s+=`<path d="${d}" class="rlc"/><path d="${d}" class="rln"/>`}
  s+=`<g transform="translate(${tr.x} ${tr.y}) scale(${k}) rotate(${m.rot.toFixed(1)})">${tr.status==='emergency'?'<circle r="26" class="sosr"><animate attributeName="r" values="22;32;22" dur="1.2s" repeatCount="indefinite"/><animate attributeName="opacity" values="1;.25;1" dur="1.2s" repeatCount="indefinite"/></circle>':''}<circle r="20" class="navh"/><path d="M0 -15L11.5 12.5L0 6L-11.5 12.5Z" class="nava"/></g>`;
  setTrucks(m,s);return}
 const pathFor=m.o.mode==='drv'||m.o.mode==='res'||(m.o.mode==='live'&&S.ui.sel)||m.o.mode==='rsg';
 if(m.o.mode==='rsg'){const D=curDec();if(D&&D.status==='open'){const a=T(D.truck),O=decOptions(a),seen={};O.opts.forEach(o=>{if(!o.to||seen[o.to])return;const r=o.key===O.rec;seen[o.to]=1;const b=T(o.to);
  s+=`<line x1="${a.x}" y1="${a.y}" x2="${b.x}" y2="${b.y}" class="arrow" stroke-width="${(r?4:2)*k}" stroke-dasharray="${r?'none':`${6*k} ${5*k}`}"/>`})}}
 for(const id of ids){
  const tr=T(id);if(!tr)continue;
  if(pathFor&&tr.path.length&&(m.o.mode!=='live'||S.ui.sel===id))s+=`<path d="M${tr.x} ${tr.y}${tr.path.map(p=>`L${p[0]} ${p[1]}`).join('')}" class="rl now" style="stroke:var(--${tr.type})"/>`;
 }
 const slot={},placed=[];
 for(const id of ids){
  const tr=T(id);if(!tr)continue;
  const key=Math.round(tr.x/(25*k))+','+Math.round(tr.y/(25*k)),n=slot[key]=(slot[key]||0)+1;
  const sos=tr.status==='emergency',x=tr.x+(n-1)*24*k,y=tr.y,p=tr.load/tr.cap,hot=p>=.9||sos,wide=k>4.5&&!hot&&m.o.mode!=='drv'&&m.o.mode!=='res'&&S.ui.sel!==id,lab=sos?`${tr.id} · SOS`:wide?tr.id:`${tr.id} · ${Math.round(p*100)}%`,w=lab.length*6.6+12;
  const fl=m.vb&&x+(15+w+6)*k>m.vb[0]+m.vb[2],lx=fl?-15-w:15;
  let ly=-24;if(n===1){const bx=()=>[x+lx*k,y+ly*k,x+(lx+w)*k,y+(ly+19)*k];for(let t=0;t<4&&placed.some(q=>{const r=bx();return r[0]<q[2]&&r[2]>q[0]&&r[1]<q[3]&&r[3]>q[1]});t++)ly-=21;placed.push(bx())}
  const sel=S.ui.sel===id&&m.o.mode==='live';
  s+=`<g class="k" transform="translate(${x} ${y}) scale(${k})${m.rr}" data-act="selTruck" data-id="${id}" style="cursor:pointer">${sos?'<circle r="20" class="sosr"><animate attributeName="r" values="16;26;16" dur="1.2s" repeatCount="indefinite"/><animate attributeName="opacity" values="1;.25;1" dur="1.2s" repeatCount="indefinite"/></circle>':''}${sel?'<circle r="17" fill="none" stroke="var(--ink)" stroke-width="2.5"/>':''}<circle r="12" style="fill:var(--${tr.type});stroke:var(--bg)" stroke-width="2"/><use href="#i-truck" x="-8" y="-8" width="16" height="16" class="tki"/>`
   +(n===1?`${ly<-24?`<path d="M0 -12V${ly+19}" class="tkln"/>`:''}<rect x="${lx}" y="${ly}" width="${w}" height="19" rx="9.5" class="tkl ${hot?'hot':''}"/><text x="${lx+6}" y="${ly+13.5}" font-size="12" class="tkt ${hot?'hot':''}">${lab}</text>`:'')+`</g>`;
 }
 setTrucks(m,s);
}
/* The truck layer is rebuilt every ~70 ms; only touch the DOM when the markup changed.
   Markup with an SOS ring is always rewritten, exactly as before, so the ring looks the same as it always has. */
function setTrucks(m,s){if(s!==m.tk){m.mt.innerHTML=s;m.tk=s}}
function curDec(){const f=S.ui.filter;const l=S.decs.filter(d=>d.day===S.day&&(f==='all'||d.brgys.includes(f)||T(d.truck).route.some(s=>s.brgy===f)));return l.find(d=>d.status==='open')||l[l.length-1]||null}
function servingB(tr){const st=tr.route.find(s=>s.id===tr.cur&&s.status==='pending')||nextStop(tr);return st?Bg(st.brgy).name:null}
function trucksFor(f){return S.trucks.filter(t=>f==='all'||t.route.some(s=>s.brgy===f)||t.home.includes(f))}
function pressesIn(p,bid=S.ui.filter){return S.press.filter(x=>(p==='today'?x.day===S.day:x.day<=S.day)&&(bid==='all'||x.brgy===bid))}

/* ================= driver navigation (Waze / Google Maps driving style) ================= */
const NAVW=420; // metres across the screen while following the truck
const fmtDist=d=>d<1000?`${Math.max(10,Math.round(d/10)*10)} m`:`${(d/1000).toFixed(1)} km`;
const angN=a=>((a%360)+540)%360-180;
const hdg=(ax,ay,bx,by)=>Math.atan2(bx-ax,-(by-ay))*180/Math.PI;
function navHeading(tr){let d=0,x=tr.x,y=tr.y;for(const p of tr.path){d+=Math.hypot(p[0]-x,p[1]-y);x=p[0];y=p[1];if(d>=30)break}return d<3?null:hdg(tr.x,tr.y,x,y)}
function navCam(m){
 const tr=T(S.ui.drvTruck),h=navHeading(tr),now=performance.now(),dt=Math.min(.5,(now-(m.camT||now))/1000);m.camT=now;
 if(h!=null){if(!m.camInit){m.rot=h;m.camInit=true}else m.rot=((m.rot+angN(h-m.rot)*Math.min(1,dt*4))+360)%360}
 const H=m.vb?m.vb[3]:0;
 const tf=`translate(0 ${(H*.06).toFixed(1)}) rotate(${(-m.rot).toFixed(2)}) translate(${(-tr.x).toFixed(1)} ${(-tr.y).toFixed(1)})`;
 if(tf!==m.tf){m.cam.setAttribute('transform',tf);m.tf=tf} // unchanged camera (paused or parked truck): no repaint of the whole map
}
function dirAt(P,i,s){let k=i+s;while(k>0&&k<P.length-1&&Math.hypot(P[k][0]-P[i][0],P[k][1]-P[i][1])<12)k+=s;k=Math.max(0,Math.min(P.length-1,k));if(k===i)return null;return s<0?hdg(P[k][0],P[k][1],P[i][0],P[i][1]):hdg(P[i][0],P[i][1],P[k][0],P[k][1])}
function navSteps(tr){
 const P=[[tr.x,tr.y,-1],...tr.path];if(P.length<2)return null;
 const cum=[0];for(let i=1;i<P.length;i++)cum[i]=cum[i-1]+Math.hypot(P[i][0]-P[i-1][0],P[i][1]-P[i-1][1]);
 const ni=[];for(let i=1;i<P.length;i++)if(P[i][2]>=0)ni.push(i);
 if(!ni.length)return {P,cum,man:[{i:P.length-1,kind:'arrive'}],cur:''};
 const seq=[tr.node,...ni.map(i=>P[i][2])],seg=[];
 for(let j=0;j+1<seq.length;j++){const ei=seq[j]===seq[j+1]?-1:edgeBetween(seq[j],seq[j+1]);seg.push(ei<0?'':nm(ei))}
 let last=seg.find(Boolean)||'';const cur=seg[0]||seg[1]||'';const man=[];
 for(let j=0;j<ni.length;j++){
  const i=ni[j],n=P[i][2];
  if(j===ni.length-1){man.push({i,kind:'arrive'});break}
  const out=seg[j+1]||'',a=dirAt(P,i,-1),b=dirAt(P,i,1),turn=a==null||b==null?0:angN(b-a);
  const junction=ADJ[n].length>2,renamed=!!out&&out!==last;
  if((junction&&Math.abs(turn)>=35)||renamed)man.push({i,turn,name:out||last});
  if(out)last=out;
 }
 return {P,cum,man,cur};
}
function navDest(tr){
 if(tr.target==='mrf')return 'the City MRF';
 if(tr.target==='depot')return 'the depot';
 const s=tr.route.find(x=>x.id===tr.cur);return s?`${hn(H(s.hh))}, ${H(s.hh).stn}`:'your stop';
}
function manText(m,tr){
 if(m.kind==='arrive')return {icon:'arr',text:`Arrive at ${navDest(tr)}`};
 const t=m.turn,a=Math.abs(t),dir=t>0?'right':'left',onto=m.name?` onto ${m.name}`:'';
 if(a<25)return {icon:'st',text:`Continue${onto||' straight'}`};
 if(a<60)return {icon:t>0?'sr':'sl',text:`Slight ${dir}${onto}`};
 if(a<150)return {icon:t>0?'tr':'tl',text:`Turn ${dir}${onto}`};
 const dc=tr.detour&&S.closures.find(c=>c.id===tr.detour.cl&&c.status==='active');
 if(dc&&Math.hypot(dc.x-tr.x,dc.y-tr.y)<450)return {icon:'ut',text:`Turn around to avoid ${dc.kind.toLowerCase()==='flooded'?'flooded':'closed'} ${dc.street}`};
 return {icon:'ut',text:`Make a U-turn${onto}`};
}
const tic=n=>`<svg class="ti"><use href="#t-${n}"/></svg>`;
function navBanner(tr){
 const st=tr.status;
 const box=(cls,icon,big,txt,extra='')=>`<div class="nb ${cls}"><div class="nbi">${icon}</div><div class="nbt"><b>${esc(big)}</b><span>${esc(txt)}</span></div></div>${extra}`;
 if(st==='emergency')return box('bad',ic('alert'),'Emergency','Truck stopped. CENRO is responding.');
 if(st==='holding')return box('warn',ic('scale'),'Truck full','Stop here and wait for dispatch.');
 if(busy(tr)){const s=tr.route.find(x=>x.id===tr.cur),h=s&&H(s.hh);return box('ok',ic('bin'),'You have arrived',h?`${hn(h)} · ${h.stn}`:'At your stop')}
 if(st==='unloading')return box('ok',ic('mrf'),'Unloading','City MRF · load cell resetting');
 if(st==='done')return box('ok',ic('check'),'Route complete','Truck is back at the depot');
 if(st==='depot'){const s=nextStop(tr);return box('',ic('clock'),S.t<tr.dep?`Leave at ${fmtT(tr.dep)}`:'Starting route',s?`First stop: ${hn(H(s.hh))}, ${H(s.hh).stn}`:'No stops assigned')}
 const N=navSteps(tr);if(!N)return box('',ic('nav'),'Calculating route','');
 const m0=N.man[0],d0=N.cum[m0.i],t0=manText(m0,tr),m1=N.man[1];
 const then=m1&&N.cum[m1.i]-d0<450?manText(m1,tr):null;
 const big=m0.kind==='arrive'&&d0<25?'Arriving':fmtDist(d0);
 return `<div class="nb"><div class="nbi">${tic(t0.icon)}</div><div class="nbt"><b>${big}</b><span>${esc(t0.text)}</span></div></div>`
  +(then?`<div class="nthen">Then ${tic(then.icon)}<span>${esc(then.text.replace(/^Arrive at /,'arrive at '))}</span></div>`:N.cur&&m0.kind!=='arrive'?`<div class="nthen"><span>on ${esc(N.cur)}</span></div>`:'');
}
function navEta(tr){
 const s=tr.route.find(x=>x.id===tr.cur&&x.status==='pending')||nextStop(tr),idx=s?tr.route.indexOf(s)+1:0,left=pend(tr).length;
 const stopLine=s?`Stop ${idx} of ${tr.route.length} · ${left} left`:`${tr.route.filter(x=>x.status==='done').length} collected today`;
 if(['moving','toMRF','returning'].includes(tr.status)&&tr.path.length){
  const d=pathLen(tr),min=d/SPEED;
  const to=tr.target==='mrf'?'To the City MRF':tr.target==='depot'?'Back to the depot':`To ${hn(H(s.hh))}`;
  return `<div class="ne1"><b class="em">${Math.max(1,Math.round(min))} min</b><span>${fmtDist(d)} · ${fmtT(S.t+min)}</span></div><div class="ne2">${esc(to)} · ${esc(stopLine)}</div>`;
 }
 const lab={collecting:'At the stop',waiting:'At the stop, waiting for your tap',unloading:'Unloading at the MRF',holding:'Holding for dispatch',done:'Route complete',emergency:'Stopped for an emergency',depot:S.t<tr.dep?`Leaves the depot at ${fmtT(tr.dep)}`:'At the depot'}[tr.status]||TSL[tr.status];
 return `<div class="ne1"><b>${esc(lab)}</b></div><div class="ne2">${esc(stopLine)}</div>`;
}
let spdT=0,spdV=0;
function renderNav(now){
 if(!renderNav.vis)return; // measured at the top of renderLive
 const tr=T(S.ui.drvTruck);
 const bn=navBanner(tr);if(bn!==renderNav.b){$('#nBanner').innerHTML=bn;renderNav.b=bn}
 const et=navEta(tr);if(et!==renderNav.e){$('#nEta').innerHTML=et;renderNav.e=et}
 const mv=['moving','toMRF','returning'].includes(tr.status)&&S.running;
 if(now-spdT>900){spdT=now;spdV=mv?Math.round(15+rr(-2.4,3.2)):0}
 const sp=`<b>${spdV}</b><span>km/h</span>`;if(sp!==renderNav.s){$('#nSpeed').innerHTML=sp;renderNav.s=sp}
}

/* ================= resident app ================= */
function resHead(st){
 const tr=T(st.truck),e=eta(st);
 if(tr.status==='depot'&&S.t<tr.dep)return `${tr.id} leaves the depot at ${fmtT(tr.dep)}`;
 if(e?.held)return `${tr.id} is full. Dispatch is rerouting.`;
 if(e?.emg)return `${tr.id} stopped for an emergency`;
 if(e?.blocked)return 'The road to your stop is closed';
 if(e?.here)return `${tr.id} is at your stop now`;
 if(e&&e.k===0)return `${tr.id} is heading to you next`;
 if(e)return `${tr.id} is ${e.k} stop${e.k===1?'':'s'} away`;
 return `${tr.id} is on its way`;
}
function nextPickups(h,n){
 const z=zoneOf(h),out=[];
 for(let off=1;off<=14&&out.length<n;off++){const d=(S.day+off)%7;const ts=TYK.filter(t=>z.sch[t].includes(d));if(ts.length)out.push({off,d,ts})}
 return out;
}
const winTxt=z=>`${fmtT(z.win[0])} – ${fmtT(z.win[1])}`;
/* ---- donations (simulated: no payment is made) ---- */
const peso=n=>'₱'+Math.round(n).toLocaleString('en-PH');
const donAmt=()=>{const D=S.don;if(D.amt)return D.amt;const n=Math.round(+D.other);return n>=10&&n<=50000?n:0};
/* Sort at home (resident guide). Trucks still collect one mixed stream; this is advice for what to keep out of the bag. */
const SORT=[
 {k:'bio',fil:'Nabubulok',name:'Biodegradable',ic:'leaf',eg:'Food scraps, fruit and vegetable peels, leaves, coffee grounds, eggshells',go:'Compost it in a pot, pit or sack at home, or bring it to your barangay composting area.'},
 {k:'rec',fil:'Nare-recycle',name:'Recyclable',ic:'recycle',eg:'Plastic and glass bottles, cans, cartons, paper, cardboard, clean hard plastic',go:'Rinse, dry and flatten. Sell it to a junk shop or give it to your barangay MRF.'},
 {k:'res',fil:'Residwal',name:'Residual',ic:'truck',eg:'Diapers, sachets, wrappers, styrofoam, used tissue, cigarette butts',go:'This is what the Hakot truck is for. Bag it, tie it shut and put it out on your pickup day.'},
 {k:'spc',fil:'Espesyal',name:'Special waste',ic:'alert',eg:'Batteries, bulbs, old phones and chargers, paint, expired medicine, broken glass, needles',go:'Keep it in its own box, away from children. Wrap anything sharp. Ask your barangay when CENRO collects it.'}];
const SORTQ=[['Banana peel','bio'],['Leftover rice','bio'],['Dry leaves','bio'],['PET bottle','rec'],['Tin can','rec'],['Cardboard box','rec'],['Shampoo sachet','res'],['Diaper','res'],['Styro food box','res'],['Battery','spc'],['Old phone','spc'],['Light bulb','spc']];
function renderSort(){
 hx('#sortBins').innerHTML=SORT.map(g=>`<div class="card sortg sg-${g.k}${S.ui.sortQ&&SORTQ[S.ui.sortQ-1][1]===g.k?' hit':''}"><h3>${ic(g.ic)}${g.name} <small>${g.fil}</small></h3><p class="sm mut">${g.eg}</p><p class="sm sortgo"><b>Where it goes:</b> ${g.go}</p></div>`).join('');
 hx('#sortQ').innerHTML=SORTQ.map(([n],i)=>`<button data-act="sortQ" data-n="${i+1}" aria-pressed="${S.ui.sortQ===i+1}">${n}</button>`).join('');
 const q=S.ui.sortQ&&SORTQ[S.ui.sortQ-1],g=q&&SORT.find(x=>x.k===q[1]);
 hx('#sortA').innerHTML=g?`<div class="sorta sg-${g.k}">${ic(g.ic)}<div><b>${q[0]}: ${g.name} (${g.fil})</b><span>${g.go}</span></div></div>`:'';
}
function renderDon(){
 const D=S.don,amt=donAmt(),h=H(S.ui.resHH);
 $$('.donamts button').forEach(b=>b.setAttribute('aria-pressed',+b.dataset.n===D.amt));
 hx('#donGo').innerHTML=`<button class="btn pri wide" data-act="donGo" style="min-height:54px;font-size:16px"${amt?'':' disabled'}>${ic('heart')}${amt?`Donate ${peso(amt)}`:'Choose an amount'}</button>`;
 const drv=S.trucks.map(t=>t.driver),tot=D.list.reduce((x,d)=>x+d.amt,0),mine=D.list.filter(d=>d.hh===h.id);
 let r='';
 if(D.last&&D.last.hh===h.id)r+=`<div class="sentc" role="status">${ic('check')}<div><b>Thank you! ${peso(D.last.amt)} donated</b><span>Shared equally: ${peso(D.last.amt/drv.length)} for each of ${drv.length} drivers.</span></div></div>`;
 r+=`<div class="card"><h3>${ic('users')}Where it goes</h3><p class="sm mut">${peso(tot)} raised from ${D.list.length} donations${mine.length?`, ${peso(mine.reduce((x,d)=>x+d.amt,0))} from your household`:''}. Split equally among all ${drv.length} drivers.</p>
  <ul class="donsplit">${S.trucks.map(t=>`<li><span>${ic('truck')}${esc(t.driver)} <small>${t.id}</small></span><b>${peso(tot/drv.length)}</b></li>`).join('')}</ul><p class="sm mut">Simulated data.</p></div>`;
 hx('#donRes').innerHTML=r;
}
/* ================= sign-up gate (simulated) & Facebook link ================= */
// Placeholder: put the real Hakot Facebook page address here, e.g. 'https://www.facebook.com/yourpage'.
// While it is empty, the button shows a "coming soon" notice and the app stays fully offline.
const FB_URL='';
const DEMO_CODE='123456';
const fbCard=()=>`<div class="card fbc"><h3>${ic('fb')}Follow Hakot on Facebook</h3><p class="sm mut">Get updates first: schedule changes, holiday pickups and cleanup drives.</p><button class="btn wide" data-act="fb">${ic('fb')}Open our Facebook page</button></div>`;
const maskPh=d=>d?`+63 ${d[0]}•• ••• ${d.slice(-4)}`:'+63 (demo)';
const fmtPh=d=>`+63 ${d.slice(0,3)} ${d.slice(3,6)} ${d.slice(6)}`;
function suReset(){S.ui.su={g:'phone',phone:'',brgy:null,idType:'Barangay ID',photo:false,err:{}};['suPhone','suCode'].forEach(i=>$('#'+i).value='');$('#suConsent').checked=false}
function ensureReg(hid){if(S.reg[hid]?.st!=='ok'){S.reg[hid]={st:'ok',id:'VR-'+S.idc.vr++,phone:'',brgy:H(hid).brgy,idType:'Barangay ID',t:S.t,day:S.day,auto:true};if(hid===S.ui.resHH)suReset()}}
function idCard(type,brgy,h,cls=''){
 const ph=type==='PhilSys ID',hd=ph?'#d6e4f5':'#bfe063';
 return `<svg class="idimg ${cls}" viewBox="0 0 172 108" role="img" aria-label="Photo of a sample ${type} (simulated)"><rect x="1" y="1" width="170" height="106" rx="9" fill="#f6f8f1" stroke="#c9d6bf"/><path d="M1 10a9 9 0 0 1 9-9h152a9 9 0 0 1 9 9v12H1z" fill="${hd}"/><text x="10" y="15.5" font-size="9" font-weight="800" fill="#1d3a12">${ph?'PHILSYS ID':'BARANGAY ID'} · SAMPLE</text><rect x="10" y="30" width="38" height="46" rx="4" fill="#e1e7d8"/><circle cx="29" cy="46" r="9" fill="#b6c2aa"/><path d="M14 76c2-12 28-12 30 0z" fill="#b6c2aa"/><text x="56" y="38" font-size="8.5" font-weight="700" fill="#333">${esc(hn(h))}</text><text x="56" y="50" font-size="8" fill="#555">Brgy. ${esc(Bg(brgy).name)}, San Pedro</text><rect x="56" y="58" width="84" height="5" rx="2.5" fill="#d7ddcf"/><rect x="56" y="68" width="62" height="5" rx="2.5" fill="#d7ddcf"/><rect x="10" y="84" width="152" height="12" rx="3" fill="#e9ede3"/><text x="94" y="99" font-size="16" font-weight="800" fill="#b03a2e" fill-opacity=".38" text-anchor="middle" transform="rotate(-10 94 92)">SIMULATED</text></svg>`;
}
function renderGate(h){
 const R=S.reg[h.id],ok=R?.st==='ok',u=S.ui.su;
 $('#rGate').hidden=ok;$('#rScr').hidden=!ok;$('#rTabs').hidden=!ok;$('.res .ah').hidden=!ok;
 if(ok)return true;
 const g=R&&(R.st==='pending'||u.g!=='id')?'wait':u.g;
 $$('#rGate .gstep').forEach(e=>e.hidden=e.dataset.g!==g);
 $('#suErrP').textContent=u.err.P||'';$('#suErrO').textContent=u.err.O||'';$('#suErrI').textContent=u.err.I||'';
 if(g==='otp')$('#suSentTo').textContent=`We sent a code to ${fmtPh(u.phone)}.`;
 if(g==='id'){
  $('#suPhoneOk').textContent=fmtPh(u.phone||'9175550123');
  if(!$('#suBrgy').value)$('#suBrgy').value=h.brgy;
  $$('#suIdType button').forEach(b=>b.setAttribute('aria-pressed',b.dataset.v===u.idType));
  hx('#suIdPrev').innerHTML=u.photo?`<div class="idprev">${idCard(u.idType,$('#suBrgy').value||h.brgy,h)}<span class="sm mut">${ic('check')}Photo ready. Sample image only.</span></div>`:'';
  $('#suPhotoB').innerHTML=ic('camera')+(u.photo?'Retake photo':`Take a photo of your ${u.idType}`);
 }
 if(g==='wait'){
  const B=Bg(R.brgy);
  hx('#suWait').innerHTML=R.st==='pending'
   ?`<div class="card donhero"><h3>${ic('clock')}Waiting for barangay review</h3><p class="sm">Barangay ${esc(B.name)} staff are checking your ${esc(R.idType)}. You can use Hakot as soon as they approve it, usually within 1 working day.</p>${stepper([['Phone verified',true],['ID sent',true],['Approved',false]])}<p class="sm mut" style="margin-top:8px">Request ${R.id} · sent ${fmtT(R.t)}</p></div>`
   :`<div class="card" style="box-shadow:inset 4px 0 0 var(--bad)"><h3>${ic('alert')}We could not check your ID</h3><p class="sm">Barangay ${esc(B.name)}: ${esc(R.reason||'the photo is blurry or cut off')}. Please send a new photo.</p><button class="btn pri wide" data-act="suRetry" style="margin-top:8px">${ic('camera')}Send a new photo</button></div>`;
  hx('#suFb').innerHTML=fbCard();
 }
 return false;
}
function submitReg(){
 const h=H(S.ui.resHH),u=S.ui.su;u.err={};
 if(!u.photo)u.err.I='Take a photo of your ID first.';
 else if(!$('#suConsent').checked)u.err.I='Tick the box to agree to the ID check.';
 if(u.err.I)return;
 const brgy=$('#suBrgy').value||h.brgy;
 S.reg[h.id]={st:'pending',id:'VR-'+S.idc.vr++,phone:u.phone||'9175550123',brgy,idType:u.idType,t:S.t,day:S.day};
 u.g='wait';$('#suConsent').checked=false;
 log(`New resident sign-up: ${hn(h)} sent a ${u.idType} for review`,'id',brgy);
 toast(`New resident ID to review: ${hn(h)}`,'ids');
}
function reviewReg(hid,ok){
 const R=S.reg[hid],h=H(hid);if(!R||R.st!=='pending')return;
 R.rt=S.t;R.rday=S.day;
 if(ok){R.st='ok';log(`Resident approved: ${hn(h)} (${R.idType}). ID photo deleted.`,'id',R.brgy);notifyRes(hid,'check','Welcome to Hakot!','Your ID was approved. Your pickup schedule and live truck tracking are ready.');if(hid===S.ui.resHH){suReset();S.ui.resTab='home'}}
 else{R.st='rej';R.reason='the photo is blurry or cut off';log(`Clearer ID photo requested from ${hn(h)}`,'id',R.brgy);notifyRes(hid,'alert','ID not approved yet','Please send a clearer photo of your ID.');if(hid===S.ui.resHH){S.ui.su.g='wait';S.ui.su.photo=false}}
}
function seedReg(){
 S.reg={};S.hh.forEach(h=>{S.reg[h.id]={st:'ok',id:'VR-'+S.idc.vr++,phone:'',brgy:h.brgy,idType:'Barangay ID',t:0,day:S.day-30,auto:true}});
 delete S.reg[S.ui.resHH];S.ui.signHH=S.ui.resHH;
 const bs=S.brgys.filter(b=>b.id!==H(S.ui.resHH).brgy).slice(0,3);
 bs.forEach((b,i)=>{const h=S.hh.filter(x=>x.brgy===b.id).slice(-1)[0];if(h)S.reg[h.id]={st:'pending',id:'VR-'+S.idc.vr++,phone:`9${18+i*2}55501${40+i*7}`,brgy:b.id,idType:i%2?'PhilSys ID':'Barangay ID',t:S.t-[58,35,12][i],day:S.day}});
 suReset();
}

function renderRes(){
 const h=H(S.ui.resHH),B=Bg(h.brgy),P=Pk(h.purok),Z=zoneOf(h);
 $('#rPick').value=h.id;
 if(!renderGate(h)){$('#capRes').textContent=`${hn(h)} · signing up`;$('#rBadge').textContent='';return}
 hx('#rWho').innerHTML=`<b>${esc(hn(h))}</b><span>${esc(addr(h))}, ${P.name}, ${esc(B.name)}</span>`;
 $('#capRes').textContent=`${hn(h)} · ${B.name}`;
 $('#rPick').value=h.id;
 const st=curStop(h.id),nx=nextPickups(h,3);
 let c='';
 if(!st){
  const n=nx[0];
  c=`<div class="card"><h3>${ic('cal')}No pickup today</h3><p class="big">Next: ${n?'garbage pickup':'none scheduled'}</p><p class="mut">${n?`${dateOf(S.day+n.off)} · ${winTxt(Z)}`:''}</p></div>`;
 }else{
  const tr=T(st.truck);
  if(st.status==='pending'){
   const e=eta(st),done=tr.route.filter(s=>s.status!=='pending').length;
   const head=resHead(st);
   c=`<div class="card"><div class="row"><span class="tag ${st.priority?'acc':''}">${st.priority?'Priority pickup':'Today'}</span>${chip(st.type)}${st.from?`<span class="tag">moved from ${st.from}</span>`:''}</div>
    <p class="big" style="margin-top:8px" id="rHead" data-st="${st.id}">${esc(head)}</p>
    <p class="row sm" style="margin-top:4px">${ic('clock')}<b data-eta="${st.id}">${esc(etaText(st))}</b></p>
    <p class="sm mut" style="margin-top:6px">Driver ${esc(tr.driver)} · ${done} of ${tr.route.length} stops done on this route${st.binFull?' · bin-full flag sent':''}</p></div>`;
  }else if(st.status==='done'){
   c=`<div class="card"><div class="row"><span class="tag ok">${ic('check')}Collected</span>${chip(st.type)}</div><p class="big" style="margin-top:8px">Collected at ${fmtT(st.t)}</p><p class="sm mut">${st.w} kg recorded by ${st.truck}'s weight sensor${st.priority?' · priority pickup from your report':''}</p>${st.flag?`<p class="sm" style="margin-top:6px;color:var(--bad)">${ic('alert')} Mixed waste was flagged. Please segregate next time.</p>`:''}</div>`;
  }else{
   c=`<div class="card" style="box-shadow:inset 4px 0 0 var(--bad)"><div class="row"><span class="tag bad">${ic('x')}Skipped</span>${chip(st.type)}</div><p class="big" style="margin-top:8px">${st.truck} skipped your stop at ${fmtT(st.t)}</p><p class="sm" style="margin-top:4px">Driver's reason: <b>${esc(st.reason)}</b></p></div>`;
  }
 }
 // after a skip, reporting it is the first thing to do; then the rating
 const rep=canReport(h.id);
 if(rep)c+=`<button class="btn wide bad" data-act="rReport" style="min-height:54px;font-size:16px">${ic('flag')}Report missed pickup</button>`;
 if(st&&st.status!=='pending'){
  if(!st.rated){
   const u=S.ui.rate,tags=u.stars&&u.stars<4?NEG:POS;
   c+=`<div class="card ratec"><h3>${ic('star')}How was today's ${st.status==='skipped'?'(skipped) ':''}pickup?</h3>
    <div class="rate">${[1,2,3,4,5].map(i=>`<button data-act="rStar" data-n="${i}" class="${i<=u.stars?'on':''}" aria-label="${i} star${i>1?'s':''}">${ic('star','f')}</button>`).join('')}</div>
    ${u.stars?`<div class="chips" style="margin:8px 0">${tags.map(t=>`<button data-act="rTagT" data-t="${t}" class="${u.tags.includes(t)?'on':''}">${t}</button>`).join('')}</div>
    <label class="sm rnl" for="rNote"><b>Tell us more</b> <span class="mut">(optional)</span></label>
    <textarea class="inp" id="rNote" rows="3" maxlength="300" placeholder="${u.stars<4?'What happened? For example: the truck came late, bags were left behind':'Anything you want to tell the crew?'}"></textarea>
    <p class="sm mut" style="margin:4px 0 8px">Your barangay and CENRO read this with your rating.</p><button class="btn pri wide" data-act="rSubmit">Send rating</button>`:'<p class="sm mut">Tap a star. Ratings go to your barangay and CENRO.</p>'}</div>`;
  }else{
   const r=S.rates.filter(x=>x.hh===h.id).pop();
   if(r)c+=`<div class="card"><div class="row">${stars(r.stars)}<span class="sm mut">You rated this pickup. Thank you.</span></div>${r.note?`<p class="sm rnote">"${esc(r.note)}"</p>`:''}</div>`;
  }
 }
 // keep the comment box (and what the resident is typing) while the rest of the screen refreshes
 const rs=$('#rStatus'),ta0=document.activeElement;
 if(!(rs._h===c&&ta0&&ta0.id==='rNote'))hx('#rStatus').innerHTML=c;
 const ta=$('#rNote');if(ta&&ta!==document.activeElement&&ta.value!==S.ui.rate.note)ta.value=S.ui.rate.note;
 // actions
 let a='';
 const todayPress=S.press.filter(p=>p.hh===h.id&&p.day===S.day);
 if(todayPress.length){
  a+=`<div class="sentc">${ic('check')}<div><b>Bin-full sent ${fmtT(todayPress[todayPress.length-1].t)}</b><span>${todayPress.length>1?`${todayPress.length}× today · `:''}Your barangay can see it on the request map.</span></div><button class="btn sm" data-act="rUnpress">Undo</button></div>`;
  a+=`<button class="btn wide" data-act="rPress">${ic('bin')}Still full? Send again</button>`;
 }else{
  const quiet=st&&st.status==='done';
  a+=`<button class="btn wide ${quiet?'':'acc'}" data-act="rPress" style="${quiet?'':'min-height:54px;font-size:16px'}">${ic('bin')}My bin is full</button><p class="sm mut" style="margin-top:-4px">Tells your barangay you need an extra pickup before your next schedule.</p>`;
 }
 a+=`<button class="btn wide" data-act="rTab" data-t="report">${ic('camera')}Report illegal dumping</button>`;
 a+=`<button class="btn wide" data-act="rTab" data-t="sort">${ic('leaf')}How to sort at home</button>`;
 a+=fbCard();
 a+=`<div class="card donc"><h3>${ic('heart')}Donate to Hakot today</h3><p class="sm mut">All donations go to the drivers who keep San Pedro clean.</p><button class="btn wide" data-act="rTab" data-t="donate">${ic('heart')}Donate</button></div>`;
 const reps=S.reps.filter(r=>r.hh===h.id&&r.day===S.day);
 for(const R of reps){
  const steps=[['Received',true],['Truck assigned',R.status==='approved'||R.status==='resolved'],['Collected',R.status==='resolved']];
  a+=`<div class="card"><h3>${ic('flag')}${R.kind==='brgy'?'Pickup requested by your barangay':'Missed-pickup report'} ${R.id}</h3>${stepper(steps)}${R.status==='escalated'?'<p class="sm" style="margin-top:6px"><span class="tag warn">Escalated to CENRO</span></p>':''}
   ${R.status==='approved'?`<p class="sm" style="margin-top:6px">${R.truck} is coming · <b data-eta="${R.pstop}">${esc(etaText(allToday().find(s=>s.id===R.pstop)||{}))}</b></p>`:''}
   ${R.status==='resolved'?`<p class="sm mut" style="margin-top:6px">Resolved ${fmtD(R.rt)} after ${R.kind==='brgy'?'the request':'you reported'}.</p>`:''}</div>`;
 }
 // Report tab: one place for both kinds of report (UX-12)
 hx('#rMissed').innerHTML=`<div class="card"><h3>${ic('flag')}Missed pickup</h3>${rep?`<p class="sm" style="margin-bottom:8px">Your ${rep.status==='skipped'?'stop was skipped':'pickup window has passed'}. Tell your barangay and CENRO.</p><button class="btn wide bad" data-act="rReport">${ic('flag')}Report missed pickup</button>`:`<p class="sm mut">${reps.length?`You reported today's pickup (${reps[reps.length-1].id}). Track it on Home.`:'Available when your scheduled pickup is skipped or its window passes.'}</p>`}</div>`;
 hx('#rActs').innerHTML=a;
 // schedule
 hx('#rtSched').innerHTML=`<div class="card"><h3>${ic('cal')}${esc(B.name)} · ${Z.name}</h3><p class="sm mut">${S.puroks.filter(p=>p.zone===Z.id).map(p=>p.name).join(', ')} · pickup window ${winTxt(Z)}</p></div>
  <div class="card" style="padding:4px 12px">${[0,1,2,3,4,5,6].map(off=>{const d=(S.day+off)%7,ts=TYK.filter(t=>Z.sch[t].includes(d));return `<div class="row" style="padding:9px 0;border-bottom:1px solid var(--line)"><b style="width:92px">${off===0?'Today':esc(dateOf(S.day+off))}</b>${ts.length?pickupTag:'<span class="sm mut">No pickup</span>'}</div>`}).join('')}</div>
  <div class="card"><h3>On pickup days</h3><ul class="stack sm" style="margin:0;padding-left:18px">
   <li>Put your garbage out by ${fmtT(Z.win[0])}, bags tied shut.</li>
   <li>Leave the bin where the truck can reach it from the street.</li>
   <li>Bin full before your next pickup? Tap <b>My bin is full</b> on Home.</li>
   <li>Keep food scraps, recyclables and special waste out of the bag. See <b>How to sort at home</b> on Home.</li></ul></div>`;
 // inbox
 const ib=S.inbox[h.id]||[];
 hx('#rtInbox').innerHTML=ib.length?ib.slice(0,30).map(n=>`<div class="card row" style="align-items:flex-start;flex-wrap:nowrap">${ic(n.icon)}<div><b>${esc(n.title)}</b> <span class="sm mut">${fmtT(n.t)}</span><p class="sm">${esc(n.body)}</p></div></div>`).join(''):'<p class="empty">No notifications yet today.</p>';
 $('#rBadge').textContent=S.ui.rUnread?S.ui.rUnread:'';
 renderDF('res');
 const my=S.dump.filter(r=>r.hh===h.id).sort((x,y)=>y.abs-x.abs);
 hx('#rDumps').innerHTML=my.length?`<h3 style="font-size:15px">Your reports</h3>`+my.map(dumpMine).join(''):'';
 ['home','sched','report','inbox','donate','sort'].forEach(t=>{$('#rt'+t[0].toUpperCase()+t.slice(1)).hidden=S.ui.resTab!==t});
 $$('#rTabs button').forEach(b=>b.setAttribute('aria-pressed',b.dataset.t===(['donate','sort'].includes(S.ui.resTab)?'home':S.ui.resTab)));
 renderDon();
 renderSort();
}

/* ================= driver app ================= */
function renderDrv(){
 const tr=T(S.ui.drvTruck),p=tr.load/tr.cap,ps=pend(tr),est=sum(ps,s=>s.est);
 hx('#dWho').innerHTML=`<b>${tr.id} · ${esc(tr.driver)}</b><span>Garbage truck · ${kg(tr.cap)} capacity</span>`;
 $('#capDrv').textContent=`${tr.id} · ${tr.driver}`;
 $('#dPick').value=tr.id;
 const col=p>=.95?'bad':p>=.8?'warn':'ok',proj=(tr.load+est)/tr.cap;
 $('#dLoad').innerHTML=`<div class="card" style="background:#14181a;color:#fff"><div class="row"><span class="sm" style="color:#b7c2bd">${ic('sensor')} Load sensor · live</span><span class="sp"></span><span class="tag" style="background:#ffffff1a;color:#fff">${TSL[tr.status]}</span></div>
  <div class="row" style="align-items:baseline;margin:4px 0 6px"><b id="dLoadV" style="font-size:34px;letter-spacing:-.02em" class="num">${Math.round(tr.load)}</b><span style="color:#b7c2bd">/ ${kg(tr.cap)}</span><span class="sp"></span><b style="font-size:20px;color:var(--${col==='ok'?'acc':col})">${pc(p)}</b></div>
  <div class="bar" style="height:14px;background:#ffffff22"><i class="${col}" style="width:${Math.min(100,p*100)}%"></i>${proj>p?`<i class="${proj>1?'over':'pend'}" style="width:${Math.max(0,Math.min(100,proj*100)-Math.min(100,p*100))}%"></i>`:''}<span class="mark" style="left:90%;background:#fff"></span></div>
  <p class="sm" style="color:#b7c2bd;margin-top:6px">${ps.length} stops left · about ${kg(est)} · projected ${pc(proj)}${proj>1?' (over capacity)':''}</p></div>`;
 // alerts
 let al='';const D=openDec(tr),last=S.decs.filter(d=>d.truck===tr.id&&d.status==='approved').pop();
 if(D)al+=`<div class="card" style="box-shadow:inset 4px 0 0 var(--bad)"><b>${ic('alert')} Near capacity</b><p class="sm">Dispatch is reviewing ${D.n} remaining stops. Keep collecting until told otherwise.</p></div>`;
 else if(tr.mustUnload&&last)al+=`<div class="card" style="box-shadow:inset 4px 0 0 var(--warn)"><b>${ic('mrf')} Go to the City MRF</b><p class="sm">${last.choice.kind==='handoff'?`${last.moved} stops were handed to ${last.choice.to}.`:'Unload, then return to finish your route.'}</p></div>`;
 else if(tr.noDec&&last)al+=`<div class="card" style="box-shadow:inset 4px 0 0 var(--warn)"><b>${ic('swap')} Split route</b><p class="sm">Finish your ${pend(tr).length} remaining stops; ${last.moved} went to ${last.choice.to}. Then unload at the City MRF.</p></div>`;
 if(tr.detour){const dt=tr.detour;al=`<div class="card" style="box-shadow:inset 4px 0 0 var(--info)"><b>${ic('route')} Alternative route</b><p class="sm">Avoiding: ${esc(dt.kind.toLowerCase())} on <b>${esc(dt.street)}</b>. Detour +${km(dt.extra)}, about +${Math.max(1,Math.round(dt.extra/SPEED))} min. The grey dashed line on the map is the blocked way.</p></div>`+al}
 const E=openEmg(tr);
 if(E){const sl=E.status==='open'?'Waiting for CENRO to respond':E.arrived?`${E.helpLabel} has arrived`:`${E.helpLabel} on the way · ETA ${fmtT(S.t+E.helpEta-ABS())}`;
  al=`<div class="card emgc"><div class="row"><span class="tag bad">${ic('alert')}Emergency · ${E.id}</span><span class="sp"></span><span class="sm">${fmtT(E.t)}</span></div><p class="big" style="margin-top:6px">${esc(E.kind)}</p><p class="sm">CENRO was alerted with your location: ${esc(where(E))}.</p><p class="sm"><b>${esc(sl)}</b></p>${E.moved?`<p class="sm">Your ${E.moved} remaining stops went to ${E.to}.</p>`:''}<div class="row" style="margin-top:8px"><button class="btn sm pri" data-act="emgDrvOk">${ic('check')}Back on the road</button><button class="btn sm" data-act="emgDrvCancel">Sent by mistake</button></div></div>`+al}
 const pr=ps.filter(s=>s.priority);
 if(pr.length)al+=`<div class="card" style="box-shadow:inset 4px 0 0 var(--acc)"><b>${ic('flag')} ${pr.length} priority stop${pr.length>1?'s':''}</b><p class="sm">From missed-pickup reports. Already first in your list.</p></div>`;
 hx('#dAlert').innerHTML=al;
 // current stop
 const st=tr.route.find(s=>s.id===tr.cur&&s.status==='pending')||nextStop(tr);
 let c='';
 $$('.sosb').forEach(b=>b.classList.toggle('on',!!E));
 renderDF('drv');
 if(tr.status==='emergency'){c=`<div class="card"><h3>${ic('alert')}Collection paused</h3><p class="sm">The truck is stopped for an emergency. Tap <b>Back on the road</b> when it is safe, or wait for CENRO to move your stops to another truck.</p></div>`}
 else if(['toMRF','unloading','returning','done','holding'].includes(tr.status)||!st){
  const msg={toMRF:['mrf','Heading to the City MRF',`Unload ${kg(tr.load)} of garbage.`],unloading:['mrf','Unloading at the City MRF',`Load cell reading drops as you unload.`],returning:['truck','Returning to the depot','Route complete.'],done:['check','Route complete',`${tr.route.filter(s=>s.status==='done').length} collected · ${tr.route.filter(s=>s.status==='skipped').length} skipped · ${tr.trips} MRF trips`],holding:['alert','Truck full, holding','Waiting for a dispatch decision. Do not collect more.']}[tr.status]||['truck','No stops assigned','Waiting at the depot.'];
  c=`<div class="card"><h3>${ic(msg[0])}${msg[1]}</h3><p class="sm">${msg[2]}</p></div>`;
 }else{
  const h=H(st.hh),idx=tr.route.indexOf(st)+1,at=busy(tr)&&tr.cur===st.id;
  c=`<div class="card" style="${st.priority?'box-shadow:inset 4px 0 0 var(--bad)':''}"><div class="row"><span class="tag ${at?'acc':''}">${at?'At stop':tr.status==='depot'?`Departs ${fmtT(tr.dep)}`:'Next stop'} · ${idx} of ${tr.route.length}</span>${st.priority?'<span class="tag bad">Priority</span>':''}${st.binFull?`<span class="tag warn">${ic('bin')}Bin full</span>`:''}${st.from?`<span class="tag">from ${st.from}</span>`:''}</div>
   <p class="big" style="margin-top:8px">${esc(hn(h))}</p><p class="sm mut">${esc(addr(h))}, ${Pk(h.purok).name}, ${esc(Bg(h.brgy).name)}</p>
   <p class="sm" style="margin:6px 0 10px">Est. ${st.est} kg${at?'':` · <span class="nw" data-eta="${st.id}">${esc(etaText(st))}</span>`}</p>
   ${at?'<p class="sm mut">Use the big Collected and Skip buttons above.</p>':`<div class="row"><button class="btn sm" data-act="dSkip">${ic('x')}Skip</button><span class="sm mut" style="flex:1">Can't reach this stop? Skip it with a reason. Collected appears when you arrive.</span></div>`}</div>`;
 }
 hx('#dStop').innerHTML=c;
 hx('#dtStopsB').innerHTML=`<div class="card" style="padding:2px 10px">${tr.route.map((s,i)=>{const h=H(s.hh),ico=s.status==='done'?`<span style="color:var(--ok)">${ic('check')}</span>`:s.status==='skipped'?`<span style="color:var(--bad)">${ic('x')}</span>`:`<b class="num" style="width:18px;text-align:center">${i+1}</b>`;
  return `<div class="row" style="flex-wrap:nowrap;padding:8px 0;border-bottom:1px solid var(--line);${s.status!=='pending'?'opacity:.6':''}">${ico}<div style="flex:1"><b>${esc(hn(h))}</b>${s.priority?' <span class="tag bad">Priority</span>':''}${s.binFull&&s.status==='pending'?' <span class="tag warn">Bin full</span>':''}<div class="sm mut">${esc(h.stn)}, ${esc(Bg(h.brgy).name)}${s.reason?` · ${esc(s.reason)}`:''}</div></div><span class="sm num nw">${s.w?s.w+' kg':'~'+Math.round(s.est)+' kg'}</span></div>`}).join('')||'<p class="empty">No stops today.</p>'}</div>`;
 const ib=S.dinbox[tr.id]||[],coll=sum(tr.route.filter(s=>s.status==='done'),s=>s.w);
 hx('#dtLogB').innerHTML=`<div class="card"><h3>${ic('chart')}Shift so far</h3><div class="sm" style="display:grid;grid-template-columns:1fr auto;gap:4px"><span>Collected on this route</span><b class="num">${kg(coll)}</b><span>Stops done / skipped</span><b class="num">${tr.route.filter(s=>s.status==='done').length} / ${tr.route.filter(s=>s.status==='skipped').length}</b><span>MRF trips</span><b class="num">${tr.trips}</b><span>Distance driven</span><b class="num">${(tr.odo/1000).toFixed(1)} km</b></div></div>`
  +(ib.length?ib.slice(0,25).map(n=>`<div class="card row" style="align-items:flex-start;flex-wrap:nowrap">${ic(n.icon)}<div><b>${esc(n.title)}</b> <span class="sm mut">${fmtT(n.t)}</span><p class="sm">${esc(n.body)}</p></div></div>`).join(''):'<p class="empty">No messages from dispatch yet.</p>');
 // navigation chrome (banner, load chip, alert, arrival buttons, coming-up list)
 const p2=tr.load/tr.cap,col2=p2>=.95?'bad':p2>=.8?'warn':'ok';
 $('#nLoad').className='nload '+col2;
 $('#nLoad').innerHTML=`${ic('scale')}<b id="nLoadV" class="num">${Math.round(tr.load)}</b><span>kg · ${pc(p2)}</span><i class="nlb"><i style="width:${Math.min(100,p2*100)}%"></i></i>`;
 const top1=E?['bad','alert',`Emergency ${E.id}: ${E.status==='open'?'waiting for CENRO':E.arrived?'help has arrived':'help is on the way'}`]:D?['bad','alert','Near capacity: dispatch is reviewing your stops']:tr.mustUnload&&last?['warn','mrf','Dispatch: go to the City MRF to unload']:tr.noDec&&last?['warn','swap',`Split route: finish ${pend(tr).length} stops, then unload`]:pr.length?['acc','flag',`${pr.length} priority stop${pr.length>1?'s':''} from missed-pickup reports`]:null;
 hx('#nAlert1').innerHTML=top1?`<button class="nal ${top1[0]}" data-act="nSheet">${ic(top1[1])}<span>${esc(top1[2])}</span><svg class="i"><use href="#i-up"/></svg></button>`:'';
 hx('#nDetour').innerHTML=tr.detour?`<div class="ndet">${ic('route')}<span>Avoiding ${esc(tr.detour.kind.toLowerCase())} section of ${esc(tr.detour.street)} <b class="nw">+${km(tr.detour.extra)}</b></span></div>`:'';
 const cur=tr.route.find(s=>s.id===tr.cur&&s.status==='pending'),arrived=busy(tr)&&cur;
 hx('#nAct').innerHTML=arrived?`<div class="narr"><div class="sm"><b>${esc(hn(H(cur.hh)))}</b> · est. ${cur.est} kg${cur.priority?' · <b style="color:var(--bad)">Priority</b>':''}${cur.binFull?' · bin full':''}</div><div class="row" style="flex-wrap:nowrap"><button class="btn pri big2" data-act="dCollect">${ic('check')}Collected</button><button class="btn big2 sk" data-act="dSkip">${ic('x')}Skip</button></div></div>`:'';
 const upc=pend(tr).filter(s=>!(arrived&&s===cur)).slice(0,4);
 hx('#nNext').innerHTML=upc.length?`<h3 class="nh">Coming up</h3>`+upc.map(s=>{const h=H(s.hh);return `<div class="nup"><b class="num">${tr.route.indexOf(s)+1}</b><div><b>${esc(hn(h))}</b>${s.priority?' <span class="tag bad">Priority</span>':''}<div class="sm mut">${esc(h.stn)}, ${esc(Bg(h.brgy).name)}</div></div><span class="sm mut nw" data-eta="${s.id}">${esc(etaText(s))}</span></div>`}).join('')+`<button class="btn sm wide" data-act="dTab" data-t="stops">${ic('list')}All ${tr.route.length} stops</button>`:'';
 $('#nSheet').classList.toggle('open',!!S.ui.navOpen);
 hx('#nMoreBtn').innerHTML=`<svg class="i"><use href="#i-up"/></svg>${S.ui.navOpen?'Less':'More'}`;
 hx('#nViewBtn').innerHTML=S.ui.navView==='overview'?ic('nav'):ic('map');
 $('#nViewBtn').setAttribute('aria-label',S.ui.navView==='overview'?'Re-center on the truck':'Route overview');
 $('#dBadge').textContent=S.ui.dUnread?S.ui.dUnread:'';
 ['route','stops','log'].forEach(t=>{$('#dt'+t[0].toUpperCase()+t.slice(1)).hidden=S.ui.drvTab!==t});
 $$('#dTabs button').forEach(b=>b.setAttribute('aria-pressed',b.dataset.t===S.ui.drvTab));
 hx('#dReasons').innerHTML=SKIPR.map(r=>`<button class="btn" data-act="skipR" data-r="${esc(r)}">${esc(r)}</button>`).join('');
}

/* ================= dashboard ================= */
function metrics(bid,period){
 const days=period==='today'?[S.day]:[0,1,2,3,4,5,6].filter(d=>d<=S.day);
 const ok=x=>days.includes(x.day)&&(!bid||bid==='all'||x.brgy===bid);
 const recs=[...S.past,...allToday()].filter(ok),reg=recs.filter(s=>!s.priority);
 const done=reg.filter(s=>s.status==='done'),skipped=reg.filter(s=>s.status==='skipped');
 const overdue=reg.filter(s=>s.status==='pending'&&s.day===S.day&&S.t>winEnd(s));
 const missed=skipped.length+overdue.length,ontime=done.filter(s=>s.t<=winEnd(s)).length;
 const reps=S.reps.filter(ok),res=reps.filter(r=>r.status==='resolved'),rts=S.rates.filter(ok);
 return {sched:reg.length,done:done.length,missed,pending:reg.filter(s=>s.status==='pending').length,
  on:(done.length+missed)?ontime/(done.length+missed):null,resp:res.length?sum(res,r=>r.rt)/res.length:null,nResp:res.length,
  avg:rts.length?sum(rts,r=>r.stars)/rts.length:null,nRate:rts.length,press:S.press.filter(ok).length,
  open:reps.filter(r=>r.status==='pending'||r.status==='escalated').length,kgs:sum(done,s=>s.w||0)};
}
function renderDash(){
 const f=S.ui.filter,B=f==='all'?null:Bg(f);
 hx('#dTitle').innerHTML=B?`Barangay <em>${esc(B.name)}</em>`:'City of San Pedro · <em>CENRO</em>';
 $('#dSub').textContent=B?'Barangay officials view · filtered to this barangay':'HAKOT: Hauling Alerts and Key Operations Tracker · City Environment and Natural Resources Office (CENRO) · 6 featured barangays';
 $('#dFilter').value=f;
 $('#dReqBtn').hidden=!B;
 if(S.ui.brq&&S.ui.brq!==f){S.ui.brq=null}
 const bf=$('#brqForm');if(!S.ui.brq&&!bf.hidden){bf.hidden=true;bf.innerHTML=''}
 const m=metrics(f,'today'),act=trucksFor(f).filter(t=>!['depot','done'].includes(t.status)).length;
 const openD=S.decs.filter(d=>d.status==='open'&&(f==='all'||d.brgys.includes(f))).length;
 const dOpen=S.dump.filter(r=>['new','inspect','cleanup'].includes(r.status)&&(f==='all'||r.brgy===f)).length,dNew=S.dump.filter(r=>r.status==='new'&&(f==='all'||r.brgy===f)).length;
 const oe=S.emg.filter(e=>['open','help'].includes(e.status));
 $('#dEmg').hidden=!oe.length;
 hx('#dEmg').innerHTML=oe.map(E=>`<div class="ebar">${ic('alert')}<div><b>EMERGENCY · ${E.truck}</b> ${esc(E.kind)} · ${esc(where(E))} · <span data-ago="${E.t}">${fmtD(S.t-E.t)}</span> ago · ${E.status==='open'?'<b>no response yet</b>':E.arrived?'help on site':'help on the way'}</div><button class="btn sm" data-act="sec" data-s="emg">Respond</button></div>`).join('');
 $('#cEmg').textContent=oe.length||'';$('#cDump').textContent=dNew||'';
 hx('#dKpis').innerHTML=[[`${act} / ${trucksFor(f).length}`,'Trucks on route',0,'live'],[`${m.done} / ${m.sched}`,'Stops collected today',0,'svc'],[m.missed,'Missed today',m.missed>0,'svc'],[m.open,'Priority reports open',m.open>0,'pq'],[dOpen,`Illegal dumping open${dNew?` · ${dNew} new`:''}`,dNew>0,'dump'],[m.press,'Bin-full presses today',0,'req']]
  .map(([v,l,a,sec])=>`<button class="kpi ${a?'alert':''}" data-act="sec" data-s="${sec}" aria-label="${esc(l)}: ${esc(v)}. Open section"><b>${v}</b><span>${esc(l)}</span></button>`).join('');
 $('#cPq').textContent=m.open||'';$('#cIds').textContent=Object.values(S.reg).filter(R=>R.st==='pending'&&(S.ui.filter==='all'||R.brgy===S.ui.filter)).length||'';$('#cRsg').textContent=openD||'';
 $$('#dNav button').forEach(b=>{const on=b.dataset.s===S.ui.sec;b.setAttribute('aria-pressed',on);if(on&&S.ui.lastSec!==S.ui.sec){S.ui.lastSec=S.ui.sec;navScrollB=b}}); // scrolled in renderAll, after all writes
 $$('.sec').forEach(s=>s.classList.toggle('on',s.dataset.sec===S.ui.sec));
 ({live:dLive,req:dReq,svc:dSvc,pq:dPq,rsg:dRsg,emg:dEmgSec,dump:dDumpSec,ids:dIds,zones:dZones,eval:dEval,wk:dWeek})[S.ui.sec]();
}
function truckCard(tr){
 const p=tr.load/tr.cap,col=p>=.9?'bad':p>=.8?'warn':'ok',sv=servingB(tr),left=pend(tr).length;
 return `<button class="tc ${S.ui.sel===tr.id?'sel':''}" data-act="selTruck" data-id="${tr.id}"><div class="row"><b>${tr.id}</b><span class="sp"></span><span class="sm mut">${TSL[tr.status]}</span></div>
  <div class="bar"><i class="${col}" style="width:${Math.min(100,p*100)}%"></i><span class="mark" style="left:90%"></span></div>
  <div class="row sm"><span class="num"><b>${pc(p)}</b> · ${kg(tr.load)} of ${kg(tr.cap)}</span><span class="sp"></span><span class="mut">${sv?'Serving '+esc(sv):''}</span></div>
  <div class="sm mut">${esc(tr.driver)} · ${left} stops left${openDec(tr)?' · <b style="color:var(--bad)">needs decision</b>':''}${tr.status==='emergency'?' · <b style="color:var(--bad)">SOS</b>':''}</div></button>`;
}
function dLive(){
 const f=S.ui.filter;
 $('#lvH').textContent=f==='all'?'Live city map':`Live map · ${Bg(f).name}`;
 $('#lvP').textContent='Every truck with its load from the weight sensor, its status and the barangay it is serving. Tap a truck to see its remaining route.';
 hx('#lvFleet').innerHTML=trucksFor(f).map(truckCard).join('');
 const lg=S.log.filter(l=>l.day===S.day&&(f==='all'||!l.brgy||l.brgy===f)).slice(0,12);
 hx('#lvFeed').innerHTML=lg.map(l=>`<div><time>${fmtT(l.t)}</time><span>${esc(l.msg)}</span></div>`).join('')||'<p class="empty">Press play to start the day.</p>';
}
function dReq(){
 const f=S.ui.filter,p=S.ui.reqP,ps=pressesIn(p);
 $('#rqH').textContent=`Bin-full requests${f==='all'?'':' · '+Bg(f).name}`;
 $('#rqP').textContent=`Every "My bin is full" press from the resident app, plotted at the household. Red bubbles count presses per purok.`;
 $$('#rqSeg button').forEach(b=>b.setAttribute('aria-pressed',b.dataset.p===p));
 const c={};ps.forEach(x=>c[x.purok]=(c[x.purok]||0)+1);
 const top=Object.entries(c).sort((a,b)=>b[1]-a[1]).slice(0,6),mx=top[0]?.[1]||1;
 let s=`<div class="tiles"><div class="tile"><b>${ps.length}</b><span>Presses ${p==='today'?'today':'this week'}</span></div><div class="tile"><b>${new Set(ps.map(x=>x.hh)).size}</b><span>Households</span></div></div>`;
 s+=`<div class="card"><h3>Where they cluster</h3>${top.map(([pid,n])=>`<div class="cl"><span>${Pk(pid).name}, ${esc(Bg(Pk(pid).brgy).name)}</span><div class="bar"><i class="warn" style="width:${n/mx*100}%;background:var(--acc)"></i></div><b class="num" style="text-align:right">${n}</b></div>`).join('')||'<p class="empty">No presses yet.</p>'}</div>`;
 if(p==='today'){
  const hrs=[];for(let hr=5;hr<=20;hr++)hrs.push(ps.filter(x=>Math.floor(x.t/60)===hr).length);const hm=Math.max(1,...hrs);
  s+=`<div class="card"><h3>By hour today</h3><div class="hbars">${hrs.map((n,i)=>`<div class="${n?'':'z'}" style="height:${n/hm*100}%" title="${i+5}:00 · ${n}"></div>`).join('')}</div><div class="hlab"><span>5 AM</span><span>12 NN</span><span>8 PM</span></div></div>`;
 }else{
  const dd=[0,1,2,3,4,5,6].map(d=>ps.filter(x=>x.day===d).length),hm=Math.max(1,...dd);
  s+=`<div class="card"><h3>By day this week</h3><div class="hbars">${dd.map((n,i)=>`<div class="${n?'':'z'}" style="height:${n/hm*100}%"></div>`).join('')}</div><div class="hlab">${DAYS.map(d=>`<span>${d}</span>`).join('')}</div></div>`;
 }
 // insight
 const wk=pressesIn('week'),cw={};wk.forEach(x=>cw[x.purok]=(cw[x.purok]||0)+1);
 const tp=Object.entries(cw).sort((a,b)=>b[1]-a[1])[0];
 if(tp&&tp[1]>=6){
  const P=Pk(tp[0]),Z=S.zones.find(z=>z.id===P.zone),off=wk.filter(x=>x.purok===P.id&&!TYK.some(t=>Z.sch[t].includes(x.day))).length;
  s+=`<div class="note"><b>${P.name}, ${esc(Bg(P.brgy).name)}</b>: ${tp[1]} presses this week, ${off} on days with no pickup. ${Z.name} gets pickup ${Z.sch.mix.length}× a week. Worth testing a higher frequency here.<div style="margin-top:8px"><button class="btn sm" data-act="goZone" data-b="${P.brgy}">Review ${esc(Bg(P.brgy).name)} schedule</button></div></div>`;
 }
 hx('#rqSide').innerHTML=s;
}
function dSvc(){
 const f=S.ui.filter,p=S.ui.svcP;
 $('#svH').textContent=`Serviced tracker${f==='all'?'':' · '+Bg(f).name}`;
 $('#svP').textContent=f==='all'?'Each barangay as collected, pending or missed. Pick a barangay above to see its puroks and streets.':'Puroks and streets of this barangay as collected, pending or missed.';
 $$('[data-act=svcP]').forEach(b=>b.setAttribute('aria-pressed',b.dataset.p===p));
 $('#svToday').hidden=p!=='today';$('#svWeek').hidden=p!=='week';
 const today=allToday(),lab={served:'Collected',pending:'Pending',missed:'Missed',none:'Not scheduled'};
 const row=(name,l,cls='')=>{const reg=l.filter(s=>!s.priority),u=unitStatus(l),d=reg.filter(s=>s.status==='done').length,m=reg.filter(s=>s.status==='skipped').length,pn=reg.length-d-m,n=reg.length||1;
  return `<tr class="${cls}"><td>${esc(name)}</td><td class="st-${u}"><b>${lab[u]}</b></td><td style="min-width:110px">${reg.length?`<div class="bar"><i class="ok" style="width:${d/n*100}%"></i><i class="bad" style="width:${m/n*100}%"></i><i class="pend" style="width:${pn/n*100}%"></i></div>`:''}</td><td class="n">${d}</td><td class="n">${m}</td><td class="n">${pn}</td></tr>`};
 if(p==='today'){
  let rows='';
  if(f==='all')for(const b of S.brgys)rows+=row(b.name,today.filter(s=>s.brgy===b.id));
  else for(const P of S.puroks.filter(x=>x.brgy===f)){rows+=row(P.name,today.filter(s=>s.purok===P.id));for(const st of S.streets.filter(x=>S.hh.some(h=>h.street===x.id&&h.purok===P.id)))rows+=row(st.name,today.filter(s=>s.street===st.id&&s.purok===P.id),'sub')}
  hx('#svTbl').innerHTML=`<table><thead><tr><th>${f==='all'?'Barangay':'Purok / street'}</th><th>Status</th><th>Progress</th><th class="n">Done</th><th class="n">Missed</th><th class="n">Left</th></tr></thead><tbody>${rows}</tbody></table>`;
  const m=metrics(f,'today');
  hx('#svSum').innerHTML=`<div class="tiles"><div class="tile"><b>${m.done}</b><span>Stops collected</span></div><div class="tile"><b style="color:var(--bad)">${m.missed}</b><span>Missed</span></div><div class="tile"><b>${m.pending}</b><span>Pending</span></div><div class="tile"><b>${kg(m.kgs)}</b><span>Collected here</span></div></div><p class="sm mut">Pickup window ${fmtT(360)} – ${fmtT(660)}. Pending stops still open after the window count as missed.</p>`;
 }else{
  const units=f==='all'?S.brgys.map(b=>({n:b.name,k:'brgy',id:b.id})):S.puroks.filter(x=>x.brgy===f).map(x=>({n:x.name,k:'purok',id:x.id}));
  const recs=[...S.past,...today];
  let g=`<div class="h l">${f==='all'?'Barangay':'Purok'}</div>`+DAYS.map((d,i)=>`<div class="h">${d}<br><span class="sm">${new Date(2026,11,7+7*S.wk+i).getDate()}</span></div>`).join('');
  for(const u of units){
   g+=`<div class="l">${esc(u.n)}</div>`;
   for(let d=0;d<7;d++){
    if(d>S.day){const hs=S.hh.filter(h=>u.k==='brgy'?h.brgy===u.id:h.purok===u.id);const ts=new Set();hs.forEach(h=>TYK.forEach(t=>{if(zoneOf(h).sch[t].includes(d))ts.add(t)}));g+=`<div class="sched">${ts.size?'Pickup':'–'}</div>`;continue}
    const l=recs.filter(s=>s.day===d&&s[u.k]===u.id),st=unitStatus(l),reg=l.filter(s=>!s.priority);
    g+=`<div class="${st} ${d===S.day?'today':''}">${reg.length?`${({served:'✓ ',missed:'✕ ',pending:'… '})[st]||''}${reg.filter(s=>s.status==='done').length}/${reg.length}`:'–'}</div>`;
   }
  }
  hx('#svWeek').innerHTML=`<div class="tbl"><div class="wk" style="min-width:560px">${g}</div></div><div class="legend"><span><i style="background:color-mix(in srgb,var(--ok) 40%,transparent)"></i>✓ Collected</span><span><i style="background:color-mix(in srgb,var(--warn) 40%,transparent)"></i>… Pending</span><span><i style="background:color-mix(in srgb,var(--bad) 40%,transparent)"></i>✕ Missed at least one stop</span><span>Future days show scheduled pickups</span></div>`;
 }
}
function dIds(){
 const f=S.ui.filter,L=Object.entries(S.reg).filter(([,R])=>!R.auto&&(R.st!=='ok'||R.rday===S.day)&&(f==='all'||R.brgy===f));
 const ord={pending:0,rej:1,ok:2};L.sort((a,b)=>ord[a[1].st]-ord[b[1].st]||a[1].t-b[1].t);
 $('#idP').textContent=`New resident sign-ups${f==='all'?' across the city':' in '+Bg(f).name}. Barangay staff compare the ID with their list of residents, then approve or ask for a clearer photo. ID photos are deleted once reviewed (Data Privacy Act of 2012). Simulated data.`;
 if(!L.length){hx('#idList').innerHTML='<p class="empty">No sign-ups waiting. New residents appear here after they send their ID.</p>';return}
 hx('#idList').innerHTML=L.map(([hid,R])=>{
  const h=H(hid),pen=R.st==='pending';
  const tag={pending:'<span class="tag bad">Waiting</span>',rej:'<span class="tag warn">Clearer photo requested</span>',ok:`<span class="tag ok">${ic('check')}Approved</span>`}[R.st];
  return `<div class="pqi ${pen?'pending':''}"><div class="row"><h4>${R.id} · ${esc(hn(h))}</h4>${tag}<span class="sp"></span><span class="sm mut">${pen?`waiting <b data-ago="${R.t}">${fmtD(S.t-R.t)}</b>`:`reviewed ${fmtT(R.rt)}`}</span></div>
   <div class="idrow">${pen?idCard(R.idType,R.brgy,h):''}<div class="sm idfacts"><span>Barangay <b>${esc(Bg(R.brgy).name)}</b>${R.brgy!==h.brgy?' <span class="tag warn">not the address on file</span>':''}</span><span>${ic('phone')}${maskPh(R.phone)} · code verified</span><span>${ic('id')}${esc(R.idType)} · consent given</span>${pen?'':'<span class="mut">ID photo deleted after review</span>'}</div></div>
   ${pen?`<div class="row"><button class="btn sm pri" data-act="idOk" data-h="${hid}">${ic('check')}Approve resident</button><button class="btn sm" data-act="idNo" data-h="${hid}">${ic('x')}Ask for a clearer photo</button></div>`:''}</div>`;
 }).join('');
}
function dPq(){
 const f=S.ui.filter,l=S.reps.filter(r=>r.day===S.day&&(f==='all'||r.brgy===f));
 const ord={pending:0,escalated:1,approved:2,resolved:3},L=[...l].sort((a,b)=>ord[a.status]-ord[b.status]||(a.kind==='brgy'?0:1)-(b.kind==='brgy'?0:1)||a.t-b.t);
 $('#pqP').textContent=`Missed-pickup reports from residents and pickup requests from barangay officials${f==='all'?' across the city':' in '+Bg(f).name}. Approving inserts the stop at the front of the chosen truck's route; escalating sends it to the CENRO supervisor.`;
 if(!L.length){hx('#pqList').innerHTML=`<p class="empty">No missed-pickup reports or barangay requests today. Use the resident app${f==='all'?'':', the Request pickup button above,'} or Presenter to create one.</p>`;return}
 hx('#pqList').innerHTML=L.map(R=>{
  const h=H(R.hh),sg=['pending','escalated'].includes(R.status)?suggest(R):[];
  const stat={pending:'<span class="tag bad">Waiting</span>',escalated:'<span class="tag warn">Escalated to CENRO</span>',approved:`<span class="tag acc">Approved · ${R.truck}</span>`,resolved:`<span class="tag ok">${ic('check')}Resolved in ${fmtD(R.rt)}</span>`}[R.status];
  return `<div class="pqi ${R.status}"><div class="row"><h4>${R.id} · ${esc(hn(h))}</h4>${R.kind==='brgy'?`<span class="tag brg">${ic('users')}Barangay request</span>`:''}${stat}<span class="sp"></span><span class="sm mut">${['pending','escalated'].includes(R.status)?`waiting <b data-ago="${R.t}">${fmtD(S.t-R.t)}</b>`:`reported ${fmtT(R.t)}`}</span></div>
   <div class="sm">${esc(addr(h))}, ${Pk(h.purok).name}, <b>${esc(Bg(h.brgy).name)}</b></div>
   ${R.kind==='brgy'?`<div class="sm">Requested by Barangay ${esc(Bg(R.brgy).name)} officials: <b>${esc(R.reason)}</b>${R.note?` · "${esc(R.note)}"`:''}</div>`:`<div class="sm">Driver's skip reason: <b>${esc(R.reason)}</b>${R.drv?` (${R.truckWas}, ${esc(R.drv)})`:''}${R.note?` · Resident: "${esc(R.note)}"`:''}</div>`}
   ${R.status==='approved'?`<div class="sm">${R.truck} ETA <b data-eta="${R.pstop}">${esc(etaText(allToday().find(s=>s.id===R.pstop)||{}))}</b></div>`:''}
   ${sg.length?`<div class="row">${sg.slice(0,3).map((s,i)=>`<button class="btn sm ${i===0?'pri':''}" data-act="approve" data-r="${R.id}" data-t="${s.id}">${ic('check')}Approve → ${s.id}${i===0?' (suggested)':''} · arrives in ~${Math.max(1,Math.round(s.min))} min</button>`).join('')}${R.status==='pending'?`<button class="btn sm" data-act="escalate" data-r="${R.id}">${ic('up')}Escalate</button>`:''}</div>`:''}</div>`;
 }).join('');
}
function capRow(tr,extra=0,label){
 const rem=sum(pend(tr),s=>s.est),a=tr.load/tr.cap,b=rem/tr.cap,c=extra/tr.cap,tot=a+b+c;
 return `<div class="capr"><b>${tr.id}</b><div class="bar"><i class="${a>=.9?'bad':a>=.8?'warn':'ok'}" style="width:${Math.min(100,a*100)}%"></i><i class="pend" style="width:${Math.max(0,Math.min(100-a*100,b*100))}%"></i>${c?`<i class="over" style="width:${Math.max(0,Math.min(100-(a+b)*100,c*100))}%"></i>`:''}<span class="mark" style="left:90%"></span></div><span class="sm num" style="text-align:right">${label??pc(tot)+' at end'}</span></div>`;
}
function dRsg(){
 for(const d of S.decs)if(d.status==='open'&&!decStops(T(d.truck)).length){d.status='moot';d.note='No stops left to reassign'}
 const D=curDec();
 let s='';
 if(D&&D.status==='open'){
  const tr=T(D.truck),O=decOptions(tr),proj=(tr.load+O.est)/tr.cap;
  s+=`<div class="dec"><div class="row"><span class="tag bad">${ic('alert')}Decision needed</span><b>${D.id}</b><span class="sp"></span><span class="sm mut">raised ${fmtT(D.t)}</span></div>
   <p class="big">${proj>1?`${tr.id} cannot finish its route`:`${tr.id} is close to full with stops left`}</p>
   <p class="sm">Weight sensor reads <b>${kg(tr.load)}</b> of ${kg(tr.cap)} (${pc(tr.load/tr.cap)}). The ${O.ps.length} stops left are estimated at <b>${kg(O.est)}</b>, projecting <b style="color:var(--bad)">${pc(proj)}</b>. Household estimates vary by about 15%, so the system keeps a 3% margin.</p>
   ${capRow(tr)}
   <div class="leg2"><span><i class="l-ok"></i>Loaded now</span><span><i class="l-pend"></i>Rest of its route</span><span><i class="l-over"></i>Stops that would move</span><span><i class="l-mk"></i>90% line</span></div>
   ${O.sos?`<div class="note" style="border-left-color:var(--bad)"><b>${tr.id} is broken down</b> (truck SOS). Options updated: only handing all its stops to another truck is possible.</div>`:''}
   <h3 style="font-size:15px">Options</h3>
   ${O.opts.map(o=>{const rec=o.key===O.rec,btn=l=>`<div><button class="btn sm ${rec?'pri':''}" data-act="decide" data-d="${D.id}" data-k="${o.key}">${l}</button></div>`,R=rec?'<span class="tag ok">Recommended</span>':'';
    if(o.kind==='split'){const B=T(o.to);return `<div class="opt ${rec?'rec':''}"><div class="row"><b>Split: ${tr.id} keeps ${o.keep}, ${o.to} takes the last ${o.move}</b>${R}</div>
     <div class="sm">${tr.id} finishes the ${o.keep} stops that still fit, then unloads. The last ${o.move} stops (about ${kg(o.moveEst)}) go to ${esc(B.driver)} on ${o.to}, whose neighboring route covers ${esc(o.brgys.join(', ')||'no barangays yet')} and has <b>${kg(Math.max(0,o.spare))}</b> spare.</div>${capRow(B,o.moveEst,pc(o.after)+' with split')}${btn('Approve split')}</div>`}
    if(o.kind==='handoff'){const B=T(o.to);return `<div class="opt ${rec?'rec':''}"><div class="row"><b>Hand all ${o.move} stops to ${o.to}</b>${R}${o.fits?'':'<span class="tag bad">Not enough room</span>'}<span class="sp"></span><span class="sm mut">${Math.round(o.min)} min away</span></div>
     <div class="sm">${esc(B.driver)} · neighboring route: ${esc(o.brgys.join(', ')||'idle at depot')} · spare after own route <b>${kg(Math.max(0,o.spare))}</b>. Moved stops are added after ${o.to}'s own route, so those residents wait longer.</div>${capRow(B,o.moveEst,pc(o.after)+' with handoff')}${btn('Approve handoff')}</div>`}
    return `<div class="opt ${rec?'rec':''}"><div class="row"><b>${tr.id} unloads at the City MRF, then finishes</b>${R}<span class="sp"></span><span class="sm mut">adds about ${Math.round(o.min)} min</span></div><div class="sm">All ${o.keep} remaining residents get a delay notice and a new arrival estimate.</div>${btn('Approve unload')}</div>`}).join('')}</div>`;
 }else{
  s+=`<div class="card"><h3>${ic('check')}No truck needs a decision right now</h3><p class="sm mut">A decision opens when a truck passes 90% load, or 80% with more waste ahead than room left. Presenter → "Driver's truck jumps to 91% load" forces one.</p></div>`;
  if(D&&D.choice){const o=D.choice;s+=`<div class="card"><h3>Last decision · ${D.id}</h3><p class="sm">${fmtT(D.at)}: ${o.kind==='unload'?`${D.truck} sent to unload at the MRF, then finish`:`${D.moved} stops moved from ${D.truck} to ${o.to}${o.kind==='split'?`; ${D.truck} kept the stops that still fit`:''}`}${D.auto?' (auto-approved)':''}. Raised at ${pc(D.load/D.cap)} load.</p></div>`}
 }
 hx('#rsMain').innerHTML=s;
 hx('#rsSide').innerHTML=`<div class="card"><h3>Fleet capacity</h3><p class="sm mut" style="margin-bottom:8px">Solid: loaded now. Light: rest of today's route. Line: 90%.</p><div class="stack">${S.trucks.map(t=>capRow(t)).join('')}</div></div>`;
}
let zDrawn='';
function dZones(){
 const key=S.zver+'|'+S.ui.filter+'|'+S.day;if(zDrawn===key)return;zDrawn=key;
 const f=S.ui.filter,bs=f==='all'?S.brgys:[Bg(f)];
 const wk=pressesIn('week','all');
 const opts=(v)=>{let o='';for(let m=300;m<=720;m+=30)o+=`<option value="${m}" ${m===v?'selected':''}>${fmtT(m)}</option>`;return o};
 hx('#znList').innerHTML=bs.map(b=>{
  const zs=S.zones.filter(z=>z.brgy===b.id),ps=S.puroks.filter(p=>p.brgy===b.id);
  return `<div class="zcard"><div class="row"><h3 style="font-size:17px;margin:0">${esc(b.name)}</h3><span class="sm mut">${S.hh.filter(h=>h.brgy===b.id).length} households · ${ps.length} puroks</span><span class="sp"></span>${zs.length<4?`<button class="btn sm" data-act="addZone" data-b="${b.id}">Add zone</button>`:''}</div>
   <div class="row sm"><span class="mut">Purok → zone:</span>${ps.map(p=>`<label class="row" style="gap:4px">${p.name}<select data-chg="pz" data-p="${p.id}" aria-label="${p.name} zone">${zs.map(z=>`<option value="${z.id}" ${p.zone===z.id?'selected':''}>${z.name}</option>`).join('')}</select></label>`).join('')}</div>
   ${zs.map(z=>{const pz=ps.filter(p=>p.zone===z.id),nh=S.hh.filter(h=>pz.some(p=>p.id===h.purok)).length,np=wk.filter(x=>pz.some(p=>p.id===x.purok)).length;
    return `<div class="zrow"><div class="row"><b>${z.name}</b><span class="sm mut">${pz.map(p=>p.name).join(', ')||'no puroks yet'} · ${nh} households · ${np} bin-full presses this week</span><span class="sp"></span><span class="sm row" style="gap:4px">Window <select data-chg="win0" data-z="${z.id}" aria-label="Window start">${opts(z.win[0])}</select>–<select data-chg="win1" data-z="${z.id}" aria-label="Window end">${opts(z.win[1])}</select></span></div>
     ${TYK.map(t=>`<div class="days"><span class="sm"><b>Pickup days</b></span>${DAYS.map((d,i)=>`<button class="${t} ${z.sch[t].includes(i)?'on':''}" data-act="zDay" data-z="${z.id}" data-t="${t}" data-d="${i}" aria-pressed="${z.sch[t].includes(i)}" aria-label="Pickup ${DAYL[i]}">${d}</button>`).join('')}<span class="sm mut num" style="text-align:right">${z.sch[t].length}×/wk</span></div>`).join('')}</div>`}).join('')}</div>`;
 }).join('');
}
function dEval(){
 const f=S.ui.filter,p=S.ui.evP,m=metrics(f,p);
 $('#evH').textContent=`Service evaluation${f==='all'?'':' · '+Bg(f).name}`;
 $$('[data-act=evP]').forEach(b=>b.setAttribute('aria-pressed',b.dataset.p===p));
 const pl=p==='today'?'today':'this week';
 let s=`<div class="tiles">
  <div class="tile"><b>${m.on==null?'–':pc(m.on)}</b><span>On-time rate ${pl}</span></div>
  <div class="tile"><b style="color:var(--bad)">${m.missed}</b><span>Missed stops ${pl}</span></div>
  <div class="tile"><b>${m.resp==null?'–':fmtD(m.resp)}</b><span>Avg response to priority reports (${m.nResp})</span></div>
  <div class="tile"><b>${m.press}</b><span>Bin-full presses ${pl}</span></div>
  <div class="tile"><b>${m.avg==null?'–':m.avg.toFixed(1)+'★'}</b><span>Resident rating (${m.nRate} ratings)</span></div></div>`;
 const rows=S.brgys.map(b=>({b,m:metrics(b.id,p)}));
 const best=k=>rows.filter(r=>r.m[k]!=null).sort((a,b)=>b.m[k]-a.m[k])[0]?.b.id;
 const bOn=best('on'),bAvg=best('avg');
 s+=`<div class="card"><h3>Barangay comparison · ${pl}</h3><div class="tbl"><table><thead><tr><th>Barangay</th><th class="n">Collected</th><th class="n">On-time</th><th class="n">Missed</th><th class="n">Avg response</th><th class="n">Bin-full</th><th>Resident rating</th></tr></thead><tbody>
  ${rows.map(({b,m:x})=>`<tr class="${b.id===f?'hl':''}"><td><b>${esc(b.name)}</b></td><td class="n">${x.done}/${x.sched}</td><td class="n" ${b.id===bOn?'style="color:var(--ok);font-weight:700"':''}>${x.on==null?'–':pc(x.on)}</td><td class="n" ${x.missed?'style="color:var(--bad)"':''}>${x.missed}</td><td class="n">${x.resp==null?'–':fmtD(x.resp)}</td><td class="n">${x.press}</td><td class="nw">${x.avg==null?'<span class="mut">–</span>':`${stars(x.avg)} <b class="num" ${b.id===bAvg?'style="color:var(--ok)"':''}>${x.avg.toFixed(1)}</b> <span class="mut sm">(${x.nRate})</span>`}</td></tr>`).join('')}</tbody></table></div></div>`;
 const gaps=rows.filter(r=>r.m.on!=null&&r.m.avg!=null).map(r=>({...r,g:r.m.avg/5-r.m.on})).sort((a,b)=>a.g-b.g);
 if(gaps[0]&&gaps[0].g<-.12){const g=gaps[0];s+=`<div class="note"><b>${esc(g.b.name)}</b> is ${pc(g.m.on)} on time by the system's count, but residents give it ${g.m.avg.toFixed(1)}★. The gap is worth a look: check the skip reasons below and the bin-full map.</div>`}
 const rts=S.rates.filter(r=>(p==='today'?r.day===S.day:r.day<=S.day)&&(f==='all'||r.brgy===f)).sort((a,b)=>b.day-a.day||b.t-a.t).slice(0,14);
 s+=`<div class="card"><h3>Latest resident ratings</h3>${rts.map(r=>{const h=H(r.hh);return `<div class="rt"><div><div class="row">${stars(r.stars)}<b>${esc(hn(h))}</b><span class="sm mut">${esc(Bg(r.brgy).name)} · ${DAYS[r.day]} ${fmtT(r.t)}</span></div><div class="row" style="margin-top:4px">${r.tags.map(t=>`<span class="tag ${NEG.includes(t)?'bad':'ok'}">${esc(t)}</span>`).join('')}</div>${r.note?`<p class="sm rnote">"${esc(r.note)}"</p>`:''}</div>
  ${r.status==='skipped'?`<div class="why sm"><b>Skipped stop.</b> Driver's reason: "${esc(r.reason)}"${r.drv?` · ${r.truck}, ${esc(r.drv)}`:''}</div>`:`<div class="sm mut rtm">Collected${r.truck?' by '+r.truck:''}</div>`}</div>`}).join('')||'<p class="empty">No ratings yet.</p>'}</div>`;
 const wkE=S.emg.filter(e=>f==='all'||e.brgy===f),wkD=S.dump.filter(r=>f==='all'||r.brgy===f),cl=wkD.filter(r=>r.status==='cleared'),he=wkE.filter(e=>e.helpAt!=null);
 s+=`<div class="card"><h3>Incidents this week</h3><div class="tiles"><div class="tile"><b>${wkE.length}</b><span>Truck emergencies${he.length?` · avg ${fmtD(sum(he,e=>e.helpAt-e.t)/he.length)} to send help`:''}</span></div><div class="tile"><b>${S.closures.filter(c=>f==='all'||c.brgy===f).length}</b><span>Road closures reported</span></div><div class="tile"><b>${wkD.length}</b><span>Illegal dumping reports · ${cl.length} cleared${cl.length?`, avg ${fmtD(sum(cl,r=>r.rt)/cl.length)}`:''}</span></div></div></div>`;
 hx('#evBody').innerHTML=s;
}
/* ================= weekly report (for the LGU's monthly report) ================= */
const MISSR=[...SKIPR,'Not reached in pickup window'];
const MOBIL={
 'No bin out':'Info drive on pickup days and the pickup window (barangay announcement, purok leaders)',
 'Road blocked / no access':'Clear access with the City Engineering Office and traffic aides; plan a smaller vehicle for tight streets',
 'Unsafe to collect':'Joint site check with the barangay; review the crew\'s safety gear',
 'Gate locked / bin not reachable':'Ask households to put bins at the curb; purok leaders follow up house by house',
 'Not reached in pickup window':'Add a truck or a second trip on heavy days; review route length and the pickup window'};
/* the artifact viewer only allows saving files through its downloads capability; elsewhere a plain blob link works */
let DLS=null;try{window.claude?.use?.('downloads')?.then(d=>{DLS=d}).catch(()=>{})}catch(e){}
const wkStart=w=>new Date(2026,11,7+7*w);
const wkLabel=w=>{const a=wkStart(w),b=new Date(a);b.setDate(a.getDate()+6);const m=x=>x.toLocaleDateString('en-US',{month:'short'});return `${m(a)} ${a.getDate()}–${m(b)===m(a)?'':m(b)+' '}${b.getDate()}`};
/* One week's numbers for a barangay (or all). Uses the live simulation for the current week. */
function weekData(f,tk='all'){
 const inB=x=>f==='all'||x.brgy===f,inT=x=>tk==='all'||x.truck===tk||x.truckWas===tk,ok=x=>inB(x)&&inT(x);
 const recs=[...S.past,...allToday()].filter(s=>!s.priority&&ok(s));
 const isMiss=s=>s.status==='skipped'||(s.status==='pending'&&s.day===S.day&&S.t>winEnd(s));
 const miss=recs.filter(isMiss),byDay=[0,1,2,3,4,5,6].map(d=>d>S.day?null:miss.filter(s=>s.day===d).length);
 const reasons=Object.fromEntries(MISSR.map(r=>[r,0]));
 for(const s of miss){const r=s.status==='pending'?'Not reached in pickup window':(s.reason||'Not reached in pickup window');reasons[r]=(reasons[r]||0)+1}
 const rts=S.rates.filter(ok),dist=[1,2,3,4,5].map(n=>rts.filter(r=>r.stars===n).length);
 const tags={};for(const r of rts)for(const t of r.tags)tags[t]=(tags[t]||0)+1;
 const done=recs.filter(s=>s.status==='done'),reps=S.reps.filter(ok),res=reps.filter(r=>r.status==='resolved');
 const m={sched:recs.length,done:done.length,pending:recs.filter(s=>s.status==='pending'&&!isMiss(s)).length,
  on:(done.length+miss.length)?done.filter(s=>s.t<=winEnd(s)).length/(done.length+miss.length):null,
  resp:res.length?sum(res,r=>r.rt)/res.length:null,kgs:sum(done,s=>s.w||0)};
 return {m,byDay,miss:miss.length,reasons,dist,nRate:rts.length,avg:rts.length?sum(rts,r=>r.stars)/rts.length:null,tags,
  notes:rts.filter(r=>r.note).sort((a,b)=>a.stars-b.stars||b.day-a.day||b.t-a.t),
  brgys:[...new Set(recs.map(s=>s.brgy))],
  brq:S.reps.filter(r=>r.kind==='brgy'&&ok(r)).length,resRep:S.reps.filter(r=>r.kind!=='brgy'&&ok(r)).length,
  emg:S.emg.filter(ok).length,dump:tk==='all'?S.dump.filter(inB).length:0};
}
const topReason=x=>{const t=Object.entries(x.reasons).sort((p,q)=>q[1]-p[1])[0];return t&&t[1]?t[0]:''};
/* Three earlier weeks, made up (seeded), so the LGU can see a month. */
function seedWeekHist(){
 S.wkHist=withSeed(4242,()=>[3,2,1].map(k=>{
  const rows={};
  for(const b of S.brgys){
   const sched=S.hh.filter(h=>h.brgy===b.id).length*2,p=(1-b.q)*rr(.75,1.35),missed=Math.round(sched*p);
   const reasons=Object.fromEntries(MISSR.map(r=>[r,0]));for(let i=0;i<missed;i++)reasons[pick(MISSR)]++;
   const nRate=Math.round(sched*rr(.18,.3));
   rows[b.id]={sched,missed,done:sched-missed,avg:Math.max(1,Math.min(5,b.rb+rr(-.35,.2))),nRate,reasons,brq:rnd()<.3?1:0};
  }
  return {w:-k,rows};
 }));
}
function weekRow(rows,f,tk='all'){
 const L=Object.entries(rows).filter(([b])=>(f==='all'||b===f)&&(tk==='all'||ownerTruck('mix',b)?.id===tk)).map(x=>x[1]),nR=sum(L,r=>r.nRate);
 const reasons={};for(const r of L)for(const k in r.reasons)reasons[k]=(reasons[k]||0)+r.reasons[k];
 return {sched:sum(L,r=>r.sched),done:sum(L,r=>r.done),missed:sum(L,r=>r.missed),nRate:nR,avg:nR?sum(L,r=>r.avg*r.nRate)/nR:null,reasons,brq:sum(L,r=>r.brq||0)};
}
function archiveWeek(){
 const rows={};
 for(const b of S.brgys){const d=weekData(b.id);rows[b.id]={sched:d.m.sched,done:d.m.done,missed:d.miss,avg:d.avg??0,nRate:d.nRate,reasons:d.reasons,brq:d.brq}}
 S.wkHist.push({w:S.wk,rows});while(S.wkHist.length>3)S.wkHist.shift();
}
const hbar=(label,v,max,cls='',tip)=>`<div class="hb" title="${esc(tip||label+': '+v)}"><span class="hbl">${label}</span><span class="hbt"><i class="${cls}" style="width:${max?Math.max(v?2:0,v/max*100):0}%"></i></span><b class="num">${v}</b></div>`;
function dWeek(){
 const f=S.ui.filter,B=f==='all'?null:Bg(f),tk=S.ui.wkT||'all',TK=tk==='all'?null:T(tk),d=weekData(f,tk),m=d.m;
 $('#wkH').textContent=`Weekly report${B?' · '+B.name:''}${TK?' · '+TK.id:''}`;
 $('#wkTruck').value=tk;
 $('#wkP').textContent=`Week of ${wkLabel(S.wk||0)}, ${S.day<6?'so far (Mon to '+DAYS[S.day]+')':'full week'} · ${B?'Barangay '+B.name:'all 6 featured barangays'}${TK?` · truck ${TK.id}, driver ${TK.driver}`:''}. Print it or download the numbers to build CENRO's monthly report.`;
 let s=`<div class="tiles wkt">
  <div class="tile"><b style="color:var(--bad)">${d.miss}</b><span>Missed pickups (skipped or not reached)</span></div>
  <div class="tile"><b>${m.done}<small>/${m.sched}</small></b><span>Stops collected${m.pending?` (${m.pending} still on today's routes)`:''}</span></div>
  <div class="tile"><b>${m.on==null?'–':pc(m.on)}</b><span>On-time rate</span></div>
  <div class="tile"><b>${d.avg==null?'–':d.avg.toFixed(1)+'★'}</b><span>Resident rating (${d.nRate} ratings)</span></div>
  <div class="tile"><b>${m.resp==null?'–':fmtD(m.resp)}</b><span>Avg time to fix a reported miss</span></div>
  <div class="tile"><b>${kg(m.kgs)}</b><span>Garbage collected (weight sensors)</span></div></div>`;
 const mx=Math.max(1,...d.byDay.map(v=>v||0));
 s+=`<div class="g2 wkg"><div class="card"><h3>Missed pickups by day</h3><div class="vb" role="img" aria-label="Missed pickups by day: ${d.byDay.map((v,i)=>DAYS[i]+' '+(v==null?'not yet':v)).join(', ')}">${d.byDay.map((v,i)=>`<div class="vbc ${v==null?'fut':''}" title="${DAYL[i]}: ${v==null?'not yet':v+' missed'}"><b class="num">${v==null?'':v}</b><span class="vbt"><i style="height:${v?Math.max(4,v/mx*100):0}%"></i></span><span class="sm">${DAYS[i]}</span></div>`).join('')}</div></div>`;
 const rs=MISSR.map(r=>[r,d.reasons[r]||0]).sort((a,b)=>b[1]-a[1]),rmx=Math.max(1,...rs.map(r=>r[1]));
 s+=`<div class="card"><h3>Why pickups were missed</h3><div class="hbs">${rs.map(([r,v])=>hbar(esc(r),v,rmx,'',`${r}: ${v} missed (${d.miss?pc(v/d.miss):'0%'})`)).join('')}</div><p class="sm mut" style="margin-top:6px">Driver's skip reason in the app. "Not reached" means the pickup window passed with no truck.</p></div></div>`;
 const dmx=Math.max(1,...d.dist);
 const neg=NEG.map(t=>[t,d.tags[t]||0]).filter(x=>x[1]).sort((a,b)=>b[1]-a[1]);
 s+=`<div class="g2 wkg"><div class="card"><h3>Resident ratings</h3><div class="hbs">${[5,4,3,2,1].map(n=>hbar(n+'★',d.dist[n-1],dmx,n<=2?'lo':'',`${n} star${n>1?'s':''}: ${d.dist[n-1]} ratings`)).join('')}</div>
  ${neg.length?`<p class="sm" style="margin-top:8px"><b>Top complaints:</b> ${neg.map(([t,v])=>`${esc(t)} (${v})`).join(' · ')}</p>`:''}</div>
  <div class="card"><h3>What residents said</h3>${d.notes.slice(0,5).map(r=>`<div class="wkq"><div class="row">${stars(r.stars)}<span class="sm mut">${esc(hn(H(r.hh)))} · ${esc(Bg(r.brgy).name)} · ${DAYS[r.day]}</span></div><p class="sm rnote">"${esc(r.note)}"</p></div>`).join('')||'<p class="empty">No written comments yet this week.</p>'}${d.notes.length>5?`<p class="sm mut">${d.notes.length-5} more in Service evaluation.</p>`:''}</div></div>`;
 // what to mobilize: biggest reasons first, with the barangay where it happens most
 const acts=rs.filter(r=>r[1]>0).slice(0,3).map(([r,v])=>{
  const top=f==='all'?S.brgys.map(b=>[b,weekData(b.id,tk).reasons[r]||0]).sort((a,b)=>b[1]-a[1])[0]:null;
  return `<li><b>${esc(r)}</b> · ${v} missed${top&&top[1]?`, most in ${esc(top[0].name)} (${top[1]})`:''}<br><span class="sm">${esc(MOBIL[r]||'Review with the barangay and crew')}</span></li>`});
 if(d.emg)acts.push(`<li><b>Truck emergencies</b> · ${d.emg} this week<br><span class="sm">Schedule a maintenance check for the trucks involved</span></li>`);
 if(d.dump)acts.push(`<li><b>Illegal dumping</b> · ${d.dump} reports<br><span class="sm">Send cleanup crews and post no-dumping signs at repeat spots</span></li>`);
 if(f==='all'&&!TK){const low=S.brgys.map(b=>({b,a:weekData(b.id).avg})).filter(x=>x.a!=null).sort((a,b)=>a.a-b.a)[0];if(low&&low.a<3.8)acts.push(`<li><b>Low resident rating in ${esc(low.b.name)}</b> · ${low.a.toFixed(1)}★<br><span class="sm">Meet the crew and barangay officials; read the residents' comments together</span></li>`)}
 if(!TK){const lowT=S.trucks.map(t=>({t,x:weekData(f,t.id)})).filter(o=>o.x.avg!=null&&o.x.nRate>=2).sort((a,b)=>a.x.avg-b.x.avg)[0];if(lowT&&lowT.x.avg<3.6)acts.push(`<li><b>Lowest-rated crew: ${lowT.t.id}, ${esc(lowT.t.driver)}</b> · ${lowT.x.avg.toFixed(1)}★, ${lowT.x.miss} missed<br><span class="sm">Ride along or coach the crew; check the route length and the skip reasons</span></li>`)}
 s+=`<div class="card wkm"><h3>${ic('flag')}What to mobilize next week</h3>${acts.length?`<ol class="stack">${acts.join('')}</ol>`:'<p class="empty">Nothing stands out this week.</p>'}<p class="sm mut">Suggestions from the numbers above. CENRO and the barangays decide.</p></div>`;
 {const rows=S.trucks.map(t=>({t,d:weekData(f,t.id)})).filter(r=>r.d.m.sched||r.d.nRate);
  s+=`<div class="card"><h3>By truck and driver</h3><div class="tbl"><table><thead><tr><th>Truck · driver</th><th>Barangays</th><th class="n">Collected</th><th class="n">Missed</th><th>Main reason</th><th class="n">On-time</th><th class="n">Rating</th><th class="n">Comments</th></tr></thead><tbody>
   ${rows.map(({t,d:x})=>`<tr class="${t.id===tk?'hl':''}"><td><button class="lnk" data-act="wkT" data-t="${t.id===tk?'all':t.id}" aria-pressed="${t.id===tk}" title="${t.id===tk?'Show all trucks':'Show only this truck'}"><b>${t.id}</b> · ${esc(t.driver)}</button></td><td class="sm">${x.brgys.map(b=>esc(Bg(b).name)).join(', ')}</td><td class="n">${x.m.done}/${x.m.sched}</td><td class="n" ${x.miss?'style="color:var(--bad)"':''}>${x.miss}</td><td class="sm">${esc(topReason(x))||'<span class="mut">–</span>'}</td><td class="n">${x.m.on==null?'–':pc(x.m.on)}</td><td class="n">${x.avg==null?'–':x.avg.toFixed(1)+'★'} <span class="mut sm">(${x.nRate})</span></td><td class="n">${x.notes.length}</td></tr>`).join('')||'<tr><td colspan="8" class="mut">No trucks served this area this week.</td></tr>'}</tbody></table></div><p class="sm mut" style="margin-top:6px">Tap a truck to see the whole report for that driver only.</p></div>`;}
 if(f==='all'&&!TK){
  const rows=S.brgys.map(b=>({b,d:weekData(b.id)}));
  s+=`<div class="card"><h3>By barangay</h3><div class="tbl"><table><thead><tr><th>Barangay</th><th class="n">Collected</th><th class="n">Missed</th><th>Main reason</th><th class="n">Rating</th><th class="n">Brgy requests</th></tr></thead><tbody>
   ${rows.map(({b,d:x})=>{const top=Object.entries(x.reasons).sort((p,q)=>q[1]-p[1])[0];return `<tr><td><b>${esc(b.name)}</b></td><td class="n">${x.m.done}/${x.m.sched}</td><td class="n" ${x.miss?'style="color:var(--bad)"':''}>${x.miss}</td><td class="sm">${top&&top[1]?esc(top[0]):'<span class="mut">–</span>'}</td><td class="n">${x.avg==null?'–':x.avg.toFixed(1)+'★'} <span class="mut sm">(${x.nRate})</span></td><td class="n">${x.brq}</td></tr>`}).join('')}</tbody></table></div></div>`;
 }
 // the month: three earlier weeks (simulated) + this week
 const cur={sched:m.sched,done:m.done,missed:d.miss,avg:d.avg,nRate:d.nRate,brq:d.brq},wks=[...S.wkHist.map(W=>({w:W.w,...weekRow(W.rows,f,tk)})),{w:S.wk||0,...cur,now:true}];
 const tot={sched:sum(wks,x=>x.sched),done:sum(wks,x=>x.done),missed:sum(wks,x=>x.missed),nRate:sum(wks,x=>x.nRate),brq:sum(wks,x=>x.brq)};
 tot.avg=tot.nRate?sum(wks,x=>(x.avg||0)*x.nRate)/tot.nRate:null;
 s+=`<div class="card"><h3>Last 4 weeks, for the monthly report</h3><div class="tbl"><table><thead><tr><th>Week</th><th class="n">Collected</th><th class="n">Missed</th><th class="n">Missed rate</th><th class="n">Rating</th><th class="n">Brgy requests</th></tr></thead><tbody>
  ${wks.map(x=>`<tr class="${x.now?'hl':''}"><td>${wkLabel(x.w)}${x.now?' <span class="tag">this week</span>':''}</td><td class="n">${x.done}/${x.sched}</td><td class="n">${x.missed}</td><td class="n">${x.sched?pc(x.missed/x.sched):'–'}</td><td class="n">${x.avg==null?'–':x.avg.toFixed(1)+'★'}</td><td class="n">${x.brq}</td></tr>`).join('')}
  <tr class="tot"><td><b>4-week total</b></td><td class="n"><b>${tot.done}/${tot.sched}</b></td><td class="n"><b>${tot.missed}</b></td><td class="n"><b>${tot.sched?pc(tot.missed/tot.sched):'–'}</b></td><td class="n"><b>${tot.avg==null?'–':tot.avg.toFixed(1)+'★'}</b></td><td class="n"><b>${tot.brq}</b></td></tr></tbody></table></div>
  <p class="sm mut" style="margin-top:6px">Earlier weeks are simulated${TK?` (counted by the barangays ${TK.id} normally serves)`:''}. Other numbers this week: ${d.resRep} missed-pickup report${d.resRep===1?'':'s'} from residents, ${d.brq} pickup request${d.brq===1?'':'s'} from barangay officials, ${d.emg} truck emergenc${d.emg===1?'y':'ies'}${TK?'':`, ${d.dump} illegal dumping report${d.dump===1?'':'s'}`}.</p></div>`;
 hx('#wkBody').innerHTML=s;
}
function weekCSV(){
 const f=S.ui.filter,tk=S.ui.wkT||'all',d=weekData(f,tk),q=v=>`"${String(v).replace(/"/g,'""')}"`,L=[['HAKOT weekly report (simulated data)'],['Week',wkLabel(S.wk||0)],['Area',f==='all'?'All featured barangays':'Barangay '+Bg(f).name],['Truck',tk==='all'?'All trucks':`${tk} (driver ${T(tk).driver})`],[]];
 L.push(['Measure','Value'],['Stops scheduled',d.m.sched],['Stops collected',d.m.done],['Missed pickups',d.miss],['On-time rate',d.m.on==null?'':pc(d.m.on)],['Average rating',d.avg==null?'':d.avg.toFixed(2)],['Ratings',d.nRate],['Garbage collected (kg)',Math.round(d.m.kgs)],['Resident missed-pickup reports',d.resRep],['Barangay pickup requests',d.brq],['Truck emergencies',d.emg],['Illegal dumping reports',d.dump],[]);
 L.push(['Day','Missed pickups'],...d.byDay.map((v,i)=>[DAYL[i],v==null?'':v]),[]);
 L.push(['Reason missed','Count'],...MISSR.map(r=>[r,d.reasons[r]||0]),[]);
 L.push(['Stars','Ratings'],...[5,4,3,2,1].map(n=>[n,d.dist[n-1]]),[]);
 L.push(['Barangay','Scheduled','Collected','Missed','Avg rating','Ratings','Barangay requests'],...S.brgys.filter(b=>f==='all'||b.id===f).map(b=>{const x=weekData(b.id,tk);return [b.name,x.m.sched,x.m.done,x.miss,x.avg==null?'':x.avg.toFixed(2),x.nRate,x.brq]}),[]);
 L.push(['Truck','Driver','Barangays','Scheduled','Collected','Missed','Main reason','On-time rate','Avg rating','Ratings','Comments'],...S.trucks.filter(t=>tk==='all'||t.id===tk).map(t=>{const x=weekData(f,t.id);return [t.id,t.driver,x.brgys.map(b=>Bg(b).name).join('; '),x.m.sched,x.m.done,x.miss,topReason(x),x.m.on==null?'':pc(x.m.on),x.avg==null?'':x.avg.toFixed(2),x.nRate,x.notes.length]}).filter(r=>r[3]||r[9]),[]);
 L.push(['Resident comments'],['Stars','Barangay','Truck','Day','Comment'],...d.notes.map(r=>[r.stars,Bg(r.brgy).name,r.truck||'',DAYS[r.day],r.note]));
 return L.map(r=>r.map(q).join(',')).join('\r\n');
}
/* ================= emergencies, road closures and illegal dumping (dashboard + forms) ================= */
function emgCard(E){
 const tr=T(E.truck),open=['open','help'].includes(E.status),left=open?pend(tr).length:0,mv=open&&left?emgMoveOpts(E):[];
 const steps=[['Reported',true],['Help sent',E.helpAt!=null],['Truck back on the road',E.status==='resolved']];
 const tag=open?'<span class="tag bad">Open</span>':E.status==='cancelled'?'<span class="tag">Cancelled by driver</span>':`<span class="tag ok">${ic('check')}Resolved in ${fmtD(E.rt)}</span>`;
 return `<div class="pqi ${open?'pending':''}"><div class="row"><h4>${E.id} · ${E.truck} · ${esc(E.kind)}</h4>${tag}<span class="sp"></span><span class="sm mut">${fmtT(E.t)}</span></div>
  <div class="sm">Driver ${esc(E.driver)} · ${ic('pin')} ${esc(where(E))} · load at alert ${kg(E.load)}${open?` · ${left} stops waiting`:''}</div>
  ${stepper(steps)}
  ${E.helpAt!=null&&open?`<div class="sm"><b>${esc(E.helpLabel)}</b> ${E.arrived?'arrived on site':`on the way · ETA ${fmtT(S.t+E.helpEta-ABS())}`}</div>`:''}
  ${E.moved?`<div class="sm">${E.moved} stops moved to ${E.to}.</div>`:''}
  ${open?`<div class="row">${E.status==='open'?`<button class="btn sm pri" data-act="emgHelp" data-e="${E.id}">${ic('truck')}${E.resp==='resp'?'Alert City DRRMO responders':'Send mechanic'}</button>`:''}${left?(mv.length?mv.slice(0,2).map((c,i)=>`<button class="btn sm" data-act="emgMove" data-e="${E.id}" data-t="${c.to}">${ic('swap')}Move ${left} stops → ${c.to}${i===0?' (suggested)':''}</button>`).join(''):'<span class="sm mut">No truck has room for its stops right now.</span>'):''}<button class="btn sm" data-act="emgEnd" data-e="${E.id}">${ic('check')}Mark back on the road</button></div>`:''}</div>`;
}
function dEmgSec(){
 const ord=e=>['open','help'].includes(e.status)?0:1;
 const today=S.emg.filter(e=>e.day===S.day).sort((a,b)=>ord(a)-ord(b)||b.t-a.t),earlier=S.emg.filter(e=>e.day<S.day).slice(-3).reverse();
 let s='';
 if(!today.some(e=>ord(e)===0))s+=`<div class="card"><h3>${ic('check')}No open emergencies</h3><p class="sm mut">When a driver taps SOS, the alert lands here and as a red banner on every dashboard screen, with the truck's location, load and stops left.</p></div>`;
 s+=today.map(emgCard).join('');
 if(earlier.length)s+=`<div class="card"><h3>Earlier this week</h3>${earlier.map(E=>`<div class="sm" style="padding:6px 0;border-bottom:1px solid var(--line)"><b>${E.id}</b> · ${DAYS[E.day]} ${fmtT(E.t)} · ${E.truck} · ${esc(E.kind)} · ${esc(E.bname)} · ${E.status==='resolved'?`resolved in ${fmtD(E.rt)}`:esc(E.status)}</div>`).join('')}</div>`;
 hx('#emMain').innerHTML=s;
 const act=S.closures.filter(c=>c.status==='active'),past=S.closures.filter(c=>c.status!=='active').slice(-3).reverse();
 let r=`<div class="card"><h3>${ic('cone')}Closed roads (${act.length})</h3>${act.map(c=>`<div class="clr"><div><b>${esc(c.kind)}</b> · ${esc(c.street)}, ${esc(c.bname)}<div class="sm mut">${c.id} · since ${DAYS[c.day]} ${fmtT(c.t)} · reported by ${esc(c.by)}</div></div><button class="btn sm" data-act="reopen" data-c="${c.id}">Reopen</button></div>`).join('')||'<p class="sm mut">No roads closed.</p>'}${past.length?`<p class="sm mut" style="margin-top:6px">Reopened: ${past.map(c=>`${esc(c.street)} (${esc(c.kind.toLowerCase())})`).join(', ')}</p>`:''}</div>`;
 const P=S.ui.cpick;
 if(P!=null){const [mx,my]=edgeMid(P);r+=`<div class="card" style="box-shadow:inset 4px 0 0 var(--warn)"><h3>Close this road?</h3><p class="sm"><b>${esc(nm(P)||'Unnamed road')}</b>, ${esc(brgyAt(mx,my).name)}. Trucks reroute around it right away and drivers are told.</p><div class="row" style="margin-top:6px">${RKIND.slice(0,3).map(k=>`<button class="btn sm" data-act="cenroClose" data-k="${esc(k)}">${esc(k)}</button>`).join('')}<button class="btn sm" data-act="cpickX">Cancel</button></div></div>`}
 else r+=`<p class="sm mut">Tap a road on the map to close it, for example during a flood advisory. Trucks reroute around it right away.</p>`;
 hx('#emSide').innerHTML=r;
}
const DORD={new:0,inspect:1,cleanup:2,cleared:3,dismissed:4};
function dumpList(){const f=S.ui.filter,all=S.dump.filter(r=>f==='all'||r.brgy===f);return (S.ui.duP==='open'?all.filter(r=>DORD[r.status]<3):all).sort((a,b)=>DORD[a.status]-DORD[b.status]||b.abs-a.abs)}
function dumpTag(R){return {new:'<span class="tag bad">New</span>',inspect:R.verified?'<span class="tag warn">Verified</span>':'<span class="tag warn">Inspector sent</span>',cleanup:'<span class="tag warn">Cleanup crew sent</span>',cleared:`<span class="tag ok">${ic('check')}Cleared</span>`,dismissed:'<span class="tag">Closed</span>'}[R.status]}
function dumpCard(R){
 const b=(k,l,pri)=>`<button class="btn sm ${pri?'pri':''}" data-act="duDo" data-k="${k}" data-id="${R.id}">${l}</button>`;
 let x='';
 if(R.status==='new')x=`<div class="row">${b('clean',ic('truck')+'Send cleanup crew',1)}${b('inspect',ic('users')+'Send inspector')}${b('dismiss','Dismiss')}</div>`;
 if(R.status==='inspect')x=`<div class="sm">${R.verified?'Inspector verified the dump site.':`Inspector on the way · ETA ${fmtT(S.t+R.inspEta-ABS())}`}</div><div class="row">${b('clean',ic('truck')+'Send cleanup crew',1)}${R.referred?'':b('refer',ic('users')+'Refer to barangay')}${b('dismiss','Dismiss')}</div>`;
 if(R.status==='cleanup')x=`<div class="sm">Cleanup crew ETA <b>${fmtT(S.t+R.crewEta-ABS())}</b></div><div class="row">${b('clear',ic('check')+'Mark cleared',1)}${R.referred?'':b('refer',ic('users')+'Refer to barangay')}</div>`;
 if(R.status==='cleared')x=`<div class="sm">${kg(R.kgs)} removed${R.rt?`, ${fmtD(R.rt)} after the report`:''}.</div>`;
 if(R.status==='dismissed')x=`<div class="sm mut">Closed after review.</div>`;
 if(R.referred)x+=`<div class="sm">${ic('users')} Referred to Barangay ${esc(R.bname)} for ordinance enforcement.</div>`;
 return `<div class="pqi dri ${R.status==='new'?'pending':''} ${S.ui.dSel===R.id?'sel':''}" id="dr-${R.id}"><div class="drp">${R.photos.slice(0,3).map(p=>photoHTML(p,'sm')).join('')}</div><div class="stack" style="gap:6px;min-width:0">
  <div class="row"><h4>${R.id} · ${esc(R.kind)}</h4>${dumpTag(R)}<span class="sp"></span><span class="sm mut">${DAYS[R.day]} ${fmtT(R.t)}</span></div>
  <div class="sm">${ic('pin')} ${esc(where(R))}${R.landmark?` · "${esc(R.landmark)}"`:''}</div>
  <div class="sm mut">${esc(R.size)} (${esc((DSIZE.find(s=>s[0]===R.size)||['',''])[1])}) · from ${esc(R.who)}, ${R.by==='res'?'resident':'driver'}${R.note?` · "${esc(R.note)}"`:''}</div>${x}</div></div>`;
}
function dumpSteps(R){return stepper([['Received',true],['Checked',R.verified||['cleanup','cleared'].includes(R.status)],['Cleanup',['cleanup','cleared'].includes(R.status)],['Cleared',R.status==='cleared']])}
function dumpMine(R){
 return `<div class="card"><div class="row"><b>${R.id}</b>${dumpTag(R)}<span class="sp"></span><span class="sm mut">${DAYS[R.day]} ${fmtT(R.t)}</span></div><div class="row" style="margin-top:6px;flex-wrap:nowrap;align-items:flex-start">${R.photos[0]?photoHTML(R.photos[0],'xs'):''}<div class="sm">${esc(R.kind)} · ${esc(R.size)}<br>${esc(where(R))}</div></div>${R.status==='dismissed'?'<p class="sm mut" style="margin-top:6px">Closed after review.</p>':dumpSteps(R)}</div>`;
}
function dDumpSec(){
 const f=S.ui.filter,all=S.dump.filter(r=>f==='all'||r.brgy===f),L=dumpList(),cl=all.filter(r=>r.status==='cleared');
 $('#duH').textContent=`Illegal dumping${f==='all'?'':' · '+Bg(f).name}`;
 $$('#duSeg button').forEach(b=>b.setAttribute('aria-pressed',b.dataset.p===S.ui.duP));
 hx('#duTiles').innerHTML=`<div class="tile"><b style="color:var(--bad)">${all.filter(r=>r.status==='new').length}</b><span>New, waiting for action</span></div><div class="tile"><b>${all.filter(r=>['inspect','cleanup'].includes(r.status)).length}</b><span>Inspector or crew sent</span></div><div class="tile"><b>${cl.length}</b><span>Cleared this week</span></div><div class="tile"><b>${cl.length?fmtD(sum(cl,r=>r.rt||0)/cl.length):'–'}</b><span>Average time to clear</span></div>`;
 hx('#duList').innerHTML=L.map(dumpCard).join('')||`<p class="empty">No ${S.ui.duP==='open'?'open ':''}reports${f==='all'?'':' in '+esc(Bg(f).name)}. Residents and drivers can send one from their apps.</p>`;
 if(S.ui.dScroll&&S.ui.dSel){S.ui.dScroll=false;const el=$('#dr-'+S.ui.dSel);if(el)el.scrollIntoView({block:'nearest'})}
}
function dfHTML(c){const X=c==='res'?'R':'D';return `<div id="dfDone-${X}" hidden></div><div class="stack df" id="dfForm-${X}">
 <div class="dfs"><b>1. Photos</b><span class="sm mut" id="dfPhN-${X}"></span></div>
 <div class="phs" id="dfPh-${X}"></div>
 <div class="row"><label class="btn sm">${ic('camera')}Take or upload photo<input type="file" accept="image/*" capture="environment" multiple data-photo="${c}" hidden></label><button class="btn sm" data-act="dfSample" data-c="${c}">Use sample photo</button></div>
 <div class="dfs"><b>2. Location</b></div>
 <div class="mapbox ph pick" id="mPick${X}"><span class="attr">© OpenStreetMap contributors</span><span class="simnote">Tap the map to move the pin</span></div>
 <p class="sm row" id="dfLoc-${X}" style="flex-wrap:nowrap"></p>
 <div class="row"><button class="btn sm" data-act="dfGps" data-c="${c}">${ic('pin')}Use my location (GPS)</button></div>
 <input class="inp" id="dfLm-${X}" maxlength="120" placeholder="Landmark or exact spot (optional)" aria-label="Landmark or exact spot">
 <div class="dfs"><b>3. What was dumped?</b></div><div class="chips" id="dfKind-${X}"></div>
 <div class="dfs"><b>4. How much?</b></div><div class="chips" id="dfSize-${X}"></div>
 <textarea class="inp" id="dfNote-${X}" rows="2" maxlength="300" placeholder="Other details (optional)" aria-label="Other details"></textarea>
 <button class="btn pri wide" data-act="dfSend" data-c="${c}" id="dfSend-${X}">${ic('flag')}Send report to CENRO</button>
 <p class="sm mut" id="dfHint-${X}"></p>
 <p class="sm mut">Demo: photos stay in this browser and are not uploaded anywhere.</p></div>`}
function dfGps(c){const n=c==='res'?H(S.ui.resHH).node:nodeOf(T(S.ui.drvTruck)),F=S.ui.df[c];F.node=n;F.center=[nx(n),ny(n)]}
function renderDF(c){
 const X=c==='res'?'R':'D',F=S.ui.df[c];
 if(F.node==null)dfGps(c);
 const R0=F.sent&&S.dump.find(r=>r.id===F.sent);$('#dfDone-'+X).hidden=!R0;$('#dfForm-'+X).hidden=!!R0;
 if(R0){hx('#dfDone-'+X).innerHTML=`<div class="card okc"><h3>${ic('check')}Report ${R0.id} sent</h3><p class="sm">CENRO${BR.some(b=>b.id===R0.brgy)?' and Barangay '+esc(R0.bname):''} received your photo and pin at ${esc(where(R0))}. Updates arrive in your ${c==='res'?'inbox':'messages'}.</p>${dumpSteps(R0)}${c==='drv'?`<button class="btn pri wide" data-act="sheetClose" data-s="dfSheet" style="margin-top:10px">${ic('route')}Back to navigation</button>`:''}<button class="btn wide" data-act="dfAgain" data-c="${c}" style="margin-top:8px">${ic('camera')}Report another</button></div>`;return}
 hx('#dfPh-'+X).innerHTML=F.photos.map((p,i)=>`<div class="phw">${photoHTML(p)}<button class="phx" data-act="dfRm" data-c="${c}" data-i="${i}" aria-label="Remove photo ${i+1}">${ic('x')}</button></div>`).join('')||'<p class="sm mut">No photo yet. Add up to 3.</p>';
 $('#dfPhN-'+X).textContent=F.photos.length?`${F.photos.length} of 3`:'';
 const p=placeOf(F.node);
 hx('#dfLoc-'+X).innerHTML=`${ic('pin')}<span>Pin: near <b>${esc(p.street)}</b>, ${esc(p.bname)}</span>`;
 hx('#dfKind-'+X).innerHTML=DKIND.map(k=>`<button data-act="dfKind" data-c="${c}" data-v="${esc(k)}" class="${F.kind===k?'on':''}" aria-pressed="${F.kind===k}">${esc(k)}</button>`).join('');
 hx('#dfSize-'+X).innerHTML=DSIZE.map(([k,d])=>`<button data-act="dfSize" data-c="${c}" data-v="${k}" class="${F.size===k?'on':''}" aria-pressed="${F.size===k}">${k} · ${d}</button>`).join('');
 const miss=[!F.photos.length&&'a photo',!F.kind&&'what was dumped',!F.size&&'how much'].filter(Boolean);
 $('#dfSend-'+X).disabled=!!miss.length;
 $('#dfHint-'+X).textContent=F.err||(miss.length?(F.touched?`Still needed: ${miss.join(', ')}.`:'Add a photo, then say what was dumped and how much.'):'Ready to send.');
}
function dfSend(c){
 const X=c==='res'?'R':'D',F=S.ui.df[c];if(!F.photos.length||!F.kind||!F.size)return;
 const o={by:c==='res'?'res':'drv',node:F.node,landmark:$('#dfLm-'+X).value.trim(),note:$('#dfNote-'+X).value.trim(),kind:F.kind,size:F.size,photos:F.photos.slice()};
 if(c==='res'){const h=H(S.ui.resHH);Object.assign(o,{who:hn(h),hh:h.id})}else{const tr=T(S.ui.drvTruck);Object.assign(o,{who:`${tr.id} · ${tr.driver}`,truck:tr.id})}
 const R=addDump(o);S.ui.df[c]=newDF();S.ui.df[c].sent=R.id;$('#dfLm-'+X).value='';$('#dfNote-'+X).value='';
 if(c==='drv')$('#dfSheet>div').scrollTop=0;else $('#rScr').scrollTop=0;
}

/* ================= presenter ================= */
const STEPS=[
 ['Three apps, one live system','Demo view, press play',()=>{setView('demo');if(!S.running)togglePlay()}],
 ['Resident signs up','Phone code, then a Barangay or PhilSys ID; approve it in ID review',()=>{S.ui.resHH=S.ui.signHH;delete S.reg[S.ui.resHH];suReset();S.ui.resTab='home';S.ui.sec='ids';setView('demo')}],
 ['Resident: the truck is coming','Live ETA and map',()=>{scenario('follow');setView('resident');S.ui.resTab='home'}],
 ['Driver: collect and weigh','Tap Collected; the sensor reading climbs',()=>{setView('driver');S.ui.drvTab='route';S.ui.navOpen=false;const tr=T(S.ui.drvTruck);if(!S.set.manual){S.set.manual=true;$('#setManual').checked=true;S.ui.manualByStep=true}let g=0;while(!busy(tr)&&nextStop(tr)&&!['holding','emergency','done','toMRF','unloading'].includes(tr.status)&&g++<4000)step(.05)}],
 ['Bin-full presses cluster','Dashboard request map',()=>{scenario('cluster');S.ui.sec='req';setView('demo')}],
 ['Skipped stop, missed-pickup report','Skip, then tap Report in the resident app',()=>{scenario('skip');S.ui.sec='pq';setView('demo')}],
 ['Truck full, reassignment','Approve the handoff on the dashboard',()=>{scenario('full');S.ui.sec='rsg';setView('demo')}],
 ['Flooded road, alternative route','The driver reports flooding; the route bends around it',()=>{scenario('flood');S.ui.drvTab='route';S.ui.sec='emg';setView('demo')}],
 ['Emergency: truck breakdown','Driver taps SOS; CENRO responds',()=>{scenario('sos');S.ui.drvTab='route';S.ui.sec='emg';setView('demo')}],
 ['Illegal dumping report','Resident sends a photo and pin; CENRO acts',()=>{scenario('dumpForm');S.ui.sec='dump';setView('demo')}],
 ['Zones and schedules','Editable frequency per zone',()=>{S.ui.sec='zones';setView('dashboard')}],
 ['Service evaluation','System numbers beside resident ratings',()=>{scenario('rate');S.ui.sec='eval';S.ui.evP='week';setView('dashboard')}],
];
function runStep(i){
 i=Math.max(0,Math.min(STEPS.length-1,i));
 if(S.ui.manualByStep&&i!==3){S.set.manual=false;$('#setManual').checked=false;S.ui.manualByStep=false}
 S.ui.steps[i]=true;S.ui.stepCur=i;S.ui.hudOff=false;STEPS[i][2]();if(i!==1)ensureReg(S.ui.resHH);togglePres(false);bump();
}
function renderPres(){
 const cur=S.ui.stepCur,hud=$('#hud');hud.hidden=cur==null||S.ui.hudOff;document.documentElement.toggleAttribute('data-hud',!hud.hidden);
 if(cur!=null)hx('#hudT').innerHTML=`<b>Step ${cur+1}/${STEPS.length} · ${esc(STEPS[cur][0])}</b><span>${esc(STEPS[cur][1])}</span>`;
 $('#hudPrev').disabled=!cur;$('#hudNext').disabled=cur===STEPS.length-1;$('#hudNext').textContent=cur==null?'Start':'Next';
 hx('#pSteps').innerHTML=STEPS.map((s,i)=>`<li class="${S.ui.steps[i]?'done':''}${i===cur?' cur':''}"><div><b>${s[0]}</b><span class="mut">${s[1]}</span></div><button class="btn sm" data-act="step" data-i="${i}">Show</button></li>`).join('');
 $('#pPlay').textContent=S.running?'Pause':'Play';
}
function scenario(k){
 const tr=T(S.ui.drvTruck);
 if(k==='cluster'){const c=S.hh.filter(h=>h.purok==='ld-2');for(let i=0;i<7;i++){const h=pick(c);addPress(h,S.t-ri(0,25),S.day);h.binFull=true}log('7 bin-full presses from Landayan Purok 2 in the last 25 minutes','req','ld');toast('Bin-full presses clustering in Landayan, Purok 2','req')}
 if(k==='press')press(S.ui.resHH);
 if(k==='skip'){
  let st=stopsOf(S.ui.resHH).find(s=>s.status==='pending'&&!s.priority);
  if(!st){const n=pend(tr).find(s=>!s.priority&&!(s.id===tr.cur&&busy(tr)));if(n){S.ui.resHH=n.hh;st=n}}
  if(st){const t=T(st.truck);const isCur=st.id===t.cur;skip(t,st,'No bin out',false,!isCur)}
 }
 if(k==='report'){if(!canReport(S.ui.resHH))scenario('skip');fileReport(S.ui.resHH,'Our bin was out before 6 AM')}
 if(k==='full'){if(!pend(tr).length){toast(`${tr.id} has no stops left. Pick another truck in the driver app.`,'live');return}tr.load=Math.max(tr.load,Math.round(tr.cap*.91));const D=openDec(tr);if(!D)makeDecision(tr)}
 if(k==='rate'){const done=allToday().filter(s=>s.status!=='pending'&&!s.rated&&s.hh!==S.ui.resHH);for(let i=0;i<5&&done.length;i++){const st=done.splice(Math.floor(rnd()*done.length),1)[0];autoRate(H(st.hh),st)}log('New resident ratings received','rate')}
 if(k==='follow'){const tr2=T(S.ui.drvTruck),ps=pend(tr2).filter(s=>!s.priority);const st=ps[Math.min(3,ps.length-1)];if(st){S.ui.resHH=st.hh;S.ui.rate={stars:0,tags:[],note:''};S.ui.rUnread=0}}
 if(k==='sos'){if(!openEmg(tr))raiseEmg(tr,"Truck breakdown / won't start")}
 if(k==='flood'){if(tr.status==='emergency'){toast(`${tr.id} is stopped for an emergency. Pick another truck in the driver app.`,'emg');return}if(!closeAhead(tr,'Flooded',true))toast('No road ahead of this truck to close.','emg')}
 if(k==='dumpForm'){const h=H(S.ui.resHH),F=S.ui.df.res=newDF();let n=h.node;withSeed(99+S.dump.length,()=>{for(let i=0;i<4;i++){const es=ADJ[n];const e=C.edges[es[Math.floor(rnd()*es.length)]];n=e[0]===n?e[1]:e[0]}});F.node=n;F.center=[h.x,h.y];F.photos=[{s:0}];F.kind=DKIND[0];F.size='Medium';$('#dfLm-R').value='Vacant lot beside the creek';S.ui.resTab='report';$('#rScr').scrollTop=0}
 if(k==='day')nextDay();
 if(k==='verify')ensureReg(S.ui.resHH);
 if(k==='signout'){delete S.reg[S.ui.resHH];suReset()}
 if(['press','skip','report','follow','dumpForm'].includes(k))ensureReg(S.ui.resHH);
 bump();
}
function nextDay(){
 for(const s of allToday()){if(s.status==='pending'){s.status='skipped';s.reason='Not reached in pickup window'}S.past.push(s)}
 S.decs.forEach(d=>{if(d.status==='open')d.status='expired'});
 S.emg.forEach(E=>{if(['open','help'].includes(E.status)){E.status='resolved';E.done=S.t;E.rt=ABS()-E.abs;E.by='overnight'}});S.trucks.forEach(t=>{t.emgId=null;t.detour=null});
 S.dump.forEach(R=>{if(R.status==='cleanup')dumpClear(R)});
 S.day++;S.advanced=true;
 if(S.day>6){archiveWeek();S.day=0;S.wk=(S.wk||0)+1;S.past=[];S.press=[];S.rates=[];S.reps=S.reps.filter(r=>r.status==='pending');S.emg=[];S.dump=S.dump.filter(r=>['new','inspect'].includes(r.status));S.closures=S.closures.filter(c=>c.status==='active')}
 S.t=405;S.later=[];genRoutes(S.day);
 log(`New service day: ${DAYL[S.day]}. Routes rebuilt from the zone schedules.`,'day');
 S.ui.rate={stars:0,tags:[],note:''};
}

/* ================= view, actions, events ================= */
function setView(v){
 S.ui.view=v;$('#stage').dataset.v=v;
 $$('#views button').forEach(b=>b.setAttribute('aria-pressed',b.dataset.v===v));
 if(location.hash!=='#'+v)history.replaceState(null,'','#'+v);
 bump();
}
function togglePlay(){S.running=!S.running;S.ui.played=true;$('#play').classList.remove('hint');$('#play').innerHTML=ic(S.running?'pause':'play','f');$('#play').setAttribute('aria-label',S.running?'Pause simulation':'Play simulation');bump()}
const ACT={
 donAmt:d=>{S.don.amt=+d.n;S.don.other='';$('#donOther').value=''},
 donGo:()=>{const amt=donAmt(),h=H(S.ui.resHH);if(!amt)return;const x={hh:h.id,amt,pay:S.don.pay,t:S.t,day:S.day};S.don.list.push(x);S.don.last=x;requestAnimationFrame(()=>$('#donRes').scrollIntoView({block:'nearest'}));notifyRes(h.id,'heart','Donation received',`Thank you for your ${peso(amt)} donation. It is shared equally among all garbage truck drivers.`)},
 fb:()=>{if(FB_URL)window.open(FB_URL,'_blank','noopener');else showPush('Res','fb','Facebook page coming soon','This is a placeholder. The real Hakot page will open here.')},
 suDemoPhone:()=>{$('#suPhone').value='917 555 0123';S.ui.su.err={}},
 suSend:()=>{const u=S.ui.su;let d=$('#suPhone').value.replace(/\D/g,'');if(/^63\d{10}$/.test(d))d=d.slice(2);if(/^0\d{10}$/.test(d))d=d.slice(1);
  if(!/^9\d{9}$/.test(d)){u.err={P:'Enter 10 digits starting with 9, for example 917 555 0123.'};return}
  u.phone=d;u.g='otp';u.err={};$('#suCode').value='';requestAnimationFrame(()=>$('#suCode').focus())},
 suDemoCode:()=>{$('#suCode').value=DEMO_CODE;S.ui.su.err={}},
 suVerify:()=>{const u=S.ui.su;if($('#suCode').value.replace(/\D/g,'')!==DEMO_CODE){u.err={O:'That code is not right. Check the SMS and try again.'};return}u.g='id';u.err={};$('#suBrgy').value=H(S.ui.resHH).brgy},
 suBack:d=>{S.ui.su.g=d.g;S.ui.su.err={}},
 suIdType:d=>{S.ui.su.idType=d.v},
 suPhoto:()=>{S.ui.su.photo=true;S.ui.su.err={}},
 suSubmit:()=>submitReg(),
 suRetry:()=>{S.ui.su.g='id';S.ui.su.photo=false;S.ui.su.err={}},
 idOk:d=>reviewReg(d.h,true),
 idNo:d=>reviewReg(d.h,false),
 sortQ:d=>{S.ui.sortQ=S.ui.sortQ===+d.n?0:+d.n},
 rTab:d=>{S.ui.resTab=d.t;if(d.t==='donate'||d.t==='sort')$('#rScr').scrollTop=0;if(d.t==='inbox')S.ui.rUnread=0},
 dTab:d=>{S.ui.drvTab=d.t;if(d.t==='log')S.ui.dUnread=0},
 rPress:()=>press(S.ui.resHH),
 rUnpress:()=>{const h=H(S.ui.resHH),i=S.press.map(p=>p.hh===h.id&&p.day===S.day).lastIndexOf(true);if(i>=0){S.press.splice(i,1);log(`Bin-full press withdrawn: ${hn(h)}`,'req',h.brgy);const ib=S.inbox[h.id]||[],j=ib.findIndex(n=>n.title==='Bin-full request sent');if(j>=0)ib.splice(j,1)}if(!S.press.some(p=>p.hh===h.id&&p.day===S.day)){h.binFull=false;stopsOf(h.id).forEach(s=>{if(s.status==='pending')s.binFull=false})}},
 rReport:()=>fileReport(S.ui.resHH,'Our bin was out on time'),
 rStar:d=>{S.ui.rate.stars=+d.n;S.ui.rate.tags=[]},
 rTagT:d=>{const t=S.ui.rate.tags;t.includes(d.t)?t.splice(t.indexOf(d.t),1):t.push(d.t)},
 rSubmit:()=>{const st=curStop(S.ui.resHH);if(st&&S.ui.rate.stars){rate(S.ui.resHH,S.ui.rate.stars,[...S.ui.rate.tags],st,(S.ui.rate.note||'').trim().slice(0,300));log(`${hn(H(S.ui.resHH))} rated today's pickup ${S.ui.rate.stars}★`,'rate',H(S.ui.resHH).brgy);S.ui.rate={stars:0,tags:[],note:''}}},
 dCollect:()=>{const tr=T(S.ui.drvTruck),st=tr.route.find(s=>s.id===tr.cur&&s.status==='pending')||nextStop(tr);if(st&&!['toMRF','unloading','holding'].includes(tr.status)){collect(tr,st)}},
 dSkip:()=>{$('#dSheet').hidden=false},
 skipCancel:()=>{$('#dSheet').hidden=true},
 skipR:d=>{$('#dSheet').hidden=true;const tr=T(S.ui.drvTruck),st=tr.route.find(s=>s.id===tr.cur&&s.status==='pending')||nextStop(tr);if(st)skip(tr,st,d.r,false)},
 sec:d=>{S.ui.sec=d.s},
 wkT:d=>{S.ui.wkT=d.t},
 wkPrint:()=>{document.body.classList.add('printwk');const done=()=>{document.body.classList.remove('printwk');removeEventListener('afterprint',done)};addEventListener('afterprint',done);try{window.print()}catch(e){}setTimeout(done,1500)},
 wkCSV:()=>{const f=S.ui.filter,data='\ufeff'+weekCSV(),name=`hakot-weekly-report-${f==='all'?'city':Bg(f).name.toLowerCase().replace(/\W+/g,'-')}${(S.ui.wkT||'all')==='all'?'':'-'+S.ui.wkT.toLowerCase()}-${(d=>`${d.getFullYear()}-${String(d.getMonth()+1).padStart(2,'0')}-${String(d.getDate()).padStart(2,'0')}`)(wkStart(S.wk||0))}.csv`;
  if(DLS){DLS.save({filename:name,data}).catch(()=>toast('The spreadsheet was not saved'));return} // inside the Claude artifact viewer
  const a=document.createElement('a');a.href=URL.createObjectURL(new Blob([data],{type:'text/csv'}));a.download=name;document.body.appendChild(a);a.click();setTimeout(()=>{URL.revokeObjectURL(a.href);a.remove()},500)},
 brqOpen:()=>{const f=S.ui.filter;if(f==='all')return;S.ui.sec='pq';if(S.ui.brq!==f){S.ui.brq=f;const bf=$('#brqForm');bf.innerHTML=brqFormHTML(f);bf.hidden=false}setTimeout(()=>{$('#brqForm').scrollIntoView({block:'nearest'});$('#brqHH').focus()},0)},
 brqR:(d,b)=>{$$('#brqR button').forEach(x=>{const on=x===b;x.classList.toggle('on',on);x.setAttribute('aria-pressed',on)})},
 brqClose:()=>{S.ui.brq=null},
 brqSend:()=>{const hid=$('#brqHH').value,r=$('#brqR button.on')?.dataset.r||BRQR[0],note=$('#brqNote').value.trim().slice(0,300);if(!hid)return;S.ui.brq=null;fileBrgyReq(hid,r,note)},
 selTruck:d=>{S.ui.sel=S.ui.sel===d.id?null:d.id},
 reqP:d=>{S.ui.reqP=d.p},svcP:d=>{S.ui.svcP=d.p},evP:d=>{S.ui.evP=d.p},
 approve:d=>{const R=S.reps.find(r=>r.id===d.r);if(R)approveReport(R,d.t)},
 escalate:d=>{const R=S.reps.find(r=>r.id===d.r);if(R)escalate(R)},
 decide:d=>{const D=S.decs.find(x=>x.id===d.d);if(D)applyDecision(D,d.k)},
 goZone:d=>{S.ui.filter=d.b;S.ui.sec='zones'},
 zDay:d=>{const z=S.zones.find(x=>x.id===d.z),a=z.sch[d.t],i=+d.d;a.includes(i)?a.splice(a.indexOf(i),1):a.push(i);a.sort();S.zver++;
  log(`Schedule changed: ${Bg(z.brgy).name} ${z.name} pickup now ${a.map(x=>DAYS[x]).join('/')||'never'}`,'zone',z.brgy);
  const h=H(S.ui.resHH);if(zoneOf(h).id===z.id)notifyRes(h.id,'cal','Schedule updated',`Garbage pickup for ${z.name} is now ${a.map(x=>DAYS[x]).join(', ')||'paused'}.`)},
 addZone:d=>{const zs=S.zones.filter(z=>z.brgy===d.b);const L='ABCD'[zs.length];S.zones.push({id:d.b+'-'+L,brgy:d.b,name:'Zone '+L,sch:{mix:[]},win:[360,660]});S.zver++},
 presClose:()=>togglePres(false),
 togglePlay:()=>togglePlay(),
 jump:d=>{const n=+d.m/0.05;for(let i=0;i<n;i++)step(.05);bump()},
 sc:d=>{scenario(d.k);togglePres(false)},
 step:d=>runStep(+d.i),
 stepNext:()=>{const c=S.ui.stepCur;if(c===STEPS.length-1)return;runStep(c==null?0:c+1)},
 stepPrev:()=>{const c=S.ui.stepCur;if(c==null||c===0)return;runStep(c-1)},
 hudX:()=>{S.ui.hudOff=true},
 reset:()=>{init();bump()},
 bg:d=>setBg(d.b),
 dSos:()=>{$('#repSheet').hidden=true;const tr=T(S.ui.drvTruck);if(openEmg(tr)){S.ui.drvTab='route';S.ui.navOpen=true}else $('#sosSheet').hidden=false},
 nSheet:()=>{S.ui.navOpen=!S.ui.navOpen},
 nView:()=>{S.ui.navView=S.ui.navView==='overview'?'follow':'overview'},
 nReport:()=>{const tr=T(S.ui.drvTruck);S.ui.roadEdges=edgesAhead(tr,false);const n=S.ui.roadEdges.map(nm).find(Boolean);$('#repInfo').textContent=n?`Marks ${n}, just ahead of your truck, as closed. Hakot finds another way and tells CENRO.`:'Marks the road just ahead of your truck as closed. Hakot finds another way and tells CENRO.';$('#repSheet').hidden=false},
 sosK:d=>{$('#sosSheet').hidden=true;raiseEmg(T(S.ui.drvTruck),d.k);S.ui.drvTab='route';S.ui.navOpen=true},
 sheetClose:d=>{$('#'+d.s).hidden=true},
 emgDrvOk:()=>{const E=openEmg(T(S.ui.drvTruck));if(E)emgEnd(E,'driver')},
 emgDrvCancel:()=>{const E=openEmg(T(S.ui.drvTruck));if(E)emgEnd(E,'cancel')},
 emgHelp:d=>{const E=S.emg.find(x=>x.id===d.e);if(E)emgHelp(E)},
 emgMove:d=>{const E=S.emg.find(x=>x.id===d.e);if(E)emgMove(E,d.t)},
 emgEnd:d=>{const E=S.emg.find(x=>x.id===d.e);if(E)emgEnd(E,'cenro')},
 dRoad:()=>{const tr=T(S.ui.drvTruck);S.ui.roadEdges=edgesAhead(tr,false);const n=S.ui.roadEdges.map(nm).find(Boolean)||'the road';$('#roadInfo').innerHTML=`Marks <b>${esc(n)}</b>, just ahead of your truck, as closed. Hakot finds another way and tells CENRO.`;$('#roadSheet').hidden=false},
 roadK:d=>{$('#roadSheet').hidden=true;$('#repSheet').hidden=true;const tr=T(S.ui.drvTruck);if(!addClosure(S.ui.roadEdges?.length?S.ui.roadEdges:edgesAhead(tr,false),d.k,`${tr.id} driver`,tr.id))toast('That road is already marked closed.','emg')},
 reopen:d=>{const c=S.closures.find(x=>x.id===d.c);if(c)reopenRoad(c)},
 cenroClose:d=>{if(S.ui.cpick!=null){addClosure([S.ui.cpick],d.k,'CENRO');S.ui.cpick=null}},
 cpickX:()=>{S.ui.cpick=null},
 dDump:()=>{$('#repSheet').hidden=true;S.ui.df.drv.node=null;S.ui.df.drv.sent=null;$('#dfSheet').hidden=false;$('#dfSheet>div').scrollTop=0},
 dfAgain:d=>{S.ui.df[d.c]=newDF()},
 dfSample:d=>{const F=S.ui.df[d.c];F.touched=true;if(F.photos.length<3)F.photos.push({s:(F.photos.length+(d.c==='drv'?1:0))%3});F.err=''},
 dfRm:d=>{S.ui.df[d.c].photos.splice(+d.i,1);S.ui.df[d.c].touched=true},
 dfGps:d=>dfGps(d.c),
 dfKind:d=>{S.ui.df[d.c].kind=d.v;S.ui.df[d.c].touched=true},
 dfSize:d=>{S.ui.df[d.c].size=d.v;S.ui.df[d.c].touched=true},
 dfSend:d=>dfSend(d.c),
 duP:d=>{S.ui.duP=d.p},
 duSel:d=>{S.ui.dSel=S.ui.dSel===d.id?null:d.id;S.ui.dScroll=true;S.ui.sec='dump'},
 duDo:d=>{const R=S.dump.find(x=>x.id===d.id);if(!R)return;({inspect:dumpInspect,clean:dumpCleanup,clear:dumpClear,dismiss:dumpDismiss,refer:dumpRefer})[d.k](R)},
};
document.addEventListener('click',e=>{const b=e.target.closest('button');if(b&&e.detail>0)b.blur()},true);
document.addEventListener('change',e=>{const t=e.target;if(t.tagName==='SELECT'||t.type==='checkbox'||t.type==='radio')setTimeout(()=>t.blur(),0)},true);
document.addEventListener('click',e=>{const b=e.target.closest('[data-act]');if(!b)return;const f=ACT[b.dataset.act];if(f){f(b.dataset,b,e);bump()}});
document.addEventListener('change',e=>{
 const el=e.target;
 if(el.dataset.photo){addPhotos(el.dataset.photo,el.files);el.value='';return}
 const c=el.dataset.chg;if(!c)return;
 if(c==='pz'){Pk(el.dataset.p).zone=el.value;log(`${Pk(el.dataset.p).name}, ${Bg(Pk(el.dataset.p).brgy).name} moved to ${S.zones.find(z=>z.id===el.value).name}`,'zone')}
 if(c==='win0'||c==='win1'){const z=S.zones.find(x=>x.id===el.dataset.z);z.win[c==='win0'?0:1]=+el.value;if(z.win[0]>=z.win[1])z.win[1]=z.win[0]+60}
 S.zver++;bump();
});
let ptr=false;
addEventListener('pointerdown',()=>ptr=true,true);
addEventListener('pointerup',()=>setTimeout(()=>ptr=false,0),true);
addEventListener('pointercancel',()=>ptr=false,true);
const BGS=['soft','white','dark'];
function setBg(v){if(!BGS.includes(v))v='soft';document.documentElement.dataset.bg=v;try{localStorage.setItem('hakot-bg',v)}catch(e){}document.querySelectorAll('#bgSeg button').forEach(b=>b.setAttribute('aria-pressed',b.dataset.b===v))}
function togglePres(on){const p=$('#pres');p.hidden=!on;$('#presBtn').setAttribute('aria-expanded',on);if(on){p.style.top=$('.top').getBoundingClientRect().bottom+'px';const c=$('#pSteps li.cur');if(c)c.scrollIntoView({block:'nearest'})}}
$('#presBtn').onclick=()=>togglePres($('#pres').hidden);
$('#play').onclick=togglePlay;
$('#speed').onchange=e=>{S.speed=+e.target.value};
$('#views').onclick=e=>{const b=e.target.closest('button');if(b)setView(b.dataset.v)};
$('#rPick').onchange=e=>{S.ui.resHH=e.target.value;suReset();S.ui.df.res=newDF();S.ui.rate={stars:0,tags:[],note:''};S.ui.rUnread=0;bump()};
$('#dPick').onchange=e=>{S.ui.drvTruck=e.target.value;S.ui.navView='follow';S.ui.df.drv=newDF();S.ui.dUnread=0;bump()};
$('#wkTruck').onchange=e=>{S.ui.wkT=e.target.value;bump()};
$('#dFilter').onchange=e=>{S.ui.filter=e.target.value;S.ui.sel=null;bump()};
$('#setAuto').onchange=e=>{S.set.auto=e.target.checked;if(S.set.auto)S.decs.filter(d=>d.status==='open').forEach(d=>applyDecision(d,decOptions(T(d.truck)).rec,true));bump()};
$('#setManual').onchange=e=>{S.set.manual=e.target.checked;bump()};
document.addEventListener('input',e=>{if(e.target.id==='rNote')S.ui.rate.note=e.target.value});
$('#donOther').oninput=e=>{S.don.other=e.target.value;S.don.amt=e.target.value?0:S.don.amt;renderDon()};
$('#setRandom').onchange=e=>{S.set.random=e.target.checked};
[['suPhone','suSend'],['suCode','suVerify']].forEach(([i,a])=>$('#'+i).addEventListener('keydown',e=>{if(e.key==='Enter'){e.preventDefault();ACT[a]({});bump()}}));
$('#suBrgy').onchange=()=>bump();
addEventListener('keydown',e=>{
 if(e.key==='Escape'){togglePres(false);return}
 if(e.target.closest('input,select,textarea')||e.metaKey||e.ctrlKey||e.altKey)return;
 const v={'1':'demo','2':'resident','3':'driver','4':'dashboard'}[e.key];
 if(v){setView(v);return}
 if(e.key===' '&&!e.target.closest('button')){e.preventDefault();togglePlay()}
 if(e.key==='p'||e.key==='P')togglePres($('#pres').hidden);
 if(e.key==='ArrowRight'||e.key==='n'||e.key==='N'){e.preventDefault();ACT.stepNext();bump()}
 if(e.key==='ArrowLeft'){e.preventDefault();ACT.stepPrev();bump()}
 if(e.key==='b'||e.key==='B'){const o=BGS;setBg(o[(o.indexOf(document.documentElement.dataset.bg)+1)%o.length])}
});
addEventListener('hashchange',()=>{const v=location.hash.slice(1);if(['demo','resident','driver','dashboard'].includes(v))setView(v)});

/* ================= init & loop ================= */
function init(){
 if(S.ui.manualByStep)$('#setManual').checked=false;
 SEED=26121;
 Object.assign(S,{t:410,day:3,wk:0,running:false,speed:+$('#speed').value||.25,ver:1,drawn:0,zver:1,sn:0,advanced:false,
  trucks:TRK.map(t=>({...t})),past:[],press:[],reps:[],decs:[],rates:[],log:[],emg:[],closures:[],dump:[],idc:{em:502,rc:701,id:801,vr:301},inbox:{},dinbox:{},later:[],silent:true,
  set:{auto:$('#setAuto').checked,manual:$('#setManual').checked,random:$('#setRandom').checked}});
 Object.assign(S.ui,{drvTruck:'HK-01',sel:null,rate:{stars:0,tags:[],note:''},rUnread:0,dUnread:0,steps:{},df:{res:newDF(),drv:newDF()},cpick:null,dSel:null,duP:'open',roadEdges:null,navOpen:false,navView:'follow',stepCur:null,hudOff:false,manualByStep:false});
 CLOSED.clear();RC.clear();
 S.don={amt:100,other:'',pay:'GCash',last:null,list:[50,100,250,100,500,50,100,250,100,50,1000,100,250,100].map((amt,i)=>({hh:null,amt,pay:['GCash','Maya','Card'][i%3],t:400,day:S.day-1}))};$('#donOther').value='';
 build();seedIncidents();seedHistory();seedWeekHist();genRoutes(S.day);
 const h3=T('HK-03').route[1];if(h3)h3.forceSkip='Road blocked / no access';
 S.ui.resHH='H1';
 while(S.t<START)step(.05);
 const ps=pend(T('HK-01'));S.ui.resHH=(ps[5]||ps[ps.length-1]||{hh:'H1'}).hh;
 seedReg();
 {const h0=H(S.ui.resHH);S.press=S.press.filter(p=>!(p.hh===h0.id&&p.day===S.day));h0.binFull=false;stopsOf(h0.id).forEach(s=>{s.binFull=false})}
 S.silent=false;zDrawn='';
 if(S.running)togglePlay();else{$('#play').innerHTML=ic('play','f')}
 $('#play').classList.add('hint');
 $('#rPick').innerHTML=S.brgys.map(b=>`<optgroup label="${esc(b.name)}">${S.hh.filter(h=>h.brgy===b.id).map(h=>`<option value="${h.id}">${h.code} · ${esc(h.stn)}</option>`).join('')}</optgroup>`).join('');
 $('#wkTruck').innerHTML=`<option value="all">All trucks and drivers</option>`+S.trucks.map(t=>`<option value="${t.id}">${t.id} · ${esc(t.driver)}</option>`).join('');S.ui.wkT='all';
 $('#dPick').innerHTML=S.trucks.map(t=>`<option value="${t.id}">${t.id} · ${esc(t.driver)}</option>`).join('');
 $('#suBrgy').innerHTML=S.brgys.map(b=>`<option value="${b.id}">${esc(b.name)}</option>`).join('');$('#suBrgy').value='';
 $('#dFilter').innerHTML=`<option value="all">All barangays (CENRO)</option>`+S.brgys.map(b=>`<option value="${b.id}">Barangay ${esc(b.name)}</option>`).join('');
 $('#toasts').innerHTML='';['dSheet','sosSheet','roadSheet','dfSheet','repSheet'].forEach(id=>$('#'+id).hidden=true);
 ['R','D'].forEach(X=>{$('#dfLm-'+X).value='';$('#dfNote-'+X).value=''});
}
let navScrollB=null;
function renderAll(){
 renderRes();renderDrv();renderDash();renderPres();
 measureMaps();
 if(navScrollB){const b=navScrollB,n=$('#dNav');navScrollB=null;n.scrollLeft=Math.max(0,b.offsetLeft-n.clientWidth/2+b.offsetWidth/2)}
 MAPS.forEach(m=>{mapDraw(m);mapTrucks(m)});
 paintPhotos();
}
let lastT=performance.now(),lastUI=-Infinity,lastLive=0,lastSensor=0; // -Infinity: first render on the first frame, not after 150 ms
const setT=(el,v)=>{v=String(v);if(el.textContent!==v)el.textContent=v}; // write text only when it changed
function renderLive(now){
 measureMaps();renderNav.vis=S.ui.drvTab==='route'&&!!$('#nBanner').offsetParent; // all layout reads first, then writes
 const t=fmtT(S.t);setT($('#clk'),t);setT($('#clkd'),dateOf(S.day));setT($('#pClock'),`${DAYS[S.day]} ${t}`);
 $$('.ptime').forEach(e=>setT(e,t.replace(/ [AP]M/,'')));
 for(const el of $$('[data-eta]')){const st=allToday().find(s=>s.id===el.dataset.eta);setT(el,st?etaText(st):'')}
 for(const el of $$('[data-ago]'))setT(el,fmtD(S.t-+el.dataset.ago));
 if(now-lastSensor>700){lastSensor=now;const tr=T(S.ui.drvTruck),jv=Math.max(0,Math.round(tr.load+(S.running&&tr.status!=='unloading'?rr(-2.5,2.5):0)));for(const v of [$('#dLoadV'),$('#nLoadV')])if(v)setT(v,jv)}
 for(const m of MAPS)if(m.nav&&visible(m)){navCam(m);if(Math.abs(angN(m.rot-m.rDrawn))>6)mapDraw(m)}
 MAPS.forEach(mapTrucks);
 renderNav(now);
 const rh=$('#rHead');if(rh&&rh.offsetParent){const st=allToday().find(s=>s.id===rh.dataset.st);if(st&&st.status==='pending'){const t=resHead(st);if(rh.textContent!==t)rh.textContent=t}}
}
function frame(now){
 const dr=Math.min(.1,(now-lastT)/1000);lastT=now;
 if(S.running){let dt=dr*S.speed;while(dt>1e-9){const d=Math.min(dt,.05);step(d);dt-=d}}
 if(S.ver!==S.drawn&&!ptr&&now-lastUI>150){S.drawn=S.ver;lastUI=now;try{renderAll()}catch(err){console.error(err)}}
 if(now-lastLive>70){lastLive=now;try{renderLive(now)}catch(err){console.error(err)}}
 requestAnimationFrame(frame);
}
$('#dfWrapR').innerHTML=dfHTML('res');$('#dfWrapD').innerHTML=dfHTML('drv');
$('#sosList').innerHTML=EMK.map(k=>`<button class="btn sosk" data-act="sosK" data-k="${esc(k[0])}">${esc(k[0])}</button>`).join('');
$('#roadKinds').innerHTML=RKIND.map(k=>`<button class="btn" data-act="roadK" data-k="${esc(k)}">${ic('cone')}${esc(k)}</button>`).join('');
let bg0='soft';try{bg0=localStorage.getItem('hakot-bg')||'soft'}catch(e){}
setBg(bg0);
init();
const vb0=()=>S.ui.filter==='all'?ALL:bvb(S.ui.filter);
const Q=320;
function around(ps,pad,minW,minH){const xs=ps.map(p=>p[0]),ys=ps.map(p=>p[1]);return fit(Math.floor(Math.min(...xs)/Q)*Q,Math.floor(Math.min(...ys)/Q)*Q,Math.ceil(Math.max(...xs)/Q)*Q,Math.ceil(Math.max(...ys)/Q)*Q,pad,minW,minH)}
mkMap($('#mRes'),{mode:'res',vb:()=>{const h=H(S.ui.resHH),st=curStop(S.ui.resHH),tr=st&&st.status==='pending'?T(st.truck):null;return around([[h.x,h.y],...(tr?[[tr.x,tr.y]]:[])],160,1100,1000)},trucks:()=>{const st=curStop(S.ui.resHH);return st&&st.status==='pending'?[st.truck]:[]}});
mkMap($('#mDrv'),{mode:'drv',nav:()=>S.ui.drvTab==='route'&&S.ui.navView!=='overview',vb:()=>{const tr=T(S.ui.drvTruck),p=[[tr.x,tr.y]];const dc=tr.detour&&S.closures.find(c=>c.id===tr.detour.cl&&c.status==='active');if(dc){p.push([dc.x,dc.y]);const st=nextStop(tr),d=tr.path.length?tr.dest:st?sNode(st):null;if(d!=null)p.push([nx(d),ny(d)]);return around(p,160,1100,1000)}const goal=tr.mustUnload||['toMRF','unloading'].includes(tr.status)?C.mrf:['returning','done'].includes(tr.status)||!nextStop(tr)?C.depot:null;if(goal!=null)p.push([nx(goal),ny(goal)]);else pend(tr).slice(0,4).forEach(s=>{const h=H(s.hh);p.push([h.x,h.y])});return around(p,160,1100,1000)},trucks:()=>[S.ui.drvTruck]});
mkMap($('#mLive'),{mode:'live',vb:vb0,trucks:()=>trucksFor(S.ui.filter).map(t=>t.id)});
mkMap($('#mReq'),{mode:'req',vb:vb0,trucks:()=>[]});
mkMap($('#mSvc'),{mode:'svc',vb:vb0,trucks:()=>[]});
mkMap($('#mEmg'),{mode:'emg',vb:vb0,trucks:()=>trucksFor(S.ui.filter).map(t=>t.id),onClick:(x,y)=>{S.ui.cpick=nearestEdge(x,y)}});
mkMap($('#mDump'),{mode:'dump',vb:vb0,trucks:()=>[]});
const pickVb=c=>()=>{const F=S.ui.df[c],p=F.center||[nx(C.depot),ny(C.depot)];return fit(p[0],p[1],p[0],p[1],0,900,760)};
mkMap($('#mPickR'),{mode:'pickR',vb:pickVb('res'),trucks:()=>[],onClick:(x,y)=>{S.ui.df.res.node=nearestNode(x,y)}});
mkMap($('#mPickD'),{mode:'pickD',vb:pickVb('drv'),trucks:()=>[],onClick:(x,y)=>{S.ui.df.drv.node=nearestNode(x,y)}});
mkMap($('#mRsg'),{mode:'rsg',vb:()=>ALL,trucks:()=>{const D=curDec();return D?S.trucks.filter(t=>t.type===T(D.truck).type).map(t=>t.id):S.trucks.map(t=>t.id)}});
const hv=location.hash.slice(1);setView(['demo','resident','driver','dashboard'].includes(hv)?hv:'demo');
requestAnimationFrame(frame);
}
