// Only a short-lived phrase and an opaque job id go to the read-only local adapter.
// The adapter never receives member details, chat, credentials or room links.
async function bridge(request,env){
 check(request.method==='POST'&&env.WEEKEND_BRIDGE&&await hash(request.headers.get('authorization')||'')===await hash('Bearer '+env.WEEKEND_BRIDGE),'未授权',403);
 const txt=await request.text();check(txt.length<36000,'请求过长');const d=JSON.parse(txt),db=env.DB,now=Date.now();

 if(d.act==='poll'){
  const job=await db.prepare('UPDATE jobs SET claimed=? WHERE id=(SELECT id FROM jobs WHERE claimed=0 AND expires>? ORDER BY expires ASC LIMIT 1) RETURNING id,token,phrase').bind(now,now).first();
  return reply({job:job?{id:job.id,secret:job.token,query:job.phrase,kind:'xhs'}:null})
 }
 check(d.act==='complete'&&d.kind==='xhs','仅支持笔记');
 const row=await db.prepare('SELECT room,expires FROM jobs WHERE id=? AND token=? AND claimed>0').bind(d.id,d.secret).first();if(!row||row.expires<now)return reply({expired:true});
 const notes=(Array.isArray(d.items)?d.items:[]).map(n=>({title:clean(n.title,100),url:clean(n.url,90),image:/^https:\/\/[a-z0-9-]+\.xhscdn\.com\/[^?\s#]+$/i.test(n.image)?clean(n.image,360):''})).filter(n=>n.title&&/^https:\/\/www\.xiaohongshu\.com\/explore\/[\da-f]{24}$/.test(n.url)).slice(0,24);
 const problem=({login:'小红书需要重新扫码登录',network:'小红书搜索暂时未返回',invalid:'请换个简短的商圈关键词',rate:'小红书服务暂时限制了访问频率，请稍后再试。',limit:'本机搜索服务需要更新，请重启小红书搜索。'})[d.error]||'没有相符的公开笔记';
 if(d.id.startsWith('ev-'))await completeEvents(env,row.room,d.id,notes,notes.length?'':problem);
 else await attach(env,row.room,d.id,'xhs',notes,notes.length?'':problem);
 await db.prepare('DELETE FROM jobs WHERE id=?').bind(d.id).run();
 return reply({ok:true})
}
async function queueNotes(env,code,id,query){
 const db=env.DB,now=Date.now();
 await reserveQuery(db,'xhs');
 const field=id.startsWith('ev-')?'$.week.id':'$.search.id';
 await db.batch([
  db.prepare('DELETE FROM jobs WHERE expires<? OR (room=? AND (id LIKE \'ev-%\')=? AND id<>? AND EXISTS (SELECT 1 FROM rooms WHERE code=? AND json_extract(body,?)=?))').bind(now,code,id.startsWith('ev-')?1:0,id,code,field,id),
  db.prepare('INSERT OR IGNORE INTO jobs(id,room,token,phrase,expires) SELECT ?,?,?,?,? WHERE EXISTS (SELECT 1 FROM rooms WHERE code=? AND json_extract(body,?)=?)').bind(id,code,random(42),query,now+85000,code,field,id)
 ]);
}

async function completeEvents(env,code,id,notes,message){
 for(let i=0;i<5;i++){
  const row=await env.DB.prepare('SELECT body,rev FROM rooms WHERE code=?').bind(code).first();if(!row)return;
  const state=JSON.parse(row.body);if(state.week?.id!==id)return;
  const day=state.date,valid=notes.filter(x=>activeNotes(x.title,day));
  const related=valid.filter(n=>/周末|活动|演唱会|市集|节日|音乐节|展览|艺术节|快闪|音乐剧|美食节|嘉年华|剧场|演出|面包节|咖啡节|灯会|跨年|音乐会|脱口秀|看展/.test(n.title)).slice(0,3);
  state.week={id,at:Date.now(),state:'done',results:related,message:related.length?'':message||'这次没有找到能对应日期的活动线索。'};
  const ok=await env.DB.prepare('UPDATE rooms SET body=?,rev=rev+1 WHERE code=? AND rev=?').bind(JSON.stringify(state),code,row.rev).run();if(ok.meta.changes)return
 }
}
function activeNotes(t,day){
 const yy=Number(day.slice(0,4)),m=Number(day.slice(5,7)),d=Number(day.slice(8,10));
 const full=t.match(/(20[12]\d)年?/);
 if(full&&+full[1]!==yy)return false;
 const ymd=t.match(/(?:^|[^\d])(2\d)(0[1-9]|1[0-2])([0-2]\d|3[01])(?:[^\d]|$)/);
 if(ymd&&(+ymd[1]+2000!==yy||+ymd[2]!==m||+ymd[3]!==d))return false;
 const dates=Array.from(t.matchAll(/(?:^|[^\d])([01]?\d)[月.\/]([0-3]?\d)(?:日|号)?/g),x=>+x[1]*100+(+x[2])).filter(x=>x>=101&&x<=1231);
 if(dates.length&&/节|场|演|剧|市集|展|周末|期间|限定|快闪|开票|活动/.test(t))return m*100+d>=Math.min(...dates)&&m*100+d<=Math.max(...dates);
 return true
}
