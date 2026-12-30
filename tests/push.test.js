// 알림 시험. 1부는 Edge Function이 보내는 내용을 실제 기기처럼 풀어 보고, 2부는 설정 화면에서 켜고 끄는 것을 가짜 서버와 가짜 푸시 연결로 본다.
const {chromium,devices}=require('playwright'),fs=require('fs'),os=require('os'),path=require('path'),C=require('crypto'),assert=require('assert');
const wait=ms=>new Promise(r=>setTimeout(r,ms)),b64=b=>Buffer.from(b).toString('base64url'),un=s=>Buffer.from(s,'base64url');
const kd=(salt,key,info,n)=>Buffer.from(C.hkdfSync('sha256',key,salt,info,n));
/* 받는 기기: 잠긴 내용을 푼다(RFC 8291) */
const device=()=>{const e=C.createECDH('prime256v1'),auth=C.randomBytes(16);e.generateKeys();return{p256dh:b64(e.getPublicKey()),auth:b64(auth),open:m=>{const salt=m.subarray(0,16),as=m.subarray(21,86),ikm=kd(auth,e.computeSecret(as),Buffer.concat([Buffer.from('WebPush: info\0'),e.getPublicKey(),as]),32),d=C.createDecipheriv('aes-128-gcm',kd(salt,ikm,'Content-Encoding: aes128gcm\0',16),kd(salt,ikm,'Content-Encoding: nonce\0',12)),x=m.subarray(86);d.setAuthTag(x.subarray(-16));const t=Buffer.concat([d.update(x.subarray(0,-16)),d.final()]);assert.equal(m.readUInt32BE(16),4096);assert.equal(m[20],65);assert.equal(t.at(-1),2);return JSON.parse(t.subarray(0,-1))}}};
const func=async()=>{let handle;const real=fetch,db={pub:null,priv:null,items:[],fail:[]},push={status:201,got:[]};
globalThis.Deno={env:{get:k=>({SUPABASE_URL:'https://db.test',SUPABASE_SECRET_KEYS:'{"default":"sb_secret_test"}'})[k]},serve:h=>handle=h};
globalThis.fetch=async(url,o)=>{const u=new URL(url);if(u.origin==='https://db.test'){assert.equal(o.headers.apikey,'sb_secret_test');assert.equal(o.headers.authorization,undefined);const b=JSON.parse(o.body),f=u.pathname.split('/').pop();
if(f==='aligner_push_take')return b.p_secret==='good'?Response.json({pub:db.pub,priv:db.priv,items:db.items.splice(0)}):Response.json(null);if(f==='aligner_push_init'){db.pub=b.p_pub;db.priv=b.p_priv}else{assert.equal(f,'aligner_push_fail');db.fail.push(b)}return new Response(null,{status:204})}
push.got.push({url,...o});if(push.status==='off')throw Error('끊김');return new Response('',{status:push.status})};
const tmp=path.join(fs.mkdtempSync(path.join(os.tmpdir(),'push-')),'f.mjs');fs.copyFileSync('supabase/functions/aligner-push/index.ts',tmp);await import(tmp);
const call=s=>handle(new Request('https://x.test/',{method:'POST',headers:s?{'x-aligner-secret':s}:{}}));
assert.equal((await call()).status,401);assert.equal((await call('bad')).status,401);
assert.deepEqual(await(await call('good')).json(),{ready:true});assert.equal(un(db.pub).length,65);
for(const[mins,title]of[[60,'장치 뺀 지 1시간 됐어요'],[95,'장치 뺀 지 1시간 35분 됐어요'],[30,'장치 뺀 지 30분 됐어요']]){const d=device();db.items=[{endpoint:'https://web.push.apple.com/abc',p256dh:d.p256dh,auth:d.auth,mins}];assert.deepEqual(await(await call('good')).json(),{sent:1,of:1});
const m=push.got.pop(),[,t,k]=m.headers.authorization.match(/^vapid t=(.+), k=(.+)$/),[h,c,s]=t.split('.'),claim=JSON.parse(un(c));assert.equal(d.open(Buffer.from(m.body)).title,title);assert.equal(k,db.pub);assert.equal(claim.aud,'https://web.push.apple.com');assert.match(claim.sub,/^https:/);assert(claim.exp*1e3>Date.now()&&claim.exp*1e3<Date.now()+864e5);
const{x,y}=db.priv;assert(C.verify('sha256',Buffer.from(h+'.'+c),{key:C.createPublicKey({format:'jwk',key:{kty:'EC',crv:'P-256',x,y}}),dsaEncoding:'ieee-p1363'},un(s)))}
for(const[st,gone]of[[410,true],[404,true],[503,false],[429,false],['off',false],[403,null]]){const d=device();push.status=st;db.fail=[];db.items=[{endpoint:'https://web.push.apple.com/z',p256dh:d.p256dh,auth:d.auth,mins:60}];const e=console.error;console.error=()=>{};assert.deepEqual(await(await call('good')).json(),{sent:0,of:1});console.error=e;assert.deepEqual(db.fail.map(f=>f.p_gone),gone===null?[]:[gone])}
globalThis.fetch=real;delete globalThis.Deno};
const app=async()=>{const APP='http://localhost:8124',SB='https://test.supabase.co',KEY=b64(Buffer.concat([Buffer.from([4]),C.randomBytes(64)])),b=await chromium.launch(),er=[];fs.mkdirSync('shots',{recursive:true});
const html=fs.readFileSync('docs/index.html','utf8').replace(/const SB='[^']*',KEY='[^']*'/,`const SB='${SB}',KEY='sb_publishable_test'`),srv={row:null,on:[],off:[],mode:'ok',key:KEY,recs:0};
const serve=async r=>{const q=r.request(),u=new URL(q.url()),H={'access-control-allow-origin':'*','access-control-allow-headers':'*','access-control-allow-methods':'*'},out=(s,j)=>r.fulfill({status:s,headers:H,contentType:'application/json',body:JSON.stringify(j)}),body=q.postData()?JSON.parse(q.postData()):null,p=u.pathname;
if(q.method()==='OPTIONS')return r.fulfill({status:204,headers:H});if(p==='/auth/v1/logout')return r.fulfill({status:204,headers:H});if(p==='/auth/v1/token')return out(200,{access_token:'a',refresh_token:'r',expires_in:36e5,user:{id:body.email||'me'}});
if(p.includes('/rpc/')){assert.equal(q.headers().authorization,'Bearer a');if(srv.mode==='off')return r.abort();if(srv.mode==='none')return out(404,{});const f=p.split('aligner_push_')[1];if(f==='key')return out(200,srv.key);srv[f].push(body);return out(200,true)}
if(q.method()==='GET')return out(200,srv.row?[srv.row]:[]);srv.recs++;srv.row={rev:(srv.row?.rev||0)+1,data:body.data};return out(200,[srv.row])};
const phone=async(perm,no)=>{const cx=await b.newContext({...devices['iPhone 13'],timezoneId:'Asia/Seoul',locale:'ko-KR',serviceWorkers:'block'});await cx.route(APP+'/**',r=>new URL(r.request().url()).pathname==='/'?r.fulfill({contentType:'text/html',body:html}):r.fulfill({status:204,body:''}));await cx.route(SB+'/**',serve);
await cx.addInitScript(([perm,no])=>{if(no){delete window.PushManager;return}const L=localStorage;L.t_perm??=perm;
class N{static get permission(){return L.t_perm}static async requestPermission(){if(L.t_perm==='default')L.t_perm=L.t_ans||'granted';return L.t_perm}}window.Notification=N;window.PushManager=class{};
const sub=()=>L.t_sub?{endpoint:'https://web.push.apple.com/'+L.t_sub,options:{applicationServerKey:Uint8Array.from(JSON.parse(L.t_key)).buffer},toJSON(){return{endpoint:this.endpoint,keys:{p256dh:'P'+L.t_sub,auth:'A'}}},async unsubscribe(){delete L.t_sub;return true}}:null;
const reg={pushManager:{getSubscription:async()=>sub(),subscribe:async o=>{if(L.t_perm!=='granted'||!o.userVisibleOnly)throw Error('no');L.t_n=+(L.t_n||0)+1;L.t_sub='s'+L.t_n;L.t_key=JSON.stringify([...o.applicationServerKey]);return sub()}}};
Object.defineProperty(navigator,'serviceWorker',{value:{ready:Promise.resolve(reg),getRegistration:async()=>reg,register:async()=>reg}})},[perm,no]);
const p=await cx.newPage();p.on('pageerror',e=>er.push(e.message));await p.goto(APP+'/');p.says=async(t,id='#g-al')=>{for(let i=0;i<150;i++){if((await p.textContent(id)).includes(t))return;await wait(20)}throw Error(t+' ≠ '+await p.textContent(id))};p.ready=()=>p.waitForSelector('#g-ab:not([disabled])');p.v=()=>p.evaluate(()=>JSON.parse(localStorage['aligner.v1.push']||'null'));
await p.fill('#s-n','7');await p.click('#s-go');return p};
const login=async(p,e='me')=>{await p.click('#t-set');await p.click('#g-c2');await p.fill('#k-e',e+'@example.com');await p.fill('#k-p','pw');await p.click('#k-ok');await p.waitForSelector('dialog',{state:'hidden'})};
const p=await phone('default');await p.click('#t-set');await p.says('로그인하면 켤 수 있어요');assert(await p.isDisabled('#g-ab'));await p.click('dialog [data-x]');await login(p);
// 켜기: 기본은 1시간
await p.click('#t-set');await p.says('고르지 않으면 1시간 뒤');await p.ready();assert(await p.isHidden('#g-aw'));await p.screenshot({path:'shots/p1.png'});await p.click('#g-ab');await p.waitForSelector('#g-aw');assert.equal(await p.inputValue('#g-am'),'60');assert.deepEqual(srv.on.pop(),{p_endpoint:'https://web.push.apple.com/s1',p_p256dh:'Ps1',p_auth:'A',p_min:60});await p.locator('#g-aw').scrollIntoViewIfNeeded();await p.screenshot({path:'shots/p2.png'});
// 시간 바꾸기: 서버에 못 닿으면 전 값으로 돌아간다
await p.selectOption('#g-am','90');await p.says('고르지 않으면 1시간 30분 뒤');assert.equal(srv.on.pop().p_min,90);srv.mode='off';await p.selectOption('#g-am','30');await p.says('인터넷이 되면');assert.equal(await p.inputValue('#g-am'),'90');assert.equal((await p.v()).min,90);srv.mode='ok';await p.click('dialog [data-x]');
// 빼기를 누르면 기다리지 않고 바로 저장한다
{const n=srv.recs,t=Date.now();await p.click('#go');while(srv.recs===n&&Date.now()-t<700)await wait(10);assert(srv.recs>n,'바로 저장하지 않음')}
// 다시 열면 이어지고, 연결이 끊겼거나 서버 키가 바뀌었으면 새로 연결한다
const again=async()=>{srv.on=[];await p.reload();for(let i=0;i<150&&!srv.on.length;i++)await wait(20);return srv.on[0]};
assert.equal((await again()).p_endpoint,'https://web.push.apple.com/s1');await p.evaluate(()=>{delete localStorage.t_sub});assert.equal((await again()).p_endpoint,'https://web.push.apple.com/s2');srv.key=b64(Buffer.concat([Buffer.from([4]),C.randomBytes(64)]));{const o=await again();assert.equal(o.p_endpoint,'https://web.push.apple.com/s3');assert.equal(o.p_min,90)}
// 끄기, 다시 켜면 고른 시간이 남아 있다
await p.click('#t-set');await p.click('#g-ab');await p.waitForSelector('#g-aw',{state:'hidden'});assert.equal(srv.off.pop().p_endpoint,'https://web.push.apple.com/s3');assert.equal(await p.evaluate(()=>localStorage.t_sub),undefined);await p.ready();await p.click('#g-ab');await p.waitForSelector('#g-aw');assert.equal(srv.on.pop().p_min,90);
// 로그아웃하면 이 폰에는 더 오지 않는다. 다른 계정으로 로그인해도 꺼진 채다
await p.click('#g-c2');for(let i=0;i<100&&await p.evaluate(()=>localStorage.t_sub);i++)await wait(20);assert.equal(await p.evaluate(()=>localStorage.t_sub),undefined);assert.equal((await p.v()).on,0);
srv.row=null;srv.on=[];await p.evaluate(()=>localStorage.removeItem('aligner.v1.sync'));await login(p,'you');await p.click('#t-set');await p.ready();assert.equal(await p.textContent('#g-ab'),'켜기');assert.equal(srv.on.length,0);
// 뺄 때마다 시간 고르기: 기록이 먼저 저장되고, 고른 시간은 이번에만 쓰고, 끼면 기본 시간으로 돌아간다
{srv.row=null;srv.on=[];srv.off=[];const q=await phone('default'),mins=()=>srv.on.map(x=>x.p_min),till=async(f,m)=>{for(let i=0;i<150&&!await f();i++)await wait(20);assert(await f(),m+' '+JSON.stringify([mins(),srv.off.length]))},idle=async(n,m)=>{await wait(300);assert.equal(srv.on.length,n,m)};
await login(q);await q.click('#go');await wait(100);assert(await q.isHidden('dialog'));assert(await q.isHidden('#t-al'));await q.click('#go');
await q.click('#t-set');await q.ready();await q.click('#g-ab');await q.waitForSelector('#g-aw');await q.click('dialog [data-x]');srv.on=[];
// 고르지 않고 닫으면 기본 시간 그대로라 따로 보내지 않는다
await q.click('#go');await q.waitForSelector('.waits');assert.match(await q.textContent('#a-ok'),/^\d\d:\d\d에 알림 받기$/);assert.equal(await q.locator('dialog [data-x]').count(),0);assert.equal(await q.textContent('[aria-pressed=true]').then(t=>t.slice(0,3)),'1시간');assert.deepEqual(await q.$$eval('.waits [data-m]',e=>e.map(x=>+x.dataset.m)),[10,15,20,25,30,35,40,45,50,55,60,70,80,90,100,110,120,150,180,210,240,270,300]);assert.equal(await q.locator('.waits [data-m]:visible').count(),11);await q.screenshot({path:'shots/p3.png'});await q.click('#a-more');assert.equal(await q.locator('.waits [data-m]:visible').count(),23);assert(await q.isHidden('#a-more'));await q.click('#a-ok');assert.match(await q.textContent('#t-al'),/^\d\d:\d\d 알림$/);await idle(0);await q.waitForFunction(()=>document.querySelector('#toast').hidden,null,{timeout:9000});await q.screenshot({path:'shots/p4.png'});
await q.click('#go');assert(await q.isHidden('dialog'));assert(await q.isHidden('#t-al'));await idle(0);
// 30분을 고르면 이번만 30분
await q.click('#go');await q.click('[data-m="30"]');assert(await q.isVisible('dialog'));await idle(0,'고르기만 함');await q.click('#a-ok');await till(()=>mins().join()==='30','30분');assert.equal((await q.v()).min,60);await q.click('#go');await till(()=>mins().join()==='30,60','기본으로');assert(srv.row.data.outs.every(o=>o.e));assert.equal(srv.off.length,0);
// 안 받기를 골랐다가 다시 고를 수 있고, 다음에 빼면 다시 기본 시간이다
await q.click('#go');await q.click('#a-no');await till(()=>srv.off.length===1,'안 받기');assert.equal(await q.textContent('#t-al'),'알림 없음');await q.click('#t-al');assert.match(await q.textContent('dialog'),/받지 않기로/);await q.click('#a-more');await q.click('[data-m="90"]');await q.click('#a-ok');await till(()=>mins().at(-1)===90,'다시');await q.click('#t-al');assert(await q.isVisible('[data-m="90"]'));assert.equal(await q.locator('#a-more').count(),0);await q.keyboard.press('Escape');await q.click('#go');await till(()=>mins().at(-1)===60,'기본으로');
// 인터넷이 없을 때 고르면 돌아왔을 때 보낸다
await q.click('#go');await q.waitForSelector('.waits');srv.mode='off';let n=srv.on.length;await q.click('[data-m="20"]');await q.click('#a-ok');await idle(n);srv.mode='ok';await q.evaluate(()=>dispatchEvent(new Event('online')));await till(()=>mins().at(-1)===20,'나중에');
// 알림이 지난 뒤에 더 늦은 시간을 고르면 지웠다 다시 넣어 한 번 더 온다. 지난 시간은 보이지 않는다
await q.evaluate(()=>{const k='aligner.v1',o=JSON.parse(localStorage[k]),x=o.outs.at(-1),v=JSON.parse(localStorage[k+'.push']);x.s-=25*6e4;v.once.s=x.s;o.outs=[x];localStorage[k]=JSON.stringify(o);localStorage[k+'.push']=JSON.stringify(v)});await q.reload();await wait(300);n=srv.off.length;await q.click('#t-al');assert.match(await q.textContent('dialog'),/한 번 더/);assert.equal(await q.locator('[data-m="20"]').count(),0);await q.click('[data-m="40"]');await q.click('#a-ok');await till(()=>srv.off.length===n+1&&mins().at(-1)===40,'한 번 더');await wait(200);assert.equal((await q.v()).redo,undefined);
// 뺀 시각을 고쳐도 고른 시간이 남는다
await q.click('#t-man');await q.click('#a-both');await q.click('[data-k="e-s"][data-m="-5"]');await q.click('#e-ok');await wait(300);assert.equal(mins().at(-1),40);assert.equal((await q.v()).once.s,(await q.evaluate(()=>JSON.parse(localStorage['aligner.v1']).outs.at(-1).s)));
// 시각으로 정하기: 정한 시각에 맞는 분을 보내고, 뺀 시각을 고쳐도 알림 시각은 그대로다. 너무 이르거나 늦은 시각은 받지 않는다
{const hm=t=>new Date(t+9*36e5).toISOString().slice(11,16),o=()=>q.evaluate(()=>JSON.parse(localStorage['aligner.v1']).outs.at(-1).s),t=Math.floor(Date.now()/6e4)*6e4+100*6e4;await q.click('#t-al');
for(const far of[Date.now()-5*6e4,Date.now()+13*36e5]){await q.fill('#a-t',hm(far));assert.match(await q.textContent('#a-err'),/사이로 정해/);assert(await q.isDisabled('#a-ok'))}
await q.fill('#a-t',hm(t));assert.equal(await q.textContent('#a-ok'),hm(t)+'에 알림 받기');await q.click('#a-ok');await till(async()=>mins().at(-1)===Math.floor((t-await o())/6e4),'시각');assert.equal(await q.textContent('#t-al'),hm(t)+' 알림');
await q.click('#t-al');assert.equal(await q.inputValue('#a-t'),hm(t));assert.equal(await q.locator('[aria-pressed=true]').count(),0);await q.locator('.waits [data-m]:visible').first().click();await q.keyboard.press('Escape');assert.equal(await q.textContent('#t-al'),hm(t)+' 알림');
await q.click('#t-man');await q.click('#a-both');await q.click('[data-k="e-s"][data-m="-5"]');await q.click('#e-ok');await till(async()=>mins().at(-1)===Math.floor((t-await o())/6e4),'고친 뒤');assert.equal(await q.textContent('#t-al'),hm(t)+' 알림')}
// 예전 간격으로 골라 둔 기본 시간(130분)은 그대로 남는다
await q.evaluate(()=>{const k='aligner.v1.push',v=JSON.parse(localStorage[k]);v.min=130;localStorage[k]=JSON.stringify(v)});await q.click('#t-set');assert.equal(await q.inputValue('#g-am'),'130');await q.click('dialog [data-x]');
// 뺄 때도 낄 때도 2분과 5분 전 버튼이다. 5분 전에 꼈다고 누르면 그 시각으로 저장된다
{const ago=()=>q.$$eval('[data-ago]',e=>e.map(x=>x.textContent)),last=()=>q.evaluate(()=>JSON.parse(localStorage['aligner.v1']).outs.at(-1).e);assert.deepEqual(await ago(),['2분 전에꼈어요','5분 전에꼈어요']);await q.click('[data-ago="5"]');assert(Math.abs(Date.now()-5*6e4-await last())<5e3);assert.deepEqual(await ago(),['2분 전에뺐어요','5분 전에뺐어요']);await q.click('#t-undo');assert.equal(await last(),null)}
// 창을 연 채 앱을 내리면 닫힌다
await q.click('#t-al');await q.evaluate(()=>{Object.defineProperty(document,'hidden',{value:true});document.dispatchEvent(new Event('visibilitychange'))});assert(await q.isHidden('dialog'));await q.context().close()}
// 막혀 있거나, 서버 준비 전이거나, 쓸 수 없는 브라우저
for(const[perm,no,mode,t]of[['denied',0,'ok','설정 > 알림'],['default',0,'none','지금은 바꿀 수 없어요'],['default',1,'ok','홈 화면에 추가한 앱']]){srv.row=null;srv.mode=mode;const q=await phone(perm,no);await login(q);await q.click('#t-set');await q.says(t);assert(await q.isDisabled('#g-ab'));await q.context().close()}
{srv.row=null;srv.mode='ok';const q=await phone('default');await q.evaluate(()=>localStorage.t_ans='denied');await login(q);await q.click('#t-set');await q.ready();await q.click('#g-ab');await q.says('설정 > 알림');assert.equal(await q.v(),null)}
assert.deepEqual(er,[]);await b.close()};
(async()=>{await func();await app();console.log("ok")})().catch(e=>{console.error(e);process.exit(1)});
