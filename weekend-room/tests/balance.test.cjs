'use strict';
// 离线验收。所有店名、偏好、评分、场次和价格均为模拟数据。无请求、无密钥、无真实房间。
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');
const assert = require('node:assert/strict');
const src = path.resolve(__dirname,'../src');
const context = vm.createContext(Object.create(null),{codeGeneration:{strings:false,wasm:false}});
for(const file of ['metro.js','shared.js','providers.js','search.js','meeting.js','live-engine.js','service.js']){
  const code=fs.readFileSync(path.join(src,file),'utf8').replace(/^export\s+default\s+/m,'const workerAPI = ');
  vm.runInContext(code,context,{filename:file,timeout:3000});
}
const simulate=new vm.Script('JSON.stringify(livePlans(...JSON.parse(payload)))');
const t=s=>{const [h,m]=s.split(':').map(Number);return h*60+m};
const pretty=plans=>plans.map(p=>p.stops.map(s=>s.name).join(' → ')).join(' / ');
function fixture(wishes=['想看音乐剧、做手工','逛展、吃本帮菜','桌游、看书、散步'],pace='normal'){
  return {date:'2030-03-16',area:'徐家汇',phase:'plans',meet:'13:00',autoMeet:false,cap:3,events:[],
    anchor:{name:'徐家汇',lon:121.4366,lat:31.1955},
    people:wishes.map((w,i)=>({nick:'模拟成员'+i,likes:[],pref:{wishes:w,origin:'起点'+i,
      lon:121.43+i*.01,lat:31.204+i*.01,mode:'transit',pace,from:'11:00',until:'22:00',budget:500,diet:'不吃辣，花生过敏'}}))};
}
function make(name,category,kind,price,overrides={}){
  return {name,category,kind,price,source:'amap',hours:'10:00-22:30',rating:4.5,
    area:'徐家汇',lon:121.4366+(name.charCodeAt(0)%17)*.0003,lat:31.1955+(name.charCodeAt(1)%13)*.00025,...overrides};
}
const play=(name,category,o)=>make(name,category,'activity',60,o);
const dinner=(name,category,o)=>make(name,category,'food',105,{hours:'11:00-14:00 17:00-21:30',...o});
const sweet=(name,category,o)=>make(name,category,'food',28,{rating:4.9,...o});
const meals=[dinner('槐庭小馆','本帮菜'),dinner('海棠粤厨','粤菜'),dinner('明月食堂','日料'),
  dinner('溪上人家','江浙菜'),dinner('青叶餐厅','西餐'),dinner('锦禾小馆','本帮菜')];
const sweets=[sweet('露台咖啡','咖啡馆'),sweet('纸船甜品','甜品店'),sweet('橙花果汁','冷饮店'),
  sweet('石阶奶茶','饮品店'),sweet('小树冰淇淋','冰淇淋店'),sweet('猫爪蛋糕','糕点店'),
  sweet('白鹭茶饮','茶饮店'),sweet('杏子面包','面包店'),sweet('椰岛鲜榨','果茶饮品店')];
const arts=[play('漆木手作坊','DIY手工'),play('窗边美术馆','艺术展览',{hours:'周二至周日 10:00-17:00'}),
  play('向北桌游社','桌游'),play('远岸书店','书店'),play('玉兰公园','公园散步',{price:0}),
  play('山谷影城','电影院'),play('三色陶艺室','手工'),play('长廊摄影展','展览'),play('星桥跑团社','桌游')];
const sports=[play('云顶攀岩馆','运动'),play('飞羽羽毛球馆','体育运动'),play('水纹游泳馆','游泳'),
  play('热力运动公园','运动场馆'),play('追风骑行中心','运动'),play('光影滑冰场','滑冰运动')];
const show={name:'音乐剧《屋顶的风》',venue:'模拟星光剧场',time:'19:30',price:180,duration:120};
const signatures = new Map([...meals,...sweets,...arts,...sports].map(x=>[x.name,x]));
const isSweet=s=>sweets.some(x=>x.name===s.name);
const isDinner=s=>meals.some(x=>x.name===s.name);
const intense=s=>sports.some(x=>x.name===s.name);
const all=plans=>plans.flatMap(p=>p.stops);
const liked=(r,shops)=>{for(const u of r.people)u.likes=shops.map(x=>x.name);return r};
function solve(r,shops,n=3) {
  context.payload=JSON.stringify([r,shops,[]]);
  const result=JSON.parse(simulate.runInContext(context,{timeout:3000}));
  if(n!==null)assert.equal(result.length,n,'可选地点充分时应给出三条路线，实际 '+pretty(result));
  for(const p of result){
    assert(p.stops.length>0,'不能返回空行程');
    assert(!p.stops.some(x=>x.slot==='午餐'||x.slot==='上午'),'13 时集合不应再安排上午项目或午餐');
    if(p.startAt)assert(t(p.startAt)>=t(r.meet),'首站早于约定时间');
    const total=p.stops.reduce((n,s)=>n+(s.budget||0),0);
    assert(p.cost===Math.ceil(total)&&p.cost<=500,'预算口径不一致或超出人均 500 元');
  }
  return result;
}
let count=0,ok=0;
function test(name,fn){
  count++;
  try{fn();ok++;console.log('✓', name)}
  catch(e){console.error('✗',name,'—',e.message);process.exitCode=1}
}
const base=[...arts,...sweets,...sports,...meals];
test('三人 13:00、预算 500 元，各路线有晚餐和实质活动，跨来源不重复',()=>{
  const r=fixture();r.events=[show];
  const choices=solve(r,[...base,...arts.map(x=>({...x,source:'meituan'})),play('向北桌游社（大堂店）','桌游')]);
  const seen=new Set();
  for(const p of choices){
    assert.equal(p.stops.filter(s=>s.slot==='晚餐'&&isDinner(s)).length,1,pretty([p]));
    assert(p.stops.some(s=>!isDinner(s)&&!isSweet(s)),'不应全程吃喝：'+pretty([p]));
    for(const s of p.stops){
      const brand=(s.venue||s.name).replace(/[（(].*?[）)]/g,'').replace(/\s/g,'');
      assert(!seen.has(brand),'同店或同品牌跨路线重复：'+brand);
      seen.add(brand);
    }
  }
});
test('甜品和饮品收藏很多时，正餐之外每条路线最多一站吃喝，仍有游玩',()=>{
  const r=liked(fixture(['咖啡、下午茶、手工','甜品、茶饮、运动','面包、看展、咖啡'],'rich'),sweets);
  const out=solve(r,base);
  for(const p of out){
    assert(p.stops.filter(isSweet).length<=1,'甜品饮料挤占多个活动：'+pretty([p]));
    assert(p.stops.some(s=>!isSweet(s)&&!isDinner(s)),'不应只吃喝：'+pretty([p]));
  }
});
test('茶饮店、面包店不能作为晚餐，真实餐厅充足时不漏晚饭',()=>{
  const r=liked(fixture(['面包茶饮','咖啡甜品','茶馆、面包']),sweets.slice(6));
  const out=solve(r,[...sweets.slice(6),...meals,...arts]);
  for(const p of out)assert(p.stops.some(s=>s.slot==='晚餐'&&isDinner(s)),'没有实际正餐：'+pretty([p]));
});
test('可选项目充足时，不把同一类桌游或手作排两次',()=>{
  const games=[play('橙子狼人杀','桌游'),play('航线剧本杀','桌游'),play('圆点桌游馆','桌游'),play('紫月跑团','桌游')];
  const r=liked(fixture(['桌游','狼人杀、剧本杀','桌游和手工'],'rich'),games);
  const out=solve(r,[...games,...meals,...arts,...sports]);
  for(const p of out)for(const k of ['桌游','手工']){
    assert(p.stops.filter(s=>s.type===k).length<=1,'同类活动重复：'+pretty([p]));
  }
});
test('即使大家喜欢运动，每条路线最多一次高强度活动，避免下午晚上连练',()=>{
  const r=liked(fixture(['运动、羽毛球','运动、攀岩','运动、骑行、滑冰'],'rich'),sports);
  for(const p of solve(r,[...sports,...arts,...meals])){
    assert(p.stops.filter(intense).length<=1,'运动过密：'+pretty([p]));
  }
});
test('轻松节奏不超过三站，不为高分项目安排两次远距离折返',()=>{
  const r=fixture(['散步、看展','桌游、手作','拍照、逛书店'],'easy');
  r.people.forEach(u=>u.pref.mode='walking');
  const far=play('模拟远郊美术馆','艺术展览',{lon:121.645,lat:31.32,rating:5});
  liked(r,[far]);
  for(const p of solve(r,[far,...arts,...meals,...sports])){
    assert(p.stops.length<=3,'轻松节奏过密：'+pretty([p]));
    for(let i=1;i<p.stops.length;i++){
      const x=p.stops[i-1],y=p.stops[i];
      assert(Math.hypot((x.lon-y.lon)*95.1,(x.lat-y.lat)*111.2)<8,'步行转场距离不合理：'+pretty([p]));
    }
  }
});
test('周六闭馆、过早打烊、开门太晚、过敏忌口和超预算候选均排除',()=>{
  const bad=[play('秋日展馆','看展',{hours:'周一至周五 09:00-21:00 周六至周日 闭馆'}),
    play('早场陶艺','手作',{hours:'08:00-12:30'}),play('深夜桌游','桌游',{hours:'22:30-次日02:00'}),
    play('豪华影厅','电影',{price:501}),dinner('花生料理坊','本帮菜'),dinner('麻辣红油小馆','川菜')];
  const r=liked(fixture(),bad),out=solve(r,[...bad,...base]);
  assert(!all(out).some(s=>bad.some(b=>b.name===s.name)),'排入不满足条件的地点：'+pretty(out));
  for(const s of all(out)){
    const x=signatures.get(s.name);
    if(x?.hours.includes('17:00') && !isDinner(s))assert.notEqual(s.slot,'晚上','晚间错排闭馆场所');
  }
});
test('自加音乐剧保留真实场馆、时间，拒绝跨日期和无法在返程前结束的场次',()=>{
  const r=fixture();
  const bad=[{...show,name:'音乐剧《明天》',date:'2030-03-17'}, {...show,name:'音乐剧《尾班车》',time:'21:30'}];
  r.events=[show,...bad];
  const out=solve(r,[...arts,...meals]);
  const chosen=all(out).filter(s=>s.name===show.name);
  assert.equal(chosen.length,1,'可行的固定音乐剧应被选中一次：'+pretty(out));
  assert.equal(chosen[0].venue,show.venue);assert.equal(chosen[0].time,show.time);
  assert(!all(out).some(s=>bad.some(b=>b.name===s.name)),'场次日期或散场时间错误');
  const p=out.find(p=>p.stops.includes(chosen[0]));
  assert.equal(p.stops.at(-1).name,show.name,'21:30 散场后不应再塞一个晚间项目');
});
test('重叠场次不可同线，晚开门的餐厅不能插入开演前',()=>{
  const r=fixture();const overlap={...show,name:'音乐剧《海边》',venue:'第二模拟剧场',time:'19:45'};
  r.events=[show,overlap];
  const late=dinner('夜间食舍','本帮菜',{hours:'19:00-20:45'});
  const out=solve(liked(r,[late]),[late,...arts,...meals]);let hits=0;
  for(const p of out){
    const theatre=p.stops.filter(s=>[show.name,overlap.name].includes(s.name));
    assert(theatre.length<=1,'演出时段重叠：'+pretty([p]));
    if(theatre.length){hits++;assert(!p.stops.some(s=>s.name===late.name),'晚餐和演出冲突：'+pretty([p]));}
  }
  assert(hits>0,'须至少产生一条含演出的真实测试路径');
});
test('同一家剧院不能既排作独立景点，又重复排入已选场次',()=>{
  const r=fixture();r.events=[show];
  const theatre=play(show.venue,'剧场');
  const out=solve(liked(r,[theatre]),[theatre,...meals,...arts]);
  assert.equal(all(out).filter(s=>(s.venue||s.name)===show.venue).length,1,'重复计算了同一剧院：'+pretty(out));
});
test('候选稀缺时宁可少给路线，也不能复制同一地点或捏造候选',()=>{
  const shops=[arts[0],meals[0]],out=solve(fixture(),shops,null);
  const names=all(out).map(s=>s.name);
  assert(names.length>0&&names.every(n=>shops.some(x=>x.name===n))&&new Set(names).size===names.length,pretty(out));
});
test('大类标签是体育休闲的桌游和狼人杀不重复，不把培训基地排作音乐剧',()=>{
 const a=play('猎人桌游(徐家汇店)','体育休闲服务'),b=play('星幕狼人杀','运动场所'),c=play('某音乐剧表演艺术基地(长宁总店)','音乐剧'),d=play('某艺术中心','话剧');
 const r=liked(fixture(['桌游','音乐剧和手工','狼人杀与看展'],'rich'),[a,b,c,d]);
 const results=solve(r,[a,b,c,d,...arts,...meals]);
 assert(!all(results).some(x=>x.name===c.name||x.name===d.name),'表演基地或场所被误作已核实演出');
 assert(all(results).some(x=>x.name===a.name&&x.type==='桌游'));
 assert(!results.some(p=>p.stops.filter(x=>x.type==='桌游').length>1),pretty(results))
});
test('三个成员的意愿均参与选店，最高预算按最紧的一位，避免超限和自动补满',()=>{
 const r=fixture(['我想做陶艺','想去看展','想吃本帮菜']);
 r.people[1].pref.budgetMin=100;r.people[2].pref.budget=280;
 const out=solve(r,[...arts,...meals,dinner('只此一家','本帮菜',{price:300})]);
 assert(out.every(p=>p.cost<=280));
 const names=all(out).flatMap(s=>s.matches||[]).map(m=>m.nick);
 for(const u of r.people)assert(names.includes(u.nick),u.nick+' 的喜好被忽略');
 assert(out.some(p=>p.cost<280));
});
test('到达已错过午餐时不生成漏餐路线；调整集合时间后跟随活动开门',()=>{
 const r=fixture();r.autoMeet=true;r.meet='12:45';r.people.forEach(p=>{p.pref.from='12:35';p.pref.lon=121.27});
 const act=play('下午开门手工坊','手工',{hours:'15:45-18:00'});
 const out=solve(r,[act,dinner('午市餐馆','本帮菜',{hours:'11:00-14:30'})],null);
 assert.equal(out.length,0,'不能把漏午餐、漏晚餐的下午活动作为完整路线');
 r.meet='13:30';r.people.forEach(p=>{p.pref.lon=121.4366;p.pref.lat=31.1955});
 const valid=solve(r,[act,dinner('晚市粤菜餐馆','粤菜')],null);
 assert(valid.some(p=>p.startAt==='15:45'));assert(valid.every(p=>p.stops.some(s=>s.slot==='晚餐')));
});
console.log('通过 '+ok+' / '+count+' 项');
