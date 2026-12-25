// Only the public destination or a public station can leave this module.
// The estimates below reserve time for planning, not live AMap journey times.
const minuteOf=t=>clock(t)?Number(t.slice(0,2))*60+Number(t.slice(3)):null;
const atMinute=n=>String(Math.floor(n/60)).padStart(2,'0')+':'+String(n%60).padStart(2,'0');
function zoneOrigin(r,area=r.area){
 const name=areaNames(area)[0];
 return spot(districtNamed(name))||spot((r.areas||[]).find(a=>a.name===name))||(r.area===area?spot(r.anchor):null)||resolveHere(name);
}
function approachMinutes(p,place){
 if(!spot(p)||!spot(place))return 35;
 const km=dist(p,place);
 if(km<.15)return 5;
 const walk=km*17+4;
 return Math.ceil(p.mode==='walking'?walk:Math.min(walk,p.mode==='driving'?14+km*3:20+km*3.3));
}
function firstArrival(ps,place){
 return Math.ceil(Math.max(...ps.map(p=>minuteOf(p.from)+approachMinutes(p,place)))/5)*5;
}
function commonStart(ps,anchor){
 const n=firstArrival(ps,anchor),end=Math.min(...ps.map(p=>minuteOf(p.until)));
 return n<end?atMinute(n):'';
}
function withMeeting(r,p){
 const s=p.stops?.[0];
 if(!s)return p;
 const name=s.venue||s.name,meeting={...spot(s),name};
 const base=minuteOf(r.meet)||0, show=minuteOf(s.time);
 const slot=({上午:480,午餐:675,下午:780,晚餐:1020,晚上:1110})[s.slot]||0;
 const ready=r.autoMeet&&prefs(r).length?firstArrival(prefs(r),spot(s)||r.anchor):base;
 const start=minuteOf(p.startAt)??show??Math.max(slot,base,ready);
 // A performance starts at the advertised time. The rendezvous can precede it.
 const minute=show!=null?Math.min(show,Math.max(ready,base,show-15)):start;
 return {...p,meet:atMinute(minute),meeting,point:name};
}
function companionHints(r,me,choices){
 if(!r.area||!choices.length||r.phase==='areas')return [];
 const users=r.people.filter(u=>u.pref?.mode==='transit'&&spot(u.pref));
 if(users.length<2||!users.some(u=>u.id===me))return [];
 // Compare only public metro stations. Do not expose the centroid, origins or
 // private travel legs, and keep the suggested group consistent for all viewers.
 const candidates=[];
 for(const s of METRO.stations){
  const near=users.map(u=>({u,d:dist(u.pref,s)})).filter(a=>a.d<=1.05);
  if(near.length>1)candidates.push({s,near});
 }
 const grouped=new Map();
 for(const plan of choices){
  if(r.final&&plan.id!==r.final)continue;
  const to=spot(plan.meeting)||resolveHere(plan.point)||resolveHere(plan.stops[0]?.area)||zoneOrigin(r);
  const meet=minuteOf(plan.meet);
  if(!to||meet==null)continue;
  const groups=[];
  for(const {s,near} of candidates){
   const onward=dist(s,to);
   if(onward<1.8)continue;
   const fits=near.filter(({u,d})=>{
    const p=u.pref, direct=dist(p,to);
    return direct>=1.5&&d+onward-direct<=1.15&&minuteOf(p.until)>meet&&
      minuteOf(p.from)+Math.ceil(d*17+14+3.15*onward)<=meet;
   }).sort((a,b)=>a.d-b.d);
   if(fits.length<2)continue;
   const group=[];
   for(const a of fits)if(group.every(b=>dist(a.u.pref,b.u.pref)<=1.5))group.push(a);
   if(group.length>1)groups.push({s,group,score:group.at(-1).d+group.reduce((n,a)=>n+a.d,0)/group.length});
  }
  groups.sort((a,b)=>b.group.length-a.group.length||a.score-b.score);
  const taken=new Set();
  for(const {s,group} of groups){
   const members=group.filter(a=>!taken.has(a.u.id));
   if(members.length<2)continue;
   members.forEach(a=>taken.add(a.u.id));
   if(!taken.has(me))continue;
   const ids=members.map(a=>a.u.id),key=JSON.stringify([s.lon,s.lat,...ids]);
   if(!grouped.has(key))grouped.set(key,{names:r.people.filter(u=>ids.includes(u.id)).map(u=>u.nick),station:{name:s.name,lon:s.lon,lat:s.lat},planIds:[]});
   grouped.get(key).planIds.push(plan.id);break;
  }
 }
 return [...grouped.values()];
}
