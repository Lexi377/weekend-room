import fs from 'node:fs';
import vm from 'node:vm';
import assert from 'node:assert/strict';
const ctx=vm.createContext({assert});
const run=s=>vm.runInContext(s,ctx);
run(fs.readFileSync('worker/index.js','utf8').replace(/^export default /m,'const worker='));
run(`
const q='去徐家汇周边吧';
const r={phase:'plans',area:q,cap:2,host:'a',people:['桌游，咖啡，美食','手工，音乐剧'].map((wishes,i)=>({nick:'test'+i,id:i?'b':'a',pref:{from:i?'09:00':'11:00',until:'21:30',mode:'transit',budget:i?920:860,budgetMin:i?260:320,pace:'normal',wishes,diet:''}})),date:'2026-12-20',meet:'11:35',autoMeet:true,round:9,plans:[],custom:[],notes:[],events:[],search:{id:'t',at:Date.now(),status:{amap:{state:'done'},meituan:{state:'done'},xhs:{state:'done'}}}};
const sample=['陶艺手作','桌游世界','书店','江浙菜馆','本帮菜餐厅','粤菜餐厅'].map((name,i)=>({name,source:i%2?'amap':'meituan',kind:i>2?'food':'activity',price:100,area:'徐家汇吧',hours:'10:00-22:00',lon:121.435,lat:31.195}));
r.live=sample;
`);
console.log('areas',run('areaNames(q)'),'old pool routes',run('livePlans(r,sample).length'));
for(const [s,expected] of [
 ['去徐家汇周边吧','徐家汇'],['我们想在徐家汇附近逛逛呀！','徐家汇'],['徐家汇商圈就行','徐家汇'],
 ['静安寺附近吧','静安寺'],['五角场一带都可以','五角场'],['先去人民广场，再去新天地吧','人民广场/新天地'],
 ['先去徐家汇周边，然后到静安寺附近逛逛','徐家汇/静安寺'],['徐家汇或新天地都可以','徐家汇/新天地'],
 ['武康路—安福路','武康路—安福路'],['外滩—南京东路','外滩—南京东路'],['北外滩','北外滩'],
 ['人民广场／静安寺','人民广场/静安寺'],['上海图书馆','上海图书馆'],['徐家汇桌游吧','徐家汇桌游吧'],['全上海','全上海'],
 ['新天地附近，新天地','新天地']
])assert.equal(run('areaNames('+JSON.stringify(s)+').join("/")'),expected,s);
assert.equal(run('zoneOrigin(r).name'),'徐家汇');
assert.equal(run('words(r).areas.join()'),'徐家汇');
assert(run('noteQuery(r).includes("徐家汇 ")&&!noteQuery(r).includes("吧")'));
run('compute(r)');
assert.equal(run('r.plans.length'),1); // 三家餐厅仅足够一套含午晚餐且不重复的路线。
assert(run('r.plans.every(p=>["午餐","晚餐"].every(slot=>p.stops.some(s=>s.slot===slot)))'));
assert(run('r.plans.every(p=>p.stops.every(s=>s.area==="徐家汇"))'));
assert(run('r.plans.flatMap(p=>p.stops).length===3'));
assert.equal(run('livePlans({...r,area:"静安寺"},sample).length'),0);
assert.equal(run('livePlans({...r,area:"外滩"},sample.map(s=>({...s,area:"北外滩"}))).length'),0);
assert.equal(run('livePlans({...r,area:"北外滩"},sample.map(s=>({...s,area:"外滩"}))).length'),0);
assert.equal(run('livePlans(r,sample.map(s=>({...s,hours:"周日闭店"}))).length'),0);
assert.equal(run('livePlans(r,sample.map(s=>({...s,price:1000}))).length'),0);
run(`const two=sample.map((s,i)=>({...s,...(i>2?spot(districtNamed('新天地')):{}),name:s.name,area:i>2?'新天地':'徐家汇'})).concat({...sample[3],name:'徐家汇午市餐厅'})`);
assert(run('livePlans({...r,area:"先去徐家汇，再去新天地吧"},two).some(p=>[...new Set(p.stops.map(s=>s.area))].join("/")==="徐家汇/新天地")'));
assert(run('livePlans({...r,area:"徐家汇或新天地都可以"},two).every(p=>new Set(p.stops.map(s=>s.area)).size===1)'));
console.log('PASS parsing, search, route generation, historical labels, boundaries, availability, budget, order, alternatives');
assert.equal(run('livePlans(r,sample.map(s=>({...s,lon:121.48,lat:31.216}))).length'),0);
assert.equal(run('inPlanDistrict({name:"假设餐馆（北外滩店）"},districtNamed("外滩"))'),false);
assert.equal(run('inPlanDistrict({name:"假设餐馆（港汇恒隆店）"},districtNamed("徐家汇"))'),true);
assert.equal(run('livePlans({...r,area:"全上海"},sample).length'),1);
console.log('PASS reject distant coordinates and mismatched branches only within a named district');
run(`const cake={...sample[0],name:"手工千层蛋糕",category:"蛋糕店",kind:"food"};`);
assert(run('livePlans(r,[cake,...sample.slice(3)]).flatMap(p=>p.stops).every(s=>s.name!==cake.name||s.type==="茶歇"&&!s.matches.some(m=>m.why==="手工"))'));
assert(run('livePlans(r,[{...cake,name:"蛋糕烘焙DIY体验"},...sample.slice(3)]).flatMap(p=>p.stops).some(s=>s.type==="手工"&&s.matches.some(m=>m.why==="手工"))'));
console.log('PASS a handmade dessert is not a craft workshop');
