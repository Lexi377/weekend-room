const fs=require("node:fs"),vm=require("node:vm"),path=require("node:path"),assert=require("node:assert");
const page=fs.readFileSync(path.join(__dirname,"../周末有约_多人房间.html"),"utf8"),code=page.match(/<script>([\s\S]*)<\/script>/)[1];
const el={innerHTML:'',addEventListener(){},querySelectorAll(){return []},getElementById(){return null}};
const ctx={TextEncoder,crypto:global.crypto,URL,URLSearchParams,encodeURIComponent,console,clearTimeout,setTimeout(){},setInterval(){},location:{protocol:'file:',origin:'null',hash:'',pathname:'/preview',search:''},history:{replaceState(){}},document:{getElementById(n){return ['app','bund','wk-route-style'].includes(n)?el:null},addEventListener(){}},window:{scrollTo(){},addEventListener(){}},localStorage:{getItem(){},setItem(){}}};
vm.createContext(ctx);vm.runInContext(code,ctx);
assert(el.innerHTML.includes('创建房间'));const run=s=>vm.runInContext(s,ctx);
run(`r={code:'SAMPLE',me:'a',host:'a',date:'2026-12-20',name:'QA',cap:3,people:[{id:'a',nick:'lexi',pref:{origin:'宝山',wishes:'桌游',mode:'transit',budget:500,from:'12:00',until:'21:30'},likes:[]},{id:'b',nick:'lixy',pref:{origin:'五角场',wishes:'手工'}},{id:'c',nick:'hjw'}],phase:'areas',search:{id:'r',at:Date.now(),status:{amap:{state:'done',count:1},xhs:{state:'done',count:1},meituan:{state:'done',count:1}}},notes:[{title:'游玩体验',image:'https://img.xhscdn.com/sample',url:'https://www.xiaohongshu.com'}],chat:[],events:[],live:[{source:'amap',kind:'activity',category:'手工',name:'A',area:'浦东',url:'https://uri.amap.com'}],areas:[{name:'浦东',anchor:'A',reason:'地点',tradeoff:'地铁'}],choices:[],suggested:'13:00',deadline:'21:30'};render(false)`);
assert(el.innerHTML.includes('高德选点')&&el.innerHTML.includes('房主确认商圈')&&el.innerHTML.includes('游玩体验'));
run(`r.me='b';render(false)`);assert(!el.innerHTML.includes('房主确认商圈'));
run(`r.area='浦东';r.meet='13:00';r.point='A';r.choices=[{id:'p0',stops:[{slot:'下午',name:'A',type:'手工',price:80}],title:'方案',cost:80,reason:'当日'}];r.people[1].ballot=['p0'];render(false)`);
assert(el.innerHTML.includes('更新我的投票')&&!el.innerHTML.includes('房主确认路线'));
run(`r.me='a';render(false)`);assert(el.innerHTML.includes('房主确认路线'));
run(`r.final='p0';render(false)`);assert(el.innerHTML.includes('回程导航')&&el.innerHTML.includes('就这么定了'));
console.log('file:// script boot, host/member both stages, notes, directions, final UI passed')
run(`r={code:'SAMPLE',me:'a',host:'a',date:'2026-12-20',name:'QA',cap:3,people:[{id:'a',nick:'lexi',pref:{origin:'宝山',wishes:'桌游',mode:'transit',budget:500,from:'12:00',until:'21:30'},likes:[]}],phase:'areas',area:'',search:{id:'r',at:Date.now(),status:{amap:{state:'done',count:1},xhs:{state:'done',count:1},meituan:{state:'done',count:1}}},notes:[{title:'真实笔记测试',url:'https://www.xiaohongshu.com/explore/123456789012345abcdef123'}],chat:[],events:[],live:[{source:'meituan',kind:'activity',category:'手工',name:'门店测试',area:'徐家汇',url:'https://dpurl.cn/test'}],areas:[{name:'徐家汇',anchor:'徐家汇地铁站',range:'漕溪北路及周边',reason:'地点',tradeoff:'地铁',noteLinks:[]}],choices:[],suggested:'13:00',deadline:'21:30'};render(false)`);
assert(el.innerHTML.includes('美团 · 本轮商圈里的店')&&el.innerHTML.includes('门店测试')&&el.innerHTML.includes('https://dpurl.cn/test')&&el.innerHTML.includes('真实笔记测试')&&el.innerHTML.includes('徐家汇地铁站'));
run(`r.notes=[];r.live=[];r.search.status.xhs={state:'error',message:'需要扫码'};r.search.status.meituan={state:'error',message:'美团未返回'};render(false)`);
assert(el.innerHTML.includes('重试美团')&&el.innerHTML.includes('重试小红书')&&el.innerHTML.includes('徐家汇 攻略'));
console.log('PASS first stage actual notes and merchant display, fallback links and retry')

run(`r.area='徐家汇';r.phase='plans';r.meet='13:00';r.planning={status:'insufficient_candidates',reasons:['缺少可安排的晚餐餐厅，请增加餐饮候选或调整时间。']};render(false)`);
assert(el.innerHTML.includes('候选地点不足')&&el.innerHTML.includes('缺少可安排的晚餐餐厅'));
run(`r.planning=null;r.choices=[{id:'p0',stops:[{slot:'下午',start:'13:00',end:'15:00',duration:120,name:'门店测试',type:'手工',price:null},{slot:'晚餐',start:'17:00',end:'18:05',duration:65,name:'餐厅测试',price:60}],title:'完整方案',cost:100,informationMissing:['price'],reason:'路线'}];render(false)`);
assert(el.innerHTML.includes('至 15:00')&&el.innerHTML.includes('17:00–18:05')&&el.innerHTML.includes('预算尚不能完全确认'));
console.log('PASS structured empty-state reasons, source-price warning and actual stop times');
