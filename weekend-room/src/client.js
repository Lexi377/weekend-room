'use strict';
const WEBSITE='https://sh-weekend-yue.unitedcatkin4.chatgpt.site';
const BASE=location.protocol==='file:'||location.origin==='null'?WEBSITE:location.origin;
const $=id=>document.getElementById(id), app=$('app'),esc=s=>String(s??'').replace(/[&<>"']/g,t=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[t]));
const enc=encodeURIComponent;
const memory={};function set(k,v){memory[k]=v;try{localStorage.setItem('zhoumoyue-v2:'+k,JSON.stringify(v))}catch{}}
function get(k,f){try{return JSON.parse(localStorage.getItem('zhoumoyue-v2:'+k))??memory[k]??f}catch{return memory[k]??f}}
const localKey=get('device','')||Array.from(crypto.getRandomValues(new Uint8Array(32)),n=>n.toString(16).padStart(2,'0')).join('');set('device',localKey);
let r=null,showChat=false,timer,waiting=false,polling=false,epoch=0,editing=new Set(),wx={},pendingWeather='',draftVotes=null,atHome=true;
const dbkey=()=>get('recent',[]),isHost=()=>r&&r.host===r.me,mine=()=>r?.people.find(x=>x.id===r.me);
const ymd=()=>new Date(Date.now()+28800000).toISOString().slice(0,10);
function weekend(){const d=new Date(ymd());d.setUTCDate(d.getUTCDate()+((6-d.getUTCDay()+7)%7));return d.toISOString().slice(0,10)}
const weekday=d=>Number(d.slice(5,7))+' 月 '+Number(d.slice(8))+' 日 周'+'日一二三四五六'[new Date(d).getUTCDay()];
function toast(s,err=false){clearTimeout(timer);$('toast').className=err?'error':'';$('toast').textContent=s;timer=setTimeout(()=>$('toast').textContent='',err?5500:3100)}
function setStatus(s,off=false){if($('status')){$('status').textContent=s;$('status').className=off?'off':''}}
function parseCode(s){s=(s||'').trim();return (s.match(/(?:join|room)=([a-z\d-]+)/i)?.[1]||s).trim().replace(/[\s-]/g,'').toUpperCase()}
function remember(){const list=dbkey().filter(u=>u.code!==r.code);list.unshift({code:r.code,date:r.date,nick:mine().nick,name:r.name});set('recent',list.slice(0,24));set('nick',mine().nick)}
function forget(code){set('recent',dbkey().filter(u=>u.code!==code))}
async function api(d){
 const c=new AbortController(),t=setTimeout(()=>c.abort(),15500);let q;
 try{q=await fetch(BASE+'/api/room',{method:'POST',credentials:'omit',headers:{'Content-Type':'application/json'},body:JSON.stringify({...d,key:localKey}),signal:c.signal})}
 catch{throw Error('暂时连不上房间服务，请检查网络或打开在线版。')}finally{clearTimeout(t)}
 let data;try{data=await q.json()}catch{throw Error('房间服务没有响应，请稍后再试')};if(!q.ok)throw Object.assign(Error(data.error||'操作未完成'),{status:q.status});return data
}
function put(data,force=false){if(data.same)return;const change=!r||r.code!==data.code;if(!change&&data.rev<r.rev)return;const reset=change||r.phase!==data.phase||r.date!==data.date;
 if(change||r.round!==data.round)draftVotes=null;
 if(change||data.date!==r?.date)delete wx[data.date];
 if(change||r.search?.id!==data.search?.id)liveFilter='all';r=data;atHome=false;remember();if(change){showChat=false;setHash('room='+r.code)}if(reset)editing.clear();
 render(!reset&&!force);kickSearch();if(reset)window.scrollTo(0,0);loadWeather()
}
function setHash(v){try{history.replaceState(null,'',location.pathname+location.search+(v?'#'+v:''))}catch{try{location.hash=v}catch{}}}
async function refresh(){
 if(waiting||polling||!r||document.hidden)return;
 const prev=epoch,room=r.code;polling=true;
 try{const d=await api({act:'read',code:room,rev:r.rev});if(epoch!==prev||r?.code!==room||waiting)return;
 if(!d.same)put(d);else {kickSearch();if(r.week?.state==='search'&&Date.now()-r.week.at>86000&&Date.now()-r.week.at<92000)render()}setStatus('已同步')}
 catch(e){if(epoch!==prev||!r)return;if(e.status===404||e.status===403){forget(room);home();toast(e.message,true)}else setStatus('连接中断，正在重试',true)}
 finally{polling=false}
}
async function act(a,d={},note='',btn){
 if(waiting)return;waiting=true;const job=++epoch;
 const cap=btn?.textContent;if(btn){btn.disabled=true;btn.textContent='正在保存…'}setStatus('正在同步…');
 try{const data=await api({code:r?.code,round:r?.round,editDate:r?.date,...d,act:a});if(job!==epoch)return;
 if(data.closed){forget(r.code);home();toast('房间已解散');return}
 if(a==='vote'||a==='refine')draftVotes=null;
 if(a==='refine'&&$('word-'+d.id))delete $('word-'+d.id).dataset.dirty;
 if(a==='chat'&&$('chatText'))$('chatText').value='';
 if(a==='pref'){editing.delete('prefEdit');if($('prefEdit'))$('prefEdit').open=false}
 if(['event','custom','ask'].includes(a)){editing.delete(a);if($(a))$(a).open=false}
 const was=r?.phase;
 put(data,['join','create','read'].includes(a));
 if(a==='apply'&&!data.choices.some(p=>p.id.startsWith('p')))toast('这轮地点仍无法组合成路线，请检查出行条件或更换关键词。',true);else if(note)toast(note);if(a==='chat')$('chatText')?.focus({preventScroll:true});
 if(a==='custom')$('plan-c'+r.me)?.scrollIntoView({block:'start',behavior:'smooth'});
 if(a==='pref'&&was===r.phase)document.querySelector('.upNext')?.scrollIntoView({block:'start',behavior:'smooth'})
 }catch(e){if(job===epoch){if(a==='read'&&e.status===404){forget(d.code);home()}toast(e.message,true);setStatus(e.status?'未保存，请重试':'连接中断，正在重试',true);if(e.status===409)setTimeout(refresh,80)}}
 finally{waiting=false;if(btn&&btn.isConnected){btn.disabled=false;btn.textContent=cap}}
}
const brand='<button type="button" class="brand" data-do="home"><svg viewBox="0 0 40 40" fill="none"><rect x="2" y="5" width="36" height="33" rx="10" fill="#175c45"/><path d="M12 3v7m16-7v7" stroke="#175c45" stroke-width="4.2" stroke-linecap="round"/><path d="M12 21q8 12 16 0" stroke="#ffda83" stroke-width="3" stroke-linecap="round"/><circle cx="13" cy="16" r="1.8" fill="white"/><circle cx="27" cy="16" r="1.8" fill="white"/></svg>周末有约</button>';
const ctl=(k,t,cls='light',v='')=>'<button type="button" class="'+cls+'" data-do="'+k+'" data-v="'+esc(v)+'">'+t+'</button>';
function nav(){return '<nav class="nav">'+brand+(r?'<div class="inline"><span id="status">已同步</span>'+ctl('home','我的房间','flat')+'</div>':'<span class="place"><svg width="17" height="20" viewBox="0 0 20 22" fill="none" stroke="currentColor" stroke-width="1.7"><path d="M17 9c0 5-7 11-7 11S3 14 3 9a7 7 0 1114 0Z"/><circle cx="10" cy="9" r="2.2"/></svg>上海 · 多人出行</span>')+'</nav>'}
function external(url,text,cls=''){return '<a target="_blank" rel="noreferrer noopener" class="'+cls+'" href="'+esc(url)+'">'+text+'</a>'}
const footer=()=>'<footer class="foot line"><span>仅凭邀请码进房，请只发给同行的人。</span>'+external(WEBSITE,'打开在线版')+'</footer>';
const dateCap=(d,n)=>'<div class="grid"><label>出游日期<input type="date" min="'+ymd()+'" name="date" value="'+d+'" required></label><label>人数（含自己）<input name="cap" type="number" min="2" max="12" value="'+n+'" inputmode="numeric" required></label></div>';
let chosen='create';
function home(mode='create',code='',keepHash=false){
 const nick=$('nick')?.value||get('nick','');r=null;epoch++;chosen=mode;atHome=true;showChat=false;draftVotes=null;
 if(!keepHash)setHash('');const create=mode==='create';
 app.innerHTML=nav()+'<section class="hero">'+cityPoster()+'<div class="paper entry"><div class="startHeading"><b>这次和谁去？</b><small>用昵称就能开始</small></div><div class="tabs">'+ctl('newTab','创建房间',create?'on':'')+ctl('joinTab','加入房间',create?'':'on')+'</div><form class="stack" id="entry" autocomplete="off"><label>你的昵称<input name="nick" id="nick" placeholder="朋友们怎么称呼你？" required maxlength="20" value="'+esc(nick)+'"></label>'+(create?'<label>房间名<input name="name" maxlength="40" placeholder="比如，周日一起出去玩"></label>'+dateCap(weekend(),3)+nearDates():'<label>房间邀请码<input name="code" required id="joinCode" value="'+esc(code)+'" placeholder="粘贴 12 位邀请码或邀请链接" autocapitalize="characters"></label>')+'<button class="full">'+(create?'创建房间　→':'加入房间　→')+'</button><p class="sub entry-hint">'+(create?'建好后，把邀请链接发到群里就好。':'粘贴朋友发来的链接或邀请码。')+'</p></form></div></section>'+
 (dbkey().length?'<h2 class="panelTitle">最近的房间</h2><div class="history">'+dbkey().map(x=>ctl('restore','<span>'+esc(x.name)+'<br><small>'+esc(x.nick)+' · '+esc(weekday(x.date))+'</small></span><span>进入</span>','',x.code)).join('')+'</div>':'')+footer()+
 '<details class="space"><summary class="sub">关于房间和数据</summary><p class="sub space">不需要注册。浏览器在本机保存你的房间身份，换设备或清空浏览器数据后无法直接恢复房主权限。房主可主动解散房间，连续 45 天没有更新的房间会失效。请用公共地点作起点，避免填写住宅门牌和联系方式。提交后，本轮会向高德、美团、小红书查询上海出游信息。定位与路线请求用到的坐标会发给高德，其他成员看不到你的精确起点。美团接收商圈、兴趣类别、时间和预算，小红书只接收搜索词。场次、交通和价格以平台当日信息为准。</p></details>';window.scrollTo(0,0)
}
function link(url,style,txt){return external(url,'<span class="badge '+style+'">'+({xhs:'书',meit:'美',am:'高'}[style])+'</span>'+esc(txt),'link')}
const red=(s,t='小红书')=>link('https://www.xiaohongshu.com/search_result?keyword='+enc('上海 '+s),'xhs',t);
const mt=s=>link('https://www.meituan.com/s/'+enc('上海 '+s)+'/','meit','美团搜索');
const map=s=>link('https://uri.amap.com/search?keyword='+enc(s)+'&city=上海&view=map&src=weekend','am','高德');
const links=s=>'<div class="compact">'+mtDest({name:s})+red(s,'小红书')+map(s)+'</div>';
const amount=x=>x==null?'费用待查':x===0?'不预留费用':'预留 ¥'+esc(x);
function showEvents(){const date=r.date;
 return '<details id="weekIsland" class="island"><summary>上海近期活动<small>'+esc(weekday(date))+' · '+(r.events.length?r.events.length+' 个已添加':'查场次')+'</small></summary><div class="in">'+
 r.events.map(e=>'<article class="calendar"><b>'+esc(e.name)+'</b><p class="sub">'+esc(e.venue)+'<br>'+esc(e.time||'开放时间请看馆方公告')+'</p>'+(e.note?'<p class="sub">'+esc(e.note)+'</p>':'')+'<div class="space compact">'+(e.url?external(e.url,e.by?'活动链接':'查官方排期','link'):'')+red(e.name,'看攻略')+'</div>'+(e.by?'<p class="sub">'+esc(e.by)+' 添加 · '+amount(e.price)+'</p>':'')+(e.by&&(e.by===mine().nick||isHost())?ctl('delEvent','移除','mini',e.id):'')+'</article>').join('')+
 liveEvents()+'<div class="space compact">'+red(date+' 周末 音乐剧 展览 市集','搜当天活动')+external('https://shanghai.douban.com/events/future-all','豆瓣同城','link')+'</div>'+
 (r.final?'':'<details class="sep" id="event"><summary>添加想去的活动</summary><form class="stack" id="eventForm"><label>剧名或活动名<input name="name" maxlength="66" required></label><label>举办地点<input name="venue" maxlength="66" required></label><label>开始时间<input name="time" type="time" required></label><label>活动时长（分钟）<input name="duration" type="number" min="15" max="720" value="120" required></label><label>费用（选填）<input name="price" type="number" min="0" placeholder="每人预留金额"></label><label>活动链接（选填）<input type="url" name="url" placeholder="https://"></label><button>加入活动备选</button></form></details>')+'</div></details>'
}
function weatherView(){
 const a=wx[r.date];const no=!a||a.far||a.unavailable;const kind=no?'':a.label?a.label:a.code===0?'晴':a.code<=3?'多云':a.code<50?'雾':a.code>=95?'雷雨':a.code>=71&&a.code<80?'有雪':'有雨';
 const short=no?(!a?'查询中…':a.far?'临近出游日再查':'预报暂不可用'):kind+' · '+a.min+'～'+a.max+'℃';
 return '<details class="island" id="weather"><summary>出游天气<small>'+esc(short)+'</small></summary><div class="in"><b>上海 · '+esc(weekday(r.date))+'</b><p class="space">'+esc(short)+'</p><p class="sub">'+(!no&&a.rain!=null?'最高降水概率 '+esc(a.rain)+'%。':'')+esc(outfit())+'</p><p class="space sub">'+(a?.source==='amap'?'高德地图':external('https://open-meteo.com/','Open-Meteo'))+' 天气预报'+(a?.asOf?' · '+esc(a.asOf)+' 备份':'')+'</p><div class="compact space">'+external('https://www.weather.com.cn/weather/101020100.shtml','查看上海天气','link')+'</div></div></details>'
}
async function loadWeather(){
 if(!r||wx[r.date]||pendingWeather===r.date)return;const d=r.date;pendingWeather=d;
 try{const res=await fetch(BASE+'/api/weather',{method:'POST',credentials:'omit',headers:{'Content-Type':'application/json'},body:JSON.stringify({code:r.code,key:localKey}),signal:AbortSignal.timeout(13000)});wx[d]=res.ok?await res.json():{unavailable:true}}
 catch{wx[d]={unavailable:true}}finally{if(pendingWeather===d)pendingWeather=''}
 if(wx[d]?.unavailable||wx[d]?.asOf){
  try{
   const u='https://api.open-meteo.com/v1/forecast?latitude=31.23&longitude=121.47&daily=weather_code,temperature_2m_max,temperature_2m_min,precipitation_probability_max&timezone=Asia%2FShanghai&start_date='+d+'&end_date='+d;
   const q=(await (await fetch(u,{credentials:'omit',signal:AbortSignal.timeout(5800)})).json()).daily;
   if(q?.time[0]===d&&q.temperature_2m_min[0]!=null&&q.weather_code[0]!=null)wx[d]={code:q.weather_code[0],min:Math.round(q.temperature_2m_min[0]),max:Math.round(q.temperature_2m_max[0]),rain:q.precipitation_probability_max[0]}
  }catch{}
 }
 if(r?.date===d&&document.querySelector('.outfit'))document.querySelector('.outfit').textContent=outfit();if(r?.date===d&&$('weather')){const open=$('weather').open;$('weather').outerHTML=weatherView();$('weather').open=open}
}
function setting(){return '<details id="settings" class="paper"><summary>房间设置</summary><form id="settingsForm" class="stack">'+dateCap(r.date,r.cap)+'<p class="sub">改日期会清空原有需求、方案和投票。调整人数会保留记录。</p><button class="light">保存设置</button></form><div class="sep">'+ctl('close','解散房间','flat warn')+'</div></details>'}

function preference(){const p=mine().pref||{},options=Object.keys(POINTS).slice(0,28).map(s=>'<option value="'+esc(s)+'"></option>').join('');
 return '<details class="paper" id="prefEdit" '+(!mine().pref?'open':'')+'><summary>'+(mine().pref?'我的需求 · 已提交':'说说你的周末计划')+'</summary><form class="stack" id="prefForm"><label>出发地点<input list="stations" name="origin" required maxlength="65" value="'+esc(p.origin)+'" placeholder="例如，上海大学地铁站" autocomplete="off"><datalist id="stations">'+options+'</datalist></label>'+whereFields(p)+'<p class="sub priv">你的详细起点和路线只对自己可见。顺路时，会向同行的组员提示昵称和附近的公共地铁站。</p><div class="grid"><label>最早可出发<input type="time" name="from" value="'+esc(p.from||'12:00')+'" required></label><label>最晚要到家<input type="time" name="until" value="'+esc(p.until||'21:30')+'" required></label></div><div class="threeform">'+budgetControl(p)+'<label>出行方式<select name="mode">'+[['transit','地铁 / 公交'],['walking','步行'],['driving','驾车']].map(([k,v])=>'<option value="'+k+'" '+(p.mode===k?'selected':'')+'>'+v+'</option>').join('')+'</select></label><label>游玩节奏<select name="pace">'+[['normal','刚刚好'],['easy','慢慢逛'],['rich','多玩几站']].map(([k,v])=>'<option value="'+k+'" '+(p.pace===k?'selected':'')+'>'+v+'</option>').join('')+'</select></label></div><label>想去哪儿、玩什么、吃什么<textarea rows="3" maxlength="180" name="wishes" placeholder="想看音乐剧，没票就玩桌游，晚饭吃本帮菜。">'+esc(p.wishes)+'</textarea></label><div class="compact tweaks">'+['音乐剧','桌游','手工','逛展','公园散步','本帮菜','咖啡'].map(t=>ctl('tag','＋ '+t,'mini',t)).join('')+'</div><label>忌口或其他限制<input name="diet" maxlength="90" placeholder="例如，不吃辣" value="'+esc(p.diet)+'"></label><div class="line"><button>'+(mine().pref?'更新我的需求':'提交我的需求')+'</button>'+(mine().pref?'<span class="saved">已同步到房间</span>':'')+'</div></form></details>'
}
function areaPick(){
 const n=r.people.filter(x=>x.pref).length,min=Math.max(1,r.cap-2);if(!r.area&&!mine().pref)return '';
 if(r.area&&isHost())return quickArea();
 if(!isHost())return r.area?'':'<p class="paper sub">和大家聊一聊，等房主确定商圈，大家直接在第一站见。</p>';
 return '<section class="paper"><div class="line panelTitle"><h2>'+(r.area?'这次去哪儿':'房主确认商圈')+'</h2>'+(r.area?ctl('back','重新选择商圈','flat'):'')+'</div><form id="areaForm" class="stack"><label>想去哪几个商圈<input id="areaText" name="area" required maxlength="80" value="'+esc(r.area)+'" placeholder="例如，先去人民广场，再去新天地"></label><div class="compact">'+r.areas.slice(0,8).map(z=>ctl('fillArea',esc(z.name),'mini',z.name)).join('')+'</div><p class="sub">'+(n<min?'还有 '+(min-n)+' 人提交需求后可出初稿。':'根据大家的出发时间和路程安排碰面，直接在第一站见。'+(n<r.cap?'后续有人提交，方案会更新。':''))+'</p><button '+(n<min?'disabled':'')+'>'+(r.area?'更新商圈和方案':'确定商圈，搜索行程')+'</button></form></section>'
}
function areaCards(){
 const p=mine().pref;if(!r.search)return '<div class="paper sub">最多还差两人提交时，就会开始搜索。后续每次有人补充需求，推荐会更新。</div>';
 function card(z){
  const votes=r.people.filter(x=>x.areaVotes?.includes(z.name)).length,sel=mine().areaVotes?.includes(z.name);
  const loc={...z,name:z.anchor};
  const shops=(r.live||[]).filter(x=>x.source==='meituan'&&x.area===z.name).slice(0,2);
  const examples=shops.map(x=>external(x.url,thumb(x)+'<span>'+esc(x.name)+'</span>','districtMerchant')).join('');
  const links=(z.noteLinks||[]).map(n=>/^https:\/\/www\.xiaohongshu\.com\/explore\/[a-f0-9]{24}$/.test(n.url)?external(n.url,'<span class="badge xhs">书</span><span>'+esc(n.title)+'</span>','areaNote'):'').join('');
  return '<article class="tile districtCard '+(sel?'selected':'')+'"><div class="districtTop"><h3>'+esc(z.name)+'</h3><span class="districtVotes">'+votes+' 票</span></div><span class="districtRange">'+esc(z.range||'上海市区')+'</span>'+
   (z.tags?.length?'<div class="districtTags">'+z.tags.map(t=>'<span>'+esc(t)+'</span>').join('')+'</div>':'')+
   '<p>'+esc(z.reason)+'</p><p class="sub">'+esc(z.tradeoff)+'</p>'+(z.fresh?'<p class="districtLive">'+esc(z.fresh)+'</p>':'')+
   '<div class="compact">'+mt(z.name)+red(z.name+' 周末街区','街区攻略')+(p?journey(p,loc,'到商圈地铁站'):map(z.name))+'</div>'+
   (links?'<div class="districtNotes">'+links+'</div>':'')+ctl('areaVote',sel?'已支持 · 再点取消':'想去这里','count '+(sel?'':'light'),z.name)+'</article>'

 }
 return '<section id="areas" class="paper"><div class="line panelTitle"><h2>想逛哪个商圈？</h2>'+ctl('chat','房间讨论','flat')+'</div><p class="sub panelTitle">比较热门商圈与街区，结合大家的出发点、游玩偏好和本轮检索结果。每人最多支持两个区域。</p>'+(r.areas.length?'<div class="grid areas">'+r.areas.slice(0,4).map(card).join('')+'</div>'+(r.areas.length>4?'<details id="extraAreas" class="sep"><summary>再看 '+(r.areas.length-4)+' 个商圈</summary><div class="grid areas space">'+r.areas.slice(4).map(card).join('')+'</div></details>':''):'<p class="sub">'+(isHunting()?'正在比较商圈…':'可由房主输入想去的上海商圈，也可换关键词重新搜。')+'</p>')+(p?'<div class="line sep">'+ctl('ready',mine().done?'已讨论完毕 · 撤回':'我讨论好了',mine().done?'':'light')+'<span class="sub">'+r.people.filter(v=>v.done).length+' 人已讨论完毕</span></div>':'')+'</section>'
}
function question(){
 const q=r.poll;return '<section class="paper"><div class="panelTitle"><h2>'+(q?esc(q.title):'还有什么需要商量？')+'</h2></div>'+
 (q?'<div class="poll">'+q.opts.map(x=>ctl('answer',esc(x)+'<span>'+r.people.filter(p=>p.answer===x).length+' 票'+(mine().answer===x?' · 已选':'')+'</span>',mine().answer===x?'':'light',x)).join('')+'</div>':'<p class="sub">'+(isHost()?'发个小问题，听听大家更想玩桌游、做手工，还是逛展。':'房主可以在此发起小组提问。')+'</p>')+
 (isHost()?'<details id="ask" class="sep"><summary>'+(q?'换个问题':'向全组提问')+'</summary><form class="stack" id="askForm"><label>问题<input required name="title" maxlength="80" placeholder="下午想玩什么？"></label><label>选项，用逗号隔开<input name="opts" required maxlength="250" placeholder="桌游，陶艺，逛书店"></label><button>发给全组</button></form></details>':'')+'</section>'
}
function planVenue(z){
 const s=z.stops[0];
 return z.meeting||{...s,name:s.venue||s.name}
}
function together(z){
 const p=mine().pref;if(!p)return '';
 const tip=(r.companions||[]).find(t=>t.planIds.includes(z.id));if(!tip)return '';
 const st={...tip.station,name:tip.station.name+'地铁站'},to=planVenue(z);
 const who=tip.names.slice(0,-1).join('、')+' 和 '+tip.names.at(-1);
 const here=Math.hypot((st.lon-p.lon)*95.1,(st.lat-p.lat)*111.2)<.08;
 return '<aside class="onway"><div><b>顺路的话</b>　'+esc(who)+' 可以先在<strong>'+esc(st.name)+'</strong>的站厅碰面，再一起去第一站。</div><div class="compact">'+(here?'':journey(p,st,'我到地铁站'))+journey(st,to,'一起去首站')+'</div></aside>'
}
function whyThisStop(p){
 const groups=new Map();
 for(const hit of p.matches||[]){
  if(!groups.has(hit.why))groups.set(hit.why,[]);
  groups.get(hit.why).push(hit.nick)
 }
 const tags=[...groups.entries()].map(([what,names])=>esc(names.join('、'))+' · '+esc(what));
 return tags.length?'<div class="whyStop">'+tags.map(s=>'<span>'+s+'</span>').join('')+'</div>':''
}
function mark(stop,prev,plan){
 const source=shopBy(stop.name),p={...source,...stop,image:stop.image||source?.image,backupImage:stop.backupImage||source?.backupImage},to=plan?planVenue(plan):p.venue||p;
 const dest=p.url||'https://uri.amap.com/search?keyword='+enc(p.name)+'&city=上海';
 return '<li><span class="slot">'+(plan?'<span class="meetTime">'+esc(plan.meet||r.meet)+'</span><span class="meetHere">首站见</span>'+(p.end?'<small>至 '+esc(p.end)+'</small>':''):esc(p.slot)+(p.start&&p.end?'<small>'+esc(p.start+'–'+p.end)+'</small>':''))+'</span><div class="stopContent"><div class="placeInfo">'+external(dest,thumb(p),'storeCover')+'<div class="where"><small>'+esc(p.time?p.time+' · '+p.venue:p.area||'上海')+' · '+esc(badgeLabel(p.source))+'</small><b>'+esc(p.name)+'</b>'+(p.address?'<span>'+esc(p.address)+'</span>':'')+'<span>'+stopMeta(p)+'</span>'+whyThisStop(p)+'</div></div><div class="compact">'+(p.source==='member'&&p.url?external(p.url,'场次详情','link'):mtDest(p))+(p.noteUrl?link(p.noteUrl,'xhs',p.noteScope==='shop'?'探店笔记':'附近笔记'):red(p.name,'搜笔记'))+(prev?journey(prev,to,plan?'我去首站':'怎么去'):'')+'</div></div></li>'
}
function showPlan(z,i,voting=false){
 const count=r.people.filter(u=>u.ballot?.includes(z.id)),selected=(draftVotes??mine().ballot??[]).includes(z.id);
 return '<article class="paper routeCard" id="plan-'+z.id+'"><div class="line panelTitle"><h2>'+(z.id.startsWith('p')?'方案 '+(i+1)+' · ':'')+esc(z.title)+'</h2><span class="amount">人均预留 ¥'+esc(z.cost)+'</span></div><p class="sub">'+esc(z.reason)+'</p>'+(z.informationMissing?.length?'<p class="sub">'+esc(z.informationMissing.includes('price')?'部分价格缺失，预算尚不能完全确认。':'部分营业时间缺失，请联系门店确认。')+'</p>':'')+together(z)+'<ol class="route">'+z.stops.map((s,j)=>mark(s,j?z.stops[j-1].venue||z.stops[j-1]:mine().pref,j?null:z)).join('')+'</ol>'+(mine().pref&&z.stops.length?'<div class="backroute">'+journey(z.stops.at(-1).venue||z.stops.at(-1),mine().pref,voting?'我的回程':'回程导航')+'</div>':'')+
 refineControls(z)+(voting&&z.stops.length&&!isHunting()?'<label class="choice '+(selected?'picked':'')+'"><input class="ballot" type="checkbox" value="'+z.id+'" '+(selected?'checked':'')+'>支持这套路线 · '+count.length+' 票</label><p class="sub space">'+(count.length?esc(count.map(x=>x.nick).join('、'))+' 已支持':'还没有人投票')+'</p>':'')+'</article>'
}
function customs(){
 const options=r.live||[];const z=r.choices.find(o=>o.id==='c'+r.me);
 return '<details class="paper" id="custom"><summary>'+(z?'修改我的自定义路线':'自定义一条路线')+'</summary><form class="stack" id="customForm"><p class="sub">从候选店铺中挑选，也可以直接输入新地点。留空的时段会跳过。</p><datalist id="pool">'+options.map(x=>'<option value="'+esc(x.name)+'">'+esc(x.category+(x.price!=null?' · 人均 '+x.price+' 元':''))+'</option>').join('')+'</datalist>'+
 ['上午','午餐','下午','晚餐','晚上'].filter((s,i)=>i>1||(i===1&&r.meet<'13:00')||r.meet<'11:00').map(s=>{let st=z?.stops.find(x=>x.slot===s);return '<div class="customline"><span>'+s+'</span><input maxlength="70" aria-label="'+s+'地点" name="n'+s+'" placeholder="选择或输入地点" list="pool" value="'+esc(st?.name)+'"><input aria-label="'+s+'预算" type="number" name="b'+s+'" min="0" max="100000" placeholder="元/人" value="'+esc(st?.budget)+'"></div>'}).join('')+
 '<label>补充说明<input name="note" maxlength="110" value="'+esc(z?.reason)+'"></label><button>提交给大家投票</button></form></details>'
}
function tally(){
 const count=r.people.filter(x=>x.ballot?.length).length,ready=count===r.cap;
 const lines=r.choices.map((p,i)=>({...p,label:(p.id.startsWith('p')?'方案 '+(i+1)+' · ':'')+p.title,n:r.people.filter(x=>x.ballot?.includes(p.id)).length})).filter(x=>x.stops.length).sort((a,b)=>b.n-a.n);
 
 return '<section class="paper" id="tally"><h2>全组投票 · '+count+' / '+r.cap+' 人</h2><div class="space roll">'+lines.map(z=>'<div class="line"><span>'+esc(z.label)+'</span><b>'+z.n+' 票</b></div>').join('')+'</div>'+
 voteReview(lines)+
 (isHost()?'<form id="finalizeForm" class="stack sep"><label>房主确认路线<select name="id">'+lines.map(z=>'<option value="'+z.id+'">'+esc(z.label)+'</option>').join('')+'</select></label><button '+(ready?'':'disabled')+'>确认最终行程</button>'+(ready?'':'<p class="sub">等全组提交投票后即可定稿。</p>')+'</form>':'<p class="sub space">投完票后，等房主确认最终行程。</p>')+'</section>'
}
function itin(){
 const final=r.choices.find(x=>x.id===r.final);if(!r.area)return '';
 if(final)return '<section class="paper finalBanner"><div class="line"><h2>就这么定了</h2>'+ctl('copyTrip','复制行程','light')+'</div><p class="space">'+esc(weekday(r.date))+'，'+esc(final.meet||r.meet)+' 在 '+esc(planVenue(final).name)+' 见。</p><p class="outfit">'+esc(outfit())+'</p></section>'+showPlan(final,r.choices.indexOf(final))+(isHost()?ctl('reopen','重新开放投票','light'):'')+notesPanel()+shopsPanel();
 const tools=planningTools();
 return tools.top+
 r.choices.map((p,i)=>showPlan(p,i,true)).join('')+
 (r.choices.length&&!isHunting()?'<div class="paper stack" id="voteBox">'+ctl('vote',mine().ballot?'更新我的投票':'确认投票','full')+'<span id="voteHint" class="sub aux">'+(draftVotes?'选项还没提交':mine().ballot?'已提交，可继续调整':'可同时支持多套行程')+'</span></div>':'')+customs()+(r.choices.length&&!isHunting()?tally():'')+tools.more+highlights()+notesPanel()+shopsPanel()
}
function chatView(){
 const seen=get('seen:'+r.code,'');let unread=seen?r.chat.length-1-r.chat.findIndex(x=>x.id===seen):r.chat.length;
 if(!showChat)return ctl('chat','<svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linejoin="round"><path d="M5 18 3 22l6-2h8a5 5 0 0 0 5-5V8a5 5 0 0 0-5-5H7a5 5 0 0 0-5 5v6a5 5 0 0 0 3 4Z"/><path d="M7 10h10M7 14h6"/></svg>房间聊天'+(unread?' <span class="bubble">'+unread+'</span>':''),'chatbutton');
 if(r.chat.length)set('seen:'+r.code,r.chat.at(-1).id);
 return '<aside id="chatbox" class="paper chat"><div class="line"><h3>房间讨论</h3>'+ctl('chat','收起','flat')+'</div><div class="chatlog" id="chatlog">'+(r.chat.map(x=>'<div class="msg '+(x.by===mine().nick?'mine':'')+'"><div class="sub">'+esc(x.by)+' · '+new Date(x.at).toLocaleTimeString('zh-CN',{hour:'2-digit',minute:'2-digit',timeZone:'Asia/Shanghai'})+'</div>'+esc(x.body)+'</div>').join('')||'<p class="sub">还没有消息。和朋友商量一下去哪儿？</p>')+'</div><form id="chatForm"><input required id="chatText" name="body" maxlength="240" autocomplete="off" aria-label="聊天消息" placeholder="发给房间里的朋友"><button>发送</button></form></aside>'
}
function render(preserve=true){
 const focus=document.activeElement,oldY=window.scrollY,active=focus?.form?.id,field=focus?.name;
 const inputs=[],opened=new Map(),tuneData=[];let cursor=null;
 if(preserve){
  app.querySelectorAll('.fineTune [data-pin]:checked').forEach(t=>tuneData.push([t.closest('details').id,t.dataset.pin,t.nextElementSibling.textContent]));
  app.querySelectorAll('details[id]').forEach(el=>opened.set(el.id,el.open));
  for(const f of app.querySelectorAll('form[id]')){
   if(f.id==='finalizeForm'||(!f.dataset.dirty&&f.id!=='chatForm'))continue;
   if(f.id==='prefForm'&&!editing.has('prefEdit')&&mine().pref)continue;
   inputs.push([f.id,Array.from(new FormData(f))]);
  }
  try{cursor=focus.selectionStart}catch{}
 }
 const code=esc(r.code);
 app.innerHTML=nav()+roomHeading(code)+roomBody();
 app.querySelector?.('.chatbutton')?.setAttribute('aria-label','房间聊天');
 for(const [id,i,n] of tuneData){const field=$(id)?.querySelector('[data-pin="'+i+'"]');if(field&&field.nextElementSibling.textContent===n)field.checked=true}
 for(const [id,b] of opened)if($(id))$(id).open=b;
 for(const [id,entries] of inputs){if(!$(id))continue;for(const [k,v] of entries){const el=$(id).elements.namedItem(k);if(el)el.value=v}$(id).dataset.dirty='yes'}
 if(active&&field&&$(active)){const el=$(active).elements.namedItem(field);try{el.focus({preventScroll:true});if(cursor!=null)el.setSelectionRange(cursor,cursor)}catch{}}
 if(preserve)window.scrollTo(0,oldY);if($('chatlog'))$('chatlog').scrollTop=$('chatlog').scrollHeight
}
async function copy(value,ok){try{await navigator.clipboard.writeText(value);toast(ok)}catch{const t=document.createElement('textarea');t.value=value;t.style.cssText='position:fixed;top:0;left:0;opacity:.01';document.body.append(t);t.select();let b=false;try{b=document.execCommand('copy')}catch{}t.remove();if(b)toast(ok);else prompt('请复制以下内容',value)}}
app.addEventListener('input',e=>{const t=e.target,f=t.form;if(f)f.dataset.dirty='yes';if(f?.id==='prefForm')editing.add('prefEdit');
 if(f?.id==='entry'&&t.name==='date')f.querySelectorAll('.pickDay button').forEach(b=>b.classList.toggle('on',b.dataset.v===t.value));
 if(t.name==='origin'){f.elements.lon.value='';f.elements.lat.value='';f.querySelector('.pointState').textContent='手动输入 · 可在地图核对'}
 if(f?.id==='customForm'&&t.name.startsWith('n')&&t.name!=='note'){const a=shopBy(t.value);if(f.elements.namedItem('b'+t.name.slice(1)))f.elements.namedItem('b'+t.name.slice(1)).value=a?.price??''}
 if(t.matches('.ballot')){draftVotes=Array.from(document.querySelectorAll('.ballot:checked'),x=>x.value);$('voteHint').textContent='已选 '+draftVotes.length+' 套，记得提交';t.closest('label').classList.toggle('picked',t.checked)}
});
app.addEventListener('submit',e=>{e.preventDefault();const f=e.target,d=Object.fromEntries(new FormData(f)),b=e.submitter;
 if(f.classList.contains('refineText'))return tunePlan(f.dataset.plan+'|request',b);
 if(f.id==='entry'){if(chosen==='join')d.code=parseCode(d.code);return act(chosen,d,chosen==='join'?'已加入房间':'房间已创建，可以邀请朋友了',b)}
 if(f.id==='prefForm'&&r.people.some(p=>p.ballot?.length)&&!confirm('修改需求会重新查询，方案需要大家重新投票。继续吗？'))return;
 if(f.id==='searchForm'){if(r.people.some(p=>p.ballot?.length)&&!confirm('重新搜索会重新生成路线并清空方案投票。继续吗？'))return;delete f.dataset.dirty;return act('discover',d,'已发起三方实时查询',b)}
 if(f.id==='chatForm')return act('chat',d,'',b);
 if(f.id==='settingsForm'&&d.date!==r.date&&!confirm('更换日期会清空本轮需求、方案和投票，继续吗？'))return;
 if(f.id==='finalizeForm'&&!confirm('确认采用这条路线？全组会看到最终行程。'))return;
 if(f.id==='customForm')d.stops=['上午','午餐','下午','晚餐','晚上'].filter(s=>d['n'+s]?.trim()).map(s=>({slot:s,name:d['n'+s],budget:d['b'+s]}));
 const pair=({settingsForm:['settings','房间设置已保存'],areaForm:['pick','已更新商圈和方案'],prefForm:['pref','你的需求已提交'],customForm:['custom','自定义路线已发给全组'],eventForm:['event','已添加活动'],askForm:['ask','问题已发给全组'],finalizeForm:['finalize','已确认，全组可查看最终行程']})[f.id];
 if(pair){delete f.dataset.dirty;act(pair[0],d,pair[1],b)}
});
app.addEventListener('click',async e=>{
 const b=e.target.closest('[data-do]');if(!b)return;const a=b.dataset.do,v=b.dataset.v;
 if(a==='setDay'){const form=$('entry');form.elements.date.value=v;form.querySelectorAll('.pickDay button').forEach(t=>t.classList.toggle('on',t===b));return}
 if(a==='home'||a==='newTab')return home();if(a==='joinTab')return home('join');if(a==='restore')return act('read',{code:v},'',b);
 if(!r)return;
 if(a==='focusPlan')return revealPart('plan-'+v);
 if(a==='jumpTo')return revealPart(v);
 if(a==='refine')return tunePlan(v,b);
 if(a==='originMap')return mapPick();
 if(a==='toCustom')return customPick(v);
 if(a==='filter'){liveFilter=v;let n=0;for(const x of $('shopGrid').children){x.hidden=!(v==='all'||x.dataset.cat===v||x.dataset.source===v);if(!x.hidden)n++}for(const x of b.parentElement.children)x.classList.toggle('on',x===b);$('noneHere').hidden=n>0;return}
 if(a==='tag'){const t=$('prefForm').elements.wishes;const list=t.value.split(/[，、,]/).filter(Boolean);t.value=(list.includes(v)?list.filter(x=>x!==v):[...list,v]).join('，').slice(0,180);b.classList.toggle('on',t.value.includes(v));t.dispatchEvent(new Event('input',{bubbles:true}));return}
 if(a==='retrySource')return act('retrySource',{channel:v,id:r.search.id},'正在重新查询'+badgeLabel(v)+'，保留已有投票。',b);
 if(a==='weekly')return act(a,{},'已按出游日期搜索上海活动',b);
 if(a==='ready')return act(a,{},'讨论进度已更新',b);
 if(a==='like')return act(a,{target:v},mine().likes?.includes(v)?'已取消':'全组都能看到你的选择',b);
 if(a==='apply'){if(r.people.some(p=>p.ballot?.length)&&!confirm('如果新路线有变化，需要大家重新投票，继续吗？'))return;return act(a,{},'已根据本轮候选和大家的反馈重新组合',b)}
 if(a==='invite')return copy(WEBSITE+'/#join='+r.code,'邀请链接已复制，发给朋友即可');if(a==='copyCode')return copy(r.code,'已复制房间邀请码');
 if(a==='chat'){showChat=!showChat;render();if(showChat)$('chatText')?.focus({preventScroll:true});return}
 if(a==='fillArea'){$('areaText').value=v;$('areaForm').dataset.dirty='yes';return}
 if(a==='areaVote')return act(a,{area:v},'已同步商圈选择',b);
 if(a==='answer')return act(a,{answer:v},'选择已提交，如有变化请重新投票',b);
 if(a==='delEvent')return act(a,{id:v},'已移除活动',b);
 if(a==='vote')return act(a,{ids:Array.from(document.querySelectorAll('.ballot:checked'),x=>x.value)},'你的投票已确认',b);
 if(a==='copyTrip'){const p=r.choices.find(q=>q.id===r.final);return copy([r.name,weekday(r.date)+' '+(p.meet||r.meet)+' 在 '+planVenue(p).name+' 见',...p.stops.map(s=>s.slot+'　'+s.name+(s.venue?'（'+s.venue+'）':'')),'人均预留 ¥'+p.cost+'，交通及未标价项目另计。'].join('\n'),'行程已复制')}
 if(a==='back'&&confirm('回到商圈选择？保留大家的需求和聊天，清空本轮路线和投票。'))return act(a,{},'已回到商圈选择',b);
 if(a==='close'&&confirm('解散后会删除此房间的需求、聊天和行程，所有人都将无法再访问。确定解散？'))return act(a,{},'',b);
 if(a==='reopen')return act(a,{},'已重开投票',b)
});
function init(){const qs=new URLSearchParams(location.hash.slice(1)),code=parseCode(qs.get('join')||qs.get('room'));
 if(code&&dbkey().some(z=>z.code===code)){home('join',code,true);act('read',{code})}else home(code?'join':'create',code,!!code)
}
window.addEventListener('hashchange',init);document.addEventListener('visibilitychange',refresh);window.addEventListener('online',refresh);
setInterval(refresh,3200);init();
