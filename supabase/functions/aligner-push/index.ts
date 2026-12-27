// Aligner Tracker 알림 보내기. Supabase의 Edge Function에 aligner-push라는 이름으로 올립니다.
// push.sql의 1분마다 도는 작업이 보낼 알림이 있을 때만 부릅니다. Verify JWT는 끄고, 대신 데이터베이스에 있는 암호(x-aligner-secret)로 확인합니다.
// 이 파일에는 비밀 키가 없습니다. 서명 키는 처음 불릴 때 만들어 데이터베이스에만 둡니다.
const APP = "https://dyeric.github.io/Aligner-Tracker/";
const te = new TextEncoder();
const b64 = (b) => btoa(String.fromCharCode(...new Uint8Array(b))).replace(/\+/g, "-").replace(/\//g, "_").replace(/=+$/, "");
const raw = (s) => Uint8Array.from(atob(s.replace(/-/g, "+").replace(/_/g, "/")), (c) => c.charCodeAt(0));
const cat = (...a) => { const r = new Uint8Array(a.reduce((n, x) => n + x.length, 0)); let i = 0; for (const x of a) { r.set(x, i); i += x.length; } return r; };

const rpc = async (name, body) => {
  const all = JSON.parse(Deno.env.get("SUPABASE_SECRET_KEYS") || "{}");
  const key = all.default || Object.values(all)[0] || Deno.env.get("SUPABASE_SERVICE_ROLE_KEY");
  // 예전 방식의 키(JWT)는 authorization에도 넣어야 한다
  const auth = key.startsWith("eyJ") ? { authorization: "Bearer " + key } : {};
  const r = await fetch(Deno.env.get("SUPABASE_URL") + "/rest/v1/rpc/" + name, { method: "POST", headers: { apikey: key, "content-type": "application/json", ...auth }, body: JSON.stringify(body) });
  if (!r.ok) throw new Error(name + " " + r.status + " " + await r.text());
  return r.status === 204 ? null : r.json();
};

// 누가 보내는지 밝히는 서명(VAPID, RFC 8292)
const sign = async (origin, pub, priv) => {
  const key = await crypto.subtle.importKey("jwk", priv, { name: "ECDSA", namedCurve: "P-256" }, false, ["sign"]);
  const part = (o) => b64(te.encode(JSON.stringify(o)));
  const head = part({ typ: "JWT", alg: "ES256" }) + "." + part({ aud: origin, exp: Math.floor(Date.now() / 1000) + 12 * 3600, sub: APP });
  return "vapid t=" + head + "." + b64(await crypto.subtle.sign({ name: "ECDSA", hash: "SHA-256" }, key, te.encode(head))) + ", k=" + pub;
};

// 그 기기만 풀 수 있게 내용을 잠근다(RFC 8291, aes128gcm)
const hkdf = async (salt, key, info, n) => new Uint8Array(await crypto.subtle.deriveBits({ name: "HKDF", hash: "SHA-256", salt, info }, await crypto.subtle.importKey("raw", key, "HKDF", false, ["deriveBits"]), n * 8));
const seal = async (text, p256dh, auth) => {
  const EC = { name: "ECDH", namedCurve: "P-256" }, ua = raw(p256dh);
  const me = await crypto.subtle.generateKey(EC, true, ["deriveBits"]), as = new Uint8Array(await crypto.subtle.exportKey("raw", me.publicKey));
  const shared = new Uint8Array(await crypto.subtle.deriveBits({ name: "ECDH", public: await crypto.subtle.importKey("raw", ua, EC, false, []) }, me.privateKey, 256));
  const ikm = await hkdf(raw(auth), shared, cat(te.encode("WebPush: info\0"), ua, as), 32), salt = crypto.getRandomValues(new Uint8Array(16));
  const aes = await crypto.subtle.importKey("raw", await hkdf(salt, ikm, te.encode("Content-Encoding: aes128gcm\0"), 16), "AES-GCM", false, ["encrypt"]);
  const iv = await hkdf(salt, ikm, te.encode("Content-Encoding: nonce\0"), 12);
  // 머리말: salt, 한 덩어리 크기 4096, 보내는 쪽 공개 키. 내용 끝의 2는 마지막 덩어리라는 표시
  return cat(salt, new Uint8Array([0, 0, 16, 0, 65]), as, new Uint8Array(await crypto.subtle.encrypt({ name: "AES-GCM", iv }, aes, cat(te.encode(text), new Uint8Array([2])))));
};

const dur = (m) => { const h = Math.floor(m / 60); return h ? h + "시간" + (m % 60 ? " " + m % 60 + "분" : "") : m + "분"; };

const send = async (x, pub, priv) => {
  try {
    const body = await seal(JSON.stringify({ title: `장치 뺀 지 ${dur(x.mins)} 됐어요`, body: "다시 끼고 앱에서 눌러 주세요." }), x.p256dh, x.auth);
    const r = await fetch(x.endpoint, { method: "POST", body, redirect: "manual", signal: AbortSignal.timeout(10000), headers: { authorization: await sign(new URL(x.endpoint).origin, pub, priv), "content-encoding": "aes128gcm", "content-type": "application/octet-stream", ttl: "1800", urgency: "high", topic: "out" } });
    if (r.ok) return true;
    console.error("push", r.status, await r.text());
    // 404, 410: 앱을 지웠거나 알림을 끈 기기. 429, 5xx: 잠깐 막힌 것. 나머지는 다시 보내도 같아서 두고 기록만 남긴다
    if (r.status === 404 || r.status === 410) await rpc("aligner_push_fail", { p_endpoint: x.endpoint, p_gone: true });
    else if (r.status === 429 || r.status >= 500) await rpc("aligner_push_fail", { p_endpoint: x.endpoint, p_gone: false });
  } catch (e) {
    console.error("push", e);
    await rpc("aligner_push_fail", { p_endpoint: x.endpoint, p_gone: false }).catch(() => {});
  }
  return false;
};

Deno.serve(async (req) => {
  const secret = req.headers.get("x-aligner-secret");
  if (!secret) return new Response("no", { status: 401 });
  const t = await rpc("aligner_push_take", { p_secret: secret });
  if (!t) return new Response("no", { status: 401 });
  if (!t.pub) {
    const k = await crypto.subtle.generateKey({ name: "ECDSA", namedCurve: "P-256" }, true, ["sign", "verify"]);
    const { kty, crv, x, y, d } = await crypto.subtle.exportKey("jwk", k.privateKey);
    await rpc("aligner_push_init", { p_secret: secret, p_pub: b64(await crypto.subtle.exportKey("raw", k.publicKey)), p_priv: { kty, crv, x, y, d } });
    return Response.json({ ready: true });
  }
  const sent = await Promise.all(t.items.map((x) => send(x, t.pub, t.priv)));
  return Response.json({ sent: sent.filter(Boolean).length, of: sent.length });
});
