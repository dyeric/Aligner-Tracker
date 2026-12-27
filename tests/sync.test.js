// 서버 저장 시험. 진짜 Supabase 대신 같은 규칙(rev가 같을 때만 덮어씀)으로 답하는 가짜 서버를 쓴다.
const {chromium,devices}=require('playwright'),fs=require('fs'),assert=require('assert');
const APP='http://localhost:8124',SB='https://test.supabase.co',UID='11111111-1111-1111-1111-111111111111';
(async()=>{const b=await chromium.launch(),er=[];fs.mkdirSync('shots',{recursive:true});
const html=fs.readFileSync('docs/index.html','utf8').replace(/const SB='[^']*',KEY='[^']*'/,`const SB='${SB}',KEY='sb_publishable_test'`);assert(html.includes(SB));
const users={'me@example.com':['pw',UID]},ids={},kid={};
const srv={rows:{},get row(){return this.rows[UID]||null},set row(v){this.rows[UID]=v},old:[],mode:'ok',n:0,at:new Set,rt:new Set};
const sort=v=>Array.isArray(v)?v.map(sort):v&&typeof v==='object'?Object.fromEntries(Object.keys(v).sort().reverse().map(k=>[k,sort(v[k])])):v;// jsonb처럼 키 순서가 바뀐다
const serve=async r=>{const q=r.request(),u=new URL(q.url()),m=q.method(),H={'access-control-allow-origin':'*','access-control-allow-headers':'*','access-control-allow-methods':'*'},out=(s,j)=>r.fulfill({status:s,headers:H,contentType:'application/json',body:JSON.stringify(j)});
if(m==='OPTIONS')return r.fulfill({status:204,headers:H});if(srv.mode==='off')return r.abort();if(srv.mode==='500')return out(503,{});
const body=q.postData()?JSON.parse(q.postData()):null;
if(u.pathname==='/auth/v1/logout')return r.fulfill({status:204,headers:H});
const give=id=>{srv.n++;ids['r'+srv.n]=ids['Bearer a'+srv.n]=id;srv.at.add('Bearer a'+srv.n);srv.rt.add('r'+srv.n);return out(200,{access_token:'a'+srv.n,refresh_token:'r'+srv.n,expires_in:3600,user:{id}})};
if(u.pathname==='/auth/v1/user'){const id=ids[q.headers().authorization],k=Object.values(users).find(x=>x[1]===id);assert.equal(m,'PUT');assert.equal(body.current_password,k[0]);if(body.password===k[0])return out(422,{error_code:'same_password'});k[0]=body.password;return out(200,{id})}
if(u.pathname==='/auth/v1/token'){let id=null;if(body.password){const k=users[body.email];id=k&&k[0]===body.password?k[1]:null}else{/* 답을 못 받고 앱이 닫힌 경우를 위해 Supabase는 바로 앞 토큰도 받아 준다 */const t=body.refresh_token;if(srv.rt.delete(t)||srv.rt.has(kid[t])){id=ids[t];kid[t]='r'+(srv.n+1)}}const ok=id;if(!ok)return out(400,{error_code:body.password?'invalid_credentials':'refresh_token_not_found'});return give(id)}
if(u.pathname.startsWith('/rest/v1/rpc/aligner_push_'))return out(404,{});assert.equal(u.pathname,'/rest/v1/aligner_records');if(!srv.at.has(q.headers().authorization))return out(401,{});
const rev=u.searchParams.get('rev'),reply=(s,j)=>srv.mode==='lost'?r.abort():out(s,j);
const me=ids[q.headers().authorization],row=srv.rows[me];if(m!=='POST')assert.equal(u.searchParams.get('user_id'),'eq.'+me);
if(m==='GET')return out(200,row?[row]:[]);
if(m==='POST'){if(row)return out(409,{});return reply(201,[srv.rows[me]={rev:1,data:sort(body.data)}])}
assert.equal(m,'PATCH');assert(rev);if(!row||rev!=='eq.'+row.rev)return out(200,[]);srv.old.push(row);return reply(200,[srv.rows[me]={rev:row.rev+1,data:sort(body.data)}])};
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
const p=await phone();await p.start(7);await p.click('#go');await p.clock.runFor(5*60e3);await p.click('#go');assert.equal(srv.row,null);assert.doesNotMatch(await p.innerText('#v-today'),/저장/);await p.click('#t-set');assert.match(await p.textContent('#g-net'),/이 폰에만 저장 중/);await p.click('dialog [data-x]');const before=await p.st();assert.equal(before.outs.length,1);
// 2. 틀린 비밀번호, 이어서 로그인하면 기존 기록이 그대로 올라간다
await p.click('#t-set');assert.match(await p.textContent('#g-msg'),/글로 복사/);await p.screenshot({path:'shots/k1.png'});await p.click('#g-c2');await p.login('no');await p.until(async()=>/맞지 않아요/.test(await p.textContent('#k-err')));await p.screenshot({path:'shots/k2.png'});
await p.login();await p.synced();assert.deepEqual(await p.st(),before);
await p.click('#t-set');assert.doesNotMatch(await p.innerText('#v-today'),/저장/);assert.match(await p.textContent('#g-net'),/me@example.com\n서버에 저장됨 · 12월 24일/);assert.equal(await p.locator('#g-b,#g-r,#g-x').count(),0);assert(!/백업/.test(await p.textContent('dialog')));await p.screenshot({path:'shots/k3.png'});await p.click('dialog [data-x]');await p.evaluate(()=>document.querySelector('#toast').hidden=true);await p.screenshot({path:'shots/k9.png'});
// 3. 바꾸면 곧 서버에 복사
await p.click('#go');await p.synced();assert.equal(srv.row.rev,2);
// 4. 인터넷이 없거나 서버가 고장 나도 기록되고, 돌아오면 올라간다
for(const m of['off','500']){srv.mode=m;const r=srv.row.rev;await p.clock.runFor(60e3);await p.click('#go');await p.clock.runFor(3e3);await wait(100);assert.equal(srv.row.rev,r);assert(!(await p.sent()));await p.click('#t-set');assert.match(await p.textContent('#g-net'),/인터넷이 되면 서버에 저장해요/);await p.click('dialog [data-x]');srv.mode='ok';await p.synced();assert(srv.row.rev>r)}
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
await z.click('#t-set');await z.click('#g-c2');assert.equal(await z.evaluate(()=>localStorage['aligner.v1.auth']??null),null);assert.deepEqual(await z.st(),zs);await z.reload();assert.match(await z.textContent('#t-n'),/3번/);await z.click('#t-set');assert.match(await z.textContent('#g-net'),/이 폰에만 저장 중/);await z.screenshot({path:'shots/k10.png'});
// 13. 운영자가 만들어 준 계정으로 로그인하면 자기 기록만 저장되고, 비밀번호를 바꿀 수 있다
{const w=await phone(),mail='friend@example.com',ID='friend',mineRow=srv.row={rev:7,data:zs};users[mail]=['temp-pass',ID];users['new@example.com']=['temp-pass','new'];
const enter=async(e,a)=>{await w.fill('#k-e',e);await w.fill('#k-p',a);await w.click('#k-ok')},says=t=>w.until(async()=>(await w.textContent('#k-err')).includes(t));
await w.start(2);await w.click('#t-set');await w.click('#g-c2');await enter(mail,'temp-pass');await w.until(async()=>await w.sent()&&!!srv.rows[ID]);assert.deepEqual(srv.rows[ID].data,await w.st());assert.equal(srv.row,mineRow);
const change=async(a,n,m)=>{await w.fill('#k-p',a);await w.fill('#k-n',n);await w.fill('#k-n2',m);await w.click('#k-ok')};
await w.click('#t-set');await w.locator('#g-pw').scrollIntoViewIfNeeded();await w.screenshot({path:'shots/k8.png'});await w.click('#g-pw');await w.screenshot({path:'shots/k6.png'});
await change('temp-pass','my-own-pass','my-own-pasS');await says('서로 달라요');await change('wrong','my-own-pass','my-own-pass');await says('지금 비밀번호가 맞지');await change('temp-pass','temp-pass','temp-pass');await says('다른 비밀번호');
await change('temp-pass','my-own-pass','my-own-pass');await w.until(()=>w.isHidden('dialog'));assert.equal(users[mail][0],'my-own-pass');await w.click('#go');await w.until(()=>w.sent());await w.clock.runFor(60e3);await w.click('#go');
// 14. 로그인은 껐다 켜도, 두 달 뒤에 열어도 이어진다
await w.clock.fastForward(60*864e5);await w.reload();await w.click('#go');await w.until(()=>w.sent());assert.equal(srv.rows[ID].data.outs.length,2);assert(await w.isHidden('#cloud'));
// 15. 한 폰에서 다른 계정으로 바꾸면 앞사람 기록을 그냥 올리지 않는다
const first=srv.rows[ID];await w.click('#t-set');await w.click('#g-c2');await w.click('#t-set');await w.click('#g-c2');await enter('new@example.com','temp-pass');await w.until(()=>w.isVisible('#h-n'));assert.equal(srv.rows.new,undefined);await w.screenshot({path:'shots/k7.png'});
await w.click('#h-n');assert(await w.isVisible('#v-setup'));await w.start(1);await w.until(async()=>await w.sent()&&!!srv.rows.new);assert.equal(srv.rows.new.data.trays[0].n,1);assert.equal(srv.rows[ID],first)}
// 16. 숨겨진 초기화: 제목을 7번 이어서 누르고 '초기화'를 입력해야 지워진다
{const tap=async(x,n)=>{for(let i=0;i<n;i++)await x.click('dialog h2')},hid=async x=>{await x.click('#t-set');await tap(x,6);assert(await x.isHidden('#x-t'));await tap(x,1)},go=async(x,t)=>{await x.fill('#x-t',t);await x.click('#k-ok')},says=(x,t)=>x.until(async()=>(await x.textContent('#k-err')).includes(t)),keys=x=>x.evaluate(()=>Object.keys(localStorage).sort());
srv.rows[UID]=null;const l=await phone();await l.start(5);
await l.click('#t-set');await tap(l,4);await l.clock.runFor(1500);await tap(l,4);assert(await l.isHidden('#x-t'));await l.click('dialog [data-x]');
await hid(l);assert.match(await l.textContent('dialog'),/이 폰의 기록만/);await go(l,'초기');await says(l,'똑같이');assert.equal((await l.st()).trays[0].n,5);await go(l,'초기화');assert(await l.isVisible('#v-setup'));assert.equal(await l.st(),null);await l.reload();assert(await l.isVisible('#v-setup'));assert.deepEqual(await keys(l),[]);
// 로그인한 폰 둘: 인터넷이 없으면 아무것도 지우지 않고, 되면 서버와 다른 폰도 비워진다
await l.start(5);await l.click('#t-set');await l.click('#g-c2');await l.login();await l.synced();const m=await phone();await m.click('#s-cloud');await m.login();await m.synced();
const was=srv.row;await hid(l);assert.match(await l.textContent('dialog'),/다른 기기도 함께/);assert.doesNotMatch(await l.textContent('dialog'),/백업/);await l.screenshot({path:'shots/r1.png'});srv.mode='off';await go(l,'초기화');await says(l,'끝내지 못했어요');assert.deepEqual(await l.st(),was.data);assert.equal(srv.row,was);srv.mode='ok';await l.click('#k-ok');await l.until(()=>l.isVisible('#v-setup'));
assert(srv.row.data.reset&&!srv.row.data.outs);assert(srv.old.includes(was));assert.equal(await l.st(),null);assert.deepEqual([await l.inputValue('#s-n'),await l.inputValue('#s-date')],['1','2026-12-24']);await l.screenshot({path:'shots/r2.png'});
await l.reload();await l.clock.runFor(3e3);await wait(200);assert(await l.isVisible('#v-setup'));assert(await l.isHidden('#cloud'));
await m.reload();await m.until(()=>m.isVisible('#v-setup'));assert.equal(await m.st(),null);
// 새로 시작하면 묻지 않고 이어서 저장되고, 다른 폰도 받아 온다
await l.start(1);await l.synced();assert(await l.isHidden('#cloud'));await m.reload();await m.until(async()=>same(await m.st(),srv.row.data));
// 저장하지 못한 기록이 있는 폰은 그냥 지우지 않고 물어본다
for(const keepMine of[true,false]){srv.mode='off';await m.clock.runFor(60e3);await m.click('#go');await m.clock.runFor(3e3);await wait(100);const mine=await m.st();srv.mode='ok';await m.close();
await hid(l);await go(l,'초기화');await l.until(()=>l.isVisible('#v-setup'));const n=await m.context().newPage();
await n.goto(APP+'/');for(let i=0;i<200&&!await n.isVisible('#cloud');i++)await wait(50);assert.match(await n.textContent('#cloud'),/골라 주세요/);await n.click('#cloud button');assert.match(await n.textContent('dialog'),/초기화했어요/);await n.screenshot({path:'shots/r3.png'});
const now=()=>n.evaluate(()=>JSON.parse(localStorage['aligner.v1']||'null'));assert.deepEqual(await now(),mine);await n.click(keepMine?'#h-l':'#h-n');
if(keepMine){for(let i=0;i<200&&!same(srv.row.data,mine);i++)await wait(50);assert.deepEqual(srv.row.data,mine);await l.reload();await l.until(async()=>same(await l.st(),mine));
await n.close();const z=await phone();await z.click('#s-cloud');await z.login();await z.synced();Object.assign(m,{close:()=>z.close(),context:()=>z.context(),click:(...a)=>z.click(...a),st:()=>z.st(),clock:z.clock})}
else{assert(await n.isVisible('#v-setup'));assert.equal(await now(),null)}}
// 초기화한 계정에 기록이 있는 새 폰이 로그인하면 그 기록을 올린다
const y=await phone();await y.start(9);await y.click('#t-set');await y.click('#g-c2');await y.login();await y.synced();assert.equal(srv.row.data.trays[0].n,9);
// 로그아웃한 채 폰만 비우고 새로 시작한 뒤 로그인하면, 서버에 남은 기록을 덮지 않고 물어본다
await y.click('#t-set');await y.click('#g-c2');await hid(y);await go(y,'초기화');await y.start(2);const left=srv.row;await y.click('#t-set');await y.click('#g-c2');await y.login();await y.until(()=>y.isVisible('#h-s'));assert.equal(srv.row,left)}
assert.deepEqual(er,[]);console.log('ok');await b.close()})().catch(e=>{console.error(e);process.exit(1)});
