// 每一轮均以新随机 ID 向三个服务发出只读查询。同一轮仅供房间成员同步，用新搜索覆盖。
const CHANNELS=['amap','meituan','xhs'];
function beginSearch(r,me,d){
 const id=random(22),at=Date.now(),status=Object.fromEntries(CHANNELS.map(k=>[k,{state:'pending'}]));
 if(d.act==='pick'||d.act==='back')r.focus='';
 const same=!!r.area; r.search={id,at,by:me,status}; r.live=[];r.notes=[];r.areas=[];r.plans=[];r.checked=0;
 if(same)resetVotes(r,false);
}
const waitingSearch=r=>r.search&&Object.values(searchView(r).status).some(v=>['busy','pending'].includes(v.state));
const staleSearch=r=>r.search&&Object.values(r.search.status).some(s=>s.state==='pending'||s.state==='busy')&&Date.now()-r.search.at>95000;
function searchView(r){
 const s=r.search;if(!s)return null;
 const status=Object.fromEntries(CHANNELS.map(k=>[k,{...s.status[k]}]));
 for(const k of CHANNELS)if(status[k].state==='error'&&/本时段查询额度已用完|小红书已达到当日限额|今日查询额度已用完/.test(status[k].message||''))status[k].message='上次查询触发了旧限制，现已调高，可重新查询。';
 for(const k of CHANNELS)if(['pending','busy'].includes(status[k].state)&&Date.now()-s.at>95000)status[k]={state:'error',message:k==='xhs'?'小红书服务未连接，请启动搜索服务后重试':'平台超时，可重新搜'};
 return {id:s.id,at:s.at,by:s.by,status}
}
const dist=(a,b)=>Math.hypot((a.lon-b.lon)*95.1,(a.lat-b.lat)*111.2);
function words(r){
 const ps=prefs(r);
 const group=r.people.filter(m=>m.pref).map(m=>preferenceTags([m.answer||'',m.pref.wishes].join('，').replace(/(?:不去|不要|不想|别去|不吃|不玩|不看|避免|不喜欢|不爱|不做|不能吃|不考虑)[^，,。；、]*/g,'')));
 // 每人先取一个偏好，再轮到各自的第二个，避免只查到第一位成员列出的活动。
 const tokens=[];
 for(let i=0;i<Math.max(0,...group.map(g=>g.length));i++)for(const g of group)if(g[i]&&!tokens.includes(g[i]))tokens.push(g[i]);
 const areas=areaNames(r.area||''),focus=safePhrase(r.focus,24);
 const kinds=tokens.filter(x=>!restaurant(x)&&!['室内','聚会','情侣','清淡'].includes(x)),food=tokens.filter(x=>restaurant(x));
 const loc=ps.filter(x=>spot(x));const center=loc.length?{lon:+(loc.reduce((s,p)=>s+p.lon,0)/loc.length).toFixed(5),lat:+(loc.reduce((s,p)=>s+p.lat,0)/loc.length).toFixed(5)}:null;
 return {ps,areas,focus,kinds,food,tokens,center,loc,group}
}
function safePhrase(s,n=20){return clean(s,n).replace(/[^\u3400-\u9fffa-zA-Z0-9· ]/g,' ').replace(/\d{7,}/g,'').trim()}
function noteQuery(r){
 const {areas,focus,kinds,food}=words(r);
 const when=Number(r.date.slice(5,7))+'月'+Number(r.date.slice(8,10))+'日';
 if(!areas.length){
  const district=districtNamed(focus);
  const interest=focus&&!district?focus:kinds.find(t=>!/(?:音乐剧|演唱会|音乐会|演出)/.test(t))||food[0]||'周末游玩';
  return ['上海',district?district.name.replace(/[—·]/g,' '):'',interest,'周末攻略'].filter(Boolean).join(' ').slice(0,58)
 }
 const tag=focus||kinds.slice(0,2).join(' ')||food[0]||'周末游玩';
 return ['上海',areas.map(x=>safePhrase(x,12)).join(' '),!areas.length&&!focus?when:'',tag,!areas.length?'周末活动':'攻略'].filter(Boolean).join(' ').slice(0,58)
}
async function merchants(env,r,code){
 const {ps,areas,focus,tokens,group}=words(r);check(env.MEITUAN_TOKEN,'美团未配置',503);
 await reserveQuery(env.DB,'meituan');
 const span=areas.length?areas.map(s=>safePhrase(s,18)).join('、'):selectDistricts(districtCandidates(r),5).map(z=>z.name).join('、')+'等上海热门商圈，分散搜索';
 const max=Math.min(...ps.map(p=>p.budget)),tags=group.map(g=>g.slice(0,5).join('、')).filter(Boolean).join('；').slice(0,145)||'朋友聚会、当地特色',low=Math.min(max,Math.max(...ps.map(p=>p.budgetMin||0)));
 const restrictions=['海鲜','辣','坚果','素食','清真','花生','牛肉','猪肉','羊肉','乳制品'].filter(x=>ps.some(p=>p.diet.includes(x)));
 const query='只检索上海真实门店，禁止下单、购买、订座。'+r.date+'，'+r.cap+'人，'+(r.meet||'下午')+'左右，整天人均'+low+'至'+max+'元。范围：'+span+'。各成员偏好分号分隔，请兼顾每一位：'+tags+'。'+(restrictions.length?'忌口或饮食限制涉及：'+restrictions.join('、')+'。':'')+(focus?'关注：'+focus+'。':'')+'在全部可检索的商户中广泛筛选，不限商场，优先好评多的特色独立小店。选出不同品牌、不同菜系的餐馆和不同类型的娱乐场馆，各6至9家。按 [完整门店名（分店）](美团门店原始链接) 类别 人均数字元 营业时间 评分 所在商圈 分行输出，务必保留真实门店链接，有原图时按 ![门店全名](门店图片URL) 附在同一行。未知留空。';
 const res=await externalCall('https://mcp-open-cater.meituan.com/v1/api/voyage/openapi/query',{method:'POST',headers:{Authorization:env.MEITUAN_TOKEN,'Content-Type':'application/json'},redirect:'manual',body:JSON.stringify({city:'上海',query:query.slice(0,500)}),},88000).catch(e=>{console.log('mt-network',failureType(e));return null});
 const json=await res?.json().catch(()=>null);
 check(res,'暂时连不上美团，请稍后重试。',502);
 check(res.status!==429,'美团平台暂时限制了访问频率，请稍后再试。',429);
 check(json?.code===0,'美团平台没有返回可用结果。'+(/^-?\d{1,10}$/.test(String(json?.code))?'错误码 '+json.code+'。':''),502);
 const hits=mtCards(json.data,areas[0]||'上海').map(x=>{
  const z=districtMention(x.name+' '+(x.reportedArea||''));
  const match=z&&areas.find(a=>districtNamed(a)?.name===z.name);
  return {...x,area:match||areas.find(a=>x.name.includes(a))||z?.name||x.area}
 });
 return applyMtImages(json.data,hits)
}
function convertPoi(p,zone,kind){
 const [lon,lat]=String(p.location).split(','),coord=spot({name:p.name,lon,lat});if(!coord||!coord.name||!String(p.adcode||'31').startsWith('31'))return null;
 const b=p.biz_ext||{},h=clean(b.opentime2,130)||clean(b.open_time,100);
 const images=(Array.isArray(p.photos)?p.photos:[]).map(s=>s?.url).filter(u=>/^https?:\/\/(?:[a-z0-9-]+\.)+(?:amap\.com|autonavi\.com)\//i.test(u)).map(u=>u.replace('http://','https://').split('?')[0]);
 const image=images[0]||'',backupImage=images.find(u=>u!==image)||'';
 const code=String(p.typecode||'');
 const k=code.startsWith('05')?'food':code.startsWith('06')?'mall':kind||'activity';
 const category=clean(p.type,88).split(';').filter(v=>v&&!/服务|相关/.test(v)).at(-1)||({mall:'购物',activity:'活动',food:'餐饮'}[k]);
 return {...coord,area:zone||clean(p.business_area,28)||clean(p.adname,15),district:clean(p.adname,15),kind:k,category,price:+b.cost>0?Math.ceil(+b.cost):null,hours:h,rating:+b.rating||null,address:clean(p.adname,15)+clean(p.address,86),image,backupImage,url:'https://uri.amap.com/marker?position='+pair(coord)+'&name='+encodeURIComponent(coord.name)+'&src=weekend',source:'amap'}
}
async function findAmap(env,r){
 const {areas,center,focus,kinds,food}=words(r);
 let results=[],message='';
 async function run({zone='',point,kw='',types='',kind,rad=4000,pg=1}){
  const zoneInfo=r.area&&districtNamed(zone);
  if(zoneInfo&&point)rad=Math.min(rad,Math.round(districtRadius(zoneInfo)*1000));
  const params={offset:25,page:pg,extensions:'all',city:'上海',citylimit:'true'};
  if(kw)params.keywords=kw;if(types)params.types=types;
  if(point)Object.assign(params,{location:pair(point),radius:rad,sortrule:'weight'});
  try{
   const j=await amap(env,point?'place/around':'place/text',params);
   const rows=(j.pois||[]).map(p=>convertPoi(p,zone,kind)).filter(Boolean);
   for(const x of rows)if((!zoneInfo||inPlanDistrict(x,zoneInfo))&&!results.some(y=>normalName(y.name)===normalName(x.name)))results.push(x)
  }catch(e){message=e.status?e.message:'高德查询失败'}
 }
 if(!r.area){
   const zones=selectDistricts(districtCandidates(r),6);
   // 比较较热门且符合群体需求的片区，在每个片区实时搜餐饮与活动。
   // 查询分批并发，避免某个地铁站附近的商场占满全市搜索结果。
   const wanted=focus&&!districtNamed(focus)?focus:kinds.find(k=>!/音乐剧|演出|演唱会/.test(k))||'';
   for(let i=0;i<zones.length;i+=2){
    await Promise.all(zones.slice(i,i+2).flatMap(z=>[
     run({zone:z.name,point:z,kw:food[0]||'',types:'050000',kind:'food',rad:1700}),
     run({zone:z.name,point:z,kw:wanted,types:wanted?'':'080000|140100|140200|110100|060100',kind:'activity',rad:1900})
    ]))
   }
 }else{
  for(const zone of areas){
   let pos;
   if(!districtNamed(zone))try{pos=(await lookup(env,safePhrase(zone,24)))[0]}catch{}
   const allCity=/^(全上海|上海全市|上海|全市|上海市|全城)$/.test(zone);const near=allCity?null:spot(districtNamed(zone))||(zone===areas[0]&&spot(r.anchor))||spot(pos),term=word=>(near||allCity?'':zone+' ')+word;
   const special=focus||kinds[0]||'';
   await run({zone,point:near,kw:term(food[0]||''),types:'050100|050200|050300',kind:'food',rad:3200});
   await run({zone,point:near,kw:term(special),types:special?'':'080000|140100|110100',kind:'activity',rad:4500});
   await run({zone,point:near,kw:term(kinds[1]||''),types:kinds[1]?'':'080000|140100|140200|110100|060100',kind:'activity',rad:3500});
   if(areas.length===1&&kinds.length>=2)await run({zone,point:near,kw:term(kinds[2]||''),types:kinds[2]?'':'080000|140100|140200|110100|060100',kind:'activity',rad:2900});
   const extra=kinds.slice(3).find(k=>!/(?:音乐剧|演出|音乐会|话剧)/.test(k));
   if(areas.length===1&&extra)await run({zone,point:near,kw:term(extra),kind:'activity',rad:3100});
   if(!results.some(x=>x.kind==='food'&&x.area===zone)||food.length>1)await run({zone,point:near,kw:term(food[1]||''),types:'050000',kind:'food',rad:3700})
  }
 }
 if(!results.length&&message)check(false,message,502);
 return results
}
async function attach(env,code,id,channel,items,error=''){
 for(let n=0;n<7;n++){
  const row=await env.DB.prepare('SELECT rev,body FROM rooms WHERE code=?').bind(code).first();if(!row)return;
  const r=JSON.parse(row.body);if(r.search?.id!==id||r.final||Date.now()-r.search.at>95000)return;
  if(!['busy','pending'].includes(r.search.status[channel].state))return;
  r.search.status[channel]={state:error?'error':'done',count:items.length,message:error,at:Date.now()};
  if(channel==='xhs'){r.notes=items.filter(x=>!r.area||activeNotes(x.title,r.date));r.search.status.xhs.count=r.notes.length;if(items.length&&!r.notes.length)r.search.status.xhs={state:'error',message:'没有适合出游日期的笔记，请换个关键词。'}}else r.live=[...(r.live||[]).filter(x=>x.source!==channel),...items];
  if(channel!=='xhs')r.live=linkShopPhotos(r.live);
  if(r.area){
   if(!r.people.some(p=>p.ballot?.length))compute(r)
  }else r.areas=rankNow(r);
  r.checked=Date.now();
  const ok=await env.DB.prepare('UPDATE rooms SET body=?,rev=rev+1,touched=? WHERE code=? AND rev=?').bind(JSON.stringify(r),Date.now(),code,row.rev).run();
  if(ok.meta.changes)return true
 }
}
async function runSearch(env,d){
 const {code,state:r,user}=await publicMember(env,d),key=d.channel;
 check(CHANNELS.includes(key)&&r.search?.id===d.id&&!r.final,'本轮已结束',409);
 check(r.search.by===user.id||Date.now()-r.search.at>9000,'正在同步查询',403);
 check(Date.now()-r.search.at<95000,'本轮过期',409);
 const claimed=await env.DB.prepare("UPDATE rooms SET body=json_set(body,?, 'busy'),rev=rev+1 WHERE code=? AND json_extract(body,'$.search.id')=? AND json_extract(body,?)='pending'").bind('$.search.status.'+key+'.state',code,d.id,'$.search.status.'+key+'.state').run();
 if(!claimed.meta.changes)return reply({ok:true});
 let items=[],failure='';
 try{
  if(key==='xhs'){await queueNotes(env,code,d.id,noteQuery(r));return reply({queued:true})}
  items=key==='amap'?await findAmap(env,r):await merchants(env,r,code);
  if(key==='meituan'&&items.length&&Date.now()-r.search.at<88500){
   try{
    const row=await env.DB.prepare('SELECT body FROM rooms WHERE code=?').bind(code).first();
    const latest=JSON.parse(row.body);if(latest.search?.id!==d.id)return reply({count:0});
    const matched=linkShopPhotos([...latest.live.filter(x=>x.source==='amap'),...items]).filter(x=>x.source==='meituan');
    const proposed=latest.area?livePlans(latest,[...latest.live.filter(x=>x.source==='amap'),...matched],latest.notes||[]):[];
    items=latest.area?await enrichShopPhotos(env,matched,{...latest,plans:proposed}):matched;
   }catch{}
  }
  if(!items.length)failure=key==='amap'?'高德没有匹配地点，试试不同的关键词。':'美团未返回可直达门店，试试扩大搜索范围。'
 }catch(e){failure=e.status?e.message:'暂时无法查询，请稍后再试'}
 await attach(env,code,d.id,key,items,failure);
 return reply({count:items.length,message:failure})
}
async function provider(request,env,path){
 check(request.method==='POST'&&request.headers.get('content-type')?.startsWith('application/json')&&Number(request.headers.get('content-length'))<5000,'请从房间中查询');
 const raw=await request.text();check(raw.length<4200,'输入过长');let d;try{d=JSON.parse(raw)}catch{check(false,'输入有误')}
 check(d&&typeof d==='object','请检查参数');
 return path==='/api/geo'?geo(env,d):runSearch(env,d)
}
