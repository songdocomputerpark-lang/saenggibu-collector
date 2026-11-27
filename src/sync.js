/* sync.js — 실시간 수합용 암호화. DOM 없이 crypto.subtle 만 쓴다.
   교사 브라우저: seal(제출본, 공개키) → 암호문 문자열 → 서버에 저장
   담당자 브라우저: open(암호문, 개인키) → 제출본
   (임의 AES-GCM 키로 본문을 암호화하고, 그 AES 키를 RSA-OAEP 공개키로 감싼다) */
(function (root) {
  'use strict';
  var RSA = { name: 'RSA-OAEP', hash: 'SHA-256' };
  function subtle() {
    var c = (typeof globalThis !== 'undefined' && globalThis.crypto) || (typeof window !== 'undefined' && window.crypto);
    if (!c || !c.subtle) throw new Error('이 브라우저에서는 암호화를 쓸 수 없습니다(https 또는 파일로 열어야 합니다).');
    return c;
  }
  function toB64(buf) {
    var u = new Uint8Array(buf), s = '';
    for (var i = 0; i < u.length; i += 0x8000) s += String.fromCharCode.apply(null, u.subarray(i, i + 0x8000));
    return btoa(s);
  }
  function fromB64(str) {
    var s = atob(String(str)), u = new Uint8Array(s.length);
    for (var i = 0; i < s.length; i++) u[i] = s.charCodeAt(i);
    return u;
  }
  function utf8(s) { return new TextEncoder().encode(s); }

  async function seal(sub, pubJwk) {
    var c = subtle(), S = c.subtle;
    var pub = await S.importKey('jwk', pubJwk, RSA, false, ['encrypt']);
    var aes = await S.generateKey({ name: 'AES-GCM', length: 256 }, true, ['encrypt']);
    var iv = c.getRandomValues(new Uint8Array(12));
    var ct = await S.encrypt({ name: 'AES-GCM', iv: iv }, aes, utf8(JSON.stringify(sub)));
    var raw = await S.exportKey('raw', aes);
    var wk = await S.encrypt({ name: 'RSA-OAEP' }, pub, raw);
    return JSON.stringify({ v: 1, wk: toB64(wk), iv: toB64(iv), ct: toB64(ct) });
  }

  async function open(blob, privJwk) {
    var c = subtle(), S = c.subtle, o;
    try { o = JSON.parse(blob); } catch (e) { throw new Error('암호문 형식이 아닙니다'); }
    if (!o || o.v !== 1 || typeof o.wk !== 'string' || typeof o.iv !== 'string' || typeof o.ct !== 'string') throw new Error('암호문 형식이 아닙니다');
    var priv = await S.importKey('jwk', privJwk, RSA, false, ['decrypt']);
    var raw = await S.decrypt({ name: 'RSA-OAEP' }, priv, fromB64(o.wk));
    var aes = await S.importKey('raw', raw, { name: 'AES-GCM' }, false, ['decrypt']);
    var pt = await S.decrypt({ name: 'AES-GCM', iv: fromB64(o.iv) }, aes, fromB64(o.ct));
    return JSON.parse(new TextDecoder('utf-8').decode(pt));
  }

  // 선생님께 보낼 링크에 넣는 {u: 웹앱 주소, c: 제출 암호} — base64url(UTF-8 JSON)
  function packLink(obj) {
    return toB64(utf8(JSON.stringify(obj))).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
  }
  function unpackLink(str) {
    var b = String(str).replace(/-/g, '+').replace(/_/g, '/');
    while (b.length % 4) b += '=';
    var o = JSON.parse(new TextDecoder('utf-8').decode(fromB64(b)));
    if (!o || typeof o !== 'object') throw new Error('링크 형식이 아닙니다');
    return o;
  }

  var api = { seal: seal, open: open, packLink: packLink, unpackLink: unpackLink };
  if (typeof module !== 'undefined' && module.exports) module.exports = api;
  else root.Sync = api;
})(typeof window !== 'undefined' ? window : this);
