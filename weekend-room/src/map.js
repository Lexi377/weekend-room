// The picker uses GCJ-02 throughout. Only browser GPS input is WGS-84.
// AMap Web Service static map is scale=1. The offline view is a station
// schematic, not a road map. No third-party tile requests are made here.
;(() => {
  const PI=Math.PI, rad=PI/180, clamp=(n,a,b)=>Math.max(a,Math.min(b,n));
  const round=n=>Math.round(n*1e6)/1e6;
  const valid=p=>p && p.lon>120.78 && p.lon<122.25 && p.lat>30.63 && p.lat<31.91;
  const pos=(lon,lat)=>({lon:round(+lon),lat:round(+lat)});
  const key=p=>p.lon.toFixed(6)+','+p.lat.toFixed(6);
  function pixels(p,z){
    const scale=256*2**z;
    return [(p.lon+180)*scale/360,(1-Math.asinh(Math.tan(p.lat*rad))/PI)*scale/2];
  }
  function shift(p,dx,dy,z){
    const [x,y]=pixels(p,z),scale=256*2**z;
    return pos((x+dx)/scale*360-180,Math.atan(Math.sinh(PI*(1-2*(y+dy)/scale)))/rad);
  }
  // Shanghai-only numerical approximation. Retain the browser's accuracy
  // estimate; show the chosen point for review before using it in a trip.
  function fromGPS(lon,lat){
    const x=lon-105,y=lat-35,a=6378245,e=.006693421622965943;
    const w=(i,j,k,l)=>(i*Math.sin(j*PI)+k*Math.sin(l*PI))*2/3;
    const t=w(20,6*x,20,2*x),s=Math.sqrt(Math.abs(x));
    const dy=-100+2*x+3*y+.2*y*y+.1*x*y+.2*s+t+w(20,y,40,y/3)+w(160,y/12,320,y/30);
    const dx=300+x+2*y+.1*x*x+.1*x*y+.1*s+t+w(20,x,40,x/3)+w(150,x/12,300,x/30);
    const m=1-e*Math.sin(lat*rad)**2;
    return pos(lon+dx*Math.sqrt(m)/(a*Math.cos(lat*rad)*rad),lat+dy*m**1.5/(a*(1-e)*rad));
  }
  function installStyle(){
    if(document.getElementById('wk-geo-style'))return;
    const style=document.createElement('style');
    style.id='wk-geo-style';
    style.textContent=`
    .wkgeo{--gg:var(--green,#175c45);--ggt:var(--ink,#183f35);--ggm:var(--muted,#536961);--ggb:var(--rule,#d6dfd5);font:inherit;color:var(--ggt);background:var(--paper,#fffefa);margin:auto;position:fixed;inset:0;border:0;border-radius:22px;width:min(680px,calc(100vw - 32px));max-width:100vw;max-height:94vh;max-height:94dvh;padding:0;box-shadow:0 14px 86px #1e342f3d;overscroll-behavior:contain;overflow:auto}
    .wkgeo::backdrop{background:rgba(13,39,32,.48)}
    .wkgeo *{box-sizing:border-box}
    .wkgeo-inner{padding:20px 24px 16px;display:grid;gap:12px;grid-template-columns:minmax(0,1fr)}
    .wkgeo-row{display:flex;align-items:center;justify-content:space-between;gap:9px;min-width:0}
    .wkgeo h2{margin:0;font-size:1.22rem;line-height:1.4}
    .wkgeo button{flex:none;white-space:nowrap;line-height:1.3;font-size:.932rem}
    .wkgeo .wkgeo-soft,.wkgeo .wkgeo-clear{padding:5px 10px;min-height:38px;color:var(--gg);background:var(--mint,#e9f1e6);border:0}
    .wkgeo .wkgeo-clear{font:400 25px/1 system-ui;background:transparent;color:var(--ggm);width:38px;height:38px}
    .wkgeo .wkgeo-clear:hover,.wkgeo .wkgeo-soft:hover{background:#dceae0}
    .wkgeo form{margin:0;position:relative;display:flex;gap:8px}
    .wkgeo form input:not([type=checkbox]){flex:1;min-width:0;min-height:44px;width:0;border-radius:10px}
    .wkgeo .wkgeo-search{padding:8px 18px}
    .wkgeo-finds{position:absolute;left:0;right:0;top:calc(100% + 5px);max-height:min(32vh,260px);max-height:min(32dvh,260px);overflow-y:auto;overscroll-behavior:contain;z-index:5;border:1px solid var(--ggb);border-radius:12px;box-shadow:0 6px 30px #284f3f20;background:var(--paper,#fff)}
    .wkgeo .wkgeo-finds button{display:grid;text-align:left;justify-items:start;justify-content:stretch;gap:2px;width:100%;background:none;min-height:50px;white-space:normal;border:0;border-radius:0;color:var(--ggt);padding:10px 14px}
    .wkgeo .wkgeo-finds button+button{border-top:1px solid #e1e6de}
    .wkgeo .wkgeo-finds button:hover,.wkgeo .wkgeo-finds button:focus-visible{background:#e5f1e8;outline-offset:-3px}
    .wkgeo small,.wkgeo .wkgeo-msg,.wkgeo .wkgeo-hint{display:block;margin:0;font-size:.81rem;color:var(--ggm);line-height:1.5;overflow-wrap:anywhere}
    .wkgeo .wkgeo-msg{min-height:1.5em;margin-top:-2px}
    .wkgeo .wkgeo-msg[data-bad=true]{color:#994223}
    .wkgeo .wkgeo-hint{font-size:.77rem}
    .wkgeo-map{height:clamp(206px,36vh,330px);height:clamp(206px,36dvh,330px);position:relative;border-radius:14px;overflow:hidden;background:#ecf2e9;isolation:isolate;user-select:none;-webkit-user-select:none}
    .wkgeo-scene,.wkgeo-layer,.wkgeo-rail,.wkgeo-img{position:absolute;inset:0;width:100%;height:100%}
    .wkgeo-scene{touch-action:none;cursor:crosshair;outline-offset:-3px}
    .wkgeo-scene:focus-visible{outline:3px solid #74a58c}
    .wkgeo-layer{pointer-events:none}
    .wkgeo-pin{position:absolute;display:block;width:32px;height:41px;pointer-events:none;transform:translate(-50%,-100%);filter:drop-shadow(0 2px 2px #183f3538)}
    .wkgeo .wkgeo-zoom{position:absolute;right:10px;top:11px;display:grid;background:white;border-radius:11px;box-shadow:0 1px 8px #1e44332e;overflow:hidden}
    .wkgeo .wkgeo-zoom button{padding:0;background:white;color:var(--ggt);border:0;border-radius:0;font:500 23px/1 system-ui;width:40px;height:40px;min-height:40px;letter-spacing:0}
    .wkgeo .wkgeo-zoom button+button{border-top:1px solid var(--ggb)}
    .wkgeo .wkgeo-zoom button:hover{background:#f1f6ee}
    .wkgeo .wkgeo-map .wkgeo-locate{position:absolute;top:11px;left:11px;padding:8px 12px;min-height:39px;background:white;color:var(--gg);box-shadow:0 1px 8px #1e44332e;font-size:.88rem;gap:7px}
    .wkgeo-source{display:flex;justify-content:space-between;align-items:center;flex-wrap:wrap;gap:4px 8px;margin-top:-6px}
    .wkgeo .wkgeo-source a,.wkgeo .wkgeo-source button{padding:3px 0;min-height:0;font:inherit;color:var(--gg);background:none;border:0;text-decoration:underline;text-underline-offset:3px}
    .wkgeo .wkgeo-source small,.wkgeo .wkgeo-source span{font-size:.77rem;line-height:1.55}
    .wkgeo-source span{color:var(--ggm)}
    .wkgeo .wkgeo-out{padding:13px 0 0;border-top:1px solid var(--ggb)}
    .wkgeo .wkgeo-out>div{min-width:0;flex:1}
    .wkgeo .wkgeo-out b{display:block;font-size:1rem;overflow-wrap:anywhere;line-height:1.4}
    .wkgeo .wkgeo-out small{margin-top:3px;font-variant-numeric:tabular-nums}
    .wkgeo .wkgeo-ok{padding:11px 16px}
    .wkgeo .wkgeo-hint a{color:var(--gg)}
    @media(max-width:570px){
     .wkgeo{width:100%;max-height:98vh;max-height:98dvh;border-radius:22px 22px 0 0;margin:auto 0 0;inset:auto 0 0}
     .wkgeo-inner{padding:12px 16px max(16px,env(safe-area-inset-bottom));gap:10px}
     .wkgeo .wkgeo-out{align-items:stretch;flex-direction:column;gap:11px;padding-top:11px}
     .wkgeo .wkgeo-ok{width:100%}
     .wkgeo .wkgeo-search{padding-inline:14px}
     .wkgeo .wkgeo-map{height:clamp(184px,34dvh,310px)}
     .wkgeo .wkgeo-finds{max-height:min(30dvh,215px)}
     .wkgeo .wkgeo-source{margin-top:-4px}
    }
    @media(max-height:540px){.wkgeo .wkgeo-map{height:170px}.wkgeo-inner{gap:8px}}
    @media(prefers-reduced-motion:no-preference){.wkgeo[open]{animation:wkgeo-show .16s ease-out}@keyframes wkgeo-show{from{transform:translateY(8px);opacity:.6}to{transform:none;opacity:1}}}
    `;
    document.head.append(style);
  }

  window.openOriginMap=function({origin='',lon,lat,onChoose}={}){
    installStyle();
    document.querySelector('dialog.wkgeo')?.wkgeoClose?.();
    const box=document.createElement('dialog');
    box.className='wkgeo';
    box.setAttribute('aria-labelledby','wkgeo-title');
    box.innerHTML=`<div class="wkgeo-inner">
      <div class="wkgeo-row"><h2 id="wkgeo-title">选择我的出发点</h2>
        <button type="button" class="wkgeo-clear" aria-label="关闭地点选择">×</button></div>
      <form role="search" autocomplete="off">
        <input type="search" placeholder="地铁口、校门或街道门牌" maxlength="65" aria-label="搜索上海地点" enterkeyhint="search" aria-controls="wkgeo-finds" aria-expanded="false">
        <button class="wkgeo-search">搜索</button>
        <div id="wkgeo-finds" class="wkgeo-finds" aria-label="搜索结果" hidden></div>
      </form>
      <p class="wkgeo-msg" role="status" aria-live="polite"></p>
      <div class="wkgeo-map">
        <div class="wkgeo-scene" tabindex="0" role="group" aria-label="上海选点地图。方向键移动，回车选择中心，加减键缩放。">
          <div class="wkgeo-layer">
            <canvas class="wkgeo-rail" aria-hidden="true"></canvas>
            <img class="wkgeo-img" draggable="false" alt="高德地图" hidden>
            <svg class="wkgeo-pin" viewBox="0 0 34 44" aria-hidden="true" hidden><path d="M17 42C14 37 2 24 2 17a15 15 0 1 1 30 0c0 7-12 20-15 25Z" stroke="#fff" stroke-width="2.5" fill="#cc552a"/><circle cx="17" cy="17" r="6" fill="white"/></svg>
          </div>
        </div>
        <button type="button" class="wkgeo-locate"><svg width="17" height="17" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" aria-hidden="true"><circle cx="12" cy="12" r="8"/><path d="M12 0v5m0 14v5M0 12h5m14 0h5"/><circle cx="12" cy="12" r="2.5" fill="currentColor"/></svg><span>定位到我</span></button>
        <div class="wkgeo-zoom"><button type="button" aria-label="放大地图">+</button><button type="button" aria-label="缩小地图">−</button></div>
      </div>
      <div class="wkgeo-source"><span><span class="wkgeo-provider"></span> <button class="wkgeo-retry" type="button" hidden>重试</button></span><small><a class="wkgeo-link" target="_blank" rel="noopener noreferrer" hidden>在高德核对 ↗</a></small></div>
      <div class="wkgeo-row wkgeo-out"><div><b></b><small></small></div><button type="button" class="wkgeo-ok" disabled>设为出发点</button></div>
      <p class="wkgeo-hint">点“定位到我”才会获取位置。选点时由本站和高德查询。提交后，组员看不到你的详细起点。 <a class="wkgeo-credit" target="_blank" rel="noopener noreferrer" href="https://github.com/Naptie/openmetro/tree/027535bc4977ed11637767039fbcea0de8acfd67/data/cn-shanghai">地铁数据来源</a></p>
    </div>`;
    const el=sel=>box.querySelector(sel);
    const q=el('input'),finds=el('.wkgeo-finds'),message=el('.wkgeo-msg'),scene=el('.wkgeo-scene'),layer=el('.wkgeo-layer'),rail=el('canvas'),image=el('.wkgeo-img'),pin=el('.wkgeo-pin'),provider=el('.wkgeo-provider'),retry=el('.wkgeo-retry'),locate=el('.wkgeo-locate'),linkOut=el('.wkgeo-link'),ok=el('.wkgeo-ok');
    q.value=String(origin||'').slice(0,65);
    const anchor=typeof r==='object'&&r?r.code:'',identity=typeof localKey==='string'?localKey:'';
    const metro=typeof METRO==='object'?METRO:{stations:[],lines:[]};
    const transport=metro.stations.map(s=>({...s,name:s.name+'地铁站',routes:new Set()}));
    for(const line of metro.lines)for(const n of line.stops)transport[n]?.routes.add(line.name);
    for(const t of transport)t.address='地铁 '+Array.from(t.routes).join(' / ');
    const stationNames=new Set(metro.stations.map(p=>p.name));
    const local=[...transport,...Object.entries(typeof POINTS==='object'?POINTS:{}).filter(([name])=>!stationNames.has(name)).map(([name,[lon,lat]])=>({name,lon,lat,address:'上海常用地点'})),...(typeof CATALOG==='object'?CATALOG.shops||[]:[]).filter(valid)].filter(valid);
    const stationName=n=>String(n||'').trim().replace(/^上海市/,'').replace(/[（(]?地铁站[）)]?$|站$/,'');
    const getLocal=k=>{
      const x=stationName(k).toLowerCase();
      if(!x)return [];
      return local.filter(v=>v.name.toLowerCase().includes(x)||String(v.address||'').includes(x))
        .sort((a,b)=>(stationName(a.name)===x?0:a.name.startsWith(x)?1:2)-(stationName(b.name)===x?0:b.name.startsWith(x)?1:2)).slice(0,7);
    };
    const start=valid({lon,lat})?pos(lon,lat):null;
    const seed=getLocal(q.value).find(v=>stationName(v.name)===stationName(q.value));
    const initial=seed||transport.find(v=>v.name==='人民广场地铁站')||{lon:121.4736,lat:31.2328};
    let center=start||pos(initial.lon,initial.lat),zoom=start?16:seed?15:12,selected=null,drag=null,tapTargets=[];
    let mapRun=0,userRun=0,findRun=0,geoRun=0,live=false,failed=false,closed=false,blobUrl='',drawTimer,wheelTimer,work=null;
    const aborters=new Set(),oldOverflow=document.body.style.overflow;
    const say=(s,bad=false)=>{message.textContent=s;message.dataset.bad=String(bad)};
    function hideResults(){finds.hidden=true;q.setAttribute('aria-expanded','false')}
    function close(){box.close();dispose()}
    box.wkgeoClose=close;
    function dispose(){
      if(closed)return;closed=true;mapRun++;userRun++;geoRun++;findRun++;
      clearTimeout(drawTimer);clearTimeout(wheelTimer);observer?.disconnect();
      for(const a of aborters)a.abort();
      if(blobUrl)URL.revokeObjectURL(blobUrl);
      document.body.style.overflow=oldOverflow;box.remove();
    }
    function pointLabel(p){
      return p.name||'地图选点 '+key(p);
    }
    function output(p){
      selected=p;
      ok.disabled=!p;linkOut.hidden=!p;
      el('.wkgeo-out b').textContent=p?pointLabel(p):'请搜索地点，或直接点地图';
      el('.wkgeo-out small').textContent=p?[p.address&&p.address!==p.name?p.address:'',p.accuracy?'定位精度约 '+p.accuracy+' 米':'',key(p)].filter(Boolean).join(' · '):'可以拖动地图，再放大确认具体位置。';
      if(p)linkOut.href='https://uri.amap.com/marker?position='+key(p)+'&name='+encodeURIComponent(p.name||'选定地点')+'&src=weekend&coordinate=gaode&callnative=0';
      positionPin();
    }
    function atPoint(p){
      const [a,b]=pixels(center,zoom),[x,y]=pixels(p,zoom);
      return [x-a+scene.clientWidth/2,y-b+scene.clientHeight/2];
    }
    function positionPin(){
      pin.toggleAttribute('hidden',!selected);pin.style.display=selected?'block':'none';
      if(!selected)return;const [x,y]=atPoint(selected);
      pin.style.left=x+'px';pin.style.top=y+'px';
    }
    async function call(payload,binary=false,externalSignal){
      const a=externalSignal||new AbortController();aborters.add(a);
      const timeout=setTimeout(()=>a.abort(),binary?7600:9000);
      try{
        const response=await fetch(BASE+'/api/geo',{method:'POST',credentials:'omit',referrerPolicy:'no-referrer',headers:{'Content-Type':'application/json'},signal:a.signal,body:JSON.stringify({...payload,code:anchor,key:identity})});
        if(!response.ok)throw Error('Unavailable');
        if(!binary)return await response.json();
        const b=await response.blob();if(!/^image\/(png|jpeg|webp|gif)/i.test(b.type))throw Error('Map');return b;
      }finally{aborters.delete(a);clearTimeout(timeout)}
    }
    // Plot only georeferenced station nodes and adjacent stops. Lines between
    // stations are schematic; labels are collision-tested at the current zoom.
    function schematic(){
      const w=scene.clientWidth,h=scene.clientHeight,dpr=Math.min(devicePixelRatio||1,2);
      if(!w||!h)return;
      rail.width=Math.round(w*dpr);rail.height=Math.round(h*dpr);
      const c=rail.getContext('2d');if(!c)return;
      c.scale(dpr,dpr);c.fillStyle='#edf3ec';c.fillRect(0,0,w,h);
      const points=transport.map(atPoint);tapTargets=[];
      c.lineCap='round';c.lineJoin='round';c.lineWidth=zoom<11?2:zoom===11?3:4;
      c.globalAlpha=.67;
      for(const line of metro.lines){
        c.strokeStyle=line.color;c.beginPath();
        line.stops.forEach((i,k)=>{if(points[i])k?c.lineTo(...points[i]):c.moveTo(...points[i])});c.stroke();
      }
      c.globalAlpha=1;
      const obstacles=[[0,0,116,57],[w-55,0,w,99],[0,h-31,84,h]];
      if(selected){const [x,y]=atPoint(selected);obstacles.push([x-16,y-41,x+16,y+1])}
      const visible=[];
      for(let i=0;i<transport.length;i++){
        const [x,y]=points[i],s=transport[i],hub=s.routes.size>1;
        if(x<0||y<0||x>w||y>h)continue;
        c.beginPath();c.arc(x,y,hub?4:2.8,0,2*PI);c.fillStyle='#fdfdf9';c.fill();
        c.strokeStyle=hub?'#175340':'#618978';c.lineWidth=1.5;c.stroke();
        visible.push({s,x,y,hub});
      }
      visible.sort((a,b)=>b.s.routes.size-a.s.routes.size||Math.hypot(a.x-w/2,a.y-h/2)-Math.hypot(b.x-w/2,b.y-h/2));
      c.font='600 12px system-ui, sans-serif';c.textBaseline='middle';
      for(const {x,y,s,hub}of visible){
        const label=s.name.slice(0,-3),len=c.measureText(label).width;
        tapTargets.push({x,y,s});
        if(zoom<=10&&!hub)continue;
        for(const [u,v] of [[x+7,y-7],[x-len-7,y-7],[x-len/2,y+15],[x-len/2,y-16]]){
          const a=u-3,b=v-9,d=u+len+3,e=v+9;
          if(a<0||d>w||b<0||e>h||obstacles.some(([l,t,r,bm])=>a<r&&d>l&&b<bm&&e>t))continue;
          c.lineWidth=3.5;c.strokeStyle='#f6faf4';c.strokeText(label,u,v);c.fillStyle='#2b5447';c.fillText(label,u,v);
          obstacles.push([a,b,d,e]);tapTargets.push({a,b,d,e,s});break;
        }
      }
      if(!visible.length){c.fillStyle='#607a6f';c.textAlign='center';c.fillText('附近没有站点，缩小查看周边',w/2,h*.8)}
      const mpp=156543.03*Math.cos(center.lat*rad)/2**zoom;
      const scale=[10,20,50,100,200,500,1000,2000,5000,10000,20000].filter(n=>n/mpp<63).pop()||10;
      c.font='11px system-ui,sans-serif';c.textAlign='left';c.fillStyle='#284d42';c.fillRect(11,h-10,scale/mpp,2);
      c.fillText(scale>=1000?scale/1000+' km':scale+' m',11,h-19);
    }
    function draw(wait=100){
      const n=++mapRun;clearTimeout(drawTimer);work?.abort();
      live=false;image.hidden=true;rail.hidden=false;retry.hidden=!failed;
      const width=scene.clientWidth,height=scene.clientHeight;
      if(!width||!height)return;
      positionPin();schematic();
      provider.textContent=failed?'高德暂不可用 · 地铁示意图':'地铁示意图 · 高德加载中…';
      if(failed)return;
      const focus={...center,zoom,width,height};
      drawTimer=setTimeout(async()=>{
        work=new AbortController();let url='';
        try{
          const blob=await call({action:'map',...focus},true,work);
          if(n!==mapRun)return;
          url=URL.createObjectURL(blob);const temp=new Image();temp.src=url;await temp.decode();
          if(n!==mapRun)return;
          if(Math.abs(temp.naturalWidth-width)>1||Math.abs(temp.naturalHeight-height)>1)throw Error('Invalid map size');
          if(blobUrl)URL.revokeObjectURL(blobUrl);blobUrl=url;url='';
          image.src=blobUrl;image.hidden=false;rail.hidden=true;live=true;provider.textContent='高德地图 · 点击选点，拖动平移';
        }catch{
          if(n!==mapRun)return;
          failed=true;if(zoom>14)zoom=14;draw();
        }finally{if(url)URL.revokeObjectURL(url)}
      },wait);
    }
    function list(items,source){
      finds.replaceChildren();let size=0;
      const seen=new Set();
      for(const v of items){
        if(!v?.name||!valid(v)||size>=8)continue;
        const p={...pos(v.lon,v.lat),name:String(v.name).slice(0,65),address:String(v.address||'').slice(0,120)};
        if(seen.has(p.name))continue;
        seen.add(p.name);size++;
        const b=document.createElement('button'),t=document.createElement('span'),d=document.createElement('small');b.type='button';
        t.textContent=p.name;d.textContent=[source,p.address].filter(Boolean).join(' · ');b.append(t,d);
        b.onclick=()=>{stopGps();userRun++;findRun++;hideResults();center=pos(p.lon,p.lat);zoom=failed?14:16;q.value=p.name;output(p);say('已选中地点，可以放大地图微调。');draw();q.blur()};
        finds.append(b);
      }
      finds.hidden=!size;q.setAttribute('aria-expanded',size?'true':'false');finds.scrollTop=0;return size;
    }
    function stopGps(){geoRun++;locate.disabled=false;locate.querySelector('span').textContent='定位到我'}
    function chooseAt(p,accuracy=0,move=false){
      if(!valid(p)){say('请选择上海范围内的位置。',true);return}
      stopGps();findRun++;hideResults();const n=++userRun;
      if(move){center=pos(p.lon,p.lat);zoom=failed?14:16}
      const chosen={...pos(p.lon,p.lat),accuracy};
      q.value='';output(chosen);say('已标记坐标，正在查附近的地址…');
      if(move)draw();
      call({action:'reverse',lon:chosen.lon,lat:chosen.lat}).catch(()=>({})).then(data=>{
        if(n!==userRun)return;
        const first=data.items?.[0];
        if(data.source==='amap'&&first&&(first.name||first.address)){
          chosen.name=String(first.name||first.address).slice(0,65);chosen.address=String(first.address||'').slice(0,120);
          say('已保留标记的位置，请核对附近地址。');
        }else{
          let best=Infinity,target=null;
          for(const v of local){
            const d=Math.hypot((v.lon-chosen.lon)*95300,(v.lat-chosen.lat)*111200);
            if(d<best){best=d;target=v}
          }
          if(best<900){chosen.name=String(target.name).slice(0,60)+'附近';chosen.address='与'+target.name+'直线距离约 '+Math.max(1,Math.round(best))+' 米'}
          say('已保留标记坐标，具体门牌请在高德核对。');
        }
        output(chosen);q.value=chosen.name||'';
      }).catch(()=>{if(n===userRun)say('未查到门牌，仍可按坐标选点并在高德核对。')});
    }
    async function search(){
      const keyword=q.value.trim();
      if(!keyword){q.focus();say('请输入想查找的上海地点。',true);return}
      const pair=keyword.match(/^([\d.]+)[，,\s]+([\d.]+)$/);
      if(pair){chooseAt(pos(pair[1],pair[2]),0,true);return}
      stopGps();userRun++;const n=++findRun;hideResults();output(null);say('正在查找上海地点…');q.blur();
      let data;
      try{data=await call({action:'search',keyword})}catch{data={}}
      if(n!==findRun)return;
      const exact=data.source==='amap'&&(data.items||[]).some(valid);
      const num=list(exact?data.items:[...getLocal(keyword),...(data.items||[]).filter(v=>!stationNames.has(v.name))],exact?'高德':'地铁线网');
      if(!num)say(exact||data.source==='amap'?'未找到匹配地点，请试试更具体的校门、路名或地铁站。':'高德查询暂不可用，试试地铁站名或直接在图上选点。',true);
      else say('请选择一条匹配的地点。');
    }
    function locateMe(){
      hideResults();findRun++;userRun++;stopGps();
      if(!window.isSecureContext||!navigator.geolocation){say('此浏览器无法定位，请打开 HTTPS 在线版或手动选点。',true);return}
      locate.disabled=true;locate.querySelector('span').textContent='定位中…';say('允许浏览器使用你的位置后，将在地图上标记。');
      const n=geoRun;
      const error=e=>{if(n!==geoRun)return;stopGps();say(e.code===1?'未获得定位权限，可搜索地点或在图上选点。':e.code===3?'定位超时，请再试一次或手动选点。':'暂时无法定位，可以搜索校门或地铁站。',true)};
      try{navigator.geolocation.getCurrentPosition(({coords:c})=>{
        if(n!==geoRun)return;stopGps();
        if(!valid({lon:c.longitude,lat:c.latitude})){say('当前定位不在上海，请手动选择上海的位置。',true);return}
        chooseAt(fromGPS(c.longitude,c.latitude),Math.ceil(c.accuracy)||0,true);
      },error,{enableHighAccuracy:true,timeout:11000,maximumAge:60000})}catch{error({code:1})}
    }
    function pan(dx,dy){const next=shift(center,dx,dy,zoom);if(!valid(next)){say('请在上海范围内移动。',true);return}center=next;draw(160)}
    function scale(delta,delay=100){
      const z=clamp(zoom+delta,9,17);if(z===zoom)return;
      zoom=z;draw(delay);
    }
    function tap(x,y){
      if(!live){
        const hit=tapTargets.find(v=>v.a!=null&&x>=v.a&&x<=v.d&&y>=v.b&&y<=v.e)||
          tapTargets.filter(v=>v.x!=null&&Math.hypot(x-v.x,y-v.y)<8).sort((a,b)=>Math.hypot(x-a.x,y-a.y)-Math.hypot(x-b.x,y-b.y))[0];
        if(hit){
          const t=hit.s;stopGps();userRun++;findRun++;hideResults();
          output({...pos(t.lon,t.lat),name:t.name,address:t.address});q.value=t.name;say('已选中地铁站，具体出口可在高德核对。');return;
        }
      }
      chooseAt(shift(center,x-scene.clientWidth/2,y-scene.clientHeight/2,zoom));
    }
    const observer=typeof ResizeObserver==='function'?new ResizeObserver(()=>draw(140)):null;
    q.oninput=()=>{
      stopGps();findRun++;userRun++;output(null);const keyword=q.value.trim();
      if(!keyword){hideResults();say('输入地名或在地图上点击选点。');return}
      const count=list(getLocal(keyword),'地铁线网');say(count?'可先选常用地点，或点搜索查高德。':'点“搜索”查询高德，或输入高德经纬度。');
    };
    q.onkeydown=e=>{if(e.key==='ArrowDown'&&!finds.hidden){e.preventDefault();finds.firstChild.focus()}};
    finds.onkeydown=e=>{if(e.key==='ArrowDown'||e.key==='ArrowUp'){e.preventDefault();(e.key==='ArrowDown'?e.target.nextElementSibling||finds.firstChild:e.target.previousElementSibling||q).focus()}};
    el('form').onsubmit=e=>{e.preventDefault();search()};
    el('.wkgeo-clear').onclick=close;locate.onclick=locateMe;
    retry.onclick=()=>{failed=false;draw(0)};
    el('.wkgeo-zoom button').onclick=()=>scale(1);
    el('.wkgeo-zoom button:last-child').onclick=()=>scale(-1);
    ok.onclick=()=>{
      if(!selected)return;
      const {lon,lat}=selected,name=pointLabel(selected).slice(0,65);
      close();onChoose?.({name,lon,lat});
    };
    scene.onkeydown=e=>{
      const dp={ArrowUp:[0,-92],ArrowDown:[0,92],ArrowLeft:[-105,0],ArrowRight:[105,0]}[e.key];
      if(dp)pan(...dp);else if(['Enter',' '].includes(e.key))tap(scene.clientWidth/2,scene.clientHeight/2);
      else if(['+','=','-'].includes(e.key))scale(e.key==='-'?-1:1);else return;
      e.preventDefault();
    };
    scene.addEventListener('wheel',e=>{e.preventDefault();if(wheelTimer)return;scale(e.deltaY<0?1:-1,220);wheelTimer=setTimeout(()=>wheelTimer=null,110)},{passive:false});
    scene.onpointerdown=e=>{
      if(!e.isPrimary||e.button!==0)return;
      hideResults();q.blur();drag={id:e.pointerId,x:e.clientX,y:e.clientY};scene.setPointerCapture(e.pointerId);
    };
    scene.onpointermove=e=>{
      if(drag?.id!==e.pointerId)return;
      const x=e.clientX-drag.x,y=e.clientY-drag.y;
      if(Math.hypot(x,y)>4){scene.style.cursor='grabbing';layer.style.transform='translate('+x+'px,'+y+'px)'}
    };
    scene.onpointercancel=()=>{drag=null;scene.style.cursor='';layer.style.transform=''};
    scene.onpointerup=e=>{
      if(drag?.id!==e.pointerId)return;
      const dx=e.clientX-drag.x,dy=e.clientY-drag.y,rect=scene.getBoundingClientRect();
      scene.onpointercancel();if(Math.hypot(dx,dy)>4)pan(-dx,-dy);else tap(e.clientX-rect.left,e.clientY-rect.top);
    };
    box.addEventListener('pointerdown',e=>{
      if(!el('form').contains(e.target))hideResults();
      if(e.target===box){const b=box.getBoundingClientRect();if(e.clientX<b.left||e.clientX>b.right||e.clientY<b.top||e.clientY>b.bottom)close()}
    });
    box.addEventListener('cancel',e=>{if(!finds.hidden){e.preventDefault();hideResults();q.focus()}});
    box.addEventListener('close',dispose,{once:true});
    document.body.append(box);document.body.style.overflow='hidden';
    box.showModal();el('.wkgeo-clear').focus({preventScroll:true});
    observer?.observe(scene);
    output(start?{...start,name:q.value}:null);
    if(q.value&&!start)say('点“搜索”查询具体地点，或在图上标出位置。');
    else say('搜索上海地点，也可以直接在图上选点。');
    draw();
  };
})();
