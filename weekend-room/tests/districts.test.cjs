const fs=require('node:fs'),vm=require('node:vm'),assert=require('node:assert/strict');
const ctx=vm.createContext({console,TextEncoder,crypto:global.crypto});
const run=s=>vm.runInContext(s,ctx);
run(fs.readFileSync('worker/index.js','utf8').replace(/^export\s+default\s+/m,'const worker='));
run(`const fixture={phase:'areas',date:'2026-12-20',people:[{id:'a',key:'A',nick:'lexi',pref:{from:'12:00',until:'22:00',budget:500,lon:121.388884,lat:31.320586,wishes:'桌游手工、本帮菜'}},{id:'b',key:'B',pref:{from:'12:00',until:'22:00',budget:400,lon:121.471,lat:31.232,wishes:'看展，散步'}}],host:'a',round:1,search:{id:'q',at:Date.now(),status:{amap:{state:'done'},meituan:{state:'done'},xhs:{state:'done'}}},plans:[],custom:[],live:[
{name:'美团奇怪店',area:'上海',source:'amap',kind:'mall',category:'商场',lon:121.435,lat:31.195},
{name:'某公园小店',area:'上海',kind:'food',source:'amap',category:'本帮菜',lon:121.437,lat:31.198},
{name:'徐家汇桌游店',area:'上海',kind:'activity',source:'meituan',category:'桌游'}],notes:[{title:'周末徐家汇桌游',url:'https://www.xiaohongshu.com/explore/abcdef123456abcdef123456'}],areas:[{name:'某个商场',anchor:'该商场',lon:121.436,lat:31.196}]};`);
const rows=JSON.parse(run('JSON.stringify(rankNow(fixture))'));console.log(rows.map(x=>x.name).join('、'));
assert(rows.length===8&&rows.every(x=>x.range&&x.anchor.endsWith('地铁站')));
assert(!rows.some(x=>/某个|某公园|奇怪店|桌游店/.test(x.name)));
assert(rows.some(x=>x.name==='徐家汇'));
const xu=rows.find(x=>x.name==='徐家汇');assert(xu.fresh.includes('1 个餐饮')&&xu.fresh.includes('2 个玩乐')&&xu.noteLinks.length===1);
assert(run('view(fixture,"a","TEST",1).areas[0].range'));
run('mutate(fixture,{act:"areaVote",area:"徐家汇",round:1},"A")');
assert.equal(run('fixture.people[0].areaVote'),'徐家汇');
assert.throws(()=>run('mutate(fixture,{act:"areaVote",area:"某个商场",round:1},"A")'));
assert.equal(run('zoneOrigin(fixture,"新天地").name'),'新天地');
run('fixture.focus="外滩"');assert.equal(run('districtCandidates(fixture)[0].name'),'外滩—南京东路');
assert(run('CITY_AREAS.length')>=18);console.log('PASS real-district names, geo grouping, notes, votes, old rooms, explicit area focus');
