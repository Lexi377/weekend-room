// All displayed cards come from the active room's current search only.
const pendingLookups=new Set();
function kickSearch(){
 if(!r?.search||r.final)return;
 const s=r.search,code=r.code;
 for(const [channel,a] of Object.entries(s.status)){
  const k=s.id+channel;if(a.state!=='pending'||pendingLookups.has(k))continue;
  if(s.by!==r.me&&Date.now()-s.at<9000)continue;
  pendingLookups.add(k);
  fetch(BASE+'/api/find',{method:'POST',headers:{'Content-Type':'application/json'},credentials:'omit',body:JSON.stringify({key:localKey,code,id:s.id,channel}),signal:AbortSignal.timeout(102000)}).then(async v=>{if(!v.ok&&v.status!==409)throw Error();await v.json()}).catch(()=>{if(r?.search?.id===s.id)setStatus('正在重新连接查询服务',true)}).finally(()=>{pendingLookups.delete(k);if(r?.code===code)refresh()})
 }
}
const pinIcon='<svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" aria-hidden="true"><path d="M19 10c0 4-7 11-7 11S5 14 5 10a7 7 0 1 1 14 0Z"/><circle cx="12" cy="10" r="2.4"/></svg>';
const printTime=t=>new Date(t).toLocaleTimeString('zh-CN',{hour:'2-digit',minute:'2-digit',second:'2-digit',timeZone:'Asia/Shanghai'});
const shopBy=n=>r.live?.find(x=>x.source==='meituan'&&normalName(x.name)===normalName(n))||r.live?.find(x=>normalName(x.name)===normalName(n));
function badgeLabel(key){return ({amap:'高德',meituan:'美团',xhs:'小红书',member:'组员添加'})[key]||'本轮推荐'}
function progress(){
 const s=r.search;if(!s)return '';
 const results=Object.entries(s.status),busy=results.some(([,x])=>['pending','busy'].includes(x.state));
 return '<section class="paper fresh"><div class="line"><h2>'+(busy?'正在查这一轮的推荐':'本轮搜索')+'</h2><span class="sub">'+printTime(s.at)+' 发起</span></div><div class="providers">'+results.map(([k,x])=>'<div class="sourceLabel '+k+'"><b>'+badgeLabel(k)+'</b><span class="state '+x.state+'">'+(x.state==='done'?x.count+(k==='xhs'?' 篇笔记':' 个地点'):x.state==='error'?'未查到':'查询中…')+'</span></div>').join('')+'</div>'+
 results.filter(([,x])=>x.state==='error').map(([k,x])=>'<div class="offlineText line"><span>'+badgeLabel(k)+' · '+esc(x.message)+'</span>'+(!busy&&isHost()&&!r.final?ctl('retrySource','重试'+badgeLabel(k),'mini',k):'')+'</div>').join('')+
 (isHost()&&!r.final?'<form class="hunt" id="searchForm"><input maxlength="36" aria-label="补充本轮搜索关键词" name="focus" placeholder="'+(r.area?'换个关键词，比如密室、爵士乐、云南菜':'比如新天地、看展、手工或滨江')+'" value="'+esc(r.focus)+'"><button class="light">重新搜索</button></form>':'')+'</section>'
}
function isHunting(){return r.search&&Object.values(r.search.status).some(x=>['pending','busy'].includes(x.state))}
function thumb(x,big=false){
 const name=x?.name||'',show=x.image&&/^https:\/\//.test(x.image);
 const second=x.backupImage&&x.backupImage!==x.image&&/^https:\/\//.test(x.backupImage);
 const credit=x.source==='meituan'&&x.imageSource==='amap'?'高德图':'';
 return '<span class="thumb '+(big?'large':'')+' '+(x.source==='meituan'?'mtphoto':'amphoto')+'"><span>'+esc((x.category||x.type||'上海').slice(0,4))+'</span>'+(show?'<img loading="lazy" referrerpolicy="no-referrer" alt="'+esc(name)+'" src="'+esc(x.image)+'"'+(second?' data-backup="'+esc(x.backupImage)+'"':'')+'>'+(credit?'<i>'+credit+'</i>':''):'')+'</span>'
}
document.addEventListener('error',e=>{
 const img=e.target;if(!(img instanceof HTMLImageElement)||!img.closest('.thumb'))return;
 const frame=img.parentElement;
 if(img.dataset.backup){img.src=img.dataset.backup;delete img.dataset.backup;frame.querySelector('i')?.remove();if(frame.classList.contains('mtphoto')&&/\.(amap|autonavi)\.com\//i.test(img.src))frame.insertAdjacentHTML('beforeend','<i>高德图</i>');return}
 if(frame.classList.contains('noteImage'))frame.remove();
 else {img.remove();frame.querySelector('i')?.remove()}
},true);
function likeBtn(target){
 const people=r.people.filter(p=>p.likes?.includes(target)),yes=mine()?.likes?.includes(target);
 return r.final?'':ctl('like',(yes?'♥ 想去':'♡ 想去')+(people.length?' · '+people.length:''),'mini love '+(yes?'active':''),target)
}
function mtDest(x){
 const actual=x.source==='meituan'&&x.url?x:shopBy(x.name);
 return actual?.source==='meituan'&&actual.url?link(actual.url,'meit','美团门店'):mt(x.name);
}
function stopMeta(x){return [x.price!=null?(x.price===0?'免费':(x.priceSource==='member'?'票价':'人均')+' ¥'+Number(x.price)):null,x.rating?'评分 '+x.rating:null,x.hours?'营业 '+x.hours:null].filter(Boolean).map(esc).join('　')}
function shopCard(x,allowPick=true){
 const href=x.url||'https://uri.amap.com/search?keyword='+enc(x.name)+'&city=上海';
 return '<article class="placeCard">'+external(href,thumb(x)+'<span class="where"><small>'+esc(badgeLabel(x.source))+' · '+esc(x.area)+' · '+esc(x.category||'探店')+'</small><b>'+esc(x.name)+'</b><span>'+stopMeta(x)+'</span></span>','placeInfo')+'<div class="compact">'+likeBtn(x.name)+(allowPick&&r.area&&!r.final?ctl('toCustom','放入自定义','mini',x.name):'')+ (x.source==='amap'?mt(x.name):map(x.name))+'</div></article>'
}
function noteCard(n){
 return '<article class="noteCard">'+external(n.url,(n.image?'<span class="thumb noteImage"><img loading="lazy" referrerpolicy="no-referrer" src="'+esc(n.image)+'" alt=""></span>':'')+'<small><span class="redlogo">小红书</span>本轮笔记</small><b>'+esc(n.title)+'</b>','noteTitle')+'<div class="line">'+likeBtn(n.url)+external('https://www.xiaohongshu.com/search_result?keyword='+enc(n.title),'搜同标题','backup')+'</div></article>'
}
function notesPanel(){
 const ns=r.notes||[],state=r.search?.status?.xhs;
 if(!ns.length){
  return !r.area&&state?.state==='error'?'<section id="notebook" class="paper"><div class="line panelTitle"><h2>小红书 · 商圈攻略</h2>'+(isHost()&&!isHunting()?ctl('retrySource','重试小红书','mini','xhs'):'')+'</div><p class="sub">'+esc(state.message||'本轮暂未找到笔记')+'</p><div class="compact">'+(r.areas||[]).slice(0,4).map(z=>red(z.name+' 周末攻略',z.name+' 攻略')).join('')+'</div></section>':''
 }
 const title=r.area?'附近怎么玩':'小红书 · 商圈攻略';
 return '<section id="notebook" class="paper"><div class="line panelTitle"><h2>'+title+'</h2>'+red((areaNames(r.area).join(' ')||'上海周末')+' '+r.date,'搜更多')+'</div>'+(!r.area?'<p class="sub panelTitle">本轮真实笔记，可参考街区氛围和玩法。日期限定活动请另外核对场次。</p>':'')+'<div class="noteGrid">'+ns.slice(0,3).map(noteCard).join('')+'</div>'+(ns.length>3?'<details id="notesMore" class="sep"><summary>另外 '+(ns.length-3)+' 篇小红书笔记</summary><div class="noteGrid space">'+ns.slice(3).map(noteCard).join('')+'</div></details>':'')+'</section>'
}
function firstStageMeituan(){
 const rows=(r.live||[]).filter(x=>x.source==='meituan');
 const state=r.search?.status?.meituan;
 if(!rows.length){
  return state?.state==='error'?'<section id="meituanIdeas" class="paper"><div class="line panelTitle"><h2>美团 · 商圈参考</h2>'+(isHost()&&!isHunting()?ctl('retrySource','重试美团','mini','meituan'):'')+'</div><p class="sub">'+esc(state.message||'这轮没有找到门店')+'</p><div class="compact">'+(r.areas||[]).slice(0,4).map(z=>mt(z.name)).join('')+'</div></section>':''
 }
 const picked=[],seen=new Set();
 for(const z of r.areas||[]){
  const matched=rows.filter(x=>x.area===z.name).sort((a,b)=>Number(!!b.image)-Number(!!a.image)||(+b.rating||0)-(+a.rating||0));
  if(matched[0]){picked.push(matched[0]);seen.add(matched[0].name)}
  if(picked.length===4)break
 }
 for(const x of rows)if(picked.length<4&&!seen.has(x.name)){picked.push(x);seen.add(x.name)}
 const rest=rows.filter(x=>!seen.has(x.name));
 return '<section id="meituanIdeas" class="paper"><div class="line panelTitle"><h2>美团 · 本轮商圈里的店</h2><span class="sub">'+rows.length+' 家</span></div><p class="sub panelTitle">这些店用于参考各个商圈的可玩性。商圈选好后再重新搜索具体行程。</p><div class="shopGrid">'+picked.map(x=>shopCard(x,false)).join('')+'</div>'+(rest.length?'<details id="mtIdeasMore" class="sep"><summary>查看其余 '+rest.length+' 家门店</summary><div class="shopGrid space">'+rest.map(x=>shopCard(x,false)).join('')+'</div></details>':'')+'</section>'
}
function shopsPanel(){
 const list=[...(r.live||[])].sort((a,b)=>(+(b.source==='meituan')-+(a.source==='meituan'))||Number(!!b.image)-Number(!!a.image)||((+b.rating||0)-(+a.rating||0)));
 if(!list.length)return '';
 const types=[['all','全部'],['meituan','美团'],['food','餐饮'],['activity','玩乐'],['mall','商场']];
 return '<details id="more" class="paper"><summary>全部候选店铺与活动 · '+list.length+'</summary><div class="space compact filters">'+types.map(([k,t])=>ctl('filter',t,'mini '+(k===liveFilter?'on':''),k)).join('')+'</div><div class="shopGrid space" id="shopGrid">'+list.map(x=>'<div data-cat="'+esc(x.kind)+'" data-source="'+esc(x.source)+'" '+(liveFilter==='all'||x.kind===liveFilter||x.source===liveFilter?'':'hidden')+'>'+shopCard(x)+'</div>').join('')+'</div><p id="noneHere" class="space sub" hidden>本轮没有这一类结果，换个关键词试试。</p></details>'
}
let liveFilter='all';
function highlights(){
 const top=r.live?.filter(x=>x.source==='meituan').sort((a,b)=>Number(!!b.image)-Number(!!a.image)||(+b.rating||0)-(+a.rating||0)).slice(0,4)||[];
 return top.length?'<section class="paper"><div class="line panelTitle"><h2>美团小团找到了这些店</h2><span class="sub">点店名看详情</span></div><div class="shopGrid">'+top.map(x=>shopCard(x)).join('')+'</div></section>':''
}
function sceneSteps(){
 const phase=r.final?2:r.area?1:0;
 return '<div class="steps" aria-label="行程进度">'+['选商圈','挑路线','定行程'].map((t,i)=>'<span class="'+(phase===i?'here':phase>i?'past':'')+'">'+t+'</span>').join('')+'</div>'
}
function outfit(){
 const p=r.choices.find(x=>x.id===r.final),s=p?.stops.map(x=>x.type+x.name).join(' ')||'';
 const a=wx[r.date],wet=a&&(a.rain>=40||a.code>=50);
 return [(wet?'有雨，带伞和防滑鞋':a?.min<10?'早晚冷，带厚外套':a?.max>=29?'穿透气短袖，记得防晒':'带件可穿脱的外套'),wet&&a?.min<10?'内搭保暖针织':'',/音乐剧|剧院|演出/.test(s)?'进剧场穿件轻便开衫':/运动|球场|攀岩/.test(s)?'运动时换弹力长裤和训练鞋':/滨江|外滩|公园|散步|逛街|夜景/.test(s)?'沿江走路选防风外层和软底鞋':'室内外切换时叠穿更方便'].filter(Boolean).join('，')+'。'
}
function liveEvents(){
 const week=r.week,loading=week?.state==='search'&&Date.now()-week.at<86000;
 const notes=week?.results?.length?week.results:(r.notes||[]).filter(n=>/市集|音乐节|展览|演出|现场|话剧|音乐剧|活动|节日|周末|看展|艺术节|快闪/.test(n.title)).slice(0,3);
 return '<div class="eventAsk">'+ctl('weekly',loading?'正在查小红书…':'搜索当天活动','light')+'</div>'+notes.map(n=>'<article class="calendar">'+external(n.url,esc(n.title),'eventTitle')+'<p class="sub">小红书活动线索 · 请确认日期与余票</p></article>').join('')+(!notes.length?'<p class="sub">'+esc(loading?'正在搜索演出、展览和市集…':week?.state==='search'?'小红书暂时未连接，请重试。':week?.message||'输入活动名称和时间，大家选好后就能一起安排行程。')+'</p>':'')
}
function whereFields(obj){
 return '<input type="hidden" name="lon" value="'+esc(obj?.lon)+'"><input type="hidden" name="lat" value="'+esc(obj?.lat)+'"><div class="pinAction">'+ctl('originMap',pinIcon+'高德选点 / 定位','mapCTA')+'<span class="sub pointState">'+(obj?.lon?'已定位':'输入名称或点地图')+'</span></div>'
}
function mapPick(){
 const formId='prefForm',n='origin',f=$(formId),code=r.code;
 const fields=f.elements;
 window.openOriginMap({origin:fields[n].value,lon:fields.lon.value||null,lat:fields.lat.value||null,onChoose(p){
  if(!r||r.code!==code||!$(formId))return;
  const form=$(formId),x=form.elements;x[n].value=p.name;
  x.lon.value=p.lon;x.lat.value=p.lat;form.dataset.dirty='yes';editing.add('prefEdit');
  form.querySelector('.pointState').textContent='已定位 · '+p.name;toast('地图位置已填入')
 }})
}
function customPick(n){
 const x=shopBy(n);if(!x||!$('customForm'))return;
 const f=$('customForm'),h=x.kind==='food'?['晚餐','午餐']:['下午','晚上','上午'];
 const avail=h.filter(k=>f.elements['n'+k]);
 const target=avail.find(k=>!f.elements['n'+k].value);
 $('custom').open=true;$('custom').scrollIntoView({behavior:'smooth',block:'center'});
 if(!target){toast('该类时段已有地点，可在自定义路线中修改');return}
 f.elements['n'+target].value=x.name;f.elements['b'+target].value=x.price??'';f.dataset.dirty='yes';toast('已放进'+target+'，提交后才会分享')
}

function voteReview(lines){
 const ballots=r.people.filter(p=>p.ballot?.length);
 if(!lines.length||!ballots.length)return '';
 const score=p=>{
  const loved=r.people.filter(m=>p.stops.some(s=>m.likes?.includes(s.name)||(s.noteUrl&&m.likes?.includes(s.noteUrl)))).length;
  const ask=r.people.filter(m=>m.answer&&p.stops.some(s=>(s.name+s.type).includes(m.answer))).length;
  return {...p,loved,ask,missing:p.stops.some(s=>s.budget==null)}
 };
 const order=lines.map(score).sort((a,b)=>b.n-a.n||b.loved+b.ask-a.loved-a.ask||Number(a.missing)-Number(b.missing)||a.cost-b.cost);
 const top=order[0],other=order[1],tie=other&&top.n===other.n;
 const intro=ballots.length<r.cap?'目前领先':'建议优先选';
 const support=ballots.filter(p=>p.ballot.includes(top.id)).map(p=>p.nick).join('、');
 const extra=order.filter(x=>x.id.startsWith('c')&&x.id!==top.id&&x.n>0).slice(0,2).map(x=>x.title+'有 '+x.n+' 票，想保留的地点是'+x.stops.map(y=>y.name).join('、')+'。').join('');
 const why=tie?(top.loved+top.ask>other.loved+other.ask?'票数相同，这条路线更符合大家点过的「想去」和问答选择。':!top.missing&&!other.missing&&top.cost<other.cost?'票数相同，这条路线预留费用更低。':'有路线并列，大家可以再比较地点和回程。'):'';
 const text=support+' 支持这条路线。'+why+(top.loved?top.loved+' 人标记过其中的店或笔记。':'')+(top.missing?'部分费用未填写。':'人均预留 ¥'+top.cost+'。')+extra;
 return '<div class="space screenNote"><b>'+intro+'「'+esc(top.label)+'」</b><p>'+esc(text)+'</p></div>'
}
