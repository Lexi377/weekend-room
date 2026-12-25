// 区域地理参考：上海常见商圈、步行街区和滨江片区。没有预存店铺、活动或营业信息。
// 坐标沿用系统内的地铁站数据，只用于区域搜索和个人交通对比。
const CITY_AREAS=[
 ['徐家汇','徐家汇','漕溪北路、肇嘉浜路及周边','桌游 手工 陶艺 电影 逛街 本帮菜 粤菜 日料 咖啡','商场与街面小店集中，适合室内活动、聚餐和换场。','周末核心路段较热闹，热门门店可能需要排队。',9,['美罗城','港汇恒隆','汇联商厦']],
 ['静安寺','静安寺','南京西路西段、愚园路东段','咖啡 逛街 甜品 市集 拍照 西餐 日料 展览 散步','适合咖啡探店、逛街及和朋友慢慢走。','热门餐饮价位可能偏高。',9,['久光','芮欧','静安嘉里']],
 ['南京西路','南京西路','南京西路中段、陕西北路及周边','咖啡 西餐 日料 逛街 手工 展览 甜品 音乐剧','街区与购物中心相间，下午茶或购物后吃饭方便。','部分餐饮价位较高。',8,['吴江路','张园','兴业太古汇']],
 ['人民广场','人民广场','南京东路西段、人民广场及周边','音乐剧 剧场 演出 展览 博物馆 本帮菜 电影 逛街 书店','公共交通集中，文化场馆、剧场及餐饮选择较多。','节假日客流密集，演出需核对场次。',9,['人民公园','大世界','福州路']],
 ['新天地','一大会址·新天地','淮海中路东段、太仓路及周边','咖啡 西餐 甜品 拍照 展览 书店 散步 夜景 逛街','历史街巷和现代休闲商业相邻，适合约会、聚会和夜间用餐。','餐厅价位差异较大，可先比较预算。',9,['一大会址','太仓路','马当路']],
 ['淮海中路','陕西南路','陕西南路、襄阳路、淮海中路一带','咖啡 西餐 日料 古着 手工 书店 拍照 逛街 散步','适合逛独立小店、书店和街区餐厅。','路线以步行为主，雨天可多选室内活动。',8,['环贸','襄阳公园','陕西南路']],
 ['武康路—安福路','上海图书馆','武康路、安福路、湖南路一带','咖啡 古着 拍照 展览 书店 散步 西餐 甜品','街巷适合散步拍照、看展和特色小店打卡。','店铺较分散，热门街道周末容易拥挤。',8,['武康路','安福路','湖南路','武康大楼']],
 ['五角场','五角场','大学路、四平路及江湾体育场周边','桌游 剧本杀 密室 手工 电影 运动 火锅 烧烤 咖啡 逛街','高校周边聚会选择多，餐饮和室内娱乐容易搭配。','住在城西、城南的成员建议提前看路线。',8,['大学路','江湾体育场','创智天地']],
 ['中山公园','中山公园','长宁路、定西路及愚园路西段','公园 散步 手工 桌游 咖啡 电影 逛街 西餐','公园、生活街区和商场相邻，适合轻松的一日聚会。','不同路段人流差异较大。',7,['定西路','龙之梦','长宁来福士']],
 ['外滩—南京东路','南京东路','南京东路东段、外滩及汉口路一带','摄影 拍照 夜景 散步 游船 本帮菜 西餐 咖啡 逛街','江景、历史街区和餐饮适合拍照与晚间散步。','游客较多，建议预留步行及排队时间。',9,['外滩','南京东路','汉口路']],
 ['豫园','豫园','老城厢、城隍庙及豫园周边','本帮菜 小笼包 小吃 拍照 散步 手工 市集','适合吃上海特色小吃、逛传统街巷。','周末游客较多，游览和吃饭可错峰。',7,['城隍庙','老城厢','豫园']],
 ['北外滩','国际客运中心','虹口滨江、东大名路及提篮桥沿线','夜景 拍照 散步 咖啡 西餐 展览 公园','沿江视野开阔，适合散步加餐饮的轻松路线。','江边风可能较大，雨天优先安排室内。',7,['北外滩','虹口滨江','国际客运中心','东大名路']],
 ['陆家嘴','陆家嘴','陆家嘴金融城、滨江及东昌路','夜景 游船 拍照 散步 展览 电影 西餐 逛街','高楼景观、滨江步道与室内休闲场所可组合。','跨江出行建议提前比较地铁时间。',8,['东昌路','浦东滨江','陆家嘴']],
 ['徐汇滨江','龙华','西岸、龙华及滨江步道一带','散步 公园 骑行 展览 美术馆 拍照 咖啡 运动','适合看展、散步及轻运动，天气好时可沿江活动。','室外行程受天气影响，场馆需检查开放时间。',8,['西岸','徐汇滨江','龙美术馆','龙华']],
 ['前滩','东方体育中心','前滩、东方体育中心及滨江区域','运动 公园 散步 骑行 电影 逛街 咖啡 西餐','运动设施、滨江和新兴休闲商业适合半日出游。','从浦西较远的起点需先比较跨江路程。',7,['前滩','东方体育中心']],
 ['世纪大道','世纪大道','世纪大道、八佰伴、张杨路一带','逛街 电影 桌游 密室 咖啡 火锅 粤菜','浦东交通与生活商业集中，适合聚餐和室内玩乐。','周末傍晚餐饮高峰可预留等位时间。',7,['八佰伴','张杨路','世纪大道']],
 ['长寿路','长寿路','长寿路、陕西北路北段及昌化路周边','桌游 密室 手工 火锅 烧烤 本帮菜 电影','生活商业与特色餐馆较多，可以灵活搭配室内活动。','周末晚高峰需核对餐厅和交通。',6,['长寿路','昌化路']],
 ['七宝','七宝','七宝老街、漕宝路及周边','小吃 本帮菜 市集 散步 拍照 逛街 咖啡','古镇风格街巷和生活商业适合周末慢逛。','从市中心出发路程可能较长。',6,['七宝老街','七宝']],
 ['虹桥商务区','虹桥火车站','虹桥枢纽东侧、申长路及周边','电影 逛街 手工 展览 咖啡 日料 火锅','靠近西部交通枢纽，适合城西成员室内聚会。','不同行程点之间可能需要步行接驳。',6,['虹桥天地','虹桥商务区']]
].map(([name,anchor,range,interests,about,tradeoff,fame,aliases])=>{
 const [lon,lat]=station(anchor)||[];
 return {name,anchor:anchor+'地铁站',lon,lat,range,interests:interests.split(' '),about,tradeoff,fame,aliases:[name,...aliases]}
}).filter(z=>nearShanghai(z.lon,z.lat));
function districtNamed(text){
 const str=normalName(text).replace(/^上海市?/,'').replace(/商圈$|街区$|片区$/,'');
 return CITY_AREAS.find(z=>[z.name,...z.aliases].some(a=>normalName(a)===str));
}
function districtMention(text){
 const str=normalName(text);
 const matches=CITY_AREAS.flatMap(z=>z.aliases.filter(a=>str.includes(normalName(a))).map(a=>({z,length:a.length})));
 matches.sort((a,b)=>b.length-a.length);
 return matches[0]?.z;
}
// 第二轮的区域是搜索范围。位置有坐标时按实际距离校验，不能只信查询时贴的商圈名。
function districtRadius(z){
 return /—|滨江|商务区/.test(z.name)?2.6:2.1
}
function inPlanDistrict(x,z){
 if(!z)return true;
 if(spot(x))return dist(x,z)<=districtRadius(z);
 // 无坐标时仅把明确指向其他片区的分店排除，未定位的店仍在候选中。
 const label=String(x.name||'').match(/[（(]([^()（）]+)[）)]$/)?.[1]||'';
 const reported=districtMention(label)||districtMention(x.reportedArea);
 return !reported||reported.name===z.name
}
function districtForPoint(x){
 // 坐标优先，避免把碰巧包含商圈地名的异地分店放入该区域。
 if(spot(x)){
  const near=CITY_AREAS.map(z=>({z,km:dist(z,x)})).sort((a,b)=>a.km-b.km)[0];
  return near?.km<=2.6?near.z:null
 }
 return districtNamed(x.area)||districtMention(x.name)||null
}
function districtBaseScore(z,r){
 const {loc,group,focus}=words(r);
 const km=loc.map(p=>dist(p,z)),max=Math.max(0,...km),avg=km.reduce((s,k)=>s+k,0)/(km.length||1);
 const coverage=group.reduce((n,t)=>n+Math.min(3,t.filter(k=>z.interests.includes(k)).length),0);
 const desired=districtNamed(focus);
 const focusScore=desired?.name===z.name?25:z.interests.some(t=>focus.includes(t))?4:0;
 return z.fame*1.1+coverage*1.35+focusScore-avg*.40-max*.27
}
function districtCandidates(r){
 return CITY_AREAS.map(z=>({z,score:districtBaseScore(z,r)})).sort((a,b)=>b.score-a.score).map(v=>v.z)
}
function selectDistricts(rows,limit){
 const chosen=[];
 for(const minGap of [2.05,1.15,0]){
  for(const row of rows){
   if(chosen.some(p=>p.name===row.name||dist(p,row)<minGap))continue;
   chosen.push(row);if(chosen.length>=limit)return chosen
  }
 }
 return chosen
}
function rankNow(r){
 const {loc,group}=words(r);
 const zones=new Map(CITY_AREAS.map(z=>[z.name,{z,food:new Set(),play:new Set(),matches:new Set(),sources:new Set()}]));
 for(const x of r.live||[]){
  if(/银行|写字楼|停车|入口|厕所|有限公司|教育培训|学校|招聘|住宅区|办公室|行政中心|物业/.test(x.name+x.category))continue;
  const area=districtForPoint(x);if(!area)continue;
  const info=zones.get(area.name),kind=String(x.kind),title=String(x.name),body=title+' '+String(x.category);
  if(kind==='food')info.food.add(normalName(title));
  else if(kind==='activity'||kind==='mall')info.play.add(normalName(title));
  info.sources.add(x.source);
  for(const tags of group)for(const tag of tags)if(body.includes(tag))info.matches.add(tag)
 }
 const ranked=[];
 for(const info of zones.values()){
  const z=info.z,km=loc.map(p=>dist(p,z)),max=Math.max(0,...km);
  const notes=(r.notes||[]).filter(n=>districtMention(n.title)?.name===z.name);
  const count=info.food.size+info.play.size;
  const fresh=count?('本轮检索到 '+info.food.size+' 个餐饮地点、'+info.play.size+' 个玩乐或购物地点。'):'本轮尚未检索到具体地点，选定后会继续实时查找。';
  const tradeoff=max>25?'有成员距该区域较远，建议打开个人路线确认通勤时间。':z.tradeoff;
  const score=districtBaseScore(z,r)+Math.min(5,Math.log1p(count)*1.35)+Math.min(5,info.matches.size*1.1)+Math.min(2,notes.length*.6)+(info.food.size&&info.play.size?1.5:0);
  ranked.push({name:z.name,anchor:z.anchor,lon:z.lon,lat:z.lat,range:z.range,tags:z.interests.filter(k=>group.some(t=>t.includes(k))).slice(0,4),reason:z.about,fresh,tradeoff,noteLinks:notes.slice(0,2).map(n=>({title:n.title,url:n.url,image:n.image||''})),score,count})
 }
 ranked.sort((a,b)=>b.score-a.score);
 const rows=selectDistricts(ranked,8);
 return rows.map(({score,count,...z})=>z)
}
