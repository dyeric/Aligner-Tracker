// 읽을 수 있는 백업 글 시험: 복사한 글을 불러오면 같은 기록이 되고, 잘못된 글은 어느 줄인지 알려 준다.
const {chromium,devices}=require('playwright'),fs=require('fs'),assert=require('assert'),APP='http://localhost:8126';
(async()=>{const b=await chromium.launch(),er=[];fs.mkdirSync('shots',{recursive:true});
const cx=await b.newContext({...devices['iPhone 13'],timezoneId:'Asia/Seoul',locale:'ko-KR',serviceWorkers:'block'});await cx.grantPermissions(['clipboard-read','clipboard-write'],{origin:APP});
await cx.route('**/*',r=>new URL(r.request().url()).pathname==='/'?r.fulfill({contentType:'text/html',body:fs.readFileSync('docs/index.html','utf8')}):r.fulfill({status:204,body:''}));
const p=await cx.newPage();p.on('pageerror',e=>er.push(e.message));await p.clock.install({time:new Date('2026-12-25T10:00:30+09:00')});
const at=s=>+new Date(s+'+09:00'),HR=36e5;
const full={v:1,goal:21.5,cycle:7,total:52,mode:'light',bg:'#0f1a2e',pt:'#ffc93c',since:at('2026-12-22T00:00'),
outs:[{s:at('2026-12-22T08:10:00'),e:at('2026-12-22T08:45:00')},{s:at('2026-12-22T23:40:00'),e:at('2026-12-23T00:20:00')},{s:at('2026-12-23T12:00:10'),e:at('2026-12-23T12:00:40')},{s:at('2026-12-25T09:50:00'),e:null}],
trays:[{n:3,set:1,s:at('2026-12-10T00:00'),e:at('2026-12-18T00:00'),x:0,w:148.5*HR},{n:4,set:1,s:at('2026-12-18T00:00'),e:at('2026-12-24T21:30'),x:-1},{n:1,set:2,s:at('2026-12-24T21:30'),e:null,x:2}]};
const put=async o=>{await p.evaluate(o=>{localStorage['aligner.v1']=JSON.stringify(o)},o);await p.reload()},st=()=>p.evaluate(()=>JSON.parse(localStorage['aligner.v1']));
const copy=async()=>{await p.click('#t-set');await p.click('#g-b');for(let i=0;i<50&&!/복사했어요/.test(await p.textContent('#g-msg'));i++)await new Promise(r=>setTimeout(r,20));const t=await p.evaluate(()=>navigator.clipboard.readText());await p.click('dialog [data-x]');return t};
const load=async t=>{await p.click('#t-set');await p.click('#g-r');await p.fill('#r-x',t);await p.click('#r-ok');const e=await p.isVisible('#r-err')?await p.textContent('#r-err'):'';if(e)await p.click('dialog [data-x]');return e};
await p.goto(APP+'/');await put(full);const t=await copy();console.log(t);
for(const x of['하루 착용 목표: 21.5시간','3번: 2026-12-10 ~ 2026-12-18, 기록 시작 전에 낀 시간 148.5시간','4번: 2026-12-18 ~ 2026-12-24 21:30, 교체일 1일 당김','추가 1차 1번: 2026-12-24 21:30 ~ 지금, 교체일 2일 늦춤','2026-12-22 (화)\n  08:10 ~ 08:45 (35분)\n  23:40 ~ 다음 날 00:20 (40분)','12:00:10 ~ 12:00:40 (30초)','2026-12-24 (목) 뺀 기록 없음','09:50 ~ 아직 빼고 있음'])assert(t.includes(x),x);
// 다른 기록 위에 불러와도 같은 기록이 되고, 메모 앱이 빈칸이나 줄표를 바꿔도 읽는다
await put({...full,outs:[],goal:20});assert.equal(await load(t),'');assert.deepEqual(await st(),full);
await put({...full,outs:[]});assert.equal(await load('\n'+t.replace(/^ +/gm,'\u00a0').replace(/ ~ /g,' – ').replace(/\n/g,'\r\n')+'\n\n'),'');assert.deepEqual(await st(),full);
// 초가 있는 기록은 분으로 줄어도 겹치지 않는다
const fine={v:1,goal:22,cycle:7,total:null,mode:'dark',since:at('2026-12-24T00:00'),outs:[['12:00:05','12:00:50'],['12:00:55','12:10:20'],['12:10:40','12:11:10'],['12:20:10.200','12:20:10.900']].map(([s,e])=>({s:at('2026-12-24T'+s),e:at('2026-12-24T'+e)})),trays:[{n:1,set:1,s:at('2026-12-24T00:00'),e:null,x:0}]};
await put(fine);assert.equal(await load(await copy()),'');{const o=await st();assert.equal(o.outs.length,3);o.outs.forEach((x,i)=>{assert(x.e>x.s&&(!i||x.s>=o.outs[i-1].e));assert(Math.abs(x.s-fine.outs[i].s)<6e4&&Math.abs(x.e-fine.outs[i].e)<6e4)})}
// 장치를 1분 안에 두 번 바꿔도 불러올 수 있다
{const T=['T00:00:00','T09:00:10','T09:00:40'].map(x=>at('2026-12-24'+x));await put({...fine,outs:[],trays:T.map((s,i)=>({n:i+1,set:1,s,e:T[i+1]??null,x:0}))});assert.equal(await load(await copy()),'');assert.deepEqual((await st()).trays.map(t=>t.s),T)}
// 기록 시작일 전에 채운 날(days)과, 채우지 않았지만 전날 밤부터 이어진 기록을 구분한다
{const old={...full,days:[at('2026-12-19T00:00'),at('2026-12-20T00:00')],outs:[{s:at('2026-12-19T12:00'),e:at('2026-12-19T12:30')},{s:at('2026-12-21T23:30'),e:at('2026-12-22T00:10')},...full.outs]};await put(old);const x=await copy();
assert(x.includes('[뺀 기록]\n2026-12-19 (토)\n  12:00 ~ 12:30 (30분)\n2026-12-20 (일) 뺀 기록 없음\n2026-12-21 (월) 채우지 않은 날\n  23:30 ~ 다음 날 00:10 (40분)\n2026-12-22 (화)'),x);await put(fine);assert.equal(await load(x),'');assert.deepEqual(await st(),old)}
// 낀 시간만 넣은 날(amt)
{const D=['2026-12-18','2026-12-19','2026-12-20'].map(x=>at(x+'T00:00')),old={...full,days:D,amt:[{d:D[0],w:21.5*HR},{d:D[1],w:0},{d:D[2],w:24*HR}]};await put(old);const x=await copy();assert(x.includes('2026-12-18 (금) 낀 시간 21시간 30분\n2026-12-19 (토) 낀 시간 0분\n2026-12-20 (일) 낀 시간 24시간\n'),x);await put(fine);assert.equal(await load(x),'');assert.deepEqual(await st(),old);
assert.match(await load(x.replace('21시간 30분','24시간 30분')),/낀 시간을 확인/);assert.match(await load(x.replace('2026-12-24 (목) 뺀 기록 없음','2026-12-24 (목) 낀 시간 20시간')),/기록 시작일 전에만/);assert.deepEqual(await st(),old)}
// 글을 고쳐서 불러오기
await put(full);assert.equal(await load(t.replace('08:10 ~ 08:45 (35분)','7:30 ~ 8:45\n13:00-13:20')),'');{const o=await st();assert.equal(o.outs[0].s,at('2026-12-22T07:30'));assert.equal(o.outs[1].s,at('2026-12-22T13:00'));assert.equal(o.outs.length,5)}
// 잘못된 글은 바꾸지 않고 알려 준다
await put(full);for(const[a,c,m]of[['08:10','25:10',/번째 줄을 읽지 못했어요: 25:10/],['08:10 ~ 08:45','08:50 ~ 08:45',/시각을 확인/],['08:10 ~ 08:45 (35분)','08:10 ~ 08:45\n08:30 ~ 09:00',/겹쳐요: 08:30/],['2026-12-24 21:30 ~ 지금','2026-12-24 21:30 ~ 2026-12-25',/"지금"/],['교체 주기: 7일\n','',/빠진 내용/],['~ 2026-12-24 21:30','~ 2026-12-25 01:00',/앞 장치와/],['2026-12-23 (수)','2026-02-30 (수)',/날짜를 확인/],['교체 주기: 7일','<img src=x onerror=alert(1)>',/읽지 못했어요/]]){const x=t.replace(a,c);assert.notEqual(x,t,a);assert.match(await load(x),m);assert.deepEqual(await st(),full)}
assert.match(await load('zzz'),/백업 내용이 아니에요/);
// 예전 백업
await put(fine);assert.equal(await load(JSON.stringify(full)),'');assert.deepEqual(await st(),full);
await put({...fine,mode:'dark'});await p.click('#t-set');await p.screenshot({path:'shots/b1.png'});await p.click('#g-r');await p.fill('#r-x',t);await p.screenshot({path:'shots/b2.png'});
await p.setViewportSize({width:320,height:568});await p.click('dialog [data-x]');await p.click('#t-set');await p.screenshot({path:'shots/b3.png'});assert(await p.evaluate(()=>{const d=document.querySelector('dialog');return d.scrollWidth<=d.clientWidth}));
assert.deepEqual(er,[]);console.log('ok');await b.close()})().catch(e=>{console.error(e);process.exit(1)});
