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
await p.click('#t-set');await p.says('1시간이 지나면');await p.ready();assert(await p.isHidden('#g-aw'));await p.screenshot({path:'shots/p1.png'});await p.click('#g-ab');await p.waitForSelector('#g-aw');assert.equal(await p.inputValue('#g-am'),'60');assert.deepEqual(srv.on.pop(),{p_endpoint:'https://web.push.apple.com/s1',p_p256dh:'Ps1',p_auth:'A',p_min:60});await p.locator('#g-aw').scrollIntoViewIfNeeded();await p.screenshot({path:'shots/p2.png'});
// 시간 바꾸기: 서버에 못 닿으면 전 값으로 돌아간다
await p.selectOption('#g-am','90');await p.says('1시간 30분이 지나면');assert.equal(srv.on.pop().p_min,90);srv.mode='off';await p.selectOption('#g-am','30');await p.says('인터넷이 되면');assert.equal(await p.inputValue('#g-am'),'90');assert.equal((await p.v()).min,90);srv.mode='ok';await p.click('dialog [data-x]');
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
// 막혀 있거나, 서버 준비 전이거나, 쓸 수 없는 브라우저
for(const[perm,no,mode,t]of[['denied',0,'ok','설정 > 알림'],['default',0,'none','지금은 바꿀 수 없어요'],['default',1,'ok','홈 화면에 추가한 앱']]){srv.row=null;srv.mode=mode;const q=await phone(perm,no);await login(q);await q.click('#t-set');await q.says(t);assert(await q.isDisabled('#g-ab'));await q.context().close()}
{srv.row=null;srv.mode='ok';const q=await phone('default');await q.evaluate(()=>localStorage.t_ans='denied');await login(q);await q.click('#t-set');await q.ready();await q.click('#g-ab');await q.says('설정 > 알림');assert.equal(await q.v(),null)}
assert.deepEqual(er,[]);await b.close()};
(async()=>{await func();await app();console.log("ok")})().catch(e=>{console.error(e);process.exit(1)});
