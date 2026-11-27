// 실시간 수합 암호화 시험: node test_sync.js
'use strict';
const Sync = require('./src/sync.js');
let pass = 0, fail = 0;
function ok(name, cond, info) { if (cond) pass++; else { fail++; console.log('★실패 ' + name + (info ? ' ← ' + info : '')); } }
async function rejects(name, p) { try { await p; ok(name, false, '예외가 나야 함'); } catch (e) { ok(name, true); } }
async function pair() {
  const kp = await globalThis.crypto.subtle.generateKey({ name: 'RSA-OAEP', modulusLength: 2048, publicExponent: new Uint8Array([1, 0, 1]), hash: 'SHA-256' }, true, ['encrypt', 'decrypt']);
  return { pub: await crypto.subtle.exportKey('jwk', kp.publicKey), priv: await crypto.subtle.exportKey('jwk', kp.privateKey) };
}
(async () => {
  const A = await pair(), B = await pair();
  // 한글 문구 30명 분량
  const entries = [];
  for (let i = 1; i <= 30; i++) entries.push({ grade: 1 + (i % 2), cls: 1 + (i % 12), num: i, name: '홍길동' + i, text: '교육과정 연계 국제화 교육 프로젝트(2026.06.01.-2026.08.26.)에 참가하여 분쟁 지역의 의료 체계를 조사하고 국제 사회의 대응을 비교·분석함. “따옴표”와 『겹낫표』, 😀 이모지, \\ 역슬래시 포함 ' + i, acks: [] });
  const sub = { app: 'ips-record', v: 1, teacher: '김가나', savedAt: new Date().toISOString(), final: false, programs: [{ id: 'p01', title: '테스트', none: false, entries }] };
  const blob = await Sync.seal(sub, A.pub);
  ok('blob 은 문자열', typeof blob === 'string');
  const o = JSON.parse(blob);
  ok('blob 형식', o.v === 1 && typeof o.wk === 'string' && typeof o.iv === 'string' && typeof o.ct === 'string');
  ok('암호문에 평문이 없음', blob.indexOf('홍길동') < 0 && blob.indexOf('국제화') < 0);
  ok('iv 12바이트', Buffer.from(o.iv, 'base64').length === 12);
  const back = await Sync.open(blob, A.priv);
  ok('왕복 동일', JSON.stringify(back) === JSON.stringify(sub));
  ok('한글 보존', back.programs[0].entries[29].name === '홍길동30' && back.programs[0].entries[0].text.indexOf('『겹낫표』') > 0);
  const blob2 = await Sync.seal(sub, A.pub);
  ok('같은 입력도 매번 다른 암호문', blob2 !== blob);
  await rejects('다른 개인 키로는 실패', Sync.open(blob, B.priv));
  // 변조
  const t1 = Object.assign({}, o, { ct: o.ct.slice(0, 20) + (o.ct[20] === 'A' ? 'B' : 'A') + o.ct.slice(21) });
  await rejects('본문 변조 시 실패', Sync.open(JSON.stringify(t1), A.priv));
  const t2 = Object.assign({}, o, { iv: Buffer.from(new Uint8Array(12)).toString('base64') });
  await rejects('iv 변조 시 실패', Sync.open(JSON.stringify(t2), A.priv));
  const wkb = Buffer.from(o.wk, 'base64'); wkb[5] ^= 1;
  await rejects('감싼 키 변조 시 실패', Sync.open(JSON.stringify(Object.assign({}, o, { wk: wkb.toString('base64') })), A.priv));
  await rejects('형식이 틀린 문자열', Sync.open('not json', A.priv));
  await rejects('필드 빠짐', Sync.open(JSON.stringify({ v: 1, wk: 'AAAA' }), A.priv));
  await rejects('버전 다름', Sync.open(JSON.stringify(Object.assign({}, o, { v: 2 })), A.priv));
  // 링크
  const link = { u: 'https://script.google.com/macros/s/AKfycb가나다/exec', c: '비밀 암호?&=#' };
  const s = Sync.packLink(link);
  ok('링크는 base64url', /^[A-Za-z0-9_-]+$/.test(s), s);
  ok('링크 왕복', JSON.stringify(Sync.unpackLink(s)) === JSON.stringify(link));
  ok('빈 암호 왕복', Sync.unpackLink(Sync.packLink({ u: 'https://x.y/z', c: '' })).c === '');
  let bad = false; try { Sync.unpackLink('@@@'); } catch (e) { bad = true; }
  ok('깨진 링크는 예외', bad);
  console.log('sync 시험: 통과 ' + pass + ' / 실패 ' + fail);
  process.exitCode = fail ? 1 : 0;
})();
