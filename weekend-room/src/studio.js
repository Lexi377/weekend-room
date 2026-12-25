// Room tools and decision panels use only the public view returned for this member.
const roomArt=document.getElementById('bund').innerHTML;
function cityPoster(){
 return '<div class="poster"><div class="posterCopy"><div class="edition"><span>上海</span> SHANGHAI　/　WEEKEND</div><h1>周末，<br>一起出去<span>玩。</span></h1><p>约上朋友，找个大家都喜欢的去处。</p></div><div class="skyline" aria-hidden="true">'+roomArt+'</div></div>'
}
function roomHeading(code){
 const mineNow=mine(),count=r.people.filter(m=>r.area?m.ballot?.length:m.pref).length;
 const time=r.final?r.meet+' 碰面':r.area?(count===r.cap?(isHost()?'请确认最终行程':'等待房主确认'):count+' / '+r.cap+' 已投票'):count+' / '+r.cap+' 已交需求';
 return '<header class="travelHead"><div class="tripArt" aria-hidden="true">'+roomArt+'</div><div class="tripText"><div class="tripKicker"><b>'+esc(weekday(r.date))+'</b><span>'+esc(areaCaption(r.area)||'上海')+'</span></div><h1>'+esc(r.name)+'</h1><div class="tripBy">'+esc(mineNow.nick)+(isHost()?' · 房主':' · 组员')+'<i></i>'+esc(time)+'</div></div><div class="tripInvite">'+ctl('copyCode','<span class="code">'+code+'</span>','tripCode')+ctl('invite','邀请朋友 ↗','inviteNow')+'</div></header>'+sceneSteps()
}
function teamSummary(){
 const ps=r.people.filter(x=>x.pref);
 const attendees=r.people.map((x,i)=>'<div class="traveler"><span class="avatar a'+i%4+'">'+esc(Array.from(x.nick)[0]?.toUpperCase())+'</span><div><b>'+esc(x.nick)+'</b><small>'+(x.id===r.host?'房主 · ':'')+(x.id===r.me?'我 · ':'')+(x.pref?esc(x.pref.from+'–'+x.pref.until):'待提交')+'</small></div><span class="markState">'+(r.area?(x.ballot?.length?'已投':'待投'):x.done?'已讨论':x.pref?'已交':'')+'</span></div>').join('');
 const wants=ps.map(p=>'<div class="wishRow"><strong>'+esc(p.nick)+'</strong> '+esc(p.pref.wishes||'都可以')+'</div>').join('');
 return '<details class="paper teamBox" id="crew" '+(typeof matchMedia!=='undefined'&&matchMedia('(min-width:881px)').matches?'open':'')+'><summary>同行的朋友 <small>'+r.people.length+' / '+r.cap+'</small></summary>'+attendees+(wants?'<div class="wishList">'+wants+'</div>':'')+(mine().pref&&r.area&&!r.final?ctl('jumpTo','修改我的需求','light full','prefEdit'):'')+(r.people.length<r.cap?ctl('invite','复制邀请链接','light full'):'')+'</details>'
}
function nextUp(){
 if(r.final)return '';
 const n=r.people.filter(x=>x.pref).length,min=Math.max(1,r.cap-2);
 let tip='',action='',target='';
 if(!mine().pref){tip='填好自己的需求，就能和朋友一起挑地方。'}
 else if(!r.area){
  if(n<min){tip='还差 '+(min-n)+' 份需求就能开始找商圈。';action='邀请朋友';target='invite'}
  else if(isHunting()){tip='需求已收到，正在帮大家比较商圈。'}
  else if(isHost()&&r.people.filter(x=>x.done).length>=n){tip='大家讨论好了，可以确定商圈了。';action='确定商圈';target='areaForm'}
  else if(!mine().done&&r.areas?.length){
   const ranked=r.areas.map(z=>({z,n:r.people.filter(p=>p.areaVotes?.includes(z.name)).length})).sort((a,b)=>b.n-a.n);
   const top=ranked[0],tied=ranked.filter(e=>e.n===top.n);
   tip=top.n?(tied.length>1?tied.slice(0,2).map(e=>e.z.name).join('、')+' 暂时并列，各有 '+top.n+' 人支持。':top.z.name+' 目前最受欢迎，'+top.n+' 人支持。'):'按大家的起点和想玩的项目，建议先看'+top.z.name+'。';
   action='比较商圈';target='areas'
  }
  else {tip=mine().done?'讨论完成，等房主选定商圈。':'先看大家的偏好，再聊聊去哪儿。';action=mine().done?'房间讨论':'比较商圈';target=mine().done?'chat':'areas'}
 }else if(isHunting()){tip='正在按大家的口味、时间和预算挑选店铺。'}
 else if(!r.choices.length){tip=r.live.length?'这轮找到了 '+r.live.length+' 个地点，按当前条件还没排出路线。':'还没有可用的地点，请查看下方的搜索结果。';action=r.live.length?'调整需求':'';target=action?'prefEdit':''}
 else if(r.people.filter(x=>x.ballot?.length).length===r.cap){tip=isHost()?'票都齐了，选出最后要走的路线吧。':'票都齐了，等房主确认。';action='看投票结果';target='tally'}
 else if(mine().ballot?.length){tip='已收到你的投票，等大家选好就能定稿。';action='看投票结果';target='tally'}
 else {tip='可以支持多条路线，选好后记得确认。';action='去投票';target='voteBox'}
 return '<div class="upNext"><span><i></i>'+esc(tip)+'</span>'+(target?ctl('jumpTo',esc(action)+' ↗','jumpNow',target):'')+'</div>'
}
function roomBody(){
 const has=!!mine().pref,host=isHost();
 const sidebar=showEvents()+weatherView()+teamSummary();
 const pref=r.final?'':preference();
 const hostLine=r.area&&host&&!r.final?'<div class="hostArea">'+areaPick()+'</div>':'';
 const planner=r.area?itin():progress()+areaCards()+notesPanel()+firstStageMeituan()+areaPick();
 return '<div class="cols tripCols"><aside class="aside">'+sidebar+'</aside><div class="content">'+nextUp()+hostLine+(!has||!r.area?pref:'')+planner+(has&&r.area?pref:'')+(host&&!r.final?setting():'')+'<div class="sub footer">店铺、交通和演出信息以平台当日为准。邀请码只发给同行的朋友。</div></div></div>'+chatView()
}
function planningTools(){
 const overview=adviceSummary(r), search=progress();
 const info=isHunting()||!r.choices.length?search:search?'<details class="paper searchPack" id="searchPack" '+(Object.values(r.search?.status||{}).some(t=>t.state==='error')?'open':'')+'><summary>搜索来源与补充关键词 <small>'+r.live.length+' 个地点 · '+(r.notes||[]).length+' 篇笔记</small></summary>'+search+'</details>':'';
 const questionBox=r.poll?question():isHost()?'<details class="paper askGroup" id="pollWrap"><summary>还有分歧？向大家提个问题</summary>'+question()+'</details>':'';
 const diagnostic=r.planning?.reasons?.length?'<div class="paper stack" role="status"><b>'+esc(({source_unavailable:'查询来源暂不可用',insufficient_candidates:'候选地点不足',infeasible:'时间条件冲突',no_complete_plan:'尚未找到完整路线'})[r.planning.status]||'行程提示')+'</b>'+r.planning.reasons.map(t=>'<p class="sub">'+esc(t)+'</p>').join('')+'</div>':'';
  const prompt=diagnostic|| (r.choices.length?'':isHunting()?'<p class="emptyHint">正在核对营业时间、路程和人均预算…</p>':r.live.length?'<div class="paper stack"><b>'+esc(areaCaption(r.area))+' · 还没有合适的组合</b><span class="sub">排路线时会核对往返时间、营业时间、预算和忌口。可以调整需求，也可以从下方候选中自选。</span>'+(isHost()?ctl('apply','用这轮地点重新排路线','light remix'):'')+'</div>':'');
 return {top:(r.poll?questionBox:'')+overview+(isHunting()||!r.choices.length?info:'')+prompt,more:(!isHunting()&&r.choices.length?info:'')+(!r.poll?questionBox:'')+(isHost()&&r.choices.length&&r.live?.length&&!isHunting()?ctl('apply','根据最新收藏重新组合','light remix'):'')}
}
function quickArea(){
 return '<section class="paper areaInline"><form id="areaForm"><label for="areaText">商圈</label><input id="areaText" name="area" aria-label="修改商圈" required maxlength="80" value="'+esc(r.area)+'"><button>更新行程</button>'+ctl('back','重选商圈','flat')+'</form></section>'
}
function refineControls(p){
 if(!isHost()||r.final||isHunting()||!/^p\d+$/.test(p.id))return '';
 return '<details id="tune-'+p.id+'" class="fineTune"><summary>微调这条路线</summary><form class="refineText" id="word-'+p.id+'" data-plan="'+p.id+'"><input name="instruction" required maxlength="56" aria-label="调整行程的要求" placeholder="比如，晚餐换成粤菜"><button>帮我调整</button></form><p class="sub">可以直接说想换成什么，或勾选要保留的站点。已定场次会保留。</p>'+p.stops.map((s,i)=>'<div class="editLine"><label><input type="checkbox" data-pin="'+i+'" '+(s.time?'checked disabled':p.pins?.includes(i)?'checked':'')+'><span>'+esc(s.name)+'</span></label>'+(s.time?'<small>固定场次</small>':ctl('refine','换一家','mini',p.id+'|swap|'+i))+'</div>').join('')+'<div class="compact tweakRow">'+ctl('refine','少绕路','light',p.id+'|walk')+ctl('refine','轻松一点','light',p.id+'|relax')+ctl('refine','省点钱','light',p.id+'|save')+'</div></details>'
}
function revealPart(id){
 if(id==='invite'||id==='chat'){document.querySelector('[data-do="'+id+'"]')?.click();return}
 const el=$(id);if(!el)return;
 for(let e=el;e;e=e.parentElement)if(e.tagName==='DETAILS')e.open=true;
 el.scrollIntoView({behavior:'smooth',block:'start'});
 if(el.animate)el.animate([{outline:'3px solid #ed8650'},{outline:'3px solid transparent'}],{duration:1250})
}
async function tunePlan(v,b){
 const [id,change,i]=v.split('|'),pins=Array.from($('tune-'+id).querySelectorAll('[data-pin]:checked'),x=>+x.dataset.pin);
 if(change==='swap'&&pins.includes(+i)){toast('这站已保留，先取消勾选再换店。');return}
 if(r.people.some(x=>x.ballot?.includes(id))&&!confirm('改动后，支持过这条路线的成员需要重新投票。继续吗？'))return;
 const before=r.round,words=change==='request'?$('tune-'+id).querySelector('[name=instruction]').value.trim():'';
 await act('refine',{id,change,pins,words,index:i==null?undefined:+i},'已更新这条路线，其他方案保持不变。',b);
 if(r&&r.round!==before)revealPart('plan-'+id)
}
function nearDates(){
 const base=new Date(ymd()+'T00:00:00Z'),offset=(6-base.getUTCDay()+7)%7,days=base.getUTCDay()===0?[0,6,7]:[offset,offset+1,offset+7];
 return '<div class="pickDay">'+days.map((n,i)=>{
   const d=new Date(base.getTime()+n*86400000),iso=d.toISOString().slice(0,10);
   return ctl('setDay',(n===0?'今天':(n>=7||base.getUTCDay()===0?'下周':'周')+(d.getUTCDay()?'六':'日'))+' '+(d.getUTCMonth()+1)+'/'+d.getUTCDate(),iso===weekend()?'on':'',iso)
 }).join('')+'</div>'
}
