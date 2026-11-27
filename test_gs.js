// Code.gs(구글 Apps Script 웹 앱)를 가짜 시트로 돌려 보는 시험.
// 가짜 시트는 일부러 값을 수식·숫자·날짜로 바꿔 버린다(셀 서식이 듣지 않는 최악의 경우에도 저장·조회가 맞는지 확인).
// usage: node test_gs.js
'use strict';
const fs = require('fs'), path = require('path'), vm = require('vm');
let pass = 0, fail = 0;
function ok(name, cond) { if (cond) pass++; else { fail++; console.log('실패: ' + name); } }

function hostile(v) {
  if (typeof v !== 'string' || v === '') return v;
  if (/^[=+]/.test(v)) return '#ERROR!';
  if (/^-?\d+(\.\d+)?$/.test(v)) return Number(v);
  if (/^\d{4}-\d{1,2}(-\d{1,2})?(T.*)?$/.test(v)) return new Date(v.length <= 7 ? v + '-01' : v);
  return v;
}
function makeSheet() {
  const rows = [];   // rows[행][열], 0부터
  function range(r, c, nr, nc) {
    return {
      getValues() {
        const out = [];
        for (let i = 0; i < nr; i++) { const a = []; for (let j = 0; j < nc; j++) { const x = (rows[r - 1 + i] || [])[c - 1 + j]; a.push(x === undefined ? '' : x); } out.push(a); }
        return out;
      },
      setValues(v) {
        if (v.length !== nr || v.some((a) => a.length !== nc)) throw new Error('범위와 값의 크기가 다름');
        for (let i = 0; i < nr; i++) {
          rows[r - 1 + i] = rows[r - 1 + i] || [];
          for (let j = 0; j < nc; j++) { const x = v[i][j]; if (typeof x === 'string' && x.length > 50000) throw new Error('셀 한 칸 5만 자 초과'); rows[r - 1 + i][c - 1 + j] = hostile(x); }
        }
        return this;
      },
      setNumberFormat() { return this; },
    };
  }
  return {
    getRange(a, b, c, d) { return typeof a === 'string' ? { setNumberFormat() { return this; } } : range(a, b, c || 1, d || 1); },
    getLastRow() { let n = 0; rows.forEach((r, i) => { if (r && r.some((x) => x !== '' && x !== undefined)) n = i + 1; }); return n; },
    setFrozenRows() {},
  };
}
let sheet = null;
const ctx = {
  SpreadsheetApp: { getActiveSpreadsheet: () => ({ getSheetByName: () => sheet, insertSheet: () => (sheet = makeSheet()) }) },
  LockService: { getScriptLock: () => ({ waitLock() {}, releaseLock() {} }) },
  ContentService: { MimeType: { JSON: 'json' }, createTextOutput: (t) => ({ text: t, setMimeType() { return this; } }) },
};
vm.createContext(ctx);
vm.runInContext(fs.readFileSync(path.join(__dirname, 'apps_script', 'Code.gs'), 'utf8'), ctx);
function post(o) { return JSON.parse(ctx.doPost({ postData: { contents: typeof o === 'string' ? o : JSON.stringify(o) } }).text); }
function list(room) { return post({ op: 'list', room: room || '2026-2', code: '' }); }
function rowOf(L, who) { return L.rows.filter((r) => r.who === who)[0]; }

ok('doGet', JSON.parse(ctx.doGet().text).ok === true);
ok('빈 목록', list().ok === true && list().rows.length === 0);

const A = '{"v":1,"wk":"abc+/=","iv":"x","ct":"가나다"}';
ok('put', post({ op: 'put', room: '2026-2', who: 0, at: '2026-11-27T01:02:03.000Z', code: '', blob: A }).ok === true);
let L = list();
ok('list 1건', L.rows.length === 1 && L.rows[0].who === 0 && L.rows[0].blob === A);

const B = A.replace('abc', 'abd');
post({ op: 'put', room: '2026-2', who: 0, at: 't', code: '', blob: B });
L = list();
ok('같은 교사는 덮어쓰기', L.rows.length === 1 && L.rows[0].blob === B);

// 칸 경계가 = + 숫자로 시작하는 긴 암호문
const big = 'x'.repeat(45000) + '=' + 'y'.repeat(44999) + '+' + 'z'.repeat(44999) + '12345';
ok('긴 put', post({ op: 'put', room: '2026-2', who: 3, at: 't', code: '', blob: big }).ok === true);
L = list();
ok('긴 암호문 그대로', L.rows.length === 2 && rowOf(L, 3) && rowOf(L, 3).blob === big);
post({ op: 'put', room: '2026-2', who: 3, at: 't', code: '', blob: 'short' });
L = list();
ok('줄어든 암호문(남는 칸 비움)', L.rows.length === 2 && rowOf(L, 3).blob === 'short');

post({ op: 'put', room: 'other', who: 0, at: 't', code: '', blob: 'q' });
ok('room 구분', list().rows.length === 2 && list('other').rows.length === 1 && rowOf(list(), 0).blob === B);

ok('who 음수', post({ op: 'put', room: '2026-2', who: -1, at: 't', blob: 'a' }).err === 'bad');
ok('who 문자열', post({ op: 'put', room: '2026-2', who: '1', at: 't', blob: 'a' }).err === 'bad');
ok('빈 암호문', post({ op: 'put', room: '2026-2', who: 1, at: 't', blob: '' }).err === 'bad');
ok('너무 긴 암호문', post({ op: 'put', room: '2026-2', who: 1, at: 't', blob: 'a'.repeat(450001) }).err === 'bad');
ok('최대 길이', post({ op: 'put', room: '2026-2', who: 1, at: 't', blob: 'a'.repeat(450000) }).ok === true && rowOf(list(), 1).blob.length === 450000);
ok('깨진 요청', post('not json').err === 'bad' && post({ op: 'zzz', room: 'r' }).err === 'bad' && post({ op: 'list' }).err === 'bad');

ctx.SUBMIT_CODE = 'abc';
ok('암호 틀림', post({ op: 'list', room: '2026-2', code: 'x' }).err === 'code' && post({ op: 'put', room: '2026-2', who: 0, at: 't', code: '', blob: 'a' }).err === 'code');
ok('암호 맞음', post({ op: 'list', room: '2026-2', code: 'abc' }).ok === true && post({ op: 'put', room: '2026-2', who: 0, at: 't', code: 'abc', blob: 'c' }).ok === true);

console.log('Code.gs 시험: 통과 ' + pass + ' / 실패 ' + fail);
process.exit(fail ? 1 : 0);
