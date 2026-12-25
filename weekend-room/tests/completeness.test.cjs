// 回归测试：真实规划器，不访问网络或本机密钥。
const fs=require('node:fs'),path=require('node:path'),vm=require('node:vm'),assert=require('node:assert/strict');
const ctx=vm.createContext({});
for(const name of ['metro','shared','providers','search','meeting','live-engine','service']){
  vm.runInContext(fs.readFileSync(path.join(__dirname,'../src',name+'.js'),'utf8').replace(/^export default /m,'const worker='),ctx);
}
const room={area:'江畔',meet:'11:30',date:'2030-03-16',autoMeet:false,events:[],
 people:[{id:'a',key:'owner',nick:'甲',pref:{from:'10:00',until:'22:00',budget:180,mode:'transit',pace:'normal',wishes:'手工、电影、看展',diet:''}}],
 host:'a',cap:1,round:1,plans:[],custom:[],phase:'plans',search:{status:{amap:{state:'done'}}}};
const shop=(name,category,price,kind='activity',extra={})=>({name,category,price,kind,area:'江畔',hours:'10:00-23:00',lon:121.4,lat:31.2,source:'amap',...extra});
const meals=[shop('甲号本帮餐厅','本帮菜',35,'food'),shop('乙号粤菜餐厅','粤菜',36,'food'),shop('丙号日料店','日料',37,'food'),shop('丁号西餐厅','西餐',38,'food')];
const activities=[shop('小小手工坊','手工',40),shop('星空影城','电影',45),shop('河边公园','散步',0)];
function outcome(r=room,shops=[...meals,...activities],opts={}){
 ctx.input=JSON.stringify([r,shops,[],opts]);return JSON.parse(vm.runInContext('JSON.stringify(planningOutcome(...JSON.parse(input)))',ctx));
}
let count=0;
function test(name,fn){fn();count++;console.log('✓',name)}
test('覆盖午晚餐的出游，每条完整路线包含两次不同正餐和活动',()=>{
 const out=outcome();assert(out.plans.length);
 for(const p of out.plans){assert.deepEqual(p.requiredMeals,['午餐','晚餐']);for(const meal of p.requiredMeals)assert(p.stops.some(s=>s.slot===meal));assert(p.stops.some(s=>!['午餐','晚餐'].includes(s.slot)));assert.equal(new Set(p.stops.map(s=>s.name)).size,p.stops.length)}
});
test('短时、下午和晚间出游按时间确定餐次',()=>{
 for(const [meet,until,expected] of [['13:00','22:00',['晚餐']],['13:00','16:00',[]],['20:00','23:30',[]],['14:00','19:20',[]],['14:00','19:30',['晚餐']],['11:30','18:45',['午餐']],['11:30','16:00',['午餐']]]){
  const r=structuredClone(room);r.meet=meet;r.people[0].pref.until=until;const out=outcome(r);assert.deepEqual(out.requiredMeals,expected);assert(out.plans.length);
 }
});
test('高价偏好不能挤掉正餐，保留预算内可完成的路线',()=>{
 const expensive=shop('豪华电影馆','电影',175);const out=outcome(room,[expensive,...meals,...activities]);assert(out.plans.length);assert(out.plans.every(p=>p.cost<=180&&p.stops.filter(s=>['午餐','晚餐'].includes(s.slot)).length===2));
});
test('仅一家餐厅不能兼作两餐；没有餐厅不能返回纯活动完整方案',()=>{
 for(const shops of [[meals[0],...activities],activities]){const out=outcome(room,shops);assert.equal(out.plans.length,0);assert(out.reasons.length);assert.notEqual(out.status,'complete')}
});
test('电影至少留两小时，普通项目尊重来源提供的更长时长',()=>{
 const r=structuredClone(room);r.meet='13:00';
 const out=outcome(r,[...meals,...activities.map(x=>({...x,duration:x.name==='小小手工坊'?150:undefined}))]);
 const all=out.plans.flatMap(p=>p.stops);assert(all.some(s=>s.name==='星空影城'));assert(all.filter(s=>s.name==='星空影城').every(s=>s.duration>=120));assert(all.filter(s=>s.name==='小小手工坊').every(s=>s.duration>=150));
 for(const p of out.plans)for(const s of p.schedule)assert(s.end>s.start);
});
test('固定活动使用明确的起止时长，放不下就不选入',()=>{
 const r=structuredClone(room);r.meet='13:00';r.events=[{name:'电影特别场',venue:'江畔放映厅',time:'19:30',duration:150,price:40},{name:'超晚电影场',venue:'晚场放映厅',time:'21:00',duration:150,price:40}];
 const all=outcome(r,[...meals,...activities]).plans.flatMap(p=>p.stops);const show=all.find(s=>s.name==='电影特别场');assert(show);assert.equal(show.start,'19:30');assert.equal(show.end,'22:00');assert(!all.some(s=>s.name==='超晚电影场'));
});
test('共同时间冲突、来源查询失败和候选不足分别说明',()=>{
 const r=structuredClone(room);r.meet='22:10';assert.equal(outcome(r).status,'infeasible');
 r.meet='11:30';r.search.status.amap.state='error';assert.equal(outcome(r,[]).status,'source_unavailable');
 r.search.status.amap.state='pending';assert.equal(outcome(r,[]).status,'searching');
 assert.equal(outcome(room,[]).status,'insufficient_candidates');
});
test('缺报价不会宣称预算已经确认；不修改输入房间',()=>{
 const before=JSON.stringify(room);const out=outcome(room,[...meals,...activities].map(x=>({...x,price:null})));assert(out.plans.length);assert.equal(out.status,'information_missing');assert(out.plans.every(p=>p.informationMissing.includes('price')));assert.equal(JSON.stringify(room),before);
});
test('旧的缺餐方案不能通过 API 投票或定稿',()=>{
 const r=structuredClone(room);r.plans=[{id:'p0',stops:[{slot:'下午',name:'公园'}]}];r.people[0].ballot=['p0'];ctx.game=JSON.stringify(r);
 for(const act of ['vote','finalize'])assert.throws(()=>vm.runInContext('mutate(JSON.parse(game),'+JSON.stringify({act,ids:['p0'],id:'p0',round:1})+',"owner")',ctx));
});
test('自定义路线也不能漏餐，提交失败不覆盖已有路线',()=>{
 ctx.game=JSON.stringify(room);assert.throws(()=>vm.runInContext('mutate(JSON.parse(game),{act:"custom",round:1,stops:[{name:"手工坊",slot:"下午",budget:20}]},"owner")',ctx),/午餐、晚餐/);
 const r=structuredClone(room);r.live=[...meals,...activities];ctx.game=JSON.stringify(r);
 const d={act:'custom',round:1,stops:[{name:meals[0].name,slot:'午餐',budget:35},{name:activities[0].name,slot:'下午',budget:40},{name:meals[1].name,slot:'晚餐',budget:36}]};
 ctx.action=JSON.stringify(d);const saved=JSON.parse(vm.runInContext('(()=>{const r=JSON.parse(game);mutate(r,JSON.parse(action),"owner");return JSON.stringify(r.custom[0])})()',ctx));assert(saved.schedule.length===3);assert(saved.stops.every(s=>s.duration>0));
});
console.log('通过 '+count+' 项餐次、时长与诊断回归测试');
