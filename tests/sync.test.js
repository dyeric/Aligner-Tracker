// 서버 저장 시험. 진짜 Supabase 대신 같은 규칙(rev가 같을 때만 덮어씀)으로 답하는 가짜 서버를 쓴다.
const {chromium,devices}=require('playwright'),fs=require('fs'),assert=require('assert');
const APP='http://localhost:8124',SB='https://test.supabase.co',UID='11111111-1111-1111-1111-111111111111';
(async()=>{const b=await chromium.launch(),er=[];fs.mkdirSync('shots',{recursive:true});
const html=fs.readFileSync('docs/index.html','utf8').replace(/const SB='[^']*',KEY='[^']*'/,`const SB='${SB}',KEY='sb_publishable_test'`);assert(html.includes(SB));
const srv={row:null,old:[],mode:'ok',n:0,at:new Set,rt:new Set};
const sort=v=>Array.isArray(v)?v.map(sort):v&&typeof v==='object'?Object.fromEntries(Object.keys(v).sort().reverse().map(k=>[k,sort(v[k])])):v;// jsonb처럼 키 순서가 바뀐다
const serve=async r=>{const q=r.request(),u=new URL(q.url()),m=q.method(),H={'access-control-allow-origin':'*','access-control-allow-headers':'*','access-control-allow-methods':'*'},out=(s,j)=>r.fulfill({status:s,headers:H,contentType:'application/json',body:JSON.stringify(j)});
if(m==='OPTIONS')return r.fulfill({status:204,headers:H});if(srv.mode==='off')return r.abort();if(srv.mode==='500')return out(503,{});
const body=q.postData()?JSON.parse(q.postData()):null;
if(u.pathname==='/auth/v1/logout')return r.fulfill({status:204,headers:H});
if(u.pathname==='/auth/v1/token'){const ok=u.searchParams.get('grant_type')==='password'?body.password==='pw':srv.rt.delete(body.refresh_token);if(!ok)return out(400,{error_code:body.password?'invalid_credentials':'refresh_token_not_found'});srv.n++;srv.at.add('Bearer a'+srv.n);srv.rt.add('r'+srv.n);return out(200,{access_token:'a'+srv.n,refresh_token:'r'+srv.n,expires_in:3600,user:{id:UID}})}
assert.equal(u.pathname,'/rest/v1/aligner_records');if(!srv.at.has(q.headers().authorization))return out(401,{});
const rev=u.searchParams.get('rev'),reply=(s,j)=>srv.mode==='lost'?r.abort():out(s,j);
if(m==='GET')return out(200,srv.row?[srv.row]:[]);
if(m==='POST'){if(srv.row)return out(409,{});srv.row={rev:1,data:sort(body.data)};return reply(201,[srv.row])}
assert.equal(m,'PATCH');assert(rev);if(!srv.row||rev!=='eq.'+srv.row.rev)return out(200,[]);srv.old.push(srv.row);srv.row={rev:srv.row.rev+1,data:sort(body.data)};return reply(200,[srv.row])};
const same=(a,b)=>{try{assert.deepEqual(a,b);return true}catch(e){return false}},wait=ms=>new Promise(r=>setTimeout(r,ms));
const phone=async()=>{const cx=await b.newContext({...devices['iPhone 13'],timezoneId:'Asia/Seoul',locale:'ko-KR',serviceWorkers:'block'});
await cx.route(APP+'/**',r=>new URL(r.request().url()).pathname==='/'?r.fulfill({contentType:'text/html',body:html}):r.fulfill({status:204,body:''}));await cx.route(SB+'/**',serve);
const p=await cx.newPage();p.on('pageerror',e=>er.push(e.message));await p.clock.install({time:new Date('2026-12-24T12:00:00+09:00')});await p.goto(APP+'/');
p.st=()=>p.evaluate(()=>JSON.parse(localStorage['aligner.v1']||'null'));p.sent=()=>p.evaluate(()=>{const m=JSON.parse(localStorage['aligner.v1.sync']||'null');return!!m&&m.sent===localStorage['aligner.v1']&&!m.tried});
p.until=async f=>{for(let i=0;i<300;i++){if(await f())return;await p.clock.runFor(300);await wait(20)}throw Error('시간 초과: '+f)};
p.start=async n=>{await p.fill('#s-n',''+n);await p.fill('#s-date','2026-12-20');await p.click('#s-go')};
p.login=async(pw='pw')=>{await p.fill('#k-e','me@example.com');await p.fill('#k-p',pw);await p.click('#k-ok')};
p.synced=()=>p.until(async()=>await p.sent()&&srv.row&&same(srv.row.data,await p.st()));return p};

// 1. 로그인 전: 지금처럼 폰에만 저장
const p=await phone();await p.start(7);await p.click('#go');await p.clock.runFor(5*60e3);await p.click('#go');assert.equal(srv.row,null);const before=await p.st();assert.equal(before.outs.length,1);
// 2. 틀린 비밀번호, 이어서 로그인하면 기존 기록이 그대로 올라간다
await p.click('#t-set');await p.screenshot({path:'shots/k1.png'});await p.click('#g-c2');await p.login('no');await p.until(async()=>/맞지 않아요/.test(await p.textContent('#k-err')));await p.screenshot({path:'shots/k2.png'});
await p.login();await p.synced();assert.deepEqual(await p.st(),before);
await p.click('#t-set');assert.match(await p.textContent('#g-net'),/서버에 저장돼 있어요/);await p.screenshot({path:'shots/k3.png'});await p.click('dialog [data-x]');
// 3. 바꾸면 곧 서버에 복사
await p.click('#go');await p.synced();assert.equal(srv.row.rev,2);
// 4. 인터넷이 없거나 서버가 고장 나도 기록되고, 돌아오면 올라간다
for(const m of['off','500']){srv.mode=m;const r=srv.row.rev;await p.clock.runFor(60e3);await p.click('#go');await p.clock.runFor(3e3);await wait(100);assert.equal(srv.row.rev,r);assert(!(await p.sent()));srv.mode='ok';await p.synced();assert(srv.row.rev>r)}
// 5. 서버에는 저장됐는데 답을 못 받은 경우: 물어보지 않고 이어 간다
srv.mode='lost';{const r=srv.row.rev;await p.clock.runFor(60e3);await p.click('#go');await p.until(()=>srv.row.rev>r);srv.mode='ok';await p.clock.runFor(60e3);await p.click('#go');await p.synced();assert(await p.isHidden('#cloud'))}
// 6. 접속 토큰이 지나면 스스로 새로 받고, 로그인이 완전히 풀리면 폰에 계속 기록하며 알려 준다
srv.at.clear();await p.clock.runFor(60e3);await p.click('#go');await p.synced();
srv.rt.clear();srv.at.clear();await p.clock.runFor(60e3);await p.click('#go');await p.until(()=>p.isVisible('#cloud'));assert.match(await p.textContent('#cloud'),/로그인이 풀렸어요/);await p.screenshot({path:'shots/k4.png'});
await p.reload();assert.match(await p.textContent('#cloud'),/로그인이 풀렸어요/);const n=(await p.st()).outs.length;assert(!same(srv.row.data,await p.st()));await p.click('#cloud button');assert.equal(await p.inputValue('#k-e'),'me@example.com');await p.login();await p.synced();assert.equal(srv.row.data.outs.length,n);assert(await p.isHidden('#cloud'));
// 7. 새 폰: 시작 화면에서 로그인하면 기록을 받아 온다
const q=await phone();await q.click('#s-cloud');await q.login();await q.until(async()=>same(await q.st(),srv.row.data));assert.match(await q.textContent('#t-n'),/7번/);
// 8. 한쪽만 바뀌면 다른 쪽이 따라온다
await q.click('[data-v=tray]');await q.click('#y-swap');await q.synced();await p.reload();await p.until(async()=>same(await p.st(),srv.row.data));assert.match(await p.textContent('#t-n'),/8번/);
// 9. 양쪽이 따로 바뀌면 덮지 않고 물어본다. 서버 쪽을 골라도 되돌릴 수 있다
srv.mode='off';await p.clock.runFor(3*60e3);await p.click('#go');await p.clock.runFor(3e3);await wait(100);const mine=await p.st();srv.mode='ok';
srv.row={rev:srv.row.rev+1,data:{...srv.row.data,goal:20}};const theirs=srv.row;
await p.until(()=>p.isVisible('#cloud'));assert.match(await p.textContent('#cloud'),/기록이 달라요/);assert.deepEqual(srv.row,theirs);assert.deepEqual(await p.st(),mine);
await p.click('#cloud button');await p.screenshot({path:'shots/k5.png'});await p.click('#h-s');await p.synced();assert.equal((await p.st()).goal,20);
await p.click('#toast button');await p.synced();assert.deepEqual(await p.st(),mine);assert(srv.old.some(o=>o.data.goal===20));
// 10. 기록이 있는 폰에서 처음 로그인했는데 서버에도 다른 기록이 있으면 바로 물어본다
const z=await phone();await z.start(3);const zs=await z.st(),r0=srv.row;await z.click('#t-set');await z.click('#g-c2');await z.login();await z.until(()=>z.isVisible('#h-l'));assert.deepEqual(srv.row,r0);assert.deepEqual(await z.st(),zs);await z.click('#h-l');await z.synced();assert.equal(srv.row.data.trays[0].n,3);assert(srv.old.includes(r0));
// 11. 빈 서버나 잘못된 서버 기록이 폰 기록을 지우지 않는다
srv.row=null;await z.reload();await z.synced();assert.deepEqual(await z.st(),zs);srv.row={rev:99,data:{v:2}};await z.reload();await z.clock.runFor(2e3);await wait(200);assert.deepEqual(await z.st(),zs);assert.deepEqual(srv.row.data,{v:2});
// 12. 로그아웃해도 폰 기록은 남는다
await z.click('#t-set');await z.click('#g-c2');assert.equal(await z.evaluate(()=>localStorage['aligner.v1.auth']??null),null);assert.deepEqual(await z.st(),zs);await z.reload();assert.match(await z.textContent('#t-n'),/3번/);
assert.deepEqual(er,[]);console.log('ok');await b.close()})().catch(e=>{console.error(e);process.exit(1)});
