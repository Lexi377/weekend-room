// 诊断只针对本轮候选和有界搜索，不把未找到路线等同于全局无解。
function planningOutcome(r, shops = [], notes = [], opts = {}) {
  const report={status:'no_complete_plan',requiredMeals:[],reasons:[]};
  const plans=livePlans(r,shops,notes,{...opts,report});
  const states=Object.values(r.search?.status||{}).map(x=>x.state);
  if(states.some(s=>s==='pending'||s==='busy')){report.status='searching';report.reasons=[];}
  else if(!plans.length&&states.includes('error')){
    report.status='source_unavailable';report.reasons.unshift('部分来源查询失败，可重试来源或补充候选。');
  }else if(plans.length)report.status=plans.some(p=>p.informationMissing.length)?'information_missing':'complete';
  return {...report,plans};
}
// 默认餐次：共同时间跨过13:00需午餐，19:30后返程且20:00前开始需晚餐。
function requiredMealSlots(r) {
  const minute=t=>/^\d{1,2}:[0-5]\d$/.test(t||'')?Number(t.split(':')[0])*60+Number(t.split(':')[1]):null;
  const ps=(r.people||[]).map(p=>p.pref).filter(Boolean);
  const from=minute(r.meet)??Math.max(0,...ps.map(p=>minute(p.from)??0));
  const until=Math.min(1440,...ps.map(p=>minute(p.until)??1440));
  return [...(from<780&&until>=780?['午餐']:[]),...(from<1200&&until>=1170?['晚餐']:[])];
}
// 只在本次查询结果和房间成员添加的活动中组合行程。此函数不读取全局地点表或网络。
function livePlans(r, shops = [], notes = [], opts = {}) {
  const must=new Set(opts.required||[]),slotsByName=opts.requiredSlots||{};
  const requiredMeals=requiredMealSlots(r),report=opts.report;
  if(report)report.requiredMeals=requiredMeals;
  const fail=(status,reason)=>{if(report){report.status=status;report.reasons.push(reason)}return []};
  const goal=opts.limit===1?1:3,style=opts.style||'normal';
  const reserve=x=>must.has(x.name);
  const styleScore=x=>style==='save'?(x.rate==null?-40:-Math.min(60,x.rate*.19)):0;

  const str = x => typeof x === 'string' ? x.trim() : '';
  const norm = x => str(x).normalize('NFKC').toLowerCase().replace(/[^a-z0-9\u3400-\u9fff]/g,'');
  const areaCache = new Map();
  const areaKey = x => {
    if(!areaCache.has(x)){
      const part=areaPart(x);
      const district=typeof districtNamed==='function'&&districtNamed(part);
      areaCache.set(x,norm(district?.name||part).replace(/^上海市?/, ''));
    }
    return areaCache.get(x);
  };
  const money = x => x != null && x !== '' && Number.isFinite(+x) && +x >= 0 ? +x : null;
  const mins = s => {
    const m = /^(\d{1,2}):([0-5]\d)$/.exec(str(s));
    return m && +m[1]<24 ? +m[1]*60 + +m[2] : null;
  };
  const validPoint = p => p && +p.lon>0 && +p.lon<180 && +p.lat>0 && +p.lat<90;
  const km = (a,b) => validPoint(a)&&validPoint(b) ? Math.hypot((a.lon-b.lon)*95.1,(a.lat-b.lat)*111.2) : null;
  const people = (r.people||[]).filter(p=>p.pref);
  const ps = people.map(p=>p.pref);
  const when = mins(r.meet) ?? Math.max(0,...ps.map(p=>mins(p.from)??0));
  const until = Math.min(1440,...ps.map(p=>mins(p.until)??1440));
  const cap = Math.min(...ps.map(p=>money(p.budget)??Infinity));
  if (!people.length) return fail('information_missing','请先提交成员的出游时间和预算。');
  if(when>=until || ps.some(p=>(mins(p.from)??0)>when)) return fail('infeasible','成员的共同出游时间没有交集，请调整时间。');
  const floor=Math.max(0,...ps.map(p=>money(p.budgetMin)||0)),target=Math.min(cap,floor);
  const pace = ps.reduce((n,p)=>n+(p.pace==='rich'?1:p.pace==='easy'?-1:0),0);
  const gentle = pace<0||ps.some(p=>/不累|不要太累|慢慢逛|少走路|别太累|别太赶|不要太赶|不想太累/.test(p.wishes)), rich=!gentle&&pace>0, walk=ps.some(p=>p.mode==='walking');
  const drive = ps.every(p=>p.mode==='driving');
  const day = new Date(r.date+'T12:00:00+08:00').getUTCDay() || 7;
  const stamp = str(r.area);
  // 用查询时的地名和次序匹配，不拿原句去做子串判断。外滩和北外滩也不会再串区。
  const either = alternativeAreas(stamp);
  const requested = areaNames(stamp);
  const usable = [...new Set(requested.map(areaKey).filter(Boolean))];
  const citywide = requested.some(a=>/^(?:全上海|上海全市|上海市?|全市|全城)$/.test(a));
  const ordered = !either && usable.length>1;
  const bounds=new Map();
  if(!citywide&&typeof districtNamed==='function'){
    for(const part of requested){
      const z=districtNamed(part);
      if(z)bounds.set(areaKey(part),z);
    }
  }
  const tags = [
    ['音乐剧',/音乐剧|看剧|话剧|歌剧|剧院|剧场/], ['演出',/演出|演唱会|音乐节|音乐会|脱口秀|喜剧|剧场|音乐剧|现场音乐|livehouse/i],
    ['桌游',/桌游|狼人杀|跑团|boardgame/i],['剧本杀',/剧本杀|密室|沉浸推理/],['电玩',/电玩|游戏厅|主机游戏|switch|ps[45]/i],['手工',/手作|手工|diy|陶艺|捏陶|画室|银饰|编织|拼豆|画瓷|烘焙课/i],
    ['看展',/逛展|看展|展览|美术馆|博物馆|艺术展|艺术中心|展馆|摄影展|艺术馆/],['电影',/电影|影院|影城/],
    ['散步',/散步|公园|滨江|绿地|步道|漫步|绿道|花园|city\s*walk/i],['拍照',/拍照|打卡|摄影|拍片|夜景|观景/],
    ['运动',/运动|骑行|体育|球馆|羽毛球|篮球|游泳|攀岩|滑冰|溜冰|滑雪|健身|跑步|网球|足球|滑板|保龄|蹦床|卡丁车|射箭|乒乓|徒步|攀爬/],
    ['阅读',/阅读|书店|書店|书局|书院|图书|看书|书城/],['购物',/逛街|商场|市集|购物|百货|商厦|集市/],['咖啡',/咖啡|甜品|甜点|下午茶|面包|蛋糕|茶馆|茶室|茶饮|果茶|奶茶|冰淇淋|烘焙|饮品店|茶艺馆|冰激凌|果汁|糖水|小酒馆/],
    ['本帮菜',/本帮|上海菜|沪菜|海派菜/],['粤菜',/粤菜|广式|茶点|港式|烧腊|广东菜/],['江浙菜',/江浙|杭帮|浙菜|淮扬|苏帮/],
    ['西餐',/西餐|法餐|法式|西班牙菜|意大利菜|披萨|牛排|西菜|意餐|bistro/i],['日料',/日式|日料|日本料理|寿司|烧鸟|寿喜烧/],
    ['火锅',/火锅|涮肉|涮锅/],['辛辣',/吃辣|辣味|麻辣|川菜|湘菜|重庆火锅|香辣|酸辣|重辣/],['素食',/素食|素斋|蔬食|素菜/],
    ['云南菜',/云南菜|滇菜/],['新疆菜',/新疆菜|新疆餐/],['韩餐',/韩餐|韩式|韩国料理/],['东南亚菜',/泰国菜|泰餐|东南亚|越南菜/],['海鲜',/海鲜|海产|海味|贝类|蟹|虾|刺身/],['小吃',/小吃|小笼|点心|面馆|面条|生煎|汤包/],['烧烤',/烤肉|烧烤|烤串/]
  ];
  const types = s=>{
    const out=[];
    for(let i=0;i<tags.length;i++)if(tags[i][1].test(s))out.push(tags[i][0]);
    return out;
  };
  const intersect = (a,b)=>{for(let i=0;i<a.length;i++)if(b.includes(a[i]))return true;return false};
  const intents = people.map(p=>{
    const yes=[],no=[];
    for(const clause of (str(p.pref.wishes)+'，'+str(p.pref.diet)).replace(/不介意|不排斥|不忌口|不挑食/g,'').split(/[，,。；;、/！!]|但是|但|改成|而是|更想|还想|也想/)){
      (/不吃|不能吃|不想|不爱|不喜欢|不去|不看|不玩|不做|避免|不要|别去|排除|过敏|忌口|不考虑/.test(clause)?no:yes).push(clause);
    }
    const avoid=no.join(' '),like=yes.join(' '), diet=str(p.pref.diet);
    const likes=(p.likes||[]).filter(x=>typeof x==='string');
    const restricted=avoid+' '+diet.replace(/(?:没有|无)忌口|不忌口|无过敏/g,'');
    const allergies=[
      [/花生/,/花生|落花生/],[/牛肉|不吃牛/,/牛肉|牛排|牛腩|牛杂|肥牛|牛舌/],
      [/羊肉|不吃羊/,/羊肉|羊排|羊蝎子|涮羊/],[/猪肉|不吃猪|清真/,/猪肉|猪排|五花肉|蹄膀|东坡肉|红烧肉/],
      [/海鲜|海产/,/海鲜|海产|海味|贝类|蟹|虾|刺身|生蚝|海鱼|海胆|三文鱼/],[/虾/,/虾/],[/蟹/,/蟹/],
      [/贝类/,/贝类|生蚝|蛤蜊|扇贝/],[/坚果/,/坚果|核桃|腰果|花生|开心果/],[/鸡蛋/,/鸡蛋|蛋包饭|蛋挞/],
      [/乳制品|牛奶|乳糖/,/牛奶|奶茶|芝士|奶酪|乳酪|奶油|冰淇淋/],[/香菜/,/香菜/],[/鱼肉|不吃鱼/,/鱼/],[/酒精|不喝酒/,/酒吧|酒馆|啤酒|清酒/]
    ].filter(([word])=>word.test(restricted)).map(([,re])=>re);
    const answer=str(p.answer);
    return {like:norm(like),want:types(like),exact:preferenceTags(like),publicWant:types(str(p.pref.wishes)),avoid:norm(avoid),skip:types(avoid),likes:new Set(likes.map(norm)),
      answer:norm(answer),voted:types(answer),chosen:new Set([...(p.areaVotes||[]),p.areaVote].filter(Boolean).map(areaKey)),
      veggie:/纯素|只吃素|全素|素食主义|不吃肉/.test(diet+like+avoid)||diet==='素食',mild:/不.{0,3}辣|免辣|忌辣|禁辣|不要辣|辣椒过敏|^辣$/.test(restricted.trim()),
      allergies};
  });
  const likers = v=>intents.reduce((n,p)=>n+Number(p.likes.has(v)),0);
  const readings = (notes||[]).filter(n=>str(n?.title)&&/^https:\/\//.test(n.url)).map(n=>{
    const link=norm(n.url);
    return {title:n.title,url:n.url,link,id:norm(n.title),zone:areaKey(n.area),tags:types(n.title),likes:likers(link)};
  });
  const hoursCache=new Map();
  function windows(raw) {
    const s = str(raw).replace(/[：]/g,':').replace(/星期|礼拜/g,'周').replace(/天/g,'日').replace(/工作日/g,'周一至周五').replace(/周末|双休日/g,'周六至周日');
    if(!s)return null;
    const runs=[],w=' 一二三四五六日';
    let selected=true, seen=false, matched=false, shut=false;
    const spec=/周([一二三四五六日])(?:\s*[-~—–至到]\s*周?([一二三四五六日]))?((?:[、,，及和]\s*周?[一二三四五六日])*)|([0-2]?\d):([0-5]\d)\s*[-~～—–至到]+\s*(次日|翌日)?\s*([0-2]?\d):([0-5]\d)|24\s*小时|全天开放|全天营业|闭馆|闭店|暂停营业|歇业|休息|不营业|停业/g;
    for(const m of s.matchAll(spec)){
      if(m[1]){
        const a=w.indexOf(m[1]),b=w.indexOf(m[2]||m[1]);seen=true;
        selected=(a<=b?day>=a&&day<=b:day>=a||day<=b)||m[3].includes(w[day]);
        if(selected)matched=true;
      } else if(m[4]){
        if(!selected)continue;
        const a=+m[4]*60 + +m[5]; let b=+m[7]*60 + +m[8];
        if(a>=1440||b>1440)continue;
        if(b<=a||m[6]&&b<1440)b+=1440;
        runs.push([a,b]);if(b>1440)runs.push([0,b-1440]);
      } else if(selected) {
        if(/^24|全天/.test(m[0]))runs.push([0,1440]);else shut=true;
      }
    }
    if(shut)return [];
    if(seen&&!matched&&!/闭馆|闭店|歇业|休息|不营业|停业/.test(s))return [];
    return runs.length?runs:null;
  }
  const key = name=>norm(name).replace(/^上海市?/, '').replace(/(?:旗舰店|直营店|分店|总店|店)$/,'')||norm(name);
  // 搜索词命中的公司、住宅、银行或配套出入口不属于出游目的地。
  const unrelated=/金融保险|银行|证券|保险公司|储蓄所|取款机|ATM|政府机构|行政机关|政府机关|公检法|公安机关|街道办事处|居委会|社会团体|事务所|公司企业|商务住宅|写字楼|产业园区|产业园|办公楼|商务楼|商务中心|住宅区|住宅小区|别墅|公寓|楼宇|宿舍|房产中介|物业管理|建筑公司|工厂|仓库|园区管理|医疗保健|医院|诊所|卫生院|社区卫生|药房|药店|宠物医院|停车场|停车位|加油站|充电站|交通设施|公交车站|地铁站|出入口|通道|道路附属|门牌|路名|地名地址|公共厕所|公共卫生间|公共设施|酒店宾馆|宾馆酒店|住宿服务|招待所|快捷酒店|教育培训|培训机构|驾校|幼儿园|小学|中学|高等院校|机动车|汽车服务|快递|物流|营业厅|旅行社|票务服务|售票点|殡葬|夜总会/i;
  const badName=/(?:有限公司|分公司|股份公司|分行|支行|银行|ATM|储蓄所|营业部|营业厅|办公区|办事处|居委会|派出所|居委|管理处|委员会|工作站|接待处|服务台|物业|写字楼|商住楼|住宅楼|小区|居民区|公寓|宿舍|停车场|停车库|停车点|收费站|停车区|车库|取票处|售票处|检票口|卫生间|厕所|洗手间|公交站|地铁站|公交车站|[东西南北正侧前后]门|[东南西北\d号]+入口|出入口|大门|出口|入口|游客中心|加油站|充电站|快递柜|快递站|菜市场|便利店|生鲜超市|药房|诊所|门诊部|宾馆|幼儿园|培训学校|中学|小学)(?:[（(][^）)]*[）)])?$/i;
  const retail=/专卖店|服装鞋帽|零售|便利店|超市|家电|家具|手机销售|烟酒专卖|专营店|建材|五金|商铺|珠宝首饰|数码电子|美容美发|摄影冲印|写真摄影/;
  const unique = new Map();
  for(const x of (shops||[])){
    if(!str(x?.name)||x.closed===true||/永久停业|暂停营业|暂不营业|已关闭|装修中|已停业/.test(str(x.hours)+str(x.name)))continue;
    if(unrelated.test(str(x.category))||/(?:^|[;；])(?:公司|企业|住宅|居民小区|工业园区|行政机构|事业单位|工商税务机构|社区中心|学校|楼号|快递收发点|门牌号|售票处|售票厅|邮局)(?:[;；]|$)/.test(str(x.category))||badName.test(x.name)||/银行.*(?:自助|支行|分行)|自助银行|有限责任公司|人民政府|商务办公楼|行政服务中心/.test(x.name))continue;
    if(x.source==='amap'&&retail.test(str(x.category))&&!/书店|书局|书城|玩具店|手工|陶艺|画廊|文创|画室|展馆/.test(x.name))continue;
    const area=areaPart(x.area)||requested[0]||stamp;
    if(usable.length&&!citywide&&area!=='上海'&&!usable.includes(areaKey(area)))continue;
    const bound=bounds.get(areaKey(area))||(usable.length===1?bounds.get(usable[0]):null);
    if(bound&&!inPlanDistrict(x,bound))continue;
    const name=str(x.name),id=key(name);
    const old=unique.get(id);
    if(!old)unique.set(id,{...x,name,area,id});
    else {
      const main=x.source==='meituan'?x:old,aux=main===x?old:x;
      const merged={...main,name:main.name,area:main.area||area,id};
      for (const k of ['price','hours','rating','address','lon','lat','image','url','category','kind','duration'])if(merged[k]==null||merged[k]==='')merged[k]=aux[k];
      if(main.price==null&&aux.price!=null)merged.priceSource=aux.source;
      unique.set(id,merged);
    }
  }
  for(const e of r.events||[]){
    const time=mins(e.time);
    if(!str(e.name)||!str(e.venue)||time==null||time<when||time>=until||e.date&&e.date!==r.date)continue;
    const area=requested.find(a=>norm(e.venue+' '+e.name).includes(norm(a)))||str(e.area)||'';
    const id=key(e.name);
    for(const [k,place] of unique)if(place.fixed==null&&key(place.name)===key(e.venue))unique.delete(k);
    unique.set(id,{...e,id,area,source:'member',kind:'activity',category:'自加活动',fixed:time,price:money(e.price)});
  }
  const pool=[];
  for(const x of unique.values()){
    const n=norm(x.name), city=areaKey(x.area),category=str(x.category),className=norm(category);
    const stem=x.name.split(/[（(]/)[0], branch=norm(stem);
    // “手工千层蛋糕”描述的是食品做法，只有明确提供 DIY 等体验才按手工活动处理。
    const label=stem+' '+category+' '+str(x.venue);
    const handmadeFood=/手工|手作/.test(label)&&
      (x.kind==='food'||/蛋糕|面包|饼干|糕点|甜品|甜点|奶茶|饮品|冰淇淋|巧克力|咖啡|披萨|饺子|馄饨|拉面|面馆|点心/.test(label))&&
      !/DIY|体验|课程|烘焙课|制作课|工作坊|陶艺|拼豆|银饰|桌游|手工课|手作课/i.test(label);
    const raw=handmadeFood?label.replace(/手工|手作/g,''):label;
    // 高德“体育休闲”大类也包括棋牌和桌游。优先采纳门店实际项目，不把桌游当锻炼。
    const namedTypes=types(handmadeFood?stem.replace(/手工|手作/g,''):stem);
    let found=types(raw.replace(/体育休闲(?:服务)?|运动休闲(?:服务)?|休闲娱乐|休闲运动场所|运动场所|体育场馆服务/g,' '));
    const namedIndoor=namedTypes.find(t=>['桌游','手工','阅读','看展','电影','剧本杀','电玩'].includes(t));
    if(namedIndoor)found=[namedIndoor,...found.filter(t=>t!==namedIndoor&&t!=='运动')];
    if(namedTypes.includes('运动')&&!namedIndoor)found=['运动',...found.filter(t=>t!=='运动')];
    // 饮品和烘焙是休息站，不能拿来充正餐或游玩名额。以小类和店名校正平台大类。
    const fixed=x.fixed!=null;
    const experience=/手作|陶艺|烘焙课|桌游|剧本杀|密室|手工|体验馆|DIY|美术馆|博物馆|体育馆|运动场|游乐园/i.test(raw);
    const snack=!fixed&&!experience&&/咖啡|甜品|甜点|下午茶|面包|蛋糕|茶馆|茶室|茶饮|果茶|奶茶|冰淇淋|烘焙|饮品|茶艺|冰激凌|果汁|糖水|酒吧|小酒馆|饮料|冷饮|糕点|茶社|茶楼|酸奶|点心坊|冰室|巧克力|轻食|冰粉|小吃店|奶盖|可丽饼|奶咖|烘培|coffee|café/i.test(raw)&&!/粤菜|早茶|广式点心|西餐厅|正餐|海鲜酒楼/.test(raw);
    const food=!experience&&(x.kind==='food'||/餐厅|饭馆|饭店|餐饮|火锅|烧烤|烤肉|烧肉|日料|寿司|料理|小笼|面馆|牛排|菜馆|本帮菜|粤菜|上海菜|江浙菜|酒楼|西餐|烧鸟|烤鱼|小吃|麻辣烫|披萨|汉堡|餐馆|食堂|中餐|川菜|湘菜|烤鸭|串串|烤串|龙虾|寿喜烧|居酒屋/.test(raw));
    const meal=!fixed&&!snack&&food,kind=meal||snack?'food':x.kind==='mall'?'mall':'activity';
    const intense=!meal&&!snack&&found.includes('运动');
    const type=intense?'运动':snack?'茶歇':(found[0]||str(x.category)||(meal?'用餐':kind==='mall'?'购物':'活动'));
    const family=meal?'正餐':snack?'茶歇':intense?'运动':found.some(t=>['桌游','电玩','剧本杀'].includes(t))?'桌游':namedIndoor|| (found.some(t=>['音乐剧','演出','电影'].includes(t))?'观演':kind==='mall'?'购物':type);
    const visit=fixed?key(x.venue):key(stem);
    const brandKey=branch.replace(/(?:桌游)(?:吧|社|馆|会所|俱乐部)$/,'桌游').replace(/(?:店铺|总店|旗舰店)$/,'');
    const cuisine=meal?(/粤菜|港式|广东菜|广式/.test(stem)&&!/上海菜|本帮菜/.test(stem)?'粤菜':found.find(t=>['本帮菜','粤菜','江浙菜','西餐','日料','火锅','韩餐','云南菜','新疆菜','东南亚菜','烧烤','小吃','海鲜'].includes(t))||category):'';
    const theme=cuisine||family;
    if(!fixed&&/艺术基地|培训|艺术教育|艺术学校|琴行|研修|美育中心|艺术中心.*教学|表演艺术|排练室|影视制作|考级|工作办公室|练习室|自习室|少年宫|青少年活动中心|课程顾问|文化传播|艺术团|剧团|演艺经纪|教育中心|儿童乐园|亲子乐园/.test(raw))continue;
    if(!fixed&&/剧院|剧场|演艺中心|音乐厅|音乐剧|演唱会|舞台剧|歌剧院|话剧|音乐会|音乐节|戏剧社/.test(raw)&&!/参观|导览|展览|体验馆|博物馆|主题展|音乐剧体验|艺术展/.test(raw))continue;
    const rate=money(x.price), hoursText=str(x.hours);
    if(!hoursCache.has(hoursText))hoursCache.set(hoursText,windows(hoursText));
    const hours=hoursCache.get(hoursText);
    if(hours?.length===0||rate!=null&&rate>cap)continue;
    if(intents.some(p=>p.avoid.includes(n)||branch.length>=3&&p.avoid.includes(branch)||intersect(p.skip,found)||
      kind==='food'&&((p.veggie&&!found.includes('素食')&&!snack)||(p.mild&&/辣|川菜|湘菜|重庆火锅|麻婆|水煮鱼|剁椒|干锅|小龙虾|冒菜|川味|湘味|椒麻/.test(raw))||p.allergies.some(re=>re.test(raw)))))continue;
    const hint=n.length>=2?n:'';
    let note=null, best=0,direct=false;
    for(const y of readings){
      const exact=!!(hint&&y.id.includes(hint)||branch.length>=3&&y.id.includes(branch));
      const sameArea=city.length>=2&&y.id.includes(city)||!!(city&&y.zone===city);
      if(!exact&&(!sameArea||!intersect(y.tags,found)))continue;
      const value=(exact?4:1)+y.likes*2;
      if(value>best){note=y;best=value;direct=exact}
    }
    let mask=0, votes=0, hearts=0, interests=0, areaLikes=0;const matches=[];
    intents.forEach((p,i)=>{
      const named=p.like.includes(n)||branch.length>=3&&p.like.includes(branch);
      const explicit=p.exact.find(t=>raw.toLowerCase().includes(t.toLowerCase()));
      const preference=!!explicit||intersect(p.want,found)||named;
      const poll=p.answer&&(p.answer.includes(n)||n.includes(p.answer)||intersect(p.voted,found)||className===p.answer);
      const loved=p.likes.has(n)||direct&&note&&p.likes.has(note.link);
      const why=p.likes.has(n)?'想去':direct&&note&&p.likes.has(note.link)?'收藏过这篇笔记':poll?'问答选择':explicit&&str(people[i].pref.wishes).includes(explicit)?explicit:found.find(t=>p.publicWant.includes(t)&&!(t==='咖啡'&&!/咖啡/.test(raw))&&!(t==='音乐剧'&&!fixed));
      if(why)matches.push({nick:people[i].nick,why});
      if(preference||poll||loved)mask|=1<<i;
      if(preference)interests+=named?3:explicit?2:1;
      if(loved)hearts++;
      if(poll)votes++;
      if(city&&p.chosen.has(city))areaLikes++;
    });
    if(!meal&&!snack&&!fixed&&!mask&&!found.length&&/^(探店|活动|休闲|体育|文化|运动场所|休闲场所|娱乐场所|体育休闲|文体休闲|体育场馆|娱乐|其他|娱乐休闲)$/.test(category)&&!reserve(x))continue;
    const rating=Number(x.rating);
    const score=5+Math.min(24,interests*4)+Math.min(22,hearts*8)+Math.min(15,votes*5)+Math.min(3,areaLikes*.6)+(fixed?20:0)+(direct?3:note?1:0)+
      (rate!=null?1.5:0)+(hours?1.5:0)+(rating>0&&rating<=5?(rating-4)*3:0)+(x.source==='meituan'?1:0)+(x.image?3:0)-
      (/星巴克|肯德基|麦当劳|必胜客|汉堡王|瑞幸咖啡|蜜雪冰城|便利蜂|全家便利店/.test(stem)&&!interests&&!hearts?10:0);
    pool.push({id:x.id,name:x.name,area:x.area,source:x.source,priceSource:x.priceSource,url:x.url,image:x.image,
      address:x.address,venue:x.venue,lon:x.lon,lat:x.lat,fixed:x.fixed,time:x.time,duration:x.duration,
      meal,snack,intense,visit,family,theme,type,found,rate,hoursText,matches,rating:Number.isFinite(rating)&&rating>0?rating:null,backupImage:x.backupImage,imageSource:x.imageSource,runs:hours,idx:usable.indexOf(city),mask,score,note,direct,hearts,votes,kind,
      brand:fixed?key(x.venue):brandKey.length>=2?brandKey:x.id,nightClosed:!hours&&!fixed&&/博物馆|美术馆|纪念馆|展览馆|图书馆|展览中心|植物园|动物园/.test(raw)});
  }
  if(!pool.length)return fail('insufficient_candidates','本轮没有符合商圈、忌口和预算的候选地点，请补充搜索。');
  const count=v=>{let i=0;while(v){v&=v-1;i++}return i};
  const dur=gentle?110:rich?70:90;
  const fullDay=when<675&&until-when>=540;
  // 午晚餐占两站时，足够长的普通节奏出游允许第二项活动，避免全天只照顾一类兴趣。
  // 轻松节奏、显式站数上限及每站活动时长均保持原规则。
  const balancedDay=!gentle&&!rich&&requiredMeals.length===2&&until-when>=480;
  const maxStops=Math.min(opts.maxStops||9,Math.max(requiredMeals.length+1,balancedDay?4:fullDay?(gentle?3:rich?5:4):(gentle&&until-when<430?2:rich&&until-when>=475?4:3)));
  const buffer=gentle?25:rich?12:18;
  const restOK=intents.some(p=>p.want.includes('咖啡')||p.voted.includes('咖啡'));
  const slots=[];
  function add(label,a,b,minutes,meal=false,event=null){
    const from=Math.max(a,when),end=Math.min(b,until);
    if(end-from>=minutes)slots.push({label,a:from,b:end,d:minutes,meal,event});
  }
  if(when<660)add('上午',480,705,Math.min(dur,60));
  if(when<780)add('午餐',675,850,gentle?70:50,true);
  add('下午',when>=750?750:780,1070,dur);
  if(rich&&until-when>=475)add('下午',885,1050,60);
  add('晚餐',1020,1220,gentle?75:55,true);
  add('晚上',1110,1440,Math.min(dur,75));
  for(const x of pool.filter(x=>x.fixed!=null)){
    const d=Number.isFinite(+x.duration)&&+x.duration>0?Math.ceil(+x.duration):['观演','电影'].includes(x.family)?120:90;
    add(x.time,x.fixed,x.fixed+d,d,false,x);
  }
  slots.sort((a,b)=>a.a-b.a||Number(!!b.event)-Number(!!a.event));
  if(!slots.length)return fail('no_complete_plan','共同时间不足以安排活动，请延长出游时间。');
  const travel=(prev,x)=>{
    if(!prev)return 0;
    const dist=km(prev,x), across=prev.area&&x.area&&prev.area!==x.area;
    if(dist==null)return across?(walk?55:35):12;
    if(dist<.1)return 6; // 邻近门店也保留出入楼和等候时间。
    if(walk)return Math.ceil(dist*16+3);
    return Math.ceil(Math.min(16*dist+5,(drive?13:18)+dist*(drive?2.8:3.6)));
  };
  function duration(x,s){
    if(s.event)return s.d;
    const supplied=Number.isFinite(+x.duration)&&+x.duration>0?Math.ceil(+x.duration):0;
    if(x.snack)return Math.max(supplied,gentle?55:40);
    if(s.meal)return Math.max(supplied,s.d,rich?55:65);
    return Math.max(s.d,supplied,({观演:120,电影:120,桌游:110,手工:90,运动:85,看展:85})[x.family]||0)
  }
  function availableStart(x,start,s) {
    const length=duration(x,s);
    if(start+length>s.b||s.event&&start>s.a||x.nightClosed&&start+length>1020)return Infinity;
    if(!x.runs)return start;
    let first=Infinity;
    for(let t=0;t<x.runs.length;t++){
      const pair=x.runs[t],open=Math.max(start,pair[0]);
      if(open+length<=pair[1]&&open+length<=s.b&&open<first)first=open;
    }
    return first;
  }
  // 所有来源先统一筛选；仅将符合时段、偏好、预算的地点放入后面的路线搜索。
  const used=new Set(),usedBrands=new Set(),usedThemes=new Map(),results=[];
  for(const x of pool){x.distance=km(r.anchor,x)??0;x.ready=r.autoMeet?firstArrival(ps,validPoint(x)?x:r.anchor):when;x.home=r.autoMeet?Math.max(0,...ps.map(p=>approachMinutes(p,validPoint(x)?x:r.anchor)-(mins(p.until)-until))):0;}
  const compare=(a,b)=>b.rank-a.rank||a.distance-b.distance||(a.rate??Infinity)-(b.rate??Infinity);
  const feasible=slots.map(s=>pool.filter(x=>(!Object.hasOwn(slotsByName,x.name)||slotsByName[x.name]===s.label)&&(s.event?s.event.id===x.id:x.fixed==null&&x.meal===s.meal)&&availableStart(x,s.a,s)!==Infinity));
  const activeAreas=new Set();
  for(const values of feasible)for(const x of values)if(x.idx>=0)activeAreas.add(x.idx);
  const areaIndex=[...activeAreas].sort((a,b)=>a-b);
  for(const x of pool)x.idx=areaIndex.indexOf(x.idx);
  // 每个商圈单独保留相关度高的、不同类型的及低价候选，避免一个热门商圈包揽整轮扩展。
  function shortlist(values) {
    const candidates=values.filter(x=>!used.has(x.id)&&!usedBrands.has(x.brand));
    if(candidates.length<16)return candidates;
    candidates.sort(compare);
    const byArea=new Map(), selected=[];
    for(const x of candidates) {
      let group=byArea.get(x.idx);
      if(!group){group={size:0,types:new Map(),cheap:null,near:null};byArea.set(x.idx,group)}
      const n=group.types.get(x.type)||0;
      if(reserve(x)||group.size<10&&(n<2||group.size<3)){
        selected.push(x);group.size++;group.types.set(x.type,n+1);
      }
      if(x.rate!=null&&(!group.cheap||x.rate<group.cheap.rate))group.cheap=x;
      if(!group.near||x.distance<group.near.distance)group.near=x;
    }
    for(const g of byArea.values())for(const x of [g.cheap,g.near])if(x&&!selected.includes(x))selected.push(x);
    return selected;
  }
  const width=16;
  // 对明确表达的兴趣按比例比较，先照顾覆盖率最低的人，再比较其他成员。
  // 未填写兴趣的成员不进入此软目标；预算、餐次和时间仍由原约束检查。
  const coverageTargets=intents.map(p=>[...new Set(p.want)]).filter(want=>want.length);
  const coverage=topics=>coverageTargets.map(want=>want.filter(t=>topics.includes(t)).length/want.length).sort((a,b)=>a-b);
  const fairOrder=(a,b)=>{
    for(let i=0;i<a.fair.length;i++)if(Math.abs(a.fair[i]-b.fair[i])>1e-9)return b.fair[i]-a.fair[i];
    return 0;
  };
  function better(a,b) {
    return a.progress>b.progress||a.progress===b.progress&&(fairOrder(a,b)<0||fairOrder(a,b)===0&&(a.score>b.score||a.score===b.score&&a.end<b.end));
  }
  for(let variant=0;variant<goal;variant++){
    const left=pool.filter(x=>!used.has(x.id)&&!usedBrands.has(x.brand));
    if(!left.length)break;
    for(const x of left){
      // 三条路线有各自的主角。同样契合偏好时，让不同菜系和不同体验各有机会。
      const reuse=usedThemes.get(x.theme)||0;
      x.rank=x.score-Math.min(24,reuse*(x.meal?12:9))+(reserve(x)?600:0)+styleScore(x);
    }
    const limit=meal=>Math.ceil(left.filter(x=>x.meal===meal).length/(goal-variant));
    const mealLimit=Math.max(requiredMeals.length,limit(true)),actLimit=Math.max(1,limit(false));
    let beam=[{list:[],score:0,mask:0,topics:[],fair:coverage([]),end:when,known:0,last:-1,progress:0,meals:0,travel:0,heavy:false}];
    for(let i=0;i<slots.length;i++){
      const s=slots[i],choices=shortlist(feasible[i]);
      if(!choices.length)continue;
      const next=beam.slice();
      for(const state of beam){
        const stops=state.list,prev=stops[stops.length-1]?.x||null;
        if((s.meal?state.meals>=mealLimit:stops.length-state.meals>=actLimit)&&!s.event)continue;
        if(stops.length>=maxStops)continue;
        outer:for(const x of choices){
          if(ordered&&x.idx>=0&&x.idx<state.last)continue;
          if(either&&x.idx>=0&&state.last>=0&&x.idx!==state.last)continue;
          const known=state.known+(x.rate||0);
          if(known>cap)continue;
          // 不以未标价为免费，避免用完全部预算后再塞入收费场馆。
          const unknown=state.list.filter(v=>v.x.rate==null).length+Number(x.rate==null);
          if(unknown&&Number.isFinite(cap)&&known+unknown*30>cap)continue;
          let same=false, repeatedNote=false;
          for(let j=0;j<stops.length;j++){
            const prior=stops[j].x;
            if(prior.id===x.id||prior.brand===x.brand||prior.visit===x.visit)continue outer;
            if(prior.family===x.family&&(!x.meal||prior.type===x.type&&!/用餐|餐厅|餐饮|正餐|中餐厅/.test(x.type)))continue outer;
            if((prior.snack||prior.meal)&&(x.snack||x.meal)&&state.end===stops[j].end&&s.a<stops[j].end+90&&x.snack)continue outer;
            if(prior.type===x.type){
              if(x.type==='运动')continue outer;
              same=true;
            }
            if(x.note&&prior.note===x.note)repeatedNote=true;
          }
          const trip=travel(prev,x);
          if(trip>(walk?(gentle?24:36):ordered?65:gentle?35:48)||state.travel+trip>(gentle?55:ordered?115:85))continue;
          if(!reserve(x)&&x.snack&&!restOK&&!x.hearts&&!x.votes)continue;
          if(stops.length>1&&validPoint(stops.at(-2).x)&&km(stops.at(-2).x,x)<.5&&km(prev,x)>2.4)continue;
          const gap=Math.max(buffer,s.event?20:0,prev?.intense?30:0);
          const start=availableStart(x,Math.max(s.a,prev?state.end+trip+gap:x.ready),s);
          if(start===Infinity||s.label==='午餐'&&start>=780||s.label==='上午'&&start>=660)continue;
          if((x.meal||x.snack)&&prev&&(prev.meal||prev.snack)&&start<state.end+100)continue;
          if(!reserve(x)&&!x.meal&&!x.snack&&!x.fixed&&stops.length>=2&&stops.some(v=>!v.x.meal&&!v.x.snack)&&!x.mask&&!x.votes&&!x.hearts&&!rich)continue;
          const end=start+duration(x,s);
          if(end+(r.autoMeet?x.home:0)>until)continue;
          // progress 只对按房主指定顺序到达的新商圈计数；同一商圈停留多次不重复加分。
          const progress=state.progress+Number(ordered&&x.idx===state.progress);
          const repeated=same?(/^(活动|用餐|餐饮|娱乐|探店|休闲|餐厅|中餐厅)$/.test(x.type)?2:12):0;
          const score=state.score+(style==='save'?x.rank:Math.max(.5,x.rank))+(s.meal?(s.label==='晚餐'?14:7):x.snack?-6:5)+count(x.mask&~state.mask)*16-
            (x.intense&&s.label==='晚上'?9:0)-(state.heavy&&x.family==='散步'?7:0)-
            (stops.length>=2&&!x.mask&&!s.meal&&!s.event?13:0)-
            repeated-(repeatedNote?Math.min(15,2+x.note.likes*8):0)-trip*(style==='walk'?1.75:walk?.34:gentle?.32:.21)-
            Math.max(0,start-state.end-trip-110)*.025;
          const topics=[...new Set(state.topics.concat(x.found))];
          next.push({progress,score,end,known,list:stops.concat({x,slot:s.label,start,end,trip}),travel:state.travel+trip,heavy:state.heavy||x.intense,mask:state.mask|x.mask,topics,fair:coverage(topics),
            last:x.idx>=0?x.idx:state.last,meals:state.meals+Number(x.meal)});
        }
      }
      // 分层保留餐次、活动和低价/早结束状态，避免高分活动挤掉正餐。
      next.sort((a,b)=>better(a,b)?-1:better(b,a)?1:0);
      const groups=new Map();
      for(const state of next){
        const key=requiredMeals.map(meal=>Number(state.list.some(v=>v.slot===meal))).join('')+'|'+Number(state.list.some(v=>!v.x.meal&&!v.x.snack));
        if(!groups.has(key))groups.set(key,[]);groups.get(key).push(state);
      }
      beam=[];
      for(const group of groups.values()){
        const selected=group.slice(0,width);
        for(const state of [...group].sort((a,b)=>a.known-b.known||a.end-b.end).slice(0,2).concat([...group].sort((a,b)=>a.end-b.end||a.known-b.known).slice(0,2)))if(!selected.includes(state))selected.push(state);
        beam.push(...selected);
      }
      beam.sort((a,b)=>better(a,b)?-1:better(b,a)?1:0);
    }
    const quality=b=>{
      const play=b.list.some(v=>!v.x.meal&&!v.x.snack);
      const dinner=b.list.some(v=>v.slot==='晚餐');
      const light=b.list.filter(v=>v.x.snack).length;
      const inRange=target>0&&b.known>=target?3:0;
      return b.score+(play?33:0)+(dinner?24:0)+(play&&dinner?16:0)-(!play&&light?20:0)+inRange;
    };
    const winner=beam.filter(b=>b.list.length>=(opts.minStops||1)&&requiredMeals.every(meal=>b.list.some(v=>v.slot===meal))&&b.list.some(v=>!v.x.meal&&!v.x.snack)&&(!ordered||areaIndex.length===usable.length&&b.progress===areaIndex.length)&&[...must].every(v=>b.list.some(n=>n.x.name===v))).sort((a,b)=>b.progress-a.progress||fairOrder(a,b)||quality(b)-quality(a)||a.travel-b.travel)[0];
    if(!winner)break;
    const list=winner.list.map(v=>v.x),unpriced=list.filter(x=>x.rate==null);
    const available=Number.isFinite(cap)?Math.max(0,cap-Math.ceil(winner.known)):0;
    const share=unpriced.length?Math.min(100,Math.floor(available/unpriced.length)):0;
    const stops=winner.list.map(({x,slot,start,end})=>{
      used.add(x.id);usedBrands.add(x.brand);usedThemes.set(x.theme,(usedThemes.get(x.theme)||0)+1);
      const stop={slot,start:atMinute(start),end:atMinute(end),duration:end-start,name:x.name,budget:x.rate!=null?x.rate:share||null,price:x.rate,type:x.type,area:x.area||'',
        source:x.source,priceSource:x.rate==null?'':(x.priceSource||x.source),hours:x.hoursText,
        url:str(x.url),image:str(x.image),backupImage:str(x.backupImage),imageSource:x.imageSource||x.source,rating:x.rating,matches:x.matches,address:str(x.address)||str(x.venue),lon:validPoint(x)?+x.lon:null,lat:validPoint(x)?+x.lat:null};
      if(x.fixed!=null){stop.time=x.time;stop.venue=x.venue}
      if(x.note){stop.noteUrl=x.note.url;stop.noteTitle=x.note.title;stop.noteScope=x.direct?'shop':'area'}
      return stop;
    });
    const cost=Math.ceil(stops.reduce((n,s)=>n+(s.budget||0),0));
    const areas=[...new Set(stops.map(x=>x.area).filter(Boolean))];
    const compact=x=>x.name.split(/[（(·]/)[0].slice(0,15)||x.name.slice(0,12);
    const hero=list.find(x=>x.fixed!=null)||list.find(x=>x.hearts||x.votes)||list.find(x=>!x.meal)||list[0];
    const food=list.find(x=>x.meal&&x!==hero);
    const other=food||list.find(x=>x!==hero);
    const title=areas.length>1?areas.join(' → ')+' · '+compact(hero):compact(hero)+(other?' · '+compact(other):'');
    const reason=[];
    const anchorActivity=list.find(x=>!x.snack&&!x.meal&&x.matches.length),mealStop=list.find(x=>x.meal&&x.matches.length);
    if(anchorActivity&&mealStop){
      const a=anchorActivity.matches[0],b=mealStop.matches.find(m=>m.nick!==a.nick)||mealStop.matches[0];
      const meetWish=a.why!=='想去'&&a.why!=='问答选择'&&a.why!=='收藏过这篇笔记'&&a.why!==b.why;
      if(meetWish&&b.why!=='想去'&&b.why!=='问答选择'&&b.why!=='收藏过这篇笔记')
        reason.push((a.nick===b.nick?a.nick+' 想要的':'照顾到 '+a.nick+' 的')+'「'+a.why+'」和'+(a.nick===b.nick?'':' '+b.nick+' 的')+'「'+b.why+'」。');
    }
    if(list.some(x=>x.intense)&&list.length>1)reason.push('运动只排一场，结束后留出换衣和休息的时间。');
    else if(list.length>=2&&winner.travel<=25&&list.every(validPoint))reason.push('几站离得近，路上少折腾。');
    else if(gentle&&list.length>=2)reason.push('每次换地方都多留了些时间，可以慢慢逛。');
    if(floor>cap)reason.push('预算区间没有交集，先按大家都能接受的上限安排。');
    if(list.some(x=>x.family==='观演'&&x.fixed==null))reason.push('出发前请再核对场次。');
    if(areas.length>1)reason.push('先去'+areas.join('，再去')+'，中间留出转场时间。');
    else if(ordered&&areas.length)reason.push('这条路线只安排了'+areas[0]+'，其他区域暂时没有能顺路排进来的地点。');
    else if(list.length>1&&!reason.length)reason.push('从'+compact(list[0])+'开始，最后到'+compact(list.at(-1))+'。');
    else if(list.length===1)reason.push('先约在'+compact(hero)+'，把剩下的时间留给大家自由安排。');
    const liked=list.find(x=>x.hearts),poll=list.find(x=>x.votes),event=list.find(x=>x.fixed!=null);
    if(liked)reason.push(liked.hearts+' 人收藏了'+compact(liked)+'或相关笔记。');
    if(poll)reason.push(compact(poll)+'符合 '+poll.votes+' 人的问答选择。');
    if(!liked&&!poll&&!reason.some(v=>v.includes('「'))&&winner.mask&&people.length>1)reason.push(count(winner.mask)===people.length?'每个人想去的地方或想做的事都有对应安排。':'其中有 '+count(winner.mask)+' 人的偏好能在这条路线里找到。');
    if(event)reason.push(event.time+' 的'+compact(event)+'在'+event.venue+'，出发前再对一下场次。');
    if(unpriced.length)reason.push(share?'有 '+unpriced.length+' 站没有报价，每站暂留 '+share+' 元，费用以门店为准。':'未标价项目暂未计入，出发前请先问价。');
    if(list.some(x=>x.meal)&&intents.some(p=>p.veggie||p.mild||p.allergies.length))reason.push('有忌口，点菜前请和店员核对食材。');
    if(list.some(x=>x.fixed==null&&!x.runs))reason.push('部分地点请先确认营业时间。');
    const informationMissing=[...(unpriced.length?['price']:[]),...(list.some(x=>x.fixed==null&&!x.runs)?['hours']:[])];
    results.push({title,reason:reason.join(''),cost,stops,startAt:atMinute(winner.list[0].start),status:'complete',requiredMeals,informationMissing,
      schedule:winner.list.map(v=>({name:v.x.name,slot:v.slot,start:v.start,end:v.end}))});
  }
  if(!results.length&&report){
    const missing=requiredMeals.filter(meal=>!feasible.some((values,i)=>slots[i].label===meal&&values.length));
    const tooFewMeals=new Set(pool.filter(x=>x.meal).map(x=>x.brand)).size<requiredMeals.length;
    report.status=missing.length||tooFewMeals?'insufficient_candidates':'no_complete_plan';
    report.reasons.push(tooFewMeals?'符合条件的不同餐厅数量不足，无法为午餐和晚餐分别安排地点。请补充餐饮候选。':missing.length?'缺少可安排的'+missing.join('、')+'餐厅，请增加餐饮候选或调整时间。':'本轮未找到同时满足餐次、活动时长、往返时间、预算和商圈次序的完整路线。可调整时间、预算或补充候选后重试。');
  }
  return results;
}
