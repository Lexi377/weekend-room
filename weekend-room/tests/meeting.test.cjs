'use strict';
// 纯函数回归。先在 weekend-room 运行 node scripts/assemble.mjs。
// 此测试只读本地打包文件，完全使用虚构的房间、账号和起点，不访问网络、数据库或真实房间。
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');
const assert = require('node:assert/strict');
const file = path.resolve(__dirname, '../worker/index.js');
const source = fs.readFileSync(file, 'utf8').replace(/^export\s+default\s+/m, 'const workerExport = ');
const ctx = vm.createContext(Object.create(null), {codeGeneration:{strings:false,wasm:false}});
vm.runInContext(source, ctx, {filename:'weekend-worker.js', timeout:3000});
const evaluate = new vm.Script('JSON.stringify(view(JSON.parse(roomJSON), viewer, "DEMO23456789", 8))');
const station = {name:'上海大学',lon:121.388884,lat:31.320586};
const dest = {name:'徐家汇',lon:121.436603,lat:31.195514};
const makeUser = (id,nick,lon,lat) => ({
  id, nick, key:'FAKE_PRIVATE_KEY_' + id,
  pref:{origin:'模拟私密起点_' + id, lon, lat, mode:'transit', pace:'normal',
    from:'09:00',until:'22:00',budget:500,wishes:'散步看展',diet:'模拟私密餐饮偏好_' + id}
});
const first = {name:'模拟美术空间',slot:'下午',area:'徐家汇',lon:121.43581,lat:31.19611};
const theatre = {name:'模拟音乐剧',venue:'模拟演出场馆',slot:'下午',area:'徐家汇',lon:121.43711,lat:31.1956};
const other = {name:'模拟咖啡馆',slot:'下午',area:'徐家汇',lon:121.436112,lat:31.19498};
const plan = (id,stop) => ({id,title:'模拟路线'+id,reason:'仅供本地测试',cost:100,
  stops:[{...stop},{name:'模拟晚餐店',slot:'晚餐',area:'徐家汇',lon:121.43191,lat:31.19239}]});
function fixture() {
  return {
    host:'A',name:'虚拟房间',date:'2030-03-16',cap:3,phase:'plans',round:2,area:'徐家汇',
    meet:'13:30',point:'徐家汇',meeting:{...dest},chat:[],events:[],live:[],areas:[],notes:[],
    plans:[plan('p0',first),plan('p1',theatre)],custom:[plan('cB',other)],final:'',
    people:[makeUser('A','测试甲',121.387815,31.320511),makeUser('B','测试乙',121.389921,31.320685),
            makeUser('C','测试丙',121.517536,31.287619)]
  };
}
function show(room,id) {
  ctx.roomJSON = JSON.stringify(room);
  ctx.viewer = id;
  const raw = evaluate.runInContext(ctx,{timeout:1000});
  const data = JSON.parse(raw);
  assert.equal(data.me,id);
  for (const person of room.people) {
    assert(!raw.includes(person.key), '任何浏览者均不得收到成员认证字段');
    if (person.id === id || !person.pref) continue;
    const seen = data.people.find(p=>p.id===person.id)?.pref;
    for (const field of ['origin','lon','lat','diet']) {
      assert(!seen || !(field in seen), '成员偏好泄露了他人的 '+field);
      const value = person.pref[field];
      if (value !== null && value !== undefined && value !== '') {
        assert(!raw.includes(String(value)), '房间其他字段泄露了他人的 '+field);
      }
    }
  }
  assert(Array.isArray(data.companions), 'view 必须提供 companions 数组，请先重新组装 Worker');
  return data;
}
function assertPair(out) {
  assert(out.companions.length>0,'相近的两个公交起点应收到同行建议');
  for (const tip of out.companions) {
    assert.deepEqual([...tip.names].sort(),['测试乙','测试甲'].sort(),'提示仅包含两名同行者且包括本人');
    assert.equal(tip.station?.name?.replace(/(?:地铁)?站$/,''), station.name);
    for (const axis of ['lon','lat']) {
      assert(Number.isFinite(tip.station[axis]),'公共站点坐标须为数值');
      assert(Math.abs(tip.station[axis]-station[axis])<0.0001,'同行建议应指向公共车站，不应指向成员起点或均值');
    }
  }
}
function checkChoices(out) {
  for (const [id,stop] of [['p0',first],['p1',theatre],['cB',other]]) {
    const choice=out.choices.find(p=>p.id===id);
    assert(choice, '系统和自定义路线均须存在');
    const expected = stop.venue || stop.name;
    assert.equal(choice.stops[0].venue || choice.stops[0].name,expected,'首站为场次时须保留场馆');
    // 允许网页直接从首站取出集合点；服务端若另给集合点字段，须与同一方案的首站一致。
    for(const key of ['point','meeting','meetingPoint']) {
      if (choice[key] == null) continue;
      const actual = typeof choice[key]==='string' ? choice[key] : choice[key].name;
      assert.equal(actual, expected, '不能跨方案复用集合点：'+id+' / '+key);
    }
  }
}
let ran=0;
function test(name,fn) {
  try {fn();ran++;console.log('✓ '+name)}
  catch(err) {console.error('✗ '+name+' — '+err.message);process.exitCode=1}
}
test('A 与 B 均收到上海大学站同行提示，远端 C 看不到',()=>{
  const room=fixture();
  for(const id of ['A','B'])assertPair(show(room,id));
  assert.deepEqual(show(room,'C').companions,[]);
});
test('系统方案、自定义路线及演出场馆各取本方案首站',()=>checkChoices(show(fixture(),'C')));
test('定稿后仍按所选首站判断同行，不向第三人公开建议',()=>{
  const r=fixture();r.phase='final';r.final='p1';
  assertPair(show(r,'B'));assert.deepEqual(show(r,'C').companions,[]);
});
for (const [name,modify] of [
  ['一人只剩一分钟到集合时间',r=>{r.people[1].pref.from='13:29'}],
  ['相邻成员未填起点',r=>{Object.assign(r.people[1].pref,{origin:'',lon:null,lat:null})}],
  ['相邻成员尚未提交需求',r=>{delete r.people[1].pref}],
  ['房间只有一名成员',r=>{r.people.length=1;r.custom=[]}],
  ['两名成员出发地相距较远',r=>{r.people.splice(1,1);r.custom=[]}],
  ['未选商圈，仍处于讨论阶段',r=>{Object.assign(r,{phase:'areas',area:'',meet:'',point:'',meeting:null,plans:[],custom:[]})}]
])test(name+'时无同行提示',()=>{
  const room=fixture();modify(room);
  for(const p of room.people)assert.deepEqual(show(room,p.id).companions,[],p.nick+' 不应收到同行建议');
});
test('房间以外的身份不能读取同行建议',()=>{
  assert.throws(()=>show(fixture(),'OUTSIDE'), e=>e?.status===403);
});
console.log('通过 '+ran+' / 10 项');
