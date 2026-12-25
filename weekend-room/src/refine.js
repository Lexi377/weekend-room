// 只对本轮结果做局部重排。角色、版本检查和保存投票由房间服务负责。
function refinePlan(r,m,d) {
  let mode=d?.change,wanted='';
  if(mode==='request'){
    const phrase=String(d.words||'').trim().slice(0,56);
    const plan=r.plans.find(p=>p.id===d.id);
    check(plan,'这条路线刚更新，请刷新后再试。',409);
    const request=phrase.split(/[，,。；;！!]/).find(v=>/改|想|换|吃|去|玩/.test(v)&&!/不改|不换|不变|保留/.test(v))||phrase;
    const daypart=request.match(/午餐|午饭|中午|上午|下午|晚饭|晚餐|晚上|夜里/);
    const slot=daypart&&({'午饭':'午餐','中午':'午餐','晚饭':'晚餐','夜里':'晚上'}[daypart[0]]||daypart[0]);
    const candidates=plan.stops.map((s,i)=>({s,i})).filter(({s})=>slot?s.slot===slot:request.includes(s.name)||request.includes(s.type)&&s.type?.length>1);
    if(!daypart&&!/改成|换成/.test(phrase)&&/少走|少绕|顺路|近一点|近点|路程短|不绕/.test(phrase))mode='walk';
    else if(!daypart&&!/改成|换成/.test(phrase)&&/省钱|便宜|省点|省一点|实惠|少花|低一点/.test(phrase))mode='save';
    else if(!daypart&&!/改成|换成/.test(phrase)&&/轻松|少一站|别太累|太赶|少一处|精简|不累/.test(phrase))mode='relax';
    else {
      check(candidates.length===1,'请说清要换哪个时段，比如“晚餐换成粤菜”。也可以点具体地点旁的“换一家”。');
      const j=candidates[0].i;
      check(!/不想吃|不吃|不去|不要|别去|换掉|不想去/.test(request),'请直接写想换成的内容，例如“下午改成陶艺”。');
      const tail=request.split(/改成|换成|换为|改为|改去|换去|改吃|想吃|想去|想玩|去做/).at(-1);
      wanted=tail.replace(/^(?:上午|下午|晚上|中午|晚餐|午餐|午饭|晚饭|夜里)?(?:想要|想|要|改|换|去|吃|玩|做|看个|一家|个|成|家|找|附近的)*/,'').replace(/吧$|[？?]$/,'').trim();
      if(wanted==='看电影')wanted='电影';
      if(wanted==='逛展')wanted='看展';
      if(/^(另一家|别家|一个|个地方|一下|一换)$/.test(wanted))wanted='';
      check(!wanted||wanted.length>=2,'请写具体的店名或类别，比如“晚餐换成粤菜”。');
      mode='swap';d={...d,index:j};
    }
  }
  check(['swap','walk','save','relax'].includes(mode),'请选择换一站、少走路、省一点或轻松一点。');
  const plan=(r.plans||[]).find(p=>p.id===d.id);
  check(plan?.stops?.length,'这条方案已经更新，请重新选择。',409);
  const stops=plan.stops,n=stops.length,idx=d.index;
  const inside=i=>Number.isInteger(i)&&i>=0&&i<n;
  check(d.pins==null||Array.isArray(d.pins)&&d.pins.length<=n&&d.pins.every(inside),'锁定的地点发生了变化，请重新选择。',409);
  const fixed=s=>!!(s.time||s.source==='member'||/^\d\d?:\d\d$/.test(s.slot));
  const meal=s=>/^(午餐|晚餐)$/.test(s.slot);
  const pins=new Set(d.pins||[]);
  stops.forEach((s,i)=>{if(fixed(s))pins.add(i)});
  if(mode==='swap'){
    check(inside(idx),'请选择需要替换的那一站。');
    check(!fixed(stops[idx]),'有固定场次的活动会保留。想换场次，请先修改活动。');
    check(!pins.has(idx),'这站已锁定，请先解锁再换。');
  }
  check(pins.size<n,'所有地点都已锁定或有固定场次。请先解锁一站。');
  const norm=s=>String(s||'').normalize('NFKC').toLowerCase().replace(/[^\p{L}\p{N}]+/gu,'');
  const stem=s=>norm(String(s.venue||s.name||'').split(/[（(]/)[0])||norm(s.name);
  const same=(a,b)=>a.name===b.name&&a.slot===b.slot&&(a.time||'')===(b.time||'')&&(a.venue||'')===(b.venue||'');
  const other=(r.plans||[]).filter(p=>p.id!==plan.id).flatMap(p=>p.stops||[]);
  const taken=new Set(other.flatMap(s=>[stem(s),norm(s.name)]));
  const takenURL=new Set(other.map(x=>x.url).filter(Boolean));
  const conflict=x=>taken.has(stem(x))||taken.has(norm(x.name))||!!x.url&&takenURL.has(x.url);
  const places=(r.live||[]).filter(x=>x?.name&&!conflict(x));
  const staged=stops.filter(fixed);
  const events=(r.events||[]).filter(e=>staged.some(s=>s.name===e.name&&s.venue===e.venue&&s.time===e.time));
  const present=new Set(places.concat(events).map(x=>x.name));
  check(stops.every(s=>present.has(s.name)),'这条路线有地点已不在本轮结果中，请刷新后再调整。',409);
  const priced=s=>typeof s.price==='number'&&Number.isFinite(s.price)&&s.price>=0;
  const located=s=>Number.isFinite(s.lon)&&Number.isFinite(s.lat)&&s.lon>120.78&&s.lon<122.25&&s.lat>30.63&&s.lat<31.91;
  const dist=(a,b)=>Math.hypot((a.lon-b.lon)*95.1,(a.lat-b.lat)*111.2);
  const distance=rows=>rows.length>=2&&rows.every(located)?rows.slice(1).reduce((t,x,i)=>t+dist(rows[i],x),0):null;
  const price=rows=>rows.every(priced)?rows.reduce((t,x)=>t+x.price,0):null;
  const metric=mode==='walk'?distance:price;
  const before=mode==='walk'||mode==='save'?metric(stops):null;
  if(mode==='walk')check(before!=null,'需要至少两站都有准确坐标，才能比较站间距离。原方案已保留。');
  if(mode==='save')check(before!=null,'原方案里有未标价项目，暂时无法比较费用。预留预算不算实际报价。');
  const threshold=mode==='walk'?Math.max(.10,before*.05):mode==='save'?Math.max(5,before*.05):0;
  const cheaperOrCloser=rows=>{
    const value=metric(rows);
    return value!=null&&before-value+1e-8>=threshold;
  };
  const activeFilters=x=>mode==='walk'?located(x):mode==='save'?priced(x):true;
  const targetCount=mode==='relax'?n-1:n;
  const indices=stops.map((_,i)=>i);
  const unlocked=indices.filter(i=>!pins.has(i));
  const requiredPins=indices.filter(i=>pins.has(i));
  const choices=[];
  const trial=(kept,pool,valid)=>{
    const must=kept.map(i=>stops[i]),needed=new Set(must.map(s=>s.name));
    const input=pool.filter(x=>needed.has(x.name)||activeFilters(x));
    const allowed=new Set(input.concat(events).map(x=>x.name));
    if(!must.every(s=>allowed.has(s.name))||allowed.size<targetCount)return null;
    // 规划器再核验所有人的时间、忌口、营业时段、预算、固定场次和商圈先后。
    const opts={required:[...needed],requiredSlots:Object.fromEntries(must.map(s=>[s.name,s.slot])),
      limit:1,minStops:targetCount,maxStops:targetCount,style:mode==='walk'||mode==='save'?mode:'normal'};
    const room={...r,events,live:input};
    const next=livePlans(room,input,r.notes||[],opts)[0];
    if(!next||next.stops.length!==targetCount)return null;
    const rows=next.stops;
    if(rows.some(s=>!allowed.has(s.name)||conflict(s))||new Set(rows.map(stem)).size!==rows.length)return null;
    // 保留门店、时段和先后顺序；固定活动不能只保留同名剧目却换了时间或场地。
    let last=-1;
    for(const s of must){
      const pos=rows.findIndex(x=>same(s,x));if(pos<=last)return null;
      last=pos;
    }
    if(!valid(rows))return null;
    return next;
  };
  const altered=(rows,i)=>rows.every((s,j)=>j===i?
    s.slot===stops[j].slot&&stem(s)!==stem(stops[j])&&norm(s.name)!==norm(stops[j].name)&&(!s.url||s.url!==stops[j].url):same(s,stops[j]));
  // 保存其余各站的候选及当次查询里的可替代地点。禁止用同一家店的另一来源或别名充数。
  const poolFor=i=>places.filter(x=>stem(x)!==stem(stops[i])&&norm(x.name)!==norm(stops[i].name)&&(!x.url||x.url!==stops[i].url));
  const best=new Set(stops.map(stem));
  function replacement(i) {
    const kept=indices.filter(j=>j!==i),existing=new Set(kept.map(j=>stops[j].name));
    const alternatives=[];
    let gain=-Infinity;
    for(const x of poolFor(i)){
      if(existing.has(x.name)||best.has(stem(x))||!activeFilters(x))continue;
      if(mode==='swap'){
        if(wanted){
          const synonyms={日料:/日料|日本料理|日式|寿司|烧鸟/,粤菜:/粤菜|广东菜|广式|港式/,本帮菜:/本帮|上海菜|沪菜/,手工:/手工|陶艺|手作|diy|拼豆/i,桌游:/桌游|狼人杀/,看展:/展览|美术馆|博物馆|画廊/,展览:/展览|美术馆|博物馆|画廊/,散步:/公园|步道|绿道|滨江/,电影:/影城|电影院|影院/};
          const text=x.name+' '+(x.category||'');
          if(!norm(wanted)||!norm(text).includes(norm(wanted))&&!(Object.hasOwn(synonyms,wanted)&&synonyms[wanted].test(text)))continue;
        }
        alternatives.push(x);continue
      }
      const sample=stops.slice();sample[i]=x;
      if(!cheaperOrCloser(sample))continue;
      gain=Math.max(gain,before-metric(sample));alternatives.push(x);
    }
    if(!alternatives.length)return null;
    return {gain,run:()=>trial(kept,places.filter(x=>existing.has(x.name)).concat(alternatives),
      rows=>altered(rows,i)&&(mode==='swap'||cheaperOrCloser(rows)))};
  }
  let next,summary='';
  if(mode==='swap'){
    next=replacement(idx)?.run();
    check(next,wanted?'这轮没找到符合时间、预算和「'+wanted+'」要求的替代地点。原方案已保留，可在下方补充关键词重新搜。':'本轮没有符合这个时段、预算和其他锁定地点的替代项。试试换一站，或扩大搜索范围。');
    summary='把「'+stops[idx].name+'」换成了「'+next.stops[idx].name+'」'+(n>1?'，其余站点保留。':'。');
  }else if(mode==='relax'){
    check(n>=2,'这条路线只剩一站，已经没法再精简了。');
    for(const i of unlocked){
      if(meal(stops[i]))continue;
      const prev=stops[i-1],here=stops[i],after=stops[i+1];
      const detour=prev&&after&&[prev,here,after].every(located)?dist(prev,here)+dist(here,after)-dist(prev,after):0;
      // 优先拿掉耗体力、绕路或没有多少人感兴趣的站点。
      const likes=(r.people||[]).filter(p=>(p.likes||[]).includes(here.name)).length;
      const gain=(here.type==='运动'?5:0)+Math.min(4,detour)-likes*3-(here.matches||[]).length;
      const kept=indices.filter(j=>j!==i),names=new Set(kept.map(j=>stops[j].name));
      choices.push({gain,run:()=>trial(kept,places.filter(x=>names.has(x.name)),rows=>kept.every((j,k)=>same(stops[j],rows[k]))),i});
    }
    check(choices.length,'只剩用餐、固定场次和已锁定的站点。先解锁一个活动，才能再精简。');
    for(const choice of choices.sort((a,b)=>b.gain-a.gain).slice(0,2)){
      next=choice.run();
      if(next){summary='去掉「'+stops[choice.i].name+'」，给大家多留些休息时间。';break}
    }
    check(next,'保留用餐、场次和锁定地点后，没有合适的精简路线。原方案已保留。');
  }else{
    // 先尝试整体调序或换点。站数、用餐时段不能缩水，不能用跨过一顿饭制造“更便宜”。
    const test=rows=>requiredPins.every(i=>same(rows[i],stops[i]))&&
      rows.every((s,i)=>s.slot===stops[i].slot)&&cheaperOrCloser(rows);
    next=trial(requiredPins,places,test);
    if(!next){
      // 最多再调用规划器一次。在内存里先找能显著改善指标的单站替换，不向平台发起新查询。
      for(const i of unlocked){
        const option=replacement(i);if(option)choices.push(option);
      }
      next=choices.sort((a,b)=>b.gain-a.gain)[0]?.run();
    }
    if(mode==='walk'){
      check(next,'按本轮可核对的坐标，暂时没有站数相同、站间距离明显更短的路线。原方案已保留。');
      summary='各站间直线距离合计从约 '+before.toFixed(1)+' 公里缩短到 '+distance(next.stops).toFixed(1)+' 公里，实际步行请以高德为准。';
    }else{
      check(next,'本轮没有找到站数相同、都有报价又能明显省钱的路线。原方案已保留。');
      summary='按各站已列的人均和票价合计，每人约省 '+Math.round(before-price(next.stops))+' 元，交通另计。';
    }
  }
  return {...next,id:plan.id,reason:summary+(next.reason||'')};
}
