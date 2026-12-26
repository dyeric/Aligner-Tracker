// 화면 맞춤 시험: 넘치는 만큼만 스크롤되고 옆으로 움직이지 않는지 본다. 아이폰의 튕김 자체는 Chromium에서 재현되지 않으므로 막는 설정만 확인한다.
const {chromium,devices}=require('playwright'),fs=require('fs'),assert=require('assert');
// [이름, 너비, 높이, 위 여백, 아래 여백]. 여백은 홈 화면 앱에서 시계와 홈 막대가 차지하는 자리
const SIZE=[['13-app',390,844,47,34],['13-safari',390,664,0,0],['16-app',393,852,59,34],['max-app',430,932,59,34],['se3-app',375,667,20,0],['se1-app',320,568,20,0]];
const T=x=>+new Date(x+':00+09:00');
const data={normal:{s:'2026-12-24T00:00',e:null},due:{s:'2026-12-17T00:00',e:null},long:{s:'2026-12-24T00:00',e:T('2026-12-25T13:00')}};
(async()=>{const b=await chromium.launch(),er=[],log=[];fs.mkdirSync('shots',{recursive:true});
await Promise.all(SIZE.map(async([k,width,height,top,bottom])=>{const cx=await b.newContext({...devices['iPhone 13'],viewport:{width,height},deviceScaleFactor:1,timezoneId:'Asia/Seoul',locale:'ko-KR',serviceWorkers:'block'}),p=await cx.newPage();p.on('pageerror',e=>er.push(k+' '+e.message));
// 아이폰 홈 화면 앱처럼 svh는 시계 자리만큼 짧고 lvh는 화면 전체다
const app=k.endsWith('-app');if(app)await p.addInitScript(()=>Object.defineProperty(navigator,'standalone',{value:true}));
const html=fs.readFileSync('docs/index.html','utf8').replaceAll(/\b([\d.]+)svh/g,(m,n)=>app?n*(height-top)/100+'px':m).replaceAll('100lvh',height+'px').replaceAll('env(safe-area-inset-top)',top+'px').replaceAll('env(safe-area-inset-bottom)',bottom+'px');
await p.route('**/*',r=>new URL(r.request().url()).pathname==='/'&&r.request().url().startsWith('http://app.test')?r.fulfill({contentType:'text/html',body:html}):r.abort());
await p.clock.install({time:new Date('2026-12-25T15:00:12+09:00')});
const open=async o=>{await p.goto('http://app.test/');await p.evaluate(o=>o?localStorage['aligner.v1']=JSON.stringify(o):localStorage.clear(),o);await p.reload();await p.waitForTimeout(50)};
const look=async(name,sel='html')=>{await p.waitForTimeout(60);const m=await p.evaluate(sel=>{const e=document.querySelector(sel),c=getComputedStyle(e),over=e.scrollHeight-e.clientHeight,typing=!!document.activeElement?.matches('input,textarea');
const bad=[...e.querySelectorAll('*')].filter(x=>{const r=x.getBoundingClientRect();return r.width&&!x.closest('svg')&&(r.left<-1||r.right>innerWidth+1)}).map(x=>x.tagName+'#'+x.id+'.'+x.className);
e.scrollTo(50,99999);const x=e.scrollLeft,last=sel==='html'&&!document.querySelector('nav').hidden?Math.round(document.querySelector('nav').getBoundingClientRect().top-Math.max(...[...document.querySelectorAll('main button,main p,main .mut')].filter(q=>q.offsetParent).map(q=>q.getBoundingClientRect().bottom))):null;e.scrollTo(0,0);
const nav=document.querySelector('nav').getBoundingClientRect(),row=document.querySelector('#t-undo').getBoundingClientRect();return{end:nav.height?innerHeight-nav.bottom:0,gap:row.height&&e.scrollHeight<=innerHeight?nav.top-row.bottom:null,x,over,wide:e.scrollWidth-e.clientWidth,bad,last,typing,fit:e.classList.contains('fit'),touch:c.touchAction,os:c.overscrollBehaviorY}},sel);
const w=k+' '+name;log.push(w.padEnd(28)+' 넘침 '+m.over);assert.equal(m.x,0,w);assert.equal(m.end,0,w+' 메뉴 아래가 빔');if(m.gap!==null&&sel==='html')assert(m.gap<=12,w+' 메뉴 위가 빔 '+m.gap);assert(m.wide<=0,w+' 옆으로 '+m.wide);assert.deepEqual(m.bad,[],w);assert.equal(m.os,'none',w);assert.equal(m.fit,m.over<=1&&!m.typing,w);assert.equal(m.touch,m.fit?'pinch-zoom':'pan-y pinch-zoom',w);if(m.last!==null)assert(m.last>=6,w+' 메뉴에 가림 '+m.last);await p.screenshot({path:`shots/fit-${k}-${name}.png`});return m};
// 켠 직후의 짧은 화면: 문서가 화면 전체 높이여야 iOS가 끝까지 늘려 준다
if(app){await p.setViewportSize({width,height:height-top});for(const o of[null,{v:1,goal:22,cycle:7,total:24,mode:'dark',since:T('2026-12-25T00:00'),outs:[],trays:[{n:3,set:1,s:T('2026-12-25T00:00'),e:null,x:0}]}]){await open(o);for(const v of o?['today','log','week','tray']:['']){if(v)await p.click(`[data-v=${v}]`);const h=await p.evaluate(()=>document.documentElement.scrollHeight);assert(h>=height,k+' '+v+' 문서 높이 '+h)}}await p.setViewportSize({width,height})}
await open(null);await look('setup');await p.click('#s-old summary');await look('setup-old');
for(const n in data){const d=data[n];await open({v:1,goal:22,cycle:7,total:24,mode:'dark',since:T('2026-12-24T00:00'),outs:[{s:T('2026-12-24T12:00'),e:T('2026-12-24T12:50')},...(n==='long'?[{s:d.e,e:null}]:[])],trays:[{n:12,set:1,s:T(d.s),e:null,x:0}]});const m=await look('today-'+n);
if(k!=='se1-app'&&n==='normal'||k==='13-app'||k==='max-app'||k==='16-app')assert(m.over<=0,k+' 오늘 '+n+' 넘침 '+m.over)}
// 기록이 많은 경우: 여러 장치와 하루 여러 번
await open({v:1,goal:22,cycle:7,total:24,mode:'light',since:T('2026-11-01T00:00'),outs:[...Array(12)].map((_,i)=>({s:T('2026-12-25T00:10')+i*66e5/2,e:T('2026-12-25T00:10')+i*66e5/2+15e5})),trays:[...Array(8)].map((_,i)=>({n:i+5,set:2,s:T('2026-11-01T00:00')+i*7*864e5-0,e:i<7?T('2026-11-01T00:00')+(i+1)*7*864e5:null,x:0}))});
for(const v of['today','log','week','tray']){await p.click(`[data-v=${v}]`);await look(v+'-many')}
await p.click('[data-v=log]');await p.click('#l-add');await look('edit','dialog');await p.click('dialog [data-x]');
await open({v:1,goal:22,cycle:7,total:24,mode:'dark',since:T('2026-12-24T00:00'),outs:[],trays:[{n:3,set:1,s:T('2026-12-21T00:00'),e:null,x:0}]});await p.click('[data-v=week]');await p.click(`[data-go="${T('2026-12-21T00:00')}"]`);await look('past');await p.click('#l-fill');await look('hours','dialog');await p.click('#h-more');await look('times','dialog');await p.click('dialog [data-x]');
await p.click('[data-v=tray]');await p.click('#y-edit');await look('tray-edit','dialog');await p.click('dialog [data-x]');
await p.click('[data-v=today]');await p.click('#t-set');await look('settings','dialog');await p.click('#g-m');await look('color','dialog');
await p.keyboard.press('Escape');await p.click('#t-set');await p.click('#g-r');await look('restore','dialog');await p.keyboard.press('Escape');await p.click('#t-set');await p.click('#g-c2');await look('login','dialog');
await p.focus('#k-e');await p.waitForTimeout(60);assert.equal(await p.evaluate(()=>document.querySelector('dialog').classList.contains('fit')),false);await cx.close()}));
assert.deepEqual(er,[]);console.log(log.sort().join('\n'));console.log('ok');await b.close()})().catch(e=>{console.error(e);process.exit(1)})
