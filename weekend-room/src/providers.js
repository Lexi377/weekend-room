// The public app can request only these fixed, read-only Shanghai services.
const nearShanghai=(x,y)=>Number.isFinite(+x)&&Number.isFinite(+y)&&+x>120.78&&+x<122.25&&+y>30.63&&+y<31.91;
function spot(x){return x&&nearShanghai(x.lon,x.lat)?{name:clean(x.name,70),lon:+(+x.lon).toFixed(6),lat:+(+x.lat).toFixed(6)}:null}
const pair=p=>p.lon+','+p.lat;
// 一个平台一个全站日计数器。日期、过期时间均以北京时间零点为界。
// 保留旧版本白天的散列键，升级时延续已记录的用量，拒绝的请求不再累计。
const PROVIDER_DAILY_LIMIT=5000;
async function reserveQuery(db,provider){
 const day=today(),midnight=Date.parse(day+'T00:00:00+08:00');
 const block=Math.floor(Date.parse(day+'T00:00:00Z')/172800000);
 const key=await hash('third|'+provider+day+'|'+block);
 const row=await db.prepare('INSERT INTO quota(slot,n,expires) VALUES(?,1,?) ON CONFLICT(slot) DO UPDATE SET n=n+1,expires=excluded.expires WHERE quota.n < ? RETURNING n').bind(key,midnight+86400000,PROVIDER_DAILY_LIMIT).first();
 const label=({amap:'高德',meituan:'美团',xhs:'小红书'})[provider];
 check(row?.n,'本站今天的'+label+'查询已达 '+PROVIDER_DAILY_LIMIT+' 次，北京时间零点重置。',429);
}
async function amap(env,endpoint,params,binary=false){
 check(env.AMAP_KEY,'高德服务暂不可用',503);
 await reserveQuery(env.DB,'amap');
 let res;
 try{res=await externalCall('https://restapi.amap.com/v3/'+endpoint+'?'+new URLSearchParams({...params,key:env.AMAP_KEY}),{redirect:'manual',headers:{'User-Agent':'ShanghaiWeekendRoom/1.0'}},8500)}catch(err){console.log('amap-network',failureType(err));throw Object.assign(Error('暂时连不上高德'),{status:502})}
 check(res.status!==429,'高德平台暂时限制了访问频率，请稍后再试。',429);
 if(binary&&res.ok&&/^image\/(png|jpeg|webp)/.test(res.headers.get('content-type')||'')){
  const bytes=await res.arrayBuffer();check(bytes.byteLength>600,'暂时没有可用地图',502);
  return new Response(bytes,{headers:{...baseHeaders,'content-type':res.headers.get('content-type').split(';')[0]}})
 }
 const v=await res.json().catch(()=>null);
 check(res.ok&&String(v?.status)==='1'&&!binary,'高德当前未返回有效结果'+(/^\d{5}$/.test(v?.infocode)?'（'+v.infocode+'）':''),502);
 return v
}
function resolveHere(name){
 const at=station(name);
 if(at&&nearShanghai(...at))return {name,lon:at[0],lat:at[1]};
 return null
}
function localLookup(keyword){
 const k=keyword.replace(/上海市|地铁站|站$/g,'').trim().toLowerCase();
 return [...new Set(Object.keys(POINTS))].filter(n=>n.toLowerCase().includes(k)).map(name=>resolveHere(name)).filter(Boolean).slice(0,9)
}
async function lookup(env,k){
 const a=await amap(env,'place/text',{city:'上海',citylimit:'true',keywords:k,offset:'8',page:'1',extensions:'base'});
 let rows=(a.pois||[]).map(p=>{
  const [lon,lat]=String(p.location).split(',');
  return {...spot({lon,lat,name:p.name}),address:[p.adname,p.address].filter(x=>typeof x==='string').join('')}
 }).filter(p=>p.name);
 if((!rows.length||/\d+号|弄\d+/.test(k))&&k.length>3){
 const b=await amap(env,'geocode/geo',{city:'上海',address:k}).catch(()=>null);
 const g=b?.geocodes?.find(s=>s.city==='上海市'&&['门牌号','兴趣点','楼宇','道路交叉路口','道路'].includes(s.level));
 if(g){const [lon,lat]=String(g.location).split(',');const x=spot({name:g.formatted_address,lon,lat});if(x)rows.unshift({...x,address:g.formatted_address})}
 }
 return rows
}
async function publicMember(env,d){
 const code=clean(d.code,12);
 check(/^[A-Z2-9]{12}$/.test(code)&&/^[a-f0-9]{64}$/.test(d.key),'请从房间中使用',403);
 const row=await env.DB.prepare('SELECT rev,body FROM rooms WHERE code=? AND touched>=?').bind(code,Date.now()-TTL).first();
 check(row,'房间不可用',404);const state=JSON.parse(row.body),key=await hash(d.key+'#'+code);
 const user=state.people.find(x=>x.key===key);
 check(user,'请先加入房间',403);return {state,user,code,rev:row.rev}
}
async function geo(env,d){
 const {user}=await publicMember(env,d);
 const p=spot(d),k=clean(d.keyword,70);
 switch(d.action){
 case 'search':{
   check(k,'请输入地址');let list=[],msg='';
   try{list=await lookup(env,k)}catch(e){msg=e.status?e.message:'暂时无法查询'}
   return reply({items:list.length?list:localLookup(k),source:list.length?'amap':'local',notice:msg})
 }
 case 'reverse':{
   check(p,'请在上海范围内选点');
   const a=await amap(env,'geocode/regeo',{location:pair(p),radius:'100',extensions:'base'});
   const name=clean(a.regeocode?.formatted_address,65);check(name.startsWith('上海市'),'请选择上海市内的位置');
   return reply({items:[{...p,name,address:name}],source:'amap'})
 }
 case 'map':{
   check(p&&num(d.zoom,5,17)&&num(d.width,80,900)&&num(d.height,80,900),'请检查地图位置和尺寸');
   return amap(env,'staticmap',{location:pair(p),zoom:d.zoom,size:d.width+'*'+d.height,scale:1},true)
 }
 case 'route':return reply(await tripDetails(env,d,user));
 default:check(false,'不支持该查询')
 }
}
async function tripDetails(env,d,user){
 const where=async q=>{const name=clean(q?.name,70);return spot(q)||resolveHere(name)||(name?(await lookup(env,name))[0]:null)};
 const from=await where(d.from),to=await where(d.to);
 check(from&&to,'地点没有定位成功，请在地图里重新选点',404);
 const mode=['walking','driving','transit'].includes(d.mode)?d.mode:(user.pref?.mode||'transit');
 const transit=mode==='transit',params={origin:pair(from),destination:pair(to)};
 if(transit)Object.assign(params,{city:'上海',cityd:'上海',strategy:'0',extensions:'all'});
 if(mode==='driving')params.extensions='all';
 const a=await amap(env,'direction/'+(transit?'transit/integrated':mode),params);
 const list=transit?a.route?.transits:a.route?.paths;
 const path=(list||[]).filter(v=>Number(v.duration)>0).sort((a,b)=>a.duration-b.duration)[0];
 check(path,'当前没有该出行方式的可用路线',404);
 const steps=[];
 if(transit){
  for(const s of path.segments||[]){
   if(+s.walking?.distance>0)steps.push('步行约 '+Math.round(s.walking.distance)+' 米');
   const l=s.bus?.buslines?.[0];if(l)steps.push([l.departure_stop?.name+' 上车',l.name,l.via_num!=null?(Number(l.via_num)+1)+' 站':'',l.arrival_stop?.name+' 下车'].filter(Boolean).join(' · '))
  }
 }else for(const s of path.steps||[])if(typeof s.instruction==='string')steps.push(clean(s.instruction,150));
 return {source:'amap',from,to,steps:steps.slice(0,38),summary:({walking:'步行',driving:'驾车',transit:'公共交通'}[mode])+'约 '+Math.ceil(path.duration/60)+' 分钟'+(+path.distance?' · '+(path.distance/1000).toFixed(1)+' 公里':'')+(transit&&+path.cost>0?' · 约 ¥'+Number(path.cost):'')}
}
function goodLink(s,image=false){
 try{const u=new URL(s);if(!/^https?:$/.test(u.protocol)||u.username||u.password||u.port)return '';
 const h=u.hostname;if(image){if(!/(^|\.)(meituan\.net|dianping\.net|meituan\.com)$/.test(h))return ''}
 else if(!(h==='dpurl.cn'&&/^\/[a-z0-9]+$/i.test(u.pathname)||/(^|\.)(meituan|dianping)\.com$/.test(h)&&/^\/(poi|shop|restaurant|meishi)\/[a-z0-9]+\/?$/i.test(u.pathname)))return '';
 return 'https://'+h+u.pathname
 }catch{return ''}
}
function mtCards(text,area){
 const body=String(text||'').slice(0,120000),pics=new Map(),out=[];
 for(const [,caption,u] of body.matchAll(/!\[([^\]\n]+)\]\((https?:\/\/[^\s)]+)\)/g))pics.set(normalName(caption),goodLink(u,true));
 for(const m of body.matchAll(/(?<!!)\[([^\]\n]{2,95})\]\((https?:\/\/[^\s)]+)\)/g)){
  const name=clean(m[1].replace(/[\\*]/g,''),68),url=goodLink(m[2]);
  if(!name||!url||/优惠|券包|搜索|点击|详情|查看|购买|下单|图片|预订|推荐理由|导航|领取|立即|门店链接|去看看|跳转|订座|去美团|团购|美团链接|查看店铺|店铺链接|原始链接|领券|导航|直达|预定|人均|营业时间/.test(name)||out.some(s=>s.name===name||s.url===url))continue;
  const line=body.slice(m.index+m[0].length).replace(/\*/g,'').split(/(?<!!)\[[^\]\n]+\]\(http/)[0].slice(0,260);
  const cost=line.match(/人均(?:消费|价格|费用)?[：:\s约￥¥]*([0-9]{1,4}(?:\.\d+)?)/);
  const h=[...line.matchAll(/(?:[01]?\d|2[0-3]):[0-5]\d\s*[-–—~至]\s*(?:[01]?\d|2[0-4]):[0-5]\d/g)].map(x=>x[0]).join('、');
  const type=(name+' '+line.replace(/!\[[^\]]*\]\([^)]*\)/g,'')).match(/本帮菜|上海菜|粤菜|川菜|湘菜|西餐|火锅|面馆|日料|烤肉|烧烤|小笼包|牛排|创意菜|烤鸭|烧鸟|泰国菜|韩国料理|寿司|冰淇淋|甜点|甜品|奶茶|茶饮|面包|手工|音乐会|漆扇|台球|滑冰|羽毛球|游泳|保龄球|剧本杀|狼人杀|密室|公园|美术馆|演唱会|脱口秀|画廊|中餐|餐厅|餐饮|正餐|江浙菜|东南亚菜|小吃|咖啡|桌游|手工|手作|陶艺|展览|看展|博物馆|书店|运动|攀岩|电影|拍照|散步|音乐剧|演出|剧场|商场|娱乐/)?.[0]||'探店';
  const reportedArea=line.match(/(?:所在商圈|商圈)[：:\s]+([^\n|；;，,]{2,24})/)?.[1]||'';
  out.push({name,area,reportedArea,url,kind:restaurant(type)?'food':type==='商场'?'mall':'activity',rating:Number(line.match(/(?:评分|综合评价|星级|口碑)[：:\s]*([1-5](?:\.\d+)?)/)?.[1])||null,image:pics.get(normalName(name))||'',category:type,price:cost?Math.ceil(+cost[1]):null,hours:h||(/24小时营业|营业时间[：:\s]*24小时/.test(line)?'00:00-24:00':''),source:'meituan'});
 }return out
}
async function externalCall(target,opts,ms){
 const controller=new AbortController();
 const timer=setTimeout(()=>controller.abort(),ms);
 try{return await fetch(target,{...opts,signal:controller.signal})}finally{clearTimeout(timer)}
}

function failureType(err){
 const txt=String(err?.message||'').toLowerCase();
 return [err?.name,'disabled','disallowed','not allowed','denied','blocked','not a function','subrequest','abort','timed out','not implemented','proxy','internal error','network','dns','connect','tls','ssl','invalid'].filter((v,i)=>!i||txt.includes(v)).join(' ')
}
