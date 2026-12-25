// 离线测试，使用实际规划器和内存数据，不发请求，不访问房间数据库。
const fs=require('node:fs'),path=require('node:path'),assert=require('node:assert/strict');
const file=name=>fs.readFileSync(path.join(__dirname,'../src',name+'.js'),'utf8');
const shared=file('shared'),providers=file('providers');
const check=(b,msg,status=400)=>{if(!b)throw Object.assign(Error(msg),{status})};
const clock=t=>/^\d\d:\d\d$/.test(t);
const dist=(a,b)=>Math.hypot((a.lon-b.lon)*95.1,(a.lat-b.lat)*111.2);
const source=[shared.slice(shared.indexOf('const normalName=')),providers.slice(providers.indexOf('const nearShanghai='),providers.indexOf('const seconds=')),file('meeting'),file('live-engine')].join('\n');
const actual=new Function('clock','dist','clean','check',source+';return livePlans')(clock,dist,(s,n)=>String(s||'').slice(0,n),check);
let called=0;
const refine=new Function('livePlans','check',file('refine')+';return refinePlan')((...args)=>{called++;assert(called<=2);return actual(...args)},check);
const venue=(name,category,price,lon,kind='activity',hours='10:00–23:00')=>({name,area:'江畔',category,price,kind,hours,lon,lat:31.20,rating:4.7,url:'https://example.test/'+encodeURIComponent(name),source:'amap'});
const a=venue('甲陶艺','陶艺',110,121.400);
const b=venue('乙号饭馆','本帮菜',160,121.418,'food','11:00-14:00、17:00-21:00');
const c=venue('丙桌游','桌游',65,121.402);
const alt=venue('丁号饭店','粤菜',80,121.401,'food','11:00-13:30、17:00-21:30');
const h=venue('戊画展','展览',30,121.402,'activity','10:00–17:00');
const g=venue('己书店','书店',10,121.403);
const e=venue('庚海鲜餐厅','海鲜',10,121.401,'food');
const f=venue('辛号美术馆','看展',20,121.401);
const sold=venue('壬号餐厅','中餐厅',5,121.401,'food','08:00-13:00');
const other=venue('癸号餐厅','中餐厅',15,121.403,'food');
const prefs={from:'12:00',until:'22:30',wishes:'做手工、玩桌游、看展，也能逛书店。喜欢本帮菜或粤菜',budget:500,mode:'transit',pace:'normal',diet:'海鲜过敏'};
const m={nick:'甲',id:'one',pref:prefs},r={search:{id:'fresh'},anchor:{lon:121.4,lat:31.20},meet:'13:00',date:'2026-12-20',area:'江畔',people:[m,{nick:'乙',id:'two',pref:{...prefs,wishes:'陶艺、桌游、电影'}}],live:[a,b,c,alt,h,g,e,f,sold,other],events:[],notes:[],plans:[]};
function fixedPlan(rows,slots,room=r){
 const names=rows.map(x=>x.name);
 const opts={limit:1,required:names,requiredSlots:Object.fromEntries(names.map((n,i)=>[n,slots[i]])),minStops:names.length,maxStops:names.length};
 const p=actual(room,rows,[],opts)[0];
 assert(p,'构造实际规划器方案失败 '+names);
 assert.deepEqual(p.stops.map(s=>s.name),names);assert.deepEqual(p.stops.map(s=>s.slot),slots);
 return {...p,id:'p0'};
}
const plan=fixedPlan([a,b,c],['下午','晚餐','晚上']);
r.plans=[plan,{id:'p1',stops:[f]},{id:'p2',stops:[other]}];
let checks=0;
function run(d,room=r){
 const before=JSON.stringify(room);called=0;checks++;
 try{
  const out=refine(room,m,{id:'p0',...d});
  assert.equal(out.id,'p0');assert(out.title&&out.reason&&out.startAt);
  assert(out.stops.every(s=>!['庚海鲜餐厅','辛号美术馆','壬号餐厅','癸号餐厅'].includes(s.name)));
  return out;
 }finally{assert.equal(JSON.stringify(room),before,'必须不修改原房间');assert(called<=2)}
}
function names(p){return p.stops.map(s=>s.name)}
for(const words of ['晚餐换成粤菜','保留下午，晚饭想吃粤菜','省点钱','少绕路']){
 const q=run({change:'request',words,pins:[0,2]});
 assert.deepEqual(names(q),[a.name,alt.name,c.name]);
}
assert.throws(()=>run({change:'request',words:'晚餐换成日料'}),/原方案已保留/);
assert.throws(()=>run({change:'request',words:'换个好点的'}),/请说清/);
assert.throws(()=>run({change:'request',words:'晚餐不吃粤菜'}),/直接写/);
const swapped=run({change:'swap',pins:[0,2],index:1});assert.deepEqual(names(swapped),[a.name,alt.name,c.name]);
for(const change of ['walk','save']){
 const next=run({change,pins:[0,2]});
 assert.deepEqual(names(next),[a.name,alt.name,c.name]);assert.equal(next.stops[1].price,80);
 assert(change==='walk'?next.reason.includes('直线距离'):next.reason.includes('80 元'));
}
const eased=run({change:'relax',pins:[2]});assert.deepEqual(names(eased),[b.name,c.name]);assert(eased.reason.includes('去掉'));
const fewer={...r,live:[a,b,c,e,sold,other,f]};
assert.throws(()=>run({change:'swap',index:1},fewer),/替代项/);
assert.throws(()=>run({change:'swap',index:0,pins:[0]}),/已锁定/);
assert.throws(()=>run({change:'relax',pins:[0,2]}),/只剩/);
assert.throws(()=>run({change:'walk',pins:[-1]}),/锁定/);
assert.throws(()=>run({change:'save',pins:[0,1,2]}),/锁定/);
assert.throws(()=>run({change:'save',pins:[0,2]},fewer),/省钱/);
assert.throws(()=>run({change:'walk',pins:[0,2]},fewer),/更短/);
assert.throws(()=>run({change:'swap',index:0},{...r,live:r.live.filter(s=>s!==a)}),/本轮/);
const unknown=(field)=>({...r,plans:[{...plan,stops:plan.stops.map((s,i)=>i===1?{...s,[field]:null}:s)}]});
assert.throws(()=>run({change:'save'},unknown('price')),/未标价/);
assert.throws(()=>run({change:'walk'},unknown('lon')),/坐标/);
const fakeCheap={...r,live:[a,b,c,{...alt,price:null}]};
assert.throws(()=>run({change:'save',pins:[0,2]},fakeCheap),/省钱/);
assert.throws(()=>run({change:'save',pins:[0,2]},{...r,live:[a,b,c,{...alt,price:159}]}),/省钱/);
assert.throws(()=>run({change:'walk',pins:[0,2]},{...r,live:[a,b,c,{...alt,lon:121.418}]}),/更短/);
const show={name:'周末专场音乐剧',venue:'江畔大剧场',time:'19:30',price:180,id:'e1',by:'甲'};
const special={...r,events:[show]};
const eventPlan=fixedPlan([a,b,show],['下午','晚餐','19:30'],special);
special.plans=[eventPlan,...r.plans.slice(1)];
const withShow=run({change:'swap',index:1},special);assert.equal(withShow.stops[2].time,'19:30');assert.equal(withShow.stops[2].venue,show.venue);
assert.throws(()=>run({change:'swap',index:2},special),/固定场次/);
const easyShow=run({change:'relax'},special);assert.deepEqual(names(easyShow),[b.name,show.name]);
console.log('PASS',checks,'cases with real planner, up to 2 livePlans calls, no network, immutable room');
