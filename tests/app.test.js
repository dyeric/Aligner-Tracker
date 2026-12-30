const {chromium,devices}=require('playwright'),http=require('http'),fs=require('fs'),assert=require('assert');
(async()=>{const b=await chromium.launch();
for(const z of[180,512]){const p=await b.newPage({viewport:{width:z,height:z}});await p.setContent(`<body style="margin:0;background:#0e0b0d"><svg viewBox="0 0 100 100" width="100%" style="display:block"><g transform="translate(50 50) scale(1.25) translate(-50 -50)" fill="#fff"><circle cx="28.44" cy="40.96" r="3.46"/><rect x="25.74" y="46.68" width="5.4" height="20.32" rx="2.7"/><circle cx="71.56" cy="40.96" r="3.46"/><rect x="68.86" y="46.68" width="5.4" height="20.32" rx="2.7"/><path d="M50 36.5C46.5 33 37 31.5 36.5 40C36.2 45 37.5 50 38 57C38.4 63 39.5 67 42.3 67C46.3 67 45 54 50 54C55 54 53.7 67 57.7 67C60.5 67 61.6 63 62 57C62.5 50 63.8 45 63.5 40C63 31.5 53.5 33 50 36.5Z"/></g></svg>`);await p.screenshot({path:`docs/icon-${z}.png`});await p.close()}
const srv=http.createServer((q,r)=>{let f=q.url==='/'?'/index.html':q.url;try{const d=fs.readFileSync('docs'+f);r.setHeader('content-type',f.endsWith('html')?'text/html':f.endsWith('js')?'text/javascript':f.endsWith('json')?'application/json':'image/png');r.end(d)}catch(e){r.statusCode=404;r.end()}}).listen(8123);
const cx=await b.newContext({...devices['iPhone 13'],deviceScaleFactor:1,timezoneId:'Asia/Seoul',locale:'ko-KR'}),p=await cx.newPage(),er=[];p.on('pageerror',e=>er.push(e.message));p.on('console',m=>m.type()==='error'&&er.push(m.text()));
await p.clock.install({time:new Date('2026-12-23T21:00:00+09:00')});
await p.goto('http://localhost:8123/');const T=s=>p.textContent(s),st=()=>p.evaluate(()=>JSON.parse(localStorage['aligner.v1']));
await p.screenshot({path:'shots/s0.png'});
await p.fill('#s-n','7');await p.fill('#s-total','24');await p.fill('#s-date','2026-12-19');await p.click('#s-go');
assert.equal(await T('#t-left'),'2시간');assert.match(await T('#t-d'),/5일째 · 교체까지 3일/);
// 첫 화면의 누적: 끼고 있으면 1초마다 늘고, 빼면 멈춘다. 앱을 쓰기 전 4일은 어림(88시간)
{const sec=async()=>{const m=(await T('#t-sumv')).match(/^약 (\d+)시간 (\d\d)분 (\d\d)초$/);return m[1]*3600+m[2]*60+ +m[3]},a=await sec();assert(a>=109*3600&&a<109*3600+60,String(a));await p.clock.runFor(5000);{const g=await p.$$eval('#t-sumb i',e=>e.map(x=>parseFloat(x.style.width)));assert(Math.abs(g[0]-88/1.5)<.1&&Math.abs(g[0]+g[1]-a/36/150)<.1,String(g))}const d=await sec()-a;assert(d>=5&&d<=7,String(d));
await p.click('#go');assert.match(await T('#t-suml'),/멈춤/);const c=await sec();await p.clock.runFor(5000);assert.equal(await sec(),c);await p.click('#t-undo');assert.doesNotMatch(await T('#t-suml'),/멈춤/)}
await p.click('#go');await p.clock.fastForward(40*60e3);assert.equal(await T('#t-left'),'1시간 20분');await new Promise(r=>setTimeout(r,700));await p.screenshot({path:'shots/s1.png'});
await p.click('[data-ago="2"]');assert.equal(await T('#t-left'),'1시간 22분');await p.click('#t-undo');assert.equal(await T('#go'),'다시 꼈어요');await p.click('[data-ago="5"]');assert.equal(await T('#t-left'),'1시간 25분');await p.click('#t-undo');
// 시간 직접 입력: 버튼으로 고르고 아래 버튼을 눌러야 저장된다. 뺀 시각보다 이른 것은 보이지 않는다
{const M=()=>p.$$eval('.waits [data-m]:not([hidden])',e=>e.map(x=>+x.dataset.m)),HM=m=>p.evaluate(m=>{const d=new Date(Date.now()-m*6e4);return String(d.getHours()).padStart(2,'0')+':'+String(d.getMinutes()).padStart(2,'0')},m);
await p.click('#t-man');assert.match(await T('dialog h2'),/언제 꼈어요/);assert.deepEqual(await M(),[5,10,15,20,25,30,35,40]);assert(await p.isDisabled('#a-ok'));assert.equal(await p.locator('#a-more').count(),0);await p.fill('#a-t',await HM(50));assert.match(await T('#a-err'),/늦어야/);assert(await p.isDisabled('#a-ok'));await p.click('[data-m="20"]');assert.equal(await T('#a-ok'),await HM(20)+'에 꼈어요');assert(await p.isHidden('#a-err'));await p.click('dialog [data-x]');assert.equal(await T('#go'),'다시 꼈어요');
await p.click('#t-man');await p.click('[data-m="30"]');await p.click('#a-ok');assert.equal(await T('#t-left'),'1시간 50분');
await p.click('#t-man');assert.match(await T('dialog h2'),/언제 뺐어요/);assert.deepEqual(await M(),[5,10,15,20,25,30]);await p.click('[data-m="25"]');await p.screenshot({path:'shots/a1.png'});await p.click('#a-ok');assert.equal(await T('#go'),'다시 꼈어요');assert.equal((await st()).outs.length,2);await p.click('#t-undo');
await p.click('#t-man');await p.fill('#a-t',await HM(15));assert.equal(await T('#a-ok'),await HM(15)+'에 뺐어요');await p.click('#a-ok');assert.equal(await T('#go'),'다시 꼈어요');await p.click('#t-undo');
await p.click('#t-man');await p.click('#a-both');assert.match(await T('dialog h2'),/빠뜨린 기록 추가/);await p.click('dialog [data-x]');assert.equal((await st()).outs.length,1);assert.equal(await T('#t-left'),'1시간 50분')}
await p.clock.fastForward(110*60e3);await p.click('#go');await p.clock.fastForward(60*60e3);await p.click('#go');// 23:30 -> 00:30
await p.click('[data-v=log]');assert.match(await T('#v-log'),/전날 23:30 – 00:30/);assert.match(await T('.big'),/뺀 시간(30|31)분/);
await p.click('[data-d="-1"]');assert.match(await T('.big'),/착용23시간 2[01]분뺀 시간(39|40)분/);await p.screenshot({path:'shots/s2.png'});
await p.click('[data-o="0"]');await p.click('[data-k=e-e][data-m="10"]');await p.screenshot({path:'shots/s3.png'});await p.click('#e-ok');assert.match(await T('.big'),/뺀 시간(49|50)분/);
await p.click('#l-add');await p.fill('#e-s','2026-12-23T21:05');await p.fill('#e-e','2026-12-23T21:30');await p.click('#e-ok');assert.match(await T('#e-err'),/겹쳐요/);await p.fill('#e-s','2026-12-23T12:00');await p.fill('#e-e','2026-12-23T14:00');await p.click('#e-ok');
await p.click('[data-v=week]');assert.match(await T('#v-week'),/부족/);await p.screenshot({path:'shots/s4.png'});
await p.click('[data-v=tray]');await p.click('#y-more');assert.match(await T('#v-tray'),/12월 27일/);await p.click('#y-swap');assert.match(await T('#v-tray h1'),/8번/);await p.click('#toast button');assert.match(await T('#v-tray h1'),/7번/);await p.click('#y-swap');await p.screenshot({path:'shots/s5.png'});
// 장치별 누적: 앱을 쓰기 전 4일은 하루 22시간(88시간)으로 어림하고, 새 장치는 0분부터
assert.deepEqual(await p.$$eval('.cum',e=>e.map(x=>x.querySelector('b').textContent)),['8번','7번']);
{const s=await st(),t=s.trays[0],out=s.outs.reduce((a,o)=>a+o.e-o.s,0),m=Math.floor((88*36e5+t.e-s.since-out)/6e4),c=await T('.cum >> nth=1');
assert(c.includes(`약 ${Math.floor(m/60)}시간${m%60?' '+m%60+'분':''}`),c);assert.match(c,/부족앱을 쓰기 전 4일은 하루 22시간씩/)}
assert.match(await T('.cum'),/8번 12월 24일 – 지금0분.*150시간 남음$/);
await p.click('#y-set');await p.click('#w-ok');assert.match(await T('#v-tray'),/추가 1차 · 1번/);await p.click('#toast button');
// 기록 화면의 교체 표시
await p.click('[data-v=log]');assert.match(await T('#v-log'),/\d\d:\d\d 장치 교체7번 → 8번/);assert.equal(await p.locator('.day s').count(),1);assert.equal(await T('.mk b'),'8번');await p.screenshot({path:'shots/s8.png'});
await p.click('[data-d="-1"]');assert.equal(await p.locator('.chg,.day s,.mk').count(),0);
await p.clock.fastForward(7*864e5);await p.click('[data-v=today]');await p.waitForTimeout(500);assert(await p.isVisible('#t-due'));await p.screenshot({path:'shots/s6.png'});
const bk=JSON.stringify(await st());await p.click('#t-set');await p.screenshot({path:'shots/s7.png'});await p.click('#g-r');await p.fill('#r-x','zzz');await p.click('#r-ok');assert.match(await T('#r-err'),/아니에요/);await p.fill('#r-x',bk);await p.click('#r-ok');assert.deepEqual(await st(),JSON.parse(bk));
// 화면 색: 고르지 않으면 기본값 그대로, 고르면 저장되고 글자는 늘 읽힌다
{const css=k=>p.evaluate(k=>getComputedStyle(document.documentElement).getPropertyValue('--'+k).trim(),k),con=(a,b)=>{const L=c=>{const v=[1,3,5].map(i=>parseInt(c.slice(i,i+2),16)/255).map(x=>x<=.04045?x/12.92:((x+.055)/1.055)**2.4);return .2126*v[0]+.7152*v[1]+.0722*v[2]},x=L(a),y=L(b);return(Math.max(x,y)+.05)/(Math.min(x,y)+.05)};
assert.equal(await p.getAttribute('html','style'),null);
await p.click('#t-set');await p.click('#g-m');await p.click('[data-bg="#ffffff"]');assert.equal((await st()).mode,'light');assert.equal(await css('pink'),'#d91e66');
for(const bg of['#0f1a2e','#fbf3e4','#777777','#808080','#ff4f93','#ff0000','#00ff00','#0000ff','#ffff00','#000000','#fefefe'])for(const pt of['#ffc93c','#4c8dff','#ffffff','#000000','#777777',bg]){
await p.fill('#c-bg',bg);await p.fill('#c-pt',pt);const c={};for(const k of['bg','card','off','ink','mut','pink','on','pt'])c[k]=await css(k);assert.equal(c.bg,bg);
for(const[a,b]of[['ink','bg'],['ink','card'],['ink','off'],['mut','bg'],['mut','card'],['pt','bg'],['pt','card'],['on','pink']])assert(con(c[a],c[b])>=4.5,`${bg} ${pt} ${a}/${b} ${con(c[a],c[b])}`);assert.notEqual(c.pink,c.bg)}
await p.click('[data-bg="#0f1a2e"]');await p.click('[data-pt="#ffc93c"]');await p.screenshot({path:'shots/c1.png'});await p.click('dialog [data-x]');await p.screenshot({path:'shots/c2.png'});
await p.click('#t-undo');let s=await st();assert.deepEqual([s.bg,s.pt],['#0f1a2e','#ffc93c']);await p.reload();assert.equal(await css('bg'),'#0f1a2e');assert.equal(await css('pink'),'#ffc93c');
await p.click('#t-set');await p.click('#g-m');await p.fill('#c-bg','#f3c9d6');await p.fill('#c-pt','#7a2cff');await p.screenshot({path:'shots/c3.png'});await p.click('dialog [data-x]');for(const v of['today','log','week','tray']){await p.click(`[data-v=${v}]`);await p.waitForTimeout(400);await p.screenshot({path:`shots/c-${v}.png`})}await p.click('[data-v=today]');
await p.click('#t-set');await p.click('#g-r');await p.fill('#r-x',JSON.stringify({...JSON.parse(bk),bg:'red;}<b>',pt:5}));await p.click('#r-ok');assert.equal(await css('bg'),'#0e0b0d');
await p.click('#t-set');await p.click('#g-m');await p.click('#c-0');await p.click('dialog [data-x]');s=await st();assert(!('bg'in s)&&!('pt'in s)&&s.mode==='dark');assert.equal(await css('pink'),'#ff4f93');
await p.click('#t-set');await p.click('#g-r');await p.fill('#r-x',bk);await p.click('#r-ok');assert.deepEqual(await st(),JSON.parse(bk))}
// 되돌리기: 지금 화면에서 한 일만. 화면을 옮기거나 앱을 내리거나 다시 열면 사라지고, 기록은 그대로다
{const can=()=>p.isEnabled('#t-undo'),bye=()=>p.evaluate(()=>{for(const h of[true,false]){Object.defineProperty(document,'hidden',{value:h,configurable:true});document.dispatchEvent(new Event('visibilitychange'))}}),gone=async s=>{assert(!await can());assert(await p.isHidden('#toast'));assert.deepEqual(await st(),s)};
await p.click('[data-v=log]');await p.click('[data-v=today]');const s0=await st();assert(!await can());
await p.click('#go');await p.clock.runFor(9e3);const s1=await st();assert(await p.isHidden('#toast'));assert(await can());await p.click('#t-undo');assert.deepEqual(await st(),s0);assert(!await can());
await p.click('#go');await p.click('[data-v=today]');assert(await can());await p.screenshot({path:'shots/u1.png'});await p.click('[data-v=log]');assert(await p.isHidden('#toast'));await p.click('[data-v=today]');await gone(await st());assert.equal((await st()).outs.length,s1.outs.length);await p.screenshot({path:'shots/u2.png'});
await p.clock.runFor(2e3);await p.click('#go');assert(await can());let s=await st();await bye();await gone(s);
await p.click('[data-v=tray]');await p.click('#y-more');s=await st();await bye();await gone(s);await p.click('#y-less');await p.click('#toast button');assert.deepEqual(await st(),s);
await p.click('[data-v=today]');await p.click('#go');s=await st();await p.evaluate(()=>localStorage['aligner.v1.undo']='["{}"]');await p.reload();await gone(s);assert.equal(await p.evaluate(()=>localStorage['aligner.v1.undo']),undefined);
await p.click('#t-set');await p.click('#g-r');await p.fill('#r-x',bk);await p.click('#r-ok');assert.deepEqual(await st(),JSON.parse(bk))}
await p.click('[data-v=tray]');assert.match(await T('.cum'),/8번.*16[78]시간.*목표 달성$/);await p.screenshot({path:'shots/s9.png',fullPage:true});
assert(await p.evaluate(()=>document.documentElement.scrollWidth<=innerWidth));
await p.evaluate(()=>navigator.serviceWorker.ready);await p.reload();srv.close();srv.closeAllConnections();await p.reload();assert.match(await T('#t-n'),/8번/);
console.log('ok',er);await b.close()})().catch(e=>{console.error(e);process.exit(1)})
