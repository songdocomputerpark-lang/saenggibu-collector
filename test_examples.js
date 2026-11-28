// 학생별 참고 예시 암호화 시험: node test_examples.js
'use strict';
const fs = require('fs');
const os = require('os');
const path = require('path');
const { execFileSync } = require('child_process');
const Sync = require('./src/sync.js');
let pass = 0, fail = 0;
function ok(name, cond, info) { if (cond) pass++; else { fail++; console.log('★실패 ' + name + (info ? ' ← ' + info : '')); } }
async function rejects(name, p) { try { await p; ok(name, false, '예외가 나야 함'); } catch (e) { ok(name, true); } }
(async () => {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'ex-test-'));
  const inP = path.join(dir, 'examples.json'), keyP = path.join(dir, 'k.key'), outP = path.join(dir, 'examples.enc.json');
  const data = { v: 1, basis: [{ id: 'P1', title: '질문→탐구→확장' }], items: [{ pid: 'p01', student: '가짜학생', text: '교육과정 연계 국제화 교육 프로젝트(2026.06.01.-2026.08.26.)에 참가하여 “따옴표” 😀 한글을 확인함.' }] };
  fs.writeFileSync(inP, JSON.stringify(data), 'utf8');
  const run = () => execFileSync(process.execPath, [path.join(__dirname, 'encrypt_examples.js'), inP, keyP, outP], { stdio: 'pipe' });
  ok('키 파일이 없으면 새로 만든다', !fs.existsSync(keyP)); run();
  const key = fs.readFileSync(keyP, 'utf8').trim();
  ok('키는 base64url 32바이트', /^[A-Za-z0-9_-]{43}$/.test(key), key.length);
  const enc = JSON.parse(fs.readFileSync(outP, 'utf8'));
  ok('암호문 형식 {v,iv,ct}', enc.v === 1 && Object.keys(enc).sort().join() === 'ct,iv,v' && Buffer.from(enc.iv, 'base64').length === 12);
  ok('암호문에 평문이 없음', fs.readFileSync(outP, 'utf8').indexOf('가짜학생') < 0 && Buffer.from(enc.ct, 'base64').indexOf('가짜학생') < 0);
  const back = await Sync.openEx(enc, key);
  ok('openEx 왕복 동일', JSON.stringify(back) === JSON.stringify(data));
  const k2 = Buffer.alloc(32, 7).toString('base64').replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
  await rejects('틀린 키로는 실패', Sync.openEx(enc, k2));
  await rejects('짧은 키는 실패', Sync.openEx(enc, 'abc'));
  await rejects('변조하면 실패', Sync.openEx(Object.assign({}, enc, { ct: (enc.ct[10] === 'A' ? 'B' : 'A') === enc.ct[10] ? enc.ct : enc.ct.slice(0, 10) + (enc.ct[10] === 'A' ? 'B' : 'A') + enc.ct.slice(11) }), key));
  await rejects('형식이 틀리면 실패', Sync.openEx({ v: 2, iv: 'a', ct: 'b' }, key));
  const before = fs.readFileSync(outP, 'utf8'); run();
  ok('키 파일이 있으면 같은 키를 다시 쓴다', fs.readFileSync(keyP, 'utf8').trim() === key);
  ok('매번 다른 iv', fs.readFileSync(outP, 'utf8') !== before);
  ok('다시 만든 암호문도 같은 키로 열림', JSON.stringify(await Sync.openEx(JSON.parse(fs.readFileSync(outP, 'utf8')), key)) === JSON.stringify(data));
  fs.rmSync(dir, { recursive: true, force: true });
  console.log('examples 시험: 통과 ' + pass + ' / 실패 ' + fail);
  process.exitCode = fail ? 1 : 0;
})();
