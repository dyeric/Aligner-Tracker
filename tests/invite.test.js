// 초대 링크로 가입하는 시험. 진짜 Supabase 대신 초대 확인과 비밀번호 저장만 흉내 낸 가짜 서버를 쓴다.
const {chromium,devices}=require('playwright'),fs=require('fs'),assert=require('assert');
const APP='http://localhost:8125',SB='https://test.supabase.co',MAIL='friend+a@example.com';
(async()=>{const b=await chromium.launch(),er=[];fs.mkdirSync('shots',{recursive:true});
const html=fs.readFileSync('docs/index.html','utf8').replace(/const SB='[^']*',KEY='[^']*'/,`const SB='${SB}',KEY='sb_publishable_test'`);assert(html.includes(SB));
const H={'access-control-allow-origin':'*','access-control-allow-headers':'*','access-control-allow-methods':'*'};
const phone=async(hash,device='iPhone 13')=>{const srv={left:new Set(['tok']),pass:null,calls:[],fail:null},ses={access_token:'at',refresh_token:'rt',expires_in:3600,user:{id:'friend',email:MAIL}};
const cx=await b.newContext({...devices[device],timezoneId:'Asia/Seoul',locale:'ko-KR',serviceWorkers:'block'});await cx.grantPermissions(['clipboard-read','clipboard-write'],{origin:APP});
await cx.route(APP+'/**',r=>new URL(r.request().url()).pathname==='/'?r.fulfill({contentType:'text/html',body:html}):r.fulfill({status:204,body:''}));
await cx.route(SB+'/**',r=>{const q=r.request(),u=new URL(q.url()),out=(s,j)=>r.fulfill({status:s,headers:H,contentType:'application/json',body:JSON.stringify(j)});if(q.method()==='OPTIONS')return r.fulfill({status:204,headers:H});
const body=q.postData()?JSON.parse(q.postData()):null,at=u.pathname;srv.calls.push(at);
if(at==='/auth/v1/verify'){assert.equal(body.type,'invite');return srv.left.delete(body.token_hash)?out(200,ses):out(403,{error_code:'otp_expired'})}
if(at==='/auth/v1/user'){assert.equal(q.headers().authorization,'Bearer at');const f=srv.fail;srv.fail=null;if(f==='off')return r.abort();if(f==='weak')return out(422,{error_code:'weak_password'});if(body.password===srv.pass)return out(422,{error_code:'same_password'});srv.pass=body.password;return f==='lost'?r.abort():out(200,{id:'friend',email:MAIL})}
if(at==='/auth/v1/token')return body.email===MAIL&&body.password===srv.pass?out(200,ses):out(400,{error_code:'invalid_credentials'});
assert.equal(at,'/rest/v1/aligner_records');return out(200,q.method()==='POST'?[{rev:1,data:body.data}]:[])});
const p=await cx.newPage();p.on('pageerror',e=>er.push(e.message));p.srv=srv;await p.goto(APP+'/'+hash);
p.set=async(a='my-own-pass',c=a)=>{await p.fill('#k-n',a);await p.fill('#k-n2',c);await p.click('#k-ok')};p.says=t=>p.waitForFunction(t=>document.querySelector('#k-err')?.textContent.includes(t),t);p.title=t=>p.waitForFunction(t=>document.querySelector('dialog[open] h2')?.textContent===t,t);
p.auth=()=>p.evaluate(()=>JSON.parse(localStorage['aligner.v1.auth']||'null'));p.kept=()=>p.evaluate(()=>sessionStorage['aligner.v1.invite']||null);return p};
const link='#invite=tok&email='+encodeURIComponent(MAIL);
await Promise.all([
// 1. 아이폰: 링크를 여는 것만으로는 초대가 쓰이지 않고, 비밀번호를 정하면 홈 화면 안내가 나온다
(async()=>{const p=await phone(link);await p.title('비밀번호 정하기');assert.equal(await p.inputValue('#i-e'),MAIL);assert.deepEqual(p.srv.calls,[]);assert.equal(new URL(p.url()).hash,'');await p.screenshot({path:'shots/invite1.png'});
await p.set('my-own-pass','my-own-pasS');await p.says('서로 달라요');assert.deepEqual(p.srv.calls,[]);await p.set();await p.title('가입을 마쳤어요');assert.equal(p.srv.pass,'my-own-pass');assert.match(await p.textContent('dialog'),/홈 화면에 추가/);assert.equal(await p.auth(),null);assert.equal(await p.kept(),null);await p.screenshot({path:'shots/invite2.png'});
await p.click('#i-c');await p.waitForFunction(()=>document.querySelector('#i-c').textContent==='복사했어요');assert.equal(await p.evaluate(()=>navigator.clipboard.readText()),APP+'/');await p.click('dialog [data-x]');assert(await p.isVisible('#v-setup'));await p.reload();assert(await p.isHidden('dialog'))})(),
// 2. 아이폰이 아니면 그 자리에서 로그인한다
(async()=>{const p=await phone(link,'Pixel 7');await p.set();await p.title('가입을 마쳤어요');assert.doesNotMatch(await p.textContent('dialog'),/홈 화면/);await p.click('#k-ok');await p.waitForFunction(()=>localStorage['aligner.v1.auth']);assert.equal((await p.auth()).email,MAIL);await p.waitForSelector('dialog',{state:'hidden'});assert(await p.isHidden('#s-cloud'))})(),
// 3. 초대는 확인됐는데 비밀번호 저장이 실패하면, 새로 열어도 이어서 할 수 있다
(async()=>{const p=await phone(link);p.srv.fail='weak';await p.set();await p.says('더 어려운');p.srv.fail='off';await p.set();await p.says('인터넷');await p.reload();await p.title('비밀번호 정하기');assert.equal(await p.inputValue('#i-e'),MAIL);
p.srv.fail='lost';await p.set();await p.says('인터넷');await p.click('#k-ok');await p.title('가입을 마쳤어요');assert.equal(p.srv.calls.filter(x=>x.endsWith('verify')).length,1)})(),
// 4. 이미 쓴 링크와 만료된 링크
(async()=>{const p=await phone('#invite=used');assert(await p.isHidden('#i-l'));await p.set();await p.says('만료됐거나 이미 쓰였어요');assert.equal(await p.kept(),null);await p.screenshot({path:'shots/invite3.png'});
await p.goto(APP+'/#error=access_denied&error_code=otp_expired&error_description=x');await p.title('초대 링크를 열 수 없어요');await p.click('#i-in');await p.title('로그인')})(),
// 5. Supabase 기본 메일의 링크도 받고, 주소에 로그인 정보를 남기지 않는다. 다른 종류의 링크는 무시한다
(async()=>{const p=await phone('#access_token=at&expires_in=3600&refresh_token=rt&token_type=bearer&type=invite');await p.title('비밀번호 정하기');assert.equal(new URL(p.url()).hash,'');await p.set();await p.title('가입을 마쳤어요');assert.deepEqual(p.srv.calls,['/auth/v1/user']);
const q=await phone('#access_token=at&type=recovery');assert(await q.isHidden('dialog'));const o=await phone('');assert(await o.isHidden('dialog'))})(),
// 6. 이미 쓰던 폰에서 링크를 열어도 기록은 그대로이고, 열려 있는 탭에서 눌러도 화면이 나온다
(async()=>{const p=await phone('');await p.fill('#s-n','7');await p.click('#s-go');const was=await p.evaluate(()=>localStorage['aligner.v1']);await p.goto(APP+'/'+link);await p.title('비밀번호 정하기');await p.set();await p.title('가입을 마쳤어요');assert.equal(await p.evaluate(()=>localStorage['aligner.v1']),was);await p.click('#k-ok');await p.waitForFunction(()=>JSON.parse(localStorage['aligner.v1.sync']||'{}').sent===localStorage['aligner.v1']);assert.equal((await p.auth()).email,MAIL)})()]);
assert.deepEqual(er,[]);console.log('ok');await b.close()})().catch(e=>{console.error(e);process.exit(1)});
