'use strict';
// 独立合成场景：少数成员的兴趣不能被多数人的高分偏好挤掉。
const fs=require('node:fs'),path=require('node:path'),vm=require('node:vm'),assert=require('node:assert/strict');
const ctx=vm.createContext(Object.create(null),{codeGeneration:{strings:false,wasm:false}});
for(const name of ['metro','shared','providers','search','meeting','live-engine','service']){
 vm.runInContext(fs.readFileSync(path.join(__dirname,'../src',name+'.js'),'utf8').replace(/^export default /m,'const workerAPI='),ctx);
}
const room={area:'江畔',date:'2030-03-16',meet:'11:30',autoMeet:false,events:[],
 people:['看展','看展','手工'].map((wishes,i)=>({nick:'成员'+i,pref:{wishes,from:'10:00',until:'22:00',budget:300,pace:'normal',mode:'transit',lon:121.4,lat:31.2,diet:''}}))};
const make=(name,category,kind,price)=>({name,category,kind,price,area:'江畔',lon:121.4,lat:31.2,hours:'10:00-23:00',source:'amap',rating:4.5});
const shops=[make('青石美术馆','展览','activity',20),make('流光博物馆','展览','activity',20),make('静水摄影展','展览','activity',20),
 make('纸鸢陶艺坊','手工','activity',20),make('木叶手作室','手工','activity',20),make('风铃银饰工坊','手工','activity',20),
 ...['本帮菜','粤菜','日料','西餐','江浙菜','韩餐'].map((c,i)=>make(['春日','海岸','枫林','白鹭','溪畔','星河'][i]+'餐厅',c,'food',35))];
function solve(r=room,opts={}){ctx.input=JSON.stringify([r,shops,[],opts]);return JSON.parse(vm.runInContext('JSON.stringify(livePlans(...JSON.parse(input)))',ctx,{timeout:3000}));}
const out=solve();assert(out.length,'应有完整方案');
for(const p of out){
 assert.equal(p.stops.length,4,'长时间普通出游允许两餐加两项活动');
 assert(p.stops.some(s=>s.slot==='午餐')&&p.stops.some(s=>s.slot==='晚餐'));
 assert(p.stops.some(s=>s.type==='看展')&&p.stops.some(s=>s.type==='手工'),'多数和少数成员都应有匹配的活动');
 assert(p.cost<=300);assert.equal(new Set(p.stops.map(s=>s.name)).size,p.stops.length);
 for(let i=1;i<p.schedule.length;i++)assert(p.schedule[i].start>=p.schedule[i-1].end,'活动不能重叠');
}
const capped=solve(room,{maxStops:3});assert(capped.length);assert(capped.every(p=>p.stops.length<=3),'用户指定站数上限必须优先');
const easy=structuredClone(room);easy.people.forEach(p=>p.pref.pace='easy');const relaxed=solve(easy);assert(relaxed.length);assert(relaxed.every(p=>p.stops.length<=3),'轻松节奏不增加活动密度');
const noWishes=structuredClone(room);noWishes.people.forEach(p=>p.pref.wishes='');assert(solve(noWishes).length,'未填写兴趣也应能生成完整路线');
console.log('成员覆盖回归通过：兼顾少数偏好、保留两餐、显式上限与轻松节奏、空偏好');
