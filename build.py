import re
# 앱 이름은 여기서만 바꿉니다. SHORT는 홈 화면 아이콘 밑에 나옵니다.
NAME='Aligner Tracker'
SHORT='Aligner'
# 서버 저장에 쓰는 Supabase 주소와 공개용 키(sb_publishable_...). 비워 두면 서버 저장 기능이 화면에 나오지 않습니다.
# 비밀 키(sb_secret_..., service_role)와 데이터베이스 비밀번호는 절대 넣지 마세요.
SB_URL='https://utvituoheatjrxdmrole.supabase.co'
SB_KEY='sb_publishable_bgSGiA805nU2aVvTts1lQw_ceFoxw9s'
assert not SB_KEY or SB_KEY.startswith('sb_publishable_')
s=open('src/page.html').read().replace('{{NAME}}',NAME).replace('{{SB_URL}}',SB_URL).replace('{{SB_KEY}}',SB_KEY)
open('preview.html','w').write(s.replace('<!--HEAD-->\n','').replace('<!--SW-->',''))
h='''<meta name="apple-mobile-web-app-capable" content="yes"><meta name="mobile-web-app-capable" content="yes"><meta name="apple-mobile-web-app-status-bar-style" content="black-translucent"><meta name="apple-mobile-web-app-title" content="'''+SHORT+'''"><meta name="theme-color" content="#0e0b0d"><meta name="robots" content="noindex">
<link rel="manifest" href="manifest.json"><link rel="apple-touch-icon" href="icon-180.png"><link rel="icon" href="icon-180.png">'''
s=re.sub(r'<meta name="claude:search".*?>\n','',s)
open('docs/index.html','w').write(s.replace('<!--HEAD-->',h).replace('<!--SW-->','<script>if("serviceWorker"in navigator)navigator.serviceWorker.register("sw.js").catch(()=>{})</script>'))
open('docs/manifest.json','w').write('{"name":"'+NAME+'","short_name":"'+SHORT+'","lang":"ko","start_url":"./","scope":"./","display":"standalone","background_color":"#0e0b0d","theme_color":"#0e0b0d","icons":[{"src":"icon-180.png","sizes":"180x180","type":"image/png"},{"src":"icon-512.png","sizes":"512x512","type":"image/png"}]}')
open('docs/sw.js','w').write('''const C="aligner-1",F=["./","index.html","manifest.json","icon-180.png","icon-512.png"];
self.addEventListener("install",e=>e.waitUntil(caches.open(C).then(c=>c.addAll(F)).then(()=>self.skipWaiting())));
self.addEventListener("activate",e=>e.waitUntil(caches.keys().then(k=>Promise.all(k.filter(x=>x.startsWith("aligner-")&&x!==C).map(x=>caches.delete(x)))).then(()=>self.clients.claim())));
self.addEventListener("fetch",e=>{if(e.request.method!=="GET"||new URL(e.request.url).origin!==location.origin)return;e.respondWith(fetch(e.request).then(r=>{if(r.ok){const k=r.clone();e.waitUntil(caches.open(C).then(c=>c.put(e.request,k)))}return r}).catch(()=>caches.match(e.request,{ignoreSearch:true}).then(r=>r||caches.match("./"))))});
self.addEventListener("push",e=>{let d={};try{d=e.data.json()}catch(x){}e.waitUntil(self.registration.showNotification(d.title||"장치를 다시 낄 시간이에요",{body:d.body||"",icon:"icon-180.png",tag:"out"}))});
self.addEventListener("notificationclick",e=>{e.notification.close();e.waitUntil(self.clients.matchAll({type:"window"}).then(l=>l.length?l[0].focus():self.clients.openWindow("./")))});
''')
