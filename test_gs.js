// Code.gs(구글 Apps Script 웹 앱)를 가짜 시트로 돌려 보는 시험.
// 가짜 시트는 일부러 값을 수식·숫자·날짜로 바꿔 버린다(셀 서식이 듣지 않는 최악의 경우에도 저장·조회가 맞는지 확인).
// usage: node test_gs.js [Code.gs 경로]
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
      clearContent() { for (let i = 0; i < nr; i++) { if (!rows[r - 1 + i]) continue; for (let j = 0; j < nc; j++) rows[r - 1 + i][c - 1 + j] = ''; } return this; },
    };
  }
  return {
    rows,
    getRange(a, b, c, d) { return typeof a === 'string' ? { setNumberFormat() { return this; }, setWrap() { return this; } } : range(a, b, c || 1, d || 1); },
    getLastRow() { let n = 0; rows.forEach((r, i) => { if (r && r.some((x) => x !== '' && x !== undefined)) n = i + 1; }); return n; },
    setFrozenRows() {},
    setColumnWidth() {},
  };
}
const sheets = {};
const ctx = {
  SpreadsheetApp: { getActiveSpreadsheet: () => ({ getSheetByName: (n) => sheets[n] || null, insertSheet: (n) => (sheets[n] = makeSheet()) }) },
  LockService: { getScriptLock: () => ({ waitLock() {}, releaseLock() {} }) },
  ContentService: { MimeType: { JSON: 'json' }, createTextOutput: (t) => ({ text: t, setMimeType() { return this; } }) },
};
vm.createContext(ctx);
vm.runInContext(fs.readFileSync(process.argv[2] || path.join(__dirname, 'apps_script', 'Code.gs'), 'utf8'), ctx);
function post(o) { return JSON.parse(ctx.doPost({ postData: { contents: typeof o === 'string' ? o : JSON.stringify(o) } }).text); }
ctx.ADMIN_CODE = 'adm';
function list(room, all) { return post({ op: 'list', room: room || '2026-2', code: '', all: !!all, admin: 'adm' }); }
function status(room) { return post({ op: 'status', room: room || '2026-2', code: '' }); }
function rowOf(L, who) { return L.rows.filter((r) => r.who === who && !r.h)[0]; }

ok('doGet', JSON.parse(ctx.doGet().text).ok === true);
ok('빈 목록', list().ok === true && list().rows.length === 0 && status().rows.length === 0);

const A = '{"v":1,"wk":"abc+/=","iv":"x","ct":"가나다"}';
const AT = '2026-11-27T01:02:03.000Z';
ok('put', post({ op: 'put', room: '2026-2', who: 0, at: AT, code: '', blob: A }).ok === true);
let L = list();
ok('list 1건', L.rows.length === 1 && L.rows[0].who === 0 && L.rows[0].blob === A);
ok('시각이 날짜로 바뀌지 않음', L.rows[0].at === AT);

const B = A.replace('abc', 'abd');
const M0 = '{"f":0,"n":3,"p":{"p01":3,"p12":-1},"e":1,"w":2}';
post({ op: 'put', room: '2026-2', who: 0, at: AT, code: '', blob: B, meta: M0 });
L = list();
ok('같은 교사는 덮어쓰기', L.rows.length === 1 && L.rows[0].blob === B);
let S = status();
ok('status: meta 그대로, 암호문 없음', S.ok && S.rows.length === 1 && S.rows[0].meta === M0 && S.rows[0].at === AT && !('blob' in S.rows[0]) && typeof S.now === 'string');
ok('작성 중은 history 에 쌓지 않음', list('2026-2', true).rows.length === 1);

// 제출(f:1) → history 에도 쌓임, meta 는 객체로 보내도 됨
post({ op: 'put', room: '2026-2', who: 0, at: '2026-11-27T02:00:00.000Z', code: '', blob: A, meta: { f: 1, n: 3 } });
L = list('2026-2', true);
ok('제출은 history 에도', L.rows.length === 2 && L.rows.filter((r) => r.h === 1).length === 1 && L.rows.filter((r) => r.h === 1)[0].blob === A);
ok('meta 객체 → 문자열', status().rows[0].meta === '{"f":1,"n":3}');
post({ op: 'put', room: '2026-2', who: 0, at: 't3', code: '', blob: B, meta: { f: 1 } });
ok('다시 제출하면 history 2건, 최신본 1건', list('2026-2', true).rows.filter((r) => r.h === 1).length === 2 && list().rows.length === 1 && list().rows[0].blob === B);

// 칸 경계가 = + 숫자로 시작하는 긴 암호문
const big = 'x'.repeat(45000) + '=' + 'y'.repeat(44999) + '+' + 'z'.repeat(44999) + '12345';
ok('긴 put', post({ op: 'put', room: '2026-2', who: 3, at: 't', code: '', blob: big }).ok === true);
L = list();
ok('긴 암호문 그대로', L.rows.length === 2 && rowOf(L, 3) && rowOf(L, 3).blob === big);
post({ op: 'put', room: '2026-2', who: 3, at: 't', code: '', blob: 'short' });
L = list();
ok('줄어든 암호문(남는 칸 비움)', L.rows.length === 2 && rowOf(L, 3).blob === 'short');

post({ op: 'put', room: 'other', who: 0, at: 't', code: '', blob: 'q' });
ok('room 구분', list().rows.length === 2 && list('other').rows.length === 1 && rowOf(list(), 0).blob === B && status().rows.length === 2);

ok('who 음수', post({ op: 'put', room: '2026-2', who: -1, at: 't', blob: 'a' }).err === 'bad');
ok('who 상한', post({ op: 'put', room: '2026-2', who: 100, at: 't', blob: 'a' }).err === 'bad');
ok('who 문자열', post({ op: 'put', room: '2026-2', who: '1', at: 't', blob: 'a' }).err === 'bad');
ok('빈 암호문', post({ op: 'put', room: '2026-2', who: 1, at: 't', blob: '' }).err === 'bad');
ok('너무 긴 암호문', post({ op: 'put', room: '2026-2', who: 1, at: 't', blob: 'a'.repeat(450001) }).err === 'bad');
ok('meta 가 JSON 이 아님', post({ op: 'put', room: '2026-2', who: 1, at: 't', blob: 'a', meta: '{f:1' }).err === 'bad');
ok('meta 너무 김', post({ op: 'put', room: '2026-2', who: 1, at: 't', blob: 'a', meta: JSON.stringify({ x: 'a'.repeat(2000) }) }).err === 'bad');
ok('최대 길이', post({ op: 'put', room: '2026-2', who: 1, at: 't', blob: 'a'.repeat(450000) }).ok === true && rowOf(list(), 1).blob.length === 450000);
ok('깨진 요청', post('not json').err === 'bad' && post({ op: 'zzz', room: 'r' }).err === 'bad' && post({ op: 'list' }).err === 'bad');
ok('시트 칸 5만 자 이하', Object.keys(sheets).every((n) => sheets[n].rows.every((r) => !r || r.every((x) => typeof x !== 'string' || x.length <= 50000))));

// 평문 제출본(sub) → '문구' 탭의 읽기 쉬운 표
const V = () => sheets['문구'].rows.slice(1).filter((r) => r && r.some((x) => x !== '' && x !== undefined));
const subA = { app: 'ips-record', teacher: '교사가', programs: [
  { id: 'p01', title: 'JROTC', none: false, entries: [{ grade: 2, cls: 3, num: 5, name: '학생일', text: '가나다 abc' }, { grade: 1, cls: 2, num: 1, name: '=HYPERLINK(1)', text: '+위험' }] },
  { id: 'p12', title: '인공지능', none: true, entries: [] }] };
ok('평문 put', post({ op: 'put', room: '2026-2', who: 5, at: '2026-11-30T00:00:00.000Z', code: '', sub: subA, meta: { f: 0, n: 2 } }).ok === true);
ok('문구 탭 생성·머리글', sheets['문구'] && sheets['문구'].rows[0][0] === '지도교사' && sheets['문구'].rows[0][6] === '나이스 입력내용');
let v = V();
ok('학생 2줄 + 학생 없음 1줄', v.length === 3);
ok('학년·반·번호 순, 학생 없음은 끝', v[0][5] === "'=HYPERLINK(1)" && v[1][5] === '학생일' && v[2][6] === '(기재할 학생 없음)');
ok('수식 막기', v[0][6] === "'+위험");
ok('글자수(byte)', v[1][7] === 13 && v[1][2] === 2 && v[1][4] === 5);
ok('상태·시각', v[1][8] === '작성 중' && Object.prototype.toString.call(v[1][9]) === '[object Date]' && v[1][9].toISOString() === '2026-11-30T00:00:00.000Z');
post({ op: 'put', room: '2026-2', who: 5, at: '2026-11-30T01:00:00.000Z', code: '', sub: { teacher: '교사가', programs: [{ id: 'p01', title: 'JROTC', entries: [{ grade: 2, cls: 3, num: 5, name: '학생일', text: '고침' }] }] }, meta: { f: 1 } });
v = V();
ok('같은 교사는 줄 교체·제출 완료', v.length === 1 && v[0][6] === '고침' && v[0][8] === '제출 완료');
post({ op: 'put', room: '2026-2', who: 6, at: 't', code: '', sub: { teacher: '교사나', programs: [{ id: 'p02', title: '화학', entries: [{ grade: 1, cls: 1, num: 1, name: '학생이', text: '문구' }] }] }, meta: { f: 1 } });
v = V();
ok('다른 교사 줄 유지·정렬', v.length === 2 && v[0][0] === '교사나' && v[1][0] === '교사가');
post({ op: 'put', room: 'selftest', who: 7, at: 't', code: '', sub: { teacher: '교사다', programs: [{ id: 'p03', title: 'x', entries: [{ grade: 1, cls: 1, num: 2, name: '학생삼', text: 't' }] }] }, meta: { f: 1 } });
ok('다른 room 은 문구 탭에 안 씀', V().length === 2);
const r6 = list().rows.filter((r) => r.who === 6)[0];
ok('data 에 평문 JSON', r6 && JSON.parse(r6.blob).teacher === '교사나');
ok('잘못된 sub 거부', post({ op: 'put', room: '2026-2', who: 8, at: 't', sub: { teacher: 'x' } }).err === 'bad' && post({ op: 'put', room: '2026-2', who: 8, at: 't', sub: '문자열' }).err === 'bad');
ok('list 는 관리 암호 필요', post({ op: 'list', room: '2026-2', code: '' }).err === 'admin' && post({ op: 'list', room: '2026-2', code: '', admin: 'x' }).err === 'admin');
ctx.ADMIN_CODE = '';
ok('관리 암호를 비우면 list 막힘', post({ op: 'list', room: '2026-2', code: '', admin: '' }).err === 'admin');
ctx.ADMIN_CODE = 'adm';
ok('status 는 관리 암호 없이', status().ok === true);

// texts: 관리 암호 없이, 학생 이름은 가려서
post({ op: 'put', room: '2026-2', who: 9, at: 't9', code: '', sub: { teacher: '교사라', programs: [{ id: 'p04', title: '수학', entries: [{ grade: 1, cls: 1, num: 3, name: '홍길동', text: '홍길동 학생은 성실함.' }, { grade: 1, cls: 1, num: 4, name: '이솔', text: '탐구함.' }] }, { id: 'p05', title: '동아리', none: true, entries: [] }] }, meta: { f: 1 } });
const T = post({ op: 'texts', room: '2026-2', code: '' });
const t9 = T.ok && T.rows.filter((r) => r.who === 9)[0];
ok('texts: 관리 암호 없이 응답', T.ok === true && Array.isArray(T.rows));
ok('texts: 이름 가림', t9 && t9.programs[0].entries[0].name === '홍○동' && t9.programs[0].entries[1].name === '이○');
ok('texts: 문구 속 이름도 가림', t9 && t9.programs[0].entries[0].text === '홍○동 학생은 성실함.' && t9.programs[0].entries[0].bytes === 30);
ok('texts: 제출 상태·학생 없음', t9 && t9.f === 1 && t9.programs[1].none === true && t9.programs[1].entries.length === 0);
ok('texts: 응답 어디에도 실제 이름 없음', !JSON.stringify(T).includes('홍길동') && !JSON.stringify(T).includes('학생일') && !JSON.stringify(T).includes('이솔'));
ok('texts: 예전 암호문 행은 빠짐', T.rows.every((r) => Array.isArray(r.programs)));
ok('texts: 열람 암호 비어 있으면 늘 가림', T.full === 0 && post({ op: 'texts', room: '2026-2', code: '', view: '' }).full === 0);
ctx.VIEW_CODE = 'see1';
const TF = post({ op: 'texts', room: '2026-2', code: '', view: 'see1' });
const tf9 = TF.rows.filter((r) => r.who === 9)[0];
ok('texts: 열람 암호 맞으면 전체', TF.full === 1 && tf9.programs[0].entries[0].name === '홍길동' && tf9.programs[0].entries[0].text === '홍길동 학생은 성실함.');
ok('texts: 열람 암호 틀리면 가림', post({ op: 'texts', room: '2026-2', code: '', view: 'x' }).full === 0 && !JSON.stringify(post({ op: 'texts', room: '2026-2', code: '', view: 'x' })).includes('홍길동'));
ctx.VIEW_CODE = '';

ctx.SUBMIT_CODE = 'abc';
ok('암호 틀림', post({ op: 'list', room: '2026-2', code: 'x', admin: 'adm' }).err === 'code' && post({ op: 'status', room: '2026-2' }).err === 'code' && post({ op: 'put', room: '2026-2', who: 0, at: 't', code: '', blob: 'a' }).err === 'code');
ok('암호 맞음', post({ op: 'list', room: '2026-2', code: 'abc', admin: 'adm' }).ok === true && post({ op: 'put', room: '2026-2', who: 0, at: 't', code: 'abc', blob: 'c' }).ok === true);

console.log('Code.gs 시험: 통과 ' + pass + ' / 실패 ' + fail);
process.exit(fail ? 1 : 0);
