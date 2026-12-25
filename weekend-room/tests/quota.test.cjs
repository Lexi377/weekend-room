const fs=require('node:fs'),vm=require('node:vm'),{DatabaseSync}=require('node:sqlite'),assert=require('node:assert/strict');
const db=new DatabaseSync(':memory:');
for(const f of ['0000_weekend.sql','0001_search.sql'])db.exec(fs.readFileSync('drizzle/'+f,'utf8'))
const DB={prepare(sql){const q=db.prepare(sql);return {bind(...args){return {first(){return q.get(...args)},run(){return q.run(...args)}}}}}};
let t=Date.parse('2026-12-18T16:00:00+08:00');
class TestDate extends Date {static now(){return t}}
const ctx=vm.createContext({Date:TestDate,TextEncoder,crypto:global.crypto,DB,console});
vm.runInContext(fs.readFileSync('worker/index.js','utf8').replace(/^export\s+default\s+/m,'const worker='),ctx);
const run=(s)=>vm.runInContext(s,ctx);
(async()=>{
 for(const name of ['amap','meituan','xhs']){
  ctx.provider=name;
  const slot=await run("hash('third|'+provider+today()+'|'+Math.floor(Date.now()/172800000))");
  db.prepare('INSERT INTO quota VALUES (?,?,?)').run(slot,116,0);
  await run('reserveQuery(DB,provider)');assert.equal(db.prepare('SELECT n FROM quota WHERE slot=?').get(slot).n,117);
  db.prepare('UPDATE quota SET n=4999 WHERE slot=?').run(slot);
  await run('reserveQuery(DB,provider)');
  await assert.rejects(run('reserveQuery(DB,provider)'),e=>e.status===429&&e.message.includes('5000'));
  assert.equal(db.prepare('SELECT n FROM quota WHERE slot=?').get(slot).n,5000);
  assert.equal(db.prepare('SELECT expires FROM quota WHERE slot=?').get(slot).expires,Date.parse('2026-12-19T00:00:00+08:00'));
  console.log(name,'old counts, 5000 OK, 5001 blocked and not counted');
 }
 for(const point of ['2026-12-19T00:00:00+08:00','2026-12-19T08:00:00+08:00','2026-12-19T23:59:59+08:00']){
  t=Date.parse(point);await run('reserveQuery(DB,"amap")')
 }
 assert.equal(db.prepare('SELECT n FROM quota WHERE n<5000').get().n,3);
 run(`const state={search:{id:'legacy',at:Date.now()-100000,by:'a',status:{amap:{state:'error',message:'本时段查询额度已用完。'},meituan:{state:'done',count:3},xhs:{state:'done',count:9}}},people:[{id:'a',key:'A',ballot:['p1']},{id:'b',key:'B'}],host:'a',plans:[{id:'p1'}],live:[{name:'abc'}],round:12};const change={act:'retrySource',channel:'amap',id:'legacy'}`);
 assert.throws(()=>run("mutate(state,change,'B')"),e=>e.status===403);
 run("mutate(state,change,'A')");
 assert.equal(run('state.search.status.amap.state'),'pending');
 assert.equal(run('state.search.status.xhs.count'),9);assert.equal(run('state.search.status.meituan.count'),3);
 assert.equal(run('state.people[0].ballot[0]'),'p1');assert.equal(run('state.plans[0].id'),'p1');assert.equal(run('state.live[0].name'),'abc');
 assert.throws(()=>run("mutate(state,change,'A')"),e=>e.status===409);
 console.log('Beijing midnight rollover, no 08:00 reset, source-only retry with prior ballots intact OK');
})().catch(e=>{console.error(e);process.exit(1)})
