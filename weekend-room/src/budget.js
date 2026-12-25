// The numbers are the only named controls. Both handles use the same native
// range scale, with a shared drag surface for small screens and crossed taps.
const weekendBudget = (() => {
  const LIMIT=100000,STEP=10,normalMax=1500;
  const clean=(v,f)=>v==null||v===''||!Number.isFinite(+v)?f:Math.max(0,Math.min(LIMIT,Math.round(+v)));
  const scaleTo=x=>x<=normalMax?normalMax:Math.min(LIMIT,Math.ceil(x/(x>10000?5000:500))*(x>10000?5000:500));
  const fmt=n=>'¥'+n.toLocaleString('zh-CN');
  const caption=(a,b)=>fmt(a)+' – '+fmt(b);
  let pointer=null;
  function html(p={}){
    const top=clean(p?.budget,500),base=Math.min(clean(p?.budgetMin,100),top),ceiling=scaleTo(top);
    const num=(name,value,label)=>'<label><span>'+label+'</span><span class="wk-money"><i aria-hidden="true">¥</i><input type="number" inputmode="numeric" name="'+name+'" min="0" max="'+LIMIT+'" step="1" value="'+value+'" required aria-label="人均预算'+label+'，元"></span></label>';
    const range=(side,value,label)=>'<input class="wk-handle" type="range" data-side="'+side+'" min="0" max="'+ceiling+'" step="'+STEP+'" value="'+value+'" aria-label="人均预算'+label+'" aria-valuetext="'+value+' 元"><span class="wk-grip" aria-hidden="true"></span>';
    return '<div class="wk-budget" role="group" aria-label="人均预算" style="--b-start:'+(base*100/ceiling)+'%;--b-end:'+(top*100/ceiling)+'%">'+
      '<div class="wk-b-heading"><b>人均预算</b><output aria-live="polite" aria-atomic="true">'+caption(base,top)+'</output></div>'+
      '<div class="wk-b-rail"><div class="wk-track"><span class="wk-fill"></span>'+range('low',base,'偏好下限')+range('high',top,'最高限额')+'</div></div>'+
      '<div class="wk-b-numbers">'+num('budgetMin',base,'偏好下限')+num('budget',top,'最高限额')+'</div>'+
      '<small>可低于下限，不超过上限。交通费另计。</small></div>';
  }
  function fields(box){return [box.querySelector('[name="budgetMin"]'),box.querySelector('[name="budget"]')]}
  function display(box,retain=false){
    const [lo,hi]=fields(box),b=clean(hi.value,clean(hi.defaultValue,500)),a=Math.min(clean(lo.value,clean(lo.defaultValue,100)),b);
    const slider=box.querySelectorAll('.wk-handle'),cap=retain?Math.max(+slider[0].max,scaleTo(b)):scaleTo(b);
    const label=caption(a,b),out=box.querySelector('output');
    if(out.textContent!==label)out.textContent=label;
    box.style.setProperty('--b-start',a*100/cap+'%');box.style.setProperty('--b-end',b*100/cap+'%');
    for(const [i,value] of [a,b].entries()){
      const h=slider[i];h.max=String(cap);h.value=String(value);
      h.setAttribute('aria-valuemin',String(i?a:0));h.setAttribute('aria-valuemax',String(i?cap:b));
      h.setAttribute('aria-valuetext',value+' 元');h.setAttribute('aria-valuenow',String(value));
    }
  }
  function sync(root=document){
    if(root.matches?.('.wk-budget'))display(root);
    for(const x of root.querySelectorAll('.wk-budget'))display(x);
  }
  function viaHandle(box,i,value,announce){
    const [lo,hi]=fields(box),a=clean(lo.value,0),b=clean(hi.value,500);
    const x=clean(value,0);
    lo.value=String(i===0?Math.min(x,b):Math.min(a,b));
    hi.value=String(i===1?Math.max(x,a):b);
    display(box,true);
    if(announce)(i===0?lo:hi).dispatchEvent(new Event('input',{bubbles:true}));
  }
  function typed(input,box,finish){
    const [lo,hi]=fields(box);
    if(!finish&&input.value==='')return; // The native required validation stays in force.
    if(input.value===''){delete input.dataset.peer;return}
    const upper=input===hi;
    // Typing "2500" starts with "2": remember the prior lower preference
    // while editing, so the interim digits don't permanently lower it.
    if(upper&&input.dataset.peer==null)input.dataset.peer=String(clean(lo.value,0));
    const v=clean(input.value,0);
    if(upper){
      if(v!==Number(input.value)||finish)input.value=String(v);
      if(lo.value!=='')lo.value=String(Math.min(v,clean(input.dataset.peer,0)));
    }else{
      const next=Math.min(v,clean(hi.value,LIMIT));
      if(next!==Number(input.value)||finish)input.value=String(next);
    }
    if(finish)delete input.dataset.peer;
    display(box);
  }
  if(typeof document!=='undefined'){
    document.addEventListener('input',e=>{
      const t=e.target,box=t.closest?.('.wk-budget');if(!box||!e.isTrusted&&pointer?.box===box)return;
      if(t.matches('.wk-handle'))viaHandle(box,t.dataset.side==='high'?1:0,Number(t.value),false);
      else if(t.type==='number')typed(t,box,false);
    },true);
    document.addEventListener('focusout',e=>{const t=e.target,box=t.closest?.('.wk-budget');if(box&&t.type==='number')typed(t,box,true)},true);
    document.addEventListener('change',e=>{const t=e.target,box=t.closest?.('.wk-budget');if(box&&t.type==='number')typed(t,box,true)},true);
    document.addEventListener('reset',e=>{if(e.target.querySelector?.('.wk-budget'))setTimeout(()=>sync(e.target),0)});
    const move=e=>{
      const d=pointer;if(!d||d.id!==e.pointerId||!d.box.isConnected)return;
      const n=Math.max(0,Math.min(d.cap,Math.round((e.clientX-d.rect.left)*d.cap/(d.rect.width*STEP))*STEP));
      if(d.side===null){
        if(Math.abs(e.clientX-d.start)<2&&e.type==='pointerdown')return;
        d.side=e.clientX<d.start?0:1;d.box.querySelectorAll('.wk-handle')[d.side].focus({preventScroll:true});
      }
      viaHandle(d.box,d.side,n,true);
    };
    document.addEventListener('pointerdown',e=>{
      const rail=e.target.closest?.('.wk-b-rail');if(!rail||e.button!==0||!e.isPrimary)return;
      const box=rail.closest('.wk-budget'),track=rail.querySelector('.wk-track'),rect=track.getBoundingClientRect();
      if(!rect.width)return;
      e.preventDefault();
      if(document.activeElement?.matches('.wk-budget input[type=number]'))document.activeElement.blur();
      const [low,high]=fields(box),a=clean(low.value,0),b=clean(high.value,500),sliders=box.querySelectorAll('.wk-handle');
      const cap=+sliders[0].max,at=(e.clientX-rect.left)*cap/rect.width;
      const side=a===b&&Math.abs(at-a)*rect.width/cap<=12?null:Math.abs(at-a)<Math.abs(at-b)?0:1;
      pointer={box,side,cap,rect,id:e.pointerId,start:e.clientX};
      rail.setPointerCapture?.(e.pointerId);
      if(side!==null)sliders[side].focus({preventScroll:true});
      move(e);
    });
    document.addEventListener('pointermove',move);
    function finish(e){
      const d=pointer;if(!d||e.pointerId!==d.id)return;
      pointer=null;
      if(d.box.isConnected&&d.side!==null){
        const input=fields(d.box)[d.side];input.dispatchEvent(new Event('change',{bubbles:true}));
      }
    }
    for(const name of ['pointerup','pointercancel','lostpointercapture'])document.addEventListener(name,finish);
    if(typeof MutationObserver!=='undefined'){
      // The room replaces its form during a poll. Restore the slider from the
      // named inputs after the app restores the draft's FormData.
      new MutationObserver(records=>{
        if(pointer&&!pointer.box.isConnected)pointer=null;
        for(const record of records)for(const n of record.addedNodes){
          if(n.nodeType===1&&(n.matches('.wk-budget')||n.querySelector('.wk-budget')))sync(n);
        }
      }).observe(document.getElementById('app')||document.body||document.documentElement,{subtree:true,childList:true});
    }
  }
  return {html,sync};
})();
function budgetControl(p){return weekendBudget.html(p)}
function syncBudgetControls(root){weekendBudget.sync(root)}
