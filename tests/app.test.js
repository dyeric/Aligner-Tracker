const {chromium,devices}=require('playwright'),http=require('http'),fs=require('fs'),assert=require('assert');
(async()=>{const b=await chromium.launch();
for(const z of[180,512]){const p=await b.newPage({viewport:{width:z,height:z}});await p.setContent(`<body style="margin:0;background:#0e0b0d"><svg viewBox="0 0 100 100" width="100%" style="display:block"><path d="M24 76C22 40 32 22 50 22S78 40 76 76" fill="none" stroke="#ff4f93" stroke-width="15" stroke-linecap="round" stroke-dasharray="9.5 0"/><path d="M24 76C22 40 32 22 50 22S78 40 76 76" fill="none" stroke="#0e0b0d" stroke-width="18" stroke-dasharray="1.8 14" stroke-dashoffset="-13"/></svg>`);await p.screenshot({path:`docs/icon-${z}.png`});await p.close()}
const srv=http.createServer((q,r)=>{let f=q.url==='/'?'/index.html':q.url;try{const d=fs.readFileSync('docs'+f);r.setHeader('content-type',f.endsWith('html')?'text/html':f.endsWith('js')?'text/javascript':f.endsWith('json')?'application/json':'image/png');r.end(d)}catch(e){r.statusCode=404;r.end()}}).listen(8123);
const cx=await b.newContext({...devices['iPhone 13'],deviceScaleFactor:1,timezoneId:'Asia/Seoul',locale:'ko-KR'}),p=await cx.newPage(),er=[];p.on('pageerror',e=>er.push(e.message));p.on('console',m=>m.type()==='error'&&er.push(m.text()));
await p.clock.install({time:new Date('2026-12-23T21:00:00+09:00')});
await p.goto('http://localhost:8123/');const T=s=>p.textContent(s),st=()=>p.evaluate(()=>JSON.parse(localStorage['aligner.v1']));
await p.screenshot({path:'shots/s0.png'});
await p.fill('#s-n','7');await p.fill('#s-total','24');await p.fill('#s-date','2026-12-19');await p.click('#s-go');
assert.equal(await T('#t-left'),'2시간');assert.match(await T('#t-d'),/5일째 · 교체까지 3일/);
await p.click('#go');await p.clock.fastForward(40*60e3);assert.equal(await T('#t-left'),'1시간 20분');await new Promise(r=>setTimeout(r,700));await p.screenshot({path:'shots/s1.png'});
await p.click('[data-ago="10"]');assert.equal(await T('#t-left'),'1시간 30분');await p.click('#t-undo');assert.equal(await T('#go'),'다시 꼈어요');await p.click('[data-ago="30"]');assert.equal(await T('#t-left'),'1시간 50분');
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
await p.click('[data-v=tray]');assert.match(await T('.cum'),/8번.*16[78]시간.*목표 달성$/);await p.screenshot({path:'shots/s9.png',fullPage:true});
assert(await p.evaluate(()=>document.documentElement.scrollWidth<=innerWidth));
await p.evaluate(()=>navigator.serviceWorker.ready);await p.reload();srv.close();srv.closeAllConnections();await p.reload();assert.match(await T('#t-n'),/8번/);
console.log('ok',er);await b.close()})().catch(e=>{console.error(e);process.exit(1)})
