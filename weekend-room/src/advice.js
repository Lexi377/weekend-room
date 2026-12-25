// 只比较当前成员已经能看到的候选；不读取个人起点、预算上限或尚未提交的选择。
function adviceSummary(r) {
  if (!r || r.final || !Array.isArray(r.choices) ||
      Object.values(r.search?.status || {}).some(x => ['busy','pending'].includes(x?.state))) return '';
  const people = r.people || [];
  const members = new Set(people.map(p=>p.nick));
  const cut = (s,n) => {
    const chars = Array.from(String(s || '').trim());
    return chars.length > n ? chars.slice(0,n-1).join('')+'…' : chars.join('');
  };
  const short = (s,n=9) => {
    const name = s?.venue || s?.name || '';
    return cut(name.replace(/[（(][^()（）]*[）)]$/,'') || name,n);
  };
  const validPoint = p => +p?.lon>120.78 && +p.lon<122.25 && +p?.lat>30.63 && +p.lat<31.91;
  const priced = s => s.price != null && s.price !== '' && Number.isFinite(+s.price) && +s.price >= 0;
  const clock = t => /^(?:[01]\d|2[0-3]):[0-5]\d$/.test(t||'');
  const rows = [];
  let custom = 0;
  for (const [i,p] of r.choices.entries()) {
    const stops = p.stops || [];
    if (!stops.length) continue;
    const auto = /^p\d+$/.test(p.id), author = people.find(u=>'c'+u.id===p.id);
    const label = auto ? '方案 '+(i+1) : '自选 '+(++custom);
    const by = !auto && author ? cut(author.nick,9) : '';
    const votes = people.filter(u=>u.ballot?.includes(p.id)).length;
    const names = new Set(), examples = [];
    for (const s of stops) for (const m of s.matches || []) {
      if (!m?.nick || !members.has(m.nick)) continue;
      names.add(m.nick);
      if (m.why && !['想去','问答选择','收藏过这篇笔记'].includes(m.why) &&
          !examples.some(e=>e.nick===m.nick || e.why===m.why || e.stop===s)) {
        examples.push({nick:m.nick,why:m.why,stop:s});
      }
    }
    const missing = stops.filter(s=>!priced(s)).length;
    const amount = missing ? null : Math.ceil(stops.reduce((n,s)=>n+Number(s.price),0));
    // 仅累加各站之间的直线，不包含到集合点的个人路程，也不替代导航。
    const km = stops.length>1 && stops.every(validPoint) ? stops.slice(1).reduce((total,s,j)=>
      total+Math.hypot((+s.lon-stops[j].lon)*95.1,(+s.lat-stops[j].lat)*111.2),0) : null;
    const locations = new Set(stops.map(s=>s.venue||s.name).filter(Boolean));
    const event = stops.find(s=>s.venue&&clock(s.time));
    const dinner = stops.some(s=>s.slot==='晚餐');
    const full = dinner && stops.some(s=>!['晚餐','午餐'].includes(s.slot));
    const first = short(stops[0]), last = short(stops.at(-1));
    const title = first && last && first!==last ? first+' → '+last : first||cut(p.title,18)||label;
    rows.push({p,i,label,by,votes,names,examples,missing,amount,km,locations,event,full,title,stops});
  }
  if (rows.length<2) return '';
  const anyVotes = rows.some(v=>v.votes);
  const canCompare = rows.every(v=>v.km!==null && v.km>=.05);
  const sorted = [...rows].sort((a,b)=>b.votes-a.votes || b.names.size-a.names.size ||
    +b.full- +a.full || a.missing-b.missing || (canCompare ? a.km-b.km : 0) || a.i-b.i);
  const best = sorted[0], tied = anyVotes && best.votes===sorted[1].votes;
  const shortest = canCompare ? rows.find(v=>rows.every(w=>w===v || w.km-v.km>=.15)) : null;
  const kmText = v=>v.km<1 ? Math.round(v.km*100)*10+' 米' : v.km.toFixed(1)+' 公里';
  const compact = v=>v.locations.size>0 && rows.every(w=>v===w || v.locations.size<w.locations.size);
  const lead = [];
  if (anyVotes) lead.push(tied ? '并列 '+best.votes+' 票' : '已有 '+best.votes+' 人支持');
  const [x,y] = best.examples;
  if (x && y) lead.push(cut(x.nick,6)+' 提到的'+cut(x.why,6)+'和 '+cut(y.nick,6)+' 喜欢的'+cut(y.why,6)+'都能安排上');
  else if (best.event) lead.push(best.event.time+' 在'+short(best.event,10)+'看'+cut(best.event.name,11));
  else if (x) lead.push(cut(x.nick,8)+' 对'+cut(x.why,8)+'感兴趣，可以去'+short(x.stop,10));
  else if (best===shortest) lead.push('几站之间的直线距离合计约 '+kmText(best)+'，是这几条里最短的');
  else if (best.names.size) lead.push('这条路线里有 '+best.names.size+' 位成员感兴趣的去处');
  else if (compact(best)) lead.push(best.locations.size===1?'只去'+short(best.stops[0],12)+'一处，省去转场':'全程只去 '+best.locations.size+' 处，换地方最少');
  else if (best.full) lead.push(best.stops[0].slot==='晚餐' ? '先在'+short(best.stops[0])+'吃晚饭，再去'+short(best.stops[1]) :
    '先去'+short(best.stops[0])+'，晚餐安排在'+short(best.stops.find(s=>s.slot==='晚餐')));
  else lead.push((clock(best.p.meet)?best.p.meet+' ':'')+'在'+short(best.stops[0],13)+'集合'+(best.stops.length>1?'，再去'+short(best.stops[1],12):''));
  const buttons = rows.map(v=>{
    const labels = [];
    if (v.amount!==null) labels.push('人均约 ¥'+v.amount);
    else labels.push(v.missing+' 站待询价');
    if (v.names.size) {
      const nicknames = [...v.names].join('、');
      labels.push(nicknames.length<=11&&v.names.size<=2 ? '符合 '+nicknames+' 的偏好' : '符合 '+v.names.size+' 人偏好');
    } else if (v.event) labels.push(v.event.time+' 活动');
    else if (v===shortest) labels.push('转场直线约 '+kmText(v));
    else if (v.locations.size) labels.push(v.locations.size===1?'一处停留':v.locations.size+' 个地点');
    const header = [v.label,v.by,anyVotes?v.votes+' 票':clock(v.p.meet)?v.p.meet+' 集合':''].filter(Boolean).join(' · ');
    const html='<small>'+esc(header)+'</small><b>'+esc(v.title)+'</b><span>'+labels.map(k=>'<em>'+esc(k)+'</em>').join('')+'</span>';
    return ctl('focusPlan',html,'compareOpt'+(v===best?' best':''),v.p.id);
  });
  return '<section class="paper advice" aria-label="路线比较"><p class="adviceLead"><strong>先看'+esc(best.label)+'</strong>，'+esc(lead.join('，'))+'。</p><div class="compareRow">'+buttons.join('')+'</div></section>';
}
