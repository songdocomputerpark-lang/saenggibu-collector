/** @OnlyCurrentDoc */
/**
 * 국제화 교육 프로젝트 생기부 문구 실시간 수합 — Google Apps Script 웹 앱
 *
 * 선생님 사이트가 보낸 제출본을 이 시트에 저장합니다.
 *   '문구' 탭    : 학생별로 바로 읽을 수 있는 표(지도교사·프로그램·학년·반·번호·이름·문구·글자수·상태·저장 시각)
 *   'data' 탭    : 교사별 최신 제출본(JSON 원본, 담당자용 파일이 읽음)
 *   'history' 탭 : [제출하기]를 누를 때마다 쌓이는 이력
 *
 * 요청은 모두 POST, 본문은 text/plain 형식의 JSON 입니다.
 *   {op:'put', room, who, at, code, sub, meta}   교사 한 명의 제출본 저장(덮어쓰기). meta.f 가 참(제출)이면 history 에도 쌓음
 *   {op:'put', room, who, at, code, blob, meta}  (예전 방식) 암호문 저장
 *   {op:'status', room, code}                    제출 현황(meta 만, 학생 정보 없음) — 선생님 화면의 현황판용
 *   {op:'texts', room, code}                     교사별 최신 문구(학생 이름은 가려서) — 현황판의 [제출 문구 보기]용
 *   {op:'list', room, code, all, admin}          전체 내용 조회. 관리 암호(ADMIN_CODE)가 맞아야 함
 */

// 제출 암호. 비워 두면 검사하지 않습니다.
var SUBMIT_CODE = '';
// 관리 암호. 전체 내용 조회(list)에 필요합니다. 비워 두면 list 를 막습니다. 저장소에 올리는 사본에는 넣지 마세요.
var ADMIN_CODE = '';
// 열람 암호. 맞으면 [제출 문구 보기]에서 학생 이름까지 전체를 보여 줍니다(틀리거나 없으면 이름을 가림). 저장소 사본에는 넣지 마세요.
var VIEW_CODE = '';
// 읽기 쉬운 '문구' 표를 만드는 수합 묶음 이름
var VIEW_ROOM = '2026-2';

var SHEET_NAME = 'data';
var HIST_NAME = 'history';
var VIEW_NAME = '문구';
var CHUNK = 45000;          // 셀 한 칸 5만 자 제한 때문에 45,000자씩 나눠 저장
var MAX_BLOB = 450000;      // 저장 글 최대 길이(10칸)
var MAX_META = 2000;        // 제출 현황 정보 최대 길이
var MAX_WHO = 100;          // 교사 번호 상한
var PREFIX = 'b';           // 시트가 값을 수식·숫자·날짜로 바꾸지 못하도록 칸 앞에 붙여 저장하는 글자(읽을 때 뗀다)
var HEAD = ['room', 'who', 'at', 'meta'];
var VIEW_HEAD = ['지도교사', '프로그램', '학년', '반', '번호', '이름', '나이스 입력내용', '글자수(byte)', '상태', '저장 시각'];

function out_(o) {
  return ContentService.createTextOutput(JSON.stringify(o)).setMimeType(ContentService.MimeType.JSON);
}

function bad_(err) {
  return out_({ ok: false, err: err || 'bad' });
}

function doGet() {
  return out_({ ok: true, hello: 1 });
}

function width_() {
  return HEAD.length + Math.ceil(MAX_BLOB / CHUNK);
}

function sheet_(name) {
  var ss = SpreadsheetApp.getActiveSpreadsheet();
  var sh = ss.getSheetByName(name);
  if (!sh) {
    sh = ss.insertSheet(name);
    var head = HEAD.slice();
    for (var i = 1; i <= MAX_BLOB / CHUNK; i++) head.push('blob' + i);
    sh.getRange(1, 1, 1, head.length).setValues([head]);
    sh.getRange('A:D').setNumberFormat('@');
    sh.setFrozenRows(1);
  }
  return sh;
}

function viewSheet_() {
  var ss = SpreadsheetApp.getActiveSpreadsheet();
  var sh = ss.getSheetByName(VIEW_NAME);
  if (!sh) {
    sh = ss.insertSheet(VIEW_NAME, 0);
    sh.getRange(1, 1, 1, VIEW_HEAD.length).setValues([VIEW_HEAD]);
    sh.setFrozenRows(1);
    sh.setColumnWidth(7, 560);
    sh.getRange('G:G').setWrap(true);
  }
  return sh;
}

function codeOk_(code) {
  return !SUBMIT_CODE || String(code || '') === String(SUBMIT_CODE);
}

function untxt_(v) {
  v = String(v === null || v === undefined ? '' : v);
  return v.substr(0, PREFIX.length) === PREFIX ? v.substr(PREFIX.length) : v;
}

// 칸에 쓴 글이 수식으로 실행되지 않도록 = + - @ 로 시작하면 앞에 작은따옴표를 붙인다
function safe_(s) {
  s = String(s === null || s === undefined ? '' : s);
  return /^[=+\-@]/.test(s) ? String.fromCharCode(39) + s : s;
}

function num_(v) {
  var n = Number(v);
  return v === '' || v === null || v === undefined || isNaN(n) ? '' : n;
}

// 나이스 글자수: 한글 등 3바이트, 영문·숫자·공백·엔터 1바이트
function bytes_(s) {
  var n = 0;
  for (var i = 0; i < s.length; i++) n += s.charCodeAt(i) > 127 ? 3 : 1;
  return n;
}

function cmp_(a, b) {
  var ea = a === '' || a === null || a === undefined, eb = b === '' || b === null || b === undefined;
  if (ea || eb) return ea === eb ? 0 : (ea ? 1 : -1);
  return a < b ? -1 : (a > b ? 1 : 0);
}

function doPost(e) {
  var req;
  try {
    req = JSON.parse((e && e.postData && e.postData.contents) || '');
  } catch (err) {
    return bad_();
  }
  if (!req || typeof req !== 'object') return bad_();
  if (!codeOk_(req.code)) return bad_('code');
  var room = String(req.room || '');
  if (!room || room.length > 60) return bad_();
  try {
    if (req.op === 'put') return put_(req, room);
    if (req.op === 'status') return status_(room);
    if (req.op === 'texts') return texts_(room, !!VIEW_CODE && String(req.view || '') === String(VIEW_CODE));
    if (req.op === 'list') {
      if (!ADMIN_CODE || String(req.admin || '') !== String(ADMIN_CODE)) return bad_('admin');
      return list_(room, !!req.all);
    }
  } catch (err2) {
    return bad_('server');
  }
  return bad_();
}

function put_(req, room) {
  var who = req.who;
  if (typeof who !== 'number' || who < 0 || who >= MAX_WHO || Math.floor(who) !== who) return bad_();
  var sub = null, blob = req.blob;
  if (req.sub !== undefined) {
    if (!req.sub || typeof req.sub !== 'object' || !Array.isArray(req.sub.programs)) return bad_();
    sub = req.sub;
    blob = JSON.stringify(sub);
  }
  if (typeof blob !== 'string' || !blob.length || blob.length > MAX_BLOB) return bad_();
  var meta = req.meta === undefined || req.meta === null ? '' : (typeof req.meta === 'string' ? req.meta : JSON.stringify(req.meta));
  if (meta.length > MAX_META) return bad_();
  var fin = false;
  if (meta) {
    try {
      var mo = JSON.parse(meta);
      fin = !!(mo && mo.f);
    } catch (err) {
      return bad_();
    }
  }
  var at = String(req.at || '').slice(0, 40);
  var vals = [PREFIX + room, String(who), PREFIX + at, PREFIX + meta];
  for (var i = 0; i < MAX_BLOB; i += CHUNK) vals.push(i < blob.length ? PREFIX + blob.substr(i, CHUNK) : '');

  var lock = LockService.getScriptLock();
  lock.waitLock(20000);
  try {
    var sh = sheet_(SHEET_NAME);
    var last = sh.getLastRow();
    var row = 0;
    if (last >= 2) {
      var keys = sh.getRange(2, 1, last - 1, 2).getValues();
      for (var r = 0; r < keys.length; r++) {
        if (untxt_(keys[r][0]) === room && String(keys[r][1]) === String(who)) { row = r + 2; break; }
      }
    }
    if (!row) row = last + 1;
    var rng = sh.getRange(row, 1, 1, vals.length);
    rng.setNumberFormat('@');
    rng.setValues([vals]);
    if (fin) {
      var hs = sheet_(HIST_NAME);
      var hr = hs.getRange(hs.getLastRow() + 1, 1, 1, vals.length);
      hr.setNumberFormat('@');
      hr.setValues([vals]);
    }
    if (sub && room === VIEW_ROOM) view_(sub, fin, at);
  } finally {
    lock.releaseLock();
  }
  return out_({ ok: true });
}

// '문구' 탭에서 이 교사의 줄을 지우고 새 제출본으로 다시 쓴 뒤 학년·반·번호 순으로 정렬
function view_(sub, fin, at) {
  var sh = viewSheet_();
  var n = VIEW_HEAD.length;
  var teacher = String(sub.teacher || '');
  var last = sh.getLastRow();
  var keep = [];
  if (last >= 2) {
    var old = sh.getRange(2, 1, last - 1, n).getValues();
    for (var r = 0; r < old.length; r++) {
      if (String(old[r][0]) === teacher) continue;
      keep.push(old[r].map(function (v) { return typeof v === 'string' ? safe_(v) : v; }));
    }
  }
  var when = new Date(at);
  if (isNaN(when.getTime())) when = new Date();
  var st = fin ? '제출 완료' : '작성 중';
  var add = [];
  sub.programs.forEach(function (p) {
    if (!p || typeof p !== 'object') return;
    var title = safe_(p.title || p.id || '');
    var es = (p.entries || []).filter(function (x) { return x && (String(x.name || '').trim() || String(x.text || '').trim()); });
    if (!es.length) {
      if (p.none) add.push([safe_(teacher), title, '', '', '', '', '(기재할 학생 없음)', '', st, when]);
      return;
    }
    es.forEach(function (x) {
      var tx = String(x.text || '');
      add.push([safe_(teacher), title, num_(x.grade), num_(x.cls), num_(x.num), safe_(String(x.name || '').trim()), safe_(tx), bytes_(tx), st, when]);
    });
  });
  var rows = keep.concat(add);
  rows.sort(function (a, b) { return cmp_(a[2], b[2]) || cmp_(a[3], b[3]) || cmp_(a[4], b[4]) || cmp_(String(a[0]), String(b[0])); });
  if (last >= 2) sh.getRange(2, 1, last - 1, n).clearContent();
  if (rows.length) sh.getRange(2, 1, rows.length, n).setValues(rows);
}

function rows_(name, room, withBlob) {
  var sh = sheet_(name);
  var last = sh.getLastRow();
  var out = [];
  if (last < 2) return out;
  var w = withBlob ? width_() : HEAD.length;
  var vals = sh.getRange(2, 1, last - 1, w).getValues();
  for (var r = 0; r < vals.length; r++) {
    if (untxt_(vals[r][0]) !== room) continue;
    var o = { who: Number(vals[r][1]), at: untxt_(vals[r][2]), meta: untxt_(vals[r][3]) };
    if (withBlob) {
      var blob = '';
      for (var c = HEAD.length; c < w; c++) blob += untxt_(vals[r][c]);
      if (!blob) continue;
      o.blob = blob;
    }
    out.push(o);
  }
  return out;
}

function list_(room, all) {
  var rows = rows_(SHEET_NAME, room, true);
  if (all) {
    var hist = rows_(HIST_NAME, room, true);
    for (var i = 0; i < hist.length; i++) { hist[i].h = 1; rows.push(hist[i]); }
  }
  return out_({ ok: true, rows: rows });
}

// 이름 가리기: 홍길동 → 홍○동, 두 글자 → 홍○
function mask_(n) {
  var a = String(n === null || n === undefined ? '' : n).trim().split('');
  if (a.length < 2) return a.join('');
  if (a.length === 2) return a[0] + '○';
  var m = a[0];
  for (var i = 1; i < a.length - 1; i++) m += '○';
  return m + a[a.length - 1];
}

// 제출 현황의 [제출 문구 보기]용: 교사별 최신 제출본을 학생 이름을 가려서 돌려준다(누구나 호출 가능)
function texts_(room, full) {
  var rows = rows_(SHEET_NAME, room, true), out = [];
  var nm_ = function (n) { return full ? String(n === null || n === undefined ? '' : n).trim() : mask_(n); };
  for (var i = 0; i < rows.length; i++) {
    var s = null;
    try { s = JSON.parse(rows[i].blob); } catch (e) { continue; }
    if (!s || typeof s !== 'object' || !Array.isArray(s.programs)) continue;
    var progs = s.programs.filter(function (p) { return p && typeof p === 'object'; });
    var names = [];
    progs.forEach(function (p) {
      (p.entries || []).forEach(function (x) { var nm = String((x && x.name) || '').trim(); if (nm.length >= 2) names.push(nm); });
    });
    names.sort(function (a, b) { return b.length - a.length; });
    var hide = function (t) {
      t = String(t === null || t === undefined ? '' : t);
      if (full) return t;
      for (var k = 0; k < names.length; k++) t = t.split(names[k]).join(mask_(names[k]));
      return t;
    };
    var fin = false;
    try { fin = !!JSON.parse(rows[i].meta || '{}').f; } catch (e2) { fin = false; }
    out.push({ who: rows[i].who, at: rows[i].at, f: fin ? 1 : 0, programs: progs.map(function (p) {
      var es = (p.entries || []).filter(function (x) { return x && (String(x.name || '').trim() || String(x.text || '').trim()); });
      return { id: String(p.id || ''), title: hide(p.title || ''), none: !!p.none, entries: es.map(function (x) {
        return { grade: num_(x.grade), cls: num_(x.cls), num: num_(x.num), name: nm_(x.name), text: hide(x.text), bytes: bytes_(String(x.text || '')) };
      }) };
    }) });
  }
  return out_({ ok: true, full: full ? 1 : 0, rows: out });
}

function status_(room) {
  return out_({ ok: true, rows: rows_(SHEET_NAME, room, false), now: new Date().toISOString() });
}
