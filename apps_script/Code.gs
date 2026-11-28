/** @OnlyCurrentDoc */
/**
 * 국제화 교육 프로젝트 생기부 문구 실시간 수합 — Google Apps Script 웹 앱
 *
 * 이 시트에는 브라우저에서 이미 암호화된 글(암호문)과, 학생 정보가 없는 제출 현황(meta)만 저장됩니다.
 * 암호를 푸는 개인 키는 이 서버에 없습니다.
 *
 * 요청은 모두 POST, 본문은 text/plain 형식의 JSON 입니다.
 *   {op:'put', room, who, at, code, blob, meta}  교사 한 명의 최신본을 저장(덮어쓰기). meta.f 가 참(제출)이면 history 탭에도 쌓음
 *   {op:'list', room, code, all}                 최신본 목록. all 이 참이면 history 탭의 제출본도 함께(h:1)
 *   {op:'status', room, code}                    제출 현황(meta 만, 암호문 없음) — 선생님 화면의 실시간 현황판용
 */

// 제출 암호. 비워 두면 암호를 검사하지 않습니다. 바꾼 뒤에는 [배포 > 배포 관리]에서 새 버전으로 다시 배포하세요.
var SUBMIT_CODE = '';

var SHEET_NAME = 'data';
var HIST_NAME = 'history';
var CHUNK = 45000;          // 셀 한 칸 5만 자 제한 때문에 45,000자씩 나눠 저장
var MAX_BLOB = 450000;      // 암호문 최대 길이(10칸)
var MAX_META = 2000;        // 제출 현황 정보 최대 길이
var MAX_WHO = 100;          // 교사 번호 상한
var PREFIX = 'b';           // 시트가 값을 수식·숫자·날짜로 바꾸지 못하도록 칸 앞에 붙여 저장하는 글자(읽을 때 뗀다)
var HEAD = ['room', 'who', 'at', 'meta'];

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

function codeOk_(code) {
  return !SUBMIT_CODE || String(code || '') === String(SUBMIT_CODE);
}

function untxt_(v) {
  v = String(v === null || v === undefined ? '' : v);
  return v.substr(0, PREFIX.length) === PREFIX ? v.substr(PREFIX.length) : v;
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
    if (req.op === 'list') return list_(room, !!req.all);
    if (req.op === 'status') return status_(room);
  } catch (err2) {
    return bad_('server');
  }
  return bad_();
}

function put_(req, room) {
  var who = req.who;
  var blob = req.blob;
  if (typeof who !== 'number' || who < 0 || who >= MAX_WHO || Math.floor(who) !== who) return bad_();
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
  } finally {
    lock.releaseLock();
  }
  return out_({ ok: true });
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

function status_(room) {
  return out_({ ok: true, rows: rows_(SHEET_NAME, room, false), now: new Date().toISOString() });
}
