/**
 * 국제화 교육 프로젝트 생기부 문구 실시간 수합 — Google Apps Script 웹 앱
 *
 * 이 시트에는 브라우저에서 이미 암호화된 글(암호문)만 저장됩니다.
 * 암호를 푸는 개인 키는 이 서버에 없습니다.
 *
 * 요청은 모두 POST, 본문은 text/plain 형식의 JSON 입니다.
 *   {op:'put',  room, who, at, code, blob}   교사 한 명의 제출본(암호문)을 저장(덮어쓰기)
 *   {op:'list', room, code}                  그 room 의 저장된 행을 모두 돌려줌
 */

// 제출 암호. 비워 두면 암호를 검사하지 않습니다. 바꾼 뒤에는 [배포 > 배포 관리]에서 새 버전으로 다시 배포하세요.
var SUBMIT_CODE = '';

var SHEET_NAME = 'data';
var CHUNK = 45000;          // 셀 한 칸 5만 자 제한 때문에 45,000자씩 나눠 저장
var MAX_BLOB = 450000;      // 암호문 최대 길이(10칸)
var PREFIX = 'b';           // 시트가 값을 수식·숫자·날짜로 바꾸지 못하도록 칸 앞에 붙여 저장하는 글자(읽을 때 뗀다)
var HEAD = ['room', 'who', 'at'];

function out_(o) {
  return ContentService.createTextOutput(JSON.stringify(o)).setMimeType(ContentService.MimeType.JSON);
}

function doGet() {
  return out_({ ok: true, hello: 1 });
}

function sheet_() {
  var ss = SpreadsheetApp.getActiveSpreadsheet();
  var sh = ss.getSheetByName(SHEET_NAME);
  if (!sh) {
    sh = ss.insertSheet(SHEET_NAME);
    var head = HEAD.slice();
    for (var i = 1; i <= MAX_BLOB / CHUNK; i++) head.push('blob' + i);
    sh.getRange(1, 1, 1, head.length).setValues([head]);
    sh.getRange('A:C').setNumberFormat('@');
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
    return out_({ ok: false, err: 'bad' });
  }
  if (!req || typeof req !== 'object') return out_({ ok: false, err: 'bad' });
  if (!codeOk_(req.code)) return out_({ ok: false, err: 'code' });
  var room = String(req.room || '');
  if (!room || room.length > 60) return out_({ ok: false, err: 'bad' });
  try {
    if (req.op === 'put') return put_(req, room);
    if (req.op === 'list') return list_(room);
  } catch (err2) {
    return out_({ ok: false, err: 'server' });
  }
  return out_({ ok: false, err: 'bad' });
}

function put_(req, room) {
  var who = req.who;
  var blob = req.blob;
  if (typeof who !== 'number' || who < 0 || Math.floor(who) !== who) return out_({ ok: false, err: 'bad' });
  if (typeof blob !== 'string' || !blob.length || blob.length > MAX_BLOB) return out_({ ok: false, err: 'bad' });
  var at = String(req.at || '').slice(0, 40);
  var parts = [];
  for (var i = 0; i < blob.length; i += CHUNK) parts.push(blob.substr(i, CHUNK));

  var lock = LockService.getScriptLock();
  lock.waitLock(20000);
  try {
    var sh = sheet_();
    var width = HEAD.length + Math.ceil(MAX_BLOB / CHUNK);
    var last = sh.getLastRow();
    var row = 0;
    if (last >= 2) {
      var keys = sh.getRange(2, 1, last - 1, 2).getValues();
      for (var r = 0; r < keys.length; r++) {
        if (untxt_(keys[r][0]) === room && String(keys[r][1]) === String(who)) { row = r + 2; break; }
      }
    }
    if (!row) row = last + 1;
    var vals = [PREFIX + room, String(who), at];
    for (var k = 0; k < width - HEAD.length; k++) vals.push(k < parts.length ? PREFIX + parts[k] : '');
    var rng = sh.getRange(row, 1, 1, width);
    rng.setNumberFormat('@');
    rng.setValues([vals]);
  } finally {
    lock.releaseLock();
  }
  return out_({ ok: true });
}

function list_(room) {
  var sh = sheet_();
  var last = sh.getLastRow();
  var rows = [];
  if (last >= 2) {
    var width = HEAD.length + Math.ceil(MAX_BLOB / CHUNK);
    var vals = sh.getRange(2, 1, last - 1, width).getValues();
    for (var r = 0; r < vals.length; r++) {
      if (untxt_(vals[r][0]) !== room) continue;
      var blob = '';
      for (var c = HEAD.length; c < width; c++) blob += untxt_(vals[r][c]);
      if (!blob) continue;
      rows.push({ who: Number(vals[r][1]), at: String(vals[r][2]), blob: blob });
    }
  }
  return out_({ ok: true, rows: rows });
}
