// 다른 앱을 쓰다 넘어온 사람이 이전 기록을 넣는 경우
const {chromium,devices}=require('playwright'),http=require('http'),fs=require('fs'),assert=require('assert');
(async()=>{const b=await chromium.launch(),srv=http.createServer((q,r)=>{r.setHeader('content-type','text/html');r.end(q.url==='/'?fs.readFileSync('docs/index.html'):'')}).listen(8125),HR=36e5;
const er=[],phone=async()=>{const cx=await b.newContext({...devices['iPhone 13'],serviceWorkers:'block',timezoneId:'Asia/Seoul',locale:'ko-KR'}),p=await cx.newPage();p.on('pageerror',e=>er.push(e.message));await p.clock.install({time:new Date('2026-12-24T09:00:00+09:00')});await p.goto('http://localhost:8125/');
p.st=()=>p.evaluate(()=>JSON.parse(localStorage['aligner.v1']));p.T=s=>p.textContent(s);p.row=n=>p.locator('.cum',{hasText:n+'번 '});return p};
const at=s=>+new Date(s+'T00:00:00+09:00');

// 1. 시작 화면: 잘못 넣으면 알려 주고, 이어서 시작하면 지난 장치까지 목록에 나온다
const p=await phone();await p.fill('#s-n','4');await p.fill('#s-total','20');await p.click('#s-old summary');
await p.fill('#s-w','60');await p.click('#s-go');assert.match(await p.T('#s-err'),/오늘부터 낀 장치/);
await p.fill('#s-date','2026-12-21');await p.fill('#s-w','73');await p.click('#s-go');assert.match(await p.T('#s-err'),/모두 더해도 72시간/);
await p.fill('#s-w','65.5');await p.fill('#s-first','2026-12-20');await p.click('#s-go');assert.match(await p.T('#s-err'),/1번을 끼기 시작한 날/);
await p.fill('#s-first','2026-11-29');await p.screenshot({path:'shots/i1.png',fullPage:true});await p.click('#s-go');
let s=await p.st();assert.deepEqual(s.trays.map(t=>[t.n,t.s,t.e]),[[1,at('2026-11-29'),at('2026-12-06')],[2,at('2026-12-06'),at('2026-12-14')],[3,at('2026-12-14'),at('2026-12-21')],[4,at('2026-12-21'),null]]);assert.equal(s.trays[3].w,65.5*HR);assert.equal(s.since,at('2026-12-24'));
assert.match(await p.T('#t-d'),/4일째 · 교체까지 4일/);
// 직접 넣은 65시간 30분 + 오늘 0시부터 9시간. 어림이 아니므로 "약"이 없다
await p.click('[data-v=tray]');assert.match(await p.row(4).textContent(),/지금74시간 30분.*75시간 30분 남음.*3일은 직접 넣은 합계/);
assert.match(await p.row(3).textContent(),/약 154시간하루 22시간으로 어림눌러서 고치기$/);assert.equal(await p.locator('#y-old').count(),0);
await p.screenshot({path:'shots/i2.png',fullPage:true});

// 2. 지난 장치를 눌러 날짜와 낀 시간을 고치고, 되돌리고, 지운다
await p.row(3).click();await p.fill('#n-w','200');await p.click('#n-ok');assert.match(await p.T('#n-err'),/모두 더해도 168시간/);
await p.fill('#n-d','2026-12-21');await p.click('#n-ok');assert.match(await p.T('#n-err'),/다음 장치로 바꾼 날보다/);
await p.fill('#n-d','2026-12-06');await p.click('#n-ok');assert.match(await p.T('#n-err'),/이전 장치를/);
await p.fill('#n-d','2026-12-13');await p.fill('#n-w','148.5');await p.screenshot({path:'shots/i3.png'});await p.click('#n-ok');
s=await p.st();assert.equal(s.trays[1].e,at('2026-12-13'));assert.match(await p.row(3).textContent(),/12월 13일 – 12월 21일148시간 30분하루 평균 18시간 33분1시간 30분 부족$/);
await p.row(3).click();assert.equal(await p.inputValue('#n-w'),'148.5');await p.fill('#n-w','');await p.click('#n-ok');assert.match(await p.row(3).textContent(),/약 176시간/);await p.click('#toast button');assert.deepEqual(await p.st(),s);
await p.row(2).click();await p.click('#n-del');assert.deepEqual((await p.st()).trays.map(t=>t.n),[3,4]);
// 3. 지운 장치를 장치 화면에서 다시 넣는다
assert.match(await p.T('#y-old'),/1–2번 이전 장치 넣기/);await p.click('#y-old');assert.equal(await p.inputValue('#o-d'),'2026-11-29');await p.fill('#o-n','2');assert.equal(await p.inputValue('#o-d'),'2026-12-06');await p.screenshot({path:'shots/i4.png'});
await p.fill('#o-n','3');await p.click('#o-ok');assert.match(await p.T('#o-err'),/1번에서 2번/);await p.fill('#o-n','1');await p.click('#o-ok');
s=await p.st();assert.deepEqual(s.trays.map(t=>t.n),[1,2,3,4]);assert.equal(s.trays[1].e,s.trays[2].s);
// 4. 지금 장치: 어제까지 낀 시간을 고친다. 시작일을 오늘로 바꾸면 칸이 사라지고 값도 지운다
await p.click('#y-edit');assert.match(await p.T('#n-wl'),/12월 23일까지 낀 시간/);assert.equal(await p.inputValue('#n-w'),'65.5');await p.fill('#n-w','60');await p.click('#n-ok');assert.equal((await p.st()).trays[3].w,60*HR);
await p.click('#y-edit');await p.fill('#n-d','2026-12-24');assert(await p.isHidden('#n-wl'));await p.click('#n-ok');assert(!('w'in(await p.st()).trays[3]));await p.click('#toast button');
// 5. 이후 기록은 평소처럼 더해지고, 새 장치로 바꾸고 다시 열어도 남는다
await p.click('[data-v=today]');await p.click('#go');await p.clock.runFor(30*6e4);await p.click('#go');await p.click('[data-v=tray]');assert.match(await p.row(4).textContent(),/지금69시간/);
await p.click('#y-swap');s=await p.st();await p.reload();await p.click('[data-v=tray]');assert.deepEqual(await p.st(),s);assert.match(await p.row(4).textContent(),/69시간.*부족/);
assert(await p.evaluate(()=>document.documentElement.scrollWidth<=innerWidth));

// 6. 백업: 예전 형식은 그대로 열리고, 잘못된 낀 시간은 막는다
const q=await phone(),old={v:1,goal:22,cycle:7,total:null,mode:'dark',since:at('2026-12-23'),outs:[],trays:[{n:7,set:1,s:at('2026-12-19'),e:null,x:0}]},put=async o=>{await q.click('#s-restore');await q.fill('#r-x',JSON.stringify(o));await q.click('#r-ok')};
await put({...old,trays:[{...old.trays[0],w:'<b>'}]});assert.match(await q.T('#r-err'),/백업 내용이 아니에요/);await q.click('dialog [data-x]');await put(old);assert.deepEqual(await q.st(),old);
await q.click('[data-v=tray]');await q.click('#y-old');await q.click('#o-ok');assert.equal((await q.st()).trays.length,7);assert.equal((await q.st()).trays[0].s,at('2026-11-07'));
// 7. 아무것도 넣지 않으면 지금처럼 시작한다
const z=await phone();await z.fill('#s-n','2');await z.click('#s-go');assert.deepEqual((await z.st()).trays,[{n:2,set:1,s:at('2026-12-24'),e:null,x:0}]);
// 8. 앱을 쓰기 전 날짜를 채운다: 주간에서 날짜를 눌러 뺀 시각과 낀 시각을 넣고 다음 날로 이어 간다
const f=await phone();await f.fill('#s-n','2');await f.fill('#s-date','2026-12-21');await f.click('#s-old summary');await f.fill('#s-w','65.5');await f.fill('#s-first','2026-12-14');await f.click('#s-go');
const day=async(i,x,y)=>{const l=f.locator('#f-l .fr').nth(i).locator('input');await l.nth(0).fill(x);await l.nth(1).fill(y)};
await f.click('[data-v=week]');assert.equal(await f.locator('.wk',{hasText:'채우기'}).count(),3);await f.screenshot({path:'shots/d1.png'});await f.click(`[data-go="${at('2026-12-21')}"]`);assert.match(await f.T('#v-log'),/아직 채우지 않은 날/);await f.screenshot({path:'shots/d2.png'});
await f.click('#l-fill');await f.click('#h-more');await f.click('#f-ok');assert.match(await f.T('#f-err'),/뺀 시각을 넣어/);await day(0,'08:00','');await f.click('#f-ok');assert.match(await f.T('#f-err'),/모두/);await day(0,'08:00','07:30');await f.click('#f-ok');assert.match(await f.T('#f-err'),/12시간/);
await day(0,'08:00','08:40');await day(1,'08:30','09:00');await f.click('#f-ok');assert.match(await f.T('#f-err'),/겹쳐요/);await day(1,'12:10','13:00');await day(2,'23:30','00:30');assert.equal(await f.T('#f-sum'),'뺀 시간 2시간 · 착용 22시간');await f.screenshot({path:'shots/d3.png'});await f.click('#f-next');
assert.match(await f.T('dialog h2'),/12월 22일/);await f.click('dialog [data-x]');assert.match(await f.T('#v-log'),/아직 채우지 않은 날.*전날 23:30 – 00:30/s);
s=await f.st();assert.deepEqual(s.days,[at('2026-12-21')]);assert.equal(s.outs.length,3);
// 합계 65시간 30분 안에 채운 날 22시간이 들어 있으므로 누적은 그대로다. 나머지 날까지 채우면 합계 대신 기록을 쓴다
await f.click('[data-v=tray]');assert.match(await f.row(2).textContent(),/지금74시간 30분.*채우지 않은 2일은 직접 넣은 합계/);
await f.click('#y-edit');await f.click('#n-days');assert.match(await f.T('#v-log h1'),/12월 22일/);await f.click('#l-full');assert.match(await f.T('.big'),/착용23시간 30분/);
await f.click('[data-d="1"]');await f.click('#l-fill');await f.click('#h-more');assert.equal(await f.locator('#f-next').count(),0);await day(0,'12:00','15:00');await f.click('#f-ok');
await f.click('[data-v=tray]');assert.match(await f.row(2).textContent(),/지금75시간 30분하루 평균 22시간 22분74시간 30분 남음$/);
// 이전 장치도 채운 날만 기록으로 바뀌고 나머지는 어림한다
await f.row(1).click();await f.screenshot({path:'shots/d4.png'});await f.click('#n-days');assert.match(await f.T('#v-log h1'),/12월 14일/);await f.click('#l-fill');await f.click('#h-more');await day(0,'12:00','16:00');await f.click('#f-ok');await f.click('[data-v=tray]');assert.match(await f.row(1).textContent(),/약 152시간하루 평균 20시간눌러서 고치기채우지 않은 6일은 하루 22시간씩/);await f.screenshot({path:'shots/d5.png'});
// 주간 합계, 고치기, 비우기, 되돌리기, 다시 열기
await f.click('[data-v=week]');assert.match(await f.T('#v-week'),/76시간 30분|75시간 30분/);await f.screenshot({path:'shots/d6.png'});await f.click(`[data-go="${at('2026-12-21')}"]`);await f.screenshot({path:'shots/d7.png'});
await f.click('[data-o] >> nth=0');await f.fill('#e-e','2026-12-21T08:50');await f.click('#e-ok');await f.click('#l-fill');assert.equal(await f.locator('#f-l .fr').count(),3);await f.click('#f-l .fr:nth-child(1) button');await f.click('#f-ok');s=await f.st();await f.click('#l-fill');await f.click('#f-del');assert(!(await f.st()).days.includes(at('2026-12-21')));assert.match(await f.T('#v-log'),/아직 채우지/);await f.click('#toast button');assert.deepEqual(await f.st(),s);await f.reload();assert.deepEqual(await f.st(),s);
assert(await f.evaluate(()=>document.documentElement.scrollWidth<=innerWidth));
// 9. 지난 날짜는 낀 시간만 넣는 것이 기본이다
const g=await phone(),hm=async(h,m)=>{await g.fill('#h-h',h);await g.fill('#h-m',m)},err=async t=>{await g.click('#f-ok');assert.match(await g.T('#f-err'),t)},go=async d=>{await g.click('[data-v=week]');await g.click(`[data-go="${at(d)}"]`)};
await g.fill('#s-n','2');await g.fill('#s-date','2026-12-21');await g.click('#s-go');await go('2026-12-21');await g.click('#l-fill');
await err(/낀 시간을 넣어/);await hm('22','60');await err(/0에서 59/);await hm('24','1');await err(/24시간이에요/);await hm('-1','');await err(/0에서 24/);await hm('21','30');assert.equal(await g.T('#f-sum'),'뺀 시간 2시간 30분');await g.screenshot({path:'shots/h1.png'});await g.click('#f-next');
assert.match(await g.T('dialog h2'),/12월 22일/);assert.equal(await g.inputValue('#h-h'),'');await hm('','45');await g.click('#f-next');assert.match(await g.T('dialog h2'),/12월 23일/);assert.equal(await g.locator('#f-next').count(),0);await hm('23','');await g.click('#f-ok');
s=await g.st();assert.deepEqual(s.amt,[['2026-12-21',21.5],['2026-12-22',.75],['2026-12-23',23]].map(([d,h])=>({d:at(d),w:h*HR})));assert.deepEqual(s.days,s.amt.map(x=>x.d));assert.deepEqual(s.outs,[]);
assert.match(await g.T('.big'),/착용23시간뺀 시간1시간/);await g.screenshot({path:'shots/h2.png'});
// 누적과 주간에 들어간다: 45시간 15분 + 오늘 낀 시간
const today=(await g.evaluate(()=>new Date().getHours()*60+new Date().getMinutes())),want=45*60+15+today;await g.click('[data-v=tray]');assert((await g.row(2).textContent()).includes(`지금${Math.floor(want/60)}시간${want%60?' '+want%60+'분':''}`),await g.row(2).textContent());
await g.click('[data-v=week]');assert.match(await g.T('#v-week'),/21시간 30분부족.*45분부족.*23시간달성/);await g.screenshot({path:'shots/h3.png'});
// 자세한 시각으로 바꾸고, 다시 낀 시간만으로 바꾼다. 밤을 넘긴 기록은 다음 날 몫만 남는다
await go('2026-12-22');await g.click('#l-fill');assert.equal(await g.inputValue('#h-m'),'45');await g.click('#h-more');await g.click('#f-ok');assert.match(await g.T('#f-err'),/뺀 시각을 넣어/);
const set=async(i,x,y)=>{const l=g.locator('#f-l .fr').nth(i).locator('input');await l.nth(0).fill(x);await l.nth(1).fill(y)};await set(0,'12:00','13:00');await set(1,'23:30','00:30');await g.screenshot({path:'shots/h4.png'});await g.click('#f-ok');s=await g.st();assert.deepEqual(s.amt.map(x=>x.d),[at('2026-12-21'),at('2026-12-23')]);assert.match(await g.T('.big'),/착용22시간 30분/);
await go('2026-12-23');assert.match(await g.T('.big'),/착용23시간뺀/);assert.equal(await g.locator('[data-o]').count(),0);await g.click('#l-fill');await g.click('#f-del');assert.match(await g.T('#v-log'),/아직 채우지/);await g.click('#l-full');assert.match(await g.T('.big'),/착용23시간 30분/);
await go('2026-12-22');await g.click('#l-fill');assert.equal(await g.locator('#f-l .fr').count(),2);await g.click('#f-amt');assert.equal(await g.inputValue('#h-h'),'22');assert.match(await g.T('dialog'),/뺀 시각은 지워지고/);await hm('20','0');await g.click('#f-ok');
s=await g.st();assert.deepEqual(s.outs,[{s:at('2026-12-23'),e:at('2026-12-23')+HR/2}]);await go('2026-12-23');assert.match(await g.T('.big'),/착용23시간 30분/);await g.reload();assert.deepEqual(await g.st(),s);
assert(await g.evaluate(()=>document.documentElement.scrollWidth<=innerWidth));
assert.deepEqual(er,[]);console.log('ok');await b.close();srv.close()})().catch(e=>{console.error(e);process.exit(1)});
