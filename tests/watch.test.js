// 애플 워치 연결 시험. 설정에서 코드를 만들고 끊는 것과, 워치에서 누른 기록이 앱에 들어오는 것을 가짜 서버로 본다.
// 서버 함수(supabase/watch.sql)는 여기서 시험하지 않는다.
const {chromium,devices}=require('playwright'),fs=require('fs'),assert=require('assert');
const APP='http://localhost:8124',SB='https://test.supabase.co',wait=ms=>new Promise(r=>setTimeout(r,ms));
(async()=>{const b=await chromium.launch(),er=[];fs.mkdirSync('shots',{recursive:true});
const html=fs.readFileSync('docs/index.html','utf8').replace(/const SB='[^']*',KEY='[^']*'/,`const SB='${SB}',KEY='sb_publishable_test'`),srv={row:null,code:null,used:null,n:0,mode:'ok'};
const serve=async r=>{const q=r.request(),p=new URL(q.url()).pathname,H={'access-control-allow-origin':'*','access-control-allow-headers':'*','access-control-allow-methods':'*'},out=(s,j)=>r.fulfill({status:s,headers:H,contentType:'application/json',body:JSON.stringify(j)}),body=q.postData()?JSON.parse(q.postData()):null;
if(q.method()==='OPTIONS'||p==='/auth/v1/logout')return r.fulfill({status:204,headers:H});if(p==='/auth/v1/token')return out(200,{access_token:'a',refresh_token:'r',expires_in:36e5,user:{id:'me'}});
if(p.includes('/rpc/aligner_watch_')){assert.equal(q.headers().authorization,'Bearer a');if(srv.mode==='off')return r.abort();if(srv.mode==='none')return out(404,{});const f=p.split('aligner_watch_')[1];
if(f==='info')return out(200,{on:!!srv.code,mine:!!srv.code&&body.p_code===srv.code,used:srv.used});if(f==='on')return out(200,srv.code='code'+ ++srv.n);assert.equal(f,'off');srv.code=null;return out(200,true)}
if(p.includes('/rpc/'))return out(404,{});if(q.method()==='GET')return out(200,srv.row?[srv.row]:[]);srv.row={rev:(srv.row?.rev||0)+1,data:body.data};return out(200,[srv.row])};
const phone=async()=>{const cx=await b.newContext({viewport:{width:393,height:852},deviceScaleFactor:2,isMobile:true,hasTouch:true,timezoneId:'Asia/Seoul',locale:'ko-KR',serviceWorkers:'block',permissions:['clipboard-read','clipboard-write']});await cx.route(APP+'/**',r=>new URL(r.request().url()).pathname==='/'?r.fulfill({contentType:'text/html',body:html}):r.fulfill({status:204,body:''}));await cx.route(SB+'/**',serve);
const p=await cx.newPage();p.on('pageerror',e=>er.push(e.message));await p.clock.install();await p.goto(APP+'/');
p.login=async()=>{await p.fill('#k-e','me@example.com');await p.fill('#k-p','pw');await p.click('#k-ok');await p.waitForSelector('dialog',{state:'hidden'})};p.says=async(t,id='dialog')=>{for(let i=0;i<150;i++){if((await p.textContent(id)).includes(t))return;await wait(20)}throw Error(t+' ≠ '+await p.textContent(id))};p.v=()=>p.evaluate(()=>JSON.parse(localStorage['aligner.v1.watch']||'null'));
p.open=async()=>{await p.click('#t-set');await p.click('#g-w')};return p};
// 로그인하지 않았으면 보이지 않는다
const p=await phone();await p.fill('#s-n','7');await p.click('#s-go');await p.click('#t-set');assert.equal(await p.locator('#g-w').count(),0);await p.click('#g-c2');await p.login();
// 서버 준비 전이거나 인터넷이 없을 때
for(const[m,t]of[['none','준비되지 않았어요'],['off','연결하지 못했어요']]){srv.mode=m;await p.open();await p.says(t);assert.equal(await p.locator('#q-on').count(),0);await p.click('dialog [data-x]')}srv.mode='ok';
await p.click('#t-set');await p.locator('#g-w').scrollIntoViewIfNeeded();await p.screenshot({path:'shots/w0.png'});await p.click('#g-w');await p.click('#q-on');await p.says('Apple Watch에서 보기');assert.deepEqual(await p.v(),{uid:'me',code:'code1'});
assert.equal(await p.inputValue('#q-u'),SB+'/rest/v1/rpc/aligner_watch?apikey=sb_publishable_test');await p.screenshot({path:'shots/w1.png'});await p.click('[data-c="q-c"]');assert.equal(await p.evaluate(()=>navigator.clipboard.readText()),'code1');await p.locator('#q-off').scrollIntoViewIfNeeded();await p.screenshot({path:'shots/w2.png'});await p.click('#q-a [data-x]');
// 워치에서 뺐다: 켜 둔 화면에는 1분 안에, 다시 열면 바로 나온다. 앱에서 이어서 끼면 그 기록이 끝난다
const press=()=>{const d=JSON.parse(JSON.stringify(srv.row.data)),o=d.outs.find(x=>x.e===null),n=Date.now();o?o.e=n:d.outs.push({s:n-1e3,e:null});srv.used=n;srv.row={rev:srv.row.rev+1,data:d}};
press();assert.equal(await p.textContent('#go'),'지금 뺐어요');await p.clock.runFor(61e3);await p.says('다시 꼈어요','#go');press();await p.reload();await p.says('지금 뺐어요','#go');press();await p.reload();await p.says('다시 꼈어요','#go');await p.click('#go');await p.clock.runFor(1e3);for(let i=0;i<100&&srv.row.data.outs.some(o=>!o.e);i++)await wait(20);assert(srv.row.data.outs.every(o=>o.e));assert.equal(srv.row.data.outs.length,2);assert(await p.isHidden('#cloud'));
// 코드는 만든 폰에서만 다시 볼 수 있다. 다른 폰에서 새로 만들면 바뀐다
await p.open();await p.says('마지막으로 워치에서 누른 시각');assert.equal(await p.inputValue('#q-c'),'code1');await p.click('#q-a [data-x]');
const q=await phone();await q.click('#s-cloud');await q.login();await q.open();await q.says('만든 폰에서만');assert.equal(await q.locator('#q-c').count(),0);await q.click('#q-on');await q.says('단축어 앱에서');assert.equal(await q.inputValue('#q-c'),'code2');await p.open();await p.says('만든 폰에서만');assert.equal(await p.v(),null);await p.click('#q-a [data-x]');
// 끊기
await q.click('#q-off');await q.waitForSelector('#q-on');assert.equal(srv.code,null);assert.equal(await q.v(),null);await q.click('#q-on');await q.says('단축어 앱에서');await q.click('#q-a [data-x]');
// 로그아웃하면 이 폰에 코드를 남기지 않는다
await q.click('#t-set');await q.click('#g-c2');assert.equal(await q.v(),null);
assert.deepEqual(er,[]);console.log('ok');await b.close()})().catch(e=>{console.error(e);process.exit(1)});
