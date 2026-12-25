const baseHeaders={'content-type':'application/json;charset=utf-8','access-control-allow-origin':'*','access-control-allow-methods':'POST, OPTIONS, GET','access-control-allow-headers':'content-type','access-control-max-age':'7200','cache-control':'no-store','x-content-type-options':'nosniff','referrer-policy':'no-referrer'};
const reply=(data,code=200)=>new Response(JSON.stringify(data),{status:code,headers:baseHeaders});
const clean=(v,n=60)=>typeof v==='string'?v.trim().replace(/[\u0000-\u001F\u007F]/g,' ').slice(0,n):'';
const check=(b,s,c=400)=>{if(!b)throw Object.assign(new Error(s),{status:c})};
const hex=b=>Array.from(new Uint8Array(b),x=>x.toString(16).padStart(2,'0')).join('');
async function hash(s){return hex(await crypto.subtle.digest('SHA-256',new TextEncoder().encode(s)))}
const digits='23456789ABCDEFGHJKLMNPQRSTUVWXYZ',random=(n=12)=>Array.from(crypto.getRandomValues(new Uint8Array(n)),b=>digits[b%32]).join('');
const num=(n,lo,hi)=>Number.isInteger(+n)&&+n>=lo&&+n<=hi;
const today=()=>new Date(Date.now()+28800000).toISOString().slice(0,10);
function day(d){check(typeof d==='string'&&/^\d{4}-\d\d-\d\d$/.test(d)&&d>=today()&&Number.isFinite(Date.parse(d))&&new Date(d).toISOString().slice(0,10)===d,'请选择今天或以后的出游日期');return d}
const clock=t=>typeof t==='string'&&/^([01]\d|2[0-3]):[0-5]\d$/.test(t);
const plans=r=>[...r.plans,...r.custom];
function resetVotes(r,custom=true){if(custom)r.custom=[];for(const u of r.people)delete u.ballot;r.round++;r.final=''}
function prefs(r){return r.people.map(x=>x.pref).filter(Boolean)}
function compute(r){
 if(!r.area||r.final||!r.search)return;
 // 兼容已经搜完但没有路线的旧房间，例如旧检索标签“徐家汇吧”。
 if(!r.plans.length&&r.autoMeet){
  const anchor=zoneOrigin(r);
  if(anchor){r.anchor=anchor;r.meet=commonStart(prefs(r),anchor)||r.meet}
  for(const x of r.live||[])if(x.area)x.area=areaPart(x.area)||x.area;
 }
 const outcome=planningOutcome(r,r.live||[],r.notes||[]);
  const {plans:pool,...diagnostic}=outcome;r.planning=diagnostic;
 if(JSON.stringify(r.plans.map(({id,...p})=>p))!==JSON.stringify(pool)){
  resetVotes(r,false);r.plans=pool.map((p,i)=>({...p,id:'p'+i}))
 }
}
function view(r,me,code,rev){
 const u=r.people.find(m=>m.id===me);check(u,'请先用邀请码加入房间',403);
 const people=r.people.map(({key,id,nick,pref,areaVote,answer,ballot,likes,done,areaVotes})=>({id,nick,areaVote,areaVotes:areaVotes||[areaVote].filter(Boolean),likes:likes||[],done,answer,ballot,pref:pref?(id===me?pref:{wishes:pref.wishes,from:pref.from,until:pref.until}):null}));
 const ps=prefs(r),choices=plans(r).map(p=>withMeeting(r,p)),selected=choices.find(p=>p.id===r.final);
 return {code,rev,me,people,host:r.host,name:r.name,date:r.date,cap:r.cap,phase:r.phase,round:r.round,area:r.area,meet:selected?.meet||r.meet,point:selected?.point||'',meeting:selected?.meeting||null,companions:companionHints(r,me,choices),live:r.live||[],checked:r.checked,chat:r.chat,events:r.events,week:r.week||null,poll:r.poll,choices,final:r.final,
  planning:r.area?(r.planning||null):null,areas:r.phase==='areas'&&ps.length&&r.search?(r.areas?.[0]?.range?r.areas:rankNow(r)):[],search:searchView(r),notes:r.notes||[],focus:r.focus||'',
  suggested:ps.length?ps.map(b=>b.from).sort().at(-1):'13:00',
  deadline:ps.length?ps.map(b=>b.until).sort()[0]:'21:00'};
}
function mutate(r,d,key){
 const m=r.people.find(x=>x.key===key),nick=clean(d.nick,20),act=d.act;
 if(act==='join'){
  if(m)return m.id;
  check(nick,'请输入昵称');check(r.people.length<r.cap,'房间人数已满，请房主先增加人数');check(!r.final,'此房间已定稿，请房主先重开投票');check(!r.people.some(x=>x.nick===nick),'这个昵称已有人使用，请换一个');
  const id=random();r.people.push({nick,key,id});return id;
 }
 check(m,'当前浏览器还没有加入这个房间',403);
 const host=m.id===r.host,needHost=()=>check(host,'此操作仅房主可用',403);
 if(act==='chat'){const body=clean(d.body,240);check(body,'请输入消息');r.chat.push({by:m.nick,body,at:Date.now(),id:random()});r.chat=r.chat.slice(-70);return m.id}
 if(act==='close'){needHost();return m.id}
 if(act==='weekly'){check(!r.week||Date.now()-r.week.at>12000,'正在查找近期活动，请稍后再试');r.week={id:'ev-'+random(22),at:Date.now(),state:'search',results:[]};return m.id}
 if(act==='reopen'){needHost();r.final='';r.phase=r.area?'plans':'areas';return m.id}
 if(act==='back'){needHost();r.anchor=null;r.meet='';r.meeting=null;r.live=[];r.notes=[];r.areas=[];r.search=null;r.checked=0;r.area='';r.point='';r.plans=[];r.poll=null;r.phase='areas';for(const u of r.people){delete u.areaVote;delete u.areaVotes;delete u.done;delete u.answer}resetVotes(r);return m.id}
 check(!r.final,'行程已经确定，请房主先重开投票');
 if(['vote','custom','refine','finalize','answer','ask','pick','areaVote','event','pref'].includes(act))check(d.round===r.round||(act==='pref'&&d.editDate===r.date),'方案刚有更新，请查看最新内容后重试',409);
 switch(act){
  case 'settings':{
    needHost();check(num(d.cap,Math.max(2,r.people.length),12),'人数需在 2 至 12 人之间，且不能少于已加入的人数');r.cap=+d.cap;
    if(d.date!==r.date){r.date=day(d.date);r.anchor=null;r.meet='';r.week=null;r.area='';r.point='';r.poll=null;r.events=[];r.phase='areas';r.plans=[];resetVotes(r);for(const p of r.people){delete p.pref;delete p.areaVote;delete p.areaVotes;delete p.answer;delete p.likes;delete p.done;r.meeting=null;r.live=[];r.notes=[];r.areas=[];r.search=null;r.checked=0}}
    break}
  case 'pref':{
    check(clock(d.from)&&clock(d.until)&&d.from<d.until,'结束时间要晚于开始时间');check(num(d.budget,0,100000)&&num(d.budgetMin??0,0,+d.budget),'请检查人均预算范围，下限不能高于上限');const origin=clean(d.origin,65);check(origin,'请填写出发地点');
    const place=spot(d);const loc=place?[place.lon,place.lat]:station(origin);m.done=false;m.pref={origin,pace:['easy','normal','rich'].includes(d.pace)?d.pace:'normal',mode:['transit','walking','driving'].includes(d.mode)?d.mode:'transit',lon:loc?.[0]??null,lat:loc?.[1]??null,from:d.from,until:d.until,budget:+d.budget,budgetMin:+(d.budgetMin??0),wishes:clean(d.wishes,180),diet:clean(d.diet,90)};
    if(r.area){if(r.autoMeet)r.meet=commonStart(prefs(r),r.anchor);if(!r.meet||d.from>r.meet||d.until<=r.meet){r.anchor=null;r.phase='areas';r.area='';r.meet='';r.point='';r.meeting=null;r.plans=[];r.poll=null;for(const p of r.people)delete p.answer;resetVotes(r)}else compute(r)}
    break}
  case 'areaVote':check(!r.area&&r.search&&rankNow(r).some(z=>z.name===d.area),'请选一个候选商圈');{const list=m.areaVotes||[m.areaVote].filter(Boolean);m.areaVotes=list.includes(d.area)?list.filter(x=>x!==d.area):[...list.slice(-1),d.area];m.areaVote=m.areaVotes.at(-1)||'';break}
  case 'ready':check(m.pref&&!r.area,'请先交需求');m.done=!m.done;break;
  case 'like':{const target=clean(d.target,110);check(target&&m.pref,'请先提交需求');const items=m.likes||[];m.likes=items.includes(target)?items.filter(x=>x!==target):items.slice(-24).concat(target);break}
  case 'retrySource':{
    needHost();check(r.search&&r.search.id===d.id&&CHANNELS.includes(d.channel),'搜索已更新，请查看最新结果。',409);
    const prior=searchView(r).status;
    check(!waitingSearch(r)&&prior[d.channel].state==='error','请等待本轮查询结束再重试。');
    prior[d.channel]={state:'pending'};r.search={id:random(22),at:Date.now(),by:m.id,status:prior};break}
  case 'discover':{needHost();check(prefs(r).length>=Math.max(1,r.cap-2),'还需更多成员提交需求');check(!r.search||Date.now()-r.search.at>6500,'刚发起搜索，请稍候再试');r.focus=clean(d.focus,36);break}
  case 'apply':{needHost();check(r.area,'请先选择商圈');compute(r);break}
  case 'pick':{
    needHost();const ps=prefs(r);check(ps.length>=Math.max(1,r.cap-2),'还需要更多成员交需求');
    const a=clean(d.area,80);check(a&&areaNames(a).length,'请填写上海的商圈、街区或地标');
    const anchor=zoneOrigin(r,a),meet=commonStart(ps,anchor);
    check(meet,'大家的时间扣去预计路程后没有交集，请调整出发时间或换个近一点的商圈。');
    if(r.area!==a||r.meet!==meet){resetVotes(r);r.plans=[]}
    if(r.area!==a){r.checked=0;r.live=[]}
    r.area=a;r.meet=meet;r.anchor=anchor;r.autoMeet=true;r.meeting=null;r.point='';
    r.phase='plans';break}
  case 'event':{
    const name=clean(d.name,66),venue=clean(d.venue,66),url=clean(d.url,360);check(name&&venue&&clock(d.time),'请填写活动、地点和时间');check(!url||/^https:\/\/[^\s]+$/.test(url),'活动链接请以 https:// 开头');
    check(d.duration==null||num(d.duration,15,720),'活动时长须为 15 至 720 分钟');check(r.events.length<6,'最多补充 6 场活动');check(d.price===''||num(d.price,0,100000),'请检查活动费用');r.events.push({id:random(),name,venue,time:d.time,duration:d.duration==null?null:+d.duration,url,price:d.price===''?null:+d.price,by:m.nick});compute(r);break}
  case 'delEvent':{const e=r.events.find(e=>e.id===d.id);check(e&&(host||m.nick===e.by),'无权移除');r.events=r.events.filter(e=>e.id!==d.id);compute(r);break}
  case 'ask':{
    needHost();check(r.area,'请先确定商圈');const title=clean(d.title,80),opts=[...new Set(clean(d.opts,250).split(/[,，、/]/).map(v=>v.trim().slice(0,30)).filter(Boolean))];
    check(title&&opts.length>=2&&opts.length<=6,'请输入问题和 2 至 6 个选项');r.poll={title,opts};for(const u of r.people)delete u.answer;compute(r);break}
  case 'answer':check(r.poll?.opts.includes(d.answer),'选择已变更');m.answer=d.answer;compute(r);break;
  case 'custom':{
    check(r.area&&m.pref,'请先提交个人需求并确定商圈');const stops=(Array.isArray(d.stops)?d.stops:[]).slice(0,6).map(x=>({slot:clean(x.slot,12),name:clean(x.name,70),budget:x.budget===''?null:+x.budget,type:'自选'})).filter(x=>x.name&&x.slot);
    check(requiredMealSlots(r).every(meal=>stops.some(s=>s.slot===meal)),'自定义路线需包含出游时间内的午餐、晚餐');
    check(stops.length&&stops.every(s=>s.budget===null||num(s.budget,0,100000)),'至少选一个地点，费用须为非负整数');
    check(stops.every(s=>!((s.slot==='午餐'&&r.meet>='13:00')||(s.slot==='上午'&&r.meet>='11:00'))),'该时段早于集合时间，请调整');
    for(const s of stops){const x=(r.live||[]).find(x=>x.name===s.name);if(x)Object.assign(s,{price:x.price,category:x.category,source:x.source,url:x.url,lon:x.lon,lat:x.lat,address:x.address,hours:x.hours,image:x.image,backupImage:x.backupImage,imageSource:x.imageSource})}
    const names=stops.map(s=>s.name);
    check(new Set(names).size===names.length,'同一地点不能在路线中重复安排');
    const candidates=stops.map(s=>({...((r.live||[]).find(x=>x.name===s.name)||{}),...s,kind:['午餐','晚餐'].includes(s.slot)?'food':'activity',category:s.category||(['午餐','晚餐'].includes(s.slot)?'餐厅':'自选活动'),price:s.budget??s.price}));
    const validated=livePlans(r,candidates,[],{limit:1,required:names,requiredSlots:Object.fromEntries(stops.map(s=>[s.name,s.slot])),minStops:stops.length,maxStops:stops.length})[0];
    check(validated,'自定义路线无法满足餐次、活动时长、营业时间和预算，请调整后提交');
    const id='c'+m.id;const opt={...validated,title:m.nick+' 的自定义路线',reason:clean(d.note,110)||validated.reason,id};
    r.custom=r.custom.filter(v=>v.id!==id);r.custom.push(opt);for(const p of r.people)if(p.ballot?.includes(id))delete p.ballot;r.round++;break}
  case 'refine':{
    needHost();check(r.area&&!waitingSearch(r),'等本轮搜索完成后就能调整。');
    const pos=r.plans.findIndex(p=>p.id===d.id);check(pos>=0,'这条路线已经变化，请刷新后重试。',409);
    const revised=refinePlan(r,m,d);
    check(revised?.id===d.id&&revised.stops?.length,'这次没有找到更合适的组合，保留原路线。');
    r.plans[pos]=revised;
    for(const p of r.people)if(p.ballot?.includes(d.id))delete p.ballot;
    r.round++;break}
  case 'vote':{check(!waitingSearch(r),'请等本轮查询完成再投票，以免行程发生变化');check(m.pref&&r.area,'请先提交需求');const ids=Array.isArray(d.ids)?[...new Set(d.ids)]:[];check(ids.length&&ids.every(id=>plans(r).some(p=>p.id===id&&p.stops.length&&requiredMealSlots(r).every(meal=>p.stops.some(s=>s.slot===meal)))),'请至少支持一套有效方案');m.ballot=ids;break}
  case 'finalize':{needHost();check(r.people.every(p=>p.ballot?.length)&&r.people.length>=r.cap,'请等全组确认投票，或先调整人数');check(plans(r).some(v=>v.id===d.id&&v.stops.length&&requiredMealSlots(r).every(meal=>v.stops.some(s=>s.slot===meal))),'该路线已更新');r.final=d.id;r.phase='final';break}
  default:throw Object.assign(new Error('未知操作'),{status:400});
 }
 return m.id
}
const TTL=45*86400000;
async function limit(db,request,act,key){
 const ip=request.headers.get('CF-Connecting-IP')||key;
 const until=Math.floor(Date.now()/3600000),label=await hash('r|'+ip+'|'+until+'|'+act);
 const q=await db.prepare('INSERT INTO quota(slot,n,expires) VALUES(?,1,?) ON CONFLICT(slot) DO UPDATE SET n=n+1 RETURNING n').bind(label,(until+1)*3600000).first();
 check(q.n<=(act==='create'?80:450),'操作次数过多，请稍后再试',429);
}
async function handler(request,env){
 const url=new URL(request.url),path=url.pathname,db=env.DB;
 if(request.method==='OPTIONS')return new Response(null,{status:204,headers:baseHeaders});
 if(path==='/health')return reply({application:'weekend-room',ok:(await db.prepare('SELECT 1 AS ok FROM rooms LIMIT 0').all()).success});
 if(path==='/api/weather'){
  check(request.method==='POST'&&Number(request.headers.get('content-length'))<500,'请在房间内查看天气',403);
  const {state}=await publicMember(env,await request.json());url.searchParams.set('date',state.date);return weather(url,env)
 }
 if(path==='/api/geo'||path==='/api/find')return provider(request,env,path);
 if(path==='/api/bridge')return bridge(request,env);
 if(path==='/metro.js')return new Response(METRO_SOURCE,{headers:{'content-type':'text/plain;charset=utf-8'}});
 if(request.method==='GET'&&['/','/index.html','/weekend.html'].includes(path))return new Response(PAGE,{headers:{'content-type':'text/html; charset=utf-8','referrer-policy':'no-referrer','x-content-type-options':'nosniff','cache-control':'no-cache','x-frame-options':'DENY',...(path==='/weekend.html'?{'content-disposition':'attachment; filename="weekend.html"'}:{})}});
 if(path!=='/api/room'||request.method!=='POST')return reply({error:'未找到这个页面'},404);
 check(request.headers.get('content-type')?.startsWith('application/json'),'请用正常网页操作');check(+request.headers.get('content-length')<=15000,'输入太长');
 const body=await request.text();check(body.length<14000,'输入太长');let d;try{d=JSON.parse(body)}catch{check(false,'内容无效')}
 check(d&&typeof d.key==='string'&&/^[a-f0-9]{64}$/.test(d.key),'请重新打开网页');const now=Date.now(),create=d.act==='create';
 const code=create?random():clean(d.code,25).replace(/[\s-]/g,'').toUpperCase();check(/^[A-Z2-9]{12}$/.test(code),'邀请码应为 12 位字母和数字');
 const key=await hash(d.key+'#'+code);
 if(create||d.act==='join')await limit(db,request,d.act,d.key);
 if(create){
  const nick=clean(d.nick,20);check(nick,'请填写昵称');check(num(d.cap,2,12),'人数应在 2 到 12 人之间');
  const me=random(),r={host:me,name:clean(d.name,40)||'周末一起玩',date:day(d.date),cap:+d.cap,phase:'areas',people:[{id:me,nick,key}],chat:[],events:[],area:'',point:'',meet:'',poll:null,round:1,plans:[],custom:[],final:''};
  await db.batch([db.prepare('INSERT INTO rooms(code,body,touched) VALUES(?,?,?)').bind(code,JSON.stringify(r),now),db.prepare('DELETE FROM rooms WHERE code IN (SELECT code FROM rooms WHERE touched<? LIMIT 25)').bind(now-TTL),db.prepare('DELETE FROM quota WHERE expires<?').bind(now)]);
  return reply(view(r,me,code,0))
 }
 for(let i=0;i<6;i++){
  const row=await db.prepare('SELECT rev,body FROM rooms WHERE code=? AND touched>=?').bind(code,now-TTL).first();
  check(row,'未找到房间，可能已结束或邀请码有误',404);
  const r=JSON.parse(row.body),m=r.people.find(x=>x.key===key);
  if(d.act==='read'||(d.act==='join'&&m)){check(m,'请先加入房间',403);return reply(d.rev===row.rev&&!staleSearch(r)?{same:true}:view(r,m.id,code,row.rev))}
  const before=JSON.stringify([m?.pref,m?.answer,r.area,r.meet,r.point,r.meeting]);
  const me=mutate(r,d,key);
  if(['pref','answer','pick'].includes(d.act)&&r.search&&before===JSON.stringify([m?.pref,m?.answer,r.area,r.meet,r.point,r.meeting]))return reply(view(JSON.parse(row.body),me,code,row.rev));
  if(d.act==='close')await db.prepare('DELETE FROM jobs WHERE room=?').bind(code).run();
  if(d.act==='discover'||(['pref','pick','back'].includes(d.act)&&prefs(r).length>=Math.max(1,r.cap-2)))beginSearch(r,me,d);
  if(d.act==='answer'&&r.people.filter(x=>x.pref).every(x=>x.answer))beginSearch(r,me,d);
  const result=d.act==='close'?await db.prepare('DELETE FROM rooms WHERE code=? AND rev=?').bind(code,row.rev).run():await db.prepare('UPDATE rooms SET body=?,rev=rev+1,touched=? WHERE code=? AND rev=?').bind(JSON.stringify(r),now,code,row.rev).run();
  if(result.meta.changes===1&&d.act==='weekly'){
   const m=+r.date.slice(5,7),day=+r.date.slice(8,10);
   try{await queueNotes(env,code,r.week.id,'上海 '+m+'月'+day+'日 周末 市集 演出 活动')}
   catch(e){await completeEvents(env,code,r.week.id,[],e.status===429?e.message:'活动查询没有发出，请重试。')}
  }
  if(result.meta.changes===1)return reply(d.act==='close'?{closed:true}:view(r,me,code,row.rev+1));
 }
 return reply({error:'大家都在修改，请再试一次'},409)
}

async function weather(url,env){
 const d=day(url.searchParams.get('date'));
 if(Date.parse(d)-Date.parse(today())>14*86400000)return reply({far:true});
 if(env.AMAP_KEY&&Date.parse(d)-Date.parse(today())<=3*86400000){
 try{let weatherStore;const now=Date.now();{const data=await amap(env,'weather/weatherInfo',{city:'310000',extensions:'all'});weatherStore={at:now,casts:data.forecasts?.[0]?.casts||[]}}
 const c=weatherStore.casts.find(s=>s.date===d);
 if(c&&Number.isFinite(+c.nighttemp)&&Number.isFinite(+c.daytemp)){
  const t=[...new Set([c.dayweather,c.nightweather])].join('转');
  return reply({source:'amap',label:t,code:/雷/.test(t)?95:/雪/.test(t)?71:/雨/.test(t)?61:/云|阴/.test(t)?3:/雾/.test(t)?45:0,min:Math.min(+c.nighttemp,+c.daytemp),max:Math.max(+c.nighttemp,+c.daytemp),rain:null})
 }
 }catch{}
 }
 const u='https://api.open-meteo.com/v1/forecast?latitude=31.23&longitude=121.47&daily=weather_code,temperature_2m_max,temperature_2m_min,precipitation_probability_max&timezone=Asia%2FShanghai&start_date='+d+'&end_date='+d;
 try{let a=await externalCall(u,{},5500);const q=(await a.json()).daily;
 if(!q||q.temperature_2m_min[0]==null||q.weather_code[0]==null)throw Error();
 return reply({code:q.weather_code[0],min:Math.round(q.temperature_2m_min[0]),max:Math.round(q.temperature_2m_max[0]),rain:q.precipitation_probability_max[0]})}
 catch{return reply({unavailable:true})}
}
export default {async fetch(request,env){try{return await handler(request,env)}catch(e){return reply({error:e.status?e.message:'服务暂时繁忙，请稍后重试'},e.status||503)}}};
