// Route requests start only on a member's click. Results stay in the modal,
// never in the shared state or localStorage. Each mode is queried afresh.
const weekendJourney = (() => {
  const navIcon='<svg aria-hidden="true" width="23" height="23" viewBox="0 0 30 30" fill="none"><rect width="30" height="30" rx="8.2" fill="#2672ed"/><path d="M4 20 24 5 18.2 26 13 16.8Z" fill="#fff"/><path d="M5 20 13 16.8 18.2 26 9.5 23.4Z" fill="#a8ed7f"/><path d="m13 16.8 11-11.8-5.8 21Z" fill="#dbf3ff"/></svg>';
  const modes={transit:['公交','bus'],walking:['步行','walk'],driving:['驾车','car']};
  const has=p=>p&&+p.lon>120.78&&+p.lon<122.25&&+p.lat>30.63&&+p.lat<31.91;
  function place(x) {
    const name=String(typeof x==='string'?x:x?.name||x?.origin||'').trim().slice(0,70);
    const pt=has(x)?[+x.lon,+x.lat]:station(name);
    return pt?{name,lon:+pt[0],lat:+pt[1]}:{name};
  }
  function install(){
    if(document.getElementById('wk-route-style'))return;
    const css=document.createElement('style');css.id='wk-route-style';
    css.textContent=`
    button.wk-journey{display:inline-flex;align-items:center;justify-content:flex-start;gap:7px;border:1px solid #cfdeeb;min-height:39px;background:#f7fbff;color:#1e4c77;font-size:.86rem;font-weight:620;line-height:1.38;padding:6px 10px 6px 7px;border-radius:10px;white-space:normal;max-width:100%;text-align:left}
    button.wk-journey:hover{border-color:#92bce1;background:#edf6ff}
    button.wk-journey .wk-j-next{height:7px;width:7px;flex:none;transform:rotate(-45deg);border-right:1.5px solid #6190ba;border-bottom:1.5px solid #6190ba;margin-left:1px;margin-right:3px}
    dialog.wk-trip{--r-ink:var(--ink,#183f35);--r-muted:var(--muted,#536961);--r-rule:var(--rule,#d6dfd5);position:fixed;margin:auto;inset:0;width:min(620px,calc(100vw - 32px));max-width:100vw;max-height:92vh;max-height:92dvh;overscroll-behavior:contain;border:0;padding:0;background:var(--paper,#fffefa);color:var(--r-ink);border-radius:22px;overflow:auto;box-shadow:0 18px 86px #112b2b33;font:inherit}
    .wk-trip::backdrop{background:rgba(13,39,32,.5)}
    .wk-trip .wk-j-wrap{padding:20px 24px 25px;display:grid;gap:15px;grid-template-columns:minmax(0,1fr)}
    .wk-j-head,.wk-j-row,.wk-j-title{display:flex;align-items:center;justify-content:space-between;gap:10px;min-width:0}
    .wk-j-title{justify-content:flex-start}.wk-j-title h2{font-size:1.16rem;margin:0;overflow-wrap:anywhere}
    .wk-trip .wk-j-close{background:transparent;padding:0;color:var(--r-muted);width:38px;height:38px;min-height:38px;font:400 26px/1 system-ui;flex:none}
    .wk-trip .wk-j-close:hover{background:#e8f1e8}
    .wk-trip .wk-j-pair{display:grid;gap:10px;position:relative;min-width:0}
    .wk-j-pair>div{display:grid;gap:8px;grid-template-columns:22px minmax(0,1fr);align-items:start;font-size:.97rem;font-weight:620;line-height:1.55;overflow-wrap:anywhere}
    .wk-j-pair span{display:grid;place-items:center;border-radius:50%;width:22px;height:22px;background:#e0efec;color:#116249;font-size:.75rem;font-weight:650}
    .wk-j-pair>div:last-child span{background:#fbeadf;color:#a64420}
    .wk-trip .wk-j-modes{display:grid;gap:5px;grid-template-columns:repeat(3,minmax(0,1fr));padding:4px;border-radius:13px;background:#ecf1ea}
    .wk-trip .wk-j-modes button{color:#4d655c;background:none;border:0;padding:8px 6px;min-height:37px;font-size:.93rem;box-shadow:none;border-radius:10px}
    .wk-trip .wk-j-modes button[aria-pressed=true]{color:#184d3a;background:#fff;box-shadow:0 1px 5px #1f412a18}
    .wk-trip .wk-j-data{min-width:0;overflow-wrap:anywhere}.wk-j-data h3{font-size:1.02rem;line-height:1.5;margin:0}
    .wk-trip .wk-j-data p,.wk-trip .wk-j-note{font-size:.82rem;line-height:1.55;color:var(--r-muted);margin:0}
    .wk-trip .wk-j-data p+h3,.wk-trip .wk-j-data h3+p{margin-top:6px}
    .wk-trip .wk-j-data .wk-j-warn{color:#92451e}
    .wk-j-steps{margin:13px 0 0;padding:0;list-style:none;counter-reset:leg}
    .wk-trip .wk-j-steps li{counter-increment:leg;position:relative;padding:0 0 15px 32px;line-height:1.56;font-size:.92rem}
    .wk-j-steps li:before{content:counter(leg);position:absolute;top:0;left:0;width:21px;height:21px;font-size:.78rem;font-weight:650;color:#285d49;border:1px solid #c2dbcc;background:#eef6ea;border-radius:50%;display:grid;place-items:center}
    .wk-j-steps li:not(:last-child):after{content:"";position:absolute;top:23px;left:11px;bottom:0;border-left:1.5px dashed #afcdba}
    .wk-trip .wk-j-steps li:last-child{padding-bottom:0}
    .wk-trip .wk-j-row{flex-wrap:wrap}
    .wk-trip .wk-j-link{flex:1;display:flex;background:#2264bb;color:white;min-height:45px;border-radius:12px;font-size:.92rem;font-weight:650;align-items:center;justify-content:center;gap:6px;padding:9px 12px;text-decoration:none}
    .wk-trip .wk-j-link:hover{background:#155099}
    .wk-trip .wk-j-again{font-size:.88rem;background:#edf3eb;color:#23563f;min-height:45px;padding:10px 13px}
    .wk-trip .wk-j-view{padding-top:11px;border-top:1px solid var(--r-rule)}
    .wk-trip .wk-j-view summary{font-size:.91rem;color:#2a5275}
    .wk-trip iframe{border:0;width:100%;height:min(46vh,390px);min-height:235px;border-radius:12px;background:#edf1ec;margin-top:10px}
    @media(max-width:550px){dialog.wk-trip{inset:auto 0 0;margin:auto 0 0;width:100%;max-height:96vh;max-height:96dvh;border-radius:22px 22px 0 0}
      .wk-trip .wk-j-wrap{padding:12px 16px max(18px,env(safe-area-inset-bottom));gap:13px}
      .wk-trip .wk-j-row{gap:7px}.wk-trip .wk-j-link{font-size:.88rem}.wk-trip .wk-j-again{padding-inline:10px}
      .wk-trip .wk-j-steps li{font-size:.89rem}.wk-trip .wk-j-title h2{font-size:1.1rem}}
    `;
    document.head.append(css);
  }
  function button(a,b,label='我的路线'){
    install();
    const from=place(a),to=place(b);
    if(!from.name||!to.name)return '';
    return '<button class="wk-journey" type="button" aria-haspopup="dialog" data-journey="'+esc(JSON.stringify([from,to]))+'" title="'+esc(from.name+' → '+to.name)+'">'+navIcon+'<span>'+esc(label)+'</span><i class="wk-j-next" aria-hidden="true"></i></button>';
  }
  function routeLink(from,to,mode,embedded){
    const endpoint=p=>(+p.lon).toFixed(6)+','+(+p.lat).toFixed(6)+','+encodeURIComponent(p.name.replace(/[,|]/g,' '));
    const path=embedded?'https://www.amap.com/ssr/embed/dir?platform=pc&type=':'https://uri.amap.com/navigation?city=%E4%B8%8A%E6%B5%B7&callnative=0&coordinate=gaode&mode=';
    return path+modes[mode][1]+'&from='+endpoint(from)+'&to='+endpoint(to)+'&src=weekend';
  }
  function display(a,b,label){
    if(!r?.code)return;
    document.querySelector('dialog.wk-trip')?.wkClose?.();
    const anchor=r.code,person=r.me,previous=document.body.style.overflow;
    let mode=mine()?.pref?.mode||'transit';if(!Object.hasOwn(modes,mode))mode='transit';
    const box=document.createElement('dialog');box.className='wk-trip';box.setAttribute('aria-labelledby','wk-trip-title');
    box.innerHTML=`<div class="wk-j-wrap">
      <header class="wk-j-head"><div class="wk-j-title">${navIcon}<h2 id="wk-trip-title">${esc(label)}</h2></div><button type="button" class="wk-j-close" aria-label="关闭路线">×</button></header>
      <div class="wk-j-pair"><div><span>起</span><div>${esc(a.name)}</div></div><div><span>终</span><div>${esc(b.name)}</div></div></div>
      <div class="wk-j-modes" role="group" aria-label="出行方式">${Object.entries(modes).map(([key,[text]])=>'<button type="button" data-travel="'+key+'">'+text+'</button>').join('')}</div>
      <div class="wk-j-data" role="status" aria-live="polite"></div>
      <div class="wk-j-row"><a class="wk-j-link" rel="noopener noreferrer" target="_blank"></a><button class="wk-j-again" type="button">重新查询</button></div>
      <details class="wk-j-view" hidden><summary>展开高德路线图</summary><div></div></details>
      <p class="wk-j-note">只在本机展示这次查询。实际发车、路况和票价请以出发时的高德指引为准。</p>
    </div>`;
    const el=sel=>box.querySelector(sel),out=el('.wk-j-data'),direct=el('.wk-j-link'),again=el('.wk-j-again'),view=el('.wk-j-view'),embed=el('.wk-j-view div');
    let run=0,controller=null,frameUrl='',disposed=false;
    function dispose(){if(disposed)return;disposed=true;run++;controller?.abort();box.remove();document.body.style.overflow=previous}
    function close(){box.close();dispose()}
    box.wkClose=close;
    box.addEventListener('close',dispose,{once:true});
    el('.wk-j-close').onclick=close;
    box.addEventListener('pointerdown',e=>{if(e.target===box){const z=box.getBoundingClientRect();if(e.clientX<z.left||e.clientX>z.right||e.clientY<z.top||e.clientY>z.bottom)close()}});
    function updateLink(from,to){
      view.open=false;view.hidden=true;embed.replaceChildren();frameUrl='';
      if(has(from)&&has(to)){
        direct.href=routeLink(from,to,mode,false);direct.textContent='在高德打开'+modes[mode][0]+'路线 ↗';
        frameUrl=routeLink(from,to,mode,true);view.hidden=false;
      }else{
        const missing=has(from)?to:from;
        direct.href='https://uri.amap.com/search?keyword='+encodeURIComponent(missing.name)+'&city=%E4%B8%8A%E6%B5%B7&view=map&src=weekend';
        direct.textContent='在高德核对'+(has(from)?'终点':'起点')+' ↗';
      }
    }
    view.ontoggle=()=>{
      if(!view.open||!frameUrl||embed.childElementCount)return;
      const frame=document.createElement('iframe');frame.title='高德地图路线';frame.referrerPolicy='no-referrer';frame.loading='lazy';frame.src=frameUrl;
      embed.append(frame);
    };
    function steps(data){
      const rows=(Array.isArray(data.steps)?data.steps:[]).filter(s=>typeof s==='string'&&s.trim());
      return '<h3>'+esc(data.summary)+'</h3>'+(rows.length?'<ol class="wk-j-steps">'+rows.map(s=>'<li>'+esc(s)+'</li>').join('')+'</ol>':'');
    }
    async function load(next){
      const n=++run;
      controller?.abort();
      const control=new AbortController();controller=control;
      mode=next;
      for(const btn of box.querySelectorAll('[data-travel]'))btn.setAttribute('aria-pressed',String(mode===btn.dataset.travel));
      updateLink(a,b);
      out.innerHTML='<p>正在向高德查询'+modes[mode][0]+'路线…</p>';
      out.setAttribute('aria-busy','true');again.disabled=true;
      let reason='';
      const deadline=setTimeout(()=>control.abort(),20000);
      try {
        const res=await fetch(BASE+'/api/geo',{method:'POST',credentials:'omit',referrerPolicy:'no-referrer',cache:'no-store',signal:control.signal,headers:{'Content-Type':'application/json'},body:JSON.stringify({code:anchor,key:localKey,action:'route',from:a,to:b,mode})});
        const data=await res.json();
        if(n!==run)return;
        if(r?.code!==anchor||r?.me!==person){close();return}
        if(!res.ok||data?.source!=='amap'||!data.summary){
          reason=data?.error||(res.status===404?'高德未找到这段'+modes[mode][0]+'路线。':'高德暂未返回路线。');throw Error('No route');
        }
        updateLink(has(data.from)?place(data.from):a,has(data.to)?place(data.to):b);
        out.innerHTML='<p>高德地图 · 本次查询</p>'+steps(data);
      } catch(err) {
        if(n!==run)return;
        if(r?.code!==anchor||r?.me!==person){close();return}
        const msg=reason||(err?.name==='AbortError'?'高德路线查询超时。':'暂时无法连接高德路线服务。');
        const offline=typeof metroTrip==='function'?metroTrip(a,b):null;
        const text=offline?(mode==='transit'?'下方是地铁线网估算，不含实时班次。':'可参考下方地铁换乘估算，或直接打开高德。'):has(a)&&has(b)?'请在高德中查看实际路线。':'请先在高德核对地点，或用地图标记更具体的位置。';
        out.innerHTML='<p class="wk-j-warn">'+esc(msg+text)+'</p>'+(offline?steps(offline):'');
      } finally {
        clearTimeout(deadline);
        if(n===run){again.disabled=false;out.setAttribute('aria-busy','false')}
      }
    }
    again.onclick=()=>load(mode);
    el('.wk-j-modes').onclick=e=>{const next=e.target.closest('[data-travel]')?.dataset.travel;if(next&&next!==mode&&Object.hasOwn(modes,next))load(next)};
    document.body.append(box);document.body.style.overflow='hidden';box.showModal();load(mode);
  }
  if(typeof document!=='undefined')document.addEventListener('click',e=>{
    const b=e.target.closest?.('button[data-journey]');if(!b||!r?.code)return;
    let locations;try{locations=JSON.parse(b.dataset.journey)}catch{return}
    if(Array.isArray(locations)&&locations.length===2)display(place(locations[0]),place(locations[1]),b.querySelector('span')?.textContent||'我的路线');
  });
  return button;
})();
function journey(a,b,label){return weekendJourney(a,b,label)}
