// 门店照片仅来自本轮服务响应。不要按搜索结果的相邻位置或相似度推断分店。
const roomShopPhoto = (() => {
  const label = s => String(s || '').normalize('NFKC').replace(/[\\*]/g, '').trim();
  const key = s => label(s).toLowerCase().replace(/[^\p{L}\p{N}]/gu, '');
  const zone = s => key(s).replace(/^上海市?/, '').replace(/(?:商圈|周边|附近)$/,'');
  const valid = p => +p?.lon>120.78 && +p.lon<122.25 && +p.lat>30.63 && +p.lat<31.91;
  const distance=(a,b)=>Math.hypot((a.lon-b.lon)*95.1,(a.lat-b.lat)*111.2);
  function photo(raw,provider) {
    if(typeof raw!=='string'||raw.length>1500||!/^https?:\/\//i.test(raw)||/[\s\\<>]/.test(raw))return null;
    try {
      const u=new URL(raw), host=u.hostname;
      const source=/(^|\.)(meituan\.net|dianping\.net|meituan\.com|dianping\.com)$/.test(host)?'meituan':
        /(^|\.)(amap\.com|autonavi\.com)$/.test(host)?'amap':'';
      if(!source||provider&&provider!==source||u.port||u.username||u.password||u.pathname.length<2||
        /\.(?:html?|js|svg|xml|php|json|mp4|css|pdf)($|[./@!])|(?:^|\/)(?:avatar|logo|qrcode|icon|placeholder|default)(?:[./_-]|$)/i.test(u.pathname))return null;
      // 图片的令牌、来源参数和追踪片段不进入房间共享数据。
      return {url:'https://'+host+u.pathname,source};
    } catch { return null }
  }
  function assign(x,choices) {
    const list=[],used=new Set();
    for(const p of choices)if(p&&!used.has(p.url)){used.add(p.url);list.push(p)}
    return {...x,image:list[0]?.url||'',imageSource:list[0]?.source||'',backupImage:list[1]?.url||''};
  }
  function aliases(s) {
    const stem=label(s).split('(')[0].trim(),full=key(stem);
    const names=new Set([full]);
    const prefix=key(stem.split(/[·•・]/)[0]);
    if(prefix.length>=3)names.add(prefix);
    const short=full.replace(/购物中心$|大酒楼$|酒楼$|大饭店$|饭店$|餐厅$|旗舰店$/,'');
    if(short.length>=2)names.add(short);
    for(const n of names)if(n.length<2||/^(上海|商场|餐厅|饭店|粤菜|本帮菜|美食|餐饮|小吃|桌游|陶艺|手工|书店|购物中心|咖啡|店铺|店面|门店|图片|环境|菜品|招牌|美团|大众点评)$/.test(n))names.delete(n);
    return names;
  }
  function md(text,items) {
    const body=String(text||'').slice(0,120000), owners=new Map(),pics=new Map();
    function register(name){
      const id=key(name);if(!id)return;
      for(const a of aliases(name))owners.set(a,owners.has(a)&&owners.get(a)!==id?'':id);
    }
    for(const item of items)register(item.name);
    for(const [,caption] of body.matchAll(/(?<!!)\[([^\]\n]{2,105})\]\(https?:\/\/(?:dpurl\.cn|(?:[\w-]+\.)*(?:dianping|meituan)\.com)\//ig))register(caption);
    for(const [,caption,url] of body.matchAll(/!\[([^\]\n]{1,105})\]\((https?:\/\/[^\s)]+)(?:\s+["'][^\n)]*["'])?\)/ig)){
      const pic=photo(url,'meituan'),name=key(caption);
      if(!pic||name.length<2)continue;
      const d=pic.url.match(/(?:@|\/)(\d{2,5})[_x](\d{2,5})/i);
      const quality=d?Math.min(1600,+d[1],+d[2]):800;
      if(quality<120)continue;
      const options=pics.get(name)||[];
      options.push({...pic,quality});
      pics.set(name,options);
    }
    return items.map(x=>{
      if(x.source&&x.source!=='meituan')return assign(x,[photo(x.image),photo(x.backupImage)]);
      const id=key(x.name),direct=[...(pics.get(id)||[])],brand=[];
      for(const a of aliases(x.name)){
        if(a!==id&&owners.get(a)===id)brand.push(...(pics.get(a)||[]));
      }
      const sorted=arr=>arr.sort((a,b)=>b.quality-a.quality);
      return assign(x,[...sorted(direct),photo(x.image,'meituan'),...sorted(brand),photo(x.backupImage,'meituan'),photo(x.image,'amap'),photo(x.backupImage,'amap')]);
    });
  }
  // 不进行子串、模糊或只按品牌的跨平台合并。同名多个点的位置不一致时宁可留空。
  function unique(x,rows) {
    const id=key(x.name),area=zone(x.area);
    if(!id||id.length<2)return null;
    const matches=rows.filter(p=>p.source==='amap'&&key(p.name)===id&&(!zone(p.area)||!area||zone(p.area)===area)&&
      (!valid(x)||!valid(p)||distance(x,p)<.30));
    if(!matches.length)return null;
    const pivot=matches[0];
    if(matches.some(p=>p!==pivot&&(valid(pivot)&&valid(p)?distance(pivot,p)>.12:
      !pivot.address||!p.address||key(pivot.address)!==key(p.address))))return null;
    return matches.find(p=>photo(p.image,'amap'))||pivot;
  }
  function pair(x,p){
    const out=assign(x,[photo(x.image),photo(x.backupImage),photo(p?.image,'amap'),photo(p?.backupImage,'amap')]);
    if(p){
      for(const k of ['hours','address'])if(!out[k]&&p[k])out[k]=p[k];
      if(!valid(out)&&valid(p)){out.lon=+p.lon;out.lat=+p.lat}
    }
    return out;
  }
  function link(live) {
    const index=new Map();
    for(const p of live)if(p.source==='amap'){
      const id=key(p.name);if(!index.has(id))index.set(id,[]);index.get(id).push(p);
    }
    return live.map(x=>pair(x,x.source==='meituan'?unique(x,index.get(key(x.name))||[]):null));
  }
  function qualify(raw,x,r){
    if(!raw||key(raw.name)!==key(x.name))return null;
    if(raw.adcode&&!/^31\d{4}$/.test(String(raw.adcode)))return null;
    if(typeof raw.cityname==='string'&&raw.cityname&&!/^上海市?$/.test(raw.cityname))return null;
    // convertPoi 需要 zone，所以先独立校验商圈，不能让传入的 zone 自证匹配。
    const p=convertPoi(raw,x.area,x.kind);
    if(!valid(p)||key(p.name)!==key(x.name))return null;
    const area=zone(x.area);
    const loc=key([raw.adname,raw.business_area,raw.address,raw.name].filter(v=>typeof v==='string').join(' '));
    const anchor=(typeof districtNamed==='function'&&districtNamed(x.area))||(r.areas||[]).find(a=>zone(a.name)===area)||(area&&zone(r.area)===area?r.anchor:null);
    const nearby=valid(x)&&distance(p,x)<.3||valid(anchor)&&distance(p,anchor)<4;
    if(area&&!nearby&&!loc.includes(area))return null;
    if(!area&&!nearby&&!/[（(][^()（）]{2,}[）)]/.test(x.name)&&!x.address)return null;
    if(valid(anchor)&&distance(p,anchor)>6)return null;
    const pics=(Array.isArray(raw.photos)?raw.photos:[]).map(a=>photo(a?.url,'amap'));
    return assign(p,[photo(p.image,'amap'),...pics]);
  }
  async function enrich(env,items,r) {
    const current=Array.isArray(items)?items:[];
    const refs=(r?.live||[]).filter(x=>x.source==='amap');
    const base=link(current.concat(refs)).slice(0,current.length);
    if(!env?.AMAP_KEY||!r||!base.length)return base;
    const selected=new Set([...(r.plans||[]),...(r.choices||[])].flatMap(p=>(p.stops||[]).map(s=>key(s.name))));
    const wishes=(r.people||[]).map(p=>key([p.pref?.wishes,p.answer,...(p.likes||[])].join(' ')));
    const rank=x=>{
      const id=key(x.name),brand=key(label(x.name).split('(')[0]),t=key(x.category);
      let value=selected.has(id)?1000:0;
      for(const w of wishes)value+=w.includes(id)?40:brand.length>=3&&w.includes(brand)?20:t&&w.includes(t)?8:0;
      return value+(Number(x.rating)||0);
    };
    const todo=new Map();
    for(const x of base)if(x.source==='meituan'&&!x.image&&key(x.name).length>=2)todo.set(key(x.name),x);
    const jobs=[...todo.values()].sort((a,b)=>rank(b)-rank(a)).slice(0,3);
    if(!jobs.length)return base;
    const hits=new Map();
    let timer,expired=false;
    const deadline=new Promise(resolve=>{timer=setTimeout(()=>{expired=true;resolve()},3750)});
    async function query(){
      // runSearch 原子认领这一轮的美团任务，补图也计入高德当日查询。
      if(expired)return;
      await Promise.all(jobs.map(async x=>{
        try{
          const res=await amap(env,'place/text',{city:'上海',citylimit:'true',keywords:x.name,offset:'8',page:'1',extensions:'all'});
          if(expired)return;
          const rows=(Array.isArray(res?.pois)?res.pois:[]).map(p=>qualify(p,x,r)).filter(Boolean);
          const best=unique(x,rows);
          if(best)hits.set(key(x.name),best);
        }catch{} // 网络、配额或单条数据异常不影响其余门店与路线。
      }));
    }
    try{await Promise.race([query().catch(()=>{}),deadline])}finally{expired=true;clearTimeout(timer)}
    return base.map(x=>x.source==='meituan'&&!x.image&&hits.has(key(x.name))?pair(x,hits.get(key(x.name))):x);
  }
  return {md,link,enrich};
})();
function applyMtImages(text,items){return roomShopPhoto.md(text,items)}
function linkShopPhotos(live){return roomShopPhoto.link(live)}
async function enrichShopPhotos(env,items,r){return roomShopPhoto.enrich(env,items,r)}
